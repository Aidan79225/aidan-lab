# The game inside Claude: what the code cannot say

This page holds what the comments knew, and the code alone does not say, in
these files:

- `hooks/register.tsx`
- `src/adapter/claude/game.ts`, `pane.tsx`, `look.ts`, `svg_context.js`,
  `extent.js`, `transform.js`
- `src/infrastructure/claude/store_save.ts`, `store_backdrop.ts`,
  `store_watch.ts`
- `src/infrastructure/web/local_save.js`, `music.js`
- `types/index.d.ts`

`stage.js`, `pool_picture.js` and `svg_motion.js` are told of in
`docs/decisions/stage.md`. Section 9 here adds only what that page lacks, and
section 13 the shapes of their data, which their JSDoc said and no page does.

**How to find something: search this page for the constant's or the
function's name** (`JOIN_WITHIN_S`, `stageScene`, `MIN_SHARED_LENGTH`). Every number is
quoted as it stands in the code at 0.6.4 and named by the constant or function
it belongs to. The page is ordered by subject, not by file. Where the code and
this page differ, the code is the fact and this page is to be put right.

It does not repeat what these already say in full; it points to them:

- `docs/gpu-scenery-design.md`: the stage. Section 9 is the whole story of the
  cover and of when a stage counts as away, with every measurement made in
  the app and what is still not known; section 10 the stage's clock on real
  time and what sets it adrift; sections 7 and 8 the wants, the drift and the
  cost rules; section 11 the meals' dots.
- `docs/decisions/stage.md`: the den, the dots, the shader, the cover's
  making, `svg_motion.js`, `pictureKey` and `castKey`.
- `docs/real-time-design.md`: the save on real time (section 4), the stage
  and the pane's key on real time (section 5), what is not yet looked at in
  the app (section 10).
- `docs/residents-eating-design.md`: how each surface shows a meal.
- `docs/decisions/tests-and-tools.md`: which test holds which file.
- `README.md`, "Inside Claude": what the player is told of all this.

Words used here as the code uses them. A _session_ is one Claude session
with the mod loaded. A _sitting_ is one `Game` object. A _pass_ is one tick
of the game's clock. An _ask_ is one time the app asks the hook for the
backdrop. The _stage_ is the smooth backdrop: one still picture with a
shader over it. The _den_ is the strip at the stage picture's foot that
carries the creatures for the shader. A _cover_ is, by an unlucky overlap,
two things: the plain pool drawn over a stage picture until its shader draws
(`STAGE_COVER_S`, `pool-cover`), and how much of the window a shader says
its creatures may cover (`COVERS`, `coverOf`, `playingShaderCover`, the `cover` that
`stageScene` answers).

## 1. One pool for every session

### What the store holds

Four keys in the mod's store, each named in one file only:

| Key        | File                | What                                               |
| ---------- | ------------------- | -------------------------------------------------- |
| `save`     | `store_save.ts`     | the one save, read and written by version          |
| `backups`  | `store_save.ts`     | the saves behind it, a list, by version too        |
| `backdrop` | `store_backdrop.ts` | `'smooth'` or `'classic'`; anything else is smooth |
| `watch`    | `store_watch.ts`    | the account of asks (section 8 here)               |

The store outlives the session and every session shares it. That is why
there is one pool, and why every write of the save says which version it was
made over.

The `Save` type in `game.ts` is `{st, lang, by?, passing?}`. `by` is the
sitting that wrote it and `passing` is whoever was passing (the visitor, the
bubbles), kept so that the other sessions see the same ones. A save that is
copied out (`exportSave`), and a save inside a backup, carries `st` and
`lang` only: no `by`, no `passing`.

`SaveStore` is the contract between `game.ts` and `store_save.ts`: `read`
gives the save and its version; `write(save, version)` is kept only if the
store still stands at that version, and answers `isKept` and the version the
store now has. A missing save reads as `null`, never `undefined`. When a
write is refused, the version it answers is not taken as read: the next look
at the store says what is there.

### Who wrote a save, and which save it is

- `newSitting()` names a sitting by the time and a random number, both in
  base 36. Nothing but "unlike any other" is asked of it.
- `stampOf(save)` is `by:st.last`. It tells one save from every other, and
  `taken` remembers the last one taken up, so the same save is not taken up
  twice.
- A save with no `by` is from a version of the mod that never looked at the
  store: each session then saved a pool of its own over the others'. `sync`
  does not follow such a save. `load` still takes it up, as the pool to start
  from.
- `hasRead` is false until the store has been read once. Until then
  **nothing is saved**: a session that could not read the store must not
  write a new pool over the one that is there. `register.tsx` lets a failed
  first read pass (`logBusyStore`), and the first tick's `sync` then calls `load`.
  `play` sets `hasRead` back to false when it gives up, for the same
  reason: the next `sync` begins again from the store.

### The numbers

- `JOIN_WITHIN_S` = 60 (seconds). A save signed within this long is of a
  session still at the pool, because a session at the pool saves far more
  often than that: every `SAVE_EVERY_TICKS` = 15 passes of `TICK_MS` = 1000
  (both in `register.tsx`), and at once when it has news. It is used twice:
  in `load`, to sit down beside that session instead of coming back from an
  absence (only for a save that carries `by` and `passing`); in `look`, to
  say whether this session is alone.
- `AWAY_AFTER_S` = 60 (seconds). A sitting whose own clock stood still this
  long (the computer asleep under it) was away for that time
  (`isNobodyAtPool`), and `pass` pays
  it as an absence. Why 60: under a minute the rules pay nothing for an
  absence, so the time simply passes. Had another session played on
  meanwhile, `sync` would already have taken its pool up and counted from
  its save, so this branch is only reached when nobody sat there at all.
- `LOOK_ALONE_EVERY` = 2. Alone, a session reads the store on one pass in
  two; in company, on every pass. Why look less when alone: the store is
  read by every session there is, and nobody is there whose play could be
  missed. What it costs: a session that sits down beside this one saves at
  once and is seen within two passes, not one.
- `PLAY_TRIES` = 4. How often one thing done to the pool is tried against
  other sessions saving first, before `play` lets go of it. The same number
  bounds the tries to keep a backup.
- `companyAtMs` is the latest `st.last` of a save another sitting signed, in
  milliseconds. A refused write also sets it to now: most likely another
  session saved first, and it is then looked out for on every pass.

