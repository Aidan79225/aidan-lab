const BPM = 72;
const STEP = 60 / BPM / 4;
const SWING_S = 0.035;
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = {
  Fmaj7: {root: 41, notes: [57, 60, 64, 67]},
  Em7: {root: 40, notes: [55, 59, 62, 67]},
  Dm9: {root: 38, notes: [57, 60, 64, 65]},
  Cmaj7: {root: 36, notes: [55, 59, 60, 64]},
};
const PROGRESSION = [CHORDS.Fmaj7, CHORDS.Em7, CHORDS.Dm9, CHORDS.Cmaj7];
const C_MAJOR_PENTATONIC = [69, 72, 74, 76, 79, 81, 84];
const BARS_PER_DRUM_REST = 8;
const DAY_CUTOFF_HZ = 3600;
const NIGHT_CUTOFF_DROP_HZ = 1700;
const AFTER_PAUSE_LEAD_S = 0.05;

let ctx = null;
let bus = null;
let tone = null;
let wobble = null;
let noise = null;
let timer = 0;
let wanted = false;
let step = 0;
let nextT = 0;
let bar = 0;
let walk = 3;

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return ctx;
}

function build() {
  const c = context();
  bus = c.createGain();
  bus.gain.value = 0;
  tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = DAY_CUTOFF_HZ;
  tone.Q.value = 0.3;
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -22;
  squash.ratio.value = 4;
  bus.connect(tone).connect(squash).connect(c.destination);

  wobble = tapeWobble(c);
  noise = whiteNoise(c);
  surfThatSwells(c);
  steadyHiss(c);
}

function tapeWobble(c) {
  const speed = c.createGain();
  speed.gain.value = 7;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.37;
  lfo.connect(speed);
  lfo.start();
  return speed;
}

function whiteNoise(c) {
  const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    d[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function surfThatSwells(c) {
  const surf = c.createBufferSource();
  surf.buffer = noise;
  surf.loop = true;
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 700;
  const swell = c.createGain();
  swell.gain.value = 0.11;
  const tide = c.createOscillator();
  tide.frequency.value = 0.09;
  const depth = c.createGain();
  depth.gain.value = 0.07;
  tide.connect(depth).connect(swell.gain);
  tide.start();
  surf.connect(low).connect(swell).connect(bus);
  surf.start();
}

function steadyHiss(c) {
  const hiss = c.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const high = c.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 4500;
  const quiet = c.createGain();
  quiet.gain.value = 0.014;
  hiss.connect(high).connect(quiet).connect(bus);
  hiss.start();
}

function voice(type, freq, t, attack, hold, release, level, detune) {
  const c = ctx;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  if (detune) {
    o.detune.value = detune;
  }
  wobble.connect(o.detune);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(level, t + attack);
  g.gain.setValueAtTime(level * 0.8, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + attack + hold + release + 0.05);
}
function hit(t, kind, freq, q, level, length) {
  const c = ctx;
  const s = c.createBufferSource();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  s.buffer = noise;
  f.type = kind;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random());
  s.stop(t + length + 0.02);
}
function kick(t, level) {
  const c = ctx;
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.setValueAtTime(115, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + 0.3);
}

function isDrumRestBar(n) {
  return n % BARS_PER_DRUM_REST === BARS_PER_DRUM_REST - 1;
}

function rollChordUp(chord, t, beat) {
  chord.notes.forEach((n, i) => {
    voice('sine', hz(n), t + i * 0.028, 0.03, beat * 2.6, beat * 1.2, 0.05);
    voice('triangle', hz(n), t + i * 0.028, 0.03, beat * 2.2, beat, 0.022, 8);
  });
}

function wanderingNote(t) {
  walk = Math.max(
    0,
    Math.min(
      C_MAJOR_PENTATONIC.length - 1,
      walk + Math.floor(Math.random() * 5) - 2,
    ),
  );
  voice('triangle', hz(C_MAJOR_PENTATONIC[walk]), t, 0.01, 0.06, 0.7, 0.045);
}

function dustOnTheRecord(t) {
  hit(
    t + Math.random() * STEP,
    'bandpass',
    2500 + Math.random() * 3000,
    2,
    0.02 + Math.random() * 0.03,
    0.006,
  );
}

function play(s, t) {
  const chord = PROGRESSION[bar % PROGRESSION.length];
  const beat = 60 / BPM;
  const rest = isDrumRestBar(bar);
  if (s % 2 === 1) {
    t += SWING_S;
  }
  if (s === 0) {
    rollChordUp(chord, t, beat);
    voice('sine', hz(chord.root), t, 0.02, beat * 1.3, beat * 0.5, 0.2);
  }
  if (s === 10) {
    voice(
      'sine',
      hz(chord.root + (bar % 2 ? 7 : 0)),
      t,
      0.02,
      beat * 0.6,
      beat * 0.4,
      0.15,
    );
    if (bar % 2) {
      chord.notes
        .slice(1)
        .forEach(n =>
          voice('sine', hz(n), t, 0.02, beat * 0.5, beat * 0.6, 0.03),
        );
    }
  }
  if (!rest) {
    if (s === 0 || s === 10) {
      kick(t, 0.36);
    } else if (s === 7) {
      kick(t, 0.18);
    }
    if (s === 4 || s === 12) {
      hit(t, 'bandpass', 1700, 0.8, 0.13, 0.15);
      hit(t, 'highpass', 5000, 0.5, 0.03, 0.08);
    }
    if (s % 2 === 0) {
      hit(t, 'highpass', 7500, 0.5, s % 4 === 2 ? 0.035 : 0.02, 0.045);
    }
  }
  if (
    (s === 3 || s === 6 || s === 8 || s === 11 || s === 14) &&
    Math.random() < (rest ? 0.6 : 0.3)
  ) {
    wanderingNote(t);
  }
  if (Math.random() < 0.2) {
    dustOnTheRecord(t);
  }
}

function schedule() {
  if (!ctx || ctx.state !== 'running') {
    return;
  }
  if (nextT < ctx.currentTime) {
    nextT = ctx.currentTime + AFTER_PAUSE_LEAD_S;
  }
  while (nextT < ctx.currentTime + 0.35) {
    play(step, nextT);
    nextT += STEP;
    step = (step + 1) % 16;
    if (step === 0) {
      bar++;
    }
  }
}

function setMusic(on) {
  wanted = on;
  if (on && !bus) {
    build();
  }
  if (!bus) {
    return;
  }
  const c = context();
  if (c.state === 'suspended' && !window.document.hidden) {
    c.resume();
  }
  bus.gain.cancelScheduledValues(c.currentTime);
  bus.gain.setTargetAtTime(on ? 0.85 : 0, c.currentTime, on ? 1.2 : 0.15);
  if (on && !timer) {
    timer = setInterval(schedule, 90);
  }
  if (!on && timer) {
    clearInterval(timer);
    timer = 0;
  }
}
function setNight(k) {
  if (tone) {
    tone.frequency.setTargetAtTime(
      DAY_CUTOFF_HZ - NIGHT_CUTOFF_DROP_HZ * k,
      ctx.currentTime,
      1.5,
    );
  }
}
function pause() {
  if (ctx && ctx.state === 'running') {
    ctx.suspend();
  }
}
function resume() {
  if (ctx && ctx.state === 'suspended') {
    ctx.resume();
  }
}

export const Music = {
  context,
  setMusic,
  setNight,
  pause,
  resume,
  get playing() {
    return wanted;
  },
};
