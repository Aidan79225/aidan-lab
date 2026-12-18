import {DAY_S, TIDE_S, tideLevel} from '../../domain/clock.js';

export const PICTURE = {width: 800, height: 500};

export const DEN_TOP = 416;

export const GAP = 2;

export const ATLAS_HEIGHT = PICTURE.height - DEN_TOP - 2 * GAP;

export const DOT = 3;

export const ROWS = Math.floor(ATLAS_HEIGHT / DOT);

export const NARROWEST_WINDOW = 1.2;

export const ALWAYS_SHOWN = {
  left: PICTURE.width / 2 - (PICTURE.height / 2) * NARROWEST_WINDOW,
  right: PICTURE.width / 2 + (PICTURE.height / 2) * NARROWEST_WINDOW,
};

export const WIDEST_FULL_HEIGHT_WINDOW = 3.2;

export const CANVAS = {
  left: PICTURE.width / 2 - (PICTURE.height / 2) * WIDEST_FULL_HEIGHT_WINDOW,
  width: PICTURE.height * WIDEST_FULL_HEIGHT_WINDOW,
};

export const DEN_LEFT = ALWAYS_SHOWN.left + GAP;
export const DEN_RIGHT = ALWAYS_SHOWN.right - GAP;

export const FRONT_SCALE = 0.075;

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

export const DOTS_X = FRONT.onBlack.x + FRONT.onBlack.width + GAP;

export const ATLAS_PAD = 2;

export const ATLAS_SHARES = {most: 2, least: 0.05, halvings: 20};

export const MOST_ATLAS_SCALE = 4;

export const DAY = DAY_S;
export {TIDE_S};

export const REEF_LEVEL = 0.5;

export const TM_SPAN = 4096;

export const WAKE_S = 4.5;

export const BAND = {top: 84, foot: {tide: 156, reef: 130}, past: 2.5};

export function tideLevelAt(seaSeconds, isReef) {
  return isReef ? REEF_LEVEL : tideLevel(seaSeconds / TIDE_S);
}

export const MOST_CREATURES = 240;
export const MOST_KINDS = 64;

export const KNOWN = [37, 200, 113];

export const COVERED = [118, 106, 92];

export const COVERED_MARGIN = 1;

export const HEADER_DOTS = 19;
export const KIND_DOTS = 5;
export const CREATURE_DOTS = 7;

export const MEALS_FROM = 10;
export const EATERS = 3;
export const MEAL_DOTS = 3;
export const PREY = 2;

export const NOBODY = 255;

export const MEAL_FINE = 16;
export const MEAL_BEFORE = 4;

export const MEALS_AHEAD_S = 3700;

const DOT_MOST = 16777215;

const HALF_DOT_MOST = 4095;

const LOW_16_MOST = 65535;
const HIGH_8_MOST = 255;

const KIND_PLACE = 2 ** 18;
const FLAGS_PLACE = 2 ** 12;

export const FINE = 16;

export const SCALE_FINE = 1e6;

export const TURNED = 8388608;

export const COVERS = [0.5, 1, 2];

const COVER_SPARE = 1.1;

const WIDEST_WINDOW = 2.4;

const ROUNDING_ROOM = 1e-9;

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
  const needed = (area / shown) * COVER_SPARE;
  return COVERS.find(cover => cover >= needed) ?? COVERS[COVERS.length - 1];
}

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

export const FLAGS = {
  turns: 1,
  flipped: 2,
  leans: 4,
  hops: 8,
  stretches: 16,
  floats: 32,
};

export const STRETCH = 0.05;

export const NARROWEST = 0.18;

export const WAVE = {
  across: [0.03, 0.011],
  height: [3, 2],
  rate: [1.5, -0.8],
};

function wrapped(angle) {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}

function wholeOf(value, range, most) {
  const [low, high] = range;
  const share = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return Math.round(share * most);
}

function valueOf(whole, range, most) {
  const [low, high] = range;
  return low + ((high - low) * whole) / most;
}

function pair(high, low) {
  return high * (HALF_DOT_MOST + 1) + low;
}

function split(value) {
  const high = Math.floor(value / (HALF_DOT_MOST + 1));
  return [high, value - high * (HALF_DOT_MOST + 1)];
}

