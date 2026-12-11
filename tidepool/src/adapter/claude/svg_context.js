import {composeTransforms} from './transform.js';

const TAU = Math.PI * 2;

const MOST_ARC_PIECE = Math.PI;

const MIN_SHARED_LENGTH = 40;

const DOT_RADIUS = 1.6;

const DOT_ROUNDNESS = 0.35;

const DOT_WIDTH_FROM = 1.5;

const TRANSFORM_PLACES = 3;

const DEFAULT_TEXT_WEIGHT = 800;

const DEFAULT_TEXT_SIZE = 12;

function withoutLeadingZero(value) {
  return String(value).replace(/^(-?)0\./, '$1.');
}

function num(value, isWhole = false) {
  const rounded = isWhole ? Math.round(value) : Math.round(value * 10) / 10;
  return withoutLeadingZero(Object.is(rounded, -0) ? 0 : rounded);
}

function shortestColor(color) {
  const parts = /^rgba?\(([^)]+)\)$/.exec(color);
  let hash = color;
  if (parts) {
    const [r, g, b, a = 1] = parts[1].split(',').map(Number);
    const hex = value =>
      Math.max(0, Math.min(255, Math.round(value)))
        .toString(16)
        .padStart(2, '0');
    hash = '#' + hex(r) + hex(g) + hex(b) + (a < 1 ? hex(a * 255) : '');
  }
  const pairs = /^#(.)\1(.)\2(.)\3(?:(.)\4)?$/.exec(hash);
  return pairs ? '#' + pairs.slice(1).join('') : hash;
}

function row(numbers) {
  let text = '';
  for (const number of numbers) {
    text += (text && number[0] !== '-' ? ' ' : '') + number;
  }
  return text;
}

function shortenPath(data) {
  const tokens = data.match(/[MLQCAZhv]|-?\d*\.?\d+(?:e-?\d+)?/g);
  if (!tokens) {
    return data;
  }
  let next = 0;
  const take = count => {
    next += count;
    return tokens.slice(next - count, next).map(parseFloat);
  };
  let penX = 0;
  let penY = 0;
  let subpathX = 0;
  let subpathY = 0;
  let text = '';
  let impliedCommand = '';
  const write = (command, numbers) => {
    const body = row(numbers);
    text +=
      command === impliedCommand
        ? (body[0] === '-' ? '' : ' ') + body
        : command + body;
    impliedCommand = {M: 'L', m: 'l'}[command] || command;
  };
  const shorter = (command, fromOrigin, fromPen, head = []) => {
    const far = [...head, ...fromOrigin.map(value => num(value))];
    const near = [...head, ...fromPen.map(value => num(value))];
    if (row(near).length <= row(far).length) {
      write(command.toLowerCase(), near);
    } else {
      write(command, far);
    }
  };
  while (next < tokens.length) {
    const command = tokens[next++];
    if (command === 'Z') {
      text += 'z';
      impliedCommand = '';
      penX = subpathX;
      penY = subpathY;
    } else if (command === 'h' || command === 'v') {
      const [length] = take(1);
      write(command, [num(length)]);
      penX += command === 'h' ? length : 0;
      penY += command === 'v' ? length : 0;
    } else if (command === 'A') {
      const [rx, ry, turn, large, sweep, toX, toY] = take(7);
      const head = [num(rx), num(ry), num(turn), String(large), String(sweep)];
      shorter('A', [toX, toY], [toX - penX, toY - penY], head);
      penX = toX;
      penY = toY;
    } else {
      const points = take({M: 2, L: 2, Q: 4, C: 6}[command]);
      const [toX, toY] = points.slice(-2);
      if (command === 'M' && !text) {
        write('M', [num(toX), num(toY)]);
      } else if (command === 'L' && num(toY) === num(penY)) {
        shorter('H', [toX], [toX - penX]);
      } else if (command === 'L' && num(toX) === num(penX)) {
        shorter('V', [toY], [toY - penY]);
      } else {
        const fromPen = points.map((value, i) => value - (i % 2 ? penY : penX));
        shorter(command, points, fromPen);
      }
      penX = toX;
      penY = toY;
      if (command === 'M') {
        subpathX = penX;
        subpathY = penY;
      }
    }
  }
  return text;
}

