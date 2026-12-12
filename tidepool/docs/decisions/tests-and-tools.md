# Tests and tools: what the comments knew

The code carries no comments. This page holds what the comments of `test/`,
`tools/` (all but `tools/harness`) and `eslint.config.js` knew that the code
cannot say: why a number is what it is, what was measured in the app, which
files hold one another to something no type holds, and what a tool leaves
open.

**How to find a thing:** search this page for the constant's or the
function's name (`LEAST_STAGE_AWAY_MS`, `BITE_WITHIN_S`, `WITHIN_REACH_S`, `expectCoverDeclaredHonestly`, `derive_`). Where
another page already has the whole of it, this one names the section and adds
only what that page lacks.

### Names before and after the comments went

Where a name changed so that it says what its comment said, the old name is
kept here so that an old note can still be followed:

| Old                                                                                                                               | Now                                                                                                                                                                                                                                                            | Where                                                      |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `UNCOVER_MS`, `AHEAD_MS`, `AWAY_MS`                                                                                               | `STAGE_COVER_MS`, `STAGE_AHEAD_MS`, `LEAST_STAGE_AWAY_MS`                                                                                                                                                                                                      | stage.test.ts                                              |
| `MOVING`                                                                                                                          | `SELF_MOVING_MARKUP`                                                                                                                                                                                                                                           | stage.test.ts                                              |
| `BITE_NEAR`                                                                                                                       | `BITE_WITHIN_S` = `ASK_GAP_S` + `MEAL_DOT_STEP_S`                                                                                                                                                                                                              | stage.test.ts                                              |
| `DAY_NEAR`, `SEA_NEAR`                                                                                                            | `DAY_DOT_STEP_S`, `SEA_DOT_STEP_S`                                                                                                                                                                                                                             | stage.test.ts                                              |
| `jump`, `apart`, `wrapped`                                                                                                        | `shiftZoneBySeconds`, `gapWithinDay`, `painterClockOf`                                                                                                                                                                                                         | stage.test.ts                                              |
| 450, `510 + ((i * 37) % 61)`, 131072                                                                                              | `APP_ASK_GAP_MS`, `measuredAskGapMs` (`MEASURED_ASK_GAP_LEAST_MS` to `_MOST_MS`), `SVG_SOURCE_LIMIT`                                                                                                                                                           | stage.test.ts, pane.test.tsx, pictures.js                  |
| `busyFor`, `interrupt`, 120, 400                                                                                                  | `writesHeldByAnotherSession`, `saveByAnotherSessionBetweenLookAndSave`, `ASK_WAIT_MS`, `STEADY_ASKING_MS`                                                                                                                                                      | pane.test.tsx                                              |
| `refusal`, `held`, `saveWith`                                                                                                     | `writeRefusal`, `algaeHeldBySession`, `saveTextWithAlgae`                                                                                                                                                                                                      | commands.test.tsx                                          |
| `poolLeftAt`, `readsOver`                                                                                                         | `tenAlgaePoolLastSavedAt`, `storeReadsOverSeconds`                                                                                                                                                                                                             | away.test.ts                                               |
| `constant`/`k`, `rowsOf`, `per`, `honest`                                                                                         | `shaderConstant` (`shaderConstant32` in the 32-bit run), `shaderTableRows`, `inPainterUnits`, `expectCoverDeclaredHonestly` (`HONEST_SLACK`)                                                                                                                   | session.test.js                                            |
| `fromFirstRules`, `fromRulesBefore`, `REEF_AT`, `tideAt`, `hourAt`                                                                | `saveFromFirstRules`, `saveFromRulesBeforePaceOfWeeks`, `REEF_PEARLS`, `momentAtTideShare`, `momentAtPlayerHour`                                                                                                                                               | session.test.js (and sim.test.js)                          |
| 0.02, 0.01, 1e-5, 1e-4, 2.5, 4, 3                                                                                                 | `DAY_CLOCK_WITHIN_S`, `SEA_CLOCK_WITHIN_S`, `LIGHT_WITHIN`, `SHOWER_WITHIN`, `GOLD_WITHIN_OF_255`, `STREAKS_APART_UNITS`, `FLASHES_A_SECOND_MOST`                                                                                                              | session.test.js                                            |
| `withEgg`, `raised`, the franchise words, 2000                                                                                    | `poolWithAnEgg`, `residentRaisedTo`, `FRANCHISE_WORDS`, `WORTH_RATIO_MOST`                                                                                                                                                                                     | sim.test.js                                                |
| `at`                                                                                                                              | `momentAtUtc`                                                                                                                                                                                                                                                  | clock.test.js                                              |
| `SOON`, `PACE_OVER`, `BIG_WITHIN`, `BIGKIND`, `PCT`, `TENDW`, `HOP`, `SHORE_LOOK`, `SHORE_STAY`, `RKEEP`, `DEEDS`, `GOOD`, `THRS` | `WITHIN_REACH_S`, `PACE_WINDOW_S`, `BIG_PURCHASE_WITHIN_S`, `BIG_KIND_SHARE`, `BIG_TENDING_SHARE`, `TENDING_PAYBACK_WEIGHT`, `HOP_EVERY_S`, `SHORE_LOOK_EVERY_S`, `SHORE_STAY_S`, `FULL_GROWN_KEPT`, `DEEDS_WHOSE_DAY_IS_TOLD`, `GOOD_TIDE_SHARES`, `MEASURES` | pacing.js (the environment variables keep their old names) |
| `last`, `owed`, `sinceMeal`, `idle`, `log.flatOut`, `earnedByDone`, `chanceFrom`                                                  | `lastTending`, `eatenNotYetRestocked`, `openSecondsSinceMeal`, `lookedSecondsWithNothingToDo`, `log.secondsHandsCouldNotKeepUp`, `earnedUntilNothingLeftToBuy`, `seededChance`                                                                                 | pacing.js                                                  |
| `PLAIN`, `STAGE`, `COVERED`, `SOME`, `PLENTY`, `EATING_CLOCK`                                                                     | `BACKDROP_OPTIONS`, `STAGE_PICTURE_OPTIONS`, `STAGE_COVER_OPTIONS`, `COUNTS_SOME_WAY_ON`, `FOOD_TO_SPARE`, `RESIDENTS_CLOCK_S`                                                                                                                                 | pictures.js                                                |
| `sizedUrl`, `APART`                                                                                                               | `svgSizedAsWindowUrl`, `LANE_DIFFERS_OVER`                                                                                                                                                                                                                     | render.js, runtime/page.js                                 |
| `badWrites`, `perW`, `across_`, `up_`, `kept_`                                                                                    | `nonFiniteWritesKeptAsZero`, `oneOverW`, `askedAcross_`, `askedUp_`, `askedInto_`                                                                                                                                                                              | runtime/engine.js                                          |
| `one`, `two`, `three`, `fit`                                                                                                      | `laneWise1`, `laneWise2`, `laneWise3`, `widenTo`                                                                                                                                                                                                               | runtime/language.js                                        |
| `KEPT`, `bare`, `mustBePlain`                                                                                                     | `SYNTAX_PASSED_THROUGH`, `withoutParensAndTypeNotes`, `failIfHasSideEffects`                                                                                                                                                                                   | transform.js                                               |
| `DECLARED`                                                                                                                        | `COVER_DECLARATION`                                                                                                                                                                                                                                            | stage_shaders.js                                           |
| `GOOGLE`                                                                                                                          | `GOOGLE_STYLE_RULES`, `SURFACE_ELEMENTS_ARE_UNTYPED`                                                                                                                                                                                                           | eslint.config.js                                           |