export function bytesOf(value) {
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function wholeOfBytes(bytes) {
  return bytes[0] * 65536 + bytes[1] * 256 + bytes[2];
}

export function hex(bytes) {
  return '#' + bytes.map(byte => byte.toString(16).padStart(2, '0')).join('');
}

const KNOWN_WHOLE = wholeOfBytes(KNOWN);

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
  const [firstPrey, nextPrey] = isTooLate ? [prey[1], prey[0]] : prey;
  return [
    pair(
      Math.min(HALF_DOT_MOST, meals),
      Math.min(HALF_DOT_MOST, Math.round(meal.every)),
    ),
    Math.min(DOT_MOST, Math.round(first * MEAL_FINE)),
    meal.column * 65536 + firstPrey * 256 + nextPrey,
  ];
}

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

export function mealAt(meal, t, lead) {
  const since = t - meal.first;
  const nth = Math.min(
    meal.meals - 1,
    Math.max(0, Math.floor((since + lead) / meal.every)),
  );
  return {prey: meal.prey[nth % 2], t: since - nth * meal.every};
}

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

export function creatureDots(creature) {
  const a = creature.flags & FLAGS.leans ? RANGES.lean : RANGES.across;
  const b = creature.flags & FLAGS.floats ? RANGES.angle : RANGES.upDown;
  return [
    wholeOf(creature.rise, RANGES.rise, HIGH_8_MOST) * (LOW_16_MOST + 1) +
      wholeOf(creature.x, RANGES.x, LOW_16_MOST),
    wholeOf(creature.y, RANGES.y, DOT_MOST),
    creature.kind * KIND_PLACE +
      creature.flags * FLAGS_PLACE +
      wholeOf(creature.scale, RANGES.scale, HALF_DOT_MOST),
    pair(
      wholeOf(creature.aRange, a, HALF_DOT_MOST),
      wholeOf(creature.aAngle, RANGES.angle, HALF_DOT_MOST),
    ),
    wholeOf(creature.aRate, RANGES.rate, DOT_MOST),
    pair(
      wholeOf(creature.bRange, b, HALF_DOT_MOST),
      wholeOf(creature.bAngle, RANGES.angle, HALF_DOT_MOST),
    ),
    wholeOf(creature.bRate, RANGES.rate, DOT_MOST),
  ];
}

export function readCreature(dots) {
  const kind = Math.floor(dots[2] / KIND_PLACE);
  const flags =
    Math.floor(dots[2] / FLAGS_PLACE) - kind * (KIND_PLACE / FLAGS_PLACE);
  const a = flags & FLAGS.leans ? RANGES.lean : RANGES.across;
  const b = flags & FLAGS.floats ? RANGES.angle : RANGES.upDown;
  const [aRange, aAngle] = split(dots[3]);
  const [bRange, bAngle] = split(dots[5]);
  const rise = Math.floor(dots[0] / (LOW_16_MOST + 1));
  const x = dots[0] - rise * (LOW_16_MOST + 1);
  return {
    x: valueOf(x, RANGES.x, LOW_16_MOST),
    y: valueOf(dots[1], RANGES.y, DOT_MOST),
    rise: valueOf(rise, RANGES.rise, HIGH_8_MOST),
    kind,
    flags,
    scale: valueOf(dots[2] % FLAGS_PLACE, RANGES.scale, HALF_DOT_MOST),
    aRange: valueOf(aRange, a, HALF_DOT_MOST),
    aAngle: valueOf(aAngle, RANGES.angle, HALF_DOT_MOST),
    aRate: valueOf(dots[4], RANGES.rate, DOT_MOST),
    bRange: valueOf(bRange, b, HALF_DOT_MOST),
    bAngle: valueOf(bAngle, RANGES.angle, HALF_DOT_MOST),
    bRate: valueOf(dots[6], RANGES.rate, DOT_MOST),
  };
}

export function widthOf(going) {
  const turning = Math.min(1, Math.max(-1, going * 5));
  if (Math.abs(turning) < NARROWEST) {
    return turning < 0 ? -NARROWEST : NARROWEST;
  }
  return turning;
}

export function waveAt(x, first, second, t) {
  return (
    Math.sin(x * WAVE.across[0] + first + WAVE.rate[0] * t) * WAVE.height[0] +
    Math.sin(x * WAVE.across[1] + second + WAVE.rate[1] * t) * WAVE.height[1]
  );
}

export function movedAt(t, wokenBefore = WAKE_S) {
  const wokenFor = wokenBefore + t;
  const asleep = 1 - Math.min(wokenFor / WAKE_S, 1);
  return t - wokenFor * asleep * asleep;
}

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

export function dotCountOf(kinds, creatures) {
  return HEADER_DOTS + KIND_DOTS * kinds + CREATURE_DOTS * creatures + 1;
}

