import {bestSpending, spendings} from '../application/advice.js';
import * as sim from '../domain/sim.js';
import {asleepStep, asleepWaitStep, readyStep} from './nest.js';
import {minutesText} from './translator.js';

const FIRST_SPRING_PEARLS = sim.shellRoom({springs: 0});

const CROSS_WHEN_TIMES_SOONER = 2;

export function isFirstSpringDue(state) {
  return (
    (state.springs || 0) === 0 &&
    sim.pearlsOnReset(state) >= FIRST_SPRING_PEARLS
  );
}

function waitInSecondsThenMinutes(t, seconds) {
  return seconds < 60
    ? `${Math.max(1, Math.ceil(seconds))}${t('s')}`
    : minutesText(t, Math.ceil(seconds / 60));
}

function isSpringWorthIt(state) {
  return sim.isShellFull(state) || isFirstSpringDue(state);
}

function refundStillTold(state) {
  const refund = state.refund;
  const isOver =
    !refund ||
    (state.spent || 0) > refund.spent ||
    (state.springs || 0) > (refund.springs ?? Infinity);
  return isOver ? null : refund;
}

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

function pearlStep(state, t, justRefundedUpgrades = []) {
  const costOf = up => sim.upCost(up.id, sim.upLevel(state, up.id));
  const affordable = sim.UPGRADES.filter(up => sim.canUpgrade(state, up.id));
  const notJustRefunded = affordable.filter(
    up => !justRefundedUpgrades.includes(up.id),
  );
  const list = notJustRefunded.length ? notJustRefunded : affordable;
  if (list.length === 0) {
    return '';
  }
  const up = list.reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
  return t('nextPearl', sim.pearlsFree(state), t('up_' + up.id), costOf(up));
}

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
  const poolAsFoundOnCrossing = structuredClone(state);
  sim.switchTo(poolAsFoundOnCrossing, other.id, now);
  const buy = bestSpending(
    poolAsFoundOnCrossing,
    sim.rates(poolAsFoundOnCrossing),
  );
  return isWorthCrossingFor(buy, spending)
    ? {id: other.id, key: 'nextCross'}
    : null;
}

function isWorthCrossingFor(buy, spending) {
  return (
    !!buy &&
    !buy.isCare &&
    (buy.isRoom ||
      !spending ||
      buy.payback * CROSS_WHEN_TIMES_SOONER < spending.payback)
  );
}

function decorStep(state, t) {
  const priceOf = piece => sim.decorPrice(state, piece.id);
  const within = sim.DECOR.filter(piece => sim.canDecorate(state, piece.id));
  if (within.length === 0) {
    return '';
  }
  const piece = within.reduce((a, b) => (priceOf(b) >= priceOf(a) ? b : a));
  return t('nextDecor', state.shells, t('d_' + piece.id), priceOf(piece));
}

function waitForRoomStep(state, t) {
  const cost = sim.expandCost(state.level);
  const wait = sim.secondsToGather(state, cost - state.n);
  const isGrowing = state.level < sim.MAX_LEVEL && isFinite(wait);
  return isGrowing
    ? t('nextExpandWait', sim.fmt(cost), waitInSecondsThenMinutes(t, wait))
    : '';
}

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

function waitForBestStep(state, t, purchase) {
  const wait = sim.secondsToGather(state, purchase.price - state.n);
  const price = sim.fmt(purchase.price);
  if (purchase.isCare) {
    return t('nextTendWait', price, waitInSecondsThenMinutes(t, wait));
  }
  const name = t(purchase.id);
  return isFinite(wait)
    ? t('nextSave', name, price, waitInSecondsThenMinutes(t, wait))
    : t('nextTap', name, sim.fmt(purchase.price - state.n));
}

export function presentFollowed(done, t) {
  const parts = [
    done.creatures ? t('followKinds', done.creatures) : '',
    done.rooms ? t('followRoom', done.rooms) : '',
    done.tendings ? t('followCare', done.tendings) : '',
  ].filter(Boolean);
  if (parts.length === 0) {
    return '';
  }
  const first = done.firsts[done.firsts.length - 1];
  return [
    first ? t('toastNew', t(first)) : '',
    t('toastFollow', parts.join(t('comma'))),
  ]
    .filter(Boolean)
    .join(t('gap'));
}

export function presentNextStep(session, t, now = Date.now()) {
  const state = session.state;
  const refund = refundStillTold(state);
  const step = nextStep(session, t, now, refund ? refund.ups : []);
  return refund
    ? [refundStep(refund, t), step].filter(Boolean).join(t('gap'))
    : step;
}

function visitorWontWait({session, t}) {
  return session.canGreet() ? t('nextGreet', t(session.visitor.id)) : '';
}

function bubbleWorthCatching({session, t}) {
  return session.drifts.length > 0 ? t('nextBubble') : '';
}

function residentWaitsForAHand({state, t}) {
  return readyStep(state, t);
}

function unspentPearlsOrDueSpring({state, t, justRefundedUpgrades}) {
  return (
    pearlStep(state, t, justRefundedUpgrades) ||
    (isSpringWorthIt(state) ? t('nextSpring', sim.pearlsOnReset(state)) : '')
  );
}

function wakeSleeperByBuying({state, t}) {
  return asleepStep(state, t);
}

function shoreNeverSeen({t, shore}) {
  return shore && shore.key === 'nextShore'
    ? t(shore.key, t('h_' + shore.id))
    : '';
}

function bestSpendingHere({state, t, spending}) {
  if (!spending) {
    return '';
  }
  return spending.isRoom
    ? t('nextExpand', sim.fmt(sim.expandCost(state.level)))
    : buyStep(state, t, spending);
}

function crossForBetter({t, shore}) {
  return shore ? t(shore.key, t('h_' + shore.id)) : '';
}

function shellsWhileWaiting({state, t}) {
  return decorStep(state, t);
}

function waitForRoomOrBest({state, t, ranked}) {
  const isFull = sim.total(state) >= sim.cap(state);
  const next = ranked[0];
  const room =
    isFull && (!next || sim.expandCost(state.level) <= next.price)
      ? waitForRoomStep(state, t)
      : '';
  return room || (next ? waitForBestStep(state, t, next) : '');
}

function sleeperWaits({state, t}) {
  return asleepWaitStep(state, t);
}

const BEFORE_SPENDING = [
  visitorWontWait,
  bubbleWorthCatching,
  residentWaitsForAHand,
  unspentPearlsOrDueSpring,
  wakeSleeperByBuying,
];

const ABOUT_SPENDING = [
  shoreNeverSeen,
  bestSpendingHere,
  crossForBetter,
  shellsWhileWaiting,
  waitForRoomOrBest,
  sleeperWaits,
];

function firstSaid(rungs, ask) {
  for (const rung of rungs) {
    const line = rung(ask);
    if (line) {
      return line;
    }
  }
  return '';
}

function withSpendingWeighed(ask) {
  const state = ask.state;
  const rates = sim.rates(state);
  const ranked = spendings(state, rates);
  const spending = bestSpending(state, rates, ranked);
  const shore = shoreAdvice(state, ask.now, spending);
  return {...ask, ranked, spending, shore};
}

function nextStep(session, t, now, justRefundedUpgrades) {
  const ask = {session, state: session.state, t, now, justRefundedUpgrades};
  return (
    firstSaid(BEFORE_SPENDING, ask) ||
    firstSaid(ABOUT_SPENDING, withSpendingWeighed(ask))
  );
}
