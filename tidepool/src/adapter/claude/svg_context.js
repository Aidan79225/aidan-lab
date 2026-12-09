/**
 * @fileoverview A stand-in for a canvas 2D context that writes SVG instead of
 * pixels. It answers the calls the game's painter makes and nothing more, so
 * the picture a browser canvas shows can be handed to a surface that only
 * takes markup.
 */

const TAU = Math.PI * 2;

/** Marks shorter than this cost more to share than to repeat. */
const MIN_SHARED = 40;

/**
 * A round fill with neither radius over this is a speck, and may be written
 * as a dot: a line of no length with round ends, which takes fewer letters
 * and can share one path with the specks beside it.
 */
const DOT_RADIUS = 1.6;

/** A dot is a circle, so a speck's radii may differ by no more than this. */
const DOT_ROUNDNESS = 0.35;

/** A speck narrower than this stays as it is: so fine a dot comes out faint. */
const DOT_WIDTH_FROM = 1.5;

/**
 * @param {number|string} value A number, or one already written out.
 * @return {string} The same without the zero before its decimal point.
 */
function bare(value) {
  return String(value).replace(/^(-?)0\./, '$1.');
}

/**
 * @param {number} value
 * @param {boolean=} coarse Whole numbers will do.
 * @return {string} The number, short.
 */
function num(value, coarse = false) {
  const rounded = coarse ? Math.round(value) : Math.round(value * 10) / 10;
  return bare(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * @param {string} color A CSS colour as the painter writes it.
 * @return {string} The same colour in as few letters as SVG allows.
 */
function shorten(color) {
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
  // #aabbcc is #abc, and #aabbccdd is #abcd, to the last bit
  const pairs = /^#(.)\1(.)\2(.)\3(?:(.)\4)?$/.exec(hash);
  return pairs ? '#' + pairs.slice(1).join('') : hash;
}

/**
 * @param {!Array<string>} numbers
 * @return {string} The numbers in a row: a minus sign parts two well enough.
 */
function row(numbers) {
  let text = '';
  for (const number of numbers) {
    text += (text && number[0] !== '-' ? ' ' : '') + number;
  }
  return text;
}

/**
 * Says the same path in fewer letters. Each segment is measured from where
 * the last one ended when that is shorter, a level or upright line says only
 * how far it goes, and a command that comes again is not named again. It
 * works from the numbers as already rounded, so nothing drifts.
 * @param {string} data Path data as the context writes it: M, L, Q, C, A and
 *     Z with numbers as they stand, h and v measured from the pen.
 * @return {string}
 */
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
  // where the pen is, and where its subpath began
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let text = '';
  // the command a bare row of numbers would be read as
  let implied = '';
  const write = (command, numbers) => {
    const body = row(numbers);
    text +=
      command === implied
        ? (body[0] === '-' ? '' : ' ') + body
        : command + body;
    implied = {M: 'L', m: 'l'}[command] || command;
  };
  /**
   * Writes a segment whichever way is shorter: under the capital letter with
   * its numbers as they stand, or under the small one from the pen.
   * @param {string} command The capital letter.
   * @param {!Array<number>} fromOrigin
   * @param {!Array<number>} fromPen
   * @param {!Array<string>=} head What reads the same either way.
   */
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
      implied = '';
      x = startX;
      y = startY;
    } else if (command === 'h' || command === 'v') {
      const [length] = take(1);
      write(command, [num(length)]);
      x += command === 'h' ? length : 0;
      y += command === 'v' ? length : 0;
    } else if (command === 'A') {
      const [rx, ry, turn, large, sweep, toX, toY] = take(7);
      const head = [num(rx), num(ry), num(turn), String(large), String(sweep)];
      shorter('A', [toX, toY], [toX - x, toY - y], head);
      x = toX;
      y = toY;
    } else {
      const points = take({M: 2, L: 2, Q: 4, C: 6}[command]);
      const [toX, toY] = points.slice(-2);
      if (command === 'M' && !text) {
        write('M', [num(toX), num(toY)]);
      } else if (command === 'L' && num(toY) === num(y)) {
        shorter('H', [toX], [toX - x]);
      } else if (command === 'L' && num(toX) === num(x)) {
        shorter('V', [toY], [toY - y]);
      } else {
        const fromPen = points.map((value, i) => value - (i % 2 ? y : x));
        shorter(command, points, fromPen);
      }
      x = toX;
      y = toY;
      if (command === 'M') {
        startX = x;
        startY = y;
      }
    }
  }
  return text;
}

