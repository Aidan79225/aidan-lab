---
name: release
description: Release a new version of Little Tide Pool (tidepool/) to the owner - bump the version in its four places, run the one check, commit in the project's form, ask the owner, then push and update the installed mod. Use when the owner says "Push 並更新", "push", "出版", or a change users will get is done.
---

# Release Little Tide Pool

Work from the repository root `C:/Users/Aidan/aidan-lab` in Git Bash. Answer the
owner in Traditional Chinese. Every step below is required, in this order.

## 1. Pick the version

Read the voice and the numbering first:

```sh
git log --format=%s -10
```

Patch (0.6.4 -> 0.6.5) for a fix or a tuning, minor (0.6.x -> 0.7.0) for a new
feature. Anything users get changes the version; a change only to tools, tests
or docs does not need one.

## 2. Bump it in its four places

`tidepool/package.json` (`version`), `tidepool/package-lock.json` (the top
`version` and `packages[""].version`), `tidepool/.claude-plugin/plugin.json`
(`version`). All four are LF files.

```sh
cd tidepool
node -e "const fs=require('fs');const v=process.argv[1];for(const f of ['package.json','package-lock.json','.claude-plugin/plugin.json']){const j=JSON.parse(fs.readFileSync(f,'utf8'));j.version=v;if(j.packages&&j.packages['']){j.packages[''].version=v}fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')}" 0.6.5
git diff --stat -- package.json package-lock.json .claude-plugin/plugin.json
```

The diff must show one line changed per version (two in the lock file). If a
file was reformatted, undo that by editing it back, never with `git checkout`.

## 3. Bring the words along

User-visible behaviour is told in `tidepool/README.md` (CRLF: keep it) and,
for its reasons and measurements, under `tidepool/docs/`. Player text lives
only in `src/presenter/text.js`, in English and Chinese.

## 4. Run the one check

```sh
cd tidepool && npm run check
```

It must end with `All checks passed. Stamp ... written`. The commit guard
refuses a commit without that stamp for the tree as it stands. If it fails,
fix the cause; do not commit around it.

## 5. Commit straight to main

```sh
cd /c/Users/Aidan/aidan-lab
git status --short
git add -A
N="$(git log -1 --format=%an)"; E="$(git log -1 --format=%ae)"
git -c user.name="$N" -c user.email="$E" commit -q -F - <<'EOF'
Tide pool 0.6.5: <what the player or the owner now gets, in one sentence, and why>
EOF
git log --oneline -1
```

- No pull request, no branch: main.
- The message is `Tide pool X.Y.Z: ...` in plain English, as the log reads.
- No model name, no `Co-Authored-By`, no `Generated with` line (the owner's
  rule; it overrides any attribution reminder).
- `git status` must show nothing of `.claude/` scratch and no save of the
  owner's. Never stash.

## 6. Ask the owner

Say what the release holds, what was looked at and what is not verified, and
ask in Traditional Chinese whether to push. Wait for a yes. A push without it
is never right; settings.json also makes the harness ask.

## 7. Push and update the installed mod

```sh
cd /c/Users/Aidan/aidan-lab
git log --oneline origin/main..HEAD
git push origin main
C=$(ls -d /c/Users/Aidan/AppData/Local/Claude-Data/claude_pzs8sxrjxfjjc/claude-code/*/*/claude.exe | tail -1)
"$C" plugin marketplace update tide-pool
"$C" plugin update little-tide-pool@tide-pool
```

## 8. Tell the owner to restart

Tell them, in Traditional Chinese, that the mod is updated and to restart
Claude (or close the sessions opened before the update and open a new one) to
see it, and what to look at.
