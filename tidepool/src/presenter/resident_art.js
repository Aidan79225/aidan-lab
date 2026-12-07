// Little Tide Pool — the residents: one egg's line, the Tide Roe, drawn as armoured tide knights.
// Each form is drawn as art.js draws a creature, (c, tm, r, mood), in the same units and facing
// right: a walker stands with its feet at 0,0 and a swimmer is centred on 0,0. The style is
// art.js's (chunky shapes, a darker outline, a soft highlight, big eyes) in plate and rivets, with
// glowing seams where the armour joins. Only the canvas calls the pane's SVG context answers.
import {ICON, rnd, blob} from './art.js';
import {FORM_BY_ID} from '../domain/residents.js';

const TAU = Math.PI * 2;

function paint(c, fill, stroke, lw) {
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = (lw || 1.4) + 0.3;
    c.stroke();
  }
}
function grad(c, x0, y0, x1, y1, a, b) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

// mood 1 is awake. Asleep (mood 0: nothing it eats is left in the pool) its eyes shut, its glow
// sinks to embers and it slumps a little. The form being drawn sets these two before it starts.
let lit = 1;
let asleep = false;

// A lit colour, `r,g,b`, dimmed toward dark as its owner sleeps.
function lamp(col) {
  const k = 0.45 + 0.55 * lit;
  const [r, g, b] = col.split(',').map(v => Math.round(v * k));
  return `rgb(${r},${g},${b})`;
}

// The house eye: it blinks now and then and is a shut, curved lid while its owner sleeps.
function eye(c, x, y, r, tm, seed, mood, lid) {
  if (asleep) {
    c.strokeStyle = '#26323a';
    c.lineWidth = 1.3;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(x, y - r * 0.4, r * 0.95, 0.2 * Math.PI, 0.8 * Math.PI);
    c.stroke();
    return;
  }
  if ((tm + seed * 7.3) % 4.2 < 0.13) {
    c.strokeStyle = '#26323a';
    c.lineWidth = 1.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - r, y);
    c.lineTo(x + r, y);
    c.stroke();
    return;
  }
  blob(c, x, y, r, r, '#fff', '#26323a', 0.9);
  blob(c, x + r * 0.2, y + r * 0.12, r * 0.55, r * 0.55, '#1b2228');
  blob(c, x + r * 0.42, y - r * 0.25, r * 0.2, r * 0.2, '#fff');
}
// A smile awake; asleep, a small slack mouth.
function smile(c, x, y, r, mood) {
  c.strokeStyle = '#26323a';
  c.lineWidth = 1.1;
  c.lineCap = 'round';
  c.beginPath();
  if (asleep) {
    c.ellipse(x, y + r * 0.6, r * 0.45, r * 0.35, 0, 0, TAU);
  } else {
    c.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  c.stroke();
}
const blush = (c, x, y, q) =>
  blob(c, x, y, q, q * 0.6, 'rgba(255,120,150,0.45)');

const CY = '120,240,255'; // the cyan of a working seam
const GOLD = '255,206,96';
const STORM = '255,246,160';
const DEEPLIGHT = '170,255,90';

function metal(c, x0, y0, x1, y1, a, b, d) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(0.5, b);
  g.addColorStop(1, d);
  return g;
}
const steel = (c, x0, y0, x1, y1) =>
  metal(c, x0, y0, x1, y1, '#f4f9fc', '#a9bdcc', '#506a80');
const brass = (c, x0, y0, x1, y1) =>
  metal(c, x0, y0, x1, y1, '#fff1b8', '#e8b33e', '#8a5a14');
function glow(c, x, y, q, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, q);
  g.addColorStop(0, `rgba(${col},${a * lit})`);
  g.addColorStop(1, `rgba(${col},0)`);
  c.beginPath();
  c.ellipse(x, y, q, q, 0, 0, TAU);
  c.fillStyle = g;
  c.fill();
}
// A glowing line: a soft halo, a bright core and a white heart. `path` lays it down.
function seam(c, path, col, p, w) {
  const k = w || 1;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = `rgba(${col},${(0.16 + 0.24 * p) * lit})`;
  c.lineWidth = 3.6 * k;
  path();
  c.stroke();
  c.strokeStyle = `rgba(${col},${(0.75 + 0.25 * p) * (0.4 + 0.6 * lit)})`;
  c.lineWidth = 1.1 * k;
  path();
  c.stroke();
  c.strokeStyle = `rgba(255,255,255,${(0.35 + 0.4 * p) * lit})`;
  c.lineWidth = 0.45 * k;
  path();
  c.stroke();
}
function rivet(c, x, y, q) {
  blob(c, x, y, q, q, '#e4edf2', '#33434f', 0.3);
  blob(c, x - q * 0.3, y - q * 0.3, q * 0.35, q * 0.35, '#fff');
}
// Two strokes, dark under light: an armoured limb.
function limb(c, path, dark, light, w) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = dark;
  c.lineWidth = w + 1.4;
  path();
  c.stroke();
  c.strokeStyle = light;
  c.lineWidth = w;
  path();
  c.stroke();
}
const shut = (tm, seed) => asleep || (tm + seed * 7.3) % 4.2 < 0.13;
// A glowing eye in a helm: a slanted almond that closes to a line when it blinks.
function visorEye(c, x, y, w, h, col, tm, seed, tilt) {
  glow(c, x, y, w * 2.3, col, 0.5);
  c.save();
  c.translate(x, y);
  c.rotate(tilt || 0);
  const hh = shut(tm, seed) ? 0.2 : h;
  c.beginPath();
  c.moveTo(-w, hh * 0.2);
  c.quadraticCurveTo(-w * 0.1, -hh * 1.9, w, -hh * 0.3);
  c.quadraticCurveTo(0, hh * 1.4, -w, hh * 0.2);
  c.closePath();
  c.fillStyle = lamp(col);
  c.fill();
  if (!asleep) {
    blob(c, w * 0.2, -hh * 0.25, w * 0.42, hh * 0.42, '#fff');
  }
  c.restore();
}
// A cartoon eye under a hard brow: still the house eye, but meaning business.
// slope > 0 lowers the brow toward +x.
function sternEye(c, x, y, q, tm, seed, mood, lid, slope) {
  eye(c, x, y, q, tm, seed, mood, lid);
  if (shut(tm, seed)) {
    return;
  }
  const yl = y - q * 0.3 - slope * q;
  const yr = y - q * 0.3 + slope * q;
  c.save();
  c.beginPath();
  c.ellipse(x, y, q + 0.6, q + 0.6, 0, 0, TAU);
  c.clip();
  c.beginPath();
  c.moveTo(x - q - 1, yl);
  c.lineTo(x + q + 1, yr);
  c.lineTo(x + q + 1, y - q - 2);
  c.lineTo(x - q - 1, y - q - 2);
  c.closePath();
  c.fillStyle = lid;
  c.fill();
  c.restore();
  c.strokeStyle = '#1b2228';
  c.lineWidth = 1.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - q - 0.9, yl - 0.2);
  c.lineTo(x + q + 0.9, yr - 0.2);
  c.stroke();
}
// A crab's pincer at the origin pointing to +x; snap 0..1 opens it.
function pincer(c, P, trim, snap, teeth) {
  c.beginPath();
  c.moveTo(-6, 2);
  c.quadraticCurveTo(-6.5, -6.5, 2, -6.8 - snap);
  c.quadraticCurveTo(9, -6.5 - snap * 1.5, 11.5, -2 - snap * 2.5);
  c.lineTo(3, -1.2);
  c.lineTo(10, 1.8);
  c.quadraticCurveTo(6, 6.5, -1, 6.5);
  c.quadraticCurveTo(-6, 6.3, -6, 2);
  c.closePath();
  paint(c, metal(c, -6, -7, 4, 7, P[0], P[1], P[3] || P[1]), P[2], 1.3);
  if (teeth) {
    c.fillStyle = trim[1];
    c.strokeStyle = trim[2];
    c.lineWidth = 0.5;
    for (const k of [0.25, 0.5, 0.75]) {
      const x = 3 + k * 8;
      const y = -1.2 - k * (0.8 + snap * 2.5);
      c.beginPath();
      c.moveTo(x - 1.2, y);
      c.lineTo(x, y + 1.8);
      c.lineTo(x + 1, y - 0.2);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  c.strokeStyle = trim[1];
  c.lineWidth = 1.1;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-3.5, -4.8);
  c.quadraticCurveTo(4, -6.6 - snap, 9.4, -3 - snap * 2.2);
  c.stroke();
  blob(c, -2.2, -2.4, 2.6, 1.3, 'rgba(255,255,255,0.35)');
}
// Battlements along the top of a wall, from x0 to x1 at height top.
function crenel(c, x0, x1, base, top, n) {
  const w = (x1 - x0) / (n * 2 - 1);
  c.beginPath();
  c.moveTo(x0, base);
  c.lineTo(x0, top);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * 2 * w;
    c.lineTo(a + w, top);
    if (i < n - 1) {
      c.lineTo(a + w, top + w * 0.9);
      c.lineTo(a + 2 * w, top + w * 0.9);
      c.lineTo(a + 2 * w, top);
    }
  }
  c.lineTo(x1, base);
  c.closePath();
}

// Plate lames, back to front: each [x, y, half-width, half-height, tilt].
// The front edge of each plate is a glowing seam.
function lames(c, segs, P, O, col, p, spike) {
  const plate = s => {
    c.beginPath();
    c.moveTo(-s[2], -s[3] * 0.85);
    c.quadraticCurveTo(0, -s[3] * 1.2, s[2], -s[3]);
    c.quadraticCurveTo(s[2] * 1.5, 0, s[2], s[3] * 0.8);
    c.quadraticCurveTo(0, s[3] * 1.05, -s[2], s[3] * 0.7);
    c.closePath();
  };
  segs.forEach((s, i) => {
    c.save();
    c.translate(s[0], s[1]);
    c.rotate(s[4] || 0);
    if (spike) {
      c.beginPath();
      c.moveTo(-s[2] * 0.6, -s[3] * 0.95);
      c.lineTo(-s[2] * 0.9, -s[3] - spike);
      c.lineTo(s[2] * 0.6, -s[3] * 1.05);
      c.closePath();
      paint(c, brass(c, 0, -s[3] - spike, 0, -s[3]), '#5c3a0c', 0.4);
    }
    plate(s);
    paint(
      c,
      metal(c, 0, -s[3], 0, s[3], P[0], i % 2 ? P[1] : P[3], P[3]),
      O,
      1.1,
    );
    blob(
      c,
      -s[2] * 0.15,
      -s[3] * 0.55,
      s[2] * 0.6,
      s[3] * 0.2,
      'rgba(255,255,255,0.35)',
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(s[2] * 0.9, -s[3] * 0.85);
        c.quadraticCurveTo(s[2] * 1.35, 0, s[2] * 0.9, s[3] * 0.7);
      },
      col,
      p,
      0.75,
    );
    c.restore();
  });
}

const P_SHELL = ['#ff9f80', '#d24a30', '#5e150b', '#8a2414'];
const P_TEAL = ['#9ff3dc', '#2fa58a', '#0d3a31', '#176a57'];
const P_BLUE = ['#c4e2ff', '#3f7fd6', '#0f2450', '#1d3f80'];
const TRIM = ['#fff1b8', '#eab43e', '#7a5212'];

