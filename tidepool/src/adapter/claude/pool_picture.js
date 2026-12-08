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
  FED_ENOUGH,
  SCENERY,
  SHOWN,
  driftSpot,
  floatSize,
  greetingHeart,
  paintEffects,
  paintPool,
  readyGlow,
  residentSpot,
  surfaceYOf,
  tideLevelOf,
  visitorSpot,
  wantsBubble,
  wantsOf,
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
import {extentOf} from './extent.js';
import {
  ATLAS_HEIGHT,
  BAND,
  DEN_TOP,
  DOT as STAGE_DOT,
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
} from './stage.js';

/** The group the pool's foreground is painted in, in the stage's picture. */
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
 * @param {?{puts: !Array<!Object>, kinds: !Map<string, !Object>,
 *     except: (function(string): boolean|undefined)}=} lift What the GPU
 *     is to draw, if anything: for the stage, every creature, each left out
 *     of the pool and taken down as it was put, with its kind of drawing,
 *     but for those `except` keeps in it.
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
    if (lift && !(lift.except && lift.except(id))) {
      // the stage leaves every creature out of the pool, for the GPU to draw
      if (!lift.kinds.has(key)) {
        lift.kinds.set(key, {
          key,
          box: boxOf(key, draw, id, isContent ? 1 : low),
          largest: 0,
        });
      }
      // the atlas keeps each kind in proportion to the largest it is drawn
      const kind = lift.kinds.get(key);
      kind.largest = Math.max(kind.largest, Math.abs(scale));
      lift.puts.push({key, x, y, scale, dir, said});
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

/** How far each drawing reaches from its foot, by its key. */
const BOXES = new Map();

/**
 * @param {string} key
 * @param {function(...*)} draw
 * @param {string} id
 * @param {number} mood
 * @return {{left: number, top: number, right: number, bottom: number}} How
 *     far the drawing kept under the key reaches, shadow and all.
 */
function boxOf(key, draw, id, mood) {
  let box = BOXES.get(key);
  if (box === undefined) {
    box = extentOf(c => draw(c, id, 0, 0, 1, 1, POSE_TIME, ICON, mood, true));
    BOXES.set(key, box);
  }
  return box;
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
 * How far apart the same creature may be put across at low tide and at
 * high, in the picture's units, and still be taken for the same.
 */
const SAME_PLACE = 1e-6;

/**
 * Pairs what was lifted out of the pool painted at low tide with the same
 * painted at high: the tide moves a creature up and down and nothing else.
 * @param {!Array<!Object>} low Each creature as it was put at low tide.
 * @param {!Array<!Object>} high The same at high tide, in the same order.
 * @return {?Array<number>} How much higher each stands at high tide; null
 *     where the two do not pair, or one moves further than the dots can
 *     say.
 */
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
      Math.abs(other.x - put.x) > SAME_PLACE ||
      rise < least - SAME_PLACE ||
      rise > most + SAME_PLACE
    ) {
      return null;
    }
    rises.push(Math.min(most, Math.max(least, rise)));
  }
  return rises;
}

/**
 * Paints the stage's den, whose drawings keep their own colours (the
 * stage's picture is painted without the pool's light): each kind's drawing
 * in its cell (turned there where it is
 * packed so), on black and then on white, and the pool's foreground, small,
 * on black and on white.
 * @param {!SvgContext} context
 * @param {!Den} den
 */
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

/**
 * Paints the pool's foreground small, in a box of its own colour.
 * @param {!SvgContext} context
 * @param {{x: number, y: number, width: number, height: number}} at
 * @param {string} color
 * @param {number} scale
 */
