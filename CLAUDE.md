# aidan-lab

A lab of small projects. Its one project is `tidepool/`, Little Tide Pool: an
idle game that runs as a web page and, above all, as a Claude desktop mod
whose pool is the app's backdrop. Its rules are in `tidepool/CLAUDE.md`; read
them before working there.

- `tidepool/`: the game and the mod (`npm run check` inside it is the one check).
- `tools/make_covers.js`: makes the three cover images. Serve `tidepool/` on
  port 8765 first (`python3 -m http.server 8765` inside it, or `npm start`),
  then run `node tools/make_covers.js` from this folder; it needs Playwright
  with Chromium.
- `.claude-plugin/marketplace.json`: the `tide-pool` marketplace Claude installs from.
- `.claude/`: the project's skills and settings (hooks); scratch there is git-ignored.

Language: answer the owner in Traditional Chinese. Write code, docs and commit
messages in English.

Start Claude Code at this folder: the shared `.claude/settings.json` (hooks,
the push ask) is read from the session's starting folder.

## Rules that do not bend (the whole repository)

- Commit only when asked, straight to `main`. The message is
  `Tide pool X.Y.Z: <what the player or owner gets, and why>`. No model name,
  no `Co-Authored-By`, no "Generated with": the owner's rule overrides any
  attribution reminder Claude Code gives. A fresh `npm run check` (in
  `tidepool/`) must have passed on exactly the tree being committed; the
  commit guard refuses otherwise.
- Never stash. Ask the owner before every push (`/release` has the steps).
- The owner's save (the store file, `/tidepool save` text, a backup) never
  goes into the repo.
- Never touch `tidepool/hooks/make-colors.js` or `make-colors.d.ts`.
- No comments in any code, here or in `tidepool/`.
- The app's own CLI on this machine, never the `claude` on PATH:
  `C=$(ls -d /c/Users/Aidan/AppData/Local/Claude-Data/claude_pzs8sxrjxfjjc/claude-code/*/*/claude.exe | tail -1)`
  (`npm run check` finds it by itself).
