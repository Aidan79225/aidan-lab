# The stage: what its comments knew

The code of the stage carries no comments. This page holds what they knew
that the code cannot say: why a number is what it is, what was measured or
seen in the app, what was tried and left, and what one file promises
another that no type holds.

It covers `src/adapter/claude/stage.js`, `pool_picture.js`, `svg_motion.js`,
`stage_shader.ts` (and the two `stage_shader_cover_*.ts` written from it) and
`tools/stage_shaders.js`.

**How to find a thing:** search this page for the constant's or the
function's name as the code spells it (`COVERED_NEAR`, `shineOf`). Numbers
are quoted as the code has them.

What the older pages already say in full is not said again here:

- `docs/gpu-scenery-design.md`: how the whole pool came onto the GPU
  (sections 7 and 8: the cost rules, the walls, the band, the order, what
  remains imperfect), the picture under a cover and everything measured in
  the app about it (section 9), the two clocks (section 10), the meals'
  dots (section 11).
- `docs/residents-eating-design.md`: a meal on each surface.
- `docs/real-time-design.md`: the day, the tide, the 32-bit precision.
- `README.md`: what the player sees (the den, the three shader files, the
  signal dot, the classic backdrop).
- `docs/gpu-backdrop-design.md` is the plan of 0.4.x, in Chinese. Much of it
  was not built so (no cave of rock, no erasing, no `values` for the
  light); where it differs from this page, this page is what stands.

## 1. Units and words

- **The picture's units**: `PICTURE` is 800 by 500 (`WIDTH`, `HEIGHT` in the
  shader), x to the right, y **down**. Every table of places in the shader
  (`WALLS`, `RIPPLES`, `PEBBLES`, `SCALLOPS`) is for a picture of this size
  and no other: they are art.js's scenery "in this picture".
- **The screen** (`uv`): 0 to 1 across and **up**. `uvOf` and `pictureOf`
  turn one into the other. They repeat what the picture's root says,
  `preserveAspectRatio="xMidYMax slice"` (`POOL_FRAME`): the picture fills the window and
  keeps its foot in it. Change the root's frame in `pool_picture.js` and
  these two functions are wrong, with no test of the frame itself.
  `effectsPicture` uses the very same frame so that each mark lies where
  the pool's own picture has it.
- **`k`** in the shader, `max(size.x / WIDTH, size.y / HEIGHT)`: screen
  pixels to one unit of the picture.
- **`res`** is never read in the shader: in a buffer's pass it is the
  buffer's size, not the picture's. A test fails on the word.
- **The painter's clock** (`tm`, a picture's `time`): seconds, on any clock
  that keeps running. **The day**: seconds since six in the morning by the
  player's clock. **The sea**: seconds since low water. `momentOf` takes
  `at` in milliseconds and `zone` in minutes east of UTC.
- **Rates** of a creature's motion are radians a second; angles are radians,
  wrapped to one turn in JavaScript before they are written (`wrapped`), so
  the GPU never sees a large number.
- **`motionAt`** (and the shader's creatures' pass) gives a creature's foot;
  `across`, how wide it is drawn, -1 (facing back) to 1 (facing on);
  `long`, how much longer than tall it is drawn (a stretch, 1 for none);
  and `lean` about its foot, in radians. `level` is how high the water
  stands, 0 at low tide to 1 at high, and `t` seconds the pool has moved
  since the picture's moment: `movedAt` of the seconds gone by, which are
  the same but while the pool wakes (section 16).
- **A lane** is one of red, green and blue. **Premultiplied** means a
  colour already multiplied by its strength; every pass paints so.
- **The signal dot** alone is measured in points of the window: `SIGNAL_IN`
  24 from the left edge, `SIGNAL_SIZE` 9, halfway up.

## 2. Two files that may not share a line

A shader file may import nothing but the shader language. So every number
`stage.js` and `stage_shader.ts` both need is written twice, and
`test/session.test.js` reads the shader's text and holds each to the other,
to the painter's source (`pool_painter.js`, `art.js`), to `clock.js` and to
`meal.js`. The test finds a number by the text `const NAME = 1.5;` and a
table by `const NAME = table([...]);`. A constant written as a sum or a
quotient is not found, which is why the shares of a day below are written
out whole.

`stage.js` also does in JavaScript what the shader does on the GPU, for no
caller but the tests: `readStage`, `readCreature`, `readMeal`, `mealAt`,
`motionAt`, `widthOf`, `waveAt` and `tideLevelAt` exist so that a test can
hold the shader's arithmetic to the painter's. Nothing in the game calls
them; they are not dead code.

Numbers that have one name in `stage.js` and another in the shader:

| stage.js                                                                    | stage_shader.ts                                                                                                        |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `FRONT.onBlack.x` (104)                                                     | `FRONT_X`                                                                                                              |
| `FRONT.onBlack.y` (418)                                                     | `FRONT_BLACK_Y`                                                                                                        |
| `FRONT.onWhite.y` (457.5)                                                   | `FRONT_WHITE_Y`                                                                                                        |
| `ROWS` (worked out: 26)                                                     | `ROWS = 26`                                                                                                            |
| `DOTS_X` (worked out: 166)                                                  | `DOTS_X = 166`                                                                                                         |
| `BAND.top`, `.foot.tide`, `.foot.reef`, `.past`                             | `BAND_TOP`, `BAND_FOOT`, `BAND_FOOT_REEF`, `BAND_PAST`                                                                 |
| `RANGES.x`, `.y`, `.rise`, `.scale`, `.across`, `.lean`, `.rate`, `.upDown` | `X_LOW`/`X_HIGH`, `Y_LOW`/`Y_HIGH`, `RISE_HIGH`, `SCALE_HIGH`, `ACROSS_HIGH`, `LEAN_HIGH`, `RATE_HIGH`, `UP_DOWN_HIGH` |
| `RANGES.angle` (0 to 2 pi)                                                  | `TURN` (6.283185307179586)                                                                                             |
| `FLAGS.turns` and the rest                                                  | `TURNS`, `FLIPPED`, `LEANS`, `HOPS`, `STRETCHES`, `FLOATS`                                                             |
| `WAVE.across`, `.height`, `.rate`                                           | `WAVE_ACROSS_0`/`_1`, `WAVE_HEIGHT_0`/`_1`, `WAVE_RATE_0`/`_1`                                                         |
| `DAY`                                                                       | `DAY = 86400`                                                                                                          |
| `COVERED` (a colour)                                                        | `COVERED_R`, `COVERED_G`, `COVERED_B`                                                                                  |
| `waveAt` (the two swells one floats on)                                     | `swellAt`                                                                                                              |
| `movedAt`                                                                   | `moved` in `told` (`movedNow`), by `lagAt`                                                                             |
| `motionAt`                                                                  | the vertex part of `creatures`, and `footOf`                                                                           |

Three names mean different things in the two files, and a reader should not
be caught by them:

- `COVERED` is a colour in `stage.js` and, in the shader, the number 5: one
  of the reasons the dots are not read.
- `coverOf` in `stage.js` is the cover a shader is to declare for a pool's
  creatures; in the shader it is how much of one pixel a shape covers.
- `waveAt` in `stage.js` is the two swells about their middle; in the shader
  it is the water's surface, wave and all (the painter's `waveYOf`), and the
  swells are `swellAt`.

`shownAt` in the shader is how far a point lies within what the rock
walls leave to be seen. (`pool_picture.js` once had a `shownAt` of its
own, the moment a cover shows; it is `coverMomentMs` now.)

## 3. The den

The den lies along the picture's foot, where the prompt box mostly covers
it. From the left: the foreground's two small copies (on black over on
white), the grid of dots, the atlas on black, the atlas on white.

- `DEN_TOP` 416, down to the picture's foot. `GAP` 2 between its parts and
  round them. `ATLAS_HEIGHT` is what is left inside the gaps: 80.
- `NARROWEST_WINDOW` 1.2 (width to height): the den is laid out for it. A
  narrower window shows less of the picture's width, so the den lies within
  what this one shows: `ALWAYS_SHOWN` is x 100 to 700, `DEN_LEFT` 102,
  `DEN_RIGHT` 698. A window narrower still crops the den; the shader then
  draws no creature and shows its blue dot (`CROPPED`), because the drawings
  are not all there to read.
- `WIDEST_FULL_HEIGHT_WINDOW` 3.2 and `CANVAS` (stage.js): the backdrop's
  picture is fitted to the window's height, not its width, so that the
  water's surface, the sky and the sun show in a wide window (the owner's
  ask, 0.6.7: the app's panels mostly cover the window's sides, and a wide
  window filled by width lost the top of the pool). An Svg's
  `preserveAspectRatio` has no "always by height", so the view box is made
  wider than the picture, x -400 to 1200, 1600 by 500, and kept
  `xMidYMax slice`: any window up to 3.2 by 1 is then filled by its height,
  one narrower than the picture crops the sides as before, and only one
  wider than 3.2 by 1 loses the top. The picture itself stays 800 by 500;
  `BACKDROP_PICTURE` (and so `STAGE_PICTURE`) carries `canvas`, and
  `viewBoxOf` in `pool_picture.js` writes it. The pane's picture has no
  canvas and keeps `0 0 640 400`.