### What a session does when it joins or follows another

In `load` (a save signed within `JOIN_WITHIN_S`) and in `sync` (another
sitting's newer save), the pool is shared, not adopted: `session.share(state,
passing)`, then `lastTick = min(now, save.st.last)` (`sitDownBeside`). The time since that
save was made has still to pass here, and the next `tick` lets it. `min`
guards a save stamped ahead of this machine's clock.

Whatever this session owed to tell of time away (`backUnkept`) is dropped at
that moment: the session whose save was kept has paid for it and tells of
it.

A store too busy to be read has no news (`sync` answers false): the next
look will tell.

### Doing one thing to the shared pool (`Game.play`)

The order matters, and nothing but the order holds it:

1. `sync`: take up whatever another session saved.
2. `pass(now)`: let the pool's time pass up to this moment. The save is
   stamped with `now`, and another session counts on from that stamp; before
   this step was added, a session's clock fell behind by up to a second an
   action (`docs/gpu-scenery-design.md`, section 8, "After the last
   review"). What the pass has to tell goes to `untold`, and the next `tick`
   tells it first.
3. `change()`, then `save`. If the save is refused, `sync` and, if a pool was
   taken up, do the change over on that pool, to whoever is passing there.
   A store too busy to be written to has not kept it either.
4. Only once the save is kept: `keepBefore`, the backup of the pool as it
   was.

`answered` holds the marks that were already over the pool before the
change. Each time the change is done over, the marks it made are thrown away
first, so a thing done twice on two pools is still answered once.

In `register.tsx` every such turn goes through `inTurn`, one at a time. Two
at once could take up a pool over a change just made to it. A tick that
finds the last tick still waiting its turn is left out (`isWaiting`), and so
is a backdrop frame that finds the last one still being drawn (`isDrawing`).

`logBusyStore` sends a store's refusal to the debug log only (the `to: 'debug'` of
`$.ui.log`): a store another session is writing to refuses for a moment, the
next tick tries again, and it is nothing to tell the person.

### One pass of the clock (`passOfClock` in `register.tsx`)

The order, and why:

1. `look`: the store first, so that what follows is done to the pool as it
   now stands.
2. `stir`: the work heard of since the last pass, given to that pool.
3. `tick`: time passes; toasts.
4. `save`, if `takeNews()` or every `SAVE_EVERY_TICKS`-th tick.
5. `takeReturn`: after the save, because time away is told only by the
   session whose save kept what it paid.
6. `backUpIfDue`, then `redraw` (the `gameSecond` atom, key `beat`, moves).

At the start of a session (`start`): `load`, the daily shells, one `save`,
`takeReturn`, and only then the two clocks. A reload of the mod starts the
module over, and the game with it, from what the store kept: the module's
`game`, `ticks`, `backdrop` and `turns` hold nothing that must outlive it.

### News

`NEWS` lists the events that make a session save at once and not wait for
the fifteenth tick. They are the ones each session draws its own lots for
(who came and went, and what the pool gained by it): the first session to
save is the one the rest follow, so it has to save before the others draw
differently. `bloom`, `peak` and `residentAsleep` are told as toasts but are
not in the list.

Two more things count as news: time away that this session paid for (`owe`),
so that the other sessions do not pay it too; and stirs the water took
(`stir`), so that they are saved for the others.

### Time away is paid once and told once

Several sessions may each pay for the one absence; only the one whose save
is kept tells of it.

- `backUnkept`: what is to be said, paid for here, not yet kept by a save.
- `backKept`: the same once a save of this session kept it; `takeReturn`
  hands it out once.
- A refused save leaves it in `backUnkept`; taking up another's pool (`load`,
  `sync`) empties it.

`load` returns no notices for an absence for this reason: `takeReturn` has
them after the save.

### Claude's work stirs the water

- `STIRS` = `{tool: 1, turn: 3}`: a tool call that ran is one stir, a turn
  answered is three. How much a stir is worth to the water is the session's
  to say (the README has it: two seconds nearer, ten at once at most).
- `hear` only counts. Nothing is done to the pool in the hook of a tool call
  or an answer, so that Claude's work never waits for the pool; `stir` gives
  the count to the water on the next pass.
- `MOST_STIRS_HEARD` = 1000: the most stirs remembered between two passes.
- `unkept` is the stirs the water took that no kept save holds yet. If
  another session's pool is taken up before they were saved, `stirAgain`
  gives them to that pool: once, not twice.
- In `register.tsx`, `turn.complete` counts only with `agentId` undefined
  and `reason === 'answer'`: a subagent's tools were heard already, and its
  end is not the answer.
- `prompt.submit` is a tap (a ripple), unless the message is a command
  (`e.command`).

### The clock the rules are handed

The rules read no clock. `keepTime(now)` hands them the moment and the zone,
always after whatever time has passed has been let pass. `zoneOfMachine`
gives minutes east of UTC at a moment, summer time included
(`-getTimezoneOffset()`); it is the clock of the machine the hooks run on,
which `docs/real-time-design.md`, section 10 ("Whose clock"), lists as not
yet checked in the app. The third argument of `Game`'s constructor
(`zoneAt`) is there for tests to say another zone.

## 2. Backups

The README says which backups are kept. What the code leaves unsaid:

- `BACKUP_LOOK_MS` = 5 minutes: how often a session looks whether the hourly
  backup is due. Whether it is due is asked of the very list it would be
  added to (`isHourlyDue(kept, now)` inside `keep`), read at that moment, so
  two sessions do not both add one.
- The hourly backup is let go at the first refusal or busy store: another
  session's is as good, and it is looked at again five minutes later. Any
  other backup is of a pool about to be gone (before a load, a spring tide,
  a going back), so it is tried again, `PLAY_TRIES` times.
- `remember(why, now)` copies the pool before a change that undoes a great
  deal; the copy is kept only once the change itself is saved
  (`keepBefore`). `springTide` drops the copy when the tide gained nothing.
- A backup's `why` is one of `'load'`, `'spring'`, `'restore'` and `HOURLY`
  (from `application/backups.js`). Each must have a text `backup_<why>` in
  `text.js`; no type holds that.
- `listed` remembers when each backup last listed was made, in the order
  shown. `/tidepool restore 2` means the second of the list the person saw,
  even if a backup was kept since. If nothing was listed yet,
  `backupNumbered` lists first. It answers `undefined` for no such backup and
  `null` for a store that cannot be read now; `register.tsx` tells the two
  apart (`backupWhich`, `backupBusy`).
- `restore` puts the pool back as it stood with nothing owed (`standAt`):
  nobody was away from it meanwhile, and no high water since it was kept is
  counted. `docs/real-time-design.md`, section 4, has why (a month-old
  backup once handed out all three tide deeds).

## 3. Texts that are found by name

`game.ts` builds text keys from data. None of these is held by a type; a
key that is missing shows as the key itself.

| In the code                           | Key in `text.js`                                 |
| ------------------------------------- | ------------------------------------------------ |
| a species, visitor or habitat id      | the id itself (`t(id)`), `h_<habitat>`           |
| an upgrade, an ornament               | `up_<id>`, `d_<id>`                              |
| a deed                                | `ach_<kind>`                                     |
| a backup's `why`                      | `backup_<why>`                                   |
| a `note` event                        | its `id` is the key: a note is named by its text |
| the pane's tabs (`TAB_TEXT`)          | `fold`, `tabNest`, `tabPearl`, `tabDecor`, …     |
| `/tidepool backdrop` (`register.tsx`) | `backdropSmooth`, `backdropClassic`              |

Three texts are longer than a toast and are cut by line: `habBody` gives its
first line, `dailyBody` and `springBody` their first two, joined by a space
(`TOAST_LINES` and `toastOf` in `game.ts`).
Whoever edits those texts must keep the lines a toast needs first.

The event names `describe` switches on (`eggLaid`, `residentReady`,
`residentMolted`, `slotOpened`, `residentAsleep`, `bloom`, `peak`,
`visitorArrived`, `achievement`, `habitatOpened`, `note`) and the names in
`NEWS` are the session's (`application/session.js`); `GameEvent` types them
as plain strings, so a renamed event is silently no longer told. `peak` is
told when the tide has just come in, when what the shore makes is at its
best, with the reef's text on the reef and the tide's multiplier in it.

The command's description and the "still filling" answer in `register.tsx`,
the backdrop's `alt`, and the pane's `…` are English only, written in the
hook and not in `text.js`. (The standing rule is that all user text is in
`text.js` in both languages; these four are the exceptions as the code
stands.)

## 4. The pane

### Why the pool is a frame, twice over

Seen in the app (no version noted in the code): the app draws the pane
afresh every second and makes a new **image** each time, which starts the
picture's own motion over; it keeps a **frame** (`<Svg isInteractive>`)
whose source has not changed, for as long as the boxes round it stay the
same. So the pane's pool is a frame, and everything about `renderPool` and
`panePictures` follows from keeping its source and its surroundings the
same:

- The pool has two places, one over the other, both always there (keys
  `pool-0` and `pool-1`, each in an absolutely placed box). A pool that
  looks new loads in the free place while the old picture still shows. A
  frame is blank while it loads: shown alone, the pool would blink at every
  purchase.
- `HANDOVER_MS` = 1500: how long the picture before stays beside the new
  one. The app does not say when a frame has loaded, so this is a generous
  guess, not a measured time. While one hands over to the other, a newer
  look waits its turn.
- `UNSEEN_MS` = 5000: the pane is drawn every second, so one not asked for
  this long is not on show (it was shut). No picture is then on show to hand
  over from, and both places are emptied. The gap is taken as an absolute
  value, so a clock set back counts too; `HANDOVER_MS` is measured so too.
- `POOL_HEIGHT_HOLDER` is an empty picture that holds the pool's height in the layout,
  since the two places lie over it and take no room themselves.
- What was just done (the rings, figures and hearts) lies over both as a
  picture of its own (key `done`), so that showing it does not start the
  pool again.
- A frame takes the size it is given, and the picture fills it and is
  cropped: every picture's root says `preserveAspectRatio="xMidYMax slice"`,
  which keeps the pool's floor in view whatever the shape. The effects'
  picture uses the very same frame so that each mark lies where the thing
  was done.
- `MOST_POOL_WIDTH_PX` = 4096: as wide as a picture may be asked for; the pane holds
  it to its own width. `POOL_HEIGHT_PX` = 300 and `GLANCE_HEIGHT_PX` = 150
  pixels: the pool in the pane, and in its small seat.

The picture's key (`panePictures`) starts with the language: the picture's
`alt` is read out in the player's language, so the language is part of how
it "looks".

### Sizes and limits

- `PANE_PICTURE` = 640 by 400 units, at most 120,000 characters
  (`SAFE_SVG_SOURCE_LENGTH`, which `STAGE_PICTURE` takes too): "as many
  characters as an SVG element is safely given". The app's own most is
  131,072 (`SVG_SOURCE_LIMIT`, the `limit` of `STAGE_COVER`). Each is
  counted as the app counts a still, its self-closed tags spelled out
  (`stillLengthOf`, `docs/decisions/stage.md`).
- `PORTRAIT_SIZE` = 40 pixels: the side of a creature's portrait beside its
  name. A resident's face on its page is twice that. A portrait is drawn in
  88 units (`ICON88` in `pool_picture.js`).
- `EFFECTS_KEPT` = 24: a run of taps leaves only its last few marks.
- A mark's `born` is in seconds, on the clock `doneAt` keeps; `heart` is a
  heart's size. How long a mark lasts in the pane is `EFFECT_SLOWNESS`
  (`docs/decisions/stage.md`, section 13).
- `MOST_AHEAD_S` = 10: the furthest on from the pool's own moment
  (`state.wall`) a picture is taken to be. The pool's time passes once a
  second, and a picture painted between two passes, or for a moment to come,
  shows a resident's meal as far along as it is then (`aheadAt`,
  `presenter/meal.js`). Past ten seconds the pool's time has stopped passing,
  and meals are shown as they were left.

### What the host tells the pane (`PaneHost`)

- `isGlance`: the pane is in its small seat (its `placement` is `'widget'`),
  where only the pool, the count and the next step fit.
- `hasPictures`: false on a terminal (`e.surface === 'terminal'`), which
  shows no pictures; the pool and the portraits are left out.
- `now`: the moment of this drawing; a new picture moves on from it.
- `act(change)`: clears `word`, runs the change through `play` in its turn,
  redraws. Every button goes through it, also those that change only the
  pane (the tab, the buying mode): they too save.
- `savedText` is worked out only while the save page shows.

Small rules the pane keeps: the residents' page is there once the first egg
is; a tab that is not shown falls back to the shop; of the kinds still
unknown only the next one gets a line; `nestPick` (the resident the page
shows, by uid, the first where it is gone) and `releasing` (the resident
whose return to the sea is being asked about, or `''`) are this pane's own
and are not saved; an ornament is set down at random within 0.08 to 0.92
across and 0.15 to 0.90 down (`ORNAMENT_SPAN` in `game.ts`; the pane has no
dragging); what was bought shows its mark at `RELEASE_SPOT` (a random 0.3 to
0.7 across, 0.9 down) and a tap at `TAP_SPAN`; `shownTabs` leaves the
residents' page out until the first egg (`hud.nest.isShown`);
`nextUnknownOnly` is the one locked kind given a line; "another name" asks
for the name wanted (`shown.nextName`), not "the one after".

### When the pane's picture is painted anew (`pictureKey`)

`docs/decisions/stage.md`, section 13, and `docs/real-time-design.md`,
section 5 ("Pane"), have it whole: `CLOCK_STEP_S`, `RAIN_STEPS`, the
visitor's place, a resident's part of the key and the meal's `~`. To add:
`WORRIED_BELOW` = 0.6 is why a kind's part of the key carries a `-` when it is
not content: below it a creature looks worried, which is a drawing of its
own.

## 5. The look and the sound (`look.ts`)

- `BASE_LOOK` is the colours and the backdrop: what every version of the app
  can show. `FULL_LOOK` adds the style and the sound, which an older app may
  refuse: `register.tsx` tries the full look and falls back to the base one,
  logging why.
- `UNPAINTABLE_WARNING` is the first problem `makeColors` reports that starts with
  `Desktop won't paint` (`PAINT_REFUSAL`); it is shown as a toast at the start. The match is on
  those words, which are `hooks/make-colors.js`'s (a file that is not to be
  edited).
