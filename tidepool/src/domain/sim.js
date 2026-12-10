// Tide Pool — game rules. No DOM here, so the same file runs in the browser and in Node tests.
import {HIGH_WATER, TIDE_S, highsBegun, tidePhase} from './clock.js';
import {giftMult, newResidents} from './residents.js';

// Each consumer needs `need` of its prey per individual to be fully fed.
const SPECIES = [
  {id: 'algae', cost: 10, prod: 1, eats: null, need: 0},
  {id: 'barnacle', cost: 120, prod: 9, eats: 'algae', need: 3},
  {id: 'snail', cost: 1500, prod: 70, eats: 'algae', need: 4},
  {id: 'crab', cost: 2.2e4, prod: 600, eats: 'snail', need: 2},
  {id: 'anemone', cost: 3.5e5, prod: 6000, eats: 'barnacle', need: 4},
  {id: 'goby', cost: 6e6, prod: 7e4, eats: 'crab', need: 3},
  {id: 'starfish', cost: 1.1e8, prod: 9e5, eats: 'anemone', need: 2},
  {id: 'octopus', cost: 1e10, prod: 1.4e7, eats: 'goby', need: 3},
  {id: 'lobster', cost: 1.2e12, prod: 2.4e8, eats: 'starfish', need: 2},
  {id: 'eel', cost: 1.5e14, prod: 4.5e9, eats: 'octopus', need: 2},
  // The last kinds of each shore are priced for the weeks, not the day: tending and pearls make a pool
  // about ten times stronger every three days, and a kind is worth its price once the pool is strong
  // enough for it to pay for itself as soon as a tending does. The otter is met about day 4 and the
  // seal about day 12 by a pool open through a working day (docs/pacing.md).
  {id: 'otter', cost: 4e17, prod: 9e10, eats: 'lobster', need: 3},
  {id: 'seal', cost: 7.5e20, prod: 2e12, eats: 'eel', need: 2},
  // the reef: a second shore with a chain of its own. Its first three kinds are there the day it opens;
  // the nine after them are met a day or two apart, then a week and more, the orca about day 60.
  {id: 'coral', hab: 'reef', cost: 10, prod: 1, eats: null, need: 0},
  {id: 'urchin', hab: 'reef', cost: 150, prod: 11, eats: 'coral', need: 3},
  {id: 'shrimp', hab: 'reef', cost: 2e3, prod: 90, eats: 'coral', need: 4},
  {id: 'clown', hab: 'reef', cost: 4.8e24, prod: 3e13, eats: 'shrimp', need: 2},
  {
    id: 'trigger',
    hab: 'reef',
    cost: 1.8e25,
    prod: 6e13,
    eats: 'urchin',
    need: 4,
  },
  {id: 'lion', hab: 'reef', cost: 7e25, prod: 1e14, eats: 'clown', need: 3},
  {id: 'mantis', hab: 'reef', cost: 3e27, prod: 4e14, eats: 'urchin', need: 3},
  {id: 'ray', hab: 'reef', cost: 1.6e29, prod: 2e15, eats: 'mantis', need: 2},
  {id: 'grouper', hab: 'reef', cost: 2.1e31, prod: 1e16, eats: 'lion', need: 2},
  {id: 'shark', hab: 'reef', cost: 3e33, prod: 3e16, eats: 'ray', need: 2},
  {
    id: 'dolphin',
    hab: 'reef',
    cost: 2.3e36,
    prod: 1e17,
    eats: 'grouper',
    need: 3,
  },
  {id: 'orca', hab: 'reef', cost: 1e40, prod: 5e17, eats: 'shark', need: 2},
];
// What the last kinds of each shore cost and made under the rules before these (RULES 3 and earlier),
// where that was something else. A shore that holds any of them from then goes on by these figures
// until a spring tide washes it, so that nobody's creatures make more or less on the day the rules
// change than they did the day before. The otter and the seal make what they did and only cost more;
// they are here so that the pool shore that holds them is washed as the reef is (springTide).
const BEFORE = {
  otter: {cost: 2e16, prod: 9e10},
  seal: {cost: 5e17, prod: 2e12},
  clown: {cost: 3e4, prod: 800},
  trigger: {cost: 5e5, prod: 8e3},
  lion: {cost: 9e6, prod: 1e5},
  mantis: {cost: 1.6e8, prod: 1.3e6},
  ray: {cost: 1.4e10, prod: 2e7},
  grouper: {cost: 1.6e12, prod: 3.4e8},
  shark: {cost: 2e15, prod: 2e10},
  dolphin: {cost: 2.5e19, prod: 2e12},
  orca: {cost: 4e22, prod: 1e14},
};
for (const s of SPECIES) {
  s.hab = s.hab || 'tide';
}
// Each shore keeps its own creatures, size and decorations; nutrients, pearls and the book are shared.
// Both stand in one sea (clock.js) and do best while the tide is in: the pool for the third of a tide
// its water is high, the reef for the 45% of one that has high water in its middle.
// The reef opens with the tenth spring tide, about three weeks in for a pool open through a working day.
const HABITATS = [
  {id: 'tide', pearls: 0, good: HIGH_WATER},
  {id: 'reef', pearls: 650, good: [0.275, 0.725]},
];
// What the reef asked under the rules before these (RULES 3 and earlier): a pool that had as many has it.
const REEF_PEARLS_BEFORE = 250;
// The most pearls a pool holds, and how many more for each shore beyond the first.
const PEARL_MAX = 1200;
const PEARL_MAX_SHORE = 2800;
const HAB_BY_ID = Object.fromEntries(HABITATS.map(h => [h.id, h]));
const RUN = ['life', 'counts', 'level', 'bloom', 'decor', 'asBefore'];
const BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
const COST_GROWTH = 1.15;
const MILESTONES = [10, 25, 50, 100, 200, 300, 400];
const TIDE_BONUS = 1.5;
// Room is cheap and plentiful: a pool is held back by what its creatures cost, not by its size, so
// there is something to buy all the way up.
const MAX_LEVEL = 299; // seven and a half thousand places
// Pearls are counted over all the life the tides have ever carried off, whichever tide it was made in:
// to have earned p pearls takes PRESTIGE_AT * p^PEARL_POWER * e^(p / PEARL_SPAN) of it, so the first
// pearls come quickly and each later one takes a steady share more than the last.
// When a spring tide is ridden changes nothing.
const PRESTIGE_AT = 1.6e8;
const PEARL_POWER = 4.3;
const PEARL_SPAN = 50;
// Tending makes everything on every shore CARE_STEP stronger, for good: the spring tide leaves it be.
// A tending costs what the best shore made in CARE_SECONDS at its best: a second shore as good as the
// first has it come twice as often.
const CARE_STEP = 0.03;
const CARE_SECONDS = 3700;
// The rules a pool is kept by; a pool from before there was a mark was kept by the first. The fourth
// are the pace of weeks: the reef asks more pearls and the last kinds cost more.
const RULES = 4;
const OFFLINE_CAP = 4 * 3600;
const OFFLINE_RATE = 0.5;
const PEARL_BONUS = 0.02; // what each pearl adds to all output
const EXPAND_GROWTH = 1.5;
// What a press and a bubble are worth beside a second of the pool's own output, and how much of that
// each level of their upgrade adds. They are a bonus on what the creatures make, never the bulk of it.
const TAP_SHARE = 0.43;
const TAP_STEP = 0.3;
const DRIFT_SECONDS = 2.5;
const DRIFT_FLAT = 15; // what a bubble is worth to a pool that makes nothing
const DRIFT_STEP = 0.2;
const AUTO_SHARE = 0.05; // of a bubble, when the current brings it in by itself
const BLOOM_FILL = 40;
const BLOOM_DRAIN = 15;
const BLOOM_BONUS = 2; // seconds of everyone fed before the pool blooms
const ACH_BONUS = 0.02;

