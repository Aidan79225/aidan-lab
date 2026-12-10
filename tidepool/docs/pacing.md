# The pace on real time (0.6.0)

Measured on 2026-12-11 with `tools/pacing.js`, which plays the game by itself
through the very rules and sitting the page and the mod use. Nothing was
retuned for it: the prices, the pearls and every bonus are those of 0.5.4.
The figures "before" are 0.5.4's own tool on 0.5.4's rules (the six-minute
day, the ninety-second tide), run again the same day, two seeds each; they
give back the figures that were on record (the mod player: first spring tide
after 130 minutes open, the reef on day 6, the last kind on day 14, 1897 of
2000 pearls on day 60; the idle one: 16 hours, day 20, day 43, 651 pearls).

## How it is measured

```sh
node tools/pacing.js [days=30] [seeds=5] [player] [dates=1]
START=2026-01-05 ZONE=480 STEP=1 PHI=0.5 node tools/pacing.js 60 1 mod 15
```

- A player sits down at hours of the clock: `sittings` are
  `[hour it begins, seconds]`. A run begins on a date (`START`, the first
  being 5 January 2026) in a zone (`ZONE`, minutes east of UTC, 480 unless
  said). The pool is begun as the player first sits down, is handed that
  moment (`Session.keepTime`), keeps its own time a second at a time while it
  is open, and is paid for time away between sittings (`welcomeBack`), which
  moves its moment on as far.
- The sea is fifty minutes later each day and comes round in about a
  fortnight, so one start date tells of one place in that beat only. `dates`
  plays every seed from that many start dates, `STEP` days apart, and the
  figures are the spread over all of them. `PHI` moves the start to the day,
  of the first fifteen, on which the player first sits down nearest that
  point of the tide (0 is low water, 0.5 high).
- The lines that begin `R` are the real clock's: where in the tide each run
  began, the day every kind had been met, pearls on days 30 and 60, hours of
  good water in a day's sittings, bubbles in a day and their share of what
  was gathered, jellyfish, the day each of the tides' deeds and the fifth
  visitor's came, what the tide did to a day against an even tide, and the
  pool after one, two and three hours open.
- A 60-day run of the mod player takes one thread under three minutes; every
  run has a thread of its own, so fifteen start dates take as long as one
  where there are cores for them.

The players:

| Player     | Sits                                    | Does                                                                                 |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------------------ |
| `mod`      | 09:00 to 17:00                          | Glances half a minute in every ten, one press a second on ×10, work stirs the water. |
| `modNight` | 21:00 to 05:00                          | The same, by night.                                                                  |
| `modIdle`  | 09:00 to 17:00                          | Five seconds on the hour, and nothing else.                                          |
| `keen`     | 19:00 to 22:00                          | Looks the whole time, taps every second.                                             |
| `casual`   | ten minutes at 08:00, 12:30 and 20:00   | Looks the whole time, a tap every five seconds.                                      |
| `daily5`   | five minutes at 12:30                   | Looks the whole time, never taps.                                                    |
| `hourly5`  | five seconds on every hour of the clock | Buys, and is otherwise away.                                                         |
| `hourly5w` | the same, 07:00 to 22:00                | The same.                                                                            |

## The table

Each figure is the median run, with the least and the most in brackets. The
mod player was run from fifteen start dates a day apart; the others from
five, three days apart; one seed each (the seed moves these figures less than
the start date does: before, two seeds differed by a tenth of a day at
most).

Sixty days:

