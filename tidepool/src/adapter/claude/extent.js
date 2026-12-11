import {composeTransforms} from './transform.js';

const CURVE_STEPS = 12;

const ARC_STEPS = 48;

const UNSEEN_ALPHA = 0.001;

const NO_GRADIENT = {addColorStop() {}};

export class ExtentContext {
  constructor() {
    this.matrix_ = [1, 0, 0, 1, 0, 0];
    this.saved_ = [];
    this.points_ = [];
    this.penAt_ = null;
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
    this.lineWidth = 1;
    this.globalAlpha = 1;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.globalCompositeOperation = 'source-over';
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.font = '';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
  }

  addPoint_(x, y) {
    const m = this.matrix_;
    this.points_.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  }

  takePathGrownBy_(pad) {
    if (this.globalAlpha <= UNSEEN_ALPHA) {
      return;
    }
    for (const [x, y] of this.points_) {
      this.box[0] = Math.min(this.box[0], x - pad);
      this.box[1] = Math.min(this.box[1], y - pad);
      this.box[2] = Math.max(this.box[2], x + pad);
      this.box[3] = Math.max(this.box[3], y + pad);
    }
  }

  save() {
    this.saved_.push({
      matrix: this.matrix_,
      lineWidth: this.lineWidth,
      globalAlpha: this.globalAlpha,
    });
  }

  restore() {
    const last = this.saved_.pop();
    if (last) {
      this.matrix_ = last.matrix;
      this.lineWidth = last.lineWidth;
      this.globalAlpha = last.globalAlpha;
    }
  }

  translate(x, y) {
    this.matrix_ = composeTransforms(this.matrix_, [1, 0, 0, 1, x, y]);
  }

  scale(x, y) {
    this.matrix_ = composeTransforms(this.matrix_, [x, 0, 0, y, 0, 0]);
  }

  rotate(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.matrix_ = composeTransforms(this.matrix_, [c, s, -s, c, 0, 0]);
  }

  transform(a, b, c, d, e, f) {
    this.matrix_ = composeTransforms(this.matrix_, [a, b, c, d, e, f]);
  }

  setTransform(a, b, c, d, e, f) {
    this.matrix_ = [a, b, c, d, e, f];
  }

  beginPath() {
    this.points_ = [];
    this.penAt_ = null;
  }

  moveTo(x, y) {
    this.addPoint_(x, y);
    this.penAt_ = [x, y];
  }

  lineTo(x, y) {
    this.addPoint_(x, y);
    this.penAt_ = [x, y];
  }

  closePath() {}

  quadraticCurveTo(cx, cy, x, y) {
    const [px, py] = this.penAt_ || [x, y];
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const t = i / CURVE_STEPS;
      const u = 1 - t;
      this.addPoint_(
        u * u * px + 2 * u * t * cx + t * t * x,
        u * u * py + 2 * u * t * cy + t * t * y,
      );
    }
    this.penAt_ = [x, y];
  }

  bezierCurveTo(ax, ay, bx, by, x, y) {
    const [px, py] = this.penAt_ || [x, y];
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const t = i / CURVE_STEPS;
      const u = 1 - t;
      this.addPoint_(
        u * u * u * px +
          3 * u * u * t * ax +
          3 * u * t * t * bx +
          t * t * t * x,
        u * u * u * py +
          3 * u * u * t * ay +
          3 * u * t * t * by +
          t * t * t * y,
      );
    }
    this.penAt_ = [x, y];
  }

  rect(x, y, width, height) {
    this.addPoint_(x, y);
    this.addPoint_(x + width, y);
    this.addPoint_(x, y + height);
    this.addPoint_(x + width, y + height);
  }

  arc(x, y, radius, from, to, isBack) {
    this.ellipse(x, y, radius, radius, 0, from, to, isBack);
  }

  ellipse(x, y, rx, ry, turn, from, to, isBack) {
    const whole = 2 * Math.PI;
    let span = isBack ? from - to : to - from;
    span = span >= whole ? whole : ((span % whole) + whole) % whole;
    const step = ((isBack ? -1 : 1) * span) / ARC_STEPS;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (let i = 0; i <= ARC_STEPS; i++) {
      const angle = from + step * i;
      const px = rx * Math.cos(angle);
      const py = ry * Math.sin(angle);
      this.addPoint_(x + px * c - py * s, y + px * s + py * c);
    }
    this.penAt_ = null;
  }

  fill() {
    this.takePathGrownBy_(0);
  }

  stroke() {
    const m = this.matrix_;
    const grown = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    this.takePathGrownBy_((this.lineWidth / 2) * grown);
  }

  fillRect(x, y, width, height) {
    this.beginPath();
    this.rect(x, y, width, height);
    this.fill();
  }

  strokeRect(x, y, width, height) {
    this.beginPath();
    this.rect(x, y, width, height);
    this.stroke();
  }

  clip() {}

  clearRect() {}

  setLineDash() {}

  fillText() {}

  strokeText() {}

  measureText() {
    return {width: 0};
  }

  createLinearGradient() {
    return NO_GRADIENT;
  }

  createRadialGradient() {
    return NO_GRADIENT;
  }
}

export function extentOf(paint) {
  const context = new ExtentContext();
  paint(context);
  const [left, top, right, bottom] = context.box;
  if (!(left <= right)) {
    return {left: 0, top: 0, right: 0, bottom: 0};
  }
  return {left, top, right, bottom};
}