## 1. The tests, and how they are run

| File                     | Run by                 | Holds                                                               |
| ------------------------ | ---------------------- | ------------------------------------------------------------------- |
| `test/clock.test.js`     | `node` (`npm test`)    | `src/domain/clock.js`: the day, the light, the tide, the shower     |
| `test/sim.test.js`       | `node` (`npm test`)    | the rules: `sim.js`, `residents.js`                                 |
| `test/session.test.js`   | `node` (`npm test`)    | the game flow, the save, what the screens are told, with no screen; |
|                          |                        | the painter's pictures; the stage's den, dots and shader text       |
| `test/stage.test.ts`     | `claude plugin test .` | `game.ts`'s stage: when a picture is painted, covered, uncovered    |
| `test/away.test.ts`      | `claude plugin test .` | sessions sharing one store, time away, old saves through `Game`     |
| `test/handover.test.ts`  | `claude plugin test .` | the pane's two places and one picture taking over from another      |
| `test/pane.test.tsx`     | `claude plugin test .` | the mounted pane and backdrop, on desktop, mobile and terminal      |
| `test/commands.test.tsx` | `claude plugin test .` | `/tidepool load`, `restore`, a store that refuses or cannot be read |

- The three `node` files are not in a test framework. Each is a run of
  `check(name, body)` calls (`test/check.js`); the name is what the comment
  above a bare block used to say, and a failing `assert` is reported with
  that name in front of its message and its stack (setting the message
  alone left the printed stack without it), after a line `✖ <name>` on
  stderr that `npm run check` shows. A failure throws; nothing after it runs.
  A `check` inside another names a step of the larger one.
- `docs/real-time-design.md` section 8 lists what each file holds of the real
  clock; `docs/gpu-scenery-design.md` section 6 the rules that stand for the
  shader. They are not repeated here.
- `STAGE_PRECISION=1 npm test` prints the worst error of the 32-bit run
  (section 4 below) as `stage precision`.

### The stores and clocks the tests stand in for the app with

No type says these behave as the app does; the tests were written to what
was seen of it.

- `storeAt` (stage.test.ts), `sharedStore` (away.test.ts), the store in
  `world` (commands.test.tsx) and the one in pane.test.tsx keep a save only
  over the version its writer last read, as the app's store does. A write on
  an older version is refused: that is how "another session saved in between"
  is made. `sharedStore` is one store for every session of one computer.
- `world`'s `writeRefusal` is how a write is turned away (`'stale'` or `'deny'`),
  and `isBehindBusy` is whether the saves kept behind the one in play can be
  read. In pane.test.tsx `writesHeldByAnotherSession` is how many writes another session holds
  the store for, and `saveByAnotherSessionBetweenLookAndSave` lands another session's save between this
  session's look at the store and its own save.
- A save nobody signed (`by` missing) is of a version that shared nothing,
  and is not followed.
- `sessionAt` (away.test.ts) is one session as the wiring starts it and then
  lets a second pass; `zoneAt` is how many minutes east of UTC its clock
  stands at a moment, the machine's own unless said. Zones are always minutes
  east of UTC: 480 Taipei, -300 New York, 345 Kathmandu (five and three
  quarters, the test of a zone that is not whole hours).
- `askedFrom` (stage.test.ts) asks the stage ten times a second, as the
  backdrop's clock does, while time passes for the pool once a second, as its
  own does. A picture the stage starts on is handed under a cover and then
  with the cover taken off, and counts as one picture.
- `shiftZoneBySeconds` moves a game's clock by seconds as summer time and a journey do: the
  zone changes, the moment does not.
- `clockAt` is the player's own clock in seconds since a day of theirs began,
  at six in the morning, and is not wrapped to the day; the stage's dot is.
  `gapWithinDay` compares the two within the wrapping day.
- `momentAtTideShare(phi, tides)` and `momentAtPlayerHour(hour, zone, days)`: `phi` is the share of
  a tide gone by, 0 low water and 0.5 high; `momentAtPlayerHour` counts days from the
  first of 2027.
- `saveFromFirstRules` and `saveFromRulesBeforePaceOfWeeks` (session.test.js) make a save as the
  first rules kept it, and as the rules before the pace of weeks kept it (the
  ones 0.6.0 replaced): marked by those rules, and with no word of a shore
  kept as before.
- `eatingAt(first, second)` is a pool with food to spare and two residents of
  eating age: a walker that eats shelled creatures, its next bite `first`
  seconds on, and a swimmer that eats fish, its next `second` seconds on.

## 2. Files that hold one another, where no type does

These are the contracts that break quietly. A change to the left side needs
the right side run.

### The generated shader files

`tools/stage_shaders.js` (`npm run shaders`) writes `stage_shader.ts` once
more for each cover in `COVERS` (`src/adapter/claude/stage.js`) but the last,
as `stage_shader_cover_<cover with _ for .>.ts`. A shader file may import
nothing but the shader language, so each is a whole copy and only its
`const COVER = …;` line differs. `stage_shader.ts` itself must declare the
last (largest) of `COVERS`, or the tool throws. The tool keeps the source's
line endings.

