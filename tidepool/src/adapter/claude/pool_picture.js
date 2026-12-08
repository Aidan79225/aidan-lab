/**
 * @fileoverview The pool as one SVG picture, painted by the same painter the
 * web page uses, for a surface that shows markup and not a canvas. The
 * picture is painted once and then moves by itself: the painter says how each
 * thing is moving, and that is written as CSS.
 */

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
  SHOWN,
  driftSpot,
  floatSize,
  greetingHeart,
  paintEffects,
  paintPool,
  residentSpot,
  surfaceYOf,
  tideLevelOf,
  visitorSpot,
} from '../../presenter/pool_painter.js';
import {putResident, residentIcon88} from '../../presenter/resident_art.js';
import {
  MOTION_STYLE,
  TRAIL,
  creatureMotion,
  creaturePose,
  creatureTrail,
  sceneryMotion,
  sceneryTrail,
} from './svg_motion.js';
import {ROOT_ATTRIBUTES, SvgContext} from './svg_context.js';
import {
  CORNER,
  DOT,
  DOT_STEP,
  FRONT_SCALE,
  HALF,
  LARGEST,
  dotColors,
  isSwimmer,
} from './gpu_swim.js';

/** The group the pool's foreground is painted in, in the trial's picture. */
const FRONT_ID = 'pool-front';

/** The effects of the moment, none of which a still picture shows. */
const NOTHING_PASSING = {
  held: null,
  tap: {x: 0, y: 0, t: -9},
  washT: -1,
  reveal: null,
  nextHeart: Infinity,
};

/** Who comes and goes; a calm picture shows none of them. */
const NOBODY_PASSING = {visitor: null, drifts: []};

/** Below this a creature looks worried, so it is a drawing of its own. */
const CONTENT_FROM = 0.6;

/** The moment every kind's one drawing shows. */
const POSE_TIME = 3;

/** The side of an icon, in the units `icon88` draws in. */
const ICON_SIZE = 88;

/**
 * Stands in for the painter's `put`: every creature of a kind is a stamp of
 * one drawing, which keeps a crowded pool a small picture, and moves as the
 * painter says it does.
 * @param {function(...*)} draw How one is put down: art.js's `put`, or the
 *     residents' own.
 * @param {function(string, boolean): string} keyOf The name of the drawing
 *     of a kind, content or not.
 * @param {number} low The mood one that is not content is drawn in.
 * @param {boolean} moves Whether it moves as the painter says, or stands
 *     where it is at the moment painted, with fading copies behind it of
 *     where it was a moment before.
 * @param {?{swimmer: ?Object}=} lift Where to keep the first swimmer, left
 *     out of the pool for the GPU to move, if one is to be.
 * @param {!Array<{ago: number, opacity: number}>=} trail The fading copies a
 *     still one leaves behind it.
 * @return {function(...*)}
 */
function makeStamp(draw, keyOf, low, moves, lift = null, trail = TRAIL) {
  return (c, id, x, y, scale, dir, tm, seed, mood, shadow, stretch, said) => {
    const motion = moves ? said : undefined;
    const isContent = mood === undefined || mood >= CONTENT_FROM;
    const key = keyOf(id, isContent);
    c.define(key, layer => {
      draw(layer, id, 0, 0, 1, 1, POSE_TIME, ICON, isContent ? 1 : low, shadow);
    });
    const long = stretch || 1;
    const facing = dir < 0 ? -1 : 1;
    // one that turns is drawn facing one way or the other, never mid-turn;
    // a still one may be caught narrow, turning
    const across = motion && motion.turns ? facing : dir;
    if (lift && !lift.swimmer && isSwimmer(said)) {
      lift.swimmer = {key, x, y, scale, said};
      return;
    }
    const stamp = groups => {
      // each motion has a group of its own: the stamp itself is placed by a
      // transform, which a turn or a lean about its foot would otherwise move
      groups.forEach(group => c.open(group));
      c.save();
      c.translate(x, y);
      c.scale(scale * across * long, scale / long);
      c.use(key);
      c.restore();
      groups.forEach(() => c.close());
    };
    if (moves) {
      const {around, own} = creatureMotion(motion, x, y, facing);
      stamp([around, own].filter(Boolean));
      return;
    }
    // still: where it was a moment before, fading, and then where it is
    for (const {ago, opacity} of trail) {
      const then = creatureTrail(said, x, y, ago);
      if (then !== null) {
        stamp([` opacity="${opacity}"${then}`]);
      }
    }
    stamp([creaturePose(said, x, y)].filter(Boolean));
  };
}

