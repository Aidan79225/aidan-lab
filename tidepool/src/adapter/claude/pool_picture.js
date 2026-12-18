import {secondsIntoDay, secondsSinceLowWater} from '../../domain/clock.js';
import * as R from '../../domain/residents.js';
import * as sim from '../../domain/sim.js';
import {
  FLOOR,
  ICON,
  buildScene,
  icon88,
  put,
  unitOf,
} from '../../presenter/art.js';
import {
  EFFECT_SECONDS,
  FED_ENOUGH,
  SCENERY,
  SHOWN,
  SPECKS,
  driftSpot,
  floatSize,
  greetingHeart,
  paintEffects,
  paintPool,
  readyGlow,
  residentSpot,
  skyOf,
  stageMeals,
  surfaceYOf,
  tideLevelOf,
  visitorSpot,
  wantsBubble,
  wantsOf,
  waveYOf,
} from '../../presenter/pool_painter.js';
import {LAST_SEEN_AFTER_BITE_S} from '../../presenter/meal.js';
import {putResident, residentIcon88} from '../../presenter/resident_art.js';
import {
  MOTION_STYLE,
  TRAIL,
  creatureMotion,
  creaturePose,
  creatureTrail,
  eatenMotion,
  mealMotion,
  sceneryMotion,
  sceneryTrail,
} from './svg_motion.js';
import {ROOT_ATTRIBUTES, SvgContext} from './svg_context.js';
import {extentOf} from './extent.js';
import {
  ATLAS_HEIGHT,
  BAND,
  COVERED,
  COVERED_MARGIN,
  DEN_TOP,
  DOT as STAGE_DOT,
  MEALS_AHEAD_S,
  PREY,
  FRONT as STAGE_FRONT,
  FRONT_SCALE as STAGE_FRONT_SCALE,
  RANGES as STAGE_RANGES,
  REEF_LEVEL,
  bytesOf,
  creatureOf,
  dotAt,
  hex,
  coverOf,
  layDen,
  stageDots,
  tideLevelAt,
} from './stage.js';

const FRONT_ID = 'pool-front';
const UNDER_ID = 'pool-under';
const POOL_ID = 'pool-all';

const COVER_ID = 'pool-cover';

const COVER_OPEN = `<g id="${COVER_ID}">`;

export function uncovered(source) {
  const from = source.lastIndexOf(COVER_OPEN);
  if (from < 0) {
    return source;
  }
  return source.slice(0, from) + '</svg>';
}

const SELF_CLOSED_TAG = /<([A-Za-z][\w:-]*)[^<>]*?\/>/g;

export function stillLengthOf(source) {
  let length = source.length;
  for (const tag of source.matchAll(SELF_CLOSED_TAG)) {
    length += tag[1].length + 2;
  }
  return length;
}

const NOTHING_PASSING = {
  inHand: null,
  tap: {x: 0, y: 0, t: -9},
  washSeconds: -1,
  reveal: null,
  nextHeart: Infinity,
};

const NOBODY_PASSING = {visitor: null, drifts: []};

const WORRIED_MARK = '-';

const WORRIED_BELOW = 0.6;

const ATLAS_POSE_S = 3;

const ICON88 = {width: 88, height: 88};

const POOL_FRAME = 'preserveAspectRatio="xMidYMax slice"';

