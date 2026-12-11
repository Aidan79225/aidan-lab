/**
 * @fileoverview The stage: a backdrop the GPU moves, over one still picture
 * of the pool that leaves out of it every creature and all that moves by the
 * clock: the light of the day, the tide, and the scenery that drifts. The
 * picture does not depend on the clock, so it stays up until a creature
 * comes, goes or looks different. It carries the creatures in a den along
 * its foot, from the left of what the narrowest window shows of it and
 * within that, where the prompt box mostly covers it. From the left:
 *
 * - the pool's foreground (the rock walls), drawn small on black over on
 *   white, which tells where it stands in front of the water;
 * - a grid of dots whose colours say where each creature stood when the
 *   picture was painted, how much higher it stands at high tide, which
 *   drawing it is, and how it moves; where in the player's day and in the
 *   sea's tide that moment was, and the painter's clock then; and whether
 *   the pool is the reef;
 * - an atlas, each kind's one drawing in a cell of its own (some turned a
 *   quarter round, to pack the closer), on black, and beside it the same
 *   on white, which together tell how see-through each of its points is.
 *
 * A picture that starts the stage carries a cover besides, drawn over all
 * of it: the pool as a plain picture shows it, which the game takes off after a
 * few seconds (game.ts). Until a shader first draws, the app shows
 * the picture alone, and the den would show.
 *
 * The picture is painted without the pool's light. The shader
 * (stage_shader.ts) reads the dots back, runs the day, the tide and the
 * painter's clock on from them, and from those lights the pool, draws the
 * water up to where the tide stands, and draws every creature where it is
 * at each frame, in the order
 * the painter put them down, behind the foreground, lit as the pool is
 * where it is. This file lays the den out, writes the dots, reads them back
 * as the shader does, and moves a creature and the tide as the shader does
 * (`motionAt`, `tideLevelAt`), so that a test can hold the shader's
 * arithmetic to the painter's. The two files share the numbers below; a
 * test holds them to it.
 */

import {DAY_S, TIDE_S, tideLevel} from '../../domain/clock.js';

/** The picture's own size, in its units. */
export const PICTURE = {width: 800, height: 500};

/** The den's top; it reaches down to the picture's foot. */
export const DEN_TOP = 416;

/** The space between the den's parts and around them. */
export const GAP = 2;

/** How tall the atlas is: the den's height inside its gaps. */
export const ATLAS_HEIGHT = PICTURE.height - DEN_TOP - 2 * GAP;

/** The side of one dot; dots touch, and are read at their middles. */
export const DOT = 3;

/** How many dots stand in each column of the grid: as many as the den
 * holds. */
export const ROWS = Math.floor(ATLAS_HEIGHT / DOT);

/**
 * The narrowest window, width to height, the den is laid out for: the
 * picture fills the window, so a narrower one shows less of its width, and
 * the den lies within what this one shows. A window narrower still crops
 * it, and the shader then draws no creature.
 */
export const NARROWEST_WINDOW = 1.2;

/** What of the picture's width the narrowest window shows. */
export const ALWAYS_SHOWN = {
  left: PICTURE.width / 2 - (PICTURE.height / 2) * NARROWEST_WINDOW,
  right: PICTURE.width / 2 + (PICTURE.height / 2) * NARROWEST_WINDOW,
};

/** The den's edges: a little within what the narrowest window shows. */
export const DEN_LEFT = ALWAYS_SHOWN.left + GAP;
export const DEN_RIGHT = ALWAYS_SHOWN.right - GAP;

/** How much smaller the foreground is drawn in the den. */
export const FRONT_SCALE = 0.075;

/** The foreground's two small copies, on black over on white, first in the
 * den. */
export const FRONT = (() => {
  const width = PICTURE.width * FRONT_SCALE;
  const height = PICTURE.height * FRONT_SCALE;
  const x = DEN_LEFT + GAP;
  const top = DEN_TOP + GAP;
  return {
    onBlack: {x, y: top, width, height},
    onWhite: {x, y: top + height + GAP, width, height},
  };
})();

/** Where the grid of dots starts, across: after the foreground. */
export const DOTS_X = FRONT.onBlack.x + FRONT.onBlack.width + GAP;

/** The clear room round each drawing in its cell, in the atlas's units. */
export const ATLAS_PAD = 2;

/**
 * How large each drawing is kept in the atlas, as a share of the largest it
 * is drawn in the pool: the largest at which the den stays within what the
 * narrowest window shows is sought, from the first share down to the last,
 * halving the difference so many times, so that each kind is drawn larger
 * than it is kept by the same, the least it can be (but for one too large
 * for the atlas at that share, kept smaller).
 */
export const ATLAS_SHARES = {most: 2, least: 0.05, halvings: 20};

