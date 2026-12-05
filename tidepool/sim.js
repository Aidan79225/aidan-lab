// Tide Pool — game rules. No DOM here, so the same file runs in the browser and in Node tests.
(function (root) {
  "use strict";

  // Each consumer needs `need` of its prey per individual to be fully fed.
  const SPECIES = [
    { id: "algae", cost: 10, prod: 1, eats: null, need: 0 },
    { id: "barnacle", cost: 120, prod: 9, eats: "algae", need: 3 },
    { id: "snail", cost: 1500, prod: 70, eats: "algae", need: 6 },
    { id: "crab", cost: 2.2e4, prod: 600, eats: "snail", need: 2 },
    { id: "anemone", cost: 3.5e5, prod: 6000, eats: "barnacle", need: 4 },
    { id: "goby", cost: 6e6, prod: 7e4, eats: "crab", need: 3 },
    { id: "starfish", cost: 1.1e8, prod: 9e5, eats: "anemone", need: 2 },
    { id: "octopus", cost: 2.5e9, prod: 1.4e7, eats: "goby", need: 3 },
  ];
  const BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
  const COST_GROWTH = 1.15;
  const MILESTONES = [10, 25, 50, 100, 200];
  const TIDE_PERIOD = 90, TIDE_HIGH_FROM = 60, TIDE_BONUS = 1.5;
  const MAX_LEVEL = 14;
  const PRESTIGE_AT = 1e7;
  const OFFLINE_CAP = 4 * 3600, OFFLINE_RATE = 0.5;

  function newState(now) {
    const counts = {};
    for (const s of SPECIES) counts[s.id] = 0;
    return { n: 10, life: 0, counts, level: 0, pearls: 0, tideT: 0, last: now || 0, tides: 0 };
  }

  const total = st => SPECIES.reduce((a, s) => a + st.counts[s.id], 0);
  const capacity = level => 25 * (level + 1);
  const expandCost = level => Math.round(400 * Math.pow(7, level));
  const cost = (id, owned) => Math.ceil(BY_ID[id].cost * Math.pow(COST_GROWTH, owned));
  const milestoneMult = owned => Math.pow(2, MILESTONES.filter(m => owned >= m).length);
  const nextMilestone = owned => MILESTONES.find(m => owned < m) || null;
  const isHighTide = st => (st.tideT % TIDE_PERIOD) >= TIDE_HIGH_FROM;
  const unlocked = (st, id) => {
    const i = SPECIES.findIndex(s => s.id === id);
    return i === 0 || st.counts[SPECIES[i - 1].id] > 0 || st.counts[id] > 0;
  };

  // Prey is shared: if barnacles and snails together want more algae than exist, both go partly hungry.
  function rates(st) {
    const demand = {};
    for (const s of SPECIES) if (s.eats) demand[s.eats] = (demand[s.eats] || 0) + st.counts[s.id] * s.need;
    const supply = {};
    for (const id in demand) supply[id] = demand[id] > 0 ? Math.min(1, st.counts[id] / demand[id]) : 1;

    let harmony = 1, kinds = 0;
    for (const s of SPECIES) {
      if (st.counts[s.id] > 0) kinds++;
      if (s.eats && st.counts[s.id] > 0) harmony = Math.min(harmony, supply[s.eats]);
    }
    // A varied pool that is fully fed is worth more than the sum of its parts.
    const harmonyMult = 1 + harmony * 0.1 * Math.max(0, kinds - 1);
    const pearlMult = 1 + st.pearls * 0.1;
    const tideMult = isHighTide(st) ? TIDE_BONUS : 1;

    const per = {};
    let sum = 0;
    for (const s of SPECIES) {
      const fed = s.eats ? supply[s.eats] : 1;
      const out = st.counts[s.id] * s.prod * milestoneMult(st.counts[s.id]) * fed;
      per[s.id] = { fed, out };
      sum += out;
    }
    return { per, harmony, kinds, harmonyMult, pearlMult, tideMult, total: sum * harmonyMult * pearlMult * tideMult };
  }

  function earn(st, amount) { st.n += amount; st.life += amount; }

  function tick(st, dt) {
    earn(st, rates(st).total * dt);
    const before = Math.floor(st.tideT / TIDE_PERIOD);
    st.tideT += dt;
    st.tides += Math.floor(st.tideT / TIDE_PERIOD) - before;
  }

  function canBuy(st, id) {
    return unlocked(st, id) && total(st) < capacity(st.level) && st.n >= cost(id, st.counts[id]);
  }
  function buy(st, id) {
    if (!canBuy(st, id)) return false;
    st.n -= cost(id, st.counts[id]);
    st.counts[id]++;
    return true;
  }
  function canExpand(st) { return st.level < MAX_LEVEL && st.n >= expandCost(st.level); }
  function expand(st) {
    if (!canExpand(st)) return false;
    st.n -= expandCost(st.level);
    st.level++;
    return true;
  }

  const tapValue = st => 1 + rates(st).total * 0.05;
  const driftValue = st => 15 + rates(st).total * 20;

  const pearlsOnReset = st => (st.life >= PRESTIGE_AT ? Math.floor(Math.sqrt(st.life / PRESTIGE_AT)) : 0);
  function springTide(st) {
    const gain = pearlsOnReset(st);
    if (gain < 1) return 0;
    const fresh = newState(st.last);
    fresh.pearls = st.pearls + gain;
    Object.assign(st, fresh);
    return gain;
  }

  // Time away pays at a reduced, capped rate with the tide averaged out.
  function offline(st, seconds) {
    const t = Math.max(0, Math.min(seconds, OFFLINE_CAP));
    if (t < 60) return 0;
    const r = rates(st);
    const gained = (r.total / r.tideMult) * t * OFFLINE_RATE;
    earn(st, gained);
    return gained;
  }

  const SUFFIX = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  function fmt(x) {
    if (!isFinite(x)) return "∞";
    if (x < 1000) return x < 10 && x % 1 ? x.toFixed(1) : String(Math.floor(x));
    const e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(x) / 3));
    const v = x / Math.pow(1000, e);
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUFFIX[e];
  }

  const api = {
    SPECIES, BY_ID, MILESTONES, TIDE_PERIOD, TIDE_HIGH_FROM, MAX_LEVEL, PRESTIGE_AT,
    newState, total, capacity, expandCost, cost, milestoneMult, nextMilestone, isHighTide, unlocked,
    rates, tick, canBuy, buy, canExpand, expand, tapValue, driftValue, pearlsOnReset, springTide, offline, fmt,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Sim = api;
})(typeof self !== "undefined" ? self : this);
