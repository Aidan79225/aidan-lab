# Little Tide Pool 小潮池

An idle game about keeping every mouth in a tide pool fed. It runs in two
places from one codebase:

- **In a browser**: `index.html`, plain HTML5 canvas, no build step.
- **Inside Claude**: this folder is also a Claude mod. The game sits in a pane
  beside the conversation, your own pool becomes the backdrop, with sea
  colours and surf.

Both run the same rules, the same game flow, the same words and the same
drawings. A save copied from one loads in the other.

## Contents

- [Play it](#play-it)
- [How it plays](#how-it-plays)
- [Inside Claude](#inside-claude)
- [Coming from an older version](#coming-from-an-older-version)
- [Working on it](#working-on-it)

## Play it

**In a browser:** run `npm start` (it needs Python 3) and open
<http://localhost:8765>. The page keeps its save in the browser.

**Inside Claude:** in a Claude Code terminal session, run

```
/plugin install little-tide-pool --marketplace Aidan79225/aidan-lab
```

Answer `y` to add the marketplace and pick a scope. The pane opens with every
session after that.

## How it plays

### The pool

- **Creatures** make nutrients, and each kind eats the kind before it. A pool
  where every mouth is fed blooms and makes more. Twelve kinds live in the
  tide pool and twelve more on the reef.
- **Buying** goes one at a time, ten at a time, or as many as you can afford
  (at most 500 at once). Buying ten or the most stops before a creature that
  would leave the pool making less than it did.
- **Follow the advice** is one button that spends the nutrients in hand as
  the next-step line would have them spent, one thing after another, until
  they pay for nothing it would name: creatures, room and tending on the
  shore you stand on. It rides no spring tide, spends no pearls and crosses
  to no shore, and stops by itself after 500 purchases. With it a pool
  looked at for five seconds an hour is about a week behind one glanced at
  all day, after two months.
- **The pool** has room for so many creatures; expanding it makes room for
  more.
- **The tide** is a real one: it comes in twice a day, 12 hours 25 minutes
  from one high water to the next, so it comes about 50 minutes later each
  day. It is the same sea for everybody, whatever the clock on the wall
  says. High water is worth more (half as much again, more with the pearl
  upgrade) and lasts a little over four hours; the bar says how long is left
  of it, or how long until the next. The reef shares the pool's tide and does
  best while it is in too, for five and a half hours each time.
- **The light** is your own day, by your computer's clock, the same hours
  all year: dawn about half past five, dusk about six, dark from half past
  six in the evening to a quarter past five in the morning. A shower passes
  on the rising tide about once a day, by daylight, and leaves a rainbow.

### Taps, bubbles and visitors

- **Taps and bubbles** are a bonus on what the creatures make, never the bulk
  of it. A tap is worth a little under half a second of what every shore
  makes, and its full share comes at most once a second: tapping faster
  shares it out.
- **Bubbles** drift in at every tide, three at most at once: one about
  every ten seconds at high water and every twenty at low (more rarely on the
  reef). A glowing bubble is worth two and a half seconds. The Helpful
  current upgrade brings in a bubble nobody caught, as it fades, for a
  twentieth of its worth.
- **Visitors** (a hermit crab, a puffer, a turtle, a jellyfish and, rarely, a
  seahorse) drop by now and then once the pool holds five creatures. The
  jellyfish makes the pool bloom, and comes only by real night: between about
  18:30 and 05:15 by your own clock. A pool looked at only by day never meets
  it, and so never earns the deed for meeting all five kinds of visitor.
  Greet one for a gift and the shells it leaves; the seahorse also leaves a
  pearl.
- **Shells** also wait on the sand once a day, more for each day in a row, up
  to a week. They buy ornaments to arrange the shore with; ornaments change
  nothing but the view.

### Pearls and spring tides

- **Pearls** come with a spring tide, from all the life the tides have ever
  carried off, so when a tide is ridden changes nothing. Each pearl adds 2%
  to everything, spent or not. A pool holds at most 1,200 pearls, 4,000 once
  the reef is open.
- **The shell** holds 20 new pearls the first time and 10 more after each
  tide. What it cannot hold waits for the next one.
- **A spring tide** carries off the creatures on the shore you stand on, with
  its room and its bloom. The other shore, the tending and the residents stay;
  nutrients start afresh.
- **Pearl upgrades** make taps, bubbles, room, prices, high water, harmony,
  bloom, visitors, visitors' gifts (Generous guests), fading bubbles (Helpful
  current), time away and a new pool's start better. All of them together
  cost 2,969 pearls.

### The reef

At 650 pearls the reef opens: with the tenth spring tide, about three weeks
in for a pool open through a working day. Both shores keep working wherever
you stand, they share one store of nutrients, and time away pays for both.
Its first three kinds are there the day it opens; the nine after them cost
what a pool grown for weeks can pay, and are met a day apart at first,
then two or three, then a week and more, the orca about two months in.

The pool's own last two kinds are priced for the weeks as well: the otter is
met about day 4 and the seal about day 12.

### Tending

Tending makes everything on every shore 3% stronger, for good. It takes no
room and the spring tide leaves it be. A tending costs what your best shore
made in about an hour at its best. Buying ten or the most tends that many
times at once, and the button says so.

### Residents

Residents are creatures raised one by one.

- **Arrival:** once a goby has been bought, a Rivetroe is laid in the sand.
  It warms by itself in two hours; petting it brings that two minutes
  nearer, once a minute at most. When it is warm, press Hatch.
- **Growth:** a resident grows through six stages and changes form at each,
  over about three and a half weeks of working days: some two days, four or
  five, a week and ten days for the four stages it eats through (twice as
  long kept lean, a few days less fed by hand).
  How it is raised decides what it becomes:
  - what it eats, chosen on its card: shelled creatures or fish;
  - whether it is kept full or lean (lean eats every other meal);
  - how much it is petted and fed by hand;
  - how many bubbles are caught by hand (twice as many while Claude's work
    stirs the water);
  - how often the shores are tended;
  - how many spring tides it lives through.
- **Molting:** its card always says what it will become if raised the same
  way. When it is ready, Molt changes its form; the Molt by itself switch
  does it unasked, and hatches eggs too.
- **Eating:** a resident eats one creature of the pool every four or five
  minutes, and is seen to: it goes for one, bites, leaves a puff of bubbles
  and goes home, in the backdrop, the pane and on the web page. A swimmer
  darts to its prey; a walker crosses the sand and hops for it. Each keeps
  to a few creatures of its own and takes them in turn. It takes
  the most numerous kind of its food, and only a kind the pool holds more
  than thirty of, so no kind is eaten bare and the pool looks as full
  after. With none of its own food to spare it makes do with the other;
  with nothing to spare it sleeps, and is none the worse. Feeding by hand
  can be done every five minutes. Eggs and last-stage residents do not eat.
  Spring tides leave them and their progress be.
- **Return to the sea:** a resident in its last form can be let go. The book
  remembers every form raised, and a new egg comes.
- **The nest:** up to three live in the pool at once. A second place opens
  the first time a resident reaches its fourth stage, a third at its last.
  Each stage adds a little to everything the shores make.

The Tide Roe line has sixteen forms and six ends; more lines will come.

### Time away

While the game is closed the pool keeps working at half rate, for up to four
hours (more with the upgrade), at the same rate whatever the tide did
meanwhile. Under a minute away pays nothing. No visitor comes while you are
away, and night does not count; the high waters that began meanwhile are
counted towards the deeds for keeping the pool through 2, 14 and 60 of them.
Residents eat and warm at a quarter of their rate meanwhile, and none molts. Coming back,
you are told how long it was and what the pool gathered meanwhile.

## Inside Claude

### Commands

| Command                 | What it does                                     |
| ----------------------- | ------------------------------------------------ |
| `/tidepool`             | Opens the pane again.                            |
| `/tidepool save`        | Prints your save, to keep or to paste elsewhere. |
| `/tidepool load <save>` | Takes up a save, from here or from the web game. |
| `/tidepool backups`     | Lists the older saves kept behind this one.      |
| `/tidepool restore <n>` | Goes back to one of them.                        |
| `/tidepool backdrop`    | Switches the desktop backdrop: smooth, classic.  |

Older saves are kept by themselves: one an hour for the last six hours, the
last of each of up to seven days before, and the last six taken before a save
was loaded, a spring tide, or a going back.

### One pool for every session

The pool saves itself, and every session plays the same one: what is done in
one shows in the others within a second, visitors and bubbles included.

When nobody sat at the pool for a while, the session that comes back first is
told how long it was and what the pool gathered meanwhile. That is paid once
and told once, however many sessions are open; a session that starts beside
one still playing has not been away at all.

### Claude's work moves the water

- Every message you send is a tap.
- Each tool call stirs the water, and each answer counts for three. A stir
  brings the next bubble and visitor two seconds nearer: ten stirs at once at
  most, then one more every six seconds.
- A bubble caught while the water is stirred counts twice for the resident
  whose road is decided by bubbles.

Catching and greeting stay yours to do; only the Helpful current upgrade
takes in a bubble left to fade.

### How the pane differs from the web game

- The pane has no canvas to touch, so everything is a button: tap the water,
  catch a bubble, greet a visitor.
- Ornaments are set down for you instead of dragged.
- Another name gives a resident the next of twelve ready names; a name of
  your own is typed on the web page.
- What you do is answered over the pool: a ring and the figure it came to,
  and a heart for a visitor greeted.
- The picture is painted afresh only when the pool looks different. In
  between it moves by itself: the painter says how each creature, cloud and
  bubble is moving, and the picture carries that on in CSS.
- On the desktop, the backdrop fills the window by its height, so the sky,
  the sun and the water's surface show even when other panes take the
  sides; the sky, the rock walls and the clouds and gulls reach past the
  picture's own sides for windows up to 3.2 times as wide as tall.
- On the desktop, the backdrop behind the conversation is the stage. The app
  starts a shader over, after a pause of about a second, at every new picture
  under it, and reads a picture that moves by itself afresh as it moves, so a
  shader can draw only what a still picture leaves out. Every creature but an
  egg (which keeps its cracks there) is left out of the picture and carried
  in a den along its foot instead: the pool's foreground (the rock walls)
  small, on black and on white; dots that say where each creature stood and
  how it moves, how far the player's day has gone, how far the sea's tide,
  and the painter's time; and each kind's one
  drawing in an atlas on black and on white (`stage.js`). The shader draws
  each creature where it is, thirty times a second, behind the foreground
  (`stage_shader.ts`). The picture holds no light, no tide and none of the
  scenery that moves by the clock: it is the pool at midday, and the shader
  works the hour and the tide out from those two dots and the time it has
  played, darkens and tints the picture as the painter's light would, and
  draws the band of water the tide rises through under a moving edge, the
  walls over it. What moves under and on the water it draws too, by the
  painter's own numbers and in its order: the shafts of light, the light's
  lines on the sand, the far school, the surface's lines and the rain's
  rings under the creatures, and over them a bloom's gold lights (faded in
  and out by a `bloom` value the app eases), the specks, the bubbles, the
  foam and the sparkles. So with the sky: the sun and its glow, the
  rainbow, the clouds (greyer in rain), the rain and the grey it lays over
  the sky, the boat and the gulls, each hidden by the wave and the walls
  where the painter hides it. Over the creatures it draws the weed that
  sways in the corners, and after dark, over everything and not darkened by
  the night, the stars, the moon, the moon's path on the water and the
  specks' glow. The rain alone lands elsewhere than the painter's: its
  streaks and its rings are scattered by the shader's own numbers, the
  streaks kept at least four units apart so that none flickers beside
  another. Nothing that moves by the clock is left to the picture. The den
  is hidden under sand
  drawn as the painter lays it, and the picture is painted again only when
  a creature comes, goes or changes, when the player's clock has come eight
  seconds apart from the shader's count (set back, or moved to summer time
  or another zone), and otherwise once an hour: each
  new picture stands the creatures still for a moment. A kind shown fewer
  and nothing else, as after a resident's meal, waits five minutes for its
  picture, so that the meals of a while make one; an egg's cracks wait for
  the next picture, or for the egg to hatch. Until a shader first draws, the app shows
  the picture under it alone, which for the stage's own would be the pool
  with nobody in it and the den at its foot; so the picture the stage starts
  on (and starts again on when it is switched to, or come back to: the
  stage takes itself to have been away once it has gone unasked for two
  and a half of the gaps the app has been keeping between its asks, and
  half a second at the least: the desktop app was measured to ask about
  twice a second, so that is about a second and a third) lies
  under a cover: drawn last in it, over all of it, is the pool as a plain
  still picture shows it, its creatures in it and lit for the hour, in a
  plain group. The shader shows a covered picture as it is (the cover says
  so in a colour where the first dot is). After 2.2 seconds the game
  swaps the picture for the same one without its cover, letter for letter,
  and the shader reads the dots and draws. Its file and values stay as they
  are and the swap is quick, but the shader starts over on a new picture
  all the same, its clock at nought: so the dots of a covered picture say
  the hour and the tide as they are when the cover comes off, and the cover
  shows that very moment, and the creatures go on from where they stood.
  They do so gently, and the water with them: the pool starts from a stand,
  is at its own pace after a second and a half, makes up in the next three
  seconds what it fell behind, and is then where it would have been. So the
  pause after switching to a session reads as a pool waking. The hour, the
  tide and a resident's meals keep their own time through it, and a picture
  changed while the pool is being watched does not start it over: it goes on
  at the pace it had.
  (The app takes between a second and a half and two seconds to draw a
  shader first once a backdrop shows again; the cover lasts just past
  that.) The picture
  holds nothing that moves, no style, class or timed change: one that hid
  its own cover was seen in the desktop app (at 90 to 130 KB) to keep the
  CPU busy and not to uncover, the pool frozen under it.
  The cover reuses what the picture already holds (each kind's drawing, the
  still water, the rock walls, the sand under the den) and takes what room
  the stage's own picture leaves of the 131,072 characters an Svg may run
  to, counted as the app counts a still, each self-closed tag spelled out:
  always the sand, the water up to the wave and the hour's light, and every
  creature but in the fullest tide pool, which shows most of them; then as
  much of the sky, the weed, the surface, the shafts
  of light, the far school, the specks and the bubbles as fits. A picture
  painted later, for a changed pool, has no cover: the shader's last frame
  stays up until it draws the new one. The shader lights each creature as the
  pool's light falls where it is. Each kind's drawing is kept in
  the den in proportion to the largest it is drawn, as large as the den has
  room for (packed close, some turned a quarter round: in a full pool about
  half of it, on the reef about three eighths), so a creature is a little
  soft within, though the shader sharpens its edges back. The shader draws
  on the sand over the den the ripples, pebbles and shells the
  painter puts there (an egg, a snail's trail, a want's bubble, or a plant's
  foot that reaches the den is hidden under it).
- The app makes the stage's picture less sharp the more of the window its
  creatures may cover between them, as its shader declares (and a little
  less for the sky, the weed and the rest, which declare what they cover
  too). So there are
  three copies of the shader, declaring half a window, one and two
  (`stage_shader.ts` is the source; `npm run shaders` writes the other two
  from it), and the stage plays the least its creatures' boxes fit in: a
  pool begun is drawn about twice as sharp as a full one. When a growing
  pool comes to need more, the larger starts on a picture under a cover, as
  the first did.
- Where it draws no creature, a dot by the left edge of the window, halfway
  up, says why: red or purple, it read the dots wrong; orange, they say more
  creatures than there can be; blue, the window is narrower than 1.2 to 1,
  which crops the den. Where no shader plays at all (under Reduce Motion, on a
  GPU the app finds too slow, or once the app has stopped the shader for
  flashing or running slowly, until Claude restarts), the picture shows as
  it is: for its first two seconds or so the pool under its cover, and then,
  the cover taken off all the same, the pool with nobody in it, lit as at midday
  with the tide out whatever the hour, without its sun, its wave or its
  weed, and the den at its foot. No hook can tell which the person got, so
  `/tidepool backdrop classic` goes back to the classic backdrop, and
  `/tidepool backdrop smooth` to the stage; the choice is kept for the
  sessions to come.
- The classic backdrop, and the one on a phone, is a still picture of the
  pool, painted afresh ten times a second, as often as the engine redraws a
  backdrop. Each picture carries fading copies of what moves, where it was
  over the tenth of a second before, so a creature reads as moving rather
  than jumping. Its painter is handed the time wrapped to 4096 seconds, as
  the stage's is, so once in 68 minutes its scenery skips. A picture that moves by itself is drawn again at every frame
  the screen shows, the whole window of it, on the thread the app answers
  typing on; ten still pictures a second cost it about half as much.

## Coming from an older version

A save from 0.1.6 or before is brought to the 0.2 rules once, when it is first
loaded:

- the pearls spent on Strong fingers and Fat bubbles come back, and those two
  upgrades go back to nothing;
- the pearls a spring tide would have brought then are given;
- the shores are tended enough that they make no less than they did.

The next-step line tells what was done, beside the next step, until a pearl is
spent or a spring tide ridden. Saves from 0.2 on load as they are.

The pace was set for weeks after 0.6.0 went onto real time, and a save from
before it keeps all it holds:

- the reef asked 250 pearls and asks 650 now: a save that had 250 has the
  reef, open as it was or opened as it is read;
- the otter and the seal cost far more than they did, and the nine reef
  kinds from the clownfish on cost and make far more: a shore that holds any
  of them from before goes on by the old prices and outputs until a spring
  tide washes it, so the pool makes on the day of the change what it made
  the day before, and what is bought there after the tide is at today's;
- when that tide washes the shore, the best it ever made is forgotten with
  it, so a tending costs an hour of the shores as they are. Such a pool has
  fewer tendings than one grown by these rules, and waits five to ten days
  for its next spring tide, once, tending meanwhile;
- a pool with the reef open holds 4,000 pearls where it held 2,000, and
  Close neighbours, Deep bloom and Generous guests each have one level more.

A note says so once.

A save from 0.5 or before, whose day lasted six minutes and whose tide a
minute and a half, is put on real time when it is first loaded, and a note
says so once. Everything in it is kept. The count of tides seen stands, and
goes on from the next real high water; the deeds for 10, 50 and 200 tides,
where earned, become the deeds for 2, 14 and 60.

Close the sessions that were open before the update. One still running 0.5
beside a newer one shares its pool and goes on by its own rules: it counts a
tide every minute and a half, so the count runs ahead and the deeds for a
week and a month of tides come within hours, and it tells its three tide
deeds again whenever it takes up the newer session's save. Nothing is lost by
it and no deed counts twice; the newer session says nothing more of it.

## Working on it

### Layers

Dependencies point inwards only: domain, application and presenter know
nothing of the layers below them in this list. The adapters reach the
infrastructure they need.

| Layer          | Folder                                    | What it holds                                                                                                                                                                                                  |
| -------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain         | `src/domain/`                             | The rules: species, prices, tides, pearls, visitors (`sim.js`) and residents (`residents.js`). Pure functions over a plain state object.                                                                       |
| Application    | `src/application/`                        | One sitting at the pool (`Session`): time passing, visitors and bubbles, buying, spring tides, residents; what the nutrients are best spent on (`advice.js`); and what a save is. No screen, sound or storage. |
| Presenter      | `src/presenter/`                          | What the player is told and shown: the words (`text.js`), the HUD, the nest and the book as view models, the creatures (`art.js`, `resident_art.js`) and the whole pool (`pool_painter.js`).                   |
| Adapter        | `src/adapter/web/`, `src/adapter/claude/` | One front end each. The web one owns the DOM, the canvas and the pointer. The Claude one owns the pane, and a 2D context that writes SVG, so the same painter draws there.                                     |
| Infrastructure | `src/infrastructure/`                     | The outside world: `localStorage` and Web Audio for the web, Claude's store for the mod.                                                                                                                       |

`hooks/register.tsx` is the mod's entry point and only wires the Claude
adapter to Claude's events.

### Checks

The rules of the work (the layers, Clean Code, no comments, line endings,
commits and releases) are in [`CLAUDE.md`](CLAUDE.md); the harness that holds
them is told in [`docs/harness.md`](docs/harness.md).

```sh
npm install                # only for the checks; the game itself needs nothing
npm start                  # serves the web game at http://localhost:8765 (needs Python 3)
npm run check              # every check: tests, lint, shaders, versions, line endings, plugin validate and test
npm run check -- --quick   # the same without the app's CLI
npm test                   # only the node tests: the rules, the game flow, the save, residents
npm run format             # fix what can be fixed
```

`npm run check` runs `plugin validate` and `plugin test` with the desktop
app's own CLI, which it finds by itself; it passes before any commit.

### Pacing

`npm run pacing` plays the game by itself as several kinds of player and says
how long each stage took:
`node tools/pacing.js [days] [seeds] [player] [dates]`. Each player sits down
at hours of the clock (the mod's nine to five, the same by night, an evening
of three hours, ten minutes three times a day, five minutes at lunch), and a
run begins on a date: `START=2026-01-05`, in a zone `ZONE=480` minutes east
of UTC. The sea is fifty minutes later each day and comes round in a
fortnight, so with `dates` every seed is played from that many start dates,
`STEP` days apart, and the figures are the spread over them; `PHI=0` starts a
pool at low water and `PHI=0.34` as high water comes in.

A press, for these players, is the button that follows the advice;
`FOLLOW=0` has them press the shop's own buttons instead. `STRAT=eager` is a
player who buys every new kind on sight, and `FROM=file` plays on from a
pool as it was kept.

`docs/pacing.md` holds the pace as it was set for weeks, how it was reached
and what the next kinds should be priced by. Beside a working day (open nine
to five, glanced at every ten minutes) the first ten kinds are met on the
first day, the otter about day 4, the seal about day 12, the reef opens on
day 21 to 22 and the last kind, the orca, is met on day 60 to 61; a pool
only glanced at for five seconds on the hour meets it on day 68, and one
visited for ten minutes three times a day on day 100. A new pool's first
spring tide comes after two to two and two thirds hours open, sooner begun
at high water than at low; and a nine-to-five day gathers
between about two thirds and one and a half times what an even tide would
bring it, evened out over a fortnight. A resident, played the same way,
takes 23 to 24 days from egg to last form, eats about every four minutes
while the pool is open, sleeps under two hours of it all, and moves the
orca by a day or two either way; the pool only glanced at on the hour
finds its resident asleep for some hours of its first days
(`docs/residents-eating-design.md`, `docs/pacing.md`).

### Style

The code follows the Google JavaScript and TypeScript style guides. Prettier
holds the layout (`.prettierrc.json`) and ESLint the rest (`eslint.config.js`).
