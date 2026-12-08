/**
 * @fileoverview A trial's shader: it moves one swimmer sixty times a second
 * over the backdrop's ten still pictures a second. Each picture leaves the
 * swimmer out where it swims and carries it in a corner at its foot, on
 * black and on white, beside dots that say where it is and how fast it goes
 * (gpu_swim.js lays them out; the numbers here are the same, and a test
 * holds them to it). From the moment a picture is first seen, the swimmer is
 * drawn on from where it was painted, at the speed it was going; the next
 * picture takes it up from there. The corner is hidden under the sand on
 * either side of it. The squares lie under the pool's light (dusk, night),
 * as the swimmer would, and the shader keeps that light on it. The swimmer
 * is drawn over everything, the weed and rocks in front of it too. Where the shader does not play, the picture shows as it is: the
 * swimmer missing, and the corner at its foot.
 */

import {
  abs,
  buffer,
  clamp,
  first,
  floor,
  fresh,
  length,
  max,
  mix,
  picture,
  scene,
  shader,
  size,
  time,
  vec2,
  vec3,
  vec4,
} from 'claude-code/shader';
import type {Buffer} from 'claude-code/shader';

/** The picture's own size, in its units. */
const WIDTH = 800;
const HEIGHT = 500;

/** Half the side of each square the swimmer is drawn in. */
const HALF = 40;

/** The corner: its edges, the squares' middles, and the first dot's. */
const LEFT = 311;
const RIGHT = 489;
const TOP = 416;
const BLACK_X = 355;
const WHITE_X = 439;
const SQUARE_Y = 460;
const DOT_X = 486;
const DOT_Y = 423;
const DOT_STEP = 7;

/** The first dot's colour, as bytes. */
const KNOWN_R = 37;
const KNOWN_G = 200;
const KNOWN_B = 113;

/** Where the signal dot sits in from the window's left edge, and its size,
 * in points. */
const SIGNAL_IN = 24;
const SIGNAL_SIZE = 9;

/**
 * The longest a picture's swimmer is drawn on for, in seconds: past it, the
 * pictures have stopped coming, and it waits for the next where it is.
 */
const LONGEST = 0.3;

/**
 * @param s A point in the picture, in its units, y down.
 * @return Where it is on the screen, 0 to 1 across and up: the picture
 *     fills the window and keeps its foot in it, as its root says.
 */
const uvOf = (s: vec2): vec2 => {
  const k = max(size.x / WIDTH, size.y / HEIGHT);
  return vec2(
    ((size.x - WIDTH * k) * 0.5 + s.x * k) / size.x,
    ((HEIGHT - s.y) * k) / size.y,
  );
};

/**
 * @param uv A spot on the screen.
 * @return The point of the picture there, in its units, y down.
 */
const pictureOf = (uv: vec2): vec2 => {
  const k = max(size.x / WIDTH, size.y / HEIGHT);
  const point = vec2(uv * size);
  return vec2((point.x - (size.x - WIDTH * k) * 0.5) / k, HEIGHT - point.y / k);
};

/**
 * @param index Which dot.
 * @return Its colour, as the picture shows it.
 */
const dot = (index: number): vec4 =>
  scene.sample(uvOf(vec2(DOT_X, DOT_Y + index * DOT_STEP)));

/**
 * @param color A dot.
 * @param low The low end of the range its first two bytes span.
 * @param high
 * @return The number they say.
 */
const wide = (color: vec4, low: number, high: number): number => {
  const whole = floor(color.r * 255 + 0.5) * 256 + floor(color.g * 255 + 0.5);
  return low + ((high - low) * whole) / 65535;
};

/**
 * What the dots say, read once a frame. The first texel: where the swimmer
 * was painted, when that picture was first seen, and which way it faces
 * (the last dot's third byte). The second: how fast it goes, how much
 * larger it is than in its square, and 1 if the dots read right.
 */
const told: Buffer = buffer({size: [2, 1], float: 32, filter: 'nearest'}, p => {
  const known = dot(0);
  const isRead =
    abs(known.r * 255 - KNOWN_R) +
      abs(known.g * 255 - KNOWN_G) +
      abs(known.b * 255 - KNOWN_B) <
    3
      ? 1
      : 0;
  const x = wide(dot(1), -400, 1200);
  const y = wide(dot(2), -400, 900);
  const last = told.at(vec2(0, 0));
  if (p.cell.x < 0.5) {
    // a new picture is one whose swimmer stands somewhere else
    const isNew = first || fresh || abs(last.x - x) + abs(last.y - y) > 0.01;
    const facing = floor(dot(5).b * 255 + 0.5);
    return vec4(x, y, isNew ? time : last.z, facing);
  }
  return vec4(
    wide(dot(3), -1000, 1000),
    wide(dot(4), -1000, 1000),
    wide(dot(5), 0, 16),
    isRead,
  );
});

