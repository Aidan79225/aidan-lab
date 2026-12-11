/**
 * @fileoverview The pool as one SVG picture, painted by the same painter the
 * web page uses, for a surface that shows markup and not a canvas. The
 * picture is painted once and then moves by itself: the painter says how each
 * thing is moving, and that is written as CSS.
 */

import {dayS, sea} from '../../domain/clock.js';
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
import {TAIL} from '../../presenter/meal.js';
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

/**
 * The groups of the stage's picture that its cover copies: the pool's
 * foreground, its still water, and the whole pool as it lies under the den.
 */
const FRONT_ID = 'pool-front';
const UNDER_ID = 'pool-under';
const POOL_ID = 'pool-all';

/** The group a picture's cover is, last in it and over all of it. */
const COVER_ID = 'pool-cover';

/**
 * A cover's opening tag: a plain group. Nothing hides it, and a covered
 * picture holds no style, class or timed change, nothing that moves: the
 * game takes the cover off, by handing the picture without it
 * (`uncovered`). A picture that hid its own cover was seen in the app to
 * keep the CPU busy and not to uncover.
 */
const COVER_OPEN = `<g id="${COVER_ID}">`;

/**
 * @param {string} source A picture of the stage's.
 * @return {string} The same with its cover taken off: letter for letter
 *     the picture painted without one.
 */
export function uncovered(source) {
  const from = source.lastIndexOf(COVER_OPEN);
  if (from < 0) {
    return source;
  }
  return source.slice(0, from) + '</svg>';
}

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
      // with its kind and its seed, by which a meal's eater and prey are
      // found among them
      lift.puts.push({key, id, seed, x, y, scale, dir, said});
      return;
    }
    const stamp = (groups, wide = across) => {
      // each motion has a group of its own: the stamp itself is placed by a
      // transform, which a turn or a lean about its foot would otherwise move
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
        // a resident with a meal on or to come: its own mark hides for the
        // while, and a copy of it, drawn facing on, goes for the prey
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
  return compose(frame, width, height, style, context.defs(), body);
}

/**
 * @param {string} frame The root's own attributes.
 * @param {number} width The picture's width, in its own units.
 * @param {number} height
 * @param {string} style A style element, or nothing.
 * @param {string} defs What the body refers to.
 * @param {string} body All that is painted.
 * @return {string} An SVG document.
 */
function compose(frame, width, height, style, defs, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"` +
    ` ${frame} ${ROOT_ATTRIBUTES}>` +
    `${style}<defs>${defs}</defs>${body}</svg>`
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
 * What a cover shows, from the most to the least: a cover takes what room
 * the stage's own picture leaves, and shows the most of these that fits.
 * `parts` is what it shows of the painter's `SCENERY` (and of the night's
 * glowing `SPECKS`), from all of it down to the pool's light alone: what
 * goes first is what is least missed for the letters it takes. `share` is
 * how many of the creatures it shows, the largest of them: only once the
 * scenery is gone do the smallest go, a part at a time, and only the last
 * level, which a picture with any room to speak of never comes to, has
 * none.
 * @const {!Array<{parts: !Array<string>, share: number}>}
 */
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

/**
 * @param {!Object<string, *>} state The pool.
 * @param {{at: (number|undefined), zone: (number|undefined)}} options As
 *     `poolPicture` takes them.
 * @return {{at: number, zone: number}} The moment the stage's picture is
 *     painted for, in milliseconds, and how far east of UTC the player's
 *     clock stands then, in minutes: as given, or the pool's own.
 */
function momentOf(state, options) {
  return {
    at: options.at ?? state.wall ?? 0,
    zone: options.zone ?? state.zone ?? 0,
  };
}

/**
 * Paints a cover for the stage's picture: over the whole of it, the pool as
 * a plain picture shows it a moment on. Sand lies over the den again (the
 * pool as it is under the den, copied); the water stands up to the wave as
 * the tide has it (the still water, copied, between the wave and where the
 * stage's picture cuts it off); every creature the stage lifted out is
 * stamped where the painter puts it then, from the drawing the den's atlas
 * is stamped from (where room is short, the largest of them: the level's
 * `share`); the painter paints what of its scenery there is room for, the
 * pool's light always, as it is at that moment of the day; and where the
 * first dot is, the colour that says a cover lies there.
 * @param {!Session} session
 * @param {!Object} options As `poolPicture` takes them, `covered` given.
 * @param {{density: number, growth: number}} detail As the picture under it
 *     was painted.
 * @param {{context: !SvgContext, scene: !Object, den: !Den}} stage The
 *     picture under it, already written.
 * @param {{parts: !Array<string>, share: number}} level What to show, as
 *     `COVER_LEVELS` lists it.
 * @param {number=} least How large a creature shows at least, as `reach`
 *     measures it here; found from the level's share, if not given.
 * @param {?Array<number>=} reaches If given, is told how large each
 *     creature is.
 * @return {string} The cover: a group, with the definitions it needs.
 */
