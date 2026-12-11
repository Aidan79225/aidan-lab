/**
 * @fileoverview The residents as plain values: each one's card, what it will
 * become raised as it is, and what can be done for it. The web page and the
 * Claude pane show the same.
 */

import * as R from '../domain/residents.js';
import * as sim from '../domain/sim.js';
import {presentForms} from './book.js';

/**
 * @param {number} part
 * @param {number} whole
 * @return {number} A percentage, 0 to 100.
 */
function percent(part, whole) {
  return Math.floor(Math.max(0, Math.min(1, part / whole)) * 100);
}

/**
 * @param {function(string, ...*): string} t
 * @param {number|string} name A default name's number, or the player's own.
 * @return {string} The name to show.
 */
export function residentName(t, name) {
  return typeof name === 'number' ? t('resName' + name) : String(name);
}

/**
 * @param {function(string, ...*): string} t
 * @param {string} form
 * @return {string} The form's name.
 */
export function formName(t, form) {
  return R.FORM_BY_ID[form] ? t('rf_' + form) : t('resUnknown');
}

/**
 * @param {function(string, ...*): string} t
 * @param {number} seconds
 * @return {string} A short wait, as a button tells it.
 */
function waitText(t, seconds) {
  return `${Math.max(1, Math.ceil(seconds))}${t('s')}`;
}

/** What the card says of the measure that decides the next form. */
function presentGauge(state, resident, t) {
  const heading = R.heading(state, resident);
  const name = id => formName(t, id);
  const none = {will: '', gauge: '', fork: '', how: ''};
  if (!heading.to) {
    return none;
  }
  if (R.isEgg(resident)) {
    return {...none, will: t('willBecomeEgg', name(heading.to))};
  }
  if (heading.isFixed) {
    return {...none, will: t('gaugeNone', name(heading.to))};
  }
  const will = t('willBecome', name(heading.to));
  const values = heading.values;
  const outcomes = heading.outcomes;
  const tie = t('gap') + t('gaugeTie');
  switch (heading.measure) {
    case 'diet':
      return {
        will,
        gauge: t('gaugeDiet', values.shell, values.fish),
        fork: t(
          'gaugeEither',
          t('diet_shell'),
          name(outcomes.shell),
          t('diet_fish'),
          name(outcomes.fish),
        ),
        how: t('howDiet') + tie,
      };
    case 'portion':
      return {
        will,
        gauge: t('gaugePortion', values.full, values.lean),
        fork: t(
          'gaugeEither',
          t('meals_full'),
          name(outcomes.full),
          t('meals_lean'),
          name(outcomes.lean),
        ),
        how: t('howPortion') + tie,
      };
    default: {
      const key = heading.measure[0].toUpperCase() + heading.measure.slice(1);
      return {
        will,
        gauge: t('gauge' + key, values, heading.mark),
        fork: t(
          'gaugeFork',
          heading.mark,
          name(outcomes.at),
          name(outcomes.below),
        ),
        how: t('how' + key),
      };
    }
  }
}

/** How it is doing, in a few words. */
function presentStatus(state, resident, t) {
  if (!R.isKnown(resident)) {
    return t('resUnknown');
  }
  if (R.isEgg(resident)) {
    return R.isReady(resident)
      ? t('resStatusHatch')
      : t('resStatusEgg', percent(resident.growth, R.need(resident)));
  }
  if (R.isFinal(resident)) {
    return t('resStatusFinal');
  }
  if (R.isReady(resident)) {
    return t('resStatusReady');
  }
  const food = R.mealFor(state, resident);
  if (food === null) {
    return t('resStatusAsleep');
  }
  return R.isMakingDo(state, resident)
    ? t('resStatusMakingDo', t(food), t('diet_' + resident.diet))
    : t('resStatusEating', t(food));
}