function makeStamp(draw, keyOf, low, moves, lift = null, trail = TRAIL) {
  return (c, id, x, y, scale, dir, tm, seed, mood, shadow, stretch, said) => {
    const motion = moves ? said : undefined;
    const isContent = mood === undefined || mood >= WORRIED_BELOW;
    const key = keyOf(id, isContent);
    c.define(key, layer => {
      draw(
        layer,
        id,
        0,
        0,
        1,
        1,
        ATLAS_POSE_S,
        ICON,
        isContent ? 1 : low,
        shadow,
      );
    });
    const long = stretch || 1;
    const facing = dir < 0 ? -1 : 1;
    const across = motion && motion.turns ? facing : dir;
    if (lift && !(lift.keptInPool && lift.keptInPool(id))) {
      if (!lift.kinds.has(key)) {
        lift.kinds.set(key, {
          key,
          box: boxOf(key, draw, id, isContent ? 1 : low),
          largest: 0,
        });
      }
      const kind = lift.kinds.get(key);
      kind.largest = Math.max(kind.largest, Math.abs(scale));
      lift.puts.push({key, id, seed, x, y, scale, dir, said});
      return;
    }
    const stamp = (groups, wide = across) => {
      groups.forEach(group => c.open(group));
      c.save();
      c.translate(x, y);
      c.scale(scale * wide * long, scale / long);
      c.use(key);
      c.restore();
      groups.forEach(() => c.close());
    };
    if (moves) {
      const {around, own} = creatureMotion(motion, x, y, facing);
      if (motion && motion.meal) {
        const {hides, goes, bites} = mealMotion(motion.meal, x, y);
        stamp([hides, around, own].filter(Boolean));
        stamp([goes, bites], Math.abs(across) || 1);
        return;
      }
      const eaten =
        motion && motion.eaten ? eatenMotion(motion.eaten, x, y) : '';
      stamp([around, own, eaten].filter(Boolean));
      return;
    }
    for (const {ago, opacity} of trail) {
      const then = creatureTrail(said, x, y, ago);
      if (then !== null) {
        stamp([` opacity="${opacity}"${then}`]);
      }
    }
    stamp([creaturePose(said, x, y)].filter(Boolean));
  };
}

const BOX_BY_KEY = new Map();

function boxOf(key, draw, id, mood) {
  let box = BOX_BY_KEY.get(key);
  if (box === undefined) {
    box = extentOf(c =>
      draw(c, id, 0, 0, 1, 1, ATLAS_POSE_S, ICON, mood, true),
    );
    BOX_BY_KEY.set(key, box);
  }
  return box;
}

function makeMark(context) {
  const opened = [];
  return motion => {
    if (motion) {
      const groups = sceneryMotion(motion);
      groups.forEach(group => context.open(group));
      opened.push(groups.length);
      return;
    }
    for (let left = opened.pop() || 0; left > 0; left--) {
      context.close();
    }
  };
}

function makeStillMark(context, trail = TRAIL) {
  const opened = [];
  return motion => {
    if (motion) {
      const id = context.doc.nextId('m');
      context.open(` id="${id}"`);
      opened.push({id, motion});
      return;
    }
    const last = opened.pop();
    if (last === undefined) {
      return;
    }
    context.close();
    for (const {ago, opacity} of trail) {
      const then = sceneryTrail(last.motion, ago);
      if (then !== null) {
        context.copy(last.id, ` opacity="${opacity}"${then}`);
      }
    }
  };
}

function documentOf(context) {
  const body = context.body();
  return {body, defs: context.defs()};
}

function viewBoxOf({width, height, canvas}) {
  return canvas === undefined
    ? `0 0 ${width} ${height}`
    : `${canvas.left} 0 ${canvas.width} ${height}`;
}

function write(frame, viewBox, context, style) {
  const {body, defs} = documentOf(context);
  return compose(frame, viewBox, style, defs, body);
}

function compose(frame, viewBox, style, defs, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"` +
    ` ${frame} ${ROOT_ATTRIBUTES}>` +
    `${style}<defs>${defs}</defs>${body}</svg>`
  );
}

const TIDE_PAIRING_ROOM = 1e-6;

function risesOf(low, high) {
  if (low.length !== high.length) {
    return null;
  }
  const [least, most] = STAGE_RANGES.rise;
  const rises = [];
  for (const [i, put] of low.entries()) {
    const other = high[i];
    const rise = put.y - other.y;
    if (
      other.key !== put.key ||
      Math.abs(other.x - put.x) > TIDE_PAIRING_ROOM ||
      rise < least - TIDE_PAIRING_ROOM ||
      rise > most + TIDE_PAIRING_ROOM
    ) {
      return null;
    }
    rises.push(Math.min(most, Math.max(least, rise)));
  }
  return rises;
}

