# Residents eating, seen (0.6.0)

The owner asked: can the backdrop draw the residents eating? It can. A
resident now goes for a creature of the pool, bites it, leaves a puff of
bubbles and goes home, on every surface, and its life takes weeks as the
pool's does. This page says how, with what numbers, and what was not seen.

## The two designs, and which was built

Two designs were tried in scratch copies before anything was built.

- **A value drives it.** Three more of the Shader's `values` (who eats, how
  far it has gone, whether its prey is gone), moved by the game between a
  few stations; the app's easing is the motion. It proved that the shader
  can lunge, shrink a prey and puff bubbles at no cost in sharpness (0.56 /
  0.92 / 0.74 held), and it showed each station as a still frame. It only
  claimed the motion: how long the app takes to ease a value, and by what
  curve, is written nowhere and was not measured, and the emulator holds
  values still. One meal at a time; a session that did not tick the meal
  sees it only because the meal is kept in the save.
- **The picture knows the hours.** Nine more dots in the picture's header
  foretell each resident's bites, and the shader plays them from its own
  `time`. No value. It proved the whole motion in the emulator, frame by
  frame, two residents at once, and a repaint just before a bite that agrees
  with the running picture to a sixteenth of a second; it costs a hundredth
  of sharpness in two of the three files (0.56 / 0.91 / 0.73), within the
  two allowed. It only claimed the pane, the classic backdrop and the web
  page, and it had no answer for a picture painted just after a bite.

**Built: the dots, with four things taken from the other design or added.**
A meal can be foretold exactly (a resident's clock, its beat and its food
are all in the pool, and nothing but a meal moves them), so nothing needs
to be sent while it happens, and everything about it can be looked at
before the app is opened. What was added:

1. The resident keeps its last meal (`ate`: what, when, by hand or not), as
   the value design had it, so a picture painted just after a bite carries
   the rest of it: the first bite a picture tells may lie up to four
   seconds before its own moment.
2. The prey is chosen in the presenter, not by an adapter, and by a rule
   no picture's moment has a part in (its regulars, below), so that every
   picture names the same creature for the same bite.
3. Old saves' residents are as far along as they were (the value design's
   version mark).
4. The tool counts what is bought back after the residents apart from the
   rest, so its figures for the pace still measure the pace.

A feeding by hand is not foretold. It is shown as a bite where the
resident is, with crumbs at its mouth, on the web page, in the classic
backdrop and under a stage's cover; the pane marks it with its ripple and
"+1" as before. The
stage does not show it: that would take a new picture for each feeding (a
shader set back to nought) or a value whose easing nobody has measured. It
is the one place a value would be the right tool, once its ease is known.

No toast and no line of text for a meal: it comes every few minutes, and
it is there to be seen, not read. The card says when a resident is making
do with the other food, and why it sleeps.

## The meal, as the presenter tells it (`src/presenter/meal.js`)

One table of seconds about the bite, and small functions of the time `t`
from it (before it, less than nought):

|                              |                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| `lead` 1.8                   | it sets off this long before the bite: draws back a little, then goes faster and faster (`reachAt`) |
| `hold` 0.6                   | it stays at its prey and chomps twice (`chompAt`, 16% longer and shorter)                           |
| `TURN_HOME_S` 0.15           | then it turns for home through the narrow, as the pool's creatures turn, and does not flip          |
| `back` 1.4                   | and goes home                                                                                       |
| `HOP` 0.45                   | a walker crosses on the floor and hops: off it this long before the bite, down this long after      |
| `crumbs` 1.6                 | five bubbles go out and up from the bite (`crumbAt`)                                                |
| `regrowAt` 2.2, `regrow` 0.8 | the prey is gone at the bite; another of its kind grows out where it was (`preyAt`)                 |

That is 4.8 seconds from setting off to the pool looking as it did. The
other of the kind is the truth: a resident only eats a kind the pool holds
more of than any picture shows (see the numbers), so the crowd drawn is as
large after the meal as before.

A walker hops (`riseAt`) because the fish swim above the sand: gone for
as a swimmer goes, a crab on fish left the floor, hung in open water for
the bite and sank home, which read as a crab floating. Now it scuttles
under its prey, leaps, bites at the top, lands and chews. A barnacle up a
rock is hopped for the same way.

- `mealOf(state, resident, ahead)` is the meal a resident is at, for a
  surface painted at every moment: what it takes and `t`. `ahead` is how
  far the picture's moment is on from the pool's own, since the pool's time
  passes once a second in the mod and a picture is painted between.
- `mealPlan(state, ahead, span)` is the meals to come, for a picture that
  stands a while: for each resident the first bite, the beat, how many
  bites keep it, and what each takes. It is what the rules then do
  (`mealsAhead` in the rules plays them on a copy; a test holds the two
  together).
