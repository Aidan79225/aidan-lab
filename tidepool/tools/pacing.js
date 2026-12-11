/**
 * @fileoverview Plays the game by itself, as several kinds of player, and
 * says how long each stage took: a measure of the pace, not a test. It
 * drives the very rules and sitting the page and the mod do.
 *
 *   node tools/pacing.js [days=30] [seeds=5] [player] [dates=1]
 *
 * The pool keeps real time, so a player sits down at hours of the clock
 * and a run begins on a date: START (2026-01-05), in a zone ZONE minutes
 * east of UTC (480). With `dates` over one, every seed is played from that
 * many start dates, STEP days apart (1): the sea is fifty minutes later
 * each day and a fortnight brings it round, so one start date tells of one
 * place in that beat only, and the figures are the spread over all of them.
 * PHI=0 (or any share of a tide: 0 is low water, 0.5 high) moves the start
 * to the day, of the first fifteen, on which the player first sits down
 * nearest that point of the tide.
 *
 * The player here does what the "next step" line would say: buys what pays
 * for itself soonest, expands a full pool, spends pearls on the cheapest
 * upgrade, tends the shores when that pays soonest, rides the spring tide
 * when the shell is full, and crosses to a shore it has not seen or to the
 * one with something better to buy. A press is the button that follows
 * the advice (`Session.follow`): it buys what the line names, one thing
 * after another, until the nutrients in hand pay for nothing it would, the
 * tool taking each step itself so as to count it. With FOLLOW=0 a press
 * buys one, or up to the player's `mode` of the kind advised, as the pane's
 * x10 button does. STRAT=eager is a player who does not wait for the
 * advice: any kind the shore has none of is bought the moment it can be
 * paid for. FROM=file begins from a pool as it was kept (a save's JSON, or
 * one with the pool under `save.st`), read back by today's rules and taken
 * up at the run's first moment, with no time away. Where the nutrients came
 * from is one run's split, up to the moment nothing was left to buy; the
 * most any one stage between two spring tides got from taps, bubbles
 * caught, bubbles the current brought in (auto) and visitors is taken over
 * all runs.
 *
 * The residents are played too: while looked at the player hatches and
 * molts whatever is ready, sets each to eat RDIET (shell, fish, or mix:
 * every other one fish; shell unless said) and RPORTION (full or lean), pets
 * with RPET=1 and feeds by hand with RFEED=1 whenever it may, and lets the
 * eldest full-grown one go once more than RKEEP (2) are kept, so that an
 * egg comes. RES=0 leaves every egg unhatched, as the tool did before it
 * played them. The lines that begin `M` tell of them. A purchase that
 * buys back a creature a resident ate is a restocking: it is counted apart,
 * and is no part of what a glance found to do, so that the waits still
 * measure the pool's own pace. A wait for a meal is counted from sitting
 * down as well as from the meal before, and a wait the sitting's end cut
 * short is counted as far as it went, so a morning slept through is a
 * wait and not nothing.
 */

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

/**
 * Kinds of player. `sittings` are stretches of a day with the pool open,
 * each the hour of the player's clock it begins at and how many seconds it
 * lasts; outside them nobody is there and the rules pay for time away.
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
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    buys: 50,
  },
  // someone who does nothing else, three hours an evening from seven, two
  // presses a second
  keen: {
    sittings: [[19, 3 * 3600]],
    look: 1,
    every: 1,
    taps: 1,
    stirs: 0,
    mode: 10,
  },
  // the same, with slower hands: one purchase a second, and one bubble or
  // visitor in three missed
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
  // the same as it is likelier played: one purchase a second, and one
  // visitor or bubble in five missed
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
  // three ten-minute visits to the page a day: before work, at lunch and
  // after supper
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
  // five minutes at the page once a day, at lunch, and nothing else
  daily5: {
    sittings: [[12.5, 300]],
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
    mode: 10,
  },
  // the mod beside a working day: open nine to five, glanced at for half a
  // minute every ten, a prompt (one tap) every three minutes, work stirring
  // one press a second, as the pane's buttons go, on its x10 setting
  mod: {
    sittings: [[9, 8 * 3600]],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
  // the same beside a working night, nine in the evening to five in the
  // morning: the only one of these the jellyfish has all its hours with
  modNight: {
    sittings: [[21, 8 * 3600]],
    look: 30,
    every: 600,
    taps: 1 / 180,
    stirs: 10,
    buys: 1,
    mode: 10,
  },
  // five seconds on every hour of the clock: a look at every state of the
  // tide, and nearly all of it time away
  hourly5: {
    sittings: Array.from({length: 24}, (unused, hour) => [hour, 5]),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  // the same by someone who sleeps: seven in the morning to ten at night
  hourly5w: {
    sittings: Array.from({length: 16}, (unused, hour) => [7 + hour, 5]),
    look: 1,
    every: 1,
    taps: 0,
    stirs: 0,
    buys: 1,
  },
  // the mod nine to five, never touched but for five seconds on the hour:
  // how far idling goes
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
/**
 * FOLLOW=0 has the player press the shop's own buttons, a kind, the room
 * or the tending at a time; otherwise a press is the one that follows the
 * advice.
 */
