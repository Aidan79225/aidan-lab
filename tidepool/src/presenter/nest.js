import * as R from '../domain/residents.js';
import * as sim from '../domain/sim.js';
import {presentForms} from './book.js';
import {wholePercent} from './whole_percent.js';

const NOTHING_AHEAD = {will: '', gauge: '', fork: '', how: ''};

export function residentName(t, name) {
  return typeof name === 'number' ? t('resName' + name) : String(name);
}

export function formName(t, form) {
  return R.FORM_BY_ID[form] ? t('rf_' + form) : t('resUnknown');
}

function secondsText(t, seconds) {
  return `${Math.max(1, Math.ceil(seconds))}${t('s')}`;
}

function capitalized(word) {
  return word[0].toUpperCase() + word.slice(1);
}

function gaugeKeyOf(measure) {
  return 'gauge' + capitalized(measure);
}

function howKeyOf(measure) {
  return 'how' + capitalized(measure);
}

function presentGauge(state, resident, t) {
  const heading = R.heading(state, resident);
  const name = id => formName(t, id);
  if (!heading.to) {
    return {...NOTHING_AHEAD};
  }
  if (R.isEgg(resident)) {
    return {...NOTHING_AHEAD, will: t('willBecomeEgg', name(heading.to))};
  }
  if (heading.isFixed) {
    return {...NOTHING_AHEAD, will: t('gaugeNone', name(heading.to))};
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
      return {
        will,
        gauge: t(gaugeKeyOf(heading.measure), values, heading.mark),
        fork: t(
          'gaugeFork',
          heading.mark,
          name(outcomes.at),
          name(outcomes.below),
        ),
        how: t(howKeyOf(heading.measure)),
      };
    }
  }
}

function presentStatus(state, resident, t) {
  if (!R.isKnown(resident)) {
    return t('resUnknown');
  }
  if (R.isEgg(resident)) {
    return R.isReady(resident)
      ? t('resStatusHatch')
      : t(
          'resStatusEgg',
          wholePercent(resident.growth, R.growthNeeded(resident)),
        );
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
  const need = isKnown ? R.growthNeeded(resident) : 0;
  const growth = Math.floor(resident.growth || 0);
  const gauge = isKnown ? presentGauge(state, resident, t) : {...NOTHING_AHEAD};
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
      typeof resident.name === 'number'
        ? (resident.name + 1) % R.DEFAULT_NAME_COUNT
        : 0,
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
        : {
            text: t('resGrowth', growth, need),
            progress: wholePercent(growth, need),
          },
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
      text:
        petWait > 0 ? t('resPetWait', secondsText(t, petWait)) : t('resPet'),
    },
    feed: {
      can: R.canFeed(state, resident),
      text: !canEat
        ? t('resFeedNone')
        : feedWait > 0
          ? t('resFeedWait', secondsText(t, feedWait))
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

export function presentNest(session, t) {
  const state = session.state;
  const res = state.res || R.newResidents();
  const list = Array.isArray(res.list) ? res.list : [];
  const slots = R.slots(state);
  const opensAt = R.SLOT_OPENS_AT_STAGE[slots - 1];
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

export function readyNews(t, resident) {
  const name = residentName(t, resident.name);
  return t(R.isEgg(resident) ? 'toastHatchReady' : 'toastReady', name);
}

export function moltNews(t, resident, from, to) {
  const name = residentName(t, resident.name);
  const wasHatching = R.stageOf(from) === 0;
  return wasHatching
    ? t('toastHatch', name)
    : t('toastMolt', name, formName(t, to), t(`why_${from}_${to}`));
}

export function fedNews(t, resident, id) {
  return t('toastFed', residentName(t, resident.name), t(id));
}

export function asleepNews(t, resident) {
  const name = residentName(t, resident.name);
  return t('toastAsleep', name);
}

export function readyStep(state, t) {
  const list = R.residentsListOf(state);
  const ready = list.find(resident => R.isReady(resident));
  if (!ready) {
    return '';
  }
  const name = residentName(t, ready.name);
  return R.isEgg(ready)
    ? t('nextHatch', name)
    : t('nextMolt', name, formName(t, R.heading(state, ready).to));
}

function firstAsleep(state) {
  const list = R.residentsListOf(state);
  return list.find(resident => R.isAsleep(state, resident)) || null;
}

const FOOD_TO_BE_HAD_WITHIN_S = 300;

function isBuyableNowOrSoon(state, id) {
  const short = sim.price(state, id) - state.n;
  return (
    sim.unlocked(state, id) &&
    sim.secondsToGather(state, short) <= FOOD_TO_BE_HAD_WITHIN_S
  );
}

function cheapestBuyableFood(state, diet) {
  return R.FOOD[diet]
    .filter(id => isBuyableNowOrSoon(state, id))
    .sort((a, b) => sim.price(state, a) - sim.price(state, b))[0];
}

function wakingFood(state, resident) {
  const other = R.DIETS.find(kind => kind !== resident.diet);
  return (
    cheapestBuyableFood(state, resident.diet) ??
    cheapestBuyableFood(state, other)
  );
}

export function asleepStep(state, t) {
  const asleep = firstAsleep(state);
  const cheapest = asleep && wakingFood(state, asleep);
  if (!cheapest) {
    return '';
  }
  return t('nextAsleepBuy', residentName(t, asleep.name), t(cheapest), R.SPARE);
}

export function asleepWaitStep(state, t) {
  const asleep = firstAsleep(state);
  return asleep && !wakingFood(state, asleep)
    ? t('nextAsleepWait', residentName(t, asleep.name))
    : '';
}
