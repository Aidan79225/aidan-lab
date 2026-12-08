/**
 * @fileoverview The stage: a backdrop the GPU moves, over one still picture
 * of the pool that leaves every creature out of it. The picture carries the
 * creatures instead in a den at its foot, in the middle, where the prompt
 * box mostly covers it:
 *
 * - an atlas, each kind's one drawing in a cell of its own, once on black
 *   and once on white, which together tell how see-through each of its
 *   points is;
 * - the pool's foreground (the rock walls and the weed nearest of all),
 *   drawn small on black and on white, which tells where it stands in front
 *   of the water;
 * - a grid of dots whose colours say where each creature stood when the
 *   picture was painted, which drawing it is, and how it moves; how far
 *   into dusk and night the pool is; and what the sand under the den shows:
 *   where the light's lines on it stood, and whether it is the reef's.
 *
 * The den is painted over the pool's light, so that its drawings keep their
 * own colours. The shader (stage_shader.ts) reads them back and draws every
 * creature where it is at each frame, in the order the painter put them
 * down, behind the foreground, and lights it as the painter lights the pool
 * where it is. This file lays the den out, writes the dots, reads them back as
 * the shader does, and moves a creature as the shader does (`motionAt`), so
 * that a test can hold the shader's arithmetic to the painter's. The two
 * files share the numbers below; a test holds them to it.
 */

/** The picture's own size, in its units. */
export const PICTURE = {width: 800, height: 500};

/** The den's top; it reaches down to the picture's foot. */
export const DEN_TOP = 416;

/** The space between the den's parts and around them. */
export const GAP = 2;

/** The side of one dot; dots touch, and are read at their middles. */
export const DOT = 3;

/** How many dots stand in each column of the grid. */
export const ROWS = 26;

/** Where the grid of dots starts, across: the den is laid out about it. */
export const DOTS_X = 375;

/** How much smaller the foreground is drawn in the den. */
export const FRONT_SCALE = 0.075;

/** The foreground's two small copies, on black over on white. */
export const FRONT = (() => {
  const width = PICTURE.width * FRONT_SCALE;
  const height = PICTURE.height * FRONT_SCALE;
  const x = DOTS_X - GAP - width;
  const top = DEN_TOP + GAP;
  return {
    onBlack: {x, y: top, width, height},
    onWhite: {x, y: top + height + GAP, width, height},
  };
})();

/** How tall the atlas is: the den's height inside its gaps. */
export const ATLAS_HEIGHT = PICTURE.height - DEN_TOP - 2 * GAP;

/** The clear room round each drawing in its cell, in the atlas's units. */
export const ATLAS_PAD = 2;

/**
 * How large each drawing is kept in the atlas, as a share of the largest it
 * is drawn in the pool, largest first: the largest at which the den stays
 * within `DEN_WIDEST` is taken, so that each kind is drawn larger than it is
 * kept by the same, the least it can be (but for one too tall for the atlas
 * at that share, kept smaller).
 */
export const ATLAS_SHARES = Array.from({length: 77}, (_, i) => 2 * 0.97 ** i);

/** The largest a drawing is kept in the atlas, against its own size: the
 * screen shows no more of it. */
export const MOST_ATLAS_SCALE = 4;

/** The widest the den may be. */
export const DEN_WIDEST = 600;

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

/**
 * How fast the light's lines on the sand move (pool_painter.js): each is two
 * waves, the first going one way and the second the other, so many radians
 * a second.
 */
export const GLINT_RATES = [0.9, 1.3];

/** The most creatures the stage carries, and the most kinds of drawing. */
export const MOST_CREATURES = 240;
export const MOST_KINDS = 64;

/** The first dot's colour, which tells the shader it reads the dots right;
 * the last dot is it again, which tells it the grid is whole. */
export const KNOWN = [37, 200, 113];

/** How many dots the header takes, each kind, and each creature. */
export const HEADER_DOTS = 11;
export const KIND_DOTS = 5;
export const CREATURE_DOTS = 7;

/** The whole numbers a dot can say: 24 bits. */
const WHOLE = 16777215;

/** Half of a dot: 12 bits. */
const HALF_WHOLE = 4095;

/** Header numbers are kept to a sixteenth of a unit. */
export const FINE = 16;

