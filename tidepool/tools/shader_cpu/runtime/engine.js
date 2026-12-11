import {
  BUILTINS,
  OPERATORS,
  Vec2,
  Vec4,
  lanesOf,
  numberOf,
} from './language.js';

const DEPTH = {
  float: 'float',
  byte: 'byte',
  unit: 'unit',
};

const DERIVING = {
  none: 0,
  probing: 1,
  keeping: 2,
  answering: 3,
};

const PICTURE_DEPTH_CLAMPED_NOT_8_BIT = DEPTH.unit;

function hidesWholeShapeOutsideClipVolume(z, w) {
  return !(w > 0) || Math.abs(z) > w;
}

export class Texture {
  constructor(width, height, options = {}) {
    this.width = width;
    this.height = height;
    this.depth = options.depth ?? DEPTH.float;
    this.isLinear = (options.filter ?? 'linear') !== 'nearest';
    this.isRepeating = options.wrap === 'repeat';
    this.data = new Float32Array(width * height * 4);
    this.nonFiniteWritesKeptAsZero = 0;
  }

  indexOf(x, y) {
    const {width, height} = this;
    const column = this.isRepeating
      ? x - width * Math.floor(x / width)
      : Math.min(width - 1, Math.max(0, x));
    const row = this.isRepeating
      ? y - height * Math.floor(y / height)
      : Math.min(height - 1, Math.max(0, y));
    return (row * width + column) * 4;
  }

  read(x, y) {
    const i = this.indexOf(Math.floor(x), Math.floor(y));
    const d = this.data;
    return new Vec4(d[i], d[i + 1], d[i + 2], d[i + 3]);
  }

  write(x, y, r, g, b, a) {
    const i = (y * this.width + x) * 4;
    const lanes = [r, g, b, a];
    for (let lane = 0; lane < 4; lane++) {
      let v = lanes[lane];
      if (!Number.isFinite(v)) {
        this.nonFiniteWritesKeptAsZero++;
        v = 0;
      }
      if (this.depth !== DEPTH.float) {
        v = Math.min(1, Math.max(0, v));
        if (this.depth === DEPTH.byte) {
          v = Math.round(v * 255) / 255;
        }
      }
      this.data[i + lane] = v;
    }
  }

  sample(u, v) {
    const x = u * this.width;
    const y = v * this.height;
    if (!this.isLinear) {
      return this.read(x, y);
    }
    const left = Math.floor(x - 0.5);
    const foot = Math.floor(y - 0.5);
    const fx = x - 0.5 - left;
    const fy = y - 0.5 - foot;
    const d = this.data;
    const i00 = this.indexOf(left, foot);
    const i10 = this.indexOf(left + 1, foot);
    const i01 = this.indexOf(left, foot + 1);
    const i11 = this.indexOf(left + 1, foot + 1);
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    return new Vec4(
      d[i00] * w00 + d[i10] * w10 + d[i01] * w01 + d[i11] * w11,
      d[i00 + 1] * w00 + d[i10 + 1] * w10 + d[i01 + 1] * w01 + d[i11 + 1] * w11,
      d[i00 + 2] * w00 + d[i10 + 2] * w10 + d[i01 + 2] * w01 + d[i11 + 2] * w11,
      d[i00 + 3] * w00 + d[i10 + 3] * w10 + d[i01 + 3] * w01 + d[i11 + 3] * w11,
    );
  }

  static ofBytes(bytes, width, height) {
    const texture = new Texture(width, height);
    for (let y = 0; y < height; y++) {
      const from = (height - 1 - y) * width * 4;
      const to = y * width * 4;
      for (let i = 0; i < width * 4; i++) {
        texture.data[to + i] = bytes[from + i] / 255;
      }
    }
    return texture;
  }
}

function vec2Of(v) {
  if (v instanceof Vec2) {
    return v;
  }
  const lanes = lanesOf(v);
  if (lanes.length < 2) {
    throw new TypeError('a number where a vec2 is asked for');
  }
  return new Vec2(lanes[0], lanes[1]);
}

function fourOf(v) {
  const lanes = v === undefined ? [] : lanesOf(v);
  return [lanes[0] ?? 0, lanes[1] ?? 0, lanes[2] ?? 0, lanes[3] ?? 0];
}

function sideOf(a, b, x, y) {
  return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
}

function ownsSide(a, b) {
  return b.y < a.y || (b.y === a.y && b.x < a.x);
}

