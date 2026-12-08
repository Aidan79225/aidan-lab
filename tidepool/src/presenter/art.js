// Little Tide Pool — everything that is drawn: the creatures and the static layers of the scene.
// One style throughout: chunky shapes, a darker outline of the same hue, a soft highlight, big eyes.
const TAU = Math.PI * 2;
const rnd = seed => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function paint(c, fill, stroke, lw) {
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = (lw || 1.4) + 0.3;
    c.stroke();
  }
}
function blob(c, x, y, rx, ry, fill, stroke, lw) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  paint(c, fill, stroke, lw);
}
function grad(c, x0, y0, x1, y1, a, b) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}
// A smile when fed, a small worried mouth when not.
function smile(c, x, y, r, mood) {
  c.strokeStyle = '#26323a';
  c.lineWidth = 1.1;
  c.lineCap = 'round';
  c.beginPath();
  if (mood === undefined || mood >= 0.6) {
    c.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI);
  } else {
    c.arc(x, y + r * 1.5, r * 0.8, 1.2 * Math.PI, 1.8 * Math.PI);
  }
  c.stroke();
}
const blush = (c, x, y, q) =>
  blob(c, x, y, q, q * 0.6, 'rgba(255,120,150,0.45)');

// An eye that blinks now and then, and droops when its owner is hungry.
function eye(c, x, y, r, tm, seed, mood, lid) {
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
  if (mood < 0.999) {
    c.beginPath();
    c.arc(x, y, r + 0.3, Math.PI * 1.08, Math.PI * 1.92);
    c.closePath();
    paint(c, lid, '#26323a', 0.8);
  }
}

// Individuals of a kind come in a few colours. The first is the usual one, and the most common;
// icons pass ICON as their seed so they always show it.
const ICON = 0.3;
function pick(r, list) {
  const k = r === ICON ? 0 : Math.floor(rnd(r * 53.3) * (list.length + 2));
  return list[k < list.length ? k : 0];
}