/**
 * How far in from a square's edge the swimmer is read: the edge itself is
 * blurred into what lies outside it.
 */
const EDGE = 2;

/** The pool, with the swimmer where it is now and the corner hidden. */
const pool = picture(p => {
  const s = pictureOf(p.uv);
  // what of the picture the window shows, across, in its units
  const shownLeft = pictureOf(vec2(0, 0)).x + 1;
  const shownRight = pictureOf(vec2(1, 0)).x - 1;
  // a dot by the left edge of the window, halfway up, where no panel lies
  // over the pool, says the shader plays: green if it reads the dots, red if
  // it reads them wrong; none at all, and it does not play
  const isSignal =
    length(vec2(vec2(p.uv * size) - vec2(SIGNAL_IN, size.y * 0.5))) <
    SIGNAL_SIZE;
  const signal = (color: vec4): vec4 =>
    isSignal ? vec4(0.2, 0.85, 0.35, 1) : color;
  let under = scene.sample(p.uv);
  if (s.x > LEFT && s.x < RIGHT && s.y > TOP) {
    // the corner: on each row, the sand beside it on the left blending into
    // the sand beside it on the right, so nothing there is copied in
    // (several spots each side, so one creature standing there is faint)
    let onLeft = vec4(0);
    let onRight = vec4(0);
    for (const away of [3, 18, 36]) {
      const left = clamp(LEFT - away, shownLeft, shownRight);
      const right = clamp(RIGHT + away, shownLeft, shownRight);
      onLeft = vec4(onLeft + scene.sample(uvOf(vec2(left, s.y))));
      onRight = vec4(onRight + scene.sample(uvOf(vec2(right, s.y))));
    }
    under = vec4(mix(onLeft, onRight, (s.x - LEFT) / (RIGHT - LEFT)) / 3);
  }
  const at = told.at(vec2(0, 0));
  const going = told.at(vec2(1, 0));
  if (going.w < 0.5) {
    // the dots read wrong, or the window does not show them
    return isSignal ? vec4(0.85, 0.1, 0.1, 1) : under;
  }
  if (at.w < 64) {
    // no swimmer this picture
    return signal(under);
  }
  const since = clamp(time - at.z, 0, LONGEST);
  const where = vec2(at.x + going.x * since, at.y + going.y * since);
  const drawn = vec2((s - where) / max(going.z, 0.01));
  const near = vec2(at.w > 191 ? -drawn.x : drawn.x, drawn.y);
  if (abs(near.x) >= HALF - EDGE || abs(near.y) >= HALF - EDGE) {
    return signal(under);
  }
  const onBlack = scene.sample(uvOf(vec2(BLACK_X + near.x, SQUARE_Y + near.y)));
  const onWhite = scene.sample(uvOf(vec2(WHITE_X + near.x, SQUARE_Y + near.y)));
  // each square's top corner, which the swimmer never reaches: black and
  // white under the pool's light, which lies over the swimmer too
  const corner = vec2(EDGE + 1 - HALF, EDGE + 1 - HALF);
  const litBlack = scene.sample(
    uvOf(vec2(BLACK_X + corner.x, SQUARE_Y + corner.y)),
  );
  const litWhite = scene.sample(
    uvOf(vec2(WHITE_X + corner.x, SQUARE_Y + corner.y)),
  );
  // what shows through on white and not on black is how see-through it is,
  // as a share of how much white shows at all under the light
  const shown = vec3(onWhite.rgb - onBlack.rgb);
  const white = vec3(max(litWhite.rgb - litBlack.rgb, vec3(0.02)));
  const through = clamp(
    (shown.r / white.r + shown.g / white.g + shown.b / white.b) / 3,
    0,
    1,
  );
  // the swimmer as lit, over the pool beneath it less the light, which the
  // swimmer's own colour already carries
  return signal(
    vec4(vec3(onBlack.rgb + (under.rgb - litBlack.rgb) * through), 1),
  );
});

export default shader({fps: 60, passes: [told, pool]});
