import * as clock from '../domain/clock.js';
import {restoreResidents} from '../domain/residents.js';
import * as sim from '../domain/sim.js';

const CHANGED_UPGRADES = ['tap', 'drift'];

const FIRST_RULES = {
  pearlBonus: 0.1,
  prestigeAt: 1e7,
  pearlMax: 1200,
  pearlMaxPerExtraShore: 800,
  shell: 20,
  shellPerSpring: 10,
};
const firstPearlMax = state =>
  FIRST_RULES.pearlMax +
  FIRST_RULES.pearlMaxPerExtraShore *
    Object.values(state.habs || {}).filter(Boolean).length;
const firstShell = springs =>
  FIRST_RULES.shell + FIRST_RULES.shellPerSpring * (springs || 0);

function refundChangedUpgrades(state) {
  let pearls = 0;
  const ups = [];
  for (const id of CHANGED_UPGRADES) {
    const level = sim.upLevel(state, id);
    for (let i = 0; i < level; i++) {
      pearls += sim.upCost(id, i);
    }
    if (level > 0) {
      ups.push(id);
      delete state.up[id];
    }
  }
  state.spent = Math.max(0, (state.spent || 0) - pearls);
  return {pearls, ups};
}

function giveShellOfFirstRules(state, had, most) {
  const ready =
    state.life >= FIRST_RULES.prestigeAt
      ? Math.floor(Math.sqrt(state.life / FIRST_RULES.prestigeAt))
      : 0;
  const shell = Math.max(
    0,
    Math.min(firstShell(state.springs), most - had, ready),
  );
  if (shell > 0) {
    state.pearls += shell;
    state.gifts = (state.gifts || 0) + shell;
    state.life = 0;
  }
  return shell;
}

function tendToMakeUpForPearls(state, had) {
  const before = 1 + had * FIRST_RULES.pearlBonus;
  const now = 1 + Math.min(state.pearls, sim.pearlMax(state)) * sim.PEARL_BONUS;
  const care = Math.max(
    0,
    Math.ceil(Math.log(before / now) / Math.log(1 + sim.CARE_STEP)),
  );
  state.care = (state.care || 0) + care;
  return care;
}

function bringFromFirstRules(state) {
  const {pearls, ups} = refundChangedUpgrades(state);
  const most = firstPearlMax(state);
  const had = Math.min(state.pearls, most);
  const shell = giveShellOfFirstRules(state, had, most);
  sim.openHabitatsAsBefore(state);
  const care = tendToMakeUpForPearls(state, had);
  if (pearls > 0 || shell > 0 || care > 0) {
    state.refund = {
      pearls,
      ups,
      shell,
      care,
      was: FIRST_RULES.pearlBonus,
      spent: state.spent,
      springs: state.springs || 0,
    };
  }
}

const TIDE_DEEDS = {
  tides_10: 'tides_2',
  tides_50: 'tides_14',
  tides_200: 'tides_60',
};
const PACE_OF_WEEKS = 4;
const PACE_NOTE = 'notePace';
const REAL_TIME_NOTE = 'noteRealTime';

function addNote(state, id) {
  state.notes = [...new Set([...(state.notes || []), id])];
}

function renameTideDeeds(state) {
  for (const [was, is] of Object.entries(TIDE_DEEDS)) {
    if (state.ach[was]) {
      state.ach[is] = true;
    }
    delete state.ach[was];
  }
}

function bringToRealTime(state, stored, now) {
  const isOnRealTime = Number.isFinite(stored.tideN);
  if ('tideT' in stored) {
    delete state.tideT;
    if (!isOnRealTime) {
      addNote(state, REAL_TIME_NOTE);
    }
  }
  if (!isOnRealTime) {
    state.tideN = clock.highsBegun(Math.max(now, stored.last || 0));
  }
}

export function standAt(state, now) {
  state.last = now;
  state.wall = now;
  state.tideN = Math.max(state.tideN, clock.highsBegun(now));
}

function giveEveryShoreEveryKind(state, now) {
  for (const [hab, shore] of Object.entries(state.away || {})) {
    state.away[hab] = Object.assign(
      {life: 0, level: 0, bloom: 0, decor: [], asBefore: false},
      shore,
      {
        counts: Object.assign(sim.newState(now).counts, shore.counts),
      },
    );
  }
}