function paintDen(context, den) {
  const top = DEN_TOP + 2;
  for (const {offset, color} of [
    {offset: 0, color: '#000000'},
    {offset: den.whiteOffset, color: '#ffffff'},
  ]) {
    context.fillStyle = color;
    context.fillRect(den.atlasLeft + offset, top, den.atlasWidth, ATLAS_HEIGHT);
    for (const cell of den.cells) {
      context.save();
      context.translate(cell.footX + offset, cell.footY);
      if (cell.turned) {
        context.rotate(Math.PI / 2);
      }
      context.scale(cell.scale, cell.scale);
      context.use(cell.key);
      context.restore();
    }
  }
  for (const {at, color} of [
    {at: STAGE_FRONT.onBlack, color: '#000000'},
    {at: STAGE_FRONT.onWhite, color: '#ffffff'},
  ]) {
    paintFront(context, at, color, STAGE_FRONT_SCALE);
  }
}

function paintFront(context, at, color, scale) {
  context.fillStyle = color;
  context.fillRect(at.x, at.y, at.width, at.height);
  context.save();
  context.beginPath();
  context.rect(at.x, at.y, at.width, at.height);
  context.clip();
  context.copy(
    FRONT_ID,
    ` transform="translate(${at.x} ${at.y})scale(${scale})"`,
  );
  context.restore();
}

function paintStageDots(context, dots) {
  dots.forEach((value, index) => {
    const {x, y} = dotAt(index);
    context.fillStyle = hex(bytesOf(value));
    context.fillRect(
      x - STAGE_DOT / 2,
      y - STAGE_DOT / 2,
      STAGE_DOT,
      STAGE_DOT,
    );
  });
}

const PAINTER_WAVE_STEP = 12;
const WAVE_STEP = 2 * PAINTER_WAVE_STEP;

const COVER_LEVELS = [
  ...['motes', 'school', 'rays', SPECKS, 'bloom', 'sky', 'surface', 'weeds']
    .reduce(
      (levels, gone) => [
        ...levels,
        levels[levels.length - 1].filter(p => p !== gone),
      ],
      [[...SCENERY, SPECKS]],
    )
    .map(parts => ({parts, share: 1})),
  ...[0.85, 0.7, 0.55, 0.4, 0.25, 0.1, 0].map(share => ({
    parts: ['light'],
    share,
  })),
];

function momentOf(state, options) {
  return {
    at: options.at ?? state.wall ?? 0,
    zone: options.zone ?? state.zone ?? 0,
  };
}