// Local units: feet (or centre, for swimmers) at 0,0, facing right.
const DRAW = {
  algae(c, tm, r) {
    c.lineJoin = 'round';
    for (let k = 0; k < 4; k++) {
      const bx = (k - 1.5) * 4.5;
      const h = 20 + rnd(r * 9 + k) * 16;
      const sway = Math.sin(tm * 1.2 + r * 9 + k * 1.7) * 5;
      const w = 3.2;
      c.beginPath();
      c.moveTo(bx - w, 0);
      c.quadraticCurveTo(bx - w + sway * 0.2, -h * 0.55, bx + sway, -h);
      c.quadraticCurveTo(bx + w + sway * 0.5, -h * 0.5, bx + w, 0);
      c.closePath();
      paint(c, k % 2 ? '#2f9a52' : '#55bd75', '#1b6b3b', 1.1);
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(bx, -1);
      c.quadraticCurveTo(bx + sway * 0.3, -h * 0.5, bx + sway * 0.9, -h + 4);
      c.stroke();
    }
  },
  barnacle(c, tm, r, mood) {
    const cone = () => {
      c.beginPath();
      c.moveTo(-8, 0);
      c.quadraticCurveTo(-6, -6, -3.5, -10);
      c.lineTo(3.5, -10);
      c.quadraticCurveTo(6, -6, 8, 0);
      c.closePath();
      paint(c, grad(c, -8, 0, 8, 0, '#f4eedc', '#cfc6ad'), '#857c66', 1.2);
      c.strokeStyle = 'rgba(133,124,102,0.55)';
      c.lineWidth = 0.9;
      for (const x of [-4.4, 0, 4.4]) {
        c.beginPath();
        c.moveTo(x, -1);
        c.lineTo(x * 0.5, -9);
        c.stroke();
      }
      if (mood > 0.5) {
        c.strokeStyle = '#f6b98a';
        c.lineWidth = 1;
        c.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const w = Math.sin(tm * 5 + i + r * 9) * 1.5;
          c.beginPath();
          c.moveTo(i * 1.2, -10);
          c.quadraticCurveTo(i * 3, -14, i * 4 + w, -16);
          c.stroke();
        }
      }
      blob(c, 0, -10, 3.5, 1.7, '#3d372d');
    };
    c.save();
    c.translate(8.5, 0);
    c.scale(0.6, 0.6);
    cone();
    c.restore();
    cone();
  },
  snail(c, tm, r, mood) {
    const P = pick(r, [
      ['#ffc27a', '#cc6a2c', '#7c3d17'],
      ['#ffd0e0', '#d9668f', '#7a2f4c'],
      ['#bfeee0', '#3da58c', '#1c5c4c'],
    ]);
    c.lineJoin = 'round';
    c.strokeStyle = '#b58f62';
    c.lineWidth = 1.8;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(10, -5);
    c.lineTo(12.5, -12);
    c.moveTo(7, -5);
    c.lineTo(8, -12);
    c.stroke();
    c.beginPath();
    c.moveTo(-9, 0);
    c.quadraticCurveTo(-10, -5, -3, -5);
    c.lineTo(8, -5);
    c.quadraticCurveTo(14, -5, 13, -1);
    c.quadraticCurveTo(12, 0, 9, 0);
    c.closePath();
    paint(c, '#f6e0b8', '#a9825a', 1.2);
    const g = c.createRadialGradient(-3, -14, 1, -1, -11, 9);
    g.addColorStop(0, P[0]);
    g.addColorStop(1, P[1]);
    blob(c, -1, -11, 8, 8, g, P[2], 1.3);
    c.strokeStyle = P[2];
    c.lineWidth = 1.2;
    c.beginPath();
    for (let a = 0; a <= 11; a += 0.4) {
      const q = 6.2 - a * 0.5;
      c.lineTo(-1 + Math.cos(a) * q, -11 + Math.sin(a) * q);
    }
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(-1, -11, 6.3, Math.PI * 1.15, Math.PI * 1.6);
    c.stroke();
    eye(c, 13, -13.5, 2.7, tm, r, mood, '#f6e0b8');
    eye(c, 7.6, -13.5, 2.7, tm, r, mood, '#f6e0b8');
    smile(c, 10.5, -4.6, 1.6, mood);
    blush(c, 7, -2.6, 1.3);
  },
  crab(c, tm, r, mood) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const s of [-1, 1]) {
      c.strokeStyle = '#a8301f';
      c.lineWidth = 2.2;
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.moveTo(s * 8, -6 + j * 1.5);
        c.quadraticCurveTo(
          s * (14 + j),
          -9 + j * 2,
          s * (15 + j * 1.5),
          -1 + Math.sin(tm * 8 + j * 2 + r * 9) * 1.5,
        );
        c.stroke();
      }
      // now and then a crab lifts one claw and waves it
      const wave =
        s > 0 ? Math.max(0, Math.sin(tm * 0.6 + r * 40) - 0.8) / 0.2 : 0;
      const cy = -18 + Math.sin(tm * 2 + r * 9 + s) * 0.8 - wave * 5;
      const cxx = s * 14 + Math.sin(tm * 12) * wave * 2;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(s * 8, -11);
      c.lineTo(cxx - s, cy + 2);
      c.stroke();
      blob(c, cxx, cy, 4.8, 4.4, '#ff7257', '#8f2618', 1.2);
      c.strokeStyle = '#8f2618';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(cxx, cy);
      c.lineTo(cxx + s * 3, cy - 4);
      c.stroke();
    }
    blob(
      c,
      0,
      -8,
      11.5,
      7.5,
      grad(c, 0, -15, 0, -1, '#ff8366', '#dc4630'),
      '#8f2618',
      1.4,
    );
    blob(c, -3.5, -11.8, 4.5, 1.8, 'rgba(255,255,255,0.32)');
    c.strokeStyle = '#8f2618';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-3.6, -14.5);
    c.lineTo(-4, -18);
    c.moveTo(3.6, -14.5);
    c.lineTo(4, -18);
    c.stroke();
    eye(c, -4.2, -19.5, 3.3, tm, r, mood, '#ff8366');
    eye(c, 4.2, -19.5, 3.3, tm, r, mood, '#ff8366');
    smile(c, 0, -8.5, 3, mood);
    blush(c, -6.5, -7, 1.9);
    blush(c, 6.5, -7, 1.9);
  },
  anemone(c, tm, r, mood) {
    const P = pick(r, [
      ['#a23a70', '#ff9ccb', '#f285b6', '#d95a96'],
      ['#2f7a4c', '#9be7a8', '#7fd494', '#4fb372'],
      ['#5a3da0', '#c9a8ff', '#b08ef2', '#8a66d6'],
    ]);
    c.lineCap = 'round';
    const tips = [];
    for (const pass of [
      [P[0], 4.8],
      [P[1], 3.2],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.3;
        const sway = Math.sin(tm * 1.6 + i * 0.9 + r * 9) * 3;
        const tx = Math.sin(a) * 15 + sway;
        const ty = -12 - Math.cos(a) * 14;
        c.beginPath();
        c.moveTo((i - 4) * 1.4, -12);
        c.quadraticCurveTo(Math.sin(a) * 8, -20, tx, ty);
        c.stroke();
        if (pass[1] < 4) {
          tips.push([tx, ty]);
        }
      }
    }
    for (const p of tips) {
      blob(c, p[0], p[1], 2, 2, '#ffe3f1');
    }
    c.beginPath();
    c.moveTo(-7, 0);
    c.quadraticCurveTo(-8.5, -7, -6, -13);
    c.lineTo(6, -13);
    c.quadraticCurveTo(8.5, -7, 7, 0);
    c.closePath();
    paint(c, grad(c, -7, 0, 7, 0, P[2], P[3]), P[0], 1.3);
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-3, -2);
    c.lineTo(-2.6, -11);
    c.stroke();
    blob(c, 0, -13, 6, 1.9, '#c44a86');
    blob(c, -2.4, -7.5, 0.95, 1.15, '#3a1830');
    blob(c, 2.4, -7.5, 0.95, 1.15, '#3a1830');
    blob(c, -2.1, -7.9, 0.35, 0.35, '#fff');
    blob(c, 2.7, -7.9, 0.35, 0.35, '#fff');
    smile(c, 0, -6.3, 1.5, mood);
    blush(c, -4.4, -5.4, 1.2);
    blush(c, 4.4, -5.4, 1.2);
  },
  goby(c, tm, r, mood) {
    const P = pick(r, [
      ['#ffe98f', '#f1c351', '#e7b441'],
      ['#d6eeff', '#8fc4ee', '#6aa6d8'],
    ]);
    const wag = Math.sin(tm * 9 + r * 9) * 2.2;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-9, 0);
    c.lineTo(-17, -6 + wag);
    c.quadraticCurveTo(-14, wag, -17, 6 + wag);
    c.closePath();
    paint(c, P[2], '#8a6a1e', 1.1);
    c.beginPath();
    c.moveTo(-5, -4);
    c.quadraticCurveTo(0, -11, 5, -4.5);
    c.closePath();
    paint(c, P[2], '#8a6a1e', 1.1);
    c.beginPath();
    c.moveTo(11, 0);
    c.bezierCurveTo(9, -6.5, -4, -6.5, -10, -1.5);
    c.lineTo(-10, 1.5);
    c.bezierCurveTo(-4, 6.5, 9, 6, 11, 0);
    c.closePath();
    paint(c, grad(c, 0, -6, 0, 6, P[0], P[1]), '#8a6a1e', 1.3);
    blob(c, 1, 2.4, 6, 1.9, 'rgba(255,250,220,0.7)');
    c.strokeStyle = 'rgba(150,105,30,0.55)';
    c.lineWidth = 1.3;
    for (const x of [-6, -2.5, 1]) {
      c.beginPath();
      c.moveTo(x, -4);
      c.quadraticCurveTo(x - 1.2, -1, x, 1);
      c.stroke();
    }
    c.save();
    c.translate(2.5, 2);
    c.rotate(0.5);
    blob(c, 0, 0, 2.8, 1.5, P[2], '#8a6a1e', 0.8);
    c.restore();
    eye(c, 6, -1.6, 3.1, tm, r, mood, P[0]);
    blush(c, 5.5, 2.4, 1.5);
  },
  starfish(c, tm, r, mood) {
    const P = pick(r, [
      ['#ffc070', '#f07f2c', '#b85a14'],
      ['#ffb3c8', '#e85a8a', '#a52d58'],
      ['#d9c2ff', '#9a6fe0', '#5b3a96'],
    ]);
    c.save();
    c.translate(0, -7);
    c.rotate((r - 0.5) * 0.7);
    c.lineJoin = 'round';
    const pt = (i, q) => [
      Math.sin((i * Math.PI) / 5) * q,
      -Math.cos((i * Math.PI) / 5) * q,
    ];
    c.beginPath();
    let p = pt(0, 11);
    c.moveTo(p[0], p[1]);
    for (let i = 1; i <= 9; i += 2) {
      const a = pt(i, 4.2);
      const b = pt(i + 1, 11);
      c.quadraticCurveTo(a[0], a[1], b[0], b[1]);
    }
    c.closePath();
    const g = c.createRadialGradient(0, 0, 1, 0, 0, 11);
    g.addColorStop(0, P[0]);
    g.addColorStop(1, P[1]);
    paint(c, g, P[2], 1.5);
    for (let i = 0; i < 10; i += 2) {
      p = pt(i, 6.5);
      blob(c, p[0], p[1], 0.9, 0.9, '#ffe1b0');
      p = pt(i, 8.8);
      blob(c, p[0], p[1], 0.6, 0.6, '#ffe1b0');
    }
    eye(c, -2.4, -0.6, 2.1, tm, r, mood, P[0]);
    eye(c, 2.4, -0.6, 2.1, tm, r, mood, P[0]);
    smile(c, 0, 1.2, 1.7, mood);
    blush(c, -4.4, 1.6, 1.1);
    blush(c, 4.4, 1.6, 1.1);
    c.restore();
  },
  octopus(c, tm, r, mood) {
    c.lineCap = 'round';
    for (const pass of [
      ['#5b3a96', 5.2],
      ['#a884ea', 3.6],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 6; i++) {
        const bx = (i - 2.5) * 3.2;
        const w = Math.sin(tm * 2 + i * 1.3 + r * 9) * 3.5;
        c.beginPath();
        c.moveTo(bx, 4);
        c.bezierCurveTo(
          bx * 1.8 - w,
          11,
          bx * 2.6 + w,
          16,
          bx * 2.2 - w * 0.8,
          22,
        );
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(-10, 6);
    c.bezierCurveTo(-14, -8, -8, -18, 0, -18);
    c.bezierCurveTo(8, -18, 14, -8, 10, 6);
    c.quadraticCurveTo(0, 9.5, -10, 6);
    c.closePath();
    paint(c, grad(c, 0, -18, 0, 8, '#c9aaf8', '#9a72de'), '#5b3a96', 1.5);
    blob(c, -4.5, -12, 3.6, 2, 'rgba(255,255,255,0.36)');
    for (const s of [
      [5, -13, 1.3],
      [7.5, -9.5, 0.9],
      [3, -15.5, 0.8],
    ]) {
      blob(c, s[0], s[1], s[2], s[2], 'rgba(110,75,180,0.55)');
    }
    blush(c, -7.6, 3.4, 1.9);
    blush(c, 7.6, 3.4, 1.9);
    eye(c, -4.3, -0.5, 3.7, tm, r, mood, '#c9aaf8');
    eye(c, 4.3, -0.5, 3.7, tm, r, mood, '#c9aaf8');
    smile(c, 0, 3, 2.2, mood);
  },
  lobster(c, tm, r, mood) {
    const P = pick(r, [
      ['#f0684e', '#c23a26', '#7a1d12', '#ff9a7c'],
      ['#6fa8e8', '#3566b8', '#1c376e', '#a9cdf6'],
    ]); // one in a few is blue
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = P[2];
    c.lineWidth = 1.8;
    for (let j = 0; j < 4; j++) {
      const x = -5 + j * 3.4;
      const w = Math.sin(tm * 7 + j * 1.6 + r * 9) * 1.5;
      c.beginPath();
      c.moveTo(x, -4);
      c.lineTo(x + w, 0);
      c.stroke();
    }
    const curl = Math.sin(tm * 1.4 + r * 9) * 1.3;
    c.beginPath();
    c.moveTo(-18, -6 + curl);
    c.lineTo(-25, -12 + curl);
    c.quadraticCurveTo(-23, -6 + curl, -25, 0 + curl);
    c.closePath();
    paint(c, P[3], P[2], 1.1);
    for (let i = 3; i >= 0; i--) {
      blob(
        c,
        -7 - i * 3.5,
        -6.5 + (curl * i) / 3,
        3.7,
        5.2 - i * 0.7,
        grad(c, 0, -12, 0, -1, P[0], P[1]),
        P[2],
        1.1,
      );
    }
    c.strokeStyle = P[1];
    c.lineWidth = 1.1;
    for (const s of [0, 1]) {
      c.beginPath();
      c.moveTo(9, -11);
      c.quadraticCurveTo(
        15,
        -22 - s * 4,
        22 + Math.sin(tm * 2 + s * 2 + r * 9) * 2,
        -19 - s * 6,
      );
      c.stroke();
    }
    for (const s of [0, 1]) {
      // one claw held high, one low
      const snap = s
        ? Math.max(0, Math.sin(tm * 0.7 + r * 30) - 0.85) / 0.15
        : 0;
      const cy = -3.5 - s * 9 + Math.sin(tm * 2 + s * 2 + r * 9) * 0.8;
      const cxx = 16 - s * 1.5;
      c.strokeStyle = P[2];
      c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(7, -7);
      c.lineTo(cxx - 4, cy);
      c.stroke();
      c.save();
      c.translate(cxx, cy);
      c.rotate(-0.25 * s);
      c.beginPath();
      c.moveTo(-4, 0);
      c.quadraticCurveTo(-1, -4.6 - snap, 6.5, -1.6 - snap * 1.5);
      c.lineTo(2, 0);
      c.lineTo(6.5, 2.2);
      c.quadraticCurveTo(-1, 4.4, -4, 0);
      c.closePath();
      paint(c, P[0], P[2], 1.2);
      c.restore();
    }
    blob(c, 2, -7.5, 9.5, 6.6, grad(c, 0, -14, 0, -1, P[0], P[1]), P[2], 1.4);
    blob(c, -1, -11, 4.4, 1.6, 'rgba(255,255,255,0.3)');
    c.strokeStyle = P[2];
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(4.5, -13);
    c.lineTo(4.5, -16);
    c.moveTo(9.5, -12);
    c.lineTo(10, -15);
    c.stroke();
    eye(c, 4.5, -17.2, 2.9, tm, r, mood, P[0]);
    eye(c, 10.4, -16.2, 2.9, tm, r, mood, P[0]);
    smile(c, 7.5, -7, 2.2, mood);
    blush(c, 3, -5.6, 1.7);
  },
  eel(c, tm, r, mood) {
    const P = pick(r, [
      ['#dfe66a', '#a9ba3c', '#4e5a14'],
      ['#8fe0d2', '#3fa69c', '#1b5450'],
    ]);
    const N = 26;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      pts.push([
        4 - k * 36,
        Math.sin(tm * 3 + r * 9 - k * 5.5) * 5 * k,
        6.3 - k * 4.3,
      ]);
    }
    for (let i = N; i > 2; i -= 2) {
      blob(c, pts[i][0], pts[i][1] - pts[i][2] * 0.95, 2.2, 2.4, P[2]);
    } // the fin along its back
    for (const p of pts) {
      blob(c, p[0], p[1], p[2] + 1.3, p[2] + 1.3, P[2]);
    }
    for (const p of pts) {
      blob(c, p[0], p[1], p[2], p[2], P[1]);
    }
    for (const p of pts) {
      blob(c, p[0], p[1] - p[2] * 0.3, p[2] * 0.62, p[2] * 0.5, P[0]);
    }
    for (let i = 5; i < N; i += 4) {
      blob(
        c,
        pts[i][0],
        pts[i][1] + pts[i][2] * 0.15,
        1.1,
        1.1,
        'rgba(60,70,20,0.4)',
      );
    }
    blob(c, 7, 0, 8, 6.6, grad(c, 0, -6, 0, 6, P[0], P[1]), P[2], 1.4);
    blob(c, 5, -3.6, 3.6, 1.4, 'rgba(255,255,255,0.35)');
    c.save();
    c.translate(0, 4);
    c.rotate(0.6 + Math.sin(tm * 4 + r * 9) * 0.25);
    blob(c, -2, 0, 3.4, 1.6, P[0], P[2], 0.9);
    c.restore();
    eye(c, 9.5, -1.8, 3.2, tm, r, mood, P[0]);
    smile(c, 12.2, 2.4, 1.9, mood);
    blush(c, 7.4, 3.2, 1.5);
  },
  otter(c, tm, r, mood) {
    // on its back at the surface, something to eat on its belly
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const sw = Math.sin(tm * 1.6 + r * 9);
    c.strokeStyle = '#5e3d22';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-15, -1);
    c.quadraticCurveTo(-24, 1, -30, -3 + sw * 2);
    c.stroke();
    c.strokeStyle = '#a8774a';
    c.lineWidth = 3.8;
    c.beginPath();
    c.moveTo(-15, -1);
    c.quadraticCurveTo(-24, 1, -30, -3 + sw * 2);
    c.stroke();
    for (const s of [0, 1]) {
      blob(
        c,
        -13 + s * 4.5,
        -8 - Math.abs(Math.sin(tm * 2 + s * 1.5 + r * 9)) * 1.2,
        2.3,
        3.2,
        '#7d5532',
        '#5e3d22',
        1,
      );
    }
    blob(
      c,
      0,
      -2.5,
      17,
      6.6,
      grad(c, 0, -9, 0, 4, '#bd8a58', '#96673e'),
      '#5e3d22',
      1.5,
    );
    blob(c, 1, -5.4, 11.5, 3, '#e6cba0');
    blob(
      c,
      16,
      -7,
      7.6,
      7,
      grad(c, 0, -14, 0, 0, '#bd8a58', '#a8774a'),
      '#5e3d22',
      1.5,
    );
    blob(c, 11.5, -12.6, 1.9, 1.9, '#96673e', '#5e3d22', 1);
    blob(c, 20.5, -12.6, 1.9, 1.9, '#96673e', '#5e3d22', 1);
    blob(c, 16.4, -4.6, 4.6, 3.3, '#f0dcb8');
    eye(c, 13.2, -8.4, 2.5, tm, r, mood, '#bd8a58');
    eye(c, 19.4, -8.4, 2.5, tm, r, mood, '#bd8a58');
    blob(c, 16.4, -5.8, 1.5, 1.1, '#3a2414');
    smile(c, 16.4, -4.6, 1.7, mood);
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(13, -4.4);
    c.lineTo(9.6, -3.6);
    c.moveTo(19.8, -4.4);
    c.lineTo(23.2, -3.6);
    c.stroke();
    const knock =
      Math.max(0, Math.sin(tm * 5 + r * 20)) *
      (Math.sin(tm * 0.5 + r * 7) > 0 ? 1.6 : 0); // now and then it cracks the shell
    blob(c, 3.5, -9.6 - knock, 3.3, 2.5, '#ffd9e6', '#b06a86', 1);
    blob(c, 0.2, -8.6 - knock * 0.6, 2, 2.3, '#7d5532', '#5e3d22', 1);
    blob(c, 6.8, -8.6 - knock * 0.6, 2, 2.3, '#7d5532', '#5e3d22', 1);
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(0, 2.2, 21 + sw, 3.2, 0, Math.PI * 0.08, Math.PI * 0.92);
    c.stroke();
  },
  seal(c, tm, r, mood) {
    const P = pick(r, [
      ['#dbe3ea', '#97a7b6', '#4d5b69', '#8292a3'],
      ['#e9dcc8', '#b59e80', '#6a573e', '#a08a6c'],
    ]);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 4 + r * 9) * 2.6;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(-17, 0);
      c.quadraticCurveTo(-24, s * 2 + wag, -29, s * 6.5 + wag);
      c.quadraticCurveTo(-23, s * 8 + wag * 0.6, -17, s * 2.5);
      c.closePath();
      paint(c, P[3], P[2], 1.1);
    }
    c.beginPath();
    c.moveTo(-20, 0);
    c.bezierCurveTo(-14, -9.5, 2, -12.5, 12, -9.5);
    c.bezierCurveTo(22, -7, 22, 6.5, 13, 8.5);
    c.bezierCurveTo(2, 11.5, -13, 8, -20, 0);
    c.closePath();
    paint(c, grad(c, 0, -11, 0, 10, P[0], P[1]), P[2], 1.5);
    blob(c, 1, 5.6, 11, 3, 'rgba(255,255,255,0.5)');
    blob(c, -2, -8, 7, 1.8, 'rgba(255,255,255,0.35)');
    for (const s of [
      [-9, -3.6, 1.5],
      [-4, -6, 1],
      [-13, -0.6, 1.1],
      [-6, 0, 0.9],
      [1, -6.6, 0.8],
    ]) {
      blob(c, s[0], s[1], s[2], s[2], 'rgba(60,72,86,0.38)');
    }
    c.save();
    c.translate(2, 6.5);
    c.rotate(0.35 + Math.sin(tm * 3 + r * 9) * 0.3);
    c.beginPath();
    c.moveTo(1, 0);
    c.quadraticCurveTo(-2, 8, -8, 9.5);
    c.quadraticCurveTo(-7, 3, -4.5, 0);
    c.closePath();
    paint(c, P[3], P[2], 1.1);
    c.restore();
    eye(c, 9.6, -3.4, 3.1, tm, r, mood, P[0]);
    eye(c, 16, -3, 2.9, tm, r, mood, P[0]);
    blob(c, 15.2, 2.2, 3.6, 2.5, 'rgba(255,255,255,0.55)');
    blob(c, 17.6, 0.6, 1.5, 1.1, '#26323a');
    smile(c, 15.4, 1.8, 1.8, mood);
    c.strokeStyle = 'rgba(38,50,58,0.55)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(13.4, 2.4);
    c.lineTo(9.6, 4.6);
    c.moveTo(13.6, 3.2);
    c.lineTo(10.6, 6.4);
    c.stroke();
    blush(c, 8.6, 1.4, 1.8);
  },
  // ---- the reef's own ----
  coral(c, tm, r) {
    const P = pick(r, [
      ['#ffc79a', '#f5874f', '#a84a22'],
      ['#ffb3d6', '#e0589a', '#96306a'],
      ['#b5dcff', '#5a96e0', '#2f5a9c'],
      ['#d9c2ff', '#9a6fe0', '#5b3a96'],
    ]);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const arms = [
      [-8, -9, 3.4],
      [8, -10, 3.4],
      [-4, -18, 3.6],
      [4.5, -19, 3.6],
      [0, -25, 3.8],
    ];
    for (const pass of [
      [P[2], 2.6],
      [P[1], 0],
    ]) {
      c.strokeStyle = pass[0];
      for (const a of arms) {
        c.lineWidth = a[2] * 1.5 + pass[1];
        c.beginPath();
        c.moveTo(a[0] * 0.25, -1);
        c.quadraticCurveTo(a[0] * 0.5, a[1] * 0.5, a[0], a[1]);
        c.stroke();
      }
    }
    arms.forEach((a, i) => {
      blob(c, a[0], a[1], a[2] * 1.15, a[2] * 1.15, P[1], P[2], 1.2);
      blob(
        c,
        a[0] - a[2] * 0.3,
        a[1] - a[2] * 0.35,
        a[2] * 0.5,
        a[2] * 0.4,
        P[0],
      );
      const tw = 0.5 + 0.5 * Math.sin(tm * 2 + i * 1.7 + r * 9);
      blob(c, a[0] + a[2] * 0.3, a[1] + a[2] * 0.2, 0.9 * tw, 0.9 * tw, '#fff');
    });
    blob(c, 0, -0.5, 7, 2, P[1], P[2], 1.1);
  },
  urchin(c, tm, r, mood) {
    const P = pick(r, [
      ['#7a5ac8', '#4a2f8a', '#2c1a5a'],
      ['#e0589a', '#a02a62', '#6a1840'],
      ['#4a4f5c', '#2a2e38', '#14161c'],
    ]);
    c.lineCap = 'round';
    for (const pass of [
      [P[2], 2.6],
      [P[0], 1.2],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 17; i++) {
        const a =
          Math.PI * (0.94 + i * 0.07) + Math.sin(tm * 1.5 + i + r * 9) * 0.05;
        const q = 16 + (i % 2) * 3;
        c.beginPath();
        c.moveTo(Math.cos(a) * 7, -7 + Math.sin(a) * 6.4);
        c.lineTo(Math.cos(a) * q, -7 + Math.sin(a) * q);
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(-9.6, 0);
    c.bezierCurveTo(-11, -14, 11, -14, 9.6, 0);
    c.closePath();
    paint(c, grad(c, 0, -11, 0, 0, P[0], P[1]), P[2], 1.4);
    blob(c, -3.6, -8.2, 3, 1.2, 'rgba(255,255,255,0.3)');
    eye(c, -3.3, -5, 2.7, tm, r, mood, P[0]);
    eye(c, 3.3, -5, 2.7, tm, r, mood, P[0]);
    smile(c, 0, -2.8, 1.6, mood);
    blush(c, -6.2, -2.6, 1.3);
    blush(c, 6.2, -2.6, 1.3);
  },
  shrimp(c, tm, r, mood) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#fff';
    c.lineWidth = 1;
    for (const s of [0, 1]) {
      const w = Math.sin(tm * 2.2 + s * 2 + r * 9) * 3;
      c.beginPath();
      c.moveTo(8, -10);
      c.quadraticCurveTo(16, -22 - s * 4, 25 + w, -17 - s * 9);
      c.stroke();
      c.beginPath();
      c.moveTo(8, -9);
      c.quadraticCurveTo(0, -24 - s * 3, -12 - w, -25 - s * 4);
      c.stroke();
    }
    c.strokeStyle = '#b02a24';
    c.lineWidth = 1.5;
    for (let j = 0; j < 4; j++) {
      const x = -3 + j * 3;
      const w = Math.sin(tm * 9 + j * 1.6 + r * 9) * 1.3;
      c.beginPath();
      c.moveTo(x, -5);
      c.lineTo(x + 1 + w, 0);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-13, -4);
    c.lineTo(-19, -8);
    c.lineTo(-18.5, -1);
    c.closePath();
    paint(c, '#ff8a7c', '#8a1c18', 1);
    const seg = [
      [-11, -5, 3.2],
      [-7.6, -7, 3.9],
      [-3.6, -8.4, 4.5],
      [0.8, -8.8, 4.9],
      [5.6, -8.4, 4.8],
    ];
    for (const p of seg) {
      blob(c, p[0], p[1], p[2] + 1.1, p[2] + 1.1, '#8a1c18');
    }
    for (const p of seg) {
      blob(c, p[0], p[1], p[2], p[2], '#e8443a');
    }
    c.strokeStyle = '#fff';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-12, -6.6);
    c.quadraticCurveTo(-3, -13.4, 8, -11.6);
    c.stroke(); // the white stripe down a cleaner shrimp's back
    c.strokeStyle = 'rgba(138,28,24,0.5)';
    c.lineWidth = 0.9;
    for (const p of seg.slice(0, 4)) {
      c.beginPath();
      c.moveTo(p[0] + 1.6, p[1] - p[2] + 1.6);
      c.lineTo(p[0] + 2.2, p[1] + p[2] - 0.6);
      c.stroke();
    }
    c.strokeStyle = '#8a1c18';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(8.6, -10.6);
    c.lineTo(9.6, -13);
    c.stroke();
    eye(c, 9.8, -14, 2.5, tm, r, mood, '#e8443a');
    smile(c, 8.6, -6.6, 1.5, mood);
    blush(c, 5.4, -5.6, 1.3);
  },
  clown(c, tm, r, mood) {
    const P = pick(r, [
      ['#ffab4a', '#f2741c', '#1b2228'],
      ['#ff8a8a', '#d83a3a', '#1b2228'],
      ['#3a3f48', '#1c2026', '#0c0e12'],
    ]);
    const wag = Math.sin(tm * 9 + r * 9) * 2.2;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-9, 0);
    c.quadraticCurveTo(-13, -7 + wag, -17, -6 + wag);
    c.quadraticCurveTo(-15, wag, -17, 6 + wag);
    c.quadraticCurveTo(-13, 7 + wag, -9, 0);
    c.closePath();
    paint(c, P[1], P[2], 1.3);
    c.beginPath();
    c.moveTo(-6, -5);
    c.quadraticCurveTo(-1, -12.5, 6, -5.5);
    c.closePath();
    paint(c, P[1], P[2], 1.3);
    c.beginPath();
    c.moveTo(-3, 5);
    c.quadraticCurveTo(0, 10.5, 4, 5.4);
    c.closePath();
    paint(c, P[1], P[2], 1.2);
    const body = () => {
      c.beginPath();
      c.moveTo(12, 0);
      c.bezierCurveTo(10, -8, -5, -8.4, -11, -1.6);
      c.lineTo(-11, 1.6);
      c.bezierCurveTo(-5, 8.4, 10, 7.6, 12, 0);
      c.closePath();
    };
    body();
    c.fillStyle = grad(c, 0, -8, 0, 8, P[0], P[1]);
    c.fill();
    c.save();
    body();
    c.clip();
    for (const b of [
      [4.2, 2.6],
      [-2.6, 2.4],
      [-9, 1.8],
    ]) {
      c.beginPath();
      c.moveTo(b[0] - b[1], -9);
      c.quadraticCurveTo(b[0] - b[1] - 1.4, 0, b[0] - b[1], 9);
      c.lineTo(b[0] + b[1], 9);
      c.quadraticCurveTo(b[0] + b[1] + 1.4, 0, b[0] + b[1], -9);
      c.closePath();
      paint(c, '#fff', P[2], 1);
    }
    c.restore();
    body();
    c.strokeStyle = P[2];
    c.lineWidth = 1.6;
    c.stroke();
    c.save();
    c.translate(1.5, 3);
    c.rotate(0.5 + Math.sin(tm * 10 + r * 9) * 0.3);
    blob(c, -2, 0, 3.2, 1.7, P[1], P[2], 1);
    c.restore();
    eye(c, 8.2, -1.8, 2.9, tm, r, mood, P[0]);
    smile(c, 10.2, 2, 1.5, mood);
  },
  trigger(c, tm, r, mood) {
    const wag = Math.sin(tm * 6 + r * 9) * 1.8;
    const fin = Math.sin(tm * 8 + r * 9) * 1.4;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-13, 0);
    c.lineTo(-20, -6 + wag);
    c.quadraticCurveTo(-17.6, wag, -20, 6 + wag);
    c.closePath();
    paint(c, '#f6d86a', '#5a4a1c', 1.2);
    c.beginPath();
    c.moveTo(-10, -6);
    c.quadraticCurveTo(-6 + fin, -15, 3, -9.6);
    c.closePath();
    paint(c, '#8fd6e8', '#2f6a80', 1.1);
    c.beginPath();
    c.moveTo(-10, 6);
    c.quadraticCurveTo(-6 - fin, 15, 3, 9.6);
    c.closePath();
    paint(c, '#8fd6e8', '#2f6a80', 1.1);
    const body = () => {
      c.beginPath();
      c.moveTo(17, 1);
      c.quadraticCurveTo(8, -12, -2, -11.4);
      c.quadraticCurveTo(-11, -9, -14, 0);
      c.quadraticCurveTo(-11, 9, -2, 11.4);
      c.quadraticCurveTo(8, 12, 17, 1);
      c.closePath();
    };
    body();
    c.fillStyle = grad(c, 0, -11, 0, 11, '#f3e9cf', '#d9c79a');
    c.fill();
    c.save();
    body();
    c.clip();
    c.fillStyle = '#3a3f4a';
    c.beginPath();
    c.moveTo(-1, -12);
    c.lineTo(6, -12);
    c.lineTo(-3, 12);
    c.lineTo(-12, 12);
    c.closePath();
    c.fill();
    c.strokeStyle = '#f6c84a';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(16, 1.6);
    c.quadraticCurveTo(8, 3, 0, 9);
    c.stroke();
    c.strokeStyle = '#4aa6e0';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(7, -8.6);
    c.lineTo(11.6, -1);
    c.moveTo(4.4, -9.6);
    c.lineTo(9, -0.6);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 1;
    for (const x of [-9, -6.4]) {
      c.beginPath();
      c.moveTo(x, 4);
      c.lineTo(x - 3, 9);
      c.stroke();
    }
    c.restore();
    body();
    c.strokeStyle = '#5a4a1c';
    c.lineWidth = 1.5;
    c.stroke();
    blob(c, 16.4, 1.4, 1.5, 1.3, '#ffd24f', '#5a4a1c', 0.8);
    eye(c, 6.4, -5.6, 2.8, tm, r, mood, '#f3e9cf');
    blush(c, 11.6, 4.2, 1.5);
  },
  shark(c, tm, r, mood) {
    const wag = Math.sin(tm * 4 + r * 9) * 3;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-19, 0);
    c.quadraticCurveTo(-25, -5 + wag, -30, -12 + wag);
    c.quadraticCurveTo(-25, wag, -28, 8 + wag);
    c.quadraticCurveTo(-23, 4 + wag, -19, 1);
    c.closePath();
    paint(c, '#7f97aa', '#3a4c5c', 1.3);
    c.beginPath();
    c.moveTo(-5, -7);
    c.quadraticCurveTo(-3, -17, -9, -19);
    c.quadraticCurveTo(3, -17, 6, -7.4);
    c.closePath();
    paint(c, '#8ba3b6', '#3a4c5c', 1.4);
    c.fillStyle = '#1b2228';
    c.beginPath();
    c.moveTo(-9, -19);
    c.quadraticCurveTo(-3.6, -18.4, -1.4, -14.6);
    c.lineTo(-5, -14.4);
    c.closePath();
    c.fill(); // the black tip that names it
    const body = () => {
      c.beginPath();
      c.moveTo(24, 0);
      c.bezierCurveTo(18, -9, -6, -10, -21, -1);
      c.lineTo(-21, 1.4);
      c.bezierCurveTo(-8, 8, 16, 8, 24, 0);
      c.closePath();
    };
    body();
    c.fillStyle = grad(c, 0, -9, 0, 7, '#a9bdcc', '#7f97aa');
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(26, 1);
    c.bezierCurveTo(14, 3, -6, 3.4, -22, 0.6);
    c.lineTo(-22, 10);
    c.lineTo(26, 10);
    c.closePath();
    c.fillStyle = '#f4f8fa';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = '#3a4c5c';
    c.lineWidth = 1.6;
    c.stroke();
    blob(c, 2, -6, 8, 1.5, 'rgba(255,255,255,0.3)');
    c.strokeStyle = 'rgba(58,76,92,0.6)';
    c.lineWidth = 1;
    for (const x of [7.5, 9.8, 12.1]) {
      c.beginPath();
      c.moveTo(x, -3.6);
      c.lineTo(x - 0.8, 1.4);
      c.stroke();
    }
    c.save();
    c.translate(4, 4);
    c.rotate(0.5 + Math.sin(tm * 3 + r * 9) * 0.2);
    c.beginPath();
    c.moveTo(1, 0);
    c.quadraticCurveTo(-3, 8, -10, 10);
    c.quadraticCurveTo(-8, 3, -5, 0);
    c.closePath();
    paint(c, '#7f97aa', '#3a4c5c', 1.2);
    c.restore();
    eye(c, 16, -2.6, 2.8, tm, r, mood, '#a9bdcc');
    smile(c, 18.6, 2, 2.2, mood);
    blush(c, 13.6, 2.4, 1.6);
  },
  lion(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 5 + r * 9) * 2;
    const fan = Math.sin(tm * 2 + r * 9) * 0.12;
    for (const pass of [
      ['#7a2418', 2.2],
      ['#fff1e0', 1],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (1.12 + i * 0.085) + fan;
        c.beginPath();
        c.moveTo(-6 + i * 1.8, -6);
        c.lineTo(-6 + i * 1.8 + Math.cos(a) * 13, -6 + Math.sin(a) * 13);
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(-10, 0);
    c.lineTo(-17, -6 + wag);
    c.quadraticCurveTo(-15, wag, -17, 6 + wag);
    c.closePath();
    paint(c, '#ffd9c2', '#7a2418', 1.1);
    const body = () => {
      c.beginPath();
      c.moveTo(13, 0.5);
      c.bezierCurveTo(10, -8, -5, -8.4, -11, -1.6);
      c.lineTo(-11, 1.6);
      c.bezierCurveTo(-5, 8, 10, 7.4, 13, 0.5);
      c.closePath();
    };
    body();
    c.fillStyle = '#fff1e0';
    c.fill();
    c.save();
    body();
    c.clip();
    c.fillStyle = '#c0392b';
    for (let x = -11; x < 14; x += 4.6) {
      c.beginPath();
      c.moveTo(x, -9);
      c.quadraticCurveTo(x - 1.6, 0, x, 9);
      c.lineTo(x + 2.3, 9);
      c.quadraticCurveTo(x + 0.7, 0, x + 2.3, -9);
      c.closePath();
      c.fill();
    }
    c.restore();
    body();
    c.strokeStyle = '#7a2418';
    c.lineWidth = 1.5;
    c.stroke();
    for (const pass of [
      ['#7a2418', 2.2],
      ['#ffb38a', 1],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.2 + i * 0.1) - fan;
        c.beginPath();
        c.moveTo(3, 3);
        c.lineTo(3 + Math.cos(a) * 13, 3 + Math.sin(a) * 12);
        c.stroke();
      }
    } // the great fan of a fin
    eye(c, 8.6, -1.8, 2.8, tm, r, mood, '#fff1e0');
    smile(c, 11, 2.4, 1.4, mood);
  },
  mantis(c, tm, r, mood) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#c2472a';
    c.lineWidth = 1.7;
    for (let j = 0; j < 4; j++) {
      const x = -6 + j * 3.4;
      const w = Math.sin(tm * 9 + j * 1.6 + r * 9) * 1.4;
      c.beginPath();
      c.moveTo(x, -4);
      c.lineTo(x + w, 0);
      c.stroke();
    }
    const cols = ['#ffd24f', '#ff8a4a', '#e8507a']; // the tail fan, every colour at once
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-17, -6);
      c.rotate(-0.6 + i * 0.6 + Math.sin(tm * 1.5 + r * 9) * 0.08);
      blob(c, -5, 0, 5.5, 2.3, cols[i], '#7a2a3a', 1);
      c.restore();
    }
    const seg = [
      [-14, -6, 3.6],
      [-10.4, -6.6, 4.3],
      [-6.4, -7, 4.8],
      [-2, -7.2, 5.2],
      [3, -7.4, 5.6],
    ];
    for (const p of seg) {
      blob(c, p[0], p[1], p[2] + 1.2, p[2] + 1.2, '#1c5c4c');
    }
    seg.forEach((p, i) =>
      blob(c, p[0], p[1], p[2], p[2], i % 2 ? '#3fb48c' : '#2e9a7c'),
    );
    for (const p of seg) {
      blob(
        c,
        p[0],
        p[1] - p[2] * 0.45,
        p[2] * 0.55,
        p[2] * 0.3,
        'rgba(255,255,255,0.3)',
      );
    }
    blob(
      c,
      8,
      -8,
      5.6,
      5,
      grad(c, 0, -13, 0, -3, '#5ad0a8', '#2e9a7c'),
      '#1c5c4c',
      1.4,
    );
    const punch = Math.max(0, Math.sin(tm * 0.9 + r * 30) - 0.9) * 10; // it throws a punch now and then
    c.strokeStyle = '#1c5c4c';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(9, -5);
    c.lineTo(13 + punch * 4, -3.4);
    c.stroke();
    blob(c, 14.4 + punch * 5, -3.2, 3.2, 2.6, '#ff8a4a', '#a8401c', 1.1);
    c.strokeStyle = '#ff6a8a';
    c.lineWidth = 1;
    for (const s of [0, 1]) {
      c.beginPath();
      c.moveTo(10, -12);
      c.quadraticCurveTo(
        15,
        -18 - s * 3,
        20 + Math.sin(tm * 2 + s * 2) * 2,
        -15 - s * 5,
      );
      c.stroke();
    }
    c.strokeStyle = '#1c5c4c';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(6, -12.4);
    c.lineTo(5.6, -15);
    c.moveTo(10.4, -12.4);
    c.lineTo(11, -15);
    c.stroke();
    eye(c, 5.4, -16.6, 2.9, tm, r, mood, '#b08ef2');
    eye(c, 11.2, -16.6, 2.9, tm, r, mood, '#b08ef2');
    smile(c, 9.6, -6.4, 1.7, mood);
    blush(c, 6, -5.4, 1.4);
  },
  ray(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const flap = Math.sin(tm * 2.6 + r * 9);
    c.strokeStyle = '#7a5a34';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-12, 0);
    c.quadraticCurveTo(-22, 1 + flap, -32, -1 - flap * 2);
    c.stroke();
    c.strokeStyle = '#d9b98a';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-12, 0);
    c.quadraticCurveTo(-22, 1 + flap, -32, -1 - flap * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(16, 0);
    c.quadraticCurveTo(8, -6, 0, -12 - flap * 5);
    c.quadraticCurveTo(-8, -6, -14, 0);
    c.quadraticCurveTo(-8, 5, 0, 9 + flap * 4);
    c.quadraticCurveTo(8, 5, 16, 0);
    c.closePath();
    paint(c, grad(c, 0, -12, 0, 9, '#e9cfa0', '#c9a66e'), '#7a5a34', 1.5);
    for (const p of [
      [-6, -4, 1.5],
      [-1, -7, 1.2],
      [-8, 1.6, 1.2],
      [-2, 3.4, 1.4],
      [3, -3, 1.1],
      [-3, -1, 1],
    ]) {
      blob(c, p[0], p[1], p[2], p[2], '#4aa6e0', '#2a6aa8', 0.7);
    } // a bluespotted ray
    blob(c, 2, -5, 4.4, 1.3, 'rgba(255,255,255,0.3)');
    eye(c, 8.4, -2.8, 2.3, tm, r, mood, '#e9cfa0');
    eye(c, 8.4, 2.6, 2.3, tm, r, mood, '#e9cfa0');
    smile(c, 12.6, 0, 1.4, mood);
    blush(c, 6, 0, 1.3);
  },
  grouper(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 4 + r * 9) * 2;
    c.beginPath();
    c.moveTo(-14, 0);
    c.lineTo(-22, -7 + wag);
    c.quadraticCurveTo(-20, wag, -22, 7 + wag);
    c.closePath();
    paint(c, '#a8744a', '#5a3a20', 1.3);
    c.beginPath();
    c.moveTo(-10, -8);
    c.quadraticCurveTo(-4, -17, 6, -9.6);
    c.closePath();
    paint(c, '#a8744a', '#5a3a20', 1.3);
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = '#5a3a20';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-8 + i * 2.8, -9);
      c.lineTo(-7.4 + i * 2.6, -13.4 + Math.abs(i - 2) * 1.2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-4, 8);
    c.quadraticCurveTo(0, 14, 5, 8.4);
    c.closePath();
    paint(c, '#a8744a', '#5a3a20', 1.2);
    c.beginPath();
    c.moveTo(18, 2);
    c.bezierCurveTo(16, -10, -6, -12, -15, -2);
    c.lineTo(-15, 2.6);
    c.bezierCurveTo(-6, 12, 14, 11, 18, 2);
    c.closePath();
    paint(c, grad(c, 0, -11, 0, 11, '#d9a878', '#a8744a'), '#5a3a20', 1.6);
    for (const p of [
      [-9, -3, 1.6],
      [-4, -6, 1.3],
      [-11, 2.4, 1.2],
      [-5, 1.6, 1.7],
      [0, -4, 1.2],
      [-1, 5, 1.3],
      [-7, 6, 1],
      [3, 1, 1],
    ]) {
      blob(c, p[0], p[1], p[2], p[2], 'rgba(90,58,32,0.45)');
    }
    blob(c, 1, -7.6, 6, 1.6, 'rgba(255,255,255,0.28)');
    c.beginPath();
    c.moveTo(18.6, 1);
    c.quadraticCurveTo(15, 3.4, 11, 4.6);
    c.quadraticCurveTo(15.6, 6.6, 18.4, 3.4);
    c.closePath();
    paint(c, '#f0b0a0', '#5a3a20', 1); // big lips
    c.save();
    c.translate(2, 4);
    c.rotate(0.5 + Math.sin(tm * 6 + r * 9) * 0.25);
    blob(c, -3, 0, 4.2, 2.2, '#a8744a', '#5a3a20', 1);
    c.restore();
    eye(c, 10.6, -3.4, 3.1, tm, r, mood, '#d9a878');
    blush(c, 8, 2.6, 1.6);
  },
  dolphin(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 4 + r * 9) * 3;
    c.beginPath();
    c.moveTo(-20, 1);
    c.quadraticCurveTo(-26, -3 + wag, -31, -7 + wag);
    c.quadraticCurveTo(-27, wag, -30, 7 + wag);
    c.quadraticCurveTo(-25, 4 + wag, -20, 2);
    c.closePath();
    paint(c, '#6a9ac0', '#2f5576', 1.3);
    c.beginPath();
    c.moveTo(-5, -8);
    c.quadraticCurveTo(-5, -16, -11, -17.4);
    c.quadraticCurveTo(1, -15, 4, -8.4);
    c.closePath();
    paint(c, '#6a9ac0', '#2f5576', 1.4);
    const body = () => {
      c.beginPath();
      c.moveTo(20, 1);
      c.quadraticCurveTo(27, 1, 28.4, 2.6);
      c.quadraticCurveTo(24, 5.6, 19, 5);
      c.bezierCurveTo(8, 9.4, -10, 7, -22, 1.6);
      c.lineTo(-22, -0.4);
      c.bezierCurveTo(-8, -10, 12, -10.6, 20, 1);
      c.closePath();
    };
    body();
    c.fillStyle = grad(c, 0, -9, 0, 7, '#9cc4e2', '#6a9ac0');
    c.fill();
    c.save();
    body();
    c.clip();
    c.beginPath();
    c.moveTo(30, 3.6);
    c.bezierCurveTo(14, 4, -6, 4, -23, 1);
    c.lineTo(-23, 10);
    c.lineTo(30, 10);
    c.closePath();
    c.fillStyle = '#f2f8fc';
    c.fill();
    c.restore();
    body();
    c.strokeStyle = '#2f5576';
    c.lineWidth = 1.6;
    c.stroke();
    blob(c, 2, -6.2, 8, 1.5, 'rgba(255,255,255,0.35)');
    c.save();
    c.translate(6, 5);
    c.rotate(0.5 + Math.sin(tm * 3 + r * 9) * 0.2);
    c.beginPath();
    c.moveTo(1, 0);
    c.quadraticCurveTo(-2, 7, -9, 9);
    c.quadraticCurveTo(-7, 3, -5, 0);
    c.closePath();
    paint(c, '#6a9ac0', '#2f5576', 1.2);
    c.restore();
    c.strokeStyle = '#2f5576';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(27.6, 2.8);
    c.quadraticCurveTo(23, 3.6, 19.4, 2.4);
    c.stroke(); // it always seems to smile
    eye(c, 15.4, -1.6, 2.7, tm, r, mood, '#9cc4e2');
    blush(c, 13, 2.6, 1.6);
  },
  orca(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 3.4 + r * 9) * 3;
    c.beginPath();
    c.moveTo(-21, 1);
    c.quadraticCurveTo(-27, -4 + wag, -33, -8 + wag);
    c.quadraticCurveTo(-28, wag, -32, 8 + wag);
    c.quadraticCurveTo(-26, 4 + wag, -21, 2.4);
    c.closePath();
    paint(c, '#2a2f38', '#0c0e12', 1.3);
    c.beginPath();
    c.moveTo(-4, -9);
    c.quadraticCurveTo(-3, -22, -7, -25);
    c.quadraticCurveTo(3, -19, 5, -9.4);
    c.closePath();
    paint(c, '#2a2f38', '#0c0e12', 1.4);
    const body = () => {
      c.beginPath();
      c.moveTo(25, 1);
      c.bezierCurveTo(21, -11, -8, -12, -23, -0.6);
      c.lineTo(-23, 2);
      c.bezierCurveTo(-9, 10, 19, 10.4, 25, 1);
      c.closePath();
    };
    body();
    c.fillStyle = grad(c, 0, -11, 0, 9, '#3a404c', '#1c2026');
    c.fill();
    c.save();
    body();
    c.clip();
    c.fillStyle = '#f4f8fa';
    c.beginPath();
    c.moveTo(27, 2.6);
    c.bezierCurveTo(16, 3.6, 0, 4.6, -12, 4);
    c.quadraticCurveTo(-17, 3.4, -20, 5);
    c.lineTo(-24, 12);
    c.lineTo(27, 12);
    c.closePath();
    c.fill();
    c.beginPath();
    c.ellipse(11.5, -4.4, 4.4, 1.9, -0.2, 0, TAU);
    c.fill(); // the white patch behind the eye
    c.fillStyle = 'rgba(200,210,220,0.5)';
    c.beginPath();
    c.ellipse(-8, -6.4, 5, 1.6, 0.25, 0, TAU);
    c.fill();
    c.restore();
    body();
    c.strokeStyle = '#0c0e12';
    c.lineWidth = 1.6;
    c.stroke();
    blob(c, 4, -8, 8, 1.5, 'rgba(255,255,255,0.18)');
    c.save();
    c.translate(6, 5.6);
    c.rotate(0.5 + Math.sin(tm * 2.6 + r * 9) * 0.2);
    c.beginPath();
    c.ellipse(-4, 4, 3.6, 6, 0.6, 0, TAU);
    paint(c, '#2a2f38', '#0c0e12', 1.2);
    c.restore();
    eye(c, 17.6, -1.4, 2.5, tm, r, mood, '#3a404c');
    smile(c, 21.4, 3, 1.9, mood);
    blush(c, 16, 3.4, 1.5);
  },
  // ---- visitors: they are not part of the food chain, they only pass through ----
  turtle(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const flap = Math.sin(tm * 2.2 + r * 9);
    c.save();
    c.translate(-11, 4);
    c.rotate(0.5 + flap * 0.25);
    blob(c, -4, 2, 5.5, 2.6, '#7fc98a', '#2f6b46', 1.1);
    c.restore();
    blob(c, 18, -2, 6.4, 5.6, '#9be0a4', '#2f6b46', 1.4);
    c.beginPath();
    c.moveTo(-15, 2);
    c.lineTo(-21, 4);
    c.lineTo(-15, 5.5);
    c.closePath();
    paint(c, '#8fd69a', '#2f6b46', 1);
    blob(c, 0, 3.5, 14, 4.5, '#f3e3a6', '#8a7a3c', 1.2);
    c.beginPath();
    c.moveTo(-16, 3);
    c.bezierCurveTo(-15, -14, 13, -15, 15, 3);
    c.closePath();
    paint(c, grad(c, 0, -12, 0, 3, '#63b874', '#2f7d4c'), '#1f5536', 1.5);
    c.strokeStyle = 'rgba(20,70,40,0.5)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-8, -8);
    c.lineTo(-5, 2.5);
    c.moveTo(0, -10);
    c.lineTo(0, 2.8);
    c.moveTo(8, -8);
    c.lineTo(5.5, 2.5);
    c.moveTo(-13, -2.5);
    c.quadraticCurveTo(0, -5.5, 13, -2.5);
    c.stroke();
    blob(c, -4, -8.4, 5, 1.6, 'rgba(255,255,255,0.3)');
    c.save();
    c.translate(7, 4);
    c.rotate(0.9 + flap * 0.45);
    c.beginPath();
    c.moveTo(0, -2);
    c.quadraticCurveTo(-3, 10, -11, 14);
    c.quadraticCurveTo(-9, 4, -4, -1);
    c.closePath();
    paint(c, '#8fd69a', '#2f6b46', 1.2);
    c.restore();
    eye(c, 19.6, -3.2, 2.7, tm, r, mood, '#9be0a4');
    smile(c, 21, 0.2, 1.6, mood);
    blush(c, 16.6, 0.8, 1.3);
  },
  jelly(c, tm, r, mood) {
    const pulse = Math.sin(tm * 2.4 + r * 9);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const g = c.createRadialGradient(0, -2, 2, 0, -2, 26);
    g.addColorStop(0, 'rgba(255,190,240,0.35)');
    g.addColorStop(1, 'rgba(255,190,240,0)');
    c.fillStyle = g;
    c.fillRect(-26, -28, 52, 52);
    for (const pass of [
      ['rgba(190,120,220,0.85)', 2.6],
      ['rgba(255,215,245,0.95)', 1.3],
    ]) {
      c.strokeStyle = pass[0];
      c.lineWidth = pass[1];
      for (let i = 0; i < 6; i++) {
        const bx = (i - 2.5) * 3.4;
        const w = Math.sin(tm * 2.4 + i * 1.1 + r * 9) * 3;
        c.beginPath();
        c.moveTo(bx, 3);
        c.bezierCurveTo(bx - w, 9, bx + w, 15, bx - w * 0.7, 21 + (i % 2) * 3);
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(-11 - pulse, 3.5);
    c.bezierCurveTo(-13, -15 + pulse, 13, -15 + pulse, 11 + pulse, 3.5);
    c.quadraticCurveTo(5.5, 6.5, 0, 3.8);
    c.quadraticCurveTo(-5.5, 6.5, -11 - pulse, 3.5);
    c.closePath();
    paint(
      c,
      grad(c, 0, -14, 0, 5, 'rgba(255,214,240,0.92)', 'rgba(196,160,255,0.85)'),
      '#a45cc0',
      1.3,
    );
    blob(c, -4, -8.5, 3.6, 1.8, 'rgba(255,255,255,0.6)');
    blob(c, -3.4, -2.2, 1.2, 1.5, '#4a2560');
    blob(c, 3.4, -2.2, 1.2, 1.5, '#4a2560');
    blob(c, -3, -2.7, 0.4, 0.4, '#fff');
    blob(c, 3.8, -2.7, 0.4, 0.4, '#fff');
    smile(c, 0, -1, 1.6, mood);
    blush(c, -6, 0, 1.5);
    blush(c, 6, 0, 1.5);
  },
  hermit(c, tm, r, mood) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#b5542a';
    c.lineWidth = 1.8;
    for (let j = 0; j < 3; j++) {
      const x = 4 + j * 3.2;
      const w = Math.sin(tm * 8 + j * 2 + r * 9) * 1.4;
      c.beginPath();
      c.moveTo(x, -4);
      c.lineTo(x + 1.5 + w, 0);
      c.stroke();
    }
    blob(c, 9, -5.5, 6.2, 4.6, '#ff9d62', '#b5542a', 1.3);
    const cl = Math.sin(tm * 2 + r * 9) * 0.8;
    blob(c, 16, -3.4 + cl, 3.6, 2.9, '#ffb27e', '#b5542a', 1.2);
    c.strokeStyle = '#b5542a';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(16, -3.4 + cl);
    c.lineTo(19.4, -4.4 + cl);
    c.stroke();
    c.beginPath();
    c.moveTo(-13, 0);
    c.quadraticCurveTo(-15, -9, -6, -19);
    c.quadraticCurveTo(-2, -23, 2, -18);
    c.quadraticCurveTo(8, -10, 6, 0);
    c.closePath();
    paint(c, grad(c, -10, -18, 6, 0, '#fff1d2', '#d8a878'), '#8a5a34', 1.4);
    c.strokeStyle = 'rgba(138,90,52,0.6)';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-9.5, -13);
    c.quadraticCurveTo(-3, -10.5, 4.5, -13.5);
    c.moveTo(-12.5, -6.5);
    c.quadraticCurveTo(-3, -3.5, 6.4, -7);
    c.moveTo(-6.4, -18.4);
    c.quadraticCurveTo(-2.5, -16.6, 1.6, -18.4);
    c.stroke();
    blob(c, -6, -9, 2, 3.4, 'rgba(255,255,255,0.4)');
    c.strokeStyle = '#b5542a';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(8, -9.5);
    c.lineTo(8, -12.5);
    c.moveTo(12.4, -9);
    c.lineTo(12.8, -12);
    c.stroke();
    eye(c, 8, -14, 2.6, tm, r, mood, '#ff9d62');
    eye(c, 13.2, -13.4, 2.6, tm, r, mood, '#ff9d62');
    smile(c, 11, -5.4, 1.7, mood);
    blush(c, 7.4, -3.8, 1.3);
  },
  seahorse(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const F = '#ffd45c';
    const D = '#f0a43a';
    const O = '#a8641a';
    const spine = [
      [1, -9, 4.6],
      [-0.5, -5.5, 4.9],
      [0, -1.5, 5.3],
      [1.2, 2.5, 4.9],
      [1.6, 6, 4],
      [0.8, 9.4, 3.2],
      [-1, 12.4, 2.6],
      [-3.6, 14.4, 2.1],
      [-6.2, 14, 1.8],
      [-7.2, 11.8, 1.6],
      [-5.8, 10.2, 1.4],
    ];
    c.save();
    c.translate(-4.5, -1);
    c.rotate(Math.sin(tm * 14 + r * 9) * 0.25);
    c.beginPath();
    c.moveTo(0, -4);
    c.quadraticCurveTo(-6, -2, -5, 3);
    c.lineTo(0, 3.5);
    c.closePath();
    paint(c, '#ffe9a0', O, 1);
    c.restore();
    for (const p of spine) {
      blob(c, p[0], p[1], p[2] + 1.2, p[2] + 1.2, O);
    }
    for (const p of spine) {
      blob(c, p[0], p[1], p[2], p[2], D);
    }
    for (const p of spine.slice(0, 6)) {
      blob(c, p[0] + p[2] * 0.3, p[1], p[2] * 0.6, p[2] * 0.75, F);
    }
    c.strokeStyle = 'rgba(168,100,26,0.5)';
    c.lineWidth = 0.9;
    for (const p of spine.slice(1, 6)) {
      c.beginPath();
      c.moveTo(p[0] + p[2] * 0.9, p[1] + 1.8);
      c.lineTo(p[0] + p[2] * 0.1, p[1] + 2.2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-1, -17.6);
    c.lineTo(0.4, -21.4);
    c.lineTo(2, -18.4);
    c.lineTo(3.8, -21);
    c.lineTo(4.6, -17.4);
    c.closePath();
    paint(c, D, O, 1);
    c.beginPath();
    c.moveTo(5, -15.4);
    c.lineTo(12.6, -13.4);
    c.quadraticCurveTo(13.6, -12, 12.4, -10.8);
    c.lineTo(5.4, -10.4);
    c.closePath();
    paint(c, F, O, 1.2);
    blob(c, 2.6, -13.6, 5.4, 5, grad(c, 0, -18, 0, -9, F, D), O, 1.3);
    eye(c, 4, -14.2, 2.5, tm, r, mood, F);
    blush(c, 2.6, -10.8, 1.3);
  },
  puffer(c, tm, r, mood) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const wag = Math.sin(tm * 10 + r * 9) * 2;
    c.beginPath();
    c.moveTo(-11, 0);
    c.lineTo(-17, -4.5 + wag);
    c.lineTo(-17, 4.5 + wag);
    c.closePath();
    paint(c, '#f6c24a', '#96701c', 1.1);
    c.strokeStyle = '#96701c';
    c.lineWidth = 1.2;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + 0.26;
      c.beginPath();
      c.moveTo(Math.cos(a) * 11, Math.sin(a) * 10.4 - 0.5);
      c.lineTo(Math.cos(a) * 14.4, Math.sin(a) * 13.8 - 0.5);
      c.stroke();
    }
    blob(
      c,
      0,
      -0.5,
      12,
      11.2,
      grad(c, 0, -11, 0, 10, '#ffe27a', '#f3b83c'),
      '#96701c',
      1.5,
    );
    blob(c, 0.5, 5, 8.6, 5, 'rgba(255,252,235,0.85)');
    for (const s of [
      [-6, -6, 1.3],
      [-2, -8, 1],
      [-8, -1.6, 1],
      [-4.6, -3, 0.8],
    ]) {
      blob(c, s[0], s[1], s[2], s[2], 'rgba(150,112,28,0.5)');
    }
    blob(c, -3, -7.4, 4.4, 1.7, 'rgba(255,255,255,0.35)');
    c.save();
    c.translate(-1.5, 2.5);
    c.rotate(0.5 + Math.sin(tm * 12 + r * 9) * 0.35);
    blob(c, -2.6, 0, 3.4, 1.7, '#f6c24a', '#96701c', 0.9);
    c.restore();
    eye(c, 3.6, -2.6, 3.2, tm, r, mood, '#ffe27a');
    eye(c, 9.4, -2.4, 2.8, tm, r, mood, '#ffe27a');
    blob(c, 7.6, 3, 1.5, 1.2, '#ff8f7a', '#96701c', 0.8);
    blush(c, 2.6, 2.4, 1.6);
  },
  // ---- things to arrange the pool with: stone, wood, coral and plants as aquarists use them, and a few ornaments ----
  d_carpet(c, tm, r) {
    blob(c, 0, -1, 19, 3.4, '#2f8a4c', '#1b6b3b', 1.1);
    c.lineCap = 'round';
    c.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) {
      const x = -17 + i * 1.36;
      const h = 3.5 + rnd(i * 3.3) * 4 * (1 - Math.abs(x) / 24);
      const sw = Math.sin(tm * 1.6 + i) * 0.9;
      c.strokeStyle = i % 3 ? '#6fd486' : '#a8eaa0';
      c.beginPath();
      c.moveTo(x, -1);
      c.quadraticCurveTo(x + sw * 0.4, -h * 0.6, x + sw, -1 - h);
      c.stroke();
    }
  },
  d_red(c, tm, r) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let k = 0; k < 3; k++) {
      const bx = (k - 1) * 5;
      const h = 24 + (k === 1 ? 8 : 0);
      const sw = Math.sin(tm * 1.1 + k * 1.9) * 3;
      c.strokeStyle = '#8a2a4a';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(bx, 0);
      c.quadraticCurveTo(bx + sw * 0.3, -h * 0.5, bx + sw, -h);
      c.stroke();
      for (let j = 1; j <= 5; j++) {
        const q = j / 5;
        const x = bx + sw * q * q;
        const y = -h * q;
        const w = 5.4 - q * 1.6;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + s * w * 0.6, y - 3.6, x + s * w, y - 1.6);
          c.quadraticCurveTo(x + s * w * 0.5, y + 1, x, y);
          c.closePath();
          paint(c, j > 3 ? '#ff7a9c' : '#e0486e', '#8a2a4a', 0.9);
        }
      }
    }
  },
  d_seiryu(c) {
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-15, 0);
    c.lineTo(-13, -9);
    c.lineTo(-7, -13);
    c.lineTo(-4, -23);
    c.lineTo(3, -26);
    c.lineTo(7, -15);
    c.lineTo(13, -11);
    c.lineTo(16, 0);
    c.closePath();
    paint(c, grad(c, -10, -24, 10, 0, '#b4c0cb', '#5d6b78'), '#3a4652', 1.5);
    c.fillStyle = 'rgba(255,255,255,0.2)';
    c.beginPath();
    c.moveTo(-4, -23);
    c.lineTo(3, -26);
    c.lineTo(0, -11);
    c.lineTo(-7, -13);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(30,40,52,0.22)';
    c.beginPath();
    c.moveTo(7, -15);
    c.lineTo(13, -11);
    c.lineTo(16, 0);
    c.lineTo(4, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 0.9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-10, -3);
    c.lineTo(-5, -9);
    c.lineTo(-6, -15);
    c.moveTo(-5, -9);
    c.lineTo(2, -6);
    c.lineTo(5, -12);
    c.moveTo(2, -6);
    c.lineTo(8, -2);
    c.stroke();
    blob(c, -11, -1, 4, 1.8, '#4fae62');
    blob(c, 11, -0.6, 3.4, 1.5, '#4fae62');
  },
  d_wood(c, tm) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const limbs = [
      [-12, 0, -4, -14, 10, -27, 6],
      [-3, -11, -10, -16, -17, -24, 4],
      [3, -17, 12, -17, 19, -13, 3.4],
      [-12, 0, -18, -3, -22, -1, 3.6],
    ];
    for (const pass of [
      ['#4a2f1c', 2.6],
      ['#8a5c38', 0],
      ['#b0825a', -1],
    ]) {
      for (const l of limbs) {
        if (pass[1] < 0) {
          c.strokeStyle = 'rgba(210,170,125,0.6)';
          c.lineWidth = l[6] * 0.3;
        } else {
          c.strokeStyle = pass[0];
          c.lineWidth = l[6] + pass[1];
        }
        const o = pass[1] < 0 ? -l[6] * 0.25 : 0;
        c.beginPath();
        c.moveTo(l[0], l[1] + o);
        c.quadraticCurveTo(l[2], l[3] + o, l[4], l[5] + o);
        c.stroke();
      }
    }
    for (const p of [
      [-4, -13, 1],
      [2, -19, -1],
      [-9, -17, 1],
    ]) {
      // a plant tied to the wood, as aquarists do
      const sw = Math.sin(tm * 1.2 + p[0]) * 0.15;
      c.save();
      c.translate(p[0], p[1]);
      c.rotate(p[2] * 0.7 + sw);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(4, -5, 0, -10);
      c.quadraticCurveTo(-4, -5, 0, 0);
      c.closePath();
      paint(c, '#3fa862', '#1b6b3b', 0.9);
      c.restore();
    }
  },
  d_brain(c) {
    c.beginPath();
    c.moveTo(-14, 0);
    c.bezierCurveTo(-16, -18, 16, -18, 14, 0);
    c.closePath();
    paint(c, grad(c, 0, -14, 0, 0, '#ffc2b0', '#e27a84'), '#a84a5c', 1.5);
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(168,74,92,0.7)';
    c.lineWidth = 1.2;
    c.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      for (let x = -14; x <= 14; x += 1) {
        const y = -2.4 - k * 3.3 + Math.sin(x * 0.9 + k * 2.1) * 1.5;
        if (x === -14) {
          c.moveTo(x, y);
        } else {
          c.lineTo(x, y);
        }
      }
      c.stroke();
    }
    c.restore();
    blob(c, -5, -10.5, 4.4, 1.6, 'rgba(255,255,255,0.35)');
  },
  d_stag(c) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const limbs = [
      [0, 0, 0, -15, 4.4],
      [0, -8, -9, -18, 3.4],
      [0, -9, 9, -19, 3.4],
      [0, -15, -3, -26, 3],
      [0, -15, 5, -24, 2.8],
      [-9, -18, -14, -24, 2.6],
      [9, -19, 14, -27, 2.6],
      [-5, -13, -13, -11, 2.4],
    ];
    for (const pass of [
      ['#b84a72', 2.4],
      ['#ff8fb0', 0],
    ]) {
      c.strokeStyle = pass[0];
      for (const l of limbs) {
        c.lineWidth = l[4] + pass[1];
        c.beginPath();
        c.moveTo(l[0], l[1]);
        c.lineTo(l[2], l[3]);
        c.stroke();
      }
    }
    for (const l of limbs.slice(3)) {
      blob(c, l[2], l[3], 1.2, 1.2, '#ffe3ee');
    }
    blob(c, 0, 0, 6, 2, '#c96a8c', '#8a3a5a', 1);
  },
  d_fan(c, tm) {
    const sw = Math.sin(tm * 1.1) * 0.06;
    c.save();
    c.rotate(sw);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, -4, 25, Math.PI * 1.13, Math.PI * 1.87);
    c.closePath();
    paint(c, 'rgba(190,130,240,0.38)', '#7a4ab8', 1.2);
    c.strokeStyle = '#8f5ad0';
    c.lineWidth = 1.3;
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (1.15 + i * 0.1);
      c.beginPath();
      c.moveTo(0, -2);
      c.quadraticCurveTo(
        Math.cos(a) * 12,
        -4 + Math.sin(a) * 14,
        Math.cos(a) * 24.4,
        -4 + Math.sin(a) * 24.4,
      );
      c.stroke();
    }
    c.strokeStyle = 'rgba(143,90,208,0.7)';
    c.lineWidth = 0.9;
    for (const q of [10, 15, 20]) {
      c.beginPath();
      c.arc(0, -4, q, Math.PI * 1.14, Math.PI * 1.86);
      c.stroke();
    }
    c.strokeStyle = '#5b3a96';
    c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -6);
    c.stroke();
    c.restore();
    blob(c, 0, 0, 5, 1.8, '#6a4aa8', '#4a2f80', 1);
  },
  d_amphora(c) {
    c.lineJoin = 'round';
    c.save();
    c.translate(0, -8);
    c.rotate(-0.35);
    c.strokeStyle = '#8a4a2a';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(9, -6.5, 4, Math.PI * 1.1, Math.PI * 2.1);
    c.stroke();
    c.beginPath();
    c.arc(9, 6.5, 4, -0.1 * Math.PI, Math.PI * 0.9);
    c.stroke();
    c.beginPath();
    c.moveTo(-18, 0);
    c.bezierCurveTo(-12, -11, 0, -11, 8, -5);
    c.lineTo(15, -6);
    c.lineTo(15, 6);
    c.lineTo(8, 5);
    c.bezierCurveTo(0, 11, -12, 11, -18, 0);
    c.closePath();
    paint(c, grad(c, 0, -10, 0, 10, '#e89a6a', '#b5643c'), '#7a3e22', 1.5);
    c.strokeStyle = 'rgba(122,62,34,0.6)';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-6, -8.6);
    c.quadraticCurveTo(-8, 0, -6, 8.6);
    c.moveTo(-1, -9);
    c.quadraticCurveTo(-3, 0, -1, 9);
    c.stroke();
    blob(c, 15, 0, 2.6, 6, '#3a2014', '#7a3e22', 1.2);
    blob(c, -6, -5.5, 6, 1.6, 'rgba(255,255,255,0.3)');
    c.restore();
  },
  d_air(c, tm) {
    blob(
      c,
      0,
      -3,
      9,
      4,
      grad(c, 0, -7, 0, 1, '#b8c4cf', '#75828f'),
      '#4a5662',
      1.3,
    );
    for (const p of [
      [-4, -4],
      [0, -5],
      [4, -3.6],
      [-1, -2.4],
    ]) {
      blob(c, p[0], p[1], 0.8, 0.6, 'rgba(40,52,64,0.5)');
    }
    c.lineWidth = 0.9;
    for (let i = 0; i < 9; i++) {
      // a column of bubbles
      const k = (tm * 0.55 + i / 9) % 1;
      const x = Math.sin(tm * 3 + i * 2.3) * (1.5 + k * 5);
      const y = -6 - k * 78;
      const q = 1.2 + rnd(i * 2.7) * 1.8 + k;
      c.globalAlpha = Math.min(1, (1 - k) * 3);
      c.beginPath();
      c.arc(x, y, q, 0, TAU);
      c.fillStyle = 'rgba(255,255,255,0.2)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.stroke();
    }
    c.globalAlpha = 1;
  },
  d_arch(c) {
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-24, 0);
    c.lineTo(-23, -12);
    c.quadraticCurveTo(-21, -27, -8, -31);
    c.quadraticCurveTo(6, -35, 16, -27);
    c.quadraticCurveTo(25, -20, 24, 0);
    c.lineTo(11, 0);
    c.quadraticCurveTo(12, -17, 1, -19);
    c.quadraticCurveTo(-10, -18, -10, 0);
    c.closePath();
    paint(c, grad(c, -10, -32, 10, 0, '#b9ad9c', '#6f6558'), '#473f35', 1.5);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.beginPath();
    c.moveTo(-21, -14);
    c.quadraticCurveTo(-18, -25, -7, -28);
    c.lineTo(-9, -24);
    c.quadraticCurveTo(-16, -21, -18, -13);
    c.closePath();
    c.fill();
    for (const p of [
      [-15, -5, 1.2],
      [17, -9, 1.5],
      [15, -20, 1],
      [-4, -26, 1.1],
    ]) {
      blob(c, p[0], p[1], p[2], p[2] * 0.8, 'rgba(50,44,36,0.4)');
    }
    blob(c, -2, -31.6, 7, 2.2, '#4fae62');
    blob(c, 19, -1, 4, 1.6, '#4fae62');
    blob(c, -19, -1, 4, 1.6, '#4fae62');
    for (const p of [
      [8, -31],
      [11, -29.6],
      [5.6, -32],
    ]) {
      blob(c, p[0], p[1], 1.7, 1.7, '#ff9ccb', '#a23a70', 0.8);
    }
  },
  d_chest(c, tm) {
    c.lineJoin = 'round';
    const open = Math.max(0, Math.sin(tm * 0.8)) ** 2; // the lid lifts and lets a few bubbles go
    const box = (y, h, a, b) => {
      c.beginPath();
      c.rect(-13, y, 26, h);
      paint(c, grad(c, 0, y, 0, y + h, a, b), '#4a2c14', 1.4);
    };
    if (open > 0.05) {
      const g = c.createRadialGradient(0, -12, 1, 0, -12, 16);
      g.addColorStop(0, `rgba(255,230,120,${0.8 * open})`);
      g.addColorStop(1, 'rgba(255,230,120,0)');
      c.fillStyle = g;
      c.fillRect(-16, -28, 32, 20);
    }
    box(-12, 12, '#a8703c', '#7a4a22');
    if (open > 0.05) {
      for (const p of [
        [-7, -12.6],
        [-2, -13.4],
        [3, -12.8],
        [7.4, -13.2],
      ]) {
        blob(c, p[0], p[1], 2.2, 1.8, '#ffd24f', '#a86a10', 0.8);
      }
    }
    c.save();
    c.translate(-13, -12);
    c.rotate(-open * 0.75);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -5);
    c.quadraticCurveTo(13, -11, 26, -5);
    c.lineTo(26, 0);
    c.closePath();
    paint(c, grad(c, 0, -9, 0, 0, '#b8804a', '#8a5a2c'), '#4a2c14', 1.4);
    c.fillStyle = '#ffd24f';
    c.fillRect(4, -8, 3, 8);
    c.fillRect(19, -8, 3, 8);
    c.restore();
    c.fillStyle = '#ffd24f';
    c.strokeStyle = '#a86a10';
    c.lineWidth = 0.8;
    for (const x of [-9, 6]) {
      c.fillRect(x, -12, 3, 12);
      c.strokeRect(x, -12, 3, 12);
    }
    blob(c, 0, -8, 2.4, 2.8, '#ffe98f', '#a86a10', 1);
    c.lineWidth = 0.9;
    for (let i = 0; i < 4; i++) {
      const k = (((tm * 0.8) / TAU) * 2 + i * 0.13) % 1;
      const q = 1.4 + i * 0.4;
      if (open < 0.05 && k < 0.3) {
        continue;
      }
      c.globalAlpha = Math.min(1, (1 - k) * 2);
      c.beginPath();
      c.arc(-4 + i * 3 + Math.sin(tm * 3 + i) * 2, -14 - k * 46, q, 0, TAU);
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.stroke();
    }
    c.globalAlpha = 1;
  },
  d_wreck(c, tm) {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.save();
    c.translate(0, -2);
    c.rotate(-0.16);
    c.strokeStyle = '#4a2f1c';
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(-4, -12);
    c.lineTo(-7, -42);
    c.stroke();
    c.strokeStyle = '#8a5c38';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-4, -12);
    c.lineTo(-7, -42);
    c.stroke();
    c.strokeStyle = '#4a2f1c';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(-16, -33);
    c.lineTo(4, -35);
    c.stroke();
    const fl = Math.sin(tm * 1.5) * 2;
    c.beginPath();
    c.moveTo(-15, -32);
    c.quadraticCurveTo(-12 + fl, -24, -15, -17);
    c.lineTo(-9, -19);
    c.quadraticCurveTo(-7 + fl, -26, -8, -32.6);
    c.closePath();
    paint(c, 'rgba(240,232,210,0.8)', '#9a8f74', 1);
    c.beginPath();
    c.moveTo(-30, -14);
    c.lineTo(31, -17);
    c.quadraticCurveTo(27, -3, 14, 1);
    c.lineTo(-20, 1);
    c.quadraticCurveTo(-28, -3, -30, -14);
    c.closePath();
    paint(c, grad(c, 0, -16, 0, 2, '#a8743e', '#6a4424'), '#3e2612', 1.6);
    c.strokeStyle = 'rgba(62,38,18,0.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-27, -9);
    c.lineTo(27, -11);
    c.moveTo(-23, -4);
    c.lineTo(21, -5.4);
    c.stroke();
    c.beginPath();
    c.moveTo(2, -4);
    c.lineTo(5, -9);
    c.lineTo(9, -3);
    c.lineTo(6, 0.6);
    c.closePath();
    paint(c, '#2a1a0e', '#3e2612', 1); // a hole in the planking
    for (const x of [-16, -6]) {
      blob(c, x, -7.6, 2.8, 2.8, '#7fd0e0', '#d8b04a', 1.4);
      blob(c, x - 0.8, -8.4, 0.9, 0.9, 'rgba(255,255,255,0.8)');
    }
    c.fillStyle = '#8a5c38';
    c.strokeStyle = '#3e2612';
    c.lineWidth = 1.2;
    c.beginPath();
    c.rect(-31, -18, 63, 3.4);
    c.fill();
    c.stroke();
    c.restore();
    blob(c, -18, 0, 7, 2, '#4fae62');
    blob(c, 14, 0.4, 6, 1.8, '#4fae62');
  },
};

