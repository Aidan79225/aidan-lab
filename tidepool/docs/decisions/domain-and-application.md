# The rules and the sitting: what the code cannot say

This page holds what the comments of `src/domain/` (`clock.js`, `sim.js`,
`residents.js`) and `src/application/` (`session.js`, `save.js`,
`advice.js`, `backups.js`) knew that the code alone does not say: why a
number is what it is, what a limit is for, what must happen in what order,
and what one file takes on trust from another. It was written as the
comments were taken out (the project keeps none), from the code as it stood
at 0.6.4.

**How to find something:** search this page for the constant's or the
function's name (`SPARE`, `welcomeBack`, `TENDING_WEIGHT`). Every number here
is quoted as it stands in the code, beside the name it belongs to.

Three pages already tell a great deal of this in full, and are pointed to
here and not copied:

- `docs/real-time-design.md`: the clock, the light's hours, the tide, the
  step of a save onto real time.
- `docs/pacing.md`: what every price and mark was measured to give, and old
  saves under the pace of weeks.
- `docs/residents-eating-design.md`: the residents' numbers and why.

Where the code and this page differ the code is the fact, and this page is
to be put right.

## 1. Units and ranges

No type holds any of these.

| What                                                                     | Unit or range                                                                                                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ms`, `now`, `wall`, `last`, a backup's `at`                             | milliseconds since 1970                                                                                                                                              |
| `zone`                                                                   | minutes **east** of UTC (the opposite sign to `Date.getTimezoneOffset`), summer time included                                                                        |
| `dt`, `seconds`, every `*_SECONDS`, `*_AFTER`, `mealIn`                  | seconds                                                                                                                                                              |
| `LIGHT_HOURS`, `DAY_STARTS_H`, `hour`                                    | hours of the player's clock, 0 to 24                                                                                                                                 |
| `phi`, `HIGH_WATER`, `RAIN`, `BOW`, a habitat's `good`                   | a share of one tide counted from low water, 0 to 1 (0.5 is high water)                                                                                               |
| `dayP`, `shareOfHour`                                                    | a share of the pool's day counted from 06:00, 0 to 1                                                                                                                 |
| `tideLevel`, `lightAt().night`, `.dusk`, `sunAt().up`, `rainAt`, `bowAt` | 0 to 1                                                                                                                                                               |
| `sunAt().across`                                                         | 0 where the sun rises to 1 where it sets                                                                                                                             |
| `phase().secondsLeft`                                                    | seconds to the next edge of the shore's good time                                                                                                                    |
| `phase().sinceGoodEnded`                                                 | a share of a tide counted from where the shore's good time last **ended**, so the good time is the end of the bar                                                    |
| `res.t`, `petAt`, `feedAt`, `born`, `ate.at`                             | seconds on the residents' own clock (`res.t`), which only ever runs on; not the wall                                                                                 |
| a resident's `growth`                                                    | seconds of warmth for an egg (to `HATCH_SECONDS`), creatures eaten for every later stage (to `CREATURES_TO_GROW_BY_STAGE[stage]`)                                    |
| a resident's `name`                                                      | a number 0 to `DEFAULT_NAME_COUNT - 1` (a default name, `resName0` to `resName11` in `text.js`), or the player's own string                                          |
| `claimDaily`'s `day`                                                     | whole days since 1970 **by the player's own clock** (`Session.claimDaily` works it out from a `Date`)                                                                |
| `st.bloom`                                                               | 0 to 1; the pool is in bloom at 1                                                                                                                                    |
| a drift's `x`, `p`                                                       | `x` 0.1 to 0.9 across the pool; `p` 0 to 1 of its way, gone at 1                                                                                                     |
| a visitor's `a`, `out`, `span`, `dir`, `x`, `y`                          | `a` 0 to 1 of its crossing; `out` 0 to 1 of its leaving once greeted (`caught`); `span` seconds to cross; `dir` -1 or 1; `x`, `y` two lots of chance for the painter |
| a decoration's `x`, `y`, `f`                                             | `x` across the pool and `y` down the sand, both 0 to 1; `f` is whether it has been turned around (0 or 1)                                                            |
| `tap(st, share)`, `collect(st, share)`                                   | the part of the full worth that is had, 0 to 1; left out, all of it                                                                                                  |
| `mode` of `quote`, `buy`, `quoteTend`, `tend`                            | how many are wanted at once; `Infinity` for all                                                                                                                      |
| `rates().per[id].fed`, `rates().harmony`                                 | 0 to 1                                                                                                                                                               |
| `OFFLINE_CAP_SECONDS`                                                    | seconds (four hours); each level of the `offline` upgrade adds as much again                                                                                         |

## 2. The clock (`clock.js`)

`docs/real-time-design.md` sections 1 to 3 have the model, the table of
hours and the tide in full. What they lack:

- **Nothing in `src/domain/` or `src/application/` reads a `Date` or a
  clock.** The moment is handed in (`setMoment`, `Session.keepTime`) by
  whoever runs the pool. `Session.claimDaily` is handed a `Date` and reads
  only that one. `Session`'s chance is handed in too (`random`), so tests
  and the pacing tool play the same sitting.
- **`LIGHT_HOURS`, key by key:** `nightFrom` 17.75 is when night starts to
  come on, `nightFull` 19.25 when it is full, `nightUntil` 4.5 when it
  starts to lift (it is gone as the day starts at `DAY_STARTS_H` 6);
  `duskAt` 18 is when dusk is deepest and `duskReach` 1.25 how many hours
  its warmth reaches either side; `dawnAt` 5.5 is when dawn is deepest and
  `dawnReach` 1 how long before that it begins (it too is gone at 6);
  `sunFades` 17.5, `sunGone` 18.5 and `sunBack` 5.25 are when the sun starts
  to fade, is gone, and starts to show again.
- **Why the day begins at 06:00:** night and dawn's warmth are both nil
  there and the unseen sun is back where it rises, so `lightAt` and `sunAt`
  do not jump where one day ends and the next begins. Moving
  `DAY_STARTS_H`, or an hour of `LIGHT_HOURS` across it, breaks that.
- **`isNight`** is `lightAt().night >= 0.5`, which by these hours is 18:30
  to 05:15. "Looks dark" and "the night visitors may come" are meant to be
  one rule (`Session.isNight`, `VISITORS[].night`).
- **`RAIN` and `BOW`** are four shares each: comes on from, is full from, is
  full until, is gone at. `rainAt` and `bowAt` answer "were it day": the
  shower and the rainbow are for daylight only, and it is whoever draws them
  that multiplies by `1 - night`. The clock does not.
- **`HIGH_WATER`** `[1/3, 2/3]` is the third of a tide in which the water
  stands at three quarters and over (`tideLevel >= 0.75`).
- **`momentAt({hour, phi})`** is for pictures and tests only. The sea is the
  same for everybody, so to have a chosen hour at a chosen tide it is the
  clock that is moved: the `zone` that comes back need be no zone anybody
  lives in. The tide it uses is the 39800th since 1970 (`39800 * TIDE_S`
  seconds, which begins on 17 May 2026 UTC); the number has no meaning
  beyond being a real tide of 2026.

## 3. The shores, their kinds and their prices (`sim.js`)

- **No DOM in `src/domain/`**, so the same files run in the browser and in
  Node tests.
- **`SPECIES[].need`** is how many of its prey one individual needs to be
  fully fed.
- **Prey is shared.** If barnacles and snails together want more algae than
  there is, both go partly hungry (`rates`).
- **A thriving kind feeds more mouths.** `milestoneMult` (a doubling at each
  of `MILESTONES` 10, 25, 50, 100, 200, 300, 400) multiplies the food a kind
  offers (`food`) as well as what it makes.
- **Hunger bites twice.** Output is multiplied by `fed * fed`: a half-fed
  creature does a quarter of its work.
- **Harmony:** a varied pool that is fully fed is worth more than the sum of
  its parts: `0.1 + 0.05 * (harmony upgrade)` for each kind beyond the
  first, scaled by the least-fed kind's share.
- **The last kinds are priced for weeks, not for the day** (otter 4e17, seal
  7.5e20, and the reef's nine from the clownfish on). Tending and pearls
  make a pool about ten times stronger every three days, and a kind is worth
  its price once the pool is strong enough for it to pay for itself as soon
  as a tending does. For a pool open through a working day: the otter about
  day 4, the seal about day 12, the reef's first three kinds the day it
  opens, the nine after them a day or two apart, then a week and more, the
  orca about day 60. `docs/pacing.md` ("The road, kind by kind", "How it was
  reached") has the measure.
- **`HABITATS`:** each shore keeps its own creatures, size and decorations;
  nutrients, pearls and the book are shared. Both stand in one sea and do
  best while the tide is in: the pool for the third of a tide its water is
  high (`HIGH_WATER`), the reef for the 45% of one that has high water in
  its middle (`[0.275, 0.725]`). The reef asks 650 pearls, which is the
  tenth spring tide, about three weeks in.
- **`PEARL_MAX` 1200 and `PEARL_MAX_PER_EXTRA_SHORE` 2800:** the most pearls a pool
  holds, and how many more for each open shore beyond the first (so 4000
  with the reef).
- **`MAX_LEVEL` 299** is seven and a half thousand places
  (`capacity(299)`). Room is cheap and plentiful on purpose: a pool is held
  back by what its creatures cost, not by its size, so that there is
  something to buy all the way up.
- **`UPGRADES`**, what each level does (the code holds only the costs,
  `base * grow^level`): `tap` a tap worth `TAP_STEP` more; `drift` a bubble
  worth `DRIFT_STEP` more; `room` ten more places; `cheap` creatures 5%
  cheaper; `tide` high tide worth a quarter more; `harmony` each kind adds
  5% more when all are fed; `offline` four more hours of time away paid;
  `start` a new pool begins with nutrients in hand (`10 * 100^level`);
  `auto` drifting bubbles collect themselves; `guests` visitors come a fifth
  sooner; `bloom` a pool in bloom gives half as much again; `shells` every
  visitor leaves one more shell. The last level of `harmony`, `bloom` and
  `shells` (324, 400 and 320 pearls) costs more than any other on purpose:
  they are what the pearls of the third month are for.
- **`VISITORS`:** greeting one pays `gain` bubbles' worth
  (`driftValue * gain`, `VISIT_GAIN` 2.4 at the least). `weight` is its lot;
  `night` means only while `isNight`; `bloom` means it brings the pool
  straight into bloom (if the shore has two kinds or more); `pearl` is a
  pearl given.
- **`DECOR`** changes nothing but the view. Each further copy of one costs
  its price again on top (`cost * (1 + owned)`); `DECOR_MAX` 24 in all.
- **`ACHIEVEMENTS`** are `[what is counted, how much]`; each adds
  `ACH_BONUS` (2%) to all output, for good. An id is `kind_n`, and
  `achCount` counts the keys of `st.ach`, so **a stale or renamed id left in
  a save pays twice** (see `TIDE_DEEDS`, section 9). The `tides` marks 2, 14
  and 60 are a day of tides, a week and a month.
- **`claimDaily`:** once a day there are shells waiting, `1 + streak`, the
  streak growing by one for each day in a row up to 7.
- **`SUFFIX`** names numbers to 1e75; `docs/pacing.md` says when a pool
  reaches that.

## 4. Taps, bubbles, visitors and stirring

- **A press and a bubble are a bonus, never the bulk** (`TAP_SHARE` 0.43,
  `TAP_STEP` 0.3, `DRIFT_WORTH_SECONDS` 2.5, `DRIFT_STEP` 0.2): they
  are worth so many seconds of what every shore makes together
  (`everyShore`), plus a flat part. The flat part, which is all an empty
  pool has (`2^level` for a tap, `DRIFT_FLAT` 15 `* 2^level` for a bubble),
  doubles with each level as it did under the first rules; the share of the
  shores' output only grows by a step. A press, a bubble and a visitor are
  counted on every shore, not only the one stood on.
- **`DRIFT_WORTH_SECONDS` (`sim.js`, 2.5) and `DRIFT_CROSSING_SECONDS`
  (`session.js`, 8)** were both called `DRIFT_SECONDS` until 0.6.4: the
  seconds of output a bubble is worth, and how long it takes to drift
  across. They have nothing to do with each other.
- **`FULL_TAP_EVERY_SECONDS` 1:** a tap is worth its full share once a second. Quicker
  taps share one full tap between them (`tapRest_ / FULL_TAP_EVERY_SECONDS`), so tapping
  faster brings no more. Every tap still counts for the `taps` deeds.
- **`AUTO_SHARE` 0.05 and `DRIFT_FADING_AT` 0.95:** with the `auto` upgrade
  the current brings in only a bubble nobody caught, as it fades (past 95%
  of its way), and for a twentieth of its worth. Such a bubble does not
  count for the residents: `collectDrift` marks a bubble (`markBubble`) only
  when no `share` is given, which is how it knows a hand caught it.
- **`DRIFT_WAITS`** (`tide` 2 and 4, `reef` 6 and 15): how many times longer
  the next bubble is in coming, in the shore's good time and out of it. The
  lot itself (`DRIFT_LOT_SECONDS`) is `3.5 + chance * 3` seconds, times the
  wait.
  `docs/real-time-design.md` section 3 ("Bubbles") has the sums that keep
  the count over a whole tide what it was. `DRIFTS_AT_ONCE` 3.
- **Visitors:** the first is due after `FIRST_VISIT_AFTER` 35 seconds and
  none comes to a pool of fewer than `CREATURES_BEFORE_VISITS` 5 creatures.
  The next is due `50 + chance * 50` seconds (`VISIT_LOT_SECONDS`) after one
  leaves, a fifth sooner for each level of `guests`
  (`SOONER_PER_GUESTS_LEVEL`). A greeted visitor is gone two thirds of
  a second after (`out` fills at `LEAVING_PER_SECOND` 1.5 a second). `VISIT_SECONDS` is how long each takes to cross.
- **A visitor's bloom is its own news.** `greet` sets `wasBloom_` after a
  visitor that brought the bloom, so `advance` does not tell of the same
  bloom again with a `bloom` event.
- **Stirring** (`SECONDS_A_STIR_BRINGS` 2, `STIR_FLOOR_SECONDS` 1, `STIRS_AT_ONCE` 10,
  `SECONDS_TO_REST_A_STIR` 6): work done beside the pool stirs the water. Each stir
  brings the next bubble and the next visitor two seconds nearer, never
  nearer than one second (unless it already was). A bubble still has to be
  caught and a visitor greeted. The water takes ten stirs at once and one
  more for every six seconds of rest, so work that goes on brings 20 seconds
  in 60: a visitor, due every 50 to 100 seconds, then comes about a quarter
  sooner, much as one level of `guests` does. A burst of hundreds counts as
  ten, 20 seconds more, once. Only whole stirs count. With a visitor in the
  pool the next one's wait is left alone: it is only counted from their
  leaving. Still water is rested water: time away rests it too
  (`welcomeBack`).
- **`STIRRED_SECONDS` 90 and `STIRRED_BUBBLE` 2** (`residents.js`): the water
  stays stirred for 90 seconds after Claude's work, and a bubble caught by
  hand meanwhile counts twice for the residents. `stirWater` sets the window
  and does not add to it, so work in two sittings at once stirs it no more.
- **`SHORT_ABSENCE_SECONDS` 60:** an absence shorter than this simply passes, as if
  the pool were watched; in a longer one, or when the moment is moved by as
  much (`keepTime`), a tide turns unseen and is not told of (`wasPeak_` is
  taken from the pool as it then stands).

## 5. Bloom

- **`BLOOM_FILL_SECONDS` 40, `BLOOM_DRAIN_SECONDS` 15:** a pool of two kinds or more with
  every mouth fed (`blooms`: `harmony >= 0.999`) comes into bloom over 40
  seconds; hunger undoes it faster, over 15. It stays in bloom only while
  every mouth is fed. `BLOOM_BONUS` 2 is what a pool in bloom makes, times
  over (each level of the `bloom` upgrade adds a half). The comment that
  stood beside it in the code, "seconds of everyone fed before the pool
  blooms", was wrong.
- **A shore set aside keeps its bloom and its hunger as they were** when it
  was left (`SHORE_FIELDS` carries `bloom`); `docs/pacing.md` ("A shore set aside
  hungry") says what that costs.

## 6. Tending

- **`CARE_STEP` 0.03, `CARE_SECONDS` 3700:** tending makes everything on
  every shore 3% stronger, for good; a spring tide leaves it be. A tending
  costs what the best shore made in 3700 seconds at its best (`careCost`,
  `peakOf`), the tide left out. Because it is the best shore and not the
  sum, a second shore as good as the first has tending come twice as often.
- **`st.peak`** is the most each shore has ever made in a second, the tide
  left out. A save from before it was kept has none, and `peakOf` falls back
  to what the shore stood on makes now. `tend` multiplies every shore's
  `peak` by `1 + CARE_STEP` at once, since every shore is the stronger for
  it at once.
- **Tending takes no place in the pool; there has to be a pool to tend**
  (`canTend` asks for one creature).
- **`quoteTend`** tries the tendings on a copy (`{...state, peak: {...}}`),
  because each costs more than the last.

## 7. Pearls and the spring tide

- **The curve** (`PEARL_LIFE_SCALE` 1.6e8, `PEARL_POWER` 4.3, `PEARL_SPAN` 50):
  pearls are counted over all the life the tides have ever carried off,
  whichever tide it was made in. To have earned `p` pearls takes
  `PEARL_LIFE_SCALE * p^PEARL_POWER * e^(p / PEARL_SPAN)` of it (`lifeFor`), so
  the first pearls come quickly and each later one takes a steady share more
  than the last. **When a spring tide is ridden changes nothing:** riding
  early or late, the same life pays for the same pearls.
- **`pearlsWaiting`** finds the most pearls a life pays for by halving the
  span it lies in, which is sound only because `lifeFor` only ever grows.
- **Pearls given are beside the count.** A pearl a visitor gave (`st.gifts`,
  the seahorse's) is not one the shores' life has paid for, so
  `pearlsEarned` leaves it out; were it counted, a gift would make the next
  earned pearl dearer. The pearls handed to a save from the first rules are
  booked the same way (section 9).
- **`shellRoom`:** the shell holds only `20 + 10 * springs` new pearls at a
  time; each spring tide ridden lets it hold ten more. The life the shell
  had no room for is not lost: it waits in `st.carry` for the next tide, on
  whichever shore that is ridden (`lifeWaiting`).
- **`canRide`:** a tide can be ridden for a single pearl. That is meant:
  what it washes away is soon grown again, and the tending stays.
- **`isShellFull`:** a spring tide now would bring all the pearls one can
  bring as things stand; waiting longer would add nothing.
- **`PEARL_BONUS` 0.02** is what each pearl adds to all output, spent or
  not, up to `pearlMax`.
- **What a spring tide keeps is `KEPT_THROUGH_SPRING_TIDE`, and nothing else.** `springTide`
  builds `newState(st.last)` and copies the `KEPT_THROUGH_SPRING_TIDE` fields over it, so a
  field of the state that is not in `KEPT_THROUGH_SPRING_TIDE` goes back to its beginning at
  every spring tide. A new field that must outlive one has to be added to
  `KEPT_THROUGH_SPRING_TIDE`. `refund` and `notes` are in `KEPT_THROUGH_SPRING_TIDE` though `newState` makes
  neither. `carry`, `pearls` and `springs` are set by hand after.
- **A spring tide washes only the shore stood on.** The other shore, set
  aside in `st.away`, is in `KEPT_THROUGH_SPRING_TIDE` and stays as it is.
- **A shore kept as before loses its best with it** (`springTide` deletes
  its `peak` when `asBefore`). `docs/pacing.md` ("Old saves", "The best
  output of a washed shore has to go with it") has why, and what happened
  before it did.
- **The residents stay** (`res` is in `KEPT_THROUGH_SPRING_TIDE`) and have lived through it:
  `Session.springTide` calls `markSpring`, then forgets whoever was passing
  (`forgetPassers_`).

## 8. Shores set aside, and time away

- **`SHORE_FIELDS`** (`life`, `counts`, `level`, `bloom`, `decor`, `asBefore`) is
  what belongs to one shore. `switchTo` sets the shore stood on aside under
  `st.away[hab]` as it is, and it keeps working there: `awayRates` rates it
  as `{...st, ...st.away[hab], hab}`, so it shares the pool's pearls,
  tending, upgrades and moment, and has its own good part of the tide.
- **None of the nutrients stay behind.** The stash is written with `n: 0`
  and not without an `n`, so that an older build that still keeps nutrients
  by shore finds none there, not a missing number. A shore set aside before
  nutrients were shared still has its own: they join the rest on the way
  back (`st.n += next.n || 0`). A shore set aside before there was an
  `asBefore` mark has none, and is read as not kept as before.
- **`switchTo` returns 0 or -1, not what was gathered**: a shore set aside
  has been gathering into the shared nutrients all along, so there is
  nothing to hand over. `Session.goTo` passes that on.
- **`habSeen`:** a shore is seen once the player has stood on it: where they
  are now, or one set aside.
- **Time away** (`offline`; `OFFLINE_RATE` 0.5, `OFFLINE_CAP_SECONDS` four hours)
  pays at half rate, to the cap, with the tide left out, on every shore. It
  asks only how long: the pool's moment is not moved there. Under 60 seconds
  it pays nothing.
- **`secondsToGather`** answers how long every shore together takes to
  gather so much, the tide turning as it will on each and all else staying
  as it is. A wait of hours spans high water and low, and the moment's rate
  would tell it wrong (`docs/real-time-design.md` section 1 says by how
  much). Inside it the tide's turns are walked by their place in the list
  (`edges[at]`), each part ending on a turn's own number. A turn worked out
  again past the tide's end would fall a hair short of
  itself and leave a part of nothing, and the walk would not end where it
  should.
- **`tick` moves the pool's moment on by itself** (`st.wall += dt * 1000`),
  so a pool nobody hands the time to (a test, the pacing tool) still has its
  day and tide. Hence the order in an adapter: `advance` first, then
  `keepTime`; the other way round the clock ends `dt` ahead of the wall
  (`docs/real-time-design.md` section 0).
- **`countTides`** counts the high waters begun by the pool's moment, each
  once (`st.tideN` is how many have been counted): a clock set back counts
  none again.

### `Session.welcomeBack`, in order

The order is the rule; each step says what breaks if it moves.

1. The moment the absence ends is fixed first (`until`), from the pool's own
   moment and not from a clock.
2. The stirs are rested.
3. **`sim.offline` is paid before the residents eat**: the pool is paid for
   what it held before they ate from it.
4. The residents eat and warm (`residentsAway`) only in an absence of
   `SHORT_ABSENCE_SECONDS` or more, and only for the part the rules paid for
   (`min(seconds, OFFLINE_CAP_SECONDS * (1 + offline upgrade))`), at `AWAY_SHARE_EATEN`.
   Their clock runs all of the absence.
5. A resident made ready meanwhile is told with the next news
   (`newsToTell_`), unless residents molt by themselves (`res.auto`), when the
   molt's own news covers it.
6. Where nothing was paid (under a minute), the absence simply passes:
   `sim.tick` for up to 60 seconds, and the residents' `tickResidents` with
   it if the absence was short.
7. `sim.setMoment(state, until, zone)` last. The tides of the absence are
   counted there, and nothing else of them: no high water was paid for, and
   one that came in unseen is not told of (`wasPeak_` is taken from the
   pool after a long absence).

Either way the pool's moment ends exactly `seconds` on from where it began.

## 9. Saves (`save.js`)

A save is a pool as the rules keep it. Storage is a port,
`{read(), write(text)}`; nothing in `save.js` knows what it is kept in. The
shape `encodeSave` and `decodeSave` carry is `{st: <the pool>, ...}`:
`decodeRun` takes a text for a save only if `save.st.n` is a number, and
`restoreState` takes anything for a pool only if `stored.n` is one.

`RULES` (4) marks the rules a pool is kept by. A pool with no mark was kept
by the first rules, which is 0.1.6 and before. The fourth are the pace of
weeks (`PACE_OF_WEEKS` in `save.js` is that 4, by name).

**The promise behind every step here:** nobody has less on the day the rules
change than they had the day before, and nobody's creatures make more or
less.

### `restoreState`, in order

1. What came out of storage is cloned (`structuredClone`): what is read back
   is the pool's own from there on, and what was stored stays as it was. The
   later steps ask the stored copy what the save was (`stored.rules`,
   `stored.tideN`, `'asBefore' in stored`), so it must not be changed.
2. It is laid over a new state, so every field a newer version added has its
   beginning. `counts` is laid over a full set, and so is each shore set
   aside (`giveEveryShoreEveryKind`): a shore set aside before some kinds
   existed has none of them, and keeps working all the same.
3. The residents are made safe to play (`restoreResidents`); a save from
   before them has none.
4. `renameTideDeeds` (`TIDE_DEEDS`), then `bringToRealTime`.
   `docs/real-time-design.md` section 4 has all of it: the old tide clock
   (`tideT`) goes,
   no tide is counted for the time before, and the note is told once. It is
   not a change of `RULES` because nothing is owed for it.
5. The pool's moment is where it was left (`stored.last`); one that never
   said is at now. The time since has still to pass, and whoever took the
   pool up lets it (`secondsAway`, then `welcomeBack`), which is where the
   tides of the absence are counted. The same section says what goes wrong
   if the wall is set to now here.
6. Visitors greeted before shells existed still left theirs: a save with no
   shells and no `hab` field (which is how a save from before shells is told) gets one
   shell for each visit (`giveShellsForVisitsBeforeShells`).
7. An upgrade that has since got cheaper gives the difference back
   (`spent` is at most what the upgrades owned cost today); none is ever
   charged more (`refundCheaperUpgrades`).
8. A save with no `rules` mark: `bringFromFirstRules` (below).
9. A save marked below `PACE_OF_WEEKS`: `keepAsBeforePaceOfWeeks`, which is
   `openHabitatsAsBefore` and
   `keepShoresAsBefore`, and the note `notePace` once. `docs/pacing.md`
   ("Old saves") has all of it, the old session left open among it.
   `'asBefore' in stored` is how a save that has already been under these
   rules is told from one that has not (`hasBeenUnderPaceOfWeeks`): only
   the second gets the note. Steps 6 to 9 are `MIGRATIONS_OLDEST_FIRST`,
   walked in order, each with the saves it `appliesTo` (`rulesOf(stored)`,
   0 for the first rules).
10. `rules` is set to `RULES`, then `openHabitats`.
11. Pearls are held to `pearlMax` last, after every shore that can be open
    is: for saves from before there was a limit.

### `bringFromFirstRules`: a save from the first rules

Under the first rules (`FIRST_RULES`) a pearl added 10% to everything
(`pearlBonus`), pearls were `floor(sqrt(life / 1e7))` at a spring tide
(`prestigeAt`), a pool held at most 1200 pearls and 800 more for each shore
beyond the first (`pearlMax`, `pearlMaxPerExtraShore`, `firstPearlMax`), the
shell held `20 + 10 * springs` (`shell`, `shellPerSpring`, `firstShell`),
and each level of the `tap` and `drift` upgrades doubled a tap and a bubble.
Once, for such a save:

- The pearls spent on an upgrade that now does something else
  (`CHANGED_UPGRADES`: `tap`, `drift`; `refundChangedUpgrades`) are given back to be spent again, and
  the upgrade is taken off.
- The pearls a spring tide would have brought then are given
  (`giveShellOfFirstRules`), beside the
  ones the shores' life is counted in (`gifts`, like a seahorse's), and the
  life that filled the shell is set to nought: it has been paid for. The
  shores counted for the old limit are those open then, which is why this
  runs before these rules open any more (`openHabitats`, step 10).
- A pearl adds less than it did (2% for 10%), so the shores are tended as
  many times as make up for it (`tendToMakeUpForPearls`): they make at
  least what they made before.
  The reef is opened first (`openHabitatsAsBefore`) because today's
  `pearlMax` depends on it.
- What was done is kept in `state.refund` (`pearls`, `ups`, `shell`, `care`,
  `was`, and the `spent` and `springs` of that moment) for the next-step
  line to tell of. It tells of it until more is spent or another spring tide
  is ridden (`refundStillTold` in `src/presenter/next_step.js` reads those two
  fields).

### Notes

A save says something of itself, once, through `state.notes`: a list of
ids, each the key of its own text in `src/presenter/text.js`
(`noteRealTime`, `notePace`). `Session.advance` tells each as a
`{type: 'note', id}` event and deletes the list; with
`{encounters: false}` (a title screen) nobody new comes by and the notes
wait. `notes` is in `KEPT_THROUGH_SPRING_TIDE`, so a spring tide before they are told does not
lose them.

### Old sessions left open

A session of older code still open keeps the fields it does not know and
saves by its own lights. Two marks tell such a save from a truly old one, so
that nothing is told twice: a `tideT` beside a `tideN` (it has been on real
time), and an old `rules` mark beside an `asBefore` field (it has been under
the pace of weeks). `docs/real-time-design.md` section 4 and
`docs/pacing.md` ("Old saves", last point) say what cannot be helped.

### `standAt`

For a backup taken back to as it stood, which nobody was away from
meanwhile: it is put at now with nothing owed for the time since it was
kept, in what it gathers or in tides counted.
`docs/real-time-design.md` section 4 has what happened before it was so.

### `decodeSave`

A save pasted with something round it (a line of chat, quotes) is still
read: the text is cut at anything that is not a save's letter, and the
longest run is the save.

## 10. `KINDS_BEFORE_PACE_OF_WEEKS` in `sim.js`: shores kept as before

`KINDS_BEFORE_PACE_OF_WEEKS` is what the last kinds of each shore cost and made under `RULES` 3
and earlier, where that was something else. A shore that holds any of them
from then (`asBefore`, set by `keepShoresAsBefore`) goes on by those figures
(`kindOn`) until a spring tide washes it. The otter and the seal make what
they did and only cost more; they are in `KINDS_BEFORE_PACE_OF_WEEKS` all the same, so that the
pool shore that holds them is washed as the reef is. `REEF_PEARLS_BEFORE`
250 is what the reef asked then: a pool that had as many has the reef
(`openHabitatsAsBefore`), whether or not it had been looked at since they
came. `keepShoresAsBefore` done twice is done once. `docs/pacing.md` ("Old
saves") has the measure and the reasons, and "Repricing a kind that pools
already own" the recipe for the next time.

## 11. The residents (`residents.js`)

`docs/residents-eating-design.md` ("The numbers") has every number's old
value, new value and why, and `docs/pacing.md` ("The residents") what was
measured. What they lack:

- **Pure rules, like `sim.js`:** no clock, no chance.
- **`STAGES`**, six, are named for the life of one wave: slack, ripple,
  swell, crest, breaker, deep. `FORMS` is every form of the Tide Roe line:
  its stage, what it grows from, and whether it swims or walks. `BRANCHES`
  is what each form becomes and the one measure that decides it.
- **`SLOT_OPENS_AT_STAGE` `[3, 5]`:** a second place opens at the first Crest (stage 3),
  a third at the first Deepcrown (stage 5), by `res.top`, the furthest
  stage any resident has ever reached. `SLOTS_MAX` 3.
- **Arrays by stage:** `CREATURES_TO_GROW_BY_STAGE` (creatures eaten to be ready, stages 1 to
  4), `MEAL_SECONDS` and `CREATURES_A_MEAL_BY_STAGE` (the egg and the last stage do not eat),
  `OUTPUT_GIFT_BY_STAGE` (added to all output, by stage: 0, 1%, 2%, 3%, 4%, 6%). `CREATURES_A_MEAL_BY_STAGE` is
  one at every stage so that a meal seen is a meal: one bite drawn is one
  creature gone.
- **`SPARE` 30** is no fewer than the most of any kind a picture shows. If
  the painter ever draws more than 30 of a kind, `SPARE` has to rise with
  it, or a meal thins what is drawn.
- **`FOOD`** lists each diet's kinds the cheaper first, and `foodFor` takes
  the kind the pool has most of; the order of the list is what settles a
  tie, for the cheaper.
- **Making do and sleep:** with none of its own food to spare a resident
  eats the other food. The meal still counts for the food it is **set** to
  (`eatMeal` adds to `gauge[r.diet]`), because the fork is the player's
  choice and not the pool's. Asleep with nothing to spare of either, its
  meal clock stands and it is none the worse for it.
- **`LEAN_EVERY` 2:** kept lean, it eats one meal in two (the wait between
  meals is doubled). Each meal counts one for `gauge.full` or `gauge.lean`,
  whichever it is set to.
- **A fork by what it ate or how** (`heading`): the greater count wins, and
  a tie goes by what is set now.
- **The marks count for every hatched resident** (`markBubble`,
  `markTends`, `markSpring`), not only the one whose form they decide; the
  card reads the one its form is decided by. A molt sets every count back
  to nought.
- **Eggs:** once a goby has ever lived in the pool (`st.best.goby`), every
  empty place gets an egg (`layEggs`). Each egg's uid (`'r' + res.laid`) and
  default name (`res.laid % DEFAULT_NAME_COUNT`) follow from how many came before it, so
  two sittings laying at once lay the same egg and not two.
  `restoreResidents` raises `res.laid` past every uid already in the list,
  so the next egg's uid is never one already there.
- **`DEFAULT_NAME_COUNT` 12 must match `text.js`**, which has `resName0` to `resName11`
  in both languages. A name left empty goes back to the one the resident
  was laid with (`rename`). `cleanName` keeps no control characters, no
  space round the name, and at most `NAME_MAX` 12 characters.
- **`PET_REST_SECONDS` 60, `FEED_REST_SECONDS` 300, `PET_WARMTH_SECONDS` 120:** seconds between two
  pets of one resident, between two feedings by hand, and the warmth a pet
  gives an egg. A pet of a hatched resident and a feeding by hand each
  count one care.
- **`r.ate`, the last meal**, is kept on the resident: what, when on the
  residents' clock, and whether by hand. For a meal that fell due inside a
  tick, `at` is the moment it fell due, which is at or before the clock's
  now (`fellDueAt`, `residentsClock(st) + r.mealIn` with `mealIn` at or under
  nought). Pictures
  play the rest of a bite from it. Time away, whose meals nobody saw and
  which fell at no such moment, forgets it again (`residentsAway` sets it
  to `null`, `forgetMealNobodySaw`): no picture shows the last of a meal
  eaten unseen.
- **`mealsAhead`** plays the meals of the next so many seconds on a copy,
  were nothing else to touch the pool, and changes nothing. The presenter's
  `mealPlan` foretells the same by its own sums, and a test holds the two
  together.
- **Time away** (`residentsAway(st, seconds, capped)`; `AWAY_SHARE_EATEN` 0.25):
  the residents' clock runs all of `seconds`; they eat and warm in a quarter
  of `capped`, the part the pool was paid for. Nothing is cared for, caught
  or tended meanwhile, the water is no longer stirred, and nobody molts, the
  `auto` switch notwithstanding.
- **`molt(st, uid, from)` and `release(st, uid, form)` ask for the form the
  player saw.** Done over on another sitting's pool, where it has already
  been done, the form no longer matches and nothing happens: it is done
  once. What a resident becomes is settled at the molt, not before.
- **Only a full-grown one goes back to the sea** (`release`); the book
  (`res.seen`) remembers it, and its place gets a new egg at the next look.
- **A form this version does not know is kept as it is**
  (`restoreResident`), untouched, for the version that does. Every function
  that acts goes through `known`, so such a resident holds its place and
  does nothing.
- **`RES_VERSION` 2 and `RESIDENT_NUMBERS_V1` in `residents.js`:** a resident kept under
  the numbers before the pace of weeks (version 1 or none; `HATCH_SECONDS`
  300, `CREATURES_TO_GROW_BY_STAGE` 6, 12, 20, 30, marks 6, 5, 12, 1) is brought over as far
  along as it was. `docs/residents-eating-design.md` ("Old saves") has the
  rule (`bringOverAsFarAlong`). The last stage has no fork, so its counts decide nothing and are
  left.
- **`restoreResidents` changes nothing of what was stored** (it clones), and
  keeps fields it does not know.

## 12. The advice (`advice.js`)

The next-step line names what `bestSpending` says and `Session.follow` does
it, both from this one file, so that the press and the line never disagree.

- **`TENDING_WEIGHT` 4:** a creature is washed away by the next spring tide;
  a tending outlives every one. What a tending adds is weighed as four times
  as much when its payback is worked out.
- **`AS_GOOD_WITHIN` 1.25:** purchases that pay for themselves nearly as soon as
  the best does (within a quarter) count as equally good. Of those the line
  names the one that adds the most, so that nobody is sent to press a
  hundred times for a thousandth more. The same quarter is the gate against
  tending: a kind that pays for itself more slowly than `AS_GOOD_WITHIN` times a
  tending's payback is not worth naming at all. This gate is what sets the
  day each kind is met (`docs/pacing.md`, "Why these and not the growth").
- **What is left out of `spendings`:** a kind that would leave the pool
  making less, by going hungry or eating another's food (`more <= 0`); and a
  bloom the newcomer would end is not counted as lasting (its worth is
  taken with the bloom's bonus divided out).
- **A tending's worth is counted on every shore** (`everyShore * CARE_STEP`),
  the ones set aside too; a kind's only on the shore stood on.
- **`bestSpending`:** a full pool is made bigger as soon as it can be.
  Otherwise the best; or, while the best is out of reach, anything within
  reach that will have paid for itself before the best comes within reach.
  That wait is `secondsToGather`, since every shore gathers into the same
  nutrients, through high water and low.
- **`Session.follow`** stays on this shore, rides no spring tide and spends
  no pearl: those are the player's to choose. It is there so that a pool
  looked at once an hour is kept as well as its nutrients allow, however few
  the presses (`docs/pacing.md`, "The press"). It buys one at a time. What
  is advised can always be paid for; the check that ends the press when a
  step did nothing is a guard against that ever not being so, and
  `MOST_FOLLOWED` 500 is the most purchases one press makes. A press of 500
  was not timed in the app (`docs/pacing.md`, "Not measured").
- **`Session.quote`:** buying several at once stops before one that would
  leave the pool making less than it did with one fewer, so a press of x10
  or max never undoes itself. The first of them is always allowed and is not
  judged. `MOST_BOUGHT_AT_ONCE` 500 bounds one press.
  With none affordable, `quote` and `quoteTend` give the price of one.

## 13. The sitting (`session.js`)

A `Session` is one sitting at the pool: the state, whoever is passing
through, and everything the player can do. It knows nothing of screens,
sound or storage, so the web page and the Claude mod drive the same one.

- **Events** are what `advance` returns, for whoever shows the game. The
  `type`s and what each carries: `driftSpawned` (`drift`), `driftCollected`
  (`drift`, `amount`), `visitorArrived` and `visitorLeft` (`id`), `bloom`,
  `peak`, `achievement` (`achievement: {kind, n}`), `habitatOpened` (`id`),
  `eggLaid` (`uid`), `note` (`id`), `slotOpened` (`slots`), `residentAte`
  (`uid`, `id`, `n`), `residentReady` and `residentAsleep` (`uid`),
  `residentMolted` (`uid`, `from`, `to`, `isAuto`). Both adapters switch on
  these strings; no type holds them.
- **What three calls hand back**, which no type holds either.
  `welcomeBack` gives `{gained, minutes, awayMinutes, ate}`: what was
  gathered, over how many minutes the rules paid for, of how many spent
  away, and how many creatures the residents ate meanwhile; `gained`,
  `minutes` and `awayMinutes` are all 0 for an absence that paid nothing.
  `follow` gives `{creatures, tendings, rooms, firsts}`: how many creatures
  came, how many times the shores were tended and the pool made bigger, and
  the ids of the kinds that are new on this shore. `passers` gives
  `{visitor, drifts, driftIn, visitIn, stirsLeft}`: whoever is passing, the
  seconds until the next bubble and the next visitor are due, and how many
  stirs the water still takes. `buy` gives `{count, firstEver, milestone}`:
  how many came, whether the kind is new here, and the milestone the
  purchase reached, or null.
- **`CHECK_EVERY_SECONDS` 0.2:** deeds, shores reached and eggs are looked for five
  times a second, not at every tick.
- **`newsToTell_`** is news made by a hand between two ticks (a resident made
  ready by a pet or a feeding, a place opened by a molt, a resident made
  ready while away). It is told with the next `advance`, so that all news
  comes out of one place.
- **`knownAsleep_`** is the residents known to be asleep, so that falling asleep
  is told once. A pool taken up (`adopt`, the constructor) takes those
  already asleep as known (`knowAsleep_`), so that what was told of it
  before is not told again.
- **`forgetPassers_`** forgets what was passing and takes the pool as it now
  stands: after a spring tide, a crossing, a pool taken up. No bloom or high
  water already there is told as news.
- **`share(state, passers)`**, for two sittings at one pool: this sitting takes the pool as the other left it, with whoever
  was passing there (`passers()` on one side, `bringBack` on the other), so
  both see the same bubbles and the same visitor. A sitting that did not say
  who was passing keeps its own, unless the water is not the same water any
  more (another shore, or a spring tide since: `isSameWater`). What this
  sitting's own care brought (`newsToTell_`) is dropped: it was of the pool it
  no longer holds. `stirsLeft` may be missing from an older sitting's
  `passers`, and is then left as it is.
- **`keepTime`:** a moment nobody watched pass tells of no tide that turned
  in it (`SHORT_ABSENCE_SECONDS`).
- **`FIRST_DRIFT_AFTER` 2:** the first bubble comes two seconds into a
  sitting.

## 14. Backups (`backups.js`)

The saves kept behind the one in play: one an hour while the pool is played
(`HOURLY`, `isHourlyDue`: an hour since the last backup of any kind), and
one before anything that could undo a great deal at once. They are what the
pool is brought back from when it is lost. A backup is
`{at, why, save}`, and a list of them is newest first.

`withBackup` keeps the last `KEPT_HOURLY` 6 hourly ones, the last hourly one
of each of `EARLIER_DAYS_KEPT` 7 earlier days, and the last `KEPT_OTHER` 6 of the
others. The daily ones are the point: **a pool lost and left open cannot
push out, an hour at a time, every backup of the pool it was.** With hourly
ones alone, six hours of an emptied pool would leave nothing to go back to.
A day here is a day of UTC (`at / DAY_MS`), not of the player's clock.

## 15. Not known

- Why `TAP_SHARE` is 0.43, `VISIT_GAIN` 2.4, `COST_GROWTH` 1.15,
  `EXPAND_GROWTH` 1.5, `TENDING_WEIGHT` 4 and `AS_GOOD_WITHIN` 1.25 and not a little
  more or less: no comment said, and no page has a measure of another value
  tried. `docs/pacing.md` measured the game with them as they are.
- The `1 + 1e-12` in `pearlsWaiting` had no comment. It reads as room for
  rounding, so that a life that pays for a pearl exactly is not a hair
  short.
- `collect(st, share)` takes a `share` of 0 as all of it (`share || 1`),
  where `tap` takes it as nothing. Nothing passes 0 today.
