import * as R from '../domain/residents.js';

export const MEAL = {
  lead: 1.8,
  hold: 0.6,
  back: 1.4,
  regrowAt: 2.2,
  regrow: 0.8,
  crumbs: 1.6,
};

export const LAST_SEEN_AFTER_BITE_S = MEAL.regrowAt + MEAL.regrow;

export const MOUTH = 20;

export const TURN_HOME_S = 0.15;
export const NARROWEST = 0.18;

export const HOP = 0.45;

export const REGULARS = 2;
const WALKER_HEIGHT_WEIGHT = 3;
const CLEAR_MOUTHS = 2;

export const CHOMP = 0.16;
export const CHOMPS = 2;

export const CRUMBS = 5;
export const CRUMB = {
  size: 5.4,
  least: 0.5,
  out: 26,
  up: 24,
  above: 6,
  flat: 0.6,
  turn: 0.5,
  near: 0.6,
  apart: 0.37,
};

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(from, to, value) {
  const share = clamp01((value - from) / (to - from));
  return share * share * (3 - 2 * share);
}

export function reachAt(secondsFromBite) {
  if (secondsFromBite <= -MEAL.lead) {
    return 0;
  }
  if (secondsFromBite < 0) {
    const share = 1 + secondsFromBite / MEAL.lead;
    return share * share * (2 * share - 1);
  }
  return 1 - smoothstep(MEAL.hold, MEAL.hold + MEAL.back, secondsFromBite);
}

export function riseAt(secondsFromBite, isWalker) {
  if (!isWalker) {
    return reachAt(secondsFromBite);
  }
  return Math.max(0, 1 - (secondsFromBite * secondsFromBite) / (HOP * HOP));
}

export function chompAt(secondsFromBite) {
  if (secondsFromBite <= 0 || secondsFromBite >= MEAL.hold) {
    return 1;
  }
  return (
    1 + CHOMP * Math.sin((secondsFromBite / MEAL.hold) * CHOMPS * 2 * Math.PI)
  );
}

export function preyAt(secondsFromBite) {
  return secondsFromBite < 0
    ? 1
    : smoothstep(MEAL.regrowAt, LAST_SEEN_AFTER_BITE_S, secondsFromBite);
}

export function facingAt(secondsFromBite, toward) {
  if (secondsFromBite >= MEAL.hold + MEAL.back) {
    return null;
  }
  const turned = 1 - 2 * clamp01((secondsFromBite - MEAL.hold) / TURN_HOME_S);
  const wide = Math.max(NARROWEST, Math.abs(turned));
  return toward * (turned < 0 ? -wide : wide);
}

export function crumbAt(one, secondsFromBite) {
  if (secondsFromBite < 0 || secondsFromBite >= MEAL.crumbs) {
    return null;
  }
  const out = secondsFromBite / MEAL.crumbs;
  const way = (one * 2 * Math.PI) / CRUMBS + CRUMB.turn;
  const far =
    CRUMB.out *
    Math.sqrt(out) *
    (CRUMB.near + (1 - CRUMB.near) * ((one * CRUMB.apart) % 1));
  return {
    x: Math.cos(way) * far,
    y: Math.sin(way) * far * CRUMB.flat - CRUMB.up * out - CRUMB.above,
    size: CRUMB.size * (1 - out) + CRUMB.least,
  };
}

function ownMealsInThisForm(resident) {
  const gauge = resident.gauge || {};
  return (gauge.full || 0) + (gauge.lean || 0);
}

const SAME_MOMENT_S = 1e-3;

function preyWhenItFallsDue(state, resident) {
  const due = R.mealsAhead(state, resident.mealIn + SAME_MOMENT_S);
  const meal = due.find(one => one.uid === resident.uid);
  return meal ? meal.id : R.mealFor(state, resident);
}

function comingBite(state, resident, secondsAhead, toldWithin) {
  if (!R.eats(resident) || R.isReady(resident) || R.isAsleep(state, resident)) {
    return null;
  }
  const until = resident.mealIn - secondsAhead;
  if (until >= toldWithin) {
    return null;
  }
  return {
    uid: resident.uid,
    id: preyWhenItFallsDue(state, resident),
    t: -until,
    nth: ownMealsInThisForm(resident),
    isByHand: false,
  };
}

