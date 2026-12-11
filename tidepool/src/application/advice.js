import * as sim from '../domain/sim.js';

const TENDING_WEIGHT = 4;

const AS_GOOD_WITHIN = 1.25;

function lastingOutput(after) {
  return sim.blooms(after) ? after.total : after.total / after.bloomMult;
}

function oneMoreOfEachKind(state, rate) {
  const hasRoom = sim.total(state) < sim.cap(state);
  if (!hasRoom) {
    return [];
  }
  return sim
    .speciesOf(state)
    .filter(species => sim.unlocked(state, species.id))
    .map(species => {
      const id = species.id;
      const counts = {...state.counts, [id]: state.counts[id] + 1};
      const after = sim.rates({...state, counts});
      return {
        id,
        price: sim.price(state, id),
        more: lastingOutput(after) - rate,
      };
    });
}

function oneMoreTending(state) {
  if (!(sim.total(state) > 0)) {
    return [];
  }
  return [
    {
      isCare: true,
      price: sim.careCost(state),
      more: sim.everyShore(state) * sim.CARE_STEP,
    },
  ];
}

function isAsGoodAs(purchase, payback) {
  return purchase.payback <= payback * AS_GOOD_WITHIN;
}

function mostAddingOfTheAsGood(ranked) {
  return ranked
    .filter(purchase => isAsGoodAs(purchase, ranked[0].payback))
    .reduce((a, b) => (b.more > a.more ? b : a));
}

export function spendings(state, rates) {
  const rate = rates.total;
  const weighed = [...oneMoreOfEachKind(state, rate), ...oneMoreTending(state)]
    .filter(purchase => purchase.more > 0)
    .map(purchase => ({
      ...purchase,
      payback:
        purchase.price /
        (purchase.more * (purchase.isCare ? TENDING_WEIGHT : 1)),
    }));
  const care = weighed.find(purchase => purchase.isCare);
  const ranked = weighed
    .filter(purchase => !care || isAsGoodAs(purchase, care.payback))
    .sort((a, b) => a.payback - b.payback);
  if (ranked.length === 0) {
    return ranked;
  }
  const named = mostAddingOfTheAsGood(ranked);
  return [named, ...ranked.filter(purchase => purchase !== named)];
}

export function isWithin(state, purchase) {
  return purchase.isCare ? sim.canTend(state) : sim.canBuy(state, purchase.id);
}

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
  const wait = sim.secondsToGather(state, best.price - state.n);
  return (
    ranked.find(
      purchase => isWithin(state, purchase) && purchase.payback < wait,
    ) || null
  );
}