function fuseOutlines(marks) {
  const fused = [];
  for (const mark of marks) {
    const last = fused[fused.length - 1];
    const isOutline =
      last &&
      last.shape &&
      last.shape === mark.shape &&
      last.fill &&
      !last.stroke &&
      mark.stroke &&
      !mark.fill &&
      !last.look &&
      !mark.look;
    if (isOutline) {
      fused[fused.length - 1] = {...last, stroke: mark.stroke};
    } else {
      fused.push(mark);
    }
  }
  return fused;
}

function gatherDots(marks) {
  const ready = [];
  for (let from = 0; from < marks.length;) {
    const mark = marks[from];
    if (!mark.dot) {
      ready.push({
        shape: mark.shape,
        paint: mark.fill + mark.stroke + mark.look,
      });
      from++;
      continue;
    }
    const dots = new Map();
    for (; from < marks.length && marks[from].dot; from++) {
      const paint = marks[from].stroke + marks[from].look;
      dots.set(paint, (dots.get(paint) || '') + marks[from].dot);
    }
    for (const [paint, data] of dots) {
      ready.push({shape: `path d="${shortenPath(data)}"`, paint});
    }
  }
  return ready;
}

const MIN_RUN = 3;

function writeMarks(painted) {
  const marks = gatherDots(fuseOutlines(painted));
  let text = '';
  for (let from = 0; from < marks.length;) {
    let to = from + 1;
    while (to < marks.length && marks[to].paint === marks[from].paint) {
      to++;
    }
    const run = marks.slice(from, to);
    text +=
      run.length < MIN_RUN
        ? run.map(mark => `<${mark.shape}${mark.paint}/>`).join('')
        : `<g${run[0].paint}>` +
          run.map(mark => `<${mark.shape}/>`).join('') +
          '</g>';
    from = to;
  }
  return text;
}

export const ROOT_ATTRIBUTES =
  'fill="none" stroke-linecap="round" stroke-linejoin="round"';

class SvgGradient {
  constructor(tag, geometry) {
    this.tag = tag;
    this.geometry = geometry;
    this.stops = [];
    this.id = null;
  }

  addColorStop(offset, color) {
    const percent = num(offset * 100);
    const at = percent === '100' ? '1' : percent + '%';
    this.stops.push(
      `<stop${offset === 0 ? '' : ` offset="${at}"`}` +
        ` stop-color="${shortestColor(color)}"/>`,
    );
  }
}

class SvgDocument {
  constructor() {
    this.defs = [];
    this.ids = 0;
    this.kept = new Set();
    this.shapes_ = new Map();
    this.gradients_ = new Map();
  }

  gradient(tag, content) {
    const key = tag + content;
    let id = this.gradients_.get(key);
    if (!id) {
      id = this.nextId('g');
      this.gradients_.set(key, id);
      this.defs.push(`<${tag} id="${id}" ${content}</${tag}>`);
    }
    return id;
  }

  count(content) {
    const shape = this.shapes_.get(content) || {count: 0, id: null};
    shape.count++;
    this.shapes_.set(content, shape);
  }

  write(transform, content) {
    const shape = this.shapes_.get(content);
    if (!shape || shape.count < 2 || content.length < MIN_SHARED_LENGTH) {
      return transform ? `<g${transform}>${content}</g>` : content;
    }
    if (!shape.id) {
      shape.id = this.nextId('s');
      this.defs.push(`<g id="${shape.id}">${content}</g>`);
    }
    return `<use href="#${shape.id}"${transform}/>`;
  }

  sequel() {
    const next = new SvgDocument();
    next.ids = this.ids;
    next.kept = new Set(this.kept);
    return next;
  }

  nextId(prefix) {
    return prefix + (this.ids++).toString(36);
  }
}

export class SvgContext {
  constructor(doc = new SvgDocument()) {
    this.doc = doc;
    this.out_ = [];
    this.stack_ = [];
    this.path_ = '';
    this.round_ = null;
    this.matrix_ = [1, 0, 0, 1, 0, 0];
    this.open_ = null;
    this.clips_ = 0;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this.filter = 'none';
    this.font = '';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
  }

  layer() {
    return new SvgContext(this.doc);
  }

  sequel() {
    return new SvgContext(this.doc.sequel());
  }

