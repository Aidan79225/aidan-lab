const RES_VERSION = 2;
const SLOTS_MAX = 3;
const SLOT_OPENS_AT_STAGE = [3, 5];
const HATCH_SECONDS = 7200;
const PET_WARMTH_SECONDS = 120;
const PET_REST_SECONDS = 60;
const FEED_REST_SECONDS = 300;
const CREATURES_TO_GROW_BY_STAGE = [0, 300, 800, 950, 1450];
const MEAL_SECONDS = [0, 240, 240, 300, 300, 0];
const CREATURES_A_MEAL_BY_STAGE = [0, 1, 1, 1, 1, 0];
const LEAN_EVERY = 2;
const SPARE = 30;
const CARE_MARK = 40;
const TEND_MARK = 150;
const BUBBLE_MARK = 300;
const STIRRED_BUBBLE = 2;
const STIRRED_SECONDS = 90;
const SPRING_MARK = 3;
const OUTPUT_GIFT_BY_STAGE = [0, 0.01, 0.02, 0.03, 0.04, 0.06];
const AWAY_SHARE_EATEN = 0.25;
const NAME_MAX = 12;
const DEFAULT_NAME_COUNT = 12;

const RESIDENT_NUMBERS_V1 = {
  HATCH_SECONDS: 300,
  CREATURES_TO_GROW_BY_STAGE: [0, 6, 12, 20, 30],
  MARKS: {care: 6, tends: 5, bubbles: 12, springs: 1},
};

const STAGES = ['slack', 'ripple', 'swell', 'crest', 'breaker', 'deep'];
const FINAL = STAGES.length - 1;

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
const ateOr = v =>
  v && typeof v === 'object' && typeof v.id === 'string' && isNumber(v.at)
    ? {id: v.id, at: v.at, isByHand: !!v.isByHand}
    : null;

function isControlCharacter(ch) {
  const code = ch.codePointAt(0);
  return code < 32 || (code >= 127 && code < 160);
}

function cleanName(text) {
  const kept = Array.from(String(text)).filter(ch => !isControlCharacter(ch));
  const trimmed = kept.join('').trim();
  return Array.from(trimmed).slice(0, NAME_MAX).join('').trim();
}

function nameOr(name) {
  if (Number.isInteger(name) && name >= 0 && name < DEFAULT_NAME_COUNT) {
    return name;
  }
  if (typeof name === 'string') {
    const clean = cleanName(name);
    return clean === '' ? 0 : clean;
  }
  return 0;
}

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
    bringOverAsFarAlong(r);
  }
  return r;
}

function bringOverAsFarAlong(r) {
  const stage = stageOf(r.form);
  const was =
    stage === 0
      ? RESIDENT_NUMBERS_V1.HATCH_SECONDS
      : RESIDENT_NUMBERS_V1.CREATURES_TO_GROW_BY_STAGE[stage];
  if (was > 0 && isNumber(growthNeeded(r))) {
    r.growth = Math.min(
      growthNeeded(r),
      Math.ceil((r.growth * growthNeeded(r)) / was),
    );
  }
  const branch = BRANCHES[r.form];
  if (branch && branch.mark) {
    const k = branch.measure;
    r.gauge[k] = Math.ceil(
      (r.gauge[k] * branch.mark) / RESIDENT_NUMBERS_V1.MARKS[k],
    );
  } else if (branch && branch.pick && was > 0) {
    for (const k of Object.keys(branch.pick)) {
      r.gauge[k] = Math.ceil((r.gauge[k] * growthNeeded(r)) / was);
    }
  }
}

const EGG_UID = /^r(\d+)$/;
const eggUid = n => 'r' + n;
function eggNumber(uid) {
  const laid = EGG_UID.exec(uid);
  return laid ? Number(laid[1]) : null;
}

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
    const laid = eggNumber(r.uid);
    if (laid !== null) {
      res.laid = Math.max(res.laid, laid + 1);
    }
  }
  return res;
}

