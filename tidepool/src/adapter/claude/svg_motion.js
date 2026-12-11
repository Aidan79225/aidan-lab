import {
  CHOMP,
  CHOMPS,
  HOP,
  LAST_SEEN_AFTER_BITE_S,
  MEAL,
  TURN_HOME_S,
} from '../../presenter/meal.js';

const TAU = Math.PI * 2;

const MEAL_AWAY_S = MEAL.lead + MEAL.hold + MEAL.back;

function keyframeAt(intoMeal, of = MEAL_AWAY_S) {
  return Math.round((intoMeal / of) * 10000) / 100 + '%';
}

function biteKeyframe(long) {
  const part = value => Math.round(value * 100) / 100;
  return `{scale:calc(var(--s)*${part(long)}) ${part(1 / long)}}`;
}

const DRAW_BACK_EASING = 'cubic-bezier(.5,-.3,.9,.45)';

const MEAL_STYLE =
  `.h{animation:mh ${MEAL_AWAY_S}s var(--d) 1 linear}` +
  `.e{visibility:hidden;animation:me ${MEAL_AWAY_S}s var(--d) 1 linear}` +
  `.j{visibility:hidden;animation:mj ${MEAL_AWAY_S}s var(--d) 1 linear}` +
  `.k{animation:mk ${MEAL_AWAY_S}s var(--d) 1 linear}` +
  `.p{animation:mp ${LAST_SEEN_AFTER_BITE_S}s var(--d) 1 linear}` +
  '.c{opacity:0;animation:mc var(--p) var(--d) 1 ease-out}' +
  '@keyframes mh{0%,100%{visibility:hidden}}' +
  '@keyframes me{0%{visibility:visible;translate:var(--a);' +
  `animation-timing-function:${DRAW_BACK_EASING}}` +
  `${keyframeAt(MEAL.lead)}{translate:var(--b);animation-timing-function:linear}` +
  `${keyframeAt(MEAL.lead + MEAL.hold)}{translate:var(--b);` +
  'animation-timing-function:cubic-bezier(.45,0,.55,1)}' +
  '100%{visibility:visible;translate:var(--c)}}' +
  '@keyframes mj{0%{visibility:visible;translate:var(--a);' +
  `animation-timing-function:${DRAW_BACK_EASING}}` +
  `${keyframeAt(MEAL.lead - HOP)}{translate:var(--m);` +
  'animation-timing-function:ease-out}' +
  `${keyframeAt(MEAL.lead)}{translate:var(--b);animation-timing-function:ease-in}` +
  `${keyframeAt(MEAL.lead + HOP)}{translate:var(--n);` +
  'animation-timing-function:linear}' +
  `${keyframeAt(MEAL.lead + MEAL.hold)}{translate:var(--n);` +
  'animation-timing-function:cubic-bezier(.45,0,.55,1)}' +
  '100%{visibility:visible;translate:var(--c)}}' +
  `@keyframes mk{0%,${keyframeAt(MEAL.lead)}{scale:var(--s) 1}` +
  Array.from(
    {length: 2 * CHOMPS},
    (_, i) =>
      keyframeAt(MEAL.lead + (MEAL.hold * (2 * i + 1)) / (4 * CHOMPS)) +
      biteKeyframe(i % 2 === 0 ? 1 + CHOMP : 1 - CHOMP),
  ).join('') +
  `${keyframeAt(MEAL.lead + MEAL.hold)}{scale:var(--s) 1}` +
  `${keyframeAt(MEAL.lead + MEAL.hold + TURN_HOME_S)},100%{scale:calc(var(--s)*-1) 1}}` +
  `@keyframes mp{0%,${keyframeAt(MEAL.regrowAt, LAST_SEEN_AFTER_BITE_S)}{scale:0}100%{scale:1}}` +
  '@keyframes mc{0%{translate:0 0;opacity:1}60%{opacity:1}' +
  '100%{translate:var(--b);opacity:0}}';

const SINE_EASING = 'cubic-bezier(.37,0,.63,1)';

export const MOTION_STYLE =
  '<style>' +
  `.s{animation:mv var(--p) var(--d) infinite alternate ${SINE_EASING}}` +
  '.w{animation:mv var(--p) var(--d) infinite linear}' +
  `.f{animation:mv var(--p) var(--d) infinite alternate ${SINE_EASING},` +
  'fl var(--q) var(--d) infinite linear}' +
  `.g{animation:mv var(--p) var(--d) infinite alternate ${SINE_EASING},` +
  'fr var(--q) var(--d) infinite linear}' +
  `.l{animation:ln var(--p) var(--d) infinite alternate ${SINE_EASING}}` +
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

function wholeNoMinusZero(value) {
  return String(Math.round(value) || 0);
}

function cssHundredths(value) {
  return (Math.round(value * 100) / 100 || 0) + 's';
}

function cssThousandths(value) {
  return (Math.round(value * 1000) / 1000 || 0) + 's';
}

const ALONG = {
  x: value => wholeNoMinusZero(value) + 'px',
  y: value => '0 ' + wholeNoMinusZero(value) + 'px',
};

function degrees(value) {
  return (Math.round((value * 1800) / Math.PI) / 10 || 0) + 'deg';
}

function isSweep(motion) {
  return 'done' in motion;
}

function sinceNearEnd(swing) {
  const turned = (((swing.angle + Math.PI / 2) % TAU) + TAU) % TAU;
  return (turned / TAU) * swing.period;
}

