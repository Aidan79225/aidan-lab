import * as sim from '../domain/sim.js';
import {minutesText} from './translator.js';

export function presentTimeAway(t, back) {
  if (!(back.gained > 0)) {
    return back.ate > 0
      ? {title: t('backTitle'), lines: [t('backAte', back.ate)]}
      : null;
  }
  const gained = sim.fmt(back.gained);
  const wasAwayLongerThanPaid = back.awayMinutes > back.minutes;
  return {
    title: t('backTitle'),
    lines: [
      t('backAway', minutesText(t, back.awayMinutes)),
      wasAwayLongerThanPaid
        ? t('backGatheredCapped', gained, minutesText(t, back.minutes))
        : t('backGathered', gained),
      ...(back.ate > 0 ? [t('backAte', back.ate)] : []),
    ],
  };
}
