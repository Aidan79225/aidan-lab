/**
 * @fileoverview The saves kept behind the one in play: one an hour while the
 * pool is played, and one before anything that could undo a great deal at
 * once. They are what the pool is brought back from when it is lost.
 */

/**
 * A save as it stood at one moment, and why it was kept.
 * @typedef {{at: number, why: string, save: !Object<string, *>}} Backup
 */

/** Why a backup is kept without anybody asking. */
export const HOURLY = 'hour';

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** How many of the hourly backups are kept, and how many of the rest. */
const KEPT_HOURLY = 6;
const KEPT_OTHER = 6;

/** How many earlier days keep the last hourly backup made in them. */
const KEPT_DAILY = 7;

/**
 * @param {*} stored Whatever came out of storage.
 * @return {!Array<!Backup>} The backups in it, newest first.
 */
export function backupsOf(stored) {
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.filter(
    backup => backup && typeof backup.at === 'number' && backup.save,
  );
}

/**
 * @param {!Array<!Backup>} backups Newest first.
 * @param {number} now Milliseconds.
 * @return {boolean} Whether an hour has gone by since the last backup of
 *     any kind.
 */
export function isHourlyDue(backups, now) {
  return backups.length === 0 || now - backups[0].at >= HOUR_MS;
}

/**
 * @param {!Array<!Backup>} backups Newest first.
 * @param {!Backup} backup One more.
 * @return {!Array<!Backup>} Those worth keeping, newest first: the last few
 *     hourly ones, the last of each of some days before, and the last few
 *     of the others. A pool lost and left open cannot push out, an hour at
 *     a time, every backup of the pool it was.
 */
export function withBackup(backups, backup) {
  let hourly = 0;
  let other = 0;
  const days = new Set();
  return [backup, ...backups].filter(kept => {
    if (kept.why !== HOURLY) {
      return other++ < KEPT_OTHER;
    }
    const day = Math.floor(kept.at / DAY_MS);
    const isLastOfDay = !days.has(day);
    days.add(day);
    return (
      hourly++ < KEPT_HOURLY || (isLastOfDay && days.size <= KEPT_DAILY + 1)
    );
  });
}
