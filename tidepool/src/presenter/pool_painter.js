import {
  bowAt,
  lightAt,
  rainAt,
  secondsIntoDay,
  sunAt,
  tideLevel as levelOf,
  tidePhase,
} from '../domain/clock.js';
import * as R from '../domain/residents.js';
import * as S from '../domain/sim.js';
import * as A from './art.js';
import * as Meal from './meal.js';
import * as RA from './resident_art.js';

const rnd = A.rnd;
const SHOWN = {
  algae: 26,
  barnacle: 30,
  snail: 20,
  crab: 16,
  anemone: 16,
  goby: 14,
  starfish: 12,
  octopus: 8,
  lobster: 8,
  eel: 6,
  otter: 4,
  seal: 4,
  coral: 24,
  urchin: 18,
  shrimp: 16,
  clown: 14,
  trigger: 10,
  shark: 5,
  lion: 8,
  mantis: 8,
  ray: 5,
  grouper: 5,
  dolphin: 4,
  orca: 3,
};
const FONT =
  'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", "PingFang TC", system-ui, sans-serif';
const surfaceYOf = (H, tideLevel) => H * (0.3 - 0.12 * tideLevel);
const waveYOf = (H, tideLevel, x, tm) =>
  surfaceYOf(H, tideLevel) +
  Math.sin(x * 0.03 + tm * 1.5) * 3 +
  Math.sin(x * 0.011 - tm * 0.8) * 2;

const TAU = Math.PI * 2;
const swing = (tm, speed, phase, range) => {
  const angle = tm * speed + phase;
  return {range, period: TAU / speed, angle, at: Math.sin(angle) * range};
};
const sweep = (span, period, done) => ({
  from: -done * span,
  to: (1 - done) * span,
  period,
  done,
});

const EFFECT_SECONDS = {heart: 1 / 0.7, ripple: 0.5, float: 1 / 1.2};

const SCENERY = [
  'sky',
  'rays',
  'school',
  'bloom',
  'motes',
  'surface',
  'weeds',
  'light',
];

const SPECKS = 'specks';

const FED_ENOUGH = 0.999;
const BUBBLE_OUTLINE = 1.6;
const SIZE_SPREAD = 0.12;
const GOLDEN_STEP = 0.618034;
const POP_SECONDS = 0.45;
const HELD_SCALE = 1.18;
const HAND_REACH = 16;
const STARTLE_REACH = 95;
const STARTLE_SECONDS = 0.45;
const STARTLE_HEIGHT = 15;
const HAPPY_HARMONY = 0.999;
const HEART_EVERY = 0.8;
const ORNAMENT_SET_BACK = 4;
const REVEAL_SECONDS = 1.8;
const ROOTED_SPEED = 1.2;
const ROOTED_LEAN = 0.05;
const SCUTTLE_SPEED = 8;
const SCUTTLE_HEIGHT = 1.5;
const STILL_RIPPLE_GROWN = 0.6;
const CRACKS_FROM = 0.5;
const ROCKS_FROM = 0.9;
const BIG_FLOAT_PX = 22;
const FLOAT_PX = 15;
const FLOAT_PX_PER_TAP = 0.7;
const FLOAT_TAPS_MOST = 12;
const SWIMMER_REST_ABOVE = 22;
const WALK_REACH_MOST = 46;
const DEFAULT_HALF = 30;
const WALKER_MIDDLE_UP = 10;
const CROSS_FROM_OUTSIDE = 0.12;

const byDaylightOnly = (x, night) => x * (1 - night);

const marked = (mark, motion, draw) => {
  mark(motion);
  draw();
  mark(null);
};

function wantsOf(st, r) {
  let wants = null;
  for (const sp of S.SPECIES) {
    if (
      sp.eats &&
      st.counts[sp.id] &&
      r.per[sp.id].fed < FED_ENOUGH &&
      (!wants || r.per[sp.id].fed < r.per[wants.id].fed)
    ) {
      wants = sp;
    }
  }
  return wants;
}

function wantsBubble(c, eats, x, y, scale, enlarged = 1) {
  const q = 15 * scale;
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.strokeStyle = '#1d566d';
  c.lineWidth = BUBBLE_OUTLINE / enlarged;
  c.beginPath();
  c.arc(x, y, q, 0.62 * Math.PI, 0.38 * Math.PI);
  c.lineTo(x, y + q * 1.45);
  c.closePath();
  c.fill();
  c.stroke();
  c.save();
  c.translate(x - 11 * scale, y - 11.5 * scale);
  c.scale(0.25 * scale, 0.25 * scale);
  A.icon88(c, eats);
  c.restore();
}

const READY_REACH = 26;
const READY_GLOW = 0.3;
const READY_PULSE = 0.1;