// Not a species: the shell that holds your pearls. Drawn through put() like everything else.
DRAW.oyster = function (c, tm) {
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-13, -4);
  c.bezierCurveTo(-17, -24, 17, -24, 13, -4);
  c.closePath();
  const g = c.createLinearGradient(-12, -20, 12, -4);
  g.addColorStop(0, '#ffe1ee');
  g.addColorStop(0.5, '#e6f1ff');
  g.addColorStop(1, '#fff3d6');
  paint(c, g, '#8a7868', 1.3);
  c.strokeStyle = 'rgba(138,120,104,0.45)';
  c.lineWidth = 0.9;
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(i * 3.6, -17.5 + Math.abs(i) * 1.6);
    c.stroke();
  }
  blob(c, 0, -4.5, 11.5, 3.6, '#f6dfe9');
  const p = c.createRadialGradient(-1.5, -9.5, 0.5, 0, -8, 4.6);
  p.addColorStop(0, '#ffffff');
  p.addColorStop(0.55, '#efeaf8');
  p.addColorStop(1, '#b9aede');
  blob(c, 0, -8, 4.4, 4.4, p, '#8d82b8', 0.8);
  blob(c, 1.6, -6.4, 1.4, 0.9, 'rgba(255,200,225,0.55)');
  c.beginPath();
  c.moveTo(-13.5, -4);
  c.quadraticCurveTo(0, 7, 13.5, -4);
  c.quadraticCurveTo(0, 1.5, -13.5, -4);
  c.closePath();
  paint(c, '#cdbcae', '#8a7868', 1.3);
  const tw = Math.max(0, Math.sin(tm * 2.5)); // a glint that comes and goes
  c.fillStyle = `rgba(255,255,255,${tw})`;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const q = i % 2 ? 0.7 : 3.2;
    c.lineTo(-2 + Math.cos(a) * q, -10.5 + Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
};