- The glass over the backdrop (`GLASS`) is blur 8, opacity 0.74.
  `docs/real-time-design.md`, section 10, reckons the night's readability
  from that 0.74.
- What the style and the sound are meant to be: the user's message is
  written on sand, with one corner square like a speech bubble
  (`SAND_SPEECH_BUBBLE`). The ambience is surf that swells and falls
  (`SURF`: brown noise, a slow tremolo), a little hiss (`HISS`: pink noise,
  highpassed), and a bubble now and then (`BUBBLES`: scattered high sine
  notes). By day the look is a shallow lagoon; by night the same
  water after dark.
- `BACKDROP_SCENE` = `'tide-pool'` is the name the backdrop is drawn under;
  the `ui.render` hook answers only for that scene. The pane's id (`PANE`)
  happens to be the same word.

## 6. The classic backdrop, and what both backdrops share

### The two atoms

`gameSecond` (store key `beat`) moves once a second and whoever draws the
game reads it; `backdropFrame` (store key `frame`) moves ten times a second
(`BACKDROP_FRAME_MS`) and whoever draws the backdrop reads it. Each render
hook reads its atom (`read($, gameSecond)`, `read($, backdropFrame)`), and
moving the atom is how the hook has its picture drawn again (`redraw` moves
`gameSecond`). `types/index.d.ts` declares both under
the plugin name `little-tide-pool`, and `register.tsx` names the same
plugin, keys and shapes (`beat-1`, `frame-1`) again: three places that must
agree.