const FORM = {
  // ---------- Slack Water: the egg ----------
  rivetroe(c, tm, r, mood) {
    const p = 0.5 + 0.5 * Math.sin(tm * 2.2 + r * 5);
    const rock = Math.sin(tm * 1.3 + r * 9) * 0.07;
    c.lineJoin = 'round';
    blob(c, 0, 0.5, 14, 2.6, 'rgba(10,25,35,0.25)');
    c.save();
    c.translate(0, -1);
    c.rotate(rock);
    glow(c, 0, -14, 20, CY, 0.1 + 0.14 * p);
    c.beginPath();
    c.moveTo(-3, -27.5);
    c.quadraticCurveTo(0, -37, 6.5, -35.5);
    c.quadraticCurveTo(3, -31, 3.5, -27.6);
    c.closePath();
    paint(c, brass(c, -3, -36, 5, -28), '#5c3a0c', 1);
    const egg = () => {
      c.beginPath();
      c.moveTo(0, -29);
      c.bezierCurveTo(9, -29, 13, -15, 12, -9);
      c.bezierCurveTo(11, -2, 6, 0, 0, 0);
      c.bezierCurveTo(-6, 0, -11, -2, -12, -9);
      c.bezierCurveTo(-13, -15, -9, -29, 0, -29);
      c.closePath();
    };
    egg();
    paint(
      c,
      metal(c, -12, -29, 12, 0, '#f2f8fc', '#a9bfd0', '#4f6982'),
      '#1f2e3c',
      1.5,
    );
    c.save();
    egg();
    c.clip();
    c.beginPath();
    c.rect(-14, -18, 28, 7);
    c.fillStyle = metal(c, 0, -18, 0, -11, '#8ea6ba', '#5b7488', '#384e62');
    c.fill();
    c.strokeStyle = '#1f2e3c';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-14, -18);
    c.lineTo(14, -18);
    c.moveTo(-14, -11);
    c.lineTo(14, -11);
    c.stroke();
    c.strokeStyle = 'rgba(31,46,60,0.55)';
    c.beginPath();
    c.moveTo(-12, -5);
    c.quadraticCurveTo(0, -1.8, 12, -5);
    c.moveTo(0, -18);
    c.lineTo(0, -28);
    c.stroke();
    c.restore();
    c.beginPath();
    c.moveTo(-7.5, -14.5);
    c.quadraticCurveTo(0, -17, 7.5, -14.5);
    c.quadraticCurveTo(0, -12.4, -7.5, -14.5);
    c.closePath();
    c.fillStyle = '#081219';
    c.fill();
    const look = Math.sin(tm * 0.7 + r * 11) * 1.8;
    for (const x of [-2.6, 2.6]) {
      glow(c, x + look, -14.6, 3.6, CY, 0.8);
      if (!shut(tm, r)) {
        blob(c, x + look, -14.6, 1.25, 1.25, '#effeff');
      }
    }
    rivet(c, -10, -14.5, 0.9);
    rivet(c, 10, -14.5, 0.9);
    rivet(c, -5, -7, 0.7);
    rivet(c, 5, -7, 0.7);
    blob(c, -5.5, -23, 2.2, 3.6, 'rgba(255,255,255,0.55)');
    c.restore();
    blob(c, -9.5, -0.6, 3.8, 2.1, '#a39a88', '#5e574a', 0.9);
    blob(c, 10, -0.4, 4.2, 2.3, '#b3aa96', '#5e574a', 0.9);
    blob(c, 5, 0, 2.4, 1.4, '#8f8878', '#5e574a', 0.8);
  },

  // ---------- Ripple: the hatchling ----------
  scutlet(c, tm, r, mood) {
    const bob = Math.sin(tm * 2.2 + r * 9) * 1.2;
    c.save();
    c.translate(0, bob);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-9, 1.5);
      c.rotate(-0.55 + i * 0.55 + Math.sin(tm * 3 + r * 9) * 0.1);
      blob(c, -4, 0, 4.3, 1.9, i === 1 ? '#e2eef5' : '#a9c2d4', '#2e4a5c', 0.9);
      c.restore();
    }
    c.strokeStyle = '#2e4a5c';
    c.lineWidth = 1.5;
    for (let j = 0; j < 3; j++) {
      const x = -4 + j * 3.5;
      const w = Math.sin(tm * 9 + j * 1.7 + r * 9) * 1.4;
      c.beginPath();
      c.moveTo(x, 7);
      c.lineTo(x + w, 10.5);
      c.stroke();
    }
    blob(
      c,
      0,
      1,
      10.5,
      8,
      grad(c, 0, -6, 0, 9, '#d6f1fa', '#86bdd4'),
      '#2e4a5c',
      1.3,
    );
    blob(c, 1, 6.2, 6, 1.8, 'rgba(255,255,255,0.4)');
    for (const s of [0, 1]) {
      const y = 4.5 + s * 2.8;
      c.strokeStyle = '#2e4a5c';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(7, y - 1);
      c.lineTo(11, y);
      c.stroke();
      c.save();
      c.translate(12.6, y);
      c.rotate(Math.sin(tm * 3 + s * 2 + r * 9) * 0.3);
      blob(c, 0, 0, 2.5, 1.8, s ? '#a9c2d4' : '#c4d6e2', '#2e4a5c', 0.9);
      c.restore();
    }
    c.beginPath();
    c.moveTo(-11, 1.5);
    c.bezierCurveTo(-12, -11.5, 7, -14.5, 11.5, -2.8);
    c.lineTo(14.8, -0.6);
    c.lineTo(9.5, -0.2);
    c.quadraticCurveTo(0, -2.4, -11, 1.5);
    c.closePath();
    paint(c, steel(c, -8, -11, 6, 0), '#24323f', 1.3);
    c.beginPath();
    c.moveTo(-7, -7.6);
    c.quadraticCurveTo(0, -14.5, 7.2, -8.6);
    c.lineTo(5.6, -7.2);
    c.quadraticCurveTo(0, -11, -6, -6.2);
    c.closePath();
    paint(c, brass(c, 0, -13, 0, -6), '#7a5414', 0.8);
    rivet(c, -7.5, -1.6, 0.8);
    rivet(c, -3, -2.4, 0.8);
    rivet(c, 1.5, -2.7, 0.8);
    blob(c, -4.5, -8, 2.8, 1.3, 'rgba(255,255,255,0.65)');
    eye(c, 7.4, 2.6, 3.1, tm, r, mood, '#cfeaf5');
    eye(c, 1.6, 2.9, 2.8, tm, r, mood, '#cfeaf5');
    smile(c, 6, 6.8, 1.5, mood);
    blush(c, 10.6, 5.8, 1.3);
    c.restore();
  },

  // ---------- Swell: the squires ----------
  pincerpage(c, tm, r, mood) {
    const P = P_SHELL;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const w = Math.sin(tm * 6 + j * 2 + r * 9 + s) * 1.2;
        limb(
          c,
          () => {
            c.beginPath();
            c.moveTo(s * 8, -5 + j * 1.5);
            c.quadraticCurveTo(
              s * (13 + j),
              -10 + j * 2,
              s * (15 + j * 1.6),
              w,
            );
          },
          P[2],
          P[1],
          2,
        );
      }
    }
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-8, -10);
        c.lineTo(-13, -15);
      },
      P[2],
      P[1],
      1.6,
    );
    c.save();
    c.translate(-15, -17.5);
    c.rotate(Math.PI + 0.6);
    c.scale(0.55, -0.55);
    pincer(c, P, TRIM, 0.3 + Math.sin(tm * 3 + r * 9) * 0.3, false);
    c.restore();
    const snap = Math.max(0, Math.sin(tm * 0.8 + r * 30) - 0.85) / 0.15;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(8, -10);
        c.lineTo(13, -16);
      },
      P[2],
      P[1],
      2.2,
    );
    c.save();
    c.translate(17.5, -20);
    c.rotate(-0.55);
    pincer(c, P, TRIM, snap, false);
    c.restore();
    blob(
      c,
      0,
      -9,
      12,
      7.8,
      metal(c, 0, -17, 0, -1, P[0], P[1], P[3]),
      P[2],
      1.4,
    );
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.1;
    c.beginPath();
    c.ellipse(0, -9, 10, 5.8, 0, 0.12 * Math.PI, 0.88 * Math.PI);
    c.stroke();
    c.beginPath();
    c.moveTo(-11.5, -11);
    c.quadraticCurveTo(0, -19.8, 11.5, -11);
    c.quadraticCurveTo(0, -15.5, -11.5, -11);
    c.closePath();
    paint(c, steel(c, 0, -16, 0, -11), '#24323f', 1);
    rivet(c, -7, -13.1, 0.7);
    rivet(c, 0, -14.6, 0.7);
    rivet(c, 7, -13.1, 0.7);
    blob(c, -4.5, -7, 3.4, 1.4, 'rgba(255,255,255,0.3)');
    c.strokeStyle = P[2];
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-3.6, -15.5);
    c.lineTo(-4, -18.5);
    c.moveTo(3.6, -15.5);
    c.lineTo(4, -18.5);
    c.stroke();
    eye(c, -4.2, -20.5, 3.2, tm, r, mood, P[0]);
    eye(c, 4.2, -20.5, 3.2, tm, r, mood, P[0]);
    // a squire's kettle helm pulled down over its eyes, and a plume: no crab of the pool wears one
    c.save();
    c.translate(0, -32.4);
    c.rotate(-0.3 + Math.sin(tm * 2.6 + r * 9) * 0.12);
    c.beginPath();
    c.moveTo(0.6, 0.4);
    c.quadraticCurveTo(-1, -8.5, -11, -9);
    c.quadraticCurveTo(-5, -4.6, -3, 1);
    c.closePath();
    paint(c, grad(c, 0, -8, -10, 0, '#c8f8ff', '#2f9fd0'), '#123c5c', 1);
    c.restore();
    c.beginPath();
    c.moveTo(-7, -25);
    c.quadraticCurveTo(-7, -33.4, 0, -33.4);
    c.quadraticCurveTo(7, -33.4, 7, -25);
    c.closePath();
    paint(c, steel(c, 0, -33, 0, -25), '#24323f', 1.1);
    c.beginPath();
    c.ellipse(0, -24.6, 10, 2.2, 0, 0, TAU);
    paint(c, steel(c, 0, -26.8, 0, -22.4), '#24323f', 1.1);
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-6.6, -27.4);
    c.quadraticCurveTo(0, -28.8, 6.6, -27.4);
    c.stroke();
    rivet(c, -3.6, -30.2, 0.6);
    rivet(c, 3.6, -30.2, 0.6);
    blob(c, -2.8, -31, 1.9, 0.8, 'rgba(255,255,255,0.65)');
    smile(c, 0, -7.4, 2.4, mood);
    blush(c, -6.8, -6, 1.6);
    blush(c, 6.8, -6, 1.6);
  },

  // The fish road is told by its outline: round, then tall, then long. This first one is round.
  finling(c, tm, r, mood) {
    const B = P_BLUE;
    const O = B[2];
    const wag = Math.sin(tm * 8 + r * 9) * 2;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-10, -1);
    c.quadraticCurveTo(-13, -4 + wag, -17, -7.5 + wag);
    c.quadraticCurveTo(-14.5, wag, -17, 7.5 + wag);
    c.quadraticCurveTo(-13, 4 + wag, -10, 1);
    c.closePath();
    paint(c, metal(c, -17, -8, -10, 8, '#e0f0ff', B[1], B[3]), O, 1.2);
    c.beginPath();
    c.moveTo(-3, 8.5);
    c.quadraticCurveTo(-1, 13, 4, 12.5);
    c.quadraticCurveTo(3, 10, 4, 8);
    c.closePath();
    paint(c, metal(c, -3, 8, 4, 13, '#eef7ff', B[1], B[3]), O, 1);
    const body = () => {
      c.beginPath();
      c.moveTo(13.5, 0.5);
      c.bezierCurveTo(13, -12, -6, -12.5, -11, -1.5);
      c.lineTo(-11, 1.5);
      c.bezierCurveTo(-6, 12, 13, 11.5, 13.5, 0.5);
      c.closePath();
    };
    body();
    c.fillStyle = metal(c, 0, -10, 0, 10, B[0], B[1], B[3]);
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(16, 2.5);
    c.bezierCurveTo(6, 4, -6, 4, -14, 1.5);
    c.lineTo(-14, 12);
    c.lineTo(16, 12);
    c.closePath();
    c.fillStyle = 'rgba(235,245,255,0.85)';
    c.fill();
    c.beginPath();
    c.moveTo(4, -12);
    c.quadraticCurveTo(1.5, 0, 4, 12);
    c.lineTo(16, 12);
    c.lineTo(16, -12);
    c.closePath();
    c.fillStyle = steel(c, 4, -9, 14, 7);
    c.fill();
    c.strokeStyle = '#24323f';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(4, -12);
    c.quadraticCurveTo(1.5, 0, 4, 12);
    c.stroke();
    c.strokeStyle = 'rgba(15,36,80,0.5)';
    c.lineWidth = 1;
    for (const x of [-7, -3]) {
      c.beginPath();
      c.moveTo(x, -8.5);
      c.quadraticCurveTo(x + 2.2, -2, x + 0.4, 3);
      c.stroke();
    }
    c.restore();
    body();
    c.strokeStyle = O;
    c.lineWidth = 1.6;
    c.stroke();
    rivet(c, 4.4, -6, 0.8);
    rivet(c, 4.4, 5.6, 0.8);
    c.save();
    c.translate(6.5, -8.6);
    c.rotate(Math.sin(tm * 4 + r * 9) * 0.15);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(-2, -8, -11, -8.5);
    c.quadraticCurveTo(-5, -4, -3.5, 0.8);
    c.closePath();
    paint(c, grad(c, 0, -8, -10, 0, '#ffd36a', '#e8562f'), '#7a2a10', 1);
    c.restore();
    blob(c, -1, -7, 4.4, 1.2, 'rgba(255,255,255,0.45)');
    c.save();
    c.translate(-1, 3);
    c.rotate(0.5 + Math.sin(tm * 5 + r * 9) * 0.2);
    blob(c, -2.5, 0, 3.6, 1.8, B[0], O, 0.9);
    c.restore();
    eye(c, 8.8, -1.6, 3.6, tm, r, mood, '#e6eef4');
    smile(c, 11.4, 3.6, 1.5, mood);
    blush(c, 8.2, 4.2, 1.4);
  },

  // ---------- Crest: the knights ----------
  bulwark(c, tm, r, mood) {
    const P = P_SHELL;
    const p = 0.5 + 0.5 * Math.sin(tm * 2 + r * 5);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const w = Math.sin(tm * 5 + j * 2 + r * 9 + s) * 1;
        const kx = s * (16 + j * 1.5);
        const ky = -11 + j * 2.2;
        limb(
          c,
          () => {
            c.beginPath();
            c.moveTo(s * 10, -6 + j * 1.8);
            c.lineTo(kx, ky);
            c.lineTo(s * (18 + j * 1.8) + w, 0);
          },
          P[2],
          P[1],
          1.9,
        );
        blob(c, kx, ky, 1.6, 1.6, '#c3d2dc', '#24323f', 0.5);
      }
    }
    const sway = Math.sin(tm * 1.6 + r * 9) * 0.6;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-10, -11);
        c.lineTo(-16, -15);
      },
      P[2],
      P[1],
      2.4,
    );
    c.save();
    c.translate(-19.5, -16 + sway);
    const shield = () => {
      c.beginPath();
      c.moveTo(-8, -10);
      c.quadraticCurveTo(0, -12, 8, -10);
      c.quadraticCurveTo(8.5, 3, 0, 10.5);
      c.quadraticCurveTo(-8.5, 3, -8, -10);
      c.closePath();
    };
    shield();
    paint(c, metal(c, -8, -10, 8, 10, P[0], P[1], P[3]), P[2], 1.5);
    c.save();
    c.scale(0.8, 0.8);
    shield();
    c.restore();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.3;
    c.stroke();
    c.beginPath();
    c.moveTo(-5, -2.5);
    c.lineTo(0, 2);
    c.lineTo(5, -2.5);
    c.lineTo(5, 1);
    c.lineTo(0, 5.8);
    c.lineTo(-5, 1);
    c.closePath();
    paint(c, brass(c, 0, -3, 0, 6), TRIM[2], 0.5);
    glow(c, 0, -6, 4.5, GOLD, 0.35 + 0.4 * p);
    blob(c, 0, -6, 1.6, 1.6, '#fff6c8', TRIM[2], 0.5);
    blob(c, -4, -6.5, 1.6, 3, 'rgba(255,255,255,0.28)');
    c.restore();
    const snap = Math.max(0, Math.sin(tm * 0.8 + r * 30) - 0.85) / 0.15;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(10, -11);
        c.lineTo(15.5, -17);
      },
      P[2],
      P[1],
      2.6,
    );
    c.save();
    c.translate(19.5, -22);
    c.rotate(-0.6);
    c.scale(1.12, 1.12);
    pincer(c, P, TRIM, snap, false);
    c.restore();
    blob(
      c,
      0,
      -10,
      14,
      8.6,
      metal(c, 0, -19, 0, -1, P[0], P[1], P[3]),
      P[2],
      1.5,
    );
    c.strokeStyle = 'rgba(94,21,11,0.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(0, -10, 10.5, 5.6, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(0, -10, 12.4, 7, 0, 0.1 * Math.PI, 0.9 * Math.PI);
    c.stroke();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 11, -12.5, 5.4, 3.8, s * 0.45, Math.PI, TAU);
      c.closePath();
      paint(c, steel(c, s * 11, -16, s * 11, -12), '#24323f', 1);
      rivet(c, s * 11.5, -14, 0.6);
    }
    c.beginPath();
    c.moveTo(-12.5, -12.5);
    c.quadraticCurveTo(0, -22, 12.5, -12.5);
    c.quadraticCurveTo(0, -17, -12.5, -12.5);
    c.closePath();
    paint(c, steel(c, 0, -18, 0, -13), '#24323f', 1.1);
    rivet(c, -6.5, -14.8, 0.7);
    rivet(c, 6.5, -14.8, 0.7);
    blob(c, -5, -7, 3.6, 1.4, 'rgba(255,255,255,0.3)');
    // a knight now: its eyes shut away in a great helm, a red crest along the top
    const toss = Math.sin(tm * 2.2 + r * 9) * 0.8;
    c.beginPath();
    c.moveTo(7.5, -32.5);
    c.bezierCurveTo(4, -40 + toss, -10, -40 + toss, -14, -29 + toss);
    c.quadraticCurveTo(-9, -33, -6.5, -31);
    c.closePath();
    paint(c, grad(c, 0, -39, 0, -30, '#ff8a6a', '#b0261a'), '#4a0e08', 1.1);
    const helm = () => {
      c.beginPath();
      c.moveTo(-8, -16.5);
      c.lineTo(-8.4, -28.5);
      c.quadraticCurveTo(-8, -34, 0, -34.4);
      c.quadraticCurveTo(8, -34, 8.4, -28.5);
      c.lineTo(8, -16.5);
      c.quadraticCurveTo(0, -14.6, -8, -16.5);
      c.closePath();
    };
    helm();
    paint(c, steel(c, -8, -32, 8, -16), '#1f2a35', 1.3);
    c.beginPath();
    c.moveTo(-8.2, -25.6);
    c.lineTo(8.2, -25.6);
    c.lineTo(8.2, -22.4);
    c.lineTo(-8.2, -22.4);
    c.closePath();
    c.fillStyle = '#0d151d';
    c.fill();
    visorEye(c, -3.6, -24, 2.6, 1.3, CY, tm, r, 0.12);
    visorEye(c, 3.6, -24, 2.6, 1.3, CY, tm, r, -0.12);
    c.beginPath();
    c.moveTo(-1.1, -33.6);
    c.lineTo(1.1, -33.6);
    c.lineTo(1.1, -16);
    c.lineTo(-1.1, -16);
    c.closePath();
    paint(c, brass(c, -1, -33, 1, -16), TRIM[2], 0.6);
    for (const y of [-19, -29.5]) {
      rivet(c, -5.2, y, 0.7);
      rivet(c, 5.2, y, 0.7);
    }
    blob(c, -4.6, -30.6, 1.6, 2.6, 'rgba(255,255,255,0.45)');
    smile(c, 0, -7.6, 2, mood);
  },

  // A deep-shelled prawn with its claw grown into a lance. Drawn stout so it reads in the pool.
  lanceprawn(c, tm, r, mood) {
    const P = P_TEAL;
    const O = P[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 2.6 + r * 5);
    const curl = Math.sin(tm * 1.4 + r * 9) * 1.2;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (const s of [0, 1]) {
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(14, -12);
          c.quadraticCurveTo(
            6 - s * 6,
            -28 - s * 2,
            -12 - s * 5 + Math.sin(tm * 2 + s) * 2,
            -22 - s * 3 + Math.sin(tm * 1.7 + s) * 1.5,
          );
        },
        s ? '#2f8a78' : O,
        s ? '#effcff' : '#9de8d8',
        1.5,
      );
    }
    for (let j = 0; j < 4; j++) {
      const x = -19 + j * 5;
      const w = Math.sin(tm * 9 + j * 1.6 + r * 9) * 1.4;
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x, 4);
          c.lineTo(x - 1 + w, 9.5);
        },
        O,
        P[1],
        2.6,
      );
    }
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-26, 1 + curl);
      c.rotate(-0.6 + i * 0.6 + Math.sin(tm * 1.5 + r * 9) * 0.08);
      c.beginPath();
      c.moveTo(0, -3.6);
      c.quadraticCurveTo(-7, -5, -11, 0);
      c.quadraticCurveTo(-7, 5, 0, 3.6);
      c.closePath();
      paint(
        c,
        metal(c, 0, -4, 0, 4, i === 1 ? '#ffffff' : P[0], P[1], P[3]),
        O,
        1.1,
      );
      c.restore();
    }
    lames(
      c,
      [
        [-22, 0.6 + curl, 3.4, 5, 0.12],
        [-16.6, -0.2 + curl * 0.66, 3.9, 6.2, 0.06],
        [-10.8, -0.8 + curl * 0.33, 4.2, 7.2, 0],
        [-4.6, -1.4, 4.4, 8.2, 0],
      ],
      P,
      O,
      CY,
      p,
    );
    for (let j = 0; j < 3; j++) {
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(3 + j * 4, 6);
          c.lineTo(2 + j * 4 + Math.sin(tm * 5 + j) * 0.8, 11.5);
        },
        O,
        P[1],
        2.6,
      );
    }
    const cara = () => {
      c.beginPath();
      c.moveTo(-2, -9);
      c.quadraticCurveTo(7, -16.5, 15.5, -10);
      c.lineTo(26, -11.5);
      c.lineTo(17, -6);
      c.quadraticCurveTo(17, 8, 6, 8.5);
      c.quadraticCurveTo(-3, 8.5, -2, -9);
      c.closePath();
    };
    cara();
    paint(c, metal(c, 0, -15, 0, 8, P[0], P[1], P[3]), O, 1.6);
    c.save();
    cara();
    c.clip();
    c.beginPath();
    c.moveTo(1.5, -16);
    c.quadraticCurveTo(5.5, -3, 3, 9);
    c.lineTo(8, 9);
    c.quadraticCurveTo(10.5, -3, 7, -16);
    c.closePath();
    paint(c, steel(c, 1.5, -12, 8, 8), '#24323f', 1);
    c.restore();
    rivet(c, 5.2, -7.2, 0.8);
    rivet(c, 5.8, 2.4, 0.8);
    blob(c, 12, -9.6, 3.4, 1.2, 'rgba(255,255,255,0.45)');
    const thrust = (Math.max(0, Math.sin(tm * 0.8 + r * 30) - 0.85) / 0.15) * 3;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(8, 2);
        c.lineTo(12 + thrust, 5);
      },
      O,
      P[1],
      3.2,
    );
    c.save();
    c.translate(12 + thrust, 5);
    c.rotate(-0.05);
    c.beginPath();
    c.moveTo(0, -3.4);
    c.lineTo(19, -2.4);
    c.lineTo(28, 0);
    c.lineTo(19, 2.4);
    c.lineTo(0, 3.4);
    c.closePath();
    paint(
      c,
      metal(c, 0, -3.4, 0, 3.4, '#ffffff', '#a9bccb', '#4a6075'),
      '#1f2e3c',
      1.1,
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(4, 0);
        c.lineTo(24, 0);
      },
      CY,
      p,
      0.9,
    );
    glow(c, 28, 0, 3.5, CY, 0.3 + 0.4 * p);
    blob(c, 1, 0, 2.8, 5.8, brass(c, 0, -6, 0, 6), '#5c3a0c', 1);
    c.restore();
    c.strokeStyle = O;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(13, -11.5);
    c.lineTo(14, -14);
    c.stroke();
    sternEye(c, 14.4, -16.4, 3.8, tm, r, mood, P[0], 0.35);
  },

  bladefin(c, tm, r, mood) {
    const B = P_BLUE;
    const O = B[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 2.4 + r * 5);
    const wag = Math.sin(tm * 6 + r * 9) * 2.2;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-13, -1);
    c.quadraticCurveTo(-17, -5 + wag, -24, -12 + wag);
    c.quadraticCurveTo(-20, -3 + wag, -19.5, wag * 0.8);
    c.quadraticCurveTo(-20, 3 + wag, -24, 12 + wag);
    c.quadraticCurveTo(-17, 5 + wag, -13, 1);
    c.closePath();
    paint(c, metal(c, -24, -12, -13, 12, '#e8f4ff', B[1], B[3]), O, 1.3);
    // three blades on the back, a fourth below
    const blades = [
      [-8, -9, 9, -1.5],
      [-2, -12, 13, -1],
      [4.5, -11.5, 10, -0.6],
    ];
    blades.forEach((s, i) => {
      const flex = Math.sin(tm * 3 + i * 0.8 + r * 9) * 0.7;
      const tx = s[0] - 5 + flex;
      const ty = s[1] - s[2];
      c.beginPath();
      c.moveTo(s[0] - 3.4, s[1] + 2.4);
      c.lineTo(tx, ty);
      c.lineTo(s[0] + 4, s[1] + 1.2 + s[3]);
      c.closePath();
      paint(
        c,
        metal(c, tx, ty, s[0] + 4, s[1], '#ffffff', '#a9bdd0', '#46607a'),
        '#1f2e3c',
        1,
      );
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(s[0] + 3, s[1] + 0.6);
          c.lineTo(tx + 0.8, ty + 1.2);
        },
        CY,
        p,
        0.6,
      );
    });
    c.beginPath();
    c.moveTo(-5, 9);
    c.lineTo(-10, 17.5);
    c.lineTo(2, 11);
    c.closePath();
    paint(
      c,
      metal(c, -10, 9, 2, 17, '#ffffff', '#a9bdd0', '#46607a'),
      '#1f2e3c',
      1,
    );
    const body = () => {
      c.beginPath();
      c.moveTo(19, 1);
      c.quadraticCurveTo(10, -9, 0, -13.5);
      c.quadraticCurveTo(-8, -9, -14, -1.5);
      c.lineTo(-14, 1.5);
      c.quadraticCurveTo(-8, 8.5, 0, 12.5);
      c.quadraticCurveTo(10, 9.5, 19, 1);
      c.closePath();
    };
    body();
    c.fillStyle = metal(c, 0, -13, 0, 12, B[0], B[1], B[3]);
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(22, 2.5);
    c.bezierCurveTo(8, 4, -8, 3.5, -18, 1.5);
    c.lineTo(-18, 14);
    c.lineTo(22, 14);
    c.closePath();
    c.fillStyle = 'rgba(225,238,250,0.8)';
    c.fill();
    c.strokeStyle = 'rgba(15,36,80,0.55)';
    c.lineWidth = 1.1;
    for (const x of [-8, -3, 2]) {
      c.beginPath();
      c.moveTo(x, -12);
      c.quadraticCurveTo(x + 3.2, 0, x, 12);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(7, -14);
    c.quadraticCurveTo(4.5, 0, 7.5, 14);
    c.lineTo(23, 14);
    c.lineTo(23, -14);
    c.closePath();
    c.fillStyle = steel(c, 6, -9, 18, 8);
    c.fill();
    c.strokeStyle = '#24323f';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(7, -14);
    c.quadraticCurveTo(4.5, 0, 7.5, 14);
    c.stroke();
    c.beginPath();
    c.moveTo(8, -3.6);
    c.quadraticCurveTo(13, -6.6, 18, -2.2);
    c.quadraticCurveTo(13, -0.8, 8, -1.4);
    c.closePath();
    c.fillStyle = '#0a1624';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = O;
    c.lineWidth = 1.7;
    c.stroke();
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(-12, 0.6);
        c.quadraticCurveTo(-3, -1.6, 5.5, 0.2);
      },
      CY,
      p,
    );
    rivet(c, 8.6, -7, 0.8);
    rivet(c, 9, 6.6, 0.8);
    blob(c, -1.5, -8.5, 4.5, 1.3, 'rgba(255,255,255,0.4)');
    visorEye(c, 13, -2.9, 3.6, 1.3, CY, tm, r, -0.12);
    c.strokeStyle = '#24323f';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(18.4, 2.2);
    c.lineTo(13, 3.4);
    c.stroke();
    c.save();
    c.translate(3, 4);
    c.rotate(0.45 + Math.sin(tm * 3.5 + r * 9) * 0.15);
    c.beginPath();
    c.moveTo(1, -1.4);
    c.quadraticCurveTo(-5, 2, -12, 6.5);
    c.quadraticCurveTo(-5, 5, 0.5, 2.4);
    c.closePath();
    paint(
      c,
      metal(c, 0, -1, -12, 6, '#ffffff', '#a9bdd0', '#46607a'),
      '#1f2e3c',
      0.9,
    );
    c.restore();
  },

  // ---------- Breaker ----------
  castellan(c, tm, r, mood) {
    const P = P_SHELL;
    const p = 0.5 + 0.5 * Math.sin(tm * 1.8 + r * 5);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    crenel(c, -11, 11, -14, -29, 4);
    paint(
      c,
      metal(c, -11, 0, 11, 0, '#d9e1e6', '#97a7b2', '#56656f'),
      '#26313a',
      1.2,
    );
    c.strokeStyle = 'rgba(38,49,58,0.4)';
    c.lineWidth = 0.7;
    for (const y of [-25, -21, -17]) {
      c.beginPath();
      c.moveTo(-11, y);
      c.lineTo(11, y);
      c.stroke();
    }
    for (const x of [-5.5, 5.5]) {
      c.beginPath();
      c.moveTo(x - 1, -18);
      c.lineTo(x - 1, -21.5);
      c.quadraticCurveTo(x, -23, x + 1, -21.5);
      c.lineTo(x + 1, -18);
      c.closePath();
      c.fillStyle = lamp(GOLD);
      c.fill();
      glow(c, x, -20, 3.5, GOLD, 0.4 + 0.4 * p);
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const w = Math.sin(tm * 4 + j * 2 + r * 9 + s) * 0.9;
        const kx = s * (18 + j * 1.6);
        const ky = -12 + j * 2.4;
        limb(
          c,
          () => {
            c.beginPath();
            c.moveTo(s * 11, -6 + j * 1.8);
            c.lineTo(kx, ky);
            c.lineTo(s * (20.5 + j * 2) + w, 0);
          },
          P[2],
          P[1],
          2.2,
        );
        c.beginPath();
        c.moveTo(kx - 1.6, ky + 0.5);
        c.lineTo(kx + s * 0.8, ky - 3.2);
        c.lineTo(kx + 1.6, ky + 0.5);
        c.closePath();
        paint(c, steel(c, kx, ky - 3, kx, ky), '#24323f', 0.4);
      }
    }
    const sway = Math.sin(tm * 1.4 + r * 9) * 0.6;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-11, -12);
        c.lineTo(-18, -16);
      },
      P[2],
      P[1],
      2.8,
    );
    c.save();
    c.translate(-23, -17 + sway);
    const tower = () => {
      c.beginPath();
      c.moveTo(-8, -12);
      c.quadraticCurveTo(0, -15.5, 8, -12);
      c.lineTo(8, 7);
      c.quadraticCurveTo(0, 14, -8, 7);
      c.closePath();
    };
    tower();
    paint(c, metal(c, -8, -12, 8, 12, P[0], P[1], P[3]), P[2], 1.6);
    c.save();
    c.scale(0.8, 0.82);
    tower();
    c.restore();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.3;
    c.stroke();
    c.beginPath();
    c.rect(-1.3, -11, 2.6, 20);
    c.fillStyle = steel(c, -1.3, 0, 1.3, 0);
    c.fill();
    c.beginPath();
    c.rect(-7, -3.3, 14, 2.6);
    c.fill();
    glow(c, 0, -2, 6, GOLD, 0.3 + 0.4 * p);
    blob(c, 0, -2, 2.6, 2.6, brass(c, -2, -4, 2, 0), TRIM[2], 0.6);
    blob(c, -0.6, -2.7, 0.9, 0.9, '#fff');
    for (const q of [
      [-5.5, -8],
      [5.5, -8],
      [-5.5, 5],
      [5.5, 5],
    ]) {
      rivet(c, q[0], q[1], 0.7);
    }
    blob(c, -4, -7, 1.6, 3.4, 'rgba(255,255,255,0.25)');
    c.restore();
    const snap = Math.max(0, Math.sin(tm * 0.8 + r * 30) - 0.85) / 0.15;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(11, -12);
        c.lineTo(17.5, -19);
      },
      P[2],
      P[1],
      3,
    );
    c.save();
    c.translate(22, -25);
    c.rotate(-0.65);
    c.scale(1.35, 1.35);
    pincer(c, P, TRIM, snap, true);
    c.restore();
    blob(
      c,
      0,
      -10.5,
      16,
      9.6,
      metal(c, 0, -20, 0, -1, P[0], P[1], P[3]),
      P[2],
      1.6,
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(-9, -12);
        c.lineTo(0, -5);
        c.lineTo(9, -12);
      },
      GOLD,
      p,
    );
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(0, -10.5, 14.2, 7.9, 0, 0.1 * Math.PI, 0.9 * Math.PI);
    c.stroke();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 12.5, -13.5, 6.2, 4.4, s * 0.45, Math.PI, TAU);
      c.closePath();
      paint(c, steel(c, s * 12, -18, s * 12, -13), '#24323f', 1);
      c.beginPath();
      c.ellipse(s * 12.5, -13.5, 4.2, 2.6, s * 0.45, Math.PI, TAU);
      c.strokeStyle = 'rgba(36,50,63,0.6)';
      c.lineWidth = 0.7;
      c.stroke();
    }
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 6, -19);
      c.quadraticCurveTo(s * 14, -22, s * 14.5, -32);
      c.quadraticCurveTo(s * 11, -24, s * 3, -21.5);
      c.closePath();
      paint(
        c,
        metal(c, s * 3, -20, s * 14, -32, '#fff9e6', '#e8d6a8', '#8a7346'),
        '#4a3a1c',
        0.9,
      );
    }
    c.beginPath();
    c.moveTo(-9, -15);
    c.quadraticCurveTo(-8, -24.5, 0, -25);
    c.quadraticCurveTo(8, -24.5, 9, -15);
    c.quadraticCurveTo(0, -17.5, -9, -15);
    c.closePath();
    paint(c, steel(c, -6, -25, 6, -15), '#1f2a35', 1.2);
    c.beginPath();
    c.moveTo(-7.4, -18.6);
    c.quadraticCurveTo(0, -21.6, 7.4, -18.6);
    c.quadraticCurveTo(0, -17.6, -7.4, -18.6);
    c.closePath();
    c.fillStyle = '#120a06';
    c.fill();
    visorEye(c, -3.6, -19.3, 2.4, 0.9, GOLD, tm, r, 0.2);
    visorEye(c, 3.6, -19.3, 2.4, 0.9, GOLD, tm, r, -0.2);
    c.strokeStyle = 'rgba(31,42,53,0.7)';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(0, -24.6);
    c.lineTo(0, -20.6);
    c.stroke();
    blob(c, -3.5, -22.8, 2.6, 0.9, 'rgba(255,255,255,0.6)');
    blob(c, -6, -6.5, 4, 1.4, 'rgba(255,255,255,0.28)');
  },

  // A mantis knight on a wide stance, its lance grown an axe head and a spike.
  halberd(c, tm, r, mood) {
    const P = P_TEAL;
    const O = P[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 2.8 + r * 5);
    const sway = Math.sin(tm * 1.2 + r * 9);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let j = 0; j < 4; j++) {
      const x = -13 + j * 5;
      const w = Math.sin(tm * 7 + j * 1.6 + r * 9) * 0.8;
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x, -9);
          c.lineTo(x - 3 + j * 1.6, -5);
          c.lineTo(x - 5 + j * 3 + w, 0);
        },
        O,
        P[1],
        2.4,
      );
    }
    const cols = [
      ['#fff1b8', '#e8b33e', '#8a5a14'],
      ['#c9b6ff', '#8a6ae0', '#3c2a7a'],
      ['#fff1b8', '#e8b33e', '#8a5a14'],
    ];
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-25, -10.5);
      c.rotate(-0.6 + i * 0.6 + Math.sin(tm * 1.5 + r * 9) * 0.08);
      c.beginPath();
      c.moveTo(0, -3.2);
      c.quadraticCurveTo(-8, -4.6, -12.5, 0);
      c.quadraticCurveTo(-8, 4.6, 0, 3.2);
      c.closePath();
      paint(
        c,
        metal(c, 0, -4, 0, 4, cols[i][0], cols[i][1], cols[i][2]),
        '#2a1e10',
        1,
      );
      blob(c, -7, 0, 1.2, 1.2, `rgba(${CY},${0.4 + 0.5 * lit})`);
      c.restore();
    }
    lames(
      c,
      [
        [-21.5, -10.4, 3.4, 4.6, 0.1],
        [-16.6, -11, 3.8, 5.4, 0.05],
        [-11.2, -11.6, 4.2, 6.2, 0],
        [-5.4, -12.2, 4.4, 7, -0.05],
        [0.6, -12.8, 4.5, 7.6, -0.1],
      ],
      P,
      O,
      CY,
      p,
      2.8,
    );
    blob(
      c,
      8,
      -17,
      8.4,
      8.6,
      metal(c, 0, -25, 0, -8, P[0], P[1], P[3]),
      O,
      1.6,
    );
    c.beginPath();
    c.moveTo(1.5, -20.5);
    c.quadraticCurveTo(7, -25, 13.5, -20);
    c.lineTo(13, -16.5);
    c.quadraticCurveTo(7, -20, 2, -17.2);
    c.closePath();
    paint(c, steel(c, 2, -24, 13, -17), '#24323f', 1);
    rivet(c, 4.4, -19, 0.75);
    rivet(c, 10.4, -19.2, 0.75);
    for (let i = 0; i < 3; i++) {
      const bx = 2 + i * 4;
      c.beginPath();
      c.moveTo(bx, -22.5);
      c.lineTo(bx - 4.5 + Math.sin(tm * 2 + i) * 0.4, -32 + i * 1.5);
      c.lineTo(bx + 3, -22.8);
      c.closePath();
      paint(c, metal(c, bx, -32, bx, -22, '#e9fff7', P[1], P[3]), O, 0.9);
    }
    for (const s of [0, 1]) {
      c.strokeStyle = s ? '#effcff' : '#9de8d8';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(12, -23);
      c.quadraticCurveTo(
        17 - s * 6,
        -36,
        5 - s * 10 + Math.sin(tm * 2 + s) * 2,
        -38 - s * 2,
      );
      c.stroke();
    }
    for (const q of [
      [8.5, 0],
      [14, 1],
    ]) {
      const ex = q[0];
      const ey = -28 + q[1];
      c.strokeStyle = O;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ex - 1, -22.5);
      c.lineTo(ex, ey + 2.6);
      c.stroke();
      glow(c, ex, ey, 6.5, '200,160,255', 0.35 + 0.3 * p);
      blob(
        c,
        ex,
        ey,
        2.8,
        3.7,
        grad(c, ex, ey - 3, ex, ey + 3, '#f0e2ff', '#8a5ae0'),
        '#2a1a55',
        1,
      );
      c.strokeStyle = asleep ? '#2a1a55' : `rgba(${CY},1)`;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(ex - 2.6, ey);
      c.lineTo(ex + 2.6, ey);
      c.stroke();
      if (!shut(tm, r)) {
        blob(c, ex + 0.7, ey - 1.6, 0.8, 0.8, '#fff');
      }
    }
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(10, -11);
        c.lineTo(16, -7);
      },
      O,
      P[1],
      3.4,
    );
    c.save();
    c.translate(16.5, -6.5);
    c.rotate(-1.22 + sway * 0.04);
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-4, 0);
        c.lineTo(31, 0);
      },
      '#1f2e3c',
      '#b9c9d6',
      2.6,
    );
    for (const x of [3, 8]) {
      blob(c, x, 0, 1.2, 2.4, brass(c, x, -2, x, 2), '#5c3a0c', 0.5);
    }
    const axe = () => {
      c.beginPath();
      c.moveTo(19.5, 1);
      c.lineTo(16, 12);
      c.quadraticCurveTo(25, 18.5, 34, 12);
      c.lineTo(30, 1);
      c.closePath();
    };
    axe();
    paint(
      c,
      metal(c, 18, 0, 32, 16, '#ffffff', '#b2c4d2', '#4f667a'),
      '#1f2e3c',
      1.3,
    );
    blob(c, 25, 6, 2.2, 2.2, brass(c, 23, 4, 27, 8), '#5c3a0c', 0.6);
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(16, 12);
        c.quadraticCurveTo(25, 18.5, 34, 12);
      },
      CY,
      p,
      1,
    );
    c.beginPath();
    c.moveTo(21.5, -1);
    c.lineTo(26, -8);
    c.lineTo(28, -1);
    c.closePath();
    paint(c, steel(c, 22, -7, 28, 0), '#1f2e3c', 0.8);
    c.beginPath();
    c.moveTo(30, -2.6);
    c.lineTo(41, 0);
    c.lineTo(30, 2.6);
    c.closePath();
    paint(c, steel(c, 30, -2.6, 30, 2.6), '#1f2e3c', 0.9);
    glow(c, 40, 0, 3.4, CY, 0.5 * p + 0.2);
    c.restore();
    blob(
      c,
      16.5,
      -6.5,
      3.2,
      3.2,
      metal(c, 13, -9, 19, -4, P[0], P[1], P[3]),
      O,
      1.1,
    );
  },

  sabre(c, tm, r, mood) {
    const B = P_BLUE;
    const O = B[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 2.2 + r * 5);
    const wag = Math.sin(tm * 5 + r * 9) * 2.5;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.save();
    c.translate(-4, 0);
    c.scale(1, 0.8);
    c.beginPath();
    c.moveTo(-20, 0);
    c.quadraticCurveTo(-25, -6 + wag, -32, -18 + wag);
    c.quadraticCurveTo(-27, -5 + wag, -25.5, wag * 0.8);
    c.quadraticCurveTo(-27, 5 + wag, -32, 17 + wag);
    c.quadraticCurveTo(-25, 6 + wag, -20, 1);
    c.closePath();
    paint(c, metal(c, -32, -18, -20, 17, '#e8f4ff', B[1], B[3]), O, 1.3);
    for (const sg of [-1, 1]) {
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(-31, sg * 17 + wag);
          c.quadraticCurveTo(-26.5, sg * 5 + wag, -25.6, wag * 0.8);
        },
        CY,
        p,
        0.6,
      );
    }
    c.restore();
    const xs = [-18, -12, -6, 0, 6, 11];
    const hs = [-11, -16, -18.5, -18, -14.5, -9];
    const tip = xs.map((x, i) => [
      x - 4,
      hs[i] + Math.sin(tm * 3 - i * 0.7 + r * 9) * 1.2,
    ]);
    c.beginPath();
    c.moveTo(-20, -4);
    for (let i = 0; i < tip.length; i++) {
      c.lineTo(tip[i][0], tip[i][1]);
      const nx = i < tip.length - 1 ? tip[i + 1] : [14, -5.5];
      c.quadraticCurveTo(
        (tip[i][0] + nx[0]) / 2 + 0.5,
        (tip[i][1] + nx[1]) / 2 + 3,
        nx[0],
        nx[1],
      );
    }
    c.lineTo(14, -5);
    c.closePath();
    const mg = c.createLinearGradient(0, -25, 0, -5);
    mg.addColorStop(0, 'rgba(140,200,255,0.9)');
    mg.addColorStop(1, 'rgba(30,70,150,0.95)');
    paint(c, mg, O, 1.1);
    xs.forEach((x, i) =>
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x + 1, -5);
          c.lineTo(tip[i][0], tip[i][1]);
        },
        '#1f2e3c',
        '#e6f2fb',
        0.9,
      ),
    );
    tip.forEach(t => glow(c, t[0], t[1], 2.4, CY, 0.6 + 0.3 * p));
    const body = () => {
      c.beginPath();
      c.moveTo(25, 0.5);
      c.bezierCurveTo(19, -8.5, -12, -8.5, -24, -1.2);
      c.lineTo(-24, 1.2);
      c.bezierCurveTo(-12, 7, 19, 6.5, 25, 0.5);
      c.closePath();
    };
    body();
    c.fillStyle = metal(c, 0, -10, 0, 8, B[0], B[1], B[3]);
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(25, 2);
    c.bezierCurveTo(8, 3.5, -10, 3, -22, 1);
    c.lineTo(-22, 11);
    c.lineTo(25, 11);
    c.closePath();
    c.fillStyle = 'rgba(225,238,250,0.85)';
    c.fill();
    c.strokeStyle = 'rgba(15,36,80,0.55)';
    c.lineWidth = 0.9;
    for (const x of [-13, -8.5, -4, 0.5]) {
      c.beginPath();
      c.moveTo(x, -9);
      c.quadraticCurveTo(x + 2.8, -1, x, 8);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(8, -12);
    c.quadraticCurveTo(5.5, 0, 8.5, 12);
    c.lineTo(26, 12);
    c.lineTo(26, -12);
    c.closePath();
    c.fillStyle = steel(c, 8, -10, 20, 6);
    c.fill();
    c.strokeStyle = '#24323f';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(8, -12);
    c.quadraticCurveTo(5.5, 0, 8.5, 12);
    c.stroke();
    c.beginPath();
    c.moveTo(9, -3);
    c.quadraticCurveTo(15, -6, 22.5, -1.8);
    c.quadraticCurveTo(15, -0.6, 9, -1.2);
    c.closePath();
    c.fillStyle = '#0a1624';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = O;
    c.lineWidth = 1.7;
    c.stroke();
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(-18, 0.6);
        c.quadraticCurveTo(-5, -1.8, 6.5, 0.3);
      },
      CY,
      p,
    );
    blob(c, -1, -7.4, 7, 1.3, 'rgba(255,255,255,0.4)');
    rivet(c, 9.6, -6, 0.75);
    rivet(c, 10, 5, 0.75);
    visorEye(c, 17.5, -2.2, 3.4, 1.1, CY, tm, r, -0.12);
    c.beginPath();
    c.moveTo(25, -2.6);
    c.lineTo(46, -1.3);
    c.lineTo(55, 0.2);
    c.lineTo(46, 1.7);
    c.lineTo(25, 3);
    c.closePath();
    paint(
      c,
      metal(c, 0, -2.6, 0, 3, '#ffffff', '#b8c8d4', '#56708a'),
      '#1f2e3c',
      0.9,
    );
    c.strokeStyle = 'rgba(70,96,122,0.8)';
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(28, 0.2);
    c.lineTo(47, 0.2);
    c.stroke();
    const gx = 28 + ((tm * 14 + r * 30) % 34);
    if (gx < 52) {
      glow(c, gx, 0.2, 2.6, '255,255,255', 0.9);
    }
    c.beginPath();
    c.moveTo(23.5, -7);
    c.quadraticCurveTo(27, -7.4, 27, -3.4);
    c.lineTo(27, 3.8);
    c.quadraticCurveTo(27, 7.8, 23.5, 7.5);
    c.quadraticCurveTo(25, 0.3, 23.5, -7);
    c.closePath();
    paint(c, brass(c, 23, -7, 27, 7), '#5c3a0c', 0.7);
    c.save();
    c.translate(5, 3.5);
    c.rotate(0.4 + Math.sin(tm * 3 + r * 9) * 0.12);
    c.beginPath();
    c.moveTo(1, -1);
    c.quadraticCurveTo(-6, 2, -17, 6);
    c.quadraticCurveTo(-6, 4.4, 0.5, 2.2);
    c.closePath();
    paint(
      c,
      metal(c, 0, -1, -15, 6, '#ffffff', '#a9bdd0', '#46607a'),
      '#1f2e3c',
      0.8,
    );
    c.restore();
  },

  // ---------- Deepcrown: the six last forms ----------
  reefwall(c, tm, r, mood) {
    const P = P_SHELL;
    const p = 0.5 + 0.5 * Math.sin(tm * 1.6 + r * 5);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    glow(c, 0, -22, 38, GOLD, 0.1 + 0.08 * p);
    const stone = x =>
      metal(c, x - 8, 0, x + 8, 0, '#dde4e8', '#9aa9b3', '#566570');
    crenel(c, -12, 12, -18, -34, 4);
    paint(c, stone(0), '#26313a', 1.2);
    for (const s of [-1, 1]) {
      const x = s * 13;
      crenel(c, x - 6, x + 6, -16, -44, 3);
      paint(c, stone(x), '#26313a', 1.3);
      c.strokeStyle = 'rgba(38,49,58,0.35)';
      c.lineWidth = 0.7;
      for (const y of [-39, -34, -29, -24, -20]) {
        c.beginPath();
        c.moveTo(x - 6, y);
        c.lineTo(x + 6, y);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(x - 1.4, -30);
      c.lineTo(x - 1.4, -35);
      c.quadraticCurveTo(x, -37.4, x + 1.4, -35);
      c.lineTo(x + 1.4, -30);
      c.closePath();
      c.fillStyle = lamp(GOLD);
      c.fill();
      glow(c, x, -33, 4.5, GOLD, 0.45 + 0.4 * p);
      const cs = Math.sin(tm * 1.5 + s * 2 + r * 9) * 0.8;
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x + s * 3, -44);
          c.quadraticCurveTo(x + s * 4 + cs, -49, x + s * 2 + cs, -53);
          c.moveTo(x + s * 3.6, -47.6);
          c.lineTo(x + s * 7 + cs, -50.5);
          c.moveTo(x + s * 4, -45);
          c.lineTo(x + s * 8 + cs * 0.6, -46);
        },
        '#a8335e',
        '#ff86ad',
        1.6,
      );
      blob(c, x - s * 3, -44.6, 2.2, 1.4, '#ff9a5a', '#a8481c', 0.6);
    }
    const fl = Math.sin(tm * 3 + r * 9);
    c.strokeStyle = '#3a2a1a';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-13, -44);
    c.lineTo(-13, -53);
    c.stroke();
    c.beginPath();
    c.moveTo(-13, -53);
    c.quadraticCurveTo(-8, -54 + fl, -3.5, -51 + fl * 1.5);
    c.quadraticCurveTo(-8, -50 + fl, -13, -48.5);
    c.closePath();
    paint(c, grad(c, -13, -53, -4, -50, P[1], P[3]), TRIM[2], 0.5);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const kx = s * (22 + j * 2);
        const ky = -15 + j * 3;
        const w = Math.sin(tm * 3 + j * 2 + r * 9 + s) * 0.7;
        limb(
          c,
          () => {
            c.beginPath();
            c.moveTo(s * 14, -7 + j * 1.6);
            c.lineTo(kx, ky);
            c.lineTo(s * (24 + j * 2.6) + w, 0);
          },
          P[2],
          P[1],
          2.8,
        );
        c.beginPath();
        c.moveTo(kx - 2, ky + 0.8);
        c.lineTo(kx + s * 1, ky - 4);
        c.lineTo(kx + 2, ky + 0.8);
        c.closePath();
        paint(c, steel(c, kx, ky - 4, kx, ky), '#24323f', 0.5);
      }
    }
    const sway = Math.sin(tm * 1.1 + r * 9) * 0.8;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-14, -14);
        c.lineTo(-23, -19);
      },
      P[2],
      P[1],
      3.4,
    );
    c.save();
    c.translate(-30, -20 + sway);
    c.scale(1.25, 1.25);
    const tower = () => {
      c.beginPath();
      c.moveTo(-8, -12);
      c.quadraticCurveTo(0, -15.5, 8, -12);
      c.lineTo(8, 7);
      c.quadraticCurveTo(0, 14, -8, 7);
      c.closePath();
    };
    tower();
    paint(c, metal(c, -8, -12, 8, 12, P[0], P[1], P[3]), P[2], 1.5);
    c.save();
    c.scale(0.8, 0.82);
    tower();
    c.restore();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.3;
    c.stroke();
    for (const y of [-6, 0, 6]) {
      c.beginPath();
      c.moveTo(-4.5, y - 1.6);
      c.quadraticCurveTo(-2.2, y - 3.4, 0, y - 1.6);
      c.quadraticCurveTo(2.2, y + 0.2, 4.5, y - 1.6);
      c.strokeStyle = TRIM[1];
      c.lineWidth = 1.1;
      c.stroke();
    }
    glow(c, 0, -9.5, 4, GOLD, 0.4 + 0.4 * p);
    blob(c, 0, -9.5, 1.6, 1.6, '#fff6c8', TRIM[2], 0.5);
    blob(c, -4.2, -6, 1.5, 3.6, 'rgba(255,255,255,0.25)');
    c.restore();
    const snap = Math.max(0, Math.sin(tm * 0.7 + r * 30) - 0.85) / 0.15;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(14, -14);
        c.lineTo(22, -22);
      },
      P[2],
      P[1],
      3.6,
    );
    c.save();
    c.translate(28, -29);
    c.rotate(-0.7);
    c.scale(1.65, 1.65);
    pincer(c, P, TRIM, snap, true);
    c.restore();
    const shell = () => {
      c.beginPath();
      c.moveTo(-22, -9);
      c.bezierCurveTo(-23, -30, 23, -30, 22, -9);
      c.quadraticCurveTo(0, 0, -22, -9);
      c.closePath();
    };
    shell();
    paint(c, metal(c, 0, -26, 0, -3, P[0], P[1], P[3]), P[2], 1.8);
    c.save();
    shell();
    c.clip();
    c.strokeStyle = 'rgba(94,21,11,0.5)';
    c.lineWidth = 1;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 8, -24);
      c.quadraticCurveTo(s * 11, -14, s * 9, -4);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-20, -9.5);
    c.quadraticCurveTo(0, -1.5, 20, -9.5);
    c.stroke();
    blob(c, -11, -18, 5, 1.8, 'rgba(255,255,255,0.3)');
    glow(c, 0, -10, 10, GOLD, 0.25 + 0.35 * p);
    c.beginPath();
    c.moveTo(-5, -4.5);
    c.lineTo(-5, -12);
    c.quadraticCurveTo(0, -18, 5, -12);
    c.lineTo(5, -4.5);
    c.quadraticCurveTo(0, -3.4, -5, -4.5);
    c.closePath();
    paint(c, '#1a0a05', TRIM[2], 1.3);
    seam(
      c,
      () => {
        c.beginPath();
        for (const x of [-2.5, 0, 2.5]) {
          c.moveTo(x, -4.6);
          c.lineTo(x, x ? -13.4 : -15);
        }
        c.moveTo(-4.6, -9);
        c.lineTo(4.6, -9);
      },
      GOLD,
      p,
      0.8,
    );
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 16.5, -17, 7.6, 5.4, s * 0.5, Math.PI, TAU);
      c.closePath();
      paint(c, steel(c, s * 16, -23, s * 16, -16), '#1f2a35', 1.1);
      c.beginPath();
      c.ellipse(s * 16.5, -17, 5.2, 3.3, s * 0.5, Math.PI, TAU);
      c.strokeStyle = TRIM[1];
      c.lineWidth = 0.9;
      c.stroke();
      rivet(c, s * 17, -20.4, 0.75);
    }
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 5, -27);
      c.quadraticCurveTo(s * 15, -30, s * 17, -41);
      c.quadraticCurveTo(s * 12, -32, s * 2, -30);
      c.closePath();
      paint(
        c,
        metal(c, s * 2, -28, s * 17, -41, '#fff9e6', '#e8d6a8', '#8a7346'),
        '#4a3a1c',
        1,
      );
    }
    c.beginPath();
    c.moveTo(-8.5, -23.5);
    c.quadraticCurveTo(-8, -33, 0, -33.5);
    c.quadraticCurveTo(8, -33, 8.5, -23.5);
    c.quadraticCurveTo(0, -25.5, -8.5, -23.5);
    c.closePath();
    paint(c, steel(c, -6, -33, 6, -23), '#1f2a35', 1.3);
    c.beginPath();
    c.moveTo(-7, -27.4);
    c.quadraticCurveTo(0, -30.4, 7, -27.4);
    c.quadraticCurveTo(0, -26.4, -7, -27.4);
    c.closePath();
    c.fillStyle = '#120a06';
    c.fill();
    visorEye(c, -3.4, -28.1, 2.3, 0.9, GOLD, tm, r, 0.22);
    visorEye(c, 3.4, -28.1, 2.3, 0.9, GOLD, tm, r, -0.22);
    c.beginPath();
    c.moveTo(-1.4, -33);
    c.lineTo(0, -37.5);
    c.lineTo(1.4, -33);
    c.closePath();
    paint(c, brass(c, 0, -37, 0, -33), TRIM[2], 0.5);
    blob(c, -3.4, -31.4, 2.6, 0.9, 'rgba(255,255,255,0.6)');
  },

  // Low and wide where the Reefwall is tall: a gatehouse that walks, its portcullis down and its
  // two great round claws shut before it like a pair of doors.
  barbican(c, tm, r, mood) {
    const P = ['#e4ece6', '#8fa59c', '#24322e', '#566e66'];
    const IRON = ['#9fb0b4', '#4a5a5e', '#1c2628'];
    const p = 0.5 + 0.5 * Math.sin(tm * 1.5 + r * 5);
    const open = (Math.max(0, Math.sin(tm * 0.6 + r * 30) - 0.9) / 0.1) * 2.2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const stone = (x0, x1) =>
      metal(c, x0, 0, x1, 0, '#c9d3d6', '#7c8c92', '#3e4a50');
    const barnacle = (x, y, q) => {
      c.beginPath();
      c.moveTo(x - q, y + q * 0.4);
      c.lineTo(x - q * 0.45, y - q * 0.9);
      c.lineTo(x + q * 0.45, y - q * 0.9);
      c.lineTo(x + q, y + q * 0.4);
      c.closePath();
      paint(c, '#eef0e6', '#5e6a60', 0.5);
      blob(c, x, y - q * 0.75, q * 0.35, q * 0.18, '#46524a');
    };
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const w = Math.sin(tm * 3 + j * 2 + r * 9 + s) * 0.6;
        const kx = s * (27 + j * 1.8);
        const ky = -12 + j * 2.4;
        limb(
          c,
          () => {
            c.beginPath();
            c.moveTo(s * 19, -7 + j * 1.6);
            c.lineTo(kx, ky);
            c.lineTo(s * (30 + j * 2.4) + w, 0);
          },
          P_SHELL[2],
          P_SHELL[1],
          3,
        );
        c.beginPath();
        c.moveTo(kx - 1.8, ky + 0.8);
        c.lineTo(kx + s * 0.8, ky - 3.6);
        c.lineTo(kx + 1.8, ky + 0.8);
        c.closePath();
        paint(c, steel(c, kx, ky - 4, kx, ky), '#24323f', 0.5);
      }
    }
    const shell = () => {
      c.beginPath();
      c.moveTo(-27, -6);
      c.bezierCurveTo(-29, -23, 29, -23, 27, -6);
      c.quadraticCurveTo(0, 1, -27, -6);
      c.closePath();
    };
    shell();
    paint(
      c,
      metal(c, 0, -21, 0, -2, P_SHELL[0], P_SHELL[1], P_SHELL[3]),
      P_SHELL[2],
      1.8,
    );
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-25, -6.5);
    c.quadraticCurveTo(0, 0, 25, -6.5);
    c.stroke();
    for (const q of [
      [-21, -11, 1.6],
      [-17, -15, 1.2],
      [19, -12, 1.5],
      [22.5, -9, 1.1],
    ]) {
      barnacle(q[0], q[1], q[2]);
    }
    // the gatehouse on its back
    crenel(c, -17, 17, -12, -30, 5);
    paint(c, stone(-17, 17), '#26313a', 1.3);
    c.strokeStyle = 'rgba(38,49,58,0.35)';
    c.lineWidth = 0.8;
    for (const y of [-26, -22, -18, -14.5]) {
      c.beginPath();
      c.moveTo(-17, y);
      c.lineTo(17, y);
      c.stroke();
    }
    for (const x of [-12, 12]) {
      c.beginPath();
      c.rect(x - 1, -24, 2, 5);
      c.fillStyle = lamp(GOLD);
      c.fill();
      glow(c, x, -21.5, 3.6, GOLD, 0.35 + 0.35 * p);
    }
    const arch = () => {
      c.beginPath();
      c.moveTo(-6.5, -12);
      c.lineTo(-6.5, -20);
      c.quadraticCurveTo(0, -27, 6.5, -20);
      c.lineTo(6.5, -12);
      c.closePath();
    };
    arch();
    paint(c, '#160c08', '#26313a', 1.2);
    glow(c, 0, -17, 7, GOLD, 0.3 + 0.3 * p);
    seam(
      c,
      () => {
        c.beginPath();
        for (const x of [-3.6, 0, 3.6]) {
          c.moveTo(x, -12.5);
          c.lineTo(x, x ? -21.6 : -23.2);
        }
        c.moveTo(-6, -15.5);
        c.lineTo(6, -15.5);
        c.moveTo(-6, -19.2);
        c.lineTo(6, -19.2);
      },
      GOLD,
      p,
      0.8,
    );
    arch();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.2;
    c.stroke();
    rivet(c, -13, -14, 0.8);
    rivet(c, 13, -14, 0.8);
    blob(c, -9, -27.6, 4, 0.9, 'rgba(255,255,255,0.45)');
    // eyes on stalks, peering over the battlements
    for (const s of [-1, 1]) {
      c.strokeStyle = P[2];
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(s * 9, -28);
      c.lineTo(s * 9.6, -31);
      c.stroke();
      sternEye(c, s * 9.8, -33, 3.1, tm, r, mood, P[0], s * -0.4);
    }
    // the two claws, shut like doors
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * open, 0);
      const door = () => {
        c.beginPath();
        c.moveTo(s * 0.8, -17);
        c.bezierCurveTo(s * 9, -23, s * 22, -21, s * 24, -11.5);
        c.bezierCurveTo(s * 25.5, -4, s * 20, -0.4, s * 13, -0.4);
        c.lineTo(s * 0.8, -0.8);
        c.closePath();
      };
      door();
      paint(
        c,
        metal(c, -s * 4, -20, s * 10, 0, '#f09a78', '#b8452c', '#6a1e10'),
        P_SHELL[2],
        1.8,
      );
      c.save();
      door();
      c.clip();
      for (const y of [-12.5, -5.5]) {
        c.beginPath();
        c.rect(s > 0 ? 0 : -26, y - 1.3, 26, 2.6);
        c.fillStyle = metal(
          c,
          0,
          y - 1.3,
          0,
          y + 1.3,
          IRON[0],
          IRON[1],
          IRON[2],
        );
        c.fill();
        c.strokeStyle = IRON[2];
        c.lineWidth = 0.6;
        c.stroke();
        for (const x of [5, 11, 17]) {
          rivet(c, s * x, y, 0.7);
        }
      }
      c.restore();
      c.strokeStyle = P[2];
      c.lineWidth = 0.9;
      c.beginPath();
      for (let k = 0; k < 4; k++) {
        const y = -15.5 + k * 3.6;
        c.moveTo(s * 0.8, y);
        c.lineTo(s * 2.4, y + 1.8);
        c.lineTo(s * 0.8, y + 3.6);
      }
      c.stroke();
      c.strokeStyle = P[2];
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(s * 6, -9);
      c.quadraticCurveTo(s * 15, -7.5, s * 23.5, -9.5);
      c.stroke();
      blob(c, s * 12, -18, 5, 1.3, 'rgba(255,255,255,0.45)');
      barnacle(s * 19, -9, 1.3);
      c.restore();
    }
    glow(c, 0, -8, 3 + open * 2, GOLD, 0.2 + open * 0.3);
  },

  stormfist(c, tm, r, mood) {
    const P = P_TEAL;
    const O = P[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 3.2 + r * 5);
    const punch = Math.max(0, Math.sin(tm * 0.9 + r * 30) - 0.88) / 0.12;
    const rise = Math.sin(tm * 1.6 + r * 9) * 0.6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    glow(c, 6, -26, 30, STORM, 0.08 + 0.1 * p + punch * 0.15);
    for (let j = 0; j < 3; j++) {
      const x = -4 + j * 4.6;
      const w = Math.sin(tm * 3 + j * 1.6 + r * 9) * 0.6;
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x, -11);
          c.lineTo(x + 2, -5);
          c.lineTo(x + 0.5 + w, 0);
        },
        O,
        P[1],
        1.6,
      );
    }
    const fanC = [
      ['#fff1b8', '#e8b33e', '#8a5a14'],
      ['#c9b6ff', '#8a6ae0', '#3c2a7a'],
      ['#b5fff0', '#2fb594', '#0f5040'],
      ['#c9b6ff', '#8a6ae0', '#3c2a7a'],
      ['#fff1b8', '#e8b33e', '#8a5a14'],
    ];
    for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(-18, -5);
      c.rotate(-0.5 + i * 0.32 + Math.sin(tm * 1.5 + r * 9) * 0.05);
      c.beginPath();
      c.moveTo(0, -2.6);
      c.quadraticCurveTo(-8, -4, -14, 0);
      c.quadraticCurveTo(-8, 4, 0, 2.6);
      c.closePath();
      paint(
        c,
        metal(c, 0, -3, 0, 3, fanC[i][0], fanC[i][1], fanC[i][2]),
        '#22180c',
        0.9,
      );
      glow(c, -8.5, 0, 2.6, STORM, 0.5 * p + 0.25);
      blob(c, -8.5, 0, 0.9, 0.9, '#fffbe0');
      c.restore();
    }
    lames(
      c,
      [
        [-15, -6.5, 3.6, 4.6, -0.5],
        [-11.4, -10.6, 3.9, 5.4, -0.75],
        [-7, -14.8 + rise * 0.3, 4.2, 6.2, -0.95],
        [-2.2, -18.6 + rise * 0.6, 4.4, 6.8, -1.1],
      ],
      P,
      O,
      STORM,
      p,
      3.2,
    );
    const fist = (fx, fy, s) => {
      c.save();
      c.translate(fx, fy);
      c.scale(s, s);
      glow(c, 4, 0, 9 + punch * 7, STORM, 0.3 + 0.3 * p + punch * 0.4);
      blob(
        c,
        0,
        0,
        6.6,
        5.8,
        metal(c, 0, -6, 0, 6, '#ffffff', '#a9bccb', '#3f566a'),
        '#1f2e3c',
        1.4,
      );
      for (const y of [-2.6, 0, 2.6]) {
        c.strokeStyle = 'rgba(31,46,60,0.55)';
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(-4.5, y);
        c.quadraticCurveTo(-1, y - 0.8, 2.5, y);
        c.stroke();
      }
      c.beginPath();
      c.ellipse(1.8, 0, 2.6, 5.7, 0, -0.5 * Math.PI, 0.5 * Math.PI);
      c.ellipse(1.8, 0, 1.2, 5.6, 0, 0.5 * Math.PI, -0.5 * Math.PI, true);
      c.closePath();
      paint(c, brass(c, 1, -6, 4, 6), '#5c3a0c', 0.6);
      blob(c, 6, 0, 2.1, 3.3, lamp(STORM), '#8a6a10', 0.6);
      blob(c, 6.3, -0.8, 0.9, 1.4, '#fff');
      blob(c, -2.4, -3.2, 2.6, 1.1, 'rgba(255,255,255,0.55)');
      c.restore();
    };
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(5, -28);
        c.lineTo(12, -31);
        c.lineTo(16, -29);
      },
      O,
      '#1d7a62',
      2.8,
    );
    fist(20, -29 + rise, 1.05);
    blob(
      c,
      3.5,
      -26 + rise,
      8.6,
      9.6,
      metal(c, 0, -36, 0, -16, P[0], P[1], P[3]),
      O,
      1.6,
    );
    c.beginPath();
    c.moveTo(1, -33.5 + rise);
    c.quadraticCurveTo(11, -35 + rise, 12, -25 + rise);
    c.quadraticCurveTo(11, -18 + rise, 4.5, -17 + rise);
    c.quadraticCurveTo(7.5, -25 + rise, 1, -33.5 + rise);
    c.closePath();
    paint(c, steel(c, 1, -34, 12, -17), '#1f2a35', 1.1);
    c.strokeStyle = TRIM[1];
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(2.6, -32.4 + rise);
    c.quadraticCurveTo(10, -33.4 + rise, 10.9, -25 + rise);
    c.stroke();
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(9, -31 + rise);
        c.lineTo(6.6, -26.5 + rise);
        c.lineTo(8.6, -26 + rise);
        c.lineTo(6.2, -21 + rise);
      },
      STORM,
      p,
      0.8,
    );
    rivet(c, 4, -30 + rise, 0.7);
    rivet(c, 6.4, -19.4 + rise, 0.7);
    c.beginPath();
    c.ellipse(-2, -31 + rise, 6.4, 4.4, -0.5, Math.PI, TAU);
    c.closePath();
    paint(c, brass(c, -2, -36, -2, -30), '#5c3a0c', 1);
    const hy = -38.5 + rise;
    const crestH = [10, 14, 15, 11];
    for (let i = 0; i < 4; i++) {
      const bx = 2 + i * 3.4;
      const tip = [bx - 8 + Math.sin(tm * 2 + i) * 0.5, hy - 4 - crestH[i]];
      c.beginPath();
      c.moveTo(bx, hy - 2.5);
      c.lineTo(tip[0], tip[1]);
      c.lineTo(bx + 3, hy - 3);
      c.closePath();
      paint(c, metal(c, bx, tip[1], bx, hy, '#fff6cc', P[1], P[3]), O, 0.8);
      glow(c, tip[0], tip[1], 2.4, STORM, 0.6 * p + 0.2);
    }
    blob(
      c,
      8,
      hy,
      6.4,
      5.6,
      metal(c, 0, hy - 6, 0, hy + 6, P[0], P[1], P[3]),
      O,
      1.4,
    );
    c.beginPath();
    c.moveTo(2, hy - 1);
    c.quadraticCurveTo(8, hy - 7.6, 14.6, hy - 0.6);
    c.lineTo(14, hy + 2);
    c.quadraticCurveTo(8, hy - 3.2, 2.4, hy + 1.6);
    c.closePath();
    paint(c, steel(c, 2, hy - 7, 14, hy + 2), '#1f2a35', 1);
    rivet(c, 5, hy - 2.2, 0.6);
    rivet(c, 11.4, hy - 2.4, 0.6);
    for (const s of [0, 1]) {
      c.save();
      c.translate(13.5, hy - 2 - s);
      c.rotate(-0.5 - s * 0.45 + Math.sin(tm * 2.4 + s) * 0.08);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(6, -3.6, 13, -0.4);
      c.quadraticCurveTo(6, 2.6, 0, 0);
      c.closePath();
      paint(c, grad(c, 0, -3, 0, 2, '#e9ddff', '#8a6ae0'), TRIM[1], 0.8);
      c.restore();
    }
    for (const q of [
      [6, -8],
      [12, -7],
    ]) {
      const ex = q[0];
      const ey = hy + q[1];
      c.strokeStyle = O;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(ex - 0.5, hy - 3);
      c.lineTo(ex, ey + 3);
      c.stroke();
      glow(c, ex, ey, 7, STORM, 0.3 + 0.3 * p);
      blob(
        c,
        ex,
        ey,
        2.9,
        3.8,
        grad(c, ex, ey - 3, ex, ey + 3, '#fffbe0', '#2fb594'),
        '#0d3a31',
        1,
      );
      if (!shut(tm, r)) {
        c.strokeStyle = '#3c2a7a';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(ex - 2.8, ey + 0.4);
        c.lineTo(ex + 2.8, ey + 0.4);
        c.stroke();
        blob(c, ex + 0.8, ey - 1.6, 0.85, 0.85, '#fff');
      }
    }
    const fx = 21 + punch * 9;
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(8, -22 + rise);
        c.lineTo(12 + punch * 3, -15);
        c.lineTo(fx - 4, -16);
      },
      O,
      P[1],
      3,
    );
    fist(fx, -16, 1.3);
    const k = Math.floor(tm * 9 + r * 50);
    const arcs = 2 + Math.round(punch * 3);
    for (let n = 0; n < arcs; n++) {
      const from = n % 2 ? [fx + 5, -16] : [24, -29 + rise];
      seam(
        c,
        () => {
          c.beginPath();
          let x = from[0];
          let y = from[1];
          c.moveTo(x, y);
          const dir = -1.2 + rnd(k * 3.1 + n * 7.7) * 2.4;
          for (let i = 0; i < 4; i++) {
            x += Math.cos(dir) * 3 + (rnd(k + n * 5 + i * 1.3) - 0.5) * 4;
            y += Math.sin(dir) * 3 + (rnd(k * 1.7 + n * 3 + i) - 0.5) * 4;
            c.lineTo(x, y);
          }
        },
        STORM,
        1,
        0.6,
      );
    }
  },

  // Long and low where the Stormfist stands tall: a mantis sentinel lying in wait among the rocks,
  // its pike laid out on the sand before it and its eyes watching from under a hood.
  thornlance(c, tm, r, mood) {
    const P = ['#d3dccb', '#6f8c78', '#1c2a22', '#42604c'];
    const O = P[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 1.9 + r * 5);
    const coil = Math.sin(tm * 1.1 + r * 9) * 0.05;
    const lunge = (Math.max(0, Math.sin(tm * 0.7 + r * 30) - 0.9) / 0.1) * 2.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const thorn = (x, y, len, a) => {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-1.8, 0.6);
      c.quadraticCurveTo(-0.6, -len * 0.5, 0.8, -len);
      c.quadraticCurveTo(0.9, -len * 0.4, 1.8, 0.6);
      c.closePath();
      paint(
        c,
        metal(c, 0, -len, 0, 0, '#f4f6ea', '#9aa98e', '#3d4c3e'),
        O,
        0.6,
      );
      c.restore();
    };
    // the tail, curled up and over its back
    const segs = [
      [-17.6, -23.4, 2.8, 3.2, 2.6],
      [-20.6, -19.4, 3.1, 3.6, 2.0],
      [-20.8, -14.4, 3.5, 4.2, 1.35],
      [-17.6, -10.2, 3.9, 4.8, 0.65],
      [-12.2, -8.4, 4.2, 5.4, 0.15],
      [-6.4, -8, 4.4, 5.8, 0.02],
      [-0.6, -8.2, 4.5, 6, 0],
    ];
    c.save();
    c.translate(-6, -8);
    c.rotate(coil);
    c.translate(6, 8);
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-14.5, -25.5);
      c.rotate(0.2 + i * 0.45);
      c.beginPath();
      c.moveTo(0, -2.2);
      c.quadraticCurveTo(6, -3, 9.5, 0);
      c.quadraticCurveTo(6, 3, 0, 2.2);
      c.closePath();
      paint(
        c,
        metal(c, 0, -3, 0, 3, i === 1 ? '#fff1b8' : P[0], P[1], P[3]),
        O,
        1,
      );
      c.restore();
    }
    lames(c, segs.slice(0, 4), P, O, CY, p);
    c.restore();
    for (let j = 0; j < 3; j++) {
      const x = -12 + j * 6.5;
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(x, -5);
          c.lineTo(x - 3, -8.5);
          c.lineTo(x - 6 + Math.sin(tm * 2 + j) * 0.3, 0);
        },
        O,
        P[1],
        2.8,
      );
    }
    lames(c, segs.slice(4), P, O, CY, p);
    for (const s of segs.slice(2)) {
      const a = s[4];
      thorn(
        s[0] + Math.sin(a) * s[3] * 0.9,
        s[1] - Math.cos(a) * s[3] * 0.9,
        4.2,
        a - 0.35,
      );
    }
    for (const q of [
      [-11, -7.2],
      [-4.6, -10],
      [-1.4, -6.4],
      [-16.8, -12],
    ]) {
      blob(c, q[0], q[1], 1.3, 0.9, 'rgba(28,42,34,0.35)');
    }
    // the pike, laid flat on the sand
    c.save();
    c.translate(lunge, 0);
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(-2, -2);
        c.lineTo(44, -2);
      },
      '#1f2e3c',
      '#b9c9d6',
      3.2,
    );
    for (const x of [16, 24]) {
      blob(c, x, -2, 1.2, 2.3, brass(c, x, -4, x, 0), '#5c3a0c', 0.5);
    }
    for (const x of [30, 36]) {
      thorn(x, -3.4, 3, -0.5);
    }
    c.beginPath();
    c.moveTo(42, -4.8);
    c.quadraticCurveTo(44, -11, 38.5, -12.5);
    c.quadraticCurveTo(41.5, -9, 39.5, -4.8);
    c.closePath();
    paint(c, steel(c, 38, -12, 44, -4), '#1f2e3c', 0.9);
    c.beginPath();
    c.moveTo(42, -5);
    c.lineTo(51, -2.8);
    c.lineTo(56, -2);
    c.lineTo(51, -1.2);
    c.lineTo(42, 1);
    c.closePath();
    paint(
      c,
      metal(c, 0, -5, 0, 1, '#ffffff', '#b8c8d4', '#4a6075'),
      '#1f2e3c',
      1.1,
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(44, -2);
        c.lineTo(54.5, -2);
      },
      CY,
      p,
      0.8,
    );
    glow(c, 56, -2, 3, CY, 0.25 + 0.35 * p);
    c.restore();
    // the head under its hood
    blob(
      c,
      8,
      -7.6,
      7.4,
      6.4,
      metal(c, 0, -14, 0, -1, P[0], P[1], P[3]),
      O,
      1.5,
    );
    for (const k of [0, 1]) {
      limb(
        c,
        () => {
          c.beginPath();
          c.moveTo(6 + k * 4, -5);
          c.lineTo(10 + k * 4 + lunge, -2.6);
        },
        O,
        k ? P[1] : P[3],
        3.2,
      );
      blob(
        c,
        10.5 + k * 4 + lunge,
        -2.4,
        2.2,
        1.9,
        metal(c, 0, -4, 0, 0, P[0], P[1], P[3]),
        O,
        0.9,
      );
    }
    const hood = () => {
      c.beginPath();
      c.moveTo(1, -8);
      c.quadraticCurveTo(3, -19.5, 14, -17.5);
      c.quadraticCurveTo(21, -15.5, 22, -8.5);
      c.lineTo(18.6, -7.2);
      c.quadraticCurveTo(13, -10.6, 5, -6.4);
      c.closePath();
    };
    hood();
    paint(c, metal(c, 4, -19, 18, -7, '#e8eddf', '#8a9c86', '#3d4c3e'), O, 1.4);
    c.beginPath();
    c.moveTo(9.5, -8.8);
    c.quadraticCurveTo(14.5, -11, 19.6, -7.6);
    c.quadraticCurveTo(14, -6.4, 9.5, -8.8);
    c.closePath();
    c.fillStyle = '#0a100c';
    c.fill();
    visorEye(c, 13, -8.6, 2.2, 1.1, '255,184,70', tm, r, 0.15);
    visorEye(c, 17.2, -8, 2.2, 1.1, '255,184,70', tm, r, -0.1);
    rivet(c, 6, -11, 0.75);
    for (const q of [
      [6, -17.4, -0.5],
      [11, -18.6, -0.1],
      [16, -17.4, 0.35],
    ]) {
      thorn(q[0], q[1], 4.6, q[2]);
    }
    blob(c, 8.6, -15.6, 3.8, 1, 'rgba(255,255,255,0.45)');
  },

  // The Sabre's blue gone to gilded plate: a general now, not a duellist.
  tidecleaver(c, tm, r, mood) {
    const B = ['#fff0b8', '#d9952a', '#3a2006', '#7a4810'];
    const O = B[2];
    const p = 0.5 + 0.5 * Math.sin(tm * 2 + r * 5);
    const wag = Math.sin(tm * 4.2 + r * 9) * 2.8;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    glow(c, 0, -6, 40, CY, 0.08 + 0.06 * p);
    for (const s of [0, 1]) {
      const w1 = Math.sin(tm * 2.4 + s * 1.3 + r * 9) * 3;
      const w2 = Math.sin(tm * 2.4 + 1.6 + s * 1.3 + r * 9) * 4;
      const rg = c.createLinearGradient(0, 0, -46, 0);
      rg.addColorStop(0, s ? 'rgba(242,196,90,0.95)' : `rgba(${CY},0.95)`);
      rg.addColorStop(1, s ? 'rgba(242,196,90,0)' : `rgba(${CY},0)`);
      c.beginPath();
      c.moveTo(-2 + s * 5, 8);
      c.bezierCurveTo(
        -14,
        11 + w1,
        -28,
        12 + s * 5 + w2,
        -48 + s * 8,
        14 + s * 6 + w2,
      );
      c.bezierCurveTo(-28, 15.5 + s * 5 + w2, -14, 14.5 + w1, -3 + s * 5, 11);
      c.closePath();
      c.fillStyle = rg;
      c.fill();
    }
    c.beginPath();
    c.moveTo(-23, 0);
    c.quadraticCurveTo(-28, -8 + wag, -39, -25 + wag);
    c.quadraticCurveTo(-33, -7 + wag, -31, wag * 0.8);
    c.quadraticCurveTo(-33, 7 + wag, -39, 24 + wag);
    c.quadraticCurveTo(-28, 8 + wag, -23, 1);
    c.closePath();
    paint(c, metal(c, -39, -25, -23, 24, '#fff7dc', B[1], B[3]), O, 1.5);
    for (const sg of [-1, 1]) {
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(-38, sg * 24 + wag);
          c.quadraticCurveTo(-32.5, sg * 7 + wag, -31.2, wag * 0.8);
        },
        CY,
        p,
        0.8,
      );
    }
    const open = Math.sin(tm * 1.1 + r * 9) * 0.06;
    for (let i = 0; i < 6; i++) {
      const bx = -15 + i * 4.8;
      const len = [19, 26, 31, 32, 27, 18][i];
      const a = -Math.PI / 2 - 0.78 + i * 0.2 + open * (i - 2.5);
      const tx = bx + Math.cos(a) * len;
      const ty = -10 + Math.sin(a) * len;
      const nx = Math.cos(a + Math.PI / 2) * 2.4;
      const ny = Math.sin(a + Math.PI / 2) * 2.4;
      const mx = bx + Math.cos(a) * len * 0.8;
      const my = -10 + Math.sin(a) * len * 0.8;
      c.beginPath();
      c.moveTo(bx - nx, -10 - ny);
      c.lineTo(mx - nx * 0.9, my - ny * 0.9);
      c.lineTo(tx, ty);
      c.lineTo(mx + nx * 0.9, my + ny * 0.9);
      c.lineTo(bx + nx, -10 + ny);
      c.closePath();
      paint(
        c,
        metal(c, bx - nx, -10, bx + nx, -10, '#ffffff', '#b8c8d6', '#42586e'),
        '#0b1420',
        0.9,
      );
      c.strokeStyle = 'rgba(66,88,110,0.7)';
      c.lineWidth = 0.5;
      c.beginPath();
      c.moveTo(bx + Math.cos(a) * 3, -10 + Math.sin(a) * 3);
      c.lineTo(mx, my);
      c.stroke();
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(mx + nx * 0.9, my + ny * 0.9);
          c.lineTo(tx, ty);
        },
        CY,
        p,
        0.6,
      );
      blob(
        c,
        bx + Math.cos(a) * 2,
        -10 + Math.sin(a) * 2,
        2.6,
        2.6,
        brass(c, bx - 2, -12, bx + 2, -8),
        '#5c3a0c',
        0.6,
      );
    }
    const body = () => {
      c.beginPath();
      c.moveTo(28, 0.5);
      c.bezierCurveTo(22, -17, -12, -17, -24, -1.5);
      c.lineTo(-24, 1.5);
      c.bezierCurveTo(-12, 14, 22, 13.5, 28, 0.5);
      c.closePath();
    };
    body();
    c.fillStyle = metal(c, 0, -14, 0, 11, B[0], B[1], B[3]);
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(30, 2.5);
    c.bezierCurveTo(10, 4.6, -12, 4, -26, 1);
    c.lineTo(-26, 14);
    c.lineTo(30, 14);
    c.closePath();
    c.fillStyle = metal(c, 0, 2, 0, 12, '#f2f7fc', '#c9d6e2', '#7f93a8');
    c.fill();
    c.strokeStyle = 'rgba(6,15,44,0.65)';
    c.lineWidth = 1.1;
    for (const x of [-17, -12, -7, -2, 3]) {
      c.beginPath();
      c.moveTo(x, -14);
      c.quadraticCurveTo(x + 3.6, -1, x, 13);
      c.stroke();
    }
    c.strokeStyle = 'rgba(242,196,90,0.8)';
    c.lineWidth = 0.7;
    for (const x of [-16.4, -11.4, -6.4, -1.4, 3.6]) {
      c.beginPath();
      c.moveTo(x, -14);
      c.quadraticCurveTo(x + 3.6, -1, x, 13);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(10, -17);
    c.quadraticCurveTo(6.5, 0, 10.5, 17);
    c.lineTo(31, 17);
    c.lineTo(31, -17);
    c.closePath();
    c.fillStyle = steel(c, 10, -14, 26, 10);
    c.fill();
    c.strokeStyle = TRIM[1];
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(10, -17);
    c.quadraticCurveTo(6.5, 0, 10.5, 17);
    c.stroke();
    c.strokeStyle = '#1a2834';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(9.1, -17);
    c.quadraticCurveTo(5.6, 0, 9.6, 17);
    c.stroke();
    c.beginPath();
    c.moveTo(11, -4.4);
    c.quadraticCurveTo(19, -8.4, 27.5, -2.4);
    c.quadraticCurveTo(19, -0.8, 11, -1.4);
    c.closePath();
    c.fillStyle = '#040a14';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = O;
    c.lineWidth = 2;
    c.stroke();
    c.beginPath();
    c.moveTo(11.5, -12);
    c.quadraticCurveTo(14, -21, 25, -19.5 + Math.sin(tm * 2 + r * 9) * 0.6);
    c.quadraticCurveTo(19, -15.5, 22.5, -9.5);
    c.quadraticCurveTo(17, -13.5, 12.5, -9);
    c.closePath();
    paint(c, brass(c, 12, -20, 24, -9), '#5c3a0c', 0.8);
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(-22, 0.6);
        c.quadraticCurveTo(-6, -2.2, 8, 0.4);
      },
      CY,
      p,
      1.2,
    );
    glow(c, 2, 3.5, 6, CY, 0.45 + 0.4 * p);
    blob(c, 2, 3.5, 2, 2.6, '#effeff', '#1f6a8a', 0.5);
    blob(c, -3, -11, 9, 1.7, 'rgba(255,255,255,0.4)');
    rivet(c, 12, -7.5, 0.85);
    rivet(c, 12.6, 7.5, 0.85);
    visorEye(c, 20, -3.6, 4.6, 1.45, CY, tm, r, -0.14);
    c.save();
    c.translate(6, 6);
    c.rotate(0.4 + Math.sin(tm * 2.6 + r * 9) * 0.12);
    c.beginPath();
    c.moveTo(1, -1.4);
    c.quadraticCurveTo(-8, 2.4, -23, 8);
    c.quadraticCurveTo(-8, 5.6, 0.5, 2.8);
    c.closePath();
    paint(
      c,
      metal(c, 0, -1, -20, 8, '#ffffff', '#a9bdd0', '#42586e'),
      '#0b1420',
      0.9,
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(-9, 4);
        c.lineTo(-22, 7.8);
      },
      CY,
      p,
      0.55,
    );
    c.restore();
    c.beginPath();
    c.moveTo(30, -3.8);
    c.lineTo(60, -1.6);
    c.lineTo(66, 0.4);
    c.lineTo(60, 2.4);
    c.lineTo(30, 4.6);
    c.closePath();
    paint(
      c,
      metal(c, 0, -3.8, 0, 4.6, '#ffffff', '#c4d2dc', '#5a7088'),
      '#0b1420',
      1.1,
    );
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(31, 4.4);
        c.lineTo(60, 2.4);
        c.lineTo(66, 0.4);
      },
      CY,
      p,
      0.8,
    );
    c.strokeStyle = 'rgba(70,96,122,0.85)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(32, 0.4);
    c.lineTo(52, 0.4);
    c.stroke();
    for (const x of [36, 42, 48]) {
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(x, -1.2);
          c.lineTo(x + 2, 0.4);
          c.lineTo(x, 2);
        },
        CY,
        p,
        0.4,
      );
    }
    const gx = 31 + ((tm * 16 + r * 30) % 44);
    if (gx < 64) {
      glow(c, gx, 0.3, 3.4, '255,255,255', 0.95);
    }
    c.beginPath();
    c.moveTo(28.5, -4);
    c.lineTo(30, -12);
    c.quadraticCurveTo(32.5, -11, 32.4, -4);
    c.lineTo(32.4, 4.8);
    c.quadraticCurveTo(32.5, 12, 30, 13);
    c.lineTo(28.5, 5);
    c.closePath();
    paint(c, brass(c, 28, -12, 33, 13), '#5c3a0c', 0.9);
    glow(c, 30.6, 0.4, 4, GOLD, 0.55 + 0.35 * p);
    blob(c, 30.6, 0.4, 1.4, 1.9, '#fff6c8', '#7a5212', 0.5);
  },

  deeplight(c, tm, r, mood) {
    const D = ['#6a5a94', '#2c2346', '#0b0814', '#3a2f5c'];
    const O = '#06040c';
    const RIM = '#a894e8';
    const p = 0.5 + 0.5 * Math.sin(tm * 1.8 + r * 5);
    const bob = Math.sin(tm * 1.1 + r * 9) * 1.4;
    c.save();
    c.translate(0, bob);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const lx = 27 + Math.sin(tm * 1.3 + r * 9) * 1.5;
    const ly = -14 + Math.cos(tm * 1.3 + r * 9) * 0.8;
    glow(c, lx, ly, 22, DEEPLIGHT, 0.12 + 0.1 * p);
    const wv = Math.sin(tm * 2 + r * 9);
    c.beginPath();
    c.moveTo(-17, -2);
    c.lineTo(-27, -12 + wv * 2);
    c.lineTo(-25, -6 + wv);
    c.lineTo(-31, -4 + wv * 2);
    c.lineTo(-26, 0 + wv);
    c.lineTo(-31, 5 + wv * 2);
    c.lineTo(-25, 6 + wv);
    c.lineTo(-27, 12 + wv * 2);
    c.lineTo(-17, 3);
    c.closePath();
    paint(
      c,
      metal(c, -31, -12, -17, 12, '#4a3f6e', '#241d38', '#0b0814'),
      O,
      1.2,
    );
    const sp = [
      [-12, -12, 9],
      [-6.5, -15, 12],
      [-0.5, -16, 13],
      [5, -15, 10],
    ];
    sp.forEach((s, i) => {
      c.beginPath();
      c.moveTo(s[0] - 2.4, s[1] + 1.8);
      c.lineTo(s[0] - 5.5 + Math.sin(tm * 1.5 + i) * 0.5, s[1] - s[2]);
      c.lineTo(s[0] + 2.4, s[1] + 1.4);
      c.closePath();
      paint(
        c,
        metal(c, s[0], s[1] - s[2], s[0], s[1], RIM, D[1], D[2]),
        O,
        0.8,
      );
    });
    c.beginPath();
    c.moveTo(-17, -3);
    c.bezierCurveTo(-18, -17, 8, -21, 15, -6);
    c.lineTo(21, -3);
    c.lineTo(14, 1);
    c.lineTo(22, 6.5);
    c.bezierCurveTo(14, 15, -12, 16, -17, 3);
    c.closePath();
    paint(c, metal(c, -10, -18, 6, 14, D[0], D[1], D[2]), O, 1.8);
    c.beginPath();
    c.moveTo(14.5, 0.6);
    c.lineTo(21, -3);
    c.lineTo(15, -5);
    c.quadraticCurveTo(10, -2, 14.5, 0.6);
    c.closePath();
    c.beginPath();
    c.moveTo(14, 1);
    c.lineTo(21, -3);
    c.quadraticCurveTo(25, 1, 22, 6.5);
    c.closePath();
    c.fillStyle = '#030206';
    c.fill();
    glow(c, 19, 1.5, 5, DEEPLIGHT, 0.4 + 0.3 * p);
    c.fillStyle = '#e8e2f6';
    c.strokeStyle = '#3a3050';
    c.lineWidth = 0.4;
    for (let i = 0; i < 4; i++) {
      const tx = 15.5 + i * 1.6;
      const ty = -2.6 + i * -0.1;
      c.beginPath();
      c.moveTo(tx - 0.6, ty + 0.6 - i * 0.35);
      c.lineTo(tx + 0.3, ty + 3 - i * 0.3);
      c.lineTo(tx + 0.9, ty + 0.2 - i * 0.35);
      c.closePath();
      c.fill();
      c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const tx = 15 + i * 1.8;
      const ty = 3.4 + i * 0.75;
      c.beginPath();
      c.moveTo(tx - 0.7, ty);
      c.lineTo(tx + 0.1, ty - 3.2);
      c.lineTo(tx + 0.9, ty - 0.3);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.save();
    c.beginPath();
    c.moveTo(-17, -3);
    c.bezierCurveTo(-18, -17, 8, -21, 15, -6);
    c.lineTo(14, 1);
    c.lineTo(22, 6.5);
    c.bezierCurveTo(14, 15, -12, 16, -17, 3);
    c.closePath();
    c.clip();
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 1.2;
    for (const x of [-10, -4, 2]) {
      c.beginPath();
      c.moveTo(x, -16);
      c.quadraticCurveTo(x + 4, -2, x, 14);
      c.stroke();
    }
    c.restore();
    for (const x of [-10, -4, 2]) {
      seam(
        c,
        () => {
          c.beginPath();
          c.moveTo(x + 1.6, -9);
          c.quadraticCurveTo(x + 3.7, -2, x + 2.2, 6);
        },
        DEEPLIGHT,
        p,
        0.7,
      );
    }
    c.beginPath();
    c.moveTo(-3, 10);
    c.bezierCurveTo(4, 16, 12, 13, 19, 7.5);
    c.lineTo(17, 6);
    c.bezierCurveTo(10, 10, 3, 11, -3, 8);
    c.closePath();
    paint(c, metal(c, 0, 6, 0, 14, '#8a7ab4', '#3a2f5c', '#0b0814'), O, 0.8);
    blob(c, -6, -12, 7, 2, 'rgba(200,185,255,0.3)');
    for (const s of [0, 1]) {
      c.beginPath();
      c.moveTo(4 - s * 4, -13 + s);
      c.quadraticCurveTo(-6 - s * 6, -22 - s * 2, -18 - s * 4, -21 + s * 3);
      c.quadraticCurveTo(-8 - s * 5, -18, 0 - s * 3, -10 + s);
      c.closePath();
      paint(
        c,
        metal(c, 0, -10, -18, -22, '#d8d0ee', '#7a6ca0', '#2a2440'),
        O,
        0.9,
      );
    }
    c.beginPath();
    c.moveTo(3, -10.5);
    c.quadraticCurveTo(9, -13, 15, -6.5);
    c.quadraticCurveTo(9, -8, 3, -7.6);
    c.closePath();
    c.fillStyle = '#030206';
    c.fill();
    visorEye(c, 10.4, -8.6, 3.3, 1.1, DEEPLIGHT, tm, r, 0.25);
    c.save();
    c.translate(-2, 5);
    c.rotate(0.5 + Math.sin(tm * 1.6 + r * 9) * 0.15);
    c.beginPath();
    c.moveTo(0, -1.5);
    c.quadraticCurveTo(-6, 2, -13, 2);
    c.lineTo(-10.5, 4);
    c.lineTo(-13.5, 6.5);
    c.lineTo(-9.5, 7);
    c.lineTo(-10.5, 9.5);
    c.quadraticCurveTo(-4, 6, 1, 2);
    c.closePath();
    paint(c, 'rgba(80,64,130,0.85)', O, 0.8);
    c.restore();
    limb(
      c,
      () => {
        c.beginPath();
        c.moveTo(6, -15);
        c.quadraticCurveTo(14, -30, lx, ly - 8);
      },
      O,
      '#4a3f6e',
      1.6,
    );
    c.strokeStyle = '#2a2236';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(lx, ly - 8);
    c.lineTo(lx, ly - 4.6);
    c.stroke();
    glow(c, lx, ly, 9, DEEPLIGHT, 0.55 + 0.35 * p);
    blob(c, lx, ly, 3, 3.4, lamp(DEEPLIGHT));
    blob(c, lx - 0.8, ly - 1, 1.2, 1.4, '#fbffe8');
    c.strokeStyle = '#1a1424';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(lx - 3.6, ly - 4.4);
    c.lineTo(lx + 3.6, ly - 4.4);
    c.moveTo(lx - 3.6, ly + 4.4);
    c.lineTo(lx + 3.6, ly + 4.4);
    for (const x of [-3.6, 0, 3.6]) {
      c.moveTo(lx + x, ly - 4.4);
      c.quadraticCurveTo(lx + x * 1.35, ly, lx + x, ly + 4.4);
    }
    c.stroke();
    c.beginPath();
    c.moveTo(lx - 1.4, ly + 4.4);
    c.lineTo(lx, ly + 6.6);
    c.lineTo(lx + 1.4, ly + 4.4);
    c.closePath();
    c.fillStyle = '#1a1424';
    c.fill();
    c.restore();
  },
};