| Figure                                  | `mod` before | `mod`                 | `modNight`            | `modIdle` before | `modIdle`             |
| --------------------------------------- | ------------ | --------------------- | --------------------- | ---------------- | --------------------- |
| First spring tide, time open            | 130 min      | 150 min (110 to 160)  | 150 min (120 to 150)  | 16 h             | 15 h                  |
| First otter, day                        | 1.1          | 1.2                   | 1.1                   | 7.2              | 7.1                   |
| First seal (the pool's last kind), day  | 3.0          | 3.0 (2.2 to 3.0)      | 3.0 (2.2 to 3.0)      | 11.0             | 11.0                  |
| The reef opens, day                     | 6.3          | 6.3 (6.1 to 7.2)      | 6.3 (6.2 to 7.0)      | 20.3             | 20.2 (20.0 to 21.0)   |
| Every kind met (the orca), day          | 14.1         | 14.2 (13.3 to 15.0)   | 14.0 (13.3 to 15.0)   | 43.0             | 43.3 (42.3 to 44.0)   |
| Pearls on day 60, of 2000               | 1897         | 1898 (1894 to 2000)   | 1897 (1894 to 2000)   | 651              | 651 (650 to 770)      |
| Good water in the eight hours, mean     | 2.7 to 3.6 h | 3.25 h (0.11 to 5.59) | 3.29 h (0.03 to 5.59) | 2.7 to 3.6 h     | 2.96 h (0.11 to 5.59) |
| Bubbles come in a day                   | not counted  | 1702 (612 to 2745)    | 1739 (609 to 2743)    | not counted      | 1923 (606 to 2744)    |
| Taps and bubbles, of a day's gathering  | 1.5%         | 1.4 to 1.5%           | 1.4 to 1.5%           | 0.5 to 0.6%      | 0.3 to 1.7%           |
| Time away, of a day's gathering         | 41%          | 44% (42 to 46)        | 44% (42 to 46)        | 48%              | 46% (45 to 49)        |
| Glances that found something to buy     | 45%          | 40%                   | 40%                   | 100%             | 99%                   |
| Jellyfish met in sixty days             | not counted  | 0                     | 556 to 616            | not counted      | 0                     |
| Deed for the fifth kind of visitor, day | not counted  | never                 | 11.8 (5.1 to 21.2)    | not counted      | never                 |
| Deeds for 2, 14 and 60 tides, day       | in 5 h open  | 1.0, 7.1, 31.0        | 1.0, 7.1, 31.0        | in 5 h open      | 1.0, 7.1, 31.0        |

Thirty days:

| Figure                                  | `keen` before | `keen`              | `casual` before | `casual`            | `daily5` before | `daily5`          |
| --------------------------------------- | ------------- | ------------------- | --------------- | ------------------- | --------------- | ----------------- |
| First spring tide, time open            | 47 min        | 57 min (36 to 57)   | 20 to 25 min    | 24 min (20 to 30)   | 15 min          | 15 min (15 to 19) |
| First otter, day                        | 1.0           | 1.1 (1.0 to 1.1)    | 3.0             | 3.0 (3.0 to 3.2)    | 10.0            | 11.0 (10 to 11)   |
| First seal, day                         | 3.0           | 3.0 (2.0 to 3.0)    | 4.7 to 5.0      | 5.2 (5.0 to 5.5)    | 16.0            | 17.0 (16 to 17)   |
| The reef opens, day                     | 6.1 to 7.0    | 6.1 (5.0 to 8.0)    | 11.0 to 11.3    | 12.0 (11.2 to 12.0) | not in 30 days  | not in 30 days    |
| Every kind met, day                     | 14.0          | 14.0 (13.1 to 14.1) | 22.7            | 24.5 (24.2 to 25.2) | not in 30 days  | not in 30 days    |
| Pearls on day 30                        | 1055          | 1051 (1048 to 1055) | 652             | 542 (541 to 544)    | 200             | 201 (200 to 201)  |
| Good water in a day's sittings, mean    | a third       | 1.25 of 3 h         | a third         | 0.19 of 0.5 h       | a third         | 0.03 of 0.08 h    |
| Days with no good water in them         | none          | 31%                 | none            | 24%                 | none            | 63%               |
| Taps and bubbles, of a day's gathering  | 23 to 25%     | 20 to 22%           | 2.2 to 2.4%     | 1.9 to 2.2%         | 0.4%            | 0.3 to 2.1%       |
| Time away, of a day's gathering         | 48 to 52%     | 58% (55 to 60)      | 91%             | 92%                 | 97%             | 96% (93 to 97)    |
| Jellyfish met in thirty days            | not counted   | 1065 to 1163        | not counted     | 43 to 60            | not counted     | 0                 |
| Deed for the fifth kind of visitor, day | not counted   | 1.7 (0.1 to 5.1)    | not counted     | 12.1 (2.2 to 22.5)  | not counted     | never             |

`hourly5` and `hourly5w`, over sixty days, are what they were to the tenth of
a day: the reef on day 37.6 (37.7 before) and day 53.2 (53.3), 350 and 270
pearls on day 60 both before and now. Nearly all they gather is time away,
which the tide has no part in.

## What real time alone did to the pace

Next to nothing, over weeks. The share of a tide each shore is good for and
what the good time pays are what they were, time away pays as it did, and
the tool bears the sum out: over a whole run the tide gave every player
between 98.2% and 101.9% of what an even tide would have. The mod player
meets the last kind on day 14.2 where it was 14.1, the idle one on day 43.3
where it was 43.0, and both end day 60 on the pearls they had before.

What did move:

- **The first spring tide** now depends on where the sea stands as the pool
  is begun. For the mod player it comes after 110 minutes open from a start
  at high water and after 160 from one at low, where it was always 130; for
  the keen one after 37 and 57, where it was 47. By the reef's opening the
  difference is a day at most, and by the last kind it is inside what a
  spring tide ridden a little sooner or later does anyway.
- **The casual player is slower by about two days in 24, and a spring tide
  behind on day 30** (542 pearls against 652). That is the hours and not the
  tide: three visits used to be spread evenly, 7 hours 50 minutes apart, and
  are now at eight, half past twelve and eight in the evening, so the night
  between is 11 hours 50 minutes long and more of it runs past what time
  away pays for (four hours, more with its upgrade).
- **Bubbles** came only at high tide and now come in all waters, a third of
  the pool's at low water where each is worth less. Their share of a mod
  player's day went from 1.5% to between 1.4% and 1.5%, and of a keen
  player's (taps included) from about 24% to about 21%. It does not show in
  any day a kind is met.
- **A glance finds a little less to do**: 40% of the mod player's glances
  found something to buy or ride, where 45% did, and 33% of the time looked
  at had nothing within a minute's reach, where 28% had. A glance in the
  hours of low water finds the pool gathering at as little as two thirds of
  its mean.
- **The three deeds for tides** come on days 1, 7 and 31 for everyone (a
  player open or not: the tides of time away count). They used to come
  within the first five hours open, so the 6% they add to all output is
  missing from the first month, a part at a time. It cannot be seen in the
  figures above.
- **The jellyfish and the deed for a fifth kind of visitor** now belong to
  whoever is there after half past six in the evening. The night player
  meets about ten jellyfish a night and has the deed on day 12 (5 to 21);
  the keen player, three evening hours looked at throughout, meets 37 an
  evening and has it in the first days; the casual one meets two an evening
  and has it between days 2 and 22. The nine-to-five players and the one
  who looks in at lunch never meet one. A jellyfish brings the pool straight
  into bloom, and that did nothing to the night player's pace: it ends day
  60 where the day player does.

So the pace is where 0.5.4 left it, and that is not where it is wanted: see
the last section.

## The spread

**Over start dates** (the mod player, fifteen of them a day apart, sixty days
each): the first spring tide after 110 to 160 minutes open; the reef on day
6.1 to 7.2; every kind met on day 13.3 to 15.0, mean 14.3; 1894 to 2000
pearls on day 60, fourteen runs of the fifteen within 1894 to 1904. The
steps are a day wide because a kind or a tide a few hours short at five
o'clock waits for the morning.

**A day's income against the average**, for the nine-to-five player now that
both shores are good at high water. The owner was told to expect a day
between about 67% and 118% of average, a beat of about two weeks. That holds
for the tide pool alone with the tide upgrade full; with the reef open it is
a little wider at the top, because the reef's good time is longer and a
sitting can hold up to 5.6 hours of it:

| A day's tide against an even tide's          | Least | Most |
| -------------------------------------------- | ----- | ---- |
| By the rule: the pool alone, no tide upgrade | 86%   | 108% |
| By the rule: the pool alone, upgrade full    | 67%   | 118% |
| By the rule: the reef alone, upgrade full    | 73%   | 122% |
| By the rule: both alike, upgrade full        | 70%   | 120% |
| Played (`mod`, 448 days at upgrade 1 to 3)   | 70%   | 122% |
| Played (`mod`, 452 days at upgrade full)     | 66%   | 125% |
| Played, five days running                    | 78%   | 121% |
| Played, fourteen days running                | 98%   | 103% |

- "By the rule" is ten years of days reckoned from the tide's hours alone;
  "played" is the tool, each second of a sitting counted alike, every shore's
  output with the tide against the same with the tide evened out. The played
  figures run a little past the rule's because the player's two shores do not
  weigh alike all day: one just washed by a spring tide makes nothing for a
  while.
- The beat is a fortnight, and over any fourteen days running it is gone: 98%
  to 103%. Five thin days running come to 78% at worst.
- **What a day actually gathers swings wider than that: 63% to 145%** of what
  an even tide would have brought it (the same days, each second counted by
  what it gathered). A pool grows through its day, most of all one being
  rebuilt after a spring tide, so the day leans on its last hours, and it
  matters whether high water is in the morning or the afternoon. This is the
  figure a player would feel, and the one to tell the owner.
- The night player's days are the same (61% to 147% by what was gathered).
  The keen player's three hours are another matter: an evening holds no good
  water at all on 31% of days and nothing else on others, so its day runs
  from 60% to 158%, and five evenings running from 61% to 143%; a fortnight
  still comes to 96% to 104%.
- The idle player before the tide upgrade: 86% to 108% each second alike, as
  the rule has it.

## The first three hours of a new pool

The keen player, looking and tapping throughout, three seeds, begun at seven
in the evening on a day chosen for its tide:

| After three hours open            | From low water | From high water | Before real time     |
| --------------------------------- | -------------- | --------------- | -------------------- |
| First lobster                     | 18 min         | 12 min          | 15 min               |
| First spring tide                 | 57 min         | 37 min          | 47 min               |
| First eel                         | 104 min        | 62 min          | 81 min               |
| Spring tides ridden               | 1              | 2               | 1 (the 2nd at 2.8 h) |
| Kinds met                         | 10             | 10              | 10                   |
| Gathered in all                   | 2.93Qa         | 20.3Qa          | not kept             |
| Bubbles come                      | 526            | 1020            | not counted          |
| Visitors come                     | 143            | 144             | not counted          |
| Deeds done                        | 26             | 27              | not counted          |
| Good water                        | none           | 2 h 57 min      | an hour              |
| Longest wait with nothing to buy  | 14 min         | 7 min           | not kept             |
| Time with nothing within a minute | 52%            | 43%             | not kept             |

- "From low water" began at 0.99 of a tide, so high water was four hours off;
  a start just after high water (0.66, eight hours to wait) gives the same
  three hours to the minute. "From high water" began at 0.33, as it came in.
- A new pool at low water is a fifth slower to its first spring tide than it
  was, and one at high water a fifth quicker. Both meet the same ten kinds
  in three hours; the one at high water has gathered seven times as much,
  which a growing pool makes of a rate half as large again.
- What carries a low-water start is what the design said would: a bubble
  every twenty seconds (every ten and a half at high water), a visitor every
  75 seconds whatever the tide, and something to buy within a minute for
  half the time. What is gone for certain: the tide turning under the
  player's eyes, a night and a jellyfish within six minutes (unless it is
  evening), and the first two deeds for tides.
