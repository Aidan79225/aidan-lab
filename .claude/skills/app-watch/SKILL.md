---
name: app-watch
description: Read what the Claude desktop app really does with Little Tide Pool's backdrop from the store's `watch` account (how often it asks, which backdrop is drawn, how many new pictures the stage hands), and add a figure to that account when something is seen only in the app. Use before reasoning about any stage or backdrop behaviour in the app, e.g. stills instead of a playing shader.
---

# Watch the app

Measure in the app before reasoning about it. The 0.6.2 rule that took a stage
unasked for half a second as "away" was reasoned, not measured: the desktop
app asks about twice a second, so every ask looked like a come-back, the stage
handed a new picture each time and its shader never played (fixed in 0.6.4).
The watch account is how that was found.

## Read it

The mod keeps it in Claude's own store, written by
`tidepool/src/infrastructure/claude/store_watch.ts` every 10 s from a session
whose backdrop is being drawn:

`C:/Users/Aidan/.claude/plugins/store/little-tide-pool_tide-pool-*.json`, key
`watch`: an array of up to 18 stretches (the last three minutes), each

| field           | what it is                                                                      |
| --------------- | ------------------------------------------------------------------------------- |
| `from`, `until` | the stretch's first and last ask, ms since 1970                                 |
| `asks`          | how many times the app asked for the backdrop                                   |
| `gaps`          | gaps between asks counted by upper bound: <=150 ms, <=500 ms, <=3000 ms, longer |
| `longest`       | the longest gap, ms                                                             |
| `pictures`      | how many times the picture handed changed (each restarts a shader)              |
| `covered`       | how many of those were under a cover                                            |
| `drawn`         | asks per what was drawn: the surface and the backdrop or shader file            |
| `bytes`         | the size of the last picture handed                                             |

Print it (reads `watch` only; the same file holds the owner's `save` and
`backups`: never print them, never copy the file into the repo):

```sh
node -e "const fs=require('fs'),p=require('path');const d=p.join(process.env.USERPROFILE,'.claude','plugins','store');for(const f of fs.readdirSync(d).filter(n=>n.startsWith('little-tide-pool_tide-pool-'))){for(const s of JSON.parse(fs.readFileSync(p.join(d,f),'utf8')).watch||[]){console.log(new Date(s.from).toISOString(),((s.until-s.from)/1000).toFixed(1)+'s','asks',s.asks,'gaps',s.gaps.join('/'),'longest',s.longest,'pictures',s.pictures,'covered',s.covered,JSON.stringify(s.drawn),'bytes',s.bytes)}}"
```

Ask the owner first to use the app the way that shows the problem (switch
sessions, leave it on the backdrop a minute) and say when; then read. A
stretch with `pictures` near `asks` means the stage is handing a new picture
on every ask: stills.

## Add a figure

When something is seen only in the app and the account does not count it:

1. Add the field to `Stretch` and `newStretch` in `store_watch.ts`, and count
   it in `countBackdrop` (or a sibling function there). It stays in
   `src/infrastructure/claude/`; the adapter or `hooks/register.tsx` only
   passes the value in.
2. Keep the account small: it is written to the store every 10 s.
3. `npm run check`, then release it (`/release`): the figure only exists once
   the owner runs the new version.
4. Read it as above, write what was measured, with its date and version,
   into `tidepool/docs/` (the facts table in `tidepool/CLAUDE.md` points
   there), and drop the figure when the question is answered.