// What pearls buy. Each level costs base * grow^level.
const UPGRADES = [
  {id: 'tap', max: 5, base: 1, grow: 3}, // a tap is worth TAP_STEP more
  {id: 'drift', max: 5, base: 2, grow: 3}, // a drifting bubble DRIFT_STEP more
  {id: 'room', max: 5, base: 2, grow: 2}, // ten more places in the pool
  {id: 'cheap', max: 5, base: 3, grow: 2}, // creatures cost 5% less
  {id: 'tide', max: 4, base: 3, grow: 3}, // high tide is worth a quarter more
  // the last level of this one, of `bloom` and of `shells` costs more than any other: they are what the
  // pearls of the third month are for
  {id: 'harmony', max: 5, base: 4, grow: 3}, // each kind adds 5% more when all are fed
  {id: 'offline', max: 5, base: 2, grow: 2}, // four more hours of time away
  {id: 'start', max: 4, base: 2, grow: 4}, // a new pool starts with nutrients in hand
  {id: 'auto', max: 1, base: 25, grow: 1}, // drifting bubbles collect themselves
  {id: 'guests', max: 3, base: 40, grow: 2}, // visitors come a fifth sooner
  {id: 'bloom', max: 4, base: 50, grow: 2}, // a pool in bloom gives half as much again
  {id: 'shells', max: 3, base: 80, grow: 2}, // every visitor leaves one more shell
];
const VISIT_GAIN = 2.4;
// Visitors pass through on their own. Greeting one pays `gain` glowing bubbles' worth; some bring more.
const VISITORS = [
  {id: 'hermit', weight: 30, gain: VISIT_GAIN, shells: 1},
  {id: 'puffer', weight: 25, gain: VISIT_GAIN * 1.5, shells: 1},
  {id: 'turtle', weight: 20, gain: VISIT_GAIN * 2, shells: 2},
  {
    id: 'jelly',
    weight: 20,
    gain: VISIT_GAIN,
    shells: 2,
    night: true,
    bloom: true,
  },
  {id: 'seahorse', weight: 0.25, gain: VISIT_GAIN, shells: 3, pearl: 1},
];
// Things to arrange a shore with, paid for in the shells visitors leave. They change nothing but the view;
// each further copy of one costs its price again on top.
const DECOR = [
  {id: 'carpet', cost: 2},
  {id: 'red', cost: 2},
  {id: 'seiryu', cost: 3},
  {id: 'wood', cost: 4},
  {id: 'brain', cost: 5},
  {id: 'stag', cost: 6},
  {id: 'fan', cost: 8},
  {id: 'amphora', cost: 10},
  {id: 'air', cost: 12},
  {id: 'arch', cost: 15},
  {id: 'chest', cost: 20},
  {id: 'wreck', cost: 30},
];
const DECOR_MAX = 24;
const UP_BY_ID = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