export class Engine {
  constructor({scene, size, values = {}, still = 0}) {
    this.scene_ = scene;
    this.set_ = values;
    this.passes_ = [];
    this.fps = 30;
    this.picture_ = new Texture(scene.width, scene.height, {
      depth: PICTURE_DEPTH_CLAMPED_NOT_8_BIT,
    });
    this.deriving_ = DERIVING.none;
    this.isAsked_ = false;
    this.askedAcross_ = [];
    this.askedUp_ = [];
    this.askedInto_ = this.askedAcross_;
    this.call_ = 0;
    this.notes = {};
    this.timings = [];

    const sceneOf = {sample: uv => this.sample_(scene, uv)};
    this.api = {
      ...BUILTINS,
      time: 0,
      dt: 0,
      frame: 0,
      first: true,
      fresh: true,
      turn: 0,
      still,
      size: new Vec2(size[0], size[1]),
      res: new Vec2(scene.width, scene.height),
      px: size[0] / scene.width,
      composer: new Vec4(0, 0, 0, 0),
      pixel: new Vec2(0, 0),
      vertex: 0,
      instance: 0,
      coord: new Vec2(0, 0),
      pointerCount: 0,
      pointers: [],
      pointer: () => {
        throw new Error('there is no pointer: pointerCount is 0');
      },
      scene: sceneOf,
      dx: v => this.derive_(v, 0),
      dy: v => this.derive_(v, 1),
      fwidth: v => this.derive_(v, 2),
      values: ranges => this.values_(ranges),
      buffer: (options, body) => this.buffer_(options, body),
      picture: color => ({kind: 'picture', color, derives: [false, false]}),
      shapes: (options, place, paint) => this.shapes_(options, place, paint),
      shader: options => {
        this.passes_ = [...options.passes];
        this.fps = options.fps ?? 30;
        return options;
      },
    };
  }

  note_(what, times = 1) {
    this.notes[what] = (this.notes[what] ?? 0) + times;
  }

  sample_(texture, uv) {
    if (uv instanceof Vec2) {
      return texture.sample(uv.x, uv.y);
    }
    const at = vec2Of(uv);
    return texture.sample(at.x, at.y);
  }

  values_(ranges) {
    const names = Object.keys(ranges);
    if (names.length > 8) {
      throw new Error(`values: ${names.length} names, more than 8`);
    }
    const held = {};
    for (const name of names) {
      const [low, high] = ranges[name];
      held[name] = Math.min(high, Math.max(low, this.set_[name] ?? 0));
    }
    for (const name of Object.keys(this.set_)) {
      if (!names.includes(name)) {
        this.note_(`the value "${name}" was given and the shader has none`);
      }
    }
    return held;
  }

  buffer_(options, body) {
    const {size, res} = this.api;
    let width = res.x;
    let height = res.y;
    if (options.size !== undefined) {
      [width, height] = lanesOf(
        Array.isArray(options.size) ? new Vec2(...options.size) : options.size,
      );
    } else if (options.scale !== undefined) {
      width = Math.max(1, Math.round(size.x * options.scale));
      height = Math.max(1, Math.round(size.y * options.scale));
    }
    if (options.filter === 'mipmap') {
      this.note_('a mipmap buffer is read as a linear one, its lod unused');
    }
    const kept = {
      depth: options.float === undefined ? DEPTH.byte : DEPTH.float,
      filter: options.filter,
      wrap: options.wrap,
    };
    const pass = {
      kind: 'buffer',
      body,
      repeat: options.repeat ?? 1,
      isOnce: options.once === true,
      derives: [false, false],
      shown: new Texture(width, height, kept),
      next: new Texture(width, height, kept),
      size: new Vec2(width, height),
      at: cell => {
        const c = cell instanceof Vec2 ? cell : vec2Of(cell);
        return pass.shown.read(c.x, c.y);
      },
      sample: uv => this.sample_(pass.shown, uv),
    };
    return pass;
  }

  shapes_(options, place, paint) {
    const draw = options.draw ?? 'triangles';
    if (!['triangles', 'strip', 'points', 'lines'].includes(draw)) {
      throw new Error(`shapes: draw '${draw}'`);
    }
    const blend = options.blend ?? 'over';
    if (blend !== 'over' && blend !== 'add') {
      throw new Error(`shapes: blend '${blend}'`);
    }
    return {
      kind: 'shapes',
      count: numberOf(options.count),
      instances: numberOf(options.instances ?? 1),
      draw,
      blend,
      into: options.into,
      isClearing: options.clear === true,
      place,
      paint,
      derives: [false, false],
    };
  }

