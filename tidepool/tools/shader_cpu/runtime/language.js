/**
 * @fileoverview The shader language's values on the CPU: vectors, ints,
 * the operators a shader's `+ - * /` are rewritten to (transform.js), and
 * the built-in functions that need nothing of the frame being drawn. What
 * needs the frame (time, size, scene, buffers, passes) is in engine.js.
 *
 * Vectors never change once made: a lane is written by making a new vector
 * (`set`), so "vectors copy" holds however they are passed about. Numbers
 * are doubles, not the GPU's 32-bit floats.
 */

/** A vector of two lanes. */
export class Vec2 {
  /**
   * @param {number} x
   * @param {number} y
   */
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
}

/** A vector of three lanes. */
export class Vec3 {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   */
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

/** A vector of four lanes. */
export class Vec4 {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} w
   */
  constructor(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }
}

/** A 32-bit int that wraps. It compares as its number. */
export class Int {
  /** @param {number} v Any number: cut toward zero and wrapped. */
  constructor(v) {
    this.v = v | 0;
  }

  /** @return {number} */
  valueOf() {
    return this.v;
  }
}

const CLASSES = [null, null, Vec2, Vec3, Vec4];
const LANES = ['x', 'y', 'z', 'w'];
const NAMES = ['xyzw', 'rgba'];

/**
 * @param {string} letters Lane names, of one set: 'zyx', 'rg'.
 * @return {!Array<string>} The fields they name: x, y, z or w each.
 */
function fieldsOf(letters) {
  return [...letters].map(letter => {
    const at = Math.max(NAMES[0].indexOf(letter), NAMES[1].indexOf(letter));
    return LANES[at];
  });
}

/**
 * Gives a vector class its lanes under both sets of names, in any order
 * and number (`v.zyx`, `c.rgb`, `c.a`), and by index (`v[1]`). They are
 * read only: transform.js turns a write into a call of `set`.
 * @param {function(new:Object, ...number)} Class
 * @param {number} width How many lanes it has.
 */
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

/**
 * @param {*} value
 * @return {number} How many lanes it has: 1 for a number or an int.
 */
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

/**
 * @param {*} value
 * @return {string} It, for an error's message.
 */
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

/**
 * @param {*} value A number or an int.
 * @return {number} It as a number. A vector, or anything else, is an error.
 */
export function numberOf(value) {
  if (typeof value === 'number') {
    return value;
  }
  if (value instanceof Int) {
    return value.v;
  }
  throw new TypeError(`not a number: ${describe(value)}`);
}

/**
 * @param {*} value A number, an int or a vector.
 * @return {!Array<number>} Its lanes.
 */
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

/**
 * @param {!Array<number>} lanes
 * @return {number|!Vec2|!Vec3|!Vec4} The value with those lanes.
 */
export function ofLanes(lanes) {
  return lanes.length === 1 ? lanes[0] : new CLASSES[lanes.length](...lanes);
}

/**
 * @param {*} value A number, an int or a vector.
 * @param {number} width
 * @return {*} It, a number where it was an int; an error where it is a
 *     vector of another width.
 */
