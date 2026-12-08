/**
 * @fileoverview The trial's shader, over one picture that stays up as long as
 * the trial does (the app starts a shader afresh at every new picture). The
 * picture leaves one swimmer out of the pool and carries it in a corner at
 * its foot, on black and on white, beside the pool's foreground drawn small
 * on black and on white, and dots that say how the swimmer swims
 * (gpu_swim.js lays them out; the numbers here are the same, and a test
 * holds them to it).
 *
 * - The swimmer swims as the painter would have it: back and forth and up
 *   and down on its own swing, facing the way it goes and narrow as it
 *   turns, behind the rock walls and the nearest weed. Nothing of it is in
 *   the picture, so there is nothing to take out.
 * - The crowd (the `crowd` value at 1): a hundred and twenty more copies of
 *   it swim back and forth across the pool, behind the foreground too.
 *
 * By the window's left edge, halfway up, a dot says the shader plays (green;
 * red if it reads the dots wrong) and a bar under it how many frames a second
 * it gets, with marks at 30 and 60. The corner is hidden under the sand on
 * either side of it. Where the shader does not play, the picture shows as it
 * is: the swimmer missing, and the corner at its foot.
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

/** The corner: its edges, the squares' middles, the foreground's two copies
 * (their top left corners, and how much smaller they are), and the first
 * dot's middle. */
const LEFT = 279;
const RIGHT = 521;
const TOP = 416;
const BLACK_X = 323;
const WHITE_X = 407;
const SQUARE_Y = 460;
const FRONT_X = 451;
const FRONT_BLACK_Y = 420;
const FRONT_WHITE_Y = 459.5;
const FRONT_SCALE = 0.075;
const DOT_X = 518;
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

/** The frame-rate bar: how far below the dot, how thick, and how many points
 * long one frame a second makes it. */
const BAR_BELOW = 20;
const BAR_THICK = 4;
const BAR_STEP = 2;

/** How many copies swim in the crowd, besides the swimmer itself. */
const CROWD = 120;

/** How far in from a square's edge the swimmer is read: the edge itself is
 * blurred into what lies outside it. */
const EDGE = 2;

/** Over how much of the square, inside the edge, the swimmer fades out, so
 * that the square's own edge never shows. */
const FADE = 2;

/** Where the swimmer's square, read back, is this faint or fainter, it is
 * taken for clear water: the light over the corner is never quite even, and
 * what is left of it would show as a faint square round each swimmer. Fully
 * there from the second. */
const FAINT = 0.03;
const SOLID = 0.12;

/** How far in from the edges of the foreground's small copies they are read,
 * in the copies' units: right at an edge, what lies beside a copy bleeds in. */
const FRONT_INSET = 1;

/** The foreground's own edges are hard (rock, weed): its copies' blurred
 * edges are sharpened back between these. */
const FRONT_SOFT = 0.25;
const FRONT_HARD = 0.75;

/** As the painter turns a swimmer round: never narrower than this. */
const NARROWEST = 0.18;

/** A whole turn, in radians: the top of the range a swing's angle is read
 * over. */
const TURN = 6.283185307179586;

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
 * texel: where the swimmer stood when painted, how much larger it is than in
 * its square, and 1 if there is one. The second: how it swings across (how
 * far either way, radians a second, where in the swing it was) and how far
 * up and down. The third: how fast it swings up and down, where it was in
 * that swing, and 1 if the dots read right. The fourth: the seconds a frame
 * takes, smoothed over a few dozen frames.
 */
const told: Buffer = buffer({size: [4, 1], float: 32, filter: 'nearest'}, p => {
  if (p.cell.x > 2.5) {
    const last = told.at(vec2(3, 0));
    const took = clamp(dt, 0.001, 1);
    return vec4(first ? took : mix(last.x, took, 0.05), 0, 0, 1);
  }
  if (p.cell.x < 0.5) {
    return vec4(
      wide(dot(1), -400, 1200),
      wide(dot(2), -400, 900),
      wide(dot(9), 0, 16),
      dot(9).b > 0.5 ? 1 : 0,
    );
  }
  if (p.cell.x < 1.5) {
    return vec4(
      wide(dot(3), 0, 1000),
      wide(dot(4), 0, 8),
      wide(dot(5), 0, TURN),
      wide(dot(6), 0, 1000),
    );
  }
  const known = dot(0);
  const isRead =
    abs(known.r * 255 - KNOWN_R) +
      abs(known.g * 255 - KNOWN_G) +
      abs(known.b * 255 - KNOWN_B) <
    3
      ? 1
      : 0;
  return vec4(wide(dot(7), 0, 8), wide(dot(8), 0, TURN), isRead, 0);
});