// mood 1 = fully fed. A hungry creature fades a little and its eyelids droop.
// stretch > 1 pulls the body long and thin (a fish darting), < 1 squashes it; volume is kept either way.
const STILL = {algae: 1, barnacle: 1, oyster: 1, coral: 1};
function put(c, id, x, y, scale, dir, tm, r, mood, shadow, stretch) {
  c.save();
  c.translate(x, y);
  if (shadow) {
    blob(c, 0, 1.5 * scale, 11 * scale, 2.6 * scale, 'rgba(40,30,10,0.16)');
  }
  c.globalAlpha = 0.72 + 0.28 * mood;
  c.scale(scale * dir, scale);
  const breath =
    STILL[id] || id[1] === '_' ? 0 : Math.sin(tm * 2.4 + r * 20) * 0.035;
  const k = stretch || 1;
  c.scale(k * (1 + breath), (1 - breath) / k);
  DRAW[id](c, tm, r, mood);
  c.restore();
}

// ---------- the scene's static layers ----------
const ROCKS = [
  {x: 0.19, w: 0.13, h: 0.16},
  {x: 0.55, w: 0.17, h: 0.21},
  {x: 0.84, w: 0.11, h: 0.13},
];
const FLOOR = 0.8;

function lumpArc(c, cx, cy, rx, ry, seed, amp) {
  const n = 14;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (Math.PI * i) / n;
    const k = 1 + (i === 0 || i === n ? 0 : (rnd(seed + i * 1.37) - 0.5) * amp);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n; i++) {
    c.quadraticCurveTo(
      pts[i][0],
      pts[i][1],
      (pts[i][0] + pts[i + 1][0]) / 2,
      (pts[i][1] + pts[i + 1][1]) / 2,
    );
  }
  c.lineTo(pts[n][0], pts[n][1]);
  c.closePath();
}