function readyGlow(c, id, x, y, scale) {
  const reach = READY_REACH * scale;
  const g = c.createRadialGradient(x, y, 2 * scale, x, y, reach);
  g.addColorStop(0, `rgba(255,236,170,${READY_GLOW})`);
  g.addColorStop(1, 'rgba(255,236,170,0)');
  c.fillStyle = g;
  c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

function skyOf(st) {
  const wall = st.wall || 0;
  const seconds = secondsIntoDay(wall, st.zone || 0);
  const {dusk, night} = lightAt(seconds);
  const phi = tidePhase(wall);
  return {
    dusk,
    night,
    rain: byDaylightOnly(rainAt(phi), night),
    bow: byDaylightOnly(bowAt(phi), night),
    sun: sunAt(seconds),
  };
}

function tideLevelOf(st) {
  if (S.habOf(st) === 'reef') {
    return 0.5;
  }
  return levelOf(tidePhase(st.wall || 0));
}

function floatSize(isBig, combo = 0) {
  return isBig
    ? BIG_FLOAT_PX
    : FLOAT_PX + Math.min(combo, FLOAT_TAPS_MOST) * FLOAT_PX_PER_TAP;
}

function greetingHeart(spot, u) {
  return {x: spot.x, y: spot.y - 20 * u, q: 6 * u};
}

function paintEffects(c, view) {
  const {hearts, ripples, sparks, floats, mark} = view;
  const risingOnce = (rise, period, a, draw) => {
    if (!mark) {
      draw();
      return;
    }
    const y = {from: 0, to: -rise, period, done: a, once: true};
    marked(mark, {y}, draw);
  };
  for (const h of hearts) {
    const a = mark ? 0 : h.a;
    risingOnce(34, EFFECT_SECONDS.heart, h.a, () =>
      paintHeart(c, h, a, Boolean(mark)),
    );
  }
  c.lineWidth = 2;
  for (const p of ripples) {
    if (p.a < 0) {
      continue;
    }
    const size = mark ? STILL_RIPPLE_GROWN : p.a;
    const fade = mark ? 0 : p.a;
    risingOnce(0, EFFECT_SECONDS.ripple, p.a, () => {
      c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - fade)})`;
      c.beginPath();
      c.arc(p.x, p.y, 6 + size * 28, 0, 7);
      c.stroke();
    });
  }
  for (const p of sparks) {
    if (p.a >= 0) {
      A.blob(
        c,
        p.x,
        p.y,
        p.q * (1 - p.a * 0.5),
        p.q * (1 - p.a * 0.5),
        `rgba(${p.gold ? '255,232,130' : '255,255,255'},${0.9 * (1 - p.a)})`,
      );
    }
  }
  c.textAlign = 'center';
  c.lineJoin = 'round';
  for (const f of floats) {
    const a = mark ? 0 : f.a;
    risingOnce(38, EFFECT_SECONDS.float, f.a, () => paintFloat(c, f, a));
  }
}

function paintHeart(c, h, a, isStill) {
  c.save();
  c.translate(h.x + Math.sin(a * 6) * 4, h.y - a * 34);
  c.globalAlpha = Math.min(1, (1 - a) * 2);
  const q = h.q * (isStill ? 1 : Math.min(1, a * 6 + 0.3));
  c.beginPath();
  c.moveTo(0, q * 0.9);
  c.bezierCurveTo(-q * 1.6, -q * 0.3, -q * 0.7, -q * 1.4, 0, -q * 0.5);
  c.bezierCurveTo(q * 0.7, -q * 1.4, q * 1.6, -q * 0.3, 0, q * 0.9);
  c.fillStyle = '#ff7fa8';
  c.fill();
  c.strokeStyle = '#c2416d';
  c.lineWidth = 1;
  c.stroke();
  c.restore();
}

function paintFloat(c, f, a) {
  const y = f.y - a * 38;
  const al = 1 - a * a;
  c.font = `800 ${f.size}px ${FONT}`;
  c.lineWidth = 4;
  c.strokeStyle = `rgba(10,50,70,${0.75 * al})`;
  c.strokeText(f.text, f.x, y);
  c.fillStyle = f.big ? `rgba(255,236,150,${al})` : `rgba(255,255,255,${al})`;
  c.fillText(f.text, f.x, y);
}

function driftSpot(W, H, tideLevel, drift) {
  const fy = H * A.FLOOR;
  return {
    x: drift.x * W,
    y: fy - (fy - surfaceYOf(H, tideLevel) - 24) * drift.p,
  };
}

function visitorSpot(W, H, visitor) {
  const isPainted = [visitor.px, visitor.py].every(Number.isFinite);
  const hasRisen = [visitor.paintedAt, visitor.rise].every(Number.isFinite);
  const risen = hasRisen ? (visitor.a - visitor.paintedAt) * visitor.rise : 0;
  const stays = isPainted ? visitor.px : (0.15 + 0.7 * visitor.x) * W;
  return {
    x: crossesPool(visitor.id) ? crossingX(W, visitor) : stays,
    y: isPainted ? visitor.py - risen : H / 2,
  };
}

const CROSSERS = ['turtle', 'puffer', 'hermit'];

function crossesPool(id) {
  return CROSSERS.includes(id);
}

function crossingX(W, visitor) {
  const along = -CROSS_FROM_OUTSIDE + (1 + 2 * CROSS_FROM_OUTSIDE) * visitor.a;
  return (visitor.dir > 0 ? along : 1 - along) * W;
}

const SHELL_LINGER = 6;

function seedOf(uid) {
  let seed = 7;
  for (const ch of String(uid)) {
    seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  }
  return seed;
}

const WALL = 0.06;

const EGG = {depthFrom: 0.3, depthSpread: 0.45};
const SWIM = {
  pace: 0.16,
  paceSpread: 0.06,
  phasePerAcross: 6,
  reachShare: 0.3,
  depthFrom: 0.35,
  depthSpread: 0.35,
};
const BOB = {pace: 0.8, phasePerAcross: 9, px: 5};
const ASLEEP_SWIMMER = {from: 0.2, spread: 0.6};
const WALK = {
  pace: 0.07,
  paceSpread: 0.03,
  phasePerAcross: 6,
  depthFrom: 0.3,
  depthSpread: 0.5,
};
const SAND = {belowFloorPx: 6, depthShare: 0.62};

function isSwimmer(resident) {
  return R.FORM_BY_ID[resident.form].swim;
}

function sandYOf(H, floorY) {
  return depthSeed =>
    floorY + SAND.belowFloorPx + depthSeed * (H - floorY) * SAND.depthShare;
}

function placeOf(st, resident) {
  const seed = seedOf(resident.uid);
  const depthSeed = rnd(seed * 3.1 + 5);
  const list = R.knownResidentsOf(st);
  if (isSwimmer(resident)) {
    const place = Math.max(0, list.indexOf(resident)) % R.SLOTS_MAX;
    return {
      across: (place + 0.25 + 0.5 * rnd(seed * 1.7)) / R.SLOTS_MAX,
      depthSeed,
      lanes: 1,
    };
  }
  const ground = list.filter(r => !isSwimmer(r));
  const lanes = Math.max(1, ground.length);
  const lane = Math.max(0, ground.indexOf(resident));
  return {across: (lane + 0.5) / lanes, depthSeed, lanes};
}

function residentPath(view, tm, layout, resident, place, isAsleep) {
  const {W} = view;
  const {unit, surfaceY, floorY, sandY, facing} = layout;
  const {across, depthSeed, lanes} = place;
  const x = (WALL + (1 - 2 * WALL) * across) * W;
  if (R.isEgg(resident)) {
    return {
      x,
      y: sandY(EGG.depthFrom + EGG.depthSpread * depthSeed),
      dir: 1,
      motion: null,
    };
  }
  if (isSwimmer(resident)) {
    const go = swing(
      tm,
      SWIM.pace + depthSeed * SWIM.paceSpread,
      across * SWIM.phasePerAcross,
      SWIM.reachShare * W,
    );
    const bob = swing(tm, BOB.pace, across * BOB.phasePerAcross, BOB.px);
    if (isAsleep) {
      return {
        x: (ASLEEP_SWIMMER.from + ASLEEP_SWIMMER.spread * across) * W,
        y: floorY - SWIMMER_REST_ABOVE * unit,
        dir: 1,
        motion: null,
      };
    }
    return {
      x: 0.5 * W + go.at,
      y:
        surfaceY +
        (SWIM.depthFrom + SWIM.depthSpread * depthSeed) * (floorY - surfaceY) +
        bob.at,
      dir: facing(Math.cos(go.angle)),
      motion: {x: go, y: bob, turns: true},
    };
  }
  const half =
    (RA.RESIDENT_HALF[resident.form] || DEFAULT_HALF) *
    unit *
    (RA.RESIDENT_SCALE[resident.form] || 1);
  const lane = ((1 - 2 * WALL) * W) / lanes;
  const reach = Math.max(0, Math.min(WALK_REACH_MOST * unit, lane / 2 - half));
  const go = swing(
    tm,
    WALK.pace + depthSeed * WALK.paceSpread,
    across * WALK.phasePerAcross,
    reach,
  );
  const y = sandY(WALK.depthFrom + WALK.depthSpread * depthSeed);
  if (isAsleep) {
    return {x, y, dir: 1, motion: null};
  }
  return {
    x: x + go.at,
    y,
    dir: facing(Math.cos(go.angle)),
    motion: {x: go, turns: true},
  };
}

function residentSpot(W, H, st, resident, tm) {
  if (!R.isKnown(resident)) {
    return null;
  }
  const unit = A.unitOf(W, H);
  const floorY = H * A.FLOOR;
  const layout = {
    unit,
    floorY,
    surfaceY: surfaceYOf(H, tideLevelOf(st)),
    sandY: sandYOf(H, floorY),
    facing: v => (v < 0 ? -1 : 1),
  };
  const isAsleep = R.isAsleep(st, resident);
  const path = residentPath(
    {W},
    tm,
    layout,
    resident,
    placeOf(st, resident),
    isAsleep,
  );
  const scale = unit * (RA.RESIDENT_SCALE[resident.form] || 1);
  return {
    x: path.x,
    y: isSwimmer(resident) ? path.y : path.y - WALKER_MIDDLE_UP * scale,
  };
}

const PAINTS_NOTHING = new Proxy(function () {}, {
  get: (target, key) => (key === Symbol.toPrimitive ? () => 0 : PAINTS_NOTHING),
  set: () => true,
  apply: () => PAINTS_NOTHING,
});

function scoutWherePaintedCreaturesStand(view, tm, rates, overrides = {}) {
  const scout = {creatures: [], residents: {}};
  const quiet = {
    ...view,
    scout,
    put: undefined,
    putResident: undefined,
    putWants: () => {},
    putGlow: undefined,
    mark: undefined,
    stills: undefined,
    front: undefined,
    waterline: undefined,
    without: [...SCENERY, SPECKS],
    session: {visitor: null, drifts: []},
    things: [],
    seen: {...view.st.counts},
    born: {},
    hearts: [],
    sparks: [],
    ripples: [],
    floats: [],
    shedShells: [],
    nextHeart: Infinity,
    ...overrides,
  };
  paintPool(PAINTS_NOTHING, quiet, tm, rates);
  return scout;
}

const REGULARS_AT = [0, 9, 18, 27];
const REGULARS_TIDE_LEVEL = 0;

const REGULARS_KEPT = new Map();
const BITES_KEPT = new Map();
const KEPT_MOST = 24;

function keptOrFound(kept, key, find) {
  if (!kept.has(key)) {
    kept.set(key, find());
    if (kept.size > KEPT_MOST) {
      kept.delete(kept.keys().next().value);
    }
  }
  return kept.get(key);
}

function castKeyOf(view, id) {
  const list = R.residentsListOf(view.st);
  return [
    id,
    Math.min(view.st.counts[id], SHOWN[id] ?? Infinity),
    view.W,
    view.H,
    view.density ?? 1,
    S.habOf(view.st),
    view.scene.level,
    R.slots(view.st),
    ...list.map(one => one.uid + one.form),
  ].join('|');
}

function regularsFor(view, r, resident, id) {
  return keptOrFound(
    REGULARS_KEPT,
    resident.uid + '|' + castKeyOf(view, id),
    () => {
      const list = R.knownResidentsOf(view.st);
      const casts = REGULARS_AT.map(tm =>
        scoutWherePaintedCreaturesStand(view, tm, r, {
          tideLevel: REGULARS_TIDE_LEVEL,
        }),
      );
      return Meal.regularsOf(casts, resident.uid, id, {
        place: Math.max(0, list.indexOf(resident)),
        places: Math.max(R.slots(view.st), list.length),
        isWalker: !isSwimmer(resident),
      });
    },
  );
}

function preyFor(view, tm, r, meal, bite) {
  const list = R.residentsListOf(view.st);
  const resident = list.find(one => one.uid === meal.uid);
  const regulars = regularsFor(view, r, resident, meal.id);
  const prey = Meal.preyOf(regulars, meal.nth);
  if (prey === null) {
    return null;
  }
  const key = [
    meal.uid,
    prey.seed,
    Math.round(bite * 10),
    castKeyOf(view, meal.id),
  ].join('|');
  return keptOrFound(BITES_KEPT, key, () => {
    const cast = scoutWherePaintedCreaturesStand(view, tm, r);
    const eater = cast.residents[meal.uid];
    const at = cast.creatures.find(
      one => one.id === prey.id && one.seed === prey.seed,
    );
    return eater && at ? {prey: {...prey, x: at.x, y: at.y}, eater} : null;
  });
}

function mealsShown(view, tm, r) {
  if (view.mealsAs === 'none' || view.scout) {
    return [];
  }
  const ahead = view.ahead || 0;
  const toldWithin = view.mealsAs === 'said' ? Infinity : Meal.MEAL.lead;
  return Meal.mealsNow(view.st, ahead, toldWithin).map(meal => {
    const unseen = {...meal, prey: null, toward: 1, eater: null};
    if (meal.isByHand) {
      return unseen;
    }
    const bite = R.residentsClock(view.st) + ahead - meal.t;
    const found = preyFor(view, tm - meal.t, r, meal, bite);
    if (found === null) {
      return unseen;
    }
    return {
      ...meal,
      prey: {...found.prey, now: null},
      toward: found.prey.x < found.eater.x ? -1 : 1,
      eater: found.eater,
    };
  });
}

function stageMeals(view, r, span, most) {
  const ahead = view.ahead || 0;
  const list = R.residentsListOf(view.st);
  const told = [];
  for (const plan of Meal.mealPlan(view.st, ahead, span)) {
    const resident = list.find(one => one.uid === plan.uid);
    const foodOf = id => R.DIETS.find(diet => R.FOOD[diet].includes(id));
    const isOver =
      plan.first < 0 &&
      plan.meals > 1 &&
      foodOf(plan.ids[0]) !== foodOf(plan.ids[1]);
    const from = isOver ? 1 : 0;
    const meals = plan.meals - from;
    const prey = [];
    for (let bite = from; bite < from + Math.min(most, meals); bite++) {
      const regulars = regularsFor(view, r, resident, plan.ids[bite]);
      const one = Meal.preyOf(regulars, plan.nth + bite);
      if (one !== null) {
        prey.push(one);
      }
    }
    if (prey.length > 0) {
      told.push({
        form: resident.form,
        seed: placeOf(view.st, resident).across,
        first: plan.first + from * plan.every,
        every: plan.every,
        meals,
        prey,
      });
    }
  }
  return told;
}

function paintCrumbs(c, view, meals, u, mouths) {
  const mark = view.mark || (() => {});
  const isSaid = view.mealsAs === 'said';
  for (const meal of meals) {
    const mouth = mouths[meal.uid];
    const from = meal.isByHand
      ? mouth && {x: mouth.x, y: mouth.y + Meal.CRUMB.above * u}
      : meal.prey && (isSaid ? meal.prey : meal.prey.now);
    if (!from || meal.t >= Meal.MEAL.crumbs || (meal.t < 0 && !isSaid)) {
      continue;
    }
    for (let i = 0; i < Meal.CRUMBS; i++) {
      const crumb = Meal.crumbAt(i, isSaid ? 0 : meal.t);
      const draw = () => paintCrumb(c, from, crumb, u);
      if (!isSaid) {
        draw();
        continue;
      }
      const end = Meal.crumbAt(i, Meal.MEAL.crumbs * 0.999);
      const flight = {
        x: (end.x - crumb.x) * u,
        y: (end.y - crumb.y) * u,
        period: Meal.MEAL.crumbs,
        since: meal.t,
      };
      marked(mark, {crumb: flight}, draw);
    }
  }
}

function paintCrumb(c, from, crumb, u) {
  c.beginPath();
  c.arc(from.x + crumb.x * u, from.y + crumb.y * u, crumb.size * u, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fill();
  c.lineWidth = 1.1 * u;
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.stroke();
}

function paintResidents(c, view, tm, layout, meals) {
  const st = view.st;
  const {unit: u} = layout;
  const mouths = {};
  const put = view.putResident || RA.putResident;
  view.resSpots = {};
  for (const shell of view.shedShells || []) {
    const age = tm - shell.t;
    if (age < 0 || age >= SHELL_LINGER) {
      continue;
    }
    const fade = 1 - age / SHELL_LINGER;
    const scale = u * (RA.RESIDENT_SCALE[shell.from] || 1);
    c.save();
    c.translate(shell.x, shell.y);
    c.scale(scale, scale);
    RA.drawMoltShell(c, tm, 0.5, shell.stage, fade);
    c.restore();
    c.strokeStyle = `rgba(255,255,255,${0.6 * fade})`;
    c.lineWidth = 2 * u;
    c.beginPath();
    c.arc(shell.x, shell.y - 10 * u, (14 + 30 * (1 - fade)) * u, 0, TAU);
    c.stroke();
  }
  const list = R.residentsListOf(st);
  for (const resident of list) {
    if (!R.isKnown(resident)) {
      continue;
    }
    const place = placeOf(st, resident);
    const a = place.across;
    const isAsleep = R.isAsleep(st, resident);
    const isReady = R.isReady(resident);
    const isEgg = R.isEgg(resident);
    const isSwimming = isSwimmer(resident);
    const scale = u * (RA.RESIDENT_SCALE[resident.form] || 1);
    const path = residentPath(view, tm, layout, resident, place, isAsleep);
    let {x, y, dir, motion} = path;
    if (view.scout) {
      view.scout.residents[resident.uid] = {x, y, scale};
      continue;
    }
    const meal = meals.find(one => one.uid === resident.uid);
    let stretch = 1;
    if (meal && !isEgg && view.mealsAs === 'said') {
      if (meal.prey !== null && motion) {
        const pathAt = after =>
          residentPath(
            view,
            tm - meal.t + after,
            layout,
            resident,
            place,
            false,
          );
        const from = pathAt(-Meal.MEAL.lead);
        const home = pathAt(Meal.MEAL.hold + Meal.MEAL.back);
        const to = meal.prey.x - meal.toward * Meal.MOUTH * scale;
        const off = from.x + (to - from.x) * Meal.reachAt(-Meal.HOP);
        motion = {
          ...motion,
          meal: {
            t: meal.t,
            toward: meal.toward,
            from: {x: from.x - x, y: from.y - y},
            to: {x: to - x, y: meal.prey.y - y},
            home: {x: home.x - x, y: home.y - y},
            hop: isSwimming
              ? null
              : {
                  off: {x: off - x, y: from.y - y},
                  down: {x: to - x, y: home.y - y},
                },
          },
        };
      }
    } else if (meal && !isEgg) {
      const isAtPrey = meal.prey !== null && meal.prey.now !== null;
      stretch = meal.isByHand || isAtPrey ? Meal.chompAt(meal.t) : 1;
      if (isAtPrey && !meal.isByHand) {
        const reach = Meal.reachAt(meal.t);
        const to = meal.prey.now;
        x += (to.x - meal.toward * Meal.MOUTH * scale - x) * reach;
        y += (to.y - y) * Meal.riseAt(meal.t, !isSwimming);
        const facing = Meal.facingAt(meal.t, meal.toward);
        if (facing !== null) {
          dir = facing;
          motion = null;
        }
      }
    }
    const warmth = isEgg
      ? Math.min(1, resident.growth / R.growthNeeded(resident))
      : 0;
    if (isEgg && warmth >= ROCKS_FROM) {
      x += Math.sin(tm * 18) * 1.2 * u;
    }
    const middle = isSwimming ? y : y - WALKER_MIDDLE_UP * scale;
    if (isReady && motion && view.putGlow) {
      const said = {x: motion.x, y: motion.y};
      view.putGlow(c, 'ready', x, middle, scale, 1, tm, 0, 1, false, 1, said);
    } else if ((isReady || isEgg) && !view.stills) {
      const strength = isReady
        ? READY_GLOW + READY_PULSE * Math.sin(tm * 2.2)
        : 0.25 * warmth;
      const reach = (isReady ? READY_REACH : 18) * scale;
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(x, middle, 2, x, middle, reach);
      g.addColorStop(0, `rgba(255,236,170,${strength})`);
      g.addColorStop(1, 'rgba(255,236,170,0)');
      c.fillStyle = g;
      c.fillRect(x - reach, middle - reach, reach * 2, reach * 2);
      c.globalCompositeOperation = 'source-over';
    }
    const mood = isAsleep ? 0 : 1;
    put(
      c,
      resident.form,
      x,
      y,
      scale,
      dir,
      tm,
      a,
      mood,
      !isSwimming,
      stretch,
      motion,
    );
    if (isEgg && warmth >= CRACKS_FROM && !view.stills) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      RA.drawEggCracks(c, tm, a, warmth);
      c.restore();
    }
    if (isAsleep && !view.stills) {
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 3; i++) {
        c.font = `800 ${Math.round((8 + i * 3) * u)}px ${FONT}`;
        const zx = x + (8 + i * 6) * scale;
        const zy = middle - (10 + i * 7) * scale;
        c.fillText('z', zx, zy);
      }
    }
    view.resSpots[resident.uid] = {
      x,
      y: middle,
      q: HAND_REACH * scale,
      foot: y,
    };
    mouths[resident.uid] = {
      x: x + (dir < 0 ? -1 : 1) * Meal.MOUTH * scale,
      y: middle,
    };
  }
  paintCrumbs(c, view, meals, u, mouths);
}

function paintSky(frame) {
  const {c, W, H, u, sy, tm, sun, bow, rain, night, mark, shows} = frame;
  if (shows('sky')) {
    const sunK = sun.across;
    const sunX = W * (0.14 + 0.72 * sunK);
    const sunY = H * (0.135 - Math.sin(sunK * Math.PI) * 0.085);
    const sunUp = sun.up;
    if (sunUp > 0.01) {
      const low = 1 - Math.sin(sunK * Math.PI);
      const sr = (11 + low * 6) * u;
      const warm = Math.round(250 - low * 70);
      const g = c.createRadialGradient(
        sunX,
        sunY,
        sr * 0.5,
        sunX,
        sunY,
        sr * 5,
      );
      g.addColorStop(
        0,
        `rgba(255,${warm},${Math.round(200 - low * 120)},${0.6 * sunUp})`,
      );
      g.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = g;
      c.fillRect(sunX - sr * 5, sunY - sr * 5, sr * 10, sr * 10);
      c.fillStyle = `rgba(255,${warm},${Math.round(215 - low * 110)},${sunUp})`;
      c.beginPath();
      c.arc(sunX, sunY, sr, 0, 7);
      c.fill();
    }
    if (bow > 0.01) {
      const cols = [
        '255,90,90',
        '255,170,70',
        '255,235,90',
        '110,220,120',
        '90,170,255',
        '170,120,240',
      ];
      c.lineWidth = 5 * u;
      cols.forEach((col, i) => {
        c.strokeStyle = `rgba(${col},${0.5 * bow})`;
        c.beginPath();
        c.arc(W * 0.42, sy + H * 0.1, H * 0.34 - i * 5 * u, Math.PI, 0);
        c.stroke();
      });
    }
    for (let k = 0; k < 5; k++) {
      const row = k % 3;
      const pace = 0.006 + k * 0.002;
      const way = (tm * pace + k * 0.41) % 2.2;
      const x = (way - 0.6) * W;
      const y = H * (0.045 + row * 0.035);
      const q = (20 + row * 7) * u;
      const shade = Math.round(255 - rain * 70);
      marked(mark, {x: sweep(2.2 * W, 2.2 / pace, way / 2.2)}, () => {
        c.fillStyle = `rgba(${shade},${shade},${Math.min(255, shade + 8)},${0.85})`;
        for (let j = -1; j <= 1; j++) {
          c.beginPath();
          c.ellipse(
            x + j * q * 0.8,
            y + Math.abs(j) * q * 0.2,
            q * 0.78,
            q * 0.38,
            0,
            0,
            7,
          );
          c.fill();
        }
      });
    }
    if (rain > 0.01) {
      c.fillStyle = `rgba(70,90,120,${0.3 * rain})`;
      A.fillPictureAndBeyond(c, W, 0, sy + 6);
      c.strokeStyle = `rgba(225,240,255,${0.6 * rain})`;
      c.lineWidth = 1.3 * u;
      c.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = rnd(i * 1.9 + 4) * W * 1.1;
        const y = ((rnd(i * 5.3) + tm * (1.6 + rnd(i) * 0.8)) % 1) * (sy + 10);
        c.moveTo(x - y * 0.12, y);
        c.lineTo(x - y * 0.12 - 2 * u, y + 11 * u);
      }
      c.stroke();
    }
    {
      const sail = (tm * 0.004 + 0.35) % 1.2;
      const bx = (sail - 0.1) * W;
      const by = H * 0.152 + Math.sin(tm * 1.2) * 1;
      const q = 7 * u;
      marked(mark, {x: sweep(1.2 * W, 1.2 / 0.004, sail / 1.2)}, () => {
        c.fillStyle = '#7a4a3a';
        c.beginPath();
        c.moveTo(bx - q, by - q * 0.35);
        c.lineTo(bx + q, by - q * 0.35);
        c.lineTo(bx + q * 0.6, by);
        c.lineTo(bx - q * 0.7, by);
        c.closePath();
        c.fill();
        c.fillStyle = '#fff';
        c.beginPath();
        c.moveTo(bx, by - q * 0.4);
        c.lineTo(bx, by - q * 1.9);
        c.lineTo(bx + q * 0.9, by - q * 0.5);
        c.closePath();
        c.fill();
        c.fillStyle = '#ffb3a0';
        c.beginPath();
        c.moveTo(bx - q * 0.12, by - q * 0.4);
        c.lineTo(bx - q * 0.12, by - q * 1.5);
        c.lineTo(bx - q * 0.7, by - q * 0.5);
        c.closePath();
        c.fill();
      });
      c.strokeStyle = `rgba(60,70,90,${0.8 * (1 - night)})`;
      c.lineWidth = 1.6 * u;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const row = k % 3;
        const pace = 0.022 + k * 0.006;
        const way = (tm * pace + k * 0.47) % 2.2;
        const soar = swing(tm, 0.8, k * 2, 5);
        const gx = (way - 0.6) * W;
        const gy = H * (0.05 + row * 0.028) + soar.at;
        const flap = Math.sin(tm * 7 + k * 2) * 3 * u;
        const g = (5 + row) * u;
        marked(
          mark,
          {x: sweep(2.2 * W, 2.2 / pace, way / 2.2), y: soar},
          () => {
            c.beginPath();
            c.moveTo(gx - g, gy - flap);
            c.quadraticCurveTo(gx - g * 0.4, gy - g * 0.5, gx, gy);
            c.quadraticCurveTo(gx + g * 0.4, gy - g * 0.5, gx + g, gy - flap);
            c.stroke();
          },
        );
      }
    }
  }
}

function paintRays(frame) {
  const {c, W, H, u, sy, fy, tm, sun, night, tideLevel, mark, shows} = frame;
  if (shows('rays')) {
    const sunK = sun.across;
    const lean = (0.5 - (0.14 + 0.72 * sunK)) * 260 * u;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const drift = swing(tm, 0.25, i * 1.7, 26);
      const x = W * (0.08 + i * 0.21) + drift.at;
      const w = (34 + (i % 2) * 30) * u;
      marked(mark, {x: drift}, () => {
        const g = c.createLinearGradient(0, sy, 0, fy);
        g.addColorStop(
          0,
          `rgba(255,255,220,${(0.13 + 0.09 * tideLevel) * (1 - night * 0.6)})`,
        );
        g.addColorStop(1, 'rgba(255,255,220,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x, sy - 6);
        c.lineTo(x + w, sy - 6);
        c.lineTo(x + w * 1.5 + lean, fy + 10);
        c.lineTo(x + lean - w * 0.5, fy + 10);
        c.closePath();
        c.fill();
      });
    }
    c.lineWidth = 2.4 * u;
    c.strokeStyle = 'rgba(255,255,215,0.11)';
    for (let k = 0; k < 6; k++) {
      c.beginPath();
      for (let x = -10; x <= W + 20; x += 14) {
        const y =
          fy +
          6 +
          (k * (H - fy)) / 6 +
          Math.sin(x * 0.021 + tm * 0.9 + k * 1.9) * 7 * u +
          Math.sin(x * 0.047 - tm * 1.3 + k) * 4 * u;
        if (x < 0) {
          c.moveTo(x, y);
        } else {
          c.lineTo(x, y);
        }
      }
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }
}

function paintSchool(frame) {
  const {c, W, u, sy, fy, tm, mark, shows} = frame;
  if (shows('school')) {
    c.fillStyle = 'rgba(14,92,122,0.38)';
    for (let i = 0; i < 11; i++) {
      const way = (tm * 0.018 + i * 0.045 + rnd(i * 2.2) * 0.05) % 1.3;
      const x = (way - 0.15) * W;
      const y =
        sy + (fy - sy) * (0.32 + rnd(i * 3.7) * 0.16) + Math.sin(tm + i) * 4;
      const q = (4 + rnd(i) * 2.5) * u;
      marked(mark, {x: sweep(1.3 * W, 1.3 / 0.018, way / 1.3)}, () => {
        c.beginPath();
        c.ellipse(x, y, q, q * 0.42, 0, 0, 7);
        c.fill();
        c.beginPath();
        c.moveTo(x - q * 0.8, y);
        c.lineTo(x - q * 1.6, y - q * 0.5);
        c.lineTo(x - q * 1.6, y + q * 0.5);
        c.closePath();
        c.fill();
      });
    }
  }
}

function paintBloom(frame, st) {
  const {c, W, H, u, sy, tm, mark, shows} = frame;
  if (st.bloom >= 1 && shows('bloom')) {
    c.globalCompositeOperation = 'lighter';
    const g = c.createLinearGradient(0, sy, 0, H);
    g.addColorStop(0, 'rgba(255,220,120,0.10)');
    g.addColorStop(1, 'rgba(255,170,190,0.05)');
    c.fillStyle = g;
    c.fillRect(0, sy, W, H - sy);
    for (let i = 0; i < 22; i++) {
      const a = rnd(i * 3.7 + 9);
      const b = rnd(i * 1.3 + 4);
      const k = (tm / (6 + a * 5) + b) % 1;
      const x = (0.04 + 0.92 * a) * W + Math.sin(tm + i) * 8 * u;
      const y = H - k * (H - sy);
      const tw = 0.5 + 0.5 * Math.sin(tm * 3 + i * 2);
      marked(mark, {y: sweep(sy - H, 6 + a * 5, k)}, () => {
        A.blob(c, x, y, 7 * u, 7 * u, `rgba(255,225,130,${0.1 * tw})`);
        A.blob(
          c,
          x,
          y,
          1.9 * u,
          1.9 * u,
          `rgba(255,245,200,${0.9 * tw * Math.sin(k * Math.PI)})`,
        );
      });
    }
    c.globalCompositeOperation = 'source-over';
  }
}

function paintMotes(frame) {
  const {c, W, u, sy, fy, tm, mark, shows} = frame;
  if (shows('motes')) {
    for (let i = 0; i < 30; i++) {
      const a = rnd(i * 2.3 + 5);
      const b = rnd(i * 4.1 + 2);
      A.blob(
        c,
        ((a + tm * 0.008 * (0.4 + b)) % 1) * W,
        sy + 8 + ((b + Math.sin(tm * 0.3 + a * 9) * 0.03 + 1) % 1) * (fy - sy),
        (0.8 + a * 1.2) * u,
        (0.8 + a * 1.2) * u,
        'rgba(235,255,250,0.28)',
      );
    }
    c.lineWidth = 1.2;
    for (let i = 0; i < 10; i++) {
      const a = rnd(i * 6.7 + 3);
      const b = rnd(i * 1.9 + 8);
      const p = (tm / (7 + a * 6) + a) % 1;
      const q = (2 + a * 3.5) * u;
      const wobble = swing(tm, 2, a * 9, 4);
      const x = (0.06 + 0.88 * b) * W + wobble.at;
      const y = fy - p * (fy - sy - 6);
      marked(mark, {x: wobble, y: sweep(sy + 6 - fy, 7 + a * 6, p)}, () => {
        c.beginPath();
        c.arc(x, y, q, 0, 7);
        c.fillStyle = 'rgba(255,255,255,0.10)';
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.55)';
        c.stroke();
        A.blob(
          c,
          x - q * 0.35,
          y - q * 0.35,
          q * 0.25,
          q * 0.25,
          'rgba(255,255,255,0.8)',
        );
      });
    }
  }
}

function paintReveal(frame, [x, spotY], k) {
  const {c, W, H, u, sy} = frame;
  const fade = Math.sin(Math.min(1, k * 1.15) * Math.PI);
  const y = spotY + 22 * u;
  c.fillStyle = `rgba(4,30,50,${0.35 * fade})`;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 4, x, y, 90 * u);
  g.addColorStop(0, `rgba(255,246,190,${0.42 * fade})`);
  g.addColorStop(1, 'rgba(255,246,190,0)');
  c.fillStyle = g;
  c.fillRect(x - 95 * u, y - 95 * u, 190 * u, 190 * u);
  c.fillStyle = `rgba(255,250,210,${0.16 * fade})`;
  c.beginPath();
  c.moveTo(x - 30 * u, sy);
  c.lineTo(x + 30 * u, sy);
  c.lineTo(x + 70 * u, y + 20 * u);
  c.lineTo(x - 70 * u, y + 20 * u);
  c.closePath();
  c.fill();
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
  c.lineWidth = 2.5;
  for (const d of [0, 0.25]) {
    if (k > d) {
      c.beginPath();
      c.arc(x, y - 6 * u, (k - d) * 110 * u, 0, 7);
      c.stroke();
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + k * 2;
    const q = (30 + k * 60) * u;
    A.blob(
      c,
      x + Math.cos(a) * q,
      y - 6 * u + Math.sin(a) * q,
      2.5 * u * (1 - k),
      2.5 * u * (1 - k),
      '#fff3a8',
    );
  }
}

function paintVisitor(frame, v, {put, sand}) {
  const {W, u, sy, fy, tm, mark} = frame;
  const cross = crossingX(W, v);
  const age = v.a * v.span;
  const popIn = Math.min(1, age / 0.5);
  const popOut = Math.min(1, (v.span - age) / 0.5);
  let x = cross;
  let y;
  let sc = 1.5;
  let dir = v.dir;
  let shadow = false;
  if (v.id === 'turtle') {
    y = sy + (0.25 + 0.4 * v.y) * (fy - sy) + Math.sin(tm * 1.1) * 8 * u;
    sc = 1.8;
  } else if (v.id === 'puffer') {
    y = sy + (0.3 + 0.4 * v.y) * (fy - sy) + Math.sin(tm * 2.3) * 6 * u;
    sc = v.caught ? 2.1 : 1.45;
  } else if (v.id === 'hermit') {
    y = sand(0.3 + 0.5 * v.y);
    sc = 1.45;
    shadow = true;
  } else if (v.id === 'jelly') {
    x = (0.15 + 0.7 * v.x) * W + Math.sin(tm * 0.8) * 12 * u;
    y = fy - 10 * u - v.a * (fy - sy - 50 * u);
    dir = 1;
    sc = 1.6 * Math.min(popIn, popOut);
  } else {
    x = (0.15 + 0.7 * v.x) * W;
    y = fy - 50 * u - v.y * 60 * u + Math.sin(tm * 1.5) * 5 * u;
    sc = 1.6 * Math.min(popIn, popOut);
  }
  y -= v.out * 46 * u;
  sc *= 1 - v.out * 0.85;
  v.px = x;
  v.py = y - (shadow ? 10 * u : 0);
  v.rise = v.id === 'jelly' ? fy - sy - 50 * u : 0;
  v.paintedAt = v.a;
  const passing = visitorPassingOf(frame, v);
  const drawn = {x, y, sc, dir, shadow};
  if (passing) {
    marked(mark, passing, () => paintVisitorShown(frame, v, drawn, put));
  } else {
    paintVisitorShown(frame, v, drawn, put);
  }
}

function visitorPassingOf(frame, v) {
  const {W, u, sy, fy} = frame;
  if (crossesPool(v.id)) {
    return {x: sweep(v.dir * (1 + 2 * CROSS_FROM_OUTSIDE) * W, v.span, v.a)};
  }
  if (v.id === 'jelly') {
    return {y: sweep(-(fy - sy - 50 * u), v.span, v.a)};
  }
  return null;
}

function paintVisitorShown(frame, v, {x, y, sc, dir, shadow}, put) {
  const {c, u, tm} = frame;
  c.globalCompositeOperation = 'lighter';
  const gl = (30 + Math.sin(tm * 4) * 4) * u;
  const g = c.createRadialGradient(x, v.py, 3, x, v.py, gl);
  g.addColorStop(0, 'rgba(255,240,160,0.34)');
  g.addColorStop(1, 'rgba(255,240,160,0)');
  c.fillStyle = g;
  c.fillRect(x - gl, v.py - gl, gl * 2, gl * 2);
  c.globalCompositeOperation = 'source-over';
  put(c, v.id, x, y, Math.max(0.01, u * sc), dir, tm, 0.37, 1, shadow);
  for (let i = 0; i < 3; i++) {
    const a = tm * 1.6 + i * 2.1;
    const tw = Math.max(0, Math.sin(tm * 3 + i * 2));
    A.blob(
      c,
      x + Math.cos(a) * 26 * u,
      v.py + Math.sin(a) * 18 * u,
      2.2 * u * tw,
      2.2 * u * tw,
      '#fff3a8',
    );
  }
}

function paintWeed(c, {bx, w, h, sway}, H) {
  c.beginPath();
  c.moveTo(bx - w, H + 2);
  c.quadraticCurveTo(bx - w + sway * 0.2, H - h * 0.55, bx + sway, H - h);
  c.quadraticCurveTo(bx + w + sway * 0.5, H - h * 0.5, bx + w, H + 2);
  c.closePath();
  c.fill();
}

const turnWidth = v => {
  const k = Math.max(-1, Math.min(1, v * 5));
  if (Math.abs(k) >= Meal.NARROWEST) {
    return k;
  }
  return k < 0 ? -Meal.NARROWEST : Meal.NARROWEST;
};

function paintPool(c, view, tm, r) {
  const {
    W,
    H,
    scene,
    st,
    session,
    inHand,
    tideLevel,
    things,
    tap,
    seen,
    born,
    hearts,
    sparks,
    ripples,
    floats,
    moved,
    washSeconds,
    density = 1,
  } = view;
  let {reveal, nextHeart} = view;
  const putOne = view.put || A.put;
  const scout = view.scout || null;
  const meals = mealsShown(view, tm, r);
  const firstSeedOfKind = {};
  const put = (c, id, x, y, scale, dir, tm, seed, mood, shadow, long, said) => {
    if (scout) {
      const isFirst = firstSeedOfKind[id] === seed;
      scout.creatures.push({id, seed, x, y, scale, isFirst});
      return;
    }
    const meal = meals.find(
      one => one.prey !== null && one.prey.id === id && one.prey.seed === seed,
    );
    if (!meal) {
      putOne(c, id, x, y, scale, dir, tm, seed, mood, shadow, long, said);
      return;
    }
    meal.prey.now = {x, y};
    if (view.mealsAs === 'said') {
      const told = {...said, eaten: {t: meal.t}};
      putOne(c, id, x, y, scale, dir, tm, seed, mood, shadow, long, told);
      return;
    }
    const size = Meal.preyAt(meal.t);
    if (size > 0.01) {
      putOne(
        c,
        id,
        x,
        y,
        scale * size,
        dir,
        tm,
        seed,
        mood,
        shadow,
        long,
        said,
      );
    }
  };
  const mark = view.mark || (() => {});
  const shows = part => !(view.without && view.without.includes(part));
  const surfaceY = () => surfaceYOf(H, tideLevel);
  const waveY = (x, t) => waveYOf(H, tideLevel, x, t);
  function popScale(id, i, tm) {
    const b = born[id];
    if (!b || i < b.from) {
      return 1;
    }
    const k = (tm - b.t) / POP_SECONDS;
    if (k >= 1) {
      return 1;
    }
    const q = k - 1;
    const s = 2.2;
    return Math.max(0.01, 1 + (s + 1) * q * q * q + s * q * q);
  }
  const fy = scene.fy;
  const u = scene.u;
  const sy = surfaceY();
  const {dusk, night, rain, bow, sun} = skyOf(st);
  const frame = {
    ...{c, W, H, u, sy, fy, tm, tideLevel, mark, shows, waveY},
    ...{dusk, night, rain, bow, sun},
  };
  for (const sp of S.SPECIES) {
    const n = st.counts[sp.id];
    const was = seen[sp.id] || 0;
    if (n > was) {
      born[sp.id] = {from: was, t: tm};
    }
    seen[sp.id] = n;
  }
  const stills = view.stills;
  const still = (name, layer) =>
    stills ? stills(name) : c.drawImage(layer, 0, 0, W, H);
  still('sky', scene.sky);
  paintSky(frame);

  if (stills) {
    stills('under');
  }
  c.save();
  c.beginPath();
  c.moveTo(0, H);
  if (view.waterline === undefined) {
    for (let x = 0; x <= W + 12; x += 12) {
      c.lineTo(x, waveY(x, tm));
    }
  } else {
    c.lineTo(0, view.waterline);
    c.lineTo(W, view.waterline);
  }
  c.lineTo(W, H);
  c.closePath();
  c.clip();
  if (!stills) {
    c.drawImage(scene.under, 0, 0, W, H);
  }

  paintRays(frame);

  const mood = id => (r.per[id] ? r.per[id].fed : 1);
  const eachOfKind = (id, fn) => {
    const n = Math.min(st.counts[id], Math.ceil(SHOWN[id] * density));
    for (let i = 0; i < n; i++) {
      const seed =
        (i * GOLDEN_STEP + rnd(id.length * 13.7 + id.charCodeAt(1))) % 1;
      if (i === 0) {
        firstSeedOfKind[id] = seed;
      }
      fn(
        seed,
        rnd(i * 3.1 + id.charCodeAt(0)),
        popScale(id, i, tm) *
          (1 - SIZE_SPREAD + 2 * SIZE_SPREAD * rnd(i * 9.7 + id.length)),
        i,
      );
    }
  };
  things.length = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const whereItReallyIs = (id, i, x, y, swim) => {
    const key = id + i;
    const m = moved[key];
    const bx = x;
    const by = y;
    if (inHand && inHand.key === key) {
      x = inHand.x;
      y = inHand.y;
    } else if (m) {
      x =
        clamp(x + m.dx * W, 16 * u, W - 16 * u) +
        m.lx +
        Math.sin(m.ly * 0.07) * 3 * u;
      y =
        (swim
          ? clamp(y + m.dy * H, sy + 20 * u, fy - 8 * u)
          : clamp(y + m.dy * H, fy + 8, H - 6 * u)) + m.ly;
    }
    things.push({key, id, x, y, bx, by, swim});
    return [x, y];
  };
  const grip = (id, i) => (inHand && inHand.key === id + i ? HELD_SCALE : 1);
  const sand = sandYOf(H, fy);
  const nearnessScale = b => 0.8 + 0.4 * b;
  const startleLift = (x, y) => {
    const k = tm - tap.t;
    const d = Math.hypot(x - tap.x, y - tap.y);
    const reach = STARTLE_REACH * u;
    if (k < 0 || k > STARTLE_SECONDS || d > reach) {
      return 0;
    }
    const lift = Math.sin((k / STARTLE_SECONDS) * Math.PI);
    return lift * STARTLE_HEIGHT * u * (1 - d / reach);
  };

  paintSchool(frame);

  let firstBarnacle = null;
  eachOfKind('barnacle', (a, b, p) => {
    const k = A.ROCKS[Math.floor(a * 2.999)];
    const ang = Math.PI * (1.14 + 0.72 * rnd(a * 91));
    const d = 0.5 + 0.38 * b;
    const bx = k.x * W + Math.cos(ang) * k.w * W * d;
    const by = fy + 6 + Math.sin(ang) * k.h * H * d;
    if (!firstBarnacle) {
      firstBarnacle = [bx, by - 14 * u];
    }
    put(c, 'barnacle', bx, by, u * 0.9 * p, 1, tm, a, mood('barnacle'), false);
  });

  const floor = [];
  const lay = (id, i, x, y, scale, dir, seed, shadow, jumps, motion) => {
    if (i !== null) {
      [x, y] = whereItReallyIs(id, i, x, y, false);
      scale *= grip(id, i);
    }
    floor.push({id, x, y, scale, dir, seed, shadow, jumps, motion});
  };
  const rooted = a => ({lean: swing(tm, ROOTED_SPEED, a * 9, ROOTED_LEAN)});
  const walk = (speed, a, range) => swing(tm, speed, a * 6, range * u);
  eachOfKind('algae', (a, b, p) =>
    lay(
      'algae',
      null,
      (0.06 + 0.88 * a) * W,
      sand(b * b * 0.75) - 4,
      u * nearnessScale(b * b * 0.75) * 1.1 * p,
      1,
      a,
      false,
      false,
      rooted(a),
    ),
  );
  st.decor.forEach((d, i) => {
    const [x, y] = whereItReallyIs('d', i, d.x * W, sand(d.y), false);
    things[things.length - 1].decor = i;
    floor.push({
      id: 'd_' + d.id,
      x,
      y,
      scale: u * 1.55 * nearnessScale(d.y) * grip('d', i),
      dir: d.f ? -1 : 1,
      seed: 0.3,
      shadow: true,
      jumps: false,
    });
  });
  eachOfKind('coral', (a, b, p) =>
    lay(
      'coral',
      null,
      (0.06 + 0.88 * a) * W,
      sand(b * b * 0.7) - 2,
      u * nearnessScale(b * b * 0.7) * 1.15 * p,
      a > 0.5 ? 1 : -1,
      a,
      false,
      false,
      rooted(a),
    ),
  );
  eachOfKind('urchin', (a, b, p, i) => {
    const go = walk(0.08, a, 12);
    lay(
      'urchin',
      i,
      (0.08 + 0.84 * a) * W + go.at,
      sand(0.15 + b * 0.8),
      u * 1.1 * nearnessScale(b) * p,
      1,
      a,
      true,
      true,
      {x: go},
    );
  });
  eachOfKind('shrimp', (a, b, p, i) => {
    const go = walk(0.3, a, 30);
    lay(
      'shrimp',
      i,
      (0.15 + 0.7 * a) * W + go.at,
      sand(0.1 + b * 0.85),
      u * 1.1 * nearnessScale(b) * p,
      turnWidth(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  eachOfKind('mantis', (a, b, p, i) => {
    const go = walk(0.22, a, 30);
    lay(
      'mantis',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sand(0.2 + b * 0.75),
      u * 1.25 * nearnessScale(b) * p,
      turnWidth(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  eachOfKind('anemone', (a, b, p, i) => {
    const x = (0.08 + 0.84 * a) * W;
    const y = sand(b * 0.6);
    lay(
      'anemone',
      i,
      x,
      y,
      u *
        1.2 *
        nearnessScale(b * 0.6) *
        p *
        (1 - (startleLift(x, y - 10 * u) / (STARTLE_HEIGHT * u)) * 0.4),
      1,
      a,
      true,
      false,
      rooted(a),
    );
  });
  eachOfKind('starfish', (a, b, p, i) =>
    lay(
      'starfish',
      i,
      (0.08 + 0.84 * a) * W,
      sand(0.15 + b * 0.8),
      u * 1.1 * nearnessScale(b) * p,
      1,
      a,
      true,
      true,
    ),
  );
  eachOfKind('snail', (a, b, p, i) => {
    const go = walk(0.12, a, 26);
    lay(
      'snail',
      i,
      (0.13 + 0.74 * a) * W + go.at,
      sand(b),
      u * nearnessScale(b) * p,
      turnWidth(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  eachOfKind('crab', (a, b, p, i) => {
    const go = walk(0.45, a, 34);
    lay(
      'crab',
      i,
      (0.15 + 0.7 * a) * W + go.at,
      sand(0.1 + b * 0.85) -
        Math.abs(Math.sin(tm * SCUTTLE_SPEED + a * 9)) *
          SCUTTLE_HEIGHT *
          u *
          Math.abs(Math.cos(go.angle)),
      u * 1.1 * nearnessScale(b) * p,
      1,
      a,
      true,
      true,
      {
        x: go,
        hop: {
          height: SCUTTLE_HEIGHT * u,
          angle: tm * SCUTTLE_SPEED + a * 9,
          rate: SCUTTLE_SPEED,
        },
      },
    );
  });
  eachOfKind('lobster', (a, b, p, i) => {
    const go = walk(0.2, a, 30);
    lay(
      'lobster',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sand(0.2 + b * 0.75),
      u * 1.25 * nearnessScale(b) * p,
      turnWidth(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  c.lineCap = 'round';
  c.lineWidth = 3 * u;
  for (const f of floor) {
    if (f.id === 'snail' && !stills) {
      const back = f.dir > 0 ? -1 : 1;
      const g = c.createLinearGradient(f.x, 0, f.x + back * 46 * u, 0);
      g.addColorStop(0, 'rgba(120,92,48,0.32)');
      g.addColorStop(1, 'rgba(120,92,48,0)');
      c.strokeStyle = g;
      c.beginPath();
      c.moveTo(f.x + back * 6 * u, f.y + 1);
      c.lineTo(f.x + back * 46 * u, f.y + 1);
      c.stroke();
    }
  }
  const spot = {};
  const firstGoesAcross = {};
  if (firstBarnacle) {
    spot.barnacle = firstBarnacle;
  }
  for (const f of floor) {
    if (!spot[f.id]) {
      spot[f.id] = [f.x, f.y - 30 * f.scale];
      firstGoesAcross[f.id] = f.motion && f.motion.x;
    }
  }
  for (const f of floor) {
    if (A.isOrnament(f.id)) {
      f.depth = f.y - ORNAMENT_SET_BACK * u;
    }
  }
  floor.sort((p, q) => (p.depth || p.y) - (q.depth || q.y));
  const isHappy = r.harmony >= HAPPY_HARMONY && r.kinds > 1;
  if (isHappy && tm > nextHeart && floor.length) {
    const f = floor[Math.floor(Math.random() * floor.length)];
    if (f.id !== 'algae' && f.id !== 'coral' && !A.isOrnament(f.id)) {
      hearts.push({x: f.x, y: f.y - 26 * f.scale, a: 0, q: 4.5 * u});
      nextHeart = tm + HEART_EVERY;
    }
  }
  for (const f of floor) {
    put(
      c,
      f.id,
      f.x,
      f.y - (f.jumps ? startleLift(f.x, f.y) : 0),
      f.scale,
      f.dir,
      tm,
      f.seed,
      mood(f.id),
      f.shadow,
      1,
      f.motion,
    );
  }

  if (st.pearls > 0) {
    put(c, 'oyster', W * 0.66, sand(0.6), u * 1.45, 1, tm, 0.2, 1, true);
  }
  for (const [id, speed, reach, sc, top, room] of [
    ['ray', 0.12, 0.38, 1.4, 9000, 0],
    ['clown', 0.28, 0.34, 1.2, 40, 90],
    ['lion', 0.16, 0.3, 1.35, 60, 130],
    ['trigger', 0.18, 0.36, 1.45, 46, 110],
    ['grouper', 0.11, 0.34, 1.7, 80, 150],
    ['shark', 0.14, 0.4, 1.9, 54, 130],
    ['dolphin', 0.22, 0.42, 1.9, 34, 150],
    ['orca', 0.1, 0.36, 2.5, 60, 170],
  ]) {
    eachOfKind(id, (a, b, p, i) => {
      const go = swing(tm, speed + b * 0.08, a * 6, reach * W);
      const bob = swing(tm, 0.8, a * 9, 5);
      const dir = turnWidth(Math.cos(go.angle));
      const low = top > 999;
      const [x, y] = whereItReallyIs(
        id,
        i,
        0.5 * W + go.at,
        (low
          ? fy - (18 + b * 34) * u
          : sy + top * u + b * Math.max(10, fy - sy - room * u)) + bob.at,
        true,
      );
      if (!spot[id]) {
        spot[id] = [x, y - 16 * u * sc];
        firstGoesAcross[id] = go;
      }
      const dart = startleLift(x, y);
      put(
        c,
        id,
        x + dir * dart * 2,
        y,
        u * sc * nearnessScale(b) * p * grip(id, i),
        dir,
        tm,
        a,
        mood(id),
        false,
        1 + dart * 0.01,
        {x: go, y: bob, turns: true},
      );
    });
  }
  eachOfKind('eel', (a, b, p, i) => {
    const go = swing(tm, 0.2, a * 6, 0.34 * W);
    const bob = swing(tm, 0.7, a * 9, 5);
    const dir = turnWidth(Math.cos(go.angle));
    const [x, y] = whereItReallyIs(
      'eel',
      i,
      0.5 * W + go.at,
      fy - 34 * u - b * (fy - sy) * 0.3 + bob.at,
      true,
    );
    if (!spot.eel) {
      spot.eel = [x, y - 14 * u];
      firstGoesAcross.eel = go;
    }
    put(
      c,
      'eel',
      x,
      y - startleLift(x, y) * 0.5,
      u * 1.3 * p * grip('eel', i),
      dir,
      tm,
      a,
      mood('eel'),
      false,
      1,
      {x: go, y: bob, turns: true},
    );
  });
  eachOfKind('goby', (a, b, p, i) => {
    const go = swing(tm, 0.25 + b * 0.2, a * 6, 0.36 * W);
    const bob = swing(tm, 1, a * 9, 5);
    const [x, y] = whereItReallyIs(
      'goby',
      i,
      0.5 * W + go.at,
      sy + 30 * u + b * (fy - sy - 60 * u) + bob.at,
      true,
    );
    const dart = startleLift(x, y);
    const dir = turnWidth(Math.cos(go.angle));
    if (!spot.goby) {
      spot.goby = [x, y - 12 * u];
      firstGoesAcross.goby = go;
    }
    put(
      c,
      'goby',
      x + dir * dart * 2.5,
      y,
      u * 1.2 * nearnessScale(b) * p * grip('goby', i),
      dir,
      tm,
      a,
      mood('goby'),
      false,
      1 + dart * 0.012,
      {x: go, y: bob, turns: true},
    );
  });
  eachOfKind('seal', (a, b, p, i) => {
    const go = swing(tm, 0.13, a * 6, 0.38 * W);
    const bob = swing(tm, 0.6, a * 9, 6);
    const dir = turnWidth(Math.cos(go.angle));
    const [x, y] = whereItReallyIs(
      'seal',
      i,
      0.5 * W + go.at,
      sy + 50 * u + b * (fy - sy - 110 * u) + bob.at,
      true,
    );
    if (!spot.seal) {
      spot.seal = [x, y - 22 * u];
      firstGoesAcross.seal = go;
    }
    put(
      c,
      'seal',
      x,
      y - startleLift(x, y) * 0.6,
      u * 1.7 * p * grip('seal', i),
      dir,
      tm,
      a,
      mood('seal'),
      false,
      1,
      {x: go, y: bob, turns: true},
    );
  });
  const otters = [];
  eachOfKind('otter', (a, b, p) => {
    const go = swing(tm, 0.15, a * 6, 40 * u);
    const x = (0.16 + 0.68 * a) * W + go.at;
    otters.push([x, p, a, go]);
    if (!spot.otter) {
      spot.otter = [x, sy - 6 * u];
      firstGoesAcross.otter = go;
    }
    things.push({key: null, id: 'otter', x, y: sy - 4 * u});
  });
  eachOfKind('octopus', (a, b, p, i) => {
    const go = swing(tm, 0.2, a * 6, 30 * u);
    const bob = swing(tm, 0.9, a * 9, 8);
    const [x, y] = whereItReallyIs(
      'octopus',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sy + 44 * u + b * (fy - sy - 96 * u) + bob.at,
      true,
    );
    if (!spot.octopus) {
      spot.octopus = [x, y - 30 * u];
      firstGoesAcross.octopus = go;
    }
    put(
      c,
      'octopus',
      x,
      y - startleLift(x, y),
      u * 1.35 * p * grip('octopus', i),
      1,
      tm,
      a,
      mood('octopus'),
      false,
      1 - Math.cos(bob.angle) * 0.05,
      {x: go, y: bob, stretch: 0.05},
    );
  });

  paintResidents(
    c,
    view,
    tm,
    {unit: u, surfaceY: sy, floorY: fy, sandY: sand, facing: turnWidth},
    meals,
  );

  if (session.visitor) {
    paintVisitor(frame, session.visitor, {put, sand});
  }
  if (reveal && reveal.t0 === 0) {
    reveal.t0 = tm;
  }
  if (reveal && tm - reveal.t0 < REVEAL_SECONDS && spot[reveal.id]) {
    const k = (tm - reveal.t0) / REVEAL_SECONDS;
    paintReveal(frame, spot[reveal.id], k);
  } else if (reveal && tm - reveal.t0 >= REVEAL_SECONDS) {
    reveal = null;
  }

  const wants =
    view.wants === undefined
      ? wantsOf(st, r)
      : S.SPECIES.find(sp => sp.id === view.wants && sp.eats) || null;
  if (wants && spot[wants.id]) {
    const bx = spot[wants.id][0];
    const nod = swing(tm, 2.2, 0, 2);
    const by = spot[wants.id][1] - 16 * u + nod.at;
    if (view.putWants) {
      const said = {x: firstGoesAcross[wants.id], y: nod};
      view.putWants(c, wants.eats, bx, by, u, 1, tm, 0, 1, false, 1, said);
    } else {
      marked(mark, {y: nod}, () => {
        wantsBubble(c, wants.eats, bx, by, u);
      });
    }
  }

  paintBloom(frame, st);

  paintMotes(frame);

  c.restore();

  if (shows('surface')) {
    for (const pass of [
      [0, 'rgba(255,255,255,0.85)', 2.5],
      [5, 'rgba(255,255,255,0.3)', 2],
    ]) {
      c.strokeStyle = pass[1];
      c.lineWidth = pass[2];
      c.beginPath();
      for (let x = 0; x <= W + 12; x += 12) {
        c.lineTo(x, waveY(x, tm) + pass[0]);
      }
      c.stroke();
    }
    if (rain > 0.01) {
      c.strokeStyle = `rgba(255,255,255,${0.75 * rain})`;
      c.lineWidth = 1.3;
      for (let i = 0; i < 16; i++) {
        const k = (tm * 1.4 + rnd(i * 3.3)) % 1;
        const x = rnd(i * 7.1 + Math.floor(tm * 1.4 + rnd(i * 3.3))) * W;
        c.beginPath();
        c.ellipse(
          x,
          waveY(x, tm) + 2,
          (3 + k * 9) * u,
          (1 + k * 2.5) * u,
          0,
          0,
          7,
        );
        c.globalAlpha = 1 - k;
        c.stroke();
      }
      c.globalAlpha = 1;
    }
  }
  for (const o of otters) {
    put(
      c,
      'otter',
      o[0],
      waveY(o[0], tm) + 1.5 * u,
      u * 1.3 * o[1],
      1,
      tm,
      o[2],
      mood('otter'),
      false,
      1,
      {x: o[3], wave: {angles: [tm * 1.5, -tm * 0.8]}},
    );
  }
  if (shows('surface')) {
    c.fillStyle = 'rgba(255,255,255,0.9)';
    for (let x = -10; x <= W + 10; x += 9 * u) {
      const patch =
        Math.sin(x * 0.012 + tm * 0.35) +
        Math.sin(x * 0.031 - tm * 0.2) * 0.6 +
        tideLevel * 0.5;
      if (patch < 0.55) {
        continue;
      }
      const q =
        (2.2 + (patch - 0.55) * 3.2) *
        u *
        (0.8 + 0.2 * Math.sin(x * 1.7 + tm * 2));
      c.beginPath();
      c.arc(x, waveY(x, tm) - q * 0.2, q, 0, 7);
      c.fill();
    }
    if (tideLevel > 0.05) {
      for (let i = 0; i < 12; i++) {
        const x = rnd(i * 3.3 + 1) * W;
        const tw = Math.max(0, Math.sin(tm * 3 + i * 2.1));
        A.blob(
          c,
          x,
          waveY(x, tm) + 1,
          2.4 * tw * tideLevel * u,
          2.4 * tw * tideLevel * u,
          'rgba(255,250,200,0.95)',
        );
      }
    }
  }
  if (view.front) {
    view.front(true);
  }
  still('fore', scene.fore);
  if (shows('weeds')) {
    c.fillStyle = 'rgba(6,42,58,0.86)';
    for (const side of [0, 1]) {
      for (let k = 0; k < 5; k++) {
        const bx = side ? W - (4 + k * 15) * u : (4 + k * 15) * u;
        const h = H * (0.24 - k * 0.036);
        const tilt = swing(tm, 0.9, k * 1.3 + side * 2, (9 * u) / h);
        const sway = tilt.at * h + (side ? -1 : 1) * h * 0.18;
        const w = 9 * u;
        marked(mark, {lean: tilt, pivot: [bx, H]}, () =>
          paintWeed(c, {bx, w, h, sway}, H),
        );
      }
    }
  }
  if (view.front) {
    view.front(false);
  }
  paintLight(frame);

  for (const d of session.drifts) {
    const waver = swing(tm, 1.5, d.x * 30, 10);
    const spot = driftSpot(W, H, tideLevel, d);
    const x = spot.x + waver.at;
    const y = spot.y;
    const q = 13 * u * (1 + Math.sin(tm * 6) * 0.07);
    d.px = x;
    d.py = y;
    marked(mark, {x: waver, y: sweep(-(fy - sy - 24), d.span, d.p)}, () => {
      let g = c.createRadialGradient(x, y, q * 0.5, x, y, q * 2.4);
      g.addColorStop(0, 'rgba(255,236,140,0.55)');
      g.addColorStop(1, 'rgba(255,236,140,0)');
      c.fillStyle = g;
      c.fillRect(x - q * 2.5, y - q * 2.5, q * 5, q * 5);
      g = c.createRadialGradient(x - q * 0.3, y - q * 0.3, 1, x, y, q);
      g.addColorStop(0, '#fffbe0');
      g.addColorStop(1, '#ffd24f');
      A.blob(c, x, y, q, q, g, '#c98a12', 1.5);
      c.save();
      c.translate(x, y);
      c.rotate(tm * 1.5);
      c.fillStyle = 'rgba(255,255,255,0.95)';
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const k = i % 2 ? q * 0.14 : q * 0.55;
        c.lineTo(Math.cos(a) * k, Math.sin(a) * k);
      }
      c.closePath();
      c.fill();
      c.restore();
    });
  }
  paintEffects(c, {hearts, ripples, sparks, floats});

  if (washSeconds >= 0) {
    const k = washSeconds / 1.3;
    const x = -W * 0.7 + k * W * 2.4;
    const g = c.createLinearGradient(x, 0, x + W * 0.7, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(160,230,240,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  view.reveal = reveal;
  view.nextHeart = nextHeart;
}

function paintLight(frame) {
  const {c, W, H, u, sy, tm, dusk, night, waveY, shows} = frame;
  if (shows('light')) {
    {
      const g = c.createRadialGradient(
        W / 2,
        H * 0.55,
        Math.min(W, H) * 0.45,
        W / 2,
        H * 0.55,
        Math.max(W, H) * 0.8,
      );
      g.addColorStop(0, 'rgba(4,30,46,0)');
      g.addColorStop(1, 'rgba(4,30,46,0.32)');
      c.fillStyle = g;
      A.fillPictureAndBeyond(c, W, 0, H);
    }

    if (dusk > 0.01) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`);
      g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`);
      g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`);
      g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`);
      c.fillStyle = g;
      A.fillPictureAndBeyond(c, W, 0, H);
    }
    if (night > 0.01) {
      c.fillStyle = `rgba(8,16,62,${0.56 * night})`;
      A.fillPictureAndBeyond(c, W, 0, H);
      for (let i = 0; i < 40; i++) {
        const x = rnd(i * 3.1 + 7) * W;
        const y = rnd(i * 5.7 + 1) * H * 0.28;
        const tw = 0.5 + 0.5 * Math.sin(tm * 2 + i * 1.7);
        if (y < waveY(x, tm) - 6) {
          A.blob(
            c,
            x,
            y,
            (0.7 + rnd(i) * 1.1) * u,
            (0.7 + rnd(i) * 1.1) * u,
            `rgba(255,255,235,${night * (0.4 + 0.6 * tw)})`,
          );
        }
      }
      const mx = W * 0.3;
      const my = Math.min(H * 0.1, sy - 26 * u);
      const mr = 13 * u;
      if (my > mr) {
        const g = c.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2);
        g.addColorStop(0, `rgba(210,230,255,${0.4 * night})`);
        g.addColorStop(1, 'rgba(210,230,255,0)');
        c.fillStyle = g;
        c.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
        A.blob(c, mx, my, mr, mr, `rgba(250,250,230,${night})`);
        A.blob(
          c,
          mx + mr * 0.42,
          my - mr * 0.2,
          mr * 0.86,
          mr * 0.86,
          `rgba(40,52,104,${night})`,
        );
      }
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const w = (26 - i * 3) * u * (0.6 + 0.4 * Math.sin(tm * 3 + i * 2));
        const y = sy + 4 + i * 5 * u;
        c.fillStyle = `rgba(190,220,255,${0.22 * night})`;
        c.fillRect(mx - w / 2 + Math.sin(tm * 2 + i) * 3, y, w, 2 * u);
      }
      paintSpecks(frame);
      c.globalCompositeOperation = 'source-over';
    }
  }
}

function paintSpecks(frame) {
  const {c, W, u, sy, fy, tm, night, shows} = frame;
  for (let i = 0; shows(SPECKS) && i < 30; i++) {
    const a = rnd(i * 2.3 + 5);
    const b = rnd(i * 4.1 + 2);
    const x = ((a + tm * 0.008 * (0.4 + b)) % 1) * W;
    const y =
      sy + 8 + ((b + Math.sin(tm * 0.3 + a * 9) * 0.03 + 1) % 1) * (fy - sy);
    const k = night * (0.5 + 0.5 * Math.sin(tm * 1.3 + i));
    A.blob(c, x, y, 6 * u, 6 * u, `rgba(60,255,220,${0.1 * k})`);
    A.blob(c, x, y, 1.8 * u, 1.8 * u, `rgba(150,255,235,${0.8 * k})`);
  }
}

export {
  paintPool,
  paintEffects,
  driftSpot,
  visitorSpot,
  tideLevelOf,
  skyOf,
  wantsOf,
  wantsBubble,
  readyGlow,
  SCENERY,
  SPECKS,
  FED_ENOUGH,
  floatSize,
  greetingHeart,
  surfaceYOf,
  waveYOf,
  SHOWN,
  FONT,
  EFFECT_SECONDS,
  SHELL_LINGER,
  residentSpot,
  stageMeals,
};