// Things to have done: [what is counted, how much of it]. Each one adds ACH_BONUS to all output, for good.
const ACHIEVEMENTS = [
  ['algae', 50],
  ['algae', 100],
  ['algae', 200],
  ['total', 50],
  ['total', 100],
  ['total', 200],
  ['total', 300],
  ['fed', 4],
  ['fed', 8],
  ['fed', 12],
  ['bloom', 1],
  ['bloom', 10],
  // a day of tides, a week of them, a month
  ['tides', 2],
  ['tides', 14],
  ['tides', 60],
  ['taps', 100],
  ['taps', 1000],
  ['taps', 10000],
  ['drift', 10],
  ['drift', 100],
  ['drift', 500],
  ['spring', 1],
  ['spring', 5],
  ['spring', 20],
  ['pearls', 10],
  ['pearls', 100],
  ['pearls', 1000],
  ['level', 5],
  ['level', 10],
  ['level', 14],
  ['level', 25],
  ['level', 39],
  ['all', 1e9],
  ['all', 1e12],
  ['all', 1e15],
  ['all', 1e18],
  ['all', 1e24],
  ['all', 1e30],
  ['total', 500],
  ['total', 800],
  ['mile', 400],
  ['mile', 100],
  ['mile', 200],
  ['dex', 12],
  ['visit', 1],
  ['visit', 25],
  ['visit', 100],
  ['guests', 5],
  ['decor', 1],
  ['decor', 10],
  ['decor', 24],
  ['habs', 2],
  ['dex', 18],
  ['dex', 24],
].map(a => ({id: a[0] + '_' + a[1], kind: a[0], n: a[1]}));

function newState(now) {
  const counts = {};
  for (const s of SPECIES) {
    counts[s.id] = 0;
  }
  return {
    n: 10,
    life: 0,
    counts,
    level: 0,
    care: 0,
    last: now || 0,
    bloom: 0,
    // whether the shore's creatures are from the rules before these (BEFORE)
    asBefore: false,
    // these outlive a spring tide
    // the moment the pool is at, on the wall's clock: milliseconds since 1970, how many minutes east of
    // UTC the player's clock stands, and the high waters begun by then, each of which has been counted
    wall: now || 0,
    zone: 0,
    tideN: highsBegun(now || 0),
    hab: 'tide',
    away: {},
    habs: {},
    shells: 0,
    daily: {day: 0, streak: 0},
    pearls: 0,
    spent: 0,
    up: {},
    ach: {},
    best: {},
    tides: 0,
    taps: 0,
    driftsHit: 0,
    blooms: 0,
    springs: 0,
    carry: 0,
    gifts: 0,
    peak: {},
    allTime: 0,
    visits: {},
    decor: [],
    rules: RULES,
    // the residents, raised from an egg: a spring tide leaves them be
    res: newResidents(),
  };
}
const KEPT = [
  'rules',
  'refund',
  'notes',
  'wall',
  'zone',
  'tideN',
  'pearls',
  'spent',
  'up',
  'ach',
  'best',
  'tides',
  'taps',
  'driftsHit',
  'blooms',
  'springs',
  'gifts',
  'care',
  'peak',
  'allTime',
  'visits',
  'decor',
  'hab',
  'away',
  'habs',
  'shells',
  'daily',
  'res',
];
const upLevel = (st, id) => (st.up && st.up[id]) || 0;
const upCost = (id, level) =>
  UP_BY_ID[id].base * Math.pow(UP_BY_ID[id].grow, level);
const pearlsFree = st => st.pearls - (st.spent || 0);
const achCount = st => Object.keys(st.ach || {}).length;

