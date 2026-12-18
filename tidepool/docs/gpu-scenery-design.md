# The whole pool on the GPU (0.5.0)

The stage (0.4.x) lets the GPU draw the creatures; everything else is baked in
the still picture, repainted every five minutes, and each new picture starts
the shader over (the creatures freeze for a second or more). So the light of
day, the tide, the clouds, the bubbles and the water's surface stand still, and
the pool stutters whenever they are painted anew. 0.5.0 moves all of that onto
the GPU: the picture under the shader no longer depends on the clock, and is
painted anew only when the cast changes.

Facts this rests on (types file, README): one Svg under one Shader; the shader
reads the Svg's pixels (`scene`), eight eased `values` at 10 bits ("send state,
never a stream on a timer"), `time` (seconds since its start) and nothing else;
a new Svg source starts it over; `claude plugin validate` lowers the whole
picture's sharpness until the worst case fits about 10 ms a frame, and charges
a `shapes` pass by its declared `cover`, so small things belong in shapes
passes with a small cover and the full-window `picture` pass must stay light.

## 1. The clock

- A new header dot carries the pool's clock at the moment the picture is
  painted for: `tideT mod 360` (DAY, a whole number of tides) over 24 bits.
  The shader's clock is `clock + time`. From it, with the painter's own
  formulas (pool_painter.js `lightOf`, `tideLevelOf`, sun, rain, bow):
  `dayP`, `night`, `dusk`, `rain`, `bow`, the sun's place, the tide.
- The header's dusk and night dots go, and the two glint phases with them.
  The painter moves its scenery by the picture's `time` option (`tm`), which
  is not the pool's clock: a second header dot carries `tm` over 24 bits,
  wrapped to TM_SPAN = 4096 s, and the shader's is `tm + time` (while the
  pool wakes after a cover, `tm` and the seconds it has moved:
  `docs/decisions/stage.md`, section 16). So that the
  painter's own pictures (the warm-up's, and the test's) agree with the
  shader, game.ts hands every backdrop picture its time already wrapped to
  TM_SPAN: the creatures' motions are functions of `tm` too, so nothing else
  changes, and once in 68 minutes the scenery skips. Past the span the
  shader's `tm` runs on unwrapped until the next picture; 32-bit floats hold
  it to a few thousandths of a second for hours.
- Creature dots already carry their own phases; they stay as they are.
- The tide: the painter's level is a step (0 or 1; the reef a constant 0.5).
  The shader eases it: `level` goes 0 to 1 over TIDE_EASE = 4 s from the
  moment the painter's would jump, and back likewise. The surface is at
  `H * (0.3 - 0.12 * level)`.
