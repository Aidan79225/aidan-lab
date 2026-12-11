// Little Tide Pool — the picture of the pool at one moment, painted through whatever 2D context it is handed:
// the web page's canvas, or one that writes SVG. What is shown comes in as `view`; nothing here reads a screen.
import {
  bowAt,
  dayS,
  lightAt,
  rainAt,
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

// How a thing is moving, said for a surface that cannot be painted again every frame and so has to carry the
// motion on by itself. `put` is handed {x, y, lean, turns} for a creature; `view.mark`, given, is told the same
// of the scenery painted between that call and the next one with null. x and y are each a swing or a sweep, lean
// is a swing in radians about `pivot` (its own foot, for a creature), and turns says it faces the way it goes.
const TAU = Math.PI * 2;
// A swing goes `range` either side of its middle, round once in `period` seconds; it is at `angle` of the way
// round now, which puts it `at` from the middle.
const swing = (tm, speed, phase, range) => {
  const angle = tm * speed + phase;
  return {range, period: TAU / speed, angle, at: Math.sin(angle) * range};
};
// A sweep crosses `span` in `period` seconds and starts over; it is `done` of the way across now, so its ends
// lie `from` and `to` away from where it is painted.
const sweep = (span, period, done) => ({
  from: -done * span,
  to: (1 - done) * span,
  period,
  done,
});

/** How long each passing mark of something done lasts, in seconds. */
const EFFECT_SECONDS = {heart: 1 / 0.7, ripple: 0.5, float: 1 / 1.2};

/**
 * The parts of the pool that move by the clock alone, each of which a
 * picture may be painted without (`view.without`), for a surface that draws
 * them some other way:
 * - sky: the sun, the rainbow, the drifting clouds, the rain, the boat and
 *   the gulls;
 * - rays: the shafts of light and the light's lines on the sand;
 * - school: the far school of small fish;
 * - bloom: the gold of a bloom and its rising lights;
 * - motes: the drifting specks and the bubbles;
 * - surface: the surface's two lines, the rain's rings, the foam and the
 *   sparkles;
 * - weeds: the dark weed in the bottom corners;
 * - light: all that lies over the whole pool: its darker edges, the dusk,
 *   the night, and the night's stars, moon, moon path and glowing specks.
 *
 * The glowing specks, which are many, may be left out by themselves as
 * `SPECKS`, a part of the light and no part of this list.
 */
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

/** The night's glowing specks, as `view.without` may name them alone. */
const SPECKS = 'specks';

/** Below this much fed, a kind is hungry and may say so. */
const FED_ENOUGH = 0.999;

/**
 * @param {!Object<string, *>} st The pool.
 * @param {!Object<string, *>} r Its rates, as `sim.rates` gives them.
 * @return {?Object} The hungriest kind that eats, which says what it is
 *     missing; null where none is hungry.
 */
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

/**
 * Paints the bubble a hungry kind says what it is missing in. It takes what
 * art.js's `put` takes, as far as it goes, so that a surface which stamps
 * drawings can stamp this one.
 * @param {!CanvasRenderingContext2D} c
 * @param {string} eats The kind that is missing.
 * @param {number} x The bubble's middle.
 * @param {number} y
 * @param {number} scale The picture's unit.
 * @param {number=} enlarged How many times larger the surface shows what is
 *     drawn here, where it stamps it: the outline is drawn that much
 *     thinner, to come out as thick as it does anywhere.
 */
function wantsBubble(c, eats, x, y, scale, enlarged = 1) {
  const q = 15 * scale;
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.strokeStyle = '#1d566d';
  // the outline is as thick at every size
  c.lineWidth = 1.6 / enlarged;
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

/** A resident ready to molt glows so far about its middle, at its own
 * size, and so strongly, more and less by so much as it pulses. */
const READY_REACH = 26;
const READY_GLOW = 0.3;
const READY_PULSE = 0.1;

/**
 * Paints the glow of a resident ready to molt, steady, for a surface that
 * moves it with its resident. It takes what `put` takes, as far as it goes.
 * @param {!CanvasRenderingContext2D} c
 * @param {string} id Not read: there is one such glow.
 * @param {number} x Its middle.
 * @param {number} y
 * @param {number} scale The resident's.
 */
function readyGlow(c, id, x, y, scale) {
  const reach = READY_REACH * scale;
  const g = c.createRadialGradient(x, y, 2 * scale, x, y, reach);
  g.addColorStop(0, `rgba(255,236,170,${READY_GLOW})`);
  g.addColorStop(1, 'rgba(255,236,170,0)');
  c.fillStyle = g;
  c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

/**
 * The sky over the pool at its moment. The light is the player's own day
 * (clock.js keeps its hours): light, a warm dusk, a blue night, dawn. A
 * shower passes on the rising tide and leaves a rainbow, by daylight only:
 * rain over stars has never been looked at.
 * @param {!Object<string, *>} st The pool.
 * @return {{dusk: number, night: number, rain: number, bow: number,
 *     sun: {across: number, up: number}}} How far into dusk and into night
 *     it is, how hard it rains and how bright the rainbow stands, 0 to 1
 *     each, and where the sun is (clock.js's `sunAt`).
 */
function skyOf(st) {
  const wall = st.wall || 0;
  const seconds = dayS(wall, st.zone || 0);
  const {dusk, night} = lightAt(seconds);
  const phi = tidePhase(wall);
  return {
    dusk,
    night,
    rain: rainAt(phi) * (1 - night),
    bow: bowAt(phi) * (1 - night),
    sun: sunAt(seconds),
  };
}

/**
 * @param {!Object<string, *>} st The pool.
 * @return {number} How high its water stands, 0 at low water to 1 at high:
 *     the sea's own height, which rises and falls over six hours each; the
 *     reef's water is drawn at one height always.
 */
function tideLevelOf(st) {
  if (S.habOf(st) === 'reef') {
    return 0.5;
  }
  return levelOf(tidePhase(st.wall || 0));
}

/**
 * @param {boolean} isBig Whether it is a great deal.
 * @param {number=} combo How long a run of taps it comes in.
 * @return {number} The size of the figure that floats up, in pixels.
 */
function floatSize(isBig, combo = 0) {
  return isBig ? 22 : 15 + Math.min(combo, 12) * 0.7;
}

/**
 * @param {{x: number, y: number}} spot Where a visitor was greeted.
 * @param {number} u The picture's unit, as `unitOf` gives it.
 * @return {{x: number, y: number, q: number}} The heart that answers.
 */
function greetingHeart(spot, u) {
  return {x: spot.x, y: spot.y - 20 * u, q: 6 * u};
}

/**
 * Paints what answers something done: hearts, ripples, sparks and the
 * figures that float up. Each is so far through its life, `a` from 0 to 1.
 * Given a `mark`, each is painted as it begins and the rest of its life is
 * described, for a surface that moves marks by itself.
 * @param {!CanvasRenderingContext2D} c
 * @param {{hearts: !Array<!Object>, ripples: !Array<!Object>,
 *     sparks: !Array<!Object>, floats: !Array<!Object>,
 *     mark: (function(?Object)|undefined)}} view
 */
function paintEffects(c, view) {
  const {hearts, ripples, sparks, floats, mark} = view;
  // a whole life, as a rise that happens once and fades: it is painted where
  // it begins, and is `a` of the way through
  const rest = (rise, period, a) =>
    mark && mark({y: {from: 0, to: -rise, period, done: a, once: true}});
  const done = () => mark && mark(null);
  for (const h of hearts) {
    const a = mark ? 0 : h.a;
    rest(34, EFFECT_SECONDS.heart, h.a);
    c.save();
    c.translate(h.x + Math.sin(a * 6) * 4, h.y - a * 34);
    c.globalAlpha = Math.min(1, (1 - a) * 2);
    const q = h.q * (mark ? 1 : Math.min(1, a * 6 + 0.3));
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
    done();
  }
  c.lineWidth = 2;
  for (const p of ripples) {
    if (p.a < 0) {
      continue;
    }
    // a still ring is painted part grown, and only fades
    const size = mark ? 0.6 : p.a;
    const fade = mark ? 0 : p.a;
    rest(0, EFFECT_SECONDS.ripple, p.a);
    c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - fade)})`;
    c.beginPath();
    c.arc(p.x, p.y, 6 + size * 28, 0, 7);
    c.stroke();
    done();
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
    rest(38, EFFECT_SECONDS.float, f.a);
    const y = f.y - a * 38;
    const al = 1 - a * a;
    c.font = `800 ${f.size}px ${FONT}`;
    c.lineWidth = 4;
    c.strokeStyle = `rgba(10,50,70,${0.75 * al})`;
    c.strokeText(f.text, f.x, y);
    c.fillStyle = f.big ? `rgba(255,236,150,${al})` : `rgba(255,255,255,${al})`;
    c.fillText(f.text, f.x, y);
    done();
  }
}

/**
 * @param {number} W The picture's width.
 * @param {number} H Its height.
 * @param {number} tideLevel 0 at low tide to 1 at high.
 * @param {{x: number, p: number}} drift A bubble on its way up.
 * @return {{x: number, y: number}} Where it is, but for its wavering.
 */
function driftSpot(W, H, tideLevel, drift) {
  const fy = H * A.FLOOR;
  return {
    x: drift.x * W,
    y: fy - (fy - surfaceYOf(H, tideLevel) - 24) * drift.p,
  };
}

/**
 * @param {number} W The picture's width.
 * @param {number} H Its height.
 * @param {!Object<string, *>} visitor Whoever is passing through.
 * @return {{x: number, y: number}} About where it is: as far as it has come
 *     since it was last painted, or the middle if it never was.
 */
function visitorSpot(W, H, visitor) {
  // one painted by an older version, or in no picture at all, says less
  const isPainted = [visitor.px, visitor.py].every(Number.isFinite);
  const hasRisen = [visitor.paintedAt, visitor.rise].every(Number.isFinite);
  const risen = hasRisen ? (visitor.a - visitor.paintedAt) * visitor.rise : 0;
  const stays = isPainted ? visitor.px : (0.15 + 0.7 * visitor.x) * W;
  return {
    x: crossesPool(visitor.id) ? crossingX(W, visitor) : stays,
    y: isPainted ? visitor.py - risen : H / 2,
  };
}

/** The visitors that pass from one side of the pool to the other. */
const CROSSERS = ['turtle', 'puffer', 'hermit'];

/**
 * @param {string} id A visitor.
 * @return {boolean} Whether it crosses the pool; the rest stay where they
 *     came in.
 */
function crossesPool(id) {
  return CROSSERS.includes(id);
}

/**
 * @param {number} W The picture's width.
 * @param {!Object<string, *>} visitor Whoever is passing through.
 * @return {number} How far across those that cross the pool have come.
 */
function crossingX(W, visitor) {
  const along = -0.12 + 1.24 * visitor.a;
  return (visitor.dir > 0 ? along : 1 - along) * W;
}

/** How long the shell a resident molted out of lies on the sand, in seconds. */
const SHELL_LINGER = 6;

/**
 * @param {string} uid A resident.
 * @return {number} A number of its own, the same every time, to place it by.
 */
function seedOf(uid) {
  let seed = 7;
  for (const ch of String(uid)) {
    seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  }
  return seed;
}

/** The part of the sand at each side kept clear for the rock walls. */
const WALL = 0.06;

/**
 * The numbers a resident is placed by. Those on the sand, eggs and walkers,
 * share its width out between them, a lane each, so none stands over another
 * or over an egg; a swimmer has the water, and its place in the nest says
 * where it roams.
 * @param {!Object<string, *>} st The pool.
 * @param {!Object<string, *>} resident One of its residents.
 * @return {{a: number, b: number, lanes: number}} Across and down, each from
 *     0 to 1, and how many lanes the sand is shared into.
 */
function placeOf(st, resident) {
  const seed = seedOf(resident.uid);
  const b = rnd(seed * 3.1 + 5);
  const list = ((st.res && st.res.list) || []).filter(R.isKnown);
  if (R.FORM_BY_ID[resident.form].swim) {
    const place = Math.max(0, list.indexOf(resident)) % R.SLOTS_MAX;
    return {
      a: (place + 0.25 + 0.5 * rnd(seed * 1.7)) / R.SLOTS_MAX,
      b,
      lanes: 1,
    };
  }
  const ground = list.filter(r => !R.FORM_BY_ID[r.form].swim);
  const lanes = Math.max(1, ground.length);
  const lane = Math.max(0, ground.indexOf(resident));
  return {a: (lane + 0.5) / lanes, b, lanes};
}

/**
 * Where a resident is and how it moves: an egg lies still on the sand, a
 * walker goes to and fro along it, a swimmer roams the water, and one asleep
 * stays where it is.
 * @return {{x: number, y: number, dir: number, motion: ?Object}}
 */
function residentPath(view, tm, at, resident, place, isAsleep) {
  const {W} = view;
  const {u, sy, fy, sand, turn} = at;
  const {a, b, lanes} = place;
  // on the sand, the middle of its lane
  const x = (WALL + (1 - 2 * WALL) * a) * W;
  if (R.isEgg(resident)) {
    return {x, y: sand(0.3 + 0.45 * b), dir: 1, motion: null};
  }
  const isSwimmer = R.FORM_BY_ID[resident.form].swim;
  if (isSwimmer) {
    const go = swing(tm, 0.16 + b * 0.06, a * 6, 0.3 * W);
    const bob = swing(tm, 0.8, a * 9, 5);
    if (isAsleep) {
      // resting just over the sand where it stopped
      return {x: (0.2 + 0.6 * a) * W, y: fy - 22 * u, dir: 1, motion: null};
    }
    return {
      x: 0.5 * W + go.at,
      y: sy + (0.35 + 0.35 * b) * (fy - sy) + bob.at,
      dir: turn(Math.cos(go.angle)),
      motion: {x: go, y: bob, turns: true},
    };
  }
  // it walks to and fro within its lane, the whole of it clear of the next lane and of the walls
  const half =
    (RA.RESIDENT_HALF[resident.form] || 30) *
    u *
    (RA.RESIDENT_SCALE[resident.form] || 1);
  const lane = ((1 - 2 * WALL) * W) / lanes;
  const reach = Math.max(0, Math.min(46 * u, lane / 2 - half));
  const go = swing(tm, 0.07 + b * 0.03, a * 6, reach);
  const y = sand(0.3 + 0.5 * b);
  if (isAsleep) {
    return {x, y, dir: 1, motion: null};
  }
  return {
    x: x + go.at,
    y,
    dir: turn(Math.cos(go.angle)),
    motion: {x: go, turns: true},
  };
}

/**
 * @param {number} W The picture's width.
 * @param {number} H
 * @param {!Object<string, *>} st The pool.
 * @param {!Object<string, *>} resident One of its residents.
 * @param {number} tm The moment, in seconds.
 * @return {?{x: number, y: number}} Where the middle of it is then; null for
 *     one this version cannot paint.
 */
function residentSpot(W, H, st, resident, tm) {
  if (!R.isKnown(resident)) {
    return null;
  }
  const u = A.unitOf(W, H);
  const fy = H * A.FLOOR;
  const at = {
    u,
    fy,
    sy: surfaceYOf(H, tideLevelOf(st)),
    sand: b => fy + 6 + b * (H - fy) * 0.62,
    turn: v => (v < 0 ? -1 : 1),
  };
  const isAsleep = R.isAsleep(st, resident);
  const path = residentPath(
    {W},
    tm,
    at,
    resident,
    placeOf(st, resident),
    isAsleep,
  );
  const scale = u * (RA.RESIDENT_SCALE[resident.form] || 1);
  const isSwimmer = R.FORM_BY_ID[resident.form].swim;
  return {x: path.x, y: isSwimmer ? path.y : path.y - 10 * scale};
}

/** A context that takes every call and paints nothing: for a look at where
 * everyone would be, with no picture made. */
const NOTHING = new Proxy(function () {}, {
  get: (target, key) => (key === Symbol.toPrimitive ? () => 0 : NOTHING),
  set: () => true,
  apply: () => NOTHING,
});

/**
 * @param {!Object<string, *>} view As `paintPool` has it.
 * @param {number} tm A moment, in seconds.
 * @param {!Object} r The pool's rates.
 * @param {!Object<string, *>=} as What of the view is taken otherwise.
 * @return {{creatures: !Array<!Object>, residents: !Object<string, !Object>}}
 *     Where every creature and resident is put at that moment, were the
 *     pool painted then with no meal on: each creature's kind, the seed it
 *     is told from the others of its kind by, its place, its size and
 *     whether it is its kind's first; each resident's place and size, by
 *     its uid.
 */
function castAt(view, tm, r, as = {}) {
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
    molts: [],
    nextHeart: Infinity,
    ...as,
  };
  paintPool(NOTHING, quiet, tm, r);
  return scout;
}

/**
 * The moments a resident's regulars are found at, on the painter's clock,
 * and the tide then: the same for every picture, so that each names the
 * same creatures (meal.js's `regularsOf`).
 */
const REGULARS_AT = [0, 9, 18, 27];
const REGULARS_TIDE = 0;

/** What was scouted of late, by what it was scouted for: a meal is painted
 * many times over. */
const REGULARS_KEPT = new Map();
const BITES_KEPT = new Map();
const KEPT_MOST = 24;

/**
 * @param {!Map<string, *>} kept What was found of late.
 * @param {string} key What for.
 * @param {function(): *} find Finds it, where it is not kept.
 * @return {*} What was found for the key.
 */
function keptOr(kept, key, find) {
  if (!kept.has(key)) {
    kept.set(key, find());
    if (kept.size > KEPT_MOST) {
      kept.delete(kept.keys().next().value);
    }
  }
  return kept.get(key);
}

/**
 * @param {!Object<string, *>} view As `paintPool` has it.
 * @param {string} id A kind.
 * @return {string} All that says where the picture's creatures of the kind
 *     and its residents are put, the moment apart: a meal eats only what
 *     the pool has to spare, so the kind is shown as many before as after.
 */
function castOf(view, id) {
  const list = (view.st.res && view.st.res.list) || [];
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

/**
 * @param {!Object<string, *>} view As `paintPool` has it.
 * @param {!Object} r The pool's rates.
 * @param {!Object<string, *>} resident One of the pool's residents.
 * @param {string} id The kind it eats.
 * @return {!Array<{id: string, seed: number}>} Its regulars of the kind
 *     (meal.js's `regularsOf`), the same whenever the picture is painted
 *     and however its tide stands.
 */
function regularsFor(view, r, resident, id) {
  return keptOr(REGULARS_KEPT, resident.uid + '|' + castOf(view, id), () => {
    const list = ((view.st.res && view.st.res.list) || []).filter(R.isKnown);
    const casts = REGULARS_AT.map(tm =>
      castAt(view, tm, r, {tideLevel: REGULARS_TIDE}),
    );
    return Meal.regularsOf(casts, resident.uid, id, {
      place: Math.max(0, list.indexOf(resident)),
      places: Math.max(R.slots(view.st), list.length),
      isWalker: !R.FORM_BY_ID[resident.form].swim,
    });
  });
}

/**
 * @param {!Object<string, *>} view As `paintPool` has it.
 * @param {number} tm The painter's moment of the bite.
 * @param {!Object} r The pool's rates.
 * @param {{uid: string, id: string, nth: number}} meal Who eats, what kind,
 *     and which of its meals it is.
 * @param {number} bite The bite's moment on the residents' clock, which
 *     tells one meal from the next.
 * @return {?{prey: {id: string, seed: number, x: number, y: number},
 *     eater: {x: number, y: number, scale: number}}} The creature the
 *     resident goes for, where it is at the bite, and where the resident's
 *     own place is then; null where none of the kind is shown.
 */
function preyFor(view, tm, r, meal, bite) {
  const list = (view.st.res && view.st.res.list) || [];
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
    castOf(view, meal.id),
  ].join('|');
  return keptOr(BITES_KEPT, key, () => {
    const cast = castAt(view, tm, r);
    const eater = cast.residents[meal.uid];
    const at = cast.creatures.find(
      one => one.id === prey.id && one.seed === prey.seed,
    );
    return eater && at ? {prey: {...prey, x: at.x, y: at.y}, eater} : null;
  });
}

/**
 * The meals a picture shows, each with the creature it goes for.
 * `view.mealsAs` says how the surface shows a meal: unless said, the
 * painter poses it as it is at the picture's moment; 'said', the surface
 * moves things by itself, and is told of each meal on or to come in what
 * its resident and its prey are put with; 'none', it shows none (the
 * stage's own picture, whose shader plays them from `stageMeals`).
 * `view.ahead` is how many seconds on from the pool's own moment the
 * picture is.
 * @param {!Object<string, *>} view
 * @param {number} tm The picture's moment.
 * @param {!Object} r The pool's rates.
 * @return {!Array<!Object>} Each meal as meal.js's `mealOf` has it, with
 *     `prey` (null where none is shown, or it is fed by hand), `toward`,
 *     the side its prey lies on of it at the bite, and `eater`, where its
 *     own place is at the bite.
 */
function mealsShown(view, tm, r) {
  if (view.mealsAs === 'none' || view.scout) {
    return [];
  }
  const ahead = view.ahead || 0;
  const within = view.mealsAs === 'said' ? Infinity : Meal.MEAL.lead;
  return Meal.mealsNow(view.st, ahead, within).map(meal => {
    const unseen = {...meal, prey: null, toward: 1, eater: null};
    if (meal.isByHand) {
      return unseen;
    }
    const bite = R.clock(view.st) + ahead - meal.t;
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

/**
 * The meals to come, for the stage, whose shader plays them by itself: for
 * each resident that eats, its bites as a beat (meal.js's `mealPlan`),
 * and the creatures its first bites take, each told as `put` is handed
 * it: its kind and its seed. They are the ones every other picture has it
 * go for at those bites, and, while it keeps to one kind, at every bite
 * after: its regulars, in turn.
 * @param {!Object<string, *>} view As `paintPool` has it; `ahead` is how
 *     far on from the pool's own moment the picture's is.
 * @param {!Object} r The pool's rates.
 * @param {number} span How long the picture may stand, in seconds.
 * @param {number} most How many prey a resident is told at most: its bites
 *     take them in turn.
 * @return {!Array<{form: string, seed: number, first: number, every: number,
 *     meals: number, prey: !Array<{id: string, seed: number}>}>} Each
 *     eater by its form and the seed `putResident` is handed for it.
 */
function stageMeals(view, r, span, most) {
  const ahead = view.ahead || 0;
  const list = (view.st.res && view.st.res.list) || [];
  const told = [];
  for (const plan of Meal.mealPlan(view.st, ahead, span)) {
    const resident = list.find(one => one.uid === plan.uid);
    // a bite just past that was its last of one food (it makes do with
    // the other from here, or has its own again) is left out: the
    // creatures told are taken in turn for as long as the picture stands,
    // and are to be of what it eats from here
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
        seed: placeOf(view.st, resident).a,
        first: plan.first + from * plan.every,
        every: plan.every,
        meals,
        prey,
      });
    }
  }
  return told;
}

/**
 * Paints the crumbs of the meals just bitten: a puff of small bubbles out
 * and up from each bitten creature's place, or from the resident itself
 * where it was fed by hand, from its mouth (`mouths`, by its uid). On a
 * surface that moves things by itself each is put where it starts, and its
 * way is said through `mark`.
 */
function paintCrumbs(c, view, meals, u, mouths) {
  const mark = view.mark || (() => {});
  const isSaid = view.mealsAs === 'said';
  for (const meal of meals) {
    const mouth = mouths[meal.uid];
    // on a surface that plays the meal itself the crumbs wait where the
    // prey will be at the bite; elsewhere they are where it is now
    const from = meal.isByHand
      ? mouth && {x: mouth.x, y: mouth.y + Meal.CRUMB.above * u}
      : meal.prey && (isSaid ? meal.prey : meal.prey.now);
    if (!from || meal.t >= Meal.MEAL.crumbs || (meal.t < 0 && !isSaid)) {
      continue;
    }
    for (let i = 0; i < Meal.CRUMBS; i++) {
      const crumb = Meal.crumbAt(i, isSaid ? 0 : meal.t);
      if (isSaid) {
        const end = Meal.crumbAt(i, Meal.MEAL.crumbs * 0.999);
        mark({
          crumb: {
            x: (end.x - crumb.x) * u,
            y: (end.y - crumb.y) * u,
            period: Meal.MEAL.crumbs,
            since: meal.t,
          },
        });
      }
      c.beginPath();
      c.arc(from.x + crumb.x * u, from.y + crumb.y * u, crumb.size * u, 0, TAU);
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.fill();
      c.lineWidth = 1.1 * u;
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.stroke();
      if (isSaid) {
        mark(null);
      }
    }
  }
}

/**
 * Paints the residents: an egg glowing as it warms and cracking near its
 * hatching, the rest about the pool, asleep with nothing to eat and aglow
 * when ready to molt; one at a meal going for its prey, biting and coming
 * home, with the crumbs of the bite (`meals`, as `mealsShown` has them);
 * and the shells of those that just molted. Where each
 * is goes in `view.resSpots`, for a hand to find it.
 * @param {!CanvasRenderingContext2D} c
 * @param {!Object<string, *>} view As `paintPool` has it, with `molts` the
 *     molts of the last moments, `putResident` a surface's own way of
 *     putting one down, and `putGlow` its own way of putting down the glow
 *     of one that is ready and about (`readyGlow` is the drawing).
 * @param {number} tm
 * @param {{u: number, sy: number, fy: number, sand: function(number): number,
 *     turn: function(number): number}} at The scene's measures.
 */
function paintResidents(c, view, tm, at, meals) {
  const st = view.st;
  const {u} = at;
  // where each one's mouth is: the crumbs of what a hand gives it fall there
  const mouths = {};
  const put = view.putResident || RA.putResident;
  view.resSpots = {};
  for (const shell of view.molts || []) {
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
    // and a ring of light where it came out
    c.strokeStyle = `rgba(255,255,255,${0.6 * fade})`;
    c.lineWidth = 2 * u;
    c.beginPath();
    c.arc(shell.x, shell.y - 10 * u, (14 + 30 * (1 - fade)) * u, 0, TAU);
    c.stroke();
  }
  const list = (st.res && st.res.list) || [];
  for (const resident of list) {
    if (!R.isKnown(resident)) {
      continue;
    }
    const place = placeOf(st, resident);
    const a = place.a;
    const isAsleep = R.isAsleep(st, resident);
    const isReady = R.isReady(resident);
    const isEgg = R.isEgg(resident);
    const isSwimmer = R.FORM_BY_ID[resident.form].swim;
    const scale = u * (RA.RESIDENT_SCALE[resident.form] || 1);
    const path = residentPath(view, tm, at, resident, place, isAsleep);
    let {x, y, dir, motion} = path;
    if (view.scout) {
      view.scout.residents[resident.uid] = {x, y, scale};
      continue;
    }
    // at a meal: on its way to its prey, at it, or on its way home
    const meal = meals.find(one => one.uid === resident.uid);
    let stretch = 1;
    if (meal && !isEgg && view.mealsAs === 'said') {
      if (meal.prey !== null && motion) {
        // the surface plays it: from where its own way has it as it sets
        // off, to its prey as the bite falls, and home to where it then is
        const pathAt = after =>
          residentPath(view, tm - meal.t + after, at, resident, place, false);
        const from = pathAt(-Meal.MEAL.lead);
        const home = pathAt(Meal.MEAL.hold + Meal.MEAL.back);
        const to = meal.prey.x - meal.toward * Meal.MOUTH * scale;
        // a walker's hop: where it leaves the floor, and where it lands
        const off = from.x + (to - from.x) * Meal.reachAt(-Meal.HOP);
        motion = {
          ...motion,
          meal: {
            t: meal.t,
            toward: meal.toward,
            from: {x: from.x - x, y: from.y - y},
            to: {x: to - x, y: meal.prey.y - y},
            home: {x: home.x - x, y: home.y - y},
            hop: isSwimmer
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
      // it bites what a hand gives it where it is, or its prey; with no
      // prey shown it eats unseen
      stretch = meal.isByHand || isAtPrey ? Meal.chompAt(meal.t) : 1;
      if (isAtPrey && !meal.isByHand) {
        const reach = Meal.reachAt(meal.t);
        const to = meal.prey.now;
        x += (to.x - meal.toward * Meal.MOUTH * scale - x) * reach;
        y += (to.y - y) * Meal.riseAt(meal.t, !isSwimmer);
        const facing = Meal.facingAt(meal.t, meal.toward);
        if (facing !== null) {
          dir = facing;
          // it goes its own way again once it is home
          motion = null;
        }
      }
    }
    const warmth = isEgg ? Math.min(1, resident.growth / R.need(resident)) : 0;
    if (isEgg && warmth >= 0.9) {
      // nearly out: it rocks
      x += Math.sin(tm * 18) * 1.2 * u;
    }
    // the middle of it, for a glow and for a hand to find
    const middle = isSwimmer ? y : y - 10 * scale;
    if (isReady && motion && view.putGlow) {
      // on a surface that moves things by itself, the glow of one that is
      // about goes with it, across and up and down, and never turns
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
      !isSwimmer,
      stretch,
      motion,
    );
    if (isEgg && warmth >= 0.5 && !view.stills) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      RA.drawEggCracks(c, tm, a, warmth);
      c.restore();
    }
    if (isAsleep && !view.stills) {
      // a few z's drift up over a sleeper
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 3; i++) {
        c.font = `800 ${Math.round((8 + i * 3) * u)}px ${FONT}`;
        const zx = x + (8 + i * 6) * scale;
        const zy = middle - (10 + i * 7) * scale;
        c.fillText('z', zx, zy);
      }
    }
    view.resSpots[resident.uid] = {x, y: middle, q: 16 * scale, foot: y};
    mouths[resident.uid] = {
      x: x + (dir < 0 ? -1 : 1) * Meal.MOUTH * scale,
      y: middle,
    };
  }
  paintCrumbs(c, view, meals, u, mouths);
}

// `view` holds the pool (st, session), the canvas size and scene layers, and the passing effects. `reveal` and
// `nextHeart` are kept on it between frames. `density` thins the crowd for a picture that must stay small.
// `put`, given, stands in for art.js's own: a surface that can stamp copies of one drawing passes it.
// `mark`, given, hears how each piece of scenery is moving: a surface that animates by itself passes it.
// `without`, given, lists the parts of `SCENERY` to leave out (and `SPECKS`, for those alone). `waterline`, given, is the height the still
// water layer is cut off at, straight across, in place of the moving wave. `wants`, given, is the kind whose
// want is shown (null for none) in place of the hungriest; `putWants`, given, stands in for `wantsBubble` as
// `put` does for art.js's own, and is told how the bubble goes: across with its host, and its own nod.
// `stills`, given, makes a picture to lay over another that already holds all that stays still: the painter
// then draws only its `SCENERY` and, through `put`, the creatures. In place of each still layer it calls
// `stills` with its name, 'sky', 'under' (before the water is cut at the wave) or 'fore', and it leaves out
// its own marks on a creature: a snail's trail, an egg's glow and cracks, a walker's glow, a sleeper's z's.
function paintPool(c, view, tm, r) {
  const {
    W,
    H,
    scene,
    st,
    session,
    held,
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
    washT,
    density = 1,
  } = view;
  let {reveal, nextHeart} = view;
  const putOne = view.put || A.put; // how one creature gets onto the picture: painted, unless the surface has a cheaper way
  // a look at where everyone is paints nobody, and only hears of them
  const scout = view.scout || null;
  // the meals on, each with the creature it goes for; and each kind's first, by its seed
  const meals = mealsShown(view, tm, r);
  const firsts = {};
  const put = (c, id, x, y, scale, dir, tm, seed, mood, shadow, long, said) => {
    if (scout) {
      const isFirst = firsts[id] === seed;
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
    // the creature a resident goes for: gone at the bite, and another of
    // its kind out where it was a little later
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
  // A newly bought creature pops in with a little overshoot.
  function popScale(id, i, tm) {
    const b = born[id];
    if (!b || i < b.from) {
      return 1;
    }
    const k = (tm - b.t) / 0.45;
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
  const turn = v => {
    const k = Math.max(-1, Math.min(1, v * 5));
    return Math.abs(k) < 0.18 ? (k < 0 ? -0.18 : 0.18) : k;
  }; // turning round takes a moment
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
  if (shows('sky')) {
    // the sun crosses the sky by day and sinks, large and orange, at dusk;
    // unseen, it goes back as the night lifts, and rises as the day ends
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
    for (let k = 0; k < 3; k++) {
      // clouds that drift, grey when it rains
      const pace = 0.006 + k * 0.002;
      const way = (tm * pace + k * 0.41) % 1.4;
      const x = (way - 0.2) * W;
      const y = H * (0.045 + k * 0.035);
      const q = (20 + k * 7) * u;
      const shade = Math.round(255 - rain * 70);
      mark({x: sweep(1.4 * W, 1.4 / pace, way / 1.4)});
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
      mark(null);
    }
    if (rain > 0.01) {
      c.fillStyle = `rgba(70,90,120,${0.3 * rain})`;
      c.fillRect(0, 0, W, sy + 6);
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
      // far off: a little boat on the horizon, gulls overhead by day
      const sail = (tm * 0.004 + 0.35) % 1.2;
      const bx = (sail - 0.1) * W;
      const by = H * 0.152 + Math.sin(tm * 1.2) * 1;
      const q = 7 * u;
      mark({x: sweep(1.2 * W, 1.2 / 0.004, sail / 1.2)});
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
      mark(null);
      c.strokeStyle = `rgba(60,70,90,${0.8 * (1 - night)})`;
      c.lineWidth = 1.6 * u;
      c.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const pace = 0.022 + k * 0.006;
        const way = (tm * pace + k * 0.47) % 1.4;
        const soar = swing(tm, 0.8, k * 2, 5);
        const gx = (way - 0.2) * W;
        const gy = H * (0.05 + k * 0.028) + soar.at;
        const flap = Math.sin(tm * 7 + k * 2) * 3 * u;
        const g = (5 + k) * u;
        mark({x: sweep(1.4 * W, 1.4 / pace, way / 1.4), y: soar});
        c.beginPath();
        c.moveTo(gx - g, gy - flap);
        c.quadraticCurveTo(gx - g * 0.4, gy - g * 0.5, gx, gy);
        c.quadraticCurveTo(gx + g * 0.4, gy - g * 0.5, gx + g, gy - flap);
        c.stroke();
        mark(null);
      }
    }
  }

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

  if (shows('rays')) {
    // light: shafts from the surface, a moving net of caustics on the sand
    // shafts lean away from the sun, and swing back with it before dawn
    const sunK = sun.across;
    const lean = (0.5 - (0.14 + 0.72 * sunK)) * 260 * u;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const drift = swing(tm, 0.25, i * 1.7, 26);
      const x = W * (0.08 + i * 0.21) + drift.at;
      const w = (34 + (i % 2) * 30) * u;
      mark({x: drift});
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
      mark(null);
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

  const mood = id => (r.per[id] ? r.per[id].fed : 1);
  const each = (id, fn) => {
    const n = Math.min(st.counts[id], Math.ceil(SHOWN[id] * density));
    // the golden ratio spreads them evenly however many there are
    for (let i = 0; i < n; i++) {
      const seed =
        (i * 0.618034 + rnd(id.length * 13.7 + id.charCodeAt(1))) % 1;
      if (i === 0) {
        firsts[id] = seed;
      }
      fn(
        seed,
        rnd(i * 3.1 + id.charCodeAt(0)),
        popScale(id, i, tm) * (0.88 + 0.24 * rnd(i * 9.7 + id.length)),
        i,
      );
    } // no two quite the same size
  };
  // where one really is: its own path, shifted to wherever you last set it down, or in your hand
  things.length = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const place = (id, i, x, y, swim) => {
    const key = id + i;
    const m = moved[key];
    const bx = x;
    const by = y;
    if (held && held.key === key) {
      x = held.x;
      y = held.y;
    } else if (m) {
      // still drifting down from where it was let go, if it has not settled yet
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
  const grip = (id, i) => (held && held.key === id + i ? 1.18 : 1);
  const sand = b => fy + 6 + b * (H - fy) * 0.62;
  const near = b => 0.8 + 0.4 * b; // lower on the screen is nearer to you, so bigger
  // a tap startles whoever is close to it
  const hop = (x, y) => {
    const k = tm - tap.t;
    const d = Math.hypot(x - tap.x, y - tap.y);
    const reach = 95 * u;
    return k < 0 || k > 0.45 || d > reach
      ? 0
      : Math.sin((k / 0.45) * Math.PI) * 15 * u * (1 - d / reach);
  };

  if (shows('school')) {
    // far away: a school of small fish, only silhouettes
    c.fillStyle = 'rgba(14,92,122,0.38)';
    for (let i = 0; i < 11; i++) {
      const way = (tm * 0.018 + i * 0.045 + rnd(i * 2.2) * 0.05) % 1.3;
      const x = (way - 0.15) * W;
      const y =
        sy + (fy - sy) * (0.32 + rnd(i * 3.7) * 0.16) + Math.sin(tm + i) * 4;
      const q = (4 + rnd(i) * 2.5) * u;
      mark({x: sweep(1.3 * W, 1.3 / 0.018, way / 1.3)});
      c.beginPath();
      c.ellipse(x, y, q, q * 0.42, 0, 0, 7);
      c.fill();
      c.beginPath();
      c.moveTo(x - q * 0.8, y);
      c.lineTo(x - q * 1.6, y - q * 0.5);
      c.lineTo(x - q * 1.6, y + q * 0.5);
      c.closePath();
      c.fill();
      mark(null);
    }
  }

  let firstBarnacle = null;
  each('barnacle', (a, b, p) => {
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

  // everything on the sand is drawn back to front
  const floor = [];
  const lay = (id, i, x, y, sc, dir, a, shadow, jumps, motion) => {
    if (i !== null) {
      [x, y] = place(id, i, x, y, false);
      sc *= grip(id, i);
    }
    floor.push([id, x, y, sc, dir, a, shadow, jumps, motion]);
  };
  // what is rooted leans with the water, as its own drawing does
  const rooted = a => ({lean: swing(tm, 1.2, a * 9, 0.05)});
  // what walks the sand goes to and fro about its own patch
  const walk = (speed, a, range) => swing(tm, speed, a * 6, range * u);
  each('algae', (a, b, p) =>
    lay(
      'algae',
      null,
      (0.06 + 0.88 * a) * W,
      sand(b * b * 0.75) - 4,
      u * near(b * b * 0.75) * 1.1 * p,
      1,
      a,
      false,
      false,
      rooted(a),
    ),
  );
  // an alarmed anemone pulls itself in
  st.decor.forEach((d, i) => {
    const [x, y] = place('d', i, d.x * W, sand(d.y), false);
    things[things.length - 1].decor = i;
    floor.push([
      'd_' + d.id,
      x,
      y,
      u * 1.55 * near(d.y) * grip('d', i),
      d.f ? -1 : 1,
      0.3,
      true,
      false,
    ]);
  });
  each('coral', (a, b, p) =>
    lay(
      'coral',
      null,
      (0.06 + 0.88 * a) * W,
      sand(b * b * 0.7) - 2,
      u * near(b * b * 0.7) * 1.15 * p,
      a > 0.5 ? 1 : -1,
      a,
      false,
      false,
      rooted(a),
    ),
  );
  each('urchin', (a, b, p, i) => {
    const go = walk(0.08, a, 12);
    lay(
      'urchin',
      i,
      (0.08 + 0.84 * a) * W + go.at,
      sand(0.15 + b * 0.8),
      u * 1.1 * near(b) * p,
      1,
      a,
      true,
      true,
      {x: go},
    );
  });
  each('shrimp', (a, b, p, i) => {
    const go = walk(0.3, a, 30);
    lay(
      'shrimp',
      i,
      (0.15 + 0.7 * a) * W + go.at,
      sand(0.1 + b * 0.85),
      u * 1.1 * near(b) * p,
      turn(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  each('mantis', (a, b, p, i) => {
    const go = walk(0.22, a, 30);
    lay(
      'mantis',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sand(0.2 + b * 0.75),
      u * 1.25 * near(b) * p,
      turn(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  each('anemone', (a, b, p, i) => {
    const x = (0.08 + 0.84 * a) * W;
    const y = sand(b * 0.6);
    lay(
      'anemone',
      i,
      x,
      y,
      u * 1.2 * near(b * 0.6) * p * (1 - (hop(x, y - 10 * u) / (15 * u)) * 0.4),
      1,
      a,
      true,
      false,
      rooted(a),
    );
  });
  each('starfish', (a, b, p, i) =>
    lay(
      'starfish',
      i,
      (0.08 + 0.84 * a) * W,
      sand(0.15 + b * 0.8),
      u * 1.1 * near(b) * p,
      1,
      a,
      true,
      true,
    ),
  );
  each('snail', (a, b, p, i) => {
    const go = walk(0.12, a, 26);
    lay(
      'snail',
      i,
      (0.13 + 0.74 * a) * W + go.at,
      sand(b),
      u * near(b) * p,
      turn(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  each('crab', (a, b, p, i) => {
    const go = walk(0.45, a, 34);
    lay(
      'crab',
      i,
      (0.15 + 0.7 * a) * W + go.at,
      sand(0.1 + b * 0.85) -
        Math.abs(Math.sin(tm * 8 + a * 9)) *
          1.5 *
          u *
          Math.abs(Math.cos(go.angle)),
      u * 1.1 * near(b) * p,
      1,
      a,
      true,
      true,
      // it scuttles: hops, eight radians a second, while it walks
      {x: go, hop: {height: 1.5 * u, angle: tm * 8 + a * 9, rate: 8}},
    );
  });
  each('lobster', (a, b, p, i) => {
    const go = walk(0.2, a, 30);
    lay(
      'lobster',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sand(0.2 + b * 0.75),
      u * 1.25 * near(b) * p,
      turn(Math.cos(go.angle)),
      a,
      true,
      true,
      {x: go, turns: true},
    );
  });
  c.lineCap = 'round';
  c.lineWidth = 3 * u;
  for (const f of floor) {
    if (f[0] === 'snail' && !stills) {
      // a snail leaves a damp trail behind it
      const back = f[4] > 0 ? -1 : 1;
      const g = c.createLinearGradient(f[1], 0, f[1] + back * 46 * u, 0);
      g.addColorStop(0, 'rgba(120,92,48,0.32)');
      g.addColorStop(1, 'rgba(120,92,48,0)');
      c.strokeStyle = g;
      c.beginPath();
      c.moveTo(f[1] + back * 6 * u, f[2] + 1);
      c.lineTo(f[1] + back * 46 * u, f[2] + 1);
      c.stroke();
    }
  }
  const spot = {};
  // how the one at each kind's spot goes across, where it does
  const going = {};
  if (firstBarnacle) {
    spot.barnacle = firstBarnacle;
  }
  for (const f of floor) {
    if (!spot[f[0]]) {
      spot[f[0]] = [f[1], f[2] - 30 * f[3]];
      going[f[0]] = f[8] && f[8].x;
    }
  }
  for (const f of floor) {
    if (f[0][1] === '_') {
      f[9] = f[2] - 4 * u;
    }
  } // a creature standing level with an ornament is in front of it
  floor.sort((p, q) => (p[9] || p[2]) - (q[9] || q[2]));
  if (r.harmony >= 0.999 && r.kinds > 1 && tm > nextHeart && floor.length) {
    // a well-fed pool is a happy one
    const f = floor[Math.floor(Math.random() * floor.length)];
    if (f[0] !== 'algae' && f[0] !== 'coral' && f[0][1] !== '_') {
      hearts.push({x: f[1], y: f[2] - 26 * f[3], a: 0, q: 4.5 * u});
      nextHeart = tm + 0.8;
    }
  }
  for (const f of floor) {
    put(
      c,
      f[0],
      f[1],
      f[2] - (f[7] ? hop(f[1], f[2]) : 0),
      f[3],
      f[4],
      tm,
      f[5],
      mood(f[0]),
      f[6],
      1,
      f[8],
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
    each(id, (a, b, p, i) => {
      const go = swing(tm, speed + b * 0.08, a * 6, reach * W);
      const bob = swing(tm, 0.8, a * 9, 5);
      const dir = turn(Math.cos(go.angle));
      const low = top > 999; // the ray keeps close to the sand
      const [x, y] = place(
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
        going[id] = go;
      }
      const dart = hop(x, y);
      put(
        c,
        id,
        x + dir * dart * 2,
        y,
        u * sc * near(b) * p * grip(id, i),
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
  each('eel', (a, b, p, i) => {
    const go = swing(tm, 0.2, a * 6, 0.34 * W);
    const bob = swing(tm, 0.7, a * 9, 5);
    const dir = turn(Math.cos(go.angle));
    const [x, y] = place(
      'eel',
      i,
      0.5 * W + go.at,
      fy - 34 * u - b * (fy - sy) * 0.3 + bob.at,
      true,
    );
    if (!spot.eel) {
      spot.eel = [x, y - 14 * u];
      going.eel = go;
    }
    put(
      c,
      'eel',
      x,
      y - hop(x, y) * 0.5,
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
  each('goby', (a, b, p, i) => {
    const go = swing(tm, 0.25 + b * 0.2, a * 6, 0.36 * W);
    const bob = swing(tm, 1, a * 9, 5);
    const [x, y] = place(
      'goby',
      i,
      0.5 * W + go.at,
      sy + 30 * u + b * (fy - sy - 60 * u) + bob.at,
      true,
    );
    const dart = hop(x, y);
    const dir = turn(Math.cos(go.angle));
    if (!spot.goby) {
      spot.goby = [x, y - 12 * u];
      going.goby = go;
    }
    put(
      c,
      'goby',
      x + dir * dart * 2.5,
      y,
      u * 1.2 * near(b) * p * grip('goby', i),
      dir,
      tm,
      a,
      mood('goby'),
      false,
      1 + dart * 0.012,
      {x: go, y: bob, turns: true},
    );
  });
  each('seal', (a, b, p, i) => {
    const go = swing(tm, 0.13, a * 6, 0.38 * W);
    const bob = swing(tm, 0.6, a * 9, 6);
    const dir = turn(Math.cos(go.angle));
    const [x, y] = place(
      'seal',
      i,
      0.5 * W + go.at,
      sy + 50 * u + b * (fy - sy - 110 * u) + bob.at,
      true,
    );
    if (!spot.seal) {
      spot.seal = [x, y - 22 * u];
      going.seal = go;
    }
    put(
      c,
      'seal',
      x,
      y - hop(x, y) * 0.6,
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
  each('otter', (a, b, p) => {
    // they float; drawn later, on top of the surface
    const go = swing(tm, 0.15, a * 6, 40 * u);
    const x = (0.16 + 0.68 * a) * W + go.at;
    otters.push([x, p, a, go]);
    if (!spot.otter) {
      spot.otter = [x, sy - 6 * u];
      going.otter = go;
    }
    things.push({key: null, id: 'otter', x, y: sy - 4 * u});
  });
  each('octopus', (a, b, p, i) => {
    const go = swing(tm, 0.2, a * 6, 30 * u);
    const bob = swing(tm, 0.9, a * 9, 8);
    const [x, y] = place(
      'octopus',
      i,
      (0.16 + 0.68 * a) * W + go.at,
      sy + 44 * u + b * (fy - sy - 96 * u) + bob.at,
      true,
    );
    if (!spot.octopus) {
      spot.octopus = [x, y - 30 * u];
      going.octopus = go;
    }
    put(
      c,
      'octopus',
      x,
      y - hop(x, y),
      u * 1.35 * p * grip('octopus', i),
      1,
      tm,
      a,
      mood('octopus'),
      false,
      1 - Math.cos(bob.angle) * 0.05,
      // it stretches as it bobs: longer at the top of each bob
      {x: go, y: bob, stretch: 0.05},
    );
  });

  // the residents, in front of the creatures and behind whoever is passing
  paintResidents(c, view, tm, {u, sy, fy, sand, turn}, meals);

  if (session.visitor) {
    // a visitor, with a little light of its own so it is noticed
    const v = session.visitor;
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
    // and how far it rises over its whole passing, from when this was
    v.rise = v.id === 'jelly' ? fy - sy - 50 * u : 0;
    v.paintedAt = v.a;
    // how it is passing through: across for most, up for a jellyfish
    let passing = null;
    if (crossesPool(v.id)) {
      passing = {x: sweep(v.dir * 1.24 * W, v.span, v.a)};
    } else if (v.id === 'jelly') {
      passing = {y: sweep(-(fy - sy - 50 * u), v.span, v.a)};
    }
    if (passing) {
      mark(passing);
    }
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
    if (passing) {
      mark(null);
    }
  }
  if (reveal && reveal.t0 === 0) {
    reveal.t0 = tm;
  }
  if (reveal && tm - reveal.t0 < 1.8 && spot[reveal.id]) {
    // a newcomer gets a moment in the light
    const k = (tm - reveal.t0) / 1.8;
    const fade = Math.sin(Math.min(1, k * 1.15) * Math.PI);
    const x = spot[reveal.id][0];
    const y = spot[reveal.id][1] + 22 * u;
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
  } else if (reveal && tm - reveal.t0 >= 1.8) {
    reveal = null;
  }

  // the hungriest kind says what it is missing
  const wants =
    view.wants === undefined
      ? wantsOf(st, r)
      : S.SPECIES.find(sp => sp.id === view.wants && sp.eats) || null;
  if (wants && spot[wants.id]) {
    const bx = spot[wants.id][0];
    const nod = swing(tm, 2.2, 0, 2);
    const by = spot[wants.id][1] - 16 * u + nod.at;
    if (view.putWants) {
      const said = {x: going[wants.id], y: nod};
      view.putWants(c, wants.eats, bx, by, u, 1, tm, 0, 1, false, 1, said);
    } else {
      mark({y: nod});
      wantsBubble(c, wants.eats, bx, by, u);
      mark(null);
    }
  }

  if (st.bloom >= 1 && shows('bloom')) {
    // in bloom: the water turns gold and lights rise through it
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
      mark({y: sweep(sy - H, 6 + a * 5, k)});
      A.blob(c, x, y, 7 * u, 7 * u, `rgba(255,225,130,${0.1 * tw})`);
      A.blob(
        c,
        x,
        y,
        1.9 * u,
        1.9 * u,
        `rgba(255,245,200,${0.9 * tw * Math.sin(k * Math.PI)})`,
      );
      mark(null);
    }
    c.globalCompositeOperation = 'source-over';
  }
  if (shows('motes')) {
    // drifting specks and bubbles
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
      mark({x: wobble, y: sweep(sy + 6 - fy, 7 + a * 6, p)});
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
      mark(null);
    }
  }
  c.restore();

  if (shows('surface')) {
    // the surface itself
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
      // rings where the drops land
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
      // it floats on the surface wave, which goes on moving under it
      {x: o[3], wave: {angles: [tm * 1.5, -tm * 0.8]}},
    );
  }
  if (shows('surface')) {
    // patches of foam drifting along the surface, thicker when the tide is in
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
  // the foreground, which a surface may want to know apart: nothing alive
  // stands in front of it
  if (view.front) {
    view.front(true);
  }
  still('fore', scene.fore);
  if (shows('weeds')) {
    // nearest of all: dark weed in the bottom corners, out of focus
    c.fillStyle = 'rgba(6,42,58,0.86)';
    for (const side of [0, 1]) {
      for (let k = 0; k < 5; k++) {
        const bx = side ? W - (4 + k * 15) * u : (4 + k * 15) * u;
        const h = H * (0.24 - k * 0.036);
        const tilt = swing(tm, 0.9, k * 1.3 + side * 2, (9 * u) / h);
        const sway = tilt.at * h + (side ? -1 : 1) * h * 0.18;
        const w = 9 * u;
        mark({lean: tilt, pivot: [bx, H]});
        c.beginPath();
        c.moveTo(bx - w, H + 2);
        c.quadraticCurveTo(bx - w + sway * 0.2, H - h * 0.55, bx + sway, H - h);
        c.quadraticCurveTo(bx + w + sway * 0.5, H - h * 0.5, bx + w, H + 2);
        c.closePath();
        c.fill();
        mark(null);
      }
    }
  }
  if (view.front) {
    view.front(false);
  }
  if (shows('light')) {
    // everything from here on lies over the whole pool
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
      c.fillRect(0, 0, W, H);
    }

    if (dusk > 0.01) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`);
      g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`);
      g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`);
      g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    if (night > 0.01) {
      c.fillStyle = `rgba(8,16,62,${0.56 * night})`;
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        // stars, a moon, and its path on the water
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
      for (let i = 0; shows(SPECKS) && i < 30; i++) {
        // the specks in the water glow after dark
        const a = rnd(i * 2.3 + 5);
        const b = rnd(i * 4.1 + 2);
        const x = ((a + tm * 0.008 * (0.4 + b)) % 1) * W;
        const y =
          sy +
          8 +
          ((b + Math.sin(tm * 0.3 + a * 9) * 0.03 + 1) % 1) * (fy - sy);
        const k = night * (0.5 + 0.5 * Math.sin(tm * 1.3 + i));
        A.blob(c, x, y, 6 * u, 6 * u, `rgba(60,255,220,${0.1 * k})`);
        A.blob(c, x, y, 1.8 * u, 1.8 * u, `rgba(150,255,235,${0.8 * k})`);
      }
      c.globalCompositeOperation = 'source-over';
    }
  }

  // things you tap, and what tapping gives back
  for (const d of session.drifts) {
    const waver = swing(tm, 1.5, d.x * 30, 10);
    const spot = driftSpot(W, H, tideLevel, d);
    const x = spot.x + waver.at;
    const y = spot.y;
    const q = 13 * u * (1 + Math.sin(tm * 6) * 0.07);
    d.px = x;
    d.py = y;
    mark({x: waver, y: sweep(-(fy - sy - 24), d.span, d.p)});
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
    mark(null);
  }
  paintEffects(c, {hearts, ripples, sparks, floats});

  if (washT >= 0) {
    // the spring tide sweeping the pool clean
    const k = washT / 1.3;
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
  castAt,
  stageMeals,
};
