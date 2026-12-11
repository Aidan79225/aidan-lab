import {HIGH_WATER, TIDE_S, highsBegun, tidePhase} from './clock.js';
import {giftMult, newResidents} from './residents.js';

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
  {id: 'otter', cost: 4e17, prod: 9e10, eats: 'lobster', need: 3},
  {id: 'seal', cost: 7.5e20, prod: 2e12, eats: 'eel', need: 2},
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
const KINDS_BEFORE_PACE_OF_WEEKS = {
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
const REEF_GOOD = [0.275, 0.725];
const HABITATS = [
  {id: 'tide', pearls: 0, good: HIGH_WATER},
  {id: 'reef', pearls: 650, good: REEF_GOOD},
];
const REEF_PEARLS_BEFORE = 250;
const PEARL_MAX = 1200;
const PEARL_MAX_PER_EXTRA_SHORE = 2800;
const HAB_BY_ID = Object.fromEntries(HABITATS.map(h => [h.id, h]));
const SHORE_FIELDS = ['life', 'counts', 'level', 'bloom', 'decor', 'asBefore'];
const BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
const COST_GROWTH = 1.15;
const MILESTONES = [10, 25, 50, 100, 200, 300, 400];
const TIDE_BONUS = 1.5;
const MAX_LEVEL = 299;
const PEARL_LIFE_SCALE = 1.6e8;
const PEARL_POWER = 4.3;
const PEARL_SPAN = 50;
const CARE_STEP = 0.03;
const CARE_SECONDS = 3700;
const RULES = 4;
const SECONDS_PER_HOUR = 3600;
const MS_PER_SECOND = 1000;
const OFFLINE_CAP_SECONDS = 4 * SECONDS_PER_HOUR;
const OFFLINE_RATE = 0.5;
const OFFLINE_LEAST_SECONDS = 60;
const PEARL_BONUS = 0.02;
const EXPAND_GROWTH = 1.5;
const TAP_SHARE = 0.43;
const TAP_STEP = 0.3;
const DRIFT_WORTH_SECONDS = 2.5;
const DRIFT_FLAT = 15;
const DRIFT_STEP = 0.2;
const AUTO_SHARE = 0.05;
const BLOOM_FILL_SECONDS = 40;
const BLOOM_DRAIN_SECONDS = 15;
const BLOOM_BONUS = 2;
const ACH_BONUS = 0.02;
const FULLY_FED = 0.999;
const PLACES_PER_LEVEL = 25;
const EXPAND_BASE = 400;
const START_NUTRIENTS = 10;
const START_GROWTH = 100;
const SHELL_ROOM = 20;
const SHELL_ROOM_PER_SPRING = 10;
const STREAK_MAX = 7;
const LIFE_ROUNDING = 1e-12;
const NO_NUTRIENTS_KEPT_BY_SHORE = 0;

const PLACES_PER_ROOM_LEVEL = 10;
const CHEAPER_PER_LEVEL = 0.05;
const TIDE_BONUS_PER_LEVEL = 0.25;
const HARMONY_PER_KIND = 0.1;
const HARMONY_PER_LEVEL = 0.05;
const BLOOM_BONUS_PER_LEVEL = 0.5;

const UPGRADES = [
  {id: 'tap', max: 5, base: 1, grow: 3},
  {id: 'drift', max: 5, base: 2, grow: 3},
  {id: 'room', max: 5, base: 2, grow: 2},
  {id: 'cheap', max: 5, base: 3, grow: 2},
  {id: 'tide', max: 4, base: 3, grow: 3},
  {id: 'harmony', max: 5, base: 4, grow: 3},
  {id: 'offline', max: 5, base: 2, grow: 2},
  {id: 'start', max: 4, base: 2, grow: 4},
  {id: 'auto', max: 1, base: 25, grow: 1},
  {id: 'guests', max: 3, base: 40, grow: 2},
  {id: 'bloom', max: 4, base: 50, grow: 2},
  {id: 'shells', max: 3, base: 80, grow: 2},
];
const VISIT_GAIN = 2.4;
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
    n: START_NUTRIENTS,
    life: 0,
    counts,
    level: 0,
    care: 0,
    last: now || 0,
    bloom: 0,
    asBefore: false,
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
    res: newResidents(),
  };
}
const KEPT_THROUGH_SPRING_TIDE = [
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
const capacity = level => PLACES_PER_LEVEL * (level + 1);
const cap = st =>
  capacity(st.level) + PLACES_PER_ROOM_LEVEL * upLevel(st, 'room');
const expandCost = level =>
  Math.round(EXPAND_BASE * Math.pow(EXPAND_GROWTH, level));
const kindOn = (st, id) =>
  (st.asBefore && KINDS_BEFORE_PACE_OF_WEEKS[id]) || BY_ID[id];
const cost = (id, owned, kind = BY_ID[id]) =>
  Math.ceil(kind.cost * Math.pow(COST_GROWTH, owned));
const price = (st, id, ahead) =>
  Math.ceil(
    cost(id, st.counts[id] + (ahead || 0), kindOn(st, id)) *
      (1 - CHEAPER_PER_LEVEL * upLevel(st, 'cheap')),
  );
const milestoneMult = owned =>
  Math.pow(2, MILESTONES.filter(m => owned >= m).length);
const nextMilestone = owned => MILESTONES.find(m => owned < m) || null;
const habOf = st => st.hab || 'tide';
const speciesOf = st => SPECIES.filter(s => s.hab === habOf(st));
const careLevel = st => st.care || 0;
const careMult = st => Math.pow(1 + CARE_STEP, careLevel(st));
function phase(st) {
  const [from, until] = HAB_BY_ID[habOf(st)].good;
  const phi = tidePhase(st.wall || 0);
  const isGood = phi >= from && phi < until;
  const next = isGood ? until : phi < from ? from : from + 1;
  const sinceGoodEnded = (phi - until + 1) % 1;
  return {isGood, secondsLeft: (next - phi) * TIDE_S, sinceGoodEnded};
}
const isHighTide = st => phase(st).isGood;
function countTides(st) {
  const begun = highsBegun(st.wall);
  if (!(begun > st.tideN)) {
    return;
  }
  st.tides = (st.tides || 0) + begun - st.tideN;
  st.tideN = begun;
}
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
const habSeen = (st, hab) => habOf(st) === hab || !!(st.away && st.away[hab]);
const pearlMax = st =>
  PEARL_MAX +
  PEARL_MAX_PER_EXTRA_SHORE *
    HABITATS.filter(h => h.id !== 'tide' && habOpen(st, h.id)).length;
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
function openHabitatsAsBefore(st) {
  st.habs = st.habs || {};
  if (st.pearls >= REEF_PEARLS_BEFORE) {
    st.habs.reef = true;
  }
}
function keepShoresAsBefore(st) {
  const holds = counts =>
    Object.keys(KINDS_BEFORE_PACE_OF_WEEKS).some(id => counts[id] > 0);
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

const peakOf = st =>
  Math.max(0, ...Object.values(st.peak || {})) ||
  rates(st).total / rates(st).tideMult;
const careCost = st => Math.ceil(CARE_SECONDS * peakOf(st));

const highTideBonus = st =>
  TIDE_BONUS + TIDE_BONUS_PER_LEVEL * upLevel(st, 'tide');

const suppliedShare = (st, id, demand) =>
  demand > 0 ? Math.min(1, food(st, id) / demand) : 1;

function rates(st) {
  const demand = {};
  for (const s of SPECIES) {
    if (s.eats) {
      demand[s.eats] = (demand[s.eats] || 0) + st.counts[s.id] * s.need;
    }
  }
  const supply = {};
  for (const id of Object.keys(demand)) {
    supply[id] = suppliedShare(st, id, demand[id]);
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
  const harmonyMult =
    1 +
    harmony *
      (HARMONY_PER_KIND + HARMONY_PER_LEVEL * upLevel(st, 'harmony')) *
      Math.max(0, kinds - 1);
  const pearlMult = 1 + Math.min(st.pearls, pearlMax(st)) * PEARL_BONUS;
  const tideMult = isHighTide(st) ? highTideBonus(st) : 1;
  const bloomMult =
    st.bloom >= 1
      ? BLOOM_BONUS + BLOOM_BONUS_PER_LEVEL * upLevel(st, 'bloom')
      : 1;
  const achMult = 1 + ACH_BONUS * achCount(st);
  const resMult = giftMult(st);

  const per = {};
  let sum = 0;
  for (const s of SPECIES) {
    const fed = s.eats ? supply[s.eats] : 1;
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

const awayRates = st =>
  Object.keys(st.away || {}).map(hab => ({
    hab,
    r: rates({...st, ...st.away[hab], hab}),
  }));
const everyShore = st =>
  awayRates(st).reduce((sum, shore) => sum + shore.r.total, rates(st).total);

function edgeFollowing(phaseEdges, i) {
  return i + 1 < phaseEdges.length ? phaseEdges[i + 1] : phaseEdges[0] + 1;
}

function sameEdgeAheadOf(edge, tidePhaseNow) {
  return edge > tidePhaseNow ? edge : edge + 1;
}

function pearlsInOneTide(phaseEdges, rateAt) {
  const pearlsOfStretches = phaseEdges.map((edge, i) => {
    const next = edgeFollowing(phaseEdges, i);
    return rateAt(((edge + next) / 2) % 1) * (next - edge) * TIDE_S;
  });
  return pearlsOfStretches.reduce((sum, pearls) => sum + pearls, 0);
}

function secondsToGatherWithinATide(
  pearlsStillToGather,
  phaseEdges,
  rateAt,
  tidePhaseNow,
  secondsAlready,
) {
  let left = pearlsStillToGather;
  let seconds = secondsAlready;
  let phase = tidePhaseNow;
  let at = Math.max(
    0,
    phaseEdges.findIndex(edge => edge > phase),
  );
  for (let i = 0; i <= phaseEdges.length; i++) {
    const next = sameEdgeAheadOf(phaseEdges[at], phase);
    const rate = rateAt(((phase + next) / 2) % 1);
    const span = (next - phase) * TIDE_S;
    if (rate * span >= left) {
      return seconds + left / rate;
    }
    left -= rate * span;
    seconds += span;
    phase = phaseEdges[at];
    at = (at + 1) % phaseEdges.length;
  }
  return seconds;
}

function secondsToGather(st, amount) {
  if (!(amount > 0)) {
    return 0;
  }
  const bonus = highTideBonus(st);
  const shores = [{hab: habOf(st), r: rates(st)}, ...awayRates(st)].map(
    ({hab, r}) => ({
      goodPhases: HAB_BY_ID[hab].good,
      base: r.total / r.tideMult,
    }),
  );
  const rateAt = phase =>
    shores.reduce(
      (sum, {goodPhases, base}) =>
        sum +
        base * (phase >= goodPhases[0] && phase < goodPhases[1] ? bonus : 1),
      0,
    );
  const phaseEdges = [
    ...new Set(shores.flatMap(shore => shore.goodPhases)),
  ].sort((a, b) => a - b);
  const pearlsPerTide = pearlsInOneTide(phaseEdges, rateAt);
  if (!(pearlsPerTide > 0)) {
    return Infinity;
  }
  const wholeTides = Math.floor(amount / pearlsPerTide);
  return secondsToGatherWithinATide(
    amount - wholeTides * pearlsPerTide,
    phaseEdges,
    rateAt,
    tidePhase(st.wall || 0),
    wholeTides * TIDE_S,
  );
}

function earn(st, amount) {
  st.n += amount;
  st.life += amount;
  st.allTime = (st.allTime || 0) + amount;
}

const isFullyFed = r => r.harmony >= FULLY_FED;
const blooms = r => r.kinds >= 2 && isFullyFed(r);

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
  const was = st.bloom || 0;
  st.bloom = blooms(r)
    ? Math.min(1, was + dt / BLOOM_FILL_SECONDS)
    : Math.max(0, was - dt / BLOOM_DRAIN_SECONDS);
  if (was < 1 && st.bloom >= 1) {
    st.blooms = (st.blooms || 0) + 1;
  }
  st.wall += dt * MS_PER_SECOND;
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
function canTend(st) {
  return total(st) > 0 && st.n >= careCost(st);
}
function tend(st) {
  if (!canTend(st)) {
    return false;
  }
  st.n -= careCost(st);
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

const tapValue = st =>
  Math.pow(2, upLevel(st, 'tap')) +
  everyShore(st) * TAP_SHARE * (1 + TAP_STEP * upLevel(st, 'tap'));
const driftValue = st =>
  DRIFT_FLAT * Math.pow(2, upLevel(st, 'drift')) +
  everyShore(st) *
    DRIFT_WORTH_SECONDS *
    (1 + DRIFT_STEP * upLevel(st, 'drift'));
function tap(st, share = 1) {
  const v = tapValue(st) * share;
  earn(st, v);
  st.taps = (st.taps || 0) + 1;
  return v;
}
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
function claimDaily(st, day) {
  const d = st.daily || {day: 0, streak: 0};
  if (day <= d.day) {
    return null;
  }
  const streak = day === d.day + 1 ? Math.min(STREAK_MAX, d.streak + 1) : 1;
  const shells = 1 + streak;
  st.daily = {day, streak};
  st.shells = (st.shells || 0) + shells;
  return {streak, shells};
}
function givePearls(st, pearls) {
  const given = Math.min(pearlMax(st), st.pearls + pearls) - st.pearls;
  st.pearls += given;
  st.gifts = (st.gifts || 0) + given;
}
function visit(st, id) {
  const v = VISITORS.find(q => q.id === id);
  const n = driftValue(st) * v.gain;
  earn(st, n);
  if (v.pearl) {
    givePearls(st, v.pearl);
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
      return isFullyFed(r) ? r.kinds : 0;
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

const shellRoom = st => SHELL_ROOM + SHELL_ROOM_PER_SPRING * (st.springs || 0);
const lifeWaiting = st => (st.carry || 0) + st.life;
const lifeFor = pearls =>
  PEARL_LIFE_SCALE *
  Math.pow(pearls, PEARL_POWER) *
  Math.exp(pearls / PEARL_SPAN);
const pearlsEarned = st => st.pearls - (st.gifts || 0);
function pearlsWaiting(st) {
  const earned = pearlsEarned(st);
  const life = lifeFor(earned) + lifeWaiting(st);
  let low = earned;
  let high = earned + pearlMax(st) + 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (lifeFor(mid) <= life * (1 + LIFE_ROUNDING)) {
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
    Math.min(shellRoom(st), pearlMax(st) - st.pearls, pearlsWaiting(st)),
  );
const canRide = st => pearlsOnReset(st) >= 1;
const isShellFull = st => {
  const gain = pearlsOnReset(st);
  return gain >= 1 && gain >= Math.min(shellRoom(st), pearlMax(st) - st.pearls);
};
function forgetWashedShoresPeak(fresh, st) {
  fresh.peak = {...st.peak};
  delete fresh.peak[habOf(st)];
}
function lifeLeftOver(st, gain) {
  const earned = pearlsEarned(st);
  return Math.max(
    0,
    lifeWaiting(st) - (lifeFor(earned + gain) - lifeFor(earned)),
  );
}
function springTide(st) {
  const gain = pearlsOnReset(st);
  if (gain < 1) {
    return 0;
  }
  const fresh = newState(st.last);
  for (const k of KEPT_THROUGH_SPRING_TIDE) {
    fresh[k] = st[k];
  }
  if (st.asBefore) {
    forgetWashedShoresPeak(fresh, st);
  }
  fresh.pearls = st.pearls + gain;
  fresh.carry = lifeLeftOver(st, gain);
  fresh.springs = (st.springs || 0) + 1;
  if (upLevel(st, 'start')) {
    fresh.n = START_NUTRIENTS * Math.pow(START_GROWTH, upLevel(st, 'start'));
  }
  Object.assign(st, fresh);
  return gain;
}

function emptyShore(now) {
  return {
    life: 0,
    counts: newState(now).counts,
    level: 0,
    bloom: 0,
    decor: [],
    asBefore: false,
    last: 0,
  };
}

function switchTo(st, hab, now) {
  if (hab === habOf(st) || !habOpen(st, hab)) {
    return -1;
  }
  st.away = st.away || {};
  const stash = {last: now, n: NO_NUTRIENTS_KEPT_BY_SHORE};
  for (const k of SHORE_FIELDS) {
    stash[k] = st[k];
  }
  st.away[habOf(st)] = stash;
  const next = st.away[hab] || emptyShore(now);
  delete st.away[hab];
  for (const k of SHORE_FIELDS) {
    st[k] = next[k];
  }
  stash.asBefore = !!stash.asBefore;
  st.asBefore = !!next.asBefore;
  st.n += next.n || 0;
  st.hab = hab;
  return 0;
}

function offline(st, seconds) {
  const t = Math.max(
    0,
    Math.min(seconds, OFFLINE_CAP_SECONDS * (1 + upLevel(st, 'offline'))),
  );
  if (t < OFFLINE_LEAST_SECONDS) {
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
  KEPT_THROUGH_SPRING_TIDE,
  MAX_LEVEL,
  PEARL_LIFE_SCALE,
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
  OFFLINE_CAP_SECONDS,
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
  shellRoom,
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