/** Each kind's scale in the atlas is kept to a millionth. */
export const SCALE_FINE = 1e6;

/**
 * What each creature's dots say, and the ranges they span:
 * - where it stood when painted, x and y (24 bits each);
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
 * A creature as the stage keeps it: where it stood, which drawing, and how
 * it moves, in numbers the dots can say.
 * @typedef {{x: number, y: number, kind: number, flags: number,
 *     scale: number, aRange: number, aAngle: number, aRate: number,
 *     bRange: number, bAngle: number, bRate: number}} Creature
 */

/**
 * @param {{x: number, y: number, scale: number, dir: number,
 *     said: (!Object|undefined)}} put What the painter put down: where,
 *     how large, which way it faces, and what it said of how it moves.
 * @param {number} kind Which drawing it is, in the atlas.
 * @return {!Creature}
 */
export function creatureOf(put, kind) {
  const said = put.said || {};
  let flags = 0;
  const facing = (put.dir < 0 ? -1 : 1) * (put.scale < 0 ? -1 : 1);
  const creature = {
    x: put.x,
    y: put.y,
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
    wholeOf(creature.x, RANGES.x, WHOLE),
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
  return {
    x: valueOf(dots[0], RANGES.x, WHOLE),
    y: valueOf(dots[1], RANGES.y, WHOLE),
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
 * @return {{x: number, y: number, across: number, long: number,
 *     lean: number}} Its foot; how wide it is drawn, -1 to 1 (facing back
 *     to facing on); how much longer than tall (a stretch); and its lean
 *     about its foot, in radians.
 */
export function motionAt(creature, t) {
  const {flags} = creature;
  const aNow = creature.aAngle + creature.aRate * t;
  const bNow = creature.bAngle + creature.bRate * t;
  let x = creature.x;
  let y = creature.y;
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
 * far the drawing reaches from it there, in the picture's units, and how
 * much larger than its own size it is kept there.
 * @typedef {{key: string, footX: number, footY: number, left: number,
 *     top: number, right: number, bottom: number, scale: number}} Cell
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
 * @param {number} share One of `ATLAS_SHARES`.
 * @return {number} How much larger than its own size the kind is kept in
 *     the atlas: the share of the largest it is drawn, but no taller than
 *     the atlas holds.
 */
function scaleOf(kind, share) {
  const {top, bottom} = reaching(kind.box);
  const tallest = (ATLAS_HEIGHT - 2 * ATLAS_PAD) / Math.max(bottom - top, 1);
  return Math.min(kind.largest * share, tallest, MOST_ATLAS_SCALE);
}

/**
 * Packs drawings into columns as tall as the atlas, tallest first.
 * @param {!Array<!Kind>} kinds
 * @param {number} share One of `ATLAS_SHARES`.
 * @return {{cells: !Array<!Cell>, width: number}} Each kind's cell, with its
 *     foot measured from the atlas's top left, in kind order.
 */
function pack(kinds, share) {
  const sized = kinds.map((kind, index) => {
    const scale = scaleOf(kind, share);
    const {left, top, right, bottom} = reaching(kind.box);
    return {
      index,
      scale,
      width: Math.ceil((right - left) * scale) + 2 * ATLAS_PAD,
      height: Math.ceil((bottom - top) * scale) + 2 * ATLAS_PAD,
    };
  });
  const order = [...sized].sort(
    (a, b) => b.height - a.height || a.index - b.index,
  );
  const cells = new Array(kinds.length);
  let columnX = 0;
  let columnWidth = 0;
  let y = 0;
  for (const cell of order) {
    if (y + cell.height > ATLAS_HEIGHT) {
      columnX += columnWidth;
      columnWidth = 0;
      y = 0;
    }
    const {key} = kinds[cell.index];
    const box = reaching(kinds[cell.index].box);
    const {scale} = cell;
    cells[cell.index] = {
      key,
      footX: columnX + ATLAS_PAD - box.left * scale,
      footY: y + ATLAS_PAD - box.top * scale,
      left: box.left * scale,
      top: box.top * scale,
      right: box.right * scale,
      bottom: box.bottom * scale,
      scale,
    };
    columnWidth = Math.max(columnWidth, cell.width);
    y += cell.height;
  }
  return {cells, width: columnX + columnWidth};
}

/**
 * Lays the den out: from the left, the atlas on black, the foreground's two
 * copies, the dots, and the atlas on white, all within what the narrowest
 * window shows of the picture.
 * @param {!Array<!Kind>} kinds Each kind of drawing.
 * @param {number} creatures How many creatures there are.
 * @return {?Den} Null where it cannot be laid out within `DEN_WIDEST`.
 */
export function layDen(kinds, creatures) {
  if (kinds.length > MOST_KINDS || creatures > MOST_CREATURES) {
    return null;
  }
  const dotCount = dotCountOf(kinds.length, creatures);
  const whiteLeft = DOTS_X + Math.ceil(dotCount / ROWS) * DOT + GAP;
  for (const share of ATLAS_SHARES) {
    const packed = pack(kinds, share);
    const atlasWidth = Math.max(packed.width, 1);
    const atlasLeft = FRONT.onBlack.x - GAP - atlasWidth;
    const left = atlasLeft - GAP;
    const right = whiteLeft + atlasWidth + GAP;
    if (
      left < ALWAYS_SHOWN.left ||
      right > ALWAYS_SHOWN.right ||
      right - left > DEN_WIDEST
    ) {
      continue;
    }
    const top = DEN_TOP + GAP;
    return {
      share,
      cells: packed.cells.map(cell => ({
        ...cell,
        footX: atlasLeft + cell.footX,
        footY: top + cell.footY,
      })),
      left,
      right,
      atlasLeft,
      atlasWidth,
      whiteOffset: whiteLeft - atlasLeft,
      dotCount,
    };
  }
  return null;
}

/**
 * @param {!Den} den
 * @param {!Array<!Creature>} creatures
 * @param {{dusk: number, night: number}} light How far into dusk and into
 *     night the pool is, 0 to 1 each (pool_painter.js's `lightOf`).
 * @param {{time: number, isReef: boolean}} sand What the sand under the den
 *     shows: the seconds the picture was painted at, where the light's lines
 *     on it stood then, and whether it is the reef's, whiter.
 * @return {!Array<number>} Every dot's whole number, first to last.
 */
export function stageDots(den, creatures, light, sand) {
  const fine = value => Math.round(value * FINE);
  const dots = [
    KNOWN_WHOLE,
    creatures.length,
    den.cells.length,
    fine(den.left),
    fine(den.right),
    fine(den.whiteOffset),
    wholeOf(light.dusk, [0, 1], WHOLE),
    wholeOf(light.night, [0, 1], WHOLE),
    wholeOf(wrapped(sand.time * GLINT_RATES[0]), RANGES.angle, WHOLE),
    wholeOf(wrapped(-sand.time * GLINT_RATES[1]), RANGES.angle, WHOLE),
    sand.isReef ? 1 : 0,
  ];
  for (const cell of den.cells) {
    dots.push(
      fine(cell.footX),
      fine(cell.footY),
      pair(fine(-cell.left), fine(cell.right)),
      pair(fine(-cell.top), fine(cell.bottom)),
      Math.round(cell.scale * SCALE_FINE),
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
 *     cells: !Array<!Cell>}, light: {dusk: number, night: number},
 *     sand: {glints: !Array<number>, isReef: boolean},
 *     creatures: !Array<!Creature>}}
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
    cells.push({
      key: '',
      footX: dots[at] / FINE,
      footY: dots[at + 1] / FINE,
      left: -left / FINE,
      top: -top / FINE,
      right: right / FINE,
      bottom: bottom / FINE,
      scale: dots[at + 4] / SCALE_FINE,
    });
  }
  const creatures = [];
  for (let i = 0; i < count; i++) {
    const at = HEADER_DOTS + KIND_DOTS * kinds + CREATURE_DOTS * i;
    creatures.push(readCreature(dots.slice(at, at + CREATURE_DOTS)));
  }
  return {
    den: {
      left: dots[3] / FINE,
      right: dots[4] / FINE,
      whiteOffset: dots[5] / FINE,
      cells,
    },
    light: {dusk: dots[6] / WHOLE, night: dots[7] / WHOLE},
    sand: {
      glints: [dots[8], dots[9]].map(dot => valueOf(dot, RANGES.angle, WHOLE)),
      isReef: dots[10] === 1,
    },
    creatures,
  };
}