function paintFront(context, at, color, scale) {
  context.fillStyle = color;
  context.fillRect(at.x, at.y, at.width, at.height);
  // whatever of it reaches past the picture's edge stays out of the rest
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

/**
 * Paints the stage's dots over everything, so that each keeps the very
 * colour it says.
 * @param {!SvgContext} context
 * @param {!Array<number>} dots Every dot's whole number.
 */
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

/**
 * Paints the pool once, at one level of detail.
 * @param {!Session} session
 * @param {!Object} options As `poolPicture` takes them.
 * @param {{density: number, growth: number}} detail How much of the crowd to
 *     draw (1 for all the web page would), and how overgrown the scene is.
 * @return {?string} An SVG document; null for a stage whose creatures the
 *     den cannot carry.
 */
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
  // every creature, for the stage, which the GPU draws: only out of a still
  // picture
  const isStage = isStill && isStaging;
  // the stage's picture stays up while the GPU moves its creatures: one
  // moment, with nothing fading behind anything
  const trail = isStage ? [] : TRAIL;
  const growth = Math.min(state.level, detail.growth);
  /**
   * Paints the pool once.
   * @param {number} tideLevel How high its water stands.
   * @return {{context: !SvgContext, lift: ?Object}} What was painted, and
   *     for the stage what was lifted out of it.
   */
  const paintAt = tideLevel => {
    const context = new SvgContext();
    const lift = isStage ? {puts: [], kinds: new Map()} : null;
    const layer = () => {
      const made = context.layer();
      return [made, made];
    };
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
      // a resident is awake, or asleep
      putResident: makeStamp(
        putResident,
        (form, isAwake) => 'r-' + form + (isAwake ? '' : '-z'),
        0,
        !isStill,
        // an egg stays in the pool: its cracks are painted over it there
        lift ? {...lift, except: form => R.stageOf(form) === 0} : null,
        trail,
      ),
      // a molt's shell is the web page's alone: a picture is not painted again
      molts: [],
      // a still picture's scenery stays where it is, with fading copies
      mark: isStill ? makeStillMark(context, trail) : makeMark(context),
      wants: options.wants,
      without: options.without,
    };
    if (lift) {
      // the stage's picture holds nothing that moves by the clock: the GPU
      // draws all of that, the light and the water's edge with it
      view.without = SCENERY;
      view.waterline = isReef ? BAND.foot.reef : BAND.foot.tide;
      // a want's bubble, and the glow of a resident that is ready and
      // about, each a creature of its own kind that goes with its host
      // (stamped at the picture's unit, so drawn with an outline as much
      // thinner)
      const unit = unitOf(width, height);
      view.putWants = makeStamp(
        (c, eats, x, y, scale) => wantsBubble(c, eats, x, y, scale, unit),
        eats => 'w-' + eats,
        1,
        false,
        lift,
      );
      view.putGlow = makeStamp(readyGlow, id => 'g-' + id, 1, false, lift);
      // the stage's foreground, in a group of its own to copy into its den
      view.front = isStart =>
        isStart ? context.open(` id="${FRONT_ID}"`) : context.close();
    }
    paintPool(context, view, time, sim.rates(state));
    return {context, lift};
  };
  // the stage's is the pool at low tide (the reef's water stands at one
  // height); any other, as its tide stands, or as it is told to
  const lowLevel = isReef ? REEF_LEVEL : 0;
  const {context, lift} = paintAt(
    isStage ? lowLevel : (options.tideLevel ?? tideLevelOf(state)),
  );
  if (lift) {
    // the same pool at high tide says how much higher each creature stands
    // then; on the reef, none does
    const rises = isReef
      ? lift.puts.map(() => 0)
      : risesOf(lift.puts, paintAt(1).lift.puts);
    const den = layDen([...lift.kinds.values()], lift.puts.length);
    if (rises === null || den === null) {
      // creatures the tide does not pair, or too many of them, or of their
      // kinds, for the den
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
    paintStageDots(
      context,
      stageDots(den, creatures, {
        clock: options.clock ?? state.tideT,
        time,
        isReef,
      }),
    );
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
 *     isStaging: (boolean|undefined),
 *     staged: ({cover: number}|undefined), clock: (number|undefined),
 *     wants: (?string|undefined), tideLevel: (number|undefined),
 *     without: (!Array<string>|undefined)}} options
 *     The picture's size in its own units, the moment it shows and moves on
 *     from (in seconds, on any clock that keeps running), the most characters
 *     it may run to, whether it is the calm picture: plainly drawn, with
 *     nobody passing through; whether it is still: the pool as it is at
 *     that moment, with nothing moving; and, for a still one, whether it is
 *     the stage's: with no fading copies, without the pool's light or any
 *     of its scenery that moves by the clock (the painter's `SCENERY`), its
 *     water cut off straight, and every creature left out of the pool and
 *     carried in a den for the GPU to draw (stage.js); then `staged`, if
 *     given, is told the cover its shader is to declare for them
 *     (`coverOf`), and `clock` is the pool's clock its dots say (the
 *     pool's own, if not given). `wants` is the kind whose want is shown
 *     (null for none; the hungriest, if not given). For a picture to set
 *     beside the stage's: `tideLevel` is how high the water stands (as the
 *     tide is, if not given), and `without` lists parts of the painter's
 *     `SCENERY` to leave out. A moving picture is drawn afresh at every
 *     frame it is shown in, all of it however little moves.
 * @return {string} An SVG document: the fullest picture within the limit,
 *     or the barest one where none is.
 */