function paintCover(
  session,
  options,
  detail,
  stage,
  level,
  least = leastShownReach(session, options, detail, stage, level),
  reaches = null,
) {
  const {parts, share} = level;
  const {width, height, covered, isCalm = false} = options;
  const {left: skyLeft, width: skyWidth} = options.canvas ?? {left: 0, width};
  const state = session.state;
  const isReef = sim.habOf(state) === 'reef';
  const time = options.time + covered.lead;
  const moment = momentOf(state, options);
  const coverMomentMs = moment.at + covered.lead * 1000;
  const tideLevel = tideLevelAt(secondsSinceLowWater(coverMomentMs), isReef);
  const context = stage.context.sequel();
  const still = [];
  const stamp = (draw, keyOf, low) =>
    share <= 0 ? () => {} : makeStamp(draw, keyOf, low, false, null, still);
  const stampCreature = (draw, keyOf, low) => {
    const stampIt = stamp(draw, keyOf, low);
    return (c, id, x, y, scale, dir, tm, seed, mood, ...rest) => {
      const isContent = mood === undefined || mood >= WORRIED_BELOW;
      const box = boxOf(keyOf(id, isContent), draw, id, isContent ? 1 : low);
      const reach =
        Math.abs(scale) *
        Math.hypot(box.right - box.left, box.bottom - box.top);
      if (reaches !== null) {
        reaches.push(reach);
      }
      if (reach >= least) {
        stampIt(c, id, x, y, scale, dir, tm, seed, mood, ...rest);
      }
    };
  };
  const stampResident = stampCreature(
    putResident,
    (form, isAwake) => 'r-' + form + (isAwake ? '' : '-z'),
    0,
  );
  const unit = unitOf(width, height);
  const alongWave = () => {
    for (let x = 0; x <= width + WAVE_STEP; x += WAVE_STEP) {
      context.lineTo(x, waveYOf(height, tideLevel, x, time));
    }
  };
  const foot = isReef ? BAND.foot.reef : BAND.foot.tide;
  const every = [...SCENERY, SPECKS];
  const shown = every.filter(part => parts.includes(part));
  const copyWithin = id => {
    context.clip();
    context.copy(id);
    context.restore();
  };
  const view = {
    ...NOTHING_PASSING,
    W: width,
    H: height,
    scene: stage.scene,
    st: {...state, wall: coverMomentMs, zone: moment.zone},
    ahead: (options.ahead ?? 0) + covered.lead,
    session: isCalm ? NOBODY_PASSING : session,
    tideLevel,
    things: [],
    seen: {...state.counts},
    born: {},
    hearts: [],
    sparks: [],
    ripples: [],
    floats: [],
    moved: {},
    density: detail.density,
    put: stampCreature(
      put,
      (id, isContent) => id + (isContent ? '' : '-sad'),
      0.3,
    ),
    putResident: (c, form, ...rest) => {
      if (R.stageOf(form) !== 0) {
        stampResident(c, form, ...rest);
      }
    },
    shedShells: [],
    wants: options.wants,
    putWants: stamp(
      (c, eats, x, y, scale) => wantsBubble(c, eats, x, y, scale, unit),
      eats => 'w-' + eats,
      1,
    ),
    putGlow: stamp(readyGlow, id => 'g-' + id, 1),
    without: every.filter(part => !shown.includes(part)),
    stills: name => {
      if (name === 'sky' && shown.includes('sky')) {
        context.save();
        context.beginPath();
        context.rect(skyLeft, 0, skyWidth, foot);
        context.clip();
      } else if (name === 'under') {
        if (shown.includes('sky')) {
          context.restore();
        }
        context.save();
        context.beginPath();
        context.moveTo(0, foot);
        alongWave();
        context.lineTo(width, foot);
        context.closePath();
        copyWithin(UNDER_ID);
        const {left, right} = stage.den;
        context.save();
        context.beginPath();
        context.rect(left, DEN_TOP, right - left, height - DEN_TOP);
        copyWithin(POOL_ID);
      } else if (name === 'fore') {
        context.copy(FRONT_ID);
      }
    },
  };
  paintPool(context, view, time, sim.rates(state));
  const at = dotAt(0);
  const side = STAGE_DOT + 2 * COVERED_MARGIN;
  context.fillStyle = hex(COVERED);
  context.fillRect(at.x - side / 2, at.y - side / 2, side, side);
  const {body, defs} = documentOf(context);
  return (
    COVER_OPEN + (defs === '' ? '' : `<defs>${defs}</defs>`) + body + '</g>'
  );
}

function leastShownReach(session, options, detail, stage, level) {
  if (level.share >= 1) {
    return 0;
  }
  if (level.share <= 0) {
    return Infinity;
  }
  if (stage.reaches === undefined) {
    const reaches = [];
    const measuringLevel = {parts: ['light'], share: 1};
    paintCover(session, options, detail, stage, measuringLevel, 0, reaches);
    stage.reaches = reaches.sort((a, b) => b - a);
  }
  const kept = Math.ceil(stage.reaches.length * level.share);
  return stage.reaches[kept - 1] ?? Infinity;
}

function mealsOf(view, puts) {
  const rates = sim.rates(view.st);
  const columnOf = (isOne, id, seed) =>
    puts.findIndex(put => isOne(put) && put.id === id && put.seed === seed);
  const isResident = put => put.key.startsWith('r-');
  const isCreature = put => put.key === put.id || put.key === put.id + '-sad';
  return stageMeals(view, rates, MEALS_AHEAD_S, PREY)
    .map(meal => ({
      column: columnOf(isResident, meal.form, meal.seed),
      prey: meal.prey
        .map(prey => columnOf(isCreature, prey.id, prey.seed))
        .filter(column => column >= 0),
      first: meal.first,
      every: meal.every,
      meals: meal.meals,
    }))
    .filter(meal => meal.column >= 0 && meal.prey.length > 0);
}