/**
 * Stands in for the painter's `mark`: the scenery painted between a
 * description and the null that ends it goes in groups that move so.
 * @param {!SvgContext} context
 * @return {function(?Object)}
 */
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

/**
 * Stands in for the painter's `mark` in a still picture: the scenery painted
 * between a description and the null that ends it stays where it is, and
 * fading copies of it follow, where it was a moment before.
 * @param {!SvgContext} context
 * @param {!Array<{ago: number, opacity: number}>=} trail The fading copies.
 * @return {function(?Object)}
 */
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

/**
 * @param {string} frame The root's own attributes.
 * @param {number} width The picture's width, in its own units.
 * @param {number} height
 * @param {!SvgContext} context What was painted.
 * @param {string} style A style element, or nothing.
 * @return {string} An SVG document.
 */
function write(frame, width, height, context, style) {
  // the body first: writing it is what settles which shapes are shared
  const body = context.body();
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"` +
    ` ${frame} ${ROOT_ATTRIBUTES}>` +
    `${style}<defs>${context.defs()}</defs>${body}</svg>`
  );
}

/**
 * Paints, in the trial's corner, the two squares its swimmer is carried in,
 * on black and on white, facing on; and the pool's foreground, small, on
 * black and on white. They are painted before the pool's light (dusk, night,
 * the darker edges), which then lies over them as over the pool; the shader
 * takes it into account to tell what of them shows through. The swimmer
 * keeps the light of the corner wherever it swims: a trial's limit.
 * @param {!SvgContext} context
 * @param {?Object} lifted The swimmer `makeStamp` kept, or null for none.
 */
function paintCorner(context, lifted) {
  const side = 2 * HALF;
  const drawn = lifted ? Math.min(Math.abs(lifted.scale), LARGEST) : 0;
  for (const {at, color} of [
    {at: CORNER.black, color: '#000000'},
    {at: CORNER.white, color: '#ffffff'},
  ]) {
    context.fillStyle = color;
    context.fillRect(at.x - side / 2, at.y - side / 2, side, side);
    if (lifted) {
      context.save();
      context.translate(at.x, at.y);
      context.scale(drawn, drawn);
      context.use(lifted.key);
      context.restore();
    }
  }
  for (const {at, color} of [
    {at: CORNER.frontOnBlack, color: '#000000'},
    {at: CORNER.frontOnWhite, color: '#ffffff'},
  ]) {
    context.fillStyle = color;
    context.fillRect(at.x, at.y, at.width, at.height);
    // whatever of it reaches past the picture's edge stays out of the rest
    context.save();
    context.beginPath();
    context.rect(at.x, at.y, at.width, at.height);
    context.clip();
    context.copy(
      FRONT_ID,
      ` transform="translate(${at.x} ${at.y})scale(${FRONT_SCALE})"`,
    );
    context.restore();
  }
}

/**
 * Paints the dots that say how the trial's swimmer swims, over everything,
 * so that each keeps the very colour it says.
 * @param {!SvgContext} context
 * @param {?Object} lifted The swimmer `makeStamp` kept, or null for none.
 */
function paintDots(context, lifted) {
  let swimmer = null;
  if (lifted) {
    const drawn = Math.min(Math.abs(lifted.scale), LARGEST);
    swimmer = {
      x: lifted.x,
      y: lifted.y,
      size: Math.abs(lifted.scale) / drawn,
      said: lifted.said,
    };
  }
  dotColors(swimmer).forEach((color, index) => {
    context.fillStyle = color;
    context.fillRect(CORNER.dots.x, CORNER.dots.y + index * DOT_STEP, DOT, DOT);
  });
}

/**
 * Paints the pool once, at one level of detail.
 * @param {!Session} session
 * @param {!Object} options As `poolPicture` takes them.
 * @param {{density: number, growth: number}} detail How much of the crowd to
 *     draw (1 for all the web page would), and how overgrown the scene is.
 * @return {string} An SVG document.
 */