session.test.js reads each file and holds it equal, letter for letter, to
`shaderOf(source, cover)`. So a shader edited without `npm run shaders` fails
`npm test`, and so does anything the tool writes at the head of a copy that
is not in the file on disk.

### The shader's text, read by session.test.js

The shader may import nothing, so it holds its own copy of every number it
shares with `clock.js`, `stage.js`, `meal.js`, `art.js` and
`pool_painter.js`, written whole. session.test.js reads the shader's text and
holds each to its source. It finds them by form:

- `shaderConstant(name)` wants `const NAME = <number>;` on one line; `shaderTableRows(name)`
  wants `const NAME = table([...]);` with rows that parse as JSON. A constant
  written as an expression, or a table with a trailing comment, is not found.
- The test looks for `res` and for `warm` in the shader's text as it stands
  (the shader holds no comments, so nothing is taken out first). `res` is never read in the shader: in a buffer's pass
  it is the buffer's size, not the picture's. `warm` was the warm-up's value
  and is gone (`docs/gpu-scenery-design.md` section 9).
- The passes are held to one order: `told, kinds, light, glow, pool, sky,
caustics, underlay, creatures, overlay, weeds, afterDark`. It is the
  painter's order, but that the bloom's lights, the specks and the bubbles
  are drawn after the creatures (the design: one pass for all that is round).
- No pass has `blend:`: every one lays its paint over. The painter's added
  light (`globalCompositeOperation = 'lighter'`) shows in the app as a
  screen, and `shineOf` lays a screen. The test reads
  `src/adapter/web/svg_context.js` to hold that.
- Lines of the shader and of the painter are looked for as written, by
  `includes` and `indexOf`, in the order the painter draws. Prettier's layout
  is therefore part of the contract: a line that is rewrapped is not found.
  One number is looked for across a line break on purpose (`CAUSTIC_DOWN`:
  "the caustics' first number down is on a line of its own").
- `WIDEST_WINDOW` is read out of `stage.js`'s text and `FLOOR` out of
  `art.js`'s, each as `const NAME = <number>;`.

