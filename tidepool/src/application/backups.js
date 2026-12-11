export const HOURLY = 'hour';

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

const KEPT_HOURLY = 6;
const KEPT_OTHER = 6;

const EARLIER_DAYS_KEPT = 7;
const DAYS_KEPT_WITH_TODAY = EARLIER_DAYS_KEPT + 1;

const utcDayOf = at => Math.floor(at / DAY_MS);

export function backupsOf(stored) {
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.filter(
    backup => backup && typeof backup.at === 'number' && backup.save,
  );
}

export function isHourlyDue(backups, now) {
  return backups.length === 0 || now - backups[0].at >= HOUR_MS;
}

export function withBackup(backups, backup) {
  let hourly = 0;
  let other = 0;
  const days = new Set();
  return [backup, ...backups].filter(kept => {
    if (kept.why !== HOURLY) {
      return other++ < KEPT_OTHER;
    }
    const day = utcDayOf(kept.at);
    const isLastOfDay = !days.has(day);
    days.add(day);
    return (
      hourly++ < KEPT_HOURLY ||
      (isLastOfDay && days.size <= DAYS_KEPT_WITH_TODAY)
    );
  });
}
