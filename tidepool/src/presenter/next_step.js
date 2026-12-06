/**
 * @fileoverview The one thing most worth doing now, as a single line. The
 * hint says what is going on in the pool; this says what to do about it.
 */

import * as sim from '../domain/sim.js';
import {spanText} from './translator.js';

/**
 * A spring tide is only named when a first one brings at least this many
 * pearls; after that, when the shell is full.
 */
const FIRST_SPRING_PEARLS = 3;

/**
 * @param {!Object<string, *>} state
 * @return {boolean} Whether the first spring tide of all is worth riding.
 */
export function isFirstSpringDue(state) {
  return (
    (state.springs || 0) === 0 &&
    sim.pearlsOnReset(state) >= FIRST_SPRING_PEARLS
  );
}

/**
 * @param {function(string, ...*): string} t
 * @param {number} seconds
 * @return {string} About that long, as a wait is told.
 */
function waitText(t, seconds) {
  return seconds < 60
    ? `${Math.max(1, Math.ceil(seconds))}${t('s')}`
    : spanText(t, Math.ceil(seconds / 60));
}

/** @return {boolean} Whether the game itself would have the tide come now. */
function isSpringWorthIt(state) {
  return sim.isShellFull(state) || isFirstSpringDue(state);
}

/** The cheapest thing the unspent pearls can buy now. */
function pearlStep(state, t) {
  const costOf = up => sim.upCost(up.id, sim.upLevel(state, up.id));
  const within = sim.UPGRADES.filter(up => sim.canUpgrade(state, up.id));
  if (within.length === 0) {
    return '';
  }
  const up = within.reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
  return t('nextPearl', sim.pearlsFree(state), t('up_' + up.id), costOf(up));
}

/** A shore that lies open and has never been gone to. */
function shoreStep(state, t) {
  const unseen = sim.HABITATS.find(
    habitat =>
      sim.habOpen(state, habitat.id) && !sim.habSeen(state, habitat.id),
  );
  return unseen ? t('nextShore', t('h_' + unseen.id)) : '';
}

/** The dearest piece the shells in hand can pay for; of equals, the later. */
function decorStep(state, t) {
  const priceOf = piece => sim.decorPrice(state, piece.id);
  const within = sim.DECOR.filter(piece => sim.canDecorate(state, piece.id));
  if (within.length === 0) {
    return '';
  }
  const piece = within.reduce((a, b) => (priceOf(b) >= priceOf(a) ? b : a));
  return t('nextDecor', state.shells, t('d_' + piece.id), priceOf(piece));
}

/**
 * A full pool can only grow: now, or once it has gathered enough. Shells
 * change nothing but the view, so they are for such a moment of waiting.
 */
function fullStep(state, t, rate) {
  const cost = sim.expandCost(state.level);
  if (sim.canExpand(state)) {
    return t('nextExpand', sim.fmt(cost));
  }
  const wait = (cost - state.n) / rate;
  const isGrowing = state.level < sim.MAX_LEVEL && rate > 0;
  return (
    decorStep(state, t) ||
    (isGrowing ? t('nextExpandWait', sim.fmt(cost), waitText(t, wait)) : '')
  );
}

/**
 * What one more of each kind that can be kept here would cost and bring,
 * the soonest to pay for itself first. One that would leave the pool making
 * less, by going hungry or eating another's food, is left out; and a bloom
 * the newcomer would end is not counted as lasting.
 */
function purchases(state, rate) {
  return sim
    .speciesOf(state)
    .filter(species => sim.unlocked(state, species.id))
    .map(species => {
      const id = species.id;
      const counts = {...state.counts, [id]: state.counts[id] + 1};
      const after = sim.rates({...state, counts});
      const lasting = sim.blooms(after)
        ? after.total
        : after.total / after.bloomMult;
      const more = lasting - rate;
      const price = sim.price(state, id);
      return {id, price, payback: price / more, isGain: more > 0};
    })
    .filter(purchase => purchase.isGain)
    .sort((a, b) => a.payback - b.payback);
}

/** Buying `purchase` now, as a line. */
function buyStep(state, t, purchase) {
  const kinds = sim.speciesOf(state);
  const after = kinds[kinds.findIndex(s => s.id === purchase.id) + 1];
  const isFirst = state.counts[purchase.id] === 0;
  const key =
    isFirst && after && !sim.unlocked(state, after.id)
      ? 'nextBuyNew'
      : 'nextBuy';
  return t(key, t(purchase.id), sim.fmt(purchase.price));
}

/**
 * @param {!Session} session
 * @param {function(string, ...*): string} t A translator.
 * @return {string} The single most useful thing to do now; '' when there is
 *     nothing to say.
 */
export function presentNextStep(session, t) {
  const state = session.state;
  // whoever is passing will not wait
  if (session.canGreet()) {
    return t('nextGreet', t(session.visitor.id));
  }
  if (session.drifts.length > 0 && !sim.upLevel(state, 'auto')) {
    return t('nextBubble');
  }
  // then what is in hand and unspent, and what is ready to be done
  const ready =
    pearlStep(state, t) ||
    shoreStep(state, t) ||
    (isSpringWorthIt(state) ? t('nextSpring', sim.pearlsOnReset(state)) : '');
  if (ready) {
    return ready;
  }
  const rate = sim.rates(state).total;
  if (sim.total(state) >= sim.cap(state)) {
    return fullStep(state, t, rate);
  }
  // then the next creature: the best one in reach if it will have paid for
  // itself before the best one of all can be had, or else that one's wait,
  // which is a moment for shells too
  const all = purchases(state, rate);
  const best = all[0];
  if (!best) {
    return decorStep(state, t);
  }
  const wait = rate > 0 ? (best.price - state.n) / rate : Infinity;
  const inReach = all.find(purchase => sim.canBuy(state, purchase.id));
  if (inReach && (inReach === best || inReach.payback < wait)) {
    return buyStep(state, t, inReach);
  }
  const name = t(best.id);
  const price = sim.fmt(best.price);
  return (
    decorStep(state, t) ||
    (rate > 0
      ? t('nextSave', name, price, waitText(t, wait))
      : t('nextTap', name, sim.fmt(best.price - state.n)))
  );
}