// Every form as the painter calls it. A sleeping one slumps: a walker settles onto its feet,
// a swimmer sinks a little nose down, and everything about it moves slower.
const RESIDENT_DRAW = {};
for (const id of Object.keys(FORM)) {
  RESIDENT_DRAW[id] = (c, tm, r, mood) => {
    const awake = mood === undefined ? 1 : Math.max(0, Math.min(1, mood));
    lit = 0.3 + 0.7 * awake;
    asleep = awake < 0.5;
    c.save();
    if (asleep && FORM_BY_ID[id].swim) {
      c.translate(0, 2);
      c.rotate(0.07);
    } else if (asleep) {
      c.scale(1.03, 0.94);
    }
    FORM[id](c, asleep ? tm * 0.35 : tm, r, awake);
    c.restore();
    lit = 1;
    asleep = false;
  };
}

// How big each form is drawn in the pool, as art.js's creatures are put at u times a size
// (a goby at 1.2): a goby's length is one, and each form is sized to its length in gobies.
const RESIDENT_SCALE = {
  rivetroe: 0.95,
  scutlet: 1.15,
  pincerpage: 1.35,
  finling: 1.35,
  bulwark: 1.4,
  lanceprawn: 1.3,
  bladefin: 1.35,
  castellan: 1.45,
  halberd: 1.35,
  sabre: 1.15,
  reefwall: 1.4,
  barbican: 1.45,
  stormfist: 1.45,
  thornlance: 1.45,
  tidecleaver: 1.3,
  deeplight: 1.55,
};

