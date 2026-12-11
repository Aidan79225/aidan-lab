export const DAY_S = 86400;

export const DAY_STARTS_H = 6;

export const TIDE_S = 44700;

export const HIGH_WATER = [1 / 3, 2 / 3];

export const LIGHT_HOURS = {
  nightFrom: 17.75,
  nightFull: 19.25,
  nightUntil: 4.5,
  duskAt: 18,
  duskReach: 1.25,
  dawnAt: 5.5,
  dawnReach: 1,
  sunFades: 17.5,
  sunGone: 18.5,
  sunBack: 5.25,
};

export const RAIN = [0.2, 0.206, 0.226, 0.232];
export const BOW = [0.23, 0.236, 0.256, 0.262];

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const HOURS_PER_DAY = 24;
const NIGHT_FROM = 0.5;
const A_TIDE_OF_2026 = 39800;

const mod = (x, n) => ((x % n) + n) % n;
const ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));

export const shareOfHour = hour =>
  mod(hour - DAY_STARTS_H, HOURS_PER_DAY) / HOURS_PER_DAY;

export const secondsIntoDay = (ms, zone) =>
  mod(
    ms / MS_PER_SECOND +
      zone * SECONDS_PER_MINUTE -
      DAY_STARTS_H * SECONDS_PER_HOUR,
    DAY_S,
  );

export const secondsSinceLowWater = ms => mod(ms / MS_PER_SECOND, TIDE_S);

export const tidePhase = ms => secondsSinceLowWater(ms) / TIDE_S;

export const tideLevel = phi => 0.5 - 0.5 * Math.cos(2 * Math.PI * phi);

export function highsBegun(ms) {
  const into = secondsSinceLowWater(ms);
  const whole = Math.round((ms / MS_PER_SECOND - into) / TIDE_S);
  return whole + (into / TIDE_S >= HIGH_WATER[0] ? 1 : 0);
}

export function lightAt(seconds) {
  const hours = LIGHT_HOURS;
  const dayP = mod(seconds, DAY_S) / DAY_S;
  const dawnAt = shareOfHour(hours.dawnAt);
  const night =
    ramp(shareOfHour(hours.nightFrom), shareOfHour(hours.nightFull), dayP) -
    ramp(shareOfHour(hours.nightUntil), 1, dayP);
  const duskReach = hours.duskReach / HOURS_PER_DAY;
  const dawnReach = hours.dawnReach / HOURS_PER_DAY;
  const dusk =
    Math.max(0, 1 - Math.abs(dayP - shareOfHour(hours.duskAt)) / duskReach) +
    Math.max(
      0,
      1 - Math.max((dawnAt - dayP) / dawnReach, (dayP - dawnAt) / (1 - dawnAt)),
    );
  return {dayP, dusk, night};
}

export function sunAt(seconds) {
  const hours = LIGHT_HOURS;
  const dayP = mod(seconds, DAY_S) / DAY_S;
  const gone = shareOfHour(hours.sunGone);
  const back = shareOfHour(hours.sunBack);
  return {
    across:
      Math.min(1, dayP / gone) -
      ramp(shareOfHour(hours.nightUntil), back, dayP),
    up: 1 - ramp(shareOfHour(hours.sunFades), gone, dayP) + ramp(back, 1, dayP),
  };
}

export const isNight = seconds => lightAt(seconds).night >= NIGHT_FROM;

export function momentAt({hour, phi}) {
  const seconds = (A_TIDE_OF_2026 + phi) * TIDE_S;
  const zone =
    mod(hour * SECONDS_PER_HOUR - seconds + DAY_S / 2, DAY_S) - DAY_S / 2;
  return {wall: seconds * MS_PER_SECOND, zone: zone / SECONDS_PER_MINUTE};
}

const passing = ([comesFrom, fullFrom, fullUntil, goneAt], phi) =>
  Math.min(ramp(comesFrom, fullFrom, phi), 1 - ramp(fullUntil, goneAt, phi));

export const rainAt = phi => passing(RAIN, phi);

export const bowAt = phi => passing(BOW, phi);