/** The largest a drawing is kept in the atlas, against its own size: the
 * screen shows no more of it. */
export const MOST_ATLAS_SCALE = 4;

/**
 * The two clocks the stage keeps, as clock.js has them, in seconds: the
 * player's day, whose dot says how long since it began (at six in the
 * morning by their clock) the picture was painted for, and the sea's tide,
 * whose dot says how long since low water. The shader runs both on from
 * there.
 */
export const DAY = DAY_S;
export {TIDE_S};

/** How high the reef's water stands, always (pool_painter.js). */
export const REEF_LEVEL = 0.5;

/**
 * The painter's clock (a picture's `time`), which its scenery and its
 * creatures move by, is handed to the stage's pictures wrapped to this many
 * seconds (game.ts): its dot says where in them the picture was painted.
 */
export const TM_SPAN = 4096;

/**
 * The band of the picture the water's edge moves in: from above the highest
 * the wave stands at high tide down to below the lowest it stands at low
 * tide, in the tide pool and on the reef (whose water stands at one height,
 * and on whose wall a polyp grows a little below it). The picture shows the
 * sky down to the band's foot, with the still water layer cut off straight
 * there, and the shader draws the water in the band up to the wave; it
 * draws it a little past the foot too, so that the cut, blurred, never
 * shows.
 */
export const BAND = {top: 84, foot: {tide: 156, reef: 130}, past: 2.5};

/**
 * @param {number} seaSeconds Seconds since low water (clock.js's `sea`).
 * @param {boolean} isReef
 * @return {number} How high the water stands on the stage then, 0 at low
 *     water to 1 at high: the sea's own height, as the painter has it; the
 *     reef's stands at one height always.
 */
export function tideLevelAt(seaSeconds, isReef) {
  return isReef ? REEF_LEVEL : tideLevel(seaSeconds / TIDE_S);
}

/** The most creatures the stage carries, and the most kinds of drawing. */
export const MOST_CREATURES = 240;
export const MOST_KINDS = 64;

/** The first dot's colour, which tells the shader it reads the dots right;
 * the last dot is it again, which tells it the grid is whole. */
export const KNOWN = [37, 200, 113];

/**
 * The colour a picture that starts the stage shows where its first dot is,
 * for as long as its cover lies over it (pool_picture.js): the shader then
 * shows the picture as it is, and takes it for no misreading. A dull stone
 * on the sand, far from `KNOWN` and from the colours the shader's own dot
 * says a misreading in.
 */
export const COVERED = [118, 106, 92];

/** How much wider all round than a dot the cover's own mark is: it has no
 * dot beside it to be told from, and is read the surer for it. */
export const COVERED_MARGIN = 1;

/** How many dots the header takes (the meals' are its last), each kind,
 * and each creature. */
export const HEADER_DOTS = 19;
export const KIND_DOTS = 5;
export const CREATURE_DOTS = 7;

/**
 * The residents' meals, which the shader plays from its own time: where
 * in the header their dots start, how many residents' are told, how many
 * dots each takes, and how many creatures a resident's dots name as its
 * prey (its bites take them in turn).
 */
export const MEALS_FROM = 10;
export const EATERS = 3;
export const MEAL_DOTS = 3;
export const PREY = 2;

/** What a prey's place says where there is none. */
export const NOBODY = 255;

/** A meal's first bite is kept to a sixteenth of a second, and may be
 * told from this many seconds before the picture's moment: a bite just
 * past, whose last is still to be seen. */
export const MEAL_FINE = 16;
export const MEAL_BEFORE = 4;

/** The longest a stage's picture stands, with room to spare, in seconds:
 * the meals of that long are told in it. */
export const MEALS_AHEAD_S = 3700;

/** The whole numbers a dot can say: 24 bits. */
const WHOLE = 16777215;

/** Half of a dot: 12 bits. */
const HALF_WHOLE = 4095;

/** The two parts a creature's first dot is split in: 16 bits and 8. */
const TWO_THIRDS_WHOLE = 65535;
const THIRD_WHOLE = 255;

/** Header numbers are kept to a sixteenth of a unit. */
export const FINE = 16;

/** Each kind's scale in the atlas is kept to a millionth. */
export const SCALE_FINE = 1e6;

/** What a kind's last dot adds for a drawing turned a quarter round in the
 * atlas: more than its scale ever says. */
export const TURNED = 8388608;

/**
 * How many windows the creatures may cover between them, as the shader
 * declares it, from the least to the most: each shader file declares one
 * (stage_shader.ts the last; tools/stage_shaders.js writes the others from
 * it). The app charges a shader for what it declares and draws the whole
 * picture the sharper the less that is, so a pool whose creatures cover
 * little plays the file that declares least for them.
 */
export const COVERS = [0.5, 1, 2];

/** How much more than the creatures cover the cover declared leaves room
 * for. */
