# The pace (0.6.0, set for weeks)

Measured on 2026-12-11 with `tools/pacing.js`, which plays the game by itself
through the very rules and sitting the page and the mod use. This is the pace
as it was set that day: a pool open beside a working day meets its last kind
in two months, where it met it in two weeks. The figures "0.5.4" are that
version's own tool on its own rules (a six-minute day, a ninety-second tide);
"0.6.0 on real time" are the same day's rules before anything was retuned,
which are 0.5.4's numbers on the real clock.

## How it is measured

```sh
node tools/pacing.js [days=30] [seeds=5] [player] [dates=1]
START=2026-01-05 ZONE=480 STEP=3 node tools/pacing.js 76 1 mod 6
PHI=0 node tools/pacing.js 1 3 keen
```

- A player sits down at hours of the clock: `sittings` are
  `[hour it begins, seconds]`. A run begins on a date (`START`, the first
  being 5 January 2026) in a zone (`ZONE`, minutes east of UTC, 480 unless
  said). The pool is begun as the player first sits down, is handed that
  moment (`Session.keepTime`), keeps its own time a second at a time while it
  is open, and is paid for time away between sittings (`welcomeBack`).
- The sea is fifty minutes later each day and comes round in about a
  fortnight, so one start date tells of one place in that beat only. `dates`
  plays every seed from that many start dates, `STEP` days apart. `PHI`
  moves the start to the day, of the first fifteen, on which the player
  first sits down nearest that point of the tide (0 is low water, 0.5 high).
- **A press is the button that follows the advice** (`Session.follow`): all
  the next-step line would name, a purchase at a time, until the nutrients
  in hand pay for nothing it would. `FOLLOW=0` has a press buy as a button
  of the shop does: one thing, or up to ten of a kind.
- `STRAT=eager` is a player who does not wait for the advice: any kind the
  shore has none of is bought the moment it can be paid for.
- `FROM=file` begins from a pool as it was kept (a save's JSON, or one with
  the pool under `save.st`), read back by today's rules and taken up at the
  run's first moment with no time away. It is how an old save is played on.
- A day is told as a number: day 22.0 is the moment the player sits down on
  the twenty-third day, and day 22.3 is seven hours on.
- The lines that begin `R` are the real clock's and the pace's: the day
  every kind was first met and every spring tide ridden, each run; the first
  week's waiting by itself; how long a shore set aside stood hungry; pearls
  on days 30 and 60; and the pool after one, two and three hours open.
- A 76-day run of the mod player takes one thread about two minutes; every
  run has a thread of its own.

The players:

| Player     | Sits                                    | Does                                                                          |
| ---------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| `mod`      | 09:00 to 17:00                          | Glances half a minute in every ten, one press a second, work stirs the water. |
| `modNight` | 21:00 to 05:00                          | The same, by night.                                                           |
| `modIdle`  | 09:00 to 17:00                          | Five seconds on the hour, and nothing else.                                   |
| `keen`     | 19:00 to 22:00                          | Looks the whole time, taps every second.                                      |
| `casual`   | ten minutes at 08:00, 12:30 and 20:00   | Looks the whole time, a tap every five seconds.                               |
| `daily5`   | five minutes at 12:30                   | Looks the whole time, never taps.                                             |
| `hourly5`  | five seconds on every hour of the clock | Buys, and is otherwise away.                                                  |

## The pace as it stands

One seed for each start date. `mod` from ten start dates, 76 days each: 5,
8, 10, 13 and 20 January, 3 March, 9 April and 2 May at UTC+8, 19 July at
UTC-5 and 27 September at UTC+1. `modIdle` from three (5 and 10 January, 9
April), 100 days; `modNight` from two (5 and 10 January), 75 days. A figure
is the median, with the least and the most in brackets.

| Figure                              | 0.5.4 `mod`  | 0.6.0 on real time, `mod` | `mod` now            | `modNight` now | `modIdle` before | `modIdle` now       |
| ----------------------------------- | ------------ | ------------------------- | -------------------- | -------------- | ---------------- | ------------------- |
| First spring tide, time open        | 130 min      | 150 min (110 to 160)      | 160 min (120 to 160) | 160 min        | 15 h             | 8 h (7 to 8)        |
| First otter, day                    | 1.1          | 1.2                       | 4.3 (4.1 to 5.0)     | 4.3            | 7.1              | 7.2 (7.2 to 7.3)    |
| First seal, day                     | 3.0          | 3.0 (2.2 to 3.0)          | 12.1 (11.1 to 12.2)  | 11.3 to 12.1   | 11.0             | 16.0 (15.1 to 16.0) |
| The reef opens, day                 | 6.3          | 6.3 (6.1 to 7.2)          | 22.0 (21.2 to 22.3)  | 22.0 to 22.1   | 20.2             | 27.0 (26.2 to 27.1) |
| Every kind met (the orca), day      | 14.1         | 14.2 (13.3 to 15.0)       | 60.2 (60.0 to 61.1)  | 60.0 to 60.1   | 43.3             | 68.1 (68.0 to 68.2) |
| Pearls on day 30                    | not kept     | not kept                  | 903 (901 to 905)     | 901 to 902     | not kept         | 650                 |
| Pearls on day 60                    | 1897 of 2000 | 1898 of 2000              | 2098 of 4000         | 2095 to 2097   | 651 of 2000      | 1700                |
| Glances that found something to buy | 45%          | 40%                       | 38%                  | 38%            | 99%              | 100%                |
| Looked-at time, nothing in a minute | 28%          | 33%                       | 36% (35 to 37)       | 35 to 36%      | 0%               | 0%                  |
| Longest such wait, looked at        | not kept     | not kept                  | 2 min (2 to 4)       | 2 to 3 min     | 0                | 0                   |
| Presses in the run                  | not kept     | 7715 in 60 days           | 2454 in 76 days      | not kept       | 2264 in 60 days  | 1390 in 100 days    |
| Tendings bought                     | not kept     | 1070 in 60 days           | 1370 in 76 days      | not kept       | not kept         | 1662 in 100 days    |