  body() {
    this.group_(null);
    const written = this.out_.map(piece => {
      if (typeof piece === 'string') {
        return piece;
      }
      return piece.layer
        ? piece.layer.body()
        : this.doc.write(piece.transform, piece.content);
    });
    return written.join('') + '</g>'.repeat(this.openClips_());
  }

  defs() {
    return this.doc.defs.join('');
  }

  openClips_() {
    return this.stack_.reduce((sum, saved) => sum + saved.clips, this.clips_);
  }

  save() {
    this.stack_.push({
      matrix: this.matrix_,
      clips: this.clips_,
      fillStyle: this.fillStyle,
      strokeStyle: this.strokeStyle,
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      lineJoin: this.lineJoin,
      globalAlpha: this.globalAlpha,
      globalCompositeOperation: this.globalCompositeOperation,
      filter: this.filter,
    });
    this.clips_ = 0;
  }

  restore() {
    const saved = this.stack_.pop();
    if (!saved) {
      return;
    }
    this.group_(null);
    this.out_.push('</g>'.repeat(this.clips_));
    this.matrix_ = saved.matrix;
    this.clips_ = saved.clips;
    this.fillStyle = saved.fillStyle;
    this.strokeStyle = saved.strokeStyle;
    this.lineWidth = saved.lineWidth;
    this.lineCap = saved.lineCap;
    this.lineJoin = saved.lineJoin;
    this.globalAlpha = saved.globalAlpha;
    this.globalCompositeOperation = saved.globalCompositeOperation;
    this.filter = saved.filter;
  }

  translate(x, y) {
    this.matrix_ = composeTransforms(this.matrix_, [1, 0, 0, 1, x, y]);
  }

  scale(x, y) {
    this.matrix_ = composeTransforms(this.matrix_, [x, 0, 0, y, 0, 0]);
  }

  rotate(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.matrix_ = composeTransforms(this.matrix_, [cos, sin, -sin, cos, 0, 0]);
  }

  setTransform(a, b, c, d, e, f) {
    this.matrix_ = [a, b, c, d, e, f];
  }

  beginPath() {
    this.path_ = '';
  }

  moveTo(x, y) {
    this.path_ += `M${this.n_(x)} ${this.n_(y)}`;
  }

  lineTo(x, y) {
    this.path_ += `${this.path_ ? 'L' : 'M'}${this.n_(x)} ${this.n_(y)}`;
  }

  quadraticCurveTo(cx, cy, x, y) {
    this.path_ += `Q${this.n_(cx)} ${this.n_(cy)} ${this.n_(x)} ${this.n_(y)}`;
  }

  bezierCurveTo(ax, ay, bx, by, x, y) {
    this.path_ += `C${this.n_(ax)} ${this.n_(ay)} ${this.n_(bx)} ${this.n_(by)} ${this.n_(x)} ${this.n_(y)}`;
  }

  closePath() {
    this.path_ += 'Z';
  }

  rect(x, y, w, h) {
    this.path_ += `M${this.n_(x)} ${this.n_(y)}h${this.n_(w)}v${this.n_(h)}h${this.n_(-w)}Z`;
  }

  arc(x, y, r, from, to, counter) {
    this.ellipse(x, y, r, r, 0, from, to, counter);
  }

  ellipse(x, y, rx, ry, rotation, from, to, counter) {
    const wasEmpty = !this.path_;
    const wrap = angle => ((angle % TAU) + TAU) % TAU;
    const span = counter ? from - to : to - from;
    const sweep = (counter ? -1 : 1) * (span >= TAU ? TAU : wrap(span));
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const at = angle => {
      const px = rx * Math.cos(angle);
      const py = ry * Math.sin(angle);
      return `${this.n_(x + px * cos - py * sin)} ${this.n_(y + px * sin + py * cos)}`;
    };
    const turn = this.n_((rotation * 180) / Math.PI);
    const flag = sweep >= 0 ? 1 : 0;
    this.path_ += `${this.path_ ? 'L' : 'M'}${at(from)}`;
    const pieces = Math.max(
      1,
      Math.ceil(Math.abs(sweep) / MOST_ARC_PIECE - 0.001),
    );
    for (let i = 1; i <= pieces; i++) {
      const end = at(from + (sweep * i) / pieces);
      this.path_ += `A${this.n_(rx)} ${this.n_(ry)} ${turn} 0 ${flag} ${end}`;
    }
    const isWhole = wasEmpty && Math.abs(sweep) === TAU && !rotation;
    this.round_ = isWhole ? {path: this.path_, x, y, rx, ry} : null;
  }

