/**
 * @fileoverview The trial's shader, over one picture that stays up as long as
 * the trial does (the app starts a shader afresh at every new picture). The
 * picture carries one swimmer in a corner at its foot, on black and on white,
 * beside dots that say where it stands in the pool and which way it faces
 * (gpu_swim.js lays them out; the numbers here are the same, and a test
 * holds them to it). Two things are tried:
 *
 * - The patch: the swimmer is taken out of the pool where it stands, and what
 *   lay behind it filled in from either side of it, as a pool whose every
 *   creature the GPU moved would have to do for each of them.
 * - The crowd (the `crowd` value at 1): on top, a hundred and twenty copies
 *   of the swimmer swim back and forth across the pool, to tell what drawing
 *   a whole pool's creatures costs.
 *
 * By the window's left edge, halfway up, a dot says the shader plays (green;
 * red if it reads the dots wrong) and a bar under it how many frames a second
 * it gets, with marks at 30 and 60. The corner is hidden under the sand on
 * either side of it. The copies are drawn over everything, the weed and rocks
 * in front of them too. Where the shader does not play, the picture shows as
 * it is: the swimmer where it stands, and the corner at its foot.
 */

import {
  abs,
  buffer,
  clamp,
  cos,
  dt,
  first,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  picture,
  scene,
  shader,
  shapes,
  sin,
  size,
  smoothstep,
  time,
  values,
  vec2,
  vec3,
  vec4,
} from 'claude-code/shader';
import type {Buffer, Spot} from 'claude-code/shader';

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

/** The last dot's third byte: how wide the swimmer is drawn, as
 * `ACROSS_MIDDLE + ACROSS_STEP * across`, from -1 (facing back) to 1. */
const ACROSS_MIDDLE = 128;
const ACROSS_STEP = 127;

/** The first dot's colour, as bytes. */
const KNOWN_R = 37;
const KNOWN_G = 200;
const KNOWN_B = 113;

/** Where the signal dot sits in from the window's left edge, and its size,
 * in points. */
const SIGNAL_IN = 24;
const SIGNAL_SIZE = 9;

/** The frame-rate bar: how far below the dot, how thick, and how many points
 * long one frame a second makes it. */
const BAR_BELOW = 20;
const BAR_THICK = 4;
const BAR_STEP = 2;

/** How many copies swim in the crowd. */
const CROWD = 120;

/** How far in from a square's edge the swimmer is read: the edge itself is
 * blurred into what lies outside it. */
const EDGE = 2;

/** What the mod sets while the shader plays: 1 for the crowd, 0 without. */
const said = values({crowd: [0, 1]});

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
 * What the dots say, read once a frame, and how long frames take. The first
 * texel: where the swimmer stands, and how wide it is drawn (the last dot's
 * third byte, 0 for no swimmer). The second: how fast it goes, how much larger it is than in
 * its square, and 1 if the dots read right. The third: the seconds a frame
 * takes, smoothed over a few dozen frames.
 */
const told: Buffer = buffer({size: [3, 1], float: 32, filter: 'nearest'}, p => {
  if (p.cell.x > 1.5) {
    const last = told.at(vec2(2, 0));
    const took = clamp(dt, 0.001, 1);
    return vec4(first ? took : mix(last.x, took, 0.05), 0, 0, 1);
  }
  const known = dot(0);
  const isRead =
    abs(known.r * 255 - KNOWN_R) +
      abs(known.g * 255 - KNOWN_G) +
      abs(known.b * 255 - KNOWN_B) <
    3
      ? 1
      : 0;
  if (p.cell.x < 0.5) {
    const width = floor(dot(5).b * 255 + 0.5);
    return vec4(wide(dot(1), -400, 1200), wide(dot(2), -400, 900), 0, width);
  }
  return vec4(
    wide(dot(3), -1000, 1000),
    wide(dot(4), -1000, 1000),
    wide(dot(5), 0, 16),
    isRead,
  );
});

/**
 * @param near A point of the swimmer's square, from its middle, in the
 *     square's units, y down.
 * @return The swimmer there, as lit where its squares lie, premultiplied: its
 *     own colour and how much of what is behind it it hides.
 */
const swimmerAt = (near: vec2): vec4 => {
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
  // over what is behind it, it shows as onBlack + (behind - litBlack) *
  // through: its own part is what does not depend on what is behind
  return vec4(vec3(onBlack.rgb - litBlack.rgb * through), 1 - through);
};

/**
 * @param row The row of the picture, in its units.
 * @param left Where the stretch to fill starts, across.
 * @param right Where it ends.
 * @param across Where in it the point is.
 * @return What lies at either side of the stretch, the left blending into
 *     the right, a few spots each side so that one thing there is faint.
 */
const filled = (
  row: number,
  left: number,
  right: number,
  across: number,
): vec4 => {
  // what of the picture the window shows, across, in its units
  const shownLeft = pictureOf(vec2(0, 0)).x + 1;
  const shownRight = pictureOf(vec2(1, 0)).x - 1;
  let onLeft = vec4(0);
  let onRight = vec4(0);
  for (const away of [3, 18, 36]) {
    const l = clamp(left - away, shownLeft, shownRight);
    const r = clamp(right + away, shownLeft, shownRight);
    onLeft = vec4(onLeft + scene.sample(uvOf(vec2(l, row))));
    onRight = vec4(onRight + scene.sample(uvOf(vec2(r, row))));
  }
  const share = clamp((across - left) / max(right - left, 1), 0, 1);
  return vec4(mix(onLeft, onRight, share) / 3);
};