const COVER_ROOM = 1.1;

/**
 * The widest window, width to height, that the cover is reckoned for: a
 * window wider than 21 by 9 shows less of the picture than this one does,
 * so its creatures may cover a little more of it than their shader declares.
 */
const WIDEST_WINDOW = 2.4;

/**
 * The cover the stage's shader is to declare for its creatures: what their
 * boxes cover between them, as drawn, over the least of the picture that a
 * window shows (a window of the picture's own shape is the one the app
 * charges by; a narrower one shows less of the picture's width, a much
 * wider one less of its height, so the same creatures cover more of it),
 * with room to spare.
 * @param {!Den} den
 * @param {!Array<!Creature>} creatures
 * @return {number} One of `COVERS`: the least that is enough, or the most.
 */
export function coverOf(den, creatures) {
  let area = 0;
  for (const creature of creatures) {
    const cell = den.cells[creature.kind];
    const grown = creature.scale / cell.scale;
    area += (cell.right - cell.left) * (cell.bottom - cell.top) * grown ** 2;
  }
  const shown = Math.min(
    (ALWAYS_SHOWN.right - ALWAYS_SHOWN.left) * PICTURE.height,
    PICTURE.width * (PICTURE.width / WIDEST_WINDOW),
  );
  const needed = (area / shown) * COVER_ROOM;
  return COVERS.find(cover => cover >= needed) ?? COVERS[COVERS.length - 1];
}

/**
 * What each creature's dots say, and the ranges they span:
 * - where it stood when painted at low tide, x (16 bits) and y (24 bits),
 *   and how much higher it stands at high tide (8 bits): between the two
 *   the shader mixes by how high the water stands;
 * - its kind (6 bits), what it does (6 bits) and its size (12 bits);
 * - its first motion: a swing across, or a lean about its foot: how far
 *   either way (12 bits), where in its swing it was (12 bits), and how many
 *   radians a second it goes (24 bits);
 * - its second motion: a swing up and down, or the hops of one that
 *   scuttles, in the same three parts; or the surface wave one floats on:
 *   where its two swells were (the second in the place of the range, which
 *   then spans a whole turn too), with no rate of its own.
 */
export const RANGES = {
  x: [-400, 1200],
  y: [-400, 900],
  rise: [0, 63.75],
  scale: [0, 8],
  across: [0, 1000],
  lean: [0, 0.5],
  angle: [0, 2 * Math.PI],
  rate: [0, 8],
  upDown: [0, 64],
};

/** What a creature does besides its swings, one bit each. */
export const FLAGS = {
  turns: 1,
  flipped: 2,
  leans: 4,
  hops: 8,
  stretches: 16,
  floats: 32,
};

/** How much a creature that stretches as it bobs (the octopus) does. */
export const STRETCH = 0.05;

/** As the painter turns a creature round: never narrower than this. */
export const NARROWEST = 0.18;

/**
 * The surface wave one that floats rides (pool_painter.js's `waveYOf`): two
 * swells, each how far it moves across, how high, and how fast in time.
 */
export const WAVE = {
  across: [0.03, 0.011],
  height: [3, 2],
  rate: [1.5, -0.8],
};

/**
 * @param {number} angle In radians.
 * @return {number} The same angle, from 0 up to a whole turn.
 */
function wrapped(angle) {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}

/**
 * @param {number} value
 * @param {!Array<number>} range
 * @param {number} most The largest whole number the field holds.
 * @return {number} The value as a whole number of its field.
 */
function wholeOf(value, range, most) {
  const [low, high] = range;
  const share = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return Math.round(share * most);
}

/**
 * @param {number} whole
 * @param {!Array<number>} range
 * @param {number} most
 * @return {number} What the whole number says, as the shader reads it.
 */
function valueOf(whole, range, most) {
  const [low, high] = range;
  return low + ((high - low) * whole) / most;
}

/**
 * @param {number} high The top 12 bits.
 * @param {number} low The bottom 12.
 * @return {number} Both in one dot.
 */
function pair(high, low) {
  return high * (HALF_WHOLE + 1) + low;
}

/**
 * @param {number} value A dot's whole number.
 * @return {!Array<number>} Its top 12 bits and its bottom 12.
 */
function split(value) {
  const high = Math.floor(value / (HALF_WHOLE + 1));
  return [high, value - high * (HALF_WHOLE + 1)];
}

/**
 * @param {number} value A dot's whole number.
 * @return {!Array<number>} Its colour, as bytes.
 */