### Which backdrop is drawn

- Only on the desktop and on a phone (`e.surface`); any other surface is
  passed on.
- The stage is drawn only on the desktop with `backdrop === 'smooth'`. A
  phone always gets the classic picture.
- `/tidepool backdrop` with no word picks the other one. Choosing either
  calls `leaveStage`: the stage starts afresh each time it is come to. The
  choice is kept in the store; if the store refuses, the answer says the
  choice holds for this session only (`backdropUnkept`).
- `classic` exists for a GPU that plays no shader. No hook can tell whether
  the app plays the shader (Reduce Motion, a GPU too slow). Where it does
  not, the cover is taken off all the same and leaves the pool with nobody
  in it and the den at its foot, lit as at midday with the tide out whatever
  the hour. That is why the choice is the person's (README).

### The classic picture

- `BACKDROP_PICTURE` is the stage's size (`PICTURE`, 800 by 500, the size the
  stage's shader reads at, so that the cover over a stage picture is this
  very picture), calm, still, at most 100,000 characters. Why 100,000 and not
  more: the app writes a backdrop out again at greater length wherever it
  shows it still, and that longer text must stay within what an SVG element
  may hold.
- Why still pictures: a picture that moves by itself is drawn afresh at
  every frame the screen shows, the whole window of it, on the thread the
  app answers typing on. Ten still pictures a second cost about half as
  much (README).
- `BACKDROP_FRAME_MS` = 100: ten a second, as often as the engine redraws a
  backdrop. `backdropPicture` keeps the last one by its tenth of a second,
  so several asks in one tenth paint once.
- It is handed as an image, not a frame (no `isInteractive`): the app draws
  an image for less.
- Each still picture carries fading copies of what moves (`TRAIL`,
  `docs/decisions/stage.md`, section 12).
- The painter is handed the time wrapped to `TM_SPAN` = 4096 seconds
  (`pictureTime`), as the stage's is, because a stage's cover shows this
  very picture and the stage's dots can say no more. Once in that span (68
  minutes) the scenery skips. The pane's pictures are handed the whole time
  and do not skip: their marks are born by the clock.

## 7. The stage: when a picture is painted, and under what

`docs/gpu-scenery-design.md`, section 9, is the full account of the cover
and of the away rule, with every measurement and with what is still not
known (the hidden or minimised window above all). This section is an index
from the constants in `game.ts` to it, and adds what it lacks.

