/**
 * @fileoverview A stand-in for a canvas 2D context that writes SVG instead of
 * pixels. It answers the calls the game's painter makes and nothing more, so
 * the picture a browser canvas shows can be handed to a surface that only
 * takes markup.
 */

const TAU = Math.PI * 2;

/** Marks shorter than this cost more to share than to repeat. */
const MIN_SHARED = 80;

/**
 * @param {number} value
 * @param {boolean=} coarse Whole numbers will do.
 * @return {string} The number, short.
 */
function num(value, coarse = false) {
  const rounded = coarse ? Math.round(value) : Math.round(value * 10) / 10;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * @param {string} color A CSS colour as the painter writes it.
 * @return {string} The same colour in as few letters as SVG allows.
 */
function shorten(color) {
  const parts = /^rgba?\(([^)]+)\)$/.exec(color);
  if (!parts) {
    return color;
  }
  const [r, g, b, a = 1] = parts[1].split(',').map(Number);
  const hex = value =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return '#' + hex(r) + hex(g) + hex(b) + (a < 1 ? hex(a * 255) : '');
}

/** Marks in a row that are painted alike, fewer than this, say so each. */
const MIN_RUN = 3;

/**
 * @param {!Array<{shape: string, paint: string}>} marks
 * @return {string} The marks as elements; a run painted alike says how once.
 */
