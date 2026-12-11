/**
 * @fileoverview A resident's meal, as every surface shows it: the resident
 * goes for one creature of the kind it eats, bites, and goes home; the
 * creature is gone at the bite, a puff of bubbles goes up, and a little
 * later another of its kind comes out where it was (a kind is eaten only
 * while the pool holds more of it than a picture shows). Everything here
 * is told in seconds about the bite, so a surface that paints each moment
 * (the web page, the classic backdrop, a cover) and one that is handed the
 * meals to come and plays them by itself (the pane's picture, the stage's
 * shader) show the same meal.
 */

import * as R from '../domain/residents.js';

/**
 * A meal's times, in seconds about the bite: how long before it the
 * resident sets off, how long it stays at its prey, biting, and how long it
 * takes home; when after the bite another of the prey's kind comes out
 * where the eaten one was, and how long it takes to; how long the crumbs
 * last.
 */
export const MEAL = {
  lead: 1.8,
  hold: 0.6,
  back: 1.4,
  regrowAt: 2.2,
  regrow: 0.8,
  crumbs: 1.6,
};

/** How long after the bite the last of a meal is seen. */
export const TAIL = MEAL.regrowAt + MEAL.regrow;

/**
 * How far short of its prey's place a resident's own stops, for each unit
 * of its size: its mouth is at its front.
 */
export const MOUTH = 20;

/**
 * How long it takes to turn for home once it has bitten, in seconds, and
 * the narrowest it is drawn meanwhile: it turns through the narrow, as the
 * pool's creatures turn, and does not flip.
 */
export const TURN = 0.15;
export const NARROWEST = 0.18;

/**
 * A walker keeps to the floor, and hops for a creature above it: how long
 * before the bite it leaves the floor, and after it is down again. It
 * bites at the top, and chews where it lands.
 */
export const HOP = 0.45;

/**
 * Whom a resident goes for. It keeps to a few creatures of each kind, its
 * regulars, and takes them in turn, so that a meal is the same meal in
 * every picture, whenever it is painted: how many they are; how much
 * further off a creature above or below a walker counts than one beside
 * it, since a walker keeps to the floor and the rocks; and how far off, in
 * mouths, a creature is to be at the least while another is, so that there
 * is a way to go and be seen going.
 */
export const REGULARS = 2;
const WALKER_STEEP = 3;
const CLEAR = 2;

/** How much longer and shorter a bite makes it, and how many bites. */
export const CHOMP = 0.16;
export const CHOMPS = 2;

/**
 * The crumbs: how many, how large each begins, how far out and up they
 * go, how far above the prey's place they start, and how much flatter than
 * wide their ring is.
 */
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

/**
 * @param {number} value
 * @return {number} The value held between 0 and 1.
 */
function held(value) {
  return Math.min(1, Math.max(0, value));
}

/**
 * @param {number} from
 * @param {number} to
 * @param {number} value
 * @return {number} 0 up to `from`, 1 from `to`, and smoothly between.
 */
function smooth(from, to, value) {
  const share = held((value - from) / (to - from));
  return share * share * (3 - 2 * share);
}

/**
 * @param {number} t Seconds from the bite (before it, less than 0).
 * @return {number} How far from its own place to its prey the resident is,
 *     0 to 1: it draws back a little first, then goes faster and faster,
 *     stays for the bite, and goes home.
 */
export function reachAt(t) {
  if (t <= -MEAL.lead) {
    return 0;
  }
  if (t < 0) {
    const share = 1 + t / MEAL.lead;
    return share * share * (2 * share - 1);
  }
  return 1 - smooth(MEAL.hold, MEAL.hold + MEAL.back, t);
}

/**
 * @param {number} t Seconds from the bite.
 * @param {boolean} isWalker Whether the resident walks.
 * @return {number} How far from its own height to its prey's the resident
 *     is, 0 to 1: a swimmer as far as it is across (`reachAt`); a walker
 *     crosses on the floor and hops, up to its prey at the bite and down
 *     again by its own weight.
 */
export function riseAt(t, isWalker) {
  if (!isWalker) {
    return reachAt(t);
  }
  return Math.max(0, 1 - (t * t) / (HOP * HOP));
}

/**
 * @param {number} t Seconds from the bite.
 * @return {number} How much longer than tall the resident is drawn: 1 but
 *     while it bites.
 */
export function chompAt(t) {
  if (t <= 0 || t >= MEAL.hold) {
    return 1;
  }
  return 1 + CHOMP * Math.sin((t / MEAL.hold) * CHOMPS * 2 * Math.PI);
}

/**
 * @param {number} t Seconds from the bite.
 * @return {number} How large the prey is drawn, of its own size: whole
 *     until the bite, gone from it, and grown again a little later.
 */
