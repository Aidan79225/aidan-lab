/**
 * @fileoverview Plays the game by itself, as several kinds of player, and
 * says how long each stage took: a measure of the pace, not a test. It
 * drives the very rules and sitting the page and the mod do.
 *
 *   node tools/pacing.js [days=30] [seeds=5]
 *
 * The player here does what the "next step" line would say: buys what pays
 * for itself soonest, expands a full pool, spends pearls on the cheapest
 * upgrade, and rides the spring tide when the shell is full (or a first one
 * brings three pearls). It stays on the first shore, and buys one at a time.
 * Where the nutrients came from is one run's split, up to the moment nothing
 * was left to buy; it swings widely from run to run.
 */

import {Session} from '../src/application/session.js';
import * as sim from '../src/domain/sim.js';

const DAY = 86400;
const FIRST_SPRING_PEARLS = 3;

/**
 * Kinds of player. `sittings` are stretches of a day, in seconds, with the
 * pool open; outside them nobody is there and the rules pay for time away.
 * Within a sitting the player looks at the pool for `look` seconds out of
 * every `every`; between looks it runs on unattended. `taps` are a second
 * while looking; `buys` are the most purchases a second and `catches` the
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
  keen: {sittings: [3 * 3600], look: 1, every: 1, taps: 1, stirs: 0},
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
  },
  // three ten-minute visits to the page a day
  casual: {sittings: [600, 600, 600], look: 1, every: 1, taps: 0.2, stirs: 0},
  // the mod beside a working day: open eight hours, glanced at for half a
  // minute every ten, a prompt (one tap) every three minutes, work stirring
  // one press a second, as the pane's buttons go
  mod: {
    sittings: [8 * 3600],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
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
  },
};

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

/** What one more of each kind would bring, the soonest to pay first. */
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
      const price = sim.price(state, id);
      return {
        id,
        price,
        payback: price / (lasting - rate),
        more: lasting - rate,
      };
    })
    .filter(purchase => purchase.more > 0)
    .sort((a, b) => a.payback - b.payback);
}

/** Spends nutrients as the next-step line would have it. One thing a call. */
function shop(session) {
  const state = session.state;
  if (sim.total(state) >= sim.cap(state)) {
    return session.expand();
  }
  const rate = sim.rates(state).total;
  const ranked = purchases(state, rate);
  if (ranked.length === 0) {
    return false;
  }
  const best = ranked[0];
  if (sim.canBuy(state, best.id)) {
    return sim.buy(state, best.id);
  }
  const wait = rate > 0 ? (best.price - state.n) / rate : Infinity;
  const sooner = ranked.find(
    purchase => sim.canBuy(state, purchase.id) && purchase.payback < wait,
  );
  return sooner ? sim.buy(state, sooner.id) : false;
}

/** Spends pearls on the cheapest upgrade within reach, while any is. */
function spendPearls(state) {
  for (;;) {
    const costOf = up => sim.upCost(up.id, sim.upLevel(state, up.id));
    const within = sim.UPGRADES.filter(up => sim.canUpgrade(state, up.id));
    if (within.length === 0) {
      return;
    }
    sim.upgrade(
      state,
      within.reduce((a, b) => (costOf(b) < costOf(a) ? b : a)).id,
    );
  }
}

function isSpringDue(state) {
  const isFirst =
    (state.springs || 0) === 0 &&
    sim.pearlsOnReset(state) >= FIRST_SPRING_PEARLS;
  return sim.isShellFull(state) || isFirst;
}

/**
 * @param {string} name One of PLAYERS.
 * @param {number} seed
 * @param {number} days How long to play for at most.
 * @return {!Object} What happened, and when.
 */
function play(name, seed, days) {
  const player = PLAYERS[name];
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
    earned: {tick: 0, tap: 0, bubble: 0, visitor: 0, away: 0},
  };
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

  const second = isLooking => {
    let before = state.allTime;
    // bubbles the pool collects by itself are bubbles still, not the rate
    const self = session
      .advance(1)
      .filter(event => event.type === 'driftCollected')
      .reduce((sum, event) => sum + event.amount, 0);
    log.earned.bubble += self;
    log.earned.tick += state.allTime - before - self;
    stirsOwed += player.stirs / 60;
    if (stirsOwed >= 1) {
      session.stir(Math.floor(stirsOwed));
      stirsOwed %= 1;
    }
    clock.wall++;
    clock.open++;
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
        session.greet();
      }
    }
    log.earned.visitor += state.allTime - before;
    before = state.allTime;
    for (tapsOwed += player.taps; tapsOwed >= 1; tapsOwed--) {
      session.tap();
    }
    log.earned.tap += state.allTime - before;
    for (let bought = 0; bought < buys; bought++) {
      if (!shop(session)) {
        break;
      }
    }
    spendPearls(state);
    if (isSpringDue(state)) {
      const at = stamp();
      const life = state.life;
      const level = state.level;
      const kinds = sim.rates(state).kinds;
      const gain = session.springTide();
      log.springs.push({...at, gain, pearls: state.pearls, life, level, kinds});
      spendPearls(state);
    }
    note();
  };

  const away = seconds => {
    const before = state.allTime;
    session.welcomeBack(seconds);
    log.earned.away += state.allTime - before;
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
        second(s % player.every < player.look);
        if (!log.doneAt && isDone()) {
          log.doneAt = stamp();
          // what came after there was nothing left would drown the rest
          log.earnedByDone = {...log.earned};
        }
      }
      away(apart);
    }
  }
  const rates = sim.rates(state);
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
    const spent = open < 2 ? `${fixed(open * 60, 0)} min` : `${fixed(open)} h`;
    return `day ${fixed(day)}, ${spent} open`;
  };
  const player = PLAYERS[name];
  console.log(`\n== ${name}: ${JSON.stringify(player)}`);
  for (const id of [
    'crab',
    'goby',
    'octopus',
    'lobster',
    'eel',
    'otter',
    'seal',
  ]) {
    console.log(`  first ${id.padEnd(8)} ${at(run => run.firsts[id])}`);
  }
  const most = Math.max(...runs.map(run => run.springs.length));
  for (const n of [1, 2, 3, 5, 8, 12, 16, 20, 30].filter(n => n <= most)) {
    const gain = across(run => run.springs[n - 1]?.gain ?? null);
    const life = across(run => run.springs[n - 1]?.life ?? null);
    const pearls = across(run => run.springs[n - 1]?.pearls ?? null);
    console.log(
      `  spring tide ${String(n).padStart(2)}  ${at(run => run.springs[n - 1])}` +
        `  +${gain} -> ${pearls} pearls, life ${life === null ? '—' : sim.fmt(life)}`,
    );
  }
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
  const earned = runs[0].earnedByDone ?? runs[0].earned;
  const all = Object.values(earned).reduce((a, b) => a + b, 0);
  console.log(
    '  where it came from: ' +
      Object.entries(earned)
        .map(([from, amount]) => `${from} ${fixed((100 * amount) / all, 0)}%`)
        .join(', '),
  );
}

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
for (const name of Object.keys(PLAYERS)) {
  if (only && only !== name) {
    continue;
  }
  const runs = [];
  for (let seed = 1; seed <= seeds; seed++) {
    runs.push(play(name, seed, days));
  }
  report(name, runs);
}