- `mealOf` and `mealPlan` both say which of the resident's meals in its
  form a bite is (`nth`: the full and lean meals its gauge has counted;
  a feeding by hand is none of them), and what it takes as the pool will
  stand when its turn comes: of two residents due together the second
  finds one fewer of the first's kind.
- `regularsOf` picks the creatures: a resident keeps to two of each kind,
  its regulars, and `preyOf` has its bites take them in turn by `nth`.
  They are the nearest on the whole over four moments that are the same
  for every picture (the painter paints them with nothing drawn, at low
  water), of the creatures dealt to the resident's place in the nest, so
  no two residents ever go for one; not the kind's first, which carries
  the bubble of what the kind wants; not one within two mouths of the
  resident, so that there is a way to go; and for a walker one beside it
  before one above it. Nothing in the choice depends on when a picture is
  painted or on the other residents' meals, so the stage's dots, a cover,
  the pane and a picture painted in the middle of a meal all name the
  same creature. (As first built the prey was the nearest at the bite
  that no other meal had, worked out apart by the stage and the painter:
  two residents on one food went for different creatures in the two, and
  a repaint in the middle of a meal moved the eater.)

## How each surface shows it

- **The web page** paints every frame: the painter moves the resident by
  `reachAt`, stretches it by `chompAt`, draws the prey as large as `preyAt`
  says and the crumbs. Its ripple at the resident stays.
- **The classic backdrop and the phone** are a still picture painted ten
  times a second: the same painter, so the meal plays at ten frames a
  second.
- **The pane's picture** moves by CSS and is painted rarely, so the picture
  carries the meal as five small animations timed to the bite: the
  resident's own mark hides while a copy goes to the prey and back, the
  prey shrinks to nothing and grows again, the crumbs fly; a walker's
  copy has a hop's keyframes of its own. The pane is painted anew at each
  bite (its key holds the last meal) and that picture goes on with the
  rest of the meal, every part begun before the paint; it is painted once
  more when the last of the meal is over, which sets the next one up.
- **The stage** never paints for a meal. Its picture's header says, for up
  to three residents, three dots each: how many bites and how many seconds
  apart; when the first falls, in sixteenths of a second, from four seconds
  before the picture's moment; and which creature eats and which two it
  takes in turn. The shader works out which bite it is at from `time`,
  moves the resident to where its prey then is (the prey swings on, and the
  shader follows it), turns it, stretches it for the chomps and shrinks the
  prey; all of it in the creatures' corners, nothing in their paint. The
  crumbs are fifteen more bubbles in the overlay pass. Bites are told
  3700 seconds ahead, longer than a picture stands. The two creatures are
  the resident's regulars, in the order its count of meals gives, so the
  shader's turn and turn about is the painter's. Since a swimmer roams,
  its regular may be most of the pool away at a bite: it darts that far.
- **Under a cover** the cover's picture is the painter's, posed for the
  moment the cover comes off, crumbs and all, and the dots count from that
  moment, so a meal in progress goes on across the uncover.