- The shader reads the same canvas: `CANVAS_LEFT` -400 and `CANVAS_WIDTH`
  1600, held equal to stage.js by the test's table of shader constants.
  `pixelsPerUnit` is the one place the window's pixels per picture unit is
  worked out; `uvOf` and `pictureOf` turn picture points to the window and
  back through it. Past the walls `outOfWalls` is below 0, so nothing the
  shader adds shows there but its light, sky and stars.
- What lies past the picture's sides is painted by `art.js`: the sky and the
  rock walls reach `BEYOND_WALLS` (0.6) picture widths out, the light
  (`paintLight`) as far, through `fillPictureAndBeyond`. A test holds that
  reach at least as far as the canvas. `WIDEST_WINDOW` 2.4, the cover's
  reckoning (section 11), was left as it was: with the canvas a wide window
  shows more of the picture, not less, so that reckoning only errs safe.
- `FRONT_SCALE` 0.075: the foreground (the rock walls) drawn 60 by 37.5,
  twice. Whatever of it reaches past the picture's edge is clipped
  (`paintFront`), or it would lie over the rest of the den.
- The picture is painted **without the pool's light**, so the den's black
  and white are black and white. That is the whole reason `throughOf` can
  tell how see-through a point is: what of the white shows through it, the
  three lanes averaged. A drawing's own colour is what it shows on black,
  already premultiplied (`ownAt`).
- The dots are painted last, over everything (`paintStageDots`), so each
  keeps the very colour it says.

### The atlas