/**
 * A mark on its way to being an element. `shape` is the element without its
 * paint; a dot has none, and `dot` is its path data instead. `look` is the
 * opacity and blending.
 * @typedef {{shape: string, dot: string, fill: string, stroke: string,
 *     look: string}} Mark
 */

/**
 * @param {!Array<!Mark>} marks
 * @return {!Array<!Mark>} The same, with a shape that is filled and then
 *     outlined made one mark. A see-through or blended pair stays two: as
 *     one element it would no longer show the fill through the outline.
 */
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

/**
 * @param {!Array<!Mark>} marks
 * @return {!Array<{shape: string, paint: string}>} The marks ready to write.
 *     Dots in a row that are painted alike become one path, whatever order
 *     the colours came in: they are too small for that to show.
 */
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
    /** @type {!Map<string, string>} Path data, by paint. */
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

/** Marks in a row that are painted alike, fewer than this, say so each. */
const MIN_RUN = 3;

/**
 * @param {!Array<!Mark>} painted The marks as the painter made them.
 * @return {string} The marks as elements; a run painted alike says how once.
 */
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
    // a stop is at the start unless it says otherwise, and 1 is the end
    const percent = num(offset * 100);
    const at = percent === '100' ? '1' : percent + '%';
    this.stops.push(
      `<stop${offset === 0 ? '' : ` offset="${at}"`}` +
        ` stop-color="${shorten(color)}"/>`,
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
    /** @private {!Map<string, string>} The id of each gradient written. */
    this.gradients_ = new Map();
  }

  /**
   * @param {string} tag
   * @param {string} content The gradient's attributes and stops.
   * @return {string} The id of a gradient like this: one the picture already
   *     has where there is one, since two that read alike paint alike.
   */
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
   * @return {!SvgDocument} A blank one for a picture that goes inside this
   *     one, once this one is written: its ids go on from this one's, it
   *     knows the drawings this one keeps, and its definitions are its own.
   */
  sequel() {
    const next = new SvgDocument();
    next.ids = this.ids;
    next.kept = new Set(this.kept);
    return next;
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

  /**
   * @return {!SvgContext} A blank context for a picture to lay inside this
   *     one, which must have been written first (`body`): it may stamp what
   *     this one keeps and copy its groups, and what it defines is its own
   *     (`defs`), so that this picture stays letter for letter as it was.
   */
  sequel() {
    return new SvgContext(this.doc.sequel());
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
   * @param {string=} attributes More for the copy to carry, each with a
   *     space before it: how it moves, say.
   */
  use(id, attributes = '') {
    this.group_(null);
    this.out_.push(
      `<use href="#${id}"${this.opacity_()}${this.transform_()}${attributes}/>`,
    );
  }

  /**
   * Stamps a copy of a group in the body, where it stands, whatever the
   * context's own transform: what it holds was placed as it was painted.
   * @param {string} id
   * @param {string=} attributes More for the copy to carry.
   */
  copy(id, attributes = '') {
    this.group_(null);
    this.out_.push(`<use href="#${id}"${attributes}/>`);
  }

  /**
   * Starts a group that what is painted next goes in, until `close`.
   * @param {string} attributes What the group carries, each with a space
   *     before it.
   */
  open(attributes) {
    this.group_(null);
    this.out_.push(`<g${attributes}>`);
  }

  /** Ends the group `open` started. */
  close() {
    this.group_(null);
    this.out_.push('</g>');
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
    this.text_(text, x, y, ` fill="${this.paint_(this.fillStyle)}"`);
  }

  strokeText(text, x, y) {
    const paint =
      ` stroke="${this.paint_(this.strokeStyle)}"` +
      ` stroke-width="${num(this.lineWidth)}"`;
    this.text_(text, x, y, paint);
  }

  /**
   * Writes a line of text, in the font the context stands at.
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {string} paint The attributes that fill or outline it.
   * @private
   */
  text_(text, x, y, paint) {
    const anchor = {center: 'middle', right: 'end', end: 'end'}[this.textAlign];
    const [, weight, size, family] =
      /(?:(\d+)\s+)?(\d+(?:\.\d+)?)px\s*(.*)$/.exec(this.font) || [
        0,
        '',
        12,
        '',
      ];
    const safe = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    this.group_(null);
    this.out_.push(
      `<text x="${num(x)}" y="${num(y)}" font-size="${size}"` +
        ` font-weight="${weight || 800}"` +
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
      style.id = this.doc.gradient(
        style.tag,
        `gradientUnits="userSpaceOnUse" ${style.geometry}>` +
          style.stops.join(''),
      );
    }
    return `url(#${style.id})`;
  }

  /**
   * @param {string} path The shape the line follows.
   * @param {boolean} isRound Whether that is a whole circle or ellipse.
   * @return {string} The line's attributes. How its ends are cut is left
   *     out for a shape with no ends, and how its corners are for one with
   *     no corners.
   * @private
   */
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

  /**
   * A coordinate as text: whole pixels where nothing scales the drawing.
   * @private
   */
  n_(value) {
    return num(value, this.isUnscaled_());
  }

  /**
   * @return {boolean} Whether marks come out the size they are drawn.
   * @private
   */
  isUnscaled_() {
    const m = this.matrix_;
    return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1;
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
    // to three places: a stamp may be scaled, and may sit between pixels
    const [a, b, c, d, x, y] = m.map(cell => Math.round(cell * 1000) / 1000);
    const matrix = `matrix(${[a, b, c, d, x, y].map(bare).join(' ')})`;
    if (b || c) {
      return ` transform="${matrix}"`;
    }
    // nothing turns or leans: a move and a scaling say the same, shorter
    const move = x || y ? `translate(${bare(x)}${y ? ' ' + bare(y) : ''})` : '';
    const size =
      a === 1 && d === 1
        ? ''
        : `scale(${bare(a)}${a === d ? '' : ' ' + bare(d)})`;
    const plain = move + size;
    if (!plain) {
      return '';
    }
    return ` transform="${plain.length < matrix.length ? plain : matrix}"`;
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
      return `path d="${shortenPath(path)}"`;
    }
    const at = `cx="${this.n_(round.x)}" cy="${this.n_(round.y)}"`;
    const rx = num(round.rx);
    const ry = num(round.ry);
    return rx === ry
      ? `circle ${at} r="${rx}"`
      : `ellipse ${at} rx="${rx}" ry="${ry}"`;
  }

  /**
   * @param {string} path
   * @return {boolean} Whether filling the path makes a speck that may be
   *     written as a dot. Only where nothing scales the drawing: there a
   *     speck is a pixel or two of texture, while in a drawing that is
   *     stamped at other sizes it is an eye or a cheek, and keeps its shape.
   * @private
   */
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

  /**
   * Notes one mark: the path, filled or stroked as the context stands.
   * @param {string} path
   * @param {boolean} isStroke
   * @private
   */
  emit_(path, isStroke) {
    if (!path) {
      return;
    }
    const blend =
      this.globalCompositeOperation === 'lighter'
        ? ' style="mix-blend-mode:screen"'
        : '';
    /** @type {!Mark} */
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
      // a line of no length with round ends is a dot as wide as the line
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