function paintCover(
  session,
  options,
  detail,
  stage,
  level,
  least = leastOf(session, options, detail, stage, level),
  reaches = null,
) {
  const {parts, share} = level;
  const {width, height, covered, isCalm = false} = options;
  const state = session.state;
  const isReef = sim.habOf(state) === 'reef';
  const time = options.time + covered.lead;
  // the moment the cover shows, which lights it, and the water as high as
  // the stage's shader has it then
  const moment = momentOf(state, options);
  const shownAt = moment.at + covered.lead * 1000;
  const tideLevel = tideLevelAt(sea(shownAt), isReef);
  const context = stage.context.sequel();
  const still = [];
  const stamp = (draw, keyOf, low) =>
    share <= 0 ? () => {} : makeStamp(draw, keyOf, low, false, null, still);
  /** Stamps a creature, if it is large enough for this cover. */
  const stampCreature = (draw, keyOf, low) => {
    const stampIt = stamp(draw, keyOf, low);
    return (c, id, x, y, scale, dir, tm, seed, mood, ...rest) => {
      const isContent = mood === undefined || mood >= CONTENT_FROM;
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
  /** Runs the wave's line, left to right, through every other point of
   * those the painter cuts the water along. */
  const alongWave = () => {
    for (let x = 0; x <= width + 24; x += 24) {
      context.lineTo(x, waveYOf(height, tideLevel, x, time));
    }
  };
  // where the stage's picture cuts its still water off
  const foot = isReef ? BAND.foot.reef : BAND.foot.tide;
  const every = [...SCENERY, SPECKS];
  const shown = every.filter(part => parts.includes(part));
  /** Copies a group of the stage's picture, within the path so far. */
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
    st: {...state, wall: shownAt, zone: moment.zone},
    // a meal is posed as it is the moment the cover shows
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
    // an egg is in the picture under the cover, and shows from there
    putResident: (c, form, ...rest) => {
      if (R.stageOf(form) !== 0) {
        stampResident(c, form, ...rest);
      }
    },
    molts: [],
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
        // the sky's things reach no lower than the stage's picture shows
        // sky: its water lies over them there, and here lies under them
        context.save();
        context.beginPath();
        context.rect(0, 0, width, foot);
        context.clip();
      } else if (name === 'under') {
        if (shown.includes('sky')) {
          context.restore();
        }
        // the water between the wave and where the picture cuts it off,
        // over the sky's things
        context.save();
        context.beginPath();
        context.moveTo(0, foot);
        alongWave();
        context.lineTo(width, foot);
        context.closePath();
        copyWithin(UNDER_ID);
        // the pool as it lies under the den
        const {left, right} = stage.den;
        context.save();
        context.beginPath();
        context.rect(left, DEN_TOP, right - left, height - DEN_TOP);
        copyWithin(POOL_ID);
      } else if (name === 'fore') {
        // the rock walls again, over all that passes behind them
        context.copy(FRONT_ID);
      }
    },
  };
  paintPool(context, view, time, sim.rates(state));
  // over everything, the pool's light too, so that it keeps its colour
  const at = dotAt(0);
  const side = STAGE_DOT + 2 * COVERED_MARGIN;
  context.fillStyle = hex(COVERED);
  context.fillRect(at.x - side / 2, at.y - side / 2, side, side);
  const body = context.body();
  const defs = context.defs();
  return (
    COVER_OPEN + (defs === '' ? '' : `<defs>${defs}</defs>`) + body + '</g>'
  );
}

/**
 * @param {!Session} session
 * @param {!Object} options
 * @param {{density: number, growth: number}} detail
 * @param {{context: !SvgContext, scene: !Object, den: !Den,
 *     reaches: (!Array<number>|undefined)}} stage As `paintCover` takes
 *     them; `reaches` is kept on it once found.
 * @param {{parts: !Array<string>, share: number}} level
 * @return {number} How large a creature is at least for a cover of this
 *     level to show it: the largest `share` of them are, 0 for all and
 *     Infinity for none.
 */