- The mod player's first day, nine to five: the first spring tide after 160
  minutes open from low water (0.99 and 0.66 alike) and after 110 from high
  (0.32), where it was 130; after three hours 9 kinds either way, 117T
  gathered from low water and 158T from high, 687 bubbles against 1298.

## For the job that sets the pace

The pace wanted: the mod player meets the last kind in about two months, the
first day stays lively, and idling is within one and a half times. Nothing
here was changed for it. Where it starts from:

| Figure                        | Now                        | Wanted           |
| ----------------------------- | -------------------------- | ---------------- |
| `mod` meets the last kind     | day 14.2 (13.3 to 15.0)    | about day 60     |
| `modIdle` meets the last kind | day 43.3, 3.05 times `mod` | within 1.5 times |
| `modIdle`'s pearls on day 60  | 651 against 1898           |                  |
| `mod`'s first spring tide     | 110 to 160 min open        | lively           |
| `keen`'s first spring tide    | 37 to 57 min               | lively           |

The mod player's road, the median of fifteen start dates: the pool's own
kinds are all met by day 3.0 (the seal); the reef opens on day 6.3 with the
sixth spring tide (270 pearls, the reef asking 250); every reef kind up to
the shark is bought within the hour, since the two shores share their
nutrients and the pool's income is far past the reef's early prices; the
dolphin on day 8.2 and the orca on day 14.2. Pearls and the life carried off
by then, by spring tide:

