import * as sim from '../domain/sim.js';
import {presentNest} from './nest.js';
import {isFirstSpringDue, presentNextStep} from './next_step.js';
import {wholePercent} from './whole_percent.js';

const COUNTS_AS_FED = 0.999;
const DRAG_HINT_FROM_CREATURES = 3;
const HINT_TURN_MS = 20000;

function isDragHintsTurn(state, creatures) {
  return (
    creatures > DRAG_HINT_FROM_CREATURES &&
    Math.floor(state.wall / HINT_TURN_MS) % 2
  );
}

function firstKindOfShore(state) {
  return sim.speciesOf(state)[0];
}

function compoundCarePercent(tendings) {
  return Math.round((Math.pow(1 + sim.CARE_STEP, tendings) - 1) * 100);
}

function presentHarmony(state, rates, t) {
  const isFedAll = rates.harmony >= COUNTS_AS_FED;
  const isBloom = state.bloom >= 1;
  const bloom = Math.floor(state.bloom * 100);
  let text = '';
  if (rates.kinds >= 2) {
    text = isBloom
      ? t('bloomOn')
      : isFedAll
        ? t('blooming', bloom)
        : t('harmony', Math.round(rates.harmony * 100));
  }
  const tone = isBloom ? 'bloom' : isFedAll ? 'good' : 'warn';
  return {text, tone, progress: bloom};
}

export function tideSpanText(t, seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) {
    return t('spanShort');
  }
  return minutes < 60
    ? t('spanMinutes', minutes)
    : t('spanHours', Math.floor(minutes / 60), minutes % 60);
}

function presentCycle(state, rates, t) {
  const phase = sim.phase(state);
  const left = tideSpanText(t, phase.secondsLeft);
  const isReef = sim.habOf(state) === 'reef';
  const text = phase.isGood
    ? t(isReef ? 'reefHigh' : 'high', left, rates.tideMult)
    : t(isReef ? 'reefLow' : 'low', left);
  return {
    text,
    isPeak: phase.isGood,
    progress: Math.round(phase.sinceGoodEnded * 100),
  };
}

function presentCard(session, rates, t, mode, species, previous) {
  const state = session.state;
  const id = species.id;
  const prey = species.eats ? {id: species.eats, need: species.need} : null;
  if (!sim.unlocked(state, id)) {
    return {id, prey, isLocked: true, info: t('locked', t(previous.id))};
  }
  const owned = state.counts[id];
  const {count, sum} = session.quote(id, mode);
  const next = sim.nextMilestone(owned);
  const reached = [0]
    .concat(sim.MILESTONES)
    .filter(m => m <= owned)
    .pop();
  const each = sim.kindOn(state, id).prod * sim.milestoneMult(owned);
  const info = [t('each', sim.fmt(each))];
  if (next) {
    info.push(t('nextAt', next));
  }
  const wanted = sim.demandOn(state, id);
  const food = sim.food(state, id);
  const fed = rates.per[id].fed;
  const isHungry = !!species.eats && owned > 0 && fed < COUNTS_AS_FED;
  return {
    id,
    prey,
    isLocked: false,
    name: t(id),
    owned,
    count,
    canBuy: count > 0,
    cost: (count > 1 ? '×' + count + ' ' : '') + sim.fmt(sum),
    affordProgress: count ? 100 : wholePercent(state.n, sum),
    milestoneProgress: next
      ? wholePercent(owned - reached, next - reached)
      : 100,
    info: info.join(' · '),
    eaten:
      wanted > 0
        ? {text: t('feeds', wanted, food), isShort: wanted > food}
        : null,
    hunger: isHungry ? t('fed', Math.round(fed * 100)) : null,
    fed,
    isHungry,
  };
}

function presentHint(session, t, cards, isFull, gain, isShellFull) {
  const state = session.state;
  const creatures = sim.total(state);
  const hungry = cards
    .filter(card => card.isHungry)
    .sort((a, b) => a.fed - b.fed)[0];
  if (creatures === 0) {
    return t('hintFirst', t(firstKindOfShore(state).id));
  }
  if (session.canGreet()) {
    return t('hintGuest');
  }
  if (hungry) {
    const fed = Math.round(hungry.fed * 100);
    return t('hintHungry', hungry.name, fed, t(hungry.prey.id));
  }
  if (isFull && state.level < sim.MAX_LEVEL) {
    return t('hintFull');
  }
  if (session.drifts.length) {
    return t('hintHigh');
  }
  if (isShellFull) {
    return t('hintFull2');
  }
  if (isFirstSpringDue(state)) {
    return t('hintSpring');
  }
  if (isDragHintsTurn(state, creatures)) {
    return t('hintDrag');
  }
  return t('hintTap');
}

export function presentHud(session, t, mode) {
  const state = session.state;
  const rates = sim.rates(state);
  const creatures = sim.total(state);
  const room = sim.cap(state);
  const isFull = creatures >= room;
  const kinds = sim.speciesOf(state);
  const cards = kinds.map((species, i) =>
    presentCard(session, rates, t, mode, species, kinds[i - 1]),
  );
  const gain = sim.pearlsOnReset(state);
  const isShellFull = sim.isShellFull(state);
  const pearls = state.pearls;
  const tendingsQuoted = session.quoteTend(mode);
  const tendingsOnLabel = Math.max(1, tendingsQuoted.count);
  return {
    nutrients: sim.fmt(state.n),
    rate: '+' + sim.fmt(sim.everyShore(state)) + t('perSec'),
    harmony: presentHarmony(state, rates, t),
    cycle: presentCycle(state, rates, t),
    room: {text: t('cap', creatures, room), isFull},
    pearls: pearls
      ? t(
          'pearls',
          pearls,
          Math.round(pearls * sim.PEARL_BONUS * 100),
          sim.pearlMax(state),
        )
      : '',
    cards,
    expand: {
      text:
        state.level >= sim.MAX_LEVEL
          ? t('expandMax')
          : t('expand', sim.fmt(sim.expandCost(state.level))),
      canExpand: sim.canExpand(state),
    },
    tend: {
      isShown: creatures > 0,
      text: t(
        'tend',
        (tendingsOnLabel > 1 ? '×' + tendingsOnLabel + ' ' : '') +
          sim.fmt(tendingsQuoted.sum),
        compoundCarePercent(tendingsOnLabel),
      ),
      hint: t(
        'tendHint',
        Math.round(sim.CARE_STEP * 100),
        Math.round(sim.CARE_SECONDS / 60),
      ),
      canTend: sim.canTend(state),
    },
    follow: {
      text: t('follow'),
      hint: t('followHint'),
      canFollow: session.canFollow(),
    },
    spring: {
      isReady: gain >= 1,
      text: gain >= 1 ? t(isShellFull ? 'springFull' : 'spring', gain) : '',
    },
    canUpgrade: sim.UPGRADES.some(up => sim.canUpgrade(state, up.id)),
    hint: presentHint(session, t, cards, isFull, gain, isShellFull),
    next: presentNextStep(session, t),
    nest: presentNest(session, t),
  };
}
