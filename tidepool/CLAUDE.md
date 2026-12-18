# Little Tide Pool: the rules of the work

An idle tide-pool game that runs as a web page (`index.html`) and, above all,
as a Claude desktop mod whose pool is the app's backdrop. The Claude desktop
stage is the core; the web page may lag behind it. `README.md` tells the game
and the stage; `docs/` holds the designs, the measurements and the reasons;
`docs/harness.md` the harness (check, lint, hooks, skills).

## The one check

```sh
npm run check            # everything, ~80 s; writes the stamp the commit guard needs
npm run check -- --quick # only what needs no app CLI; never stamps
```

It runs, in order: `npm test`, ESLint (layers and no comments; inline
`eslint-disable` config is off), the no-comment rule on its fixtures, the
hooks on their hostile cases, no comments where ESLint does not look (the
root's scripts, CSS, HTML), Prettier, strict `tsc` of the three
shader files against the types file, the cover shaders in step with
`stage_shader.ts`, the version in its four places, line endings (the CRLF
files are listed in `tools/harness/crlf_files.json`), nothing forbidden
staged, `plugin validate` (each shader "runs on any GPU", sharpness not under
its floor: `SHARPNESS_BASELINE` in `tools/harness/shader_lines.js`) and
`plugin test`. Run it before saying work is done and before any commit.

## Layers (Clean Architecture)

Dependencies point inward only. `harness/layers` in `eslint.config.js` holds it.

| Layer          | Folder                                    | Holds                                                                                           | May import                                                         |
| -------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Domain         | `src/domain/`                             | the rules: species, prices, tides, pearls, residents, the clock's arithmetic                    | domain only; no package                                            |
| Application    | `src/application/`                        | the use cases: a sitting (`Session`), advice, saves, backups                                    | domain                                                             |
| Presenter      | `src/presenter/`                          | one description per thing: the words (`text.js`, English and Chinese), view models, the painter | domain, application                                                |
| Adapter        | `src/adapter/web/`, `src/adapter/claude/` | drawing and wiring only, one front end each                                                     | inward layers, its own infrastructure, `claude-code` (Claude side) |
| Infrastructure | `src/infrastructure/web/`, `.../claude/`  | storage, sound, Claude's store                                                                  | domain, application, `claude-code` (Claude side)                   |
| Wiring         | `hooks/register.tsx`                      | the mod's entry: wires the Claude adapter to Claude's events, nothing else                      | src                                                                |

- The domain reads no clock and no I/O: no `Date`, `Math.random`, timers,
  `console`, `process`, DOM or storage (lint holds it). Time and chance are
  handed in.
- Rules live in the domain, use cases in the application. A rule is written
  once: the web page and the mod share rules, flow, words and drawing. Never
  copy any of it into an adapter; when an adapter needs a new view, add it to
  the presenter.
- Nothing imports `hooks/`. One breach is known and held by name
  (`look.ts` -> `hooks/make-colors.js`, `KNOWN_LAYER_BREACHES` in
  `tools/harness/eslint_rules.js`; TODO in `docs/harness.md`).
- `tools/` and `test/` may import `src/`; `src/` never imports them.

## Clean Code, as this project holds it

- Names say what a thing is for (`isCalm`, `stagePicture`, `STAGE_COVER_S`),
  not how it is built. Booleans read as questions (`isX`, `hasX`).
- Small functions with one job. Where a flag would switch behaviour, write two
  functions with two names.
- Constants are named and kept in one place; where two places must agree
  (a shader and the painter, a number in a test), a test holds them equal.
- No dead code, no commented-out code, no duplicated rule.
- The Google JavaScript and TypeScript style guides; Prettier holds the
  layout (`.prettierrc.json`), ESLint the rest.

## No comments

Comments are banned. The code alone says what it does. Instead of a comment:
a better name, a smaller function, a test whose name states the behaviour, or
a page under `docs/` (why a number is what it is, what was measured in the
app, what is not known).

- The rule is on: `harness/no-comments` (`tools/harness/eslint_rules.js`)
  reports every comment (line, block, JSDoc, JSX `{/* */}`, inside a template
  `${}`) in `**/*.{js,mjs,cjs,ts,tsx}` (`.d.ts` included) except
  `node_modules/`, `.claude-plugin/types/` and `hooks/make-colors.*`, and
  the ESLint step of `npm run check` fails on one. `//` in a string, a URL,
  a regex or template text is not a comment; a shebang is allowed.
- Its switch is the one const `NO_COMMENTS = 'error'` at the top of
  `eslint.config.js`; never turn it off. The after-edit hook lints the edited
  file with the same config and names any comment's lines.
  `tools/harness/no_comments.test.js` (a step of the check) holds the rule
  and the switch to their fixtures.
- No tool needs a comment today (no `@ts-`, `eslint-disable` or JSX pragma).
  CSS and HTML are not linted for it; write none there either.
- What the old comments knew is in `docs/decisions/`; add to the page that
  covers the file:
  `domain-and-application.md` (`src/domain/`, `src/application/`),
  `game-and-hooks.md` (`hooks/register.tsx`, `game.ts`, `pane.tsx`,
  `look.ts`, the SVG context, `src/infrastructure/`, `types/`),
  `stage.md` (`stage.js`, `pool_picture.js`, `svg_motion.js`, the shaders,
  `tools/stage_shaders.js`), `presenter-painter.md` (the painter, `art.js`,
  `resident_art.js`), `presenter-words.md` (the words, the HUD, the web
  page), `tests-and-tools.md` (`test/`, `tools/`, `eslint.config.js`).

## Facts of the app, measured (not in the types file)

| Fact                                                                                                                                                       | Written down in                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| The desktop app asks for the backdrop about twice a second (0.6.3 watch account)                                                                           | README ("how the pane differs"), `docs/decisions/game-and-hooks.md`, test "the app asks twice a second" in `test/stage.test.ts` |
| A shader's first draw takes 1.5 to 2 s after a backdrop shows (probe, 0.5.3)                                                                               | `docs/gpu-scenery-design.md` s9, README "How the pane differs"                                                                  |
| A new picture under a shader restarts it, its `time` at 0                                                                                                  | README, `docs/gpu-scenery-design.md` s9                                                                                         |
| A `values` entry is eased by the app and kept to 10 bits                                                                                                   | `docs/gpu-scenery-design.md` (top), `docs/decisions/tests-and-tools.md`                                                         |
| A picture that moves by itself keeps the app busy and its cover on; a new picture on every ask (0.6.2) left only stills                                    | README ("holds nothing that moves"), `docs/gpu-scenery-design.md` s9, `docs/decisions/game-and-hooks.md`                        |
| The theme (and so the backdrop) is per session; each session runs its own mod                                                                              | the types file, `$.theme.set` (not yet in `docs/`)                                                                              |
| A still picture is left out once its tags written out (`<a/>` as `<a></a>`) pass 131,072; colours in attributes are not counted longer (probe, 2026-12-18) | `docs/gpu-scenery-design.md` s12                                                                                                |
| No stage on a phone: it gets the classic picture                                                                                                           | README, `docs/decisions/game-and-hooks.md`                                                                                      |

A new fact goes into `docs/` with its date, version and how it was measured,
and a line here.

## How to work

- Measure in the app before reasoning about it: the store's `watch` account
  (`/app-watch`), or a throwaway probe mod the owner looks at (`/probe`).
  The 0.6.2 half-second rule was reasoned and wrong: the app asks twice a
  second, so the stage handed a still picture on every ask.
- Look at pictures, not only tests (`/look`; the web game at
  `npm start`, http://localhost:8765). Report what the screen shows.
- Say what is not verified, plainly, every time.
- API facts come from the types file the `plugin-authoring` skill names
  (`.../plugin-authoring/types/claude-code.d.ts`, with `look.md` and
  `reference.md` beside it), never from memory.
- Use the app's own CLI, never the `claude` on PATH (an older build that
  wrongly refuses `$` passed to an imported function). Its path on this
  machine is in the root `CLAUDE.md`; `npm run check` finds it by itself.
- Pace is measured (`/pace`, `docs/pacing.md`). Game rules, prices and pace
  change only on the owner's decision: measure and propose first.
- Answer the owner in Traditional Chinese; code, docs and commit messages
  in English.

## Rules that do not bend

- Commit straight to `main`; no pull request, no branch. The message is
  `Tide pool X.Y.Z: <what the player or owner gets, and why>` (read
  `git log` for the voice). No model name, no `Co-Authored-By`, no
  "Generated with". Commit only when asked; never stash.
- Ask the owner before every push. "Push 並更新" means push, then update
  the installed mod. The steps are `/release`.
- Anything users get bumps the version in four places: `package.json`,
  `package-lock.json` (top and `packages[""]`), `.claude-plugin/plugin.json`.
- The owner's save (the store file, `/tidepool save` text, a backup) never
  goes into the repo.
- Never touch `hooks/make-colors.js` or `hooks/make-colors.d.ts`, not even
  their comments.
- Never use `res` in the stage shader. After editing
  `src/adapter/claude/stage_shader.ts`, run `npm run shaders` (writes
  `stage_shader_cover_0_5.ts` and `stage_shader_cover_1.ts`).
- All player text in `src/presenter/text.js`, English and Chinese.
- Line endings: many files are CRLF in the working tree (index LF,
  `core.autocrlf=true`). Check `git ls-files --eol <file>` before and after an
  edit and keep the file's own ending; never `sed -i` a CRLF file. The check
  fails on a file that mixes them, on a listed CRLF file turned LF, and on a
  new CRLF file (`tools/harness/crlf_files.json`).
- Plugin tests (`test/*.test.ts(x)`, run by `plugin test`): `test(name, body)`
  or `test(name, options, body)`, never a third timeout argument; import only
  the project's own files and `claude-code` / `claude-code/testing` (no
  `node:fs`); no two declarations of one name in a file. `npm test` runs the
  node tests (`*.test.js`).
- Scratch goes in the session's scratchpad, never in the repo; `.claude/`
  holds only `settings.json` and `skills/` in git. `rm -rf`, `find -delete`,
  `git clean`, `git reset --hard`, `git stash`, `git checkout -- <files>` and
  `git restore <files>` in this repo are refused by a hook; a recursive
  remove of a path given as an unset variable, or piped in, is refused too.
  Undo a change by editing the file back.

## The harness

Skills (`.claude/skills/`): `release`, `look`, `pace`, `app-watch`, `probe`.
Hooks (`.claude/settings.json`, scripts in `tools/harness/`): the commit
guard, the push ask, the destructive-command guard, the after-edit notes;
their hostile cases in `tools/harness/guards.test.js`. They live at the
repository root and are read from the session's starting folder: a session
started in `tidepool/` may run without them, so start at the root.
The golden record (`tools/harness/golden.js --write` before a refactor that
must not change behaviour, `--compare` after; the record stays in scratch).
How each works and was tested: `docs/harness.md`.
