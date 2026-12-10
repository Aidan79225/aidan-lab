// Little Tide Pool — drawing, input, saving. The rules live in sim.js.
import {dayS, lightAt} from '../../domain/clock.js';
import * as R from '../../domain/residents.js';
import * as S from '../../domain/sim.js';
import * as A from '../../presenter/art.js';
import {presentForms} from '../../presenter/book.js';
import {
  asleepNews,
  fedNews,
  moltNews,
  readyNews,
  residentName,
} from '../../presenter/nest.js';
import {residentIcon88} from '../../presenter/resident_art.js';
import {Music} from '../../infrastructure/web/music.js';
import {localSave} from '../../infrastructure/web/local_save.js';
import {Session} from '../../application/session.js';
import {
  restoreState,
  secondsAway,
  encodeSave,
  decodeSave,
} from '../../application/save.js';
import {presentHud} from '../../presenter/hud.js';
import {presentFollowed} from '../../presenter/next_step.js';
import {presentTimeAway} from '../../presenter/time_away.js';
import {
  EFFECT_SECONDS,
  floatSize,
  greetingHeart,
  paintPool,
  surfaceYOf,
  tideLevelOf,
} from '../../presenter/pool_painter.js';
import {
  languageFor,
  isLanguage,
  makeTranslator,
  logoLines,
} from '../../presenter/translator.js';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'little-tide-pool.v1';

// Where a portal SDK (ads, gameplay events) gets wired in at submission time.
const Platform = window.Platform || {
  gameplayStart() {},
  gameplayStop() {},
  happyTime() {},
};

// ---------- text ----------
let lang = languageFor(navigator.language);
const t = makeTranslator(() => lang);

// ---------- the clock ----------
/**
 * For looking only: `?at=2026-06-21T18:00` starts the page's clock at that
 * moment (local time unless it says otherwise), and `&speed=600` runs it
 * that many times as fast, to watch the light and the tide go by. Such a
 * page saves nothing.
 */
const LOOK = (() => {
  const asked = new URLSearchParams(location.search);
  const at = Date.parse(asked.get('at') || '');
  const speed = Number(asked.get('speed'));
  if (isNaN(at) && !(speed > 0)) {
    return null;
  }
  const began = Date.now();
  return {began, at: isNaN(at) ? began : at, speed: speed > 0 ? speed : 1};
})();
/** @return {number} The moment, in milliseconds: the only clock read here. */
const nowMs = () =>
  LOOK ? LOOK.at + (Date.now() - LOOK.began) * LOOK.speed : Date.now();

// ---------- state ----------
const session = new Session(S.newState(nowMs()));
const store = localSave(SAVE_KEY);
let st = session.state;
let muted = false;
let musicOff = false;
let mode = 1; // muted silences everything; musicOff leaves the effects on
/** What the time away since the save came to, to tell of once the game starts. */
let backPending = null;
/** How many minutes east of UTC this machine's clock stands at a moment. */
const zoneAt = ms => -new Date(ms).getTimezoneOffset();
/** Puts the pool at this moment on the player's clock, time having passed. */
const keepTime = () => {
  const now = nowMs();
  session.keepTime(now, zoneAt(now));
};

const lean = map =>
  Object.fromEntries(
    Object.entries(map)
      .filter(e => !/^d\d+$/.test(e[0]))
      .map(e => [
        e[0],
        {dx: e[1].dx, dy: e[1].dy, lx: 0, ly: 0, swim: e[1].swim},
      ]),
  );
// set while a loaded save is waiting for the page to restart, and on a page that is only looked at
let stopSaving = LOOK !== null;
const snapshot = () => ({
  st,
  muted,
  musicOff,
  lang,
  moved: lean(moved),
  movedAway,
});
function save() {
  if (stopSaving) {
    return;
  }
  st.last = nowMs();
  store.write(JSON.stringify(snapshot()));
}
function load() {
  let raw = null;
  try {
    raw = JSON.parse(store.read());
  } catch (e) {
    raw = null;
  }
  const kept = restoreState(raw && raw.st, nowMs());
  if (!kept) {
    return;
  }
  session.adopt(kept);
  st = session.state;
  muted = !!raw.muted;
  musicOff = !!raw.musicOff;
  if (isLanguage(raw.lang)) {
    lang = raw.lang;
  }
  for (const k of Object.keys(raw.moved || {})) {
    moved[k] = {
      dx: +raw.moved[k].dx || 0,
      dy: +raw.moved[k].dy || 0,
      lx: 0,
      ly: 0,
      swim: !!raw.moved[k].swim,
    };
  }
  Object.assign(movedAway, raw.movedAway);
  // the time away passes here, so that the pool stands at this moment from
  // its first picture on; what it came to is told when the game starts
  backPending = session.welcomeBack(secondsAway(st, nowMs()));
}

// ---------- sound ----------
let ac = null;
function beep(freq, dur, vol) {
  if (muted) {
    return;
  }
  try {
    ac = ac || Music.context();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.06, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  } catch (e) {
    /* no audio is fine */
  }
}

// ---------- pool canvas (the shapes themselves are in art.js) ----------
const cv = $('pool');
const cx = cv.getContext('2d');
let W = 300;
let H = 300;
let tideLevel = 0;
let scene = null;
let washT = -1;
const floats = [];
const ripples = [];
const sparks = [];
const seen = {};
const born = {};
const tap = {x: 0, y: 0, t: -9};
const moved = {};
const movedAway = {};
const things = [];
let held = null; // creatures you have carried somewhere, and the one in your hand
const hearts = [];
let nextHeart = 0;
let combo = 0;
let lastTap = -9;
let reveal = null;

function canvasLayer(w, h, dpr) {
  const layer = document.createElement('canvas');
  layer.width = Math.round(w * dpr);
  layer.height = Math.round(h * dpr);
  const c = layer.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [layer, c];
}
function resize() {
  const box = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(50, box.width);
  H = Math.max(50, box.height);
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene = A.buildScene(W, H, dpr, st.level, st.hab, canvasLayer);
  scene.level = st.level;
  scene.hab = st.hab;
}
const surfaceY = () => surfaceYOf(H, tideLevel);

function drawPool(tm, r) {
  if (scene.level !== st.level || scene.hab !== st.hab) {
    resize();
  } // an expanded pool has more growing in it
  const view = {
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
    reveal,
    nextHeart,
    molts,
  };
  paintPool(cx, view, tm, r);
  reveal = view.reveal;
  nextHeart = view.nextHeart;
  resSpots = view.resSpots || {};
}