The idle player meets the last kind 1.13 to 1.14 times as late as the mod
player from the same start date (day 68.2 against 60.0, 68.1 against 60.3,
68.0 against 60.0). It was 3.05 times.

### The road, kind by kind

The day each kind was first met by `mod`, from each start date. The first
ten kinds are all met on the first day (the lobster after 60 to 80 minutes
open, the eel after three and a half to five hours).

| Start | Otter | Seal | Reef, with coral, urchin and shrimp | Clownfish | Triggerfish | Lionfish | Mantis shrimp | Ray  | Grouper | Shark | Dolphin | Orca |
| ----- | ----- | ---- | ----------------------------------- | --------- | ----------- | -------- | ------------- | ---- | ------- | ----- | ------- | ---- |
| 01-05 | 4.3   | 12.1 | 22.0                                | 23.1      | 24.1        | 26.0     | 28.2          | 31.3 | 36.0    | 41.3  | 49.1    | 60.0 |
| 01-08 | 5.0   | 12.0 | 22.0                                | 23.0      | 24.0        | 25.3     | 28.0          | 31.2 | 36.2    | 41.2  | 50.0    | 60.0 |
| 01-10 | 4.3   | 11.3 | 22.0                                | 23.0      | 23.3        | 25.1     | 28.0          | 31.3 | 36.1    | 41.2  | 50.0    | 60.3 |
| 01-13 | 4.1   | 11.1 | 21.2                                | 22.1      | 23.2        | 25.2     | 28.0          | 31.1 | 35.2    | 40.3  | 49.0    | 60.1 |
| 01-20 | 4.3   | 12.1 | 22.0                                | 23.1      | 24.1        | 26.1     | 28.2          | 31.2 | 36.0    | 42.1  | 49.3    | 60.2 |
| 03-03 | 4.1   | 12.1 | 22.0                                | 23.0      | 24.0        | 26.1     | 29.0          | 32.1 | 36.3    | 43.0  | 50.0    | 61.1 |
| 04-09 | 5.0   | 11.3 | 22.0                                | 22.2      | 23.2        | 25.1     | 28.0          | 31.1 | 36.0    | 41.1  | 49.2    | 60.0 |
| 05-02 | 4.1   | 12.2 | 22.0                                | 23.0      | 24.1        | 26.1     | 28.2          | 32.1 | 36.0    | 42.1  | 49.2    | 61.0 |
| 07-19 | 5.0   | 12.1 | 22.1                                | 23.1      | 24.2        | 26.0     | 28.2          | 31.2 | 36.0    | 42.0  | 49.1    | 60.0 |
| 09-27 | 5.0   | 12.0 | 22.3                                | 23.2      | 24.0        | 26.1     | 28.3          | 32.1 | 36.3    | 42.0  | 50.0    | 60.3 |

The wait for each, in days, the median with the least and the most:

| Otter (after the eel) | Seal             | Reef               | Clownfish        | Triggerfish      | Lionfish         | Mantis shrimp    | Ray              | Grouper          | Shark            | Dolphin          | Orca                |
| --------------------- | ---------------- | ------------------ | ---------------- | ---------------- | ---------------- | ---------------- | ---------------- | ---------------- | ---------------- | ---------------- | ------------------- |
| 4.1 (3.9 to 4.8)      | 7.0 (6.3 to 8.1) | 10.0 (9.8 to 10.7) | 1.0 (0.2 to 1.1) | 1.0 (0.3 to 1.1) | 1.9 (1.3 to 2.1) | 2.5 (2.1 to 2.9) | 3.1 (3.0 to 3.9) | 4.8 (3.9 to 5.0) | 5.5 (5.0 to 6.7) | 7.9 (7.0 to 8.8) | 10.9 (10.0 to 11.8) |

- The longest stretch with nothing new is the last, 11.8 days at most.
- The reef's opening starts the count over: three kinds at once after ten
  days, then the clownfish a day later.
- From there the waits run a day, a day, two days, two and a half, three,
  and on up to eleven. In eight runs of the ten the clownfish came 0.9 to
  1.1 days after the reef and the triggerfish 0.8 to 1.1 after it; in the
  other two one of them came the same day as the kind before (0.2 and 0.3
  days), because a kind is met in whichever sitting the tide first lets it
  pay.
