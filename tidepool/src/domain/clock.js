/**
 * @fileoverview The pool's two clocks, both read off one moment. The light
 * is the player's own: a day by the clock on their wall, begun at six in the
 * morning. The tide is the sea's: one for everybody, counted from 1970 in
 * UTC, so that neither summer time nor a journey moves the water. Nothing
 * here reads a `Date`: the moment is handed in, in milliseconds since 1970,
 * with how far east of UTC the player's clock stands, in minutes.
 */

/** A day, in seconds. */
export const DAY_S = 86400;

/** The hour of the player's clock a day of the pool begins at. */
export const DAY_STARTS_H = 6;

/** A tide, low water to low water, in seconds: 12 hours 25 minutes. */
export const TIDE_S = 44700;

/**
 * The part of a tide in which the water is high, as shares of it from low
 * water: the third in the middle, where it stands at three quarters and
 * over.
 */
export const HIGH_WATER = [1 / 3, 2 / 3];

/**
 * The hours the light keeps, by the player's clock, the same all year: when
 * night comes on, is full and has lifted from; when dusk is deepest and how
 * long its warmth reaches either side; when dawn is deepest and how long
 * before it begins (it is gone as the day starts); and when the sun starts
 * to fade, is gone, and is back.
 */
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

/**
 * When a shower passes and when its rainbow stands, as shares of a tide
 * from low water: comes on from, is full from, is full until, is gone at.
 * Both are for daylight only, which is for whoever draws them to see to.
 */
export const RAIN = [0.2, 0.206, 0.226, 0.232];
export const BOW = [0.23, 0.236, 0.256, 0.262];

const mod = (x, n) => ((x % n) + n) % n;
const ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));

/**
 * @param {number} hour An hour of the player's clock, 0 to 24.
 * @return {number} What share of the pool's day has gone by then, 0 to 1.
 */
export const shareOfHour = hour => mod(hour - DAY_STARTS_H, 24) / 24;

/**
 * @param {number} ms The moment.
 * @param {number} zone Minutes east of UTC.
 * @return {number} Seconds since the day began, by the player's clock.
 */
export const dayS = (ms, zone) =>
  mod(ms / 1000 + zone * 60 - DAY_STARTS_H * 3600, DAY_S);

/**
 * @param {number} ms The moment.
 * @return {number} Seconds since the last low water.
 */
export const sea = ms => mod(ms / 1000, TIDE_S);

/**
 * @param {number} ms The moment.
 * @return {number} How far through the tide the sea is: 0 at low water,
 *     0.5 at high, short of 1.
 */
export const tidePhase = ms => sea(ms) / TIDE_S;

/**
 * @param {number} phi How far through the tide, 0 to 1.
 * @return {number} How high the water stands, 0 at low water to 1 at high.
 */
export const tideLevel = phi => 0.5 - 0.5 * Math.cos(2 * Math.PI * phi);

/**
 * @param {number} ms The moment.
 * @return {number} How many high waters have begun since 1970.
 */
export function highsBegun(ms) {
  const into = sea(ms);
  const whole = Math.round((ms / 1000 - into) / TIDE_S);
  return whole + (into / TIDE_S >= HIGH_WATER[0] ? 1 : 0);
}

/**
 * How far into dusk and into night the pool is, 0 to 1 each: light, a warm
 * dusk, a blue night, dawn. Night and dawn's warmth are both gone as the
 * day ends, so that nothing jumps where the next begins.
 * @param {number} seconds Seconds since the day began (`dayS`).
 * @return {{dayP: number, dusk: number, night: number}} Where in the day,
 *     and the two.
 */
export function lightAt(seconds) {
  const hours = LIGHT_HOURS;
  const dayP = mod(seconds, DAY_S) / DAY_S;
  const dawnAt = shareOfHour(hours.dawnAt);
  const night =
    ramp(shareOfHour(hours.nightFrom), shareOfHour(hours.nightFull), dayP) -
    ramp(shareOfHour(hours.nightUntil), 1, dayP);
  const duskReach = hours.duskReach / 24;
  const dawnReach = hours.dawnReach / 24;
  const dusk =
    Math.max(0, 1 - Math.abs(dayP - shareOfHour(hours.duskAt)) / duskReach) +
    Math.max(
      0,
      1 - Math.max((dawnAt - dayP) / dawnReach, (dayP - dawnAt) / (1 - dawnAt)),
    );
  return {dayP, dusk, night};
}

/**
 * Where the sun is: it crosses the sky by day and sinks at dusk; unseen, it
 * goes back as the night lifts, and is up again where it rises as the day
 * ends, so that nothing jumps where the next begins.
 * @param {number} seconds Seconds since the day began (`dayS`).
 * @return {{across: number, up: number}} How far across the sky it stands,
 *     0 where it rises to 1 where it sets, and how much of it shows, 0 to 1.
 */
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

/**
 * @param {number} seconds Seconds since the day began (`dayS`).
 * @return {boolean} Whether the pool looks dark: from half past six in the
 *     evening to a quarter past five in the morning.
 */
export const isNight = seconds => lightAt(seconds).night >= 0.5;

/**
 * A moment to look at the pool at, for a picture or a test: one with this
 * hour on the player's clock and the tide this far through. The sea is the
 * same for everybody, so it is the clock that is moved: the zone that comes
 * back need be no zone anybody lives in.
 * @param {{hour: number, phi: number}} when The hour, 0 to 24, and how far
 *     through the tide, 0 to 1.
 * @return {{wall: number, zone: number}} The moment, in milliseconds, and
 *     minutes east of UTC.
 */
export function momentAt({hour, phi}) {
  // a tide of the summer of 2026
  const seconds = (39800 + phi) * TIDE_S;
  const zone = mod(hour * 3600 - seconds + DAY_S / 2, DAY_S) - DAY_S / 2;
  return {wall: seconds * 1000, zone: zone / 60};
}

/** How much of a passing thing there is, by its four shares of the tide. */
const passing = (shares, phi) =>
  Math.min(
    ramp(shares[0], shares[1], phi),
    1 - ramp(shares[2], shares[3], phi),
  );

/**
 * @param {number} phi How far through the tide, 0 to 1.
 * @return {number} How hard the shower falls, 0 to 1, were it day.
 */
export const rainAt = phi => passing(RAIN, phi);

/**
 * @param {number} phi How far through the tide, 0 to 1.
 * @return {number} How bright the rainbow stands, 0 to 1, were it day.
 */
export const bowAt = phi => passing(BOW, phi);