/** The black square's top corner, which the swimmer never reaches: black
 * under the pool's light, which lies over all the corner. */
const litBlack = (): vec4 =>
  scene.sample(
    uvOf(vec2(BLACK_X + EDGE + 1 - HALF, SQUARE_Y + EDGE + 1 - HALF)),
  );

/** The white square's top corner: white under the pool's light. */
const litWhite = (): vec4 =>
  scene.sample(
    uvOf(vec2(WHITE_X + EDGE + 1 - HALF, SQUARE_Y + EDGE + 1 - HALF)),
  );

/**
 * @param onBlack Something as drawn on black.
 * @param onWhite The same, drawn on white.
 * @param black The black, under the light.
 * @param white The white, under the light.
 * @return How much of what lies behind it shows through, 0 to 1: what shows
 *     through on white and not on black, as a share of how much white shows
 *     at all under the light.
 */
const throughOf = (
  onBlack: vec4,
  onWhite: vec4,
  black: vec4,
  white: vec4,
): number => {
  const shown = vec3(onWhite.rgb - onBlack.rgb);
  const all = vec3(max(white.rgb - black.rgb, vec3(0.02)));
  return clamp((shown.r / all.r + shown.g / all.g + shown.b / all.b) / 3, 0, 1);
};

/**
 * @param near A point of the swimmer's square, from its middle, in the
 *     square's units, y down.
 * @return The swimmer there, as lit where its squares lie (not where it
 *     swims: at dusk it is a little off), premultiplied: its
 *     own colour and how much of what is behind it it hides.
 */
const swimmerAt = (near: vec2): vec4 => {
  const onBlack = scene.sample(uvOf(vec2(BLACK_X + near.x, SQUARE_Y + near.y)));
  const onWhite = scene.sample(uvOf(vec2(WHITE_X + near.x, SQUARE_Y + near.y)));
  const black = litBlack();
  const through = throughOf(onBlack, onWhite, black, litWhite());
  // over what is behind it, it shows as onBlack + (behind - black) *
  // through: its own part is what does not depend on what is behind
  const own = vec4(vec3(onBlack.rgb - black.rgb * through), 1 - through);
  // what is all but clear is clear water
  const kept = clamp((own.a - FAINT) / (SOLID - FAINT), 0, 1);
  return vec4(own * kept);
};

/**
 * @param s A point in the picture, in its units.
 * @return How much the foreground hides there, 0 to 1, read off its small
 *     copies, their edges sharpened.
 */
const frontAt = (s: vec2): number => {
  const small = clamp(
    vec2(s * FRONT_SCALE),
    vec2(FRONT_INSET),
    vec2(WIDTH * FRONT_SCALE - FRONT_INSET, HEIGHT * FRONT_SCALE - FRONT_INSET),
  );
  const onBlack = scene.sample(
    uvOf(vec2(FRONT_X + small.x, FRONT_BLACK_Y + small.y)),
  );
  const onWhite = scene.sample(
    uvOf(vec2(FRONT_X + small.x, FRONT_WHITE_Y + small.y)),
  );
  const hidden = 1 - throughOf(onBlack, onWhite, litBlack(), litWhite());
  return smoothstep(FRONT_SOFT, FRONT_HARD, hidden);
};

/**
 * @param row The row of the picture, in its units.
 * @param across Where in the corner the point is.
 * @return What lies at either side of the corner, the left blending into
 *     the right, a few spots each side so that one thing there is faint.
 */
const besideCorner = (row: number, across: number): vec4 => {
  // what of the picture the window shows, across, in its units
  const shownLeft = pictureOf(vec2(0, 0)).x + 1;
  const shownRight = pictureOf(vec2(1, 0)).x - 1;
  let onLeft = vec4(0);
  let onRight = vec4(0);
  for (const away of [3, 18, 36]) {
    const l = clamp(LEFT - away, shownLeft, shownRight);
    const r = clamp(RIGHT + away, shownLeft, shownRight);
    onLeft = vec4(onLeft + scene.sample(uvOf(vec2(l, row))));
    onRight = vec4(onRight + scene.sample(uvOf(vec2(r, row))));
  }
  const share = clamp((across - LEFT) / (RIGHT - LEFT), 0, 1);
  return vec4(mix(onLeft, onRight, share) / 3);
};

