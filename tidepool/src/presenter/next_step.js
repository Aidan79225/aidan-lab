/**
 * @fileoverview The one thing most worth doing now, as a single line. The
 * hint says what is going on in the pool; this says what to do about it.
 */

import * as sim from '../domain/sim.js';
import {asleepStep, asleepWaitStep, readyStep} from './nest.js';
import {spanText} from './translator.js';

/**
 * A spring tide is only named when the shell is full, the first one too:
 * a tide washes the pool away, and a full shell is the most one tide can
 * bring. A first shell holds this many.
 */
const FIRST_SPRING_PEARLS = 20;

/**
 * Purchases that pay for themselves nearly as soon as the best does count
 * as equally good; of those the line names the one that adds the most, so
 * that nobody is sent to press a hundred times for a thousandth more.
 */
const AS_GOOD = 1.25;

/**
 * The other shore is crossed to for a creature or for room there that pays
 * for itself this many times sooner than anything here.
 */
const SHORE_SOONER = 2;

/**
 * A creature is washed away by the next spring tide; a tending outlives
 * every one. What a tending adds is weighed as this many times as much.
 */
const CARE_OUTLIVES = 4;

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

/**
 * @param {!Object<string, *>} state
 * @return {?Object<string, *>} What was done for the pool when the rules
 *     changed, while it is still told: until a pearl is spent again or a
 *     spring tide is ridden.
 */
function refundToTell(state) {
  const refund = state.refund;
  const isOver =
    !refund ||
    (state.spent || 0) > refund.spent ||
    (state.springs || 0) > (refund.springs ?? Infinity);
  return isOver ? null : refund;
}

/** What was given when the rules changed, and why. */
function refundStep(refund, t) {
  const names = (refund.ups || []).map(id => t('up_' + id)).join(t('and'));
  return [
    t(
      'nextRules',
      Math.round(sim.PEARL_BONUS * 100),
      Math.round((refund.was || sim.PEARL_BONUS) * 100),
    ),
    refund.care ? t('nextRulesCare', refund.care) : '',
    refund.shell ? t('nextRulesShell', refund.shell) : '',
    refund.pearls ? t('nextRefund', refund.pearls, names) : '',
  ]
    .filter(Boolean)
    .join(t('gap'));
}

/** The cheapest thing the unspent pearls can buy now, of those not passed over. */
function pearlStep(state, t, passOver = []) {
  const costOf = up => sim.upCost(up.id, sim.upLevel(state, up.id));
  const within = sim.UPGRADES.filter(up => sim.canUpgrade(state, up.id));
  const rather = within.filter(up => !passOver.includes(up.id));
  const list = rather.length ? rather : within;
  if (list.length === 0) {
    return '';
  }
  const up = list.reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
  return t('nextPearl', sim.pearlsFree(state), t('up_' + up.id), costOf(up));
}

/**
 * The shore to cross to, and why: one never seen; or the other one, when a
 * creature or room there, which the nutrients in hand pay for, would pay
 * for itself much sooner than anything to be had here. Tending is the same
 * on every shore, and so is never a reason to cross.
 * @param {!Object<string, *>} state
 * @param {number} now Milliseconds.
 * @param {?Object} spending What `bestSpending` has for this shore.
 * @return {?{id: string, key: string}} The shore and the line's key.
 */