const total = st => SPECIES.reduce((a, s) => a + st.counts[s.id], 0);
const capacity = level => 25 * (level + 1);
const cap = st => capacity(st.level) + 10 * upLevel(st, 'room');
const expandCost = level => Math.round(400 * Math.pow(EXPAND_GROWTH, level));
// what a kind costs and makes on the shore the player stands on
const kindOn = (st, id) => (st.asBefore && BEFORE[id]) || BY_ID[id];
const cost = (id, owned, kind = BY_ID[id]) =>
  Math.ceil(kind.cost * Math.pow(COST_GROWTH, owned));
// what the next one (or the one `ahead` after it) costs this player
const price = (st, id, ahead) =>
  Math.ceil(
    cost(id, st.counts[id] + (ahead || 0), kindOn(st, id)) *
      (1 - 0.05 * upLevel(st, 'cheap')),
  );
const milestoneMult = owned =>
  Math.pow(2, MILESTONES.filter(m => owned >= m).length);
const nextMilestone = owned => MILESTONES.find(m => owned < m) || null;
const habOf = st => st.hab || 'tide';
const speciesOf = st => SPECIES.filter(s => s.hab === habOf(st));
// how many times the shores have been tended, over all tides
const careLevel = st => st.care || 0;
const careMult = st => Math.pow(1 + CARE_STEP, careLevel(st));
// The good part of the tide on the shore the player stands on: whether it is now, how many seconds are
// left of whichever part it is, and how far through the tide the shore is, counted from where its good
// part ended, so that the good part comes last.
function phase(st) {
  const [from, until] = HAB_BY_ID[habOf(st)].good;
  const phi = tidePhase(st.wall || 0);
  const peak = phi >= from && phi < until;
  const next = peak ? until : phi < from ? from : from + 1;
  return {peak, left: (next - phi) * TIDE_S, p: (phi - until + 1) % 1};
}
const isHighTide = st => phase(st).peak;
// Counts the high waters begun by the pool's moment, each once: a clock set back counts none again.
function countTides(st) {
  const begun = highsBegun(st.wall);
  if (!(begun > st.tideN)) {
    return;
  }
  st.tides = (st.tides || 0) + begun - st.tideN;
  st.tideN = begun;
}
// Puts the pool at a moment of the wall's clock, in a zone so many minutes east of UTC. The rules read
// no clock themselves: whoever runs the pool hands the moment in.
function setMoment(st, ms, zone) {
  st.wall = ms;
  st.zone = zone;
  countTides(st);
}
const unlocked = (st, id) => {
  const list = speciesOf(st);
  const i = list.findIndex(s => s.id === id);
  return (
    i === 0 || (i > 0 && (st.counts[list[i - 1].id] > 0 || st.counts[id] > 0))
  );
};
const habOpen = (st, hab) => hab === 'tide' || !!(st.habs && st.habs[hab]);
// a shore is seen once the player has stood on it: where they are now, or one set aside
const habSeen = (st, hab) => habOf(st) === hab || !!(st.away && st.away[hab]);
const pearlMax = st =>
  PEARL_MAX +
  PEARL_MAX_SHORE *
    HABITATS.filter(h => h.id !== 'tide' && habOpen(st, h.id)).length;
// Opens whatever shore the pearls now reach, and returns the new ones.
function openHabitats(st) {
  const fresh = [];
  st.habs = st.habs || {};
  for (const h of HABITATS) {
    if (h.id !== 'tide' && !st.habs[h.id] && st.pearls >= h.pearls) {
      st.habs[h.id] = true;
      fresh.push(h.id);
    }
  }
  return fresh;
}
// For a pool kept by the rules before these: the reef is open to one that had the pearls it asked then,
// whether or not the pool had been looked at since they came.
function openHabitatsAsBefore(st) {
  st.habs = st.habs || {};
  if (st.pearls >= REEF_PEARLS_BEFORE) {
    st.habs.reef = true;
  }
}
// For a pool kept by the rules before these: each shore that holds a kind whose price or output has
// changed keeps the old figures (BEFORE) until a spring tide washes it. Done twice, it is done once.
function keepShoresAsBefore(st) {
  const holds = counts => Object.keys(BEFORE).some(id => counts[id] > 0);
  st.asBefore = holds(st.counts);
  for (const shore of Object.values(st.away || {})) {
    shore.asBefore = holds(shore.counts);
  }
}

const food = (st, id) => st.counts[id] * milestoneMult(st.counts[id]);
const demandOn = (st, id) =>
  SPECIES.reduce(
    (a, s) => a + (s.eats === id ? st.counts[s.id] * s.need : 0),
    0,
  );

// The most the best shore has ever made in a second, the tide left out: a second shore as good as
// the first makes tending come twice as often. A save from before that was kept has what the shore
// makes now.
const peakOf = st =>
  Math.max(0, ...Object.values(st.peak || {})) ||
  rates(st).total / rates(st).tideMult;
// what the next tending costs
const careCost = st => Math.ceil(CARE_SECONDS * peakOf(st));

