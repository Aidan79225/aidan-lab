import {Worker, isMainThread, parentPort, workerData} from 'worker_threads';

import {readFileSync} from 'fs';

import {bestSpending, isWithin, spendings} from '../src/application/advice.js';
import {restoreState, standAt} from '../src/application/save.js';
import {MOST_FOLLOWED, Session} from '../src/application/session.js';
import {shoreAdvice} from '../src/presenter/next_step.js';
import * as sim from '../src/domain/sim.js';
import * as R from '../src/domain/residents.js';
import {tidePhase} from '../src/domain/clock.js';

const DAY = 86400;

const PLAYERS = {
  machine: {
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    buys: 50,
  },
  keen: {
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    mode: 10,
  },
  keenSlow: {
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 0.5,
    stirs: 0,
    buys: 1,
    catches: 0.67,
    mode: 10,
  },
  keenReal: {
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    buys: 1,
    catches: 0.8,
    mode: 10,
  },
  casual: {
    sittings: [
      [8, 600],
      [12.5, 600],
      [20, 600],
    ],
    look: 1,
    every: 1,
    taps: 0.2,
    stirs: 0,
    buys: 1,
    mode: 10,
  },
  daily5: {
    sittings: [[12.5, 300]],
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
    mode: 10,
  },
  mod: {
    sittings: [[9, 8 * 3600]],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
  modNight: {
    sittings: [[21, 8 * 3600]],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
  hourly5: {
    sittings: Array.from({length: 24}, (unused, hour) => [hour, 5]),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  hourly5w: {
    sittings: Array.from({length: 16}, (unused, hour) => [7 + hour, 5]),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  modIdle: {
    sittings: [[9, 8 * 3600]],
    look: 5,
    every: 3600,
    taps: 0,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
};

const RIDE = Number(process.env.RIDE || 1);
const SHORE = process.env.SHORE || 'advice';
const HOP_EVERY_S = Number(process.env.HOP || 120);
const WITHIN_REACH_S = 60;
const PACE_WINDOW_S = 300;
const STRAT = process.env.STRAT || '';
const TENDING_PAYBACK_WEIGHT = Number(process.env.TENDW || 1);
const BIG_TENDING_SHARE = Number(process.env.PCT || 0.03);
const BIG_PURCHASE_WITHIN_S = Number(process.env.BIG_WITHIN || 900);
const FOLLOWS = process.env.FOLLOW !== '0';
const RES = process.env.RES !== '0';
const RDIET = process.env.RDIET || 'shell';
const RPORTION = process.env.RPORTION || 'full';
const RPET = process.env.RPET === '1';
const RFEED = process.env.RFEED === '1';
const FULL_GROWN_KEPT = Number(process.env.RKEEP ?? 2);
const FROM = process.env.FROM || '';
const SEED0 = Number(process.env.SEED0 || 0);
const START = process.env.START || '2026-01-05';
const ZONE = Number(process.env.ZONE ?? 480);
const STEP = Number(process.env.STEP || 1);
const PHI = process.env.PHI === undefined ? null : Number(process.env.PHI);
const DEEDS_WHOSE_DAY_IS_TOLD = ['tides_2', 'tides_14', 'tides_60', 'guests_5'];
const GOOD_TIDE_SHARES = Object.fromEntries(
  sim.HABITATS.map(h => [h.id, h.good]),
);

function startOf(name, nth) {
  const midnight =
    Date.parse(START + 'T00:00:00Z') / 1000 - ZONE * 60 + nth * STEP * DAY;
  if (PHI === null) {
    return midnight;
  }
  const first = PLAYERS[name].sittings[0][0] * 3600;
  const off = day => {
    const apart = Math.abs(
      tidePhase((midnight + day * DAY + first) * 1000) - PHI,
    );
    return Math.min(apart, 1 - apart);
  };
  let best = 0;
  for (let day = 1; day < 15; day++) {
    best = off(day) < off(best) ? day : best;
  }
  return midnight + best * DAY;
}

const shoresOf = state => [
  {hab: sim.habOf(state), r: sim.rates(state)},
  ...Object.keys(state.away || {}).map(hab => ({
    hab,
    r: sim.rates({...state, ...state.away[hab], hab}),
  })),
];
const BIG_KIND_SHARE = Number(process.env.BIGKIND || 0.01);
const lastTending = {gain: 0};
const MEASURES = [
  `T2 big (creature, room, full shell, or a tending adding ${100 * BIG_TENDING_SHARE}%+) within ${BIG_PURCHASE_WITHIN_S / 60} min of the pool's own output`,
  'the same, at what the player has been gathering',
  `a creature, room or full shell only (no tending), within ${BIG_PURCHASE_WITHIN_S / 60} min of the pool's own output`,
  "anything at all within 60 s, at the pool's own output",
  `a creature adding ${100 * BIG_KIND_SHARE}%+ of all output, a room or a full shell (no tending), within ${BIG_PURCHASE_WITHIN_S / 60} min`,
];

function seededChance(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let tendings = {sum: 0, count: 0};

function purchases(state, rates) {
  const ranked = spendings(state, rates);
  if (STRAT !== 'notend' && STRAT !== 'dear' && TENDING_PAYBACK_WEIGHT === 1) {
    return ranked;
  }
  return ranked
    .filter(
      purchase => !purchase.isCare || (STRAT !== 'notend' && STRAT !== 'dear'),
    )
    .map(purchase => ({
      ...purchase,
      payback:
        purchase.payback * (purchase.isCare ? TENDING_PAYBACK_WEIGHT : 1),
    }))
    .sort((a, b) => a.payback - b.payback);
}

function choose(state, rates) {
  const ranked = purchases(state, rates);
  const within = purchase => isWithin(state, purchase);
  if (STRAT === 'eager') {
    const fresh = sim
      .speciesOf(state)
      .find(s => state.counts[s.id] === 0 && sim.canBuy(state, s.id));
    if (fresh) {
      return {id: fresh.id, price: sim.price(state, fresh.id), more: 0};
    }
  }
  if (STRAT === 'cheap') {
    if (sim.total(state) >= sim.cap(state) && sim.canExpand(state)) {
      return {isRoom: true};
    }
    const can = ranked.filter(within);
    return can.length
      ? can.reduce((a, b) => (b.price < a.price ? b : a))
      : null;
  }
  if (STRAT === 'dear') {
    if (sim.total(state) >= sim.cap(state) && sim.canExpand(state)) {
      return {isRoom: true};
    }
    const kinds = ranked.filter(p => !p.isCare);
    if (!kinds.length) {
      return null;
    }
    const dear = kinds.reduce((a, b) => (b.price > a.price ? b : a));
    return within(dear) ? dear : null;
  }
  return bestSpending(state, rates, ranked);
}

function shop(session, mode) {
  const state = session.state;
  const rates = sim.rates(state);
  const purchase = choose(state, rates);
  if (!purchase) {
    return '';
  }
  if (purchase.isRoom) {
    session.expand();
    lastTending.gain = Infinity;
    return 'room';
  }
  lastTending.gain = Math.max(lastTending.gain, purchase.more / rates.total);
  if (!purchase.isCare) {
    lastTending.kindGain = Math.max(
      lastTending.kindGain || 0,
      purchase.more / sim.everyShore(state),
    );
  }
  if (purchase.isCare) {
    const count = session.tend(mode);
    const all = sim.everyShore(state);
    tendings.sum += (count * purchase.more) / all;
    tendings.count += count;
    lastTending.careGain = Math.max(lastTending.careGain, purchase.more / all);
    return count > 0 ? 'care' : '';
  }
  const {count} = session.buy(purchase.id, process.env.KIND1 ? 1 : mode);
  lastTending.bought = {id: purchase.id, count};
  return count > 0 ? 'kind' : '';
}

function firstPool(now) {
  if (!FROM) {
    return sim.newState(now);
  }
  const kept = JSON.parse(readFileSync(FROM, 'utf8'));
  const state = restoreState(kept.save ? kept.save.st : kept, now);
  standAt(state, now);
  return state;
}

function spendPearls(state) {
  for (let bought = 0; ; bought++) {
    const costOf = up => sim.upCost(up.id, sim.upLevel(state, up.id));
    const within = sim.UPGRADES.filter(up => sim.canUpgrade(state, up.id));
    if (within.length === 0) {
      return bought;
    }
    sim.upgrade(
      state,
      within.reduce((a, b) => (costOf(b) < costOf(a) ? b : a)).id,
    );
  }
}

const SHORE_LOOK_EVERY_S = 20;
const SHORE_STAY_S = 120;

function shoreToGoTo(session, clock) {
  const state = session.state;
  if (SHORE === 'stay') {
    return null;
  }
  if (SHORE === 'hop') {
    const here = sim.habOf(state);
    const other = sim.HABITATS.find(
      h => h.id !== here && sim.habOpen(state, h.id),
    );
    if (!other || clock.open - (clock.hopAt || 0) < HOP_EVERY_S) {
      return null;
    }
    clock.hopAt = clock.open;
    return other.id;
  }
  if (
    clock.open - (clock.crossedAt || 0) < SHORE_STAY_S ||
    clock.open - (clock.shoreLookAt || 0) < SHORE_LOOK_EVERY_S ||
    session.canGreet()
  ) {
    return null;
  }
  clock.shoreLookAt = clock.open;
  const spending = choose(state, sim.rates(state));
  const shore = shoreAdvice(state, clock.wall * 1000, spending);
  return shore ? shore.id : null;
}

function isSpringDue(state, clock) {
  if (!sim.canRide(state)) {
    return false;
  }
  const left = clock.len - clock.s;
  if (process.env.NOLATE && left < Number(process.env.NOLATE)) {
    return false;
  }
  if (process.env.LATEONLY && left > Number(process.env.LATEONLY)) {
    return false;
  }
  const full = Math.min(
    sim.shellRoom(state),
    sim.pearlMax(state) - state.pearls,
  );
  if (full <= 0) {
    return false;
  }
  if (clock.isLate && sim.isShellFull(state)) {
    return true;
  }
  const want = Math.max(
    1,
    Math.min(RIDE * full, sim.pearlMax(state) - state.pearls),
  );
  clock.isLate = RIDE > 1 && sim.pearlsWaiting(state) >= want;
  return sim.pearlsWaiting(state) >= want;
}

function play(name, seed, days, start) {
  const player = PLAYERS[name];
  tendings = {sum: 0, count: 0};
  const born = start + player.sittings[0][0] * 3600;
  const session = new Session(firstPool(born * 1000), seededChance(seed));
  session.keepTime(born * 1000, ZONE);
  const state = session.state;
  const clock = {wall: born, open: 0, looked: 0};
  const log = {
    name,
    seed,
    born,
    phi: tidePhase(born * 1000),
    deeds: {},
    bubbles: 0,
    visitors: 0,
    jellyCame: 0,
    goodOpen: 0,
    openFor: 0,
    awayHungry: 0,
    hours: [],
    springs: [],
    firsts: {},
    reefAt: null,
    doneAt: null,
    earned: {
      tick: 0,
      tap: 0,
      bubble: 0,
      auto: 0,
      visitor: 0,
      away: 0,
      shore: 0,
    },
    gifts: 0,
    crossings: 0,
    bought: {kind: 0, care: 0, room: 0},
    presses: 0,
    days: [],
    longestWait: 0,
    trace: [],
    shares: [],
    early: [],
    myLongest: [0, 0, 0, 0, 0],
    stretch: [0, 0, 0, 0, 0],
    rebuilt: [],
    secondsHandsCouldNotKeepUp: 0,
    res: {molts: [], days: [], gaps: [], released: 0},
    restocks: 0,
    restockPresses: 0,
  };
  const eatenNotYetRestocked = {};
  let openSecondsSinceMeal = null;
  const waited = () => {
    if (openSecondsSinceMeal !== null && openSecondsSinceMeal > 0) {
      const d = resDay();
      log.res.gaps.push(openSecondsSinceMeal);
      d.longestGap = Math.max(d.longestGap, openSecondsSinceMeal);
    }
  };
  const resDay = () => {
    const day = Math.floor((clock.wall - born) / DAY);
    log.res.days[day] = log.res.days[day] || {
      meals: 0,
      seen: 0,
      eaten: {},
      awayAte: 0,
      eating: 0,
      makingDo: 0,
      asleep: 0,
      ready: 0,
      anyEating: 0,
      least: Infinity,
      longestGap: 0,
      pets: 0,
      feeds: 0,
    };
    return log.res.days[day];
  };
  const residentsSecond = (events, isLooking) => {
    const d = resDay();
    const isOfAge = session.residents().some(r => R.eats(r) && !R.isReady(r));
    if (!isOfAge) {
      openSecondsSinceMeal = null;
    } else {
      openSecondsSinceMeal =
        openSecondsSinceMeal === null ? 1 : openSecondsSinceMeal + 1;
    }
    for (const event of events) {
      if (event.type !== 'residentAte') {
        continue;
      }
      d.meals++;
      d.seen += isLooking ? 1 : 0;
      d.eaten[event.id] = (d.eaten[event.id] || 0) + event.n;
      eatenNotYetRestocked[event.id] =
        (eatenNotYetRestocked[event.id] || 0) + event.n;
      waited();
      openSecondsSinceMeal = 0;
    }
    let eaters = 0;
    for (const r of session.residents()) {
      if (!R.eats(r)) {
        continue;
      }
      if (R.isReady(r)) {
        d.ready++;
      } else if (R.isAsleep(state, r)) {
        d.asleep++;
      } else {
        eaters++;
        d.eating++;
        d.makingDo += R.isMakingDo(state, r) ? 1 : 0;
        d.least = Math.min(d.least, state.counts[R.mealFor(state, r)]);
      }
    }
    d.anyEating += eaters > 0 ? 1 : 0;
    if (!isLooking || !RES) {
      return;
    }
    for (const r of [...session.residents()]) {
      if (R.canMolt(r)) {
        const gauge = {...r.gauge};
        const molted = session.moltResident(r.uid, r.form);
        if (molted) {
          log.res.molts.push({uid: r.uid, to: molted.to, gauge, ...stamp()});
          const nth = Number(r.uid.slice(1)) || 0;
          const diet = RDIET === 'mix' ? (nth % 2 ? 'fish' : 'shell') : RDIET;
          session.setResidentDiet(r.uid, diet);
          session.setResidentPortion(r.uid, RPORTION);
        }
      }
      if (RPET && R.canPet(state, r)) {
        d.pets += session.petResident(r.uid) ? 1 : 0;
      }
      if (RFEED && R.canFeed(state, r)) {
        const fed = session.feedResident(r.uid);
        if (fed) {
          d.feeds++;
          eatenNotYetRestocked[fed] = (eatenNotYetRestocked[fed] || 0) + 1;
        }
      }
    }
    const grown = session.residents().filter(R.isFinal);
    if (grown.length > FULL_GROWN_KEPT) {
      session.releaseResident(grown[0].uid, grown[0].form);
      log.res.released++;
    }
  };
  let lookedSecondsWithNothingToDo = 0;
  const today = () => {
    const day = Math.floor((clock.wall - born) / DAY);
    log.days[day] = log.days[day] || {
      open: 0,
      good: 0,
      bubbles: 0,
      got: 0,
      even: 0,
      byClock: 0,
      clocked: 0,
      tideUp: 0,
      looked: 0,
      waited: 0,
      longest: 0,
      glances: 0,
      busy: 0,
      dead: [0, 0, 0, 0, 0],
      gOk: [0, 0, 0, 0, 0],
    };
    return log.days[day];
  };
  const endIdle = () => {
    const waited = Math.max(0, lookedSecondsWithNothingToDo - WITHIN_REACH_S);
    today().waited += waited;
    today().longest = Math.max(today().longest, waited);
    log.longestWait = Math.max(log.longestWait, waited);
    lookedSecondsWithNothingToDo = 0;
  };
  let glanceDid = false;
  let gOk = [false, false, false, false, false];
  let pace = 0;
  let paceFrom = 0;
  let earnedAtSpring = {...log.earned};
  let earnedAtDay = {};
  const stamp = () => ({
    day: (clock.wall - born) / DAY,
    openHours: clock.open / 3600,
    lookedHours: clock.looked / 3600,
  });
  const note = () => {
    for (const species of sim.SPECIES) {
      if (state.counts[species.id] > 0 && !log.firsts[species.id]) {
        log.firsts[species.id] = stamp();
      }
    }
    if (!log.reefAt && sim.habOpen(state, 'reef')) {
      log.reefAt = stamp();
    }
  };
  const luck = seededChance(seed + 1000);
  const catches = player.catches ?? 1;
  const buys = player.buys ?? 2;
  let tapsOwed = 0;
  let stirsOwed = 0;
  let buysOwed = 0;

  const tally = events => {
    const d = today();
    d.open++;
    for (const event of events) {
      if (event.type === 'driftSpawned') {
        d.bubbles++;
        log.bubbles++;
      } else if (event.type === 'visitorArrived') {
        log.visitors++;
        log.jellyCame += event.id === 'jelly' ? 1 : 0;
      }
    }
    const up = sim.upLevel(state, 'tide');
    const bonus = sim.TIDE_BONUS + 0.25 * up;
    const shores = shoresOf(state);
    let got = 0;
    let even = 0;
    for (const {hab, r} of shores) {
      const [from, until] = GOOD_TIDE_SHARES[hab];
      got += r.total;
      even += (r.total / r.tideMult) * (1 + (until - from) * (bonus - 1));
    }
    d.got += got;
    d.even += even;
    if (even > 0) {
      d.byClock += got / even;
      d.clocked++;
    }
    d.tideUp = up;
    if (shores[0].r.tideMult > 1) {
      d.good++;
      log.goodOpen++;
    }
    log.openFor++;
    if (shores.slice(1).some(({r}) => r.kinds >= 2 && r.harmony < 0.999)) {
      log.awayHungry++;
    }
    for (const id of DEEDS_WHOSE_DAY_IS_TOLD) {
      if (state.ach[id] && !log.deeds[id]) {
        log.deeds[id] = stamp();
      }
    }
    if (clock.open % 3600 === 0 && clock.open <= 10800) {
      log.hours.push({
        kinds: sim.SPECIES.filter(s => state.best[s.id] > 0).length,
        creatures: sim.total(state),
        life: state.allTime,
        rate: sim.everyShore(state),
        bubbles: log.bubbles,
        visitors: log.visitors,
        presses: log.presses,
        springs: state.springs,
        deeds: sim.achCount(state),
        good: log.goodOpen / 60,
        wait:
          Math.max(
            log.longestWait,
            lookedSecondsWithNothingToDo - WITHIN_REACH_S,
          ) / 60,
      });
    }
  };

  const second = isLooking => {
    let before = state.allTime;
    const events = session.advance(1);
    const self = events
      .filter(event => event.type === 'driftCollected')
      .reduce((sum, event) => sum + event.amount, 0);
    log.earned.auto += self;
    log.earned.tick += state.allTime - before - self;
    stirsOwed += player.stirs / 60;
    if (stirsOwed >= 1) {
      session.stir(Math.floor(stirsOwed));
      stirsOwed %= 1;
    }
    clock.wall++;
    clock.open++;
    if (clock.open <= 10800 && clock.open % 600 === 0) {
      log.early.push(state.allTime);
    }
    tally(events);
    residentsSecond(events, isLooking);
    if (!isLooking) {
      return;
    }
    clock.looked++;
    before = state.allTime;
    for (const drift of [...session.drifts]) {
      if (drift.p >= 0.5 && !drift.tried) {
        drift.tried = true;
        if (luck() < catches) {
          session.collectDrift(drift);
        }
      }
    }
    log.earned.bubble += state.allTime - before;
    before = state.allTime;
    if (session.canGreet() && !session.visitor.tried) {
      session.visitor.tried = true;
      if (luck() < catches) {
        log.gifts += session.greet().pearl;
      }
    }
    log.earned.visitor += state.allTime - before;
    before = state.allTime;
    for (tapsOwed += player.taps; tapsOwed >= 1; tapsOwed--) {
      session.tap();
    }
    log.earned.tap += state.allTime - before;
    let did = false;
    let pressed = 0;
    lastTending.gain = 0;
    lastTending.careGain = 0;
    lastTending.kindGain = 0;
    let gotKind = false;
    let didCare = false;
    buysOwed = Math.min(Math.max(1, buys), buysOwed + buys);
    for (; pressed < Math.floor(buysOwed); pressed++) {
      let steps = 0;
      let stepsOwn = 0;
      for (; steps < (FOLLOWS ? MOST_FOLLOWED : 1); steps++) {
        const what = shop(session, FOLLOWS ? 1 : (player.mode ?? 1));
        if (!what) {
          break;
        }
        log.bought[what]++;
        const {id, count} = lastTending.bought ?? {};
        if (what === 'kind' && eatenNotYetRestocked[id] > 0) {
          eatenNotYetRestocked[id] = Math.max(
            0,
            eatenNotYetRestocked[id] - count,
          );
          log.restocks++;
          continue;
        }
        stepsOwn++;
        if (what === 'care') {
          didCare = true;
        } else {
          gotKind = true;
        }
      }
      if (!steps) {
        break;
      }
      log.presses++;
      if (stepsOwn === 0) {
        log.restockPresses++;
      } else {
        did = true;
      }
    }
    const hadPresses = Math.floor(buysOwed);
    buysOwed -= pressed;
    let big = false;
    log.secondsHandsCouldNotKeepUp +=
      hadPresses > 0 && pressed >= hadPresses ? 1 : 0;
    big = spendPearls(state) > 0;
    did = big || did;
    if (isSpringDue(state, clock)) {
      did = true;
      big = true;
      const at = stamp();
      const life = state.life;
      const level = state.level;
      const kinds = sim.rates(state).kinds;
      if (process.env.RIDEWHERE) {
        const here = sim.habOf(state);
        const other = sim.HABITATS.find(
          h => h.id !== here && sim.habOpen(state, h.id),
        );
        if (other) {
          let to = null;
          if (process.env.RIDEWHERE === 'weak') {
            const there = structuredClone(state);
            sim.switchTo(there, other.id, clock.wall * 1000);
            if (sim.rates(there).total < sim.rates(state).total) {
              to = other.id;
            }
          } else if (process.env.RIDEWHERE === other.id) {
            to = other.id;
          }
          if (to) {
            session.goTo(to, clock.wall * 1000);
            log.crossings++;
            clock.crossedAt = clock.open;
          }
        }
      }
      const hab = sim.habOf(state);
      const preRate = sim.rates(state).total / sim.rates(state).tideMult;
      const gain = session.springTide();
      clock.rebuild = {hab, preRate, from: clock.open, n: state.springs};
      const since = {};
      for (const from of Object.keys(log.earned)) {
        since[from] = log.earned[from] - earnedAtSpring[from];
      }
      earnedAtSpring = {...log.earned};
      log.springs.push({
        ...at,
        gain,
        pearls: state.pearls,
        life,
        level,
        kinds,
        hab,
        since,
      });
      spendPearls(state);
    }
    const shore = shoreToGoTo(session, clock);
    if (shore) {
      const before = state.allTime;
      session.goTo(shore, clock.wall * 1000);
      log.earned.shore += state.allTime - before;
      paceFrom = state.allTime;
      log.crossings++;
      clock.crossedAt = clock.open;
    }
    note();
    if (clock.rebuild && sim.habOf(state) === clock.rebuild.hab) {
      const r = sim.rates(state);
      if (r.total / r.tideMult >= 0.9 * clock.rebuild.preRate) {
        log.rebuilt.push({
          n: clock.rebuild.n,
          min: (clock.open - clock.rebuild.from) / 60,
        });
        clock.rebuild = null;
      }
    }
    {
      const bigNow =
        big ||
        gotKind ||
        (didCare && lastTending.careGain >= BIG_TENDING_SHARE);
      const ok = [
        bigNow,
        bigNow,
        big || gotKind,
        did,
        big || (gotKind && lastTending.kindGain >= BIG_KIND_SHARE),
      ];
      pace += (state.allTime - paceFrom - pace) / PACE_WINDOW_S;
      paceFrom = state.allTime;
      if (!(ok[0] && ok[1] && ok[2] && ok[3] && ok[4])) {
        const r = sim.rates(state);
        const within = (price, seconds, rate) =>
          price - state.n <= seconds * rate;
        const list = purchases(state, r).filter(
          p => !(eatenNotYetRestocked[p.id] > 0),
        );
        const full =
          sim.total(state) >= sim.cap(state) && state.level < sim.MAX_LEVEL;
        const roomAt = (s, rate) =>
          full && within(sim.expandCost(state.level), s, rate);
        const canRide = sim.isShellFull(state);
        const bigAt = (s, rate) =>
          roomAt(s, rate) ||
          canRide ||
          list.some(
            p =>
              (!p.isCare ||
                p.more / sim.everyShore(state) >= BIG_TENDING_SHARE) &&
              within(p.price, s, rate),
          );
        const income = sim.everyShore(state);
        ok[0] = ok[0] || bigAt(BIG_PURCHASE_WITHIN_S, income);
        ok[1] = ok[1] || bigAt(BIG_PURCHASE_WITHIN_S, Math.max(income, pace));
        ok[2] =
          ok[2] ||
          roomAt(BIG_PURCHASE_WITHIN_S, income) ||
          canRide ||
          list.some(
            p => !p.isCare && within(p.price, BIG_PURCHASE_WITHIN_S, income),
          );
        ok[3] =
          ok[3] ||
          roomAt(WITHIN_REACH_S, income) ||
          canRide ||
          list.some(p => within(p.price, WITHIN_REACH_S, income));
        ok[4] =
          ok[4] ||
          roomAt(BIG_PURCHASE_WITHIN_S, income) ||
          canRide ||
          list.some(
            p =>
              !p.isCare &&
              p.more / income >= BIG_KIND_SHARE &&
              within(p.price, BIG_PURCHASE_WITHIN_S, income),
          );
      }
      const d = today();
      for (let i = 0; i < 5; i++) {
        if (ok[i]) {
          gOk[i] = true;
          log.stretch[i] = 0;
        } else {
          d.dead[i]++;
          log.stretch[i]++;
          log.myLongest[i] = Math.max(log.myLongest[i], log.stretch[i]);
        }
      }
    }
    today().looked++;
    if (did) {
      endIdle();
      glanceDid = true;
    } else {
      lookedSecondsWithNothingToDo++;
    }
  };

  const away = seconds => {
    const before = state.allTime;
    const had = {...state.counts};
    const back = session.welcomeBack(seconds);
    resDay().awayAte += (back && back.ate) || 0;
    for (const id of Object.keys(had)) {
      if (state.counts[id] < had[id]) {
        eatenNotYetRestocked[id] =
          (eatenNotYetRestocked[id] || 0) + had[id] - state.counts[id];
      }
    }
    waited();
    openSecondsSinceMeal = null;
    log.earned.away += state.allTime - before;
    paceFrom = state.allTime;
    clock.wall += seconds;
  };

  const isDone = () =>
    state.pearls >= sim.pearlMax(state) &&
    !sim.UPGRADES.some(up => sim.canUpgrade(state, up.id));

  for (let day = 0; day < days && !log.doneAt; day++) {
    for (const [nth, [hour, sitting]] of player.sittings.entries()) {
      if (clock.wall !== start + day * DAY + hour * 3600) {
        throw new Error(`${name}: its sittings run into each other`);
      }
      session.keepTime(clock.wall * 1000, ZONE);
      for (let s = 0; s < sitting; s++) {
        clock.s = s;
        clock.len = sitting;
        const isLooking = s % player.every < player.look;
        second(isLooking);
        if (isLooking && (s + 1) % player.every >= player.look) {
          today().glances++;
          today().busy += glanceDid ? 1 : 0;
          for (let i = 0; i < 5; i++) {
            today().gOk[i] += gOk[i] ? 1 : 0;
          }
          gOk = [false, false, false, false, false];
          glanceDid = false;
        }
        if (!log.doneAt && isDone()) {
          log.doneAt = stamp();
          log.pressesByDone = log.presses;
          log.earnedUntilNothingLeftToBuy = {...log.earned};
        }
      }
      const next = player.sittings[nth + 1];
      const until = next
        ? start + day * DAY + next[0] * 3600
        : start + (day + 1) * DAY + player.sittings[0][0] * 3600;
      if (until < clock.wall) {
        throw new Error(`${name}: its sittings run into each other`);
      }
      away(until - clock.wall);
    }
    const shares = {};
    const sum = Object.keys(log.earned).reduce(
      (total, from) => total + log.earned[from] - (earnedAtDay[from] || 0),
      0,
    );
    for (const from of Object.keys(log.earned)) {
      shares[from] = (log.earned[from] - (earnedAtDay[from] || 0)) / sum;
    }
    earnedAtDay = {...log.earned};
    if (!log.doneAt || log.doneAt.day > day) {
      log.shares.push(shares);
    }
    log.trace.push({
      day: day + 1,
      all: state.allTime,
      pearls: state.pearls,
      care: state.care,
      level: state.level,
    });
  }
  endIdle();
  const rates = sim.rates(state);
  if (process.env.DETAIL) {
    const ranked = purchases(state, rates);
    console.log(
      `    [${name} ${seed}] n ${sim.fmt(state.n)} rate ${sim.fmt(rates.total)} tended ${state.care} ` +
        sim
          .speciesOf(state)
          .map(
            s =>
              `${s.id} ${state.counts[s.id]} ${fixed((100 * rates.per[s.id].out) / sim.speciesOf(state).reduce((a, k) => a + rates.per[k.id].out, 0), 0)}%`,
          )
          .join(', ') +
        ' | next: ' +
        ranked
          .slice(0, 6)
          .map(
            p =>
              `${p.isCare ? 'tend' : p.id} pays in ${fixed(p.payback / 60, 1)} min, costs ${fixed(p.price / rates.total, 1)} s`,
          )
          .join('; '),
    );
  }
  log.tendings = tendings;
  log.end = {
    ...stamp(),
    pearls: state.pearls,
    pearlMax: sim.pearlMax(state),
    unspent: sim.pearlsFree(state),
    upgradesLeft: sim.UPGRADES.filter(
      up => sim.upLevel(state, up.id) < up.max,
    ).map(up => up.id),
    springs: state.springs,
    level: state.level,
    creatures: sim.total(state),
    kinds: rates.kinds,
    rate: rates.total,
    allTime: state.allTime,
    achievements: sim.achCount(state),
    ofAchievements: sim.ACHIEVEMENTS.length,
    deedsLeft: sim.ACHIEVEMENTS.filter(deed => !state.ach[deed.id]).map(
      deed => deed.id,
    ),
    jelly: (state.visits || {}).jelly || 0,
    tides: state.tides,
  };
  return log;
}

const median = values => {
  const reached = values.filter(v => v !== null).sort((a, b) => a - b);
  return reached.length * 2 <= values.length
    ? null
    : reached[Math.floor((reached.length - 1) / 2)];
};
const fixed = (value, digits = 1) =>
  value === null || value === undefined ? '—' : value.toFixed(digits);

function report(name, runs) {
  const across = pick => median(runs.map(pick));
  const at = pick => {
    const day = across(run => pick(run)?.day ?? null);
    const open = across(run => pick(run)?.openHours ?? null);
    if (day === null) {
      return 'not reached';
    }
    const spent =
      open < 2
        ? `${fixed(open * 60, open < 1 / 6 ? 1 : 0)} min`
        : `${fixed(open)} h`;
    return `day ${fixed(day)}, ${spent} open`;
  };
  const player = PLAYERS[name];
  console.log(`\n== ${name}: ${JSON.stringify(player)}`);
  for (const {id} of sim.SPECIES) {
    console.log(`  first ${id.padEnd(8)} ${at(run => run.firsts[id])}`);
  }
  const most = Math.max(...runs.map(run => run.springs.length));
  const few = Math.min(...runs.map(run => run.springs.length));
  const shown = new Set([
    1,
    2,
    3,
    4,
    5,
    6,
    8,
    10,
    12,
    14,
    16,
    18,
    20,
    25,
    30,
    few,
  ]);
  for (const n of [...shown]
    .sort((a, b) => a - b)
    .filter(n => n >= 1 && n <= most)) {
    const gain = across(run => run.springs[n - 1]?.gain ?? null);
    const life = across(run => run.springs[n - 1]?.life ?? null);
    const pearls = across(run => run.springs[n - 1]?.pearls ?? null);
    console.log(
      `  spring tide ${String(n).padStart(2)}  ${at(run => run.springs[n - 1])}` +
        `  +${gain} -> ${pearls} pearls, life ${life === null ? '—' : sim.fmt(life)}` +
        `, ${runs[0].springs[n - 1]?.hab ?? ''} ${runs[0].springs[n - 1]?.kinds ?? ''} kinds, level ${runs[0].springs[n - 1]?.level ?? ''}`,
    );
  }
  const gaps = [];
  for (let n = 0; n < most; n++) {
    const gap = across(run =>
      run.springs[n]
        ? run.springs[n].openHours - (n ? run.springs[n - 1].openHours : 0)
        : null,
    );
    gaps.push(
      gap === null
        ? '—'
        : gap < 1
          ? fixed(gap * 60, 0) + 'm'
          : fixed(gap) + 'h',
    );
  }
  console.log(`  open time each spring tide took: ${gaps.join(' ')}`);
  const dayGaps = [];
  for (let n = 0; n < most; n++) {
    const gap = across(run =>
      run.springs[n]
        ? run.springs[n].day - (n ? run.springs[n - 1].day : 0)
        : null,
    );
    dayGaps.push(fixed(gap, 1));
  }
  console.log(`  days each spring tide took: ${dayGaps.join(' ')}`);
  const worst = {};
  for (const run of runs) {
    run.springs.forEach((spring, n) => {
      const sum = Object.values(spring.since).reduce((a, b) => a + b, 0);
      for (const [from, amount] of Object.entries(spring.since)) {
        if (!['tick', 'away', 'shore'].includes(from) && n > 0) {
          const share = (100 * amount) / sum;
          if (!worst[from] || share > worst[from].share) {
            worst[from] = {share, n: n + 1};
          }
        }
      }
    });
  }
  console.log(
    '  the most any one stage (after the first) got from: ' +
      Object.entries(worst)
        .map(([from, w]) => `${from} ${fixed(w.share, 0)}% (tide ${w.n})`)
        .join(', '),
  );
  console.log(
    `  pearls brought by seahorses (seed ${runs[0].seed}): ${runs[0].gifts}; crossings between shores: ${runs[0].crossings}`,
  );
  console.log(`  reef opens        ${at(run => run.reefAt)}`);
  console.log(`  nothing left      ${at(run => run.doneAt)}`);
  const end = runs[0].end;
  console.log(
    `  at the end (seed ${runs[0].seed}, day ${fixed(end.day)}): ` +
      `${end.pearls}/${end.pearlMax} pearls, ${end.springs} spring tides, ` +
      `level ${end.level}, ${end.kinds} kinds, ${end.creatures} creatures, ` +
      `${sim.fmt(end.rate)}/s, ${end.achievements}/${end.ofAchievements} deeds, ` +
      `upgrades not full: ${end.upgradesLeft.join(' ') || 'none'}; ` +
      `pearls unspent: ${end.unspent}; ` +
      `deeds not done: ${end.deedsLeft.join(' ') || 'none'}`,
  );
  const shareOf = (run, froms) =>
    (100 *
      run.shares.reduce(
        (sum, day) => sum + froms.reduce((a, from) => a + day[from], 0),
        0,
      )) /
    Math.max(1, run.shares.length);
  const each = pick => runs.map(run => fixed(pick(run))).join(' ');
  console.log(
    `  taps and bubbles caught, of a day's gathering, averaged over the days, each run: ${each(run => shareOf(run, ['tap', 'bubble']))}%` +
      `; with the bubbles the current brought: ${each(run => shareOf(run, ['tap', 'bubble', 'auto']))}%` +
      `; visitors: ${each(run => shareOf(run, ['visitor']))}%`,
  );
  console.log(
    `  each run: top reached on day ${runs.map(run => fixed(run.doneAt?.day)).join(' ')}` +
      `; spring tides ridden by then: ${runs.map(run => (run.doneAt ? run.springs.length : '—')).join(' ')}` +
      `; pearls from seahorses: ${runs.map(run => run.gifts).join(' ')}`,
  );
  waiting(runs);
  realTime(runs, shareOf);
  headline(name, runs, shareOf);
  if (process.env.DETAIL) {
    console.log(
      '  [life by 10 min] ' +
        runs[0].early.map(x => x.toExponential(2)).join(' '),
    );
    console.log(
      '  [life by day] ' +
        runs[0].trace
          .map(
            t =>
              `${t.day}:${t.all.toExponential(2)}/${t.pearls}p/L${t.level}/${t.care}`,
          )
          .join(' '),
    );
  }
  console.log(
    `  where a day's gathering came from, averaged over the days (seed ${runs[0].seed}): ` +
      Object.keys(runs[0].earned)
        .map(from => `${from} ${fixed(shareOf(runs[0], [from]), 0)}%`)
        .join(', '),
  );
}

function myWaiting(runs) {
  for (let i = 0; i < 5; i++) {
    const rows = runs.map(run => {
      const end = run.doneAt ? run.doneAt.day : run.end.day;
      const parts = [0, 1, 2, 3, 4].map(() => ({
        looked: 0,
        dead: 0,
        glances: 0,
        ok: 0,
      }));
      run.days.forEach((day, n) => {
        const q = Math.min(3, Math.floor((4 * n) / Math.max(1, end)));
        for (const part of [parts[q], parts[4]]) {
          part.looked += day.looked;
          part.dead += day.dead[i];
          part.glances += day.glances;
          part.ok += day.gOk[i];
        }
      });
      return {
        dead: parts.map(p => (p.looked ? (100 * p.dead) / p.looked : null)),
        ok: parts.map(p => (p.glances ? (100 * p.ok) / p.glances : null)),
      };
    });
    const mid = pick => fixed(median(rows.map(pick)), 0);
    console.log(
      `  MY dead time [${MEASURES[i]}] by quarter: ${[0, 1, 2, 3].map(q => mid(r => r.dead[q]) + '%').join(' ')}, all ${mid(r => r.dead[4])}%` +
        `; longest stretch min (runs): ${runs.map(run => fixed(run.myLongest[i] / 60, 0)).join(' ')}` +
        `; glances ok by quarter: ${[0, 1, 2, 3].map(q => mid(r => r.ok[q]) + '%').join(' ')}`,
    );
  }
}

function bigShares(run, i) {
  const end = run.doneAt ? run.doneAt.day : run.end.day;
  const parts = [0, 1, 2, 3, 4].map(() => ({
    looked: 0,
    dead: 0,
    glances: 0,
    ok: 0,
  }));
  run.days.forEach((day, n) => {
    if (n >= Math.ceil(end)) {
      return;
    }
    const q = Math.min(3, Math.floor((4 * n) / Math.max(1, end)));
    for (const part of [parts[q], parts[4]]) {
      part.looked += day.looked;
      part.dead += day.dead[i];
      part.glances += day.glances;
      part.ok += day.gOk[i];
    }
  });
  return {
    live: parts.map(p => (p.looked ? 100 - (100 * p.dead) / p.looked : null)),
    glances: parts.map(p => (p.glances ? (100 * p.ok) / p.glances : null)),
  };
}

function headline(name, runs, shareOf) {
  const list = pick => runs.map(pick);
  const show = (label, values, digits = 1) => {
    const got = values.filter(
      v => v !== null && v !== undefined && isFinite(v),
    );
    const sorted = [...got].sort((a, b) => a - b);
    const mid = median(
      values.map(v => (v === undefined || !isFinite(v) ? null : v)),
    );
    console.log(
      `  H ${label}: median ${fixed(mid, digits)}, range ${fixed(sorted[0], digits)}-${fixed(sorted[sorted.length - 1], digits)}` +
        ` (runs: ${values.map(v => fixed(v ?? null, digits)).join(' ')})`,
    );
  };
  console.log(`  H == ${name} (${runs.length} seeds)`);
  show(
    'top day',
    list(run => run.doneAt?.day ?? null),
  );
  show(
    'spring tides to the top',
    list(run => (run.doneAt ? run.springs.length : null)),
    0,
  );
  show(
    'first spring tide, min open',
    list(run => (run.springs[0] ? run.springs[0].openHours * 60 : null)),
    0,
  );
  show(
    'reef opens, day',
    list(run => run.reefAt?.day ?? null),
  );
  show('every kind met, day', list(lastKindDay));
  for (const day of [30, 60]) {
    if (runs[0].trace.length >= day) {
      show(
        `pearls on day ${day}`,
        list(run => run.trace[day - 1]?.pearls ?? null),
        0,
      );
    }
  }
  for (const id of ['otter', 'seal', 'coral', 'shark', 'dolphin', 'orca']) {
    show(
      `first ${id}, day`,
      list(run => run.firsts[id]?.day ?? null),
    );
  }
  const lookedHours = run =>
    run.days
      .slice(0, Math.ceil(run.doneAt ? run.doneAt.day : run.end.day))
      .reduce((a, d) => a + d.looked, 0) / 3600;
  show(
    'presses per hour looked at',
    list(
      run =>
        (run.pressesByDone ?? run.presses) / Math.max(1e-9, lookedHours(run)),
    ),
    0,
  );
  show(
    'hours looked at to the top',
    list(run => (run.doneAt ? run.doneAt.lookedHours : null)),
    0,
  );
  for (const [i, label] of [
    [0, 'T2 big within reach, % of time looked at'],
    [2, 'no-tending big within reach, %'],
    [
      4,
      `creature adding ${100 * BIG_KIND_SHARE}%+, room or full shell within reach, %`,
    ],
  ]) {
    const rows = runs.map(run => bigShares(run, i));
    for (let q = 0; q < 5; q++) {
      show(
        `${label} ${q < 4 ? 'Q' + (q + 1) : 'all'}`,
        rows.map(r => r.live[q]),
        0,
      );
    }
    show(
      `${label}: longest stretch without, min`,
      list(run => run.myLongest[i] / 60),
      0,
    );
    if (PLAYERS[name].every > 1) {
      for (let q = 0; q < 5; q++) {
        show(
          `${label}: glances that found one ${q < 4 ? 'Q' + (q + 1) : 'all'}`,
          rows.map(r => r.glances[q]),
          0,
        );
      }
    }
  }
  show(
    'visitors, % of income',
    list(run => shareOf(run, ['visitor'])),
    0,
  );
  show(
    'taps+bubbles (+auto), % of income',
    list(run => shareOf(run, ['tap', 'bubble', 'auto'])),
    1,
  );
  show(
    'time away, % of income',
    list(run => shareOf(run, ['away'])),
    0,
  );
  show(
    'seahorse pearls, % of pearls',
    list(run => (100 * run.gifts) / 2000),
    1,
  );
  show(
    'tendings bought',
    list(run => run.tendings.count),
    0,
  );
  show(
    'minutes open to rebuild the ridden shore to 90% of its output, tides 5 on, median per run',
    list(run => median(run.rebuilt.filter(r => r.n >= 5).map(r => r.min))),
    0,
  );
  show(
    'a tending added, %',
    list(run => (100 * run.tendings.sum) / Math.max(1, run.tendings.count)),
    2,
  );
}

function lastKindDay(run) {
  const days = sim.SPECIES.map(s => run.firsts[s.id]?.day ?? null);
  return days.includes(null) ? null : Math.max(...days);
}

function spread(values, digits = 1) {
  const got = values.filter(v => v !== null && v !== undefined && isFinite(v));
  if (got.length === 0) {
    return 'none';
  }
  const mean = got.reduce((a, b) => a + b, 0) / got.length;
  return (
    `least ${fixed(Math.min(...got), digits)}, mean ${fixed(mean, digits)}, ` +
    `most ${fixed(Math.max(...got), digits)}`
  );
}

function residentsTold(runs) {
  const hours = seconds => fixed(seconds / 3600);
  for (const run of runs) {
    const {molts, days, gaps, released} = run.res;
    console.log(
      `  M residents (eat ${RDIET}, ${RPORTION}${RPET ? ', petted' : ''}${RFEED ? ', fed by hand' : ''}), hatchings and molts: ` +
        (molts
          .map(
            m =>
              `${m.uid} ${m.to} day ${fixed(m.day)} (care ${m.gauge.care}, tends ${m.gauge.tends}, bubbles ${m.gauge.bubbles}, springs ${m.gauge.springs})`,
          )
          .join('; ') || 'none') +
        `; let go: ${released}`,
    );
    const sorted = [...gaps].sort((a, b) => a - b);
    const at = share => sorted[Math.floor((sorted.length - 1) * share)] ?? 0;
    const kept = days.filter(Boolean);
    const sum = pick => kept.reduce((total, d) => total + pick(d), 0);
    const age = sum(d => d.eating + d.asleep);
    console.log(
      `  M seconds open from sitting down or a meal to the next meal: median ${at(0.5)}, nine in ten within ${at(0.9)}, longest ${at(1)}; meals with the pool open ${sum(d => d.meals)}, of them while looked at ${sum(d => d.seen)}; eaten while away ${sum(d => d.awayAte)}`,
    );
    console.log(
      `  M of ${hours(age)} resident-hours of eating age open: asleep ${hours(sum(d => d.asleep))} h, making do ${hours(sum(d => d.makingDo))} h; waiting to molt ${hours(sum(d => d.ready))} h; open time with someone eating ${fixed((100 * sum(d => d.anyEating)) / Math.max(1, run.openFor), 0)}%; bought back after them ${run.restocks} creatures, presses that did nothing else ${run.restockPresses} of ${run.presses}`,
    );
    days.forEach((d, day) => {
      if (!d || !(day < 4 || day % 7 === 0 || process.env.RDAYS)) {
        return;
      }
      console.log(
        `  M day ${day}: ${d.meals} meals open (${Object.entries(d.eaten)
          .map(([id, n]) => `${id} ${n}`)
          .join(
            ', ',
          )}), ${d.awayAte} away; eating ${hours(d.eating)} h, making do ${hours(d.makingDo)} h, asleep ${hours(d.asleep)} h, ready ${hours(d.ready)} h; longest wait for a meal ${fixed(d.longestGap / 60)} min; least of the food taken ${d.least === Infinity ? 'none' : d.least}`,
      );
    });
  }
}

function realTime(runs, shareOf) {
  residentsTold(runs);
  const each = (pick, digits = 1) =>
    runs.map(run => fixed(pick(run), digits)).join(' ');
  const hourOf = run => (((run.born + ZONE * 60) % DAY) + DAY) % DAY;
  console.log(
    `  R each run begins (${ZONE} min east of UTC) on: ` +
      runs
        .map(
          run =>
            `${new Date((run.born + ZONE * 60) * 1000).toISOString().slice(0, 10)} ` +
            `at ${fixed(hourOf(run) / 3600, 1)} h, tide ${fixed(run.phi, 2)}`,
        )
        .join('; ') +
      ' (0 is low water, 0.5 high)',
  );
  console.log(
    `  R every kind met, day: ${spread(runs.map(lastKindDay))} (runs: ${each(lastKindDay)})`,
  );
  for (const day of [30, 60]) {
    if (runs[0].trace.length >= day) {
      const pearls = run => run.trace[day - 1]?.pearls ?? null;
      console.log(
        `  R pearls on day ${day}: ${spread(runs.map(pearls), 0)} (runs: ${each(pearls, 0)})`,
      );
    }
  }
  const days = runs.flatMap(run => run.days.filter(day => day && day.open));
  const share = test => (100 * days.filter(test).length) / days.length;
  console.log(
    `  R good water on the shore stood on, hours of a day's sittings: ${spread(
      days.map(day => day.good / 3600),
      2,
    )}, of ${fixed(days.reduce((a, day) => a + day.open, 0) / days.length / 3600, 2)} h open; ` +
      `days with none ${fixed(
        share(day => day.good === 0),
        0,
      )}%, ` +
      `with under a tenth of the sitting ${fixed(
        share(day => day.good < day.open / 10),
        0,
      )}%`,
  );
  console.log(
    `  R bubbles come in a day: ${spread(
      days.map(day => day.bubbles),
      0,
    )}; bubbles caught and brought by the current, of a day's gathering, each run: ` +
      `${each(run => shareOf(run, ['bubble', 'auto']))}%`,
  );
  console.log(
    `  R jellyfish came by, each run: ${runs.map(run => run.jellyCame).join(' ')}; ` +
      `met: ${runs.map(run => run.end.jelly).join(' ')}; ` +
      `high waters kept through: ${runs.map(run => run.end.tides).join(' ')}`,
  );
  console.log(
    '  R deeds, day earned: ' +
      DEEDS_WHOSE_DAY_IS_TOLD.map(
        id =>
          `${id} ${spread(runs.map(run => run.deeds[id]?.day ?? null))}` +
          ` (of ${runs.filter(run => run.deeds[id]).length}/${runs.length} runs)`,
      ).join('; '),
  );
  const tideOf = ([day]) => (100 * day.byClock) / day.clocked;
  const gatheredOf = day => (100 * day.got) / day.even;
  for (const [label, test] of [
    ['no tide upgrade', day => day.tideUp === 0],
    ['tide upgrade 1 to 3', day => day.tideUp > 0 && day.tideUp < 4],
    ['tide upgrade 4', day => day.tideUp >= 4],
  ]) {
    const some = days.filter(test);
    if (some.length) {
      console.log(
        `  R a day's tide against an even one, each second alike, ${label} (${some.length} days): ` +
          `${spread(
            some.map(day => tideOf([day])),
            0,
          )}%; by what each second gathered: ${spread(some.map(gatheredOf), 0)}%`,
      );
    }
  }
  for (const span of [5, 14]) {
    const windows = runs.flatMap(run => {
      const list = run.days.filter(day => day && day.open);
      return list
        .slice(span - 1)
        .map(
          (unused, i) =>
            list.slice(i, i + span).reduce((a, day) => a + tideOf([day]), 0) /
            span,
        );
    });
    if (windows.length) {
      console.log(
        `  R the same, each second alike, over ${span} days running: ${spread(windows, 0)}%`,
      );
    }
  }
  const overRun = run => {
    const list = run.days.filter(day => day && day.open);
    return list.reduce((a, day) => a + tideOf([day]), 0) / list.length;
  };
  console.log(
    `  R the same, each second alike, over a whole run, each run: ${each(overRun)}%`,
  );
  const week = runs.map(run => {
    const first = run.days.slice(0, 7).filter(Boolean);
    const sum = pick => first.reduce((a, day) => a + pick(day), 0);
    const looked = Math.max(
      1,
      sum(day => day.looked),
    );
    return {
      waited: (100 * sum(day => day.waited)) / looked,
      longest: Math.max(0, ...first.map(day => day.longest)) / 60,
      busy:
        (100 * sum(day => day.busy)) /
        Math.max(
          1,
          sum(day => day.glances),
        ),
    };
  });
  const weekly = (pick, digits = 0) =>
    spread(week.map(pick), digits) +
    ` (runs: ${week.map(w => fixed(pick(w), digits)).join(' ')})`;
  console.log(
    `  R the first week, time looked at with nothing to buy within ${WITHIN_REACH_S} s: ${weekly(w => w.waited)}%`,
  );
  console.log(
    `  R the first week, longest such wait, minutes looked at: ${weekly(w => w.longest)}`,
  );
  console.log(
    `  R the first week, glances that found something to buy or ride: ${weekly(w => w.busy)}%`,
  );
  console.log(
    `  R time open with a shore set aside hungry, each run: ${runs.map(run => fixed((100 * run.awayHungry) / Math.max(1, run.openFor))).join(' ')}%`,
  );
  for (const run of runs) {
    console.log(
      `  R kinds first met, day (${new Date((run.born + ZONE * 60) * 1000).toISOString().slice(5, 10)}): ` +
        sim.SPECIES.map(
          s => `${s.id} ${fixed(run.firsts[s.id]?.day ?? null)}`,
        ).join(', '),
    );
    console.log(
      `  R spring tides, day and pearls after: ` +
        run.springs.map(s => `${fixed(s.day)} ${s.pearls}`).join(', ') +
        `; the reef opens on day ${fixed(run.reefAt?.day ?? null)}` +
        `; tendings ${run.tendings.count}; presses ${run.presses}`,
    );
  }
  const mid = (n, pick) =>
    median(runs.map(run => run.hours[n]?.[pick] ?? null));
  for (let n = 0; n < 3; n++) {
    if (!runs.some(run => run.hours[n])) {
      break;
    }
    const life = mid(n, 'life');
    const rate = mid(n, 'rate');
    console.log(
      `  R after ${n + 1} h open: ${mid(n, 'kinds')} kinds met, ` +
        `${mid(n, 'creatures')} creatures, ` +
        `${life === null ? '—' : sim.fmt(life)} gathered, ` +
        `${rate === null ? '—' : sim.fmt(rate)}/s, ` +
        `${mid(n, 'bubbles')} bubbles come, ${mid(n, 'visitors')} visitors, ` +
        `${mid(n, 'presses')} presses, ${mid(n, 'springs')} spring tides, ` +
        `${mid(n, 'deeds')} deeds, ${fixed(mid(n, 'good'), 0)} min of good water, ` +
        `longest wait ${fixed(mid(n, 'wait'), 0)} min looked at`,
    );
  }
}

function waiting(runs) {
  myWaiting(runs);
  const rows = runs.map(run => {
    const last = run.doneAt ? run.doneAt.day : run.end.day;
    const parts = [0, 1, 2, 3, 4].map(() => ({
      looked: 0,
      waited: 0,
      glances: 0,
      busy: 0,
    }));
    run.days.forEach((day, n) => {
      const quarter = Math.min(3, Math.floor((4 * n) / Math.max(1, last)));
      for (const part of [parts[quarter], parts[4]]) {
        for (const key of Object.keys(part)) {
          part[key] += day[key];
        }
      }
    });
    return {
      waited: parts.map(p => (p.looked ? (100 * p.waited) / p.looked : null)),
      busy: parts.map(p => (p.glances ? (100 * p.busy) / p.glances : null)),
      longest: run.longestWait / 60,
      flatOut:
        (100 * run.secondsHandsCouldNotKeepUp) / Math.max(1, parts[4].looked),
      bought: run.bought,
    };
  });
  const mid = pick => fixed(median(rows.map(pick)), 0);
  const split = key =>
    [0, 1, 2, 3].map(q => mid(row => row[key][q]) + '%').join(' ') +
    `, all ${mid(row => row[key][4])}%` +
    ` (runs: ${rows.map(row => fixed(row[key][4], 0)).join(' ')})`;
  console.log(
    `  time looked at with nothing to buy within ${WITHIN_REACH_S} s, by quarter of the road: ${split('waited')}`,
  );
  console.log(
    `  longest such wait: ${mid(row => row.longest)} min looked at (runs: ${rows.map(row => fixed(row.longest, 0)).join(' ')})`,
  );
  console.log(
    `  time looked at pressing as fast as the hands go: ${mid(row => row.flatOut)}%`,
  );
  console.log(
    `  glances that found something to buy or ride, by quarter: ${split('busy')}`,
  );
  const tended = runs[0].tendings;
  console.log(
    `  a tending pressed added ${fixed((100 * tended.sum) / Math.max(1, tended.count), 2)}% to the pool's output on average (seed ${runs[0].seed})`,
  );
  console.log(
    FOLLOWS
      ? `  bought (seed ${runs[0].seed}): ${rows[0].bought.kind} creatures, ${rows[0].bought.care} tendings, ${rows[0].bought.room} times more room, in ${runs[0].presses} presses`
      : `  bought (seed ${runs[0].seed}): ${rows[0].bought.kind} presses for creatures, ${rows[0].bought.care} for tending, ${rows[0].bought.room} for room`,
  );
}

for (const p of Object.values(PLAYERS)) {
  if (process.env.MODE) {
    p.mode = Number(process.env.MODE);
  }
  if (process.env.NOTAP) {
    p.taps = 0;
  }
  if (process.env.NOCATCH) {
    p.catches = 0;
  }
  if (process.env.CATCH) {
    p.catches = Number(process.env.CATCH);
  }
  if (process.env.BUYS) {
    p.buys = Number(process.env.BUYS);
  }
  if (process.env.TAPS) {
    p.taps = Number(process.env.TAPS);
  }
}
if (!isMainThread) {
  parentPort.postMessage(
    play(workerData.name, workerData.seed, workerData.days, workerData.start),
  );
} else {
  const days = Number(process.argv[2]) || 30;
  const seeds = Number(process.argv[3]) || 5;
  const only = process.argv[4];
  const dates = Number(process.argv[5]) || 1;
  const upgradeCost = sim.UPGRADES.reduce((sum, up) => {
    let cost = 0;
    for (let level = 0; level < up.max; level++) {
      cost += sim.upCost(up.id, level);
    }
    return sum + cost;
  }, 0);
  console.log(
    `Up to ${days} days, ${seeds} seeds from ${dates} start date(s) ${STEP} day(s) apart, the first ${START}` +
      `${PHI === null ? '' : `, moved to sit down first near ${PHI} of a tide`}; ` +
      `figures are the median run unless they say otherwise.\n` +
      `Every upgrade together costs ${upgradeCost} pearls.`,
  );
  const playApart = (name, seed, start) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: {name, seed, days, start},
      });
      worker.once('message', resolve);
      worker.once('error', reject);
    });
  for (const name of Object.keys(PLAYERS)) {
    if (only && only !== name) {
      continue;
    }
    const runs = [];
    for (let nth = 0; nth < dates; nth++) {
      for (let seed = SEED0 + 1; seed <= SEED0 + seeds; seed++) {
        runs.push(playApart(name, seed, startOf(name, nth)));
      }
    }
    report(name, await Promise.all(runs));
  }
}