// How far each form reaches to either side of its middle, in its own units, at its widest: the
// painter keeps the residents on the sand that far apart.
const RESIDENT_HALF = {
  rivetroe: 15,
  scutlet: 18,
  pincerpage: 28,
  finling: 18,
  bulwark: 31,
  lanceprawn: 42,
  bladefin: 25,
  castellan: 35,
  halberd: 42,
  sabre: 55,
  reefwall: 44,
  barbican: 40,
  stormfist: 36,
  thornlance: 58,
  tidecleaver: 67,
  deeplight: 35,
};

// Where each form sits in an 88 by 88 picture of itself: x, y, scale. A long form is drawn big
// enough to read, its blade or pike running off the right edge.
const RESIDENT_ICON_AT = {
  rivetroe: [45, 76, 1.88],
  scutlet: [47, 48, 2.53],
  pincerpage: [38, 75, 1.7],
  finling: [45, 50, 2.47],
  bulwark: [43, 70, 1.39],
  lanceprawn: [50, 53, 1.24],
  bladefin: [49, 51, 1.7],
  castellan: [42, 68, 1.26],
  halberd: [42, 68, 1.04],
  sabre: [48, 49, 1.22],
  reefwall: [43, 71, 0.99],
  barbican: [44, 65, 1.09],
  stormfist: [40, 76, 1.15],
  thornlance: [39, 63, 1.43],
  tidecleaver: [50, 56, 1.17],
  deeplight: [41, 54, 1.2],
};

