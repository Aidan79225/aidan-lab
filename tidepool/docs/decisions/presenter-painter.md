# The presenter's pictures: what the comments knew

The project bans comments: the code alone says what it does. This page holds
what the comments of the presenter's drawing files knew that the code cannot
say: why a number is what it is, what one file promises another with no type
to hold the promise, the order things must happen in, and what was never
looked at. It covers `src/presenter/pool_painter.js`, `art.js`,
`resident_art.js`, and the painter's side of `meal.js`.

**How to find something:** search this page for the constant's or the
function's name as the code spells it (`REGULARS_AT`, `placeOf`,
`view.stills`). Every number here is quoted as the code has it and named by
what holds it.

What other pages already tell in full is not told again here:

- the meal's seconds (`MEAL`, `TURN_HOME_S`, `HOP`), the regulars, why a walker
  hops, how each surface shows a meal, and what was and was not seen of it
  in the app: `docs/residents-eating-design.md`;
- `meal.js`'s small figures (`LAST_SEEN_AFTER_BITE_S`, `MOUTH`, `NARROWEST`,
  `CHOMP`, `CRUMB`, `SAME_MOMENT_S`, `BEAT_TOLERANCE_S`, `REGULARS`,
  `WALKER_HEIGHT_WEIGHT`, `CLEAR_MOUTHS`), `mealOf`'s `secondsAhead` and
  `toldWithin`, `nth`, and `regularsOf`'s narrowings:
  `docs/decisions/presenter-words.md`, section 8;
- the files that turn the pool into plain values for a screen (`nest.js`,
  `hud.js`, `next_step.js`, `time_away.js`, `translator.js`, `book.js`,
  `text.js`): `docs/decisions/presenter-words.md`, sections 2 to 7;
- the stage's picture under the shader, its covers, `view.stills` and
  `SPECKS` as the stage uses them: `docs/gpu-scenery-design.md`, sections 2
  and 9, and `docs/decisions/stage.md`;
- the hours of light and the sea's six hours up and six down:
  `docs/real-time-design.md`, sections 2 and 3;
- how many seconds things take in the rules, and why: `docs/pacing.md`.

Nothing on this page was measured in the desktop app. The painter's numbers
are choices; where a reason was written down it is given, and where a test
holds a number to the stage's shader the page says so.

## One painter, any surface

`paintPool(c, view, tm, r)` paints the pool at one moment through whatever
2D context it is handed: the web page's canvas, or the context in
`src/adapter/claude` that writes SVG. Everything it shows comes in as `view`;
nothing in the presenter reads a screen, a window or a clock. `tm` is the
painter's own clock in seconds, and `r` is the pool's rates as `sim.rates`
gives them.

**Only the canvas calls the SVG context answers may be used in a drawing.**
No type holds this. A drawing in `art.js` or `resident_art.js` that reaches
for a canvas call the pane's SVG context does not have paints on the web page
and breaks, or silently loses a shape, in the pane and on the stage. Before a
new call is used, look in the SVG context for it.

One call is allowed to fail. On the reef `buildScene` grows coral over the
rocks by setting `c.filter` to a `hue-rotate` through `tryFilter`, whose
`catch` gives up quietly: a context that cannot filter draws the coral in its
plain colours, and that is fine. The quiet `catch` is deliberate.

The style is one throughout, and the residents keep it: chunky shapes, a
darker outline of the same hue, a soft highlight, big eyes. The residents add
plate and rivets, and glowing seams where the armour joins (`SEAM_CYAN`, the cyan of
a working seam).

## Units, and what `put` is handed

- `unitOf(W, H)` is the unit a picture's details are sized by: 1 for a
  picture some 400 pixels on its shorter side, held between 0.6 and 1.7 so it
  is never very far from that. The stage's shader works with the same unit,
  and a test finds the words `Math.min(1.7, Math.min(W, H) / 400)` in
  `art.js`.
- `FLOOR` (0.8) is how far down the picture the sand begins. A test reads it
  from the text of `art.js` by the words `const FLOOR = `.
- `DRAW` is the creatures of the tide pool (`CREATURES`), the reef's own
  (`REEF_CREATURES`), the visitors (`VISITORS`) and the things to arrange the
  pool with (`ORNAMENTS`), in that order. `resident_art.js`'s `FORM` is its
  forms by stage: `SLACK_WATER`, `RIPPLE`, `SWELL`, `CREST`, `BREAKER`,
  `DEEPCROWN`.
- Every drawing in `DRAW` (and every form in `FORM`) is
  drawn in local units, facing right: one that stands has its feet at 0,0,
  one that swims is centred on 0,0. It is called as `(c, tm, r, mood)`.
