/**
 * @fileoverview What a save holds and how one is read back, whatever it is
 * kept in. Storage itself is a port: `{read(), write(text)}`.
 */

import * as sim from '../domain/sim.js';

/**
 * Brings a stored pool up to date with the rules as they are now.
 * @param {*} stored Whatever came out of storage.
 * @param {number} now Milliseconds.
 * @return {?Object<string, *>} A playable state, or null when it is not a save.
 */
export function restoreState(stored, now) {
  if (!stored || typeof stored.n !== 'number') {
    return null;
  }
  const fresh = sim.newState(now);
  const state = Object.assign(fresh, stored, {
    counts: Object.assign(fresh.counts, stored.counts),
  });
  if (state.shells === 0 && !stored.hab) {
    // visitors greeted before shells existed still left theirs
    state.shells = Object.values(state.visits).reduce((a, b) => a + b, 0);
  }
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