  derive_(v, way) {
    const pass = this.shading_;
    switch (this.deriving_) {
      case DERIVING.none:
        throw new Error('dx, dy and fwidth are for a pixel being painted');
      case DERIVING.probing:
        this.isAsked_ = true;
        break;
      case DERIVING.keeping:
        this.askedInto_[this.call_++] = v;
        break;
      default: {
        const i = this.call_++;
        const {sub, add} = OPERATORS;
        const across = () => sub(this.askedAcross_[i] ?? v, v);
        const up = () => sub(this.askedUp_[i] ?? v, v);
        if (way === 0) {
          return across();
        }
        if (way === 1) {
          return up();
        }
        return add(BUILTINS.abs(across()), BUILTINS.abs(up()));
      }
    }
    if (way !== 1) {
      pass.derives[0] = true;
    }
    if (way !== 0) {
      pass.derives[1] = true;
    }
    return OPERATORS.mul(v, 0);
  }

  shade_(pass, color, spotAt, x, y) {
    this.shading_ = pass;
    const {derives} = pass;
    let out = null;
    if (!derives[0] && !derives[1]) {
      this.deriving_ = DERIVING.probing;
      this.isAsked_ = false;
      out = color(spotAt(x, y));
      if (this.isAsked_) {
        out = null;
      }
    }
    if (out === null) {
      this.deriving_ = DERIVING.keeping;
      const counts = [0, 0];
      [this.askedAcross_, this.askedUp_].forEach((kept, way) => {
        kept.length = 0;
        if (derives[way]) {
          this.askedInto_ = kept;
          this.call_ = 0;
          color(spotAt(x + (way === 0 ? 1 : 0), y + way));
          counts[way] = this.call_;
        }
      });
      this.deriving_ = DERIVING.answering;
      this.call_ = 0;
      out = color(spotAt(x, y));
      const isUneven = counts.some(
        (count, way) => derives[way] && count !== this.call_,
      );
      if (isUneven) {
        this.note_('pixels whose neighbours made other dx/dy calls');
      }
    }
    this.deriving_ = DERIVING.none;
    if (!(out instanceof Vec4)) {
      throw new TypeError('a pass answered something that is not a vec4');
    }
    return out;
  }

  pixelAt_(target, x, y) {
    const {size} = this.api;
    const uv = new Vec2((x + 0.5) / target.width, (y + 0.5) / target.height);
    const pixel = new Vec2(x + 0.5, y + 0.5);
    this.api.pixel = pixel;
    return {
      uv,
      point: new Vec2(uv.x * size.x, uv.y * size.y),
      cell: new Vec2(x, y),
      pixel,
      px: size.x / target.width,
    };
  }

  runBuffer_(pass) {
    const {api} = this;
    if (pass.body === undefined || (pass.isOnce && !api.fresh)) {
      return;
    }
    const spotAt = (x, y) => this.pixelAt_(pass.next, x, y);
    for (let turn = 0; turn < pass.repeat; turn++) {
      api.turn = turn;
      const target = pass.next;
      for (let y = 0; y < target.height; y++) {
        for (let x = 0; x < target.width; x++) {
          const c = this.shade_(pass, pass.body, spotAt, x, y);
          target.write(x, y, c.x, c.y, c.z, c.w);
        }
      }
      pass.next = pass.shown;
      pass.shown = target;
    }
    api.turn = 0;
  }

  runPicture_(pass) {
    const target = this.picture_;
    const spotAt = (x, y) => this.pixelAt_(target, x, y);
    for (let y = 0; y < target.height; y++) {
      for (let x = 0; x < target.width; x++) {
        const c = this.shade_(pass, pass.color, spotAt, x, y);
        target.write(x, y, c.x, c.y, c.z, c.w);
      }
    }
  }

  blend_(target, x, y, c, blend) {
    const i = (y * target.width + x) * 4;
    const d = target.data;
    const through = blend === 'over' ? 1 - c.w : 1;
    target.write(
      x,
      y,
      c.x + d[i] * through,
      c.y + d[i + 1] * through,
      c.z + d[i + 2] * through,
      c.w + d[i + 3] * through,
    );
  }