| Constant                | Value        | What it is, and where the why is                                                                                                                                                                                          |
| ----------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STAGE_SETTLE_MS`       | 1500         | creatures must have looked different this long before a new picture, so a run of changes makes one                                                                                                                        |
| `STAGE_WANTS_MS`        | 10000        | the same for a want's bubble alone (section 7 there)                                                                                                                                                                      |
| `STAGE_FEWER_MS`        | 5 min        | the same for a kind shown fewer and nothing else, as after a meal, counted from the first such change, so the meals of a while make one picture (section 8 there)                                                         |
| `STAGE_FEWEST_MS`       | 5000         | no picture sooner than this after the last. **Must stay longer than `STAGE_COVER_S`**, or a picture would come while a cover shows                                                                                        |
| `STAGE_AHEAD_MS`        | 1000         | a picture with no cover says a moment this far on. An allowance kept from 0.5.0, **not measured** (section 9 there, "The moment the cover shows")                                                                         |
| `STAGE_COVER_S`         | 2.2          | how long a starting picture lies under its cover. Measured with a probe mod: 1.5 to 2.0 s before a shader first draws; watched in the app after 0.5.3 (section 9 there)                                                   |
| `STAGE_COVER`           | 0, 131072    | `lead` (`COVER_LEAD_S`): the cover shows the picture's own moment, since that moment is the one the cover comes off at. `limit` (`SVG_SOURCE_LIMIT`): the most characters the app takes an Svg's source in, cover and all |
| `LEAST_STAGE_AWAY_MS`   | 500          | the least a stage may go unasked before it counts as away; 3000 up to 0.5.3, one second tried and left (section 9 there)                                                                                                  |
| `MOST_STAGE_AWAY_MS`    | 3000         | the same while the app is still taking up a new picture (some 70,000 characters, a shader to start; seen under 0.6.0), and the most it is ever                                                                            |
| `STAGE_AWAY_GAPS`       | 2.5          | away after this many of the gaps the app has been keeping. Measured in 0.6.3 through `watch`: 21 asks in ten seconds, gaps of 510 to 570 ms                                                                               |
| `STAGE_GAP_MEAN_WEIGHT` | 0.2          | how much of the usual gap the newest one makes up (a running mean); not in the other docs, and no reason for 0.2 was written. Only a gap kept while the stage showed is counted                                           |
| `STAGE_DRIFT_S`         | 8            | the picture is painted anew once the player's clock and the shader's count are this far apart (section 10 there)                                                                                                          |
| `STAGE_DRIFT_FEWEST_MS` | 60 s         | for drift alone, no sooner than this after the last such: a light a little out of step does no harm, and a pool starting over every few seconds would                                                                     |
| `STAGE_LONGEST_MS`      | 60 min       | the GPU counts seconds in 32-bit numbers that grow coarse after hours (`docs/real-time-design.md`)                                                                                                                        |
| `STAGE_PICTURE`         | limit 120000 | the stage's own picture; the cover takes what is left of 131,072                                                                                                                                                          |

What the other docs do not say, or say less plainly:

- **The comments had a stale number.** They said the stage is asked ten
  times a second. The hook moves `frame` ten times a second; the desktop app
  was measured (0.6.3) to ask about twice a second. Anything reckoned from
  "a tenth of a second between asks" (for instance "hidden for under about
  four tenths of a second", or "half a second is five asks missed") dates
  from before that measurement. The comment on `LEAST_STAGE_AWAY_MS` in
  `test/stage.test.ts` said "ten times a second"; it went with the comments.
- **`isStageSteady`.** (`distrustAskGapsAfterNewPicture` sets it false when
  the source changes: the app is slow to take up a new picture, 0.6.2.) True once two asks have come within the steady limit
  of each other since the last new source. Any new source sets it false, and
  that includes the same picture handed without its cover: the app has work
  to do before it asks again. While it is false the away limit is
  `MOST_STAGE_AWAY_MS`.
- **`noteStageAsk`** (with `isStageComeBackTo`, the one place the away rule
  is written, which `stageScene` uses too, and `updateUsualAskGap`) works out the gap since the last ask, whether the
  stage was away, and keeps the usual gap and `isStageSteady` up to date,
  in that order: the steady test uses the usual gap as it stood before this
  gap is taken into it.
- **The steady limit** (`stageSteadyMs`) is `STAGE_AWAY_GAPS` times the
  usual gap (`stageUsualGap`, null until one gap is kept), at least
  `LEAST_STAGE_AWAY_MS`, at most `MOST_STAGE_AWAY_MS`. `stageAwayMs` is that limit
  when steady, `MOST_STAGE_AWAY_MS` when not.
- **`played`** adds each gap up to the away limit in force (`msPlayedOfGap`), not up to half a
  second (section 9 there says why). A longer gap is time the shader did not
  play; `stageScene` forgets the picture there, and the count with it.
- **`stageScene` before `stagePicture`.** `stageScene` is the one the hook
  calls. It calls `leaveStage` when the stage was away, then `stagePicture`,
  which works the gap out again by itself. `stagePicture` alone does not
  forget which shader file plays.
- **A start lets the pool's time pass first** (`passBeforeStart` in
  `stagePictureOf` (with `advanceKeptStage`, `isStageAdrift`, `noteLookWaiting`, `isKeptUntilSettled`, `paintCoveredStage` and `paintStageOnShow`)), as a pass of the clock would. After a long while with
  no pass (the machine asleep) the pool is not where the wall clock would
  have it, and a picture painted before the pass that finds that out would
  be followed at once by another. What the pass has to tell goes to
  `untold`.
- **A stage come back to with changed creatures** paints at once: no
  settling, no `STAGE_FEWEST_MS`.
- **One meal after another** is waited for from the first: a new "fewer"
  look keeps the `since` of the "fewer" look it replaces. A want's bubble
  alone is not worth a pause so soon, and a meal alone still less: that is
  the order of `STAGE_SETTLE_MS`, `STAGE_WANTS_MS`, `STAGE_FEWER_MS`, and
  `settleMsFor` picks one of them for a change.
- **A clock set back** counts from where it now is: `kept.since`,
  `stageDriftAt` and `stageWaiting.since` are each pulled back to `now`.
- **How long the pool has been awake** (`awakeMs`): null while the cover is
  on, nought at the ask that takes it off, and from there the sum of the gaps
  between asks (as `played`), kept from picture to picture until the next
  start. A sum and not a moment of the wall clock, so that a clock set back
  does not have a pool long awake wake again at its next picture. A
  picture painted on show (`paintStageOnShow`) is told how long its pool has
  been awake at its moment; one that starts the stage (`paintCoveredStage`)
  always wakes. `docs/decisions/stage.md`, section 16, says what for.
- **Which file plays.** `playingShaderCover` is the cover the playing shader
  declares (one of `COVERS`, which says which file it is). The first
  picture's need picks it; it plays on until a picture needs more
  (`needsLargerShader`); that
  picture starts the larger file under a cover, as a first one does. It
  never goes back to a smaller file while the stage shows. Were none
  playing, `stageScene` would answer the largest of `COVERS`.
- **The rates are worked out once** for `castKey` and `wantsIn` in each ask,
  because the stage is asked several times a second.
- **`poolClock`** is the player's own clock in seconds, the moment as their
  clock has it, not wrapped to a day. It is what the shader's count is held
  against; the two come apart only where the machine's clock is set or its
  zone changes.
- **The bloom** is no part of the stage's picture. `stageScene` says whether
  the pool is in bloom and the hook sends it as the shader's one value
  (`values = {bloom: 0 or 1}`), which the app eases.

### Contracts between the stage's files that no type holds

- `register.tsx` picks the shader file by `cover <= 0.5`, `cover <= 1`, else
  the last, and writes the three module paths out whole, in three `Shader`
  elements: the types file (`ShaderProps.module`) requires the path as a
  string literal in the element itself, so a table of paths would leave the
  Svg without its shader. For the same reason the atoms name the plugin
  `'little-tide-pool'` as a literal in each `atom(...)` call: `plugin
