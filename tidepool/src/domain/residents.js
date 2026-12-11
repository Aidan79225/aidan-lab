// Tide Pool — residents: the creatures raised from an egg, one at a time, that eat from the pool and
// molt into another form. Pure rules over the pool's state, like sim.js: no clock, no chance.

// How fast a resident comes along: set for the pace of weeks with tools/pacing.js (docs/pacing.md). A
// pool open through a working day raises its first resident to its last form in about three weeks.
const RES_VERSION = 2;
const SLOTS_MAX = 3;
const SLOT_AT = [3, 5]; // a second place at the first Crest, a third at the first Deepcrown
const HATCH_SECONDS = 7200; // warmth an egg needs
const PET_WARMTH = 120; // seconds of warmth a pet gives an egg
const PET_REST = 60; // seconds between two pets of one resident
const FEED_REST = 300; // seconds between two feedings by hand
const GROWTH = [0, 300, 800, 950, 1450]; // creatures eaten to be ready, by stage (1 to 4)
const MEAL_SECONDS = [0, 240, 240, 300, 300, 0]; // by stage; the egg and the last stage do not eat
const BITES = [0, 1, 1, 1, 1, 0]; // creatures in one meal, by stage: one, so that a meal seen is a meal
const LEAN_EVERY = 2; // kept lean, it eats one meal in this many
// A kind is food only while the pool holds more of it than this: no fewer than the most of any kind a
// picture shows, so a meal never thins what is drawn, and a young shore is not eaten bare.
const SPARE = 30;
const CARE_MARK = 40;
const TEND_MARK = 150;
const BUBBLE_MARK = 300;
const STIRRED_BUBBLE = 2; // a bubble caught while the water is stirred counts this many
const STIR_WINDOW = 90; // seconds the water stays stirred after Claude's work
const SPRING_MARK = 3;
const GIFT = [0, 0.01, 0.02, 0.03, 0.04, 0.06]; // added to all output, by stage
const AWAY_RATE = 0.25; // of time away, the part residents eat and warm in
const NAME_MAX = 12;
const NAMES = 12; // default names in text.js: resName0 to resName11

// The numbers before the pace of weeks (RES_VERSION 1): a resident kept under them is brought over as
// far along as it was.
const BEFORE = {
  HATCH_SECONDS: 300,
  GROWTH: [0, 6, 12, 20, 30],
  MARKS: {care: 6, tends: 5, bubbles: 12, springs: 1},
};

// The six stages of a resident's life, named for the life of one wave.
const STAGES = ['slack', 'ripple', 'swell', 'crest', 'breaker', 'deep'];
const FINAL = STAGES.length - 1;

// Every form of the Tide Roe line: its stage, what it grows from, and whether it swims or walks.
const FORMS = [
  ['rivetroe', 0, [], false],
  ['scutlet', 1, ['rivetroe'], true],
  ['pincerpage', 2, ['scutlet'], false],
  ['finling', 2, ['scutlet'], true],
  ['bulwark', 3, ['pincerpage'], false],
  ['lanceprawn', 3, ['pincerpage', 'finling'], true],
  ['bladefin', 3, ['finling'], true],
  ['castellan', 4, ['bulwark'], false],
  ['halberd', 4, ['lanceprawn'], false],
  ['sabre', 4, ['bladefin'], true],
  ['reefwall', 5, ['castellan'], false],
  ['barbican', 5, ['castellan'], false],
  ['stormfist', 5, ['halberd'], false],
  ['thornlance', 5, ['halberd'], false],
  ['tidecleaver', 5, ['sabre'], true],
  ['deeplight', 5, ['sabre'], true],
].map(([id, stage, from, swim]) => ({id, stage, from, swim}));
const FORM_BY_ID = Object.fromEntries(FORMS.map(f => [f.id, f]));

