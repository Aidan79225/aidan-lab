/**
 * @fileoverview What the player is told about the pool, as plain values: the
 * counters, the shop, the hint and the next step. A screen only has to put them somewhere.
 */

import * as sim from '../domain/sim.js';
import {presentNest} from './nest.js';
import {isFirstSpringDue, presentNextStep} from './next_step.js';

const FED = 0.999;

/**
 * @param {number} part
 * @param {number} whole
 * @return {number} A percentage, 0 to 100.
 */
function percent(part, whole) {
  return Math.floor(Math.max(0, Math.min(1, part / whole)) * 100);
}

/** The bloom meter: how well everyone is fed. */
function presentHarmony(state, rates, t) {
  const isFedAll = rates.harmony >= FED;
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

/**
 * @param {function(string, ...*): string} t
 * @param {number} seconds
 * @return {string} That long, as the tide's hours are told: in hours and
 *     minutes, in minutes, or as under a minute.
 */
export function presentSpan(t, seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) {
    return t('spanShort');
  }
  return minutes < 60
    ? t('spanMinutes', minutes)
    : t('spanHours', Math.floor(minutes / 60), minutes % 60);
}

/**
 * The tide on the shore stood on: whether its good time is now, what it is
 * worth, and how long until it turns. Both shores do best while the tide is
 * in, the reef for longer.
 */
function presentCycle(state, rates, t) {
  const phase = sim.phase(state);
  const left = presentSpan(t, phase.left);
  const isReef = sim.habOf(state) === 'reef';
  const text = phase.peak
    ? t(isReef ? 'reefHigh' : 'high', left, rates.tideMult)
    : t(isReef ? 'reefLow' : 'low', left);
  return {text, isPeak: phase.peak, progress: Math.round(phase.p * 100)};
}

/** One kind of creature in the shop. */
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
  const isHungry = !!species.eats && owned > 0 && fed < FED;
  return {
    id,
    prey,
    isLocked: false,
    name: t(id),
    owned,
    count,
    canBuy: count > 0,
    cost: (count > 1 ? '×' + count + ' ' : '') + sim.fmt(sum),
    affordProgress: count ? 100 : percent(state.n, sum),
    milestoneProgress: next ? percent(owned - reached, next - reached) : 100,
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

/** The one thing most worth saying right now. */
function presentHint(session, t, cards, isFull, gain, isShellFull) {
  const state = session.state;
  const creatures = sim.total(state);
  const hungry = cards
    .filter(card => card.isHungry)
    .sort((a, b) => a.fed - b.fed)[0];
  if (creatures === 0) {
    // the first kind of the shore stood on: algae here, coral on the reef
    return t('hintFirst', t(sim.speciesOf(state)[0].id));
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
  if (creatures > 3 && Math.floor(state.wall / 20000) % 2) {
    return t('hintDrag');
  }
  return t('hintTap');
}

/**
 * @param {!Session} session
 * @param {function(string, ...*): string} t A translator.
 * @param {number} mode How many the shop buys at once.
 * @return {!Object<string, *>} Everything the heads-up display says.
 */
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
  // the button tends as many times as the shop buys at once, and says so
  const tending = session.quoteTend(mode);
  const tendings = Math.max(1, tending.count);
  return {
    nutrients: sim.fmt(state.n),
    // every shore gathers into the same nutrients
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
        (tendings > 1 ? '×' + tendings + ' ' : '') + sim.fmt(tending.sum),
        Math.round((Math.pow(1 + sim.CARE_STEP, tendings) - 1) * 100),
      ),
      hint: t(
        'tendHint',
        Math.round(sim.CARE_STEP * 100),
        Math.round(sim.CARE_SECONDS / 60),
      ),
      canTend: sim.canTend(state),
    },
    // one press that does what the next step advises, while it advises buying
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