function paintPicture(session, options, detail) {
  const {
    width,
    height,
    time,
    isCalm = false,
    isStill = false,
    isStaging = false,
  } = options;
  const state = session.state;
  const habitat = sim.habOf(state);
  const isReef = habitat === 'reef';
  const isStage = isStill && isStaging;
  const trail = isStage ? [] : TRAIL;
  const growth = Math.min(state.level, detail.growth);
  const paintAt = tideLevel => {
    const context = new SvgContext();
    const lift = isStage ? {puts: [], kinds: new Map()} : null;
    const layer = () => {
      const made = context.layer();
      return [made, made];
    };
    const scene = buildScene(width, height, 1, growth, habitat, layer, isCalm);
    scene.level = state.level;
    scene.hab = state.hab;
    if (lift) {
      const under = context.layer();
      under.open(` id="${UNDER_ID}"`);
      under.drawImage(scene.under);
      under.close();
      scene.under = under;
    }
    const view = {
      ...NOTHING_PASSING,
      W: width,
      H: height,
      scene,
      st: state,
      ahead: options.ahead ?? 0,
      mealsAs: lift ? 'none' : isStill ? undefined : 'said',
      session: isCalm ? NOBODY_PASSING : session,
      tideLevel,
      things: [],
      seen: {...state.counts},
      born: {},
      hearts: [],
      sparks: [],
      ripples: [],
      floats: [],
      moved: {},
      density: detail.density,
      put: makeStamp(
        put,
        (id, isContent) => id + (isContent ? '' : '-sad'),
        0.3,
        !isStill,
        lift,
        trail,
      ),
      putResident: makeStamp(
        putResident,
        (form, isAwake) => 'r-' + form + (isAwake ? '' : '-z'),
        0,
        !isStill,
        lift ? {...lift, keptInPool: form => R.stageOf(form) === 0} : null,
        trail,
      ),
      shedShells: [],
      mark: isStill ? makeStillMark(context, trail) : makeMark(context),
      wants: options.wants,
      without: options.without,
    };
    if (lift) {
      view.without = SCENERY;
      view.waterline = isReef ? BAND.foot.reef : BAND.foot.tide;
      const unit = unitOf(width, height);
      view.putWants = makeStamp(
        (c, eats, x, y, scale) => wantsBubble(c, eats, x, y, scale, unit),
        eats => 'w-' + eats,
        1,
        false,
        lift,
      );
      view.putGlow = makeStamp(readyGlow, id => 'g-' + id, 1, false, lift);
      view.front = isStart =>
        isStart ? context.open(` id="${FRONT_ID}"`) : context.close();
    }
    if (lift) {
      context.open(` id="${POOL_ID}"`);
    }
    paintPool(context, view, time, sim.rates(state));
    if (lift) {
      context.close();
    }
    return {context, lift, scene, view};
  };
  const lowLevel = isReef ? REEF_LEVEL : 0;
  const {context, lift, scene, view} = paintAt(
    isStage ? lowLevel : (options.tideLevel ?? tideLevelOf(state)),
  );
  let den = null;
  if (lift) {
    const rises = isReef
      ? lift.puts.map(() => 0)
      : risesOf(lift.puts, paintAt(1).lift.puts);
    den = layDen([...lift.kinds.values()], lift.puts.length);
    if (rises === null || den === null) {
      return null;
    }
    const keys = [...lift.kinds.keys()];
    const creatures = lift.puts.map((put, i) =>
      creatureOf(put, keys.indexOf(put.key), rises[i]),
    );
    if (options.staged) {
      options.staged.cover = coverOf(den, creatures);
    }
    paintDen(context, den);
    const {at, zone} = momentOf(state, options);
    paintStageDots(
      context,
      stageDots(
        den,
        creatures,
        {
          day: secondsIntoDay(at, zone),
          sea: secondsSinceLowWater(at),
          time,
          isReef,
          wokenFor: options.covered ? 0 : options.wokenFor,
        },
        mealsOf(view, lift.puts),
      ),
    );
  }
  const frame = POOL_FRAME;
  const viewBox = viewBoxOf(options);
  const {body, defs} = documentOf(context);
  const style = isStill ? '' : MOTION_STYLE;
  const stage = {context, scene, den};
  return {
    source: compose(frame, viewBox, style, defs, body),
    coveredBy:
      den === null || !options.covered
        ? null
        : level =>
            compose(
              frame,
              viewBox,
              style,
              defs,
              body + paintCover(session, options, detail, stage, level),
            ),
  };
}