// What each form becomes, and the one measure that decides it.
const BRANCHES = {
  rivetroe: {to: 'scutlet'},
  scutlet: {measure: 'diet', pick: {shell: 'pincerpage', fish: 'finling'}},
  pincerpage: {
    measure: 'care',
    mark: CARE_MARK,
    at: 'bulwark',
    below: 'lanceprawn',
  },
  finling: {measure: 'portion', pick: {full: 'bladefin', lean: 'lanceprawn'}},
  bulwark: {to: 'castellan'},
  lanceprawn: {to: 'halberd'},
  bladefin: {to: 'sabre'},
  castellan: {
    measure: 'tends',
    mark: TEND_MARK,
    at: 'reefwall',
    below: 'barbican',
  },
  halberd: {
    measure: 'bubbles',
    mark: BUBBLE_MARK,
    at: 'stormfist',
    below: 'thornlance',
  },
  sabre: {
    measure: 'springs',
    mark: SPRING_MARK,
    at: 'tidecleaver',
    below: 'deeplight',
  },
};

// What a resident eats, by the kind it is set to; the cheaper first, for a tie.
const FOOD = {
  shell: ['barnacle', 'snail', 'crab', 'lobster', 'urchin', 'shrimp', 'mantis'],
  fish: ['goby', 'eel', 'clown', 'trigger', 'lion', 'grouper'],
};
const DIETS = ['shell', 'fish'];
const PORTIONS = ['full', 'lean'];
const GAUGES = [
  'shell',
  'fish',
  'care',
  'full',
  'lean',
  'tends',
  'bubbles',
  'springs',
];

const newGauge = () => Object.fromEntries(GAUGES.map(k => [k, 0]));

function newResidents() {
  return {
    v: RES_VERSION,
    t: 0,
    top: 0,
    laid: 0,
    auto: false,
    stirLeft: 0,
    seen: {},
    released: 0,
    list: [],
  };
}

function newResident(uid, name, born) {
  return {
    uid,
    form: 'rivetroe',
    name,
    born,
    growth: 0,
    diet: 'shell',
    portion: 'full',
    mealIn: 0,
    ate: null,
    gauge: newGauge(),
    petAt: null,
    feedAt: null,
    route: ['rivetroe'],
  };
}

const isNumber = v => Number.isFinite(v);
const numberOr = (v, fallback) => (isNumber(v) ? v : fallback);
const timeOr = v => (isNumber(v) ? v : null);
// Its last meal as it was kept: what, when on the residents' clock, and whether by hand.
const ateOr = v =>
  v && typeof v === 'object' && typeof v.id === 'string' && isNumber(v.at)
    ? {id: v.id, at: v.at, isByHand: !!v.isByHand}
    : null;

// A name a player gave: no control characters, no space round it, and not too long.
function cleanName(text) {
  const kept = Array.from(String(text)).filter(ch => {
    const code = ch.codePointAt(0);
    return code >= 32 && !(code >= 127 && code < 160);
  });
  const trimmed = kept.join('').trim();
  return Array.from(trimmed).slice(0, NAME_MAX).join('').trim();
}

// A default name's number, or a name of the player's own; anything else is the first default name.
function nameOr(name) {
  if (Number.isInteger(name) && name >= 0 && name < NAMES) {
    return name;
  }
  if (typeof name === 'string') {
    const clean = cleanName(name);
    return clean === '' ? 0 : clean;
  }
  return 0;
}