export function preyAt(t) {
  return t < 0 ? 1 : smooth(MEAL.regrowAt, TAIL, t);
}

/**
 * @param {number} t Seconds from the bite.
 * @param {number} toward Which way its prey lies of it: -1 left, 1 right.
 * @return {?number} Which way the resident faces, and how wide it is
 *     drawn: its prey until it has bitten, then round through the narrow,
 *     and home; null once it is home and faces as it will.
 */
export function facingAt(t, toward) {
  if (t >= MEAL.hold + MEAL.back) {
    return null;
  }
  const turned = 1 - 2 * held((t - MEAL.hold) / TURN);
  const wide = Math.max(NARROWEST, Math.abs(turned));
  return toward * (turned < 0 ? -wide : wide);
}

/**
 * @param {number} one Which crumb, from 0.
 * @param {number} t Seconds from the bite.
 * @return {?{x: number, y: number, size: number}} Where the crumb is, from
 *     the bitten creature's place, and how large; null before the bite and
 *     once it is gone.
 */
export function crumbAt(one, t) {
  if (t < 0 || t >= MEAL.crumbs) {
    return null;
  }
  const out = t / MEAL.crumbs;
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

/**
 * @param {!Object<string, *>} resident
 * @return {number} How many meals of its own it has had in this form: the
 *     next is that one, counted from 0. A feeding by hand is none of them.
 */
function mealsHad(resident) {
  const gauge = resident.gauge || {};
  return (gauge.full || 0) + (gauge.lean || 0);
}

/** A moment, in seconds: what falls due within it of a time falls due then. */
const SOON = 1e-3;

/**
 * The meal one resident is at, or will next be at.
 * @param {!Object<string, *>} state The pool.
 * @param {!Object<string, *>} resident One of its residents.
 * @param {number=} ahead How many seconds on from the pool's own moment the
 *     meal is asked for: a picture is painted for a moment a little after
 *     the last the pool's time passed to.
 * @param {number=} within How long before its bite a meal to come is told
 *     of: as it sets off, unless said. One told of sooner gives way to the
 *     last of a bite just past, until the resident sets off again.
 * @return {?{uid: string, id: string, t: number, nth: number,
 *     isByHand: boolean}} What it eats, how many seconds it is from the bite
 *     (before it, less than 0) and which of its meals in this form it is,
 *     from 0; by hand, there is no going for it. Null with no meal on.
 */
export function mealOf(state, resident, ahead = 0, within = MEAL.lead) {
  if (!R.isKnown(resident) || R.isEgg(resident)) {
    return null;
  }
  const uid = resident.uid;
  const had = mealsHad(resident);
  let next = null;
  if (
    R.eats(resident) &&
    !R.isReady(resident) &&
    !R.isAsleep(state, resident)
  ) {
    // a bite the pool's own time has not yet passed to counts from where it
    // falls due
    const until = resident.mealIn - ahead;
    if (until < within) {
      // what the pool has most of when its turn comes: another's meal
      // before it may leave it something else
      const due = R.mealsAhead(state, resident.mealIn + SOON);
      const meal = due.find(one => one.uid === uid);
      const id = meal ? meal.id : R.mealFor(state, resident);
      next = {uid, id, t: -until, nth: had, isByHand: false};
    }
  }
  if (next !== null && -next.t < MEAL.lead) {
    return next;
  }
  const ate = resident.ate;
  if (ate) {
    const since = R.clock(state) + ahead - ate.at;
    if (since >= 0 && since < TAIL) {
      const isByHand = !!ate.isByHand;
      return {uid, id: ate.id, t: since, nth: had - 1, isByHand};
    }
  }
  return next;
}

/**
 * @param {!Object<string, *>} state The pool.
 * @param {number=} ahead As `mealOf` takes it.
 * @param {number=} within As `mealOf` takes it.
 * @return {!Array<!Object>} Every meal that is on (`mealOf`), in the
 *     residents' order.
 */
export function mealsNow(state, ahead = 0, within = MEAL.lead) {
  const list = (state.res && state.res.list) || [];
  return list
    .map(resident => mealOf(state, resident, ahead, within))
    .filter(Boolean);
}

/** How far apart two bites may be from the beat and still keep it. */
const ON_THE_BEAT = 0.01;

/**
 * The meals to come, for a picture that stands a while and is to play them
 * by itself: for each resident that eats, its bites as a beat.
 * @param {!Object<string, *>} state The pool.
 * @param {number} ahead How many seconds on from the pool's own moment the
 *     picture's is.
 * @param {number} span How many seconds from its moment the picture may
 *     stand.
 * @return {!Array<{uid: string, ids: !Array<string>, first: number,
 *     nth: number, every: number, meals: number}>} For each, what its bites
 *     take, bite by bite; the first bite, in seconds after the picture's
 *     moment (a bite just past, whose last is still to be seen, is before
 *     it), and which of its meals in this form that is, from 0; the seconds
 *     from bite to bite; and how many bites keep that beat.
 */
export function mealPlan(state, ahead, span) {
  const coming = R.mealsAhead(state, ahead + span);
  const plan = [];
  for (const resident of (state.res && state.res.list) || []) {
    if (!R.isKnown(resident) || R.isEgg(resident)) {
      continue;
    }
    const every = R.eats(resident) ? R.mealSeconds(resident) : 0;
    const bites = coming
      .filter(meal => meal.uid === resident.uid)
      .map(meal => ({id: meal.id, at: meal.in - ahead}));
    const past = mealOf(state, resident, ahead, -Infinity);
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
      Math.abs(bites[meals].at - bites[meals - 1].at - every) < ON_THE_BEAT
    ) {
      meals++;
    }
    plan.push({
      uid: resident.uid,
      ids: bites.slice(0, meals).map(bite => bite.id),
      first: bites[0].at,
      nth: mealsHad(resident) - (isPastTold ? 1 : 0),
      every: Math.max(1, every),
      meals,
    });
  }
  return plan;
}

