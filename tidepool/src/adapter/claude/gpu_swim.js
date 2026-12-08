/**
 * @fileoverview A trial of a backdrop the GPU moves, over one picture that
 * stays up as long as the trial does. The picture carries one swimmer, as
 * it stands in the pool, also in a corner of its own: drawn once on black
 * and once on white, which together tell how see-through each of its points
 * is, and beside them a row of dots whose colours say where it stands and
 * how wide it is drawn there. The shader (gpu_swim_shader.ts) reads them
 * back, takes the swimmer out of the pool where it stands, draws a crowd of
 * copies of it swimming, and hides the corner. The two files share the
 * numbers below; a test holds them to it.
 */

/** The picture's own size, in its units. */
export const PICTURE = {width: 800, height: 500};

/** Half the side of each of the two squares the swimmer is drawn in. */
export const HALF = 40;

/** The space between the squares and around them. */
export const GAP = 4;

/** The side of one dot, and the step from one dot to the next. */
export const DOT = 6;
export const DOT_STEP = 7;

/**
 * The corner the swimmer is carried in: at the foot of the picture, in the
 * middle, the one part of it every window shows.
 */
export const CORNER = (() => {
  const width = 2 * (2 * HALF) + 3 * GAP + DOT;
  const left = PICTURE.width / 2 - width / 2;
  const top = PICTURE.height - 2 * HALF - GAP;
  const black = {x: left + GAP + HALF, y: PICTURE.height - HALF};
  const white = {x: black.x + 2 * HALF + GAP, y: black.y};
  const dots = {x: white.x + HALF + GAP, y: top + GAP};
  return {left, top, right: left + width, black, white, dots};
})();

/** Each number a dot carries, as the range its 16 bits span. */
export const RANGES = {
  x: [-400, 1200],
  y: [-400, 900],
  vx: [-1000, 1000],
  vy: [-1000, 1000],
  // how much larger it is than it is drawn in its square
  size: [0, 16],
};

/** The first dot's colour, which tells the shader it reads the dots right. */
export const KNOWN = [37, 200, 113];

/**
 * The third channel of the last dot says how wide the swimmer is drawn,
 * from facing back (-1) to facing on (1), narrower as it turns:
 * `middle + step * across`. 0 says there is none.
 */
export const ACROSS = {none: 0, middle: 128, step: 127};

/** The largest a swimmer is drawn in its square, so that it fits. */
export const LARGEST = 1;

/**
 * @param {number} value
 * @param {!Array<number>} range
 * @return {!Array<number>} The value as two bytes, high first.
 */
function bytesOf(value, range) {
  const [low, high] = range;
  const share = Math.min(1, Math.max(0, (value - low) / (high - low)));
  const whole = Math.round(share * 65535);
  return [whole >> 8, whole & 255];
}

/**
 * @param {!Array<number>} bytes The dot's three channels.
 * @param {!Array<number>} range
 * @return {number} The value the first two say, as the shader reads it.
 */
export function valueOf(bytes, range) {
  const [low, high] = range;
  return low + ((high - low) * (bytes[0] * 256 + bytes[1])) / 65535;
}

/**
 * @param {!Array<number>} rgb
 * @return {string} A CSS colour.
 */
function hex(rgb) {
  return '#' + rgb.map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The swimmer the GPU moves, as the picture saw it.
 * @typedef {{x: number, y: number, vx: number, vy: number, size: number,
 *     across: number}} Swimmer
 */

/**
 * @param {?Swimmer} swimmer Where it is in the picture, how fast it goes in
 *     units a second, how much larger it is than in its square, and how
 *     wide it is drawn, -1 (facing back) to 1; null for none.
 * @return {!Array<string>} The dots' colours, first to last.
 */
export function dotColors(swimmer) {
  const none = [0, 0, ACROSS.none];
  if (swimmer === null) {
    return [hex(KNOWN), ...Array(5).fill(hex(none))];
  }
  const dot = key => hex([...bytesOf(swimmer[key], RANGES[key]), 0]);
  const across = Math.min(1, Math.max(-1, swimmer.across));
  const facing = Math.round(ACROSS.middle + ACROSS.step * across);
  return [
    hex(KNOWN),
    dot('x'),
    dot('y'),
    dot('vx'),
    dot('vy'),
    hex([...bytesOf(swimmer.size, RANGES.size), facing]),
  ];
}

/**
 * @param {!Object|undefined} said What the painter said of a creature.
 * @return {boolean} Whether it is one the trial lifts out: a fish that
 *     swims back and forth across the water, turning as it goes and bobbing
 *     on its way, and does not lean. One that walks the sand goes too slowly
 *     to tell anything by.
 */
export function isSwimmer(said) {
  return Boolean(
    said &&
    said.x &&
    said.y &&
    said.turns &&
    !said.lean &&
    'range' in said.x &&
    'range' in said.y,
  );
}