  vertexAt_(pass, target, vertex, instance) {
    this.api.vertex = vertex;
    this.api.instance = instance;
    const placed = pass.place(vertex, instance);
    if (placed.hide === true || placed.at === undefined) {
      return {isHidden: true};
    }
    const at = lanesOf(placed.at);
    if (at.length < 2) {
      throw new TypeError('shapes: `at` is not a vector');
    }
    const z = at[2] ?? 0;
    const w = at[3] ?? 1;
    if (hidesWholeShapeOutsideClipVolume(z, w)) {
      return {isHidden: true};
    }
    return {
      isHidden: false,
      x: (at[0] / w + 1) * 0.5 * target.width,
      y: (at[1] / w + 1) * 0.5 * target.height,
      oneOverW: 1 / w,
      a: fourOf(placed.a),
      b: fourOf(placed.b),
      size: Math.min(64, Math.max(1, numberOf(placed.size ?? 1))),
    };
  }

  paint_(pass, target, x, y, spotAt) {
    const c = this.shade_(pass, pass.paint, spotAt, x, y);
    this.blend_(target, x, y, c, pass.blend);
  }

  triangle_(pass, target, corners) {
    let [p, q, r] = corners;
    let area = sideOf(p, q, r.x, r.y);
    if (area === 0) {
      return;
    }
    if (area < 0) {
      [q, r] = [r, q];
      area = -area;
    }
    const isFlat = p.oneOverW === q.oneOverW && q.oneOverW === r.oneOverW;
    const mixed = (shares, lanes) =>
      new Vec4(
        shares[0] * lanes[0][0] +
          shares[1] * lanes[1][0] +
          shares[2] * lanes[2][0],
        shares[0] * lanes[0][1] +
          shares[1] * lanes[1][1] +
          shares[2] * lanes[2][1],
        shares[0] * lanes[0][2] +
          shares[1] * lanes[1][2] +
          shares[2] * lanes[2][2],
        shares[0] * lanes[0][3] +
          shares[1] * lanes[1][3] +
          shares[2] * lanes[2][3],
      );
    const as = [p.a, q.a, r.a];
    const bs = [p.b, q.b, r.b];
    const spotAt = (x, y) => {
      const spot = this.pixelAt_(target, x, y);
      const shares = [
        sideOf(q, r, x + 0.5, y + 0.5) / area,
        sideOf(r, p, x + 0.5, y + 0.5) / area,
        sideOf(p, q, x + 0.5, y + 0.5) / area,
      ];
      if (!isFlat) {
        shares[0] *= p.oneOverW;
        shares[1] *= q.oneOverW;
        shares[2] *= r.oneOverW;
        const sum = shares[0] + shares[1] + shares[2];
        shares.forEach((share, i) => {
          shares[i] = share / sum;
        });
      }
      spot.a = mixed(shares, as);
      spot.b = mixed(shares, bs);
      spot.coord = this.api.coord;
      return spot;
    };
    const owns = [ownsSide(q, r), ownsSide(r, p), ownsSide(p, q)];
    const left = Math.max(0, Math.floor(Math.min(p.x, q.x, r.x) - 0.5));
    const right = Math.min(
      target.width - 1,
      Math.ceil(Math.max(p.x, q.x, r.x)),
    );
    const foot = Math.max(0, Math.floor(Math.min(p.y, q.y, r.y) - 0.5));
    const top = Math.min(target.height - 1, Math.ceil(Math.max(p.y, q.y, r.y)));
    for (let y = foot; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        const sides = [
          sideOf(q, r, x + 0.5, y + 0.5),
          sideOf(r, p, x + 0.5, y + 0.5),
          sideOf(p, q, x + 0.5, y + 0.5),
        ];
        if (sides.every((side, i) => side > 0 || (side === 0 && owns[i]))) {
          this.paint_(pass, target, x, y, spotAt);
        }
      }
    }
  }

  point_(pass, target, v) {
    const half = v.size / 2;
    const a = new Vec4(...v.a);
    const b = new Vec4(...v.b);
    const spotAt = (x, y) => {
      const spot = this.pixelAt_(target, x, y);
      spot.a = a;
      spot.b = b;
      spot.coord = new Vec2(
        (x + 0.5 - (v.x - half)) / v.size,
        (y + 0.5 - (v.y - half)) / v.size,
      );
      this.api.coord = spot.coord;
      return spot;
    };
    const left = Math.max(0, Math.ceil(v.x - half - 0.5));
    const right = Math.min(target.width - 1, Math.ceil(v.x + half - 0.5) - 1);
    const foot = Math.max(0, Math.ceil(v.y - half - 0.5));
    const top = Math.min(target.height - 1, Math.ceil(v.y + half - 0.5) - 1);
    for (let y = foot; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        this.paint_(pass, target, x, y, spotAt);
      }
    }
  }

  line_(pass, target, from, to) {
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))),
    );
    for (let step = 0; step < steps; step++) {
      const share = (step + 0.5) / steps;
      const x = Math.floor(from.x + (to.x - from.x) * share);
      const y = Math.floor(from.y + (to.y - from.y) * share);
      if (x < 0 || y < 0 || x >= target.width || y >= target.height) {
        continue;
      }
      const mixed = (p, q) =>
        new Vec4(...p.map((lane, i) => lane + (q[i] - lane) * share));
      const a = mixed(from.a, to.a);
      const b = mixed(from.b, to.b);
      const spotAt = (px, py) => {
        const spot = this.pixelAt_(target, px, py);
        spot.a = a;
        spot.b = b;
        spot.coord = this.api.coord;
        return spot;
      };
      this.paint_(pass, target, x, y, spotAt);
    }
  }

  runShapes_(pass) {
    const isOnPicture = pass.into === undefined || pass.into === this.api.scene;
    const target = isOnPicture ? this.picture_ : pass.into.shown;
    if (pass.isClearing) {
      target.data.fill(0);
    }
    const {count, draw} = pass;
    for (let instance = 0; instance < pass.instances; instance++) {
      const all = [];
      for (let vertex = 0; vertex < count; vertex++) {
        all.push(this.vertexAt_(pass, target, vertex, instance));
      }
      const isShown = (...vertices) => vertices.every(v => !v.isHidden);
      if (draw === 'points') {
        all.filter(v => isShown(v)).forEach(v => this.point_(pass, target, v));
      } else if (draw === 'lines') {
        for (let i = 0; i + 1 < count; i += 2) {
          if (isShown(all[i], all[i + 1])) {
            this.line_(pass, target, all[i], all[i + 1]);
          }
        }
      } else {
        const step = draw === 'strip' ? 1 : 3;
        for (let i = 0; i + 2 < count; i += step) {
          const corners = [all[i], all[i + 1], all[i + 2]];
          if (isShown(...corners)) {
            this.triangle_(pass, target, corners);
          }
        }
      }
    }
  }

  clearPictureEachFrame_() {
    this.picture_.data.fill(0);
  }

  run({time, dt, frame, isFirst}) {
    Object.assign(this.api, {time, dt, frame, first: isFirst, fresh: isFirst});
    this.clearPictureEachFrame_();
    this.timings = [];
    for (const pass of this.passes_) {
      const from = performance.now();
      if (pass.kind === 'buffer') {
        this.runBuffer_(pass);
      } else if (pass.kind === 'picture') {
        this.runPicture_(pass);
      } else if (pass.kind === 'shapes') {
        this.runShapes_(pass);
      } else {
        throw new Error('shader: a pass that is none');
      }
      this.timings.push({
        pass: pass.kind,
        ms: Math.round(performance.now() - from),
      });
    }
    const textures = [this.picture_];
    for (const pass of this.passes_) {
      if (pass.kind === 'buffer') {
        textures.push(pass.shown, pass.next);
      }
    }
    const bad = textures.reduce(
      (sum, t) => sum + t.nonFiniteWritesKeptAsZero,
      0,
    );
    textures.forEach(t => {
      t.nonFiniteWritesKeptAsZero = 0;
    });
    if (bad > 0) {
      this.note_('lanes written as NaN or infinite (kept as 0)', bad);
    }
  }

  shown() {
    const {width, height} = this.picture_;
    const over = this.picture_.data;
    const under = this.scene_.data;
    const bytes = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      const from = (height - 1 - y) * width * 4;
      const to = y * width * 4;
      for (let x = 0; x < width; x++) {
        const i = from + x * 4;
        const through = 1 - over[i + 3];
        for (let lane = 0; lane < 3; lane++) {
          bytes[to + x * 4 + lane] =
            (over[i + lane] + under[i + lane] * through) * 255;
        }
        bytes[to + x * 4 + 3] = 255;
      }
    }
    return bytes;
  }
}
