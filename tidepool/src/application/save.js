/**
 * @fileoverview What a save holds and how one is read back, whatever it is
 * kept in. Storage itself is a port: `{read(), write(text)}`.
 */

import * as clock from '../domain/clock.js';
import {restoreResidents} from '../domain/residents.js';
import * as sim from '../domain/sim.js';

/**
 * Upgrades that do something else under these rules than under the first:
 * a tap and a bubble were doubled by each level, and are now a share of
 * what the shores make that each level adds to.
 */
const CHANGED_UPGRADES = ['tap', 'drift'];

/**
 * The first rules, as far as a save from them needs: what a pearl added to
 * everything, and how pearls were counted.
 */
const FIRST = {pearlBonus: 0.1, prestigeAt: 1e7};
/** The most pearls a pool could own under the first rules: 800 more for each shore beyond the first. */
const firstPearlMax = state =>
  1200 + 800 * Object.values(state.habs || {}).filter(Boolean).length;
/** The pearls a shell held under the first rules, after so many spring tides. */
const firstShell = springs => 20 + 10 * (springs || 0);

/**
 * Once, for a save from the first rules, so that nobody has less on the day
 * the rules change than they had the day before:
 * - the pearls spent on an upgrade that now does something else are given
 *   back to be spent again, and the upgrade is taken off;
 * - the pearls a spring tide would have brought then are given, beside the
 *   ones the shores' life is counted in, like a seahorse's;
 * - a pearl adds less than it did, so the shores are tended as many times
 *   as make up for it: they make at least what they made before.
 * What was done is kept, for the next step to tell of it.
 * @param {!Object<string, *>} state
 */
function bringToTheseRules(state) {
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
  // the shores that were open then, before these rules open any more
  const most = firstPearlMax(state);
  const had = Math.min(state.pearls, most);
  const ready =
    state.life >= FIRST.prestigeAt
      ? Math.floor(Math.sqrt(state.life / FIRST.prestigeAt))
      : 0;
  const shell = Math.max(
    0,
    Math.min(firstShell(state.springs), most - had, ready),
  );
  if (shell > 0) {
    state.pearls += shell;
    state.gifts = (state.gifts || 0) + shell;
    // the life that filled the shell has been paid for
    state.life = 0;
  }
  sim.openHabitatsAsBefore(state);
  const before = 1 + had * FIRST.pearlBonus;
  const now = 1 + Math.min(state.pearls, sim.pearlMax(state)) * sim.PEARL_BONUS;
  const care = Math.max(
    0,
    Math.ceil(Math.log(before / now) / Math.log(1 + sim.CARE_STEP)),
  );
  state.care = (state.care || 0) + care;
  if (pearls > 0 || shell > 0 || care > 0) {
    // what had been spent once this was done: the next step tells of it until more is
    state.refund = {
      pearls,
      ups,
      shell,
      care,
      was: FIRST.pearlBonus,
      spent: state.spent,
      springs: state.springs || 0,
    };
  }
}

/**
 * The deeds of counting tides, from when a tide lasted a minute and a half,
 * and what each is now that there are two a day. One earned then is earned
 * still, under its new name only: a deed counts for what it adds once.
 */
const TIDE_DEEDS = {
  tides_10: 'tides_2',
  tides_50: 'tides_14',
  tides_200: 'tides_60',
};
/**
 * The first rules of the pace of weeks: the reef asks more pearls than it
 * did, and the last kinds of each shore cost more.
 */
const PACE_OF_WEEKS = 4;
/** The note a save from before the pace of weeks tells, named by its text. */
const PACE_NOTE = 'notePace';
/** The note a save from before real time has told, named by its text. */
const REAL_TIME_NOTE = 'noteRealTime';

/**
 * Brings a pool from before it kept the player's time onto the wall's
 * clock. Nothing is owed for it, so it is not a change of `RULES`: the tide
 * clock of those days (`tideT`) goes; the deeds are renamed; and no tide is
 * counted for the time before, the high waters begun by now being taken as
 * counted (or by the moment it was left, where the machine's clock has been
 * set back since).
 *
 * A save that had the old clock and has never been on real time says once
 * what has changed. One that has been (it has its count of high waters) and
 * has the old clock again was saved by a session begun before the change
 * and still open, which keeps what it does not know and adds its own clock:
 * that is nothing to tell of again, each time such a session saves.
 * @param {!Object<string, *>} state
 * @param {!Object<string, *>} stored The pool as it was kept.
 * @param {number} now Milliseconds.
 */
function bringToRealTime(state, stored, now) {
  const isOnRealTime = Number.isFinite(stored.tideN);
  if ('tideT' in stored) {
    delete state.tideT;
    if (!isOnRealTime) {
      state.notes = [...new Set([...(state.notes || []), REAL_TIME_NOTE])];
    }
  }
  for (const [was, is] of Object.entries(TIDE_DEEDS)) {
    if (state.ach[was]) {
      state.ach[is] = true;
    }
    delete state.ach[was];
  }
  if (!isOnRealTime) {
    state.tideN = clock.highsBegun(Math.max(now, stored.last || 0));
  }
}