const resOf = st => st.res || (st.res = newResidents());
const listOf = st => (st.res && Array.isArray(st.res.list) ? st.res.list : []);
const known = st => listOf(st).filter(isKnown);
const find = (st, uid) => known(st).find(r => r.uid === uid) || null;

const stageOf = formId => (FORM_BY_ID[formId] ? FORM_BY_ID[formId].stage : -1);
const isKnown = r => !!r && !!FORM_BY_ID[r.form];
const isEgg = r => isKnown(r) && stageOf(r.form) === 0;
const isFinal = r => isKnown(r) && stageOf(r.form) === FINAL;
const eats = r => isKnown(r) && !isEgg(r) && !isFinal(r);
function growthNeeded(r) {
  const stage = stageOf(r.form);
  if (stage === 0) {
    return HATCH_SECONDS;
  }
  return stage > 0 && stage < FINAL
    ? CREATURES_TO_GROW_BY_STAGE[stage]
    : Infinity;
}
const isReady = r => isKnown(r) && !isFinal(r) && r.growth >= growthNeeded(r);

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
const mealFor = (st, r) =>
  foodFor(st, r.diet) ??
  foodFor(
    st,
    DIETS.find(diet => diet !== r.diet),
  );
const isMakingDo = (st, r) =>
  eats(r) &&
  !isReady(r) &&
  foodFor(st, r.diet) === null &&
  mealFor(st, r) !== null;
const isAsleep = (st, r) => eats(r) && !isReady(r) && mealFor(st, r) === null;

const slots = st =>
  Math.min(
    SLOTS_MAX,
    1 +
      SLOT_OPENS_AT_STAGE.filter(s => ((st.res && st.res.top) || 0) >= s)
        .length,
  );
const mealSeconds = r =>
  MEAL_SECONDS[stageOf(r.form)] * (r.portion === 'lean' ? LEAN_EVERY : 1);
const residentsClock = st => (st.res && st.res.t) || 0;
const waitFrom = (st, at, rest) =>
  at === null || at === undefined
    ? 0
    : Math.max(0, at + rest - residentsClock(st));
const petWait = (st, r) => waitFrom(st, r.petAt, PET_REST_SECONDS);
const feedWait = (st, r) => waitFrom(st, r.feedAt, FEED_REST_SECONDS);
const canPet = (st, r) => isKnown(r) && petWait(st, r) === 0;
const canFeed = (st, r) =>
  eats(r) && !isReady(r) && feedWait(st, r) === 0 && mealFor(st, r) !== null;
const canMolt = r => isReady(r);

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

function layEggs(st) {
  if (!(st.best && st.best.goby > 0)) {
    return [];
  }
  const res = resOf(st);
  const laid = [];
  while (res.list.length < slots(st)) {
    const r = newResident(
      eggUid(res.laid),
      res.laid % DEFAULT_NAME_COUNT,
      res.t,
    );
    res.laid++;
    res.list.push(r);
    res.seen.rivetroe = true;
    laid.push(r.uid);
  }
  return laid;
}

function eatMeal(st, r, id) {
  const stage = stageOf(r.form);
  const n = Math.min(
    CREATURES_A_MEAL_BY_STAGE[stage],
    st.counts[id],
    growthNeeded(r) - r.growth,
  );
  st.counts[id] -= n;
  r.growth += n;
  r.gauge[r.diet] += n;
  r.gauge[r.portion]++;
  return n;
}

const isMealDue = r => r.mealIn <= 0;

function forgetMealsStillOverdue(r) {
  r.mealIn = Math.max(0, r.mealIn);
}

function eatFor(st, r, seconds) {
  const meals = [];
  if (!eats(r) || isReady(r) || isAsleep(st, r)) {
    return meals;
  }
  r.mealIn -= seconds;
  while (isMealDue(r) && !isReady(r)) {
    const id = mealFor(st, r);
    if (id === null) {
      break;
    }
    const n = eatMeal(st, r, id);
    const fellDueAt = residentsClock(st) + r.mealIn;
    r.ate = {id, at: fellDueAt, isByHand: false};
    meals.push({type: 'residentAte', uid: r.uid, id, n});
    r.mealIn += mealSeconds(r);
  }
  forgetMealsStillOverdue(r);
  return meals;
}

