# What the player is told, and the web page: what the comments knew

The code carries no comments. This page holds what the comments of these
files knew that the code cannot say: `src/presenter/text.js`, `translator.js`,
`hud.js`, `next_step.js`, `nest.js`, `book.js`, `time_away.js` and `meal.js`,
and the web page, `src/adapter/web/game.js`, `style.css` and `index.html`.

**How to find a thing here: search this page for the constant's or the
function's name** (`FIRST_SPRING_PEARLS`, `shoreAdvice`, `LOOK_ONLY_CLOCK`). Every number
is given with the name it belongs to. Where another page under `docs/` already
tells a thing in full, this one points to its section and adds only what that
page lacks.

Nothing on this page was measured in the desktop app. Where a figure was
measured at all, it was by `tools/pacing.js` or by a test, and the place says
so; the rest are choices, and the reason for each is given where one was
written down. Where no reason was ever written, the page says that too.

## 1. The layer, and who reads it

The presenter turns the pool into plain values: strings, numbers, booleans. A
screen only has to put them somewhere. Two screens read the same values, the
web page (`src/adapter/web/game.js`) and the Claude mod's pane
(`src/adapter/claude/pane.tsx`), so what is said of a hatching, a molt, a
return or the next step is the same wherever the game is played. That is why
`moltNews`, `readyNews`, `fedNews`, `asleepNews` (`nest.js`) and
`presentTimeAway` (`time_away.js`) live in the presenter and not in an adapter.

The hint and the next step are two lines with two jobs. The hint
(`presentHint` in `hud.js`) says what is going on in the pool; the next step
(`presentNextStep` in `next_step.js`) says what to do about it.

## 2. The words (`text.js`, `translator.js`)

`TEXT` holds every word the game says, once in English (`en`) and once in
Chinese (`zh`). Both the web page and the mod read it. A test in
`test/session.test.js` holds the two tables to the same keys.

### Contracts no type holds

- **A key is looked up without a guard.** `makeTranslator` does
  `TEXT[language()][key].replace(...)`: a key that is missing throws. Every
  key built at run time (below) must therefore exist in both languages.
- **A place for a value is `{0}` to `{9}`, one digit.** The pattern is
  `/\{(\d)\}/g`; a sentence can take ten values and no more, and `{10}` would
  be read as nothing. A value not handed in is written as `undefined`.
- **The translator asks for the language at every call** (it is handed a
  function, not a string), so a change of language needs no new translator.
- **`logo` is not a sentence** but the lines of the title, an array: two lines
  in English, one in Chinese. Only `logoLines` reads it; `t('logo')` would
  throw. The web page draws one line large (font size 168 at y 200) and two
  lines smaller (92 at y 112, 128 at y 232) in a 600 by 280 box.
- **`languageFor`** takes any tag that begins with `zh` as Chinese and
  everything else, an empty tag too, as English. The page's `lang` attribute
  is `zh-Hant` for Chinese: the words are Traditional Chinese.
- **Joiners are words too.** `gap` joins two sentences (a space in English,
  nothing in Chinese), `comma` joins the parts of a list (`, ` and `、`), `and`
  joins two names. Code that joins sentences with a literal space is wrong in
  Chinese.
- **Keys built from ids.** These prefixes are glued to an id in the code, so a
  new id in the rules needs its words in both languages:

  | Key                                                   | Built from                                                                   | Where                    |
  | ----------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------ |
  | the bare id (`algae`, `hermit`)                       | a kind's or a visitor's id                                                   | everywhere               |
  | `f_<id>`, `g_<id>`                                    | a kind's or visitor's fact; what a visitor leaves                            | the book                 |
  | `h_<id>`                                              | a shore (`tide`, `reef`)                                                     | shore buttons, next step |
  | `up_<id>`, `upd_<id>`                                 | a pearl upgrade's name and what it does                                      | `presentPearls`          |
  | `d_<id>`                                              | a piece of decor                                                             | `presentDecor`           |
  | `ach_<kind>`                                          | a deed's kind, with its number as `{0}`                                      | `presentDeeds`           |
  | `stage_<name>`                                        | `R.STAGES`                                                                   | `nest.js`, `book.js`     |
  | `rf_<form>`, `rd_<form>`                              | a resident's form: its name and its note                                     | `nest.js`, `book.js`     |
  | `why_<from>_<to>`                                     | every molt the rules allow, by the two forms                                 | `moltNews`               |
  | `resName0` to `resName11`                             | a default name's number; there are `R.DEFAULT_NAME_COUNT` (12) of them       | `residentName`           |
  | `diet_<diet>`, `portion_<portion>`, `meals_<portion>` | `R.DIETS`, `R.PORTIONS`                                                      | `nest.js`                |
  | `gauge<Measure>`, `how<Measure>`                      | the measure's name with its first letter raised (`gaugeTends`, `howBubbles`) | `presentGauge`           |
  | `backup_<reason>`                                     | why an older save was kept                                                   | the mod's commands       |
  | a note's id (`noteRealTime`, `notePace`)              | a note is named by its text: the session's `note` event carries the key      | both screens             |

  The measures `diet` and `portion` have their own branches in `presentGauge`
  (two counts, and a tie that "goes by what you have set now", `gaugeTie`);
  every other measure is one count against a mark and goes by the built key.