| Spring tide | Day  | Pearls after | Life it carried off |
| ----------- | ---- | ------------ | ------------------- |
| 1           | 0.1  | 20           | 110T (1.1e14)       |
| 3           | 2.0  | 90           | 312Qa (3.1e17)      |
| 6           | 6.3  | 270          | 949Qi (9.5e20)      |
| 8           | 14.0 | 441          | 292Sx (2.9e23)      |
| 10          | 18.1 | 652          | 85.3Sp (8.5e25)     |
| 12          | 25.1 | 902          | 51.7Oc (5.2e28)     |
| 14          | 34.0 | 1193         | 57.4No (5.7e31)     |
| 16          | 45.2 | 1525         | 122Dc (1.2e35)      |
| 18          | 57.0 | 1897         | 510Ud (5.1e38)      |

The levers, in the order they would be tried:

1. **What the reef asks** (`HABITATS`: 250 pearls). The reef's whole chain
   hangs on it, and the table above says roughly what each figure would mean with
   nothing else touched: 900 pearls is day 25, 1200 is day 34, 1525 is day
   45 (roughly, because the reef's own output is in those later tides and
   would be missing). The first days are not touched at all. Its cost: `pearlMax` is 1200
   until the reef opens, so the gate cannot go past that without it.
2. **The last kinds' prices** (the dolphin at 2.5e19, the orca at 4e22). A
   pool on day 14 has carried off 2.9e23 in one tide and on day 57 5.1e38:
   the pool outgrows any one price by fifteen places of ten in six weeks, so
   an orca for day 60 costs somewhere near 1e38 as things are. A price so far from
   its prey's wants the reef's chain respaced with it, or the growth under
   it slowed first (the next two).
