// Run: node tidepool/test/clock.test.js
import assert from 'assert';
import * as C from '../src/domain/clock.js';

const near = (a, b, within = 1e-9) => Math.abs(a - b) < within;
/** A moment, from a date and time written as UTC's. */
const at = text => Date.parse(text + 'Z');
const HOUR = 3600;

// the day begins at six by the player's own clock, wherever that clock stands
{
  const six = at('2026-12-11T06:00:00');
  assert.strictEqual(C.dayS(six, 0), 0);
  assert.strictEqual(C.dayS(six + 1000, 0), 1);
  assert.strictEqual(C.dayS(six - 1000, 0), C.DAY_S - 1);
  // Taipei is eight hours east: six there is ten at night, the day before, in UTC
  assert.strictEqual(C.dayS(at('2026-12-10T22:00:00'), 480), 0);
  assert.strictEqual(C.dayS(six, 480), 8 * HOUR);
  // New York is five hours west
  assert.strictEqual(C.dayS(at('2026-12-11T11:00:00'), -300), 0);
  assert.strictEqual(C.dayS(six, -300), 19 * HOUR);
  // Kathmandu, five and three quarters east
  assert.strictEqual(C.dayS(at('2026-12-11T00:15:00'), 345), 0);
  // before 1970 the day still runs forwards
  assert.strictEqual(C.dayS(-1000, 0), 18 * HOUR - 1);
  assert.strictEqual(C.shareOfHour(6), 0);
  assert.strictEqual(C.shareOfHour(18), 0.5);
  assert.strictEqual(C.shareOfHour(4.5), 0.9375);
}

// the hours of the light: night from a quarter to six, full from a quarter past seven to half past four,
// gone by six; dusk deepest at six in the evening, dawn at half past five
{
  const light = hour => C.lightAt((hour - 6 + (hour < 6 ? 24 : 0)) * HOUR);
  assert.ok(near(light(12).night, 0));
  assert.ok(near(light(12).dusk, 0));
  assert.ok(near(light(17.75).night, 0));
  assert.ok(near(light(18.5).night, 0.5));
  assert.ok(near(light(19.25).night, 1));
  assert.ok(near(light(23).night, 1));
  assert.ok(near(light(2).night, 1));
  assert.ok(near(light(4.5).night, 1));
  assert.ok(near(light(5.25).night, 0.5));
  assert.ok(near(light(18).dusk, 1));
  assert.ok(near(light(16.75).dusk, 0));
  assert.ok(near(light(17.375).dusk, 0.5));
  assert.ok(near(light(19.25).dusk, 0));
  assert.ok(near(light(4.5).dusk, 0));
  assert.ok(near(light(5.5).dusk, 1));
  assert.ok(near(light(5).dusk, 0.5));
  assert.ok(near(light(5.75).dusk, 0.5));
  assert.ok(near(light(12).dayP, 0.25));
  // nothing jumps where one day ends and the next begins
  const before = C.lightAt(C.DAY_S - 0.001);
  const after = C.lightAt(0);
  assert.ok(before.night < 1e-6 && before.dusk < 1e-6);
  assert.strictEqual(after.night, 0);
  assert.strictEqual(after.dusk, 0);
  // nor anywhere else: a second never changes either by more than a ramp's step
  for (let s = 0; s < C.DAY_S; s += 1) {
    const a = C.lightAt(s);
    const b = C.lightAt(s + 1);
    assert.ok(Math.abs(a.night - b.night) < 1 / 5000, 'night at ' + s);
    assert.ok(Math.abs(a.dusk - b.dusk) < 1 / 1700, 'dusk at ' + s);
  }
  // it looks dark from half past six in the evening to a quarter past five
  const dark = hour => C.isNight((hour - 6 + (hour < 6 ? 24 : 0)) * HOUR);
  assert.ok(!dark(12));
  assert.ok(!dark(18.49));
  assert.ok(dark(18.51));
  assert.ok(dark(0));
  assert.ok(dark(5.24));
  assert.ok(!dark(5.26));
  assert.ok(!dark(6));
  // every hour of the table is an hour of the clock
  for (const [name, hour] of Object.entries(C.LIGHT_HOURS)) {
    assert.ok(hour >= 0 && hour < 24, name);
  }
}

// the tide: twelve hours twenty-five minutes from low water to low water, a cosine between
{
  assert.strictEqual(C.TIDE_S, 12 * HOUR + 25 * 60);
  assert.strictEqual(C.tideLevel(0), 0);
  assert.ok(near(C.tideLevel(0.25), 0.5));
  assert.strictEqual(C.tideLevel(0.5), 1);
  assert.ok(near(C.tideLevel(0.75), 0.5));
  // high water is where it stands at three quarters and over: a third of the tide
  assert.ok(near(C.tideLevel(C.HIGH_WATER[0]), 0.75));
  assert.ok(near(C.tideLevel(C.HIGH_WATER[1]), 0.75));
  assert.ok(near(C.HIGH_WATER[1] - C.HIGH_WATER[0], 1 / 3));
  assert.strictEqual(C.sea(0), 0);
  assert.strictEqual(C.sea(C.TIDE_S * 1000), 0);
  assert.strictEqual(C.sea(C.TIDE_S * 1000 * 7 + 5000), 5);
  assert.strictEqual(C.sea(-1000), C.TIDE_S - 1);
  assert.strictEqual(C.tidePhase(C.TIDE_S * 500), 0.5);
}

