/**
 * @fileoverview What is said to a player who comes back to the pool: how
 * long they were gone and what it gathered meanwhile, the same wherever the
 * game is played.
 */

import * as sim from '../domain/sim.js';
import {spanText} from './translator.js';

/**
 * @param {function(string, ...*): string} t
 * @param {{gained: number, minutes: number, awayMinutes: number,
 *     ate: (number|undefined)}} back What the session paid for the time
 *     away, and what the residents ate meanwhile.
 * @return {?{title: string, lines: !Array<string>}} What to tell, a
 *     sentence a line; null when nothing was gathered or eaten, which is
 *     not told.
 */
export function presentTimeAway(t, back) {
  if (!(back.gained > 0)) {
    // a pool that made nothing still lost what its residents ate
    return back.ate > 0
      ? {title: t('backTitle'), lines: [t('backAte', back.ate)]}
      : null;
  }
  const gained = sim.fmt(back.gained);
  // the pool gathers for so long and no longer: a longer absence says so
  const isCapped = back.awayMinutes > back.minutes;
  return {
    title: t('backTitle'),
    lines: [
      t('backAway', spanText(t, back.awayMinutes)),
      isCapped
        ? t('backGatheredCapped', gained, spanText(t, back.minutes))
        : t('backGathered', gained),
      ...(back.ate > 0 ? [t('backAte', back.ate)] : []),
    ],
  };
}