export function bytesOf(value) {
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * @param {!Array<number>} bytes A colour, as bytes.
 * @return {number} The whole number it says.
 */
export function wholeOfBytes(bytes) {
  return bytes[0] * 65536 + bytes[1] * 256 + bytes[2];
}

/**
 * @param {!Array<number>} bytes
 * @return {string} A CSS colour.
 */
export function hex(bytes) {
  return '#' + bytes.map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** The value of `KNOWN` as a whole number. */
const KNOWN_WHOLE = wholeOfBytes(KNOWN);

/**
 * One resident's meals as the stage keeps them: which creature it is, the
 * creatures its bites take in turn, the first bite in seconds after the
 * picture's moment, the seconds from bite to bite, and how many bites keep
 * that beat.
 * @typedef {{column: number, prey: !Array<number>, first: number,
 *     every: number, meals: number}} Meals
 */

/**
 * @param {?Meals} meal One resident's meals, or null for none.
 * @return {!Array<number>} Their dots' whole numbers: how many bites and
 *     how far apart; the first bite; who eats and whom. A first bite
 *     further back than the dots carry is left out, and the beat begins at
 *     the next: every later bite then falls when it is due.
 */
export function mealDots(meal) {
  const none = [0, 0, NOBODY * 256 + NOBODY];
  if (meal === null || meal.meals < 1 || meal.prey.length === 0) {
    return none;
  }
  const prey = meal.prey.slice(0, PREY);
  prey[1] = prey[1] ?? prey[0];
  const isTooLate = meal.first < -MEAL_BEFORE;
  if (isTooLate && meal.meals < 2) {
    return none;
  }
  const first = meal.first + (isTooLate ? meal.every : 0) + MEAL_BEFORE;
  const meals = meal.meals - (isTooLate ? 1 : 0);
  // its bites take the two in turn, so the second bite's is first now
  const [one, other] = isTooLate ? [prey[1], prey[0]] : prey;
  return [
    pair(
      Math.min(HALF_WHOLE, meals),
      Math.min(HALF_WHOLE, Math.round(meal.every)),
    ),
    Math.min(WHOLE, Math.round(first * MEAL_FINE)),
    meal.column * 65536 + one * 256 + other,
  ];
}

/**
 * @param {!Array<number>} dots One resident's meal dots.
 * @return {?Meals} What they say, as the shader reads it; null for none.
 */
export function readMeal(dots) {
  const [meals, every] = split(dots[0]);
  const column = Math.floor(dots[2] / 65536);
  const first = Math.floor(dots[2] / 256) - column * 256;
  const second = dots[2] - Math.floor(dots[2] / 256) * 256;
  if (meals < 1 || every < 1 || first === NOBODY) {
    return null;
  }
  return {
    column,
    prey: [first, second],
    first: dots[1] / MEAL_FINE - MEAL_BEFORE,
    every,
    meals,
  };
}

/**
 * @param {!Meals} meal One resident's meals.
 * @param {number} t Seconds since the picture's moment.
 * @param {number} lead How long before a bite the resident sets off.
 * @return {{prey: number, t: number}} The meal it is at or last was, as the
 *     shader has it: the creature it takes, and the seconds from its bite.
 */
export function mealAt(meal, t, lead) {
  const since = t - meal.first;
  const nth = Math.min(
    meal.meals - 1,
    Math.max(0, Math.floor((since + lead) / meal.every)),
  );
  return {prey: meal.prey[nth % 2], t: since - nth * meal.every};
}

/**
 * A creature as the stage keeps it: where it stood at low tide, how much
 * higher it stands at high tide, which drawing, and how it moves, in numbers
 * the dots can say.
 * @typedef {{x: number, y: number, rise: number, kind: number, flags: number,
 *     scale: number, aRange: number, aAngle: number, aRate: number,
 *     bRange: number, bAngle: number, bRate: number}} Creature
 */

/**
 * @param {{x: number, y: number, scale: number, dir: number,
 *     said: (!Object|undefined)}} put What the painter put down: where,
 *     how large, which way it faces, and what it said of how it moves.
 * @param {number} kind Which drawing it is, in the atlas.
 * @param {number=} rise How much higher it stands at high tide.
 * @return {!Creature}
 */
export function creatureOf(put, kind, rise = 0) {
  const said = put.said || {};
  let flags = 0;
  const facing = (put.dir < 0 ? -1 : 1) * (put.scale < 0 ? -1 : 1);
  const creature = {
    x: put.x,
    y: put.y,
    rise,
    kind,
    flags: 0,
    scale: Math.abs(put.scale),
    aRange: 0,
    aAngle: 0,
    aRate: 0,
    bRange: 0,
    bAngle: 0,
    bRate: 0,
  };
  const first = said.lean || said.x;
  if (said.lean) {
    flags |= FLAGS.leans;
  } else if (said.turns && said.x) {
    flags |= FLAGS.turns;
  }
  if (facing < 0 && !(flags & FLAGS.turns)) {
    flags |= FLAGS.flipped;
  }
  if (first && 'range' in first && first.period > 0) {
    creature.aRange = first.range;
    creature.aAngle = wrapped(first.angle);
    creature.aRate = (2 * Math.PI) / first.period;
  }
  if (said.hop && creature.aRate > 0) {
    flags |= FLAGS.hops;
    creature.bRange = said.hop.height;
    creature.bAngle = wrapped(said.hop.angle);
    creature.bRate = said.hop.rate;
  } else if (said.wave) {
    flags |= FLAGS.floats;
    creature.bAngle = wrapped(said.wave.angles[0]);
    creature.bRange = wrapped(said.wave.angles[1]);
  } else if (said.y && 'range' in said.y && said.y.period > 0) {
    creature.bRange = said.y.range;
    creature.bAngle = wrapped(said.y.angle);
    creature.bRate = (2 * Math.PI) / said.y.period;
    if (said.stretch) {
      flags |= FLAGS.stretches;
    }
  }
  creature.flags = flags;
  return creature;
}

/**
 * @param {!Creature} creature
 * @return {!Array<number>} Its dots' whole numbers, first to last.
 */
export function creatureDots(creature) {
  const a = creature.flags & FLAGS.leans ? RANGES.lean : RANGES.across;
  const b = creature.flags & FLAGS.floats ? RANGES.angle : RANGES.upDown;
  return [
    wholeOf(creature.rise, RANGES.rise, THIRD_WHOLE) * (TWO_THIRDS_WHOLE + 1) +
      wholeOf(creature.x, RANGES.x, TWO_THIRDS_WHOLE),
    wholeOf(creature.y, RANGES.y, WHOLE),
    creature.kind * 262144 +
      creature.flags * 4096 +
      wholeOf(creature.scale, RANGES.scale, HALF_WHOLE),
    pair(
      wholeOf(creature.aRange, a, HALF_WHOLE),
      wholeOf(creature.aAngle, RANGES.angle, HALF_WHOLE),
    ),
    wholeOf(creature.aRate, RANGES.rate, WHOLE),
    pair(
      wholeOf(creature.bRange, b, HALF_WHOLE),
      wholeOf(creature.bAngle, RANGES.angle, HALF_WHOLE),
    ),
    wholeOf(creature.bRate, RANGES.rate, WHOLE),
  ];
}

/**
 * @param {!Array<number>} dots A creature's dots' whole numbers.
 * @return {!Creature} What they say, as the shader reads it.
 */
export function readCreature(dots) {
  const kind = Math.floor(dots[2] / 262144);
  const flags = Math.floor(dots[2] / 4096) - kind * 64;
  const a = flags & FLAGS.leans ? RANGES.lean : RANGES.across;
  const b = flags & FLAGS.floats ? RANGES.angle : RANGES.upDown;
  const [aRange, aAngle] = split(dots[3]);
  const [bRange, bAngle] = split(dots[5]);
  const rise = Math.floor(dots[0] / (TWO_THIRDS_WHOLE + 1));
  const x = dots[0] - rise * (TWO_THIRDS_WHOLE + 1);
  return {
    x: valueOf(x, RANGES.x, TWO_THIRDS_WHOLE),
    y: valueOf(dots[1], RANGES.y, WHOLE),
    rise: valueOf(rise, RANGES.rise, THIRD_WHOLE),
    kind,
    flags,
    scale: valueOf(dots[2] % 4096, RANGES.scale, HALF_WHOLE),
    aRange: valueOf(aRange, a, HALF_WHOLE),
    aAngle: valueOf(aAngle, RANGES.angle, HALF_WHOLE),
    aRate: valueOf(dots[4], RANGES.rate, WHOLE),
    bRange: valueOf(bRange, b, HALF_WHOLE),
    bAngle: valueOf(bAngle, RANGES.angle, HALF_WHOLE),
    bRate: valueOf(dots[6], RANGES.rate, WHOLE),
  };
}

/**
 * @param {number} going How fast it goes across: its direction is what
 *     counts.
 * @return {number} How wide it is drawn, as the painter turns its own: the
 *     way it goes, and narrow (never flat) as it turns round.
 */
export function widthOf(going) {
  const turning = Math.min(1, Math.max(-1, going * 5));
  if (Math.abs(turning) < NARROWEST) {
    return turning < 0 ? -NARROWEST : NARROWEST;
  }
  return turning;
}

/**
 * @param {number} x Across.
 * @param {number} first Where the first swell was when painted.
 * @param {number} second Where the second was.
 * @param {number} t Seconds since.
 * @return {number} How far the surface stands off its middle there.
 */
export function waveAt(x, first, second, t) {
  return (
    Math.sin(x * WAVE.across[0] + first + WAVE.rate[0] * t) * WAVE.height[0] +
    Math.sin(x * WAVE.across[1] + second + WAVE.rate[1] * t) * WAVE.height[1]
  );
}

/**
 * Where a creature is, `t` seconds after the picture was painted, as the
 * shader puts it.
 * @param {!Creature} creature
 * @param {number} t
 * @param {number=} level How high the water stands then, 0 at low tide to
 *     1 at high.
 * @return {{x: number, y: number, across: number, long: number,
 *     lean: number}} Its foot; how wide it is drawn, -1 to 1 (facing back
 *     to facing on); how much longer than tall (a stretch); and its lean
 *     about its foot, in radians.
 */
export function motionAt(creature, t, level = 0) {
  const {flags} = creature;
  const aNow = creature.aAngle + creature.aRate * t;
  const bNow = creature.bAngle + creature.bRate * t;
  let x = creature.x;
  let y = creature.y - creature.rise * level;
  let across = flags & FLAGS.flipped ? -1 : 1;
  let lean = 0;
  let long = 1;
  if (flags & FLAGS.leans) {
    lean = creature.aRange * Math.sin(aNow);
  } else {
    x += creature.aRange * (Math.sin(aNow) - Math.sin(creature.aAngle));
    if (flags & FLAGS.turns) {
      across = widthOf(Math.cos(aNow));
    }
  }
  if (flags & FLAGS.hops) {
    y +=
      creature.bRange *
      (Math.abs(Math.sin(creature.bAngle)) *
        Math.abs(Math.cos(creature.aAngle)) -
        Math.abs(Math.sin(bNow)) * Math.abs(Math.cos(aNow)));
  } else if (flags & FLAGS.floats) {
    y +=
      waveAt(x, creature.bAngle, creature.bRange, t) -
      waveAt(creature.x, creature.bAngle, creature.bRange, 0);
  } else {
    y += creature.bRange * (Math.sin(bNow) - Math.sin(creature.bAngle));
    if (flags & FLAGS.stretches) {
      long = 1 - Math.cos(bNow) * STRETCH;
    }
  }
  return {x, y, across, long, lean};
}

/**
 * One kind of drawing in the atlas: its foot in the copy on black, how
 * far the drawing reaches from it, as it stands, in the picture's units,
 * how much larger than its own size it is kept there, and whether it is
 * turned a quarter round there, clockwise: what stands right of its foot
 * then lies below it, and what stands above it, right of it.
 * @typedef {{key: string, footX: number, footY: number, left: number,
 *     top: number, right: number, bottom: number, scale: number,
 *     turned: boolean}} Cell
 */

/**
 * One kind of drawing: how far it reaches from its foot at its own size,
 * and the largest it is drawn in the pool.
 * @typedef {{key: string, box: {left: number, top: number, right: number,
 *     bottom: number}, largest: number}} Kind
 */

/**
 * The den, laid out.
 * @typedef {{share: number, cells: !Array<!Cell>, left: number,
 *     right: number, atlasLeft: number, atlasWidth: number,
 *     whiteOffset: number, dotCount: number}} Den
 */

/**
 * @param {number} kinds
 * @param {number} creatures
 * @return {number} How many dots they take, header and last check included.
 */
export function dotCountOf(kinds, creatures) {
  return HEADER_DOTS + KIND_DOTS * kinds + CREATURE_DOTS * creatures + 1;
}

/**
 * @param {number} index
 * @return {{x: number, y: number}} Where a dot's middle is.
 */
export function dotAt(index) {
  const column = Math.floor(index / ROWS);
  return {
    x: DOTS_X + column * DOT + DOT / 2,
    y: DEN_TOP + GAP + (index - column * ROWS) * DOT + DOT / 2,
  };
}

/**
 * @param {{left: number, top: number, right: number, bottom: number}} box
 * @return {{left: number, top: number, right: number, bottom: number}} The
 *     box grown to take in the foot, which a cell is measured from.
 */
function reaching(box) {
  return {
    left: Math.min(box.left, 0),
    top: Math.min(box.top, 0),
    right: Math.max(box.right, 0),
    bottom: Math.max(box.bottom, 0),
  };
}

/**
 * @param {!Kind} kind
 * @param {number} share Of the largest it is drawn.
 * @return {number} How much larger than its own size the kind is kept in
 *     the atlas: the share of the largest it is drawn, but no larger than
 *     the atlas holds, turned whichever way it is the narrower.
 */
function scaleOf(kind, share) {
  const {left, top, right, bottom} = reaching(kind.box);
  const narrower = Math.max(Math.min(bottom - top, right - left), 1);
  // a hair under, so that rounding up never takes it past the atlas
  const most = (ATLAS_HEIGHT - 2 * ATLAS_PAD) / narrower - 1e-9;
  return Math.min(kind.largest * share, most, MOST_ATLAS_SCALE);
}

/**
 * The orders drawings are tried in, packing them: the longest first, the
 * tallest, the widest, and the largest.
 * @type {!Array<function({width: number, height: number}): number>}
 */
const PACKING_ORDERS = [
  cell => Math.max(cell.width, cell.height),
  cell => cell.height,
  cell => cell.width,
  cell => cell.width * cell.height,
];

/**
 * Packs drawings into a strip as tall as the atlas, in each of
 * `PACKING_ORDERS`, keeping the narrowest packing: each drawing where its
 * right edge comes nearest the strip's start, as it stands or turned a
 * quarter round (as it stands where that is as near), and the highest
 * there.
 * @param {!Array<!Kind>} kinds
 * @param {number} share Of the largest each is drawn.
 * @return {{cells: !Array<!Cell>, width: number}} Each kind's cell, with its
 *     foot measured from the atlas's top left, in kind order.
 */
function pack(kinds, share) {
  const sized = kinds.map((kind, index) => {
    const scale = scaleOf(kind, share);
    const box = reaching(kind.box);
    return {
      index,
      scale,
      box,
      width: Math.ceil((box.right - box.left) * scale) + 2 * ATLAS_PAD,
      height: Math.ceil((box.bottom - box.top) * scale) + 2 * ATLAS_PAD,
    };
  });
  let narrowest = null;
  for (const size of PACKING_ORDERS) {
    const order = [...sized].sort(
      (a, b) => size(b) - size(a) || a.index - b.index,
    );
    const packed = packInOrder(kinds, order);
    if (narrowest === null || packed.width < narrowest.width) {
      narrowest = packed;
    }
  }
  return narrowest;
}

/**
 * @param {!Array<!Kind>} kinds
 * @param {!Array<{index: number, scale: number, box: !Object,
 *     width: number, height: number}>} order Each kind's cell, sized, in the
 *     order to pack them.
 * @return {{cells: !Array<!Cell>, width: number}} As `pack` has it.
 */
function packInOrder(kinds, order) {
  // how far across the strip is filled, each unit down it
  const filled = new Array(ATLAS_HEIGHT).fill(0);
  const cells = new Array(kinds.length);
  let width = 0;
  for (const cell of order) {
    let best = null;
    for (const turned of [false, true]) {
      const across = turned ? cell.height : cell.width;
      const down = turned ? cell.width : cell.height;
      for (let y = 0; y + down <= ATLAS_HEIGHT; y++) {
        let x = 0;
        for (let row = y; row < y + down; row++) {
          x = Math.max(x, filled[row]);
        }
        if (best === null || x + across < best.x + best.across) {
          best = {x, y, across, down, turned};
        }
      }
    }
    for (let row = best.y; row < best.y + best.down; row++) {
      filled[row] = best.x + best.across;
    }
    width = Math.max(width, best.x + best.across);
    const {box, scale} = cell;
    cells[cell.index] = {
      key: kinds[cell.index].key,
      // turned, what stood right of its foot lies below it, and what stood
      // above it, right of it
      footX:
        best.x + ATLAS_PAD - (best.turned ? -box.bottom : box.left) * scale,
      footY: best.y + ATLAS_PAD - (best.turned ? box.left : box.top) * scale,
      left: box.left * scale,
      top: box.top * scale,
      right: box.right * scale,
      bottom: box.bottom * scale,
      scale,
      turned: best.turned,
    };
  }
  return {cells, width};
}

/**
 * Lays the den out: from the left, the foreground's two copies, the dots,
 * the atlas on black and the atlas on white, all within what the narrowest
 * window shows of the picture.
 * @param {!Array<!Kind>} kinds Each kind of drawing.
 * @param {number} creatures How many creatures there are.
 * @return {?Den} Null where it cannot be laid out there.
 */
export function layDen(kinds, creatures) {
  if (kinds.length > MOST_KINDS || creatures > MOST_CREATURES) {
    return null;
  }
  const dotCount = dotCountOf(kinds.length, creatures);
  const atlasLeft = DOTS_X + Math.ceil(dotCount / ROWS) * DOT + GAP;
  const fits = packed =>
    atlasLeft + 2 * (Math.max(packed.width, 1) + GAP) <= DEN_RIGHT;
  let share = ATLAS_SHARES.most;
  let packed = pack(kinds, share);
  if (!fits(packed)) {
    let low = ATLAS_SHARES.least;
    let high = share;
    packed = pack(kinds, low);
    if (!fits(packed)) {
      return null;
    }
    for (let i = 0; i < ATLAS_SHARES.halvings; i++) {
      const middle = (low + high) / 2;
      const tried = pack(kinds, middle);
      if (fits(tried)) {
        low = middle;
        packed = tried;
      } else {
        high = middle;
      }
    }
    share = low;
  }
  const atlasWidth = Math.max(packed.width, 1);
  const whiteOffset = atlasWidth + GAP;
  const top = DEN_TOP + GAP;
  return {
    share,
    cells: packed.cells.map(cell => ({
      ...cell,
      footX: atlasLeft + cell.footX,
      footY: top + cell.footY,
    })),
    left: DEN_LEFT,
    right: atlasLeft + whiteOffset + atlasWidth + GAP,
    atlasLeft,
    atlasWidth,
    whiteOffset,
    dotCount,
  };
}

/**
 * @param {!Den} den
 * @param {!Array<!Creature>} creatures
 * @param {{day: number, sea: number, time: number, isReef: boolean}} pool
 *     The moment the picture is painted for, in seconds: how long since the
 *     player's day began and since the sea's last low water (clock.js's
 *     `dayS` and `sea`), and the painter's clock; and whether the pool is
 *     the reef: its water stands at one height, and its sand is whiter.
 * @param {!Array<!Meals>=} meals The residents' meals to come, `EATERS` of
 *     them at most.
 * @return {!Array<number>} Every dot's whole number, first to last.
 */
export function stageDots(den, creatures, pool, meals = []) {
  const within = (value, span) => ((value % span) + span) % span;
  const fine = value => Math.round(value * FINE);
  const dots = [
    KNOWN_WHOLE,
    creatures.length,
    den.cells.length,
    fine(den.left),
    fine(den.right),
    fine(den.whiteOffset),
    wholeOf(within(pool.day, DAY), [0, DAY], WHOLE),
    wholeOf(within(pool.time, TM_SPAN), [0, TM_SPAN], WHOLE),
    pool.isReef ? 1 : 0,
    wholeOf(within(pool.sea, TIDE_S), [0, TIDE_S], WHOLE),
  ];
  for (let eater = 0; eater < EATERS; eater++) {
    dots.push(...mealDots(meals[eater] ?? null));
  }
  for (const cell of den.cells) {
    dots.push(
      fine(cell.footX),
      fine(cell.footY),
      pair(fine(-cell.left), fine(cell.right)),
      pair(fine(-cell.top), fine(cell.bottom)),
      Math.round(cell.scale * SCALE_FINE) + (cell.turned ? TURNED : 0),
    );
  }
  for (const creature of creatures) {
    dots.push(...creatureDots(creature));
  }
  dots.push(KNOWN_WHOLE);
  return dots;
}

/**
 * Reads the dots back as the shader does.
 * @param {!Array<number>} dots Every dot's whole number.
 * @return {?{den: {left: number, right: number, whiteOffset: number,
 *     cells: !Array<!Cell>}, day: number, sea: number, time: number,
 *     isReef: boolean, creatures: !Array<!Creature>, meals: !Array<!Meals>}}
 *     What they say; null where the first or last is not `KNOWN`.
 */
export function readStage(dots) {
  if (dots[0] !== KNOWN_WHOLE) {
    return null;
  }
  const count = dots[1];
  const kinds = dots[2];
  if (dots[dotCountOf(kinds, count) - 1] !== KNOWN_WHOLE) {
    return null;
  }
  const cells = [];
  for (let k = 0; k < kinds; k++) {
    const at = HEADER_DOTS + KIND_DOTS * k;
    const [left, right] = split(dots[at + 2]);
    const [top, bottom] = split(dots[at + 3]);
    const turned = dots[at + 4] >= TURNED;
    cells.push({
      key: '',
      footX: dots[at] / FINE,
      footY: dots[at + 1] / FINE,
      left: -left / FINE,
      top: -top / FINE,
      right: right / FINE,
      bottom: bottom / FINE,
      scale: (dots[at + 4] - (turned ? TURNED : 0)) / SCALE_FINE,
      turned,
    });
  }
  const creatures = [];
  for (let i = 0; i < count; i++) {
    const at = HEADER_DOTS + KIND_DOTS * kinds + CREATURE_DOTS * i;
    creatures.push(readCreature(dots.slice(at, at + CREATURE_DOTS)));
  }
  const meals = [];
  for (let eater = 0; eater < EATERS; eater++) {
    const at = MEALS_FROM + MEAL_DOTS * eater;
    const meal = readMeal(dots.slice(at, at + MEAL_DOTS));
    if (meal !== null) {
      meals.push(meal);
    }
  }
  return {
    den: {
      left: dots[3] / FINE,
      right: dots[4] / FINE,
      whiteOffset: dots[5] / FINE,
      cells,
    },
    day: valueOf(dots[6], [0, DAY], WHOLE),
    sea: valueOf(dots[9], [0, TIDE_S], WHOLE),
    time: valueOf(dots[7], [0, TM_SPAN], WHOLE),
    isReef: dots[8] === 1,
    creatures,
    meals,
  };
}
