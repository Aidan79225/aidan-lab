# Little Tide Pool 小潮池

An idle game about keeping every mouth in a tide pool fed. It runs in two
places from one codebase:

- **In a browser** — `index.html`, plain HTML5 canvas, no build step.
- **Inside Claude** — this folder is also a Claude mod: the game in a pane
  beside the conversation, your own pool as the backdrop, sea colours and surf.

Both run the same rules, the same game flow, the same words and the same
drawings. A save copied from one loads in the other.

## How it plays

- **Creatures** make nutrients, and each eats the kind before it: a pool
  where every mouth is fed blooms. Buying x10 or max stops before a creature
  that would leave the pool making less than it did.
- **Taps and bubbles** are a bonus on what the creatures make, never the bulk
  of it. A tap is worth a little under half a second of what every shore
  makes, and its full share comes at most once a second: tapping faster
  shares it out. A glowing bubble is worth two and a half seconds. The
  Helpful current only brings in a bubble nobody caught, as it fades, for a
  twentieth of its worth.
- **Pearls** come with a spring tide, from all the life the tides have ever
  carried off, so when a tide is ridden changes nothing. Each pearl adds +2%
  to everything, spent or not. The shell holds 20 new pearls the first time
  and 10 more after each tide; what it cannot hold waits for the next one.
  A spring tide carries off the creatures on the shore you stand on; the
  other shore and the tending stay, and nutrients start afresh. At 250
  pearls the reef opens: both shores keep working, and time away pays for
  both.
- **Tending** makes everything on every shore 3% stronger, for good: it takes
  no room and the spring tide leaves it be. A tending costs what your best
  shore made in about an hour at its best. Buying x10 or max tends that many times at once,
  and the button says so.
- **Residents** are creatures raised one by one. Once a goby has been bought,
  a Rivetroe is laid in the sand; it hatches and grows through six stages,
  and how it is raised decides what it becomes: what it eats (shelled
  creatures or fish), whether it is kept full or lean, how much it is petted
  and fed by hand, how many bubbles are caught by hand (twice as many while
  Claude's work stirs the water), how often the shores are tended, and how
  many spring tides it lives through. Its card always says what it will
  become if raised the same way. When it is ready, Molt changes its form;
  an Auto molt switch does it unasked. Residents eat creatures from the pool
  now and then and sleep when there is nothing to eat. Spring tides leave
  them and their progress be. Up to three live in the pool at once; each
  stage adds a little to everything the shores make. The Tide Roe line has
  sixteen forms and six ends; more lines will come.
- A save from 0.1.6 or before is brought to these rules once: the pearls spent
  on Strong fingers and Fat bubbles come back, the pearls a spring tide
  would have brought then are given, and the shores are tended enough that
  they make no less than they did. The next-step line tells what was done,
  beside the next step, until a pearl is spent or a spring tide ridden.

`npm run pacing` plays the game by itself as several kinds of player and says
how long each stage took (`node tools/pacing.js [days] [seeds] [player]`).

## Layers

Dependencies point inwards only: nothing in a layer knows the ones below it in
this list.

| Layer          | Folder                                    | What it holds                                                                                                                                                                                                         |
| -------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain         | `src/domain/`                             | The rules: species, prices, tides, pearls, visitors. Pure functions over a plain state object.                                                                                                                        |
| Application    | `src/application/`                        | One sitting at the pool (`Session`): time passing, visitors and bubbles, buying, spring tides; and what a save is. No screen, sound or storage.                                                                       |
| Presenter      | `src/presenter/`                          | What the player is told and shown, as plain values and as drawing calls on a 2D context: the words (`text.js`), the HUD and the book as view models, the creatures (`art.js`) and the whole pool (`pool_painter.js`). |
| Adapter        | `src/adapter/web/`, `src/adapter/claude/` | One front end each. The web one owns the DOM, the canvas and the pointer. The Claude one owns the pane, and a 2D context that writes SVG, so the same painter draws there.                                            |
| Infrastructure | `src/infrastructure/`                     | The outside world: `localStorage` and Web Audio for the web, Claude's store for the mod.                                                                                                                              |

`hooks/register.tsx` is the mod's entry point and only wires the Claude
adapter to Claude's events.

## Run it

```sh
npm install          # only for the checks below; the game itself needs nothing
npm start            # serves the web game at http://localhost:8765
npm test             # the rules, the game flow, the save, the SVG picture
npm run lint         # ESLint and Prettier
npm run format       # fix what can be fixed
claude plugin validate .   # the mod, as Claude will read it
claude plugin test .       # plays the game through the pane
```

## Play it inside Claude

In a Claude Code terminal session:

```
/plugin install little-tide-pool --marketplace Aidan79225/aidan-lab
```

Answer `y` to add the marketplace and pick a scope. The pane opens with the
session; `/tidepool` opens it again, `/tidepool save` prints your save and
`/tidepool load <save>` takes one up, from here or from the web game.

Older saves are kept behind the one in play: one an hour, the last of each
of the days before, and one before a save is loaded, a spring tide, or a
going back. `/tidepool backups` lists them and `/tidepool restore <number>`
goes back to one. What you do in the pane is answered over the pool: a ring
and the figure it came to, and a heart for a visitor greeted.

The pool saves itself, and every session plays the same one: what is done in
one shows in the others within a second, visitors and bubbles included.
Every message you send is a tap, and the work Claude does stirs the water:
each tool call, and each answer for three, brings the next bubble and visitor
two seconds nearer, ten stirs at once at most, then one more every six seconds. Catching and greeting stay
yours to do.

When nobody sat at the pool for a while, the session that comes back first is
told how long it was and what the pool gathered meanwhile, as the web game
tells it. That is paid once and told once, however many sessions are open; a
session that starts beside one still playing has not been away at all.

What differs from the web game: the pane has no canvas to touch, so everything
is a button (tap the water, catch a bubble, greet a visitor), ornaments are set
down for you instead of dragged, and the picture is painted afresh only when
the pool looks different. In between it moves by itself: the painter says how
each creature, cloud and bubble is moving, and the picture carries that on in
CSS from the moment it was painted.

## Style

The code follows the Google JavaScript and TypeScript style guides. Prettier
holds the layout (`.prettierrc.json`) and ESLint the rest (`eslint.config.js`).