What paints the stage anew: what a resident eats and how often (diet and
portion are in the cast's key now), coming to make do with the other food
or having its own again, sleeping, waking, growing ready. Not a meal.

Two things the stage does not follow, both small. The dots name two
creatures, taken in turn, so a resident whose pool has three kinds of its
food level with each other (it takes the most numerous, and so evens them
out) is shown taking two of the three until the next picture; the diet is
always right. And a bite that was the last of a food (the next makes do)
is not carried into the picture painted just after it: that picture's two
creatures are of what it eats from there, and the bitten one is whole in
it at once, a second or so before it would have grown back.

## The numbers

|                              | was                  | is                    | why                                                                            |
| ---------------------------- | -------------------- | --------------------- | ------------------------------------------------------------------------------ |
| `HATCH_SECONDS`              | 300                  | 7200                  | hatched in the first morning, not the first five minutes                       |
| `PET_WARMTH_SECONDS`         | 20                   | 120                   | a pet brings the hatching two minutes nearer                                   |
| `FEED_REST_SECONDS`          | 120                  | 300                   | a feeding is about one meal more                                               |
| `MEAL_SECONDS`               | 0, 90, 120, 150, 180 | 0, 240, 240, 300, 300 | a bite every four or five minutes: seen within a few minutes of looking        |
| `CREATURES_A_MEAL_BY_STAGE`  | 1, 1, 1, 2           | 1, 1, 1, 1            | one bite is one creature, which is what is drawn                               |
| `CREATURES_TO_GROW_BY_STAGE` | 6, 12, 20, 30        | 300, 800, 950, 1450   | stages of 2, 4 to 5, 7 and 10 days for the mod player                          |
| `AWAY_SHARE_EATEN`           | 0.5                  | 0.25                  | more was eaten unseen at night than by day                                     |
| `SPARE`                      | none                 | 30                    | a kind is food only while the pool holds more than 30 of it                    |
| `CARE_MARK`                  | 6                    | 40                    | a pet or a feeding a few times a day through a four-day stage                  |
| `TEND_MARK`                  | 5                    | 150                   | the stage's tendings were 157 to 161 for the mod player: either way is open    |
| `BUBBLE_MARK`                | 12                   | 300                   | a tenth or so of the bubbles of the stage, as before                           |
| `SPRING_MARK`                | 1                    | 3                     | 2 to 4 spring tides fall in the ten days; at 1 the other form could not be had |

`OUTPUT_GIFT_BY_STAGE`, `SLOT_OPENS_AT_STAGE`, `SLOTS_MAX`, `LEAN_EVERY` and `PET_REST_SECONDS` stand.

Two rules changed with them:

- **Only what the pool has to spare.** 30 is the most any picture shows of
  a kind, so a meal never thins what is drawn, the young pool's kinds are
  not eaten as they are bought, and a kind is never eaten bare.
- **Making do.** With none of its own food to spare a resident eats the
  other food, at its own beat; the meal counts for the food it is set to,
  so the fork stays the player's choice. It sleeps only with nothing to
  spare of either. A fish eater on a young reef eats urchins until the
  clownfish come.

Old saves: residents kept by the old numbers (no version mark, or 1) are
read as far along as they were, a growth of two thirds as two thirds, one
that was ready as ready, and the count its next form is decided by scaled
to the new mark; where the form is decided by what it ate most of, both
counts are scaled as its growth is, so the meals it had weigh as they
did. Forms, routes, names and stages are untouched, and a full-grown one
is read back as it was.

Time away is eaten unseen, so it leaves no last meal for a picture to
show the end of; a meal seen is kept on the resident whoever asks.

Measured with `tools/pacing.js`, which now hatches, molts and sets the
diet when it looks (`RES`, `RDIET`, `RPORTION`, `RPET`, `RFEED`, `RKEEP`),
for the `mod` player, 76 days, one seed; `docs/pacing.md` has the table.
A resident's life is 23 to 24 days from egg to last form (twice that kept
lean, 18 fed by hand at every glance); the three places are full of grown
residents about day 46; a meal comes every 240 seconds at the median
while the pool is open and nine in ten within 300; residents of eating
age sleep under two hours of some 780; and the orca comes a day or two
either way of where it came (day 59.3 to 62.0 against 60.0 to 60.3, over
four start dates). The player who only glances on the hour is the one
weak place: its residents sleep for some hours of the first days, as
`docs/pacing.md` tells.

## What was looked at, and what only the app can show

Looked at in the emulator, shader beside painter, by the builder and by
the review (about 110 frames more): both shores, noon, night and dawn,
low and high water, the three shader files, stages 1 to 4 of both diets,
swimmers and walkers, two and three residents at once, under a cover and
after it, a repaint in the middle of a meal, and windows of 756x472,
1280x800 and 1400x420; and the pane's picture in a headless browser at
six moments. Nothing is clipped at the walls, the surface or the sand,
nothing flickers between frames, and the den shows in none at 1.2 or
wider.

The review found the shader and the painter at different creatures
wherever two residents ate the same food, and a repaint in the middle of
such a meal moving the eater; a crab on fish floating in open water; and
the turn for home a flip. After the regulars, the hop and the turn, looked
at again: three residents on fish biting within three seconds of one
another are at the same three creatures in the shader and the painter in
every frame; the picture painted anew in the middle of that is the same
as the one still running, eaters, prey and crumbs; the cover's picture
has the crumbs the shader then goes on with; a crab on fish reads as a
leap; and a feeding by hand puffs at the mouth.

How it reads, honestly. By day on the tide shore it reads well: a
creature darts or leaps, the prey is gone at its mouth, a puff. It is
weakest on the reef by night, above all under the weakest shader file,
where the crowd is dim and soft and a small resident at the urchins is
hard to find; that softness was there before the meals. The crumbs are
white rings like the pool's own bubbles, a little larger (they begin at
5.4 where they began at 4.2), told by being a cluster: tinting them by
the prey would need the prey's colour in the shader, which it has not.

Not seen, because only the desktop app can show it:

- the shader in the app at all with these dots: the emulator runs the same
  source on the CPU in 64-bit numbers, the app in 32-bit on a GPU;
- a new picture arriving in the middle of a meal: tests hold that its
  dots go on with the same bite and the same creatures, and the emulator
  shows the two pictures alike at that instant, but the shader starts
  over on it and the swap's still moment was not timed;
- the pane's animations in the app's own pane, its two paints for each
  meal, and a handover at a bite;
- how it reads behind a real conversation. In a full pool it is a small
  thing: one creature darting four seconds and a puff of bubbles.
