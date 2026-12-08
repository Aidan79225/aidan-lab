/**
 * @fileoverview The part of the shader language that draws, on the CPU:
 * the scene, buffers, the picture, shapes and their blending, the frame's
 * own numbers (time, size, ...) and `dx`/`dy`. An `Engine` holds one
 * shader's passes and runs them, in order, a frame at a time.
 *
 * Every texture is kept with y up, as the language has it: row 0 is the
 * foot. Where the types leave something open, the choice made here is
 * named in a comment that starts "Open:".
 */

import {
  BUILTINS,
  OPERATORS,
  Vec2,
  Vec4,
  lanesOf,
  numberOf,
} from './language.js';

/** How a texture keeps a lane. */
const DEPTH = {
  /** As written. */
  float: 'float',
  /** Held to 0..1, in 8 bits. */
  byte: 'byte',
  /** Held to 0..1. */
  unit: 'unit',
};

/** What `dx`, `dy` and `fwidth` do while a pixel is being shaded. */
const DERIVING = {
  /** Outside a pixel: they are errors. */
  none: 0,
  /** Finding out whether the pass uses them: they answer 0. */
  probing: 1,
  /** At a neighbour: what they are asked about is kept; they answer 0. */
  keeping: 2,
  /** At the pixel itself: they answer the neighbour's less this one's. */
  answering: 3,
};

/** A grid of four-lane texels, y up. */
export class Texture {
  /**
   * @param {number} width
   * @param {number} height
   * @param {{depth: (string|undefined), filter: (string|undefined),
   *     wrap: (string|undefined)}=} options How lanes are kept (`DEPTH`),
   *     'linear' or 'nearest', 'clamp' or 'repeat'.
   */
  constructor(width, height, options = {}) {
    this.width = width;
    this.height = height;
    this.depth = options.depth ?? DEPTH.float;
    this.isLinear = (options.filter ?? 'linear') !== 'nearest';
    this.isRepeating = options.wrap === 'repeat';
    this.data = new Float32Array(width * height * 4);
    /** How many lanes were written as NaN or infinite (kept as 0). */
    this.badWrites = 0;
  }

  /**
   * @param {number} x A whole number, perhaps outside.
   * @param {number} y
   * @return {number} Where that texel starts in `data`: the nearest one's,
   *     outside; or, repeating, the one it wraps round to.
   */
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

  /**
   * @param {number} x Across, in texels; any number.
   * @param {number} y Up.
   * @return {!Vec4} The texel that holds that point.
   */
  read(x, y) {
    const i = this.indexOf(Math.floor(x), Math.floor(y));
    const d = this.data;
    return new Vec4(d[i], d[i + 1], d[i + 2], d[i + 3]);
  }