// bubbles rising off the sand: something was bought, or something worth celebrating happened
function burst(count, gold) {
  for (let i = 0; i < count; i++) {
    sparks.push({
      x: W * (0.08 + Math.random() * 0.84),
      y: scene.fy + Math.random() * (H - scene.fy) * 0.5,
      vx: (Math.random() - 0.5) * 30,
      vy: -(60 + Math.random() * (gold ? 220 : 120)),
      a: -Math.random() * 0.3,
      q: 2 + Math.random() * 3.5,
      gold,
    });
  }
}
const calm =
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches; // no shaking for those who ask
function shake() {
  if (calm) {
    return;
  }
  const s = $('stage');
  s.classList.remove('shake');
  void s.offsetWidth;
  s.classList.add('shake');
}
let toastTimer = 0;
function toast(text, gold) {
  const el = $('toast');
  el.textContent = text;
  el.className = gold ? 'gold' : '';
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function pulse(x, y, amount, big) {
  floats.push({
    x,
    y,
    a: 0,
    big,
    size: floatSize(big, combo),
    text: '+' + S.fmt(amount),
  });
  ripples.push({x, y, a: 0});
  for (let i = 0; i < (big ? 14 : 5); i++) {
    const ang = Math.random() * 6.28;
    const v = (big ? 90 : 45) * (0.4 + Math.random());
    sparks.push({
      x,
      y,
      vx: Math.cos(ang) * v,
      vy: Math.sin(ang) * v - 30,
      a: 0,
      q: 1.5 + Math.random() * 2.5,
      gold: big,
    });
  }
  if (floats.length > 30) {
    floats.shift();
  }
  if (big) {
    shake();
  }
  if (big) {
    const n = $('n');
    n.classList.remove('bump');
    void n.offsetWidth;
    n.classList.add('bump');
  }
}
function collectDrift(d) {
  celebrateDrift(d, session.collectDrift(d));
}
function celebrateDrift(d, amount) {
  pulse(d.px, d.py, amount, true);
  beep(880, 0.25, 0.08);
  beep(1320, 0.3, 0.05);
}
function announceVisitor() {
  beep(1047, 0.18, 0.05);
  setTimeout(() => beep(1319, 0.18, 0.05), 120);
  setTimeout(() => beep(1568, 0.3, 0.05), 240);
}
function callVisitor(id) {
  session.callVisitor(id);
  announceVisitor();
}
function greet() {
  const v = session.visitor;
  const res = session.greet();
  pulse(v.px, v.py, res.n, true);
  hearts.push({...greetingHeart({x: v.px, y: v.py}, scene.u), a: 0});
  burst(24, true);
  toast(
    t(
      res.pearl
        ? 'toastGuestPearl'
        : res.bloom && st.bloom >= 1
          ? 'toastGuestBloom'
          : 'toastGuest',
      t(v.id),
    ) + t('plusShells', res.shells),
    true,
  );
  beep(784, 0.15, 0.07);
  setTimeout(() => beep(988, 0.15, 0.07), 100);
  setTimeout(() => beep(1319, 0.35, 0.07), 200);
  Platform.happyTime();
  refresh();
  save();
}
const point = e => {
  const b = cv.getBoundingClientRect();
  return [e.clientX - b.left, e.clientY - b.top];
};
cv.addEventListener('pointerdown', e => {
  const [x, y] = point(e);
  const hit = session.drifts.find(d => Math.hypot(d.px - x, d.py - y) < 36);
  if (hit) {
    collectDrift(hit);
    return;
  }
  if (
    session.visitor &&
    !session.visitor.caught &&
    Math.hypot(session.visitor.px - x, session.visitor.py - y) < 40 * scene.u
  ) {
    greet();
    return;
  }
  // a resident under the finger is petted
  for (const [uid, spot] of Object.entries(resSpots)) {
    if (Math.hypot(spot.x - x, spot.y - y) < spot.q) {
      petResident(uid);
      return;
    }
  }
  // a creature under the finger is picked up; a short touch only pets it
  let got = null;
  let best = 30 * scene.u;
  for (const th of things) {
    const d = Math.hypot(th.x - x, th.y - (th.swim ? 0 : 10 * scene.u) - y);
    if (d < best) {
      best = d;
      got = th;
    }
  }
  if (got) {
    held = {
      key: got.key,
      th: got,
      x: got.x,
      y: got.y,
      ox: got.x - x,
      oy: got.y - y,
      sx: x,
      sy: y,
      far: false,
    };
    try {
      cv.setPointerCapture(e.pointerId);
    } catch (err) {
      /* fine */
    }
    return;
  }
  if (y < surfaceY() - 6) {
    return;
  }
  tap.x = x;
  tap.y = y;
  tap.t = performance.now() / 1000;
  // quick taps build a run: the notes climb and every tenth tap throws up a spray
  const nowT = performance.now() / 1000;
  combo = nowT - lastTap < 0.6 ? combo + 1 : 0;
  lastTap = nowT;
  pulse(x, y, session.tap(), false);
  beep(Math.min(1100, 500 + combo * 28), 0.08, 0.04);
  if (combo > 0 && combo % 10 === 0) {
    ripples.push({x, y, a: -0.25}, {x, y, a: -0.5});
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const v = 120 + Math.random() * 120;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        a: 0,
        q: 2 + Math.random() * 2.5,
        gold: true,
      });
    }
    beep(1320, 0.2, 0.05);
  }
});
cv.addEventListener('pointermove', e => {
  const [x, y] = point(e);
  if (!held) {
    cv.style.cursor = things.some(
      th => Math.hypot(th.x - x, th.y - y) < 30 * scene.u,
    )
      ? 'grab'
      : '';
    return;
  }
  if (Math.hypot(x - held.sx, y - held.sy) > 8) {
    if (!held.far && held.key) {
      beep(520, 0.08, 0.04);
    }
    held.far = true;
  }
  if (held.far && held.key) {
    held.x = x + held.ox;
    held.y = y + held.oy;
    cv.style.cursor = 'grabbing';
  }
});
function letGo(e) {
  if (!held) {
    return;
  }
  const h = held;
  const [x, y] = point(e);
  held = null;
  cv.style.cursor = '';
  if (h.far && h.key) {
    // set down where you let go; whoever lives on the sand sinks back to it
    const fy = scene.fy;
    const u = scene.u;
    const th = things.find(q => q.key === h.key) || h.th; // its own path has moved on while it was held
    const tx = Math.max(16 * u, Math.min(W - 16 * u, h.x));
    const ty = th.swim
      ? Math.max(surfaceY() + 20 * u, Math.min(fy - 8 * u, h.y))
      : Math.max(fy + 8, Math.min(H - 6 * u, h.y));
    if (h.th.decor !== undefined) {
      // an ornament remembers its place for good
      const d = st.decor[h.th.decor];
      d.x = tx / W;
      d.y = Math.max(0, Math.min(1.5, (ty - fy - 6) / ((H - fy) * 0.62)));
      moved[h.key] = {dx: 0, dy: 0, lx: h.x - tx, ly: h.y - ty, swim: false};
    } else {
      moved[h.key] = {
        dx: (tx - th.bx) / W,
        dy: (ty - th.by) / H,
        lx: h.x - tx,
        ly: h.y - ty,
        swim: th.swim,
      };
    }
    save();
    ripples.push({x: h.x, y: h.y, a: 0});
    beep(392, 0.12, 0.05);
    for (let i = 0; i < 6; i++) {
      sparks.push({
        x: h.x,
        y: h.y,
        vx: (Math.random() - 0.5) * 70,
        vy: -20 - Math.random() * 50,
        a: 0,
        q: 1.5 + Math.random() * 2,
        gold: false,
      });
    }
    return;
  }
  if (h.th.decor !== undefined) {
    const d = st.decor[h.th.decor];
    d.f = d.f ? 0 : 1;
    beep(520, 0.08, 0.05);
    ripples.push({x: h.th.x, y: h.th.y - 12 * scene.u, a: 0});
    save();
    return;
  }
  // a pat on the head
  hearts.push({x: h.th.x, y: h.th.y - 22 * scene.u, a: 0, q: 5.5 * scene.u});
  tap.x = x;
  tap.y = y;
  tap.t = performance.now() / 1000;
  pulse(x, y, session.tap(), false);
  beep(740, 0.1, 0.05);
  setTimeout(() => beep(988, 0.12, 0.04), 70);
}
cv.addEventListener('pointerup', letGo);
cv.addEventListener('pointercancel', letGo);