function giveShellsForVisitsBeforeShells(state, stored) {
  const isFromBeforeShells = state.shells === 0 && !stored.hab;
  if (isFromBeforeShells) {
    state.shells = Object.values(state.visits).reduce((a, b) => a + b, 0);
  }
}

function refundCheaperUpgrades(state) {
  const worth = sim.UPGRADES.reduce((sum, up) => {
    for (let level = 0; level < sim.upLevel(state, up.id); level++) {
      sum += sim.upCost(up.id, level);
    }
    return sum;
  }, 0);
  state.spent = Math.min(state.spent || 0, worth);
}

function keepAsBeforePaceOfWeeks(state, stored) {
  sim.openHabitatsAsBefore(state);
  sim.keepShoresAsBefore(state);
  const hasBeenUnderPaceOfWeeks = 'asBefore' in stored;
  if (!hasBeenUnderPaceOfWeeks) {
    addNote(state, PACE_NOTE);
  }
}

const FIRST_RULES_VERSION = 0;

function rulesOf(stored) {
  return stored.rules || FIRST_RULES_VERSION;
}

const MIGRATIONS_OLDEST_FIRST = [
  {
    appliesTo: () => true,
    bring: (state, stored) => giveShellsForVisitsBeforeShells(state, stored),
  },
  {appliesTo: () => true, bring: state => refundCheaperUpgrades(state)},
  {
    appliesTo: stored => rulesOf(stored) === FIRST_RULES_VERSION,
    bring: state => bringFromFirstRules(state),
  },
  {
    appliesTo: stored => rulesOf(stored) < PACE_OF_WEEKS,
    bring: (state, stored) => keepAsBeforePaceOfWeeks(state, stored),
  },
];

export function restoreState(stored, now) {
  if (!stored || typeof stored.n !== 'number') {
    return null;
  }
  stored = structuredClone(stored);
  const fresh = sim.newState(now);
  const state = Object.assign(fresh, stored, {
    counts: Object.assign(fresh.counts, stored.counts),
  });
  giveEveryShoreEveryKind(state, now);
  state.res = restoreResidents(stored.res);
  renameTideDeeds(state);
  bringToRealTime(state, stored, now);
  state.wall = stored.last || now;
  state.zone = Number.isFinite(stored.zone) ? stored.zone : 0;
  for (const migration of MIGRATIONS_OLDEST_FIRST) {
    if (migration.appliesTo(stored)) {
      migration.bring(state, stored);
    }
  }
  state.rules = sim.RULES;
  sim.openHabitats(state);
  state.pearls = Math.min(state.pearls, sim.pearlMax(state));
  return state;
}

const MS_PER_SECOND = 1000;

export function secondsAway(state, now) {
  return state && state.last
    ? Math.max(0, (now - state.last) / MS_PER_SECOND)
    : 0;
}

const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeSave(save) {
  const bytes = new TextEncoder().encode(JSON.stringify(save));
  let text = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    text += BASE64[a >> 2];
    text += BASE64[((a & 3) << 4) | ((b || 0) >> 4)];
    text += b === undefined ? '=' : BASE64[((b & 15) << 2) | ((c || 0) >> 6)];
    text += c === undefined ? '=' : BASE64[c & 63];
  }
  return text;
}

function longestRunOfSaveLetters(text) {
  const runs = String(text)
    .split(/[^A-Za-z0-9+/=\s]+/)
    .map(run => run.replace(/[\s=]/g, ''))
    .sort((a, b) => b.length - a.length);
  return runs[0] || '';
}

export function decodeSave(text) {
  return decodeRun(longestRunOfSaveLetters(text));
}

function decodeRun(clean) {
  const bytes = [];
  let bits = 0;
  let held = 0;
  for (const letter of clean) {
    const value = BASE64.indexOf(letter);
    if (value < 0) {
      return null;
    }
    held = (held << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((held >> bits) & 255);
    }
  }
  try {
    const save = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes)));
    return save && save.st && typeof save.st.n === 'number' ? save : null;
  } catch (e) {
    return null;
  }
}