function leastOf(session, options, detail, stage, level) {
  if (level.share >= 1) {
    return 0;
  }
  if (level.share <= 0) {
    return Infinity;
  }
  if (stage.reaches === undefined) {
    // a cover painted for nothing but to hear how large each is
    const reaches = [];
    const whole = {parts: ['light'], share: 1};
    paintCover(session, options, detail, stage, whole, 0, reaches);
    stage.reaches = reaches.sort((a, b) => b - a);
  }
  const kept = Math.ceil(stage.reaches.length * level.share);
  return stage.reaches[kept - 1] ?? Infinity;
}

/**
 * @param {!Object<string, *>} view The view the stage's picture was painted
 *     from.
 * @param {!Array<!Object>} puts The creatures lifted out of it, in order.
 * @return {!Array<!Object>} The residents' meals to come as the stage's
 *     dots take them (stage.js's `Meals`): the painter says who eats and
 *     whom, and here each is found among the creatures lifted out.
 */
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

/**
 * Paints the pool once, at one level of detail.
 * @param {!Session} session
 * @param {!Object} options As `poolPicture` takes them.
 * @param {{density: number, growth: number}} detail How much of the crowd to
 *     draw (1 for all the web page would), and how overgrown the scene is.
 * @return {?{source: string, coveredBy: ?function(!Object): string}}
 *     An SVG document and, for a stage's picture that is to have a cover,
 *     what makes the same document with one that shows such parts of the
 *     painter's `SCENERY` (`paintCover`); null for a stage whose creatures
 *     the den cannot carry.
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
    if (lift) {
      // the stage's still water in a group of its own, for a cover to copy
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
      // a meal: a picture that moves by itself is told of it, a still one
      // shows it as it is at its moment, and the stage's own shows none
      // (its shader plays the meals its dots tell)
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
    if (lift) {
      // the whole pool in a group too: a cover copies what lies under the den
      context.open(` id="${POOL_ID}"`);
    }
    paintPool(context, view, time, sim.rates(state));
    if (lift) {
      context.close();
    }
    return {context, lift, scene, view};
  };
  // the stage's is the pool at low tide (the reef's water stands at one
  // height); any other, as its tide stands, or as it is told to
  const lowLevel = isReef ? REEF_LEVEL : 0;
  const {context, lift, scene, view} = paintAt(
    isStage ? lowLevel : (options.tideLevel ?? tideLevelOf(state)),
  );
  let den = null;
  if (lift) {
    // the same pool at high tide says how much higher each creature stands
    // then; on the reef, none does
    const rises = isReef
      ? lift.puts.map(() => 0)
      : risesOf(lift.puts, paintAt(1).lift.puts);
    den = layDen([...lift.kinds.values()], lift.puts.length);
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
    const {at, zone} = momentOf(state, options);
    paintStageDots(
      context,
      stageDots(
        den,
        creatures,
        {
          day: dayS(at, zone),
          sea: sea(at),
          time,
          isReef,
        },
        mealsOf(view, lift.puts),
      ),
    );
  }
  // it fills whatever frame it is put in, and keeps the pool's floor in it
  const frame = 'preserveAspectRatio="xMidYMax slice"';
  // the body first: writing it is what settles which shapes are shared
  const body = context.body();
  const defs = context.defs();
  const style = isStill ? '' : MOTION_STYLE;
  const stage = {context, scene, den};
  return {
    source: compose(frame, width, height, style, defs, body),
    // the stage's own picture, letter for letter, and the cover after it
    coveredBy:
      den === null || !options.covered
        ? null
        : level =>
            compose(
              frame,
              width,
              height,
              style,
              defs,
              body + paintCover(session, options, detail, stage, level),
            ),
  };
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
 *     staged: ({cover: number}|undefined), at: (number|undefined),
 *     zone: (number|undefined),
 *     covered: ({lead: number, limit: number}|undefined),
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
 *     (`coverOf`), and `at` and `zone` are the moment its dots say, in
 *     milliseconds, and how far east of UTC the player's clock stands
 *     then, in minutes (the pool's own moment, if not given); and
 *     `covered`, if given, lays a cover over
 *     it, a plain group that nothing in the picture hides: the pool as a
 *     plain picture shows it `lead` seconds after the picture's own
 *     moment, as much of it as keeps the whole within `limit` characters
 *     (`paintCover`), for a picture that shows before its shader draws.
 *     The stage's own picture under it is what it is without one
 *     (`uncovered`), no plainer for the cover. `wants` is the kind whose
 *     want is shown (null for none; the hungriest, if not given). For a
 *     picture to set beside the stage's: `tideLevel` is how high the water
 *     stands (as the tide is, if not given), and `without` lists parts of
 *     the painter's `SCENERY` to leave out. A moving picture is drawn
 *     afresh at every frame it is shown in, all of it however little moves.
 * @return {string} An SVG document: the fullest picture within the limit,
 *     or the barest one where none is.
 */