- **The word for residents is theirs alone.** In Chinese the residents are
  住民; `toastNew` ("New arrival") says 新成員 and must not say 住民. A test
  holds it.
- The line `// residents: ...` in the middle of each table only marked where
  the residents' words begin (from `stage_slack` on). It said nothing more.

### Numbers written into sentences

These sentences say a figure in words that the rules hold as a constant. No
test ties most of them. Change the constant and the sentence must be changed
by hand, in both languages.

| Key                                                            | Says                                                              | The rule it must agree with                                                                               |
| -------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `achHead` (the deeds page's `+2%` is built from `S.ACH_BONUS`) | each deed adds 2%                                                 | `sim.ACH_BONUS` 0.02                                                                                      |
| `pearlHead`, `springBody`                                      | each pearl adds 2%                                                | `sim.PEARL_BONUS` 0.02 (`pearls` and `nextRules` are handed it instead)                                   |
| `springBody`                                                   | the shell holds 10 more after each tide                           | `sim.shellRoom`: 20 + 10 for each spring tide ridden                                                      |
| `habBody`                                                      | a second shore lets you own 800 more pearls                       | `PEARL_MAX_PER_EXTRA_SHORE` in `sim.js`, which is **2800**: the sentence is out of date in both languages |
| `dailyBody`                                                    | up to 8 shells a day                                              | `sim.claimDaily`: 1 + a streak of at most 7                                                               |
| `expand`                                                       | +25 room                                                          | `capacity` in `sim.js`: 25 a level                                                                        |
| `bloomOn`, `toastBloom`                                        | bloom is ×2                                                       | `sim.BLOOM_BONUS` 2, before Deep bloom adds to it                                                         |
| `nextAt`, `toastMile`                                          | a milestone doubles                                               | `sim.milestoneMult`                                                                                       |
| `upd_tap`                                                      | 30% more                                                          | `sim.TAP_STEP` 0.3                                                                                        |
| `upd_drift`                                                    | a fifth more                                                      | `sim.DRIFT_STEP` 0.2                                                                                      |
| `upd_room`                                                     | +10 room                                                          | `10 * upLevel(st, 'room')` in `sim.cap`                                                                   |
| `upd_cheap`                                                    | 5% less                                                           | `0.05 * upLevel(st, 'cheap')` in `sim.price`                                                              |
| `upd_tide`                                                     | +0.25×                                                            | `0.25 * upLevel(st, 'tide')`                                                                              |
| `upd_harmony`                                                  | +5% a kind                                                        | `0.05 * upLevel(st, 'harmony')`                                                                           |
| `upd_offline`                                                  | +4 h                                                              | `sim.OFFLINE_CAP_SECONDS`, four hours a level                                                             |
| `upd_auto`, and the next step's order                          | a twentieth of a bubble                                           | `sim.AUTO_SHARE` 0.05                                                                                     |
| `upd_guests`                                                   | a fifth sooner                                                    | the session's visitor waits                                                                               |
| `upd_bloom`                                                    | +0.5×                                                             | `0.5 * upLevel(st, 'bloom')`                                                                              |
| `upd_shells`                                                   | one more shell                                                    | the visitors' shells in `sim.js`                                                                          |
| `backupNone`                                                   | one save is kept every hour                                       | `src/application/backups.js`                                                                              |
| `g_jelly`                                                      | night is about 6:30 in the evening to 5:15 in the morning         | `clock.js`'s night (a test holds the hours; `docs/real-time-design.md` section 9)                         |
| `noteRealTime`                                                 | the tide comes in twice a day                                     | `clock.TIDE_S` 44700                                                                                      |
| `resStageLine`                                                 | `{2}/6`                                                           | `R.STAGES` has six; the card hands in the stage plus one                                                  |
| `howPortion`                                                   | kept lean, it eats half as often                                  | `R.LEAN_EVERY` 2                                                                                          |
| `howBubbles`                                                   | +1, or +2 while the water is stirred                              | `R.STIRRED_BUBBLE` 2                                                                                      |
| `howCare`                                                      | a pet or a feeding is +1                                          | the care gauge in `residents.js`                                                                          |
| `backdropSmooth`, `backdropClassic`                            | thirty times a second; ten pictures a second; narrower than 1.2:1 | the stage and its shader (`docs/gpu-scenery-design.md`); the marks' colours are the shader's              |
| `tendHint`                                                     | nothing: it is handed `CARE_STEP` and `CARE_SECONDS / 60`         | the pattern to follow for the rows above                                                                  |

`habBody` was written when a pool with the reef held 2000 pearls (1200 and
800 more). The pace of weeks made it 4000 (`docs/pacing.md`, "How it was
reached") and the sentence was not moved. It is a fault to mend, and the mend
that lasts is to hand the figure in as a value, as `tendHint` is.

The texts of the tide, the night and the jellyfish, word for word, and why the
reef's keys were renamed: `docs/real-time-design.md` section 9.

## 3. Three ways a length of time is told

There are three, on purpose, and they are not to be merged without looking at
every place they are read.

- **`tideSpanText(t, seconds)`** (`hud.js`), for the tide's bar: whole words,
  `{0} h {1} min`, `{0} min`, or "under a minute". Nothing of the tide is told
  in seconds any more (a test holds that): on real time a tide's good time is
  hours long (the pool's high water is 4 h 8 min, the reef's 5 h 35 min).
- **`minutesText(t, minutes)`** (`translator.js`), for a wait and for time away:
  short units glued on, `2h 5m`, `7m`. It takes **minutes**, not seconds.
- **Two waits in seconds, and the two differ.** `waitInSecondsThenMinutes` in `next_step.js`: a
  wait under 60 seconds is told in seconds (rounded up, never less than 1) and
  a longer one is rounded up to minutes and handed to `minutesText`. In `nest.js`
  `secondsText` is always seconds, for the Pet and Feed buttons, whose waits are
  `R.PET_REST_SECONDS` 60 and `R.FEED_REST_SECONDS` 300 seconds at most: a button with four
  minutes to go reads `Feed one (240s)`.

## 4. The heads-up display (`hud.js`)

- **`COUNTS_AS_FED` 0.999.** A kind counts as fed, and the pool as all fed, from 0.999
  of its food, not from 1. No reason was written down; the share is a
  quotient of floating numbers, and the margin keeps a rounding from showing
  a fed pool as hungry.
- **`wholePercent`** (`whole_percent.js`) floors and holds between 0 and 100:
  a bar never shows 100 until the thing is whole. `hud.js` and `nest.js` share
  it.
- **`presentHarmony`.** The line is empty until there are two kinds
  (`rates.kinds >= 2`): one kind has nobody to be in harmony with. `tone` is
  one of `'bloom'`, `'good'`, `'warn'`, and it is a contract: the web page
  sets it as the chip's CSS class (`#chipHarmony.good`, `.bloom`, `.warn` in
  `style.css`), and the pane tests it against `'warn'`.
- **`presentCycle`.** `progress` is how far through the tide, 0 to 100. Both
  shores do best while the tide is in, the reef for longer; the words are the
  shore's own (`high`/`low`, `reefHigh`/`reefLow`), and `{1}` is what the tide
  is worth to this player (`rates.tideMult`), not a fixed ×1.5.
- **`rate`** is every shore's output together (`sim.everyShore`), since every
  shore gathers into the same nutrients; a card's "each" is the shore stood
  on.
- **`presentCard`.** A locked card names the kind before it in the shore's
  list ("Own a {0} to discover"); the first kind is never locked, so
  `previous` is never missing when it is read.
- **The tend button** tends as many times as the shop buys at once (`mode`: 1,
  10 or `Infinity`), and its label says so: the price of all of them, and
  what they come to together, `(1 + CARE_STEP)^n - 1` as a percentage, since
  each tending is 3% on top of the last. When the nutrients pay for none, the
  label is that of one tending (`tendingsOnLabel`, never under 1;
  `compoundCarePercent` is the sum). The button is
  shown once there is a creature (`tend.isShown`).
- **The follow button** is one press that does what the next step advises,
  while it advises buying. What a press is and why it exists (the idle player
  was short of presses, not of nutrients): `docs/pacing.md`, "How it is
  measured" and "How it was reached". `presentFollowed` tells what a press
  did; a kind never kept before is told first (the last of `done.firsts`),
  and "one is one, with no word to put in the plural" is why the parts read
  `creatures +3`, `tended ×2`.

### The hint's order (`presentHint`)

The first that holds is said:

1. An empty pool: buy the first kind of the shore stood on (algae on the
   pool shore, coral on the reef: `firstKindOfShore`).
2. A visitor can be greeted.
3. A kind is hungry: the hungriest, how fed it is, and what to add.
4. The pool is full and can still grow.
5. A glowing bubble is out.
6. The shell is full.
7. The first spring tide of all is due (`isFirstSpringDue`).
8. With more than `DRAG_HINT_FROM_CREATURES` (3) creatures, for every other
   `HINT_TURN_MS` (20 seconds) of the pool's clock (`isDragHintsTurn`): that
   creatures can be dragged.
9. Otherwise: tap the water.

The 3 and the 20 seconds have no reason written down. They only make the two
resting hints take turns once there is something to drag.

## 5. The next step (`next_step.js`, and the residents' lines in `nest.js`)

### The order, and why it is this one

`nextStep` returns the first of these that has something to say:

1. **A visitor to greet.** Whoever is passing will not wait.
2. **A glowing bubble.** Even with Helpful current: the current only brings
   in the ones nobody caught, and for a twentieth (`sim.AUTO_SHARE`), so
   catching one is still worth telling.
3. **A resident ready to hatch or molt** (`readyStep`): it waits for a hand.
   It comes before the pearls.
4. **What is in hand and unspent, and what is ready to be done**: unspent
   pearls (`pearlStep`), or else the spring tide when it is worth riding
   (`isSpringWorthIt`).
5. **A resident asleep for want of food** that can be woken by buying it some
   (`asleepStep`).
6. **A shore never seen** (`shoreAdvice` with the key `nextShore`).
7. **What the nutrients in hand are best spent on, here** (`bestSpending`):
   room, a tending, or a kind.
8. **Crossing to the other shore** (`shoreAdvice` with `nextCross`), only
   when there is nothing to buy here.
9. **Shells** (`decorStep`): the wait for the next purchase is a moment for
   shells too. A test's case: the turtle's shells wait for a moment with
   nothing to buy, and then the dearest piece they reach is named.
10. **The wait**: for room (`waitForRoomStep`) when the pool is full and room is the
    nearer of the two (it costs no more than the best purchase, or there is
    no purchase); otherwise for the best purchase (`waitForBestStep`).
11. **A resident that sleeps until its food can be had** (`asleepWaitStep`),
    said only when there is nothing better to do.

`''` means there is nothing to say.

In the code each step is a function named for it, tried in order:
`BEFORE_SPENDING` (`visitorWontWait`, `bubbleWorthCatching`,
`residentWaitsForAHand`, `unspentPearlsOrDueSpring`, `wakeSleeperByBuying`),
then `ABOUT_SPENDING` (`shoreNeverSeen`, `bestSpendingHere`, `crossForBetter`,
`shellsWhileWaiting`, `waitForRoomOrBest`, `sleeperWaits`). The spending and
the crossing are weighed (`withSpendingWeighed`, which clones the pool) only
when none of the first five has anything to say.

### The spring tide

- **`FIRST_SPRING_PEARLS` 20.** A spring tide is only named when the shell is
  full, the first one too: a tide washes the pool away, and a full shell is
  the most one tide can bring. A first shell holds 20: the figure is read
  from the rules, `sim.shellRoom({springs: 0})`, so the two cannot part.
- `isFirstSpringDue` counts spring tides ridden (`state.springs`), not pearls
  owned: a pearl a visitor left, spent since, does not make the tide any less
  the first. Near the most pearls there can ever be, the shell is full with
  fewer than its size (`sim.isShellFull`), and the tide is named then too.

### Pearls, and what was done when the rules changed

- **`pearlStep`** names the cheapest upgrade the unspent pearls can buy.
- **`refundStillTold`.** A save from the first rules had pearls given back, the
  shores tended, and the shell it had filled handed over (`state.refund`,
  made in `src/application/save.js`). That is told beside the next step, not
  in place of it, and only until a pearl is spent again
  (`state.spent > refund.spent`) or a spring tide is ridden
  (`state.springs > refund.springs`). A refund with no `springs` recorded is
  never ended by a tide (`?? Infinity`).
- **`justRefundedUpgrades`.** While the refund is told, the upgrades it gave back
  (`refund.ups`) are passed over by `pearlStep`, so the line does not name
  the very thing it just returned; if nothing else can be bought they are
  named after all.
- `refundStep` hands the old bonus as `refund.was`, and today's when it is
  missing.

### Crossing (`shoreAdvice`)

- **`CROSS_WHEN_TIMES_SOONER` 2.** The other shore is crossed to for a creature or for
  room there that pays for itself this many times sooner than anything here.
  Why 2 and not another figure was not written down; what was measured is its
  effect on the pace (`docs/pacing.md`: "one shore's prices move the other's
  days", and "a shore set aside hungry").
- A shore never seen is always worth a look, whatever there is to buy here.
- No crossing is advised while the best thing here is room
  (`spending.isRoom`).
- The other shore is judged **as it would be found on crossing now**: the
  state is cloned (`structuredClone`), switched (`sim.switchTo`), and asked for its own `bestSpending`. That is why `now`
  (milliseconds) is a parameter. It is a whole copy of the pool every time
  the line is made (five times a second on the web page).
- Room there is always a reason; a kind there is one when its payback times
  `CROSS_WHEN_TIMES_SOONER` is under the best payback here (`isWorthCrossingFor`), or when there is nothing
  here at all.
- **Tending is the same on every shore, and so is never a reason to cross**
  (`!buy.isCare`).

### Buying and waiting

- **`decorStep`** names the dearest piece the shells in hand pay for, and of
  equals the later in `sim.DECOR` (`>=` in the fold). Why the dearest and not
  the cheapest, as with pearls, was not written down.
- **`buyStep`** says `nextBuyNew` when the purchase is the first of its kind
  and the kind after it is still locked: buying it brings a new kind.
- **`waitForBestStep`.** `sim.secondsToGather` is the wait through high water and
  low, every shore gathering into the same nutrients (`docs/real-time-design.md`
  sections 6 to 8: the next step's waits go by the tide to come, not by the
  moment's rate). When it is not finite, nothing is coming in, and the line
  says to tap the water for what is short (`nextTap`). A tending's wait is
  always told as a wait.
- **`waitForRoomStep`**: a full pool with nothing to tend can only grow, once it has
  gathered enough. It says nothing at the last level (`sim.MAX_LEVEL`) or
  when nothing is coming in.
- What `bestSpending` and `spendings` weigh (`TENDING_WEIGHT`, `AS_GOOD_WITHIN`) is
  the application's, in `src/application/advice.js`.

### A resident asleep

- **`FOOD_TO_BE_HAD_WITHIN_S` 300** seconds (`isBuyableNowOrSoon`, `cheapestBuyableFood`). Food "is to be had" when the nutrients in
  hand pay for one, or the shores will have gathered the rest within 300
  seconds. A kind that is weeks away is nothing to send anybody for. The
  case it was written for (held by a test): on a young reef a fish eater's
  nearest fish is the clownfish, weeks off; what is named is the shelled kind
  it would make do with meanwhile, and never a clownfish to save weeks for.
- **`wakingFood`**: the cheapest kind to be had on this shore of what the
  resident is set to eat, or failing that of the other food, which it makes
  do with (`docs/residents-eating-design.md`, "Making do").
- `asleepStep` puts `R.SPARE` (30) into the sentence: a resident eats only of
  a kind the pool holds more than 30 of.
- `asleepStep` and `asleepWaitStep` are a pair that never both speak: the
  first when there is something to buy, the second, last of all, when there
  is not.

## 6. The residents' page (`nest.js`) and the book (`book.js`)

- **A form this version does not know** (a save from a newer version of the
  game) is shown, not dropped: `formName`, the status, the stage line and the
  note all say `resUnknown`, the name cannot be edited, and nothing can be
  done to it. Every `isKnown` guard in `presentResident` is for that.
- **A name is a number or a string.** A number is a default name
  (`resName<n>`); a string is the player's own. `nextName` is the default
  after it, round `R.DEFAULT_NAME_COUNT`; from a name of the player's own it is 0.
- **`presentGauge`** returns four strings, all empty when there is nothing
  ahead: `will` (what it will become raised as it is), `gauge` (the count),
  `fork` (which count gives which form), `how` (how to move the count). An
  egg and a form with one road ahead have only `will`.
- **`presentStatus`**: an egg, then full grown, then ready, come before the
  food, so a ready resident is never told as eating. The card says when a
  resident is making do with the other food, and why it sleeps; that is all
  the text a meal gets (`docs/residents-eating-design.md`: no toast and no
  line for a meal).
- **`moltNews`** tells a hatching when the form molted out of is of stage 0,
  and otherwise what it became and what decided it (`why_<from>_<to>`).
- `presentNest`: `slotNext` is empty once every place is open (`R.SLOT_OPENS_AT_STAGE`
  has no further entry); `gift` is told once something has hatched.
- **`presentForms`**: a form is named, and its note shown, only once one has
  been seen; unseen it is `???`. The web page shows the book's Forms tab only
  once there is a first.
- The web page's book (`renderBook` in `game.js`) does not use
  `presentPearls`, `presentDecor` or `presentDeeds`; the pane does. The page
  builds the same lines by itself and adds what the presenter lacks: deeds
  sorted with what is still to do first, and each deed's progress.

## 7. Coming back (`time_away.js`)

`presentTimeAway` returns `null` when nothing was gathered or eaten, which is
not told. Otherwise a title and a sentence a line:

- how long the player was away (`awayMinutes`);
- what the pool gathered. The pool gathers for so long and no longer
  (`sim.OFFLINE_CAP_SECONDS`, and Long nights in the book makes it longer), so when
  the absence was longer than the time paid for (`awayMinutes > minutes`)
  both spans are told, the real one first;
- what the residents ate meanwhile, if anything. A pool that made nothing
  still lost what its residents ate, and tells that alone.

Under a minute away nothing is paid and nothing is said: that is the
session's (`SHORT_ABSENCE_SECONDS`, 60 seconds, in `src/application/session.js`).

## 8. A resident's meal (`meal.js`)

`docs/residents-eating-design.md` tells this file in full: the two designs
and which was built, the table of seconds (`MEAL`, `TURN_HOME_S`, `HOP`), `mealOf`,
`mealPlan`, `regularsOf`, `preyOf`, why a walker hops, and what was looked at.
What that page does not have:

**The contract.** Everything in `meal.js` is told in **seconds about the
bite** (`t`: before it, less than 0), so that a surface that paints each
moment (the web page, the classic backdrop, a cover) and one that is handed
the meals to come and plays them by itself (the pane's picture, the stage's
shader) show the same meal. The stage's shader repeats these figures in its
own source; tests hold the two together.

**Figures the other page does not name:**

| Name                     | Value     | What it is                                                                                                                                                                                            |
| ------------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAST_SEEN_AFTER_BITE_S` | 3.0 s     | `MEAL.regrowAt + MEAL.regrow`: how long after the bite the last of a meal is seen                                                                                                                     |
| `MOUTH`                  | 20        | how far short of its prey's place a resident's own stops, in the painter's units for each unit of its scale: its mouth is at its front                                                                |
| `NARROWEST`              | 0.18      | the narrowest it is drawn while it turns for home, of its own width: it turns through the narrow and never to nothing                                                                                 |
| `CHOMP`, `CHOMPS`        | 0.16, 2   | how much longer and shorter a bite makes it, and how many bites in `MEAL.hold`                                                                                                                        |
| `REGULARS`               | 2         | how many creatures of a kind a resident keeps to. The stage's dots name two creatures (see that page's "two things the stage does not follow"): the two figures go together                           |
| `WALKER_HEIGHT_WEIGHT`   | 3         | how much further off a creature above or below a walker counts than one beside it, since a walker keeps to the floor and the rocks                                                                    |
| `CLEAR_MOUTHS`           | 2         | how far off, in mouths (`CLEAR_MOUTHS * MOUTH * scale`), a creature is to be at the least while another is, so that there is a way to go and be seen going                                            |
| `CRUMBS`                 | 5         | how many crumbs                                                                                                                                                                                       |
| `CRUMB.size`, `least`    | 5.4, 0.5  | a crumb begins at 5.9 and ends at 0.5                                                                                                                                                                 |
| `CRUMB.out`, `up`        | 26, 24    | how far out and up they go over `MEAL.crumbs` seconds; out by the square root of the time, so fast at first                                                                                           |
| `CRUMB.above`            | 6         | how far above the prey's place they start                                                                                                                                                             |
| `CRUMB.flat`             | 0.6       | how much flatter than wide their ring is                                                                                                                                                              |
| `CRUMB.turn`             | 0.5 rad   | where on the ring the first crumb is                                                                                                                                                                  |
| `CRUMB.near`, `apart`    | 0.6, 0.37 | each crumb goes between 0.6 and 1 of the way out, by `(one * 0.37) % 1`: a fixed scatter with no random number in it, so every surface and every repaint draws the same crumbs                        |
| `SAME_MOMENT_S`          | 0.001 s   | a moment: what falls due within it of a time falls due then. `preyWhenItFallsDue` asks the rules for the meals up to `mealIn + SAME_MOMENT_S` so that its own bite is among them in spite of rounding |
| `BEAT_TOLERANCE_S`       | 0.01 s    | how far apart two bites may be from the beat and still keep it (`mealPlan`'s `meals`)                                                                                                                 |

**`reachAt`** before the bite is `s * s * (2 * s - 1)` with `s` going 0 to 1
over `MEAL.lead`: it is below nought for the first half, which is the drawing
back, and then goes faster and faster.

**`mealOf`'s two parameters.** `secondsAhead` is how many seconds on from the pool's
own moment the picture's is: a picture is painted for a moment a little after
the last the pool's time passed to, and a bite the pool's time has not yet
passed to counts from where it falls due. `toldWithin` is how long before its bite
a meal to come is told of: as it sets off (`MEAL.lead`) unless said. A meal
told of sooner than that gives way to the last of a bite just past, until the
resident sets off again. `mealOf` chooses between `comingBite` and
`lastBite`; `mealPlan` asks `lastBite` alone for a bite just past. A meal's
`t` is seconds from its bite: less than nought for a bite to come, nought or
more for one just past.

**What a meal takes** is what the pool has most of when its turn comes:
another resident's meal before it may leave it something else. That is why
`preyWhenItFallsDue` reads `R.mealsAhead` and falls back to `R.mealFor` only when the
rules name no meal for it.

**`nth`** counts the full and lean meals the gauge has counted in this form,
from 0; a feeding by hand is none of them. For a bite just past it is one
less than the count. `preyOf` takes the regulars in turn by `nth`, wherever
the count began (a negative `nth` is folded round).

**`mealPlan`'s `every`** is never less than `LEAST_BEAT_S` (1 second), though a resident that
does not eat has a beat of 0: the stage reads a beat under 1 as nobody
eating.

**`regularsOf`'s narrowings** are applied in this order, each kept only while
it leaves someone to go for (`narrowWhileAnyoneIsLeft`): not the kind's first (a want's bubble rides it);
of those dealt to the resident's place (`rank % places === place`, the rank
being the order of the creatures' seeds, which no moment changes); not too
near. Then the nearest on the whole over the moments handed in, ties by rank.
A creature is told from the others of its kind by its seed.

## 9. The web page (`src/adapter/web/game.js`)

The file's own head said: drawing, input, saving; the rules live in `sim.js`.

### The clock

- **`nowMs()` is the only clock read on the page.** The rules read no clock:
  each frame time is passed to the session (`session.advance(dt)`) and then
  the pool is handed the moment (`keepTime`, which also hands in the zone,
  `zoneAt`: minutes east of UTC, the negative of `getTimezoneOffset`). The
  order matters: after `advance` then `keepTime` the pool's wall clock is
  exactly `now`. The frame's own `performance.now()` is for the drawing's
  motion and the frame's length only.
- **`LOOK_ONLY_CLOCK`**, for looking only: `?at=2026-06-21T18:00` starts the page's clock
  at that moment (local time unless it says otherwise) and `&speed=600` runs
  it that many times as fast, to watch the light and the tide go by. Either
  may be given alone. **Such a page saves nothing** (`isSavingOff` begins
  true), so a look can never spoil a save.
- A frame is never longer than 0.5 seconds (`LONGEST_FRAME_S`): a tab that
  stalls does not leap. Longer absences are paid as time away instead.
- **The tide's level is eased** (`easeTide`: by `dt * TIDE_EASE_PER_S`, 0.8, of what is left each frame) though the sea moves too slowly to need it: the easing
  is for crossing to the other shore, where the level jumps. At load the
  water starts at the sea's height.

### The save

- **`SAVE_KEY`** is `'little-tide-pool.v1'` in the browser's local storage. A
  player's pool lives under it: changing it loses every web player's save.
- What is kept (`snapshot`): the pool (`st`), `muted` and `musicOff` (the
  save's keys for `isSilent` and `isMusicOff`), `lang`,
  where creatures were carried (`moved`), and the same for the shore set
  aside (`movedAway`, by shore). `encodeSave` packs the same thing for "Copy
  save".
- **`carriedForKeeping`** thins `moved` for keeping: it drops the decor's
  entries (`isDecorKey`: `d0`, `d1`, …; an ornament remembers its place for good in `st.decor`
  itself) and forgets what was left of a drop (`lx`, `ly`).
- Saved every 10 seconds (`SAVE_EVERY_MS`), when the tab is hidden, on `pagehide`, and after
  every action.
- **`isSavingOff`** is set while a loaded save is waiting for the page to
  restart, and on a page that is only looked at. Loading a save writes it to
  the store, removes the `pagehide` listener, sets `isSavingOff` and reloads:
  in any other order the page going away would write the old pool over the
  save just loaded.
- **At load the time away passes at once** (`session.welcomeBack` in `load`),
  so that the pool stands at this moment from its first picture on, behind
  the title screen. What it came to (`timeAwayToTellAtStart`) is told when the game
  starts.
- When the tab is hidden and shown again the time hidden is paid the same way
  (`welcomeBack`), and `prev` is set anew so the frame after is not a long
  one.

### Before the game starts, and while a dialog is open

- The title screen keeps the pool alive but lets nobody in:
  `session.advance(dt, {encounters: started})` brings no bubble or visitor
  until Play is pressed.
- **`SILENT_BEHIND_TITLE`**: a bloom, the tide coming in, a resident eating or
  falling asleep make no toast or sound behind the title. Everything else (a
  note, an egg, a deed) is still told.
- **While a dialog is open the pool's time does not pass** (`advance` is
  skipped when `#modal` is shown); the clock is still handed in, so the light
  moves.
- **The day's shells** are claimed at start, but shown only once nothing else
  is being said (`onceNoDialogIsOpen` looks every `DIALOG_POLL_MS`, 300 ms, until no dialog is open): the
  return is told first.
- **`portal`** (`window.Platform`, or `NO_PORTAL`) is where a portal's SDK (ads, gameplay events) gets wired in
  at submission time: `gameplayStart`, `gameplayStop`, `happyTime`. With no
  `window.Platform` they do nothing. A dialog stops gameplay and its button
  starts it again; `happyTime` marks a first kind, a visitor greeted, a bloom,
  a spring tide and a molt.

### Sound

`isSilent` silences everything; `isMusicOff` leaves the effects on. The one
button goes round three states (`nextSoundState`): everything, then effects
only, then silence. Audio that cannot start is no fault (`ignoringNoAudio`;
its `catch` is empty on purpose, as is `tryPointerCapture`'s).

### The hand in the pool

Figures in pixels unless `u` (the scene's unit, `scene.u`) is named:

| What                             | Figure                              | Note                                                                                                                |
| -------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| a bubble is caught within        | 36 (`BUBBLE_REACH_PX`)              | checked first                                                                                                       |
| a visitor is greeted within      | 40 u                                | second                                                                                                              |
| a resident is petted within      | its spot's `q` (16 times its scale) | third; the painter leaves the spots in `view.resSpots` (`x`, `y`, `q`, `foot`)                                      |
| a creature is picked up within   | 30 u                                | the nearest; one that does not swim is aimed at 10 u above its foot                                                 |
| a touch becomes a carry after    | 8                                   | under that it is a pat: a short touch only pets                                                                     |
| a tap above the water is ignored | more than 6 above the surface       |                                                                                                                     |
| quick taps make a run within     | 0.6 s                               | the note climbs 28 Hz a tap from 500 to 1100 at most, and every tenth tap throws up a spray                         |
| a creature set down keeps inside | 16 u from the sides                 | a swimmer between 20 u under the surface and 8 u over the floor; another between the floor + 8 and 6 u off the foot |

- A resident's pet draws a heart every time, and counts once the hand has
  rested (`R.PET_REST_SECONDS`).
  Each row's constant is named in `game.js`: `VISITOR_REACH_U`, `PICK_UP_REACH_U`,
  `WALKER_AIM_ABOVE_U`, `CARRY_AFTER_PX`, `TAP_RUN_WITHIN_S`, `SPRAY_EVERY_TAPS`;
  the hit tests are `bubbleUnder`, `isVisitorUnder`, `residentUnder`,
  `creatureUnder`, and a let-go is `setDown`, `turnOrnament` or `patCreature`.

- **`moved[key]`**: `dx`, `dy` are how far from its own place a creature was
  carried, as shares of the canvas's width and height, so they hold through a
  resize; `lx`, `ly` are what is left, in pixels, between where it was let go
  and where it belongs, and they run out each frame: whatever was let go
  sinks, or swims, the rest of the way. Across by `exp(-4 dt)`; a swimmer, or
  anything coming up, by `exp(-3 dt)`; a walker falling by 75 u a second with
  a puff and a thud on landing (`landOnSand`; `SINK_U_PER_S`); under 0.4 px
  (`ARRIVED_PX`) it is there. `settleCarried` does this each frame.
- While a creature is held its own path moves on, so on letting go the thing
  is looked up again by its key.
- **An ornament** keeps its place in the save itself: `x` as a share of the
  width, `y` between 0 and 1.5 (`DECOR_DEEPEST`) of a band 0.62
  (`DECOR_BAND`) of the sand's height deep,
  beginning 6 px under the floor line; a tap turns it round (`f`). A new one
  is put at random in the middle (x 0.3 to 0.7, y 0.3 to 0.8) and sinks into
  place from 0.4 of the height up.
- **On crossing** (`goTo`) `seen` is set to the counts of the shore arrived
  at, so nobody pops in: they were here all along. `washSeconds` runs the
  wash for 1.3 seconds (`WASH_S`), as after a spring tide.

### The drawing and the panel

- The canvas is drawn at the device's pixel ratio, **2 at most**
  (`MOST_PIXEL_RATIO`); it is never
  smaller than 50 by 50. The scene is built anew when the level or the shore
  changes, since an expanded pool has more growing in it.
- The words are refreshed every 200 ms (`REFRESH_WORDS_MS`), not every frame.
  `setTextIfChanged` writes a text
  only when it differs, so the page is not laid out again for nothing.
- **`void element.offsetWidth`** in `restartAnimation`, between taking a class off and putting it
  back makes the browser lay the element out, so that a CSS animation begins
  again (`shake`, `bump`, `show`, `pop`, `fresh`). It looks like a line that
  does nothing and is not.
- A toast stands 2200 ms (`TOAST_MS`). No more than 30 floating numbers are
  kept (`FLOATS_KEPT`). A spark
  lives 1/1.6 of a second; one thrown by the tide falls (420 a second
  squared), the others rise (40).
- **No shaking for those who ask**: with `prefers-reduced-motion: reduce` the
  stage never shakes (`prefersNoShaking`).
- A card of a kind that eats shows its prey's own picture at half size (the
  88 by 88 icon drawn into 44 by 44), so the chain reads at a glance.
- **The resident's sheet is built once when opened**, and only its words and
  buttons change after: a name being typed is not swept away by the next
  refresh, and the name's field is not written to while it has the focus.
  `SHEET_BUTTONS` is the three rows of buttons, by `data-act`. A molt closes
  the sheet, so the molt is seen in the pool.
- **`MOLTS_KEPT` 6**: the shells just molted out of that are kept for the
  painter (`shedShells`, handed as `view.shedShells`); a molt, by a hand or by itself, leaves the old shell
  on the sand.
- The session says what happened (`LIGHT_AND_SOUND_FOR`, by the event's type) and the
  page turns it into light and sound. The tide comes in with a splash against
  both walls (46 sparks). A resident's meal is a ripple where it ate and
  nothing else.
- The page's deeds page sorts what is still to do first, and counts unseen
  deeds for the book's badge.
- The page calls the rules directly for decor and pearl upgrades
  (`S.decorate`, `S.undecorate`, `S.upgrade`), not through the session. No
  reason was written down.

### Classes and ids the page and the sheet share

`style.css` had one comment, which only headed the residents' rules. What it
could not say is that these names are a contract with `game.js` and
`index.html`, held by no tool:

- on `body`: `intro` (the title screen is up), `folded` (the shop is shut);
- on `#stage`: `shake`; on `#n`: `bump`; on `#toast`: `show`, `gold`;
- on a card: `card`, `locked`, `can`, `cant`, `pop`, `fresh`; inside it
  `name`, `eat`, `cost`, `info`, `bar`, `own`, `hungry`;
- on the wide buttons: `wide`, `can`, `spring`; on tabs and choices: `on`;
- on chips: `good`, `bloom`, `warn` (the harmony's `tone`), `high`; on
  `#btnBook`: `badge`;
- a resident's card: `resCard`, `resFace`, `resName`, `resStage`, `resState`,
  `resBar`, `ready`; in the sheet `resLine`, `dim`, `resButtons`, `primary`;
- the custom property `--p`, a percentage, on `#chipHarmony`, `#chipTide` and
  a card's `cost`: how far the bar behind the text is filled.

`index.html` has no comment.

### For automated checks

`window.__tidepool` (built from `forAutomatedChecks`) is there for automated checks and for nothing in the
game: the pool (`st`), `save`, `start`, the creatures drawn (`things()`), the
residents' spots (`resSpots()`), `callVisitor(id)` and the visitor (`vis`).
`tools/make_covers.js`, at the repository's root, reads it: it sets the pool
through `__tidepool.st` and calls `__tidepool.callVisitor("turtle")` before it
takes the covers' pictures, and it hides `#btnPlay`, `#tagline` and `#mascots`
and sizes `#title` and `#logo` by their ids. Renaming any of those breaks the
covers and no test says so.

## 10. The tests of these files

`test/session.test.js` is a run of `check(name, body)` calls (`test/check.js`),
each named by what was once its heading comment ("the next step: one line, the most useful thing to do
now"). Those check names are the only place some of the cases above were written:
the barnacle that would go hungry on one alga and waits; a purchase that
would end the bloom is weighed without the bloom; one that would eat the
others' food is not the best buy, however cheap; what to spend on is weighed
against the wait for the best as the tide will make it, not as the moment
would. The rules behind the last three are the application's
(`src/application/advice.js`).