// As art.js's put, but a resident does not fade when it sleeps: its own drawing shows it.
const STILL = {rivetroe: 1};
function putResident(c, id, x, y, scale, dir, tm, r, mood, shadow, stretch) {
  c.save();
  c.translate(x, y);
  if (shadow) {
    blob(c, 0, 1.5 * scale, 11 * scale, 2.6 * scale, 'rgba(40,30,10,0.16)');
  }
  c.scale(scale * dir, scale);
  const breath = STILL[id] ? 0 : Math.sin(tm * 2.4 + r * 20) * 0.035;
  const k = stretch || 1;
  c.scale(k * (1 + breath), (1 - breath) / k);
  RESIDENT_DRAW[id](c, tm, r, mood);
  c.restore();
}

// The skin a resident leaves on the sand when it molts: a pale, split husk, a little bigger for
// each stage it was. stage is the stage molted out of (1 to 4); fade runs from 1 to 0.
function drawMoltShell(c, tm, r, stage, fade) {
  const k = 0.85 + 0.13 * stage;
  const tip = Math.sin(r * 17) * 0.08;
  c.save();
  c.globalAlpha *= Math.max(0, Math.min(1, fade));
  c.scale(k, k);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  blob(c, 0, 0.4, 14, 2.4, 'rgba(10,25,35,0.14)');
  c.strokeStyle = 'rgba(150,180,195,0.7)';
  c.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.moveTo(s * (6 + j * 3), -2);
      c.lineTo(s * (11 + j * 3), -4.5 + j);
      c.lineTo(s * (13 + j * 3.5), -0.4);
      c.stroke();
    }
  }
  // the inside of the husk, seen through the split
  c.beginPath();
  c.moveTo(-11, -0.5);
  c.bezierCurveTo(-12, -17, 12, -17, 11, -0.5);
  c.closePath();
  paint(c, 'rgba(60,84,98,0.45)');
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 0.8, 0);
    c.rotate(s * (0.12 + tip));
    c.beginPath();
    c.moveTo(s * 12, -0.5);
    c.bezierCurveTo(s * 13.5, -12, s * 7, -17, s * 0.6, -16.5);
    c.lineTo(s * 2.4, -13);
    c.lineTo(s * 0.4, -10);
    c.lineTo(s * 2.6, -6.6);
    c.lineTo(s * 0.6, -3.4);
    c.lineTo(s * 1.8, -0.4);
    c.closePath();
    paint(c, 'rgba(222,240,248,0.72)', 'rgba(96,126,146,0.95)', 1);
    // the empty visor band and an eye hole
    c.beginPath();
    c.moveTo(s * 2.2, -11.6);
    c.quadraticCurveTo(s * 8, -12.6, s * 12.4, -10.2);
    c.lineTo(s * 12.8, -7.4);
    c.quadraticCurveTo(s * 8, -9.4, s * 2.6, -8.4);
    c.closePath();
    paint(c, 'rgba(150,176,192,0.6)');
    blob(c, s * 6.4, -10, 1.6, 0.9, 'rgba(30,48,60,0.7)');
    c.strokeStyle = 'rgba(96,126,146,0.6)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(s * 11.5, -4);
    c.quadraticCurveTo(s * 7, -5.6, s * 2.4, -5);
    c.stroke();
    blob(c, s * 6.5, -14, 2.6, 1, 'rgba(255,255,255,0.7)');
    c.restore();
  }
  c.restore();
}