  /**
   * @param {number} x A texel inside.
   * @param {number} y
   * @param {number} r
   * @param {number} g
   * @param {number} b
   * @param {number} a
   */
  write(x, y, r, g, b, a) {
    const i = (y * this.width + x) * 4;
    const lanes = [r, g, b, a];
    for (let lane = 0; lane < 4; lane++) {
      let v = lanes[lane];
      if (!Number.isFinite(v)) {
        this.badWrites++;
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

  /**
   * @param {number} u 0 to 1 across.
   * @param {number} v 0 to 1 up.
   * @return {!Vec4} What is there: the texel's, or mixed from the four
   *     about it.
   */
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

  /**
   * @param {!Uint8ClampedArray} bytes RGBA, the top row first, as a canvas
   *     gives them.
   * @param {number} width
   * @param {number} height
   * @return {!Texture} Those pixels, each lane 0 to 1.
   */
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

/**
 * @param {*} v A point's lanes: a vec2, or what `place` answers as `at`.
 * @return {!Vec2}
 */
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

/**
 * @param {*} v What `place` answers as `a` or `b`: a number, a vector, or
 *     nothing.
 * @return {!Array<number>} Four lanes, 0 where it has none.
 */
function fourOf(v) {
  const lanes = v === undefined ? [] : lanesOf(v);
  return [lanes[0] ?? 0, lanes[1] ?? 0, lanes[2] ?? 0, lanes[3] ?? 0];
}

/**
 * @param {!Object} a One corner, in the target's pixels.
 * @param {!Object} b The next.
 * @param {number} x A point.
 * @param {number} y
 * @return {number} Twice the area of the triangle a, b, point: above 0
 *     where the point is left of the way from a to b.
 */
function sideOf(a, b, x, y) {
  return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
}

/**
 * @param {!Object} a One end of a triangle's side.
 * @param {!Object} b The other.
 * @return {boolean} Whether a pixel whose middle is on that side belongs
 *     to this triangle and not to the one across it: true for one way
 *     along a side, false for the other.
 */
function ownsSide(a, b) {
  return b.y < a.y || (b.y === a.y && b.x < a.x);
}

/** One shader's passes, run on the CPU. */
export class Engine {
  /**
   * @param {{scene: !Texture, size: !Array<number>,
   *     values: (!Object<string, number>|undefined),
   *     still: (number|undefined)}} options The Svg under the shader, one
   *     texel a pixel of the target; the window, in points; what the mod
   *     has set its `values` to; 1 under Reduce Motion.
   */
  constructor({scene, size, values = {}, still = 0}) {
    /** @private @const */
    this.scene_ = scene;
    /** @private @const */
    this.set_ = values;
    /** @private {!Array<!Object>} What `shader` was given. */
    this.passes_ = [];
    /** Frames a second, as the shader asks. */
    this.fps = 30;
    /** @private What shows over the Svg, premultiplied. Open: lanes are
     * held to 0..1 after every draw, as an 8-bit target holds them, but
     * not cut to 8 bits. */
    this.picture_ = new Texture(scene.width, scene.height, {
      depth: DEPTH.unit,
    });
    /** @private How `dx` and `dy` are answered now (`DERIVING`). */
    this.deriving_ = DERIVING.none;
    /** @private Whether the pixel being probed asked for a change. */
    this.isAsked_ = false;
    /** @private What each call asked about, at the next pixel across. */
    this.across_ = [];
    /** @private The same, at the next pixel up. */
    this.up_ = [];
    /** @private Where the next call's is kept. */
    this.kept_ = this.across_;
    /** @private Which call this is, in the pixel being shaded. */
    this.call_ = 0;
    /** What went on that a reader should know of, each counted. */
    this.notes = {};
    /** How long each pass took in the last frame, in milliseconds. */
    this.timings = [];

    const sceneOf = {sample: uv => this.sample_(scene, uv)};
    /** The module a shader imports as 'claude-code/shader'. The frame's
     * numbers in it change as the engine runs. */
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

  /**
   * @param {string} what Something to tell the reader of.
   * @param {number=} times How often it happened.
   * @private
   */
  note_(what, times = 1) {
    this.notes[what] = (this.notes[what] ?? 0) + times;
  }

  /**
   * @param {!Texture} texture
   * @param {*} uv
   * @return {!Vec4}
   * @private
   */
  sample_(texture, uv) {
    if (uv instanceof Vec2) {
      return texture.sample(uv.x, uv.y);
    }
    const at = vec2Of(uv);
    return texture.sample(at.x, at.y);
  }

  /**
   * @param {!Object<string, !Array<number>>} ranges Each name's low and
   *     high.
   * @return {!Object<string, number>} Each as the mod set it (or 0), held
   *     to its range. Open: the app eases a value and keeps it to 10 bits;
   *     here it is what was given.
   * @private
   */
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

  /**
   * @param {!Object} options As the language's `buffer` takes them.
   * @param {(function(!Object): *)=} body Each texel's colour.
   * @return {!Object} The buffer: a pass, and what a shader reads.
   * @private
   */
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
      // reading gives the last write: a body writes `next`, then they swap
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

  /**
   * @param {!Object} options As the language's `shapes` takes them.
   * @param {function(number, number): !Object} place
   * @param {function(!Object): *} paint
   * @return {!Object} The pass.
   * @private
   */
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

  /**
   * `dx`, `dy` or `fwidth`, by shading the next pixel across and up and
   * matching each call there with the same call here, in order. So a call
   * made on one branch only may meet the wrong one (noted when the numbers
   * of calls differ); and the change of something that itself comes from
   * a `dx` is taken as if that `dx` were 0 at the neighbours.
   * @param {*} v What is asked about.
   * @param {number} way 0 across, 1 up, 2 both added without sign.
   * @return {*} Its change to the next pixel.
   * @private
   */
  derive_(v, way) {
    const pass = this.shading_;
    switch (this.deriving_) {
      case DERIVING.none:
        throw new Error('dx, dy and fwidth are for a pixel being painted');
      case DERIVING.probing:
        this.isAsked_ = true;
        break;
      case DERIVING.keeping:
        this.kept_[this.call_++] = v;
        break;
      default: {
        const i = this.call_++;
        const {sub, add} = OPERATORS;
        const across = () => sub(this.across_[i] ?? v, v);
        const up = () => sub(this.up_[i] ?? v, v);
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

  /**
   * Runs a pass's colour function for one pixel, and its neighbours first
   * where the pass asks for `dx` or `dy`.
   * @param {!Object} pass
   * @param {function(!Object): *} color
   * @param {function(number, number): !Object} spotAt What the function is
   *     given at a pixel; also one past the target's edge.
   * @param {number} x The pixel, across.
   * @param {number} y Up.
   * @return {!Vec4} Its colour.
   * @private
   */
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
      [this.across_, this.up_].forEach((kept, way) => {
        kept.length = 0;
        if (derives[way]) {
          this.kept_ = kept;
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

  /**
   * @param {!Texture} target
   * @param {number} x A pixel of it, or one past its edge.
   * @param {number} y
   * @return {!Object} The language's `Pixel` there. Also sets the frame's
   *     own `pixel`.
   * @private
   */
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

  /**
   * @param {!Object} pass A buffer with a body.
   * @private
   */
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

  /**
   * @param {!Object} pass The picture.
   * @private
   */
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

  /**
   * @param {!Texture} target
   * @param {number} x A pixel of it.
   * @param {number} y
   * @param {!Vec4} c A premultiplied colour.
   * @param {string} blend 'over' or 'add'.
   * @private
   */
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

  /**
   * @param {!Object} pass A shapes pass.
   * @param {!Texture} target
   * @param {number} vertex
   * @param {number} instance
   * @return {!Object} Where `place` puts that vertex, in the target's
   *     pixels, with its `a`, `b`, size and 1 / w; or that it is hidden.
   * @private
   */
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
    // Open: a vertex behind the eye, or whose z is outside -w..w, hides
    // its shapes whole; a GPU would cut them at that edge instead.
    if (!(w > 0) || Math.abs(z) > w) {
      return {isHidden: true};
    }
    return {
      isHidden: false,
      x: (at[0] / w + 1) * 0.5 * target.width,
      y: (at[1] / w + 1) * 0.5 * target.height,
      perW: 1 / w,
      a: fourOf(placed.a),
      b: fourOf(placed.b),
      size: Math.min(64, Math.max(1, numberOf(placed.size ?? 1))),
    };
  }

  /**
   * Paints one pixel of a shape.
   * @param {!Object} pass
   * @param {!Texture} target
   * @param {number} x
   * @param {number} y
   * @param {function(number, number): !Object} spotAt
   * @private
   */
  paint_(pass, target, x, y, spotAt) {
    const c = this.shade_(pass, pass.paint, spotAt, x, y);
    this.blend_(target, x, y, c, pass.blend);
  }

  /**
   * Fills a triangle: every pixel whose middle is in it, and on a side
   * shared with another only once.
   * @param {!Object} pass
   * @param {!Texture} target
   * @param {!Array<!Object>} corners Three vertices, none hidden.
   * @private
   */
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
    const isFlat = p.perW === q.perW && q.perW === r.perW;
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
        // seen at a slant: each corner counts for less the further it is
        shares[0] *= p.perW;
        shares[1] *= q.perW;
        shares[2] *= r.perW;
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

  /**
   * Draws a point: a square of its size about its place.
   * @param {!Object} pass
   * @param {!Texture} target
   * @param {!Object} v A vertex, not hidden.
   * @private
   */
  point_(pass, target, v) {
    const half = v.size / 2;
    const a = new Vec4(...v.a);
    const b = new Vec4(...v.b);
    // Open: `coord` is taken with y up, as every other place is.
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

  /**
   * Draws a line one pixel thick, a pixel for each step along its longer
   * way; `a` and `b` go from one end's to the other's.
   * @param {!Object} pass
   * @param {!Texture} target
   * @param {!Object} from A vertex, not hidden.
   * @param {!Object} to The other.
   * @private
   */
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

  /**
   * @param {!Object} pass A shapes pass.
   * @private
   */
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

  /**
   * Runs every pass, in order, for one frame.
   * @param {{time: number, dt: number, frame: number,
   *     isFirst: boolean}} at Seconds since the start, and since the last
   *     frame; which frame; whether it is the first.
   */
  run({time, dt, frame, isFirst}) {
    Object.assign(this.api, {time, dt, frame, first: isFirst, fresh: isFirst});
    // Open: the picture starts each frame clear, and the `picture` pass
    // writes all of it, whatever was drawn on it before.
    this.picture_.data.fill(0);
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
    const bad = textures.reduce((sum, t) => sum + t.badWrites, 0);
    textures.forEach(t => {
      t.badWrites = 0;
    });
    if (bad > 0) {
      this.note_('lanes written as NaN or infinite (kept as 0)', bad);
    }
  }

  /**
   * @return {!Uint8ClampedArray} The frame as the window shows it: the
   *     picture over the Svg, as RGBA, the top row first.
   */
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