3. **Tending** (`CARE_STEP` 3%, `CARE_SECONDS` 3700). The mod player buys
   1070 tendings in sixty days (1035 to 1089), each adding 2.71% to all
   output for good: over twelve places of ten between them, most of the growth
   after the first week. A tending that costs more of the shore's best hour,
   or adds less, slows everything late and nothing early.
4. **The pearl curve** (`PRESTIGE_AT` 1.6e8, `PEARL_POWER` 4.3, `PEARL_SPAN`
   50, `PEARL_BONUS` 2% a pearl). 1900 pearls are worth 39 times, and every
   upgrade together costs 1925. `PEARL_SPAN` sets how much more life each
   later pearl takes and so how the tides after the sixth are spaced (two
   days each on day 6, six days each on day 57); `PRESTIGE_AT` moves the
   first spring tide and should be left alone for the first day's sake.
5. **For idling**, what one press buys. The idle player is not short of
   nutrients: time away is 46% of its day against the mod player's 44%, and
   99% of its glances find something to buy. It is short of presses: five on
   the hour, 40 a day, 2264 in sixty days against the mod player's 7715. It
   reaches each spring tide with the same life carried off as the mod player
   and takes three times the days over it. A press that buys all the next
   step advises (or a ×100 beside ×10), or fewer and larger purchases on the
   way up (`COST_GROWTH` 1.15, `EXPAND_GROWTH` 1.5, the room each expanding
   gives: the mod player presses 1558 times for room alone), brings it
   closer; nothing about time away or bubbles will, since both players have
   those alike.
6. **Not a lever for the pace: bubbles** (`DRIFT_SECONDS` 2.5), which the
   real-time design named. They are 1.4% of a mod player's day; doubled or
   halved, no kind moves by a day. They are a lever for how lively the
   first hours feel, where taps and bubbles are a fifth of what the keen
   player gathers.
7. **Leave for the spread, not the pace:** `TIDE_BONUS` (1.5) and the tide
   upgrade (a quarter a level). They set how far a thin day is from a fat
   one (63% to 145% of an even day at the full upgrade, by what is
   gathered); the mean is the same whatever they are only if the shares of
   a tide move with them.

Whatever is changed, run it from several start dates: `node tools/pacing.js
60 1 mod 15` for the spread, and `PHI=0` and `PHI=0.34` with `1 3 keen` for
the first three hours at low water and at high.

## Not measured

- One seed for each start date. Two seeds differed little before real time;
  with it, luck and the start date were not told apart beyond that.
- One zone (UTC+8) and one season of start dates (January 2026). The tide is
  on UTC and the rule's figures are over ten years of days, so another zone
  shifts which days are thin, not how thin.
- The players are the tool's: one who follows the next step's advice to the
  letter and rides the spring tide as the shell fills. Nobody was watched
  playing.
- The first three hours "before" have no count of bubbles, deeds or waits:
  0.5.4's tool kept none by the hour.
- Residents are not played at all, as before; their numbers are still
  placeholders.
