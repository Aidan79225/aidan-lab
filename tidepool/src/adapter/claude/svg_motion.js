/**
 * @fileoverview Motion as the painter describes it, said in CSS that a still
 * SVG picture carries on by itself. Every picture starts from the moment it
 * was painted, so one painted later takes up where the last left off.
 */

import {CHOMP, CHOMPS, HOP, MEAL, TAIL, TURN} from '../../presenter/meal.js';

const TAU = Math.PI * 2;

/** How long a resident is away from its own way at a meal, in seconds:
 * out to its prey, at it, and home. */
const MEAL_SHOW = MEAL.lead + MEAL.hold + MEAL.back;

/**
 * @param {number} seconds Into a meal's show.
 * @param {number=} of How long the whole lasts.
 * @return {string} That moment as a keyframe's place.
 */
function at(seconds, of = MEAL_SHOW) {
  return Math.round((seconds / of) * 10000) / 100 + '%';
}

/**
 * @param {number} long How much longer than tall a bite draws it.
 * @return {string} That as a keyframe's scale, about the way it faces.
 */
function chomped(long) {
  const part = value => Math.round(value * 100) / 100;
  return `{scale:calc(var(--s)*${part(long)}) ${part(1 / long)}}`;
}

/**
 * The rules of a meal (meal.js): while a resident is at one, its own mark
 * is hidden (`h`) and a copy of it shows (`e`), which goes from where
 * the resident was (`--a`) to its prey (`--b`), drawing back a little
 * first, stays for the bite and goes home to where the resident then is
 * (`--c`), or, for one that walks (`j`), crosses the floor to where it
 * hops (`--m`), is up at its prey for the bite and down again (`--n`),
 * and walks home; within it (`k`) the copy faces its prey (`--s`), bites
 * as often as meal.js says, each bite longer and then shorter, and turns
 * round for home through the narrow; the prey (`p`) is gone from the bite until
 * another grows where it was; and each crumb (`c`) goes its way
 * (`--b`) from the bite and fades. Each starts `--d` from the paint.
 */
const MEAL_STYLE =
  `.h{animation:mh ${MEAL_SHOW}s var(--d) 1 linear}` +
  `.e{visibility:hidden;animation:me ${MEAL_SHOW}s var(--d) 1 linear}` +
  `.j{visibility:hidden;animation:mj ${MEAL_SHOW}s var(--d) 1 linear}` +
  `.k{animation:mk ${MEAL_SHOW}s var(--d) 1 linear}` +
  `.p{animation:mp ${TAIL}s var(--d) 1 linear}` +
  '.c{opacity:0;animation:mc var(--p) var(--d) 1 ease-out}' +
  '@keyframes mh{0%,100%{visibility:hidden}}' +
  '@keyframes me{0%{visibility:visible;translate:var(--a);' +
  'animation-timing-function:cubic-bezier(.5,-.3,.9,.45)}' +
  `${at(MEAL.lead)}{translate:var(--b);animation-timing-function:linear}` +
  `${at(MEAL.lead + MEAL.hold)}{translate:var(--b);` +
  'animation-timing-function:cubic-bezier(.45,0,.55,1)}' +
  '100%{visibility:visible;translate:var(--c)}}' +
  '@keyframes mj{0%{visibility:visible;translate:var(--a);' +
  'animation-timing-function:cubic-bezier(.5,-.3,.9,.45)}' +
  `${at(MEAL.lead - HOP)}{translate:var(--m);` +
  'animation-timing-function:ease-out}' +
  `${at(MEAL.lead)}{translate:var(--b);animation-timing-function:ease-in}` +
  `${at(MEAL.lead + HOP)}{translate:var(--n);` +
  'animation-timing-function:linear}' +
  `${at(MEAL.lead + MEAL.hold)}{translate:var(--n);` +
  'animation-timing-function:cubic-bezier(.45,0,.55,1)}' +
  '100%{visibility:visible;translate:var(--c)}}' +
  `@keyframes mk{0%,${at(MEAL.lead)}{scale:var(--s) 1}` +
  Array.from(
    {length: 2 * CHOMPS},
    (_, i) =>
      at(MEAL.lead + (MEAL.hold * (2 * i + 1)) / (4 * CHOMPS)) +
      chomped(i % 2 === 0 ? 1 + CHOMP : 1 - CHOMP),
  ).join('') +
  `${at(MEAL.lead + MEAL.hold)}{scale:var(--s) 1}` +
  `${at(MEAL.lead + MEAL.hold + TURN)},100%{scale:calc(var(--s)*-1) 1}}` +
  `@keyframes mp{0%,${at(MEAL.regrowAt, TAIL)}{scale:0}100%{scale:1}}` +
  '@keyframes mc{0%{translate:0 0;opacity:1}60%{opacity:1}' +
  '100%{translate:var(--b);opacity:0}}';

