// Little Tide Pool — drawing, input, saving. The rules live in sim.js.
(function () {
  "use strict";
  const S = window.Sim;
  const $ = id => document.getElementById(id);
  const SAVE_KEY = "little-tide-pool.v1";

  // Where a portal SDK (ads, gameplay events) gets wired in at submission time.
  const Platform = window.Platform || { gameplayStart() {}, gameplayStop() {}, happyTime() {} };

  // ---------- text ----------
  const TEXT = {
    en: {
      title: "Little Tide Pool", perSec: "/s", lang: "中文",
      algae: "Algae", barnacle: "Barnacle", snail: "Snail", crab: "Crab", anemone: "Anemone", goby: "Goby", starfish: "Starfish", octopus: "Octopus",
      harmony: "Harmony {0}%", low: "Low tide {0}s", high: "High tide ×1.5 · {0}s", cap: "Pool {0}/{1}", pearls: "Pearls {0} (+{1}%)",
      each: "+{0}/s each", eats: "eats {0} {1}", fed: "{0}% fed", nextAt: "×2 at {0}", locked: "Own a {0} to discover", max: "Max",
      expand: "Expand the pool (+25 room) — {0}", expandMax: "The pool is as big as it gets",
      spring: "Spring tide: start over with +{0} pearls",
      springTitle: "Spring tide", springBody: "A great tide washes the pool clean.\nYou start again, with {0} new pearls.\nEach pearl adds +10% to everything, forever.",
      go: "Let it come", cancel: "Not yet", ok: "OK",
      backTitle: "While you were away", backBody: "The pool kept living for {0}.\nIt gathered {1} nutrients.",
      resetTitle: "Start from nothing?", resetBody: "This erases the pool and your pearls.", reset: "Erase",
      hintFirst: "Buy your first algae. It makes nutrients on its own.",
      hintHungry: "{0} is only {1}% fed — add more {2}.",
      hintFull: "The pool is full. Expand it to make room.",
      hintHigh: "High tide! Tap the glowing bubbles.",
      hintTap: "Tap the water for a few extra nutrients.",
      hintSpring: "A spring tide is ready: start over with permanent pearls.",
      h: "h", m: "m",
    },
    zh: {
      title: "小潮池", perSec: "/秒", lang: "EN",
      algae: "海藻", barnacle: "藤壺", snail: "海螺", crab: "螃蟹", anemone: "海葵", goby: "鰕虎", starfish: "海星", octopus: "章魚",
      harmony: "平衡 {0}%", low: "退潮 {0}秒", high: "漲潮 ×1.5 · {0}秒", cap: "潮池 {0}/{1}", pearls: "珍珠 {0}（+{1}%）",
      each: "每隻 +{0}/秒", eats: "吃 {0} 個{1}", fed: "吃飽 {0}%", nextAt: "滿 {0} 隻 ×2", locked: "先養一隻{0}才會出現", max: "最多",
      expand: "擴大潮池（多 25 格）— {0}", expandMax: "潮池已經最大了",
      spring: "大潮：帶著 +{0} 顆珍珠重新開始",
      springTitle: "大潮", springBody: "一場大潮把潮池沖刷乾淨。\n你會重新開始，並得到 {0} 顆新珍珠。\n每顆珍珠讓所有產量永久 +10%。",
      go: "讓它來", cancel: "再等等", ok: "好",
      backTitle: "你不在的時候", backBody: "潮池自己過了 {0}。\n累積了 {1} 養分。",
      resetTitle: "全部重來？", resetBody: "這會清空潮池和珍珠。", reset: "清空",
      hintFirst: "先買第一株海藻，它會自己產生養分。",
      hintHungry: "{0}只吃到 {1}% — 多養一些{2}。",
      hintFull: "潮池滿了，擴大它才有空位。",
      hintHigh: "漲潮了！點發亮的泡泡。",
      hintTap: "點水面可以多拿一點養分。",
      hintSpring: "大潮準備好了：重新開始可以拿到永久的珍珠。",
      h: "小時", m: "分",
    },
  };
  let lang = (navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
  const t = (key, ...a) => TEXT[lang][key].replace(/\{(\d)\}/g, (_, i) => a[i]);

  // ---------- state ----------
  let st = S.newState(Date.now());
  let muted = false, mode = 1;
  let awayPending = 0;

  function save() {
    st.last = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ st, muted, lang })); } catch (e) { /* storage may be blocked in an iframe */ }
  }
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
    if (!raw || !raw.st || typeof raw.st.n !== "number") return;
    const fresh = S.newState(Date.now());
    st = Object.assign(fresh, raw.st, { counts: Object.assign(fresh.counts, raw.st.counts) });
    muted = !!raw.muted;
    if (TEXT[raw.lang]) lang = raw.lang;
    awayPending = (Date.now() - st.last) / 1000;
  }

  // ---------- sound ----------
  let ac = null;
  function beep(freq, dur, vol) {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.06, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* no audio is fine */ }
  }

  // ---------- creatures (drawn in local units, feet at 0,0, facing right) ----------
  const rnd = seed => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const line = (c, x1, y1, x2, y2) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  const oval = (c, x, y, rx, ry, fill) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = fill; c.fill(); };

  const DRAW = {
    algae(c, tm, r) {
      c.lineCap = "round"; c.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        const bx = (k - 1) * 5, h = 18 + rnd(r * 9 + k) * 14, sway = Math.sin(tm * 1.3 + r * 9 + k) * 4;
        c.strokeStyle = k === 1 ? "#3aa35a" : "#58c877";
        c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx + sway * 0.3, -h / 2, bx + sway, -h); c.stroke();
      }
    },
    barnacle(c) {
      c.beginPath(); c.moveTo(-7, 0); c.lineTo(-3.5, -8); c.lineTo(3.5, -8); c.lineTo(7, 0); c.closePath();
      c.fillStyle = "#d9d2c0"; c.fill(); c.strokeStyle = "#9c9482"; c.lineWidth = 1; c.stroke();
      oval(c, 0, -8, 3.5, 1.6, "#4a4438");
    },
    snail(c) {
      oval(c, 2, -3, 9, 3, "#ecd0a8");
      c.strokeStyle = "#ecd0a8"; c.lineWidth = 1.5; line(c, 9, -4, 11, -10); line(c, 7, -4, 8, -10);
      oval(c, -1, -9, 6.5, 6.5, "#cf7d3f");
      c.strokeStyle = "#8a4a1f"; c.lineWidth = 1.5; c.beginPath(); c.arc(-1, -9, 3.5, 0, 4.6); c.stroke();
    },
    crab(c, tm, r) {
      c.strokeStyle = "#b53c2a"; c.lineWidth = 2; c.lineCap = "round";
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) line(c, side * 7, -6 + j, side * (13 + j), -1 + Math.sin(tm * 8 + j + r * 9) * 1.5);
        line(c, side * 7, -10, side * 11, -14);
      }
      oval(c, 0, -7, 10, 6.5, "#e6583f");
      for (const side of [-1, 1]) { oval(c, side * 11.5, -15, 3.6, 3, "#e6583f"); oval(c, side * 3, -14, 1.8, 1.8, "#fff"); oval(c, side * 3, -14, 0.9, 0.9, "#222"); }
    },
    anemone(c, tm, r) {
      c.lineCap = "round"; c.strokeStyle = "#f7a3c8"; c.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.33, sway = Math.sin(tm * 1.6 + i + r * 9) * 2.5;
        c.beginPath(); c.moveTo((i - 3) * 1.4, -10); c.quadraticCurveTo(Math.sin(a) * 7, -17, Math.sin(a) * 13 + sway, -10 - Math.cos(a) * 13); c.stroke();
      }
      c.fillStyle = "#d9659a"; c.beginPath(); c.moveTo(-6, 0); c.lineTo(-5, -11); c.lineTo(5, -11); c.lineTo(6, 0); c.closePath(); c.fill();
    },
    goby(c, tm, r) {
      const wag = Math.sin(tm * 9 + r * 9) * 2;
      c.fillStyle = "#d9b64f"; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-15, -4 + wag); c.lineTo(-15, 4 + wag); c.closePath(); c.fill();
      oval(c, 0, 0, 10, 4.2, "#efd67c");
      c.strokeStyle = "#b8923a"; c.lineWidth = 1; line(c, -3, -3, -3, 3); line(c, 1, -3.6, 1, 3.6);
      oval(c, 6, -1, 1.3, 1.3, "#222");
    },
    starfish(c, tm, r) {
      c.save(); c.translate(0, -5); c.rotate(r * 6);
      c.beginPath();
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? 4 : 10; c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); }
      c.closePath(); c.fillStyle = "#f28f3e"; c.fill(); c.strokeStyle = "#c76a22"; c.lineWidth = 1; c.stroke();
      oval(c, 0, 0, 1.4, 1.4, "#ffd9a8"); c.restore();
    },
    octopus(c, tm, r) {
      c.lineCap = "round"; c.strokeStyle = "#8f67c9"; c.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const bx = (i - 2.5) * 3, w = Math.sin(tm * 2 + i + r * 9) * 3;
        c.beginPath(); c.moveTo(bx, 4); c.quadraticCurveTo(bx * 2.2 - w, 11, bx * 1.8 + w, 19); c.stroke();
      }
      oval(c, 0, -3, 9, 10.5, "#a57fe0");
      for (const side of [-1, 1]) { oval(c, side * 3.6, 0, 2.2, 2.2, "#fff"); oval(c, side * 3.9, 0.3, 1, 1, "#222"); }
    },
  };
  const SHOWN = { algae: 44, barnacle: 30, snail: 20, crab: 16, anemone: 16, goby: 14, starfish: 12, octopus: 8 };
  const ROCKS = [{ x: 0.17, w: 0.13, h: 0.16 }, { x: 0.55, w: 0.17, h: 0.21 }, { x: 0.87, w: 0.11, h: 0.13 }];

  function put(c, id, x, y, scale, dir, tm, r, alpha) {
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(scale * dir, scale);
    DRAW[id](c, tm, r); c.restore();
  }

  // ---------- pool canvas ----------
  const cv = $("pool"), cx = cv.getContext("2d");
  let W = 300, H = 300, tideLevel = 0;
  const floats = [], ripples = [], drifts = [];
  let driftTimer = 2;

  function resize() {
    const box = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(50, box.width); H = Math.max(50, box.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const floorY = () => H * 0.8;
  const surfaceY = () => H * (0.3 - 0.12 * tideLevel);

  function drawPool(tm, r) {
    const c = cx, fy = floorY(), sy = surfaceY(), u = Math.max(0.8, Math.min(1.7, Math.min(W, H) / 330));
    // sky, water, light
    let g = c.createLinearGradient(0, 0, 0, sy); g.addColorStop(0, "#8fd0e8"); g.addColorStop(1, "#c9ecf3");
    c.fillStyle = g; c.fillRect(0, 0, W, sy + 4);
    g = c.createLinearGradient(0, sy, 0, H); g.addColorStop(0, "#3fb3c6"); g.addColorStop(1, "#135a78");
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H); c.lineTo(0, sy);
    for (let x = 0; x <= W; x += 16) c.lineTo(x, sy + Math.sin(x * 0.03 + tm * 1.5) * 3);
    c.lineTo(W, H); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,0.06)";
    for (let i = 0; i < 4; i++) {
      const x = W * (0.12 + i * 0.26) + Math.sin(tm * 0.3 + i) * 20;
      c.beginPath(); c.moveTo(x, sy); c.lineTo(x + 40, sy); c.lineTo(x - 30, fy); c.lineTo(x - 110, fy); c.closePath(); c.fill();
    }
    // sand and rocks
    g = c.createLinearGradient(0, fy, 0, H); g.addColorStop(0, "#e2cf9c"); g.addColorStop(1, "#b99f6a");
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H); c.lineTo(0, fy);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, fy + Math.sin(x * 0.02) * 4);
    c.lineTo(W, H); c.closePath(); c.fill();
    for (const k of ROCKS) { c.beginPath(); c.ellipse(k.x * W, fy + 6, k.w * W, k.h * H, 0, Math.PI, 0); c.fillStyle = "#5d6b72"; c.fill(); }
    for (const k of ROCKS) { c.beginPath(); c.ellipse(k.x * W - k.w * W * 0.2, fy + 6, k.w * W * 0.6, k.h * H * 0.75, 0, Math.PI, 0); c.fillStyle = "rgba(255,255,255,0.08)"; c.fill(); }

    const fedOf = id => 0.4 + 0.6 * r.per[id].fed;
    const each = (id, fn) => { const n = Math.min(st.counts[id], SHOWN[id]); for (let i = 0; i < n; i++) fn(i, rnd(i * 7.3 + id.length * 13.7 + id.charCodeAt(1)), rnd(i * 3.1 + id.charCodeAt(0))); };

    each("barnacle", (i, a, b) => {
      const k = ROCKS[i % 3], ang = Math.PI * (1.12 + 0.76 * a), d = 0.55 + 0.4 * b;
      put(c, "barnacle", k.x * W + Math.cos(ang) * k.w * W * d, fy + 6 + Math.sin(ang) * k.h * H * d, u, 1, tm, a, fedOf("barnacle"));
    });
    each("algae", (i, a, b) => put(c, "algae", a * W, fy + 2 + b * (H - fy) * 0.55, u * (0.9 + b * 0.5), 1, tm, a, 1));
    each("anemone", (i, a, b) => put(c, "anemone", (0.06 + 0.88 * a) * W, fy + 4 + b * (H - fy) * 0.4, u * 1.15, 1, tm, a, fedOf("anemone")));
    each("starfish", (i, a, b) => put(c, "starfish", (0.05 + 0.9 * a) * W, fy + 8 + b * (H - fy) * 0.6, u * 1.1, 1, tm, a, fedOf("starfish")));
    each("snail", (i, a, b) => {
      const ph = tm * 0.12 + a * 6;
      put(c, "snail", (0.1 + 0.8 * a) * W + Math.sin(ph) * 26 * u, fy + 6 + b * (H - fy) * 0.6, u, Math.cos(ph) >= 0 ? 1 : -1, tm, a, fedOf("snail"));
    });
    each("crab", (i, a, b) => put(c, "crab", (0.12 + 0.76 * a) * W + Math.sin(tm * 0.45 + a * 6) * 34 * u, fy + 10 + b * (H - fy) * 0.55, u * 1.1, 1, tm, a, fedOf("crab")));
    each("goby", (i, a, b) => {
      const ph = tm * (0.25 + b * 0.2) + a * 6;
      put(c, "goby", (0.5 + Math.sin(ph) * 0.4) * W, sy + 26 * u + b * (fy - sy - 50 * u) + Math.sin(tm + a * 9) * 5, u * 1.15, Math.cos(ph) >= 0 ? 1 : -1, tm, a, fedOf("goby"));
    });
    each("octopus", (i, a, b) => put(c, "octopus", (0.12 + 0.76 * a) * W + Math.sin(tm * 0.2 + a * 6) * 30 * u, sy + 40 * u + b * (fy - sy - 80 * u) + Math.sin(tm * 0.9 + a * 9) * 8, u * 1.5, 1, tm, a, fedOf("octopus")));

    // drifting bubbles, ripples, numbers
    for (const d of drifts) {
      const x = d.x * W + Math.sin(tm * 1.5 + d.x * 30) * 10, y = fy - (fy - sy - 20) * d.p, pulse = 1 + Math.sin(tm * 6) * 0.08;
      d.px = x; d.py = y;
      c.beginPath(); c.arc(x, y, 17 * u * pulse, 0, 7); c.fillStyle = "rgba(255,236,150,0.35)"; c.fill();
      c.beginPath(); c.arc(x, y, 11 * u * pulse, 0, 7); c.fillStyle = "rgba(255,244,190,0.9)"; c.fill();
      c.beginPath(); c.arc(x - 3 * u, y - 3 * u, 3 * u, 0, 7); c.fillStyle = "#fff"; c.fill();
    }
    c.lineWidth = 2;
    for (const p of ripples) { c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - p.a)})`; c.beginPath(); c.arc(p.x, p.y, 6 + p.a * 26, 0, 7); c.stroke(); }
    c.font = "800 15px system-ui, sans-serif"; c.textAlign = "center";
    for (const f of floats) { c.fillStyle = `rgba(255,255,255,${1 - f.a})`; c.fillText(f.text, f.x, f.y - f.a * 34); }
  }

  function pulse(x, y, amount) {
    S.tick(st, 0); st.n += amount; st.life += amount;
    floats.push({ x, y, a: 0, text: "+" + S.fmt(amount) });
    ripples.push({ x, y, a: 0 });
    if (floats.length > 30) floats.shift();
  }
  cv.addEventListener("pointerdown", e => {
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const hit = drifts.findIndex(d => Math.hypot(d.px - x, d.py - y) < 36);
    if (hit >= 0) { drifts.splice(hit, 1); pulse(x, y, S.driftValue(st)); beep(880, 0.25, 0.08); beep(1320, 0.3, 0.05); return; }
    if (y < surfaceY() - 6) return;
    pulse(x, y, S.tapValue(st)); beep(520 + Math.random() * 80, 0.08, 0.04);
  });

  // ---------- panel ----------
  const cards = {};
  function fill(el, text) { if (el.textContent !== text) el.textContent = text; }

  function bulk(id) {
    // how many of this species the current buy mode can get right now
    const room = S.capacity(st.level) - S.total(st), limit = Math.min(mode, room, 500);
    let k = 0, sum = 0, owned = st.counts[id];
    while (k < limit && sum + S.cost(id, owned + k) <= st.n) { sum += S.cost(id, owned + k); k++; }
    return { k, sum: k ? sum : S.cost(id, owned) };
  }

  function buildPanel() {
    const modes = $("modes"); modes.textContent = "";
    for (const m of [1, 10, Infinity]) {
      const b = document.createElement("button"); b.type = "button";
      b.textContent = m === Infinity ? t("max") : "×" + m;
      b.className = m === mode ? "on" : "";
      b.onclick = () => { mode = m; buildPanel(); refresh(); };
      modes.appendChild(b);
    }
    const box = $("cards"); box.textContent = "";
    for (const sp of S.SPECIES) {
      const b = document.createElement("button"); b.type = "button"; b.className = "card";
      const ic = document.createElement("canvas"); ic.width = ic.height = 88;
      const name = document.createElement("span"); name.className = "name";
      const cost = document.createElement("span"); cost.className = "cost";
      const info = document.createElement("span"); info.className = "info";
      b.append(ic, name, cost, info); box.appendChild(b);
      const c = ic.getContext("2d");
      put(c, sp.id, 44, sp.id === "goby" ? 44 : sp.id === "octopus" ? 36 : sp.id === "barnacle" ? 62 : 68, sp.id === "barnacle" ? 4 : 2.2, 1, 0, 0.3, 1);
      b.onclick = () => {
        const { k } = bulk(sp.id);
        if (!S.unlocked(st, sp.id) || !k) { beep(160, 0.08, 0.04); return; }
        const firstEver = st.counts[sp.id] === 0;
        for (let i = 0; i < k; i++) S.buy(st, sp.id);
        beep(firstEver ? 990 : 660, 0.12, 0.06);
        if (firstEver) Platform.happyTime();
        refresh(); save();
      };
      cards[sp.id] = { b, name, cost, info };
    }
    fill($("btnLang"), t("lang"));
    fill($("btnMute"), muted ? "♪✕" : "♪");
    document.title = t("title"); document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  }

  function refresh() {
    const r = S.rates(st), tideLeft = Math.ceil((S.isHighTide(st) ? S.TIDE_PERIOD : S.TIDE_HIGH_FROM) - (st.tideT % S.TIDE_PERIOD));
    fill($("n"), S.fmt(st.n));
    fill($("rate"), "+" + S.fmt(r.total) + t("perSec"));
    const hm = $("chipHarmony"); fill(hm, r.kinds > 1 ? t("harmony", Math.round(r.harmony * 100)) : ""); hm.className = r.harmony < 0.999 ? "warn" : "good";
    const td = $("chipTide"); fill(td, t(S.isHighTide(st) ? "high" : "low", tideLeft)); td.className = S.isHighTide(st) ? "high" : "";
    const full = S.total(st) >= S.capacity(st.level);
    const cp = $("chipCap"); fill(cp, t("cap", S.total(st), S.capacity(st.level))); cp.className = full ? "warn" : "";
    fill($("chipPearls"), st.pearls ? t("pearls", st.pearls, st.pearls * 10) : "");

    let hungriest = null;
    for (let i = 0; i < S.SPECIES.length; i++) {
      const sp = S.SPECIES[i], cd = cards[sp.id], own = st.counts[sp.id];
      if (!S.unlocked(st, sp.id)) {
        cd.b.className = "card locked"; fill(cd.name, "???"); fill(cd.cost, ""); fill(cd.info, t("locked", t(S.SPECIES[i - 1].id)));
        continue;
      }
      const { k, sum } = bulk(sp.id);
      cd.b.className = "card " + (k ? "can" : "cant");
      fill(cd.name, t(sp.id) + (own ? " ×" + own : ""));
      fill(cd.cost, (k > 1 ? "×" + k + " " : "") + S.fmt(sum));
      const bits = [t("each", S.fmt(sp.prod * S.milestoneMult(own)))];
      if (sp.eats) bits.push(t("eats", sp.need, t(sp.eats)));
      const nm = S.nextMilestone(own); if (nm) bits.push(t("nextAt", nm));
      const fed = r.per[sp.id].fed;
      cd.info.textContent = bits.join(" · ");
      if (sp.eats && own && fed < 0.999) {
        const h = document.createElement("span"); h.className = "hungry"; h.textContent = " · " + t("fed", Math.round(fed * 100));
        cd.info.appendChild(h);
        if (!hungriest || fed < hungriest.fed) hungriest = { sp, fed };
      }
    }
    const ex = $("btnExpand");
    fill(ex, st.level >= S.MAX_LEVEL ? t("expandMax") : t("expand", S.fmt(S.expandCost(st.level))));
    ex.className = "wide" + (S.canExpand(st) ? " can" : "");
    const gain = S.pearlsOnReset(st), sp = $("btnSpring");
    sp.hidden = gain < 1; if (gain >= 1) fill(sp, t("spring", gain));

    let hint;
    if (S.total(st) === 0) hint = t("hintFirst");
    else if (hungriest) hint = t("hintHungry", t(hungriest.sp.id), Math.round(hungriest.fed * 100), t(hungriest.sp.eats));
    else if (full && st.level < S.MAX_LEVEL) hint = t("hintFull");
    else if (drifts.length) hint = t("hintHigh");
    else if (gain >= 3 && st.pearls === 0) hint = t("hintSpring");
    else hint = t("hintTap");
    fill($("hint"), hint);
  }

  // ---------- dialogs ----------
  function dialog(title, body, buttons) {
    fill($("modalTitle"), title); fill($("modalBody"), body);
    const row = $("modalBtns"); row.textContent = "";
    for (const bt of buttons) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = bt.label; if (bt.primary) b.className = "primary";
      b.onclick = () => { $("modal").hidden = true; Platform.gameplayStart(); if (bt.run) bt.run(); };
      row.appendChild(b);
    }
    $("modal").hidden = false; Platform.gameplayStop();
  }
  function welcomeBack(seconds) {
    const gained = S.offline(st, seconds);
    if (gained <= 0) { S.tick(st, Math.max(0, Math.min(seconds, 60))); return; }
    const mins = Math.floor(Math.min(seconds, 4 * 3600) / 60), span = mins >= 60 ? Math.floor(mins / 60) + t("h") + " " + (mins % 60) + t("m") : mins + t("m");
    dialog(t("backTitle"), t("backBody", span, S.fmt(gained)), [{ label: t("ok"), primary: true }]);
  }

  $("btnExpand").onclick = () => { if (S.expand(st)) { beep(440, 0.2, 0.06); refresh(); save(); } else beep(160, 0.08, 0.04); };
  $("btnSpring").onclick = () => dialog(t("springTitle"), t("springBody", S.pearlsOnReset(st)), [
    { label: t("cancel") },
    { label: t("go"), primary: true, run() { S.springTide(st); drifts.length = 0; beep(330, 0.5, 0.07); beep(660, 0.7, 0.05); Platform.happyTime(); refresh(); save(); } },
  ]);
  $("btnReset").onclick = () => dialog(t("resetTitle"), t("resetBody"), [
    { label: t("cancel"), primary: true },
    { label: t("reset"), run() { st = S.newState(Date.now()); drifts.length = 0; refresh(); save(); } },
  ]);
  $("btnLang").onclick = () => { lang = lang === "zh" ? "en" : "zh"; buildPanel(); refresh(); save(); };
  $("btnMute").onclick = () => { muted = !muted; buildPanel(); save(); };

  // ---------- loop ----------
  let prev = performance.now(), uiAt = 0, saveAt = 0, hiddenAt = 0;
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, 0.5); prev = now;
    const tm = now / 1000;
    if ($("modal").hidden) {
      S.tick(st, dt);
      if (S.isHighTide(st)) {
        driftTimer -= dt;
        if (driftTimer <= 0 && drifts.length < 3) { drifts.push({ x: 0.1 + Math.random() * 0.8, p: 0, px: -99, py: -99 }); driftTimer = 3.5 + Math.random() * 3; }
      }
    }
    for (const d of drifts) d.p += dt / 8;
    for (let i = drifts.length - 1; i >= 0; i--) if (drifts[i].p >= 1) drifts.splice(i, 1);
    for (const f of floats) f.a += dt * 1.2;
    for (const p of ripples) p.a += dt * 2;
    while (floats.length && floats[0].a >= 1) floats.shift();
    while (ripples.length && ripples[0].a >= 1) ripples.shift();
    tideLevel += ((S.isHighTide(st) ? 1 : 0) - tideLevel) * Math.min(1, dt * 0.8);

    drawPool(tm, S.rates(st));
    if (now - uiAt > 200) { uiAt = now; refresh(); }
    if (now - saveAt > 10000) { saveAt = now; save(); }
    requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); save(); }
    else if (hiddenAt) { prev = performance.now(); welcomeBack((Date.now() - hiddenAt) / 1000); hiddenAt = 0; }
  });
  window.addEventListener("pagehide", save);
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);

  load(); buildPanel(); resize(); refresh();
  if (awayPending >= 60) welcomeBack(awayPending);
  Platform.gameplayStart();
  requestAnimationFrame(frame);

  window.__tidepool = { get st() { return st; }, save }; // for automated checks
})();