function paintPicture(session, options, detail) {
  const {
    width,
    height,
    time,
    isCalm = false,
    isStill = false,
    isLifting = false,
  } = options;
  const state = session.state;
  const context = new SvgContext();
  // the trial's swimmer, which the GPU moves: only out of a still picture
  const lift = isStill && isLifting ? {swimmer: null} : null;
  // the trial's picture stays up while the GPU moves its swimmer: one moment,
  // with nothing fading behind anything
  const trail = lift ? [] : TRAIL;
  const layer = () => {
    const made = context.layer();
    return [made, made];
  };
  const growth = Math.min(state.level, detail.growth);
  const habitat = sim.habOf(state);
  const scene = buildScene(width, height, 1, growth, habitat, layer, isCalm);
  // the painter rebuilds a scene that is not the pool's own; this one is
  scene.level = state.level;
  scene.hab = state.hab;
  const view = {
    ...NOTHING_PASSING,
    W: width,
    H: height,
    scene,
    st: state,
    session: isCalm ? NOBODY_PASSING : session,
    tideLevel: tideLevelOf(state),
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
    // a resident is awake, or asleep
    putResident: makeStamp(
      putResident,
      (form, isAwake) => 'r-' + form + (isAwake ? '' : '-z'),
      0,
      !isStill,
      null,
      trail,
    ),
    // a molt's shell is the web page's alone: a picture is not painted again
    molts: [],
    // a still picture's scenery stays where it is, with fading copies
    mark: isStill ? makeStillMark(context, trail) : makeMark(context),
    // the trial's foreground, in a group of its own to copy into the corner
    front: lift
      ? isStart =>
          isStart ? context.open(` id="${FRONT_ID}"`) : context.close()
      : undefined,
    // the trial's corner takes the pool's light where it lies, so that the
    // shader can tell what of it shows through
    beforeLight: lift ? () => paintCorner(context, lift.swimmer) : undefined,
  };
  paintPool(context, view, time, sim.rates(state));
  if (lift) {
    paintDots(context, lift.swimmer);
  }
  // it fills whatever frame it is put in, and keeps the pool's floor in it
  const frame = 'preserveAspectRatio="xMidYMax slice"';
  return write(frame, width, height, context, isStill ? '' : MOTION_STYLE);
}

/** From the whole picture down to a sketch of it. */
const DETAILS = [
  {density: 1, growth: Infinity},
  {density: 0.8, growth: 8},
  {density: 0.6, growth: 4},
  {density: 0.45, growth: 2},
  {density: 0.35, growth: 0},
  {density: 0.2, growth: 0},
  {density: 0.08, growth: 0},
];

/**
 * @param {!Session} session
 * @param {{width: number, height: number, time: number, limit: number,
 *     isCalm: (boolean|undefined), isStill: (boolean|undefined),
 *     isLifting: (boolean|undefined)}} options
 *     The picture's size in its own units, the moment it shows and moves on
 *     from (in seconds, on any clock that keeps running), the most characters
 *     it may run to, whether it is the calm picture: plainly drawn, with
 *     nobody passing through; whether it is still: the pool as it is at
 *     that moment, with nothing moving; and, for a still one, whether it is
 *     the trial's: with no fading copies, and one swimmer left out of the
 *     pool and carried in a corner for the GPU to move (gpu_swim.js). A
 *     moving picture is drawn afresh at every frame it is shown in, all of
 *     it however little moves.
 * @return {string} An SVG document: the fullest picture within the limit,
 *     or the barest one where none is.
 */
export function poolPicture(session, options) {
  let picture = '';
  for (const detail of DETAILS) {
    picture = paintPicture(session, options, detail);
    if (picture.length <= options.limit) {
      break;
    }
  }
  return picture;
}

/**
 * Where things are in a picture of the pool, for whatever is to be shown
 * happening there.
 * @param {!Session} session
 * @param {{width: number, height: number}} frame The picture's size.
 * @return {{water: function(number, number): {x: number, y: number},
 *     drift: function(!Object): {x: number, y: number},
 *     visitor: function(!Object): {x: number, y: number},
 *     resident: function(!Object, number): {x: number, y: number},
 *     heart: function({x: number, y: number}): !Object}} A spot in the
 *     water, so far across and so far down it, each 0 to 1; a bubble's; a
 *     visitor's; a resident's at a moment, in seconds; and the heart that
 *     answers a greeting at a spot.
 */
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

