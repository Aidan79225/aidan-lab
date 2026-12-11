---
name: pace
description: Measure Little Tide Pool's pace with tools/pacing.js - how long each kind of player takes to meet each creature, spring tide and resident form - against the goals in docs/pacing.md. Use before and after any change to prices, outputs, pearls, tides, residents or the advice, and whenever the owner asks how fast the game goes.
---

# Measure the pace

The pace is measured, not reasoned about. Prices and outputs are not changed
without the owner's decision; measure, then propose.

Work in `C:/Users/Aidan/aidan-lab/tidepool`. `docs/pacing.md` holds the goals,
how they were reached and every knob; read "How it is measured" and "The pace
as it stands" first.

## The command

```sh
node tools/pacing.js [days=30] [seeds=5] [player] [dates=1]
```

Players (`PLAYERS` in tools/pacing.js): `mod` (09:00-17:00, half a minute in
every ten, one press a second, work stirs the water: the one that matters
most), `modNight`, `modIdle` (five seconds on the hour), `keen`, `keenSlow`,
`keenReal`, `casual` (ten minutes three times a day), `daily5`, `hourly5`,
`machine` (the floor under every figure).

Environment: `START=2026-01-05` first date, `ZONE=480` minutes east of UTC,
`STEP=1` days between start dates when `dates` > 1, `PHI=0` start nearest low
water (0.5 high), `FOLLOW=0` press the shop's buttons instead of the advice,
`STRAT=eager`, `FROM=<save.json>` play on from a kept pool (never one of the
owner's saves committed to the repo), `RES=0`, `RDIET`, `RPORTION`, `RPET=1`,
`RFEED=1`, `RKEEP`, `DETAIL=1`.

## Runs take minutes: run them in the background

A 76-day run of `mod` takes one thread about two minutes; each run gets a
thread. Start long runs with the Bash tool's `run_in_background`, output to
the session scratchpad, and read the file when it finishes:

```sh
START=2026-01-05 ZONE=480 STEP=3 node tools/pacing.js 76 1 mod 6 > "$SCRATCH/pace_mod.txt" 2>&1
node tools/pacing.js 100 3 casual > "$SCRATCH/pace_casual.txt" 2>&1
PHI=0 node tools/pacing.js 1 3 keen > "$SCRATCH/pace_keen_low.txt" 2>&1
```

(`$SCRATCH` is the session's scratchpad folder; give its full path.) Lines
beginning `R` are the real clock's: the day each kind was first met and each
spring tide ridden; `M` lines are the residents'.

## The goals (docs/pacing.md, set at 0.6.0 for weeks)

For `mod`: the first ten kinds on day 1, the otter about day 4, the seal about
day 12, the reef opens on day 21-22, the orca (last kind) on day 60-61.
`modIdle` meets the orca about day 68, `casual` about day 100. A new pool's
first spring tide after 2 to 2 2/3 hours open. A resident takes 23-24 days
from egg to last form, eats about every four minutes while the pool is open.
A nine-to-five day gathers about 2/3 to 1.5 times what an even tide brings.

Report the spread over seeds and start dates, the figures before and after a
change side by side, and which players were not run.