// One resident as it was stored, with every field it lacks or has spoilt set right. A form this version
// does not know is kept as it is, for the version that does. One kept by the numbers before the pace of
// weeks (`isOld`) is as far along as it was: two thirds grown stays two thirds grown, an egg as warm,
// what was at its mark is at its mark, and what it ate most of it still ate most of, by as much.
function restoreResident(stored, isOld = false) {
  if (!FORM_BY_ID[stored.form]) {
    return structuredClone(stored);
  }
  const r = Object.assign(newResident('', 0, 0), structuredClone(stored));
  r.uid = String(stored.uid);
  r.name = nameOr(stored.name);
  r.born = numberOr(stored.born, 0);
  r.growth = Math.max(0, numberOr(stored.growth, 0));
  r.diet = DIETS.includes(stored.diet) ? stored.diet : 'shell';
  r.portion = PORTIONS.includes(stored.portion) ? stored.portion : 'full';
  r.mealIn = Math.max(0, numberOr(stored.mealIn, 0));
  r.ate = ateOr(stored.ate);
  const gauge =
    stored.gauge && typeof stored.gauge === 'object' ? stored.gauge : {};
  r.gauge = {...gauge};
  for (const k of GAUGES) {
    r.gauge[k] = Math.max(0, numberOr(gauge[k], 0));
  }
  r.petAt = timeOr(stored.petAt);
  r.feedAt = timeOr(stored.feedAt);
  r.route = Array.isArray(stored.route) ? [...stored.route] : [stored.form];
  if (isOld) {
    const stage = stageOf(r.form);
    const was = stage === 0 ? BEFORE.HATCH_SECONDS : BEFORE.GROWTH[stage];
    if (was > 0 && isNumber(need(r))) {
      r.growth = Math.min(need(r), Math.ceil((r.growth * need(r)) / was));
    }
    // the last stage has no fork, and its counts decide nothing
    const branch = BRANCHES[r.form];
    if (branch && branch.mark) {
      const k = branch.measure;
      r.gauge[k] = Math.ceil((r.gauge[k] * branch.mark) / BEFORE.MARKS[k]);
    } else if (branch && branch.pick && was > 0) {
      // a fork by what it ate most of: the meals it had weigh as much against those to come as they did
      for (const k of Object.keys(branch.pick)) {
        r.gauge[k] = Math.ceil((r.gauge[k] * need(r)) / was);
      }
    }
  }
  return r;
}

// The residents as a save held them, made safe to play: what is missing or spoilt is given its default,
// and nothing of what was stored is changed.
function restoreResidents(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return newResidents();
  }
  const res = Object.assign(newResidents(), raw);
  for (const k of ['v', 't', 'top', 'laid', 'stirLeft', 'released']) {
    res[k] = numberOr(raw[k], newResidents()[k]);
  }
  const isOld = res.v < RES_VERSION;
  res.v = Math.max(res.v, RES_VERSION);
  res.auto = !!raw.auto;
  const seen = raw.seen && typeof raw.seen === 'object' ? raw.seen : {};
  res.seen = Object.fromEntries(
    Object.keys(seen)
      .filter(k => seen[k] === true)
      .map(k => [k, true]),
  );
  const list = Array.isArray(raw.list) ? raw.list : [];
  res.list = list
    .filter(r => r && typeof r === 'object' && !Array.isArray(r))
    .slice(0, SLOTS_MAX)
    .map(r => restoreResident(r, isOld));
  for (const r of res.list) {
    if (isKnown(r)) {
      res.top = Math.max(res.top, stageOf(r.form));
    }
    // the next egg's uid is never one already here
    const laid = /^r(\d+)$/.exec(r.uid);
    if (laid) {
      res.laid = Math.max(res.laid, Number(laid[1]) + 1);
    }
  }
  return res;
}

// The residents of a pool, made where an older pool has none.
const resOf = st => st.res || (st.res = newResidents());
const listOf = st => (st.res && Array.isArray(st.res.list) ? st.res.list : []);
const known = st => listOf(st).filter(isKnown);
const find = (st, uid) => known(st).find(r => r.uid === uid) || null;

const stageOf = formId => (FORM_BY_ID[formId] ? FORM_BY_ID[formId].stage : -1);
const isKnown = r => !!r && !!FORM_BY_ID[r.form];
const isEgg = r => isKnown(r) && stageOf(r.form) === 0;
const isFinal = r => isKnown(r) && stageOf(r.form) === FINAL;
const eats = r => isKnown(r) && !isEgg(r) && !isFinal(r);
// What it takes to be ready: warmth for an egg, creatures eaten for the rest; the last stage never is.
function need(r) {
  const stage = stageOf(r.form);
  if (stage === 0) {
    return HATCH_SECONDS;
  }
  return stage > 0 && stage < FINAL ? GROWTH[stage] : Infinity;
}
const isReady = r => isKnown(r) && !isFinal(r) && r.growth >= need(r);

// The kind of its food this pool has most of now, of those it has to spare (more than `SPARE`); of a
// tie, the cheaper. Null where there is none.
function foodFor(st, diet) {
  let best = null;
  for (const id of FOOD[diet] || []) {
    const n = (st.counts && st.counts[id]) || 0;
    if (n > SPARE && (best === null || n > st.counts[best])) {
      best = id;
    }
  }
  return best;
}
// What it would eat now: its own food, or with none of that to spare it makes do with the other.
const mealFor = (st, r) =>
  foodFor(st, r.diet) ??
  foodFor(
    st,
    DIETS.find(diet => diet !== r.diet),
  );
