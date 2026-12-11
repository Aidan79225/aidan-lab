export class Vec2 {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
}

export class Vec3 {
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

export class Vec4 {
  constructor(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }
}

export class Int {
  constructor(v) {
    this.v = v | 0;
  }

  valueOf() {
    return this.v;
  }
}

const CLASSES = [null, null, Vec2, Vec3, Vec4];
const LANES = ['x', 'y', 'z', 'w'];
const NAMES = ['xyzw', 'rgba'];

function fieldsOf(letters) {
  return [...letters].map(letter => {
    const at = Math.max(NAMES[0].indexOf(letter), NAMES[1].indexOf(letter));
    return LANES[at];
  });
}

function nameLanes(Class, width) {
  const define = (name, get) => {
    if (!(name in Class.prototype)) {
      Object.defineProperty(Class.prototype, name, {get});
    }
  };
  for (let i = 0; i < width; i++) {
    const field = LANES[i];
    define(NAMES[1][i], function () {
      return this[field];
    });
    define(String(i), function () {
      return this[field];
    });
  }
  for (const set of NAMES) {
    const letters = set.slice(0, width);
    let names = [...letters];
    for (let length = 2; length <= 4; length++) {
      names = names.flatMap(name => [...letters].map(l => name + l));
      for (const name of names) {
        const [a, b, c, d] = fieldsOf(name);
        if (length === 2) {
          define(name, function () {
            return new Vec2(this[a], this[b]);
          });
        } else if (length === 3) {
          define(name, function () {
            return new Vec3(this[a], this[b], this[c]);
          });
        } else {
          define(name, function () {
            return new Vec4(this[a], this[b], this[c], this[d]);
          });
        }
      }
    }
  }
}

nameLanes(Vec2, 2);
nameLanes(Vec3, 3);
nameLanes(Vec4, 4);

export function widthOf(value) {
  if (typeof value === 'number' || value instanceof Int) {
    return 1;
  }
  if (value instanceof Vec2) {
    return 2;
  }
  if (value instanceof Vec3) {
    return 3;
  }
  if (value instanceof Vec4) {
    return 4;
  }
  throw new TypeError(`not a number or a vector: ${describe(value)}`);
}

function describe(value) {
  if (typeof value === 'function') {
    return 'a function';
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function numberOf(value) {
  if (typeof value === 'number') {
    return value;
  }
  if (value instanceof Int) {
    return value.v;
  }
  throw new TypeError(`not a number: ${describe(value)}`);
}

export function lanesOf(value) {
  if (typeof value === 'number') {
    return [value];
  }
  if (value instanceof Vec2) {
    return [value.x, value.y];
  }
  if (value instanceof Vec3) {
    return [value.x, value.y, value.z];
  }
  if (value instanceof Vec4) {
    return [value.x, value.y, value.z, value.w];
  }
  return [numberOf(value)];
}

export function ofLanes(lanes) {
  return lanes.length === 1 ? lanes[0] : new CLASSES[lanes.length](...lanes);
}

function widenTo(value, width) {
  if (typeof value === 'number') {
    return value;
  }
  if (value instanceof Int) {
    return value.v;
  }
  if (widthOf(value) !== width) {
    throw new TypeError(
      `a vec${widthOf(value)} beside a vec${width}: ${describe(value)}`,
    );
  }
  return value;
}

function laneWise1(f) {
  return a => {
    if (typeof a === 'number') {
      return f(a);
    }
    if (a instanceof Vec2) {
      return new Vec2(f(a.x), f(a.y));
    }
    if (a instanceof Vec3) {
      return new Vec3(f(a.x), f(a.y), f(a.z));
    }
    if (a instanceof Vec4) {
      return new Vec4(f(a.x), f(a.y), f(a.z), f(a.w));
    }
    return f(numberOf(a));
  };
}

function laneWise2(f) {
  const wide = (a, b) => {
    const width = Math.max(widthOf(a), widthOf(b));
    const p = widenTo(a, width);
    const q = widenTo(b, width);
    const isP = typeof p === 'number';
    const isQ = typeof q === 'number';
    if (width === 1) {
      return f(p, q);
    }
    const x = f(isP ? p : p.x, isQ ? q : q.x);
    const y = f(isP ? p : p.y, isQ ? q : q.y);
    if (width === 2) {
      return new Vec2(x, y);
    }
    const z = f(isP ? p : p.z, isQ ? q : q.z);
    if (width === 3) {
      return new Vec3(x, y, z);
    }
    return new Vec4(x, y, z, f(isP ? p : p.w, isQ ? q : q.w));
  };
  return (a, b) =>
    typeof a === 'number' && typeof b === 'number' ? f(a, b) : wide(a, b);
}

function laneWise3(f) {
  const wide = (a, b, c) => {
    const width = Math.max(widthOf(a), widthOf(b), widthOf(c));
    const p = lanesOf(widenTo(a, width));
    const q = lanesOf(widenTo(b, width));
    const r = lanesOf(widenTo(c, width));
    const lanes = [];
    for (let i = 0; i < width; i++) {
      lanes.push(f(p[i % p.length], q[i % q.length], r[i % r.length]));
    }
    return ofLanes(lanes);
  };
  return (a, b, c) =>
    typeof a === 'number' && typeof b === 'number' && typeof c === 'number'
      ? f(a, b, c)
      : wide(a, b, c);
}

function isIntPair(a, b) {
  if (a instanceof Int) {
    return b instanceof Int || Number.isInteger(b);
  }
  return b instanceof Int && Number.isInteger(a);
}

function operator(f, wrapped) {
  const lanewise = laneWise2(f);
  return (a, b) => {
    if (typeof a === 'number' && typeof b === 'number') {
      return f(a, b);
    }
    if (wrapped !== null && isIntPair(a, b)) {
      return new Int(wrapped(numberOf(a), numberOf(b)));
    }
    return lanewise(a, b);
  };
}

function bitwise(f) {
  return (a, b) => new Int(f(numberOf(a), numberOf(b)));
}

function comparison(f) {
  return (a, b) =>
    typeof a === 'number' && typeof b === 'number'
      ? f(a, b)
      : f(numberOf(a), numberOf(b));
}

function isSame(a, b) {
  const p = a instanceof Int ? a.v : a;
  const q = b instanceof Int ? b.v : b;
  if (typeof p === 'object' || typeof q === 'object') {
    throw new TypeError(`=== of ${describe(a)} and ${describe(b)}`);
  }
  return p === q;
}

function set(target, name, value) {
  if (!(
    target instanceof Vec2 ||
    target instanceof Vec3 ||
    target instanceof Vec4
  )) {
    target[name] = value;
    return target;
  }
  const next = new target.constructor(target.x, target.y, target.z, target.w);
  const fields = fieldsOf(name);
  const lanes = lanesOf(value);
  if (lanes.length !== fields.length || fields.some(f => !(f in target))) {
    throw new TypeError(`.${name} of a vec${widthOf(target)} set wrongly`);
  }
  fields.forEach((field, i) => {
    next[field] = lanes[i];
  });
  return next;
}

function at(target, index) {
  const i = numberOf(index);
  const value = target[i];
  if (value === undefined) {
    throw new RangeError(`nothing at [${i}] of ${describe(target)}`);
  }
  return value;
}

function setAt(target, index, value) {
  const i = numberOf(index);
  if (Array.isArray(target)) {
    target[i] = value;
    return target;
  }
  if (!(i >= 0 && i < widthOf(target))) {
    throw new RangeError(`no lane [${i}] in a vec${widthOf(target)}`);
  }
  return set(target, LANES[i], value);
}

export const OPERATORS = {
  add: operator(
    (a, b) => a + b,
    (a, b) => a + b,
  ),
  sub: operator(
    (a, b) => a - b,
    (a, b) => a - b,
  ),
  mul: operator((a, b) => a * b, Math.imul),
  div: operator((a, b) => a / b, null),
  rem: operator((a, b) => a % b, null),
  pow: operator((a, b) => a ** b, null),
  neg: a => (typeof a === 'number' ? -a : OPERATORS.sub(0, a)),
  and: bitwise((a, b) => a & b),
  or: bitwise((a, b) => a | b),
  xor: bitwise((a, b) => a ^ b),
  shl: bitwise((a, b) => a << b),
  shr: bitwise((a, b) => a >> b),
  ushr: bitwise((a, b) => a >>> b),
  not: a => new Int(~numberOf(a)),
  lt: comparison((a, b) => a < b),
  gt: comparison((a, b) => a > b),
  le: comparison((a, b) => a <= b),
  ge: comparison((a, b) => a >= b),
  eq: (a, b) => (typeof a === 'number' ? a === numberOf(b) : isSame(a, b)),
  ne: (a, b) => !OPERATORS.eq(a, b),
  set,
  at,
  setAt,
};

function builder(width) {
  const Class = CLASSES[width];
  return (...parts) => {
    if (parts.length === 1 && parts[0] instanceof Class) {
      return parts[0];
    }
    const lanes = [];
    for (const part of parts) {
      if (typeof part === 'number') {
        lanes.push(part);
      } else {
        lanes.push(...lanesOf(part));
      }
    }
    if (lanes.length === 1) {
      const [v] = lanes;
      return new Class(v, v, v, v);
    }
    if (lanes.length !== width) {
      throw new TypeError(`vec${width} of ${lanes.length} lanes`);
    }
    return new Class(lanes[0], lanes[1], lanes[2], lanes[3]);
  };
}

function dot(a, b) {
  if (a instanceof Vec2 && b instanceof Vec2) {
    return a.x * b.x + a.y * b.y;
  }
  const p = lanesOf(a);
  const q = lanesOf(widenTo(b, p.length));
  return p.reduce((sum, lane, i) => sum + lane * q[i % q.length], 0);
}

function length(v) {
  if (v instanceof Vec2) {
    return Math.sqrt(v.x * v.x + v.y * v.y);
  }
  return Math.sqrt(dot(v, v));
}

function normalize(v) {
  const long = length(v);
  return long > 0 ? OPERATORS.div(v, long) : OPERATORS.mul(v, 0);
}

function smooth(from, to, x) {
  if (from === to) {
    return x < from ? 0 : 1;
  }
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function table(rows, kind) {
  const isInt = kind === 'int';
  if (kind !== undefined && !isInt) {
    throw new TypeError(`a table of ${kind}`);
  }
  const kept = rows.map(row => {
    if (isInt) {
      return Array.isArray(row) ? row.map(v => new Int(v)) : new Int(row);
    }
    return Array.isArray(row) ? ofLanes(row) : row;
  });
  return {
    at: index => {
      const i = Math.trunc(numberOf(index));
      return kept[Math.min(kept.length - 1, Math.max(0, i))];
    },
    length: kept.length,
  };
}

function range(from, to) {
  const start = to === undefined ? 0 : numberOf(from);
  const end = numberOf(to === undefined ? from : to);
  const all = [];
  for (let i = start; i < end; i++) {
    all.push(i);
  }
  return all;
}

export const BUILTINS = {
  vec2: builder(2),
  vec3: builder(3),
  vec4: builder(4),
  PI: Math.PI,
  abs: laneWise1(Math.abs),
  sign: laneWise1(Math.sign),
  floor: laneWise1(Math.floor),
  trunc: laneWise1(Math.trunc),
  fract: laneWise1(x => x - Math.floor(x)),
  sqrt: laneWise1(Math.sqrt),
  sin: laneWise1(Math.sin),
  cos: laneWise1(Math.cos),
  exp: laneWise1(Math.exp),
  log: laneWise1(Math.log),
  tanh: laneWise1(Math.tanh),
  normalize,
  length,
  dot,
  min: laneWise2(Math.min),
  max: laneWise2(Math.max),
  mod: laneWise2((a, b) => a - b * Math.floor(a / b)),
  quot: laneWise2((a, b) => Math.trunc(a / b)),
  pow: laneWise2(Math.pow),
  step: laneWise2((edge, x) => (x < edge ? 0 : 1)),
  atan: laneWise2(Math.atan2),
  mix: laneWise3((a, b, t) => a + (b - a) * t),
  clamp: laneWise3((x, low, high) => Math.min(high, Math.max(low, x))),
  smoothstep: laneWise3(smooth),
  int: x => new Int(Math.trunc(numberOf(x))),
  signed: i => numberOf(i) | 0,
  unsigned: i => numberOf(i) >>> 0,
  range,
  box: v => ({v}),
  table,
};