Until the comments went, four of the lines looked for were comments: three in
`pool_painter.js` (clouds, the boat and gulls, the specks' glow after dark)
and one in the shader (a part of a gull's wing). They marked where a part of
the sky begins. Whatever now marks those places must be a line of code that
the test can find in the same order.

### What the sky's parts must say

For each thing on the sky the test holds that the shader says what the
painter's order makes of it:

- What the painter draws after the rain's veil (`c.fillRect(0, 0, W, sy + 6)`)
  is not mixed with the veil's colour (`veiled = 0;`); what it draws before
  is.
- Only what the bounds keep clear of the wave is never asked about the wave
  (`isCut = false;`): the clouds, the boat, the gulls. Where the tide stands
  highest the wave still lies under the band's top, and these stay over that.
- Only what the bounds keep between the walls is never asked about them
  (`isWalled = false;`): the sun, the rainbow. The highest cloud's puffs do
  reach over the walls' top, so a wall's edge runs on over it (`WALL_TOP`,
  `WALL_STEP`).
- The sun stands over the highest wave, so its glow can be cut along its
  sides. The rainbow's ends are not drawn and lie under the lowest the wave
  goes; its parts are short enough to pass for round. The rain's veil reaches
  below the wave wherever that is, so the shader lays it down to the wave.
- The walls hide the ends of the light's lines, which the shader does not
  draw; nothing grows on the walls within the band (the moss and the reef's
  polyps start below it), since the shader paints the plain wall over there.

### Other contracts held by a test

- `R.SPARE` is at least the most any picture shows of a kind (`SHOWN`), so
  that a meal never thins what is drawn.
- The school's corners fit in the row of `told` that holds them:
  `SCHOOL * 4 <= MOST_CREATURES`.
- `sim.KEPT_THROUGH_SPRING_TIDE` includes `notes`, so that a spring tide ridden before a note was
  told does not lose it.
- The jellyfish's hours and the hours the pool looks dark are one rule
  (`clock.isNight`): half past six in the evening to a quarter past five, by
  the player's clock.
- `STAGE_COVER_MS` in stage.test.ts is `STAGE_COVER_S * 1000` from
  `picture_options.js`, as is `STAGE_AHEAD_MS`; `LEAST_STAGE_AWAY_MS` 500 is a
  copy of `game.ts`'s.
  `COVER` (`<g id="pool-cover">`) is `pool_picture.js`'s group.
- `tools/shader_cpu/pictures.js`'s `BACKDROP_OPTIONS` and `STAGE_COVER_OPTIONS` are the options
  `game.ts` asks its pictures with: the backdrop's limit of 100000
  characters, and a cover of `lead: 0` within 131072.
- `MARK` (`@@shader_cpu@@`) is exported by `runtime/page.js` and imported by
  `render.js`: the page leaves its result as JSON in base64 between two
  marks, and render.js reads it out of the page's text. `RUNTIME` lists the
  runtime's modules in the order they import each other; the last starts it.

## 3. What was seen or measured in the app, and what was not

The stage's tests are built on these. `docs/gpu-scenery-design.md` sections
9 and after tell how each was found; here is what the tests take as given.

- **Measured in the desktop app, 0.6.3:** 21 asks for the stage in ten
  seconds, the gaps 510 to 570 ms, each just over the half second. A test
  asks at those gaps for ten minutes and wants two sources only (the first
  under its cover, and the same without), none painted for a clock adrift,
  each gap counted whole as time the shader played. Another asks every
  450 ms: a stage is away after two and a half of the gaps it keeps, so a
  millisecond over half a second is no longer a stage come back to, nor is a
  whole second; a session switched from for a second and a half is.
- **Seen in the app:** it takes a second and a half to two seconds before a
  shader first draws, and until then shows the picture alone. `STAGE_COVER_MS`
  (2200) is just past that.
- **Seen in the app:** a picture that moves by itself or hides by a rule
  (`<style`, `@keyframes`, `<set`, `<animate`, `class=`, `animation`: the
  `SELF_MOVING_MARKUP` pattern) is drawn afresh all the time, the whole window at every
  frame, and is not uncovered. No picture of the stage's holds any, covered
  or not.
- **Seen in the app:** a new source starts a shader over; its `time` counts
  from nought where the source last changed. A source the same as the last
  keeps the frame, which is why handover.test.ts wants the very same string
  while nothing changes.
- **Seen in the app:** switching to a session starts its shader from nothing,
  which takes as long as the first time. So a cover's whole time starts with
  each visit, never what was left of the first cover's.
- **Not measured:** `STAGE_AHEAD_MS` (1000). It is what the game allows for a
  shader to start over on a picture with no cover: an allowance.
- **Stood in for, not measured:** a test has the app take eight tenths of a
  second to parse a new picture and start a shader on it before it asks
  again. The figure is the test's own.
- The app takes a source no longer than 131072 characters; the stage's own
  picture is no plainer for its cover and leaves the cover little room. With
  less room the cover shows less: first the scenery and the night's glowing
  specks go, then the smallest of the creatures, a part at a time, and never
  all of them while there is room to speak of. Of one kind, those left out
  are no larger than any left in.

## 4. The numbers in the tests

### Nearness

- `DAY_DOT_STEP_S` = `STAGE.DAY / 2 ** 24` and `SEA_DOT_STEP_S` = `STAGE.TIDE_S / 2 ** 24`:
  a dot holds 24 bits, so it says the day to about five thousandths of a
  second and the tide to about three.
- `BITE_WITHIN_S` = `ASK_GAP_S + MEAL_DOT_STEP_S` (`0.11 + 1 / STAGE.MEAL_FINE`): how near the bite a picture
  tells of is to the pool's own, in seconds. The stage is asked ten times a
  second (0.1, and a hair), and a dot says a sixteenth.
- A place across and how much higher a creature stands at high tide share a
  dot: 16 bits and 8, the second in quarters of a unit.
- The 32-bit run (session.test.js, `Math.fround` throughout, the shader's
  constants read from its text): a thousand moments over ten years, in every
  zone, each looked at as it is painted, an hour and a minute on, and at a
  moment between; some set where the light and the shower turn; every
  seventh on the reef. It runs on from the dots by up to an hour and a
  little, since a picture is up no longer (`game.ts`'s `STAGE_LONGEST_MS`).
  Held: the day's clock within 0.02 s, the sea's within 0.01 s, the light,
  the sun and the water's height within 1e-5 of their range, the shower and
  the rainbow within 1e-4. As the day turns the sun is back where it rises
  either way, so the sun's two ends count as one place.
- Where one day ends and the next begins the painter's picture a thousandth
  of a second before and after is the same but for the last figure of a
  colour. A thousandth is the least a moment in milliseconds still tells.
- `expectCoverDeclaredHonestly(name, area)`: each pass's declared cover is at least the most its
  shapes can cover of the widest window (`WIDEST_WINDOW`), and less than
  that plus 0.006. The sky's most is taken through a day of either pool,
  every two minutes, at low water and at each step through the shower and
  the rainbow, which is where the most is drawn. The foam's and the weed's
  are the most over a long while; the crumbs' is every resident biting at
  once, each crumb as large as it begins; after dark it is every star, the
  moon's glow, the moon and its dark, the path's bars at their widest, and
  each speck's glimmer and spark.
- The gold a bloom lays, which the pool's paint takes out again where no
  water is, runs straight from the gold at the highest surface to the gold
  at the foot, and is never more than 2.5 of 255 from the gold itself,
  wherever the tide stands.
- `COVERED_NEAR` lies between 6 and 16: a colour is taken for the cover's
  only within a little of it, far less than any other is apart (the known
  one, and the four a misreading is said in), so that a picture misread
  still says so.
- The flash rule (`docs/gpu-scenery-design.md` section 3): no two streaks of
  rain fall within 4 units of one another, since side by side they would
  flicker faster than anything may; and `STREAK_RATE + STREAK_FASTER` is
  under 3, so no streak falls through one place more than three times a
  second.
- `GLOW_FAR > 4 * GLOW_STEP`: no distance out of a shaft is kept past
  `GLOW_FAR`, which is well more than from one of the buffer's points to the
  next. The shafts' buffer reaches as far as a shaft leans, both ways.
- The surface's lines run the picture's width in parts no longer than two of
  the painter's (the painter steps 12).
- `coverOf`: creatures 200 units each; a window 21 by 9 shows 800 by 333 of
  the picture, less than the narrowest's 600 by 500. Drawn twice as large
  they take four times the cover. Ten algae want 0.5, the least.
- `STAGE.BAND.foot.tide` is 156: the water stands a tide's rise higher at
  high water than at low.

### Times in the stage's tests

`docs/gpu-scenery-design.md` sections 7 to 10 give the rules; the tests'
comments said these in words:

- A picture holds for most of an hour while the light and the tide move and
  through a bloom, because the GPU draws all of that. After an hour it is
  painted anew, once: the GPU's seconds grow coarse.
- A clock that jumps: seven seconds apart is left alone, however long; nine
  is not (the game allows eight). A second jump soon after waits a minute
  from the last repaint. A clock set back is no start: the picture stays,
  and its cover's time counts from where the clock now is.
- A picture holds a moment so that a run of purchases makes one picture.
  A purchase just after the start joins at once but no picture follows the
  first for five seconds, longer than its cover lasts, since a picture with
  no cover under a shader that has not yet drawn would show the den.
- A want's bubble holds for ten seconds after its kind is fed, then goes;
  hungry again and fed again within the ten seconds makes no picture. The
  kind whose want is shown keeps it until another is hungrier by a margin
  (0.1 of how fed it is), after the moment a want waits.
- A meal alone makes no picture for five minutes from the first; a meal and
  then a purchase are painted as soon as any purchase. The last of a kind
  eaten is gone from the stage at once.
- A picture under a cover says the moment its cover comes off; one with no
  cover says a second on from its paint. A cover that showed the moment of
  the paint, or a second on, would stand its creatures elsewhere than the
  shader has them as it goes.
- When another shader file takes over (a crowd come, a larger cover), the
  picture has a cover as a first picture has, because until that shader
  first draws the app shows the picture alone. Fewer again: the file that
  plays stays, and the picture has no cover.
- Coming back to a machine that slept, the stage starts over under a cover
  before the clock's next pass, which comes most of a second later; time
  passes for the pool up to that moment first, so the picture says the clock
  the pool goes on from.
- pane.test.tsx waits 120 ms of the wall's clock between looks at the stage.
  The hook reads the wall's clock, so on a machine so busy that the stage
  went unasked for close to half a second it is taken to have been away and
  rightly starts anew; the test holds the same-picture check only when under
  400 ms went by (`Date.now() - began < 400`). That guard is why the test
  does not flake, not a rule of the game.
- The classic backdrop is ten still pictures a second with no shader. The
  pane's picture stands ten minutes for the light and the tide, and is
  painted again as a shower comes on: over a day and a half, one picture in
  ten minutes and four more each time a shower comes on and passes by
  daylight.

### The rules, as the tests' comments worded them

The figures are the rules' own (`sim.js`, `residents.js`, `session.js`,
`docs/pacing.md`); the reasons were here.

- The reef asks 650 pearls: what the tenth spring tide brings (650 to 653),
  three weeks in; more than a pool gathers in its first fortnight and fewer
  than one without the reef can hold. A pool with it open holds 4000. Under
  the rules before it asked 250, and a pool kept by those rules that had it
  has it still. Under the first rules a pool with the reef could own 2000
  pearls, and had a shell of 50 ready.
- Tending: `CARE_STEP >= 0.03` and `CARE_SECONDS <= 2 * 3600`, "a step big
  enough to count as a purchase of its own, within reach in a sitting or
  two". It is priced by the best shore alone, so a second shore as good as
  the first has it come twice as often. A spring tide on a shore kept as
  before forgets the best that shore ever made, so that a tending is priced
  by the shore that is left and not by one that will not be seen again for
  weeks.
- The pace of weeks: each kind met after the first day is dearer than the
  last and takes a stronger pool to be worth its price, and none is more
  than 2000 times the last in price over output, so that the wait for it is
  not out of all proportion. `paced` in sim.test.js repeats the figures the
  pace rests on, each as measured, because a slip of an exponent moves a
  kind by days or weeks and is found by this and not by a run of months.
  The first day is as it was: the first ten kinds and the reef's first three
  cost what they did.
- The last level of three upgrades is what the pearls of the third month are
  for: each costs more than any level there was before, and all the upgrades
  together cost more than a pool without the reef can hold and less than one
  with it can.
- The rules draw no lots and read no clock: sim.test.js makes `Math.random`
  and `Date.now` throw while it runs the residents' rules.
- No name of the residents' line is one a franchise has: `gloom`,
  `champion`, `rookie`, `mega` and `ultimate` are gone from the forms' and
  stages' ids and must not come back.
- Stirring: one more is taken for every six seconds of rest, never over ten,
  so a minute of nothing but work brings twenty seconds at most; a stir
  never brings a visitor nearer than a second. In the pane each tool call
  that ran brings the next bubble two seconds nearer, an answer is worth
  three, and a subagent's end or an interrupted turn none.
- Bubbles: the pool has one every 10 seconds at high water and every 20
  otherwise, where it had one every 5 at high water only; the reef every 30
  in its good time and every 75 out of it, where it had every 20 in its good
  time only. Over a whole tide each shore has as many as before.
- The tide is told while somebody watches it turn: a step of the clock of a
  minute or more with nobody watching is not watched.
- Old saves: a save of before real time has a tide clock in seconds
  (`tideT`) and no moment; its deeds were named `tides_10`, `tides_50` and
  one at 200. A session of the old code still open goes on saving its own
  `tideT` beside what it does not know: that is dropped each time and is
  nothing to tell of twice. A save from 0.2.0 knew nothing of residents and
  gets its first egg at once.
- The worked example of the advice (session.test.js, `bestSpending`): with
  13 algae, 5 barnacles and 2 snails a crab is the best there is and a
  barnacle pays for itself in 22 s. At low water the crab is 41 s away and
  the barnacle is bought; ten seconds before the tide is in the crab is 22 s
  away and nothing is bought, though the moment's rate would still say 41 s.
  The other way, with 22, 7 and 3: in the middle of high water the crab is
  23 s away and the algae that pay for themselves in 36 s wait; ten seconds
  before the tide goes out it is 42 s away and they are bought.
- The pool's high water is four hours and eight minutes of a tide, the
  reef's good time five hours and thirty-five; low water on the pool is
  three hours twelve and a half minutes before the tide is in.

### The pictures, as the tests' comments worded them

- The stage's picture does not depend on the clock: the same pool at low
  tide and high, by day and by night, in rain, in bloom or not, is the same
  picture but for the dots that say its day, its tide and the painter's
  clock. Dots of one colour that stand together share a group in the Svg, so
  a clock's dot may or may not be in one with its neighbours: the test gives
  each its own colour back before it compares.
- What still moves by the clock in the stage's picture, and why a test
  takes it out before comparing: a snail's trail stays in the picture where
  the snail was when it was painted; so do an egg nearly out, which rocks,
  an egg's cracks, and the glow of an egg or of a sleeper that is ready,
  which pulses. An egg is not one of the creatures the stage carries: it
  stays in the pool, where its cracks are painted over it, and its warmth
  waits for the next picture or for the egg to hatch.
- The bubble of what a kind wants and the glow of each resident that is
  ready and about are creatures of their own kinds on the stage. The bubble
  goes across with its host and nods by itself; neither it nor a glow turns
  or is flipped. The plain picture draws both itself, which is why the count
  of creatures astray allows one.
- A stamp is placed by its transform, which a pivot of its own would move.
- A drawing too tall for the atlas is turned a quarter round, kept no
  smaller, and read back so. A stage the den cannot carry is drawn as it
  stands. Each kind is kept large enough in the atlas that none is drawn
  much larger than kept.
- The den's parts lie left to right, none over another: foreground, dots,
  atlas on black, atlas on white. The corner each kind's light is read at
  lies clear of every drawing. The den is within what the narrowest window
  shows.
- How much higher each creature stands at high tide: on the reef none does,
  its water standing at one height (`REEF_LEVEL`); in the tide pool one
  that floats rises with the whole tide, one rooted or on the sand not at
  all, and the swimmers between. A goby keeps a share b of the way from the
  surface down to the sand, and rises 1 - b of the tide.
- A still picture (the classic backdrop, behind the conversation) has
  fading copies of what moves, where it was a moment before. One too slow
  to show apart has none. A creature's lean is all in its motion, so a still
  one leans as it is now; scenery is painted as it leans now, so its copy
  turns only by the change.
- Motion is written so that it carries on from where the thing was painted.
- A mark of what was just done (the pane's "done" layer) that does not cross
  stays where it came in, painted or not, and one painted by an older
  version still has a place.
- A meal is the same meal in every picture: the creature the stage's dots
  name is the one the painted picture has gone. `docs/residents-eating-design.md`
  has the regulars; the tests add that a walker keeps low (one above it
  counts further off than one beside), and that crumbs come from a
  resident's mouth, at its front, not from its middle.
- A stir whose rest is a hair short of whole waits for the next second,
  which is why the test of a minute's stirring allows between 17 and 20
  seconds gained and not 20 exactly.
- A pool lost and left open is backed up every hour, and the last backup of
  each day before is still there days later.
- Time away pays the still rate whatever the water, moves no clock of the
  tide's worth, and nobody comes during it, night or not.

## 5. The pacing tool (`tools/pacing.js`)

`docs/pacing.md`, "How it is measured", has the command line, `START`,
`ZONE`, `STEP`, `PHI`, `FOLLOW`, `STRAT`, `FROM` and seven of the players. It
is a measure, not a test: nothing fails. What that page lacks:

### The players' fields

`sittings` are `[hour of the player's clock it begins, seconds it lasts]`;
outside them nobody is there and the rules pay for time away. Within one the
player looks for `look` seconds out of every `every`. `taps` are a second
while looking; `buys` the most presses of a buy button a second (a player
may press less than once a second); `mode` how many of a kind one press buys
at most; `catches` the share of bubbles and visitors not missed (all, unless
said); `stirs` are a minute throughout a sitting, as Claude's work makes
them.

These short field names and the array form of a sitting stay as they are
because the report prints each player as JSON (`== mod: {...}`): renaming
them would change the tool's output, which the golden record holds.

The players `docs/pacing.md` does not list:

- `machine`: no person. Fifty purchases a second, the floor under every
  other figure.
- `keenSlow`: `keen` with slower hands, one purchase a second and one bubble
  or visitor in three missed (`catches: 0.67`).
- `keenReal`: `keen` as it is likelier played, one purchase a second and one
  in five missed (`catches: 0.8`).
- `hourly5w`: `hourly5` by someone who sleeps, seven in the morning to ten
  at night.

And why some are as they are: `mod` is the mod beside a working day, a
prompt (one tap) every three minutes, one press a second as the pane's
buttons go, on its x10 setting. `modNight` is the only player the jellyfish
has all its hours with. `hourly5` is a look at every state of the tide, and
nearly all of it time away. `modIdle` is how far idling goes.

### Switches the other page does not name

| Variable     | Unless said | Means                                                                              |
| ------------ | ----------- | ---------------------------------------------------------------------------------- |
| `RIDE`       | 1           | When the spring tide is ridden, as a share of a full shell: 0.25, 0.5, 1, or 3     |
|              |             | for a shell filled three times over                                                |
| `SHORE`      | `advice`    | `advice` goes where the next step says; `stay` never leaves the first shore; `hop` |
|              |             | changes shore every `HOP` seconds of open time                                     |
| `HOP`        | 120         | Seconds, for `SHORE=hop`                                                           |
| `RIDEWHERE`  | none        | `weak`, `tide` or `reef`: crosses before riding, so the tide washes that shore     |
|              |             | only. A check, not a way of playing                                                |
| `TENDW`      | 1           | A tending's time to pay for itself is multiplied by this when purchases are ranked |
| `PCT`        | 0.03        | A tending counts as a big purchase when it adds this share                         |
| `BIG_WITHIN` | 900         | Seconds: a big purchase counts when it is within this of the pool's own output     |
| `BIGKIND`    | 0.01        | A creature counts as worth having, for the fifth measure, when it adds this share  |
|              |             | of all output                                                                      |
| `STRAT`      | none        | Besides `eager`: `cheap` buys only the cheapest thing, `dear` only the dearest     |
|              |             | kind, and `notend` (like `dear`) never tends                                       |
| `SEED0`      | 0           | The first seed                                                                     |
| `RES`        | on          | `RES=0` leaves every egg unhatched, as the tool did before it played residents     |
| `RDIET`      | `shell`     | What each resident is set to eat: `shell`, `fish`, or `mix` (every other one fish) |
| `RPORTION`   | `full`      | `full` or `lean`                                                                   |
| `RPET`       | off         | `RPET=1` pets whenever it may                                                      |
| `RFEED`      | off         | `RFEED=1` feeds by hand whenever it may                                            |
| `RKEEP`      | 2           | The eldest full-grown resident is let go once more than this are kept, so that an  |
|              |             | egg comes                                                                          |

With `RIDE` over 1, whoever waited past a full shell rides again for what it
could not hold, as long as that fills the next shell at once; and nobody
waits for more than all the pearls there are left to have.

### How it counts

- The player does what the next-step line would say. The tool takes each
  step of a press itself, where `Session.follow` would, so as to count it.
- `WITHIN_REACH_S` (60 s): with something to buy this near, the player is not waiting.
  A wait is the part of an idle stretch with nothing to buy `WITHIN_REACH_S`.
- `PACE_WINDOW_S` (300): the player's own pace is taken over about this many
  seconds looked at. What a time away paid is no part of that pace.
- `SHORE_LOOK_EVERY_S` (20) and `SHORE_STAY_S` (120): a shore is only looked across to
  this often, and stayed on this long.
- The measures (`MEASURES`): T2 is a big purchase (a creature, room, a full
  shell, or a tending adding `BIG_TENDING_SHARE` or more) bought now or within reach in
  `BIG_PURCHASE_WITHIN_S` seconds of the pool's own output; the second is the same at
  what the player has been gathering; the third leaves tending out; the
  fourth is anything at all within 60 s; the fifth wants a creature adding
  `BIG_KIND_SHARE` of all output.
- A bubble is reached for once, as it ripens (half way); a slow hand may
  miss it. Bubbles the pool collects by itself are counted as bubbles, not
  as the rate.
- A second with every press used is one the hands could not keep up with
  (`secondsHandsCouldNotKeepUp`).
- Where the nutrients came from is one run's split up to the moment nothing
  was left to buy (`earnedUntilNothingLeftToBuy`): what came after would drown the rest.
  The most any one stage between two spring tides got from taps, bubbles
  caught, bubbles the current brought in and visitors is taken over all
  runs.
- A day's gathering is many times the day before's, so shares are averaged
  day by day, each day counting the same.
- The tide's doing: what a day's sittings made against the same with the
  tide evened out, where 100% is a day the tide neither helped nor hurt.
  Each second counted alike is the tide's own doing; counted by what it
  gathered, a pool that grows through the day (most of all one rebuilt after
  a spring tide) leans on its last hours and swings wider. A pool with
  nothing in it yet has no tide to tell of.
- A shore set aside keeps its hunger and its bloom as they were left: one
  left hungry stays so until the player comes back to it. The tool counts
  how long.
- Residents: a purchase that buys back a creature a resident ate is a
  restocking. It is counted apart and is no part of what a glance found to
  do, so that the waits still measure the pool's own pace; nor is a kind
  owed after a resident "something new". A wait for a meal is counted from
  sitting down as well as from the meal before, and a wait the sitting's end
  cut short is counted as far as it went, so a morning slept through is a
  wait and not nothing. The lines that begin `M` tell of the residents.
- `DEEDS_WHOSE_DAY_IS_TOLD` whose day is told: `tides_2`, `tides_14`, `tides_60`, and
  `guests_5` (the fifth kind of visitor met).
- `median` is the middle run's figure, and null when most runs never got
  there. Figures are told to a tenth, since a whole number can round a run
  up to a limit it is under. `headline` is what `out/FINAL.txt` was gathered
  from.
- `seededChance(seed)` gives the same run for the same seed. Every run has a
  thread of its own.
- The pool is begun as the player first sits down, is handed the moment at
  each sitting (`keepTime`), and keeps its own time from there a second at a
  time. What a time away pays is counted with the day it follows.

## 6. The shader on the CPU (`tools/shader_cpu/`)

`docs/gpu-scenery-design.md` section 5 says what it is for. It runs the real
shader file, rewritten (`transform.js`) to run against a mock of its
language (`runtime/`); headless Chromium rasterises the Svg and runs it all
in one page (`chromium.js`), with no window, no app and no GPU. What it
shows and cannot show is in `docs/real-time-design.md` section 10 and
`docs/residents-eating-design.md`, "What was looked at". No save is read.

### `pictures.js`

```sh
node tools/shader_cpu/pictures.js --out _emu/pictures --time 1234.5 \
    --hour 18.5 --tide 0.5 --ahead 0,1.5 --without moving
```

Writes, for each pool, `<pool>_stage.svg` (as `game.ts` asks for it: the
creatures left out, the den at its foot) and the plain picture, lit and with
everyone in it.

| Option      | Unless said | Means                                                                          |
| ----------- | ----------- | ------------------------------------------------------------------------------ |
| `--time`    |             | The painter's clock, in seconds                                                |
| `--hour`    | 12          | The hour on the player's clock, 0 to 24. Full night is 19.25 to 4.5, dusk      |
|             |             | deepest at 18, dawn at 5.5                                                     |
| `--tide`    | 0           | The share of the tide gone by: 0 low water, 0.5 high, short of 1. The shower   |
|             |             | falls from 0.2 to 0.232 and its rainbow stands from 0.23 to 0.262, by daylight |
| `--at`      |             | A real moment (`2026-12-11T18:30:00+08:00`) with `--zone` (minutes east of     |
|             |             | UTC), in place of hour and tide; its tide is the sea's own then                |
| `--ahead`   |             | For each number, `<pool>_plain_<ahead>.svg`: the plain picture that many       |
|             |             | seconds later on every clock, to set beside the shader's frame at that time    |
| `--without` |             | Parts of the painter's scenery (`pool_painter.js`'s `SCENERY`) left out of the |
|             |             | plain pictures, for a shader that does not draw them yet; `moving` is all but  |
|             |             | the light                                                                      |
| `--bloom`   |             | `1` puts the pool in bloom                                                     |
| `--limit`   | 100000      | How many characters a plain picture may take. The fullest reef's does not fit  |
|             |             | in the backdrop's own and is painted thinner: give more to see every creature  |
| `--cover`   |             | `1` paints the stage's picture as the stage starts on it, under a cover, and   |
|             |             | writes `<pool>_plain_cover.svg`, the plain picture of the moment the cover     |
|             |             | shows                                                                          |
| `--woken`   | awake       | Seconds the pool has been awake at the picture's moment, for a picture         |
|             |             | with no cover (stage.md, section 16)                                           |
| `--pools`   | all         | `new,reef` writes only those                                                   |
| `--forms`   |             | The residents of `eat` and `eatreef`, e.g. `scutlet,pincerpage,bulwark`        |
| `--diets`   |             | What each is set to eat, e.g. `fish,shell,shell`                               |
| `--bites`   |             | Seconds after the stage picture's moment each first bites; under 0, it bit     |
|             |             | that long ago and its next meal is one beat on (that bite was its first meal   |
|             |             | in this form, and is counted)                                                  |
| `--played`  |             | Lets that many seconds pass for the residents first. With `--time` moved on as |
|             |             | far, the pictures are those painted anew in the middle of the meals            |

The pools: `new` (empty); `owner` (a pool some way on: `COUNTS_SOME_WAY_ON`, from the first
kind its shore has to the last); `nest` (the same with residents: one that
swims and one that walks, each ready to molt, one asleep because its diet is
set to nothing it has here, an egg, and 14 gobies, too many for what they
eat, so a kind says it is hungry); `tide` and `reef` (the fullest of each,
as session.test.js makes it); `eat` and `eatreef` (a pool some way on with
`FOOD_TO_SPARE` = `R.SPARE + 10` of each kind a resident eats, and residents at
their meals; `RESIDENTS_CLOCK_S` 1000 is the residents' clock there).

### `render.js`

```sh
node tools/shader_cpu/render.js --shader src/adapter/claude/stage_shader.ts \
    --svg _emu/pictures/owner_stage.svg --size 756x472 --times 0,1.5,7 \
    --values bloom=0 --beside _emu/pictures/owner_plain_{t}.svg --out _emu/owner
```

Writes `frame_0.png`, `frame_1.5.png` and `frame_7.png`. `--size` is the
window in points; `--scale` the target's pixels a point (1); `--still 1` is
Reduce Motion; `--crop left,top,width,height` writes that part of each frame
only (pixels, from the top) and `--zoom 4` writes it that many times larger,
pixel for pixel; `--keep-page` leaves the page it ran as `page.html` in
`--out`, to open in a browser. With `--beside` each PNG is twice as wide,
the frame on the left and that picture on the right (`{t}` is each frame's
time), and it says how far apart they are: a lane's mean difference of 255,
and the share of pixels one of whose lanes differs by more than `LANE_DIFFERS_OVER` (24
of 255).

- The moments are drawn in the order given, as one run of the shader: the
  first is its first frame whenever it is, and a buffer keeps what the frame
  before wrote.
- A picture under a cover is drawn as it first shows, cover on;
  `--uncovered` draws it with the cover taken off, as the game hands it a
  few seconds on.
- `svgSizedAsWindowUrl` sizes the Svg's root as the window, so that it is laid out by
  its own `preserveAspectRatio`, as the app lays the backdrop out.
- 756x472 is the size the tool uses unless told. `docs/real-time-design.md`
  section 10, "Small windows", says why that size sits on an edge.

### `chromium.js`

It uses the headless Chromium Playwright left on the machine; nothing is
installed or downloaded. The headless shell build is looked for first, then
a full Chromium run with `--headless=new`; the newest of a kind wins.
`SHADER_CPU_CHROMIUM` names another program. The page is loaded with
`--dump-dom`: Chromium prints the document only after the page's `load`
handlers return, however long they take, which is what lets one page do the
whole run. The page must need nothing but itself. The profile goes in a
temp folder and is removed after; where the browser still holds it the
removal fails and is let be, since it is in the temp folder.

### What the mock is, and where it differs from a GPU

- Every texture is kept with y up, as the language has it: row 0 is the
  foot. A canvas gives its bytes top row first, and `Texture.ofBytes` and
  `Engine.shown` turn them.
- Numbers are doubles, not the GPU's 32-bit floats. The emulator shows
  nothing of what 32 bits do; the test in section 4 does.
- Vectors never change once made: a lane is written by making a new vector
  (`set`), so the language's "vectors copy" holds however they are passed
  about. For the same reason `transform.js` makes every variable a `let`: a
  `const` vector's lanes may be written, which here puts a new vector in the
  variable.
- `Int` is a 32-bit int that wraps, cut toward zero. `+ - *` wrap on two
  ints, or an int and a whole number; an int has no division, remainder or power of
  its own and is taken as a number there.
- A comparison of vectors is an error, never quietly false.
- A lane written as NaN or infinite is kept as 0 and counted (`nonFiniteWritesKeptAsZero`).
- `DEPTH`: `float` as written; `byte` held to 0..1 in 8 bits; `unit` held
  to 0..1.
- `fps` is 30 unless the shader asks otherwise.

The choices made where the types leave something open (they were marked
"Open:" in `engine.js`):

1. The picture's lanes are held to 0..1 after every draw, as an 8-bit
   target holds them, but are not cut to 8 bits
   (`PICTURE_DEPTH_CLAMPED_NOT_8_BIT`).
2. `values`: the app eases a value and keeps it to 10 bits; here it is what
   was given, held to its range.
3. A vertex behind the eye, or whose z is outside -w..w, hides its shapes
   whole; a GPU would cut them at that edge
   (`hidesWholeShapeOutsideClipVolume`).
4. A point's `coord` is taken with y up, as every other place is.
5. The picture starts each frame clear, and the `picture` pass writes all
   of it, whatever was drawn on it before (`clearPictureEachFrame_`).

`dx`, `dy` and `fwidth` (`derive_`, `DERIVING`) are answered by shading the
next pixel across and up and matching each call there with the same call
here, in order. So a call made on one branch only may meet the wrong one
(noted when the numbers of calls differ), and the change of something that
itself comes from a `dx` is taken as if that `dx` were 0 at the neighbours.
A pass is probed first to find whether it asks at all. Outside a pixel they
are errors.

Shapes: a triangle fills every pixel whose middle is in it, and a pixel on
a side shared with another triangle belongs to one of them only
(`ownsSide`); seen at a slant each corner counts for less the further it is
(`oneOverW`). A point is a square of its size about its place. A line is one
pixel thick, a pixel for each step along its longer way.

### `transform.js`

A vector in the shader language is a number with lanes, so `a + b` may add
vectors; JavaScript cannot, so every operator becomes a call (`__add(a, b)`)
that looks at what it is given (`OPERATORS`). A lane or entry written
(`c.rgb = v`, `list[i] = v`) becomes a new value put back in its variable.
Types go, and the import of `claude-code/shader` (the one module a shader
may import) becomes a `require`.

- Whatever syntax it does not know is an error, never passed through. That
  is the point: a shader that uses something new fails here loudly.
- Something written to is read as well, so it is worked out more than once:
  nothing in it may do anything (`failIfHasSideEffects`).
- A number written with its sign (`-1`) stays a number and is not turned
  into a call.

## 7. The lint (`eslint.config.js`)

The rules are the Google JavaScript and TypeScript style guides, as far as a
linter can hold code to them (`GOOGLE_STYLE_RULES`). Prettier (`.prettierrc.json`) holds
the layout: two spaces, single quotes, semicolons, 80 columns, no space
inside braces.

`@typescript-eslint/no-explicit-any` is off because the mod's surface hands
out its elements untyped, and JSX compiles to `h`.

`js.configs.recommended` brings `no-empty`, which lets a block stand empty
only with a comment in it. `chromium.js` has one such `catch` (the profile
that could not be removed: the browser may still hold its profile, which is
in the temp folder). The config allows an empty `catch` anyway
(`allowEmptyCatch`), but the block is now a function of its own,
`removeProfileUnlessStillHeld`, which answers whether the profile went.