// Making do: it eats, and not what it is set to.
const isMakingDo = (st, r) =>
  eats(r) &&
  !isReady(r) &&
  foodFor(st, r.diet) === null &&
  mealFor(st, r) !== null;
// Asleep with nothing here to spare: it waits, and is none the worse for it.
const isAsleep = (st, r) => eats(r) && !isReady(r) && mealFor(st, r) === null;

const slots = st =>
  Math.min(
    SLOTS_MAX,
    1 + SLOT_AT.filter(s => ((st.res && st.res.top) || 0) >= s).length,
  );
const mealSeconds = r =>
  MEAL_SECONDS[stageOf(r.form)] * (r.portion === 'lean' ? LEAN_EVERY : 1);
const clock = st => (st.res && st.res.t) || 0;
const waitFrom = (st, at, rest) =>
  at === null || at === undefined ? 0 : Math.max(0, at + rest - clock(st));
const petWait = (st, r) => waitFrom(st, r.petAt, PET_REST);
const feedWait = (st, r) => waitFrom(st, r.feedAt, FEED_REST);
const canPet = (st, r) => isKnown(r) && petWait(st, r) === 0;
const canFeed = (st, r) =>
  eats(r) && !isReady(r) && feedWait(st, r) === 0 && mealFor(st, r) !== null;
const canMolt = r => isReady(r);

// What it would become were it to molt now, and the one measure that decides it: the card says so.
function heading(st, r) {
  const branch = isKnown(r) ? BRANCHES[r.form] : undefined;
  const fixed = {
    to: null,
    measure: null,
    values: null,
    mark: null,
    outcomes: null,
    isFixed: true,
  };
  if (!branch) {
    return fixed;
  }
  if (branch.to) {
    return {...fixed, to: branch.to};
  }
  const g = r.gauge;
  if (branch.pick) {
    const [a, b] = branch.measure === 'diet' ? DIETS : PORTIONS;
    const values = {[a]: g[a], [b]: g[b]};
    // a tie goes by what is set now
    const now = branch.measure === 'diet' ? r.diet : r.portion;
    const way = values[a] > values[b] ? a : values[b] > values[a] ? b : now;
    return {
      to: branch.pick[way],
      measure: branch.measure,
      values,
      mark: null,
      outcomes: {...branch.pick},
      isFixed: false,
    };
  }
  const value = g[branch.measure];
  return {
    to: value >= branch.mark ? branch.at : branch.below,
    measure: branch.measure,
    values: value,
    mark: branch.mark,
    outcomes: {at: branch.at, below: branch.below},
    isFixed: false,
  };
}

// Once a goby has ever lived here, every empty place gets an egg in the sand. Each egg's name and uid
// follow from how many came before it, so two sittings laying at once lay the same one.
function layEggs(st) {
  if (!(st.best && st.best.goby > 0)) {
    return [];
  }
  const res = resOf(st);
  const laid = [];
  while (res.list.length < slots(st)) {
    const r = newResident('r' + res.laid, res.laid % NAMES, res.t);
    res.laid++;
    res.list.push(r);
    res.seen.rivetroe = true;
    laid.push(r.uid);
  }
  return laid;
}

// One meal: what it eats, up to what it still needs. It counts for the food it is set to, also where it
// made do with the other: the fork is the player's choice. Returns how many it ate.
function eatMeal(st, r, id) {
  const stage = stageOf(r.form);
  const n = Math.min(BITES[stage], st.counts[id], need(r) - r.growth);
  st.counts[id] -= n;
  r.growth += n;
  r.gauge[r.diet] += n;
  r.gauge[r.portion]++;
  return n;
}