function lastBite(state, resident, secondsAhead) {
  const ate = resident.ate;
  if (!ate) {
    return null;
  }
  const since = R.residentsClock(state) + secondsAhead - ate.at;
  if (since < 0 || since >= LAST_SEEN_AFTER_BITE_S) {
    return null;
  }
  return {
    uid: resident.uid,
    id: ate.id,
    t: since,
    nth: ownMealsInThisForm(resident) - 1,
    isByHand: !!ate.isByHand,
  };
}

export function mealOf(
  state,
  resident,
  secondsAhead = 0,
  toldWithin = MEAL.lead,
) {
  if (!R.isKnown(resident) || R.isEgg(resident)) {
    return null;
  }
  const coming = comingBite(state, resident, secondsAhead, toldWithin);
  if (coming !== null && -coming.t < MEAL.lead) {
    return coming;
  }
  return lastBite(state, resident, secondsAhead) ?? coming;
}

export function mealsNow(state, secondsAhead = 0, toldWithin = MEAL.lead) {
  const list = R.residentsListOf(state);
  return list
    .map(resident => mealOf(state, resident, secondsAhead, toldWithin))
    .filter(Boolean);
}

const BEAT_TOLERANCE_S = 0.01;
const LEAST_BEAT_S = 1;

export function mealPlan(state, secondsAhead, secondsSpan) {
  const coming = R.mealsAhead(state, secondsAhead + secondsSpan);
  const plan = [];
  for (const resident of R.residentsListOf(state)) {
    if (!R.isKnown(resident) || R.isEgg(resident)) {
      continue;
    }
    const every = R.eats(resident) ? R.mealSeconds(resident) : 0;
    const bites = coming
      .filter(meal => meal.uid === resident.uid)
      .map(meal => ({id: meal.id, at: meal.in - secondsAhead}));
    const past = lastBite(state, resident, secondsAhead);
    const isPastTold = past !== null && !past.isByHand;
    if (isPastTold) {
      bites.unshift({id: past.id, at: -past.t});
    }
    if (bites.length === 0) {
      continue;
    }
    let meals = 1;
    while (
      meals < bites.length &&
      Math.abs(bites[meals].at - bites[meals - 1].at - every) < BEAT_TOLERANCE_S
    ) {
      meals++;
    }
    plan.push({
      uid: resident.uid,
      ids: bites.slice(0, meals).map(bite => bite.id),
      first: bites[0].at,
      nth: ownMealsInThisForm(resident) - (isPastTold ? 1 : 0),
      every: Math.max(LEAST_BEAT_S, every),
      meals,
    });
  }
  return plan;
}

function narrowWhileAnyoneIsLeft(left, keeps) {
  const fewer = left.filter(keeps);
  return fewer.length > 0 ? fewer : left;
}

export function regularsOf(casts, uid, id, how = {}) {
  const {place = 0, places = 1, isWalker = false} = how;
  const heightWeight = isWalker ? WALKER_HEIGHT_WEIGHT : 1;
  const distanceAsItCounts = (one, eater) =>
    Math.hypot(one.x - eater.x, (one.y - eater.y) * heightWeight);
  const seen = casts.filter(cast => cast.residents[uid]);
  if (seen.length === 0) {
    return [];
  }
  const placeIn = (cast, one) =>
    cast.creatures.find(other => other.id === id && other.seed === one.seed) ||
    one;
  const inSeedOrder = seen[0].creatures
    .filter(one => one.id === id)
    .sort((a, b) => a.seed - b.seed)
    .map((one, rank) => ({
      id,
      seed: one.seed,
      rank,
      isFirst: !!one.isFirst,
      far:
        seen.reduce(
          (sum, cast) =>
            sum + distanceAsItCounts(placeIn(cast, one), cast.residents[uid]),
          0,
        ) / seen.length,
    }));
  const notTheKindsFirst = one => !one.isFirst;
  const dealtToItsPlace = one => one.rank % places === place;
  const farEnoughToGoFor = one =>
    one.far >= CLEAR_MOUTHS * MOUTH * seen[0].residents[uid].scale;
  const narrowed = [notTheKindsFirst, dealtToItsPlace, farEnoughToGoFor].reduce(
    narrowWhileAnyoneIsLeft,
    inSeedOrder,
  );
  return narrowed
    .sort((a, b) => a.far - b.far || a.rank - b.rank)
    .slice(0, REGULARS)
    .map(one => ({id: one.id, seed: one.seed}));
}

export function preyOf(regulars, nth) {
  if (regulars.length === 0) {
    return null;
  }
  const turn = ((nth % regulars.length) + regulars.length) % regulars.length;
  return regulars[turn];
}