function motionProperties(motion, write) {
  if (isSweep(motion)) {
    return (
      `--a:${write(motion.from)};--b:${write(motion.to)};` +
      `--p:${cssThousandths(motion.period)};` +
      `--d:${cssHundredths(-motion.done * motion.period)}`
    );
  }
  return (
    `--a:${write(-motion.range - motion.at)};` +
    `--b:${write(motion.range - motion.at)};` +
    `--p:${cssThousandths(motion.period / 2)};--d:${cssHundredths(-sinceNearEnd(motion))}`
  );
}

function classAndStyle(name, style) {
  return ` class="${name}" style="${style}"`;
}

function shifting(axis, motion) {
  return classAndStyle(
    motion.once ? 'o' : isSweep(motion) ? 'w' : 's',
    motionProperties(motion, ALONG[axis]),
  );
}

function leaning(lean, pivot) {
  return classAndStyle(
    'l',
    motionProperties(lean, degrees) +
      `;transform-origin:${wholeNoMinusZero(pivot[0])}px ${wholeNoMinusZero(pivot[1])}px`,
  );
}

export function sceneryMotion(motion) {
  const groups = [];
  if (motion.crumb) {
    const {x, y, period, since} = motion.crumb;
    return [
      classAndStyle(
        'c',
        `--b:${wholeNoMinusZero(x)}px ${wholeNoMinusZero(y)}px;--p:${cssHundredths(period)};` +
          `--d:${cssHundredths(-since)}`,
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

export function creatureMotion(motion, x, y, facing) {
  if (!motion) {
    return {around: '', own: ''};
  }
  const around = motion.y ? shifting('y', motion.y) : '';
  if (motion.lean) {
    const leanFromUpright = {...motion.lean, at: 0};
    return {around, own: leaning(leanFromUpright, [x, y])};
  }
  if (!motion.x) {
    return {around, own: ''};
  }
  if (!motion.turns) {
    return {around, own: shifting('x', motion.x)};
  }
  const own = classAndStyle(
    facing > 0 ? 'f' : 'g',
    motionProperties(motion.x, ALONG.x) +
      `;--q:${cssThousandths(Math.round(motion.x.period * 500) / 500)}` +
      `;transform-origin:${wholeNoMinusZero(x)}px ${wholeNoMinusZero(y)}px`,
  );
  return {around, own};
}

function bothWays(shift) {
  return `${wholeNoMinusZero(shift.x)}px ${wholeNoMinusZero(shift.y)}px`;
}

export function mealMotion(meal, x, y) {
  const delay = `--d:${cssHundredths(-(meal.t + MEAL.lead))}`;
  return {
    hides: classAndStyle('h', delay),
    goes: classAndStyle(
      meal.hop ? 'j' : 'e',
      `--a:${bothWays(meal.from)};--b:${bothWays(meal.to)};` +
        `--c:${bothWays(meal.home)};` +
        (meal.hop
          ? `--m:${bothWays(meal.hop.off)};--n:${bothWays(meal.hop.down)};`
          : '') +
        delay,
    ),
    bites: classAndStyle(
      'k',
      `--s:${meal.toward < 0 ? -1 : 1};${delay}` +
        `;transform-origin:${wholeNoMinusZero(x)}px ${wholeNoMinusZero(y)}px`,
    ),
  };
}

export function eatenMotion(eaten, x, y) {
  return classAndStyle(
    'p',
    `--d:${cssHundredths(-eaten.t)};transform-origin:${wholeNoMinusZero(x)}px ${wholeNoMinusZero(y)}px`,
  );
}

export const TRAIL = [
  {ago: 0.075, opacity: 0.18},
  {ago: 0.05, opacity: 0.3},
  {ago: 0.025, opacity: 0.45},
];

const LEAST_SEEN_SHIFT = 1;

const LEAN_REACH_PER_RADIAN = 30;

function swungAgo(swing, ago) {
  return Math.sin(swing.angle - (TAU / swing.period) * ago) * swing.range;
}

function shiftAgo(motion, ago) {
  if (isSweep(motion)) {
    const back = ago / motion.period;
    return back > motion.done ? null : -back * (motion.to - motion.from);
  }
  return swungAgo(motion, ago) - motion.at;
}

function transformAttribute(dx, dy, turn, pivot) {
  const parts = [];
  if (Math.round(dx) || Math.round(dy)) {
    parts.push(`translate(${wholeNoMinusZero(dx)} ${wholeNoMinusZero(dy)})`);
  }
  const angle = Math.round((turn * 1800) / Math.PI) / 10;
  if (angle) {
    parts.push(
      `rotate(${angle} ${wholeNoMinusZero(pivot[0])} ${wholeNoMinusZero(pivot[1])})`,
    );
  }
  return parts.length ? ` transform="${parts.join(' ')}"` : '';
}

export function creaturePose(motion, x, y) {
  if (!motion || !motion.lean) {
    return '';
  }
  return transformAttribute(0, 0, motion.lean.at, [x, y]);
}

export function creatureTrail(motion, x, y, ago) {
  return trailOf(motion, ago, [x, y], true);
}

export function sceneryTrail(motion, ago) {
  return trailOf(motion, ago, motion.pivot || [0, 0], false);
}

function trailOf(motion, ago, pivot, isLeanAllInMotion) {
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
  const reach =
    Math.hypot(dx, dy) + Math.abs(turnThen - turnNow) * LEAN_REACH_PER_RADIAN;
  if (reach < LEAST_SEEN_SHIFT) {
    return null;
  }
  return transformAttribute(
    dx,
    dy,
    isLeanAllInMotion ? turnThen : turnThen - turnNow,
    pivot,
  );
}