const FOLLOWS = process.env.FOLLOW !== '0';
/** How the residents are played (see the head of this file). */
const RES = process.env.RES !== '0';
const RDIET = process.env.RDIET || 'shell';
const RPORTION = process.env.RPORTION || 'full';
const RPET = process.env.RPET === '1';
const RFEED = process.env.RFEED === '1';
const RKEEP = Number(process.env.RKEEP ?? 2);
/** A pool as it was kept, to begin from in place of a new one. */
const FROM = process.env.FROM || '';
const SEED0 = Number(process.env.SEED0 || 0);
/** The day the first run begins on, where its clock stands, and how far apart the start dates are. */
const START = process.env.START || '2026-01-05';
const ZONE = Number(process.env.ZONE ?? 480);
const STEP = Number(process.env.STEP || 1);
const PHI = process.env.PHI === undefined ? null : Number(process.env.PHI);
/** Deeds whose day is told: the tides kept through, and the fifth kind of visitor met. */
const DEEDS = ['tides_2', 'tides_14', 'tides_60', 'guests_5'];
/** The good part of the tide on each shore, as shares of it from low water. */
const GOOD = Object.fromEntries(sim.HABITATS.map(h => [h.id, h.good]));

/**
 * @param {string} name One of PLAYERS.
 * @param {number} nth Which start date, counted from 0.
 * @return {number} Midnight by the player's clock on the day that run
 *     begins, in seconds since 1970.
 */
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

/** Every shore's rates as they stand, the one stood on first. */
const shoresOf = state => [
  {hab: sim.habOf(state), r: sim.rates(state)},
  ...Object.keys(state.away || {}).map(hab => ({
    hab,
    r: sim.rates({...state, ...state.away[hab], hab}),
  })),
];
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
  const {count} = session.buy(purchase.id, process.env.KIND1 ? 1 : mode);
  last.bought = {id: purchase.id, count};
  return count > 0 ? 'kind' : '';
}

/**
 * The pool a run begins with: a new one, or with FROM the one kept in that
 * file, read back by today's rules and standing at the run's first moment.
 * @param {number} now Milliseconds.
 */