/**
 * Puts a pool read back at this moment with nothing owed for the time since
 * it was kept, in what it gathers or in tides counted: for one taken back to
 * as it stood, which nobody was away from meanwhile.
 * @param {!Object<string, *>} state What `restoreState` made.
 * @param {number} now Milliseconds.
 */
export function standAt(state, now) {
  state.last = now;
  state.wall = now;
  state.tideN = Math.max(state.tideN, clock.highsBegun(now));
}

/**
 * Brings a stored pool up to date with the rules as they are now. Its
 * moment is the one it was left at: the time since has still to pass, and
 * whoever took the pool up lets it (`secondsAway`), which is where the tides
 * of the absence are counted.
 * @param {*} stored Whatever came out of storage.
 * @param {number} now Milliseconds.
 * @return {?Object<string, *>} A playable state, or null when it is not a save.
 */
export function restoreState(stored, now) {
  if (!stored || typeof stored.n !== 'number') {
    return null;
  }
  // what is read back is the pool's own from here on, and what was stored stays as it was
  stored = structuredClone(stored);
  const fresh = sim.newState(now);
  const state = Object.assign(fresh, stored, {
    counts: Object.assign(fresh.counts, stored.counts),
  });
  // a shore set aside before some kinds existed has none of them, and keeps working all the same
  for (const [hab, shore] of Object.entries(state.away || {})) {
    state.away[hab] = Object.assign(
      {life: 0, level: 0, bloom: 0, decor: [], asBefore: false},
      shore,
      {
        counts: Object.assign(sim.newState(now).counts, shore.counts),
      },
    );
  }
  // the residents, made safe to play: a save from before them has none
  state.res = restoreResidents(stored.res);
  bringToRealTime(state, stored, now);
  // the pool's moment is where it was left; one that never said is at now
  state.wall = stored.last || now;
  state.zone = Number.isFinite(stored.zone) ? stored.zone : 0;
  if (state.shells === 0 && !stored.hab) {
    // visitors greeted before shells existed still left theirs
    state.shells = Object.values(state.visits).reduce((a, b) => a + b, 0);
  }
  // an upgrade that has since got cheaper gives the difference back; none is ever charged more
  const worth = sim.UPGRADES.reduce((sum, up) => {
    for (let level = 0; level < sim.upLevel(state, up.id); level++) {
      sum += sim.upCost(up.id, level);
    }
    return sum;
  }, 0);
  state.spent = Math.min(state.spent || 0, worth);
  // a save without the mark of the rules it was kept by is from the first ones, 0.1.6 and before
  if (!stored.rules) {
    bringToTheseRules(state);
  }
  // a pool kept by the rules before the pace of weeks keeps the reef it had the pearls for, and what
  // it owns there costs and makes what it did until a spring tide washes that shore
  if ((stored.rules || 0) < PACE_OF_WEEKS) {
    sim.openHabitatsAsBefore(state);
    sim.keepShoresAsBefore(state);
    // a save that has been under these rules and is marked by older ones again was saved by a session
    // begun before the change and still open: that is nothing to tell of twice. Such a session shows
    // and sells every kind by the old figures while it has the pool, and its shores are marked here by
    // what they hold, so the pool is read back as that session showed it: a kind bought at today's
    // price in between is then kept as before too, until a spring tide washes its shore
    if (!('asBefore' in stored)) {
      state.notes = [...new Set([...(state.notes || []), PACE_NOTE])];
    }
  }
  state.rules = sim.RULES;
  sim.openHabitats(state);
  // saves from before there was a limit
  state.pearls = Math.min(state.pearls, sim.pearlMax(state));
  return state;
}

/**
 * @param {?Object<string, *>} state
 * @param {number} now Milliseconds.
 * @return {number} Seconds since the state was last saved.
 */
export function secondsAway(state, now) {
  return state && state.last ? Math.max(0, (now - state.last) / 1000) : 0;
}

const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * A save as text that survives being copied about.
 * @param {!Object<string, *>} save
 * @return {string}
 */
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

/**
 * @param {string} text What `encodeSave` made.
 * @return {?Object<string, *>} The save, or null when the text is not one.
 */
export function decodeSave(text) {
  // a save pasted with something round it is the longest run of its letters
  const runs = String(text)
    .split(/[^A-Za-z0-9+/=\s]+/)
    .map(run => run.replace(/[\s=]/g, ''))
    .sort((a, b) => b.length - a.length);
  return decodeRun(runs[0] || '');
}

/**
 * @param {string} clean Nothing but the letters of a save.
 * @return {?Object<string, *>} The save, or null when it is not one.
 */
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
