# The pool on real time: one design to build from

The pool's light follows the player's own day and its tide comes in twice a day, where a day lasted six minutes and a tide a minute and a half. This is the design that change is built from, with the owner's answers of 2026-12-11 worked in: both shores do best at high water, the hours are fixed all year, and bubbles come in all waters. Where the code and this page differ the code is the fact, and this page is to be put right.

Numbers marked "computed" come from throwaway scripts over ten years of days at UTC+8; nothing was run in the app. The last section says what is built and what is still to do.

## 0. What was decided against, and why

| Idea                                                              | Verdict                                                                                                                                                                |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set the moment _before_ `advance`, while `tick` also moves it     | Bug: the clock ends `dt` ahead of the wall. The order is `advance`, then hand the moment in.                                                                           |
| Keep the old shares of the day                                    | Gives 4 h 20 min of dusk tint (17:17 to 21:36) and a jellyfish night (21:00 to 04:00) that is not when the pool looks dark. The hours of section 2 instead.            |
| The classic backdrop needs `pictureKey`                           | Wrong. `backdropPicture` repaints every 100 ms; only the pane is keyed.                                                                                                |
| The tide's reset "disappears" at a spring tide                    | `springTide` builds `newState(st.last)`: a field not in `KEPT_THROUGH_SPRING_TIDE` falls back to the last save. The moment's fields are in `KEPT_THROUGH_SPRING_TIDE`. |
| Change the `tides` ids without mapping them                       | `achCount` is `Object.keys(st.ach).length`, so a stale `tides_10` key would pay 2% twice. They are mapped in `save.js`.                                                |
| Count tides only while running, on the shore that is high         | Depends on how often the mod's hooks happen to tick. The count is a pure function of the wall instead.                                                                 |
| A bubble "always worth high water"                                | `driftValue` is `everyShore(st)`-based and also prices visitors; changing it moves more than bubbles.                                                                  |
| The reef's good time at low water, the pool's the other way round | The owner's answer: both shores share one sea and both do best while the tide is in. Their thin and fat days fall together, and the owner knows it (section 3).        |
| The reef fed by real daylight                                     | Always on for a day player, never for a night player.                                                                                                                  |
| Season from a guessed hemisphere, a third dot                     | One more dot, a piecewise day, and a guess that is wrong by up to 80 min exactly where no summer time exists. The owner's answer: fixed hours all year.                |
| `tideT` kept under a new meaning                                  | Works, but the name lies in every reader and in the save. `wall` + `zone` instead.                                                                                     |
| Precision                                                         | Measured with `Math.fround` (section 5): day clock within 15 ms, sea clock 8 ms after 3700 s.                                                                          |
| Drift                                                             | On a wall clock drift is nil unless the system clock is set back or the zone changes. The formula in `game.ts` can stay as written.                                    |

## 1. The model

