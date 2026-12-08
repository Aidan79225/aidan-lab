/**
 * @fileoverview A trial of a backdrop the GPU moves, over one picture that
 * stays up as long as the trial does. The picture leaves one swimmer out of
 * the pool, and carries it instead in a corner of its own: drawn once on
 * black and once on white, which together tell how see-through each of its
 * points is. Beside it, the pool's foreground (the rock walls and the weed
 * nearest of all) is drawn small, on black and on white too, which tells
 * where it stands in front of the water; and a row of dots whose colours say
 * how the swimmer swims. The shader (gpu_swim_shader.ts) reads them back and
 * draws the swimmer where it is at every frame, behind the foreground. The
 * two files share the numbers below; a test holds them to it.
 */

/** The picture's own size, in its units. */
export const PICTURE = {width: 800, height: 500};

/** Half the side of each of the two squares the swimmer is drawn in. */
export const HALF = 40;

/** The space between the squares and around them. */
export const GAP = 4;

/** How much smaller the foreground is drawn in the corner, and the space
 * between its two copies. */
export const FRONT_SCALE = 0.075;
export const FRONT_GAP = 2;

/** The side of one dot, and the step from one dot to the next. */
export const DOT = 6;
export const DOT_STEP = 7;

/**
 * The corner the swimmer is carried in: at the foot of the picture, in the
 * middle, where the prompt box mostly covers it. From the left: the
 * swimmer on black and on white, the foreground on black over the
 * foreground on white, and the dots.
 */
export const CORNER = (() => {
  const front = {
    width: PICTURE.width * FRONT_SCALE,
    height: PICTURE.height * FRONT_SCALE,
  };
  const width = 2 * (2 * HALF) + front.width + 4 * GAP + DOT;
  const left = PICTURE.width / 2 - width / 2;
  const top = PICTURE.height - 2 * HALF - GAP;
  const black = {x: left + GAP + HALF, y: PICTURE.height - HALF};
  const white = {x: black.x + 2 * HALF + GAP, y: black.y};
  const frontX = white.x + HALF + GAP;
  const frontOnBlack = {x: frontX, y: top + GAP, ...front};
  const frontOnWhite = {
    x: frontX,
    y: frontOnBlack.y + front.height + FRONT_GAP,
    ...front,
  };
  const dots = {x: frontX + front.width + GAP, y: top + GAP};
  return {
    left,
    top,
    right: left + width,
    black,
    white,
    frontOnBlack,
    frontOnWhite,
    dots,
  };
})();

/**
 * Each number a dot carries, in order, with the range its 16 bits span: where
 * the swimmer stands when painted, how it swings across and up and down (how
 * far either way, how many radians a second, and where in its swing it is
 * when painted), and how much larger it is than in its square.
 */
export const RANGES = {
  x: [-400, 1200],
  y: [-400, 900],
  xRange: [0, 1000],
  xRate: [0, 8],
  xAngle: [0, 2 * Math.PI],
  yRange: [0, 1000],
  yRate: [0, 8],
  yAngle: [0, 2 * Math.PI],
  size: [0, 16],
};

/** The first dot's colour, which tells the shader it reads the dots right. */
export const KNOWN = [37, 200, 113];

/** The third channel of the last dot: whether there is a swimmer. */
export const HAS = {none: 0, one: 255};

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
 * @param {number} angle In radians.
 * @return {number} The same angle, from 0 up to a whole turn.
 */
function wrapped(angle) {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}

/**
 * The swimmer the GPU moves, as the picture saw it: where it stood, how
 * much larger it is than in its square, and what the painter said of how it
 * swings, across and up and down.
 * @typedef {{x: number, y: number, size: number,
 *     said: {x: {range: number, period: number, angle: number},
 *         y: {range: number, period: number, angle: number}}}} Swimmer
 */

/**
 * @param {?Swimmer} swimmer The swimmer, or null for none.
 * @return {!Array<string>} The dots' colours, first to last.
 */
export function dotColors(swimmer) {
  const keys = Object.keys(RANGES);
  if (swimmer === null) {
    return [hex(KNOWN), ...keys.map(() => hex([0, 0, HAS.none]))];
  }
  const rate = swing => (2 * Math.PI) / swing.period;
  const numbers = {
    x: swimmer.x,
    y: swimmer.y,
    xRange: swimmer.said.x.range,
    xRate: rate(swimmer.said.x),
    xAngle: wrapped(swimmer.said.x.angle),
    yRange: swimmer.said.y.range,
    yRate: rate(swimmer.said.y),
    yAngle: wrapped(swimmer.said.y.angle),
    size: swimmer.size,
  };
  return [
    hex(KNOWN),
    ...keys.map((key, index) =>
      hex([
        ...bytesOf(numbers[key], RANGES[key]),
        index === keys.length - 1 ? HAS.one : 0,
      ]),
    ),
  ];
}

/**
 * @param {!Object|undefined} said What the painter said of a creature.
 * @return {boolean} Whether it is one the trial lifts out: a fish that
 *     swims back and forth across the water, turning as it goes and bobbing
 *     on its way, and does not lean.
 */
export function isSwimmer(said) {
  return Boolean(
    said &&
    said.x &&
    said.y &&
    said.turns &&
    !said.lean &&
    'range' in said.x &&
    'range' in said.y &&
    said.x.period > 0 &&
    said.y.period > 0,
  );
}