// Things that settle in as the pool is expanded: [kind, x, how far down the sand, size]
const DECOR = [
  ['lettuce', 0.3, 0.05, 1],
  ['urchin', 0.68, 0.1, 1],
  ['coralline', 0.42, 0.02, 1],
  ['mussels', 0.1, 0.0, 1],
  ['sponge', 0.74, 0.0, 1],
  ['urchin', 0.36, 0.22, 0.8],
  ['coralline', 0.9, 0.06, 1.1],
  ['lettuce', 0.62, 0.3, 0.9],
  ['mussels', 0.46, 0.0, 1.1],
  ['sponge', 0.06, 0.12, 0.9],
  ['urchin', 0.94, 0.2, 0.9],
  ['coralline', 0.24, 0.16, 0.9],
  ['lettuce', 0.82, 0.14, 1.1],
  ['sponge', 0.5, 0.2, 0.8],
  ['mussels', 0.78, 0.04, 0.9],
  ['urchin', 0.16, 0.3, 1],
];
const DECO = {
  urchin(c) {
    c.strokeStyle = '#5a3299';
    c.lineWidth = 1.2;
    c.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const a = Math.PI + (i / 17) * Math.PI * 1.0 + (rnd(i) - 0.5) * 0.15;
      const q = 11 + rnd(i * 3) * 4;
      c.beginPath();
      c.moveTo(0, -4);
      c.lineTo(Math.cos(a) * q, -4 + Math.sin(a) * q);
      c.stroke();
    }
    c.beginPath();
    c.ellipse(0, -4, 7, 5.5, 0, Math.PI, 0);
    c.closePath();
    paint(c, grad(c, 0, -10, 0, -3, '#a47be8', '#6f45bd'), '#4a2785', 1.2);
    blob(c, -2.5, -7, 2.2, 1, 'rgba(255,255,255,0.35)');
  },
  mussels(c) {
    for (const m of [
      [-7, 0, -0.5],
      [0, -1, 0.1],
      [7, 0, 0.6],
      [3.5, -6, 0.3],
      [-3.5, -6, -0.2],
    ]) {
      c.save();
      c.translate(m[0], m[1]);
      c.rotate(m[2]);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-5, -3, -4, -11, 0, -12);
      c.bezierCurveTo(4, -11, 5, -3, 0, 0);
      c.closePath();
      paint(c, grad(c, -4, 0, 4, 0, '#3d5488', '#1d2a4f'), '#131c38', 1);
      c.strokeStyle = 'rgba(160,190,255,0.5)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(-1.6, -3);
      c.quadraticCurveTo(-2.6, -7, -1, -10);
      c.stroke();
      c.restore();
    }
  },
  coralline(c) {
    c.strokeStyle = '#e9739f';
    c.lineCap = 'round';
    const twig = (x, y, a, len, w) => {
      const x2 = x + Math.sin(a) * len;
      const y2 = y - Math.cos(a) * len;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      c.stroke();
      if (len > 3.2) {
        twig(x2, y2, a - 0.5, len * 0.7, w * 0.8);
        twig(x2, y2, a + 0.45, len * 0.72, w * 0.8);
      } else {
        blob(c, x2, y2, 1.1, 1.1, '#ffc6dc');
      }
    };
    twig(-3, 0, -0.25, 7, 2.4);
    twig(4, 0, 0.3, 6, 2.2);
  },
  lettuce(c) {
    for (const k of [
      [-5, 0.85, '#7fd65a'],
      [4, 1, '#a6ec74'],
    ]) {
      c.beginPath();
      c.moveTo(k[0] - 4, 0);
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI + (i / 10) * Math.PI;
        const q = (10 + Math.sin(i * 2.4 + k[0]) * 2.4) * k[1];
        c.lineTo(k[0] + Math.cos(a) * q * 0.8, Math.sin(a) * q * 1.3);
      }
      c.closePath();
      paint(c, k[2], '#3f9a3a', 1.1);
      c.strokeStyle = 'rgba(255,255,255,0.3)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(k[0], -1);
      c.lineTo(k[0] - 1, -9 * k[1]);
      c.stroke();
    }
  },
  sponge(c) {
    for (const m of [
      [-5, -5, 5.5],
      [3, -7, 7],
      [8, -3.5, 4],
    ]) {
      blob(
        c,
        m[0],
        m[1],
        m[2],
        m[2] * 1.05,
        grad(c, 0, -14, 0, 0, '#ffc05a', '#ee8a2a'),
        '#b05e12',
        1.1,
      );
      blob(c, m[0], m[1] - m[2] * 0.45, m[2] * 0.36, m[2] * 0.2, '#8a4208');
    }
  },
};