/**
 * A passing mark lasts this many times as long here as on the web page: it
 * is first seen a moment after it is made, and is not painted every frame.
 */
const EFFECT_SLOWNESS = 2;

/**
 * @param {string} kind 'float', 'heart' or 'ripple'.
 * @return {number} How long such a mark lasts in a picture, in seconds.
 */
export function effectSeconds(kind) {
  return EFFECT_SECONDS[kind] * EFFECT_SLOWNESS;
}

/**
 * An answer to something done: a figure that floats up, a heart, or a ring
 * on the water.
 * @typedef {{kind: string, x: number, y: number, born: number,
 *     text: (string|undefined), isBig: (boolean|undefined),
 *     q: (number|undefined)}} Effect
 */

/**
 * The marks of what was just done, to lie over a picture of the pool of the
 * same size: nothing but them, each going on from how old it is.
 * @param {!Array<!Effect>} effects Each born at a moment in seconds.
 * @param {{width: number, height: number, time: number}} options The size
 *     of the picture they lie over, and the moment, on the clock they were
 *     born by.
 * @return {string} An SVG document.
 */
export function effectsPicture(effects, options) {
  const {width, height, time} = options;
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
  // the very frame the pool is put in, so that each mark lies where it is
  const frame = 'preserveAspectRatio="xMidYMax slice"';
  return write(frame, width, height, context, MOTION_STYLE);
}

/**
 * @param {string} id A species, a visitor, or an ornament as `d_` and its id.
 * @param {number} size The side of the icon, in pixels.
 * @return {string} An SVG document: the same small portrait the web page
 *     shows beside its name.
 */
export function creatureIcon(id, size) {
  const context = new SvgContext();
  icon88(context, id);
  const frame = `width="${size}" height="${size}"`;
  return write(frame, ICON_SIZE, ICON_SIZE, context, '');
}

/**
 * @param {string} form A resident's form.
 * @param {number} size The side of the icon, in pixels.
 * @param {boolean=} isAsleep Whether it is shown asleep.
 * @return {string} An SVG document: the resident's portrait.
 */
export function residentIcon(form, size, isAsleep = false) {
  const context = new SvgContext();
  residentIcon88(context, form, isAsleep ? 0 : 1);
  const frame = `width="${size}" height="${size}"`;
  return write(frame, ICON_SIZE, ICON_SIZE, context, '');
}

/**
 * @param {!Session} session
 * @param {boolean=} isCalm Whether it is the calm picture that is meant.
 * @return {string} Changes exactly when the picture would: a still picture
 *     is only painted again for a pool that looks different.
 */
export function pictureKey(session, isCalm = false) {
  const state = session.state;
  const rates = sim.rates(state);
  const crowd = sim
    .speciesOf(state)
    .map(species => {
      const fed = rates.per[species.id].fed;
      const shown = Math.min(state.counts[species.id], SHOWN[species.id]);
      return shown + (fed >= CONTENT_FROM ? '' : '-');
    })
    .join(',');
  const decor = (state.decor || [])
    .map(piece => piece.id + piece.x + piece.y)
    .join(',');
  const passing = isCalm ? NOBODY_PASSING : session;
  // an egg is shown warmer by quarters, and a resident asleep or ready so
  const residents = ((state.res && state.res.list) || [])
    .map(resident => {
      const isEgg = R.isEgg(resident);
      const warmth = isEgg
        ? Math.floor((resident.growth / R.need(resident)) * 4)
        : '';
      return (
        resident.uid +
        resident.form +
        (R.isAsleep(state, resident) ? 'z' : '') +
        (R.isReady(resident) ? '!' : '') +
        warmth
      );
    })
    .join(',');
  return [
    sim.habOf(state),
    state.level,
    crowd,
    decor,
    sim.isHighTide(state),
    state.pearls > 0,
    // with where each came in, which tells one passer from another like it
    passing.visitor
      ? ['id', 'caught', 'dir', 'x', 'y'].map(k => passing.visitor[k]).join('/')
      : '',
    passing.drifts.map(drift => drift.x).join('/'),
    state.bloom >= 1,
    session.isNight(),
    residents,
  ].join('|');
}
