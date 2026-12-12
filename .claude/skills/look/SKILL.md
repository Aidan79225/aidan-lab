---
name: look
description: Look at Little Tide Pool's stage shader and painter without the app - render pictures of the pool with the CPU shader emulator (tools/shader_cpu) and read the PNGs. Use before reporting any change to stage_shader.ts, stage.js, pool_picture.js or pool_painter.js, and whenever a test passing is not the same as the picture being right.
---

# Look at the stage and the painter

Tests passing is not looking. The owner's rule: look at the picture before
reporting, and say what could not be seen.

Work in `C:/Users/Aidan/aidan-lab/tidepool` (Git Bash). Pictures go under
`_emu/<topic>/` (git-ignored) or the session's scratchpad, never elsewhere in
the repo. The emulator needs headless Chromium that Playwright left under
`%LOCALAPPDATA%/ms-playwright` (or `SHADER_CPU_CHROMIUM=<program>`); it
installs and downloads nothing.

## 1. Paint the pictures (`tools/shader_cpu/pictures.js`)

```sh
node tools/shader_cpu/pictures.js --out _emu/look/pictures --pools owner,reef --hour 18.5 --tide 0.5 --ahead 0,1.5,7
```

Writes `<pool>_stage.svg` (the stage's picture as game.ts asks for it: the
creatures left out, the den at its foot) and `<pool>_plain_<ahead>.svg` (the
plain picture that many seconds on, to set beside the shader's frame).

Options (all of them; `docs/decisions/tests-and-tools.md`, "`pictures.js`", says more): `--out` folder (_emu/pictures), `--time` painter's clock
(1234.5), `--hour` 0-24 on the player's clock (12; night 19.25-4.5), `--tide`
0 low .. 0.5 high (0), `--at 2026-12-11T18:30:00+08:00 --zone 480` a real
moment, `--ahead 0,1.5`, `--without moving` (scenery left out of the plain
pictures), `--bloom 1`, `--cover 1` (the stage's picture under its cover, plus
`<pool>_plain_cover.svg`; it wakes: `WAKE_S`), `--woken 3.8` (a picture with no
cover, its pool awake that many seconds; fully awake unless told), `--limit` characters for a plain picture (100000),
`--pools new,owner,nest,tide,reef,eat,eatreef`, `--forms`, `--diets`,
`--bites`, `--played` (residents' meals).

## 2. Run the shader over it (`tools/shader_cpu/render.js`)

```sh
node tools/shader_cpu/render.js --shader src/adapter/claude/stage_shader.ts --svg _emu/look/pictures/owner_stage.svg --size 756x472 --times 0,1.5,7 --values bloom=0 --beside _emu/look/pictures/owner_plain_{t}.svg --out _emu/look/owner
```

Writes `frame_<t>.png` per time, the shader's frame left and the painter's
plain picture right with `--beside` (it also prints how far apart they are).
Other options: `--scale 2`, `--still 1` (Reduce Motion), `--crop
left,top,width,height` with `--zoom 4` (pixel for pixel), `--uncovered` (a
covered picture with its cover taken off), `--keep-page`. The times are one
run of the shader, in the order given.

Render the shader file the pool would really play: `stage_shader.ts` declares
the largest cover; `stage_shader_cover_0_5.ts` and `stage_shader_cover_1.ts`
are written from it by `npm run shaders` and are what a young pool plays.

## 3. Read the PNGs

Open each PNG with the Read tool and look: creatures where the painter has
them, edges sharp, nothing through the rock walls, light and tide right for
the hour, no stray dot by the left edge (red/purple: dots read wrong; orange:
too many creatures; blue: window narrower than 1.2:1). Compare left and right.

For the painter alone (the web game), `npm start` serves
http://localhost:8765; look at it in the browser pane.

## What the emulator cannot show

- The app's timing: the 1.5-2 s before a shader first draws, the restart at
  time 0 on every new picture, how often the app asks (about twice a second),
  the cover's swap. Only the app (and `/app-watch`) shows those.
- The sharpness the app lowers the picture to (validate prints it per shader;
  `npm run check` holds the floor), GPU precision, and the app easing a value
  and keeping it to 10 bits.
- CPU or GPU cost, frame drops, Reduce Motion or a GPU the app finds too slow.
- The phone (no stage there) and the classic backdrop as the app paces it.

Say which of these the change depends on, and that they are not verified,
when you report.