// Lets so many seconds of meals pass for one resident. Asleep, its clock stands; once ready, it stops.
// Its last meal is kept on it: what it ate, and the moment on the residents' clock the meal fell due,
// which is at or before the clock's now. (Time away, whose meals nobody saw and fell at no such
// moment, forgets it again: `residentsAway`.) `events`, where given, hears of each meal.
function eatFor(st, r, seconds, events = null) {
  if (!eats(r) || isReady(r) || isAsleep(st, r)) {
    return 0;
  }
  let ate = 0;
  r.mealIn -= seconds;
  while (r.mealIn <= 0 && !isReady(r)) {
    const id = mealFor(st, r);
    if (id === null) {
      break;
    }
    const n = eatMeal(st, r, id);
    ate += n;
    r.ate = {id, at: clock(st) + r.mealIn, isByHand: false};
    if (events) {
      events.push({type: 'residentAte', uid: r.uid, id, n});
    }
    r.mealIn += mealSeconds(r);
  }
  r.mealIn = Math.max(0, r.mealIn);
  return ate;
}

// The meals of the next so many seconds, were nothing else to touch the pool: each one's uid, what it
// eats and in how many seconds, in the order they fall. The pool is not changed.
function mealsAhead(st, seconds) {
  const then = {
    counts: {...st.counts},
    res: {...newResidents(), list: structuredClone(known(st))},
  };
  const meals = [];
  let gone = 0;
  for (;;) {
    const eaters = known(then).filter(
      r => eats(r) && !isReady(r) && !isAsleep(then, r),
    );
    if (eaters.length === 0) {
      break;
    }
    const step = Math.min(...eaters.map(r => r.mealIn));
    if (gone + step > seconds) {
      break;
    }
    gone += step;
    for (const r of eaters) {
      const events = [];
      eatFor(then, r, step, events);
      for (const event of events) {
        meals.push({uid: r.uid, id: event.id, in: gone});
      }
    }
  }
  return meals;
}

const warm = (r, seconds) => {
  r.growth = Math.min(HATCH_SECONDS, r.growth + seconds);
};

// Time passing: eggs warm, the rest eat, and with the switch on a ready one molts by itself.
function tickResidents(st, dt) {
  const res = resOf(st);
  const events = [];
  res.t += dt;
  res.stirLeft = Math.max(0, res.stirLeft - dt);
  for (const r of known(st)) {
    const was = isReady(r);
    if (isEgg(r)) {
      warm(r, dt);
    } else {
      eatFor(st, r, dt, events);
    }
    if (!isReady(r)) {
      continue;
    }
    if (res.auto) {
      events.push({
        type: 'residentMolted',
        ...molt(st, r.uid, r.form),
        isAuto: true,
      });
    } else if (!was) {
      events.push({type: 'residentReady', uid: r.uid});
    }
  }
  return events;
}

// Time away: the clocks run all of it, the residents eat and warm in a part of what the pool was paid
// for. Nothing is cared for, caught or tended meanwhile, and nobody molts. Returns how many creatures
// they ate, and the uids of those that became ready meanwhile.
function residentsAway(st, seconds, capped) {
  const res = resOf(st);
  res.t += Math.max(0, seconds);
  res.stirLeft = 0;
  const span = Math.max(0, capped) * AWAY_RATE;
  let ate = 0;
  const ready = [];
  for (const r of known(st)) {
    const was = isReady(r);
    if (isEgg(r)) {
      warm(r, span);
    } else {
      const eaten = eatFor(st, r, span);
      if (eaten > 0) {
        // eaten unseen: no picture shows the last of it
        r.ate = null;
      }
      ate += eaten;
    }
    if (!was && isReady(r)) {
      ready.push(r.uid);
    }
  }
  return {ate, ready};
}

function pet(st, uid) {
  const r = find(st, uid);
  if (!r || !canPet(st, r)) {
    return false;
  }
  r.petAt = clock(st);
  if (isEgg(r)) {
    warm(r, PET_WARMTH);
  } else {
    r.gauge.care++;
  }
  return true;
}

// Feeds one creature by hand, from the kind it is set to eat. Returns which, or null.
function feedOne(st, uid) {
  const r = find(st, uid);
  if (!r || !canFeed(st, r)) {
    return null;
  }
  const id = mealFor(st, r);
  st.counts[id] -= Math.min(1, st.counts[id]);
  r.growth++;
  r.gauge[r.diet]++;
  r.gauge.care++;
  r.feedAt = clock(st);
  r.ate = {id, at: clock(st), isByHand: true};
  return id;
}