/** One resident's card. */
function presentResident(state, resident, t) {
  const isKnown = R.isKnown(resident);
  const stage = R.stageOf(resident.form);
  const isEgg = R.isEgg(resident);
  const isFinal = R.isFinal(resident);
  const isReady = R.isReady(resident);
  const name = residentName(t, resident.name);
  const eats = isKnown && !isEgg && !isFinal;
  const diet = resident.diet;
  const otherDiet = R.DIETS.find(kind => kind !== diet);
  const portion = resident.portion;
  const otherPortion = R.PORTIONS.find(kind => kind !== portion);
  const petWait = isKnown ? R.petWait(state, resident) : 0;
  const feedWait = isKnown ? R.feedWait(state, resident) : 0;
  const canEat = isKnown && R.mealFor(state, resident) !== null;
  const need = isKnown ? R.need(resident) : 0;
  const growth = Math.floor(resident.growth || 0);
  const gauge = isKnown
    ? presentGauge(state, resident, t)
    : {will: '', gauge: '', fork: '', how: ''};
  return {
    uid: resident.uid,
    form: resident.form,
    stage,
    isKnown,
    isEgg,
    isFinal,
    isReady,
    isAsleep: R.isAsleep(state, resident),
    swim: isKnown && R.FORM_BY_ID[resident.form].swim,
    name,
    nameValue: resident.name,
    nextName:
      typeof resident.name === 'number' ? (resident.name + 1) % R.NAMES : 0,
    formName: formName(t, resident.form),
    stageName: isKnown ? t('stage_' + R.STAGES[stage]) : '',
    stageLine: isKnown
      ? t(
          'resStageLine',
          t('stage_' + R.STAGES[stage]),
          formName(t, resident.form),
          stage + 1,
        )
      : t('resUnknown'),
    status: presentStatus(state, resident, t),
    growth:
      isFinal || !isKnown
        ? {text: '', progress: 100}
        : {text: t('resGrowth', growth, need), progress: percent(growth, need)},
    ...gauge,
    diet: {
      value: diet,
      text: t('resDiet', t('diet_' + diet)),
      next: otherDiet,
      nextText: t('resDiet', t('diet_' + otherDiet)),
      canEat,
    },
    portion: {
      value: portion,
      text: t('portion_' + portion),
      next: otherPortion,
      nextText: t('portion_' + otherPortion),
    },
    pet: {
      can: isKnown && R.canPet(state, resident),
      text: petWait > 0 ? t('resPetWait', waitText(t, petWait)) : t('resPet'),
    },
    feed: {
      can: R.canFeed(state, resident),
      text: !canEat
        ? t('resFeedNone')
        : feedWait > 0
          ? t('resFeedWait', waitText(t, feedWait))
          : t('resFeed'),
      isShown: eats,
    },
    molt: {can: isReady, text: t(isEgg ? 'resHatch' : 'resMolt')},
    canRelease: isFinal,
    releaseAsk: t('resReleaseAsk', name),
    releaseYes: t('resReleaseYes'),
    releaseNo: t('resReleaseNo'),
    note: isKnown ? t('rd_' + resident.form) : t('resUnknown'),
    route: (Array.isArray(resident.route) ? resident.route : [resident.form])
      .map(form => formName(t, form))
      .join(' → '),
  };
}

/**
 * @param {!Session} session
 * @param {function(string, ...*): string} t A translator.
 * @return {!Object<string, *>} The residents' page.
 */
export function presentNest(session, t) {
  const state = session.state;
  const res = state.res || R.newResidents();
  const list = Array.isArray(res.list) ? res.list : [];
  const slots = R.slots(state);
  const opensAt = R.SLOT_AT[slots - 1];
  const hatched = list.some(r => R.isKnown(r) && !R.isEgg(r));
  const isStirred = R.isStirred(state);
  return {
    isShown: list.length > 0,
    slots: t('resSlots', list.length, slots),
    slotNext:
      opensAt === undefined
        ? ''
        : t('resSlotNext', t('stage_' + R.STAGES[opensAt])),
    gift: hatched
      ? t('resGift', Math.round((R.giftMult(state) - 1) * 100))
      : '',
    isStirred,
    stirred: isStirred ? t('resStirred') : '',
    auto: {isOn: !!res.auto, text: t(res.auto ? 'resAutoOn' : 'resAutoOff')},
    formsSeen: presentForms(state, t).head,
    residents: list.map(resident => presentResident(state, resident, t)),
  };
}

/**
 * @param {function(string, ...*): string} t
 * @param {!Object<string, *>} resident
 * @return {string} That it is ready: to hatch, for an egg, or to molt.
 */
export function readyNews(t, resident) {
  const name = residentName(t, resident.name);
  return t(R.isEgg(resident) ? 'toastHatchReady' : 'toastReady', name);
}