// Cracks over the Rivetroe as it warms, light showing through them; p is its warmth, 0 to 1,
// and the painter starts calling at a half. Drawn in the egg's own place, rocking with it.
const CRACKS = [
  [
    [-1, -28],
    [-3, -24],
    [0, -21.5],
    [-2.5, -18.5],
  ],
  [
    [6, -25.5],
    [4, -22.5],
    [6.5, -20.5],
    [5, -18],
  ],
  [
    [-8.5, -22],
    [-6, -20.5],
    [-7.5, -18.5],
  ],
  [
    [9.5, -19],
    [7.5, -16.5],
    [9, -14.5],
    [7, -11.5],
    [8.6, -9.5],
  ],
  [
    [-10, -12],
    [-7.5, -10],
    [-9, -7.5],
    [-6.5, -5],
  ],
];
function drawEggCracks(c, tm, r, p) {
  const k = Math.max(0, Math.min(1, (p - 0.5) / 0.5));
  const n = 1 + Math.floor(k * (CRACKS.length - 0.01));
  const pulse = 0.5 + 0.5 * Math.sin(tm * (3 + k * 5) + r * 5);
  c.save();
  c.translate(0, -1);
  c.rotate(Math.sin(tm * 1.3 + r * 9) * 0.07);
  glow(c, 0, -16, 12 + k * 10, CY, (0.1 + 0.25 * k) * (0.6 + 0.4 * pulse));
  for (let i = 0; i < n; i++) {
    const line = CRACKS[i];
    c.strokeStyle = '#10202c';
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(line[0][0], line[0][1]);
    for (const q of line.slice(1)) {
      c.lineTo(q[0], q[1]);
    }
    c.stroke();
    seam(
      c,
      () => {
        c.beginPath();
        c.moveTo(line[0][0], line[0][1]);
        for (const q of line.slice(1)) {
          c.lineTo(q[0], q[1]);
        }
      },
      CY,
      pulse,
      0.55 + 0.35 * k,
    );
  }
  c.restore();
}

// A resident's own picture, as art.js's icon88.
function residentIcon88(c, formId, mood) {
  const a = RESIDENT_ICON_AT[formId];
  putResident(
    c,
    formId,
    a[0],
    a[1],
    a[2],
    1,
    0.5,
    ICON,
    mood === undefined ? 1 : mood,
    false,
  );
}

export {
  RESIDENT_DRAW,
  RESIDENT_SCALE,
  RESIDENT_HALF,
  RESIDENT_ICON_AT,
  putResident,
  drawMoltShell,
  drawEggCracks,
  residentIcon88,
};
