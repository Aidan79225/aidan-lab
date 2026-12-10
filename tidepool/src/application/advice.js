/**
 * @fileoverview What the nutrients in hand are best spent on. The next-step
 * line names it and a sitting's `follow` does it, so that the press and the
 * line never disagree.
 */

import * as sim from '../domain/sim.js';

/**
 * A creature is washed away by the next spring tide; a tending outlives
 * every one. What a tending adds is weighed as this many times as much.
 */
const CARE_OUTLIVES = 4;

/**
 * Purchases that pay for themselves nearly as soon as the best does count
 * as equally good; of those the line names the one that adds the most, so
 * that nobody is sent to press a hundred times for a thousandth more.
 */
const AS_GOOD = 1.25;

/**
 * What one more of each kind that can be kept here would cost and bring,
 * and what tending the shores once more would: the one to name first, then
 * the rest, the soonest to pay for itself first. A kind that would leave
 * the pool making less, by going hungry or eating another's food, is left
 * out; and a bloom the newcomer would end is not counted as lasting.
 * @param {!Object<string, *>} state
 * @param {!Object<string, *>} rates What `sim.rates` says of it.
 * @return {!Array<{id: (string|undefined), isCare: (boolean|undefined),
 *     price: number, more: number, payback: number}>}
 */
export function spendings(state, rates) {
  const rate = rates.total;
  const hasRoom = sim.total(state) < sim.cap(state);
  const kinds = !hasRoom
    ? []
    : sim
        .speciesOf(state)
        .filter(species => sim.unlocked(state, species.id))
        .map(species => {
          const id = species.id;
          const counts = {...state.counts, [id]: state.counts[id] + 1};
          const after = sim.rates({...state, counts});
          const lasting = sim.blooms(after)
            ? after.total
            : after.total / after.bloomMult;
          return {id, price: sim.price(state, id), more: lasting - rate};
        });
  // tending makes every shore stronger, the ones set aside too
  const tending =
    sim.total(state) > 0
      ? [
          {
            isCare: true,
            price: sim.careCost(state),
            more: sim.everyShore(state) * sim.CARE_STEP,
          },
        ]
      : [];
  const weighed = [...kinds, ...tending]
    .filter(purchase => purchase.more > 0)
    .map(purchase => ({
      ...purchase,
      payback:
        purchase.price /
        (purchase.more * (purchase.isCare ? CARE_OUTLIVES : 1)),
    }));
  // a kind that pays for itself more slowly than tending does is not worth naming
  const care = weighed.find(purchase => purchase.isCare);
  const ranked = weighed
    .filter(purchase => !care || purchase.payback <= care.payback * AS_GOOD)
    .sort((a, b) => a.payback - b.payback);
  if (ranked.length === 0) {
    return ranked;
  }
  const named = ranked
    .filter(purchase => purchase.payback <= ranked[0].payback * AS_GOOD)
    .reduce((a, b) => (b.more > a.more ? b : a));
  return [named, ...ranked.filter(purchase => purchase !== named)];
}

/**
 * @param {!Object<string, *>} state
 * @param {!Object<string, *>} purchase One of `spendings`.
 * @return {boolean} Whether the nutrients in hand pay for it now.
 */
export function isWithin(state, purchase) {
  return purchase.isCare ? sim.canTend(state) : sim.canBuy(state, purchase.id);
}

/**
 * What to spend nutrients on now: a full pool is made bigger as soon as it
 * can be; otherwise whatever pays for itself soonest, or while that is out
 * of reach, anything that will have paid for itself before it comes within
 * reach.
 * @param {!Object<string, *>} state
 * @param {!Object<string, *>} rates
 * @param {!Array<!Object>=} ranked `spendings`, when already at hand.
 * @return {?Object} `{isRoom: true}`, one of `spendings`, or null for
 *     nothing yet.
 */
export function bestSpending(state, rates, ranked = spendings(state, rates)) {
  if (sim.total(state) >= sim.cap(state) && sim.canExpand(state)) {
    return {isRoom: true};
  }
  const best = ranked[0];
  if (!best) {
    return null;
  }
  if (isWithin(state, best)) {
    return best;
  }
  // every shore gathers into the same nutrients, through high water and low
  const wait = sim.secondsToGather(state, best.price - state.n);
  return (
    ranked.find(
      purchase => isWithin(state, purchase) && purchase.payback < wait,
    ) || null
  );
}
