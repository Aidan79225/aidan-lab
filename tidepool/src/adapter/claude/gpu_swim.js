/**
 * @fileoverview A trial: one swimmer that the GPU moves, sixty times a second,
 * over the backdrop's ten still pictures a second. The picture leaves the
 * swimmer out where it swims, and carries it instead in a corner of its own:
 * drawn once on black and once on white, which together tell how see-through
 * each of its points is, and beside them a row of dots whose colours say
 * where it is, how fast it goes and which way it faces. The shader
 * (gpu_swim_shader.ts) reads them back and draws the swimmer where it is at
 * every frame, then hides the corner. The two files share the numbers below;
 * a test holds them to it.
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

/** The third channel of the last dot: none, facing on, facing back. */
export const FACING = {none: 0, on: 128, back: 255};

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
 *     isBack: boolean}} Swimmer
 */

/**
 * @param {?Swimmer} swimmer Where it is in the picture, how fast it goes in
 *     units a second, how much larger it is than in its square, and whether
 *     it faces back; null for none.
 * @return {!Array<string>} The dots' colours, first to last.
 */
export function dotColors(swimmer) {
  const none = [0, 0, FACING.none];
  if (swimmer === null) {
    return [hex(KNOWN), ...Array(5).fill(hex(none))];
  }
  const dot = key => hex([...bytesOf(swimmer[key], RANGES[key]), 0]);
  const facing = swimmer.isBack ? FACING.back : FACING.on;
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