validate` refuses an atom whose plugin is a const. Those thresholds
  and files must match `COVERS` = `[0.5, 1, 2]` in `stage.js` and the files
  `tools/stage_shaders.js` writes. The file that declares least is chosen
  because the app draws the picture the sharper for it.
- `register.tsx` tells `countBackdrop` whether a picture is covered by
  looking for the text `id="pool-cover"` in it (`COVER_MARK`). That text is
  `COVER_ID` in `pool_picture.js`, written a second time.
- `BACKDROP_PICTURE`, `PANE_PICTURE`, `STAGE_PICTURE`, `STAGE_COVER`, the
  limits (`SVG_SOURCE_LIMIT`, `SAFE_SVG_SOURCE_LENGTH`,
  `BACKDROP_SOURCE_LIMIT`), `COVER_LEAD_S`, `STAGE_COVER_S` and
  `STAGE_AHEAD_MS` are in `src/adapter/claude/picture_options.js` (plain
  JavaScript, so node, the tools and the tests import them; `game.ts` itself
  imports `claude-code` and cannot be). `game.ts`, `tools/shader_cpu/pictures.js`,
  `tools/harness/golden.js` and the tests take them from there; a check in
  `test/session.test.js` holds `SVG_SOURCE_LIMIT` to the 131072 characters the
  types file gives an `Svg`'s `source`.
- `test/stage.test.ts` keeps its own `LEAST_STAGE_AWAY_MS` (500); the
  cover's time, the lead and the picture options it imports from
  `src/adapter/claude/picture_options.js`.
- `MEALS_AHEAD_S` = 3700 in `stage.js` is `STAGE_LONGEST_MS` (3600 s) with
  room to spare: the meals of that long are told in one picture. Raise one
  and the other must follow.
- The shader repeats `stage.js`'s numbers; tests hold them equal
  (`docs/decisions/stage.md`, section 2).

## 8. The account of asks (`store_watch.ts`)

What is seen in the app and not in any test is found out from this: a short
account, written to the store under `watch`, where it can be read back from
outside the app. It was added in 0.6.3 to find out why the stage showed as
stills, and it found the half-second gaps (section 7 above). It stays for
the next time.

- `STRETCH_MS` = 10000: a stretch of asks is closed and written at the first
  ask that comes ten seconds or more after the stretch began. There is no
  timer: where nothing asks, nothing is written.
- 18 stretches are kept (`KEPT_STRETCHES`): the last three
  minutes.
- `GAP_BOUNDS_MS` = 150, 500, 3000 ms and beyond: the gaps between asks are counted
  in those four bins, by their upper bound. (This page's reading, not a
  comment's: the bounds sit beside the frame's 100 ms, `LEAST_STAGE_AWAY_MS` and
  `MOST_STAGE_AWAY_MS`.) The module's first ask counts no gap; after that a
  gap is counted in the stretch it ends in.
- Each stretch holds: `from` and `until`; `asks`; `gaps`; the `longest`
  gap; `pictures`, how often the source handed differed from the one before;
  `covered`, how many of those lay under a cover; `drawn`, a count by name;
  and `bytes`, the length of the last source.
- The name under `drawn` is made in `register.tsx`: `desktop stage 0.5` (the
  surface, `stage`, the cover the shader declares), or `desktop classic`,
  `mobile smooth` (the surface and the backdrop chosen; a phone draws the
  classic picture whatever is chosen).
- A write that fails is dropped without a word.
- The counts live in the module (`stretchNow`, `lastAskedAtMs`, `sourceNow`,
  `kept`): one session, one module. They are not reset with the game.

## 9. The stage's pictures: what `docs/decisions/stage.md` lacks

- **255 means nobody** (`NOBODY`) in a meal's third dot, which gives 8 bits
  each to who eats and the two it takes. So `MOST_CREATURES` (240) must stay
  under 255.
- **A meal with one prey names it twice.**
- **The names of drawings and of shared parts.** A kind's drawing is named by
  its key (`id`, `id-sad`, `r-<form>`, `r-<form>-z`, `w-<eats>`, `g-<id>`).
  Names made for shared shapes, gradients, clips and motion groups (`s`, `g`,
  `c`, `m` and a number in base 36, from `nextId`) have no hyphen; nothing
  checks that the two kinds of name never meet.
- **`DETAILS`**, from the whole picture down to a sketch: `density` 1, 0.8,
  0.6, 0.45, 0.35, 0.2, 0.08 (how much of the crowd is drawn; 1 is all the
  web page would) with `growth` capped at no cap, 8, 4, 2, 0, 0, 0 (how
  overgrown the scene is). The stage's detail is never lowered to make room
  for its cover.
- **Units of `poolPicture`'s options.** `width`, `height`: the picture's own
  units. `time`: seconds, on any clock that keeps running. `limit`,
  `covered.limit`: characters. `at`: milliseconds. `zone`: minutes east of
  UTC. `covered.lead`, `ahead`: seconds. `tideLevel`: 0 at low water to 1 at
  high.
- **`NOTHING_PASSING` and `NOBODY_PASSING`.** Beside `t: -9` and `washSeconds: -1`,
  `nextHeart: Infinity` means "never" to the painter. None of the values is
  meant as a number.
- **`spotsIn`** gives places in the pane's picture for the marks: `water`
  takes two shares from 0 to 1, across the water and down it; `resident`
  takes a moment in seconds; `heart` is the heart that answers a greeting at
  a spot. A resident with no place of its own is answered at the middle of
  the water. (`game.ts` sends a resident back to the sea from `water(0.3 to
0.7, 0.9)`; no reason was written for those shares.)
- **`effectsPicture`'s `time`** is on the clock the effects were born by, so
  the pane hands the whole time, not `pictureTime`.
- **`prefers-reduced-motion`** in `MOTION_STYLE` (`svg_motion.js`) lists the
  classes by hand (`.s,.w,.f,.g,.l,.o,.h,.e,.j,.k,.p,.c`): it must name every
  class the style animates, or a class added and not listed moves for one
  who asked for no motion.

## 10. `SvgContext`: a canvas that writes SVG (`svg_context.js`)

It answers the calls the game's painter makes and nothing more, so that the
picture a browser canvas shows can be handed to a surface that only takes
markup. A painter that begins to call something new on its canvas must be
given it here, and in `ExtentContext` if a creature's drawing calls it.

Most of the file exists to keep a picture short, since every picture has a
limit in characters:

- `MIN_SHARED_LENGTH` = 40: a group of marks that comes twice is written once and
  referred to, unless it is shorter than this: such a group costs more to
  share than to repeat.
- A speck is written as a dot: a line of no length with round ends, as wide
  as the line. It takes fewer letters and can share one path with the
  specks beside it. `DOT_RADIUS` = 1.6: neither radius over this.
  `DOT_ROUNDNESS` = 0.35: a dot is a circle, so the two radii may differ by
  no more. `DOT_WIDTH_FROM` = 1.5: a speck narrower stays a shape, since so
  fine a dot comes out faint. And only where nothing scales the drawing:
  there a speck is a pixel or two of texture, while in a drawing that is
  stamped at other sizes it is an eye or a cheek, and keeps its shape.
- Dots in a row that are painted alike become one path, whatever order the
  colours came in: they are too small for the order to show.
- `MIN_RUN` = 3: marks in a row painted alike say their paint once, on a
  group, from three on; fewer say it each.
- Marks that share a transform share one group.
- A shape filled and then outlined is one element, unless either is
  see-through or blended: as one element it would no longer show the fill
  through the outline.
- `ROOT_ATTRIBUTES` (`fill="none"`, round line caps and joins) is what every
  mark is taken to have unless it says otherwise. The picture's root element
  must carry the same; `compose` in `pool_picture.js` writes it there. A
  round cap or join is therefore never written, nor a cap on a shape with no
  ends or a join on one with no corners.
- Numbers: whole units where nothing scales the drawing, tenths where
  something does; a transform to three places (a stamp may be scaled, and
  may sit between pixels), and written as a move and a scaling where
  nothing turns or leans, which says the same shorter; opacity to a
  hundredth. A path is shortened from the numbers as already rounded, so
  nothing drifts.
- A whole circle or ellipse is written as one (half the letters). An arc
  cannot close on itself in SVG, so one goes round in pieces of at most half
  a turn.
- Gradients that read alike are one gradient: two that read alike paint
  alike. A stop at the start says no offset, and the end is written `1`. A
  gradient's id is set once it is used.
- The canvas's `'lighter'` is written as `mix-blend-mode:screen`. The stage's
  shader imitates exactly that (`shineOf`, `docs/decisions/stage.md`,
  section 8), and a test reads these lines of code.
- Text with no weight in its font is written at weight 800, and at size 12
  where the font says none.
- Transforms are composed as canvas composes them (`composeTransforms(m, n)` in `transform.js` is
  m × n), each a `[a, b, c, d, e, f]`.

The layers and copies:

- `layer()` is a blank context whose marks join this picture; laying it down
  (`drawImage(layer)`) is drawing a canvas onto a canvas. Layers share one `SvgDocument`: the ids,
  the kept drawings, the shared groups and the gradients.
- `sequel()` is a blank context for a picture laid inside one already
  written: its ids go on from the first's, it may stamp what the first keeps
  and copy its groups, and its definitions are its own, so the first stays
  letter for letter as it was. The first must have been written (`body`)
  before.
- `body()` before `defs()`: writing the body settles which shapes are shared
  (`docs/decisions/stage.md`, section 5).
- `define(id, draw)` keeps a drawing in the definitions, painted on a blank
  layer, and answers whether it was new. `use` stamps a kept drawing under the context's transform.
  `copy` stamps a group in the body where it stands, whatever the context's
  transform: what the group holds was placed as it was painted. The extra
  attributes either takes (how the copy moves, say) each begin with a
  space, as `open`'s do.

The small writers: `num` never writes `-0`, and with its second argument
writes whole numbers (`isWhole`); `withoutLeadingZero` drops the zero before a decimal point;
`shortestColor` writes a colour in as few letters as SVG allows (`#aabbcc` as
`#abc`, and `#aabbccdd` as `#abcd`, only where that keeps every bit); in a
row of numbers a minus sign parts two well enough, so no space is written
before one. `shortenPath` takes path data as the context writes it (M, L, Q,
C, A and Z with numbers as they stand, h and v measured from the pen),
measures each segment from where the last ended when that is shorter, says
only how far a level or upright line goes, and does not name again a
command that comes again.