/**
 * @param {function(string, ...*): string} t
 * @param {!Object<string, *>} resident As it is after the molt.
 * @param {string} from The form it molted out of.
 * @param {string} to The form it became.
 * @return {string} That it hatched, or what it became and what decided it.
 */
export function moltNews(t, resident, from, to) {
  const name = residentName(t, resident.name);
  return R.stageOf(from) === 0
    ? t('toastHatch', name)
    : t('toastMolt', name, formName(t, to), t(`why_${from}_${to}`));
}

/**
 * @param {function(string, ...*): string} t
 * @param {!Object<string, *>} resident
 * @param {string} id The creature it was fed.
 * @return {string} That it ate one from the hand.
 */
export function fedNews(t, resident, id) {
  return t('toastFed', residentName(t, resident.name), t(id));
}

/**
 * @param {function(string, ...*): string} t
 * @param {!Object<string, *>} resident
 * @return {string} That it fell asleep, and for want of what.
 */
export function asleepNews(t, resident) {
  const name = residentName(t, resident.name);
  return t('toastAsleep', name);
}

/**
 * The first resident with something for the player to do: one ready to hatch
 * or molt, as a line for the next step.
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t
 * @return {string} The line; '' when none is ready.
 */
export function readyStep(state, t) {
  const list = (state.res && state.res.list) || [];
  const ready = list.find(resident => R.isReady(resident));
  if (!ready) {
    return '';
  }
  const name = residentName(t, ready.name);
  return R.isEgg(ready)
    ? t('nextHatch', name)
    : t('nextMolt', name, formName(t, R.heading(state, ready).to));
}

/**
 * @param {!Object<string, *>} state
 * @return {?Object<string, *>} The first resident asleep for want of food.
 */
function firstAsleep(state) {
  const list = (state.res && state.res.list) || [];
  return list.find(resident => R.isAsleep(state, resident)) || null;
}

/**
 * Food is to be had when the nutrients in hand pay for one, or the shores
 * will have gathered the rest within this many seconds. A kind that is weeks
 * away is nothing to send anybody for.
 */
const FOOD_WITHIN = 300;

/**
 * @param {!Object<string, *>} state
 * @param {string} id A kind of creature.
 * @return {boolean} Whether one can be bought on this shore now or soon.
 */
function isToBeHad(state, id) {
  const short = sim.price(state, id) - state.n;
  return (
    sim.unlocked(state, id) && sim.secondsToGather(state, short) <= FOOD_WITHIN
  );
}

/**
 * @param {!Object<string, *>} state
 * @param {string} diet
 * @return {string|undefined} The cheapest of that kind to be had on this
 *     shore now.
 */
function cheapestOf(state, diet) {
  return R.FOOD[diet]
    .filter(id => isToBeHad(state, id))
    .sort((a, b) => sim.price(state, a) - sim.price(state, b))[0];
}

/**
 * @param {!Object<string, *>} state
 * @param {!Object<string, *>} resident One asleep.
 * @return {string|undefined} What to buy more of to wake it: the cheapest
 *     to be had here of what it is set to eat, or failing that of the other
 *     food, which it makes do with.
 */
function wakingFood(state, resident) {
  const other = R.DIETS.find(kind => kind !== resident.diet);
  return cheapestOf(state, resident.diet) ?? cheapestOf(state, other);
}

/**
 * The first resident asleep for want of food, and what would wake it: more
 * of the cheapest kind it eats that is to be had on this shore, until the
 * pool has some to spare.
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t
 * @return {string} The line; '' when none is asleep, or when nothing it
 *     eats can be had here yet or for a good while, which `asleepWaitStep`
 *     tells once there is nothing better to do.
 */
export function asleepStep(state, t) {
  const asleep = firstAsleep(state);
  const cheapest = asleep && wakingFood(state, asleep);
  if (!cheapest) {
    return '';
  }
  return t('nextAsleepBuy', residentName(t, asleep.name), t(cheapest), R.SPARE);
}

/**
 * @param {!Object<string, *>} state
 * @param {function(string, ...*): string} t
 * @return {string} That a resident sleeps until its food can be had here:
 *     said only when there is nothing better to do; '' otherwise.
 */
export function asleepWaitStep(state, t) {
  const asleep = firstAsleep(state);
  return asleep && !wakingFood(state, asleep)
    ? t('nextAsleepWait', residentName(t, asleep.name))
    : '';
}