// Molts one that is ready and still the form it was seen as: what it becomes is settled now.
function molt(st, uid, from) {
  const r = find(st, uid);
  if (!r || r.form !== from || !isReady(r)) {
    return null;
  }
  const to = heading(st, r).to;
  const res = resOf(st);
  r.form = to;
  r.growth = 0;
  r.gauge = newGauge();
  r.mealIn = mealSeconds(r);
  r.route = [...(Array.isArray(r.route) ? r.route : [from]), to];
  res.seen[to] = true;
  res.top = Math.max(res.top, stageOf(to));
  return {uid, from, to};
}

function setDiet(st, uid, diet) {
  const r = find(st, uid);
  if (!r || !DIETS.includes(diet)) {
    return false;
  }
  r.diet = diet;
  return true;
}
function setPortion(st, uid, portion) {
  const r = find(st, uid);
  if (!r || !PORTIONS.includes(portion)) {
    return false;
  }
  r.portion = portion;
  return true;
}
function setAutoMolt(st, on) {
  resOf(st).auto = !!on;
}
// A name of the player's own, or a default one by its number; a name left empty is the one it was laid with.
function rename(st, uid, name) {
  const r = find(st, uid);
  const isName = typeof name === 'string' || Number.isInteger(name);
  if (!r || !isName) {
    return false;
  }
  const laid = /^r(\d+)$/.exec(uid);
  const isEmpty = typeof name === 'string' && cleanName(name) === '';
  r.name = isEmpty && laid ? Number(laid[1]) % NAMES : nameOr(name);
  return true;
}
// Only a full-grown one goes back to the sea; the book remembers it, and its place gets a new egg.
function release(st, uid, form) {
  const r = find(st, uid);
  if (!r || r.form !== form || !isFinal(r)) {
    return false;
  }
  const res = resOf(st);
  res.list = res.list.filter(other => other !== r);
  res.released++;
  return true;
}

const isStirred = st => !!st.res && st.res.stirLeft > 0;
// Claude's work stirs the water for a while; work in two sittings at once stirs it no more.
function stirWater(st) {
  resOf(st).stirLeft = STIR_WINDOW;
}
// Each of these counts for every hatched resident: the card reads the one its form is decided by.
function count(st, gauge, n) {
  for (const r of known(st)) {
    if (!isEgg(r)) {
      r.gauge[gauge] += n;
    }
  }
}
const markBubble = st =>
  count(st, 'bubbles', isStirred(st) ? STIRRED_BUBBLE : 1);
const markTends = (st, n) => count(st, 'tends', Math.max(0, n));
const markSpring = st => count(st, 'springs', 1);

// Company: each resident adds a little to all the pool makes, more the further it has grown.
const giftMult = st =>
  1 + known(st).reduce((sum, r) => sum + GIFT[stageOf(r.form)], 0);

export {
  RES_VERSION,
  SLOTS_MAX,
  SLOT_AT,
  HATCH_SECONDS,
  PET_WARMTH,
  PET_REST,
  FEED_REST,
  GROWTH,
  MEAL_SECONDS,
  BITES,
  LEAN_EVERY,
  SPARE,
  CARE_MARK,
  TEND_MARK,
  BUBBLE_MARK,
  STIRRED_BUBBLE,
  STIR_WINDOW,
  SPRING_MARK,
  GIFT,
  AWAY_RATE,
  NAME_MAX,
  NAMES,
  STAGES,
  FORMS,
  FORM_BY_ID,
  BRANCHES,
  FOOD,
  DIETS,
  PORTIONS,
  newResidents,
  restoreResidents,
  stageOf,
  isKnown,
  isEgg,
  isFinal,
  need,
  isReady,
  isAsleep,
  slots,
  foodFor,
  mealFor,
  isMakingDo,
  eats,
  clock,
  mealsAhead,
  mealSeconds,
  petWait,
  feedWait,
  canPet,
  canFeed,
  canMolt,
  heading,
  layEggs,
  tickResidents,
  residentsAway,
  pet,
  feedOne,
  molt,
  setDiet,
  setPortion,
  setAutoMolt,
  rename,
  release,
  markBubble,
  markTends,
  markSpring,
  stirWater,
  isStirred,
  giftMult,
  cleanName,
};