  fill() {
    this.emit_(this.path_, false);
  }

  stroke() {
    this.emit_(this.path_, true);
  }

  fillRect(x, y, w, h) {
    const n = value => this.n_(value);
    this.emit_(`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`, false);
  }

  strokeRect(x, y, w, h) {
    const n = value => this.n_(value);
    this.emit_(`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`, true);
  }

  clearRect() {}

  clip() {
    const id = this.doc.nextId('c');
    this.doc.defs.push(
      `<clipPath id="${id}"><path d="${shortenPath(this.path_)}"` +
        `${this.transform_()}/></clipPath>`,
    );
    this.group_(null);
    this.out_.push(`<g clip-path="url(#${id})">`);
    this.clips_++;
  }

  drawImage(layer) {
    this.group_(null);
    this.out_.push({layer});
  }

  use(id, attributes = '') {
    this.group_(null);
    this.out_.push(
      `<use href="#${id}"${this.opacity_()}${this.transform_()}${attributes}/>`,
    );
  }

  copy(id, attributes = '') {
    this.group_(null);
    this.out_.push(`<use href="#${id}"${attributes}/>`);
  }

  open(attributes) {
    this.group_(null);
    this.out_.push(`<g${attributes}>`);
  }

  close() {
    this.group_(null);
    this.out_.push('</g>');
  }

  define(id, draw) {
    if (this.doc.kept.has(id)) {
      return false;
    }
    this.doc.kept.add(id);
    const layer = this.layer();
    draw(layer);
    this.doc.defs.push(`<g id="${id}">${layer.body()}</g>`);
    return true;
  }

  fillText(text, x, y) {
    this.text_(text, x, y, ` fill="${this.paint_(this.fillStyle)}"`);
  }

  strokeText(text, x, y) {
    const paint =
      ` stroke="${this.paint_(this.strokeStyle)}"` +
      ` stroke-width="${num(this.lineWidth)}"`;
    this.text_(text, x, y, paint);
  }

  text_(text, x, y, paint) {
    const anchor = {center: 'middle', right: 'end', end: 'end'}[this.textAlign];
    const [, weight, size, family] =
      /(?:(\d+)\s+)?(\d+(?:\.\d+)?)px\s*(.*)$/.exec(this.font) || [
        0,
        '',
        DEFAULT_TEXT_SIZE,
        '',
      ];
    const safe = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    this.group_(null);
    this.out_.push(
      `<text x="${num(x)}" y="${num(y)}" font-size="${size}"` +
        ` font-weight="${weight || DEFAULT_TEXT_WEIGHT}"` +
        (family ? ` font-family="${family.replace(/"/g, "'")}"` : '') +
        paint +
        (anchor ? ` text-anchor="${anchor}"` : '') +
        `${this.opacity_()}${this.transform_()}>${safe}</text>`,
    );
  }