- `put(c, id, x, y, scale, dir, tm, r, mood, shadow, stretch)` is how one
  creature gets onto a picture, and it is a contract: `view.put`,
  `view.putResident`, `view.putWants` and `view.putGlow` all take the same
  arguments in the same order, as far as each goes, with one more at the end
  (the motion, below), so that a surface which stamps copies of one drawing
  can stamp any of them. `wantsBubble` and `readyGlow` take what `put` takes
  for the same reason; `readyGlow` does not read its `id`, there being one
  such glow.
- `r` is the creature's seed: a number from 0 to 1 that tells it from the
  others of its kind, picks its colours and sets it apart in time. It is the
  same for the same creature in every picture, and the meals and the stage
  name a creature by its kind and this seed, so it must never come to depend
  on the moment.
- `mood` is 1 for fully fed. A hungry creature fades a little (`put` draws it
  at 0.72 + 0.28 times its mood) and its eyelids droop (`eye`); its mouth is
  a smile when fed and small and worried when not (`smile`).
- `stretch` above 1 pulls the body long and thin (a fish darting), below 1
  squashes it; the volume is kept either way.
- `STILL` names what does not breathe. An id whose second letter is `_`
  (`d_carpet`, `d_wreck`) is a thing the pool is arranged with, not a
  creature: it does not breathe, takes no heart and is sorted a little
  behind. Nothing but that underscore says so (`put` in `art.js`, and the
  floor's sorting and hearts in `paintPool`).
- The oyster is no species: it is the shell that holds the pearls, drawn
  through `put` like everything else.
- Visitors (`turtle`, `puffer`, `hermit`, `jelly`, `seahorse`) are no part of
  the food chain. They only pass through.
- The things to arrange the pool with (`d_…`, in `ORNAMENTS`; `isOrnament`
  tells one by its id) are stone, wood,
  coral and plants as aquarists use them, and a few ornaments; a plant tied
  to the wood is tied as aquarists do.

**Colours and icons.** Individuals of a kind come in a few colours. `pick`
gives the first of a kind's list three shares in the draw and each other
colour one (it draws from the list's length plus `USUAL_EXTRA_SHARES`, two,
and what falls past the end is the first), so the first is the usual one. `ICON` (0.3) is the
seed an icon passes so that it always shows the usual colour: `pick` answers
the first for exactly that seed. `ICON_AT` and `RESIDENT_ICON_AT` say where
each kind sits in an 88 by 88 picture of itself, as x, y and scale; a long
resident is drawn big enough to read, its blade or pike running off the right
edge on purpose. Icons are drawn at `tm` 0.5. `residentIcon88` is a resident's
own picture as `icon88` is a creature's.

## What `view` may hold

`paintPool` reads the pool (`st`, `session`), the picture's size (`W`, `H`),
the still layers (`scene`, from `buildScene`) and the passing effects. The
rest is optional, each for a surface that cannot simply paint every frame:

| field              | what it does                                                                                                                                                                                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `density`          | thins the crowd, for a picture that must stay small: each kind shows `SHOWN` times this, rounded up                                                                                                                                                                                             |
| `put`              | stands in for `art.js`'s own: a surface that can stamp copies of one drawing passes it                                                                                                                                                                                                          |
| `putResident`      | the same for a resident                                                                                                                                                                                                                                                                         |
| `putWants`         | stands in for `wantsBubble`, and is told how the bubble goes: across with its host, and its own nod                                                                                                                                                                                             |
| `putGlow`          | puts down the glow of a resident that is ready and about; told how it goes with its resident, across and up and down, and it never turns                                                                                                                                                        |
| `mark`             | hears how each piece of scenery is moving (below): a surface that animates by itself passes it                                                                                                                                                                                                  |
| `without`          | the parts of `SCENERY` to leave out, and `SPECKS` for those alone                                                                                                                                                                                                                               |
| `waterline`        | the height the still water layer is cut off at, straight across, in place of the moving wave                                                                                                                                                                                                    |
| `wants`            | the kind whose want is shown, or null for none, in place of the hungriest (`wantsOf`)                                                                                                                                                                                                           |
| `stills`           | makes a picture to lay over another that already holds all that stays still: the painter draws only its `SCENERY` and, through `put`, the creatures. In place of each still layer it calls `stills` with the layer's name: `'sky'`, `'under'` (before the water is cut at the wave) or `'fore'` |
| `front`            | called with `true` just before the foreground layer and `false` after it: nothing alive stands in front of the foreground, and a surface may want to know it apart. A test finds `view.front(false)` in the painter's text                                                                      |
| `mealsAs`, `ahead` | how the surface shows a meal, and how many seconds on from the pool's own moment the picture is (see the meals, below)                                                                                                                                                                          |
| `scout`            | set only by `scoutWherePaintedCreaturesStand`: the painter paints nobody and only says where everyone is                                                                                                                                                                                        |
| `shedShells`       | the molts of the last moments, for the shells on the sand                                                                                                                                                                                                                                       |
| `tideLevel`        | how high the water stands, 0 at low water to 1 at high                                                                                                                                                                                                                                          |

With `stills` the painter also leaves out its own marks on a creature, since
they cannot be stamped and do not stay still: a snail's trail, an egg's glow
and cracks, a walker's glow, a sleeper's z's.

**The painter writes on what it is handed.** No return value carries these;
whoever calls must expect them:

- `view.reveal` and `view.nextHeart` are kept on the view between frames.
- `view.things` is emptied and filled with every creature and ornament that
  can be picked up: where it is, and where its own path has it (`bx`, `by`).
- `view.resSpots` is where each resident is, by its uid, for a hand to find
  it: its middle, a reach of `HAND_REACH` (16) times its scale, and its foot.
- `view.seen` and `view.born` remember how many of each kind were last shown,
  so a newly bought creature pops in.
- `view.hearts` gains a heart now and then (below).
- The visitor gets `px`, `py`, `rise` and `paintedAt`, and each drifting
  bubble `px` and `py`: where it was last painted, for a tap to find it.
  `visitorSpot` reads them back and is careful: a visitor painted by an older
  version, or in no picture at all, says less, so without `px` and `py` it
  answers the middle of the picture's height, and without `rise` and
  `paintedAt` it adds no rising. `rise` is how far a jellyfish climbs over
  its whole passing, from when it was painted; the others do not rise.
- `greetingHeart(spot, u)` is the heart that answers a visitor greeted at
  `spot`, sized by the picture's unit.

## How a thing is moving, said to a surface that moves it

A surface that cannot be painted again every frame (the pane's SVG, the
stage) has to carry each motion on by itself, so the painter says how each
thing is moving as well as where it is now. `put` is handed that as its last
argument for a creature; `view.mark` is told the same of the scenery painted
between that call and the next call with `null`. **Every `mark(motion)` must
be closed by `mark(null)`**, or the motion spills onto whatever is painted
next; `marked(mark, motion, draw)` makes the pair around one drawing, so the
close cannot be left out. Only a `mark` the view may lack (`paintEffects`,
`paintCrumbs`) is called with a test first.

The words of it, which no type holds and which `src/adapter/claude`'s
`svg_motion.js` and the stage read:

- `x` and `y` are each a swing or a sweep.
- A **swing** (`swing(tm, speed, phase, range)`) goes `range` either side of
  its middle and round once in `period` seconds; it is at `angle` of the way
  round now, which puts it `at` from the middle. `speed` is in radians a
  second, so the period is 2π over it.
- A **sweep** (`sweep(span, period, done)`) crosses `span` in `period`
  seconds and starts over; it is `done` of the way across now (0 to 1), so
  its ends lie `from` and `to` away from where it is painted.
- `once: true` on a sweep is a whole life that happens once and fades: the
  thing is painted where it begins and is `done` of the way through.
- `lean` is a swing in radians about `pivot`; for a creature the pivot is its
  own foot. What is rooted leans with the water as its own drawing does
  (`rooted`: `ROOTED_SPEED`, 1.2 radians a second, `ROOTED_LEAN`, 0.05
  either way). What walks the sand goes
  to and fro about its own patch (`walk`).
- `turns: true` says it faces the way it goes.
- `hop` is a crab's scuttle: it hops while it walks, `SCUTTLE_SPEED` (eight)
  radians a second, `SCUTTLE_HEIGHT` (1.5) units high.
- `wave` says it floats on the surface wave, which goes on moving under it;
  its two angles are the wave's own two (`waveYOf`).
- `stretch` (0.05 for the octopus) says it stretches as it bobs, longer at the
  top of each bob.
- `eaten`, `meal` and `crumb` carry a meal (below).

**Effects with a `mark`** (`paintEffects`): each heart, ripple and floating
figure is `a` of the way through its life, 0 to 1. Without a `mark` it is
painted as it is at `a`. With one it is painted as it begins and the rest of
its life is described. A ring cannot grow by a rise, so a still ripple is
painted part grown (`STILL_RIPPLE_GROWN`, 0.6 of its growth) and only fades. `EFFECT_SECONDS` is
how long each lasts: a heart 1/0.7 s, a ripple 0.5 s, a float 1/1.2 s. Both
adapters read it, the web page to age each effect and the pane's picture to
time its animation, so the two cannot drift apart.

## The scenery that moves by the clock alone

`SCENERY` lists the parts of the pool that move by the clock alone, each of
which a picture may be painted without (`view.without`), for a surface that
draws them some other way. What each name covers:

- `sky`: the sun, the rainbow, the drifting clouds, the rain, the boat and
  the gulls;
- `rays`: the shafts of light and the light's lines on the sand;
- `school`: the far school of small fish, silhouettes only;
- `bloom`: the gold of a bloom and its rising lights;
- `motes`: the drifting specks and the bubbles;
- `surface`: the surface's two lines, the rain's rings, the foam and the
  sparkles;
- `weeds`: the dark weed in the bottom corners, nearest of all and out of
  focus;
- `light`: all that lies over the whole pool: its darker edges, the dusk, the
  night, and the night's stars, moon, moon path and glowing specks.

`SPECKS` is a part of the light and no part of the list: the night's glowing
specks are many, and may be left out by themselves.
`docs/gpu-scenery-design.md` (section 9) says why the stage needs that.

**The sky** (`skyOf`). The light is the player's own day, whose hours
`clock.js` keeps (`sunAt` says where the sun is): light, a warm dusk, a blue
night, dawn. `skyOf` answers `dusk`, `night`, `rain` and `bow`, each 0 to 1.
A shower passes on the rising tide and leaves a rainbow, **by daylight
only**: the rain and the bow are both multiplied by one less the night
(`byDaylightOnly`). That
is not a rule of the weather; rain over stars has never been looked at, so
it is not drawn. The sun crosses the sky by day and sinks, large and orange,
at dusk; unseen, it goes back as the night lifts and rises as the day ends.
The shafts of light lean away from the sun, and swing back with it before
dawn. Clouds are grey when it rains.

**The water's height** (`tideLevelOf`). It is the sea's own height, which
rises and falls over six hours each. The reef's water is drawn at one height
always, 0.5; a test finds that number in the painter's text against the
stage's `REEF_LEVEL`. `surfaceYOf` and `waveYOf` are held to the shader by
tests that look for their very text, numbers and layout, so they are not to
be reworded.

Foam drifts thicker when the tide is in.

## The crowd

- `SHOWN` is the most of each kind any picture shows. The rules lean on it:
  a kind is food for a resident only while the pool holds more of it than a
  picture shows (`SPARE`, 30, the largest number in `SHOWN`; see
  `docs/residents-eating-design.md`, "The numbers"), so a meal never thins
  what is drawn. Raise a number in `SHOWN` past 30 and that stops being true.
- `eachOfKind` gives the creatures of a kind their seeds by the golden ratio
  (`GOLDEN_STEP`, 0.618034): it spreads them evenly however many there are,
  so buying one more moves nobody. The kind's first seed is kept in
  `firstSeedOfKind`: the first of a kind is the one at the kind's spot
  (`spot`, and `firstGoesAcross` for how it goes across where it does),
  which the bubble of what the kind wants rides, and a resident does not eat
  it while there is another.
- No two of a kind are quite the same size: each is within `SIZE_SPREAD`
  (0.12) of its kind's size, by its place in the crowd.
- `nearnessScale`: lower on the screen is nearer to you, so bigger, 0.8 at
  the top of the sand to 1.2 at its foot.
- `turnWidth`: turning round takes a moment. A creature narrows as it turns
  and is never drawn narrower than `meal.js`'s `NARROWEST` (0.18) of its
  width, so it does not vanish edge on. It reads that one number on purpose:
  a resident turns for home through the narrow as the pool's creatures turn.
- `popScale`: a newly bought creature pops in with a little overshoot, over
  `POP_SECONDS` (0.45 s).
- `startleLift`: a tap startles whoever is within `STARTLE_REACH` (95
  units) of it, for `STARTLE_SECONDS` (0.45 s), `STARTLE_HEIGHT` (15 units)
  high at the tap and less further off.
- `whereItReallyIs`: its own path, shifted to wherever it was last set down,
  or in the hand that holds it; one let go drifts down from there until it
  has settled. One held is drawn `HELD_SCALE` (1.18) times its size.
- `floor` holds what stands on the sand as `{id, x, y, scale, dir, seed,
shadow, jumps, motion}`, and an ornament also a `depth`. It is drawn back
  to front, by `depth` where there is one and `y` otherwise. An ornament
  counts as standing `ORNAMENT_SET_BACK` (4 units) further back than it
  does, so a creature standing level with an ornament is in front of it.
- A well-fed pool is a happy one: with harmony at `HAPPY_HARMONY` (0.999) or
  more and more than one kind, a heart rises from somebody on the sand at
  most every `HEART_EVERY` (0.8 s). Never from algae, coral or an ornament.
- `FED_ENOUGH` (0.999): below this much fed a kind is hungry and may say so.
  `wantsOf` answers the hungriest kind that eats, or null where none is
  hungry; the bubble shows what it is missing.
- `wantsBubble`'s `enlarged` is how many times larger the surface shows what
  is drawn, where it stamps a small drawing large: the outline is drawn that
  much thinner (`BUBBLE_OUTLINE`, 1.6, over it), to come out as thick as it
  does anywhere.
- A newcomer gets a moment in the light, `REVEAL_SECONDS` (1.8 s), drawn by
  `paintReveal`.
- A visitor has a little light of its own so that it is noticed.
  `CROSSERS` (turtle, puffer, hermit) pass from one side to the other
  (`crossingX`), from `CROSS_FROM_OUTSIDE` (0.12) of the width outside one
  wall to as far outside the other; the rest stay where they came in, and the jellyfish goes up.
- The ray keeps close to the sand. A snail leaves a damp trail behind it. A
  crab now and then lifts one claw and waves it; an otter now and then cracks
  its shell; a mantis shrimp throws a punch now and then. These are in the
  drawings as small sums of sines with a threshold, and the threshold is how
  rare the gesture is.
- The otter floats on its back at the surface, something to eat on its
  belly, and is drawn later than the rest, on top of the surface's lines.
- `driftSpot` answers where a bubble on its way up is but for its wavering;
  the painter adds the waver, and writes the wavered place on the bubble.
- `floatSize`: the figure that floats up is `BIG_FLOAT_PX` (22) for a great
  deal, and otherwise `FLOAT_PX` (15) and `FLOAT_PX_PER_TAP` (0.7) more for
  each tap of the run it comes in, up to `FLOAT_TAPS_MOST` (12) taps. It is in pixels, not units: it does not grow with the picture.
- The comment "an alarmed anemone pulls itself in" stood over the code that
  lays the ornaments down, not over any anemone: it was stale, and nothing of
  it is to be kept.

## Where the residents stand

- `seedOf(uid)` is a number of a resident's own, the same every time, to
  place it by.
- `WALL` (0.06) is the part of the sand at each side kept clear for the rock
  walls.
- `placeOf` returns `{across, depthSeed, lanes}`: the share across the pool,
  a seeded depth from 0 to 1, and how many lanes the sand is shared into.
  `residentPath` takes the layout `{unit, surfaceY, floorY, sandY, facing}`
  and the swim, bob, walk and egg figures named in `EGG`, `SWIM`, `BOB`,
  `ASLEEP_SWIMMER`, `WALK` and `SAND` (`sandYOf` is the one rule for the
  sand's depth, shared with `paintPool`).
- `placeOf`: those on the sand, eggs and walkers, share its width out between
  them, a lane each, so that none stands over another or over an egg. A
  swimmer has the water, and its place in the nest (of `SLOTS_MAX`) says
  where it roams. `a` and `b` are across and down, each 0 to 1; `lanes` is
  how many lanes the sand is shared into. `a` is also the seed `putResident`
  is handed, and so the seed the stage knows an eater by (`stageMeals`).
- `residentPath`: an egg lies still on the sand, a walker goes to and fro
  along it, a swimmer roams the water, and one asleep stays where it is.
- A walker goes to and fro within its lane, the whole of it clear of the next
  lane and of the walls: it reaches at most `WALK_REACH_MOST` (46 units), and no further than
  half its lane less its own half width. `RESIDENT_HALF` is that half width:
  how far each form reaches to either side of its middle, in its own units,
  at its widest. A new form needs an entry, or `DEFAULT_HALF` (30) is taken.
- `RESIDENT_SCALE`: how big each form is drawn in the pool. The pool's
  creatures are put at the unit times a size, a goby at 1.2; a goby's length
  is one, and each form is sized to its length in gobies.
- A sleeper stays where it is: a walker in the middle of its lane, a swimmer
  resting just over the sand (`SWIMMER_REST_ABOVE`, 22 units up).
- The middle of a resident, for a glow and for a hand to find, is its `y` for
  a swimmer and `WALKER_MIDDLE_UP` (10) times its scale above its feet for a
  walker.
  `residentSpot` answers the same middle, and null for a resident this
  version cannot paint (a form a newer version saved): such a one is skipped
  everywhere and never drawn wrongly.
- An egg glows as it warms. From a warmth of `CRACKS_FROM` (0.5) the painter
  starts to draw its cracks (`drawEggCracks`, handed the `warmth`, 0 to 1;
  it is drawn in the egg's own place and rocks with it, and it counts its
  cracks from that same 0.5), and from `ROCKS_FROM` (0.9) it rocks.
- A resident ready to molt glows `READY_REACH` (26) about its middle at its
  own size, at a strength of `READY_GLOW` (0.3), more and less by
  `READY_PULSE` (0.1) as it pulses.
- `SHELL_LINGER` (6): how many seconds the shell a resident molted out of
  lies on the sand, with a ring of light where it came out. `drawMoltShell`
  takes `stageMoltedOutOf` (1 to 4), the husk a little bigger for each,
  and a fade that runs from 1 to 0.

**How a resident sleeps** (`resident_art.js`). Mood 1 is awake; mood 0 is
asleep, which means nothing it eats is left in the pool. Asleep its eyes
shut (the house eye becomes a shut, curved lid), its glow sinks to embers
(`lamp`) and it slumps: a walker settles onto its feet, a swimmer sinks a
little nose down, and everything about it moves at `ASLEEP_PACE` (0.35) of
its pace. Its
smile becomes a small slack mouth. `putResident` is as `art.js`'s `put` but
for this: a resident does not fade when it sleeps, because its own drawing
shows it.

The two module variables `lit` and `asleep` are set by `RESIDENT_DRAW` before
a form is drawn and set back after. A form's drawing reads them through
`lamp`, `eye` and `smile`, so a form must be drawn through `RESIDENT_DRAW`
and never by calling `FORM[id]` from elsewhere, and one drawing must end
before the next begins.

**A drawing's helpers in `resident_art.js`** take arguments nothing names at
the call: a lit colour is a string `r,g,b`, which `lamp` dims toward dark as
its owner sleeps; `seam(c, path, col, p, w)` is handed a function that lays
the path down, and strokes it as a soft halo, a bright core and a white
heart; `limb` is two strokes, dark under light; `visorEye` is a slanted almond
that closes to a line when it blinks; `pincer` is drawn at the origin
pointing to +x, and its `snap`, 0 to 1, opens it; `sternEye` is still the
house eye under a hard brow, and its `slope` above 0 lowers the brow toward
+x; `crenel(c, x0, x1, base, top, n)` is battlements from x0 to x1 at height
`top`; `lames` takes its plates back to front, each as x, y, half-width,
half-height and tilt, and the front edge of each plate is a glowing seam.

**The forms, as they are meant to read.** One egg's line, the Tide Roe,
drawn as armoured tide knights, by stage: Slack Water, the egg (the
Rivetroe, `rivetroe`, the one form in `STILL`); Ripple, the hatchling;
Swell, the squires; Crest, the knights; Breaker; and Deepcrown, the six last
forms. The fish road is told by its outline: round, then tall, then long.
The crab road gains a kettle helm pulled over its eyes and a plume at Swell
(no crab of the pool wears one), and at Crest its eyes are shut away in a
great helm with a red crest along the top. The Lanceprawn is a deep-shelled
prawn with its claw grown into a lance, drawn stout so that it reads in the
pool. The last forms are made unlike their fellows on purpose: the Barbican
low and wide where the Reefwall is tall (a gatehouse that walks, its two
great round claws shut before it like doors, eyes on stalks over the
battlements), the Thornlance long and low where the Stormfist stands tall (a
mantis sentinel lying in wait, its pike laid flat on the sand, its eyes under
a hood), the Tidecleaver the Sabre's blue gone to gilded plate, a general and
no duellist.

## The meals, in the painter

`docs/residents-eating-design.md` has the design, the seconds and the
regulars, and `docs/decisions/presenter-words.md` (section 8) has the rest of
`meal.js`. What neither says is how the painter carries a meal.

**Three ways to show a meal** (`view.mealsAs`):

- not said: the painter poses the meal as it is at the picture's moment (the
  web page, the classic backdrop, a cover);
- `'said'`: the surface moves things by itself and is told of each meal on or
  to come, in what its resident and its prey are put with (`meal`, `eaten`)
  and through `mark` for the crumbs (`crumb`). Meals are then told however
  far off their bite is, where otherwise a meal is told from `MEAL.lead`
  before it;
- `'none'`: the picture shows none (the stage's own picture, whose shader
  plays them from `stageMeals`).

`view.ahead` is how many seconds on from the pool's own moment the picture
is: the pool's time passes in steps, and a picture is painted between.

`mealsShown` answers each meal as `mealOf` has it, with `prey` (null where
none of the kind is shown, or it is fed by hand), `toward` (the side its prey
lies on at the bite, -1 left and 1 right) and `eater` (where its own place is
at the bite). `preyFor` answers null where none of the kind is shown; its
`bite` is the bite's moment on the residents' clock, which tells one meal
from the next.

**The order inside one painting.** The creatures are put before the
residents are painted, and that order carries a meal: when `put` meets the
creature a meal goes for, it writes where that creature is now on the meal
(`prey.now`), and the resident, painted after, goes there. Paint the
residents first and every prey is unknown, and each resident eats unseen.
The residents are painted in front of the creatures and behind whoever is
passing. The creature a resident goes for is gone at the bite, and another of
its kind is out where it was a little later.

With no prey shown a resident eats unseen: it does not move or chomp. What a
hand gives it, it bites where it is, and the crumbs fall from its mouth,
which is `MOUTH` (20) times its scale in front of its middle (`mouths`, by
its uid, in `paintResidents`).

**The `meal` a surface is told** (`mealsAs` `'said'`, on the resident's
motion). All of it is measured from where the resident is painted: `from`,
where its own way has it as it sets off; `to`, its prey as the bite falls
(short of it by its mouth); `home`, where its own way then has it; `t`, the
seconds from the bite; `toward`, the side its prey lies on, -1 left and 1
right. A walker also has `hop`: `off`, where it leaves the floor, and
`down`, where it lands. A prey is told `eaten` with the same `t`. Where the
painter poses the meal itself, the resident is handed no motion from the
moment it sets off until it is home (`facingAt` answers null then, and it
faces as it will): it goes its own way again once it is home.

**Crumbs** (`paintCrumbs`). On a surface that plays the meal itself the
crumbs wait where the prey will be at the bite; elsewhere they are where it
is now. On a surface that moves things by itself each crumb is put where it
starts and its way is said through `mark`.

**Looking without painting** (`scoutWherePaintedCreaturesStand`, `PAINTS_NOTHING`). To know where
everyone would be at a moment, the painter is run on `PAINTS_NOTHING`, a
context that takes
every call and paints nothing, with `view.scout` set: `put` then only notes
each creature (its kind, its seed, its place, its size and whether it is its
kind's first) and each resident (its place and size, by its uid). `scoutWherePaintedCreaturesStand`
paints as if no meal were on, with no visitor, no effects and nothing being
picked up, and it gives the run its own `seen`, `born` and `things`, so that
a look never disturbs the real picture's memory; its `as` overrides any of
that. Because a scouting run shows no meals (`mealsShown` answers none),
looking for a meal's prey cannot ask for a meal's prey again.

**The regulars' moments.** `REGULARS_AT` (0, 9, 18 and 27 on the painter's
clock) and `REGULARS_TIDE_LEVEL` (0, low water) are the moments and the water a
resident's regulars are found at (`regularsFor`). They are fixed so that no
picture's own moment or tide has a part in the choice, and every picture of a
pool names the same creatures.

**What is kept.** A meal is painted many times over, so what was scouted is
kept: `REGULARS_KEPT` and `BITES_KEPT`, each the last `KEPT_MOST` (24) asked
for, the oldest dropped first (`keptOrFound`). `castKeyOf` is the key: all that says
where the picture's creatures of a kind and its residents are put, the
moment apart. It holds the count as shown (no more than `SHOWN`) and not as
owned, because a meal eats only what the pool has to spare, so the kind is
shown as many before as after and the key does not change under a meal. A
bite is kept by its moment on the residents' clock to a tenth of a second,
which tells one meal from the next. Anything new that moves where a creature
is put (a new `view` field, say) must go into `castKeyOf`, or a stale place is
served.

**`stageMeals`.** For each resident that eats: its bites as a beat
(`mealPlan`) and the creatures its first bites take, each told as `put` is
handed it, by kind and seed; the eater is told by its form and the seed
`putResident` is handed (`placeOf`'s `across`). `span` is how long the picture may
stand, in seconds; `most` is how many prey a resident is told at most, and
its bites take them in turn. The creatures told are the ones every other
picture has it go for at those bites, and, while it keeps to one kind, at
every bite after. `first` may be below 0: a bite just past whose last is
still to be seen comes before the picture's moment. A bite just past that
was the resident's last of one food (it makes do with the other from here,
or has its own again) is left out: the creatures told are taken in turn for
as long as the picture stands, and are to be of what it eats from here.
`docs/residents-eating-design.md` names what that costs: the bitten creature
is whole at once in that picture.

## The scene that never moves (`buildScene`)

`buildScene(W, H, dpr, level, hab, layer, plain)` paints everything in the
pool that never moves, once, onto three layers: `sky` (what shows above the
water line), `under` (everything below the surface) and `fore` (the rock
walls that frame the pool, in front of everything alive). `dpr` is device
pixels to each of the picture's; `level` is how far the pool has been
expanded. `layer(W, H, dpr)` answers `[surface, context]`: whoever shows the
scene says what it is painted on. `hab` is `'reef'`, or anything else for the
tide pool. It answers the three layers, `u` (the size of one unit of
drawing) and `fy` (where the floor is).

- The sky's gradient and the two rock walls reach `BEYOND_WALLS` (0.6) of
  the picture's width past each side, through `fillPictureAndBeyond` for a
  rectangle and `mirror(-W * BEYOND_WALLS)` for the walls' outer corners.
  A canvas clips it, so the web page draws the same; the desktop backdrop's
  wide view box shows it (stage.md, section 3).
- `plain` leaves out the fine still texture: the specks on the sand and the
  rocks, the cracks in the rocks, the shadows and glints of the pebbles, and
  the worm holes. It is for a picture seen small or blurred, where they are
  many marks that nobody would miss.
- In a plain scene, `resetPenAsWormCastsLeaveIt` sets the pen (stroke colour,
  width, round cap) to what the worm casts would have left it at. It looks idle and is
  not: what is drawn next takes up the pen as it finds it, and without them a
  plain scene's next strokes would differ from the full scene's.
- `ROCKS` are the three rocks the barnacles sit on, lit from the upper left
  in flat facets; each crack has a lit lip beside it.
- `DECOR` is what settles in as the pool is expanded, each `{kind, x, down,
size}` (`down`: how far down the sand). One more shows for each level
  (`decorShown`). The ones with nothing down the sand (`AGAINST_ROCKS`, 0.01
  or less) are tucked against the rocks and are drawn behind them; the rest
  lie in front.
- The reef is the same scene made a warm, shallow sea: clearer water, white
  sand, the rocks grown over with coral, and an island with two palms on the
  horizon.
- `sandMarks(W, H)` is what lies on the sand whatever the pool holds: its
  ripples, each from (x, y) to (x + w, y), bowed up; its pebbles, each an
  ellipse reaching `q` to either side and 0.68 `q` up and down; and its
  scallop shells, each a fan of radius `q` turned by `turn` radians about its
  hinge. The stage's shader draws the same marks from the same numbers.

## The painter in parts

`paintPool` hands the parts of a picture that need only the moment and the
picture's size to functions named after the `SCENERY` parts they paint:
`paintSky`, `paintRays`, `paintSchool`, `paintBloom`, `paintMotes`,
`paintLight` and `paintSpecks`, with `paintVisitor`, `paintReveal` and
`paintWeed` beside them. They are handed one `frame`: the context, the
picture's size and unit, the surface and floor heights, the clock, the tide,
the sky (`skyOf`), `mark`, `shows` and `waveY`. Each keeps its own
`if (shows('…'))` inside it, word for word, because the tests below look for
that text.

Where the functions stand in the file is held by those tests too: the sky,
the rays, the school, the bloom and the motes are defined above `paintPool`,
in that order, and the light and its specks below it, after
`view.front(false)`. The surface (its lines, rain rings, foam and sparkles,
with the otters painted between its two halves) and the creatures on the
floor stay inside `paintPool`: the surface because the tests find its two
halves around `for (const o of otters) {`, the floor because it shares
`spot`, `firstGoesAcross`, `things` and the held creature with the rest
of the painting.

## Tests that read these files as text

`test/session.test.js` reads `pool_painter.js` and `art.js` as text and looks
for pieces of code in them, some in a given order, to hold the stage's shader
to the painter: the wave, the surface, the reef's level, the unit, the floor,
the sand's colours, the walls and the water, the order the sky is painted
in. A line of the painter that such a test names cannot be reworded or
re-wrapped without the test.

Three of the pieces it once looked for in `pool_painter.js` were comments,
used as landmarks for the clouds, the boat and the night's specks. Now that
comments are banned it looks instead for the line of code that stands at
each place: `const pace = 0.006 + k * 0.002;`,
`const sail = (tm * 0.004 + 0.35) % 1.2;` and
`for (let i = 0; shows(SPECKS) && i < 30; i++) {`. Each is found once in the
painter, so none of the three may be reworded.

## Not looked at

- Rain or a rainbow at night: never drawn, never looked at (`skyOf`).
- Everything `docs/residents-eating-design.md` lists as not seen in the app
  still stands for the meals the painter poses.