// Prey is shared: if barnacles and snails together want more algae than exist, both go partly hungry.
function rates(st) {
  const demand = {};
  for (const s of SPECIES) {
    if (s.eats) {
      demand[s.eats] = (demand[s.eats] || 0) + st.counts[s.id] * s.need;
    }
  }
  const supply = {};
  // a thriving kind feeds more mouths: its milestones multiply the food it offers as well as what it makes
  for (const id of Object.keys(demand)) {
    supply[id] = demand[id] > 0 ? Math.min(1, food(st, id) / demand[id]) : 1;
  }

  let harmony = 1;
  let kinds = 0;
  for (const s of SPECIES) {
    if (st.counts[s.id] > 0) {
      kinds++;
    }
    if (s.eats && st.counts[s.id] > 0) {
      harmony = Math.min(harmony, supply[s.eats]);
    }
  }
  // A varied pool that is fully fed is worth more than the sum of its parts.
  const harmonyMult =
    1 +
    harmony * (0.1 + 0.05 * upLevel(st, 'harmony')) * Math.max(0, kinds - 1);
  const pearlMult = 1 + Math.min(st.pearls, pearlMax(st)) * PEARL_BONUS;
  const tideMult = isHighTide(st) ? TIDE_BONUS + 0.25 * upLevel(st, 'tide') : 1;
  const bloomMult =
    st.bloom >= 1 ? BLOOM_BONUS + 0.5 * upLevel(st, 'bloom') : 1;
  const achMult = 1 + ACH_BONUS * achCount(st);
  const resMult = giftMult(st);

  const per = {};
  let sum = 0;
  for (const s of SPECIES) {
    const fed = s.eats ? supply[s.eats] : 1;
    // hunger bites twice: a half-fed creature does a quarter of its work
    const out =
      st.counts[s.id] *
      kindOn(st, s.id).prod *
      milestoneMult(st.counts[s.id]) *
      fed *
      fed;
    per[s.id] = {fed, out};
    sum += out;
  }
  return {
    per,
    harmony,
    kinds,
    harmonyMult,
    pearlMult,
    tideMult,
    bloomMult,
    achMult,
    resMult,
    total:
      sum *
      harmonyMult *
      pearlMult *
      tideMult *
      bloomMult *
      achMult *
      resMult *
      careMult(st),
  };
}

// A shore set aside keeps working as it was left: the rates of each, by shore.
const awayRates = st =>
  Object.keys(st.away || {}).map(hab => ({
    hab,
    r: rates({...st, ...st.away[hab], hab}),
  }));
// What every shore makes in a second, taken together.
const everyShore = st =>
  awayRates(st).reduce((sum, shore) => sum + shore.r.total, rates(st).total);

// How long every shore together takes to gather so much, the tide turning as it will on each and all else
// staying as it is: a wait of hours spans high water and low, and the moment's rate would tell it wrong.
function secondsToGather(st, amount) {
  if (!(amount > 0)) {
    return 0;
  }
  const bonus = TIDE_BONUS + 0.25 * upLevel(st, 'tide');
  const shores = [{hab: habOf(st), r: rates(st)}, ...awayRates(st)].map(
    ({hab, r}) => ({good: HAB_BY_ID[hab].good, base: r.total / r.tideMult}),
  );
  const rateAt = phi =>
    shores.reduce(
      (sum, {good, base}) =>
        sum + base * (phi >= good[0] && phi < good[1] ? bonus : 1),
      0,
    );
  const edges = [...new Set(shores.flatMap(shore => shore.good))].sort(
    (a, b) => a - b,
  );
  // what a whole tide gathers, a part at a time from one turn to the next
  const parts = edges.map((edge, i) => {
    const next = i + 1 < edges.length ? edges[i + 1] : edges[0] + 1;
    return rateAt(((edge + next) / 2) % 1) * (next - edge) * TIDE_S;
  });
  const tide = parts.reduce((sum, part) => sum + part, 0);
  if (!(tide > 0)) {
    return Infinity;
  }
  const whole = Math.floor(amount / tide);
  let left = amount - whole * tide;
  let seconds = whole * TIDE_S;
  let phi = tidePhase(st.wall || 0);
  // the turns are walked by their place in the list, each part ending on a turn's own number: one worked
  // out again past the tide's end would fall a hair short of itself and leave a part of nothing
  let at = Math.max(
    0,
    edges.findIndex(edge => edge > phi),
  );
  for (let i = 0; i <= edges.length; i++) {
    const next = edges[at] > phi ? edges[at] : edges[at] + 1;
    const rate = rateAt(((phi + next) / 2) % 1);
    const span = (next - phi) * TIDE_S;
    if (rate * span >= left) {
      return seconds + left / rate;
    }
    left -= rate * span;
    seconds += span;
    phi = edges[at];
    at = (at + 1) % edges.length;
  }
  return seconds;
}