// high waters are counted as they begin, one a tide, the same whichever way the moment is reached
{
  const tide = C.TIDE_S * 1000;
  assert.strictEqual(C.highsBegun(0), 0);
  assert.strictEqual(C.highsBegun(tide / 3 - 1000), 0);
  assert.strictEqual(C.highsBegun(tide / 3 + 1000), 1);
  assert.strictEqual(C.highsBegun(tide - 1), 1);
  assert.strictEqual(C.highsBegun(tide), 1);
  assert.strictEqual(C.highsBegun(tide + tide / 3 + 1000), 2);
  // over ten years of minutes it never goes back, and comes to one a tide
  const from = at('2026-01-01T00:00:00');
  let last = C.highsBegun(from);
  let most = 0;
  for (let ms = from; ms < from + 3653 * 864e5; ms += 60000 * 7) {
    const begun = C.highsBegun(ms);
    assert.ok(begun >= last);
    most = Math.max(most, begun - last);
    // counted where the water says it is high, or has been since the last low
    assert.strictEqual(
      begun - Math.floor(ms / tide),
      C.tidePhase(ms) >= C.HIGH_WATER[0] ? 1 : 0,
    );
    last = begun;
  }
  assert.strictEqual(most, 1);
  const days = 3653;
  const perDay = (last - C.highsBegun(from)) / days;
  assert.ok(near(perDay, C.DAY_S / C.TIDE_S, 1e-3));
}

// a change of zone (summer time, a journey) moves the light and never the tide
{
  const noon = at('2026-07-01T12:00:00');
  assert.strictEqual(C.dayS(noon, 60) - C.dayS(noon, 0), HOUR);
  assert.strictEqual(C.dayS(noon, -420) - C.dayS(noon, 0), 17 * HOUR);
  assert.ok(!C.isNight(C.dayS(noon, 0)));
  assert.ok(C.isNight(C.dayS(noon, 600)));
  // the sea is asked no zone at all: the same moment is the same water everywhere
  assert.strictEqual(C.sea.length, 1);
  assert.strictEqual(C.highsBegun.length, 1);
  assert.strictEqual(C.tidePhase.length, 1);
}

// a shower passes on the rising tide, and leaves a rainbow as it goes
{
  assert.strictEqual(C.rainAt(0.19), 0);
  assert.ok(near(C.rainAt(0.203), 0.5));
  assert.strictEqual(C.rainAt(0.21), 1);
  assert.ok(near(C.rainAt(0.229), 0.5));
  assert.strictEqual(C.rainAt(0.24), 0);
  assert.strictEqual(C.bowAt(0.22), 0);
  assert.ok(near(C.bowAt(0.233), 0.5));
  assert.strictEqual(C.bowAt(0.24), 1);
  assert.ok(near(C.bowAt(0.259), 0.5));
  assert.strictEqual(C.bowAt(0.27), 0);
  // the rainbow comes up as the rain thins
  assert.ok(C.RAIN[2] < C.BOW[0] && C.BOW[0] < C.RAIN[3]);
  // neither is anywhere near the end of a tide, where the share starts over
  assert.strictEqual(C.rainAt(0), 0);
  assert.strictEqual(C.bowAt(0.999), 0);
}

// the sun crosses from six to half past six in the evening, fading over the last hour; unseen, it goes
// back as the night lifts, and shows again from a quarter past five, where it rises
{
  const sun = hour => C.sunAt((hour - 6 + (hour < 6 ? 24 : 0)) * HOUR);
  assert.deepStrictEqual(sun(6), {across: 0, up: 1});
  assert.ok(near(sun(12).across, 6 / 12.5) && sun(12).up === 1);
  assert.ok(near(sun(17.5).up, 1));
  assert.ok(near(sun(18).up, 0.5) && near(sun(18).across, 12 / 12.5));
  assert.ok(near(sun(18.5).up, 0) && near(sun(18.5).across, 1));
  assert.ok(near(sun(23).up, 0) && near(sun(23).across, 1));
  assert.ok(near(sun(4.5).across, 1), 'it starts back as the night lifts');
  assert.ok(near(sun(5.25).across, 0) && near(sun(5.25).up, 0));
  assert.ok(near(sun(5.625).up, 0.5) && near(sun(5.625).across, 0));
  // nothing jumps where the day ends
  const last = C.sunAt(C.DAY_S - 1e-3);
  assert.ok(near(last.across, 0, 1e-6) && near(last.up, 1, 1e-6));
  // the sun is gone when the pool is dark, and back when it is not
  for (let hour = 0; hour < 24; hour += 0.25) {
    const seconds = C.dayS(hour * HOUR * 1000, 0);
    if (C.lightAt(seconds).night > 0.5) {
      assert.strictEqual(C.sunAt(seconds).up, 0, 'at ' + hour);
    }
  }
}

// a moment to look at: any hour of the clock at any part of the tide, to the thousandth of a second
{
  for (const hour of [0, 5.5, 6, 12, 18, 21, 23.75]) {
    for (const phi of [0, 0.216, 0.25, 0.5, 0.9]) {
      const {wall, zone} = C.momentAt({hour, phi});
      const share = C.dayS(wall, zone) / C.DAY_S;
      const apart = Math.abs(share - C.shareOfHour(hour));
      assert.ok(Math.min(apart, 1 - apart) < 1e-8, `${hour} at ${phi}`);
      assert.ok(near(C.tidePhase(wall), phi, 1e-8), `${hour} at ${phi}`);
      assert.ok(Math.abs(zone) <= 720);
    }
  }
}

console.log('clock tests passed');