export function poolPicture(session, options) {
  let picture = null;
  for (const detail of DETAILS) {
    const painted = paintPicture(session, options, detail);
    if (painted !== null) {
      picture = painted;
      if (painted.source.length <= options.limit) {
        break;
      }
    }
  }
  if (picture === null) {
    // a stage none of whose pictures the den can carry is drawn as it stands
    return poolPicture(session, {...options, isStaging: false});
  }
  if (picture.coveredBy === null) {
    return picture.source;
  }
  // the fullest cover that fits; the barest, where none does
  let covered = '';
  for (const level of COVER_LEVELS) {
    covered = picture.coveredBy(level);
    if (covered.length <= options.covered.limit) {
      break;
    }
  }
  return covered;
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
 * @param {boolean=} isWarmthTold Whether an egg's warmth, and each
 *     resident's last meal, are part of how it looks: for a picture that is
 *     painted anew to show them.
 * @param {!Object=} rates The pool's rates, where they are already known.
 * @return {{crowd: string, decor: string, residents: string}} How the pool's
 *     creatures, its decor and its residents look.
 */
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
      // what it eats and how often say the meals a picture tells of, and
      // so does making do with the other food; the last it ate, for a
      // picture that shows one meal: it is painted anew at the bite, which
      // it then shows the last of, and again once that is over, to tell
      // of the next
      const ate = isWarmthTold && resident.ate;
      const isLate = ate && R.clock(state) - ate.at < TAIL;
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

/**
 * How long a still picture of the pool stands for the light and the tide,
 * in seconds: the water rises a twenty-fourth of its way in that time at
 * its fastest, and the dusk comes on by a ninth.
 */
export const CLOCK_STEP_S = 600;

/** In how many steps a still picture's shower comes on, and passes. */
const RAIN_STEPS = 4;

/**
 * @param {!Session} session
 * @param {boolean=} isCalm Whether it is the calm picture that is meant.
 * @return {string} Changes when the picture would: a still picture is only
 *     painted again for a pool that looks different. The light and the tide
 *     move all day, too slowly to see: for them the picture is painted
 *     again once in ten minutes of the player's day (`CLOCK_STEP_S`), and
 *     as a shower comes on or passes.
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
    state.pearls > 0,
    // with where each came in, which tells one passer from another like it
    passing.visitor
      ? ['id', 'caught', 'dir', 'x', 'y'].map(k => passing.visitor[k]).join('/')
      : '',
    passing.drifts.map(drift => drift.x).join('/'),
    state.bloom >= 1,
    Math.floor(dayS(state.wall, state.zone) / CLOCK_STEP_S),
    Math.round(skyOf(state).rain * RAIN_STEPS),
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
 * @param {!Object=} rates The pool's rates, where they are already known.
 * @return {string} The kind whose want a picture is to show now: the one
 *     shown last while it is still hungry and none is hungrier by
 *     `WANTS_MARGIN`, else the hungriest (the painter's `wantsOf`); '' where
 *     none is hungry.
 */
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

/**
 * @param {!Session} session
 * @return {string} Changes when one of the pool's creatures comes, goes or
 *     looks different, or its oyster does, and not for the tide, the bloom
 *     or the night about them: with the kind whose want is shown, all that
 *     the stage's picture is painted anew for. An egg's warmth is not in it:
 *     a new picture stops the stage for a moment, and an egg's cracks can
 *     wait for the next one, or for the egg to hatch. Nor is a meal: the
 *     picture tells its shader of the meals to come, and only what a
 *     resident is set to eat, whether it makes do with the other food, and
 *     how often it eats, change those.
 * @param {!Object=} rates The pool's rates, where they are already known.
 */
export function castKey(session, rates = sim.rates(session.state)) {
  const {crowd, decor, residents} = lookOf(session, false, rates);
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