export function dotAt(index) {
  const column = Math.floor(index / ROWS);
  return {
    x: DOTS_X + column * DOT + DOT / 2,
    y: DEN_TOP + GAP + (index - column * ROWS) * DOT + DOT / 2,
  };
}

function boxWithFoot(box) {
  return {
    left: Math.min(box.left, 0),
    top: Math.min(box.top, 0),
    right: Math.max(box.right, 0),
    bottom: Math.max(box.bottom, 0),
  };
}

function scaleOf(kind, share) {
  const {left, top, right, bottom} = boxWithFoot(kind.box);
  const narrower = Math.max(Math.min(bottom - top, right - left), 1);
  const most = (ATLAS_HEIGHT - 2 * ATLAS_PAD) / narrower - ROUNDING_ROOM;
  return Math.min(kind.largest * share, most, MOST_ATLAS_SCALE);
}

const PACKING_ORDERS = [
  cell => Math.max(cell.width, cell.height),
  cell => cell.height,
  cell => cell.width,
  cell => cell.width * cell.height,
];

function pack(kinds, share) {
  const sized = kinds.map((kind, index) => {
    const scale = scaleOf(kind, share);
    const box = boxWithFoot(kind.box);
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

function packInOrder(kinds, order) {
  const filledAcrossByRow = new Array(ATLAS_HEIGHT).fill(0);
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
          x = Math.max(x, filledAcrossByRow[row]);
        }
        if (best === null || x + across < best.x + best.across) {
          best = {x, y, across, down, turned};
        }
      }
    }
    for (let row = best.y; row < best.y + best.down; row++) {
      filledAcrossByRow[row] = best.x + best.across;
    }
    width = Math.max(width, best.x + best.across);
    const {box, scale} = cell;
    cells[cell.index] = {
      key: kinds[cell.index].key,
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

export function wrap(value, span) {
  return ((value % span) + span) % span;
}

const MARK_DOT = 0;
const CREATURE_COUNT_DOT = 1;
const KIND_COUNT_DOT = 2;
const DEN_LEFT_DOT = 3;
const DEN_RIGHT_DOT = 4;
const WHITE_OFFSET_DOT = 5;
const DAY_DOT = 6;
const PAINTER_CLOCK_DOT = 7;
const WAKE_AND_REEF_DOT = 8;
const SEA_DOT = 9;

export function stageDots(den, creatures, pool, meals = []) {
  const fine = value => Math.round(value * FINE);
  const dots = [];
  dots[MARK_DOT] = KNOWN_WHOLE;
  dots[CREATURE_COUNT_DOT] = creatures.length;
  dots[KIND_COUNT_DOT] = den.cells.length;
  dots[DEN_LEFT_DOT] = fine(den.left);
  dots[DEN_RIGHT_DOT] = fine(den.right);
  dots[WHITE_OFFSET_DOT] = fine(den.whiteOffset);
  dots[DAY_DOT] = wholeOf(wrap(pool.day, DAY), [0, DAY], DOT_MOST);
  dots[PAINTER_CLOCK_DOT] = wholeOf(
    wrap(pool.time, TM_SPAN),
    [0, TM_SPAN],
    DOT_MOST,
  );
  dots[WAKE_AND_REEF_DOT] = pair(
    wholeOf(pool.wokenFor ?? WAKE_S, [0, WAKE_S], HALF_DOT_MOST),
    pool.isReef ? 1 : 0,
  );
  dots[SEA_DOT] = wholeOf(wrap(pool.sea, TIDE_S), [0, TIDE_S], DOT_MOST);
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

export function readStage(dots) {
  if (dots[MARK_DOT] !== KNOWN_WHOLE) {
    return null;
  }
  const count = dots[CREATURE_COUNT_DOT];
  const kinds = dots[KIND_COUNT_DOT];
  if (dots[dotCountOf(kinds, count) - 1] !== KNOWN_WHOLE) {
    return null;
  }
  const [woken, reef] = split(dots[WAKE_AND_REEF_DOT]);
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
      left: dots[DEN_LEFT_DOT] / FINE,
      right: dots[DEN_RIGHT_DOT] / FINE,
      whiteOffset: dots[WHITE_OFFSET_DOT] / FINE,
      cells,
    },
    day: valueOf(dots[DAY_DOT], [0, DAY], DOT_MOST),
    sea: valueOf(dots[SEA_DOT], [0, TIDE_S], DOT_MOST),
    time: valueOf(dots[PAINTER_CLOCK_DOT], [0, TM_SPAN], DOT_MOST),
    isReef: reef === 1,
    wokenFor: valueOf(woken, [0, WAKE_S], HALF_DOT_MOST),
    creatures,
    meals,
  };
}