/** The pool with the swimmer taken out where it stands, the corner hidden,
 * and the dot and bar on it. */
const pool = picture(p => {
  const s = pictureOf(p.uv);
  const point = vec2(p.uv * size);
  const middle = vec2(SIGNAL_IN, size.y * 0.5);
  const isSignal = length(vec2(point - middle)) < SIGNAL_SIZE;
  // the bar: as long as the frames a second, with marks at 30 and 60
  const fps = 1 / max(told.at(vec2(2, 0)).x, 0.001);
  const along = point.x - (SIGNAL_IN - SIGNAL_SIZE);
  const isBarRow = abs(point.y - (middle.y - BAR_BELOW)) < BAR_THICK * 0.5;
  const isMark =
    abs(point.y - (middle.y - BAR_BELOW)) < BAR_THICK * 1.5 &&
    (abs(along - 30 * BAR_STEP) < 1 || abs(along - 60 * BAR_STEP) < 1);
  const isBar = isBarRow && along > 0 && along < fps * BAR_STEP;
  const marked = (color: vec4): vec4 =>
    isMark ? vec4(0.05, 0.05, 0.1, 1) : isBar ? vec4(1, 1, 1, 1) : color;
  const going = told.at(vec2(1, 0));
  const signal = (color: vec4): vec4 =>
    isSignal
      ? going.w < 0.5
        ? vec4(0.85, 0.1, 0.1, 1)
        : vec4(0.2, 0.85, 0.35, 1)
      : marked(color);
  let under = scene.sample(p.uv);
  if (s.x > LEFT && s.x < RIGHT && s.y > TOP) {
    // the corner, under the sand beside it
    under = filled(s.y, LEFT, RIGHT, s.x);
  }
  const at = told.at(vec2(0, 0));
  if (going.w < 0.5 || at.w < 0.5) {
    // the dots read wrong, the window does not show them, or no swimmer
    return signal(under);
  }
  const grown = max(going.z, 0.01);
  // how wide it is drawn, facing back to facing on: narrow as it turns
  const width = (at.w - ACROSS_MIDDLE) / ACROSS_STEP;
  const across = width < 0 ? min(width, -0.05) : max(width, 0.05);
  const drawn = vec2((s - vec2(at.x, at.y)) / grown);
  const near = vec2(drawn.x / across, drawn.y);
  if (abs(near.x) >= HALF - EDGE || abs(near.y) >= HALF - EDGE) {
    return signal(under);
  }
  // the swimmer where it stands, taken out: where it hides little, what is
  // behind it is worked back out exactly; where it hides more, it is filled
  // in from either side of its square
  const it = swimmerAt(near);
  const through = 1 - it.a;
  const exact = vec3((under.rgb - it.rgb) / max(through, 0.01));
  const reach = HALF * grown * abs(across);
  const beside = filled(s.y, at.x - reach, at.x + reach, s.x);
  const behind = mix(beside.rgb, exact, smoothstep(0.25, 0.75, through));
  return signal(vec4(vec3(behind), 1));
});

/**
 * @param index Which copy.
 * @param salt Which of its numbers.
 * @return A number from 0 to 1 that stays the same for the copy.
 */
const chance = (index: number, salt: number): number =>
  fract(sin(index * 12.9898 + salt * 78.233) * 43758.5453);

/**
 * The crowd: each copy a square around the swimmer, swinging back and forth
 * across the water on a path of its own and bobbing as it goes, facing the
 * way it swims and narrow as it turns, as the pool's own swimmers do. `a`
 * carries the corner of the swimmer's square it draws, in the square's units.
 */
const crowd = shapes(
  {count: 4, instances: CROWD, draw: 'strip', cover: 6},
  (vertex, index) => {
    const going = told.at(vec2(1, 0));
    if (said.crowd < 0.5 || going.w < 0.5) {
      return {hide: true};
    }
    const from = vec2(
      80 + 640 * chance(index, 1),
      120 + 250 * chance(index, 2),
    );
    const reach = 30 + 120 * chance(index, 3);
    const rate = 0.15 + 0.45 * chance(index, 4);
    const angle = 6.283 * chance(index, 5) + rate * time;
    const grown = max(going.z, 0.01) * (0.5 + 0.5 * chance(index, 6));
    const where = vec2(
      from.x + reach * sin(angle),
      from.y + 5 * sin(2 * angle + 3 * chance(index, 7)),
    );
    // as the painter turns its own: the way it swims, and narrow (never
    // flat) as it turns round
    const turning = clamp(cos(angle) * 5, -1, 1);
    const across = abs(turning) < 0.18 ? (turning < 0 ? -0.18 : 0.18) : turning;
    const corner = vec2(
      vertex === 0 || vertex === 2 ? -1 : 1,
      vertex < 2 ? -1 : 1,
    );
    const square = vec2(corner * (HALF - EDGE));
    const uv = uvOf(
      vec2(where.x + square.x * across * grown, where.y + square.y * grown),
    );
    return {
      at: vec4(uv.x * 2 - 1, uv.y * 2 - 1, 0, 1),
      a: vec4(square.x, square.y, 0, 0),
    };
  },
  (spot: Spot) => swimmerAt(vec2(spot.a.x, spot.a.y)),
);

export default shader({fps: 30, passes: [told, pool, crowd]});