const DETAILS = [
  {density: 1, growth: Infinity},
  {density: 0.8, growth: 8},
  {density: 0.6, growth: 4},
  {density: 0.45, growth: 2},
  {density: 0.35, growth: 0},
  {density: 0.2, growth: 0},
  {density: 0.08, growth: 0},
];

export function poolPicture(session, options) {
  let picture = null;
  for (const detail of DETAILS) {
    const painted = paintPicture(session, options, detail);
    if (painted !== null) {
      picture = painted;
      if (stillLengthOf(painted.source) <= options.limit) {
        break;
      }
    }
  }
  if (picture === null) {
    return poolPicture(session, {...options, isStaging: false});
  }
  if (picture.coveredBy === null) {
    return picture.source;
  }
  let covered = '';
  for (const level of COVER_LEVELS) {
    covered = picture.coveredBy(level);
    if (stillLengthOf(covered) <= options.covered.limit) {
      break;
    }
  }
  return covered;
}

export function spotsIn(session, frame) {
  const {width, height} = frame;
  const tideLevel = tideLevelOf(session.state);
  const top = surfaceYOf(height, tideLevel);
  const floor = height * FLOOR;
  return {
    water: (across, down) => ({
      x: across * width,
      y: top + (floor - top) * down,
    }),
    drift: drift => driftSpot(width, height, tideLevel, drift),
    visitor: visitor => visitorSpot(width, height, visitor),
    resident: (resident, time) =>
      residentSpot(width, height, session.state, resident, time) || {
        x: width / 2,
        y: (top + floor) / 2,
      },
    heart: spot => greetingHeart(spot, unitOf(width, height)),
  };
}

const EFFECT_SLOWNESS = 2;

export function effectSeconds(kind) {
  return EFFECT_SECONDS[kind] * EFFECT_SLOWNESS;
}

export function effectsPicture(effects, options) {
  const {time} = options;
  const context = new SvgContext();
  const aged = kind =>
    effects
      .filter(effect => effect.kind === kind)
      .map(effect => ({
        ...effect,
        a: Math.max(0, (time - effect.born) / effectSeconds(kind)),
      }))
      .filter(effect => effect.a < 1);
  const mark = makeMark(context);
  paintEffects(context, {
    hearts: aged('heart'),
    ripples: aged('ripple'),
    sparks: [],
    floats: aged('float').map(float => ({
      ...float,
      big: float.isBig,
      size: floatSize(!!float.isBig),
    })),
    mark: motion =>
      mark(
        motion && {
          y: {...motion.y, period: motion.y.period * EFFECT_SLOWNESS},
        },
      ),
  });
  const frame = POOL_FRAME;
  return write(frame, viewBoxOf(options), context, MOTION_STYLE);
}

export function creatureIcon(id, size) {
  const context = new SvgContext();
  icon88(context, id);
  const frame = `width="${size}" height="${size}"`;
  return write(frame, viewBoxOf(ICON88), context, '');
}

export function residentIcon(form, size, isAsleep = false) {
  const context = new SvgContext();
  residentIcon88(context, form, isAsleep ? 0 : 1);
  const frame = `width="${size}" height="${size}"`;
  return write(frame, viewBoxOf(ICON88), context, '');
}