A `Mark` is a mark on its way to being an element: `shape`, the element
without its paint (a dot has none, and `dot` is its path data instead);
`fill`; `stroke`; `look`, the opacity and blending.

## 11. `ExtentContext`: a canvas that only measures (`extent.js`)

It paints nothing and keeps the farthest points each path and stroke reach,
so that the atlas in the stage's den can give each kind's one drawing room
of its own. It takes what `art.js` and `resident_art.js` ask of a canvas.

- `CURVE_STEPS` = 12 points along each curve, `ARC_STEPS` = 48 steps along
  each arc whatever its span (the old comment said "round a whole turn", but
  the code divides the arc's own span by 48): how finely a shape is
  followed.
- A clip is not followed, so it may find a little more than shows.
- What is painted at an alpha of 0.001 or less (`UNSEEN_ALPHA`) is not
  counted.
- A stroke reaches half its width further, scaled by the transform.
- Text and gradients measure nothing.
- The drawing is painted about its own foot; the answer is how far it reaches
  from the foot (`left`, `top`, `right`, `bottom`), x to the right and y
  down, and all zeros for a drawing that paints nothing.
- Its transform is `[a, b, c, d, e, f]`, and `composeTransforms(m, n)`
  (`transform.js`, shared with `svg_context.js`) is m after n.

## 12. The web page's own infrastructure

- `local_save.js`: reading and writing may throw where storage is blocked,
  as in an iframe; a read then gives `null` and a write `false`.
- `music.js`: nothing is loaded; a slow lo-fi loop and a bed of surf and
  hiss are made on the spot with Web Audio.
  - `setMusic` must be called from a click: browsers only let sound begin
    there.
  - `BPM` = 72; a step is a sixteenth note. `SWING_S` = 0.035 s: the off-beats
    drag a little.
  - `CHORDS` are Fmaj7, Em7, Dm9, Cmaj7 as MIDI notes: the root for the
    bass, the voicing for the keys, rolled from the bottom up. `C_MAJOR_PENTATONIC` is C
    major pentatonic, for the wandering line on top.
  - Every eighth bar (`isDrumRestBar`, `BARS_PER_DRUM_REST` = 8) the drums sit
    out. A slow wobble on
    every voice is tape that does not quite hold its speed; the short random
    clicks are dust on the record.
  - `setNight(k)`, 0 by day to 1 at night: after dark the top end is rolled
    off (the lowpass from `DAY_CUTOFF_HZ` = 3600 Hz down by
    `NIGHT_CUTOFF_DROP_HZ` = 1700).
  - After a pause the beat is picked up from now, not caught up.

## 13. Shapes that were written only in comments

The `.js` files of the stage said the shape of their data in JSDoc
(`@typedef`, `@param`). With the comments gone the code no longer says them,
so they are here, until the files say them in types of their own.

### In `stage.js`

- **`Creature`**, a creature as the dots keep it: `x`, `y` where it stood at
  low tide; `rise`, how much higher it stands at high tide; `kind`, which
  drawing, by its place in the atlas; `flags`; `scale`; then its first
  motion `aRange`, `aAngle`, `aRate` and its second `bRange`, `bAngle`,
  `bRate` (a range, where in its swing it was in radians, radians a second).
- **What the painter put down** (`creatureOf`'s `put`): `x`, `y`, `scale`,
  `dir` (which way it faces) and `said` (how it moves, below). It faces back
  if exactly one of `dir` and `scale` is negative. One that hops is marked
  so only if it also swings across.
- **`Cell`**, one kind in the atlas: `key`; `footX`, `footY`, its foot in
  the copy on black; `left`, `top`, `right`, `bottom`, how far the drawing
  reaches from the foot as it stands, in the picture's units; `scale`, how
  much larger than its own size it is kept; `turned`.
- **`Kind`**, one kind before it is packed: `key`; `box`, how far it reaches
  from its foot at its own size; `largest`, the largest it is drawn in the
  pool.
- **`Den`**: `share`; `cells`; `left`, `right`; `atlasLeft`, `atlasWidth`;
  `whiteOffset`; `dotCount` (header and the last check included).
- **`Meals`**, one resident's meals: `column`, which creature it is (its
  place among the creatures); `prey`, the creatures its bites take in turn;
  `first`, the first bite in seconds after the picture's moment; `every`,
  seconds from bite to bite; `meals`, how many bites keep that beat.
  `mealDots(null)` is for a resident with none.
- **`stageDots`'s `pool`**: `day` and `sea` in seconds (`clock.js`'s
  `secondsIntoDay` and `secondsSinceLowWater`), `time` the painter's clock, `isReef`.
