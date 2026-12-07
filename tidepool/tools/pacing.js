/**
 * @fileoverview Plays the game by itself, as several kinds of player, and
 * says how long each stage took: a measure of the pace, not a test. It
 * drives the very rules and sitting the page and the mod do.
 *
 *   node tools/pacing.js [days=30] [seeds=5]
 *
 * The player here does what the "next step" line would say: buys what pays
 * for itself soonest, expands a full pool, spends pearls on the cheapest
 * upgrade, tends the shores when that pays soonest, rides the spring tide
 * when the shell is full, and crosses to a shore it has not seen or to the
 * one with something better to buy. A press buys one, or up to the player's `mode` of the kind advised, as the
 * pane's x10 button does. Where the nutrients came from is one run's split,
 * up to the moment nothing was left to buy; the most any one stage between
 * two spring tides got from taps, bubbles caught, bubbles the current
 * brought in (auto) and visitors is taken over all runs.
 */

import {Worker, isMainThread, parentPort, workerData} from 'worker_threads';

import {Session} from '../src/application/session.js';
import {
  bestSpending,
  isWithin,
  shoreAdvice,
  spendings,
} from '../src/presenter/next_step.js';
import * as sim from '../src/domain/sim.js';

const DAY = 86400;

/**
 * Kinds of player. `sittings` are stretches of a day, in seconds, with the
 * pool open; outside them nobody is there and the rules pay for time away.
 * Within a sitting the player looks at the pool for `look` seconds out of
 * every `every`; between looks it runs on unattended. `taps` are a second
 * while looking; `buys` are the most presses of a buy button a second, `mode`
 * how many of a kind one press buys at most, and `catches` the
 * share of bubbles and visitors not missed; `stirs` are a minute throughout a sitting, as Claude's
 * work makes them.
 */