const creaturesEatenIn = meals => meals.reduce((sum, meal) => sum + meal.n, 0);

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
      for (const meal of eatFor(then, r, step)) {
        meals.push({uid: r.uid, id: meal.id, in: gone});
      }
    }
  }
  return meals;
}

const warm = (r, seconds) => {
  r.growth = Math.min(HATCH_SECONDS, r.growth + seconds);
};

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
      events.push(...eatFor(st, r, dt));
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

function forgetMealNobodySaw(r) {
  r.ate = null;
}

function residentsAway(st, seconds, capped) {
  const res = resOf(st);
  res.t += Math.max(0, seconds);
  res.stirLeft = 0;
  const span = Math.max(0, capped) * AWAY_SHARE_EATEN;
  let ate = 0;
  const ready = [];
  for (const r of known(st)) {
    const was = isReady(r);
    if (isEgg(r)) {
      warm(r, span);
    } else {
      const eaten = creaturesEatenIn(eatFor(st, r, span));
      if (eaten > 0) {
        forgetMealNobodySaw(r);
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
  r.petAt = residentsClock(st);
  if (isEgg(r)) {
    warm(r, PET_WARMTH_SECONDS);
  } else {
    r.gauge.care++;
  }
  return true;
}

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
  r.feedAt = residentsClock(st);
  r.ate = {id, at: residentsClock(st), isByHand: true};
  return id;
}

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
function rename(st, uid, name) {
  const r = find(st, uid);
  const isName = typeof name === 'string' || Number.isInteger(name);
  if (!r || !isName) {
    return false;
  }
  const laid = eggNumber(uid);
  const isEmpty = typeof name === 'string' && cleanName(name) === '';
  r.name = isEmpty && laid !== null ? laid % DEFAULT_NAME_COUNT : nameOr(name);
  return true;
}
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
function stirWater(st) {
  resOf(st).stirLeft = STIRRED_SECONDS;
}
function countForEveryHatched(st, gauge, n) {
  for (const r of known(st)) {
    if (!isEgg(r)) {
      r.gauge[gauge] += n;
    }
  }
}
const markBubble = st =>
  countForEveryHatched(st, 'bubbles', isStirred(st) ? STIRRED_BUBBLE : 1);
const markTends = (st, n) => countForEveryHatched(st, 'tends', Math.max(0, n));
const markSpring = st => countForEveryHatched(st, 'springs', 1);

const giftMult = st =>
  1 +
  known(st).reduce((sum, r) => sum + OUTPUT_GIFT_BY_STAGE[stageOf(r.form)], 0);

export {
  RES_VERSION,
  listOf as residentsListOf,
  known as knownResidentsOf,
  SLOTS_MAX,
  SLOT_OPENS_AT_STAGE,
  HATCH_SECONDS,
  PET_WARMTH_SECONDS,
  PET_REST_SECONDS,
  FEED_REST_SECONDS,
  CREATURES_TO_GROW_BY_STAGE,
  MEAL_SECONDS,
  CREATURES_A_MEAL_BY_STAGE,
  LEAN_EVERY,
  SPARE,
  CARE_MARK,
  TEND_MARK,
  BUBBLE_MARK,
  STIRRED_BUBBLE,
  STIRRED_SECONDS,
  SPRING_MARK,
  OUTPUT_GIFT_BY_STAGE,
  AWAY_SHARE_EATEN,
  NAME_MAX,
  DEFAULT_NAME_COUNT,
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
  growthNeeded,
  isReady,
  isAsleep,
  slots,
  foodFor,
  mealFor,
  isMakingDo,
  eats,
  residentsClock,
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