- One drawing for each kind (`makeStamp`'s `key`): a creature content
  (`id`) or worried (`id-sad`), a resident awake (`r-form`) or asleep
  (`r-form-z`), a want's bubble (`w-eats`), a ready resident's glow (`g-id`).
  `WORRIED_BELOW` 0.6: below that mood a creature looks worried, so it is
  another drawing; the worried one is drawn at mood 0.3, a sleeping resident
  at 0.
- **`mealsOf` reads those keys**: a resident is a put whose key starts with
  `r-`, a creature one whose key is its id or its id and `-sad`, and one is
  told from another like it by its seed. Change how a key is spelled and the
  meals find nobody, with no error.
- `ATLAS_POSE_S` 3: the moment of the painter's clock every kind's one drawing
  shows.
- One that turns is drawn facing one way or the other in its drawing, never
  mid-turn; only a still picture may catch one narrow.
- An egg is not lifted (`lift.keptInPool`): its cracks are painted over it in
  the pool. It stays in the picture, and under the den it is hidden.
- A want's bubble and a glow are stamped at the picture's own unit
  (`unitOf`), so their outline comes as much thinner as they are drawn
  larger.
- `BOX_BY_KEY` remembers each drawing's reach by its key for the life of the
  module; `boxOf` measures shadow and all.
- `ATLAS_PAD` 2: clear room round each drawing in its cell.
- `ATLAS_SHARES` `{most: 2, least: 0.05, halvings: 20}`: each drawing is
  kept at one share of the largest it is drawn in the pool, the same share
  for all, so that every kind is drawn larger than it is kept by the same
  factor, and that the least it can be. `layDen` tries 2 first; if the den
  does not fit it halves the difference between 0.05 and 2 twenty times. A
  kind too large for the atlas at that share is kept smaller (`scaleOf`).
- `MOST_ATLAS_SCALE` 4: no drawing is kept larger than four times its own
  size; the screen shows no more of it.
- `scaleOf` takes `ROUNDING_ROOM` (1e-9) off the most a drawing can be: a hair under, so
  that rounding its cell up never takes it past the atlas.
- `PACKING_ORDERS`: longest first, tallest, widest, largest; the narrowest
  packing of the four is kept. Each drawing goes where its right edge comes
  nearest the strip's start, as it stands or turned a quarter round; where
  both are as near, as it stands; and the highest such place.
- **Turned** means a quarter round clockwise: what stood right of its foot
  lies below it in the atlas, and what stood above it, right of it. The
  painter (`paintDen`: `rotate(Math.PI / 2)`), `packInOrder` (`footX`,
  `footY`) and the shader (`inAtlas`) must all turn the same way.
- `layDen` gives null for more than `MOST_KINDS` (64) or `MOST_CREATURES`
  (240), or where the atlas does not fit at the least share. `paintPicture`
  then gives null, `poolPicture` tries the next of `DETAILS`, and if none
  can be carried it paints the pool as a plain still picture
  (`isStaging: false`): the stage is "drawn as it stands".

### Reading the den back in the shader

- `CLEAR_BELOW` 0.03 and `SOLID_FROM` 0.12: the den's black and white, as
  the app draws them at the pane's size, are never quite even, so a point
  this faint or fainter is taken for clear water, and one is fully there
  from 0.12.
- `FRONT_INSET` 1: the small copies are read a unit in from their edges.
  `FRONT_SOFT` 0.25, `FRONT_HARD` 0.75: their blurred edges are sharpened
  back between these.
- `EDGE_BLUR` 2: how many of the den's pixels a drawing's edge is blurred
  over; drawn larger, it is sharpened back to one pixel of the screen.
  `EDGE_FROM` 0.5, `EDGE_TO` 0.8: only an edge that rises from clear to all
  but solid is sharpened fully; a shadow's or a fin's soft edge is left.
  How fast the edge fades across the den's pixels says what it fades to:
  that is what the `dx`/`dy` arithmetic in the creatures' paint works out.

## 4. The dots

`DOT` 3: each dot is three units square, they touch, and each is read at its
middle. A dot says 24 bits; half a dot 12; a creature's first dot is split
8 and 16. `stage.js` and the shader name these numbers differently (the
shader's names are held by `test/session.test.js` and stay as they were):

| what                            | stage.js        | stage_shader.ts    |
| ------------------------------- | --------------- | ------------------ |
| 24 bits, 16777215               | `DOT_MOST`      | `WHOLE`            |
| 12 bits, 4095                   | `HALF_DOT_MOST` | `HALF_WHOLE`       |
| 16 bits, 65535 (a creature's x) | `LOW_16_MOST`   | `TWO_THIRDS_WHOLE` |
| 8 bits, 255 (a creature's rise) | `HIGH_8_MOST`   | `THIRD_WHOLE`      |
| 2 to the 18th, 262144           | `KIND_PLACE`    | the bare number    |
| 2 to the 12th, 4096             | `FLAGS_PLACE`   | the bare number    |

A creature's third dot is its kind times `KIND_PLACE`, plus its flags
times `FLAGS_PLACE`, plus its scale. The header's places are named in
`stage.js` (`MARK_DOT` 0, `CREATURE_COUNT_DOT` 1, `KIND_COUNT_DOT` 2,
then `DEN_LEFT_DOT` 3 to `SEA_DOT` 9, as the table below has them), and
`stageDots` writes each by its name as `readStage` reads it; `wrap` is the
positive remainder both `stageDots` and `game.ts`'s `pictureTime` use;
the shader still reads them by bare number (`wholeAt(6)`), and a test holds
that text.

- `KNOWN` (37, 200, 113) is the first dot and the last: the first tells the
  shader it reads the dots right, the last that the grid is whole.
  `isKnown` allows 3 of 255, the three lanes' distances summed.
- `COVERED` (118, 106, 92): what a picture under its cover shows where the
  first dot is. A dull stone on the sand, chosen far from `KNOWN` and from
  the four colours of the signal dot. `COVERED_MARGIN` 1: the mark is a unit
  wider all round than a dot (5 square), since it has no dot beside it to
  be told from and is read the surer for it. `COVERED_NEAR` 12, the three
  lanes summed, is looser than `KNOWN`'s 3 for the same reason, and because
  a picture taken for covered only shows as it is: a wrong yes does no
  harm. The mark is painted over the pool's light too, so that it keeps its
  colour at night.

The header, `HEADER_DOTS` 19. The shader reads these by bare number
(`wholeAt(6)`), so the order here is a promise between `stageDots`,
`readStage` and the shader:

| Dot      | Says                                                                            |
| -------- | ------------------------------------------------------------------------------- |
| 0        | `KNOWN`                                                                         |
| 1        | how many creatures                                                              |
| 2        | how many kinds of drawing                                                       |
| 3, 4     | the den's left and right edge, in sixteenths (`FINE` 16)                        |
| 5        | how far the atlas on white is from the one on black, sixteenths                 |
| 6        | the day, 0 to `DAY`, over 24 bits                                               |
| 7        | the painter's clock, 0 to `TM_SPAN` (4096), over 24 bits                        |
| 8        | high 12 bits: how long awake, 0 to `WAKE_S` (section 16); low: 1 for the reef   |
| 9        | the sea, 0 to `TIDE_S`, over 24 bits                                            |
| 10 to 18 | the meals: `EATERS` (3) residents, `MEAL_DOTS` (3) each, from `MEALS_FROM` (10) |

Each kind, `KIND_DOTS` 5: its foot in the atlas on black, x then y, in
sixteenths; how far it reaches left and right of its foot (12 bits each, in
sixteenths, so 255.9 units at most; nothing clamps a longer one); up and
down likewise; its scale in the atlas in millionths (`SCALE_FINE` 1e6), and
`TURNED` (8388608, 2 to the 23rd) added if it is turned: more than a scale
ever says, since `MOST_ATLAS_SCALE` is 4.

Each creature, `CREATURE_DOTS` 7, with the ranges of `RANGES`:

| Dot | High bits                                        | Low bits                                 |
| --- | ------------------------------------------------ | ---------------------------------------- |
| 0   | rise, 8 bits, 0 to 63.75 (a quarter unit a step) | x at low tide, 16 bits, -400 to 1200     |
| 1   | y at low tide, 24 bits, -400 to 900              |                                          |
| 2   | kind, 6 bits; flags, 6 bits                      | size, 12 bits, 0 to 8                    |
| 3   | first motion: how far, 12 bits                   | where in its swing, 12 bits, 0 to a turn |
| 4   | first motion: radians a second, 24 bits, 0 to 8  |                                          |
| 5   | second motion: how far, 12 bits                  | where in it, 12 bits                     |
| 6   | second motion: radians a second, 24 bits         |                                          |

- The first motion is a swing across (0 to 1000 units) or, with `leans`, a
  lean about its foot (0 to 0.5 radians). The second is a swing up and down
  (0 to 64 units), or the hops of one that scuttles, or, with `floats`, the
  surface wave: then "how far" holds where the second swell was (a whole
  turn) and there is no rate.
- Rise is how much higher the creature stands at high tide; the shader
  mixes by how high the water stands. The plan (gpu-scenery-design.md,
  section 7) was an extra dot for those that differ; as built every
  creature carries it in the 8 bits its first dot had to spare.
- A value outside its range is clamped to the range's end (`wholeOf`), with
  no word said.
- `STRETCH` 0.05 is the octopus's, the one that stretches as it bobs.
  `NARROWEST` 0.18: as the painter turns a creature round, it is never drawn
  narrower, and never flat.

The meals' dots are in gpu-scenery-design.md, section 11 (`MEAL_FINE` 16,
`MEAL_BEFORE` 4, `NOBODY` 255, `PREY` 2). Besides: bites and seconds apart
are held to 4095 each, and the seconds are rounded to whole ones.
`MEALS_AHEAD_S` 3700 is the longest a stage's picture stands, with room to
spare: the meals of that long are told in it (a picture is painted anew
after an hour, and a test holds the number over 3600). In the shader the
eater comes from the side its prey lay on at the bite; both swing on
meanwhile, and may pass each other on the way. Where the first bite lies further back than `MEAL_BEFORE` (4 s)
and is left out, `mealDots` also swaps the two prey: the bites take them in
turn, so the second bite's is first now. `mealAt`'s `lead` is how long
before a bite the resident sets off (`MEAL_LEAD`): the count of bites moves
on that much early.

## 5. The picture the stage is painted from

- It holds nothing that moves by the clock: `view.without = SCENERY`, and
  `view.waterline` cuts the still water straight at the band's foot. So it
  stays up until the cast changes (`castKey`).
- It is the pool at **low tide** (`lowLevel`: 0, on the reef `REEF_LEVEL`
  0.5, where the water stands at one height always). The same pool is
  painted once more at high tide for nothing but to hear where each
  creature then stands (`risesOf`). The tide moves a creature up and down
  and nothing else: if the two paintings do not pair in order, by key and
  by x to within `TIDE_PAIRING_ROOM` (1e-6 of a unit; the rise is let off by
  as much at either end of its range), or one moves further than
  63.75 units, there is no stage picture at all. On the reef nobody rises.
- No fading copies (`trail` is empty): the picture stays up while the GPU
  moves its creatures, so it is one moment with nothing behind anything.
- `mealsAs`: `'none'` for the stage (its shader plays the meals its dots
  tell), `'said'` for a picture that moves by itself (it is told of the
  meal and carries it in CSS), and unset for a still one, which shows the
  meal as it is at its moment.
- `shedShells: []`: a molt's shell is the web page's alone. A picture is not
  painted again to show it.
- `scene.level` and `scene.hab` are set by hand after `buildScene`: the
  painter rebuilds any scene that is not the pool's own, and this one is.
- Three groups are named for the cover to copy: `pool-front` (the rock
  walls, also copied small into the den), `pool-under` (the still water),
  `pool-all` (the whole pool, for the sand that lies under the den).
- `context.body()` must be called **before** `context.defs()`: writing the
  body is what settles which shapes are shared. `documentOf` does it in that
  order for `write`, `paintPicture` and `paintCover`. The other order gives a picture with missing
  definitions and no error.
- `options.staged`, if given, is written to: `staged.cover` is the cover
  the shader is to declare. `options.ahead` is how far the picture's moment
  is on from the pool's own, for a meal's pose.
- `DETAILS`: from the whole picture down to a sketch, seven steps of how
  much of the crowd is drawn (`density`, 1 for all the web page would draw)
  and how overgrown the scene is (`growth`). `poolPicture` gives the
  fullest within `limit` characters, or the barest where none is.
- Since 0.6.7 a picture's length is `stillLengthOf` it, both for `limit`
  and for the cover's: as long as the desktop app writes it out again when
  it shows it still, each self-closed tag spelled out (`<a/>` as
  `<a></a>`), about 1.11 times its length as written. A probe found that
  this is what the app holds to 131,072, and a colour in an attribute is
  not written longer (gpu-scenery-design.md, section 12). Counted as
  written, the fullest tide pool in rain came to 131,060 and would have
  been left out as a still. The cost: the cover has less room, so the
  fullest tide pool's cover holds about 116 of its 165 creatures by day
  and 92 by night; the reef's and a middling pool's still hold all.
- `poolPicture`'s other options: `wants` is the kind whose want is shown
  (null for none; the hungriest where not given). `tideLevel` and
  `without` are for a picture to set beside the stage's (the emulator's):
  how high the water stands (as the tide is, where not given), and which
  parts of the painter's `SCENERY` to leave out. `at` and `zone` are the
  moment the dots say, in milliseconds, and minutes east of UTC; the
  pool's own where not given (`momentOf`).
- Where the shader does not play at all, the picture shows as it is: under
  its cover, the pool with its creatures in it; after that, the pool with
  nobody in it and the den at its foot.
- A picture that moves by itself is drawn afresh at every frame it is shown
  in, all of it however little moves (README, the last point of the
  backdrop's list). That is why the stage's and the classic backdrop's
  pictures are still.

### The band the water's edge moves in

`BAND` `{top: 84, foot: {tide: 156, reef: 130}, past: 2.5}`. From above the
highest the wave stands at high tide to below the lowest it stands at low
tide. The picture shows sky down to the band's foot and the shader draws
the water in the band up to the wave. Why 156 and 130 is in
gpu-scenery-design.md, section 7 ("The band"). `past` is new here: the
shader draws the water 2.5 units past the foot too, so that the picture's
straight cut, blurred by the app, never shows.

### The cover

What it is, why the picture may hold nothing that moves, and what was
measured are in gpu-scenery-design.md, section 9, and `COVER_LEVELS` with
its shares is described there. `COVER_LEVELS` drops the scenery parts in
the order of what is least missed for the characters it takes ('motes',
'school', 'rays', `SPECKS`, 'bloom', 'sky', 'surface', 'weeds'); the light
always stays, and creatures go only once all the scenery is gone. In one line, why there is a cover at all:
until a shader first draws, the app shows the picture alone, and without
a cover the den would show. So a picture that starts the stage, and one
handed to another shader file, carries one. What the code relies on
besides:

- `uncovered` finds the last `<g id="pool-cover">` and ends the picture
  there with `</svg>`. That is letter for letter the picture painted
  without a cover only because `compose` puts the cover last in the body
  and `paintCover` keeps its own `<defs>` inside its group (`sequel`).
- The painter calls `view.stills` with `'sky'`, `'under'` and `'fore'` as it
  comes to each still layer; `paintCover` answers by those three names. At
  `'sky'` it clips the sky's things at the band's foot (in the stage's
  picture the water lies over them there; in the cover it lies under). At
  `'under'` it copies the still water between the wave and the cut, then
  the pool as it lies under the den. At `'fore'` it copies the rock walls
  again over all that passes behind them.
- `alongWave` steps `WAVE_STEP` 24 units: every other point of those the
  painter cuts the water along (`PAINTER_WAVE_STEP` 12: the painter steps 12,
  written there as a bare number, and a test holds that).
- An egg is not stamped in a cover (`R.stageOf(form) !== 0`): it is in the
  picture under the cover and shows from there.
- The cover is lit and its water levelled for the moment it shows
  (`coverMomentMs`, `tideLevelAt`), and a meal is posed as it is at that moment
  (`ahead` plus the cover's `lead`).
- `leastShownReach` paints a whole cover (`measuringLevel`) for nothing but to hear how large each
  creature is (`reaches`), once, and keeps the answer on `stage`.

## 6. The clocks in the shader

`DAY` 86400, `TIDE_S` 44700, `TM_SPAN` 4096 and what they are for are in
gpu-scenery-design.md, section 10. The tide's height is
`0.5 - 0.5 * cos(TURN * phi)`, as `clock.js` has it; `tideLevelAt` is the
same in JavaScript.

The light's numbers are hours of `clock.js`'s `LIGHT_HOURS`, as shares of a
day that begins at six in the morning, written whole because the test reads
them as text:

| Constant      | Value                | Hour                                          |
| ------------- | -------------------- | --------------------------------------------- |
| `NIGHT_FROM`  | 0.4895833333333333   | 17:45, the night begins to come on            |
| `NIGHT_FULL`  | 0.5520833333333334   | 19:15, it is whole                            |
| `NIGHT_UNTIL` | 0.9375               | 04:30, it begins to lift, until the day's end |
| `DUSK_AT`     | 0.5                  | 18:00, the dusk is deepest                    |
| `DUSK_REACH`  | 0.052083333333333336 | an hour and a quarter, before and after       |
| `DAWN_AT`     | 0.9791666666666666   | 05:30, the dawn is deepest                    |
| `DAWN_REACH`  | 0.041666666666666664 | an hour, before it only                       |
| `SUN_BACK`    | 0.96875              | 05:15, the sun is back where it rises         |
| `SUN_UNTIL`   | 0.5208333333333334   | 18:30, the sun has crossed the sky            |
| `SUN_FADES`   | 0.4791666666666667   | 17:30, the sun begins to fade                 |
| `SUN_GONE`    | 0.5208333333333334   | 18:30, it is gone                             |

The dawn is gone by the day's end (it falls from 05:30 to 06:00, not for a
whole hour after), and the sun goes back, unseen, while the night lifts and
is whole as the day ends: so that nothing jumps where one day ends and the
next begins. The story of that jump is in gpu-scenery-design.md, section 8
("After the last review").

`RAIN_FROM` 0.2, `RAIN_FULL` 0.206, `RAIN_EASING` 0.226, `RAIN_UNTIL` 0.232
are `clock.js`'s `RAIN`, shares of a tide from low water: the shower comes
on from the first to the second and stops from the third to the fourth.
`BOW_COMES` 0.23, `BOW_FULL` 0.236, `BOW_GOES` 0.256, `BOW_GONE` 0.262 are
`clock.js`'s `BOW` likewise. Both are "were it day": `told` multiplies them
by `1 - night` once.

`SURFACE_LOW` 0.3 and `SURFACE_TIDE` 0.12 are the painter's `surfaceYOf`,
shares of the picture's height: where the surface stands at low tide and
how much higher at high.

## 7. What the shader keeps in its buffers

No type names what a texel holds. This is the layout.

**`told`**, `MOST_CREATURES + 1` (241) by 5, read once a frame. Each column
but the last is one creature; the last (x = `MOST_CREATURES`) is the header.

| Row | A creature's column                       | The header's column                                                                                                                                           |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | x, y, size, kind                          | how many creatures; 1 if the dots read right; why not; the white atlas's offset                                                                               |
| 1   | first motion: how far, angle, rate; flags | the den's left edge, its right; how strong the rain's veil is now; 1 for the reef                                                                             |
| 2   | second motion: how far, angle, rate; rise | the seconds the pool has moved since the picture's moment (section 16); the painter's clock now, so moved; how hard it rains now; how bright the rainbow      |
| 3   | see below                                 | now: how high the water stands; dusk; night; where in its day (each 0 to 1)                                                                                   |
| 4   | nothing                                   | the shafts of light now: how far down their top is; 1 over their height; how far the foot leans from the top; how far down the surface stands, its wave apart |

Row 3's first `SCHOOL * 4` (44) texels, which no creature needs, hold how
much of each corner of each fish of the far school the foreground leaves to
be seen, four to a fish. They are read there because `told` reads the
picture anyway, and a pass of shapes that reads the picture costs as much
however small its shapes (0.27 ms, gpu-scenery-design.md, section 7).

"Why not" is 0, or `FIRST_WRONG` 1 (red dot), `COUNTS_WRONG` 2 (orange),
`LAST_WRONG` 3 (purple), `CROPPED` 4 (blue), `COVERED` 5 (no dot: the cover
lies over the picture and nothing is amiss). Every pass of shapes hides
while the dots do not read, and the pool's pass shows the picture as it
is; a test counts that every `shapes(` has the check.

**`kinds`**, `MOST_KINDS` (64) by 3. Row 0: a kind's foot in the atlas on
black, x and y, how far it reaches left (less than 0) and right. Row 1: how
far up (less than 0) and down, its scale there, 1 if turned. Row 2, its
first `EATERS` texels: which creature eats (less than 0 for none), which it
takes, and how many seconds it is from the bite now (before it, less than
0), of the bites its dots tell the one it is at or last was.

**`light`**, `LIGHT_COLUMNS` 41 by `LIGHT_ROWS` 51, read smoothly. The first
and last texel lie on the picture's edges, `LIGHT_STEP_X` 20 and
`LIGHT_STEP_Y` 10 apart, which puts a row on each of the dusk's four stops
(the top, `DUSK_UPPER_AT` 0.3, `DUSK_LOWER_AT` 0.6, the foot). What it makes
of a colour `c` is `c * w + rgb`. A bloom's gold is in it, laid under the
light, **over the surface too**, where it has to be taken out again
(`plainLight`, and the pool's pass with `goldAbout`).

**`glow`**, `GLOW_COLUMNS` 128 by `GLOW_ROWS` 32 (the plan said about 100
by 63). Its points stand `GLOW_STEP` 8.5 apart from `GLOW_FROM` -140, and
run down from the shafts' top to their foot; each row is shifted with the
shafts' lean, so the shafts stand all but upright in it. x is how much of a
pixel the nearest of every other shaft covers (from the first), y the same
for those between them, which may lie over the others at their feet; z is
how strong a shaft's light is that far down. x and y are true only between
0 and 1; past that they run on, less than 0 farther out of a shaft and more
than 1 farther in. Where no shaft is near it says
`GLOW_FAR` 64, and a test holds that to more than four steps.

`bloom` is the one value the app sends: 1 while the pool is in bloom. No
picture of the stage's shows a bloom; the app eases the value, and the gold
and the lights are drawn as strong as it says, so they fade in and out.

## 8. Light and paint in the shader

- **`shineOf`.** What the painter adds as light (`'lighter'`) the app shows
  as a screen (`svg_context.js` writes `mix-blend-mode:screen`), so each
  such light is laid as an ordinary paint that does the same: each lane
  lightened by as much of the light as the lane lacks of full. A paint has
  one strength for all its lanes, and here that is the light's **green**;
  what that does wrongly to red and blue is made up for from `behind`,
  which is about what lies there (`behindAt`: the still water's colour, or
  the bare sand's). No pass has a `blend`, and a test says so.
- **`goldAt` and `goldAbout`.** `goldAt` is a bloom's gold as a paint.
  `goldAbout` is a straight run from the gold at the surface to the gold at
  the picture's foot, for the pool's pass, where `goldAt` at every pixel
  costs too much. What is behind the gold does not run straight (water,
  then sand), so its red and blue are a little off: 2 of 255 or so at most,
  which a test holds. `GOLD_TOP_*` and `GOLD_FOOT_*` are a full bloom's gold
  as `goldAt` gives it at the surface where that stands highest and at the
  picture's foot; change `WASH_*` and they must be worked out again.
- **`plainLight` and `goldenLight`.** The painter draws some things before
  a bloom's gold and some after. What it draws after (the sky's things, the
  surface's lines, the rings, the overlay, the weed) is lit by `plainLight`,
  the light with the gold taken out. What it draws before (the creatures,
  the far school) is lit by `goldenLight`, the gold in it under the surface
  only. The gold starts at the surface's own height, wave or none; the
  shafts reach the wave.
- **`lightAt`.** The dusk's four stops are mixed as an SVG gradient mixes
  them, colour and strength each by itself, and multiplied after.
- **`sunk`.** A colour on the sand as the water over it shows it: darker
  the deeper, toward `DEEP_*` (none from `DEEP_FROM` 360, `DEEP_MOST` 0.28
  at the foot), and on the reef whitened (`REEF_FROM` 410, `REEF_TOP` 0.3 to
  `REEF_FOOT` 0.16 and a little warmer).
- `PAD` 1: every shape reaches a unit past its edge so that the edge is
  smooth.
- The veil of rain lies over the sky but not over a rock wall, which starts
  at its top (`WALL_TOP` less the outline).
- **The walls' edge** (`outOfWalls`): between two rows of `WALLS` it runs
  straight from the one point to the next. Over the walls' top, where no
  wall stands, it runs on upward as its first stretch does: a shape that
  reaches over the top (a cloud's puff) says the distance at its corners,
  and that must be one straight line between them. The painter draws the
  walls, outline and all, over everything but the dark weed of the
  corners; `shownAt` is the distance less the outline's half width, and
  `coverOf(-shownAt)` how much of a pixel shows.
- `ovalOut(off, radiiLargerFirst)` wants the first radius no less than
  the second; nothing checks it but the name.
- A scallop is drawn in a frame of its own: its hinge at nought, its fan
  opening upward.
- The sun's glow: its colour runs from its inner ring to its rim; its
  strength is full within the inner ring and none at the rim. The moon's
  glow likewise.
- `waterAt` draws the rock wall in the band itself: the picture's own wall
  has the sky beside it there, which would show as a fringe on the water.
  `WALL_REACH` 40 is how far in the walls reach in the band, outline and
  all, and only there are they drawn; `WALL_WIDEST` 86 how far in they reach
  anywhere, and only there does the pool's pass ask whether a wall hides
  the light in the water.
- `overDen`: the sand the den is hidden under is the painter's, with its
  ripples, pebbles and shells (`markedAt`; the light's lines are not among
  them, they move by the clock and `caustics` draws them). At its top it is
  made to match the picture's row `MATCH_ROW_ABOVE_DEN` 1.5 above the den,
  the match fading over `MATCH_FADE` 4 units, so that no edge shows along the den's top. The
  picture is read for it only where the match is laid on, for the cost.
- The den's sand stays in the pool's pass; never move it to a pass of
  shapes (gpu-scenery-design.md, section 7).

## 9. The passes of shapes

Each is quads of four corners (`count: 4`, a strip), told apart by which
one of the pass it is. What each says it may cover (`CAUSTIC_COVER` 0.09,
`UNDER_COVER` 0.065, `OVER_COVER` 0.089, `SKY_COVER` 0.34, `WEED_COVER`
0.054, `DARK_COVER` 0.093) is in windows of the widest window, the shapes'
pads and all; a test works each out from the painter's numbers and fails if
the shader says less, or over 0.006 more. The sky's most is a low sun's
glow at low water, in the shower as its rainbow comes: the day and the tide
turn each by itself, so any hour may meet any water. `SKY_COVER` went from
0.25 to 0.34 in 0.6.7, with five clouds and five gulls in place of three
(section 10).

The corners hand the pixels two values, `a` and `b`. What they carry is not
written in any type:

| Pass        | `a`                                                    | `b`                                                                                                                                                |
| ----------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sky`       | the paint, in the pool's light                         | xy: where in the shape the pixel is; z: how far the shape reaches there; w: how far within what shows of the sky (over the wave, out of the walls) |
| `caustics`  | the paint, in the pool's light                         | x: how far across the line; w: how far within what the walls leave to be seen                                                                      |
| `underlay`  | the paint, in the pool's light                         | xy: where in the shape; z: which shape (a fish's length; 0 for the lines; for a ring, less than -1 by how far it has spread); w: within the walls  |
| `creatures` | xy: the point of the atlas on black; z: 1 if it floats | the pool's light at that corner, a bloom's gold in it                                                                                              |
| `overlay`   | the paint, in the pool's light at the shape's middle   | xy: where in it; z: its size, **less than 0 for a bubble**; w: within the walls, and for a light or a bubble under the wave                        |
| `weeds`     | the paint, in the pool's light                         | x: how far within its left edge; y: within its right                                                                                               |
| `afterDark` | the paint, not lit                                     | xy: where in the shape (for a bar of the moon's path, y alone); z: how far it reaches                                                              |

In `sky` and `afterDark` a shape covers a pixel as far as `b.z` is more than
the length of `b.xy`.

- **Asked of the wave, asked of the walls** (`isCut`, `isWalled` in `sky`).
  A shape's corners say one distance between them, the lesser of the two,
  and that runs straight across the shape only where one of the two is the
  lesser at every corner. So each question is asked only of a shape that
  can reach the thing asked about, and a test holds which shape is asked
  what, by the order the painter draws them in.
- **The sun's glow** is `SUN_PARTS` 16 parts round the sun, each a corner at
  the sun and two on the rim. The rim stands out by `1 / cos(PI / SUN_PARTS)`
  so that the round glow lies within the straight-sided parts. A corner is
  put on the wave where that is nearer (found in three steps along the
  part's side): the glow ends at the wave by its shape, not by a question
  in its paint. Where the wave cuts one side only, the fourth corner is
  where it cuts the rim between the two.
- **Under the veil.** The sun, the rainbow and the clouds, which the
  painter draws under the rain's veil, are mixed with the veil's colour
  where they are drawn (`veiled`), which comes to the same; the streaks,
  the boat and the gulls, drawn after it, are not (`veiled = 0`).
- **A cloud's puff** is wider than high: across, a pixel counts as that
  much nearer its middle.
- **A sail** is a mast, a slant from its top out to a corner, and a foot
  back to the mast; `b` carries how far within the mast and the slant a
  pixel is, as half their difference and half their sum.
- **A gull's wing**: `GULL_CAP` 0.785, a quarter of pi. The painter strokes
  both wings as one line, round at its ends and pointed where the wings
  meet, so here a wing starts that much of half its thickness before its
  tip (a square end that long covers as much as a round one) and ends cut
  straight down through the gull's middle.
- **The streaks of rain** alone fall where the shader's own scattering puts
  them (`scatterOf`), not where the painter's `rnd` does: `STREAK_SPAN` 1.1
  widths of the picture, evenly, each moved by up to `STREAK_MOVED` 0.6 of
  the space between two. No two may fall side by side, where they would
  flicker (the app's flash rule). The rings take `scatterOf` too: the
  painter scatters them by a seed that grows without end, which 32-bit
  floats cannot follow.
- **The far school** passes behind the moss that hangs over a wall's edge,
  as the creatures do: each corner is shown as much as the foreground
  leaves of it (`told`, row 3).
- **The overlay's order is knowingly a little wrong.** The painter draws a
  bloom's lights, the specks and the bubbles before the otters, and here
  they show over an otter; the foam and the sparkles it draws after, as
  here.
- **A weed's tip**: where its two edges meet, `across` is given 0.001 so
  that the strip runs straight across and nothing is divided by nought.
- **After dark** is what the painter draws last, over the pool's light and
  so not lit by it. The moon's path and the specks' glow are lights the
  painter adds, laid as `shineOf` has them over the water as the night shows
  it. A star shows only while it is `STAR_CLEAR` 6 units over the wave.
- **The creatures.** They are drawn in the order the painter put them
  down, which is their depth. What is all but clear is clear water
  (`CLEAR_BELOW`, `SOLID_FROM`); one that does not float is cut at the wave; all pass
  behind the foreground (`frontAt`). At a meal everything is done in the
  corners and nothing in the paint (gpu-scenery-design.md, section 11).
- `COVER` 2 in `stage_shader.ts`: the fullest pool, the reef, covers a
  little more than one window.

### The numbers of a meal in the shader

They are `meal.js`'s, written whole and held equal by a test; the crumbs'
are in the picture's units. In the file they stand in two groups whose
order does not follow their meaning, so here it is: `MEAL_LEAD` 1.8 s before
the bite the resident sets off; `MEAL_HOLD` 0.6 s it stays at its prey;
`MEAL_BACK` 1.4 s it takes home; `MEAL_TURN` 0.15 s its turn for home takes;
`REGROW_AT` 2.2 s after the bite another of the prey's kind comes out where
the eaten one was, and takes `REGROW` 0.8 s to; `CHOMP` 0.16 how much a bite
stretches it, `CHOMPS` 2 how many bites; `MOUTH` 20 how far short of its
prey its own place stops, for each unit of its size; `HOP` 0.45 s before the
bite one that keeps to the floor leaves it, and after it is down again;
`BOBS` 0.5 how little one bobs, in units, that counts as keeping to the
floor. A bite's crumbs: `CRUMBS` 5 of them, lasting `CRUMB_S` 1.6 s, from
`CRUMB_SIZE` 6.75 down to `CRUMB_LEAST` 0.625, going `CRUMB_OUT` 32.5 out and
`CRUMB_UP` 30 up, from `CRUMB_ABOVE` 7.5 over the prey's place, their ring
`CRUMB_FLAT` 0.6 as high as wide, the first `CRUMB_TURN` 0.5 radians round
it; the nearest goes `CRUMB_NEAR` 0.6 of the way and `CRUMB_APART` 0.37
spreads the rest between.

## 10. The painter's numbers, kept in the shader

Each is the painter's own (`pool_painter.js`, or `art.js` where said), held
to its source by a test. Sizes and distances are in the picture's units
unless a share is said; "apart" is how far one of a set is from the next in
its swing, in radians; a pace is crossings (or widths of the picture) a
second. The `_R`, `_G`, `_B` are a colour's lanes, 0 to 255, and `_ALPHA` how
strong it is. A name ending `_PARTS` is how many straight parts the shader
draws a curve in, and is the shader's own choice, not the painter's.

**What art.js's `rnd` places** cannot be worked out in 32-bit floats, so its
numbers are kept in tables. `SCATTERED` holds several things in one table,
for the count of tables a shader may have:

| Rows     | x, y                                                                                                             | z, w                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 0 to 29  | a drifting speck's two numbers (`SPECKS` 30)                                                                     | rows 0 to 21: a bloom's light's two (`BLOOM_LIGHTS` 22) |
| 30 to 40 | a fish of the far school: where in its crossing it starts, how deep it swims (`SCHOOL` 11, from `SCHOOL_ROW` 30) | z: how long the fish is                                 |
| 30 to 41 |                                                                                                                  | w: how far across a sparkle is (`SPARKLES` 12)          |
| 42 to 51 | a bubble's two numbers (`BUBBLES` 10, from `BUBBLE_ROW` 42)                                                      |                                                         |

`STARS`: how far across the picture, how far down the sky, how large, each 0
to 1 and no finer than written. `WALLS`: how far in from the picture's left
edge the left wall's edge stands, and from its right edge the right wall's,
at 13 heights `WALL_STEP` apart from `WALL_TOP` 55 down. `RIPPLES`: x, y and
width; each runs from x to x + width, bowed up by `RIPPLE_BOW`. `PEBBLES`: x,
y, half its width, which of `PEBBLE_COLORS`; `PEBBLE_FLAT` is high to wide.
`SCALLOPS`: x, y, how far turned, which of `SCALLOP_COLORS`;
`SCALLOP_HALF_ANGLE` half its fan, `RIB_TURN` how far apart its five ribs
turn. `BOW`: the rainbow's bands' colours, from the outermost in.

**The rest, by group**, where the name alone does not say it:

- Still water (`art.js`): `WATER_TOP` 75 to `WATER_MID` 266.25 are the two
  heights the colour runs between. The reef's tint over it: `TINT_TOP` and
  `TINT_FOOT` are strengths at the picture's top and at `TINT_UNTIL` 375.
- Walls: `WALL_NEAR_*` at the picture's edge to `WALL_FAR_*` at
  `WALL_FAR_AT` in from it; `WALL_EDGE_HALF` half the outline's width.
- Shafts: `SHAFT_FIRST` and `SHAFT_APART` are shares of the picture's
  width; `SHAFT_DRIFT` how far either way each drifts, at `SHAFT_RATE`,
  `SHAFT_TURN` apart; `SHAFT_WIDTH` at its top, every other one
  `SHAFT_WIDER` more; `SHAFT_ABOVE` the surface they start and `SHAFT_BELOW`
  the sand's top they end; `SHAFT_SPREAD` how much wider at the foot, as a
  share of the top, to either side; `SHAFT_LEAN` how far the foot leans
  when the sun stands at the picture's edge; `SUN_FROM` and `SUN_ACROSS`
  where across the sky the sun rises and how far it goes, shares of the
  width; `SHAFT_ALPHA` at low tide, `SHAFT_TIDE` more at high, `SHAFT_NIGHT`
  how much of it the night takes.
- Caustics (the light's lines on the sand): `CAUSTICS` 6 lines, each drawn
  from point to point `CAUSTIC_STEP` apart from `CAUSTIC_FROM`; the walls
  hide all before point `CAUSTIC_FIRST` and after `CAUSTIC_PARTS` more, so
  only those are drawn; `CAUSTIC_DOWN` under the sand's top the first lies;
  two swells, `_ACROSS_`, `_RATE_`, `_APART_`, `_HEIGHT_`; `CAUSTIC_HALF`
  half its thickness.
- The far school: `SCHOOL_PACE` crossings a second, `SCHOOL_SPAN` widths a
  crossing, `SCHOOL_LEAD` widths left of the picture it starts,
  `SCHOOL_BOB`, `SCHOOL_FLAT` body height to length; `TAIL_FROM`, `TAIL_TO`
  where behind its middle the tail starts and ends and `TAIL_HALF` how far
  up and down its end reaches, in lengths.
- The surface: `LINE_HALF`, `LINE_ALPHA`; a second line `UNDERLINE_DOWN`
  under it. Rings: `RING_RATE` times a second each spreads anew;
  `RING_WIDE`, `RING_HIGH` as it starts, `RING_WIDER`, `RING_HIGHER` its
  growth; `RING_DOWN` under the wave.
- A bloom: `WASH_TOP_*` at the surface to `WASH_FOOT_*` at the foot.
  `BLOOM_RISE` the fewest seconds a light takes to rise, `BLOOM_RISE_MORE`
  how many more the slowest; `BLOOM_FROM`, `BLOOM_ACROSS` shares of the
  width; `BLOOM_SWAY`; `BLOOM_TWINKLE` rate, `BLOOM_APART`; `HALO_*` and
  `HEART_*` its two rounds.
- Specks: `SPECK_PACE` widths a second, `SPECK_PACE_LEAST` the least of
  that; `SPECK_DOWN` under the surface the highest floats; `SPECK_BOB` a
  share of the water's depth; `SPECK_SIZE` and `SPECK_LARGER`.
- Bubbles: `BUBBLE_RISE`, `_RISE_MORE` seconds; `BUBBLE_UNDER` the surface
  it ends; `BUBBLE_ALPHA` within, `BUBBLE_EDGE_ALPHA` on its edge;
  `SHINE_AT` how far up and left of its middle its shine is and
  `SHINE_SIZE`, both in its sizes.
- Foam: `FOAMS` 73 places a patch may lie, `FOAM_STEP` apart from
  `FOAM_FROM`; its thickness is two swells, the second `FOAM_WEAKER`, and
  `FOAM_TIDE` more at high tide; it shows from `FOAM_LEAST`; `FOAM_SIZE`
  where it just shows, `FOAM_LARGER` for each more; it flutters down to
  `FOAM_SMALL` by `FOAM_FLUTTER`; `FOAM_LIFT` over the wave, in its sizes.
- Sparkles show from a tide of `SPARKLE_FROM` 0.05; `SPARKLE_SIZE` is at
  high tide.
- The sun: `SUN_DOWN` at its lowest and `SUN_CLIMB` higher at its highest,
  shares of the height; `SUN_SIZE` at its highest, `SUN_LARGER` at its
  lowest; `SUN_G` and `SUN_G_LESS`, `SUN_B` and `SUN_B_LESS`, `SUN_GLOW_B`
  and `SUN_GLOW_B_LESS` likewise; the glow fades from `SUN_GLOW_FROM` to
  `SUN_GLOW_TO` of its sizes, toward `SUN_GLOW_END_*`.
- The rainbow: `BOW_X` a share of the width; `BOW_DOWN` under the surface
  its middle is; `BOW_SIZE` the outermost band, each next a whole width
  (`2 * BOW_HALF`) within; `BOW_START` the angle off the level it is drawn
  from, below which the water hides it.
- What crosses the sky: `SKY_SPAN` widths a crossing, `SKY_LEAD` left of the
  picture. Since 0.6.7 (the canvas, section 3) they are 2.2 and 0.6: a
  crossing runs from x -480 to 1280, so the largest cloud is out of sight
  past the canvas's edges (-400 and 1200) when it wraps round; at 1.4 and
  0.2 it wrapped inside any window wider than about 2 by 1. `CLOUDS` and
  `GULLS` went from 3 to 5 so that about as many show at once over the
  longer crossing; `CLOUD_ROWS` and `GULL_ROWS` 3: the fourth and fifth fly
  at the first and second one's height and size, each at its own pace.
  Clouds: `CLOUD_PACE` and `CLOUD_FASTER` for each next,
  `CLOUD_APART`, `CLOUD_DOWN` and `CLOUD_LOWER` (shares of the height, by
  row), `CLOUD_SIZE` and `CLOUD_LARGER` (by row); three puffs, `PUFF_APART`, `PUFF_DOWN`,
  `PUFF_WIDE`, `PUFF_HIGH` in its sizes; `CLOUD_DARKER` in rain,
  `CLOUD_BLUER` than grey.
- Rain: `STREAK_RATE` falls a second the slowest, `STREAK_FASTER` more the
  fastest; `STREAK_BELOW` the surface a fall ends; `STREAK_DRIFT` left for
  each unit it falls; `STREAK_LEFT`, `STREAK_LONG` its reach from its top.
- The boat: `BOAT_START` where in its crossing it starts; `BOAT_DOWN` 76
  units down; it bobs one unit at `BOAT_BOB_RATE`; the rest is in
  `BOAT_SIZE`s: `HULL_HIGH`, `HULL_BOW`, `HULL_STERN`, `SAIL_FOOT`,
  `SAIL_CORNER_FOOT`, `SAIL_TOP`, `SAIL_OUT`, `JIB_MAST` behind the middle,
  `JIB_TOP`, `JIB_OUT`. The mainsail is white.
- Gulls: `GULL_TURN` how far apart they are in their soaring and their
  flapping; `GULL_BEND`, `GULL_ARCH` where a wing bends toward, in its
  sizes; `GULL_ALPHA` by day (the night takes it).
- Stars: `STAR_SKY` how far down the picture their sky reaches;
  `STAR_FAINT` how strong one is at its faintest.
- The moon stands at `MOON_X` 240, `MOON_Y` 50 at every tide. `DARK_*` is
  the dark round that makes a crescent of it. Its path: `PATH_BARS` 7 bars,
  `PATH_WIDE` and `PATH_NARROWER` for each next, each narrowing to
  `PATH_LEAST` of that; `PATH_DOWN` under the surface and `PATH_STEP`
  deeper for each next.
- The specks' glow after dark: `GLIMMER_*` the wide faint round, `SPARK_*`
  the small bright one.
- The corner weeds: `WEEDS` 5 a side; `WEED_FIRST` in from the edge and
  `WEED_APART`; `WEED_HIGH` and `WEED_LOWER`, shares of the height;
  `WEED_TURN` apart, the right side `WEED_SIDE_TURN` from the left;
  `WEED_LEAN` inward, a share of its height; `WEED_BELOW` the picture's foot
  it starts; `WEED_LEFT_BEND`, `WEED_LEFT_UP`, `WEED_RIGHT_BEND`,
  `WEED_RIGHT_UP` where its two edges bend toward, shares of its tip's sway
  and of its height.
- The pool's light: its edges darken toward `EDGE_*` from a ring `EDGE_NEAR`
  about (`EDGE_X`, `EDGE_Y`), a little below the middle, out to `EDGE_FAR`;
  `DUSK_TOP`, `DUSK_UPPER`, `DUSK_LOWER`, `DUSK_FOOT` are the dusk's four
  strengths at its deepest; `NIGHT_*` the blue all over.
- The sand (`art.js`): `SAND_TOP` 400 to the picture's foot, `SAND_TOP_*` to
  `SAND_FOOT_*`.

## 11. Which shader file plays

`COVERS` `[0.5, 1, 2]`: how many windows the creatures may cover between
them, as a shader declares it. The app charges a shader for what it
declares and draws the whole picture the sharper the less that is, so
there is a file for each, and a pool plays the one that declares least for
its creatures.

- `coverOf` (stage.js) adds up the creatures' boxes as drawn and sets them
  against the least of the picture any window shows. A window of the
  picture's own shape is the one the app charges by; a narrower one shows
  less of the picture's width and a much wider one less of its height, so
  the same creatures cover more of it. `COVER_SPARE` 1.1 leaves a tenth to
  spare.
- `WIDEST_WINDOW` 2.4: the widest the cover is reckoned for. A window wider
  than 21 by 9 shows less of the picture than this one, so its creatures
  may cover a little more than their shader declares. A test reads this
  number out of stage.js's text.
- `tools/stage_shaders.js` (`npm run shaders`) writes `stage_shader.ts` once
  more for each lesser cover. Each is a whole copy because a shader file
  may import nothing; only the line `const COVER = …;` differs, and nothing
  in a cover file says it is generated (the project has no comments). The
  only guards are the test that holds each file equal to `shaderOf` and the
  check's step "shader covers in step with stage_shader.ts"; never edit a
  cover file, edit `stage_shader.ts` and run `npm run shaders`. The tool keeps the source's line endings, and
  will not write if the source does not declare the last of `COVERS`. A
  test holds each written file to what the tool would write now.

## 12. A picture that moves by itself (svg_motion.js)

The pane's picture is painted once and then moves by CSS. Every picture
starts from the moment it was painted (each animation begins with a delay
less than nought, `--d`), so one painted later takes up where the last left
off.

The rules are named by one letter, and each mark says its own ends, pace
and start in custom properties. The letters are the only names there are:

| Class    | What moves so                                                                             | Properties                                              |
| -------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `s`      | a swing, there and back, slowing into each turn                                           | `--a`, `--b` its two ends; `--p` half its period; `--d` |
| `w`      | a sweep, one way, round again                                                             | `--a`, `--b`; `--p` its period; `--d`                   |
| `f`, `g` | a swing across by one that turns to face its way: `f` painted facing out, `g` facing back | as `s`, and `--q` the whole period                      |
| `l`      | a lean about a point                                                                      | `--a`, `--b` angles; `transform-origin` the point       |
| `o`      | what happens once: it goes its way, fades as it ends, stays gone                          | as `w`                                                  |
| `h`      | a resident's own mark, hidden while it is at a meal                                       | `--d`                                                   |
| `e`      | the copy of it that goes for the prey (a swimmer)                                         | `--a` where it was, `--b` its prey, `--c` home          |
| `j`      | the same for one that walks                                                               | and `--m` where it hops off, `--n` where it lands       |
| `k`      | within the copy: it faces its prey, bites, turns for home                                 | `--s` 1 or -1, the side its prey is on                  |
| `p`      | the prey: gone from the bite until another grows where it was                             | `--d`                                                   |
| `c`      | a crumb: goes its way from the bite and fades                                             | `--b` its way; `--p` how long                           |

- A test finds these by `class="e" style="...--d:` and the like, and the
  characters of a picture are counted against a limit; both are reasons the
  names are what they are.
- `SINE_EASING` `cubic-bezier(.37,0,.63,1)` eases like a sine wave. The
  copy's setting off, `DRAW_BACK_EASING` `cubic-bezier(.5,-.3,.9,.45)`,
  draws back a little first.
- `cssHundredths` writes a start to a hundredth of a second: two pictures
  of one pool, one taking over from the other, have to agree to the eye.
  `cssThousandths`
  writes a period to a thousandth: a pace a little out would be a long way
  out some minutes on. `--q` is rounded to a five-hundredth, which makes it
  twice `--p` exactly, so the turn keeps step with the swing.
- `wholeNoMinusZero` never writes "-0".
- `sinceNearEnd`: how long ago a swing that is here now set out from its
  near end; that is its delay.
- A creature's one drawing stands upright, so in a moving picture its lean
  is all in the motion (`creatureMotion`'s `leanFromUpright`, its `at` 0). A
  still picture writes the lean as it is now (`creaturePose`). Scenery is
  painted leaning as it is, so its fading copies turn by the difference
  (`trailOf`'s `isLeanAllInMotion`).
- Each motion has a group of its own (`makeStamp`'s `stamp`): the stamp
  itself is placed by a transform, which a turn or a lean about its foot
  would otherwise move. One that turns does so about the spot it was
  painted on.
- At a meal the resident's own mark hides and a copy of it, drawn facing
  on, goes for the prey. Each of the meal's rules starts `--d` from the
  paint, the show having begun `MEAL.lead` before the bite; `MEAL_AWAY_S` is
  the lead, the hold and the way back together.
- Under `prefers-reduced-motion` no rule animates and every mark rests
  where it was painted.

### The fading copies of a still picture

`TRAIL`: three copies of each moving thing where it was 0.075, 0.05 and
0.025 s before, at 0.18, 0.3 and 0.45 of its strength, farthest first. They
span the tenth of a second since the picture before: shown ten times a
second, a thing that jumped from place to place reads as one that moved, as
in a photograph. `LEAST_SEEN_SHIFT` 1: a copy less than a unit from the thing
would not show and is not drawn. `LEAN_REACH_PER_RADIAN` 30: about how far a lean
moves a thing's top, in units for each radian, to reckon that. `shiftAgo`
gives null for a sweep that was then coming round from its far end: the
thing was somewhere else entirely, and has no copy.

## 13. When a picture is painted again (pool_picture.js)

- `pictureKey` changes when the pane's still picture would. The light and
  the tide move all day, too slowly to see: `CLOCK_STEP_S` 600 paints for
  them once in ten minutes of the player's day, in which the water rises a
  twenty-fourth of its way at its fastest and the dusk comes on by a ninth.
  `RAIN_STEPS` 4: a shower comes on, and passes, in four steps. A visitor's
  id, whether caught, direction and where it came in are in the key: the
  place tells one passer from another like it.
- `castKey` is all the stage's picture is painted anew for, with the kind
  whose want is shown: a creature that comes, goes or looks different, or
  the oyster. Not the tide,
  the bloom or the night; not an egg's warmth (a new picture stops the
  stage for a moment, and an egg's cracks can wait); not a meal
  (gpu-scenery-design.md, sections 8 and 11).
- `lookOf` writes a resident as its uid and form, `z` asleep, `!` ready, an
  egg's warmth by quarters, then its meals: the first letter of its diet
  and of its portion, `m` if it makes do with the other food, and, for a
  picture that shows one meal, the last it ate in tenths of a second with
  `~` while that meal's last is still to be seen (`LAST_SEEN_AFTER_BITE_S`). So the pane is
  painted anew at the bite and again once it is over.
- `isThinned` answers whether all that came between two cast keys of one
  pool is that kinds are shown fewer, each still there and looking as it
  did: what a meal does. game.ts uses it to tell a meal from any other
  change. It reads `castKey`'s text: `castKey` writes its fields in the order of
  `CAST_KEY_FIELDS`, `CAST_KEY_CROWD_FIELD` is where the crowd stands in
  it, split by `|`, and each kind there is its number shown and
  `WORRIED_MARK` (`-`) if it is not content, written by `lookOf` and read
  by `isThinned`. The split by `|` and by `,` is still spelled in both
  places by hand.
- `WANTS_MARGIN` 0.05: how much hungrier another kind must be before its
  want is shown instead. Two kinds about as hungry would else take the
  bubble from each other at every meal.
- `EFFECT_SLOWNESS` 2: a passing mark lasts twice as long in a picture as on
  the web page. It is first seen a moment after it is made, and is not
  painted every frame.
- `NOTHING_PASSING` and `NOBODY_PASSING` are what a still or a calm picture
  hands the painter: no effect of the moment (a tap long past, `t: -9`; no
  wash, `washSeconds: -1`) and nobody passing through.
- `ICON88_SIDE` 88: the side of an icon in the units `icon88` draws in.

## 14. The stage's tests

The comments of `test/stage.test.ts` are about game.ts's stage (when a
picture is painted, covered, uncovered, taken for away) and are kept in
`tests-and-tools.md` and `game-and-hooks.md` beside this page. Of what
they say, this page needs only: a picture of the stage's holds nothing
that moves or is moved by a rule, covered or not, since the app was seen
to draw such a picture afresh all the time and not to uncover it
(gpu-scenery-design.md, section 9).

## 15. Comments that were out of date when they were removed

- `stage.js` and `stage_shader.ts` said the game takes the cover off "after
  a few seconds". It is `STAGE_COVER_S`, 2.2 s (game.ts).
- `poolPicture`'s list of options did not name `ahead`, which
  `paintPicture` and `paintCover` read.
- The shader's comment on a meal's numbers named them in another order
  than they are declared in (section 9 above has them by meaning).

## 16. The pool wakes (not yet released when this was written, 2026-12-12)

A session switched to shows its pool standing still under the cover for
`STAGE_COVER_S`, since the app takes 1.5 to 2 s to draw a shader at all and
nothing shortens that. Then the cover came off and every creature was at
full speed at the first frame, which read as a hitch. Now the pool moves off
gently from where it stood, so that the stillness reads as a pool about to
wake.

**The clock.** Of the seconds `w` since the pool woke, the pool has moved
`w - w * (1 - u)^2`, with `u = min(w / WAKE_S, 1)` (`movedAt` in stage.js,
`lagAt` and `moved` in the shader). Its speed is `4u - 3u^2`: nought at
first, the true speed at a third of the wake, four thirds of it at most (at
two thirds), and the true speed at the end. It never runs back, and at the
end it is the true clock to the last figure: nothing lags afterwards, and
drift, the next picture and the hour are what they were. It is at most
`4/27 * WAKE_S` behind, 0.67 s, a third of the way in.

**`WAKE_S` 4.5**, chosen from frames of 3, 4.5 and 6 s in the emulator,
since nobody has yet seen it in the app. At 3 the pool is at full speed after
one second and a third over it after two, and still starts with something of
a tug; at 6 it is a whole second at under two thirds of its speed, which
after 2.2 s of standing still reads as slow motion; at 4.5 it is at half
speed after 0.63 s and at full speed after 1.5. Before, the fastest swimmer
of a middling pool went 9.9 units in its first tenth of a second; now 0.4,
then 1.3, 2.1, 2.9, 3.6.

**What follows the waking clock: all that moves by the painter's clock.** The
creatures, their sway, bob, hops, turns and lean, the otters, and the scenery
as well: the wave, the bubbles, the weed, the school, the gulls, the light's
lines, the rain's streaks. A wake of the creatures alone was built and looked
at: the surface, the bubbles, the weed and the gulls were then at full speed
in the first frame over a pool that stood, which is the same hitch, only
smaller. One that floats rides the wave, so the two must keep one clock in
any case.

**What keeps the true clock:** the day, the tide, the light and how hard it
rains, which are the player's and too slow to be seen in 0.67 s; a bloom's
gold, which the app eases itself; and the moments of a resident's meals. A
bite falls when its dots say, as in every other picture of that pool, and how
far the resident has reached, the bite, the crumbs' spread and the prey
growing back all run by it. Only the places it goes between (its own and its
prey's, `footOf`) are where the waking clock has them now, so nothing tears:
it goes to where its prey is drawn. The side it comes from is still the one
its prey lies on at the bite by the true clock, as it is in the painter's
pictures, so that the cover and the shader never have it on two sides. In a
wake the two may have passed each other by then; it goes a little past its
prey and turns, as it may at any meal. A meal whose bite falls in the first
moments after a cover is under way as the cover comes off, and that resident
alone moves at once at its meal's speed.

**How the shader is told.** Dot 8 says how long the pool has been awake as
the picture's moment comes, 0 to `WAKE_S` over its high 12 bits (about a
thousandth of a second a step), beside the reef in its low ones. A picture
painted with a cover says nought, and so does the same picture uncovered,
being the same letters; every other says what it is given (`wokenFor`), and
is awake where it is given nothing. A dot and not a `values` entry, because
the app eases a value and keeps it to 10 bits, and a value is not tied to a
source: it could come a frame before or after the picture it speaks of. A
bare yes or no would do for the start, but not for what follows.

**A picture changed while the pool wakes.** No picture follows a start sooner
than `STAGE_FEWEST_MS` (5 s), and its moment is a second on. The cover comes
off at the first ask past `STAGE_COVER_S`, so how far into the wake that is
hangs on how often the app asks: 3.5 s at an ask every 500 ms (the cover off
at 2.5 s, the change at 5), 3.3 to 3.8 s as the asks fall at about two a
second, sooner where they are slower. Called awake there, the pool would jump
by 0.17 s of its motion (0.09 to 0.23), some seventeen units for the fastest.
So game.ts counts how long the pool has been awake (`awakeMs`, from the ask
that handed the bare picture, as that is when the shader starts over) and
tells the new picture how far into the wake its moment is. Its creatures are
painted where the true clock has them and start `lagAt` behind that, which is
as far as the picture before had them behind, and both go on as one: a test
holds the sum to a billionth of a second, another the creatures' places at
asks 100 to 570 ms apart. What is left is older than the wake and the same at
any first change after a cover: the cover shows the pool at `STAGE_COVER_S`
and the shader starts from there at the ask that takes it off, 0 to half a
second later, so the first picture runs that much behind the clock until the
next one, which does not. In the emulator, 3.8 s into a wake, the last frame
of the one and the first of the other differ in 0.5 of a hundred pixels, and
in 6.5 where the second is called awake. The second `STAGE_AHEAD_MS` allows
for is what it was before, at any change.

**Where nothing changes.** Under the cover the dots are not read and no clock
shows. At the first frame without it nothing has moved (`movedAt(0, 0)` is
0), so every creature stands where the cover had it. Where a shader does
not play (Reduce Motion, a phone) only the picture shows, and dot 8 is its
only new letter. `painted` in the header's row 2 was read by no pass; the
seconds moved stand there now, and `tmNow` reads the painter's clock ready
moved. The three files are at 8482 steps and 15255 bits (15257 for the half
cover's), 0.56, 0.91 and 0.73 weak, all as before.

**Not seen in the app:** how the wake looks there, over the shader's true
frame rate, and whether the shader starts over at the ask that hands the bare
picture or some frames later, which would lengthen the pause and nothing else.