/** Eases like a sine wave, so a swing slows into each turn. */
const SWING = 'cubic-bezier(.37,0,.63,1)';

/**
 * The rules every moving mark shares; each mark says its own ends, pace and
 * start in custom properties. Without motion a mark rests where it was
 * painted.
 */
export const MOTION_STYLE =
  '<style>' +
  `.s{animation:mv var(--p) var(--d) infinite alternate ${SWING}}` +
  '.w{animation:mv var(--p) var(--d) infinite linear}' +
  `.f{animation:mv var(--p) var(--d) infinite alternate ${SWING},` +
  'fl var(--q) var(--d) infinite linear}' +
  `.g{animation:mv var(--p) var(--d) infinite alternate ${SWING},` +
  'fr var(--q) var(--d) infinite linear}' +
  `.l{animation:ln var(--p) var(--d) infinite alternate ${SWING}}` +
  // what happens once: it goes its way, fades as it ends, and stays gone
  '.o{animation:mv var(--p) var(--d) 1 linear both,' +
  'fd var(--p) var(--d) 1 linear both}' +
  '@keyframes fd{0%,50%{opacity:1}100%{opacity:0}}' +
  '@keyframes mv{from{translate:var(--a)}to{translate:var(--b)}}' +
  '@keyframes ln{from{rotate:var(--a)}to{rotate:var(--b)}}' +
  '@keyframes fl{0%{scale:.2 1}6%,44%{scale:1 1}' +
  '56%,94%{scale:-1 1}100%{scale:-.2 1}}' +
  '@keyframes fr{0%{scale:-.2 1}6%,44%{scale:-1 1}' +
  '56%,94%{scale:1 1}100%{scale:.2 1}}' +
  MEAL_STYLE +
  '@media (prefers-reduced-motion:reduce)' +
  '{.s,.w,.f,.g,.l,.o,.h,.e,.j,.k,.p,.c{animation:none}}' +
  '</style>';

/**
 * @param {number} value
 * @return {string} A whole number, never "-0".
 */
function whole(value) {
  return String(Math.round(value) || 0);
}

/**
 * @param {number} value Seconds.
 * @return {string} A CSS time, to a hundredth of a second: two pictures of
 *     one pool, one taking over from the other, have to agree to the eye.
 */
function seconds(value) {
  return (Math.round(value * 100) / 100 || 0) + 's';
}

/**
 * @param {number} value Seconds.
 * @return {string} A CSS time, to a thousandth of a second: a pace a little
 *     out would be a long way out some minutes on.
 */
function pace(value) {
  return (Math.round(value * 1000) / 1000 || 0) + 's';
}

/**
 * Writes a shift along one axis.
 * @const {!Object<string, function(number): string>}
 */
const ALONG = {
  x: value => whole(value) + 'px',
  y: value => '0 ' + whole(value) + 'px',
};

/**
 * @param {number} value Radians.
 * @return {string} A CSS angle, to a tenth of a degree.
 */
function degrees(value) {
  return (Math.round((value * 1800) / Math.PI) / 10 || 0) + 'deg';
}

/**
 * @param {!Object} motion A swing or a sweep, as the painter describes one.
 * @return {boolean} Whether it is a sweep.
 */
function isSweep(motion) {
  return 'done' in motion;
}

/**
 * @param {!Object} swing
 * @return {number} How long ago, in seconds, a swing that is here now set
 *     out from its near end.
 */
function sinceNearEnd(swing) {
  const turned = (((swing.angle + Math.PI / 2) % TAU) + TAU) % TAU;
  return (turned / TAU) * swing.period;
}

/**
 * @param {!Object} motion A swing or a sweep.
 * @param {function(number): string} write Writes one end of it.
 * @return {string} The custom properties that say it.
 */
function properties(motion, write) {
  if (isSweep(motion)) {
    return (
      `--a:${write(motion.from)};--b:${write(motion.to)};` +
      `--p:${pace(motion.period)};` +
      `--d:${seconds(-motion.done * motion.period)}`
    );
  }
  return (
    `--a:${write(-motion.range - motion.at)};` +
    `--b:${write(motion.range - motion.at)};` +
    `--p:${pace(motion.period / 2)};--d:${seconds(-sinceNearEnd(motion))}`
  );
}

/**
 * @param {string} name The rule that moves it.
 * @param {string} style Its custom properties.
 * @return {string} The attributes of a mark that moves so.
 */