function fit(value, width) {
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

/**
 * @param {function(number): number} f
 * @return {function(*): *} `f` of each lane.
 */
function one(f) {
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

/**
 * @param {function(number, number): number} f
 * @return {function(*, *): *} `f` lane by lane; a number goes to every
 *     lane.
 */
function two(f) {
  const wide = (a, b) => {
    const width = Math.max(widthOf(a), widthOf(b));
    const p = fit(a, width);
    const q = fit(b, width);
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

/**
 * @param {function(number, number, number): number} f
 * @return {function(*, *, *): *} `f` lane by lane; a number goes to every
 *     lane.
 */
function three(f) {
  const wide = (a, b, c) => {
    const width = Math.max(widthOf(a), widthOf(b), widthOf(c));
    const p = lanesOf(fit(a, width));
    const q = lanesOf(fit(b, width));
    const r = lanesOf(fit(c, width));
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

/**
 * @param {*} a
 * @param {*} b
 * @return {boolean} Whether `a op b` is an int's: one is an int, and the
 *     other an int or a whole number.
 */
function isIntPair(a, b) {
  if (a instanceof Int) {
    return b instanceof Int || Number.isInteger(b);
  }
  return b instanceof Int && Number.isInteger(a);
}

/**
 * @param {function(number, number): number} f An operator on numbers.
 * @param {?function(number, number): number} wrapped The same on ints, or
 *     null where an int has none of its own and is taken as a number.
 * @return {function(*, *): *} The operator on anything.
 */
function operator(f, wrapped) {
  const lanewise = two(f);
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

/**
 * @param {function(number, number): number} f A bitwise operator.
 * @return {function(*, *): !Int} It on ints or whole numbers.
 */
function bitwise(f) {
  return (a, b) => new Int(f(numberOf(a), numberOf(b)));
}

/**
 * @param {function(number, number): boolean} f A comparison.
 * @return {function(*, *): boolean} It on numbers and ints: a vector is an
 *     error, never quietly false.
 */
function comparison(f) {
  return (a, b) =>
    typeof a === 'number' && typeof b === 'number'
      ? f(a, b)
      : f(numberOf(a), numberOf(b));
}

/**
 * @param {*} a
 * @param {*} b
 * @return {boolean} `a === b`, an int being its number.
 */
function isSame(a, b) {
  const p = a instanceof Int ? a.v : a;
  const q = b instanceof Int ? b.v : b;
  if (typeof p === 'object' || typeof q === 'object') {
    throw new TypeError(`=== of ${describe(a)} and ${describe(b)}`);
  }
  return p === q;
}

/**
 * @param {*} target A vector or a record.
 * @param {string} name A vector's lanes ('x', 'rgb'), or a record's field.
 * @param {*} value
 * @return {*} A vector as `target` with those lanes set; or the record
 *     itself, its field set.
 */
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

/**
 * @param {*} target A list or a vector.
 * @param {*} index
 * @return {*} `target[index]`.
 */
function at(target, index) {
  const i = numberOf(index);
  const value = target[i];
  if (value === undefined) {
    throw new RangeError(`nothing at [${i}] of ${describe(target)}`);
  }
  return value;
}

/**
 * @param {*} target A list or a vector.
 * @param {*} index
 * @param {*} value
 * @return {*} The list, that entry set; or a vector with that lane set.
 */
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

/**
 * What transform.js rewrites a shader's operators to, by name: `a + b` is
 * `add(a, b)`. Arithmetic goes lane by lane; on two ints (or an int and a
 * whole number) `+ - *` wrap.
 */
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

/**
 * @param {number} width
 * @return {function(...*): *} `vec2`, `vec3` or `vec4`: a vector from
 *     parts whose lanes add up, or from one number.
 */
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

/**
 * @param {*} a
 * @param {*} b
 * @return {number} The sum of their lanes' products.
 */
function dot(a, b) {
  if (a instanceof Vec2 && b instanceof Vec2) {
    return a.x * b.x + a.y * b.y;
  }
  const p = lanesOf(a);
  const q = lanesOf(fit(b, p.length));
  return p.reduce((sum, lane, i) => sum + lane * q[i % q.length], 0);
}

/**
 * @param {*} v
 * @return {number} How long it is.
 */
function length(v) {
  if (v instanceof Vec2) {
    return Math.sqrt(v.x * v.x + v.y * v.y);
  }
  return Math.sqrt(dot(v, v));
}

/**
 * @param {*} v
 * @return {*} It, one long; nothing where it has no length.
 */
function normalize(v) {
  const long = length(v);
  return long > 0 ? OPERATORS.div(v, long) : OPERATORS.mul(v, 0);
}

/**
 * @param {number} from
 * @param {number} to
 * @param {number} x
 * @return {number} 0 at `from`, 1 at `to`, eased between; a step where
 *     they are one.
 */
function smooth(from, to, x) {
  if (from === to) {
    return x < from ? 0 : 1;
  }
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * @param {!Array<number|!Array<number>>} rows
 * @param {string=} kind 'int' for rows of ints.
 * @return {{at: function(*): *, length: number}} The rows as data.
 */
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

/**
 * @param {*} from Where to start; or, alone, where to stop, from 0.
 * @param {*=} to Where to stop, not included.
 * @return {!Array<number>} The whole numbers between.
 */
function range(from, to) {
  const start = to === undefined ? 0 : numberOf(from);
  const end = numberOf(to === undefined ? from : to);
  const all = [];
  for (let i = start; i < end; i++) {
    all.push(i);
  }
  return all;
}

/**
 * The built-in functions and types that need nothing of the frame, by the
 * names a shader imports them under.
 */
export const BUILTINS = {
  vec2: builder(2),
  vec3: builder(3),
  vec4: builder(4),
  PI: Math.PI,
  abs: one(Math.abs),
  sign: one(Math.sign),
  floor: one(Math.floor),
  trunc: one(Math.trunc),
  fract: one(x => x - Math.floor(x)),
  sqrt: one(Math.sqrt),
  sin: one(Math.sin),
  cos: one(Math.cos),
  exp: one(Math.exp),
  log: one(Math.log),
  tanh: one(Math.tanh),
  normalize,
  length,
  dot,
  min: two(Math.min),
  max: two(Math.max),
  mod: two((a, b) => a - b * Math.floor(a / b)),
  quot: two((a, b) => Math.trunc(a / b)),
  pow: two(Math.pow),
  step: two((edge, x) => (x < edge ? 0 : 1)),
  atan: two(Math.atan2),
  mix: three((a, b, t) => a + (b - a) * t),
  clamp: three((x, low, high) => Math.min(high, Math.max(low, x))),
  smoothstep: three(smooth),
  int: x => new Int(Math.trunc(numberOf(x))),
  signed: i => numberOf(i) | 0,
  unsigned: i => numberOf(i) >>> 0,
  range,
  box: v => ({v}),
  table,
};