/**
 * What lies on the sand whatever the pool holds: its ripples, each from
 * (x, y) to (x + w, y), bowed up; its pebbles, each an ellipse reaching q
 * to either side and 0.68 q up and down; and its scallop shells, each a fan of radius q turned by
 * `turn` radians about its hinge.
 * @param {number} W
 * @param {number} H
 * @return {{ripples: !Array<{x: number, y: number, w: number}>,
 *     pebbles: !Array<{x: number, y: number, q: number, fill: string}>,
 *     scallops: !Array<{x: number, y: number, q: number, turn: number,
 *     fill: string}>}}
 */
function sandMarks(W, H) {
  const u = unitOf(W, H);
  const fy = H * FLOOR;
  const ripples = [];
  for (let i = 0; i < 9; i++) {
    ripples.push({
      x: rnd(i * 4.1) * W,
      y: fy + (0.2 + rnd(i * 7.7) * 0.75) * (H - fy),
      w: (22 + rnd(i) * 30) * u,
    });
  }
  const pebbles = [];
  for (let i = 0; i < 16; i++) {
    pebbles.push({
      x: rnd(i * 5.3 + 1) * W,
      y: fy + (0.15 + rnd(i * 3.9) * 0.8) * (H - fy),
      q: (3 + rnd(i * 2.1) * 5) * u,
      fill: ['#8d9aa0', '#b7a58a', '#6f7f87', '#d2c3a4'][i % 4],
    });
  }
  const scallops = [];
  for (let i = 0; i < 3; i++) {
    scallops.push({
      x: W * (0.3 + i * 0.27 + rnd(i * 9.1) * 0.06),
      y: fy + (0.5 + rnd(i * 2.7) * 0.4) * (H - fy),
      q: 7 * u,
      turn: (rnd(i * 6.3) - 0.5) * 1.2,
      fill: ['#ffd0d8', '#fff0d6', '#d9c9f2'][i],
    });
  }
  return {ripples, pebbles, scallops};
}