function attributes(name, style) {
  return ` class="${name}" style="${style}"`;
}

/**
 * @param {string} axis 'x' or 'y'.
 * @param {!Object} motion A swing or a sweep along it.
 * @return {string} The attributes of a mark that moves so.
 */
function shifting(axis, motion) {
  return attributes(
    motion.once ? 'o' : isSweep(motion) ? 'w' : 's',
    properties(motion, ALONG[axis]),
  );
}

/**
 * @param {!Object} lean A swing, in radians.
 * @param {!Array<number>} pivot The point it is rooted at.
 * @return {string} The attributes of a mark that leans so.
 */
function leaning(lean, pivot) {
  return attributes(
    'l',
    properties(lean, degrees) +
      `;transform-origin:${whole(pivot[0])}px ${whole(pivot[1])}px`,
  );
}

/**
 * @param {!Object} motion What the painter said of a piece of scenery.
 * @return {!Array<string>} The attributes of the groups to put it in, one
 *     inside the other.
 */
export function sceneryMotion(motion) {
  const groups = [];
  if (motion.crumb) {
    const {x, y, period, since} = motion.crumb;
    return [
      attributes(
        'c',
        `--b:${whole(x)}px ${whole(y)}px;--p:${seconds(period)};` +
          `--d:${seconds(-since)}`,
      ),
    ];
  }
  if (motion.x) {
    groups.push(shifting('x', motion.x));
  }
  if (motion.y) {
    groups.push(shifting('y', motion.y));
  }
  if (motion.lean) {
    groups.push(leaning(motion.lean, motion.pivot));
  }
  return groups;
}

/**
 * @param {!Object|undefined} motion What the painter said of a creature.
 * @param {number} x Where it stands.
 * @param {number} y
 * @param {number} facing 1 if it is painted facing its way out, -1 if back.
 * @return {{around: string, own: string}} The attributes of two groups to
 *     put round the creature, `own` inside `around`; empty for none.
 */
export function creatureMotion(motion, x, y, facing) {
  if (!motion) {
    return {around: '', own: ''};
  }
  const around = motion.y ? shifting('y', motion.y) : '';
  if (motion.lean) {
    // its one drawing stands upright, so the lean is all in the motion
    return {around, own: leaning({...motion.lean, at: 0}, [x, y])};
  }
  if (!motion.x) {
    return {around, own: ''};
  }
  if (!motion.turns) {
    return {around, own: shifting('x', motion.x)};
  }
  // one that turns does so about the spot it was painted on
  const own = attributes(
    facing > 0 ? 'f' : 'g',
    properties(motion.x, ALONG.x) +
      `;--q:${pace(Math.round(motion.x.period * 500) / 500)}` +
      `;transform-origin:${whole(x)}px ${whole(y)}px`,
  );
  return {around, own};
}

/**
 * @param {{x: number, y: number}} shift
 * @return {string} A shift both ways, as CSS writes one.
 */
function both(shift) {
  return `${whole(shift.x)}px ${whole(shift.y)}px`;
}

/**
 * @param {{t: number, toward: number, from: !Object, to: !Object,
 *     home: !Object, hop: ?{off: !Object, down: !Object}}} meal What the
 *     painter said of a resident's meal: how many seconds it is from the
 *     bite, the side its prey lies on, and where, from where it is
 *     painted, it sets off from, bites and comes home to; for one that
 *     walks, where it leaves the floor and where it lands.
 * @param {number} x Where the resident is painted.
 * @param {number} y
 * @return {{hides: string, goes: string, bites: string}} The attributes of
 *     the group that hides its own mark meanwhile, and of the two round the
 *     copy that goes for the prey, `bites` inside `goes`.
 */
export function mealMotion(meal, x, y) {
  const delay = `--d:${seconds(-(meal.t + MEAL.lead))}`;
  return {
    hides: attributes('h', delay),
    goes: attributes(
      meal.hop ? 'j' : 'e',
      `--a:${both(meal.from)};--b:${both(meal.to)};` +
        `--c:${both(meal.home)};` +
        (meal.hop
          ? `--m:${both(meal.hop.off)};--n:${both(meal.hop.down)};`
          : '') +
        delay,
    ),
    bites: attributes(
      'k',
      `--s:${meal.toward < 0 ? -1 : 1};${delay}` +
        `;transform-origin:${whole(x)}px ${whole(y)}px`,
    ),
  };
}

/**
 * @param {{t: number}} eaten What the painter said of a creature a meal
 *     takes: how many seconds it is from the bite.
 * @param {number} x Where the creature is painted.
 * @param {number} y
 * @return {string} The attributes of the group that has it gone from the
 *     bite, and grown again after.
 */