function lookOf(
  session,
  isWarmthTold = true,
  rates = sim.rates(session.state),
) {
  const state = session.state;
  const crowd = sim
    .speciesOf(state)
    .map(species => {
      const fed = rates.per[species.id].fed;
      const shown = Math.min(state.counts[species.id], SHOWN[species.id]);
      return shown + (fed >= WORRIED_BELOW ? '' : WORRIED_MARK);
    })
    .join(',');
  const decor = (state.decor || [])
    .map(piece => piece.id + piece.x + piece.y)
    .join(',');
  const residents = R.residentsListOf(state)
    .map(resident => {
      const isEgg = R.isEgg(resident);
      const warmth =
        isEgg && isWarmthTold
          ? Math.floor((resident.growth / R.growthNeeded(resident)) * 4)
          : '';
      const ate = isWarmthTold && resident.ate;
      const isLate =
        ate && R.residentsClock(state) - ate.at < LAST_SEEN_AFTER_BITE_S;
      const meals = R.eats(resident)
        ? String(resident.diet)[0] +
          String(resident.portion)[0] +
          (R.isMakingDo(state, resident) ? 'm' : '') +
          (ate ? Math.round(ate.at * 10) + (isLate ? '~' : '') : '')
        : '';
      return (
        resident.uid +
        resident.form +
        (R.isAsleep(state, resident) ? 'z' : '') +
        (R.isReady(resident) ? '!' : '') +
        warmth +
        meals
      );
    })
    .join(',');
  return {crowd, decor, residents};
}

export const CLOCK_STEP_S = 600;

const RAIN_STEPS = 4;

function pictureKeyOf(session, passing) {
  const state = session.state;
  const {crowd, decor, residents} = lookOf(session);
  const fields = {
    shore: sim.habOf(state),
    level: state.level,
    crowd,
    decor,
    hasPearls: state.pearls > 0,
    visitor: passing.visitor
      ? ['id', 'caught', 'dir', 'x', 'y'].map(k => passing.visitor[k]).join('/')
      : '',
    drifts: passing.drifts.map(drift => drift.x).join('/'),
    isBlooming: state.bloom >= 1,
    clockStep: Math.floor(
      secondsIntoDay(state.wall, state.zone) / CLOCK_STEP_S,
    ),
    rainStep: Math.round(skyOf(state).rain * RAIN_STEPS),
    residents,
  };
  return Object.values(fields).join('|');
}

export function paneKey(session) {
  return pictureKeyOf(session, session);
}

export function calmKey(session) {
  return pictureKeyOf(session, NOBODY_PASSING);
}

const WANTS_MARGIN = 0.05;

export function wantsIn(session, shown = '', rates = sim.rates(session.state)) {
  const state = session.state;
  const hungriest = wantsOf(state, rates);
  if (hungriest === null) {
    return '';
  }
  const fed = id => rates.per[id].fed;
  const isStillHungry =
    shown !== '' &&
    state.counts[shown] > 0 &&
    rates.per[shown] !== undefined &&
    fed(shown) < FED_ENOUGH;
  if (isStillHungry && fed(hungriest.id) > fed(shown) - WANTS_MARGIN) {
    return shown;
  }
  return hungriest.id;
}

const CAST_KEY_FIELDS = [
  'habitat',
  'level',
  'crowd',
  'decor',
  'hasPearls',
  'residents',
];

const CAST_KEY_CROWD_FIELD = CAST_KEY_FIELDS.indexOf('crowd');

export function castKey(session, rates = sim.rates(session.state)) {
  const {crowd, decor, residents} = lookOf(session, false, rates);
  const fields = {
    habitat: sim.habOf(session.state),
    level: session.state.level,
    crowd,
    decor,
    hasPearls: session.state.pearls > 0,
    residents,
  };
  return CAST_KEY_FIELDS.map(name => fields[name]).join('|');
}

export function isThinned(before, after) {
  const was = before.split('|');
  const is = after.split('|');
  if (before === after || was.length !== is.length) {
    return false;
  }
  if (was.some((part, i) => i !== CAST_KEY_CROWD_FIELD && part !== is[i])) {
    return false;
  }
  const shownWas = was[CAST_KEY_CROWD_FIELD].split(',');
  const shownIs = is[CAST_KEY_CROWD_FIELD].split(',');
  return (
    shownWas.length === shownIs.length &&
    shownWas.every((kind, i) => {
      const now = shownIs[i];
      return (
        now === kind ||
        (kind.endsWith(WORRIED_MARK) === now.endsWith(WORRIED_MARK) &&
          parseInt(now, 10) > 0 &&
          parseInt(now, 10) < parseInt(kind, 10))
      );
    })
  );
}
