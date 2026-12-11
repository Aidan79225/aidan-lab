---
name: probe
description: Learn one fact about how the Claude desktop app behaves (when a shader first draws, whether a new picture restarts it, what a moving picture costs) with a small throwaway mod that the owner looks at. Use when a question about the app can be answered neither by the types file nor by the store's watch account, before building on a guess.
---

# Probe the app with a throwaway mod

The types file says what the API is; it does not say how long the app takes
or what it does at the edges. Those were learned with probes: a tiny mod, one
question, a signal the owner can see, the owner's answer written down. That
is how "a shader's first draw takes 1.5 to 2 s" and "a new picture restarts
the shader at time 0" were found (docs/gpu-scenery-design.md section 9).

## Rules

- One question per probe. Write it down before building.
- A signal the eye cannot mistake: tint the whole scene green when the shader
  runs; a white bar along the foot that crosses in exactly ten seconds
  (`fract(time / 10)`) so the owner can read time; a red picture that turns
  white N seconds after a switch; a coloured band per case (A, B, C).
- Ask the owner a precise question with the answers you expect, in
  Traditional Chinese: "黃條出現時跑到哪裡？A、B、C 哪個先變綠？".
- Never leave it installed. Remove it when the answer is in, and say so.

## Steps

1. Load the `plugin-authoring` skill: its "WHERE TO WRITE IT" names the
   session's dev-mods folder,
   `C:/Users/Aidan/.claude/dev-mods/<session id>/<mod-name>/`, and the types
   file. API facts come from the types file and `look.md`/`reference.md`
   beside it, never from memory.
2. Write the three files directly (plus a shader file if needed):
   - `.claude-plugin/plugin.json`: `{ "name": "tide-probe", "version": "0.1.0", "description": "<the one question>" }`
   - `hooks/hooks.json`: `{ "modules": ["./register.tsx"] }`
   - `hooks/register.tsx`: `export const register: Register = on => { ... }`,
     `Register` imported as a type from `'claude-code'`; e.g. on
     `session.start` set `$.theme.set({backdrop: {scene: 'tide-probe'}})` and
     answer `ui.render{component=Backdrop}` with the signal.
     Keep it as heavy as the pool's picture if weight matters to the question.
3. Validate it:
   ```sh
   C=$(ls -d /c/Users/Aidan/AppData/Local/Claude-Data/claude_pzs8sxrjxfjjc/claude-code/*/*/claude.exe | tail -1)
   cd "/c/Users/Aidan/.claude/dev-mods/<session id>/tide-probe" && "$C" plugin validate .
   ```
   A shader must say "runs on any GPU". Never use `res` in a shader.
4. Ask the owner to look (what to do: switch away and back, wait, count) and
   wait for the answer. If the owner's Little Tide Pool backdrop competes,
   say which session to look at.
5. Write the answer, with the date, the app version and the probe's design,
   into `tidepool/docs/` beside the decision it informs.
6. Remove the probe (the destructive-command guard allows it: it is outside
   the repository) and confirm it is gone:
   ```sh
   rm -rf "/c/Users/Aidan/.claude/dev-mods/<session id>/tide-probe" && ls "/c/Users/Aidan/.claude/dev-mods/<session id>/"
   ```