- So the lionfish's wait, two days, is once 2.6 times the triggerfish's
  (2.1 days after 0.8) and after a wait of hours many times: more than
  twice by the ratio, and two days in size. From the mantis shrimp on, no
  wait in any run is more than 2.1 times the one before it (the seal's,
  against the otter's, is 2.1 at most as well).
- Before the clownfish, the triggerfish and the lionfish were priced again
  (they were 3e24, 1.4e25 and 9e25), the clownfish came 0.1 to 1.1 days
  after the reef, 0.3 at the median, and the lionfish 1.9 to 2.9 days after
  the triggerfish.

`modIdle`, from 5 and 10 January and 9 April: otter 7.3, 7.2, 7.2; seal
15.1, 16.0, 16.0; reef 26.2, 27.0, 27.1; clownfish 29.1, 28.3, 29.3;
triggerfish 29.1, 30.3, 30.2; lionfish 30.3, 32.1, 31.0; mantis shrimp 33.2,
34.3, 34.2; ray 37.1, 38.0, 38.0; grouper 41.3, 42.0, 42.0; shark 47.3,
49.0, 48.1; dolphin 56.3, 57.0, 56.0; orca 68.2, 68.1, 68.0.

`modNight`, from 5 and 10 January: reef 22.1, 22.0; clownfish 23.1, 22.2;
triggerfish 24.1, 23.3; lionfish 26.0, 25.2; mantis shrimp 28.1, 28.0; ray
31.1, 31.3; grouper 36.0, 36.1; shark 42.0, 41.2; dolphin 49.2, 50.0; orca
60.1, 60.0.

### Spring tides and pearls

`mod` from 13 January, 120 days asked for (the run ends on day 116, with
nothing left to buy):

| Spring tide | Day   | Pearls after | Life it carried off |
| ----------- | ----- | ------------ | ------------------- |
| 1           | 0.1   | 20           | 107T (1.1e14)       |
| 3           | 2.0   | 90           | 362Qa (3.6e17)      |
| 6           | 9.0   | 270          | 1.01Sx (1.0e21)     |
| 8           | 15.2  | 441          | 233Sx (2.3e23)      |
| 10          | 21.2  | 651          | 84.8Sp (8.5e25)     |
| 12          | 28.2  | 901          | 51.5Oc (5.2e28)     |
| 14          | 34.3  | 1191         | 57.3No (5.7e31)     |
| 16          | 42.0  | 1522         | 152Dc (1.5e35)      |
| 18          | 52.2  | 1895         | 509Ud (5.1e38)      |
| 20          | 64.0  | 2306         | 4.95Td (5.0e42)     |
| 23          | 84.0  | 2999         | not printed         |
| 25          | 100.0 | 3511         | 821Sxd (8.2e53)     |
| 27          | 115.0 | 4000         | 21.4Ocd (2.1e58)    |

- The life a tide carries off is what it was before the pace was set (the
  eighteenth: 5.1e38 then and now): the pool grows as it did, ten times
  about every three days, and only what it meets on the way has moved. A
  spring tide comes every three days in the first month, every four to six
  in the second and every six to eight in the third.
- **Day 60:** 2096 of 4000 pearls, 171 unspent; three upgrades not yet full
  (the last levels of Close neighbours, Deep bloom and Generous guests, 324,
  400 and 320 pearls); nine deeds not done, among them the twentieth spring
  tide (day 64) and four hundred of one kind.
- **Day 84:** the last upgrade is bought, with the twenty-third spring tide
  (every one together costs 2969).
- **Day 92:** 3000 pearls, six deeds not done, all of them ones this player
  never does (a thousand and ten thousand taps, the three for ornaments, the
  fifth kind of visitor, who comes by night).
- **Day 115:** the pearls are at their 4000. From day 84 to then a pool has
  pearls at 2% each, tending, more of each kind and the residents to want,
  and no more; after it, tending and the residents. That is where the next
  update's new kinds and something more for pearls to buy are needed.

### The first day and the first week

The keen player's first three hours, three seeds, and the mod player's first
day, begun at low water (`PHI=0`) and as high water comes in (`PHI=0.34`).
"Before" is 0.6.0 on real time, run again the same day.

| After three hours open          | Low water, before | Low water, now | High water, before | High water, now |
| ------------------------------- | ----------------- | -------------- | ------------------ | --------------- |
| `keen`: first lobster           | 18 min            | 18 min         | 12 min             | 13 min          |
| `keen`: first spring tide       | 57 min            | 57 min         | 37 min             | 37 min          |
| `keen`: first eel               | 104 min           | 104 min        | 62 min             | 63 min          |
| `keen`: kinds met               | 10                | 10             | 10                 | 10              |
| `keen`: gathered in all         | 2.93Qa            | 3.04Qa         | 20.3Qa             | 20.7Qa          |
| `keen`: spring tides ridden     | 1                 | 1              | 2                  | 2               |
| `keen`: longest wait            | 14 min            | 14 min         | 7 min              | 7 min           |
| `keen`: nothing within a minute | 52%               | 51%            | 43%                | 41%             |
| `keen`: presses                 | 512               | 360            | 742                | 505             |
| `mod`: first spring tide        | 150 min           | 160 min        | 110 min            | 120 min         |
| `mod`: first lobster            | 80 min            | 80 min         | 70 min             | 60 min          |
| `mod`: first eel                | 4.5 h             | 4.8 h          | 3.5 h              | 3.5 h           |
| `mod`: kinds met                | 9                 | 9              | 9                  | 9               |
| `mod`: gathered in all          | 110T              | 113T           | 158T               | 156T            |

Nothing of the first day's rules was touched: the first ten kinds, the first
pearls and tending are as they were. The mod player's first spring tide is
one glance (ten minutes) later because a press now spends all the line
names and leaves less in hand as the shell fills; after an hour from low
water it holds 182 creatures where it held 275, and after three hours it has
gathered what it did.

The mod player's first week, from three start dates five days apart, by the
same count before and now:

| The first seven days                | 0.6.0 on real time     | Now                    |
| ----------------------------------- | ---------------------- | ---------------------- |
| Looked-at time, nothing in a minute | 22% (runs: 30, 21, 22) | 31% (runs: 34, 29, 29) |
| Longest such wait, looked at        | 8 min (runs: 13, 4, 8) | 2 min in every run     |
| Glances that found something        | 58%                    | 51%                    |

Over the ten start dates of the road it is 32% (28 to 35), 2 minutes and
51% (47 to 53). From other dates and another zone, three runs each, before
and now: from 2 May a week apart at UTC+8, 25% and 30%, a longest wait of 6
minutes and 2, glances that found something 59% and 52%; from 19 July four
days apart at UTC-5, 24% and 31%, 9 minutes and 2, 60% and 51%.

So the first week has five to nine points more of its looked-at time with
nothing within a minute than it had, and seven to nine glances in a hundred
fewer find something; its longest wait is 2 minutes where it was 4 to 13.
The week is thinner by what was taken out of it: before, the otter, the
seal and the reef all came inside it, and now only the otter does. It is
not the press: with the shop's own buttons (`FOLLOW=0`) the same runs give
30% and 32%. No wait is long, because tending and room always come round
within minutes.

A cheaper otter was tried for it and left:

- At 1.5e17 or 2e17 the otter is met on day 3. The week then has 24% to 27%
  with nothing within a minute from the May dates and 27% to 33% from
  January ones: one to six points better, by the date.
- It leaves the seal's wait, nine days, three times the otter's. With the
  seal brought forward to day 10 or 11 as well (3.2e20) every kind of the
  reef came up to a day later and less evenly (a stronger pool shore makes
  a tending dearer, and a reef kind is named when it pays as soon as a
  tending does), and the wait for the reef was eleven days and more.
- So the two months were kept as they are. What the week wants is something
  new in it, which is for the next update.

### The other players

One seed, two start dates five days apart unless said. "Was" is 0.6.0 on
real time.

| Figure                   | `keen`, 30 days             | `casual`, 30 days  | `casual`, 112 days, one date | `daily5`, 30 days  | `hourly5`, 60 days, one date |
| ------------------------ | --------------------------- | ------------------ | ---------------------------- | ------------------ | ---------------------------- |
| First spring tide, open  | 36 to 57 min                | 20 min             | 20 min                       | 15 to 20 min       | at once                      |
| First otter, day         | 4.0 to 5.0 (was 1.0)        | 7.5 (was 3.0)      | 7.5                          | 21 to 23 (was 11)  | 7.1                          |
| First seal, day          | 11.1 to 12.1 (was 2 to 3)   | 19.0 (was 5.2)     | 19.0                         | not in 30 days     | 18.9                         |
| The reef opens, day      | 21.0 to 22.0 (was 5 to 6)   | not in 30 days     | 35.0                         | not in 30 days     | 35.5 (was 37.6)              |
| Last kind met in the run | mantis shrimp, day 27 to 28 | seal               | orca, day 100.0              | otter              | ray, day 52.2                |
| Pearls at the end        | 913 to 915 (was 1055)       | 543, 544 (was 542) | 2316 (2099 on day 97)        | 200, 201 (was 201) | 1190 (was 350)               |
| Nothing within a minute  | 83 to 85% (was 84 to 85%)   | 71%                | 75%                          | 47 to 51%          | 0%                           |
| Longest such wait        | 44 to 45 min (was 51 to 60) | 9 min              | 9 min                        | 4 min              | 0                            |

- The keen player, three evening hours a day, keeps the mod player's days to
  within one: a pool is paced by the days it has lived more than by the
  hours it is watched.
- The casual player, the web page's, opens the reef on day 35 and meets the
  dolphin on day 82 and the orca on day 100: slower than the mod, as it was
  (24 days against 14).
- `hourly5` has more than three times the pearls on day 60 that it had: the
  follow press again.

## Old saves

A save keeps all it holds: creatures on both shores, pearls spent and
unspent, tendings, upgrades, ornaments, deeds, residents. Two things are done
for one marked by rules before the fourth (0.6.0 and earlier), in
`restoreState`:

1. **The reef it opened is open.** It asked 250 pearls then and asks 650
   now; a save with 250 has it, whether it had been looked at since or not.
2. **A shore that holds kinds whose figures changed is kept as before.** The
   otter and the seal on the pool shore, and the nine reef kinds from the
   clownfish on, cost and make on that shore what they did (`KINDS_BEFORE_PACE_OF_WEEKS` in
   `sim.js`), until a spring tide washes it; what is bought there after is
   at today's figures. So a pool makes on the day of the change what it made
   the day before, neither more nor less. When that shore is washed its best
   output is forgotten with it (`peak`), so that a tending is priced by the
   shores as they are: a tending costs an hour of the best a shore ever
   made, and a shore of seals at 5e17 made what none will make at 7.5e20
   for weeks.

A note says once that the pace is slower (`notePace`).

What old pools meet, each played on as `mod` (`FROM`), with no time away:

| The pool                                                                                                                 | On loading                                                            | Played on                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The owner's (first rules, 200 pearls, 5 spring tides, 49 creatures, 12 kinds met, nothing on the reef, no otter or seal) | 270 pearls of 4000, the reef open, 41 tendings: all as 0.6.0 reads it | Coral, urchin and shrimp at once; seal day 7.0; clownfish 17.2; lionfish 20.0; ray 27.0; shark 37.0; dolphin 44.1; orca 55.3. Spring tides three or four days apart in the first month. 1263 pearls on day 30, 2386 on day 60. |
| 0.6.0's `mod` after 4 days (140 pearls, no tendings, 4 otters, 4 seals, no reef)                                         | The pool shore kept as before                                         | Spring tides on days 0.2 and 8.0, then one every two to five days. The reef on day 20.0, at 24 days old; 901 pearls at 31 days old.                                                                                            |
| The same after 6 days (200 pearls, 3 tendings, 21 otters, 22 seals, no reef)                                             | The pool shore kept as before                                         | Spring tides on days 0.3 and 10.0, then one every three or four days. The reef on day 19.0, at 25 days old; 1043 pearls at 36 days old. As `modIdle`: tides on days 1.0 and 10.1, the reef on day 21.0.                        |
| The same after 9 days (270 pearls, 27 tendings, every kind to the dolphin, 40 otters, 32 seals)                          | 9.8e16 a second, as before; both shores kept as before                | Spring tides on days 2.0, 7.1, 12.2 and 16.0, then one every three or four days. 654 pearls at 25 days old; a new pool has them at 22.                                                                                         |
| The same after 20 days (653 pearls, 258 tendings, every kind)                                                            | 1.8e22 a second, as before; the new orca costs 1e40                   | A tide on day 1.1, the next on day 9.0, then every three to five days: 904 pearls at 29 days old, as a new pool has.                                                                                                           |
| The same after 35 days (1194 pearls, 551 tendings)                                                                       | 3.7e27 a second, as before                                            | A tide every three to eight days from the first, on day 5.0; 2539 pearls at 72 days old, where a new pool has 2529 at 70.                                                                                                      |

- No old pool's income dwarfs the new prices: growth was left alone, so an
  old pool is as strong as a new one of its age and finds the same prices
  waiting. It has already met the kinds, so the two months are not new to
  it; it buys them again as they come to pay.
- The owner's pool is about five days ahead of a new one for having the reef
  open already, and is on the same road: 36% of its looked-at time has
  nothing within a minute (41% of its first week's), and the longest wait
  is 2 minutes.
- **An old pool is short of tendings, and waits once for it.** 0.6.0's
  pools grew by cheap kinds and tended little (3 tendings after six days,
  where a pool of these rules has about sixty). After its first spring
  tide under these rules such a pool waits five to ten days for the next,
  tending every few minutes meanwhile: 38% to 46% of that first week's
  looked-at time has nothing within a minute, and the longest wait is 2
  minutes in every one. It then runs as a new pool does, one to three
  days behind one of its age.
- **The best output of a washed shore has to go with it.** Before it did,
  the 20-day pool rode one tide and then none for 25 days: a tending cost an
  hour of a reef that no longer was. And while that was done for the reef
  only, the 6-day pool rode a tide on day 1.0 and the next on day 25.1,
  with 62% of its first week's looked-at time empty, waits of 17 minutes
  and no reef by day 40: a tending cost an hour of seals bought at 5e17. So
  the otter and the seal are in `KINDS_BEFORE_PACE_OF_WEEKS` too, though only their prices
  changed.
- A shore kept as before stays so until it is washed, and a spring tide
  washes only the shore stood on: the 9-day pool went on buying the reef's
  kinds at the old prices from the pool shore's side and met its orca on
  day 7. That is 0.6.0's own pace, kept for what 0.6.0 had begun.
- A session of the old code still open marks the pool by its own rules again
  and drops the mark of a shore kept as before. The mark is found again on
  the next load (a shore that holds the old kinds), and the note is not told
  twice. Such a session shows and sells every kind by the old figures, and
  the pool is read back as it showed it: a kind bought at today's price and
  then kept by the old code is kept as before as well, until a spring tide
  washes its shore.

## How it was reached

The pool grows as it did. What was turned:

| What                                          | 0.6.0 before              | Now                                   | Why                                                    |
| --------------------------------------------- | ------------------------- | ------------------------------------- | ------------------------------------------------------ |
| The reef asks (`HABITATS`)                    | 250 pearls                | 650                                   | It opens with the tenth spring tide, day 21 to 22      |
| Pearls a pool with the reef holds             | 2000                      | 4000                                  | They were at the cap about day 60; now on day 115      |
| Otter, price                                  | 2e16                      | 4e17                                  | Met on day 4, was day 1                                |
| Seal, price                                   | 5e17                      | 7.5e20                                | Met on day 12, was day 3                               |
| Clownfish, price and output                   | 3e4, 800                  | 4.8e24, 3e13                          | A day after the reef's opening, day 23                 |
| Triggerfish                                   | 5e5, 8e3                  | 1.8e25, 6e13                          | Day 24                                                 |
| Lionfish                                      | 9e6, 1e5                  | 7e25, 1e14                            | Day 25 to 26                                           |
| Mantis shrimp                                 | 1.6e8, 1.3e6              | 3e27, 4e14                            | Day 28 to 29                                           |
| Ray                                           | 1.4e10, 2e7               | 1.6e29, 2e15                          | Day 31 to 32                                           |
| Grouper                                       | 1.6e12, 3.4e8             | 2.1e31, 1e16                          | Day 36                                                 |
| Shark                                         | 2e15, 2e10                | 3e33, 3e16                            | Day 41 to 43                                           |
| Dolphin                                       | 2.5e19, 2e12              | 2.3e36, 1e17                          | Day 49 to 50                                           |
| Orca                                          | 4e22, 1e14                | 1e40, 5e17                            | Day 60 to 61                                           |
| Close neighbours, Deep bloom, Generous guests | 4, 3 and 2 levels         | 5, 4 and 3                            | Something for the pearls of days 60 to 84              |
| What one press can buy                        | one kind, room or tending | all the line names (`Session.follow`) | The idle player was short of presses, not of nutrients |
| `RULES`                                       | 3                         | 4                                     | Marks a pool kept by the pace of weeks                 |

Not touched: the first ten kinds and the reef's first three, tending
(`CARE_STEP` 3%, `CARE_SECONDS` 3700), the pearl curve (`PEARL_LIFE_SCALE`,
`PEARL_POWER`, `PEARL_SPAN`, `PEARL_BONUS`), the shell, `COST_GROWTH`, room,
the tide's bonus and shares, the clock, the light, time away, bubbles,
visitors and the residents.

Why these and not the growth:

- **A kind is met when the line names it**, and the line names a kind when
  it pays for itself as soon as a tending does (within a quarter). A tending
  always costs about an hour of the best shore, so that moment is set by the
  kind's price over what one makes: the pool has to be so many times
  stronger, by pearls and tending and deeds, for the kind to be worth it.
  That strength doubles about every day. So a kind's day is moved by its
  price over its output, a day for every doubling, and the tries bore it
  out to within half a day.
- **Slowing the growth was tried and left** (three candidates were built
  and judged side by side). A tending worth 1% in place of 3% gave only day
  28 by itself, and a washed shore took seven or eight hours open to rebuild
  where it takes under two; a tending four times as dear left three glances
  in four with nothing to do after the reef (64% of the looked-at time,
  waits of 30 to 49 minutes) and a spring tide a fortnight. With the growth
  left alone the pool stays as busy as it was: a spring tide every few days,
  about eighteen tendings a day, room.
- **The gate alone** (the reef at 900 pearls and nothing else, one of the
  first tries) put the reef and every kind on it on day 31. The reef's own
  kinds had to be spread.
- **The press.** On these prices with the shop's own buttons (`FOLLOW=0`,
  from 5 January) the idle player opens the reef on day 58 and has not met
  the grouper by day 100; it has the nutrients and not the presses. With
  the follow press it is within 1.14 times. The mod player without it opens
  the reef on day 23.0 and meets the orca on day 63.0, against 22.0 and
  60.0 with it, in 7304 presses for 2495: its pace does not rest on the
  button.
- **A player who does not wait for the advice** (`STRAT=eager`, from 5
  January) meets the otter on day 3.0 for 4.3 and the seal on 11.0 for 12.1,
  a day ahead, and is no sooner after: the reef on day 23.0 for 22.0, the
  lionfish on 32.2 for 26.0 and the orca on 62.0 for 60.0. A kind bought
  before it is worth its price leaves less for tending. (Why its lionfish
  is so late was not looked into; it is one crude player from one date.)
- **A shore set aside hungry.** A shore keeps its hunger and its bloom as
  they were when it was set aside, and from across the water nothing says to
  go back and feed it. A press of many at once can buy a kind a little past
  what its food allows, and a player who then crosses leaves it so for days
  (it was found while trying a press of 25). The follow press buys one at a
  time and only what leaves the pool making more: in every run here a shore
  set aside stood hungry for 0.0% of the time open (the
  `R time open with a shore set aside hungry` line). The rule itself is as
  it was.

## For the next update, with new creatures

- **Price a new kind by the day it should come.** On the reef, for a pool
  open through a working day, price over output is about 1e11 on day 22.5
  and doubles every day after: 2e22 on day 60 (the orca: 1e40 over 5e17),
  about 2e25 on day 70, 2e28 on day 80, 2e31 on day 90. The output decides
  how much the kind matters once it is there: each of the last kinds makes
  two to five times what the one before it does. The price itself should
  stay within a few hundredths of the life a spring tide carries off by then
  (the table above: 5e42 on day 64, 8e53 on day 100), or the advice will
  name it before it can be paid for. On the pool shore the clock is a little
  slower early on: 4.4e6 on day 4 (the otter), 3.8e8 on day 12 (the seal).
  Run it; the tool tells the day to within half a day.
- **One shore's prices move the other's days.** A tending costs an hour of
  the best shore, and a kind is named when it pays as soon as a tending
  does. With the seal at 3.2e20 for 7.5e20 (met on day 10 to 11) the reef's
  kinds came up to a day later, the clownfish two or three days after the
  reef in place of one. Run the whole road after any change, not the kind
  alone.
- **A kind is met in a sitting.** By the price it may be due at any hour,
  and it comes in whichever sitting the tide first lets it pay: a kind due
  less than a day after another comes the same day in some runs and the
  next in others. A day apart is as close as two kinds can be put and still
  come apart in most runs (eight of ten here).
- **Gaps.** The waits after the reef run 1.0, 1.0, 1.9, 2.5, 3.1, 4.8, 5.5,
  7.9 and 10.9 days. A kind after the orca wants a wait of twelve days or
  less, so day 70 to 72 for the first.
- **A third shore's gate** falls on a spring tide: they bring 2306 pearls on
  day 64, 2529 on day 70, 2759 on day 77, 2999 on day 84, 3250 on day 92. A
  gate between two of them opens with the later one, a day or two either way
  by the start date. The reef's own gate is the same: any figure from 543 to
  650 opens it with the tenth tide, which brings 650 to 653.
- **Pearls need something to buy.** Every upgrade is bought by day 84 and
  the 4000 are full on day 115 (`PEARL_MAX_PER_EXTRA_SHORE` is the room a shore
  adds).
- **Repricing a kind that pools already own** goes through `KINDS_BEFORE_PACE_OF_WEEKS`: put its
  old figures there, raise `RULES`, and have `restoreState` keep shores as
  before for saves below the new mark. The tests for it are built on saves
  in the old shape (`fromRulesBefore` in `test/session.test.js`).
- **The numbers.** A mod pool makes 4.7e53 a second on day 116 and has
  carried off 2.1e58; names for numbers run to 1e75 (`SUFFIX` in `sim.js`),
  which its gathering reaches about day 170.
- **The first week** is the part with least in it now (the otter alone
  between the first day and day 12), and has five to nine points more of
  its looked-at time with nothing within a minute than it had. A kind or a
  small thing to do about day 7 or 8 would mend that without touching the
  two months; moving the otter and the seal does not (see the first week,
  above).
- **Residents** are paced now: see the residents, below.

## The residents

Paced after the pool, for the same `mod` player; the page on how they are
seen eating (`docs/residents-eating-design.md`) has the numbers and why.
The tool plays them when it looks: it hatches and molts what is ready, sets
what each eats (`RDIET=shell|fish|mix`, `RPORTION`), pets and feeds if
told (`RPET=1`, `RFEED=1`), and lets a full-grown one go once `RKEEP`
(2) are kept. `RES=0` leaves the eggs unhatched, which is the pool as it
was paced. Its `M` lines say each hatching and molt with its day and the
counts a form is decided by, the waits for a meal (from sitting down or
from the meal before, to the next meal or the sitting's end, so a morning
slept through is a wait), the hours asleep and making do, and what was
bought back after the residents.

**A life**, `mod`, 76 days, one seed, from 5 January and from 9 April:

|                                            | day          |
| ------------------------------------------ | ------------ |
| the first egg hatched                      | 0.1          |
| second stage's form                        | 2.0 to 2.1   |
| third                                      | 6.3 to 7.0   |
| fourth                                     | 13.1 to 13.3 |
| last form                                  | 23.1 to 24.0 |
| the second place opens and its egg hatches | 7.0 to 7.1   |
| the second resident's last form            | 30.1         |
| the third hatches                          | 23.2 to 24.1 |
| the third's last form                      | 46.1 to 47.1 |

So a stage takes about 2, 4 to 5, 7 and 10 days, a life 23 to 24, and the
six ends of the line about four lives. `modIdle`, which only glances, is
a day or two behind at each (last forms on days 25.1 to 25.3, 32.0 to 32.2
and 49.0 to 49.1): the molts wait for a glance, 6.4 to 6.8 hours in all.

Two ways of raising one, each run once (`mod`, 76 days, from 20 July, all
fish). **Kept lean** a life takes twice as long: stages of 4, 9, 13 and 20
days, the last form on day 46.2 and the second resident's on day 59.0,
with a meal every 466 seconds at the median. **Petted and fed by hand at
every glance** it is quicker, the last form on day 18.0. Neither sleeps
more nor takes a kind below thirty-one.

**Meals.** With the pool open a meal comes every 240 seconds at the median
and nine in ten within 300; about 10,100 in the 76 days, 3,800 of them
while the pane was looked at, and some 5,000 creatures more eaten while the
game was closed, at a quarter of the rate. Someone is eating for 99% of
the open time. The longest wait for a meal, counted from sitting down as
well as from the meal before, was 44 minutes, on day 0, before any kind
had passed thirty; on an ordinary day it is four or five minutes. (When
all three places hold full-grown residents and one is let go, the pool
waits two hours for the new egg; that is no wait for a meal, and is not
counted as one.)

**Sleep.** Of about 780 resident-hours of eating age with the pool open,
1.5 to 1.8 were spent asleep (an hour of it on day 0). A fish eater makes
do with the other food for 30 to 50 hours, most of them on the young
shores; one set to shells never needs to.

**The player who only glances sleeps more, and early.** `modIdle` (five
seconds on the hour) has 17.9 to 18.8 hours asleep, nearly all of them on
days 1 to 19: over half the open day on day 1 (4 to 5 hours of 8, and a
first meal up to five hours after sitting down), three hours or so on day
2, then an hour or two on one day in three until day 13 to 19, and none
after. Overnight the residents eat every kind down to thirty at the
quarter rate; by day a young pool has only a few of each kind over
thirty, they are eaten within the hour, and nothing is to spare until
the next hourly press buys them back. It is hours and not days, and it
passes as the pool grows; the `mod` player, who presses every ten
minutes, does not have it. It was left so: a lower `SPARE` for a young
pool would thin what is drawn, and holding the night's meals back a few
above `SPARE` would feed only the first hour of the morning.

**What it costs the pool.** A resident eats only a kind the pool holds
more than thirty of, so no kind is eaten bare and none below what a
picture shows. The orca comes a day or two either way of where it came:
from four start dates, on day 59.3 to 62.0 with residents against 60.0 to
60.3 without (all shells the earliest, all fish the latest, which eats
the kinds the orca's road needs), and pearls on days 30 and 60 are within
five of what they were. `modIdle` meets the orca on day 67.2 to 69.1
where it met it on 68.2 to 69.0: there the residents' gift about pays for
their meals.

**What it does to the looking.** What is eaten is cheap to buy back, so
the follow press buys it back: about 14,900 creatures in 76 days, and
4,500 to 5,300 presses that did nothing else, of 7,000 to 7,900 (there
were 2,495). The tool counts those apart, so that "glances that found
something to buy" still means a kind, a level or a ride: 51 to 57% in the
first week where it was 47 to 53%. The owner should judge whether a press
at nearly every glance is wanted; leaving the buying back to the press's
second line would be the place to change it.

**The marks.** Counted per stage, as before, at the molt that leaves it:
the last stage but one saw 157 to 161 tendings, about 2,700 bubbles caught
(the tool's player catches every one that ripens while it is open, which
nobody does) and 2 to 4 spring tides; the tool's player never pets. Hence
150 tendings, 300 bubbles, 3 spring tides and 40 cares. A player who pets
and feeds at every glance counts 103 to 163 cares in the two days of the
second stage and 320 to 359 in the third, so 40 is reached by anyone who
feeds by hand a few times a day and missed only by one who never does;
if the mark is meant to take some care to reach, it wants to be nearer 150. That is the owner's to say, and it stands at 40.

**The owner's pool**, played on for 30 days with all set to fish: the egg
hatches in the first two hours, and the hatchling never sleeps (the pool
passes thirty of a kind while the egg warms); it makes do for 28.8 hours
of 420.

## What real time did to the pace

Measured as 0.6.0 went onto real time, before the pace was set; the tide's
rules are unchanged since, so these stand.

- Over weeks, next to nothing: over a whole run the tide gave every player
  between 98.2% and 101.9% of what an even tide would have.
- **The first spring tide** depends on where the sea stands as the pool is
  begun: for the mod player after 120 minutes open from a start at high
  water and 160 from one at low; for the keen one after 37 and 57.
- **A day's income against the average**, for the nine-to-five player: by
  the rule, between 67% and 118% of an even tide's with the tide upgrade
  full and the pool alone, 70% to 120% with both shores; played, 66% to
  125%; over any fourteen days running, 98% to 103%. What a day actually
  gathers swings wider, 63% to 145%, because a growing pool leans on its
  last hours.
- **The casual player** is about two days in 24 slower than on 0.5.4's
  clock: its three visits are no longer evenly spread, and more of the night
  runs past what time away pays for.
- **Bubbles** come in all waters and are 1.4% to 1.5% of a mod player's
  day, about a fifth of a keen player's with taps.
- **The three deeds for tides** come on days 1, 7 and 31 for everyone.
- **The jellyfish and the deed for a fifth kind of visitor** belong to
  whoever is there after half past six in the evening: the nine-to-five
  players never meet one.

## Not measured

- One seed for each start date. `mod` was run in three zones and from
  January to September 2026; every other player at UTC+8 only, from
  January and April.
- The players are the tool's: one who follows the next step's advice to the
  letter and rides the spring tide as the shell fills, and one crude eager
  one from a single date. Nobody was watched playing, and a player who
  hoards for one kind was not tried.
- The follow button was pressed in the pane's tests and, by hand, on the web
  page in a browser; not by a person in the Claude desktop app. A press of
  500 purchases was not timed there.
- `modNight`, `keen`, `casual`, `daily5` and `hourly5` were run from one or
  two dates, and only `casual` past day 75.
- The old pools played on are five made by 0.6.0's own `mod` player and
  the owner's, one date each, with no time away at the handover. A real
  0.6.0 save with residents was not played on (residents kept by the old
  numbers are read as far along as they were; a test holds that).
- Residents were played by `mod` from four dates (January, April, July
  and October 2026) and by `modIdle` from three, one seed each, and on
  the owner's pool for 30 days; kept lean, and petted and fed by hand,
  once each. No other player was run with them. The mark for bubbles is
  a guess from a tool that catches every bubble. Once all three places
  hold full-grown residents nothing eats until one is let go; the tool
  lets go past two.
- `hourly5w` was not run again.