export function eatenMotion(eaten, x, y) {
  return attributes(
    'p',
    `--d:${seconds(-eaten.t)};transform-origin:${whole(x)}px ${whole(y)}px`,
  );
}

/**
 * The fading copies a still picture draws of a moving thing where it was a
 * moment before, farthest first, across the tenth of a second since the
 * picture before: shown ten times a second, a thing that jumped from place
 * to place reads as one that moved, as in a photograph.
 * @const {!Array<{ago: number, opacity: number}>}
 */
export const TRAIL = [
  {ago: 0.075, opacity: 0.18},
  {ago: 0.05, opacity: 0.3},
  {ago: 0.025, opacity: 0.45},
];

/** Below this, in the picture's own units, a copy would not show. */
const LEAST_SHIFT = 1;

/** About how far a lean moves a thing's top, in units, per radian. */
const LEAN_REACH = 30;

/**
 * @param {!Object} swing
 * @param {number} ago Seconds back.
 * @return {number} How far from its middle it was then.
 */
function swungAgo(swing, ago) {
  return Math.sin(swing.angle - (TAU / swing.period) * ago) * swing.range;
}

/**
 * @param {!Object} motion A swing or a sweep.
 * @param {number} ago Seconds back.
 * @return {?number} How far from where it is painted it was then; null for
 *     a sweep that was then coming round from its far end.
 */
function shiftAgo(motion, ago) {
  if (isSweep(motion)) {
    const back = ago / motion.period;
    return back > motion.done ? null : -back * (motion.to - motion.from);
  }
  return swungAgo(motion, ago) - motion.at;
}

/**
 * @param {number} dx
 * @param {number} dy
 * @param {number} turn Radians.
 * @param {!Array<number>} pivot What it turns about.
 * @return {string} A transform attribute, or nothing for none.
 */
function placing(dx, dy, turn, pivot) {
  const parts = [];
  if (Math.round(dx) || Math.round(dy)) {
    parts.push(`translate(${whole(dx)} ${whole(dy)})`);
  }
  const angle = Math.round((turn * 1800) / Math.PI) / 10;
  if (angle) {
    parts.push(`rotate(${angle} ${whole(pivot[0])} ${whole(pivot[1])})`);
  }
  return parts.length ? ` transform="${parts.join(' ')}"` : '';
}

/**
 * Where a creature stands in a still picture: its lean, which a moving one
 * leaves all to its motion, is written as it is now.
 * @param {!Object|undefined} motion What the painter said of it.
 * @param {number} x Its foot.
 * @param {number} y
 * @return {string} The attributes of a group to put it in; empty for none.
 */
export function creaturePose(motion, x, y) {
  if (!motion || !motion.lean) {
    return '';
  }
  return placing(0, 0, motion.lean.at, [x, y]);
}

/**
 * Where a creature was `ago` seconds before, for a fading copy of it.
 * @param {!Object|undefined} motion What the painter said of it.
 * @param {number} x Its foot.
 * @param {number} y
 * @param {number} ago Seconds back.
 * @return {?string} The attributes of a group to put the copy in, or null
 *     where it was then too near to show apart, or somewhere else entirely.
 */
export function creatureTrail(motion, x, y, ago) {
  return trailOf(motion, ago, [x, y], true);
}

/**
 * Where scenery was `ago` seconds before, for a fading copy of it.
 * @param {!Object} motion What the painter said of it.
 * @param {number} ago Seconds back.
 * @return {?string} As `creatureTrail`.
 */
export function sceneryTrail(motion, ago) {
  return trailOf(motion, ago, motion.pivot || [0, 0], false);
}

/**
 * @param {!Object|undefined} motion
 * @param {number} ago
 * @param {!Array<number>} pivot
 * @param {boolean} isLeanWhole Whether its lean is all in the motion, the
 *     drawing upright, rather than painted as it is now.
 * @return {?string}
 */
function trailOf(motion, ago, pivot, isLeanWhole) {
  if (!motion) {
    return null;
  }
  const dx = motion.x ? shiftAgo(motion.x, ago) : 0;
  const dy = motion.y ? shiftAgo(motion.y, ago) : 0;
  if (dx === null || dy === null) {
    return null;
  }
  const lean = motion.lean;
  const turnThen = lean ? swungAgo(lean, ago) : 0;
  const turnNow = lean ? lean.at : 0;
  const reach = Math.hypot(dx, dy) + Math.abs(turnThen - turnNow) * LEAN_REACH;
  if (reach < LEAST_SHIFT) {
    return null;
  }
  return placing(dx, dy, isLeanWhole ? turnThen : turnThen - turnNow, pivot);
}