The state carries a moment: `st.wall` (epoch ms), `st.zone` (minutes east of UTC, the machine's local time, summer time included) and `st.tideN` (the high waters begun by that moment, each of which has been counted). `tideT`, sim's `DAY`/`SUN_UNTIL`/`TIDE_PERIOD`/`TIDE_HIGH_FROM`, and session's `SKY_PERIOD`/`NIGHT_FROM`/`NIGHT_UNTIL` are gone.

The pure module `src/domain/clock.js` (no `Date`):

```
DAY_S = 86400   DAY_STARTS_H = 6   TIDE_S = 44700          // 12 h 25 min
HIGH_WATER = [1/3, 2/3]                                    // of a tide, from low water
secondsIntoDay(ms, zone) = mod(ms/1000 + zone*60 - 21600, DAY_S) // seconds since 06:00 local
secondsSinceLowWater(ms) = mod(ms/1000, TIDE_S)                  // UTC, same instant for everyone
tidePhase(ms)    = secondsSinceLowWater(ms) / TIDE_S               // phi: 0 = low water, 0.5 = high
tideLevel(phi)   = 0.5 - 0.5*cos(2*pi*phi)
highsBegun(ms)   = whole tides gone by, and one more once phi >= 1/3
LIGHT_HOURS, shareOfHour(hour)                             // the hours of section 2
lightAt(s)       -> {dayP, night, dusk}                    // what the painter's skyOf reads
isNight(s)       = lightAt(s).night >= 0.5
sunAt(s)         -> {across, up}                           // where the sun is, and how much of it shows
RAIN, BOW, rainAt(phi), bowAt(phi)                         // section 2; daylight is the caller's
momentAt({hour, phi}) -> {wall, zone}                      // a moment to look at, for pictures and tests
```

- The light is local; the tide is on UTC, so a summer-time change or a journey never moves the water. 12 h (not 12 h 25) would give every player the same high-water hours for ever.
- `sim.tick(st, dt)`: `st.wall += dt*1000`, then counts tides. So a state runs by itself in tests and in the pacing tool.
- `sim.setMoment(st, ms, zone)`: sets both, then counts tides. Counting, in both: `k = highsBegun(st.wall); if (k > st.tideN) { st.tides += k - st.tideN; st.tideN = k }`. It never counts backwards or twice.
- `newState(now)` sets `wall: now || 0, zone: 0, tideN: highsBegun(wall)`.
- `KEPT_THROUGH_SPRING_TIDE` holds `wall`, `zone`, `tideN` (and `notes`, section 4): a spring tide (the prestige reset) has nothing to do with light or tide, and moves neither.
- `Session.keepTime(ms, zone)` calls `setMoment`; if the moment moved by 60 s or more it also sets `wasPeak_` from the state (no toast for a tide that turned unseen). `Session.welcomeBack(seconds)` ends with the wall exactly `seconds` on from where it began, and re-bases `wasPeak_` after an absence of a minute or more (a shorter one simply passes, and a turn in it is told). `Session.isNight()` is `clock.isNight(clock.secondsIntoDay(wall, zone))`.
- Adapters are the only readers of `Date`: `zoneAt = ms => -new Date(ms).getTimezoneOffset()` (injectable in the mod's `Game`). They let time pass first and call `keepTime(now, zoneAt(now))` after: at the end of `pass(now)` on both paths, after construction, after a pool is taken up (`adopt`); on the web once a frame after `advance`, after `welcomeBack` and after load.
- `sim.secondsToGather(st, amount)` says how long every shore together takes to gather so much, the tide turning as it will on each: the next-step line's waits ("about 3h 12m to go") and its choice between saving and buying use it, where they divided by the moment's rate. With a tide of hours that rate told a wait from low water up to half as long again as it would be, and more with the tide upgrade.
- `rates`, `phase`, `isHighTide`, `driftValue` keep their signatures. A shore set aside is `{...st, ...st.away[hab], hab}`, which carries `wall`, so it is rated by the same sea with its own good part.

## 2. Light: fixed hours all year, an equinox day

No location is known and none may be asked for; the hemisphere is not known either. There is no season. Hours are written in hours in `clock.js` (`LIGHT_HOURS`); shares are `(hour - 6)/24`. The light's shape is unchanged (`clock.lightAt`, which the painter's `skyOf` reads, where the painter had its own `lightOf`); the day wraps at 06:00, where night and dawn are both nil, so nothing jumps.

| Thing               | Local time                            | Share (shader/painter constant)                          |
| ------------------- | ------------------------------------- | -------------------------------------------------------- |
| Night comes on      | 17:45 to 19:15                        | `NIGHT_FROM` 0.4896, `NIGHT_FULL` 0.5521                 |
| Full night          | 19:15 to 04:30                        |                                                          |
| Night lifts         | 04:30 to 06:00                        | `NIGHT_UNTIL` 0.9375                                     |
| Dusk's warmth       | deepest 18:00, 1 h 15 min each side   | `DUSK_AT` 0.5, `DUSK_REACH` 0.0521                       |
| Dawn's warmth       | from 04:30, deepest 05:30, gone 06:00 | `DAWN_AT` 0.9792, `DAWN_REACH` 0.0417                    |
| Sun crosses         | 06:00 to 18:30                        | shader `SUN_UNTIL` 0.5208 (`clock.sunAt`)                |
| Sun fades / is back | 17:30 to 18:30 / from 05:15           | `SUN_FADES` 0.4792, `SUN_GONE` 0.5208, `SUN_BACK` 0.9688 |

**Jellyfish:** in the lot only while `isNight`, that is 18:30 to 05:15: "looks dark" and "may come" are one rule, held by a test. Weight, bloom and "never during time away" are unchanged. `guests_5` stays out of a day-only player's reach, as decided; the README says so.

**Shower and rainbow** leave the day (they would last three hours each) and ride the tide's phase, by daylight only; no dot is needed for them:

- rain `phi` 0.200 / 0.206 / 0.226 / 0.232 (comes in 2 h 29 min after low water, 24 min, ramps of 4.5 min), times `(1 - night)`;
- rainbow `phi` 0.230 / 0.236 / 0.256 / 0.262, times `(1 - night)`.
- Result: on the rising tide, about once a day by daylight, 50 minutes later each day. Rain over stars has never been looked at, hence the daylight rule.

## 3. Tide

- One sea for both shores, and both do best while the tide is in. 6 h 12.5 min rising, the same falling, a cosine.
- **Tide pool:** high water is `1/3 <= phi < 2/3` (level >= 0.75): 4 h 08 min 20 s a cycle, about 8 h a day. It pays `TIDE_BONUS + 0.25*up.tide`, as before. Share (a third) and bonus are those of the short tide, so the long-run multiplier is exactly what it was, `1 + (1/3)(0.5 + 0.25u)`. The pearl upgrade is unchanged.
- **Reef:** the same sea, the same way round. Its good time is the 45% of the cycle centred on high water, `0.275 <= phi < 0.725` (level >= 0.58): 5 h 35 min a cycle, its share before, same multiplier, so its long-run income is exactly what it was. The pool's high water lies inside it. The reef's water stays drawn at `REEF_LEVEL` 0.5.
- `phase(st)` returns `{isGood, secondsLeft, sinceGoodEnded}`. On both shores `sinceGoodEnded = frac(phi - until)`: the bar runs from the end of one good time to the end of the next, so the good time fills its end (for the pool that is `frac(phi + 1/3)`, low water the first two thirds, as before; the reef's bar used to begin with its good time and now ends with it, like the pool's). `secondsLeft` is the seconds to the window's next edge.
- The `peak` toast fires when the current shore's good time begins while the session runs: about twice a day.
- **Bubbles** come in all waters, thicker in the good time, the count per running hour as before: the lot's interval is multiplied by 2 at the pool's high water and 4 otherwise (one about every 10 s and 20 s; `1/3/2 + 2/3/4 = 1/3`); on the reef by 6 in its good time and 15 off it (`0.45/6 + 0.55/15 = 0.112` against `0.45/4` before). A bubble is worth what `driftValue` says at that moment. Without this a day with no high water has no bubble at all, and one new player in ten would get such a first day.
- **`st.tides`** counts high waters begun since the pool was first kept on real time, time away included: 1.93 a day. Thresholds 10 / 50 / 200 became **2 / 14 / 60** (a day, a week, a month). Old counts stand.
- **Time away** is unchanged: `offline` pays the base rate with the tide taken out, times 0.5, to the cap. It needs only the length; high water and night do not count away, and no visitor comes. Only the `tides` count runs on.

**What it does to someone who sits 9 to 17 only** (computed):

| Tide pool only                             | Value                                                    |
| ------------------------------------------ | -------------------------------------------------------- |
| High water in the sitting, mean / median   | 2.67 h (a third, as before) / 2.94 h                     |
| Least / most                               | 0 / 4.14 h                                               |
| Days with none / under half an hour        | 2.1% / 10.0%                                             |
| A day's running income against the average | 86% to 108% with no tide upgrade; 67% to 118% at level 4 |
| Worst and best five days running           | 90% to 108%; 78% to 118% at level 4                      |

- It beats about every two weeks: five days near 4.1 h, then two or three thin days.
- With both shores (equal weight) the thin and fat days fall together, the reef's window lying round the pool's: the reef's good time in the sitting is 3.60 h mean, never under 1.17 h, and a day's income of the two together runs 87% to 109% with no tide upgrade and 70% to 120% at level 4 (five days running: 90% to 109%, 78% to 119%). The owner was told: a 9-to-17 player's day swings between about 67% and 118% of average, a beat of about two weeks. The pacing tool is to re-measure this spread and report it (section 6).
- An evening player (19 to 23): no pool high water on 34% of evenings, no reef good time on 23%, and those 23% have neither.
- The jellyfish: never.

## 4. The save

- `restoreState` puts the pool at the moment it was left: `state.wall = stored.last` (now, for a save that never said), `state.zone = stored.zone ?? 0`. The time since has still to pass, and whoever took the pool up lets it (`welcomeBack(secondsAway)`, or the pass of a session that sits down beside another), which is where a save of these days is credited the high waters begun while away, and where the wall comes to `now`. Setting the wall to `now` in `restoreState`, as first designed, would have `welcomeBack` push it a whole absence past `now` and count that absence's tides twice until the clock caught up.
- A save without `tideN` (one from before) takes `highsBegun(now)`, and so is credited nothing for the time before. Where its `last` is ahead of `now` (the machine's clock set back since) it takes `highsBegun(last)`, the wall being put there first and brought back to now after: the way between counts nothing either.
- **A backup taken back to** (`Game.restore`) is put at now with nothing owed, by `save.standAt`: `last` and `wall` are now and `tideN` is `highsBegun(now)` (or the backup's own, where that is ahead), so the high waters begun since it was kept are not counted, whichever version kept it. As first built a backup of these days was credited them, and one a month old handed out all three tide deeds on the spot.
- Achievements: where earned, `tides_10 -> tides_2`, `tides_50 -> tides_14`, `tides_200 -> tides_60`, the old key deleted (see section 0). A count already past a new threshold earns that deed at the next look: old counts stand.
- A stored `tideT` marks a save from before: it is deleted, and where the save has no `tideN` either (it has never been on real time) one note is pushed, `state.notes = ['noteRealTime']` (a note is named by its text). `Session.advance` tells each note once as a `{type: 'note', id}` event and deletes the list; on a title screen (`encounters: false`) the notes wait. `RULES` is not used for this; no bump, nothing is owed.
- `tides`, `visits`, `ach`, `daily`, `last`, `away`, `passing`, `res` are read as stored. A jellyfish passing at the change finishes its visit.
- An older build reading a new save finds no `tideT` and starts its own at 0, and keeps the fields it does not know (`wall`, `zone`, `tideN`) as they are. When it saves, the next read here finds a `tideT` beside a `tideN`: the `tideT` goes and nothing is told, or a 0.5 session left open beside a new one would have the note told again at every save of its (both make news of what they tell, and each one's save is taken up by the other). What cannot be helped from here: that old session finds its three tide deeds gone, earns them again from its count and tells them each time it takes up a new save, and it counts a tide every 90 seconds into the shared pool, so `tides_14` and `tides_60` come within hours. No deed counts twice, since they are renamed at every read. The README says to close the sessions open before the update. Only an old session's spring tide, which drops `tideN` with the other fields it does not know, brings the note once more, with no tide owed for the time before.

## 5. The stage

- **Dots:** `HEADER_DOTS` is 10 (`stage.js` and the shader's copy). Dot 6: `secondsIntoDay` over `[0, 86400]`. Dot 9 (new): `sea` over `[0, 44700]`. Dots 7 (tm) and 8 (reef) unchanged. 24 bits each: steps of 5.1 ms and 2.7 ms. `stageDots` takes `{day, sea, time, isReef}` and `readStage` gives them back.
- **Picture options** `at` (ms) and `zone` (minutes), the pool's own moment where not given: `pool_picture.js` works out both dots (`secondsIntoDay(at, zone)`, `secondsSinceLowWater(at)`), lights the cover with `st: {...state, wall: at + lead, zone}` and levels it with `tideLevelAt(sea(at + lead), isReef)`. The painter lights every picture by the moment of the state it is handed, and takes no sky from outside.
- **Shader** (`stage_shader.ts`; `npm run shaders` writes both covers from it): `DAY = 86400`, `TIDE_S = 44700`; the light's shares of section 2, each written whole (`NIGHT_FROM = 0.4895833333333333`, not 0.4896: a test holds each to `clock.js`'s hour exactly, and four places would be 4 s off). In `told`:
  ```
  day  = valueOf(wholeAt(6), 0, DAY, WHOLE) + time;     dayP = mod(day, DAY) / DAY
  seaT = valueOf(wholeAt(9), 0, TIDE_S, WHOLE) + time;  phi  = mod(seaT, TIDE_S) / TIDE_S
  tide = 0.5 - 0.5*cos(TURN*phi);  level = reef ? REEF_LEVEL : tide
  rain = rainOf(phi)*(1 - night);  bow = bowOf(phi)*(1 - night)
  ```
  Row 2 is `vec4(painted, tm, rain, bow)`; the veil, the sky pass and the rain's rings read `rain` and `bow` from there, so the daylight rule is worked out in one place. Foam and sparkles already scale with `level`. `bloom` stays the only value.
- **The sky's declared cover** (`SKY_COVER`) went from 0.22 to 0.25. The day and the tide now turn each by itself, so the most the sky draws at once is a low sun's glow at low water in the shower as its rainbow comes, which the six-minute day never had together; the test that holds the cover honest tries every two minutes of the day against the tide's low water and every step of its shower and rainbow. The validator's sharpness is what it was: 0.56, 0.74 and 0.92 weak.
- **Precision** (32-bit floats; a test runs the shader's arithmetic in `Math.fround`, its constants read from its text, on from the dots of a thousand moments by up to 3700 s, a picture being up for 60 minutes at most): the day is within 15 ms and the sea within 8 ms (the dot's step, the reading's rounding and the sum's, where the first design counted the sum's alone and said 7.8 and 4.0; three million random moments give 14 and 7.1 at worst, and the test's thousand, which miss the worst, are held under 20 and 10). Against `clock.js` and the painter at the same moment: the light and the sun within 7 millionths of their range, the water's height within 6 ten-millionths, the shower and the rainbow within 7 millionths. Nothing of that can be seen. The emulator (`tools/shader_cpu`) reckons in 64 bits and does not show any of it; the test is the proof.
- **`stage.js`:** `DAY` and `TIDE_S` from `clock.js`; `TIDE`, `stageClockOf` and `stageSkyAt` are gone; `tideLevelAt(seaSeconds, isReef)` is `clock.tideLevel`, the painter's own height.
- **`game.ts`:** `poolClock(now)` is `now/1000 + zoneAt(now)*60` (unwrapped), the drift lines are as they were, `STAGE_DRIFT_S` stays 8. A picture is handed `at: now + ahead` and the zone: under a cover it says the moment its cover comes off, bare a second on. Drift is nil except for a system clock set (back or on) or a zone change (summer time, travel), which repaint once, with no cover, a few seconds after. A spring tide, a restored save and time away cause none. A clock set back used to be swallowed (the stage's own clock only ran on); it now repaints, since the light is then off by as much. `STAGE_LONGEST_MS` stays 60 minutes; it also bounds how far a shader whose `time` stood still can lag.
- **Pane** (`pictureKey`): `isHighTide` and `isNight()` are replaced by `Math.floor(secondsIntoDay/600)` and `Math.round(rain*4)` (the rain as drawn, by daylight): one repaint in ten minutes for the clock, and four more as a shower comes on and four as it passes. The water's height is not in the key: it moves a twenty-fourth of its way in ten minutes at its fastest, so the ten-minute step already paints it as often as its own step would, and a second term would only put two repaints inside ten minutes. The classic backdrop needs nothing (repainted every 100 ms).
- **Lone Svg** (no shader, Reduce Motion): still "midday, tide out" whatever the hour. Known cost; `/tidepool backdrop classic` is the answer, and follows the real hour.

## 6. Pacing: what the tool must model and re-measure

Model (`tools/pacing.js`):

- `sittings` as `[startHour, seconds]`; a start date and a zone; `clock.wall` a real ms.
- `session.keepTime(wallMs, zone)` at each sitting's start; `advance(1)` runs it; `welcomeBack` between.
- Each player run from 15 start dates one day apart (the tide's beat), 60 days or more; report the spread, not one run.
- Players: `mod` at 9 to 17; the same at 21 to 05; `hourly5`; `hourly5w` (07 to 23).

As built: the players are `mod` (9 to 17), `modNight` (21 to 05), `modIdle` (9 to 17, five seconds on the hour), `keen` (19 to 22), `casual` (ten minutes at 08:00, 12:30 and 20:00), `daily5` (12:30), `hourly5` and `hourly5w` (07 to 22); `node tools/pacing.js <days> <seeds> <player> <dates>` plays every seed from that many start dates, `STEP` days apart, from `START` in zone `ZONE`, and `PHI` picks a start by the tide. The moment is handed in as each sitting begins; time away between sittings is paid after the sitting it follows.

Report per player: days to the last kind (least, mean, most over the start dates); high-water seconds in sittings a day; bubbles a day and their share of income; jellyfish met; days to `tides_2/14/60` and `guests_5`; idle against active.

Targets, and what is expected to move:

- **`mod` meets the last kind in about two months:** tide share and bonus are unchanged, so the mean should hold. Known shifts, all slowing: bubbles' rate part is worth 83% of what it was with no tide upgrade down to 70% at level 4 (a third of the pool's bubbles now come at low water); `guests_5` (2%) never comes for `mod`; the three `tides` deeds come in a day, a week and a month where they came in 15 minutes, 75 minutes and 5 hours. The owner asked for a slower pace, so nothing is compensated here; what to turn if the mean leaves the target is under "As measured" below (not the bubbles: they are 1.4% of a mod player's day and no lever).
- **The spread over start dates** must stay inside the target. Both shores are thin and fat on the same days, so the reef no longer evens the pool out: expect about plus or minus 10% on a week with no tide upgrade and up to plus or minus 20% at level 4, before the reef and after. Measure it and report it.
- **The first day stays lively:** re-measure the first three hours from a start at low water and from one at high. What is lost for certain: the tide turning every minute, a night and a jellyfish within six minutes, the early `tides` deeds. What carries it: bubbles in all waters (one every 20 s at worst), visitors, feeding and bloom.
- **Idle within 1.5 times:** time away is unchanged and running averages are unchanged, so it should hold; confirm for `hourly5` (it samples every phase) and for `mod` on its thinnest fortnight.

As measured (`docs/pacing.md` has the tables):

- **The pace did not move.** `mod` meets the last kind on day 14.2 (13.3 to 15.0 over fifteen start dates; 14.1 before), `modIdle` on day 43.3 (43.0 before); pearls on day 60 are 1898 and 651 (1897 and 651 before). Neither was at the target before real time, and neither is now: two months and "idle within 1.5 times" (it is 3.05 times) are the next job's, which is not to scale `DRIFT_WORTH_SECONDS` (then `DRIFT_SECONDS`, what a bubble is worth) for it: bubbles are 1.4% of a mod player's day.
- **The shifts expected above are all too small to see:** bubbles went from 1.5% of the mod player's day to 1.4 to 1.5%; the tides' deeds come on days 1, 7 and 31; `guests_5` never comes by day and comes on about day 12 by night.
- **The spread:** a day's tide for the nine-to-five player runs 66% to 125% of an even tide's with the tide upgrade full, each second counted alike (the rule gives 67% to 118% for the pool alone, 73% to 122% for the reef, 70% to 120% for both alike), 78% to 121% over five days and 98% to 103% over fourteen. What a day actually gathers runs wider, 63% to 145%, because a pool grows through its day and leans on its last hours.
- **The first three hours:** a keen player's first spring tide comes after 57 minutes from a start at low water and 37 from one at high (47 before); ten kinds are met either way; a bubble comes every twenty seconds at worst.
- **Idle:** `hourly5` and `hourly5w` are what they were to a tenth of a day.

## 7. Files, in order

1. `src/domain/clock.js` and `test/clock.test.js`. **Built.**
2. `src/domain/sim.js`: `wall`/`zone`/`tideN`, `setMoment`, `tick`, `phase`, `KEPT_THROUGH_SPRING_TIDE`, thresholds, constants removed. `src/application/session.js`: `keepTime`, `isNight`, bubbles, `welcomeBack`, `wasPeak_`, notes. `src/application/save.js`: restore, ids, note. Domain and session tests green. **Built.**
3. `src/presenter/pool_painter.js` (`skyOf(st)`: light, sun, rain and bow from `clock.js`; `tideLevelOf` the cosine), `hud.js` (`tideSpanText`, `{1}` for the shore's multiplier), `next_step.js` (waits through the tide), `text.js`, the pane's `pictureKey`, `README.md`'s rules. **Built.**
4. `src/adapter/web/game.js`: every reading of the clock goes through `nowMs()`, and for looking only `?at=<ISO>&speed=<n>` shifts it (such a page saves nothing). The water starts at the sea's height; the easing stays, for crossing to the other shore. **Built.**
5. `src/adapter/claude/stage.js`, `pool_picture.js`, `stage_shader.ts`, both covers written again; held-constant tests. **Built.**
6. `src/adapter/claude/game.ts`: `poolClock`, the pictures' moment; `test/stage.test.ts`. **Built.**
7. `tools/shader_cpu/pictures.js`: `--hour H --tide PHI` (a clock's hour and how far through the tide, by `clock.momentAt`), or `--at <ISO> --zone <min>` for a real moment, in place of `--tideT`; its plain pictures are lit and levelled by the painter itself. **Built**, and looked at (section 10).
8. `tools/pacing.js`; run section 6. **Built**, and run (`docs/pacing.md`).
9. `README.md`, `docs/gpu-scenery-design.md` (a section 10 overriding section 1's clock). **Built.**
10. Adjacent, separate commit: claim the day's shells at any pass where the local day changed, not only at `session.start`.

## 8. Tests

- **clock:** `secondsIntoDay` at zones 0, +480, -300, +345; night = dusk = 0 on both sides of 06:00; `isNight` edges at 18:30 and 05:15; `tideLevel` at 0, 0.25, 0.5; high waters counted one a tide and never backwards; a zone change moves the light and not the tide.
- **sim:** the good shares are a third and 0.45 of a tide, the pool's inside the reef's; `secondsLeft` reaches 0 at each change; mean `tideMult` over a cycle equals the old formula for u = 0..4 on both shores; `tides` counts one a cycle by ticking, counts across `setMoment`, never backwards; a spring tide leaves `wall`, `zone`, `tideN` alone; `offline` ignores the tide; `secondsToGather` against ticking, from high water and from late in the tide, past the tide's end, for most of a tide's worth and for seven tides less a little, on the pool alone and with the reef beside it.
- **save:** an old save drops `tideT`, is credited no tide (nor one whose `last` is ahead of now), gets the note once; a save of these days handed back with a `tideT` tells nothing; a new save is credited the tides of its absence; the three ids are moved and `achCount` is unchanged. In `away.test.ts`, through the mod's `Game`: four saves of an old session taken up tell no note; a backup a month old put back counts no tide and earns no deed.
- **session:** the jellyfish is in the lot at 18:31 and not at 18:29, noon or 05:16; bubbles over a cycle count as before on both shores; a `peak` toast on a turn while running, none at start, nor on return after a minute or more in high water; after `advance(dt)` then `keepTime(now)` the wall is `now`.
- **held constants** (`session.test.js`): the shader's shares equal `clock.js`'s hours exactly, its rain and bow numbers `clock.RAIN` and `clock.BOW`; `HEADER_DOTS` 10; `tideLevelAt` equals the painter's `tideLevelOf`; the shader's arithmetic in `Math.fround` at a thousand moments, up to 3700 s on, against `clock.js` and the painter's `skyOf` (section 5's bounds); dots read back to `86400/2^24` and `44700/2^24`; a moment given lights and levels the cover; the stage's picture is the same at every hour and tide but for the three dots that say the day, the tide and the painter's clock; the sky's declared cover over every hour against every water.
- **stage.test.ts:** no repaint over 59 minutes of steady asking; none for the clock after a spring tide or a pool put back; one when the zone jumps an hour or `now` is set back; a `Game` made at a given `now` and zone paints that hour on its cover and its classic backdrop; a covered picture says the moment its cover comes off, in the day and in the tide.
- **presenter:** the painter's sky at the table's hours, in two zones, the shower by daylight only, the water's height; pictures at chosen moments (`clock.momentAt({hour, phi})`) hold night's blue, dusk's warmth and the tide; `pictureKey` holds within ten minutes and changes across, counted over a day and a half; `tideSpanText`; the bar's and the toasts' texts with their numbers in both languages, the last minute of a good time among them; `bestSpending` and the wait the next step tells, for one pool with the same nutrients at low water and ten seconds before high, and in high water and ten seconds before it ends.

## 9. Texts

`tideSpanText`: `{0} h {1} min` / `{0} min` / `under a minute`; `{0} 小時 {1} 分` / `{0} 分鐘` / `不到 1 分鐘`.

The reef's texts speak of high water, as the pool's do: its good time is the tide in, for longer than the pool's. Its keys were `sunny`, `dusk` and `toastSun`, and are named for what they say now. Both toasts say what the tide is worth to this player (`rates.tideMult`), where they said ×1.5 whatever the pearl upgrade.

| Key                 | English                                                                                                                          | 中文                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `low`               | `Low tide · high in {0}`                                                                                                         | `退潮 · {0}後漲潮`                                                                       |
| `high`              | `High tide ×{1} · {0} left`                                                                                                      | `漲潮 ×{1} · {0}後退潮`                                                                  |
| `reefHigh`          | `High water on the reef ×{1} · {0} left`                                                                                         | `珊瑚礁漲潮 ×{1} · {0}後退潮`                                                            |
| `reefLow`           | `Low water on the reef · high in {0}`                                                                                            | `珊瑚礁退潮 · {0}後漲潮`                                                                 |
| `toastReef`         | `The tide is in over the reef! ×{0}`                                                                                             | `珊瑚礁漲潮了！產量 ×{0}`                                                                |
| `toastHigh`         | `The tide is in! ×{0}`                                                                                                           | `漲潮了！產量 ×{0}`                                                                      |
| `habBody`, middle   | `It keeps its own creatures and shares the pool's tide: it too does best while the tide is in, and for longer.`                  | `那裡有自己的生物，和潮池共用同一道潮水：同樣是漲潮時長得最好，而且好時光更長。`         |
| `g_jelly`           | `Comes only by real night, about 6:30 in the evening to 5:15 in the morning by your clock. Brings the pool straight into bloom.` | `只在真正的夜裡出現（依你的時鐘，大約晚上 6 點半到清晨 5 點 15 分），能讓潮池立刻盛放。` |
| `ach_tides`         | `Keep the pool through {0} high tides`                                                                                           | `陪潮池度過 {0} 次漲潮`                                                                  |
| `noteRealTime` (in) | `The pool now keeps your time: its light follows your day, and the tide comes in twice a day.`                                   | `潮池現在跟著你的時間走：光線隨你的一天變化，潮水一天漲落兩次。`                         |

Also: `backdropSmooth` ("the light of the hour" gains "by your own clock" / 「依你當地時間變化的光線」); the painter's comments on the day; README: real night, a tide twice a day, both shores at their best while it is in, and that a day-only player meets no jellyfish and cannot earn the fifth guest.

## 10. Unverified until looked at in the app

- **Night behind the chat for the whole evening** (19:15 to 04:30, where it was 110 seconds in six minutes): readability in the light theme, and whether the night's depth needs a cap for the backdrop. Measured on the emulator's frames, not in the app: from 19:15 to 04:30 the frame's mean relative luminance is 0.075 (about sRGB 48, 76, 106; sky 0.12, water 0.07 in the pool and 0.06 on the reef, sand 0.05 to 0.06), against 0.32 at noon (sky 0.52) and 0.16 at 18:30. Dark text straight on the night picture would stand at about 2:1 and could not be read. Under the mod's glass (`look.ts`: opacity 0.74, no tint), if a light theme's panel is near white, a panel comes to about sRGB 201, 208, 216 and dark text on it to about 11:1, a little greyer and bluer than by day (about 215, 228, 230). So text on panels should read; any the app draws straight on the backdrop in a light theme would not, for over nine hours a night. Look at a light theme after 19:15: if any text sits off the glass, cap the night's depth for the backdrop or raise the glass's opacity by night.
- **Whose clock:** the zone comes from the hooks process's `Date`. Log it once; an engine on another machine or in UTC would light the pool hours off.
- **A shader whose `time` stands still** while the stage is still asked (window hidden or minimised): light and tide lag until the 60-minute repaint. Minimise for 30 minutes at dusk, then look.
- **A pool that looks still:** the water moves under one unit in four minutes. Check the waterline parked mid-band for hours against `BAND`, the swimmers' two heights at half level, and that a low-water afternoon does not look dead.
- **The retuned hours by eye:** dusk colour at 18:00, the sun's fade against the night coming on, dawn at 05:30. Looked at in the painter's pictures (the plain pool at 05:30, 12:00, 18:00 and 21:00, each at low, half and high water, and the shower and the rainbow at noon): dawn and dusk read as such, night is dark blue with every creature still plain, and low water at noon is the same lively pool with less water over it. Not yet looked at behind the chat.
- **The stage, in the emulator** (`tools/shader_cpu`, the real shader run on the CPU over the real pictures, each frame beside the painter's plain picture of the same moment): a pool some way on and the fullest reef at 05:30, 09:00, 12:00, 18:00, 19:30 and 23:00, each at low, half and high water, under a cover and 0 and 7 seconds after it; the shower and the rainbow at their shares of the tide by day, at 18:15 and at 21:00; an hour's run across the day's end and the tide's, and through dusk. The light, the sun's and the moon's places, the stars, the waterline, the shower (by daylight only, thinner at dusk, none under the stars) and the rainbow agree with the painter everywhere looked; the den lies under sand and no seam shows at the band, by day and by night, with the water parked at any height. One thing seen that is not new: under a cover the edge of the den's box shows as a hairline on the sand in the emulator, as it does in 0.5.4. The emulator shows none of what the app alone does: the cover coming off, a shader starting over, `time` standing still, 32-bit numbers.
- **Sustained cost:** stars, specks and moon path for nine hours, rain for 24 minutes: CPU and GPU over an evening; rain against the flash rule at its new length.
- **The tenth dot:** the cover's picture, the warm-up and the den's read-back with one more header dot.
- **Small windows** (not from this change: 0.5.4 does the same): in the emulator the stage misreads its dots once a dot is under about 2.85 px, and the test size of 756x472 sits on the edge. The fullest reef at 752x470, 700x470, 640x400, 580x470 and 580x472 shows the raw unlit picture, the den, the dots and both atlases bare at its foot, and the orange mark; the fullest tide pool at 580x470 and 752x470 draws sand-coloured squares for barnacles, weed and snails, and at 640x400 all three pools fail. It flips both ways between versions at one size, so it is the dots' size and not the tenth dot. 960x600 and larger, and 700x560, are fine. Whether the app rasterises the Svg as the emulator does at 1x is not known: look at a window under about 470 points high in the app at 1x. If it is real there the dots need to be larger or read with a margin; if it is the emulator's rasteriser alone, `tools/shader_cpu` should say so.
- **Stars below the horizon:** at night with the water low, stars are drawn over the far sea under the horizon and over the top of the rock walls, in the painter and the shader alike. 0.5.4 did the same for seconds; it now stands for hours every night. To put right later, in both together: keep the stars above the horizon and off the walls.
- **The pane:** that a repaint every ten minutes is not seen as a blink.
- **The reef's good time has no picture:** its water stands at 0.5 while the bar says high water. `0.4 + 0.2*level` is worth a try in the emulator later.
- **Clock fiddling** can farm `tides` and pick high water, as it can already farm time away. Accepted.

## 11. What is built, and what is still to do

Built: `clock.js`; the rules in `sim.js`; the session's `keepTime`, `welcomeBack`, `isNight`, bubbles and notes; the save's step onto real time; both adapters handing the moment in; the painter's sky and water on the real clock, so the web page, the classic backdrop and the pane's picture show the player's hour and the sea's height; the pane's key; the bar, the toasts and every text of the tide, the night and the jellyfish; the next step's waits; the README's rules; and the stage: its dots, its shader and both covers, its cover's light and water, the game's clock for it, and the emulator's pictures; the pacing tool on real hours and dates, and its measure (`docs/pacing.md`); the README's and `docs/gpu-scenery-design.md`'s account of the stage's clock. Nothing stands in any more: the stage, the pane, the classic backdrop, the bar and the rules read one moment.

Still to do:

- **The pace itself.** Section 6 is run and written up in `docs/pacing.md`; real time left the pace where 0.5.4 had it (the mod player meets the last kind on day 14, the idle one on day 43), and the job that sets it to two months has its levers and starting figures there.
- **Section 10**, in the app.