- **`motionAt`** answers the creature's foot `x`, `y`; `across`, how wide it
  is drawn, -1 (facing back) to 1 (facing on); `long`, how much longer than
  tall (a stretch); `lean` about its foot, in radians. Its `t` is seconds
  since the picture's moment, its `level` 0 at low tide to 1 at high.
- **`mealAt(meal, t, lead)`**: `lead` is how long before a bite the resident
  sets off; it answers which prey and how many seconds from the bite.

### What the painter says of a motion (`said`, and `mark`'s argument)

Read by `stage.js`, `pool_picture.js` and `svg_motion.js`; made by the
painter (`presenter/pool_painter.js`, `presenter/meal.js`).

- A **swing**: `range` (how far either way), `angle` (where in it, radians),
  `period` (seconds), `at` (how far from its middle it is now).
- A **sweep**, told from a swing by having `done`: `from`, `to`, `period`,
  `done` (the share of it gone by), and `once` for one that does not start
  again.
- A creature's `said`: `x` and `y` (a swing or a sweep each), `turns`,
  `lean` (a swing, in radians), `hop` (`height`, `angle`, `rate`), `wave`
  (`angles`, the two swells), `stretch`, `meal`, `eaten`.
- Scenery's motion: `x`, `y`, `lean` with its `pivot`, or `crumb` (`x`, `y`,
  `period`, `since`).
- A `meal`: `t`, seconds from the bite; `toward`, the side its prey lies on;
  `from`, `to`, `home`, where from where it is painted it sets off, bites
  and comes home to; `hop` (`off`, `down`) for one that walks. An `eaten`:
  `t`.

### What `pool_picture.js` hands the painter

The painter's view takes hooks, and this file fills them:

- `put`, `putResident`, `putWants`, `putGlow`: stand-ins for the painter's
  own `put`, made by `makeStamp(draw, keyOf, low, moves, lift, trail)`.
  `low` is the mood one that is not content is drawn in; `moves` says
  whether it moves as the painter says or stands with fading copies; `lift`
  (`puts`, `kinds`, and `keptInPool` for what stays in the pool) is what the GPU
  is to draw.
- `mark(motion)` opens the groups a piece of scenery moves in, and
  `mark(null)` ends them: the scenery painted between a description and the
  null that ends it moves so. In a still picture the same pair names the
  group and then lays its fading copies.
- `front(isStart)` brackets the foreground; `stills(name)` is called at
  `'sky'`, `'under'` and `'fore'` when a cover is painted, where the still
  layers would be drawn.
- `without` (parts of `SCENERY` to leave out), `waterline` (where the still
  water is cut off straight), `mealsAs`, `ahead`, `wants`.
- `creatureIcon`'s `id` is a species, a visitor, or an ornament as `d_` and
  its id.
- An **`Effect`**, an answer to something done: `kind` (a figure that floats
  up, a heart, or a ring on the water), `x`, `y`, `born` in seconds, and
  `text`, `isBig`, `q` where the kind has them.