/**
 * @param {number} W A picture's width.
 * @param {number} H Its height.
 * @return {number} The unit its details are sized by: 1 for a picture some
 *     400 pixels on its shorter side, and never very far from that.
 */
function unitOf(W, H) {
  return Math.max(0.6, Math.min(1.7, Math.min(W, H) / 400));
}

/**
 * Paints everything in the pool that never moves, once.
 * @param {number} W The pool's width.
 * @param {number} H Its height.
 * @param {number} dpr Device pixels to each of those.
 * @param {number} level How far the pool has been expanded.
 * @param {string} hab The habitat: 'reef', or anything else for the tide pool.
 * @param {function(number, number, number): !Array} layer `layer(W, H, dpr)`
 *     answers [surface, context]: whoever shows the scene says what it is
 *     painted on.
 * @param {boolean=} plain Leaves out the fine still texture: the specks on
 *     the sand and the rocks, the cracks in the rocks, the shadows and glints
 *     of the pebbles, and the worm holes. For a picture seen small or blurred,
 *     where they are many marks that nobody would miss.
 * @return {{sky: *, under: *, fore: *, u: number, fy: number}} The three
 *     layers, the size of one unit of drawing, and where the floor is.
 */
function buildScene(W, H, dpr, level, hab, layer, plain = false) {
  const fy = H * FLOOR;
  const u = unitOf(W, H);

  // sky: what shows above the water line
  const [sky, s] = layer(W, H, dpr);
  s.fillStyle = grad(s, 0, 0, 0, H * 0.36, '#6fc0ee', '#e2f5f4');
  s.fillRect(0, 0, W, H * 0.4);
  let g = s.createRadialGradient(
    W * 0.72,
    H * 0.1,
    2,
    W * 0.72,
    H * 0.1,
    H * 0.3,
  );
  g.addColorStop(0, 'rgba(255,250,215,0.25)');
  g.addColorStop(1, 'rgba(255,244,190,0)');
  s.fillStyle = g;
  s.fillRect(0, 0, W, H * 0.4);
  for (let i = 0; i < 4; i++) {
    const x = W * (0.1 + rnd(i * 3.3) * 0.8);
    const y = H * (0.05 + rnd(i * 5.1) * 0.12);
    const q = (18 + rnd(i) * 16) * u;
    for (let k = -1; k <= 1; k++) {
      blob(
        s,
        x + k * q * 0.8,
        y + Math.abs(k) * q * 0.18,
        q * 0.75,
        q * 0.36,
        'rgba(255,255,255,0.75)',
      );
    }
  }
  s.fillStyle = grad(s, 0, H * 0.15, 0, H * 0.36, '#5fb9da', '#8fd6e6');
  s.fillRect(0, H * 0.15, W, H * 0.25);
  s.fillStyle = '#7f9aa6';
  lumpArc(s, W * 0.12, H * 0.152, W * 0.2, H * 0.05, 71, 0.3);
  s.fill();
  s.fillStyle = '#93adb7';
  lumpArc(s, W * 0.93, H * 0.152, W * 0.14, H * 0.035, 83, 0.3);
  s.fill();
  s.strokeStyle = 'rgba(255,255,255,0.35)';
  s.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    const x = rnd(i * 2.9) * W;
    const y = H * (0.165 + rnd(i * 4.3) * 0.13);
    s.beginPath();
    s.moveTo(x, y);
    s.lineTo(x + 18 + rnd(i) * 30, y);
    s.stroke();
  }

  // under: everything below the surface that never moves
  const [under, c] = layer(W, H, dpr);
  g = c.createLinearGradient(0, H * 0.15, 0, H);
  g.addColorStop(0, '#58cbd4');
  g.addColorStop(0.45, '#2499b6');
  g.addColorStop(1, '#0f5a7a');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(60,160,186,0.55)';
  for (let i = 0; i < 5; i++) {
    lumpArc(
      c,
      W * (0.02 + i * 0.25),
      fy + 4,
      W * (0.14 + rnd(i * 2.2) * 0.08),
      H * (0.2 + rnd(i * 6.1) * 0.16),
      11 + i * 9,
      0.35,
    );
    c.fill();
  }
  c.fillStyle = 'rgba(28,118,150,0.6)';
  for (let i = 0; i < 4; i++) {
    lumpArc(
      c,
      W * (0.14 + i * 0.26),
      fy + 4,
      W * (0.1 + rnd(i * 3.7) * 0.07),
      H * (0.11 + rnd(i * 1.9) * 0.1),
      41 + i * 7,
      0.4,
    );
    c.fill();
  }

  // sand
  c.beginPath();
  c.moveTo(0, H);
  c.lineTo(0, fy);
  for (let x = 0; x <= W + 20; x += 20) {
    c.lineTo(x, fy + Math.sin(x * 0.02) * 4);
  }
  c.lineTo(W, H);
  c.closePath();
  c.fillStyle = grad(c, 0, fy, 0, H, '#f5e3b0', '#c7a86c');
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fillRect(0, fy - 4, W, 7 * u);
  for (let i = 0; i < 170 && !plain; i++) {
    blob(
      c,
      rnd(i * 1.7) * W,
      fy + 4 + rnd(i * 2.3) * (H - fy),
      0.9 * u,
      0.7 * u,
      i % 3 ? 'rgba(150,118,62,0.35)' : 'rgba(255,250,225,0.6)',
    );
  }
  c.strokeStyle = 'rgba(150,118,62,0.28)';
  c.lineWidth = 1.6 * u;
  c.lineCap = 'round';
  const marks = sandMarks(W, H);
  for (const {x, y, w} of marks.ripples) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w / 2, y - 5 * u, x + w, y);
    c.stroke();
  }
  c.restore();
  for (const {x, y, q, fill} of marks.pebbles) {
    if (!plain) {
      blob(c, x, y + q * 0.35, q * 1.1, q * 0.35, 'rgba(60,45,15,0.18)');
    }
    blob(c, x, y, q, q * 0.68, fill, 'rgba(40,50,56,0.5)', 1);
    if (!plain) {
      blob(
        c,
        x - q * 0.3,
        y - q * 0.25,
        q * 0.35,
        q * 0.18,
        'rgba(255,255,255,0.35)',
      );
    }
  }
  if (plain) {
    // what comes next takes up the pen as the worm casts would have left it
    c.strokeStyle = 'rgba(150,118,62,0.6)';
    c.lineWidth = 1.6 * u;
    c.lineCap = 'round';
  }
  for (let i = 0; i < 9 && !plain; i++) {
    // worm holes with their little heaps, and a few casts
    const x = rnd(i * 6.1 + 3) * W;
    const y = fy + (0.2 + rnd(i * 2.9 + 1) * 0.75) * (H - fy);
    const q = (1.6 + rnd(i) * 1.4) * u;
    blob(c, x + q * 1.6, y + q * 0.3, q * 2.2, q * 1, 'rgba(255,246,214,0.6)');
    blob(c, x, y, q, q * 0.6, 'rgba(90,66,30,0.55)');
    if (i % 3 === 0) {
      c.strokeStyle = 'rgba(150,118,62,0.6)';
      c.lineWidth = 1.6 * u;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - 9 * u, y + 6 * u);
      c.bezierCurveTo(
        x - 6 * u,
        y + 2 * u,
        x - 4 * u,
        y + 10 * u,
        x - 1 * u,
        y + 6 * u,
      );
      c.stroke();
    }
  }
  for (const {x, y, q, turn, fill} of marks.scallops) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, q, Math.PI * 1.12, Math.PI * 1.88);
    c.closePath();
    paint(c, fill, '#a8808a', 1);
    c.strokeStyle = 'rgba(168,128,138,0.6)';
    c.lineWidth = 0.8;
    for (let k = -2; k <= 2; k++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.sin(k * 0.28) * q, -Math.cos(k * 0.28) * q);
      c.stroke();
    }
    c.restore();
  }

  for (const d of DECOR.slice(0, Math.min(DECOR.length, 1 + (level || 0)))) {
    if (d[2] > 0.01) {
      continue;
    } // the ones tucked against the rocks go behind them
    c.save();
    c.translate(d[1] * W, fy + 5);
    c.scale(u * d[3] * 1.15, u * d[3] * 1.15);
    DECO[d[0]](c);
    c.restore();
  }

  // the three rocks the barnacles sit on
  ROCKS.forEach((k, i) => {
    const x = k.x * W;
    const rw = k.w * W;
    const rh = k.h * H;
    const by = fy + 6;
    blob(c, x, by + 2, rw * 1.08, 7 * u, 'rgba(50,40,15,0.2)');
    lumpArc(c, x, by, rw, rh, 5 + i * 17, 0.14);
    paint(
      c,
      grad(c, x - rw, by - rh, x + rw * 0.6, by, '#8ea3b0', '#3c4f5c'),
      '#2c3b46',
      2,
    );
    c.save();
    c.clip();
    blob(
      c,
      x - rw * 0.3,
      by - rh * 0.72,
      rw * 0.5,
      rh * 0.26,
      'rgba(255,255,255,0.14)',
    );
    blob(
      c,
      x + rw * 0.5,
      by - rh * 0.1,
      rw * 0.6,
      rh * 0.5,
      'rgba(20,30,40,0.18)',
    );
    for (let j = 0; j < 4; j++) {
      // flat facets, lit from the upper left
      const fx = x + (rnd(i * 4 + j * 2.9) - 0.5) * rw * 1.5;
      const fyy = by - rh * (0.15 + rnd(i + j * 5.1) * 0.6);
      const fw = rw * (0.2 + rnd(j * 1.3 + i) * 0.25);
      const fh = rh * (0.18 + rnd(j * 2.1) * 0.2);
      c.beginPath();
      c.moveTo(fx - fw, fyy);
      c.lineTo(fx - fw * 0.2, fyy - fh);
      c.lineTo(fx + fw, fyy - fh * 0.5);
      c.lineTo(fx + fw * 0.5, fyy + fh * 0.6);
      c.closePath();
      c.fillStyle = j % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(15,25,35,0.10)';
      c.fill();
    }
    c.fillStyle = grad(
      c,
      0,
      by - rh,
      0,
      by - rh * 0.55,
      'rgba(255,255,255,0.22)',
      'rgba(255,255,255,0)',
    );
    c.fillRect(x - rw * 1.2, by - rh * 1.2, rw * 2.4, rh * 0.7);
    c.fillStyle = grad(
      c,
      0,
      by - rh * 0.22,
      0,
      by,
      'rgba(20,35,45,0)',
      'rgba(20,35,45,0.35)',
    );
    c.fillRect(x - rw * 1.2, by - rh * 0.22, rw * 2.4, rh * 0.3);
    for (let j = 0; j < 22 && !plain; j++) {
      blob(
        c,
        x + (rnd(j * 1.7 + i * 9) - 0.5) * rw * 2,
        by - rh * 0.2 + (rnd(j * 3.1 + i) - 0.5) * 6 * u,
        1.3 * u,
        1 * u,
        'rgba(235,228,205,0.5)',
      );
    }
    c.lineCap = 'round';
    for (let j = 0; j < 4 && !plain; j++) {
      // each crack has a lit lip beside it
      const a = Math.PI * (1.2 + rnd(i * 5 + j * 2.3) * 0.6);
      const q = 0.35 + rnd(j * 3.3 + i) * 0.4;
      const px = x + Math.cos(a) * rw * q;
      const py = by + Math.sin(a) * rh * q;
      c.strokeStyle = 'rgba(255,255,255,0.2)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(px + 1.6, py + 0.6);
      c.lineTo(px + 1.6 + (rnd(j + i) - 0.5) * 16 * u, py + 0.6 + 9 * u);
      c.lineTo(px + 1.6 + (rnd(j * 7 + i) - 0.5) * 22 * u, py + 0.6 + 17 * u);
      c.stroke();
    }
    c.strokeStyle = 'rgba(30,42,50,0.6)';
    c.lineWidth = 1.5;
    for (let j = 0; j < 4 && !plain; j++) {
      const a = Math.PI * (1.2 + rnd(i * 5 + j * 2.3) * 0.6);
      const q = 0.35 + rnd(j * 3.3 + i) * 0.4;
      const px = x + Math.cos(a) * rw * q;
      const py = by + Math.sin(a) * rh * q;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + (rnd(j + i) - 0.5) * 16 * u, py + 9 * u);
      c.lineTo(px + (rnd(j * 7 + i) - 0.5) * 22 * u, py + 17 * u);
      c.stroke();
    }
    for (let j = 0; j < 7; j++) {
      const a = Math.PI * (1.25 + rnd(i * 3 + j * 1.9) * 0.5);
      const px = x + Math.cos(a) * rw * 0.97;
      const py = by + Math.sin(a) * rh * 0.97;
      blob(
        c,
        px,
        py,
        (7 + rnd(j * 2.2) * 8) * u,
        (3 + rnd(j) * 3) * u,
        j % 2 ? 'rgba(95,180,110,0.85)' : 'rgba(70,150,95,0.85)',
      );
    }
    c.restore();
  });
  for (const d of DECOR.slice(0, Math.min(DECOR.length, 1 + (level || 0)))) {
    if (d[2] <= 0.01) {
      continue;
    }
    const y = fy + 6 + d[2] * (H - fy) * 0.62;
    const k = u * d[3] * (1 + d[2]) * 1.15;
    blob(c, d[1] * W, y + 1.5 * k, 11 * k, 2.6 * k, 'rgba(40,30,10,0.16)');
    c.save();
    c.translate(d[1] * W, y);
    c.scale(k, k);
    DECO[d[0]](c);
    c.restore();
  }
  g = c.createLinearGradient(0, H * 0.72, 0, H);
  g.addColorStop(0, 'rgba(8,40,60,0)');
  g.addColorStop(1, 'rgba(8,40,60,0.28)');
  c.fillStyle = g;
  c.fillRect(0, H * 0.72, W, H * 0.28);

  if (hab === 'reef') {
    // a warm, shallow sea: clearer water, white sand, and the rock grown over with coral
    c.save();
    c.globalCompositeOperation = 'source-atop';
    g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(90,255,225,0.28)');
    g.addColorStop(0.75, 'rgba(70,225,215,0.16)');
    g.addColorStop(0.82, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,240,225,0.16)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.restore();
    const grow = (id, x, y, k, hue, flip) => {
      c.save();
      c.translate(x, y);
      c.scale(k * (flip ? -1 : 1), k);
      try {
        c.filter = `hue-rotate(${hue}deg)`;
      } catch (e) {
        /* plain colours are fine */
      }
      DRAW[id](c, 0, 0.3);
      c.restore();
      c.filter = 'none';
    };
    ROCKS.forEach((k, i) => {
      const x = k.x * W;
      const rw = k.w * W;
      const rh = k.h * H;
      const by = fy + 6;
      for (let j = 0; j < 7; j++) {
        const a = Math.PI * (1.14 + 0.72 * rnd(i * 7 + j * 3.3));
        const q = 0.72 + rnd(j * 1.9 + i) * 0.28;
        grow(
          ['d_stag', 'd_brain', 'd_fan', 'coral', 'd_brain', 'd_stag', 'coral'][
            j
          ],
          x + Math.cos(a) * rw * q,
          by + Math.sin(a) * rh * q + 3 * u,
          u * (0.8 + rnd(j * 5.1 + i) * 0.7),
          [0, 40, 0, 200, 250, 300, 90][(j + i * 2) % 7],
          j % 2,
        );
      }
    });
    for (let j = 0; j < 9; j++) {
      grow(
        ['d_fan', 'd_stag', 'coral', 'd_brain'][j % 4],
        W * (0.05 + rnd(j * 4.7 + 2) * 0.9),
        fy + 7 + rnd(j * 2.2) * 5 * u,
        u * (0.9 + rnd(j * 3.1) * 0.9),
        [0, 60, 210, 280, 330][j % 5],
        j % 2,
      );
    }
    s.fillStyle = '#e9d9a8';
    lumpArc(s, W * 0.8, H * 0.154, W * 0.11, H * 0.02, 31, 0.2);
    s.fill(); // an island with two palms on the horizon
    s.strokeStyle = '#6a4a2a';
    s.lineWidth = 2 * u;
    s.lineCap = 'round';
    for (const p of [
      [0.78, 1],
      [0.83, -1],
    ]) {
      const px = W * p[0];
      const py = H * 0.14;
      const tx = px + p[1] * 6 * u;
      const ty = py - 22 * u;
      s.beginPath();
      s.moveTo(px, py);
      s.quadraticCurveTo(px + p[1] * 1.5 * u, py - 12 * u, tx, ty);
      s.stroke();
      s.save();
      s.strokeStyle = '#3f9a52';
      s.lineWidth = 2.6 * u;
      for (let k = 0; k < 6; k++) {
        const a = Math.PI * (0.95 + k * 0.22);
        s.beginPath();
        s.moveTo(tx, ty);
        s.quadraticCurveTo(
          tx + Math.cos(a) * 8 * u,
          ty + Math.sin(a) * 9 * u - 3 * u,
          tx + Math.cos(a) * 13 * u,
          ty + Math.sin(a) * 6 * u + 3 * u,
        );
        s.stroke();
      }
      s.restore();
    }
  }

  // fore: the rock walls that frame the pool, in front of everything alive
  const [fore, f] = layer(W, H, dpr);
  for (const side of [0, 1]) {
    const mirror = t => (side ? W - t : t);
    const base = Math.max(14, W * 0.032);
    f.beginPath();
    f.moveTo(mirror(-2), H * 0.11);
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const y = H * 0.11 + (H * 0.89 * i) / n;
      const bulge = Math.pow(i / n, 3) * W * 0.06;
      f.lineTo(
        mirror(base * (0.55 + rnd(i * 3.1 + side * 50) * 0.9) + bulge),
        y,
      );
    }
    f.lineTo(mirror(-2), H + 2);
    f.closePath();
    paint(
      f,
      grad(f, mirror(0), 0, mirror(base * 2.6), 0, '#2c3840', '#5c6c75'),
      '#222d34',
      2,
    );
    for (let i = 0; i < 6; i++) {
      const y = H * (0.3 + rnd(i * 2.7 + side * 9) * 0.65);
      blob(f, mirror(base * 0.9), y, 6 * u, 3.4 * u, 'rgba(86,170,104,0.9)');
      blob(
        f,
        mirror(base * 0.4),
        y + 9 * u,
        3 * u,
        2 * u,
        'rgba(235,228,205,0.9)',
        '#857c66',
        0.8,
      );
    }
  }
  if (hab === 'reef') {
    for (const side of [0, 1]) {
      for (let i = 0; i < 7; i++) {
        const y = H * (0.3 + rnd(i * 3.7 + side * 5) * 0.65);
        const x = side
          ? W - Math.max(14, W * 0.032) * 0.8
          : Math.max(14, W * 0.032) * 0.8;
        blob(
          f,
          x,
          y,
          5.5 * u,
          4 * u,
          ['#ff9ccb', '#ffb07a', '#b08ef2'][i % 3],
          'rgba(60,20,50,0.5)',
          1,
        );
      }
    }
  }
  return {sky, under, fore, u, fy};
}