- Swimmers' heights depend on the surface. Each creature gets one more dot:
  its y at the other tide (painted twice: the lift is taken at low and at
  high tide and paired in order; the reef needs one). The shader mixes the two
  by `level`. CREATURE_DOTS 7 to 8. (If the picture comes too long for the
  limit, pack it: most creatures' two heights are equal.)
- game.ts: STAGE_SCENERY_MS goes. A picture is painted anew for the cast alone
  (and `castKey` gains what the stage picture now depends on and did not hold:
  whether there is an oyster, `pearls > 0`; which kind the wants bubble is
  over). Drift: the game's `tideT` moves with watched seconds, the shader's
  clock with its own time; where they come apart by more than STAGE_DRIFT_S
  (8 s; a sleep, a pause), the picture is painted anew, no sooner than
  STAGE_FEWEST_MS after the last.

## 2. The picture under the shader (isStaging)

Painted without, because the GPU draws them (section 3):

- the whole-pool light: the edge vignette, dusk, night; stars, moon, moon
  path, glowing specks;
- the sun, the rainbow, the three drifting clouds, the rain (veil, streaks,
  rings), the boat, the gulls;
- light shafts, caustic lines on the sand, the far school;
- bloom (wash and lights), drifting specks, bubbles;
- the surface: both lines, foam, sparkles;
- the ten corner weeds (the `front` group, and its small copies in the den,
  hold the rock walls alone);
- every creature, as before.

Kept: the static sky layer, the static under layer, eggs, snail trails, ready
glows, sleepers' z's, the fore walls, the den. The wants bubble is lifted as a
creature of its own kind (the bubble and its icon), with its host's motion
across and its own nod up and down, so it follows its host.

The water's edge: the painter clips the under layer to below the moving wave.
The stage picture clips it at a straight line instead, at BAND_FOOT (the
lowest the wave goes at low tide, a little below: 156), so the picture shows
sky down to there. Between BAND_TOP (84) and BAND_FOOT the shader draws the
water itself where a point is below the wave now: the under layer there is the
plain water gradient (check: nothing else of the under layer reaches above
BAND_FOOT; if a hill or rock does, say so and carry on with the gradient plus
that). The rock walls stand in the band at both edges: the shader must leave
them, and what grows on them, as painted, with no fringe to be seen. Choose
the way (the walls' edge polyline as a shader table held to art.js by a test,
with the outline's half width; or the copies in the den; or both) and check it
in the emulator at low and high tide.

Where no shader plays, the Svg alone shows: an empty pool with its den, lit
as at midday with the tide out, whatever the hour, and without its sky, its
wave or its weed. Before 0.5.0 that lone picture was the lit pool with its
tide and its sky, only its creatures missing; this is the cost of a picture
no clock repaints, taken knowingly (the classic backdrop is the answer, and
the text of `/tidepool backdrop` says what is seen). The warm-up picture
is unchanged: a plain, lit, still picture with everything in it, shown as it
is while `head` does not read.

## 3. What the shader draws

`pool` (the picture pass; keep it light): scene; the water in the band; the
den's sand (as now, but its glint lines go to the caustics below); then the
whole-pool light (vignette, dusk, night from the clock) over all of it. While
the dots do not read (warm-up), the scene passes through untouched.

Shapes passes, each with an honest, small `cover`, each lighting what it draws
with `lightAt` unless the painter draws it after the light. A pass paints
premultiplied; `vec4(rgb, 0)` adds light (the painter's 'lighter'), so one
pass can hold both kinds. In the painter's order:

1. `sky`: sun (halo and disc), rainbow, three drifting clouds (greyed by
   rain), rain veil and 70 streaks, boat, three gulls with their flap. Hidden
   below the wave. Then, unlit (the painter draws them over the night): 40
   stars with their twinkle, hidden near the wave as the painter does; the
   moon (halo, disc, crescent), its height following the tide.
2. `under`: five light shafts (adding; fading toward the walls rather than
   passing behind them), six caustic lines over all the sand including the den
   (adding), the far school of eleven (their bob too).
3. `creatures`, as now, plus the second height. Their light comes from the
   clock.
4. `motes`: bloom's wash and 22 lights (adding; `bloom` is a new `value`, 0 or
   1, which the app eases: a fade for free), 30 drifting specks, 10 bubbles
   with their wobble; unlit: the 30 glowing specks at night. All follow the
   eased surface where the painter's formulas use `sy`. Hidden behind the
   walls (`frontAt`).
5. `surface`: the two surface lines along the wave, foam, sparkles (scaled by
   the eased level), rain rings; unlit: the moon's path.
6. `weeds`: the ten corner weeds as strips following the painter's two curves,
   swaying, drawn over the creatures, lit.

Order between passes follows the painter where it can be seen. Everything is
drawn at 30 fps from the clock alone: no buffer holds history.

The flash rule (look.md): nothing may swing between light and dark more than
three times a second over a patch. The painter's rates are below that
(twinkle 2 and 3 rad/s); rain streaks are thin and sparse. Keep them so.

## 4. Sharpness is the budget

After each step, `claude plugin validate .` must say "runs on any GPU" for all
three cover files, and the sharpness of each is reported next to 0.4.8's
(0.97/1.95, 0.76/1.49, 0.57/1.11). The owner finds the picture soft already:
a step that costs more than a few hundredths needs a cheaper way (a smaller
cover, fewer loop turns, culling by `hide`), not acceptance. The creatures'
cover tiers stay.

## 5. Looking at it: the shader on the CPU

`tools/shader_cpu/` runs the shader file itself on the CPU (a mock of
'claude-code/shader' plus a rewrite of arithmetic into vector calls), over a
picture rasterised by headless Chromium, and writes PNGs: the frame at given
times, next to the painter's own picture of the same moment (the plain, lit
picture at `tm0 + t`, tide and light as they then are). That pair is the
check for every element: same place, same colour, at several times, low and
high tide, day, dusk, night, rain, bloom, tide pool and reef, 1.2:1, 1.6:1 and
2.4:1 windows.

## 6. Tests and rules that stand

- Every number or table the shader repeats is held to stage.js or to the
  painter's source by test/session.test.js, as now; new ones follow suit.
- The shader never reads `res`.
- `npm run shaders` after every change to stage_shader.ts.
- Layering, text.js for all text in English and Chinese, Google style, CRLF
  files kept CRLF, hooks/make-colors.* untouched.
- The web game and the pane's picture do not change: the painter gains
  options, it loses nothing.

## 7. Decisions after review (these override anything above that differs)

Measured with `claude plugin validate` (throwaway plugins): the validator
lowers sharpness until the frame costs about 10 ms; below 0.50 on a weak GPU
the verdict turns to "needs a fast GPU", and cover 2 sits at 0.57. Per-pixel
arithmetic in a shapes paint is charged cover times its worst case whatever
its branches; in the picture pass a test on position does save. A sample of a
small buffer is nearly free; buffers and vertices cost next to nothing.

Cost rules:

- The whole-pool light is a small buffer (`light`, about 40 by 50, float 16,
  linear, in picture units, written each frame from the clock): add.rgb and
  keep. The pool pass reads it once a pixel; sprites read it in `place` and
  carry their lit, premultiplied colour in `a`. The bloom's wash folds into
  it (add + wash * keep, below the surface). Put the dusk stops on texel rows.
- Light shafts are a small buffer too (`glow`, about 100 by 63), read once in
  the pool pass, which cuts them at the wave and at the walls.
- The rain veil and the water band are in the pool pass, behind tests on y.
  Sun, bow and clouds are mixed with the veil's colour beforehand
  (source-over commutes that way).
- The den's sand stays in the pool pass. Never move it to a shapes pass.
- Mixed passes are instanced quads (count 4, strip), told apart by instance
  index; no 'points', no 'lines' (their sizes are in target pixels or
  unstated). Only the weeds were to have their own vertex count; as built
  they too are quads of 4, six to a weed (section 8).
- Never `clear: true` on a pass onto the picture.
- Light added (the painter's 'lighter') was to go in passes with
  `blend: 'add'`. As built (step 2) no pass adds: svg_context.js writes
  'lighter' as `mix-blend-mode:screen`, so the app shows a screen, and each
  added light is laid as an 'over' paint that does the same (`shineOf`).
  The passes and tables must stay within 24, so merge the rnd tables into
  one or two (a table holds 256 rows of 4).
- A shapes pass that reads the picture costs about 0.27 ms however small
  its shapes (measured, step 2): what a small shape needs of the picture
  (the far school behind the moss) is read in `told`, which reads the
  picture anyway, at each shape's corners.
- The painter's `rnd` cannot be computed in 32-bit floats: every rnd-placed
  thing reads a table row held to the painter by a test, rounded (whole
  units or 3 decimals: 13 bits a number; the file has 16384 bits, 6148 used).
  Rain streaks and rain rings use the shader's own whole-number hash instead
  (the rings' seed is unbounded): spread the streaks' columns evenly with a
  jitter so that no two paths lie within 4 units (the flash rule), and leave
  rain out of the emulator's comparison.
- Expect about 0.90 / 0.73 / 0.56 (weak) against 0.97 / 0.76 / 0.57. Report it
  after each step; a step that costs visibly more needs a cheaper way.

The walls: 13 points a side, evenly spaced from y = 55 to 500 (art.js
buildScene's fore layer), so the edge at any y is two table rows and a mix.
That edge is the mask for everything the painter hides behind the walls:
sun's halo, clouds, veil, streaks, boat, gulls, shafts, caustics, school,
bloom, specks, bubbles, surface lines, rings, foam, sparkles, the band's
water. In the band the pool pass draws the wall's edge itself near the edge
(gradient #2c3840 to #5c6c75 over 66.56 units, outline #222d34 2.3 wide), so
no blurred sky shows beside it; the shader owns the water a few units past
the picture's clip line for the same reason. The creatures keep `frontAt`
(the den's copies), so they still pass behind overhanging moss. Not masked,
because the painter draws them last: stars, moon, moon path, glowing specks,
weeds.

The band: BAND_TOP 84; BAND_FOOT 156 in the tide pool, 130 on the reef (its
surface stands at 120, and a polyp grows on the wall at 152). On the reef the
band's water is the gradient under the reef's tint (art.js: source-atop,
rgba(90,255,225,0.28) at the top to rgba(70,225,215,0.16) at y = 375); take
the mix from the painter's own raster in the emulator.

Order, as the painter has it: pool (scene, veil, band, shafts, den, light);
sky things (sun, bow, clouds, streaks, boat, gulls); school; surface lines
and rain rings (under the otters); caustics; creatures; bloom lights, specks,
bubbles; foam and sparkles; weeds; then unlit and over all: stars, moon (at
(240, 50): its height does not in fact change with the tide at this size; its
halo is not hidden by the water), moon path, glowing specks.

Cut at the moving wave, as the painter's clip does: shafts, bloom's wash and
lights, bubbles, and every creature that does not float (a test in their
paint). Not cut: specks, glowing specks, moon path, moon, stars (their own
rule: above the wave by 6).

While the dots do not read (the warm-up's plain picture; a window too narrow)
every pass draws nothing and the pool pass shows the scene as it is. `warm`
gates the signal dot alone, as now. `told`, `kinds`, `light` and `glow` are
written every frame (the app may clear buffers when values change).

The second height: only goby, octopus, seal, eel, otter, awake swimming
residents and the wants bubble over these differ with the tide (at most about
40 in a full pool). Take both lifts in one paint, the tide forced to 0 and to
1 through a painter option (which also lets the emulator's reference picture
be painted at an eased level), pair them in order, check kind and x agree
(else no stage picture), and carry the second height only for those that
differ: a flag, and their extra dots after the rest. The reef needs none.

Kept in the picture and known to be imperfect, as in 0.4.x: eggs, snail
trails, sleepers' z's and walkers' ready glows (hidden where they reach the
den). A swimming resident's ready glow is lifted with its host as a creature
of its own kind, like the wants bubble (no turning, never flipped, the
host's motion across, second height where the host has one). The wants
bubble's own nod takes its up-and-down channel, so it slips a few units
against a bobbing host.

Wants: the painter's choice becomes one exported function; game.ts keeps the
kind shown while it is still hungry unless another is hungrier by 0.05, hands
it to the stage picture as an option (absent, the painter's own rule), and a
change of wants alone waits 10 s, not 1.5 s. castKey gains it and
`pearls > 0`.

The clock, precisely: poolClock(now) = tideT + max(0, now - lastTick) / 1000.
The clock dot is (poolClock(now) + STAGE_AHEAD_MS / 1000) mod 360 (for a
picture with no cover; since 0.5.3 one under a cover says `STAGE_COVER_S`
on, section 9). The stage
keeps the unwrapped clock it was painted for and `played`, the sum of
clamp(now - last asked, 0, STAGE_AWAY_MS) over its calls; drift is
|poolClock(now) - clock0 - played / 1000|, zero while the game ticks, and
moves only on a real break (an absence, a restored save, a spring tide). Past
STAGE_DRIFT_S = 8 the picture is painted anew, drift alone no sooner than 60 s
after the last such. STAGE_LONGEST_MS = 60 min repaints regardless: 32-bit
`time` grows coarse after hours. One helper wraps the time handed to
backdropPicture, stagePicture and warmUp (never the pane's); the cache slots
stay in unwrapped milliseconds. `bloom` (st.bloom >= 1) comes back from
stageScene and is sent as a value in the warm-up too.

New invariant test, in place of the five-minute one: the same pool painted
isStaging at low and high tide, day and night, bloom or none, two times,
gives the same Svg apart from the clock and tm dots.

To be looked at in the app, since no emulator can: the first frame after a
restart at night; the pool after the window was hidden two minutes (does the
tide still agree with the toast?); rain, for the flash rule.

## 8. As built (0.5.0)

Everything in section 3 is drawn by the shader. Nothing that moves by the
clock is left in the picture.

The passes, in order, and what each says it may cover (in windows of the
widest crop, 2.4 to 1; a test works each one out from the painter's numbers
and fails if the shader says less, or over 0.006 more):

| Pass        | What it is                                                                                                         | Cover        |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ------------ |
| `told`      | buffer: the dots read once                                                                                         |              |
| `kinds`     | buffer: each kind's place in the atlas                                                                             |              |
| `light`     | buffer, 41 x 51: the hour's light, a bloom's wash                                                                  |              |
| `glow`      | buffer: the shafts of light                                                                                        |              |
| `pool`      | picture: the still pool lit, the band of water, the rain's veil, the walls, the sand over the den                  | whole window |
| `sky`       | sun's glow (16 parts) and sun, rainbow (6 bands of 20 parts), 9 puffs of cloud, 70 streaks, boat, gulls (18 parts) | 0.22         |
| `caustics`  | the light's lines on the sand                                                                                      | 0.09         |
| `underlay`  | far school, the surface's lines, the rain's rings                                                                  | 0.065        |
| `creatures` | every creature                                                                                                     | 0.5, 1 or 2  |
| `overlay`   | a bloom's lights, specks, bubbles, foam, sparkles                                                                  | 0.072        |
| `weeds`     | ten weeds, each a strip of 6 parts between the painter's two curves                                                | 0.054        |
| `afterDark` | 40 stars, the moon's glow, the moon and its dark, 7 bars of its path, 30 specks' glimmer and spark                 | 0.093        |

With nine tables that is 21 of the 24 passes a shader may have, and 14838 of
its 16384 bits.

Sharpness, as `claude plugin validate` reports it (weak GPU / fast GPU):

| File                        | 0.4.8       | 0.5.0       |
| --------------------------- | ----------- | ----------- |
| `stage_shader_cover_0_5.ts` | 0.97 / 1.95 | 0.92 / 1.87 |
| `stage_shader_cover_1.ts`   | 0.76 / 1.49 | 0.74 / 1.46 |
| `stage_shader.ts` (cover 2) | 0.57 / 1.11 | 0.56 / 1.10 |

All three run on any GPU. The fullest pool stands 0.06 over the 0.50 under
which a weak GPU would be shown the picture alone; a pass added now must
cover little.

What differs from the plan above:

- No pass has a `blend`. The painter's 'lighter' shows in the app as
  `mix-blend-mode: screen`, so each light (a bloom's wash and lights, the
  sparkles, the moon's path, the specks' glow) is laid as screen would lay
  it over what the shader knows is behind it there (the water in the hour's
  light), as a plain 'over' paint. Over a creature it is a little off.
- The rain's veil is in the pool's pass, not a shape. The sun, the rainbow
  and the clouds, which the painter draws under the veil, are mixed with
  its colour where they are drawn, which comes to the same.
- The sun's glow is sixteen parts round the sun, each cut along the wave by
  where its corners are put (a corner may not be asked, pixel by pixel,
  whether the wave hides it: over a shape that large the answer does not
  run straight between its corners). The rainbow's bands and the gulls'
  wings are short straight parts; the rainbow's ends, which lie under the
  wave at every tide, are not drawn.
- The weeds are quads like everything else, six along each weed, not one
  strip with its own count of corners.
- A gull's two wings are drawn apart. Each starts a little before its tip
  (the painter's line ends round; a square end 0.785 of half the line's
  thickness covers as much) and ends cut straight down through the gull's
  middle, so the two meet in a point as the painter's one line does, and
  neither lies on the other.
- A rock wall's edge is taken to run on over the wall's top as its first
  stretch does. A cloud's puff reaches over the top, and says how far from
  the wall it is only at its corners: with the edge stopped at the top the
  cloud was cut along a wrong line there (up to 2.2 units by the right
  wall).
- Rain is scattered by the shader's own numbers, not the painter's `rnd`:
  the streaks one to a column 12.6 units wide and moved within the middle 0.6
  of it, so no two fall within 4 units of one another. The stars keep the
  painter's places, in a table, written to three, two and one decimals
  (their height and size matter less).
- The moon stands at one place: the painter's `min(H * 0.1, sy - 26 * u)`
  is `H * 0.1` at every tide of either pool, and a test says so.
- The weeds, the sky's things and the creatures are lit at their corners,
  not at each pixel: 0.8 against 2.1 ms a window.
- The emulator's reference picture takes `--limit`, since the fullest
  reef's plain picture does not fit in the backdrop's own 100000.

What remains imperfect:

- Rain's streaks and rings land elsewhere than the painter's (by design).
- A light over a creature is screened over the water behind, not over the
  creature.
- The rainbow's edge is 20 straight parts a band: under half a unit from
  round. A gull's wing tips are square, not round.
- As in 0.4.x: eggs, snail trails, sleepers' z's and walkers' ready glows
  stay in the picture; a want's bubble slips a few units against a bobbing
  host.
- The emulator and the painter agree to between 2 and 6 of 255 a lane in a
  full pool (nearly all of it the creatures' soft insides and the plain
  picture's fading copies), under 1.1 in an empty one. No emulator shows
  what the app's GPU does with it.

To be looked at in the app, since no emulator can:

1. Rain (the pool's clock near 110 of 360): that the app does not stop the
   shader for flashing, and that the streaks read as rain.
2. Night: the first frame after a restart at night, and whether the stars,
   the moon, its path and the specks' glow sit as on the web page (the
   lights are the one place this shader's arithmetic stands in for the
   app's blending).
3. The pool after the window was hidden two minutes: does the tide still
   agree with the toast, and do the sun and the clouds stand where the
   classic backdrop has them?

After the last review:

- The end of a day (the pool's clock at 360, every six minutes) was the one
  moment the scene jumped: dawn's tint fell from a third to nothing, the
  sun came on whole and the shafts' lean flipped, all in one frame. Now the
  dawn's warmth falls to nothing by the day's end (its tent is 0.06 of a day
  wide before 0.96 and 0.04 after), the sun goes back, unseen, to where it
  rises while the night lifts (0.9 to `SUN_BACK` 0.97, the shafts' lean
  with it) and fades in there over the day's last 0.03. The painter does
  the same, by the same numbers, so its pictures change in the last tenth
  of a day and nowhere else.
- A kind shown fewer and nothing else (what a meal does) waits five minutes
  to be painted, counted from the first such change, so the meals of a
  while make one picture (`STAGE_FEWER_MS`, `isThinned`); any other change
  is painted as before and takes the meals with it. An egg's warmth is no
  longer in the stage's cast: its cracks wait for the next picture or for
  the egg to hatch. A pool with residents made a new picture about every
  two minutes by itself before.
- `Game.play` lets the pool's time pass up to the moment of what is done
  before saving it. With two sessions at the pool, each save was stamped
  later than its pool's clock stood, the other session counted on from the
  stamp, and the clock of the session played in fell behind by up to a
  second an action: past eight seconds the stage was painted anew for it.
- The classic backdrop and the phone's keep the wrapped time (so that the
  warm-up picture and the classic backdrop are one picture): their scenery
  skips once in 68 minutes, which the pane's does not.

## 9. The picture under a cover (0.5.1, changed in 0.5.2, 0.5.3 and the release after)

This overrides what sections 2, 7 and 8 say of a warm-up. There is none:
no plain picture first, no second picture, no `warm` value.

What was wrong: each time a session's backdrop showed again (the first
time, back after three seconds away, a larger shader file), the stage
handed a plain still picture for five seconds and then its own, which
started the shader over once more. The pool stood frozen five seconds,
hitched, and only then moved. The plain picture was there because until a
shader first draws the app shows the Svg under it alone, and the stage's
own picture alone is an empty, unlit pool with the den at its foot.

What was measured in the app, with a probe mod: an Svg under a Shader
animates itself. A group with a CSS animation
(`@keyframes gone{to{visibility:hidden}}`,
`animation:gone 0s linear 4s forwards`) and one with a SMIL
`<set attributeName="visibility" to="hidden" begin="4s" fill="freeze"/>`
both vanished after four seconds, and the shader saw the change: it
samples the picture as it then is. Headless Chromium does the same with
the stage's picture, inline and as an image (the first dot's place reads
118, 106, 92 until three seconds, then 37, 200, 113).

So in 0.5.1 the picture hid its own cover, by both means. In the real
desktop app, with the stage's picture of 90 to 130 KB, that was seen to go
wrong: the Claude process kept the CPU busy (a picture that animates
itself is drawn afresh for the shader all the time), the cover did not
go, and the pool stood frozen under it. As of 0.5.2 the picture holds
nothing that moves, no `<style>`, no `class`, no `<set>`, and the game
takes the cover off: once `STAGE_COVER_S` (three seconds in 0.5.2, 2.2
since 0.5.3) have gone by since a covered picture was painted, the stage
hands `uncovered` of it, a second source, letter for letter the picture
under the cover. A clock set back counts the time from where it then is,
and a cover once off stays off. Tests hold the moment, the letters, that
no covered source holds anything that moves, and the unchanged file and
bloom, at a first start, one come back to and one for a larger file.

What 0.5.2 had wrong, measured in the desktop app with a probe mod for
0.5.3:

- A new Svg source under a running Shader makes the shader start over:
  its `time` goes back to 0, though the file and its values are the same.
  The swap itself is quick. 0.5.2 said here that the shader does not start
  over and that its `time` runs on; it does not.
- After the backdrop is shown again (a session switched back to), the app
  takes a fixed time before a Shader first draws, between 1.5 and 2.0
  seconds, whatever the shader's size or the picture's weight. Until then
  the Svg shows alone. A probe's picture changed 1 s or 1.5 s after it
  came showed bare before the shader drew; one changed 2 s or 2.5 s after
  did not. (The stage's own cover of 2.2 s was watched in the app after
  0.5.3: see "What 0.5.3 had wrong" below.)
- A picture's own CSS or SMIL animation is not played in time under a
  Shader: nothing may be animated in the picture, as 0.5.2 has it.

So in 0.5.2 the creatures jumped back about two seconds of their motion as
the cover went, and the pool ran two seconds behind after: the dots said
the paint's moment and a second, the cover showed it and three, and the
shader, started over at the swap three seconds after the paint, counted on
from the dots' moment. 0.5.3 sets `STAGE_COVER_S` to 2.2, just past the
app's own time, so that the still pause after a session switch is as short
as the app allows, and paints a covered picture for the moment its cover
comes off (see "The moment the cover shows" below).

What 0.5.3 had wrong, seen in the desktop app with 0.5.3 itself:

- On one switch back to a session after a while away the cover of 2.2 s
  does what it is for: the still pool with its creatures, then the pool
  playing, and the den is not seen. `STAGE_COVER_S` stays 2.2.
- Switching quickly through several sessions showed the bare picture with
  the den at once. The stage took itself to have been away only after
  three seconds unasked (`STAGE_AWAY_MS`, 3000 since 0.4.0), and a session
  come back to sooner handed the picture it had, its cover off or its
  cover's time nearly over, to a shader the app was starting from nothing.

So in the release after 0.5.3 `STAGE_AWAY_MS` is 500. (One second was
tried first and reviewed: two sessions flipped between every 0.6 s, or a
stage hidden for 0.7 s, would still have handed a bare picture to a shader
starting from nothing.) While a backdrop is not shown its hook is not
asked, and while it shows it is asked ten times a second, so a gap of over
half a second, five asks missed, is taken for a session switched from and
back to: `stageScene` forgets the picture and the file that plays, and
the stage starts over under a cover that lasts `STAGE_COVER_S` from that
moment, its dots saying the moment it comes off. That holds also where the
cover it had was still on: what was left of the first cover's time is not
used, since the app takes its second and a half to two seconds from the
come-back. What it costs: a stage truly unasked for over half a second
while it shows all the while (the app held up, its engine busy) goes under
a cover again for 2.2 seconds though its shader plays. A pool that stands
still a moment is the lesser harm than the den; if the pool is seen to
stand still while one works, `STAGE_AWAY_MS` is the number to move.
`played` adds each gap up to `STAGE_AWAY_MS`, as before: a gap of half a
second or less is counted whole, as time the shader played, and past that
the picture and its count are forgotten, so the drift rule is unchanged.
Tests hold a gap of half a second to the millisecond (not away), a
millisecond more (away, a full cover), a stage asked every 450 ms for
minutes (one picture, nought adrift), a come-back while the first cover
shows, sessions gone through quickly, two sessions flipped between every
0.6 s (a full cover at every visit), and a stage shown a second, hidden
0.7 s and shown again (a full cover from the come-back).

0.6.2 mends what that cost in the app: a new picture is slow for the app to
take up (some seventy thousand characters to parse, a shader to start), the
next ask came over half a second later, the stage took itself for come
back to and handed another picture, and so without end: stills several
times a second where a shader should play (seen in the desktop app under
0.6.0 and 0.6.1). The half second now holds only once the asks have come
close together again since the last new picture (`STAGE_SETTLING_MS`,
three seconds, until then). A test plays an app that takes eight tenths of
a second over each new picture and expects two pictures, not hundreds.
It was not the cause. 0.6.3 kept an account of the asks in the store
(`watch`: src/infrastructure/claude/store_watch.ts), and in the desktop
app it read: 21 asks in every ten seconds, the gaps 510 to 570 ms, where
the hook moves its frame ten times a second and every number above took
the asks to come as often. Just over the half second, nearly every ask
was a stage come back to: two to six new pictures every ten seconds, most
under a cover, and no shader ever played. 0.6.4 counts a stage away after
two and a half of the gaps the app has been keeping (`STAGE_AWAY_GAPS`),
half a second at the least and three seconds at the most; at two asks a
second that is about 1.3 s, so a session switched from and back to within
that long is not told from one that showed all the while. The time a
shader is taken to have played is each gap up to that same limit, not up
to half a second, or a stage asked twice a second would drift by a
twentieth of every gap. A test asks at the measured gaps for ten minutes
and expects one picture. The account stays in the store for the next
time. Not yet seen in the app: that the stage now plays.

So a picture that starts a shader is the same picture from the start:

- It is the stage's own picture, letter for letter (`uncovered` gives it
  back; a test holds it), with one thing added: last in it a plain group,
  `pool-cover`, drawn over the whole 800 by 500.
- While the cover is there the picture looks as the plain picture does.
  Where the shader reads the first dot (`KNOWN`), the cover shows `COVERED`
  (118, 106, 92: a dull stone five units square on the sand, drawn over the
  pool's light so that it keeps its colour). Reading it, `told` says the
  picture is not read and why (`COVERED`, 5): the pool's pass returns the
  scene as it is, every pass of shapes hides, and no dot of misreading is
  drawn. A first dot that is neither colour is a misreading as before.
- When the cover is taken off, the shader reads the den and draws. It is
  the same file with the same values, but it starts over on the new
  source: its `time` is 0 at that moment.
- A picture painted later for a changed pool, a clock adrift or the hour
  gone by has no cover: a shader is drawing, and its last frame stays up
  until it draws the new picture. No picture follows a start sooner than
  `STAGE_FEWEST_MS`, five seconds, so none comes while the cover shows
  (it must stay longer than `STAGE_COVER_S`). A picture whose creatures
  cover more than the playing file declares starts another file, and is
  painted under a cover as a first one is.

What the cover is made of, and what it costs. It is painted after the
stage's own picture is written, in a context of its own (`sequel`: ids go
on, definitions are its own, in a `<defs>` inside the group), so that the
picture under it does not change by a letter.

- The sand over the den: the whole pool, which the stage's picture now
  keeps in one group (`pool-all`), copied within the den's box. It is
  exactly what lies under the den, an egg or a trail included.
- The water between the picture's straight cut and the wave: the still
  water layer (`pool-under`), copied within that band, at the level the
  shader has the tide at then (`tideLevelAt`, eased).
- Every creature: the painter itself is run once more (`view.stills`: it
  draws none of the still layers and none of its own marks on a creature,
  and hands every creature to `put`), and each is a `<use>` of its kind's
  drawing, the very definition the den's atlas is stamped from, placed as
  the plain picture places it. No black or white ground comes along, since
  the atlas is not what is copied. A want's bubble and a swimmer's ready
  glow are stamped as the stage stamps them. An egg, a sleeper's z's and a
  snail's trail show from the picture under the cover.
- The rock walls again (`pool-front`), over what passes behind them.
- The painter's own scenery, in the same run: the hour's light always
  (edges, dusk, night with its stars, moon and glow), and as room allows
  the weed, the surface, the sky, a bloom, the night's glowing specks
  (which the painter can leave out alone, `SPECKS`: sixty circles, about
  8,000 characters), the shafts and lines of light, the far school, the
  drifting specks and bubbles, dropped in that order from the last
  (`COVER_LEVELS`). The sky's things are cut off at the foot of the band,
  and the band's water lies over them below the wave.
- If the light (without the glowing specks), the sand, the water and the
  creatures still do not fit, the smallest creatures are left out, a part
  at a time: a level's `share` is how many of them it shows, the largest
  as they stand in the picture (scale times the reach of the kind's
  drawing), 85, 70, 55, 40, 25 and 10 in a hundred. A full pool with
  residents comes to this by night: the fullest tide pool with three
  (stage 117,644) shows 99 of its 140, with two (114,646) 143 of 167; the
  fullest reef shows all of its own with two or three. Only a cover with
  next to no room at all has none (the last level): with the stage's own
  picture at its 120,000 the cover has 11,072 characters left, which still
  holds some of them.

The stage's detail is never lowered for the cover: the stage's picture is
chosen first, by its own limit, and the cover takes what is left of
131,072. Measured (stage / cover / all, characters; day at low tide, then
the worst hour):

| Pool               | Day                        | Worst                                      |
| ------------------ | -------------------------- | ------------------------------------------ |
| owner's (12 kinds) | 73,364 / 15,775 / 89,139   | night in bloom: 73,364 / 27,065 / 100,429  |
| fullest tide pool  | 104,342 / 24,160 / 128,502 | rain: 104,342 / 26,718 / 131,060           |
| fullest reef       | 103,378 / 21,576 / 124,954 | night in bloom: 103,378 / 26,242 / 129,620 |

(Measured in 0.5.1. Since 0.5.2 a cover is 174 characters shorter, the
style and the timed change it no longer carries.)

By day and in rain everything fits, and at every hour in the owner's
pool. At dusk and by night the fullest tide pool leaves out the specks and
bubbles, the far school and the shafts and lines of light (the night's own
lights take about 8,000 characters), and in a bloom the bloom too; the
fullest reef leaves out the specks and bubbles by night, and the school
and the shafts as well in a bloom.

The moment the cover shows (0.5.3). A shader counts its `time` from 0 on
each new source, so a picture's dots say the moment its shader starts over
on it. For a picture under a cover that is the moment the cover is taken
off: its dots say the pool's clock and the painter's `STAGE_COVER_S` on
from `now`, and the cover shows that very moment (`lead` 0; the painter's
option still takes any lead). The pool stands still under the cover as it
will be when the cover goes, and goes on from there with no skip (gently,
since `WAKE_S`: `docs/decisions/stage.md`, section 16). A
picture with no cover, painted later under a shader that is drawing, says
a second on from `now` (`STAGE_AHEAD_MS`) as before. That second is an
allowance kept from 0.5.0, not a measured time: the swap was seen to be
quick, and how quick was not timed. If the shader starts over at once, a
later picture shows the pool up to a second ahead until the next start
under a cover, and the count of drift does not see it (it counts from the
paint); the number to lower is `STAGE_AHEAD_MS`, once the swap is timed in
the app. A clock set back while a cover shows lets the cover go later than
the moment its dots say, by no more than its own length. `played` counts
from the paint and
`clock` is the pool's at the paint, as they were: a shader that shows the
paint's clock and `STAGE_COVER_S` at the uncover and counts on from there
shows the paint's clock and the time played, so a pool that just plays on
is nought adrift, and the drift rule is unchanged.

What does not change: the cover tiers and the file choice, the away rule
(in 0.5.3; the release after shortens its time, as said above),
drift, the damping of wants and meals, the sixty minutes. The classic
backdrop, the pane and the web page are what they were: the painter's new
option is off unless given, and the stage's own picture differs from
0.5.0's only by the two groups that name what the cover copies (the
emulator's frames over it are the same to the byte).

Where the app plays no shader, the cover is taken off all the same and leaves the
den showing, as the stage's picture always did there; `/tidepool backdrop
classic` is for that, and its text now says "a few seconds after it
appears".

Not known, to be looked at in the app:

1. Answered in 0.5.2: with the stage's heavy picture the app did not play
   the cover's going, and the animation kept the CPU busy (the probe's
   picture was small). The picture no longer animates itself; the game
   takes the cover off, as said above.
2. Answered in 0.5.3: a shader takes between 1.5 and 2 seconds to draw
   first on a session switch, the same whatever its size or the picture's
   weight. `STAGE_COVER_S` is 2.2, just past it; were the app to take
   longer the den would show until it draws, and that is the one number to
   raise (`STAGE_FEWEST_MS` must stay longer). Watched in the app after
   0.5.3: on one switch back to a session, 2.2 is enough.
3. How long after a new source is handed under a running shader the shader
   starts over on it (quick, not timed): `STAGE_AHEAD_MS` allows a second.
4. Sessions gone through quickly, with the stage away after half a second
   unasked and no longer three: not yet watched in the app. Three things
   are known not to be mended, or not to be known:
   - A session switched from and back to within half a second is not told
     from one that showed all the while. With a tenth of a second between
     asks, a session hidden for under about 0.4 s still hands its picture
     bare, and shows the den if the app starts its shader from nothing
     there. Seen in the app, that is this limit and not the cover failing.
   - A stage that shows all the while and is not asked for over half a
     second (the app held up, its engine busy) starts over under its
     cover, and the pool stands still for 2.2 s. If stills are seen while
     one works, `STAGE_AWAY_MS` is the number to raise.
   - How often the app asks a stage whose window is hidden or minimised
     has not been measured. Such a window's timers are slowed to about
     one a second: asked so, every ask would be a start, a whole covered
     picture (90 to 130 KB) painted and handed as a new source once a
     second, its cover never coming off, where at 3000 the same asking
     cost nothing. The first thing to watch after the release: the
     window hidden or minimised for a minute, the CPU of the app's
     process, and whether the stage comes back under one cover.

Coming back to a machine that slept, the stage is asked for before time
passes for the pool again (ten times a second against once). A start
therefore lets the pool's time pass up to that moment itself, as a pass of
the clock does, before it paints: the picture says the clock the pool goes
on from, and nothing follows it.

The emulator: `tools/shader_cpu/pictures.js --cover 1` paints the stage's
picture under its cover and the plain picture of the cover's moment
(`<pool>_plain_cover.svg`); `render.js` draws a picture at its first
instant, the cover on, and with `--uncovered` as it is once the cover has
gone.

## 10. The clock on real time (0.6.0; this overrides section 1's clock and all above that follows from it)

The pool keeps the player's own day and one sea's tide
(`docs/real-time-design.md`). `tideT`, the six-minute day and the
ninety-second tide are gone, and with them the clock dot of section 1, the
step the tide took and `TIDE_EASE`, which eased it.

- Two dots stand where the clock's one did, 24 bits each, and the header
  has ten (`HEADER_DOTS`). Dot 6 is the day: seconds since six in the
  morning by the player's clock, over 0 to 86400. Dot 9 is the sea: seconds
  since low water, counted from 1970 in UTC, over 0 to 44700 (12 hours 25
  minutes). The painter's time (`tm`) and the reef's dot are as they were.
- The shader adds its `time` to each. The light is worked out from the day
  by the hours `clock.js` holds, written in the shader as shares of a day
  and held to those hours by a test. The tide is a cosine of the sea,
  `0.5 - 0.5 * cos(TURN * phi)`, as the painter's is: there is no jump left
  to ease. The reef stays at `REEF_LEVEL`.
- The shower and its rainbow no longer belong to the day. They come with
  the rising tide (`RAIN`, `BOW` in `clock.js`: the rain between 0.2 and
  0.232 of a tide, 24 minutes, the bow after it), by daylight only: both
  are multiplied by `1 - night` once, in `told`, and handed on in row 2 for
  the veil, the sky and the rings.
- `SKY_COVER` is 0.25, not 0.22: the day and the tide turn each by itself,
  so a low sun's glow can stand at low water in the shower as the rainbow
  comes, which the short day never had together. The sharpness the
  validator tells is what it was.
- `poolClock(now)` in game.ts is the player's clock, `now / 1000` and the
  zone's seconds, unwrapped. Drift is counted as before, and is nothing
  unless the machine's clock is set or its zone changes (summer time, a
  journey): either paints one new picture. A spring tide, a restored save
  and another session's pool move no clock and paint for their creatures
  only. A picture still says a moment ahead (`STAGE_AHEAD_MS`, or
  `STAGE_COVER_S` under a cover), and its cover is lit and levelled for
  that moment.
- 32-bit floats: a picture is up for an hour at most, and after 3700 s the
  day is within 15 ms and the sea within 8 ms of the true ones. A test
  runs the shader's arithmetic in `Math.fround` to hold that; the emulator
  reckons in 64 bits and shows none of it.
- The emulator's pictures are asked for by moment: `pictures.js --hour 18.5
--tide 0.5`, or `--at <ISO> --zone <minutes>`. `--tideT` is gone.
- Of what section 8 leaves to be looked at in the app: the rain now comes
  24 minutes at a time, about once a day by daylight, and the night lasts
  from a quarter past seven to half past four, not two minutes. Whether
  the app stops the shader for the rain at that length, what an evening of
  stars costs, and how the night reads behind the chat are in section 10
  of the real-time design, not yet looked at.
- The end of a day, where section 8 mended a jump, is six in the morning
  now: night and dawn's warmth are both nothing there, as then.

## 11. The residents' meals (0.6.0; `docs/residents-eating-design.md` has the whole of it)

- The header is 19 dots, not 10: after the ten there are three for each of
  three residents (`MEALS_FROM`, `EATERS`, `MEAL_DOTS` in stage.js). The
  first says how many bites and how many seconds apart (12 bits each); the
  second when the first bite falls, in sixteenths of a second, counted
  from four seconds before the picture's moment (`MEAL_FINE`,
  `MEAL_BEFORE`), so that a bite just past is told too; the third which
  creature eats and which two it takes in turn (8 bits each, 255 for
  nobody). A resident with no meal to come has no bites. The two are the
  resident's regulars (meal.js's `regularsOf`), which no picture's moment
  has a part in, ordered by which of its meals the first bite told is, so
  that the shader's turn and turn about is the one every other picture
  keeps. A first bite further back than the four seconds is left out, and
  the beat begins at the next.
- The dots are read in the `kinds` buffer, which has a third row for them:
  a texel for each resident, saying who eats, which creature it takes and
  how many seconds it is from the bite now. Reading them there costs a
  hundredth of sharpness in the two covers' files (0.91 and 0.73 weak) and
  none in the first (0.56); the motion costs nothing.
- The creatures' pass moves the eater in its vertex part only: `footOf`
  works out where any creature's foot is at any time from `told`, as the
  pass does for its own, so the eater goes to where its prey then is. The
  side it comes from is the one its prey lay on at the bite. The prey's
  size is multiplied by how far it has grown back. Nothing was added to
  the creatures' paint. Once it has bitten it turns for home through the
  narrow (`widthOf`, as the creatures' own turns go) in `MEAL_TURN`
  seconds. One that keeps to the floor (it has no bob of its own: under
  `BOBS`) crosses on the floor and hops, up at its prey for the bite and
  down again `HOP` seconds after. The turn and the hop took 18 steps and
  31 bits, and no sharpness.
- The crumbs are `EATERS * CRUMBS` more instances in the overlay pass,
  drawn as bubbles; `OVER_COVER` is 0.089 for them, held honest by the
  test that holds the others. With all of this the three files stand at
  0.56, 0.91 and 0.73 weak, 8482 steps and 15255 bits.
- The numbers of a meal (`MEAL_LEAD` and the rest) are the presenter's
  (`meal.js`), written whole in the shader and held equal by a test, the
  crumbs' in the picture's units.
- game.ts hands every picture how far its moment is on from the pool's own
  (`ahead`), and no value: `values` is still `{bloom}`. The stage's
  picture is painted for what a resident eats (its diet, and whether it
  is making do with the other food) and how often, and not for a meal.
  Which kind of its food a bite takes is told for the first two bites
  only: a resident whose kinds change in some other turn than one and the
  other is shown taking those two all the same, until the next picture. The pool's rates are worked out once for each asking of the stage,
  which is ten times a second.
- The emulator: `pictures.js --pools eat,eatreef --forms … --diets …
--bites 5,9,-1` makes a pool with food to spare and residents whose
  first bites fall so many seconds after the picture's moment (less than
  nought: that long ago); `render.js --times` then plays the meal, and
  `--ahead` paints the painter's picture of each moment to set beside it.
  `--played 8.5` with `--time` moved on as far makes the picture that
  would be painted anew in the middle of those meals, to set beside the
  one still running.

## 12. How the app counts a still picture's length (probe, 2026-12-18)

The question: the owner saw the backdrop go wholly blank on a Mac after the
app had run a while (the app's GPU process had exited, and the app stopped
the backdrop shader for good). Was the picture under the shader dropped
for its length when it was shown alone? `look.md` says a still is written
out again (`<rect/>` as `<rect></rect>`, CSS `#f00` as `rgb(255, 0, 0)`)
and left out past 131,072 characters, while the stage holds its own
picture and cover to 131,072 counted as written.

The probe (app CLI 2.1.347, macOS): a throwaway mod showed six still
pictures, each the owner's own stage picture as plain `Svg` with no
shader, a coloured band along its top, chosen by a slash command. Two
were the pictures themselves (the stage's bare picture, and the picture
with its cover, as the app got it that hour); four were padded past it,
with untinted circles (only the tags grow when written out) or circles
with a `fill` colour (the colours grow too). Lengths in characters, as
written / with tags written out / with tags and every colour written out:

| Case                      | As written | Tags    | Tags and colours | Seen  |
| ------------------------- | ---------- | ------- | ---------------- | ----- |
| A, the bare picture       | 85,179     | 94,792  | 107,547          | shown |
| Q1, coloured circles      | 98,339     | 110,192 | 125,188          | shown |
| C, the picture with cover | 109,617    | 121,413 | 136,005          | shown |
| Q2, coloured circles      | 107,269    | 120,642 | 137,157          | shown |
| P1, untinted circles      | 109,499    | 125,192 | 137,947          | shown |
| P2, untinted circles      | 119,099    | 137,192 | 149,947          | blank |

What it shows: the limit falls on the tags written out (between 125,192
and 137,192, so 131,072 there), and a colour in an attribute is not
written out (Q2 and C are past 131,072 with their colours spelled out and
were drawn). The owner's picture with its cover is about 10,000
characters inside it, so its length was not why the owner's backdrop went
blank that hour. Written out, the stage's pictures are about 1.11 times
as long as written: a picture the stage holds to 131,072 as written (the
fullest tide pool in rain, section 9, 131,060) comes to about 145,000
and would be left out as a still.

Since 0.6.7 the stage counts its pictures so (`stillLengthOf`,
`docs/decisions/stage.md`).

Not covered: the probe showed the pictures as a backdrop's own still, not
as the picture left under a shader that has stopped; that the two are
counted alike is assumed, not seen.