function earn(st, amount) {
  st.n += amount;
  st.life += amount;
  st.allTime = (st.allTime || 0) + amount;
}

// A pool of two kinds or more with every mouth fed comes into bloom, and
// stays in it only while that is so.
const blooms = r => r.kinds >= 2 && r.harmony >= 0.999;

function tick(st, dt) {
  const r = rates(st);
  const shores = [{hab: habOf(st), r}, ...awayRates(st)];
  earn(st, shores.reduce((sum, shore) => sum + shore.r.total, 0) * dt);
  st.peak = st.peak || {};
  for (const shore of shores) {
    st.peak[shore.hab] = Math.max(
      st.peak[shore.hab] || 0,
      shore.r.total / shore.r.tideMult,
    );
  }
  // a pool where every mouth is fed slowly comes into bloom; hunger undoes it faster
  const was = st.bloom || 0;
  st.bloom = blooms(r)
    ? Math.min(1, was + dt / BLOOM_FILL)
    : Math.max(0, was - dt / BLOOM_DRAIN);
  if (was < 1 && st.bloom >= 1) {
    st.blooms = (st.blooms || 0) + 1;
  }
  // the pool's moment moves on by itself, so a pool nobody hands the time to still has its day and tide
  st.wall += dt * 1000;
  countTides(st);
}

function canBuy(st, id) {
  return unlocked(st, id) && total(st) < cap(st) && st.n >= price(st, id);
}
function buy(st, id) {
  if (!canBuy(st, id)) {
    return false;
  }
  st.n -= price(st, id);
  st.counts[id]++;
  st.best[id] = Math.max(st.best[id] || 0, st.counts[id]);
  return true;
}
// Tending takes no place in the pool; there has to be a pool to tend.
function canTend(st) {
  return total(st) > 0 && st.n >= careCost(st);
}
function tend(st) {
  if (!canTend(st)) {
    return false;
  }
  st.n -= careCost(st);
  // every shore is the stronger for it at once, and so is its best
  st.peak = st.peak || {};
  for (const hab of Object.keys(st.peak)) {
    st.peak[hab] *= 1 + CARE_STEP;
  }
  st.care = careLevel(st) + 1;
  return true;
}
function canExpand(st) {
  return st.level < MAX_LEVEL && st.n >= expandCost(st.level);
}
function expand(st) {
  if (!canExpand(st)) {
    return false;
  }
  st.n -= expandCost(st.level);
  st.level++;
  return true;
}

// The flat part, which is all an empty pool has, doubles with each level as before; the share of the
// shores' output only grows by a step. A press, a bubble and a visitor are counted on every shore.
const tapValue = st =>
  Math.pow(2, upLevel(st, 'tap')) +
  everyShore(st) * TAP_SHARE * (1 + TAP_STEP * upLevel(st, 'tap'));
const driftValue = st =>
  DRIFT_FLAT * Math.pow(2, upLevel(st, 'drift')) +
  everyShore(st) * DRIFT_SECONDS * (1 + DRIFT_STEP * upLevel(st, 'drift'));
// `share` is what part of a full tap it is: taps closer together than the session allows share one
function tap(st, share) {
  const v = tapValue(st) * (share === undefined ? 1 : share);
  earn(st, v);
  st.taps = (st.taps || 0) + 1;
  return v;
}
// `share` is what part of the bubble is had: one the current carries in by itself is worth less
function collect(st, share) {
  const v = driftValue(st) * (share || 1);
  earn(st, v);
  st.driftsHit = (st.driftsHit || 0) + 1;
  return v;
}

const decorOwned = (st, id) => (st.decor || []).filter(d => d.id === id).length;
const decorPrice = (st, id) =>
  DECOR.find(d => d.id === id).cost * (1 + decorOwned(st, id));
const canDecorate = (st, id) =>
  (st.decor || []).length < DECOR_MAX && (st.shells || 0) >= decorPrice(st, id);