const PLAYERS = {
  // no person: fifty purchases a second, the floor under every other figure
  machine: {
    sittings: [3 * 3600],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    buys: 50,
  },
  // someone who does nothing else, three hours a day, two presses a second
  keen: {sittings: [3 * 3600], look: 1, every: 1, taps: 1, stirs: 0, mode: 10},
  // the same, with slower hands: one purchase a second, and one bubble or
  // visitor in three missed
  keenSlow: {
    sittings: [3 * 3600],
    look: 1,
    every: 1,
    taps: 0.5,
    stirs: 0,
    buys: 1,
    catches: 0.67,
    mode: 10,
  },
  // the same as it is likelier played: one purchase a second, and one
  // visitor or bubble in five missed
  keenReal: {
    sittings: [3 * 3600],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    buys: 1,
    catches: 0.8,
    mode: 10,
  },
  // three ten-minute visits to the page a day
  casual: {
    sittings: [600, 600, 600],
    look: 1,
    every: 1,
    taps: 0.2,
    stirs: 0,
    buys: 1,
    mode: 10,
  },
  // five minutes at the page once a day, and nothing else
  daily5: {
    sittings: [300],
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
    mode: 10,
  },
  // the mod beside a working day: open eight hours, glanced at for half a
  // minute every ten, a prompt (one tap) every three minutes, work stirring
  // one press a second, as the pane's buttons go, on its x10 setting
  mod: {
    sittings: [8 * 3600],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
  hourly5: {
    sittings: Array(24).fill(5),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  hourly5w: {
    sittings: Array(16).fill(5),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  // the same, never touched once things are bought: how far idling goes
  modIdle: {
    sittings: [8 * 3600],
    look: 5,
    every: 3600,
    taps: 0,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
};

/**
 * How the player departs from the advice, to see what that is worth.
 * RIDE: when the spring tide is ridden, as a share of a full shell (0.25,
 * 0.5, 1, or 3 for a shell filled three times over). SHORE: `advice` goes
 * where the next-step line says, `stay` never leaves the first shore, `hop`
 * changes shore every HOP seconds of open time.
 */
const RIDE = Number(process.env.RIDE || 1);
const SHORE = process.env.SHORE || 'advice';
const HOP = Number(process.env.HOP || 120);
/** With something to buy this many seconds off, the player is not waiting. */
const SOON = 60;
/** The player's own pace is taken over about this many seconds looked at. */
const PACE_OVER = 300;
const STRAT = process.env.STRAT || '';
const TENDW = Number(process.env.TENDW || 1);
const PCT = Number(process.env.PCT || 0.03);
/** A big purchase counts when it is within this many seconds of the pool's own output (T2). */
const BIG_WITHIN = Number(process.env.BIG_WITHIN || 900);
const SEED0 = Number(process.env.SEED0 || 0);
/** A creature counts as worth having, for the fifth measure, when it adds this share of all output. */
const BIGKIND = Number(process.env.BIGKIND || 0.01);
const last = {gain: 0};
const THRS = [
  `T2 big (creature, room, full shell, or a tending adding ${100 * PCT}%+) within ${BIG_WITHIN / 60} min of the pool's own output`,
  'the same, at what the player has been gathering',
  `a creature, room or full shell only (no tending), within ${BIG_WITHIN / 60} min of the pool's own output`,
  "anything at all within 60 s, at the pool's own output",
  `a creature adding ${100 * BIGKIND}%+ of all output, a room or a full shell (no tending), within ${BIG_WITHIN / 60} min`,
];

/** A source of chance that gives the same run for the same seed. */
function chanceFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What the tendings pressed added to the pool's output, each, summed. */
let tendings = {sum: 0, count: 0};

/**
 * What can be bought, the one the next-step line would name first. A player
 * told to weigh tending differently (TENDW) or never to tend ranks them anew.
 */
function purchases(state, rates) {
  const ranked = spendings(state, rates);
  if (STRAT !== 'notend' && STRAT !== 'dear' && TENDW === 1) {
    return ranked;
  }
  return ranked
    .filter(
      purchase => !purchase.isCare || (STRAT !== 'notend' && STRAT !== 'dear'),
    )
    .map(purchase => ({
      ...purchase,
      payback: purchase.payback * (purchase.isCare ? TENDW : 1),
    }))
    .sort((a, b) => a.payback - b.payback);
}

/**
 * What the next-step line would have bought now; or what a player told to
 * buy only the cheapest thing, or only the dearest kind, buys instead.
 * @return {?Object} 'room' as {isRoom}, a purchase, or null for nothing.
 */
function choose(state, rates) {
  const ranked = purchases(state, rates);
  const within = purchase => isWithin(state, purchase);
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

/**
 * Spends nutrients as the next-step line would have it. One press a call.
 * @return {string} What was bought: '', 'kind', 'care' or 'room'.
 */
function shop(session, mode) {
  const state = session.state;
  const rates = sim.rates(state);
  const purchase = choose(state, rates);
  if (!purchase) {
    return '';
  }
  if (purchase.isRoom) {
    session.expand();
    last.gain = Infinity;
    return 'room';
  }
  last.gain = Math.max(last.gain, purchase.more / rates.total);
  if (!purchase.isCare) {
    last.kindGain = Math.max(
      last.kindGain || 0,
      purchase.more / sim.everyShore(state),
    );
  }
  if (purchase.isCare) {
    const count = session.tend(mode);
    const all = sim.everyShore(state);
    tendings.sum += (count * purchase.more) / all;
    tendings.count += count;
    last.careGain = Math.max(last.careGain, purchase.more / all);
    return count > 0 ? 'care' : '';
  }
  return session.buy(purchase.id, process.env.KIND1 ? 1 : mode).count > 0
    ? 'kind'
    : '';
}

/** Spends pearls on the cheapest upgrade within reach, while any is. */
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

/** A shore is only looked across to this often, and stayed on this long. */
const SHORE_LOOK = 20;
const SHORE_STAY = 120;

/**
 * The shore the next-step line would send the player to. A player told to
 * hop changes shore every so often instead; one told to stay never leaves
 * the first.
 */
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
    if (!other || clock.open - (clock.hopAt || 0) < HOP) {
      return null;
    }
    clock.hopAt = clock.open;
    return other.id;
  }
  if (
    clock.open - (clock.crossedAt || 0) < SHORE_STAY ||
    clock.open - (clock.shoreLookAt || 0) < SHORE_LOOK ||
    session.canGreet()
  ) {
    return null;
  }
  clock.shoreLookAt = clock.open;
  const spending = choose(state, sim.rates(state));
  const shore = shoreAdvice(state, clock.wall * 1000, spending);
  return shore ? shore.id : null;
}

/** Whether the player rides now: by default when the shell is full. */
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
    sim.pearlCap(state),
    sim.pearlMax(state) - state.pearls,
  );
  if (full <= 0) {
    return false;
  }
  // whoever waited past a full shell rides again for what it could not
  // hold, as long as that fills the next shell at once
  if (clock.isLate && sim.isShellFull(state)) {
    return true;
  }
  // nobody waits for more than all the pearls there are left to have
  const want = Math.max(
    1,
    Math.min(RIDE * full, sim.pearlMax(state) - state.pearls),
  );
  clock.isLate = RIDE > 1 && sim.pearlsWaiting(state) >= want;
  return sim.pearlsWaiting(state) >= want;
}

/**
 * @param {string} name One of PLAYERS.
 * @param {number} seed
 * @param {number} days How long to play for at most.
 * @return {!Object} What happened, and when.
 */
function play(name, seed, days) {
  const player = PLAYERS[name];
  tendings = {sum: 0, count: 0};
  const session = new Session(sim.newState(0), chanceFrom(seed));
  const state = session.state;
  // seconds on the wall, and of those with the pool open, and looked at
  const clock = {wall: 0, open: 0, looked: 0};
  const log = {
    name,
    seed,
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
    // by day: seconds looked at, seconds of those spent waiting, glances
    // and glances that found something to do
    days: [],
    longestWait: 0,
    trace: [],
    shares: [],
    early: [],
    myLongest: [0, 0, 0, 0, 0],
    stretch: [0, 0, 0, 0, 0],
    rebuilt: [],
    flatOut: 0,
  };
  // seconds looked at since the player last had something to do
  let idle = 0;
  const today = () => {
    const day = Math.floor(clock.wall / DAY);
    log.days[day] = log.days[day] || {
      looked: 0,
      waited: 0,
      glances: 0,
      busy: 0,
      dead: [0, 0, 0, 0, 0],
      gOk: [0, 0, 0, 0, 0],
    };
    return log.days[day];
  };
  // a wait is the part of an idle stretch with nothing to buy SOON
  const endIdle = () => {
    const waited = Math.max(0, idle - SOON);
    today().waited += waited;
    log.longestWait = Math.max(log.longestWait, waited);
    idle = 0;
  };
  let glanceDid = false;
  let gOk = [false, false, false, false, false];
  let pace = 0;
  let paceFrom = 0;
  let earnedAtSpring = {...log.earned};
  let earnedAtDay = {};
  const stamp = () => ({
    day: clock.wall / DAY,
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
  const luck = chanceFrom(seed + 1000);
  const catches = player.catches ?? 1;
  const buys = player.buys ?? 2;
  let tapsOwed = 0;
  let stirsOwed = 0;
  let buysOwed = 0;

  const second = isLooking => {
    let before = state.allTime;
    // bubbles the pool collects by itself are bubbles still, not the rate
    const self = session
      .advance(1)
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
    if (!isLooking) {
      return;
    }
    clock.looked++;
    before = state.allTime;
    for (const drift of [...session.drifts]) {
      // a bubble is reached for once, as it ripens; a slow hand may miss it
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
    last.gain = 0;
    last.careGain = 0;
    last.kindGain = 0;
    let gotKind = false;
    let didCare = false;
    // presses come at the player's rate: some players press less than once a second
    buysOwed = Math.min(Math.max(1, buys), buysOwed + buys);
    for (; pressed < Math.floor(buysOwed); pressed++) {
      const what = shop(session, player.mode ?? 1);
      if (!what) {
        break;
      }
      log.bought[what]++;
      log.presses++;
      if (what === 'care') {
        didCare = true;
      } else {
        gotKind = true;
      }
      did = true;
    }
    const hadPresses = Math.floor(buysOwed);
    buysOwed -= pressed;
    let big = false;
    // a second with every press used is one the hands could not keep up with
    log.flatOut += hadPresses > 0 && pressed >= hadPresses ? 1 : 0;
    big = spendPearls(state) > 0;
    did = big || did;
    if (isSpringDue(state, clock)) {
      did = true;
      big = true;
      const at = stamp();
      const life = state.life;
      const level = state.level;
      const kinds = sim.rates(state).kinds;
      // CHECK: RIDEWHERE=weak|tide|reef crosses before riding, so the tide washes that shore only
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
    // the shore to stand on, as the next-step line has it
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
      // T2: is a big purchase (a creature, room, a full shell, or a tending
      // adding PCT or more) bought now or within reach in BIG_WITHIN seconds?
      const bigNow = big || gotKind || (didCare && last.careGain >= PCT);
      const ok = [
        bigNow,
        bigNow,
        big || gotKind,
        did,
        big || (gotKind && last.kindGain >= BIGKIND),
      ];
      // what the player has been gathering a second, tide, bubbles and visitors and all, of late
      pace += (state.allTime - paceFrom - pace) / PACE_OVER;
      paceFrom = state.allTime;
      if (!(ok[0] && ok[1] && ok[2] && ok[3] && ok[4])) {
        const r = sim.rates(state);
        const within = (price, seconds, rate) =>
          price - state.n <= seconds * rate;
        const list = purchases(state, r);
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
              (!p.isCare || p.more / sim.everyShore(state) >= PCT) &&
              within(p.price, s, rate),
          );
        // every shore gathers into the same nutrients
        const income = sim.everyShore(state);
        ok[0] = ok[0] || bigAt(BIG_WITHIN, income);
        ok[1] = ok[1] || bigAt(BIG_WITHIN, Math.max(income, pace));
        ok[2] =
          ok[2] ||
          roomAt(BIG_WITHIN, income) ||
          canRide ||
          list.some(p => !p.isCare && within(p.price, BIG_WITHIN, income));
        ok[3] =
          ok[3] ||
          roomAt(SOON, income) ||
          canRide ||
          list.some(p => within(p.price, SOON, income));
        ok[4] =
          ok[4] ||
          roomAt(BIG_WITHIN, income) ||
          canRide ||
          list.some(
            p =>
              !p.isCare &&
              p.more / income >= BIGKIND &&
              within(p.price, BIG_WITHIN, income),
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
      idle++;
    }
  };

  const away = seconds => {
    const before = state.allTime;
    session.welcomeBack(seconds);
    log.earned.away += state.allTime - before;
    // what a time away paid is no part of the pace the player gathers at
    paceFrom = state.allTime;
    clock.wall += seconds;
  };

  const isDone = () =>
    state.pearls >= sim.pearlMax(state) &&
    !sim.UPGRADES.some(up => sim.canUpgrade(state, up.id));

  for (let day = 0; day < days && !log.doneAt; day++) {
    const apart =
      (DAY - player.sittings.reduce((a, b) => a + b, 0)) /
      player.sittings.length;
    for (const sitting of player.sittings) {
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
          // what came after there was nothing left would drown the rest
          log.earnedByDone = {...log.earned};
        }
      }
      away(apart);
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
  };
  return log;
}

/** The middle run's figure; null when most runs never got there. */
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
  for (const id of [
    'barnacle',
    'snail',
    'crab',
    'anemone',
    'goby',
    'octopus',
    'lobster',
    'eel',
    'otter',
    'seal',
    'coral',
    'clown',
    'lion',
    'ray',
    'shark',
    'dolphin',
    'orca',
  ]) {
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
      `upgrades not full: ${end.upgradesLeft.join(' ') || 'none'}`,
  );
  // a day's gathering is many times the day before's, so each day counts
  // the same: the share of each day's gathering, averaged over the days
  const shareOf = (run, froms) =>
    (100 *
      run.shares.reduce(
        (sum, day) => sum + froms.reduce((a, from) => a + day[from], 0),
        0,
      )) /
    Math.max(1, run.shares.length);
  // to a tenth, as the summary line has them: a whole number can round a run up to a limit it is under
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

/**
 * How much of the time looked at was spent waiting, with nothing to buy and
 * nothing coming within reach SOON, over each quarter of the road to the
 * top (or of the run, when the top was not reached); and how many glances
 * found something to do. One line per run, then the median.
 */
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
      `  MY dead time [${THRS[i]}] by quarter: ${[0, 1, 2, 3].map(q => mid(r => r.dead[q]) + '%').join(' ')}, all ${mid(r => r.dead[4])}%` +
        `; longest stretch min (runs): ${runs.map(run => fixed(run.myLongest[i] / 60, 0)).join(' ')}` +
        `; glances ok by quarter: ${[0, 1, 2, 3].map(q => mid(r => r.ok[q]) + '%').join(' ')}`,
    );
  }
}

/** One run's share of time looked at (or glances) that found a big purchase, by quarter and all. */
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

/**
 * The figures the targets ask for, one line each, every run's own and the
 * median and range: what out/FINAL.txt is gathered from.
 */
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
      `creature adding ${100 * BIGKIND}%+, room or full shell within reach, %`,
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
      flatOut: (100 * run.flatOut) / Math.max(1, parts[4].looked),
      bought: run.bought,
    };
  });
  const mid = pick => fixed(median(rows.map(pick)), 0);
  const split = key =>
    [0, 1, 2, 3].map(q => mid(row => row[key][q]) + '%').join(' ') +
    `, all ${mid(row => row[key][4])}%` +
    ` (runs: ${rows.map(row => fixed(row[key][4], 0)).join(' ')})`;
  console.log(
    `  time looked at with nothing to buy within ${SOON} s, by quarter of the road: ${split('waited')}`,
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
    `  bought (seed ${runs[0].seed}): ${rows[0].bought.kind} presses for creatures, ${rows[0].bought.care} for tending, ${rows[0].bought.room} for room`,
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
    play(workerData.name, workerData.seed, workerData.days),
  );
} else {
  const days = Number(process.argv[2]) || 30;
  const seeds = Number(process.argv[3]) || 5;
  const only = process.argv[4];
  const upgradeCost = sim.UPGRADES.reduce((sum, up) => {
    let cost = 0;
    for (let level = 0; level < up.max; level++) {
      cost += sim.upCost(up.id, level);
    }
    return sum + cost;
  }, 0);
  console.log(
    `Up to ${days} days, ${seeds} runs each; figures are the median run.\n` +
      `Every upgrade together costs ${upgradeCost} pearls.`,
  );
  // every run on a thread of its own
  const playApart = (name, seed) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: {name, seed, days},
      });
      worker.once('message', resolve);
      worker.once('error', reject);
    });
  for (const name of Object.keys(PLAYERS)) {
    if (only && only !== name) {
      continue;
    }
    const runs = [];
    for (let seed = SEED0 + 1; seed <= SEED0 + seeds; seed++) {
      runs.push(playApart(name, seed));
    }
    report(name, await Promise.all(runs));
  }
}