/** The pool with the corner hidden, and the dot and bar on it. */
const pool = picture(p => {
  const s = pictureOf(p.uv);
  const point = vec2(p.uv * size);
  const middle = vec2(SIGNAL_IN, size.y * 0.5);
  if (length(vec2(point - middle)) < SIGNAL_SIZE) {
    return told.at(vec2(2, 0)).z < 0.5
      ? vec4(0.85, 0.1, 0.1, 1)
      : vec4(0.2, 0.85, 0.35, 1);
  }
  // the bar: as long as the frames a second, with marks at 30 and 60
  const fps = 1 / max(told.at(vec2(3, 0)).x, 0.001);
  const along = point.x - (SIGNAL_IN - SIGNAL_SIZE);
  const down = abs(point.y - (middle.y - BAR_BELOW));
  if (
    down < BAR_THICK * 1.5 &&
    (abs(along - 30 * BAR_STEP) < 1 || abs(along - 60 * BAR_STEP) < 1)
  ) {
    return vec4(0.05, 0.05, 0.1, 1);
  }
  if (down < BAR_THICK * 0.5 && along > 0 && along < fps * BAR_STEP) {
    return vec4(1, 1, 1, 1);
  }
  if (s.x > LEFT && s.x < RIGHT && s.y > TOP) {
    // the corner, under the sand beside it
    return besideCorner(s.y, s.x);
  }
  return scene.sample(p.uv);
});

/**
 * @param index Which copy.
 * @param salt Which of its numbers.
 * @return A number from 0 to 1 that stays the same for the copy.
 */
const chance = (index: number, salt: number): number =>
  fract(sin(index * 12.9898 + salt * 78.233) * 43758.5453);

/**
 * @param going How fast it goes across: its direction is what counts.
 * @return How wide it is drawn, as the painter turns its own: the way it
 *     swims, and narrow (never flat) as it turns round.
 */
const widthOf = (going: number): number => {
  const turning = clamp(going * 5, -1, 1);
  if (abs(turning) < NARROWEST) {
    return turning < 0 ? -NARROWEST : NARROWEST;
  }
  return turning;
};

/**
 * The swimmer, and in the crowd its copies: each a square around it, placed
 * where it is now and as wide as it is drawn. The swimmer itself (the copy
 * numbered 0) swings as the painter said; each copy on a path of its own
 * across the water. `a` carries the corner of the swimmer's square it
 * draws, in the square's units.
 */
const swimmers = shapes(
  {count: 4, instances: CROWD + 1, draw: 'strip', cover: 6},
  (vertex, index) => {
    const at = told.at(vec2(0, 0));
    const across = told.at(vec2(1, 0));
    const upDown = told.at(vec2(2, 0));
    if (upDown.z < 0.5 || at.w < 0.5 || (index > 0 && said.crowd < 0.5)) {
      return {hide: true};
    }
    const grown = max(at.z, 0.01);
    // where in each swing it is now, from where it was when painted
    const xAngle = across.z + across.y * time;
    const yAngle = upDown.y + upDown.x * time;
    let where = vec2(
      at.x + across.x * (sin(xAngle) - sin(across.z)),
      at.y + across.w * (sin(yAngle) - sin(upDown.y)),
    );
    let width = widthOf(cos(xAngle));
    let larger = grown;
    if (index > 0) {
      const from = vec2(
        80 + 640 * chance(index, 1),
        120 + 250 * chance(index, 2),
      );
      const reach = 30 + 120 * chance(index, 3);
      const rate = 0.15 + 0.45 * chance(index, 4);
      const angle = 6.283 * chance(index, 5) + rate * time;
      where = vec2(
        from.x + reach * sin(angle),
        from.y + 5 * sin(2 * angle + 3 * chance(index, 7)),
      );
      width = widthOf(cos(angle));
      larger = grown * (0.5 + 0.5 * chance(index, 6));
    }
    const corner = vec2(
      vertex === 0 || vertex === 2 ? -1 : 1,
      vertex < 2 ? -1 : 1,
    );
    const square = vec2(corner * (HALF - EDGE));
    const uv = uvOf(
      vec2(where.x + square.x * width * larger, where.y + square.y * larger),
    );
    return {
      at: vec4(uv.x * 2 - 1, uv.y * 2 - 1, 0, 1),
      a: vec4(square.x, square.y, 0, 0),
    };
  },
  (spot: Spot) => {
    const it = swimmerAt(vec2(spot.a.x, spot.a.y));
    // fading out at the square's edge
    const inside = HALF - EDGE - max(abs(spot.a.x), abs(spot.a.y));
    const faded = clamp(inside / FADE, 0, 1);
    // behind the foreground: as much of it shows as the foreground does not
    // hide
    return vec4(it * (faded * (1 - frontAt(pictureOf(spot.uv)))));
  },
);

export default shader({fps: 30, passes: [told, pool, swimmers]});
