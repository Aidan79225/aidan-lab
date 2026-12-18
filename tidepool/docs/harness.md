# The harness

What keeps the work on Little Tide Pool to its rules without anyone having to
remember them: one check command, lint rules for the architecture and for the
ban on comments, project skills for the procedures that repeat, and hooks that
guard commits, pushes and destructive commands. The rules themselves are in
`tidepool/CLAUDE.md`; this page says how each part works, where its format
comes from, and how it was tested (built at 0.6.4, December 2026).

## The parts

| Part            | Files                                                                                                                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instructions    | `CLAUDE.md` (repository root: what the repo is, the language rule), `tidepool/CLAUDE.md` (the project's rules)                                                                                      |
| One check       | `tidepool/tools/harness/check.js`, run as `npm run check`; `shader_lines.js` (the validate floors); `crlf_files.json` (the files kept CRLF); `repo.js` (shared helpers)                             |
| Lint            | `tidepool/eslint.config.js`, local rules in `tidepool/tools/harness/eslint_rules.js`, the no-comment rule's fixtures in `no_comments.test.js`                                                       |
| Skills          | `.claude/skills/{release,look,pace,app-watch,probe}/SKILL.md`                                                                                                                                       |
| Hooks           | `.claude/settings.json`; scripts `guard_commit.js`, `guard_push.js`, `guard_destructive.js`, `after_edit.js`, with `commands.js` (reading a shell command); their hostile cases in `guards.test.js` |
| Golden record   | `tidepool/tools/harness/golden.js` (not part of the check; see [The golden record](#the-golden-record))                                                                                             |
| Comment strip   | `tidepool/tools/harness/strip_comments.js` (the tool that removed the comments; the check reuses its parser)                                                                                        |
| Ignored scratch | `.gitignore` at the root: `.claude/worktrees/`, `.claude/launch.json`, `.claude/settings.local.json`, `.claude/**/*.png`, the check stamp                                                           |

Everything is plain Node (no bash), so it runs the same from Git Bash and from
PowerShell.

## Where each format comes from

Read from the official documentation on 2026-12-11, not from memory
(`docs.claude.com/en/docs/claude-code/*` now redirects to
`code.claude.com/docs/en/*`):

- CLAUDE.md: <https://code.claude.com/docs/en/memory>. Files in the starting
  folder and the folders above it load at launch; a `CLAUDE.md` in a
  subfolder (`tidepool/CLAUDE.md`) loads on demand when Claude works there;
  "target under 200 lines per CLAUDE.md file".
- Skills: <https://code.claude.com/docs/en/skills>. Project skills are
  `.claude/skills/<skill-name>/SKILL.md` with YAML frontmatter; all fields are
  optional, `description` recommended ("what the skill does and when to use
  it"), `name` defaults to the folder's name; description and `when_to_use`
  together are cut at 1,536 characters in the listing.
- Settings: <https://code.claude.com/docs/en/settings>. `.claude/settings.json`
  is the shared project file, meant to be committed; Claude Code reads it from
  the session's starting folder ("to use a file committed at the repository
  root, start Claude Code there"); `.claude/settings.local.json` is personal
  and must be git-ignored by hand when made by hand. Strict JSON, no comments.
- Permissions: <https://code.claude.com/docs/en/permissions>. Rules are
  evaluated deny, then ask, then allow; `Bash(git push *)` also matches a bare
  `git push` and any subcommand of a compound command; it does not match
  `git -C . push`; PowerShell rules have the same shape. A hook's decision does
  not bypass an ask rule.
- Hooks: <https://code.claude.com/docs/en/hooks>. `hooks.PreToolUse` /
  `hooks.PostToolUse` hold matcher groups (`"matcher": "Bash|PowerShell"` is an
  exact-name list) of handlers `{"type": "command", "command", "args",
"timeout"}`. Exec form (`command` plus `args`) bypasses the shell, and on
  Windows `command` must be a real executable: so `"command": "node"`, the
  script in `args` with `${CLAUDE_PROJECT_DIR}`. The hook gets JSON on stdin
  (`tool_name`, `tool_input.command` or `tool_input.file_path`, `cwd`). Exit 2
  blocks a PreToolUse call and its stderr goes to Claude; any other non-zero
  exit is a non-blocking error (the call goes on). A PreToolUse hook may print
  `{"hookSpecificOutput": {"hookEventName": "PreToolUse",
"permissionDecision": "ask", "permissionDecisionReason": ...}}`, the reason
  shown to the user; a PostToolUse hook adds
  `hookSpecificOutput.additionalContext` beside the tool result.

## The one check

```sh
cd tidepool
npm run check                  # all of it, about 80 s
npm run check -- --quick       # only what needs no app CLI (about 65 s); never writes the stamp
npm run check -- --allow-skip  # exit 0 even if the app CLI is missing (no stamp then)
```

Each check is printed `[PASS]`, `[FAIL]` or `[SKIP]` with its time; a failure
prints its problems and, for `npm test` and the harness's own tests, the
lines naming the failing tests and the first lines of each error (otherwise
the last 30 lines of its output).

1. `npm test`: the package's `test` script.
2. ESLint: `node node_modules/eslint/bin/eslint.js .`, the layers and the
   no-comment rule included. `linterOptions.noInlineConfig` is on, so no
   `/* eslint-disable */`, `// eslint-disable-line` or `/* eslint rule: off */`
   switches a rule off (each is itself a comment, reported), and an unused
   disable directive is an error.
3. The no-comment rule on its fixtures: `node tools/harness/no_comments.test.js`
   (see [The rule against comments](#the-rule-against-comments)), the
   inline-config forms above among them.
4. The hooks on their hostile cases: `node tools/harness/guards.test.js`.
   Commit and push forms (`"git" commit`, a full path to git, `bash -c '...'`,
   `git -c user.name="A B" ...`, an alias from `git config` or an inline
   `-c alias.x=...`), the destructive forms (below), mentions that must pass
   (a heredoc body that only writes a file, `echo "do not git clean"`, a quoted
   `node -e` argument), and commit messages run through `guard_commit.js`
   ("a haiku-like pool" passes; "written with Sonnet", `claude-opus-4`,
   `opus 4.1` and a `Co-Authored-By` are refused).
5. No comments where ESLint does not look: every tracked or untracked
   `.js .mjs .cjs .ts .tsx .jsx .css .html` outside `tidepool/`'s linted
   scripts (the root's `tools/make_covers.js`, `tidepool/`'s CSS and HTML),
   read with `strip_comments.js`'s parser.
6. Prettier: `--check src test tools hooks README.md docs`.
7. Strict tsc of the shaders: the three shader files and the newest types file
   (`%TEMP%/claude/bundled-skills/<version>/*/plugin-authoring/types/claude-code.d.ts`,
   or `TIDEPOOL_TYPES`) copied to a temporary folder with the strict tsconfig
   that was used by hand, then `tsc -p`. Skipped (and so failing without
   `--allow-skip`) where there is no types file.
8. The cover shaders in step: `shaderOf` from `tools/stage_shaders.js` is run
   in memory over `stage_shader.ts` for every cover in `COVERS`, and compared
   with the files on disk, so the tree is never written. Nothing in a cover
   file says it is generated; this step and the covers test are the guard.
9. The version in its four places: `package.json`, `package-lock.json` (top
   and `packages[""]`), `.claude-plugin/plugin.json`.
10. Line endings: from `git ls-files --eol` (and the bytes of untracked
    files), a file fails when the index holds CRLF or mixed endings, when the
    working copy mixes CRLF and LF, when a file listed in
    `tools/harness/crlf_files.json` (written once from `git ls-files --eol`,
    the files that were `w/crlf` at 0.6.4) is no longer CRLF, or when a file
    not on the list has become CRLF. The after-edit hook says the same of the
    file just edited. A file meant to change its ending is changed on the
    list too. The list holds for this machine's working tree
    (`core.autocrlf=true` and a history of mixed endings). A checkout
    without `core.autocrlf=true` (the Mac's, since 0.6.7) writes every file
    LF, so there the list is not read and every file is held to LF
    (`isCheckedOutWithCrlf` in `tools/harness/repo.js`).
11. Nothing forbidden staged: `.claude/` scratch (anything there but
    `settings.json` and `skills/`), the check stamp, `hooks/make-colors.*`, and
    an owner's save, by name (`little-tide-pool_*`, or a `.json`/`.txt`/`.sav`
    named save or backup) or by shape (JSON, or base64 of JSON, holding two of
    the store's keys `save backups backdrop watch`, a save's `st` and `lang`,
    or a pool's `life counts level pearls springs habs`).
12. `plugin validate` with the app's CLI: it must exit 0 and say "Validation
    passed"; each shader line must say "runs on any GPU" and its weak sharpness
    must not be under its floor. The floors are in one place,
    `tools/harness/shader_lines.js`: `SHARPNESS_BASELINE` (0.56, 0.91 for
    cover 0.5, 0.73 for cover 1) less `SHARPNESS_MAY_FALL` (0.02). Raise a
    baseline there when a shader gets sharper.
13. `plugin test` with the app's CLI: exit 0 and "0 fail".

Known `plugin validate` warnings, none of which fails it: no author
information; the types file declares nothing on `$`; gating hooks without
`.catch`; the old LICENSE, icon, hooks-module and TS7016 notes;
`store_watch.ts` TS2532 (there at HEAD 0.6.4); and, since the harness,
"CLAUDE.md at the plugin root is not loaded as project context" for
`tidepool/CLAUDE.md`. That file is for Claude Code sessions in this
repository, not for the plugin; but the marketplace's source is
`./tidepool`, so it, `docs/` and `tools/harness/` go out with the plugin
(an owner's decision; see Not verified).

The app's CLI is the newest `claude.exe` under
`%LOCALAPPDATA%/Claude-Data/*/claude-code/<version>/<build>/` (or
`TIDEPOOL_APP_CLI`). With none, the two checks are `[SKIP] skipped: no app
CLI` and the run exits 1 unless `--allow-skip`.

The stamp: before and after the checks, the content of the working tree is
hashed as git would commit it with everything added (`git add -A` into a copy
of the index, then `git write-tree`; tracked and untracked files, ignored ones
left out). Only a full run with nothing failed or skipped, on a tree that did
not change while it ran, writes that hash to `tools/harness/.check-stamp`
(git-ignored); a full run that fails deletes it, a quick run leaves it
as it was. The commit guard compares it with
the tree's hash at the moment of the commit, and then with the tree the
commit would record: the real index, after the command's own `git add`
invocations are run into a copy of it (and `git add -u` for `commit -a`).
So a commit of a partly staged tree, never checked as such, is refused
even though the working tree was checked.

### The check as it stands (2026-12-11)

```
app CLI: ...\Claude-Data\...\claude-code\2.1.341\...\claude.exe
[PASS] npm test (28.5s)
[PASS] eslint (2.3s)
[PASS] the no-comment rule on its fixtures (0.6s)
[PASS] the hooks on their hostile cases (1.5s)
[PASS] no comments where ESLint does not look (0.0s) - 3 files
[PASS] prettier (2.3s)
[PASS] shader types (strict tsc) (0.6s) - types: ...\bundled-skills\2.1.335\...\claude-code.d.ts
[PASS] shader covers in step with stage_shader.ts (0.0s)
[PASS] version in its four places (0.0s) - version 0.6.4
[PASS] line endings (0.1s)
[PASS] nothing forbidden staged (0.0s)
[PASS] plugin validate (1.7s) - stage_shader.ts 0.56, stage_shader_cover_0_5.ts 0.91, stage_shader_cover_1.ts 0.73
[PASS] plugin test (14.9s) - 61 pass, 0 fail
All checks passed. Stamp ... written for the commit guard.
```

### Broken on purpose

After the review fixes (same day): a CRLF file turned wholly LF
(`src/application/session.js`, restored after) is named by the line-endings
step and the after-edit hook ("was CRLF and is now LF"); a failing `check`
appended to `test/clock.test.js` shows `[FAIL] npm test` with `✖ broken on
purpose by the fixer` and the assertion with that name in front; HEAD's
`tools/make_covers.js` gives the new comment step four comment ranges; moving
`paintBloom(frame, st);` after `view.front(false);` in `pool_painter.js`
fails `npm test` ("paintPool calls in this order: paintMotes(frame);").
Each was undone byte for byte.

Done in a copy of the repository under the session's scratchpad, so `src/`
and `test/` here were never touched; each break was undone and the copy's
quick check passed again after.

- A failing node test and a failing plugin test (an `assert.strictEqual(1, 2)`
  appended to `test/clock.test.js` with a CRLF line in an LF file, and a
  `test('a test broken on purpose', ...)` expecting 1 to be 2 in
  `test/stage.test.ts`): `[FAIL] npm test` (tail: `AssertionError
[ERR_ASSERTION]: broken on purpose`), `[FAIL] prettier`, `[FAIL] line
endings` (`tidepool/test/clock.test.js: the working copy mixes CRLF and
LF`), `[FAIL] plugin test - 61 pass, 1 fail` (tail: `(fail) a test broken
on purpose`), "Not all checks passed (4 failed, 0 skipped)", exit 1.
- A cover file out of step (`const COVER = 1.5;` in
  `stage_shader_cover_1.ts`): `[FAIL] shader covers in step with
stage_shader.ts`, "stage_shader_cover_1.ts is not what npm run shaders
  writes from stage_shader.ts (first difference at line 1244): run npm run
  shaders"; `npm test` failed as well (its own covers test).
- A version out of step (`package.json` at 0.6.5): `[FAIL] version in its
four places`, listing `package.json: 0.6.5` against 0.6.4 in the other
  three.
- No app CLI (`TIDEPOOL_APP_CLI=C:/nowhere/claude.exe`): the message "No app
  CLI: ...", `[SKIP] plugin validate`, `[SKIP] plugin test`, exit 1; with
  `--allow-skip`, exit 0 and still no stamp.
- The validate lines, fed to `shaderProblemsOf`: at the floor (0.89 for cover
  0.5) nothing; "runs on fast GPUs only", 0.88, and a missing file each
  reported.

## Lint for the architecture

`harness/layers` (`eslint_rules.js`) resolves every relative import (static,
re-export and literal `import()`) against the importing file and holds:

| A file in                    | may import                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `src/domain/`                | `src/domain/` only, no package                                                               |
| `src/application/`           | domain                                                                                       |
| `src/presenter/`             | domain, application                                                                          |
| `src/adapter/web/`           | domain, application, presenter, `src/infrastructure/web/`                                    |
| `src/adapter/claude/`        | domain, application, presenter, `src/infrastructure/claude/`, `claude-code*`                 |
| `src/infrastructure/web/`    | domain, application                                                                          |
| `src/infrastructure/claude/` | domain, application, `claude-code*`                                                          |
| `hooks/`                     | all of `src/`, `claude-code*`                                                                |
| `test/`                      | `src/`, `tools/`; `*.test.ts(x)` only `claude-code*` of packages, `*.test.js` Node built-ins |
| `tools/`                     | `src/`, any package                                                                          |

Nothing outside `hooks/` imports `hooks/`. The domain also may not name
`Date`, `performance`, timers, `requestAnimationFrame`, storage, `document`,
`window`, `navigator`, `fetch`, `console`, `process` or `Math.random`
(`no-restricted-globals`, `no-restricted-properties`); the domain does none of
these today.

Violations found in the code as it stands: one. `src/adapter/claude/look.ts`
imports `../../../hooks/make-colors.js`. It is held by name in
`KNOWN_LAYER_BREACHES` so the rule is on for everything else.

**TODO:** move what `look.ts` needs from `make-colors.js` behind the adapter
(the file is the owner's and is not to be touched, so this needs the owner's
word on where it may live), then empty `KNOWN_LAYER_BREACHES`.

`no-explicit-any` stays off for TypeScript: the app's surface hands out its
elements untyped, and JSX compiles to `h`.

## The rule against comments

The rule is on. `harness/no-comments` reports every comment token
(`context.sourceCode.getAllComments()`): line, block and JSDoc comments, a
comment in JSX braces or in a template substitution, in `.js`, `.ts`, `.tsx`
and `.d.ts` alike. A shebang is not reported, nor is `//` or `/* */` inside a
string, a URL, a regex or the text of a template literal (they are not
comment tokens). Its switch is the one const at the top of
`tidepool/eslint.config.js`:

```js
const NO_COMMENTS = 'error';
```

The ESLint step of `npm run check` applies it to the whole tree. The
after-edit hook lints the edited file with the same ESLint config, so it
speaks exactly when the rule would fail the check, and stays silent if the
switch is ever set to `'off'`. `tools/harness/no_comments.test.js` (the check's
step "the no-comment rule on its fixtures") lints fixture strings through that
config and fails if a case is reported wrongly: each kind of comment above
must be reported at its line; a string holding `// b /* c */`, a URL, a regex
holding `\/\/` and `\/\*`, a template literal holding `//` and `/* */`, a
shebang, and a comment in `hooks/make-colors.js` must not. With the switch at
`'off'` its eight "reported" cases fail, so the test also holds the switch on.

What the comments knew that code cannot say (why a number is what it is, what
was measured in the app, what one file promises another) is in
`docs/decisions/`:

| Page                                       | The comments of                                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/decisions/domain-and-application.md` | `src/domain/` (`clock.js`, `sim.js`, `residents.js`), `src/application/` (`session.js`, `save.js`, `advice.js`, `backups.js`)                                                  |
| `docs/decisions/game-and-hooks.md`         | `hooks/register.tsx`, `game.ts`, `pane.tsx`, `look.ts`, `svg_context.js`, `extent.js`, `transform.js`, `src/infrastructure/` (Claude and web), `types/index.d.ts`              |
| `docs/decisions/stage.md`                  | `stage.js`, `pool_picture.js`, `svg_motion.js`, `stage_shader.ts` and its covers, `tools/stage_shaders.js`                                                                     |
| `docs/decisions/presenter-painter.md`      | `pool_painter.js`, `art.js`, `resident_art.js`, the painter's side of `meal.js`                                                                                                |
| `docs/decisions/presenter-words.md`        | `text.js`, `translator.js`, `hud.js`, `next_step.js`, `nest.js`, `book.js`, `time_away.js`, `meal.js`, `whole_percent.js`; the web page (`game.js`, `style.css`, `index.html`) |
| `docs/decisions/tests-and-tools.md`        | `test/`, `tools/` (all but `tools/harness`), `eslint.config.js`                                                                                                                |

`tools/harness/strip_comments.js` took the comments out (it parses with the
TypeScript compiler, keeps a shebang and each file's line endings; run
`npx prettier --write` on what it prints). `js.configs.recommended`'s
`no-empty` is set to `allowEmptyCatch`, since an empty `catch` could
otherwise only stand with a comment in it.

It covers `**/*.{js,mjs,cjs,ts,tsx}` (`.d.ts` included) in `tidepool/`
but `node_modules/`, `.claude-plugin/types/` and `hooks/make-colors.*`
(`COMMENT_RULE_FILES` and `COMMENT_RULE_IGNORES` in `eslint_rules.js`), and
`covers/` and `_emu/`, which ESLint ignores altogether. Before the strip
(0.6.4) the covered files held 3,687 comments in 55 of 58 files; now they hold
none. `tools/stage_shaders.js` no longer writes its `// Written by ...` line
into the cover shaders, so the generated files pass too. No source file needs
a tool's comment (no `@ts-` directive, no `eslint-disable`, no JSX pragma).
CSS and HTML are not covered by the lint; they hold no comments either
(`style.css` lost its one), and `strip_comments.js` strips them too when it is run.

## Hooks

All are in `.claude/settings.json` (exec form, `node` with the script path),
and each reads the hook's JSON on stdin.

| Hook                   | Event, matcher                                      | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | On its own crash                                                                                    |
| ---------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `guard_commit.js`      | PreToolUse, `Bash\|PowerShell`                      | refuses (exit 2) a `git commit` in this repository when the stamp is not for the tree as it stands, when the tree the commit would record (the index after the command's own `git add`) is not the checked tree, when the staged set (plus changed and untracked files if the command also runs `git add` or `commit -a`) holds `.claude` scratch, the check stamp, `hooks/make-colors.*` or an owner's save, or when the message (the command text and any `-F` file) names a model (a capitalised Opus, Sonnet, Haiku or Fable, a family with a version such as `opus 4.1`, `claude-<...>`, Claude Opus..., GPT-n, Gemini; a lowercase "haiku" passes) or carries `Co-Authored-By` or `Generated with` | refuses, saying why, once it knows the command is a commit; before that it lets the command through |
| `guard_push.js`        | PreToolUse, `Bash\|PowerShell`                      | prints `permissionDecision: "ask"` for a `git push` in this repository                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | lets it through (the ask rule still holds)                                                          |
| `guard_destructive.js` | PreToolUse, `Bash\|PowerShell`                      | refuses (exit 2) the commands below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | lets it through                                                                                     |
| `after_edit.js`        | PostToolUse, `Edit\|Write\|MultiEdit\|NotebookEdit` | `additionalContext`: run `npm run shaders` after `stage_shader.ts`; a file left with mixed line endings; the lines of any comment `harness/no-comments` finds in the file (ESLint with the project config, so the same switch as the check)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | silent                                                                                              |

"In this repository" means: the `git` invocation's folder (the hook's `cwd`,
moved by any `cd`/`Set-Location` before it in the command, or by `git -C
<path>`) is inside the repository, or the command names the repository's path.

The push: both an ask rule (`"permissions": {"ask": ["Bash(git push *)",
"PowerShell(git push *)"]}`) and the hook. The rule is the documented way,
holds even if the hook fails, and is evaluated whatever a hook returns; the
hook's `ask` covers the forms the rule's pattern does not match, which the
permissions page names (`git -C . push`, `git -c ... push`).

What the destructive guard refuses, exactly:

- A recursive remove: `rm` with `-r`, `-R`, `--recursive` or a flag group
  holding r (Bash), or `Remove-Item`/`rm`/`ri`/`del`/`erase`/`rd`/`rmdir`
  with `-Recurse` or a prefix of it (PowerShell), when a target resolves
  inside the repository, or cannot be resolved (a variable neither assigned
  earlier in the same command nor in the environment, a command
  substitution) while the folder is the repository. Targets strictly under
  `%TEMP%/claude/s/<session>/scratchpad/` always pass; so does a target
  outside the repository (such as a probe in `~/.claude/dev-mods/`). A
  plain `rm file` is not matched.
- A remove whose targets come down a pipe (`Get-ChildItem src | Remove-Item
-Recurse`, `ls | xargs rm -rf`) while the folder is the repository.
- `find ... -delete` or `find ... -exec rm`, with a root in the repository.
- `git clean` (any form), `git reset --hard`, `git stash` and every stash
  subcommand but `list` and `show`, in this repository.
- `git checkout` of files (`--`, `-f`, `.`, a glob, or a word that is an
  existing path; `checkout -b` and a plain branch name pass) and `git restore`
  unless it is `--staged` alone, in this repository.

Git is found by the last part of its path, quoted or not (`"git"`,
`/mingw64/bin/git`, `git.exe`), inside `bash -c '...'` too; an option value
may be any run of quoted and unquoted pieces (`-c user.name="A B"`); an alias
is resolved from `git config --get-regexp ^alias.` or an inline
`-c alias.x=...` (a `!` alias is read as the shell text it runs). All guards
still read the command's text, not what runs, but before looking for git they
drop what is only mentioned: the body of a heredoc that does not feed a
shell, every argument of `echo`/`printf`/`Write-Output`/`Write-Host`, and the
quoted arguments of any program that does not run its arguments (`node -e
"..."`, `cat`, `grep`; `git`, shells, `eval`, `env`, `sudo`, `xargs`, `cd` and
the like keep theirs). The commit message is still read from the whole text.

### How the hooks were tested

Each script was run with sample JSON on stdin by
`runcases.mjs` (scratchpad), shaped as Claude Code sends it:
`{"session_id","cwd","hook_event_name","tool_name","tool_input":{"command"}}`.
R is `C:/Users/Aidan/aidan-lab`, T is R`/tidepool`, SP the scratchpad.

Push:

```
git push origin main          (cwd R)             exit 0, stdout {"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"A push publishes to GitHub. ..."}}
git push                      (PowerShell, cwd T) exit 0, the same ask
git -C /c/Users/Aidan/aidan-lab push origin main (cwd C:/Users/Aidan)  the same ask
cd /c/Users/Aidan/aidan-lab && git push          (cwd C:/Users/Aidan)  the same ask
git log --oneline -3          (cwd R)             exit 0, no output
git push origin main          (cwd SP)            exit 0, no output
```

Destructive:

```
rm -rf _emu                              (cwd T)  exit 2  Refused: a recursive remove of _emu (C:\Users\Aidan\aidan-lab\tidepool\_emu) inside this repository. ...
rm -rf "$UNSET_DIR"                      (cwd T)  exit 2  ... $UNSET_DIR (cannot be read as a plain path) ...
D=SP/harness/builder/tmp; rm -rf "$D"    (cwd T)  exit 0
rm -rf SP/.../tmp /c/Users/Aidan/aidan-lab/tidepool/docs  exit 2  ... /c/Users/Aidan/aidan-lab/tidepool/docs (C:\...\tidepool\docs) ...
rm -rf SP/harness/builder/tmp            (cwd T)  exit 0
rm -rf "/c/Users/Aidan/.claude/dev-mods/<session>/tide-probe"  exit 0
rm src/old.js                            (cwd T)  exit 0
git stash                                (cwd T)  exit 2  Refused: git stash in this repository. ...
git stash list                           (cwd T)  exit 0
git reset --hard HEAD                    (cwd R)  exit 2  Refused: git reset --hard in this repository. ...
git reset --soft HEAD~1                  (cwd R)  exit 0
git clean -fdx                           (cwd R)  exit 2  Refused: git clean in this repository. ...
cd SP/harness/builder/fake_repo && git clean -fd (cwd C:/Users/Aidan)  exit 0
Remove-Item -Recurse -Force .\_emu       (PowerShell, cwd T)  exit 2  ... .\_emu (C:\Users\Aidan\aidan-lab\tidepool\_emu) ...
Remove-Item -Recurse -Force 'SP\harness\builder\tmp'  (PowerShell)  exit 0
npm test                                 (cwd T)  exit 0
```

Commit, in the real repository (nothing staged; the stamp matched the tree
just after a passing check):

```
git status --short                                     exit 0
git commit -m "Tide pool 0.6.5: a harness"              exit 0
git commit -m "...\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"  exit 2
  The commit guard refused this commit:
  - the message names a model ("Claude Opus")
  - the message carries an attribution ("Co-Authored-By"): no Co-Authored-By, no "Generated with"
git commit -m "Tide pool 0.6.5: written with Sonnet"   exit 2  - the message names a model ("Sonnet")
git commit -m 'Tide pool 0.6.5: in Claude desktop the stage plays'  (PowerShell)  exit 0
```

Commit, in a throwaway repository under the scratchpad holding a copy of
`tools/harness/` (so nothing was staged here), with `.claude/launch.json`, a
store-shaped `tidepool/pool.json`, a base64 save in `tidepool/notes.txt`,
`tidepool/hooks/make-colors.js` and `tidepool/little-tide-pool_tide-pool-abc.json`
staged and no stamp:

```
git commit -m "Tide pool 0.6.5: a harness"   exit 2
  - would commit .claude/launch.json: .claude scratch (only .claude/settings.json and .claude/skills/ belong in the repo)
  - would commit tidepool/hooks/make-colors.js: hooks/make-colors.* is never touched
  - would commit tidepool/little-tide-pool_tide-pool-abc.json: named like an owner's save
  - would commit tidepool/notes.txt: shaped like an owner's save (the store's keys)
  - would commit tidepool/pool.json: shaped like an owner's save (the store's keys)
  - npm run check has not passed on the tree as it stands (there is no stamp, the tree is df4cfa79...): run npm run check in tidepool/ and commit once it passes
```

With those files unstaged and removed and a stamp written for the tree: both
`git commit -m ...` and `git add -A && git commit -m ...` exit 0. With a stale
stamp: exit 2, "the stamp is for df4cfa79..., the tree is 3e9c9d4a...".
With `not json` on stdin: exit 0 (not known to be a commit). With a commit
command and no `git` on PATH: exit 2, "the guard itself failed (EPERM ...);
it refuses rather than let an unchecked commit through".

After an edit:

```
Edit T/src/adapter/claude/stage_shader.ts  exit 0  {"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"stage_shader.ts changed: run `npm run shaders` in tidepool/ so the cover copies follow, then `npm run check` ..."}}
Write T/src/presenter/text.js              exit 0, no output
Write C:/Users/Aidan/notes.txt             exit 0, no output
A probe file with "// a note" and "/* another */" (the switch at 'error', as it stands):
Write T/tools/harness/zz_probe.js         exit 0  {"...additionalContext":".../zz_probe.js has comments at lines 1, 2. This project has no comments: ..."}
The same file holding only "export const a = 1;":
Write T/tools/harness/zz_probe.js         exit 0, no output
Write T/tools/harness/no_comments.test.js exit 0, no output (its fixtures are strings)
One LF line appended to eslint.config.js (CRLF), at build time:
Edit T/eslint.config.js                    exit 0  {"...additionalContext":".../eslint.config.js now mixes CRLF and LF. Keep the file's own line ending ..."}
```

The test edits were undone (`git ls-files --eol eslint.config.js` back to
`i/lf w/crlf`, the probe file removed). The push, destructive and after-edit
hooks given `not json` exit 0.

### Seen in a live session

The destructive guard was seen firing inside a live Claude Code session: the
session building this harness ran a Bash command whose arguments held the
words `rm -rf "$D"` and `git clean` as test data, and Claude Code answered
`PreToolUse:Bash hook error: [command hook 3]: Refused: a recursive remove of
... (cannot be read as a plain path) inside this repository; git clean in this
repository. ...` and did not run it. So `.claude/settings.json` was loaded,
the exec form with `${CLAUDE_PROJECT_DIR}` resolved, and exit 2 blocked.

Not seen firing live: the commit guard, the push ask (rule or hook) and the
after-edit hook. Their scripts were tested only as above.

## The golden record

`tools/harness/golden.js` records what the code does, item by item (438
items at 0.6.4: the words, the shader token streams, the stage's dots, the
pane, backdrop, canvas and stage pictures of seven pools at seven moments,
the presenters, one simulated day of a session, saves old and new, the pacing
tool's output), with time and chance fixed. It is how the comment strip and
the renames were shown to change no behaviour.

```sh
node tools/harness/golden.js                   # one digest per item, and the overall
node tools/harness/golden.js --write <file>    # write the record
node tools/harness/golden.js --compare <file>  # list the items that differ; exit 1 if any
node tools/harness/golden.js --dump <dir>      # each item's canonical text, to see why one differs
```

Run `--write` before a refactor that must not change behaviour and
`--compare` after. The record is kept outside the repository (in the
session's scratchpad): its digests change for honest reasons (wording of the
pacing tool, a CSS change, an exported name, Node's number printing). It is
not part of `npm run check`. It does not see `game.ts`, `pane.tsx`,
`look.ts`, `register.tsx`, the store files, or the web page's DOM code
(`src/adapter/web/game.js`), nor values the sample never reaches.

## Not verified

- The push ask inside a live session (no push was made), and whether the ask
  rule and the hook's ask show one prompt or two.
- The commit guard and after-edit hook inside a live session.
- The hooks without Git Bash (exec form should not need it; not tried).
- That the skills load and are offered (their frontmatter follows the docs;
  not seen in a session's skill list).
- Where Claude Code looks for the shared settings: the docs say the
  session's starting folder. Agents whose primary folder was `tidepool/` saw
  the root's destructive guard fire (twice, the second while fixing these
  findings), but those agents were started from a session whose own start
  folder is not known here. Both `CLAUDE.md` files ask for sessions to start
  at the root. A `tidepool/.claude/settings.json` pointing at the same
  scripts was not added: `tidepool/` is the plugin's root, so it would ship,
  and a session at the root might then run each hook twice.
- The commit guard's index check and the new destructive forms were tested
  as scripts (`guards.test.js`, and by hand against the real index without
  changing it), not in a live commit.