  createLinearGradient(x0, y0, x1, y1) {
    return new SvgGradient(
      'linearGradient',
      `x1="${num(x0)}" y1="${num(y0)}" x2="${num(x1)}" y2="${num(y1)}"`,
    );
  }

  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    return new SvgGradient(
      'radialGradient',
      `cx="${num(x1)}" cy="${num(y1)}" r="${num(r1)}" ` +
        `fx="${num(x0)}" fy="${num(y0)}" fr="${num(r0)}"`,
    );
  }

  paint_(style) {
    if (!(style instanceof SvgGradient)) {
      return shortestColor(style);
    }
    if (!style.id) {
      style.id = this.doc.gradient(
        style.tag,
        `gradientUnits="userSpaceOnUse" ${style.geometry}>` +
          style.stops.join(''),
      );
    }
    return `url(#${style.id})`;
  }

  strokeAttributes_(path, isRound) {
    const isClosed = /Z$/.test(path) && path.lastIndexOf('M') === 0;
    const segments = (path.match(/[LQCAhv]/g) || []).length;
    const hasEnds = !isRound && !isClosed;
    const hasCorners = !isRound && (segments > 1 || path.includes('Z'));
    const cap =
      this.lineCap === 'round' || !hasEnds
        ? ''
        : ` stroke-linecap="${this.lineCap}"`;
    const join =
      this.lineJoin === 'round' || !hasCorners
        ? ''
        : ` stroke-linejoin="${this.lineJoin}"`;
    return (
      ` stroke="${this.paint_(this.strokeStyle)}"` +
      ` stroke-width="${num(this.lineWidth)}"${cap}${join}`
    );
  }

  n_(value) {
    return num(value, this.isUnscaled_());
  }

  isUnscaled_() {
    const m = this.matrix_;
    return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1;
  }

  group_(transform) {
    if (this.open_ && this.open_.transform === transform) {
      return this.open_;
    }
    if (this.open_) {
      this.open_.content = writeMarks(this.open_.marks);
      this.doc.count(this.open_.content);
    }
    this.open_ = transform === null ? null : {transform, marks: []};
    if (this.open_) {
      this.out_.push(this.open_);
    }
    return this.open_;
  }

  transform_() {
    const m = this.matrix_;
    const isIdentity =
      m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && !m[4] && !m[5];
    if (isIdentity) {
      return '';
    }
    const places = 10 ** TRANSFORM_PLACES;
    const [a, b, c, d, x, y] = m.map(
      cell => Math.round(cell * places) / places,
    );
    const matrix = `matrix(${[a, b, c, d, x, y].map(withoutLeadingZero).join(' ')})`;
    if (b || c) {
      return ` transform="${matrix}"`;
    }
    const translation =
      x || y
        ? `translate(${withoutLeadingZero(x)}${y ? ' ' + withoutLeadingZero(y) : ''})`
        : '';
    const scaling =
      a === 1 && d === 1
        ? ''
        : `scale(${withoutLeadingZero(a)}${a === d ? '' : ' ' + withoutLeadingZero(d)})`;
    const unturned = translation + scaling;
    if (!unturned) {
      return '';
    }
    return ` transform="${unturned.length < matrix.length ? unturned : matrix}"`;
  }

  opacity_() {
    const alpha = this.globalAlpha;
    return alpha < 0.999 ? ` opacity="${Math.round(alpha * 100) / 100}"` : '';
  }

  shape_(path) {
    const round = this.round_;
    if (!round || round.path !== path) {
      return `path d="${shortenPath(path)}"`;
    }
    const at = `cx="${this.n_(round.x)}" cy="${this.n_(round.y)}"`;
    const rx = num(round.rx);
    const ry = num(round.ry);
    return rx === ry
      ? `circle ${at} r="${rx}"`
      : `ellipse ${at} rx="${rx}" ry="${ry}"`;
  }

  isDot_(path) {
    const round = this.round_;
    return (
      !!round &&
      round.path === path &&
      this.isUnscaled_() &&
      round.rx <= DOT_RADIUS &&
      round.ry <= DOT_RADIUS &&
      round.rx + round.ry >= DOT_WIDTH_FROM &&
      Math.abs(round.rx - round.ry) <= DOT_ROUNDNESS + 1e-9
    );
  }

  emit_(path, isStroke) {
    if (!path) {
      return;
    }
    const blend =
      this.globalCompositeOperation === 'lighter'
        ? ' style="mix-blend-mode:screen"'
        : '';
    const mark = {
      shape: '',
      dot: '',
      fill: '',
      stroke: '',
      look: this.opacity_() + blend,
    };
    const isRound = !!this.round_ && this.round_.path === path;
    if (isStroke) {
      mark.shape = this.shape_(path);
      mark.stroke = this.strokeAttributes_(path, isRound);
    } else if (this.isDot_(path)) {
      const round = this.round_;
      mark.dot = `M${this.n_(round.x)} ${this.n_(round.y)}h0`;
      mark.stroke =
        ` stroke="${this.paint_(this.fillStyle)}"` +
        ` stroke-width="${num(round.rx + round.ry)}"`;
    } else {
      mark.shape = this.shape_(path);
      mark.fill = ` fill="${this.paint_(this.fillStyle)}"`;
    }
    this.group_(this.transform_()).marks.push(mark);
  }
}