/**
 * A resident's regulars of one kind: the creatures it goes for, nearest
 * first. They are found from where everyone is at a few moments that no
 * picture's own moment has a part in, so that every picture of a pool
 * names the same ones.
 * @param {!Array<{creatures: !Array<{id: string, seed: number, x: number,
 *     y: number, isFirst: (boolean|undefined)}>, residents: !Object<string,
 *     {x: number, y: number, scale: number}>}>} casts Where every creature
 *     and resident is, at each of those moments: a creature is told from
 *     the others of its kind by its seed, and a kind's first is marked.
 * @param {string} uid The resident.
 * @param {string} id The kind it eats.
 * @param {{place: number, places: number, isWalker: boolean}=} how Which
 *     of the pool's places the resident has, from 0, and of how many: the
 *     creatures of a kind are dealt round the places, so that no two
 *     residents go for one. And whether it walks.
 * @return {!Array<{id: string, seed: number}>} Up to `REGULARS` of the
 *     kind: of those dealt to its place, the nearest on the whole that are
 *     not too near to be gone for; not the kind's first, which a want's
 *     bubble rides, while there is another. None where none is shown.
 */
export function regularsOf(casts, uid, id, how = {}) {
  const {place = 0, places = 1, isWalker = false} = how;
  const steep = isWalker ? WALKER_STEEP : 1;
  const far = (one, eater) =>
    Math.hypot(one.x - eater.x, (one.y - eater.y) * steep);
  const seen = casts.filter(cast => cast.residents[uid]);
  if (seen.length === 0) {
    return [];
  }
  const placeIn = (cast, one) =>
    cast.creatures.find(other => other.id === id && other.seed === one.seed) ||
    one;
  // in the order of their seeds, which no moment changes
  const shown = seen[0].creatures
    .filter(one => one.id === id)
    .sort((a, b) => a.seed - b.seed)
    .map((one, rank) => ({
      id,
      seed: one.seed,
      rank,
      isFirst: !!one.isFirst,
      far:
        seen.reduce(
          (sum, cast) => sum + far(placeIn(cast, one), cast.residents[uid]),
          0,
        ) / seen.length,
    }));
  // each narrowing is kept only while it leaves someone to go for
  const narrowed = [
    one => !one.isFirst,
    one => one.rank % places === place,
    one => one.far >= CLEAR * MOUTH * seen[0].residents[uid].scale,
  ].reduce((left, keeps) => {
    const fewer = left.filter(keeps);
    return fewer.length > 0 ? fewer : left;
  }, shown);
  return narrowed
    .sort((a, b) => a.far - b.far || a.rank - b.rank)
    .slice(0, REGULARS)
    .map(one => ({id: one.id, seed: one.seed}));
}

/**
 * @param {!Array<{id: string, seed: number}>} regulars A resident's
 *     regulars of the kind it eats (`regularsOf`).
 * @param {number} nth Which of its meals in this form the bite is, from 0.
 * @return {?{id: string, seed: number}} The one that bite takes: each in
 *     turn. Null where it has none.
 */
export function preyOf(regulars, nth) {
  if (regulars.length === 0) {
    return null;
  }
  const turn = ((nth % regulars.length) + regulars.length) % regulars.length;
  return regulars[turn];
}