function firstPool(now) {
  if (!FROM) {
    return sim.newState(now);
  }
  const kept = JSON.parse(readFileSync(FROM, 'utf8'));
  const state = restoreState(kept.save ? kept.save.st : kept, now);
  standAt(state, now);
  return state;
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
 * @param {number} start Midnight by the player's clock on the first day,
 *     in seconds since 1970.
 * @return {!Object} What happened, and when.
 */
function play(name, seed, days, start) {
  const player = PLAYERS[name];
  tendings = {sum: 0, count: 0};
  // the pool is begun as the player first sits down
  const born = start + player.sittings[0][0] * 3600;
  const session = new Session(firstPool(born * 1000), chanceFrom(seed));
  session.keepTime(born * 1000, ZONE);
  const state = session.state;
  // seconds on the wall since 1970, and seconds with the pool open, and
  // looked at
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
    // the residents: every hatching and molt, with the gauges it was
    // settled by; by day, what they ate and how they spent the open time;
    // the seconds open between one meal and the next; and what was bought
    // back after them
    res: {molts: [], days: [], gaps: [], released: 0},
    restocks: 0,
    restockPresses: 0,
  };
  // creatures the residents ate that have not been bought back, by kind
  const owed = {};
  // seconds open since a meal fell, or since the player sat down with one
  // of eating age in the pool; null with none of eating age
  let sinceMeal = null;
  // a wait for a meal, ended by one or by the sitting's end
  const waited = () => {
    if (sinceMeal !== null && sinceMeal > 0) {
      const d = resDay();
      log.res.gaps.push(sinceMeal);
      d.longestGap = Math.max(d.longestGap, sinceMeal);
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
  // what the residents did with a second gone by, and with a look
  const residentsSecond = (events, isLooking) => {
    const d = resDay();
    const isOfAge = session.residents().some(r => R.eats(r) && !R.isReady(r));
    if (!isOfAge) {
      sinceMeal = null;
    } else {
      sinceMeal = sinceMeal === null ? 1 : sinceMeal + 1;
    }
    for (const event of events) {
      if (event.type !== 'residentAte') {
        continue;
      }
      d.meals++;
      d.seen += isLooking ? 1 : 0;
      d.eaten[event.id] = (d.eaten[event.id] || 0) + event.n;
      owed[event.id] = (owed[event.id] || 0) + event.n;
      waited();
      sinceMeal = 0;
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
          owed[fed] = (owed[fed] || 0) + 1;
        }
      }
    }
    const grown = session.residents().filter(R.isFinal);
    if (grown.length > RKEEP) {
      session.releaseResident(grown[0].uid, grown[0].form);
      log.res.released++;
    }
  };
  // seconds looked at since the player last had something to do
  let idle = 0;
  const today = () => {
    const day = Math.floor((clock.wall - born) / DAY);
    log.days[day] = log.days[day] || {
      // seconds open, and of those with the shore stood on at its good
      // time; bubbles come; what every shore made by the second, what it
      // would have with the tide evened out, and the one over the other
      // summed second by second; the tide upgrade's level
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
  // a wait is the part of an idle stretch with nothing to buy SOON
  const endIdle = () => {
    const waited = Math.max(0, idle - SOON);
    today().waited += waited;
    today().longest = Math.max(today().longest, waited);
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
  const luck = chanceFrom(seed + 1000);
  const catches = player.catches ?? 1;
  const buys = player.buys ?? 2;
  let tapsOwed = 0;
  let stirsOwed = 0;
  let buysOwed = 0;

  // what the real clock has to do with a second gone by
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
      const [from, until] = GOOD[hab];
      got += r.total;
      even += (r.total / r.tideMult) * (1 + (until - from) * (bonus - 1));
    }
    d.got += got;
    d.even += even;
    // a pool with nothing in it yet has no tide to tell of
    if (even > 0) {
      d.byClock += got / even;
      d.clocked++;
    }
    d.tideUp = up;
    if (shores[0].r.tideMult > 1) {
      d.good++;
      log.goodOpen++;
    }
    // a shore set aside keeps its hunger and its bloom as they were left:
    // one left hungry stays so until the player comes back to it
    log.openFor++;
    if (shores.slice(1).some(({r}) => r.kinds >= 2 && r.harmony < 0.999)) {
      log.awayHungry++;
    }
    for (const id of DEEDS) {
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
        wait: Math.max(log.longestWait, idle - SOON) / 60,
      });
    }
  };

  const second = isLooking => {
    let before = state.allTime;
    const events = session.advance(1);
    // bubbles the pool collects by itself are bubbles still, not the rate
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
      // one press does all the line advises, a thing at a time, as
      // `Session.follow` does; or one thing, as a button of the shop does
      let steps = 0;
      let stepsOwn = 0;
      for (; steps < (FOLLOWS ? MOST_FOLLOWED : 1); steps++) {
        const what = shop(session, FOLLOWS ? 1 : (player.mode ?? 1));
        if (!what) {
          break;
        }
        log.bought[what]++;
        const {id, count} = last.bought ?? {};
        if (what === 'kind' && owed[id] > 0) {
          // bought back after a resident: no part of the pool's own pace
          owed[id] = Math.max(0, owed[id] - count);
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
        // a kind to be bought back after a resident is not something new
        const list = purchases(state, r).filter(p => !(owed[p.id] > 0));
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
    const had = {...state.counts};
    const back = session.welcomeBack(seconds);
    resDay().awayAte += (back && back.ate) || 0;
    for (const id of Object.keys(had)) {
      if (state.counts[id] < had[id]) {
        owed[id] = (owed[id] || 0) + had[id] - state.counts[id];
      }
    }
    waited();
    sinceMeal = null;
    log.earned.away += state.allTime - before;
    // what a time away paid is no part of the pace the player gathers at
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
      // the pool is handed the moment as the player sits down; it keeps its
      // own time from there, a second at a time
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
          // what came after there was nothing left would drown the rest
          log.earnedByDone = {...log.earned};
        }
      }
      // away until the next sitting: what that pays is counted with the day
      // it follows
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

/** The day a run had met every kind there is; null when it never did. */
function lastKindDay(run) {
  const days = sim.SPECIES.map(s => run.firsts[s.id]?.day ?? null);
  return days.includes(null) ? null : Math.max(...days);
}

/** Least, mean and most of some figures, as words. */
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

/**
 * What the residents did in the runs: when each hatched and molted and by
 * what counts, how long the waits for a meal were (from sitting down or
 * from the meal before, to the next meal or the sitting's end), how the
 * hours of eating age were spent, what was bought back after them, and
 * some days one by one.
 */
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

/**
 * What the real clock did to the runs: where in the tide each began, how
 * much good water its sittings had, its bubbles, its jellyfish, the tides'
 * deeds, how far a day's gathering stood from an even tide's, and what the
 * first three hours open were like.
 */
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
      DEEDS.map(
        id =>
          `${id} ${spread(runs.map(run => run.deeds[id]?.day ?? null))}` +
          ` (of ${runs.filter(run => run.deeds[id]).length}/${runs.length} runs)`,
      ).join('; '),
  );
  // what the tide did to a day's sittings, against the same with the tide
  // evened out: 100% is a day the tide neither helped nor hurt. Each second
  // counted alike is the tide's own doing; counted by what it gathered, a
  // pool that grows through the day (most of all one rebuilt after a spring
  // tide) leans on its last hours, and swings wider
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
  // a day counts as much as any other: the last days gather many times
  // what the first did
  const overRun = run => {
    const list = run.days.filter(day => day && day.open);
    return list.reduce((a, day) => a + tideOf([day]), 0) / list.length;
  };
  console.log(
    `  R the same, each second alike, over a whole run, each run: ${each(overRun)}%`,
  );
  // the first week by itself: the days the pace must not let down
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
    `  R the first week, time looked at with nothing to buy within ${SOON} s: ${weekly(w => w.waited)}%`,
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
  // every run on a thread of its own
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
