/**
 * @fileoverview Keeps a short account of how the app asks for the backdrop
 * in Claude's own store, where it can be read back from outside the app:
 * which backdrop is drawn, how often it is asked for, and how often the
 * stage hands a new picture. What is seen in the app and not in any test is
 * found out from this.
 */

import type {EngineInterface} from 'claude-code';

const WATCH = 'watch';
/** How often the account is written, in milliseconds. */
const EVERY_MS = 10000;
/** The gaps between two asks, by their upper bound in milliseconds. */
const GAPS = [150, 500, 3000, Infinity] as const;

/** What one stretch of asks came to. */
interface Stretch {
  from: number;
  asks: number;
  gaps: number[];
  longest: number;
  pictures: number;
  covered: number;
  drawn: Record<string, number>;
}

function newStretch(from: number): Stretch {
  return {
    from,
    asks: 0,
    gaps: GAPS.map(() => 0),
    longest: 0,
    pictures: 0,
    covered: 0,
    drawn: {},
  };
}

// One session, one module: what it has counted so far.
let stretchNow: Stretch | null = null;
let askedAt = 0;
let sourceNow = '';
const kept: unknown[] = [];

/**
 * Counts one ask at `now`: `drawn` names what was drawn (the surface and
 * the backdrop or shader file), `source` is the picture handed and
 * `isCovered` whether it lies under a cover.
 */
export function countBackdrop(
  $: EngineInterface,
  now: number,
  drawn: string,
  source: string,
  isCovered: boolean,
): void {
  const stretch = (stretchNow ??= newStretch(now));
  if (stretch.asks > 0 || askedAt > 0) {
    const gap = now - askedAt;
    stretch.gaps[GAPS.findIndex(most => gap <= most)]++;
    stretch.longest = Math.max(stretch.longest, gap);
  }
  askedAt = now;
  stretch.asks++;
  stretch.drawn[drawn] = (stretch.drawn[drawn] ?? 0) + 1;
  if (source !== sourceNow) {
    sourceNow = source;
    stretch.pictures++;
    if (isCovered) {
      stretch.covered++;
    }
  }
  if (now - stretch.from >= EVERY_MS) {
    stretchNow = null;
    kept.push({...stretch, until: now, bytes: source.length});
    // the last three minutes
    kept.splice(0, Math.max(0, kept.length - 18));
    void $.store.set(WATCH, kept).catch(() => undefined);
  }
}