// x across the pool, y down the sand, both 0..1; f is whether it has been turned around
function decorate(st, id) {
  if (!canDecorate(st, id)) {
    return -1;
  }
  st.shells -= decorPrice(st, id);
  st.decor = st.decor || [];
  st.decor.push({id, x: 0.5, y: 0.5, f: 0});
  return st.decor.length - 1;
}
function undecorate(st, id) {
  for (let i = st.decor.length - 1; i >= 0; i--) {
    if (st.decor[i].id === id) {
      st.decor.splice(i, 1);
      return true;
    }
  }
  return false;
}
// Once a day there are shells waiting, more for each day in a row up to a week. `day` is a count of days.
function claimDaily(st, day) {
  const d = st.daily || {day: 0, streak: 0};
  if (day <= d.day) {
    return null;
  }
  const streak = day === d.day + 1 ? Math.min(7, d.streak + 1) : 1;
  const shells = 1 + streak;
  st.daily = {day, streak};
  st.shells = (st.shells || 0) + shells;
  return {streak, shells};
}
function visit(st, id) {
  const v = VISITORS.find(q => q.id === id);
  const n = driftValue(st) * v.gain;
  earn(st, n);
  if (v.pearl) {
    // a pearl that is given is not one the shores' life has paid for
    const given = Math.min(pearlMax(st), st.pearls + v.pearl) - st.pearls;
    st.pearls += given;
    st.gifts = (st.gifts || 0) + given;
  }
  const shells = v.shells + upLevel(st, 'shells');
  st.shells = (st.shells || 0) + shells;
  if (v.bloom && rates(st).kinds >= 2) {
    if (st.bloom < 1) {
      st.blooms = (st.blooms || 0) + 1;
    }
    st.bloom = 1;
  }
  st.visits = st.visits || {};
  st.visits[id] = (st.visits[id] || 0) + 1;
  return {n, pearl: v.pearl || 0, bloom: !!v.bloom, shells};
}
function canUpgrade(st, id) {
  const l = upLevel(st, id);
  return l < UP_BY_ID[id].max && pearlsFree(st) >= upCost(id, l);
}
function upgrade(st, id) {
  if (!canUpgrade(st, id)) {
    return false;
  }
  st.spent = (st.spent || 0) + upCost(id, upLevel(st, id));
  st.up[id] = upLevel(st, id) + 1;
  return true;
}

function achValue(st, kind) {
  switch (kind) {
    case 'algae':
      return st.counts.algae;
    case 'total':
      return total(st);
    case 'fed': {
      const r = rates(st);
      return r.harmony >= 0.999 ? r.kinds : 0;
    }
    case 'bloom':
      return st.blooms || 0;
    case 'tides':
      return st.tides || 0;
    case 'taps':
      return st.taps || 0;
    case 'drift':
      return st.driftsHit || 0;
    case 'spring':
      return st.springs || 0;
    case 'pearls':
      return st.pearls;
    case 'level':
      return st.level;
    case 'all':
      return st.allTime || 0;
    case 'mile':
      return Math.max(...SPECIES.map(s => st.counts[s.id] || 0));
    case 'visit':
      return Object.values(st.visits || {}).reduce((a, b) => a + b, 0);
    case 'guests':
      return Object.keys(st.visits || {}).length;
    case 'decor':
      return (st.decor || []).length;
    case 'habs':
      return HABITATS.filter(h => habOpen(st, h.id)).length;
    case 'dex':
      return SPECIES.filter(s => (st.best[s.id] || 0) > 0).length;
  }
  return 0;
}
// Marks whatever has just been achieved and returns it.
function checkAchievements(st) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (!st.ach[a.id] && achValue(st, a.kind) >= a.n) {
      st.ach[a.id] = true;
      fresh.push(a);
    }
  }
  return fresh;
}

// The shell only holds so many new pearls at a time; each spring tide you ride lets it hold ten more.
const pearlCap = st => 20 + 10 * (st.springs || 0);
// The life a spring tide here would turn into pearls: what earlier tides carried over, on any shore,
// and what this shore has made since its last one.
const lifeWaiting = st => (st.carry || 0) + st.life;
// The life it takes to have earned so many pearls, from none.
const lifeFor = pearls =>
  PRESTIGE_AT * Math.pow(pearls, PEARL_POWER) * Math.exp(pearls / PEARL_SPAN);
// The pearls the shores' life has paid for; those a visitor gave are beside the count.
const pearlsEarned = st => st.pearls - (st.gifts || 0);
// What the life waiting comes to in pearls, were the shell to hold them all.
function pearlsWaiting(st) {
  const earned = pearlsEarned(st);
  const life = lifeFor(earned) + lifeWaiting(st);
  // the most pearls that much life pays for: lifeFor only ever grows, so halve the span it lies in
  let low = earned;
  let high = earned + pearlMax(st) + 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (lifeFor(mid) <= life * (1 + 1e-12)) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return low - earned;
}
const pearlsOnReset = st =>
  Math.max(
    0,
    Math.min(pearlCap(st), pearlMax(st) - st.pearls, pearlsWaiting(st)),
  );
// A tide can be ridden for a single pearl: what it washes away is soon grown again, and the tending stays.
const canRide = st => pearlsOnReset(st) >= 1;
// Whether a spring tide now would bring all the pearls one can ever bring
// as things stand: waiting longer would add nothing.
const isShellFull = st => {
  const gain = pearlsOnReset(st);
  return gain >= 1 && gain >= Math.min(pearlCap(st), pearlMax(st) - st.pearls);
};
function springTide(st) {
  const gain = pearlsOnReset(st);
  if (gain < 1) {
    return 0;
  }
  const fresh = newState(st.last);
  for (const k of KEPT) {
    fresh[k] = st[k];
  }
  if (st.asBefore) {
    // a shore kept as before made what none will make at today's prices for weeks: its best goes with
    // it, so that a tending costs what the shores that are left can pay for
    fresh.peak = {...st.peak};
    delete fresh.peak[habOf(st)];
  }
  fresh.pearls = st.pearls + gain;
  // the life the shell had no room for waits for the next tide
  const earned = pearlsEarned(st);
  fresh.carry = Math.max(
    0,
    lifeWaiting(st) - (lifeFor(earned + gain) - lifeFor(earned)),
  );
  fresh.springs = (st.springs || 0) + 1;
  if (upLevel(st, 'start')) {
    fresh.n = 10 * Math.pow(100, upLevel(st, 'start'));
  }
  Object.assign(st, fresh);
  return gain;
}