export function poolPicture(session, options) {
  let picture = null;
  for (const detail of DETAILS) {
    const painted = paintPicture(session, options, detail);
    if (painted !== null) {
      picture = painted;
      if (painted.length <= options.limit) {
        break;
      }
    }
  }
  // a stage none of whose pictures the den can carry is drawn as it stands
  return picture ?? poolPicture(session, {...options, isStaging: false});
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
 * @param {boolean=} isWarmthTold Whether an egg's warmth is part of how it
 *     looks.
 * @return {{crowd: string, decor: string, residents: string}} How the pool's
 *     creatures, its decor and its residents look.
 */
function lookOf(session, isWarmthTold = true) {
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
  // an egg is shown warmer by quarters, and a resident asleep or ready so
  const residents = ((state.res && state.res.list) || [])
    .map(resident => {
      const isEgg = R.isEgg(resident);
      const warmth =
        isEgg && isWarmthTold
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
  return {crowd, decor, residents};
}

/**
 * @param {!Session} session
 * @param {boolean=} isCalm Whether it is the calm picture that is meant.
 * @return {string} Changes exactly when the picture would: a still picture
 *     is only painted again for a pool that looks different.
 */
export function pictureKey(session, isCalm = false) {
  const state = session.state;
  const {crowd, decor, residents} = lookOf(session);
  const passing = isCalm ? NOBODY_PASSING : session;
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

/**
 * How much hungrier another kind must be than the one whose want is shown
 * before its own is shown instead: two kinds about as hungry would else
 * take the bubble from each other at every meal.
 */
const WANTS_MARGIN = 0.05;

/**
 * @param {!Session} session
 * @param {string=} shown The kind whose want was shown last, if any.
 * @return {string} The kind whose want a picture is to show now: the one
 *     shown last while it is still hungry and none is hungrier by
 *     `WANTS_MARGIN`, else the hungriest (the painter's `wantsOf`); '' where
 *     none is hungry.
 */
export function wantsIn(session, shown = '') {
  const state = session.state;
  const rates = sim.rates(state);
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

/**
 * @param {!Session} session
 * @return {string} Changes when one of the pool's creatures comes, goes or
 *     looks different, or its oyster does, and not for the tide, the bloom
 *     or the night about them: with the kind whose want is shown, all that
 *     the stage's picture is painted anew for. An egg's warmth is not in it:
 *     a new picture stops the stage for a moment, and an egg's cracks can
 *     wait for the next one, or for the egg to hatch.
 */
export function castKey(session) {
  const {crowd, decor, residents} = lookOf(session, false);
  return [
    sim.habOf(session.state),
    session.state.level,
    crowd,
    decor,
    session.state.pearls > 0,
    residents,
  ].join('|');
}

/** Where in a cast's key (`castKey`) its crowd stands. */
const CAST_CROWD = 2;

/**
 * @param {string} before A cast's key.
 * @param {string} after A later one of the same pool.
 * @return {boolean} Whether all that came between them is that kinds are
 *     shown fewer, each still there and looking as it did: what a meal does.
 */
export function isThinned(before, after) {
  const was = before.split('|');
  const is = after.split('|');
  if (before === after || was.length !== is.length) {
    return false;
  }
  if (was.some((part, i) => i !== CAST_CROWD && part !== is[i])) {
    return false;
  }
  const shownWas = was[CAST_CROWD].split(',');
  const shownIs = is[CAST_CROWD].split(',');
  return (
    shownWas.length === shownIs.length &&
    shownWas.every((kind, i) => {
      const now = shownIs[i];
      return (
        now === kind ||
        (kind.endsWith('-') === now.endsWith('-') &&
          parseInt(now, 10) > 0 &&
          parseInt(now, 10) < parseInt(kind, 10))
      );
    })
  );
}