export function shoreAdvice(state, now, spending) {
  const here = sim.habOf(state);
  const other = sim.HABITATS.find(
    habitat => habitat.id !== here && sim.habOpen(state, habitat.id),
  );
  if (!other) {
    return null;
  }
  if (!sim.habSeen(state, other.id)) {
    return {id: other.id, key: 'nextShore'};
  }
  if (spending && spending.isRoom) {
    return null;
  }
  // the other shore as it would be found on crossing now
  const there = structuredClone(state);
  sim.switchTo(there, other.id, now);
  const buy = bestSpending(there, sim.rates(there));
  const isSooner =
    buy &&
    !buy.isCare &&
    (buy.isRoom || !spending || buy.payback * SHORE_SOONER < spending.payback);
  return isSooner ? {id: other.id, key: 'nextCross'} : null;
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

/** A full pool with nothing to tend can only grow, once it has gathered enough. */
function fullStep(state, t) {
  const cost = sim.expandCost(state.level);
  // every shore gathers into the same nutrients, through high water and low
  const wait = sim.secondsToGather(state, cost - state.n);
  const isGrowing = state.level < sim.MAX_LEVEL && isFinite(wait);
  return isGrowing ? t('nextExpandWait', sim.fmt(cost), waitText(t, wait)) : '';
}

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

/** Buying `purchase` now, as a line. */
function buyStep(state, t, purchase) {
  if (purchase.isCare) {
    return t('nextTend', sim.fmt(purchase.price));
  }
  const kinds = sim.speciesOf(state);
  const after = kinds[kinds.findIndex(s => s.id === purchase.id) + 1];
  const isFirst = state.counts[purchase.id] === 0;
  const key =
    isFirst && after && !sim.unlocked(state, after.id)
      ? 'nextBuyNew'
      : 'nextBuy';
  return t(key, t(purchase.id), sim.fmt(purchase.price));
}

/** Waiting for `purchase`, the best there is, as a line. */
function saveStep(state, t, purchase) {
  const wait = sim.secondsToGather(state, purchase.price - state.n);
  const price = sim.fmt(purchase.price);
  if (purchase.isCare) {
    return t('nextTendWait', price, waitText(t, wait));
  }
  const name = t(purchase.id);
  return isFinite(wait)
    ? t('nextSave', name, price, waitText(t, wait))
    : t('nextTap', name, sim.fmt(purchase.price - state.n));
}

/**
 * @param {!Session} session
 * @param {function(string, ...*): string} t A translator.
 * @return {string} The single most useful thing to do now; '' when there is
 *     nothing to say. For a while after the rules changed, what was done
 *     about it comes first.
 */
export function presentNextStep(session, t, now = Date.now()) {
  const state = session.state;
  const refund = refundToTell(state);
  const step = nextStep(session, t, now, refund ? refund.ups : []);
  return refund
    ? [refundStep(refund, t), step].filter(Boolean).join(t('gap'))
    : step;
}

/**
 * @param {!Session} session
 * @param {function(string, ...*): string} t
 * @param {number} now Milliseconds.
 * @param {!Array<string>} passOver Upgrades the pearls are better spent
 *     on something other than, if anything.
 * @return {string} The single most useful thing to do now.
 */
function nextStep(session, t, now, passOver) {
  const state = session.state;
  // whoever is passing will not wait
  if (session.canGreet()) {
    return t('nextGreet', t(session.visitor.id));
  }
  // the current only brings in the ones nobody caught, for a twentieth
  if (session.drifts.length > 0) {
    return t('nextBubble');
  }
  // a resident ready to hatch or molt waits for a hand
  const molt = readyStep(state, t);
  if (molt) {
    return molt;
  }
  // then what is in hand and unspent, and what is ready to be done
  const ready =
    pearlStep(state, t, passOver) ||
    (isSpringWorthIt(state) ? t('nextSpring', sim.pearlsOnReset(state)) : '');
  if (ready) {
    return ready;
  }
  // a resident asleep for want of food is woken by buying it some
  const asleep = asleepStep(state, t);
  if (asleep) {
    return asleep;
  }
  // then what the nutrients in hand are best spent on, here or across
  const rates = sim.rates(state);
  const ranked = spendings(state, rates);
  const spending = bestSpending(state, rates, ranked);
  const shore = shoreAdvice(state, now, spending);
  if (shore && shore.key === 'nextShore') {
    return t(shore.key, t('h_' + shore.id));
  }
  if (spending) {
    return spending.isRoom
      ? t('nextExpand', sim.fmt(sim.expandCost(state.level)))
      : buyStep(state, t, spending);
  }
  if (shore) {
    return t(shore.key, t('h_' + shore.id));
  }
  // or else the wait for it, which is a moment for shells too
  const shells = decorStep(state, t);
  if (shells) {
    return shells;
  }
  // a full pool waits for room when room is the nearer of the two
  const isFull = sim.total(state) >= sim.cap(state);
  const next = ranked[0];
  const room =
    isFull && (!next || sim.expandCost(state.level) <= next.price)
      ? fullStep(state, t)
      : '';
  return (
    room || (next ? saveStep(state, t, next) : '') || asleepWaitStep(state, t)
  );
}