function writeMarks(marks) {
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

/**
 * What every mark is taken to have unless it says otherwise. The picture's
 * root element must carry the same.
 */
export const ROOT_ATTRIBUTES =
  'fill="none" stroke-linecap="round" stroke-linejoin="round"';

/**
 * @param {!Array<number>} m
 * @param {!Array<number>} n
 * @return {!Array<number>} m × n, as canvas composes transforms.
 */
function multiply(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/** A gradient in the making, as `createLinearGradient` hands one out. */
class SvgGradient {
  /**
   * @param {string} tag
   * @param {string} geometry Its attributes.
   */
  constructor(tag, geometry) {
    this.tag = tag;
    this.geometry = geometry;
    /** @type {!Array<string>} */
    this.stops = [];
    /** @type {?string} Set once the gradient is used. */
    this.id = null;
  }

  /**
   * @param {number} offset
   * @param {string} color
   */
  addColorStop(offset, color) {
    this.stops.push(
      `<stop offset="${num(offset * 100)}%" stop-color="${shorten(color)}"/>`,
    );
  }
}

/** Everything painted so far, shared by a context and its layers. */
class SvgDocument {
  constructor() {
    /** @type {!Array<string>} */
    this.defs = [];
    this.ids = 0;
    /** @type {!Set<string>} The ids of drawings kept for stamping. */
    this.kept = new Set();
    /** @private {!Map<string, {count: number, id: ?string}>} */
    this.shapes_ = new Map();
  }

  /**
   * Notes one more group of marks with this content.
   * @param {string} content
   */
  count(content) {
    const shape = this.shapes_.get(content) || {count: 0, id: null};
    shape.count++;
    this.shapes_.set(content, shape);
  }

  /**
   * Writes a group out: in full where it is the only one of its shape, and
   * as a reference to one shared copy where the picture repeats it.
   * @param {string} transform
   * @param {string} content
   * @return {string}
   */
  write(transform, content) {
    const shape = this.shapes_.get(content);
    if (!shape || shape.count < 2 || content.length < MIN_SHARED) {
      return transform ? `<g${transform}>${content}</g>` : content;
    }
    if (!shape.id) {
      shape.id = this.nextId('s');
      this.defs.push(`<g id="${shape.id}">${content}</g>`);
    }
    return `<use href="#${shape.id}"${transform}/>`;
  }

  /**
   * @param {string} prefix
   * @return {string} An id nothing else in the picture has.
   */
  nextId(prefix) {
    return prefix + (this.ids++).toString(36);
  }
}

/** The part of a canvas 2D context the painter uses, recorded as SVG. */
export class SvgContext {
  /** @param {!SvgDocument=} doc Shared by layers that end up in one picture. */
  constructor(doc = new SvgDocument()) {
    /** @const */
    this.doc = doc;
    /** @private {!Array<string|!Object>} Text, groups of marks, layers. */
    this.out_ = [];
    /** @private {!Array<!Object>} */
    this.stack_ = [];
    /** @private */
    this.path_ = '';
    /** @private The path so far, when it is one whole ellipse. */
    this.round_ = null;
    /** @private */
    this.matrix_ = [1, 0, 0, 1, 0, 0];
    /** @private The group of marks being written, if any. */
    this.open_ = null;
    /** @private How many clip groups this save level opened. */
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

  /** @return {!SvgContext} A blank layer whose marks join this picture. */
  layer() {
    return new SvgContext(this.doc);
  }

  /** @return {string} What has been painted, without the enclosing svg. */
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

  /** @return {string} The definitions every layer of the picture needs. */
  defs() {
    return this.doc.defs.join('');
  }

  /** @private */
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
    this.matrix_ = multiply(this.matrix_, [1, 0, 0, 1, x, y]);
  }

  scale(x, y) {
    this.matrix_ = multiply(this.matrix_, [x, 0, 0, y, 0, 0]);
  }

  rotate(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.matrix_ = multiply(this.matrix_, [cos, sin, -sin, cos, 0, 0]);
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
    // an arc cannot close on itself in SVG, so it goes round in pieces
    const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / Math.PI - 0.001));
    for (let i = 1; i <= pieces; i++) {
      const end = at(from + (sweep * i) / pieces);
      this.path_ += `A${this.n_(rx)} ${this.n_(ry)} ${turn} 0 ${flag} ${end}`;
    }
    const isWhole = wasEmpty && Math.abs(sweep) === TAU && !rotation;
    this.round_ = isWhole ? {path: this.path_, x, y, rx, ry} : null;
  }

  fill() {
    this.emit_(this.path_, ` fill="${this.paint_(this.fillStyle)}"`, '');
  }

  stroke() {
    this.emit_(this.path_, '', this.strokeAttributes_());
  }

  fillRect(x, y, w, h) {
    const n = value => this.n_(value);
    const path = `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
    this.emit_(path, ` fill="${this.paint_(this.fillStyle)}"`, '');
  }

  strokeRect(x, y, w, h) {
    const n = value => this.n_(value);
    const path = `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
    this.emit_(path, '', this.strokeAttributes_());
  }

  clearRect() {}

  clip() {
    const id = this.doc.nextId('c');
    this.doc.defs.push(
      `<clipPath id="${id}"><path d="${this.path_}"${this.transform_()}/>` +
        '</clipPath>',
    );
    this.group_(null);
    this.out_.push(`<g clip-path="url(#${id})">`);
    this.clips_++;
  }

  /**
   * Lays another layer's marks down here, as drawing a canvas onto a canvas.
   * @param {!SvgContext} layer
   */
  drawImage(layer) {
    this.group_(null);
    this.out_.push({layer});
  }

  /**
   * Stamps a copy of something kept in the definitions.
   * @param {string} id
   * @param {string=} className Styles the copy, for one that moves.
   */
  use(id, className) {
    this.group_(null);
    const stamp = `<use href="#${id}"${this.opacity_()}${this.transform_()}/>`;
    this.out_.push(className ? `<g class="${className}">${stamp}</g>` : stamp);
  }

  /**
   * Keeps a drawing in the definitions, to be stamped with `use`.
   * @param {string} id
   * @param {function(!SvgContext)} draw Paints it on a blank layer.
   * @return {boolean} Whether it was new.
   */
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
    const anchor = {center: 'middle', right: 'end', end: 'end'}[this.textAlign];
    const size = (/(\d+(?:\.\d+)?)px/.exec(this.font) || [0, 12])[1];
    const safe = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    this.group_(null);
    this.out_.push(
      `<text x="${num(x)}" y="${num(y)}" font-size="${size}" ` +
        `font-weight="800" fill="${this.paint_(this.fillStyle)}"` +
        (anchor ? ` text-anchor="${anchor}"` : '') +
        `${this.opacity_()}${this.transform_()}>${safe}</text>`,
    );
  }

  strokeText() {}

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

  /**
   * @param {string|!SvgGradient} style
   * @return {string} What a fill or stroke attribute takes.
   * @private
   */
  paint_(style) {
    if (!(style instanceof SvgGradient)) {
      return shorten(style);
    }
    if (!style.id) {
      style.id = this.doc.nextId('g');
      this.doc.defs.push(
        `<${style.tag} id="${style.id}" gradientUnits="userSpaceOnUse" ` +
          `${style.geometry}>${style.stops.join('')}</${style.tag}>`,
      );
    }
    return `url(#${style.id})`;
  }

  /** @private */
  strokeAttributes_() {
    const cap =
      this.lineCap === 'round' ? '' : ` stroke-linecap="${this.lineCap}"`;
    const join =
      this.lineJoin === 'round' ? '' : ` stroke-linejoin="${this.lineJoin}"`;
    return (
      ` stroke="${this.paint_(this.strokeStyle)}"` +
      ` stroke-width="${num(this.lineWidth)}"${cap}${join}`
    );
  }

  /**
   * A coordinate as text: whole pixels where nothing scales the drawing.
   * @private
   */
  n_(value) {
    const m = this.matrix_;
    return num(value, m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1);
  }

  /**
   * Marks that share a transform share one group; null ends the group.
   * @param {?string} transform
   * @return {?{transform: string, marks: !Array<!Object>}} The open group.
   * @private
   */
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

  /** @private */
  transform_() {
    const m = this.matrix_;
    const isIdentity =
      m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && !m[4] && !m[5];
    if (isIdentity) {
      return '';
    }
    const cells = m.map(cell => String(Math.round(cell * 1000) / 1000));
    return ` transform="matrix(${cells.join(' ')})"`;
  }

  /** @private */
  opacity_() {
    const alpha = this.globalAlpha;
    return alpha < 0.999 ? ` opacity="${Math.round(alpha * 100) / 100}"` : '';
  }

  /**
   * @param {string} path
   * @return {string} The element for it: a circle or an ellipse where the
   *     path is exactly one, which says the same in half the letters.
   * @private
   */
  shape_(path) {
    const round = this.round_;
    if (!round || round.path !== path) {
      return `path d="${path}"`;
    }
    const at = `cx="${this.n_(round.x)}" cy="${this.n_(round.y)}"`;
    const rx = num(round.rx);
    const ry = num(round.ry);
    return rx === ry
      ? `circle ${at} r="${rx}"`
      : `ellipse ${at} rx="${rx}" ry="${ry}"`;
  }

  /** @private */
  emit_(path, fill, stroke) {
    if (!path) {
      return;
    }
    const blend =
      this.globalCompositeOperation === 'lighter'
        ? ' style="mix-blend-mode:screen"'
        : '';
    this.group_(this.transform_()).marks.push({
      shape: this.shape_(path),
      paint: fill + stroke + this.opacity_() + blend,
    });
  }
}
