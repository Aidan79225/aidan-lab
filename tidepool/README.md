# Little Tide Pool 小潮池

An idle game about keeping every mouth in a tide pool fed. It runs in two
places from one codebase:

- **In a browser** — `index.html`, plain HTML5 canvas, no build step.
- **Inside Claude** — this folder is also a Claude mod: the game in a pane
  beside the conversation, your own pool as the backdrop, sea colours and surf.

Both run the same rules, the same game flow, the same words and the same
drawings. A save copied from one loads in the other.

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