// Where each kind sits in an 88 by 88 picture of itself: x, y, scale.
const ICON_AT = {
  goby: [46, 44, 2.3],
  octopus: [44, 40, 1.75],
  barnacle: [38, 66, 2.9],
  algae: [44, 80, 1.9],
  starfish: [44, 64, 2.6],
  crab: [44, 70, 1.9],
  anemone: [44, 76, 2],
  snail: [40, 68, 2.4],
  lobster: [46, 64, 1.75],
  eel: [58, 46, 1.75],
  otter: [46, 58, 1.5],
  seal: [48, 46, 1.6],
  d_carpet: [44, 56, 2.1],
  d_red: [44, 80, 2],
  d_seiryu: [44, 74, 2.3],
  d_wood: [46, 76, 2.1],
  d_brain: [44, 60, 2.3],
  d_stag: [44, 78, 2.2],
  d_fan: [44, 76, 2.3],
  d_amphora: [42, 64, 2.1],
  d_air: [44, 78, 1.6],
  d_arch: [44, 76, 1.6],
  d_chest: [44, 66, 2.3],
  d_wreck: [46, 74, 1.25],
  lion: [46, 48, 2.1],
  mantis: [44, 68, 1.9],
  ray: [52, 46, 1.6],
  grouper: [46, 46, 1.75],
  dolphin: [44, 48, 1.3],
  orca: [46, 52, 1.25],
  coral: [44, 78, 2.2],
  urchin: [44, 66, 2.1],
  shrimp: [40, 70, 1.9],
  clown: [46, 44, 2.3],
  trigger: [44, 44, 2],
  shark: [48, 48, 1.5],
  hermit: [42, 70, 2.3],
  puffer: [44, 46, 2.3],
  turtle: [42, 48, 1.75],
  jelly: [44, 36, 2],
  seahorse: [46, 50, 2.1],
};
const icon88 = (c, id) => {
  const a = ICON_AT[id];
  put(c, id, a[0], a[1], a[2], 1, 0.5, ICON, 1, false);
};

export {
  ICON,
  rnd,
  put,
  blob,
  buildScene,
  icon88,
  unitOf,
  sandMarks,
  ROCKS,
  FLOOR,
  DRAW,
};