// ---------- panel ----------
const cards = {};
function fill(el, text) {
  if (el.textContent !== text) {
    el.textContent = text;
  }
}

function buildPanel() {
  const modes = $('modes');
  modes.textContent = '';
  for (const m of [1, 10, Infinity]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m === Infinity ? t('max') : '×' + m;
    b.className = m === mode ? 'on' : '';
    b.onclick = () => {
      mode = m;
      buildPanel();
      refresh();
    };
    modes.appendChild(b);
  }
  const box = $('cards');
  box.textContent = '';
  for (const k of Object.keys(cards)) {
    delete cards[k];
  }
  const habs = $('habs');
  habs.textContent = '';
  habs.hidden = !S.HABITATS.some(h => h.id !== 'tide' && S.habOpen(st, h.id));
  for (const h of S.HABITATS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = S.habOpen(st, h.id)
      ? t('h_' + h.id)
      : t('habLocked', h.pearls);
    b.className = h.id === st.hab ? 'on' : '';
    b.disabled = !S.habOpen(st, h.id);
    b.onclick = () => goTo(h.id);
    habs.appendChild(b);
  }
  for (const sp of S.speciesOf(st)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    const ic = document.createElement('canvas');
    ic.width = ic.height = 88;
    const nameBox = document.createElement('span');
    nameBox.className = 'name';
    const name = document.createElement('span');
    nameBox.appendChild(name);
    if (sp.eats) {
      // the same picture as its prey's card, so the chain reads at a glance
      const eat = document.createElement('span');
      eat.className = 'eat';
      const pc = document.createElement('canvas');
      pc.width = pc.height = 44;
      const pg = pc.getContext('2d');
      pg.scale(0.5, 0.5);
      A.icon88(pg, sp.eats);
      eat.append(pc, document.createTextNode('×' + sp.need));
      nameBox.appendChild(eat);
    }
    const cost = document.createElement('span');
    cost.className = 'cost';
    const info = document.createElement('span');
    info.className = 'info';
    const bar = document.createElement('span');
    bar.className = 'bar';
    const barIn = document.createElement('i');
    bar.appendChild(barIn);
    const own = document.createElement('span');
    own.className = 'own';
    b.append(ic, nameBox, cost, info, bar, own);
    box.appendChild(b);
    const c = ic.getContext('2d');
    A.icon88(c, sp.id);
    b.onclick = () => {
      const {count: k, firstEver, milestone} = session.buy(sp.id, mode);
      if (!k) {
        beep(160, 0.08, 0.04);
        return;
      }
      beep(firstEver ? 990 : 660, 0.12, 0.06);
      burst(Math.min(k, 4) * 4, false);
      if (milestone) {
        toast(t('toastMile', t(sp.id), milestone), true);
        burst(40, true);
        shake();
        beep(784, 0.18, 0.07);
        setTimeout(() => beep(1047, 0.3, 0.07), 120);
      } else if (firstEver) {
        toast(t('toastNew', t(sp.id)), false);
      }
      if (firstEver) {
        reveal = {id: sp.id, t0: 0};
        b.classList.remove('fresh');
        void b.offsetWidth;
        b.classList.add('fresh');
      }
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
      if (firstEver) {
        Platform.happyTime();
      }
      refresh();
      save();
    };
    cards[sp.id] = {b, name, cost, info, barIn, own};
  }
  fill(
    $('btnFold'),
    (document.body.classList.contains('folded') ? '▲ ' : '▼ ') + t('fold'),
  );
  fill($('btnLang'), t('lang'));
  const icon = d =>
    `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  $('btnMute').innerHTML = icon(
    '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/>' +
      (muted
        ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'
        : musicOff
          ? '<path d="M15.5 9a4.2 4.2 0 010 6"/>'
          : '<path d="M15.5 9a4.2 4.2 0 010 6M18.5 6.5a8 8 0 010 11"/>'),
  );
  $('btnBook').innerHTML = icon(
    '<path d="M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5z"/><path d="M19 18v3H6.5A1.5 1.5 0 015 19.5"/><path d="M9 8h6"/>',
  );
  $('btnBook').title = t('book');
  fill($('bookClose'), t('close'));
  fill($('resSheetClose'), t('close'));
  if (resOpen) {
    buildSheet();
  }
  $('btnReset').innerHTML = icon(
    '<path d="M5.5 13a6.5 6.5 0 102-5"/><path d="M4 4.5v4.5h4.5"/>',
  );
  drawTitle();
  document.title = t('title');
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
}

function refresh() {
  {
    Music.setNight(lightAt(dayS(st.wall, st.zone)).night);
  }
  const hud = presentHud(session, t, mode);
  fill($('n'), hud.nutrients);
  fill($('rate'), hud.rate);
  const hm = $('chipHarmony');
  fill(hm, hud.harmony.text);
  hm.className = hud.harmony.tone;
  hm.style.setProperty('--p', hud.harmony.progress + '%');
  $('btnBook').classList.toggle('badge', unseen > 0 || hud.canUpgrade);
  const td = $('chipTide');
  fill(td, hud.cycle.text);
  td.className = hud.cycle.isPeak ? 'high' : '';
  td.style.setProperty('--p', hud.cycle.progress + '%');
  const cp = $('chipCap');
  fill(cp, hud.room.text);
  cp.className = hud.room.isFull ? 'warn' : '';
  fill($('chipPearls'), hud.pearls);
  for (const card of hud.cards) {
    const cd = cards[card.id];
    if (card.isLocked) {
      cd.b.className = 'card locked';
      cd.barIn.style.width = '0%';
      fill(cd.name, '???');
      fill(cd.cost, '');
      fill(cd.own, '');
      fill(cd.info, card.info);
      continue;
    }
    cd.b.className =
      'card ' +
      (card.canBuy ? 'can' : 'cant') +
      (cd.b.classList.contains('pop') ? ' pop' : '') +
      (cd.b.classList.contains('fresh') ? ' fresh' : '');
    cd.barIn.style.width = card.milestoneProgress + '%';
    fill(cd.name, card.name);
    fill(cd.own, card.owned ? String(card.owned) : '');
    fill(cd.cost, card.cost);
    cd.cost.style.setProperty('--p', card.affordProgress + '%');
    cd.info.textContent = card.info;
    if (card.eaten) {
      const e = document.createElement('span');
      if (card.eaten.isShort) {
        e.className = 'hungry';
      }
      e.textContent = ' · ' + card.eaten.text;
      cd.info.appendChild(e);
    }
    if (card.hunger) {
      const h = document.createElement('span');
      h.className = 'hungry';
      h.textContent = ' · ' + card.hunger;
      cd.info.appendChild(h);
    }
  }
  const fo = $('btnFollow');
  fill(fo, hud.follow.text);
  fo.title = hud.follow.hint;
  fo.className = 'wide' + (hud.follow.canFollow ? ' can' : '');
  const ex = $('btnExpand');
  fill(ex, hud.expand.text);
  ex.className = 'wide' + (hud.expand.canExpand ? ' can' : '');
  const tn = $('btnTend');
  tn.hidden = !hud.tend.isShown;
  fill(tn, hud.tend.text);
  tn.title = hud.tend.hint;
  tn.className = 'wide' + (hud.tend.canTend ? ' can' : '');
  const sp = $('btnSpring');
  sp.hidden = !hud.spring.isReady;
  if (hud.spring.isReady) {
    fill(sp, hud.spring.text);
  }
  fill($('hint'), hud.hint);
  fill($('next'), hud.next);
  renderResidents(hud.nest);
}

// ---------- title screen ----------
function drawTitle() {
  const lines = logoLines(lang);
  const big = lines.length === 1;
  const text = (y, size, str, extra) =>
    `<text x="300" y="${y}" font-size="${size}" ${extra}>${str}</text>`;
  const rows = big
    ? [[200, 168, lines[0]]]
    : [
        [112, 92, lines[0]],
        [232, 128, lines[1]],
      ];
  const layer = extra => rows.map(r => text(r[0], r[1], r[2], extra)).join('');
  $('logo').innerHTML =
    `<svg viewBox="0 0 600 280" role="img" aria-label="${t('title')}"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fff3a8"/><stop offset="1" stop-color="#ffc24f"/></linearGradient></defs>
    <g text-anchor="middle" font-weight="900" stroke-linejoin="round" style="font-family:inherit">
    <g transform="translate(0,12)">${layer('fill="#06324a" stroke="#06324a" stroke-width="26"')}</g>
    ${layer('fill="#0e5f80" stroke="#0e5f80" stroke-width="26"')}${layer('fill="url(#lg)" stroke="#ffffff" stroke-width="5" paint-order="stroke"')}</g></svg>`;
  fill($('btnPlay'), t('play'));
  fill($('tagline'), t('tagline'));
  const mc = $('mascots');
  const c = mc.getContext('2d');
  c.clearRect(0, 0, mc.width, mc.height);
  A.put(c, 'starfish', 76, 176, 4.2, 1, 0.5, A.ICON, 1, false);
  A.put(c, 'octopus', 236, 92, 4.6, 1, 0.5, A.ICON, 1, false);
  A.put(c, 'crab', 384, 180, 4.2, 1, 0.5, A.ICON, 1, false);
}
let started = false;
function start() {
  if (started) {
    return;
  }
  started = true;
  document.body.classList.remove('intro');
  beep(660, 0.15, 0.06);
  try {
    Music.setMusic(!muted && !musicOff);
  } catch (e) {
    /* no audio is fine */
  }
  Platform.gameplayStart();
  if (backPending) {
    tellBack(backPending);
    backPending = null;
  }
  whenFree(() => {
    // the day's shells, once nothing else is being said
    const gift = session.claimDaily(new Date());
    if (gift) {
      dialog(
        t('dailyTitle'),
        t('dailyBody', gift.streak, gift.shells),
        [{label: t('ok'), primary: true}],
        'spring',
      );
      save();
    }
  });
}
function whenFree(fn) {
  if ($('modal').hidden) {
    fn();
  } else {
    setTimeout(() => whenFree(fn), 300);
  }
}
$('btnPlay').onclick = start;

// ---------- dialogs ----------
const DIALOG_ART = {
  spring(c) {
    // the shell, open, in a wash of light
    const g = c.createRadialGradient(120, 70, 5, 120, 70, 110);
    g.addColorStop(0, 'rgba(255,243,168,0.9)');
    g.addColorStop(1, 'rgba(255,243,168,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 240, 120);
    A.put(c, 'oyster', 120, 104, 4.2, 1, 0.6, 0.2, 1, false);
    for (const p of [
      [40, 40, 5],
      [200, 34, 6],
      [64, 84, 3.5],
      [186, 82, 4],
    ]) {
      A.blob(c, p[0], p[1], p[2], p[2], 'rgba(255,255,255,0.9)');
    }
  },
  back(c) {
    // a moon, and a snail that slept through it
    A.blob(c, 186, 34, 18, 18, '#fff7d6');
    A.blob(c, 194, 28, 15, 15, '#1f6a86');
    for (const p of [
      [40, 26],
      [84, 16],
      [130, 38],
      [220, 70],
      [24, 66],
    ]) {
      A.blob(c, p[0], p[1], 1.8, 1.8, '#fff');
    }
    A.put(c, 'snail', 104, 108, 3.6, 1, 0.05, 0.983, 0.5, true);
    c.fillStyle = '#fff';
    c.font = '800 20px sans-serif';
    c.fillText('z', 150, 62);
    c.font = '800 14px sans-serif';
    c.fillText('z', 166, 46);
  },
};
function dialog(title, body, buttons, art) {
  fill($('modalTitle'), title);
  fill($('modalBody'), body);
  $('modalText').hidden = true;
  const pic = $('modalArt');
  const pc = pic.getContext('2d');
  pc.clearRect(0, 0, 240, 120);
  pic.hidden = !art;
  if (art) {
    DIALOG_ART[art](pc);
  }
  const row = $('modalBtns');
  row.textContent = '';
  for (const bt of buttons) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = bt.label;
    if (bt.primary) {
      b.className = 'primary';
    }
    b.onclick = () => {
      $('modal').hidden = true;
      Platform.gameplayStart();
      if (bt.run) {
        bt.run();
      }
    };
    row.appendChild(b);
  }
  $('modal').hidden = false;
  Platform.gameplayStop();
}
function welcomeBack(seconds) {
  tellBack(session.welcomeBack(seconds));
  keepTime();
}
/** Says what a stretch away came to, if it came to anything. */
function tellBack(timeAway) {
  const back = presentTimeAway(t, timeAway);
  if (!back) {
    return;
  }
  dialog(
    back.title,
    back.lines.join('\n'),
    [{label: t('ok'), primary: true}],
    'back',
  );
}

// ---------- the book: what you have met, what you have done, what pearls buy ----------
let bookTab = 'dex';
let unseen = 0;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) {
    e.className = cls;
  }
  if (text !== undefined) {
    e.textContent = text;
  }
  return e;
};
function renderBook() {
  const tabs = $('bookTabs');
  const body = $('bookBody');
  tabs.textContent = '';
  body.textContent = '';
  const forms = presentForms(st, t);
  const met =
    S.SPECIES.filter(sp => (st.best[sp.id] || 0) > 0).length +
    Object.keys(st.visits).length;
  for (const [id, label, count] of [
    ['dex', t('tabDex'), met + '/' + (S.SPECIES.length + S.VISITORS.length)],
    ['ach', t('tabAch'), S.achCount(st) + '/' + S.ACHIEVEMENTS.length],
    ['pearl', t('tabPearl'), S.pearlsFree(st)],
    ['decor', t('tabDecor'), st.decor.length + '/' + S.DECOR_MAX],
    // the forms residents have taken, once there is a first
    ...(forms.seen
      ? [['forms', t('tabForms'), forms.seen + '/' + forms.total]]
      : []),
  ]) {
    const b = el('button', id === bookTab ? 'on' : '', label);
    b.type = 'button';
    b.appendChild(el('small', '', String(count)));
    b.onclick = () => {
      bookTab = id;
      renderBook();
      body.scrollTop = 0;
      beep(600, 0.06, 0.04);
    };
    tabs.appendChild(b);
  }
  if (bookTab === 'dex') {
    for (const sp of S.SPECIES) {
      if (sp.hab !== 'tide' && !sp.eats) {
        body.appendChild(
          el(
            'p',
            'note guests',
            t('h_' + sp.hab) +
              (S.habOpen(st, sp.hab)
                ? ''
                : ' — ' +
                  t('habLocked', S.HABITATS.find(h => h.id === sp.hab).pearls)),
          ),
        );
      }
      const known = (st.best[sp.id] || 0) > 0;
      const row = el('div', 'row dex' + (known ? '' : ' unknown'));
      const pic = el('canvas');
      pic.width = pic.height = 88;
      A.icon88(pic.getContext('2d'), sp.id);
      const text = el('div', 'text');
      text.append(
        el('b', '', known ? t(sp.id) : '???'),
        el('span', '', known ? t('f_' + sp.id) : t('dexUnknown')),
      );
      if (known) {
        text.appendChild(el('small', '', t('dexBest', st.best[sp.id])));
      }
      row.append(pic, text);
      body.appendChild(row);
    }
  }
  if (bookTab === 'dex') {
    body.appendChild(el('p', 'note guests', t('guestHead')));
    for (const v of S.VISITORS) {
      const n = st.visits[v.id] || 0;
      const row = el('div', 'row dex' + (n ? '' : ' unknown'));
      const pic = el('canvas');
      pic.width = pic.height = 88;
      A.icon88(pic.getContext('2d'), v.id);
      const text = el('div', 'text');
      text.append(
        el('b', '', n ? t(v.id) : '???'),
        el('span', '', n ? t('f_' + v.id) : t('dexUnknown')),
      );
      if (n) {
        text.append(
          el('span', 'gift', t('g_' + v.id)),
          el('small', '', t('guestMet', n)),
        );
      }
      row.append(pic, text);
      body.appendChild(row);
    }
  }
  if (bookTab === 'decor') {
    body.appendChild(
      el('p', 'note', t('decorHead') + ' ' + t('decorFull', S.DECOR_MAX)),
    );
    body.appendChild(el('p', 'note guests shells', t('shells', st.shells)));
    for (const d of S.DECOR) {
      const own = S.decorOwned(st, d.id);
      const row = el('div', 'row dex decor');
      const pic = el('canvas');
      pic.width = pic.height = 88;
      A.icon88(pic.getContext('2d'), 'd_' + d.id);
      const text = el('div', 'text');
      text.append(el('b', '', t('d_' + d.id)));
      if (own) {
        text.appendChild(el('small', '', t('decorOwn', own)));
        const back = el('button', 'away', t('putAway'));
        back.type = 'button';
        back.onclick = () => {
          S.undecorate(st, d.id);
          beep(330, 0.1, 0.05);
          renderBook();
          save();
        };
        text.appendChild(back);
      }
      const b = el(
        'button',
        'buy shell' + (S.canDecorate(st, d.id) ? ' can' : ''),
        String(S.decorPrice(st, d.id)),
      );
      b.type = 'button';
      b.onclick = () => {
        const i = S.decorate(st, d.id);
        if (i < 0) {
          beep(160, 0.08, 0.04);
          return;
        }
        st.decor[i].x = 0.3 + Math.random() * 0.4;
        st.decor[i].y = 0.3 + Math.random() * 0.5;
        moved['d' + i] = {dx: 0, dy: 0, lx: 0, ly: -H * 0.4, swim: false}; // it sinks into place
        $('book').hidden = true;
        toast(t('toastDecor', t('d_' + d.id)), true);
        beep(660, 0.12, 0.06);
        setTimeout(() => beep(990, 0.2, 0.06), 100);
        refresh();
        save();
      };
      row.append(pic, text, b);
      body.appendChild(row);
    }
  }
  if (bookTab === 'forms') {
    const book = presentForms(st, t);
    body.appendChild(el('p', 'note', book.head));
    for (const form of book.forms) {
      const row = el('div', 'row dex' + (form.isSeen ? '' : ' unknown'));
      const pic = el('canvas');
      pic.width = pic.height = 88;
      residentIcon88(pic.getContext('2d'), form.id, 1);
      const text = el('div', 'text');
      text.append(el('b', '', form.name), el('small', '', form.stageName));
      if (form.note) {
        text.appendChild(el('span', '', form.note));
      }
      row.append(pic, text);
      body.appendChild(row);
    }
  }
  if (bookTab === 'ach') {
    body.appendChild(
      el(
        'p',
        'note',
        t('achHead', Math.round(S.achCount(st) * S.ACH_BONUS * 100)),
      ),
    );
    const list = S.ACHIEVEMENTS.slice().sort(
      (a, b) => (st.ach[a.id] ? 1 : 0) - (st.ach[b.id] ? 1 : 0),
    ); // what is still to do comes first
    for (const a of list) {
      const done = !!st.ach[a.id];
      const v = Math.min(a.n, S.achValue(st, a.kind));
      const row = el('div', 'row ach' + (done ? ' done' : ''));
      const text = el('div', 'text');
      text.append(el('b', '', t('ach_' + a.kind, S.fmt(a.n))));
      const bar = el('span', 'meter');
      const fillEl = el('i');
      fillEl.style.width = (done ? 100 : Math.floor((v / a.n) * 100)) + '%';
      bar.appendChild(fillEl);
      text.appendChild(bar);
      row.append(
        el('span', 'tick', done ? '✓' : ''),
        text,
        el('small', '', done ? '+2%' : S.fmt(v) + '/' + S.fmt(a.n)),
      );
      body.appendChild(row);
    }
  }
  if (bookTab === 'pearl') {
    body.appendChild(
      el(
        'p',
        'note',
        st.pearls
          ? t('pearlHead', S.pearlsFree(st), st.pearls, S.pearlMax(st))
          : t('pearlNone'),
      ),
    );
    for (const up of S.UPGRADES) {
      const lv = S.upLevel(st, up.id);
      const maxed = lv >= up.max;
      const row = el('div', 'row up');
      const text = el('div', 'text');
      text.append(
        el('b', '', t('up_' + up.id)),
        el('span', '', t('upd_' + up.id)),
      );
      const pips = el('span', 'pips');
      for (let i = 0; i < up.max; i++) {
        pips.appendChild(el('i', i < lv ? 'on' : ''));
      }
      text.appendChild(pips);
      const b = el(
        'button',
        'buy' +
          (S.canUpgrade(st, up.id) ? ' can' : '') +
          (maxed ? ' maxed' : ''),
        maxed ? t('maxed') : String(S.upCost(up.id, lv)),
      );
      b.type = 'button';
      b.onclick = () => {
        if (!S.upgrade(st, up.id)) {
          beep(160, 0.08, 0.04);
          return;
        }
        beep(880, 0.15, 0.06);
        setTimeout(() => beep(1320, 0.25, 0.05), 90);
        toast(t('toastUp', t('up_' + up.id), S.upLevel(st, up.id)), true);
        renderBook();
        refresh();
        save();
      };
      row.append(text, b);
      body.appendChild(row);
    }
  }
}
$('btnBook').onclick = () => {
  $('book').hidden = false;
  unseen = 0;
  renderBook();
  beep(600, 0.08, 0.05);
};
$('bookClose').onclick = () => {
  $('book').hidden = true;
  beep(440, 0.08, 0.04);
};
$('book').onclick = e => {
  if (e.target === $('book')) {
    $('book').hidden = true;
  }
};

function goTo(hab) {
  if (hab === st.hab || !S.habOpen(st, hab)) {
    return;
  }
  movedAway[st.hab] = lean(moved);
  for (const k of Object.keys(moved)) {
    delete moved[k];
  }
  session.goTo(hab, nowMs());
  Object.assign(moved, movedAway[hab]);
  delete movedAway[hab];
  for (const sp of S.SPECIES) {
    seen[sp.id] = st.counts[sp.id];
  } // nobody pops in: they were here all along
  held = null;
  reveal = null;
  washT = 0;
  beep(330, 0.4, 0.06);
  beep(495, 0.6, 0.05);
  buildPanel();
  resize();
  refresh();
  save();
}

$('btnFollow').onclick = () => {
  const done = session.follow();
  const said = presentFollowed(done, t);
  if (!said) {
    beep(160, 0.08, 0.04);
    return;
  }
  beep(520, 0.12, 0.05);
  toast(said, false);
  refresh();
  save();
};
$('btnExpand').onclick = () => {
  if (session.expand()) {
    beep(440, 0.2, 0.06);
    toast(t('toastExpand'), false);
    burst(24, false);
    shake();
    refresh();
    save();
  } else {
    beep(160, 0.08, 0.04);
  }
};
$('btnTend').onclick = () => {
  if (session.tend(mode)) {
    beep(520, 0.12, 0.05);
    refresh();
    save();
  } else {
    beep(160, 0.08, 0.04);
  }
};
$('btnSpring').onclick = () =>
  dialog(
    t('springTitle'),
    t('springBody', S.pearlsOnReset(st), S.pearlCap(st)),
    [
      {label: t('cancel')},
      {
        label: t('go'),
        primary: true,
        run() {
          session.springTide();
          for (const k of Object.keys(moved)) {
            delete moved[k];
          }
          washT = 0;
          beep(330, 0.5, 0.07);
          beep(660, 0.7, 0.05);
          Platform.happyTime();
          refresh();
          save();
        },
      },
    ],
    'spring',
  );
const pack = () => {
  save();
  return encodeSave(snapshot());
};
function showText(hint, value) {
  const box = $('modalText');
  box.hidden = false;
  box.value = value;
  box.placeholder = hint;
  box.focus();
  box.select();
}
$('btnReset').onclick = () =>
  dialog(t('setTitle'), t('setBody'), [
    {
      label: t('copySave'),
      primary: true,
      run() {
        const text = pack();
        const done = () => toast(t('copied'), true);
        const byHand = () => {
          dialog(t('setTitle'), t('copyHint'), [
            {label: t('ok'), primary: true},
          ]);
          showText('', text);
        };
        try {
          navigator.clipboard.writeText(text).then(done, byHand);
        } catch (e) {
          byHand();
        }
      },
    },
    {
      label: t('loadSave'),
      run() {
        dialog(t('setTitle'), t('pasteHint'), [
          {label: t('cancel')},
          {
            label: t('doLoad'),
            primary: true,
            run() {
              try {
                const raw = decodeSave($('modalText').value);
                if (!raw || !store.write(JSON.stringify(raw))) {
                  throw new Error('not a save');
                }
                window.removeEventListener('pagehide', save);
                stopSaving = true;
                location.reload();
              } catch (e) {
                toast(t('badSave'), false);
                beep(160, 0.1, 0.05);
              }
            },
          },
        ]);
        showText(t('pasteHint'), '');
      },
    },
    {
      label: t('reset'),
      run: () =>
        dialog(t('resetTitle'), t('resetBody'), [
          {label: t('cancel'), primary: true},
          {
            label: t('reset'),
            run() {
              session.reset(nowMs());
              st = session.state;
              for (const k of Object.keys(moved)) {
                delete moved[k];
              }
              for (const k of Object.keys(movedAway)) {
                delete movedAway[k];
              }
              buildPanel();
              refresh();
              save();
            },
          },
        ]),
    },
    {label: t('cancel')},
  ]);
$('btnFold').onclick = () => {
  document.body.classList.toggle('folded');
  buildPanel();
};
$('btnLang').onclick = () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  buildPanel();
  refresh();
  save();
};
$('btnMute').onclick = () => {
  // everything, then effects only, then silence
  if (muted) {
    muted = false;
    musicOff = false;
  } else if (!musicOff) {
    musicOff = true;
  } else {
    muted = true;
  }
  try {
    Music.setMusic(!muted && !musicOff);
  } catch (e) {
    /* no audio is fine */
  }
  buildPanel();
  save();
  beep(660, 0.1, 0.05);
};

// ---------- residents: a card for each, a sheet for one, a hand in the pool ----------
let resSpots = {};
const molts = []; // shells just molted out of, for the painter
const MOLTS_KEPT = 6;
let resOpen = ''; // whose sheet is open
let releasing = ''; // whose return to the sea is being asked about
const resCards = {};
const nameOf = uid => {
  const resident = session.resident(uid);
  return resident ? residentName(t, resident.name) : '';
};
function drawResFace(canvas, form, isAsleep) {
  const key = form + (isAsleep ? '-z' : '');
  if (canvas.dataset.face === key) {
    return;
  }
  canvas.dataset.face = key;
  const c = canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (R.FORM_BY_ID[form]) {
    c.scale(canvas.width / 88, canvas.height / 88);
    residentIcon88(c, form, isAsleep ? 0 : 1);
  }
}
function renderResidents(nest) {
  const box = $('residents');
  box.hidden = !nest.isShown;
  const uids = nest.residents.map(r => r.uid).join(',');
  if (box.dataset.uids !== uids) {
    box.dataset.uids = uids;
    box.textContent = '';
    for (const k of Object.keys(resCards)) {
      delete resCards[k];
    }
    for (const r of nest.residents) {
      const b = el('button', 'resCard');
      b.type = 'button';
      b.dataset.uid = r.uid;
      const face = el('canvas', 'resFace');
      face.width = face.height = 64;
      const bar = el('span', 'resBar');
      const barIn = el('i');
      bar.appendChild(barIn);
      const card = {
        b,
        face,
        barIn,
        name: el('span', 'resName'),
        stage: el('span', 'resStage'),
        state: el('span', 'resState'),
      };
      b.append(face, card.name, card.stage, card.state, bar);
      b.onclick = () => openResident(r.uid);
      box.appendChild(b);
      resCards[r.uid] = card;
    }
  }
  for (const r of nest.residents) {
    const card = resCards[r.uid];
    card.b.classList.toggle('ready', r.isReady);
    drawResFace(card.face, r.form, r.isAsleep);
    fill(card.name, r.name);
    fill(card.stage, r.stageLine);
    fill(card.state, r.status);
    card.barIn.style.width = r.growth.progress + '%';
  }
  if (resOpen) {
    renderSheet(nest);
  }
}
// The sheet is built once when opened, and only its words and buttons change after: a name being
// typed is not swept away by the next refresh.
const SHEET_BUTTONS = [
  ['molt', 'pet', 'feed'],
  ['diet-shell', 'diet-fish', 'portion-full', 'portion-lean'],
  ['auto', 'release', 'release-yes', 'release-no'],
];
function buildSheet() {
  const body = $('resSheetBody');
  body.textContent = '';
  const face = el('canvas');
  face.id = 'resFace';
  face.width = face.height = 160;
  const input = el('input');
  input.id = 'resNameInput';
  input.maxLength = R.NAME_MAX;
  input.setAttribute('aria-label', t('resNameLabel'));
  input.onchange = () => {
    session.renameResident(resOpen, input.value);
    input.blur();
    refresh();
    save();
  };
  body.append(face, input);
  for (const [id, cls] of [
    ['resForm', 'resLine'],
    ['resStatus', 'resLine'],
  ]) {
    const line = el('p', cls);
    line.id = id;
    body.appendChild(line);
  }
  const bar = el('div', 'resBar');
  bar.id = 'resGrowth';
  bar.appendChild(el('i'));
  body.appendChild(bar);
  for (const [id, cls] of [
    ['resGrowthText', 'resLine dim'],
    ['resWill', 'resLine'],
    ['resGauge', 'resLine dim'],
    ['resFork', 'resLine dim'],
    ['resHow', 'resLine dim'],
  ]) {
    const line = el('p', cls);
    line.id = id;
    body.appendChild(line);
  }
  for (const row of SHEET_BUTTONS) {
    const box = el('div', 'resButtons');
    for (const act of row) {
      const b = el('button');
      b.type = 'button';
      b.dataset.act = act;
      box.appendChild(b);
    }
    body.appendChild(box);
  }
  for (const id of ['resAsk', 'resNote', 'resRoute', 'resSlots']) {
    const line = el('p', 'resLine dim');
    line.id = id;
    body.appendChild(line);
  }
}
function renderSheet(nest) {
  const r = nest.residents.find(one => one.uid === resOpen);
  if (!r) {
    closeResident();
    return;
  }
  const body = $('resSheetBody');
  drawResFace($('resFace'), r.form, r.isAsleep);
  const input = $('resNameInput');
  if (document.activeElement !== input) {
    input.value = r.name;
  }
  input.disabled = !r.isKnown;
  fill($('resForm'), r.stageLine);
  fill($('resStatus'), r.status);
  $('resGrowth').hidden = !r.growth.text;
  $('resGrowth').firstChild.style.width = r.growth.progress + '%';
  fill($('resGrowthText'), r.growth.text);
  fill($('resWill'), r.will);
  fill($('resGauge'), r.gauge);
  fill($('resFork'), r.fork);
  fill($('resHow'), r.how);
  const isAsking = releasing === r.uid && r.canRelease;
  fill($('resAsk'), isAsking ? r.releaseAsk : '');
  fill($('resNote'), r.note);
  fill($('resRoute'), r.route);
  fill(
    $('resSlots'),
    [nest.slots, nest.slotNext, nest.gift, nest.stirred]
      .filter(Boolean)
      .join(' · '),
  );
  const eats = r.isKnown && !r.isEgg && !r.isFinal;
  const shown = {
    molt: [r.molt.text, r.molt.can, r.molt.can, 'primary'],
    pet: [r.pet.text, r.isKnown, r.pet.can],
    feed: [r.feed.text, r.feed.isShown, r.feed.can],
    'diet-shell': [t('diet_shell'), eats, true, r.diet.value === 'shell'],
    'diet-fish': [t('diet_fish'), eats, true, r.diet.value === 'fish'],
    'portion-full': [t('portion_full'), eats, true, r.portion.value === 'full'],
    'portion-lean': [t('portion_lean'), eats, true, r.portion.value === 'lean'],
    auto: [nest.auto.text, true, true, nest.auto.isOn],
    release: [t('resRelease'), r.canRelease && !isAsking, true],
    'release-yes': [r.releaseYes, isAsking, true, 'primary'],
    'release-no': [r.releaseNo, isAsking, true],
  };
  for (const b of body.querySelectorAll('button[data-act]')) {
    const [text, isShown, can, on] = shown[b.dataset.act];
    fill(b, text);
    b.hidden = !isShown;
    b.disabled = !can;
    b.className = on === 'primary' ? 'primary' : on ? 'on' : '';
  }
}
function openResident(uid) {
  resOpen = uid;
  releasing = '';
  buildSheet();
  $('resSheet').hidden = false;
  beep(600, 0.08, 0.05);
  refresh();
}
function closeResident() {
  resOpen = '';
  releasing = '';
  $('resSheet').hidden = true;
}
$('resSheetClose').onclick = () => {
  closeResident();
  beep(440, 0.08, 0.04);
};
$('resSheet').onclick = e => {
  if (e.target === $('resSheet')) {
    closeResident();
  }
};
$('resSheetBody').onclick = e => {
  const b = e.target.closest('button[data-act]');
  const resident = session.resident(resOpen);
  if (!b || b.disabled || !resident) {
    return;
  }
  const uid = resOpen;
  const act = b.dataset.act;
  if (act === 'molt') {
    const molted = session.moltResident(uid, resident.form);
    if (molted) {
      // the sheet steps aside, so the molt is seen in the pool
      closeResident();
      celebrateMolt(molted.uid, molted.from, molted.to);
    }
  } else if (act === 'pet') {
    petResident(uid);
  } else if (act === 'feed') {
    const id = session.feedResident(uid);
    if (id) {
      const spot = resSpots[uid];
      if (spot) {
        ripples.push({x: spot.x, y: spot.y, a: 0});
      }
      toast(fedNews(t, resident, id), false);
      beep(740, 0.1, 0.05);
    }
  } else if (act.startsWith('diet-')) {
    session.setResidentDiet(uid, act.slice(5));
  } else if (act.startsWith('portion-')) {
    session.setResidentPortion(uid, act.slice(8));
  } else if (act === 'auto') {
    session.setAutoMolt(!st.res.auto);
  } else if (act === 'release') {
    releasing = uid;
  } else if (act === 'release-no') {
    releasing = '';
  } else if (act === 'release-yes') {
    const name = nameOf(uid);
    if (session.releaseResident(uid, resident.form)) {
      toast(t('toastRelease', name), true);
      burst(20, false);
      closeResident();
    }
  }
  beep(620, 0.06, 0.04);
  refresh();
  save();
};
// a pet: a heart every time, and it counts once the hand has rested
function petResident(uid) {
  const spot = resSpots[uid];
  if (spot) {
    hearts.push({...greetingHeart(spot, scene.u), a: 0});
  }
  if (session.petResident(uid)) {
    beep(880, 0.1, 0.05);
    setTimeout(() => beep(1175, 0.14, 0.04), 80);
    refresh();
    save();
  }
}
// a molt, by a hand or by itself: the old shell is left on the sand
function celebrateMolt(uid, from, to) {
  const spot = resSpots[uid];
  if (spot) {
    molts.push({
      uid,
      stage: R.stageOf(from),
      from,
      x: spot.x,
      y: spot.foot,
      t: performance.now() / 1000,
    });
    molts.splice(0, Math.max(0, molts.length - MOLTS_KEPT));
    hearts.push({...greetingHeart(spot, scene.u), a: 0});
  }
  const resident = session.resident(uid);
  if (resident) {
    toast(moltNews(t, resident, from, to), true);
  }
  burst(30, true);
  beep(659, 0.15, 0.06);
  setTimeout(() => beep(988, 0.3, 0.06), 120);
  Platform.happyTime();
}

// ---------- loop ----------
let prev = performance.now();
let uiAt = 0;
let saveAt = 0;
let hiddenAt = 0;
// what the session says happened, turned into light and sound
const REACTIONS = {
  driftCollected(event) {
    celebrateDrift(event.drift, event.amount);
  },
  visitorArrived() {
    announceVisitor();
  },
  bloom() {
    toast(t('toastBloom'), true);
    burst(50, true);
    beep(523, 0.25, 0.06);
    setTimeout(() => beep(659, 0.25, 0.06), 130);
    setTimeout(() => beep(784, 0.45, 0.06), 260);
    Platform.happyTime();
  },
  note(event) {
    // a note is named by its text
    toast(t(event.id), false);
  },
  peak() {
    // the tide comes in with a splash against the walls
    toast(
      t(st.hab === 'reef' ? 'toastReef' : 'toastHigh', S.rates(st).tideMult),
      true,
    );
    beep(392, 0.3, 0.05);
    setTimeout(() => beep(523, 0.4, 0.05), 150);
    for (let i = 0; i < 46; i++) {
      const left = i % 2 === 0;
      const x = left ? W * 0.04 : W * 0.96;
      const ang = left
        ? -Math.PI * (0.1 + Math.random() * 0.4)
        : -Math.PI * (0.5 + Math.random() * 0.4);
      const v = 80 + Math.random() * 200;
      sparks.push({
        x,
        y: surfaceY(),
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        a: -Math.random() * 0.4,
        q: 2 + Math.random() * 3.5,
        gold: false,
        fall: true,
      });
    }
  },
  achievement(event) {
    const a = event.achievement;
    unseen++;
    toast(t('toastAch', t('ach_' + a.kind, S.fmt(a.n))), true);
    beep(784, 0.15, 0.06);
    setTimeout(() => beep(1175, 0.3, 0.06), 110);
    burst(18, true);
    if (!$('book').hidden) {
      renderBook();
    }
  },
  eggLaid() {
    toast(t('toastEgg'), true);
    beep(523, 0.15, 0.05);
    setTimeout(() => beep(784, 0.25, 0.05), 120);
  },
  residentReady(event) {
    const resident = session.resident(event.uid);
    if (resident) {
      toast(readyNews(t, resident));
      beep(988, 0.2, 0.05);
    }
  },
  residentMolted(event) {
    celebrateMolt(event.uid, event.from, event.to);
  },
  slotOpened() {
    toast(t('toastSlot'), true);
  },
  residentAsleep(event) {
    const resident = session.resident(event.uid);
    if (resident) {
      toast(asleepNews(t, resident));
    }
  },
  residentAte(event) {
    // a little splash where it ate
    const spot = resSpots[event.uid];
    if (spot) {
      ripples.push({x: spot.x, y: spot.y, a: 0});
    }
  },
  habitatOpened(event) {
    buildPanel();
    dialog(
      t('habTitle'),
      t('habBody', st.pearls),
      [
        {label: t('habLater')},
        {label: t('habGo'), primary: true, run: () => goTo(event.id)},
      ],
      'spring',
    );
  },
};
const QUIET_BEFORE_START = {
  bloom: true,
  peak: true,
  residentAte: true,
  residentAsleep: true,
};
function react(event) {
  if (REACTIONS[event.type] && (started || !QUIET_BEFORE_START[event.type])) {
    REACTIONS[event.type](event);
  }
}
function frame(now) {
  const dt = Math.min((now - prev) / 1000, 0.5);
  prev = now;
  const tm = now / 1000;
  if ($('modal').hidden) {
    for (const event of session.advance(dt, {encounters: started})) {
      react(event);
    }
  }
  // the rules read no clock: time has passed, and the pool is handed the moment
  keepTime();
  for (const k of Object.keys(moved)) {
    // whatever was let go sinks, or swims, the rest of the way
    const m = moved[k];
    if (!m.lx && !m.ly) {
      continue;
    }
    m.lx *= Math.exp(-dt * 4);
    if (Math.abs(m.lx) < 0.4) {
      m.lx = 0;
    }
    if (m.swim || m.ly > 0) {
      m.ly *= Math.exp(-dt * 3);
      if (Math.abs(m.ly) < 0.4) {
        m.ly = 0;
      }
    } else {
      m.ly = Math.min(0, m.ly + 75 * scene.u * dt);
      if (m.ly === 0) {
        const th = things.find(q => q.key === k);
        if (th) {
          for (let i = 0; i < 7; i++) {
            sparks.push({
              x: th.x,
              y: th.y,
              vx: (Math.random() - 0.5) * 80,
              vy: -10 - Math.random() * 30,
              a: 0,
              q: 2 + Math.random() * 2,
              gold: false,
            });
          }
          beep(196, 0.08, 0.04);
        }
      }
    }
  }
  for (const f of floats) {
    f.a += dt / EFFECT_SECONDS.float;
  }
  for (const p of ripples) {
    p.a += dt / EFFECT_SECONDS.ripple;
  }
  for (const h of hearts) {
    h.a += dt / EFFECT_SECONDS.heart;
  }
  while (hearts.length && hearts[0].a >= 1) {
    hearts.shift();
  }
  for (const p of sparks) {
    p.a += dt * 1.6;
    if (p.a < 0) {
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.fall ? 420 : -40) * dt;
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    if (sparks[i].a >= 1) {
      sparks.splice(i, 1);
    }
  }
  if (washT >= 0) {
    washT += dt;
    if (washT > 1.3) {
      washT = -1;
    }
  }
  while (floats.length && floats[0].a >= 1) {
    floats.shift();
  }
  while (ripples.length && ripples[0].a >= 1) {
    ripples.shift();
  }
  // the sea moves too slowly to need easing: this is for crossing to the other shore
  tideLevel += (tideLevelOf(st) - tideLevel) * Math.min(1, dt * 0.8);

  drawPool(tm, S.rates(st));
  if (now - uiAt > 200) {
    uiAt = now;
    refresh();
  }
  if (now - saveAt > 10000) {
    saveAt = now;
    save();
  }
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = nowMs();
    save();
    Music.pause();
    return;
  }
  Music.resume();
  if (hiddenAt) {
    prev = performance.now();
    welcomeBack((nowMs() - hiddenAt) / 1000);
    hiddenAt = 0;
  }
});
window.addEventListener('pagehide', save);
window.addEventListener('resize', resize);
if (window.ResizeObserver) {
  new ResizeObserver(resize).observe(cv);
}

load();
keepTime();
tideLevel = tideLevelOf(st);
buildPanel();
resize();
refresh();
requestAnimationFrame(frame);

window.__tidepool = {
  get st() {
    return st;
  },
  save,
  start,
  things: () => things.slice(),
  resSpots: () => ({...resSpots}),
  callVisitor,
  get vis() {
    return session.visitor;
  },
}; // for automated checks