// Go to another shore. This one is set aside as it is and keeps working, and the other is found as it
// was left; the nutrients come along.
function switchTo(st, hab, now) {
  if (hab === habOf(st) || !habOpen(st, hab)) {
    return -1;
  }
  st.away = st.away || {};
  // none of the nutrients stay behind; an older game that still keeps them by shore finds none here, not
  // a missing number
  const stash = {last: now, n: 0};
  for (const k of RUN) {
    stash[k] = st[k];
  }
  st.away[habOf(st)] = stash;
  const fresh = newState(now);
  const next = st.away[hab] || {
    life: 0,
    counts: fresh.counts,
    level: 0,
    bloom: 0,
    decor: [],
    asBefore: false,
    last: 0,
  };
  delete st.away[hab];
  for (const k of RUN) {
    st[k] = next[k];
  }
  // a shore set aside before there was such a mark has none
  stash.asBefore = !!stash.asBefore;
  st.asBefore = !!next.asBefore;
  // a shore set aside before nutrients were shared still has its own: they join the rest
  st.n += next.n || 0;
  st.hab = hab;
  return 0;
}

// Time away pays at a reduced, capped rate with the tide left out, on every shore. It asks only how
// long: the pool's moment is not moved here.
function offline(st, seconds) {
  const t = Math.max(
    0,
    Math.min(seconds, OFFLINE_CAP * (1 + upLevel(st, 'offline'))),
  );
  if (t < 60) {
    return 0;
  }
  const still = [{r: rates(st)}, ...awayRates(st)].reduce(
    (sum, shore) => sum + shore.r.total / shore.r.tideMult,
    0,
  );
  const gained = still * t * OFFLINE_RATE;
  earn(st, gained);
  return gained;
}

const SUFFIX = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
  'Ud',
  'Dd',
  'Td',
  'Qad',
  'Qid',
  'Sxd',
  'Spd',
  'Ocd',
  'Nod',
  'Vg',
  'Uvg',
  'Dvg',
  'Tvg',
];
function fmt(x) {
  if (!isFinite(x)) {
    return '∞';
  }
  if (x < 1000) {
    return x < 10 && x % 1 ? x.toFixed(1) : String(Math.floor(x));
  }
  const e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(x) / 3));
  const v = x / Math.pow(1000, e);
  return (
    (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) +
    SUFFIX[e]
  );
}

export {
  RULES,
  SPECIES,
  BY_ID,
  MILESTONES,
  TIDE_BONUS,
  KEPT,
  MAX_LEVEL,
  PRESTIGE_AT,
  UPGRADES,
  ACHIEVEMENTS,
  VISITORS,
  visit,
  claimDaily,
  DECOR,
  DECOR_MAX,
  decorOwned,
  decorPrice,
  canDecorate,
  decorate,
  undecorate,
  ACH_BONUS,
  BLOOM_BONUS,
  OFFLINE_CAP,
  AUTO_SHARE,
  PEARL_BONUS,
  CARE_STEP,
  CARE_SECONDS,
  careLevel,
  careMult,
  careCost,
  peakOf,
  everyShore,
  secondsToGather,
  canTend,
  tend,
  lifeWaiting,
  lifeFor,
  pearlsWaiting,
  pearlsEarned,
  canRide,
  newState,
  total,
  capacity,
  cap,
  expandCost,
  cost,
  price,
  milestoneMult,
  nextMilestone,
  isHighTide,
  unlocked,
  rates,
  tick,
  canBuy,
  buy,
  canExpand,
  expand,
  tapValue,
  driftValue,
  tap,
  collect,
  earn,
  pearlsOnReset,
  pearlCap,
  pearlMax,
  isShellFull,
  blooms,
  HABITATS,
  habOf,
  habOpen,
  habSeen,
  openHabitats,
  openHabitatsAsBefore,
  keepShoresAsBefore,
  kindOn,
  speciesOf,
  phase,
  setMoment,
  switchTo,
  springTide,
  offline,
  fmt,
  food,
  demandOn,
  upLevel,
  upCost,
  pearlsFree,
  canUpgrade,
  upgrade,
  achCount,
  achValue,
  checkAchievements,
};
