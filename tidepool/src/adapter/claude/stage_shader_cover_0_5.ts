// Written by tools/stage_shaders.js from stage_shader.ts, declaring a cover
// of 0.5: change that file and run the tool again.
/**
 * @fileoverview The stage's shader, over a still picture of the pool. For its
 * first few seconds (game.ts, while `warm` is 1) that is a plain picture with
 * its creatures in it and no den, which it shows as it is; then the stage's
 * own, which leaves out of it every creature and all that moves by the
 * clock (stage.js lays its den out; the numbers here are the same, and a
 * test holds them to it). The den, at the picture's foot, carries the pool's
 * foreground drawn small on black and on white, dots that say where each
 * creature stood and how it moves and what the pool's clock and the
 * painter's were, and each kind of creature's one drawing in an atlas on
 * black and on white.
 *
 * Every frame, the two clocks are run on from the dots by the seconds since
 * the picture came. From the pool's clock, as the painter has them: how far
 * into dusk and night the pool is, which lights the whole picture, painted
 * unlit; and how high the tide stands, eased from one height to the other,
 * up to which the water is drawn over the picture's sky, between the rock
 * walls. Each creature is drawn where it is now, as the painter would have
 * it: swinging back and forth and up and down, facing the way it goes and
 * narrow as it turns, leaning about its foot, hopping, bobbing and
 * stretching, or riding the surface wave; as high as the tide has it; in
 * the order the painter put them down, behind the rock walls, under the
 * water's surface unless it floats, and lit as the pool is. The den is
 * hidden under sand drawn as the painter lays it, with what lies on it.
 *
 * Where it draws no creature on the stage's own picture, a dot by the
 * window's left edge, halfway up, says why in its colour (see
 * `FIRST_WRONG`). Where the shader does not play, the picture shows as it
 * is: while it warms up the pool with its creatures in it, after that the
 * pool with nobody in it and the den at its foot.
 */

import {
  abs,
  buffer,
  clamp,
  cos,
  dot,
  dx,
  dy,
  floor,
  length,
  max,
  mix,
  mod,
  picture,
  range,
  scene,
  shader,
  shapes,
  sin,
  size,
  smoothstep,
  sqrt,
  table,
  time,
  vec2,
  vec3,
  values,
  vec4,
} from 'claude-code/shader';
import type {Buffer, Spot} from 'claude-code/shader';

/** 1 while the stage starts on a plain picture of the pool (game.ts). That
 * picture carries no den, so its dots do not read and it shows as it is;
 * `warm` only keeps the dot that says so away. The app eases it, so all else
 * goes by the dots of the picture under it, which change with it at once:
 * the dot shows only where `warm` is wholly 0. `bloom` is 1 while the pool
 * is in bloom, which no picture of the stage's shows: nothing here draws it
 * yet. */
const {warm} = values({warm: [0, 1], bloom: [0, 1]});

/** The picture's own size, in its units. */
const WIDTH = 800;
const HEIGHT = 500;

/** The den's top, the space round its parts, the side of one dot, how many
 * dots stand in a column, and where the grid of dots starts across. */
const DEN_TOP = 416;
const GAP = 2;
const DOT = 3;
const ROWS = 26;
const DOTS_X = 166;

/** The foreground's two small copies: their left edge, their tops, and how
 * much smaller they are. */
const FRONT_X = 104;
const FRONT_BLACK_Y = 418;
const FRONT_WHITE_Y = 457.5;
const FRONT_SCALE = 0.075;

/** The first and last dot's colour, as bytes. */
const KNOWN_R = 37;
const KNOWN_G = 200;
const KNOWN_B = 113;

/** How many dots the header takes, each kind, and each creature. */
const HEADER_DOTS = 9;
const KIND_DOTS = 5;
const CREATURE_DOTS = 7;

/** The most creatures, and the most kinds of drawing. */
const MOST_CREATURES = 240;
const MOST_KINDS = 64;

/** The header's numbers are kept to a sixteenth, each kind's scale in the
 * atlas to a millionth. */
const FINE = 16;
const SCALE_FINE = 1e6;

/** What a kind's last dot adds for a drawing turned a quarter round in the
 * atlas. */
const TURNED = 8388608;

/** The ranges a creature's numbers span (stage.js's `RANGES`). */
const X_LOW = -400;
const X_HIGH = 1200;
const Y_LOW = -400;
const Y_HIGH = 900;
const RISE_HIGH = 63.75;
const SCALE_HIGH = 8;
const ACROSS_HIGH = 1000;
const LEAN_HIGH = 0.5;
const RATE_HIGH = 8;
const UP_DOWN_HIGH = 64;

/** What a creature does besides its swings, one bit each. */
const TURNS = 1;
const FLIPPED = 2;
const LEANS = 4;
const HOPS = 8;
const STRETCHES = 16;
const FLOATS = 32;

/** How much one that stretches as it bobs does. */
const STRETCH = 0.05;

/** As the painter turns a creature round: never narrower than this. */
const NARROWEST = 0.18;

/** The surface wave one that floats rides: two swells, each how far it moves
 * across, how high, and how fast in time. */
const WAVE_ACROSS_0 = 0.03;
const WAVE_ACROSS_1 = 0.011;
const WAVE_HEIGHT_0 = 3;
const WAVE_HEIGHT_1 = 2;
const WAVE_RATE_0 = 1.5;
const WAVE_RATE_1 = -0.8;

/** A whole turn, in radians. */
const TURN = 6.283185307179586;

/** The largest whole numbers a dot and half a dot say, and the two parts a
 * creature's first dot is split in. */
const WHOLE = 16777215;
const HALF_WHOLE = 4095;
const TWO_THIRDS_WHOLE = 65535;
const THIRD_WHOLE = 255;

/** The pool's clock (stage.js, sim.js): how long a day is, in seconds; how
 * long a tide, and from when in it the water is high; how long the water
 * takes to rise or fall here; and how high the reef's stands, always. */
const DAY = 360;
const TIDE_PERIOD = 90;
const TIDE_HIGH_FROM = 60;
const TIDE_EASE = 4;
const REEF_LEVEL = 0.5;

/** How many seconds the painter's clock is wrapped to in its dot. */
const TM_SPAN = 4096;

/** Where in the day (pool_painter.js's `lightOf`), 0 to 1, the night
 * comes on, from the first to the second, and lifts, from the third to the
 * day's end; and where the dusk and the dawn are deepest, and how far
 * either side of that each reaches. */
const NIGHT_FROM = 0.55;
const NIGHT_FULL = 0.66;
const NIGHT_UNTIL = 0.9;
const DUSK_AT = 0.56;
const DUSK_REACH = 0.09;
const DAWN_AT = 0.96;
const DAWN_REACH = 0.06;

/** Where the water's surface stands (pool_painter.js's `surfaceYOf`), as
 * a share of the picture's height: at low tide, and how much higher at
 * high. */
const SURFACE_LOW = 0.3;
const SURFACE_TIDE = 0.12;

/** The band the water's edge moves in (stage.js's `BAND`): its top, its
 * foot in the tide pool and on the reef, down to which the picture shows
 * sky, and how far past its foot the water is still drawn here. */
const BAND_TOP = 84;
const BAND_FOOT = 156;
const BAND_FOOT_REEF = 130;
const BAND_PAST = 2.5;

/** The still water (art.js), down the band: from the first height to the
 * second, from the first colour to the second. */
const WATER_TOP = 75;
const WATER_MID = 266.25;
const WATER_TOP_R = 88;
const WATER_TOP_G = 203;
const WATER_TOP_B = 212;
const WATER_MID_R = 36;
const WATER_MID_G = 153;
const WATER_MID_B = 182;

/** The reef's water is tinted over that (art.js): at the picture's top,
 * the first colour so strong; by the height given, the second so strong. */
const TINT_UNTIL = 375;
const TINT_TOP_R = 90;
const TINT_TOP_G = 255;
const TINT_TOP_B = 225;
const TINT_TOP = 0.28;
const TINT_FOOT_R = 70;
const TINT_FOOT_G = 225;
const TINT_FOOT_B = 215;
const TINT_FOOT = 0.16;

/**
 * The rock walls (art.js's fore layer, in this picture): how far in from
 * the picture's left edge the left wall's edge stands, and from its right
 * edge the right wall's, at heights evenly apart from the first down; the
 * wall's colour at the picture's edge and so far in from it; and its
 * outline's colour and half its width.
 */
const WALLS = table([
  [32.957, 15.417],
  [28.43, 31.724],
  [27.817, 21.145],
  [25.373, 16.201],
  [30.952, 22.527],
  [32.8, 30.142],
  [20.929, 28.464],
  [30.104, 38.63],
  [29.331, 43.531],
  [35.58, 37.652],
  [56.455, 63.051],
  [61.206, 73.303],
  [80.541, 82.732],
]);
const WALL_TOP = 55;
const WALL_STEP = 37.083333333333336;
const WALL_NEAR_R = 44;
const WALL_NEAR_G = 56;
const WALL_NEAR_B = 64;
const WALL_FAR_R = 92;
const WALL_FAR_G = 108;
const WALL_FAR_B = 117;
const WALL_FAR_AT = 66.56;
const WALL_EDGE_R = 34;
const WALL_EDGE_G = 45;
const WALL_EDGE_B = 52;
const WALL_EDGE_HALF = 1.15;

/** How far in from either edge of the picture the walls reach in the band,
 * outline and all: only there are they drawn. */
const WALL_REACH = 40;

/** The pool's light is kept in a small picture of its own, read smoothly:
 * so many texels across and down, the first and last on the picture's
 * edges, so far apart, which puts a row on each of the dusk's stops. */
const LIGHT_COLUMNS = 41;
const LIGHT_ROWS = 51;
const LIGHT_STEP_X = 20;
const LIGHT_STEP_Y = 10;

/** Where in a drawing, read back, it is this faint or fainter, it is taken
 * for clear water: the den's black and white, as the app draws them at the
 * pane's size, are never quite even. Fully there from the second. */
const FAINT = 0.03;
const SOLID = 0.12;

/** How far in from the edges of the foreground's small copies they are read,
 * in the copies' units, and how their blurred edges are sharpened back. */
const FRONT_INSET = 1;
const FRONT_SOFT = 0.25;
const FRONT_HARD = 0.75;

/** Where the signal dot sits in from the window's left edge, and its size,
 * in points. */
const SIGNAL_IN = 24;
const SIGNAL_SIZE = 9;

/** Why the dots are not read, as the dot's colour says: red, its first dot
 * is not the known colour; orange, it says more creatures or kinds than
 * there can be; purple, the last dot is not the known colour; blue, the
 * window is too narrow to show the whole den. */
const FIRST_WRONG = 1;
const COUNTS_WRONG = 2;
const LAST_WRONG = 3;
const CROPPED = 4;

/** The pool's light (pool_painter.js, after the foreground): its edges
 * darken toward a colour, from a ring about a point a little below the
 * middle out to a wider one; at dusk, a warm colour down the picture, at
 * the top, a third and three fifths of the way down, and the foot, each
 * how strong at the deepest dusk; at night, a blue all over. */
const EDGE_X = 400;
const EDGE_Y = 275;
const EDGE_NEAR = 225;
const EDGE_FAR = 640;
const EDGE_R = 4;
const EDGE_G = 30;
const EDGE_B = 46;
const EDGE_ALPHA = 0.32;
const DUSK_UPPER_AT = 0.3;
const DUSK_LOWER_AT = 0.6;
const DUSK_TOP = 0.5;
const DUSK_UPPER = 0.22;
const DUSK_LOWER = 0.06;
const DUSK_FOOT = 0.16;
const NIGHT_R = 8;
const NIGHT_G = 16;
const NIGHT_B = 62;
const NIGHT_ALPHA = 0.56;

/** How far over the den's top the row its cover matches there lies, and
 * how far down that match fades. */
const OVER = 1.5;
const BLEND_DOWN = 4;

/** The sand (art.js): from its top down to the picture's foot, it goes
 * from the first colour to the second. */
const SAND_TOP = 400;
const SAND_TOP_R = 245;
const SAND_TOP_G = 227;
const SAND_TOP_B = 176;
const SAND_FOOT_R = 199;
const SAND_FOOT_G = 168;
const SAND_FOOT_B = 108;

/** How many of the den's pixels a drawing's edge is blurred over there:
 * drawn larger, it is sharpened back to one pixel of the screen. Only an
 * edge that rises from clear to all but solid is sharpened fully, from
 * the first of these steps to the second: a shadow's or a fin's is left. */
const EDGE_BLUR = 2;

const EDGE_FROM = 0.5;
const EDGE_TO = 0.8;

/** The sand darkens as it goes down (art.js), toward this colour: none
 * from the first height, the most at the picture's foot. */
const DEEP_R = 8;
const DEEP_G = 40;
const DEEP_B = 60;
const DEEP_FROM = 360;
const DEEP_MOST = 0.28;

/** The reef's sand is whitened over that, from the first height, so much,
 * to the foot, so much and a little warmer. */
const REEF_FROM = 410;
const REEF_TOP = 0.3;
const REEF_FOOT = 0.16;
const REEF_FOOT_G = 240;
const REEF_FOOT_B = 225;

/**
 * What lies on the sand (art.js's `sandMarks`, in this picture): its
 * ripples, each from x, y to x + w, y, bowed up so far, drawn so thick, in
 * a colour so strong; its pebbles, each x, y, how far to either side and which of
 * their colours, as wide as high so much, edged so thick in a colour so
 * strong; its scallop shells, each x, y, how far turned and which colour,
 * a fan this wide, its edge so thick, its ribs so thick in a colour so
 * strong, and how far apart they turn. The light's lines on the sand are
 * not drawn: they move by the clock.
 */
const RIPPLES = table([
  [655.449, 481.448, 58.224],
  [213.15, 441.542, 31.426],
  [476.397, 487.054, 57.504],
  [178.897, 426.465, 51.114],
  [114.21, 435.099, 56.694],
  [471.527, 469.241, 48.589],
  [543.347, 452.058, 64.323],
  [374.396, 422.071, 61.92],
  [698.94, 443.034, 58.337],
]);
const RIPPLE_BOW = 12.5;
const RIPPLE_HALF = 1;
const RIPPLE_R = 150;
const RIPPLE_G = 118;
const RIPPLE_B = 62;
const RIPPLE_ALPHA = 0.28;
const PEBBLES = table([
  [83.746, 480.545, 8.871, 0],
  [396.829, 486.434, 8.839, 1],
  [270.32, 448.755, 7.938, 2],
  [752.972, 455.602, 6.85, 3],
  [716.149, 451.693, 6.301, 0],
  [529.619, 493.132, 4.669, 1],
  [698.94, 460.374, 6.054, 2],
  [0.522, 452.054, 4.448, 3],
  [620.011, 418.889, 4.367, 0],
  [33.482, 477.855, 5.133, 1],
  [770.074, 485.831, 4.418, 2],
  [47.594, 451.108, 4.289, 3],
  [409.521, 421.521, 9.141, 0],
  [247.391, 478.652, 6.645, 1],
  [130.499, 478.874, 6.382, 2],
  [548.082, 486.995, 5.274, 3],
]);
const PEBBLE_COLORS = table([
  [141, 154, 160],
  [183, 165, 138],
  [111, 127, 135],
  [210, 195, 164],
]);
const PEBBLE_FLAT = 0.68;
const PEBBLE_EDGE_HALF = 0.65;
const PEBBLE_EDGE_R = 40;
const PEBBLE_EDGE_G = 50;
const PEBBLE_EDGE_B = 56;
const PEBBLE_EDGE_ALPHA = 0.5;
const SCALLOPS = table([
  [279.327, 482.772, 0.38317, 0],
  [480.622, 472.665, -0.00476, 1],
  [704.622, 484.024, -0.15765, 2],
]);
const SCALLOP_COLORS = table([
  [255, 208, 216],
  [255, 240, 214],
  [217, 201, 242],
]);
const SCALLOP_SIZE = 8.75;
const SCALLOP_HALF_ANGLE = 1.1938052083641213;
const SCALLOP_EDGE_HALF = 0.65;
const SCALLOP_EDGE_R = 168;
const SCALLOP_EDGE_G = 128;
const SCALLOP_EDGE_B = 138;
const RIB_HALF = 0.4;
const RIB_ALPHA = 0.6;
const RIB_TURN = 0.28;

/** How many windows the creatures may cover between them, at most: the
 * fullest pool, the reef, covers a little more than one. The app makes the
 * picture as much less sharp as this is more, so tools/stage_shaders.js
 * writes this file again declaring each lesser cover in COVERS (stage.js),
 * and the stage plays the least that its creatures fit in. */
const COVER = 0.5;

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
const dotColor = (index: number): vec4 => {
  const column = floor(index / ROWS);
  const row = index - column * ROWS;
  const uv = uvOf(
    vec2(
      DOTS_X + column * DOT + DOT * 0.5,
      DEN_TOP + GAP + row * DOT + DOT * 0.5,
    ),
  );
  return scene.sample(uv);
};

/**
 * @param index Which dot.
 * @return The whole number it says.
 */
const wholeAt = (index: number): number => {
  const c = dotColor(index);
  return (
    floor(c.r * 255 + 0.5) * 65536 +
    floor(c.g * 255 + 0.5) * 256 +
    floor(c.b * 255 + 0.5)
  );
};

/**
 * @param index Which dot.
 * @return 1 if it is the known colour, else 0.
 */
const isKnown = (index: number): number => {
  const c = dotColor(index);
  return abs(c.r * 255 - KNOWN_R) +
    abs(c.g * 255 - KNOWN_G) +
    abs(c.b * 255 - KNOWN_B) <
    3
    ? 1
    : 0;
};

/** @return The top 12 bits of a whole number. */
const highOf = (whole: number): number => floor(whole / (HALF_WHOLE + 1));

/** @return The bottom 12 bits of a whole number. */
const lowOf = (whole: number): number =>
  whole - highOf(whole) * (HALF_WHOLE + 1);

/**
 * @param whole A field's whole number.
 * @param low The low end of the range it spans.
 * @param high The high end.
 * @param most The largest whole number the field holds.
 * @return What it says.
 */
const valueOf = (
  whole: number,
  low: number,
  high: number,
  most: number,
): number => low + ((high - low) * whole) / most;

/**
 * @param flags A creature's flags.
 * @param bit One of them.
 * @return Whether it is set.
 */
const has = (flags: number, bit: number): boolean =>
  mod(floor(flags / bit), 2) > 0.5;

/** How many kinds of drawing there are, as the header says. */
const kindCount = (): number => wholeAt(2);

/**
 * @param a Where a ramp starts.
 * @param b Where it ends.
 * @param x A point.
 * @return How far up the ramp the point is, 0 to 1 (pool_painter.js).
 */
const ramp = (a: number, b: number, x: number): number =>
  clamp((x - a) / (b - a), 0, 1);

/**
 * What the dots say, read once a frame. Each column but the last is one
 * creature: where it stood when painted, how large, and which drawing (the
 * first texel); its first motion, and its flags (the second); its second
 * motion, and how much higher it stands at high tide (the third). The last
 * column is the header: how many creatures, 1 if the dots read right, why
 * not if they do not (`FIRST_WRONG`), and how far the atlas on white is
 * from the one on black (the first texel); the den's two edges, and 1 for
 * the reef (the second); the pool's clock and the painter's when the
 * picture was painted (the third); and as the pool's clock has it now: how
 * high the tide stands, 0 to 1, how far into dusk and into night the pool
 * is, and where in its day (the fourth).
 */
const told: Buffer = buffer(
  {size: [MOST_CREATURES + 1, 4], float: 32, filter: 'nearest'},
  p => {
    const column = p.cell.x;
    const row = p.cell.y;
    if (column > MOST_CREATURES - 0.5) {
      if (row < 0.5) {
        const creatures = wholeAt(1);
        const kinds = kindCount();
        const last =
          HEADER_DOTS + kinds * KIND_DOTS + creatures * CREATURE_DOTS;
        // a window too narrow for the den crops it: its drawings are not
        // all there to read
        const isShown =
          wholeAt(3) / FINE >= pictureOf(vec2(0, 0)).x &&
          wholeAt(4) / FINE <= pictureOf(vec2(1, 0)).x;
        // why the dots are not read, if they are not: the first is not
        // the known colour, the counts are past the most, the last is not
        // the known colour, or the window crops the den
        let wrong = 0;
        if (isKnown(0) < 0.5) {
          wrong = FIRST_WRONG;
        } else if (
          creatures > MOST_CREATURES + 0.5 ||
          kinds > MOST_KINDS + 0.5
        ) {
          wrong = COUNTS_WRONG;
        } else if (isKnown(last) < 0.5) {
          wrong = LAST_WRONG;
        } else if (!isShown) {
          wrong = CROPPED;
        }
        return vec4(creatures, wrong > 0.5 ? 0 : 1, wrong, wholeAt(5) / FINE);
      }
      if (row < 1.5) {
        return vec4(wholeAt(3) / FINE, wholeAt(4) / FINE, 0, wholeAt(8));
      }
      const painted = valueOf(wholeAt(6), 0, DAY, WHOLE);
      if (row < 2.5) {
        return vec4(painted, valueOf(wholeAt(7), 0, TM_SPAN, WHOLE), 0, 0);
      }
      // the pool's clock now, and what the painter makes of it: its light
      // (`lightOf`), and its tide, eased from the moment it steps
      const clock = painted + time;
      const dayP = mod(clock, DAY) / DAY;
      const night =
        ramp(NIGHT_FROM, NIGHT_FULL, dayP) - ramp(NIGHT_UNTIL, 1, dayP);
      const dusk =
        max(0, 1 - abs(dayP - DUSK_AT) / DUSK_REACH) +
        max(0, 1 - abs(dayP - DAWN_AT) / DAWN_REACH);
      const into = mod(clock, TIDE_PERIOD);
      const tide =
        into >= TIDE_HIGH_FROM
          ? smoothstep(TIDE_HIGH_FROM, TIDE_HIGH_FROM + TIDE_EASE, into)
          : 1 - smoothstep(0, TIDE_EASE, into);
      return vec4(wholeAt(8) > 0.5 ? REEF_LEVEL : tide, dusk, night, dayP);
    }
    if (row > 2.5) {
      return vec4(0);
    }
    const from = HEADER_DOTS + kindCount() * KIND_DOTS + column * CREATURE_DOTS;
    if (row < 0.5) {
      const third = wholeAt(from + 2);
      const kind = floor(third / 262144);
      const first = wholeAt(from);
      const across = first - floor(first / (TWO_THIRDS_WHOLE + 1)) * 65536;
      return vec4(
        valueOf(across, X_LOW, X_HIGH, TWO_THIRDS_WHOLE),
        valueOf(wholeAt(from + 1), Y_LOW, Y_HIGH, WHOLE),
        valueOf(lowOf(third), 0, SCALE_HIGH, HALF_WHOLE),
        kind,
      );
    }
    const third = wholeAt(from + 2);
    const flags = highOf(third) - floor(third / 262144) * 64;
    if (row < 1.5) {
      const swing = wholeAt(from + 3);
      return vec4(
        valueOf(
          highOf(swing),
          0,
          has(flags, LEANS) ? LEAN_HIGH : ACROSS_HIGH,
          HALF_WHOLE,
        ),
        valueOf(lowOf(swing), 0, TURN, HALF_WHOLE),
        valueOf(wholeAt(from + 4), 0, RATE_HIGH, WHOLE),
        flags,
      );
    }
    const swing = wholeAt(from + 5);
    return vec4(
      valueOf(
        highOf(swing),
        0,
        has(flags, FLOATS) ? TURN : UP_DOWN_HIGH,
        HALF_WHOLE,
      ),
      valueOf(lowOf(swing), 0, TURN, HALF_WHOLE),
      valueOf(wholeAt(from + 6), 0, RATE_HIGH, WHOLE),
      valueOf(
        floor(wholeAt(from) / (TWO_THIRDS_WHOLE + 1)),
        0,
        RISE_HIGH,
        THIRD_WHOLE,
      ),
    );
  },
);

/**
 * Each kind of drawing, read once a frame, a column each: its foot in the
 * atlas on black, and how far it reaches left and right of it (the first
 * texel); up and down, how much larger than its own size it is kept there,
 * and 1 where it is turned a quarter round there, clockwise (the second).
 */
const kinds: Buffer = buffer(
  {size: [MOST_KINDS, 2], float: 32, filter: 'nearest'},
  p => {
    const from = HEADER_DOTS + p.cell.x * KIND_DOTS;
    const footX = wholeAt(from) / FINE;
    const footY = wholeAt(from + 1) / FINE;
    const across = wholeAt(from + 2);
    const down = wholeAt(from + 3);
    const left = -highOf(across) / FINE;
    const top = -highOf(down) / FINE;
    if (p.cell.y < 0.5) {
      return vec4(footX, footY, left, lowOf(across) / FINE);
    }
    const last = wholeAt(from + 4);
    const turned = last > TURNED - 0.5 ? 1 : 0;
    return vec4(
      top,
      lowOf(down) / FINE,
      (last - turned * TURNED) / SCALE_FINE,
      turned,
    );
  },
);

/**
 * @param onBlack Something as drawn on black.
 * @param onWhite The same, drawn on white.
 * @return How much of what lies behind it shows through, 0 to 1: what of the
 *     white shows through it. The picture is painted without the pool's
 *     light, so the den's black and white are black and white.
 */
const throughOf = (onBlack: vec4, onWhite: vec4): number => {
  const shown = vec3(onWhite.rgb - onBlack.rgb);
  return clamp((shown.r + shown.g + shown.b) / 3, 0, 1);
};

/**
 * @param at A point of the atlas on black, in the picture's units.
 * @return The drawing there, premultiplied: over what is behind it, it
 *     shows as onBlack + behind * through, so its own part is onBlack.
 */
const ownAt = (at: vec2): vec4 => {
  const offset = told.at(vec2(MOST_CREATURES, 0)).w;
  const onBlack = scene.sample(uvOf(at));
  const onWhite = scene.sample(uvOf(vec2(at.x + offset, at.y)));
  return vec4(onBlack.rgb, 1 - throughOf(onBlack, onWhite));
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
  const hidden = 1 - throughOf(onBlack, onWhite);
  return smoothstep(FRONT_SOFT, FRONT_HARD, hidden);
};

/**
 * The pool's light, as the painter lays it over the whole pool: the edges
 * a little darker, a warm dusk deepest at the top, and a blue night, each a
 * colour over what is under it.
 * @param s A point in the picture, in its units.
 * @param dusk How far into dusk the pool is.
 * @param dark How far into night.
 * @return What the light makes of a colour c there: c * w + rgb, with c and
 *     rgb premultiplied.
 */
const lightAt = (s: vec2, dusk: number, dark: number): vec4 => {
  const far = clamp(
    (length(vec2(s - vec2(EDGE_X, EDGE_Y))) - EDGE_NEAR) /
      (EDGE_FAR - EDGE_NEAR),
    0,
    1,
  );
  const edge = EDGE_ALPHA * far;
  let keep = 1 - edge;
  let add = vec3((vec3(EDGE_R, EDGE_G, EDGE_B) / 255) * edge);
  if (dusk > 0.01) {
    // the dusk's four stops, down the picture: colour and strength each
    // mixed between them, as an Svg's gradient mixes them
    const down = clamp(s.y / HEIGHT, 0, 1);
    const top = vec4(vec3(255, 96, 60) / 255, DUSK_TOP);
    const upper = vec4(vec3(255, 170, 80) / 255, DUSK_UPPER);
    const lower = vec4(vec3(255, 150, 90) / 255, DUSK_LOWER);
    const foot = vec4(vec3(90, 50, 130) / 255, DUSK_FOOT);
    let mixed = vec4(
      mix(lower, foot, (down - DUSK_LOWER_AT) / (1 - DUSK_LOWER_AT)),
    );
    if (down < DUSK_UPPER_AT) {
      mixed = vec4(mix(top, upper, down / DUSK_UPPER_AT));
    } else if (down < DUSK_LOWER_AT) {
      mixed = vec4(
        mix(
          upper,
          lower,
          (down - DUSK_UPPER_AT) / (DUSK_LOWER_AT - DUSK_UPPER_AT),
        ),
      );
    }
    let warmth = vec4(vec3(mixed.rgb * mixed.a), mixed.a);
    warmth = vec4(warmth * dusk);
    add = vec3(add * (1 - warmth.a) + warmth.rgb);
    keep = keep * (1 - warmth.a);
  }
  if (dark > 0.01) {
    const night = NIGHT_ALPHA * dark;
    add = vec3(
      add * (1 - night) + (vec3(NIGHT_R, NIGHT_G, NIGHT_B) / 255) * night,
    );
    keep = keep * (1 - night);
  }
  return vec4(add, keep);
};

/**
 * The pool's light now, all over the picture and a little past its edges,
 * worked out once a frame at a few points: what it makes of a colour c at
 * each is c * w + rgb.
 */
const light: Buffer = buffer(
  {size: [LIGHT_COLUMNS, LIGHT_ROWS], float: 16, filter: 'linear'},
  p => {
    const now = told.at(vec2(MOST_CREATURES, 3));
    const s = vec2(
      (p.uv.x * LIGHT_COLUMNS - 0.5) * LIGHT_STEP_X,
      HEIGHT - (p.uv.y * LIGHT_ROWS - 0.5) * LIGHT_STEP_Y,
    );
    return lightAt(s, now.y, now.z);
  },
);

/**
 * @param s A point in the picture, in its units.
 * @return The pool's light there now, as `lightAt` has it.
 */
const lightNow = (s: vec2): vec4 =>
  light.sample(
    vec2(
      (s.x / LIGHT_STEP_X + 0.5) / LIGHT_COLUMNS,
      ((HEIGHT - s.y) / LIGHT_STEP_Y + 0.5) / LIGHT_ROWS,
    ),
  );

/**
 * @param d How far out of a shape a pixel's middle is, in the picture's
 *     units: inside, less than 0.
 * @return How much of the pixel the shape covers.
 */
const coverOf = (d: number): number => {
  const k = max(size.x / WIDTH, size.y / HEIGHT);
  return clamp(0.5 - d * k, 0, 1);
};

/**
 * @param s A point.
 * @param from One end of a line.
 * @param to Its other end.
 * @return How far the point is from the line.
 */
const lineDistance = (s: vec2, from: vec2, to: vec2): number => {
  const along = vec2(to - from);
  const share = clamp(
    dot(vec2(s - from), along) / max(dot(along, along), 0.0001),
    0,
    1,
  );
  return length(vec2(s - from - along * share));
};

/**
 * @param color A colour painted on the sand.
 * @param y How far down.
 * @return It as the water over the sand shows it there: darker the deeper,
 *     and on the reef whiter.
 */
const sunk = (color: vec3, y: number): vec3 => {
  const deep = clamp((y - DEEP_FROM) / (HEIGHT - DEEP_FROM), 0, 1) * DEEP_MOST;
  const dark = vec3(mix(color, vec3(DEEP_R, DEEP_G, DEEP_B) / 255, deep));
  const isReef = told.at(vec2(MOST_CREATURES, 1)).w > 0.5;
  const down = clamp((y - REEF_FROM) / (HEIGHT - REEF_FROM), 0, 1);
  const white = vec3(
    mix(vec3(1), vec3(1, REEF_FOOT_G / 255, REEF_FOOT_B / 255), down),
  );
  return isReef ? vec3(mix(dark, white, mix(REEF_TOP, REEF_FOOT, down))) : dark;
};

/**
 * @param y Down the den, in the picture's units.
 * @return The sand there, before the pool's light falls on it, as the
 *     painter lays it, deepened (and, on the reef, whitened) as it is.
 */
const bareSandAt = (y: number): vec3 =>
  sunk(
    vec3(
      mix(
        vec3(SAND_TOP_R, SAND_TOP_G, SAND_TOP_B) / 255,
        vec3(SAND_FOOT_R, SAND_FOOT_G, SAND_FOOT_B) / 255,
        (y - SAND_TOP) / (HEIGHT - SAND_TOP),
      ),
    ),
    y,
  );

/**
 * @param s A point of the den, in the picture's units.
 * @param bare The sand there, before the pool's light falls on it.
 * @return The sand with what lies on it there, as the painter draws it
 *     under the den: ripples, pebbles and shells.
 */
const markedAt = (s: vec2, bare: vec3): vec3 => {
  let color = vec3(bare);
  const ripple = sunk(vec3(vec3(RIPPLE_R, RIPPLE_G, RIPPLE_B) / 255), s.y);
  for (const i of range(RIPPLES.length)) {
    const r = RIPPLES.at(i);
    // only one near enough to show is drawn
    const isNear =
      s.x > r.x - RIPPLE_HALF - 1 &&
      s.x < r.x + r.z + RIPPLE_HALF + 1 &&
      s.y > r.y - RIPPLE_BOW / 4 - RIPPLE_HALF - 1 &&
      s.y < r.y + RIPPLE_HALF + 1;
    if (isNear) {
      const share = clamp((s.x - r.x) / r.z, 0, 1);
      const bow = RIPPLE_BOW * share * (1 - share);
      const off = vec2(s - vec2(r.x + r.z * share, r.y - bow));
      // between its ends, how far across the bow; past them, from the end
      const slope = (RIPPLE_BOW * (2 * share - 1)) / r.z;
      const isBetween = share > 0 && share < 1;
      const d = isBetween ? abs(off.y) / sqrt(1 + slope * slope) : length(off);
      color = vec3(mix(color, ripple, RIPPLE_ALPHA * coverOf(d - RIPPLE_HALF)));
    }
  }
  const pebbleEdge = sunk(
    vec3(vec3(PEBBLE_EDGE_R, PEBBLE_EDGE_G, PEBBLE_EDGE_B) / 255),
    s.y,
  );
  for (const i of range(PEBBLES.length)) {
    const pebble = PEBBLES.at(i);
    const isNear =
      abs(s.x - pebble.x) < pebble.z + PEBBLE_EDGE_HALF + 1 &&
      abs(s.y - pebble.y) < pebble.z * PEBBLE_FLAT + PEBBLE_EDGE_HALF + 1;
    if (isNear) {
      const radii = vec2(pebble.z, pebble.z * PEBBLE_FLAT);
      const off = vec2(s - pebble.xy);
      const round = length(vec2(off / radii));
      // how far out of its edge, from how fast `round` grows there
      const growth = clamp(
        length(vec2(off / (radii * radii))) / max(round, 0.0001),
        1 / radii.x,
        1 / radii.y,
      );
      const d = (round - 1) / growth;
      const fill = vec3(vec3(PEBBLE_COLORS.at(pebble.w)) / 255);
      color = vec3(mix(color, sunk(fill, s.y), coverOf(d)));
      color = vec3(
        mix(
          color,
          pebbleEdge,
          PEBBLE_EDGE_ALPHA * coverOf(abs(d) - PEBBLE_EDGE_HALF),
        ),
      );
    }
  }
  const shellEdge = sunk(
    vec3(vec3(SCALLOP_EDGE_R, SCALLOP_EDGE_G, SCALLOP_EDGE_B) / 255),
    s.y,
  );
  for (const i of range(SCALLOPS.length)) {
    const shell = SCALLOPS.at(i);
    const isNear =
      length(vec2(s - shell.xy)) < SCALLOP_SIZE + SCALLOP_EDGE_HALF + 1;
    if (isNear) {
      const off = vec2(s - shell.xy);
      // into the shell's own frame: its hinge at 0, its fan opening up
      const c = cos(shell.z);
      const n = sin(shell.z);
      const own = vec2(c * off.x + n * off.y, n * off.x - c * off.y);
      const side = vec2(sin(SCALLOP_HALF_ANGLE), cos(SCALLOP_HALF_ANGLE));
      const folded = vec2(abs(own.x), own.y);
      const out = length(folded) - SCALLOP_SIZE;
      const fromSide = length(
        vec2(folded - side * clamp(dot(folded, side), 0, SCALLOP_SIZE)),
      );
      const isOutside = side.y * folded.x - side.x * folded.y > 0;
      const d = max(out, isOutside ? fromSide : -fromSide);
      const fill = vec3(vec3(SCALLOP_COLORS.at(shell.w)) / 255);
      color = vec3(mix(color, sunk(fill, s.y), coverOf(d)));
      color = vec3(mix(color, shellEdge, coverOf(abs(d) - SCALLOP_EDGE_HALF)));
      for (const k of range(5)) {
        const turn = (k - 2) * RIB_TURN;
        const tip = vec2(sin(turn) * SCALLOP_SIZE, cos(turn) * SCALLOP_SIZE);
        const rib = lineDistance(own, vec2(0), tip) - RIB_HALF;
        color = vec3(mix(color, shellEdge, RIB_ALPHA * coverOf(rib)));
      }
    }
  }
  return color;
};

/**
 * @param s A point of the den, in the picture's units.
 * @return The sand the den is hidden under, before the pool's light falls
 *     on it: as the painter lays it, and at its top as the row just over it
 *     is, so that no edge shows along its top.
 */
const overDen = (s: vec2): vec3 => {
  const over = vec2(s.x, DEN_TOP - OVER);
  const near = clamp(1 - (s.y - DEN_TOP) / BLEND_DOWN, 0, 1);
  // what the picture has there that the sand drawn here lacks, marks and
  // all: read only where it is laid on
  const off =
    near > 0
      ? vec3(scene.sample(uvOf(over)).rgb - markedAt(over, bareSandAt(over.y)))
      : vec3(0);
  return vec3(markedAt(s, bareSandAt(s.y)) + off * near);
};

/**
 * @param x Across, in the picture's units.
 * @param level How high the tide stands, 0 to 1.
 * @return How far down the water's surface is there now, wave and all
 *     (pool_painter.js's `waveYOf`).
 */
const waveAt = (x: number, level: number): number => {
  const tm = told.at(vec2(MOST_CREATURES, 2)).y + time;
  return (
    HEIGHT * (SURFACE_LOW - SURFACE_TIDE * level) +
    sin(x * WAVE_ACROSS_0 + tm * WAVE_RATE_0) * WAVE_HEIGHT_0 +
    sin(x * WAVE_ACROSS_1 + tm * WAVE_RATE_1) * WAVE_HEIGHT_1
  );
};

/**
 * @param s A point in the band, in the picture's units.
 * @param isReef Whether the pool is the reef.
 * @return The still water there, as the painter lays it, and over it the
 *     rock wall where one stands there: drawn here, since the picture's own
 *     wall has the sky beside it, which would show as a fringe on the water.
 */
const waterAt = (s: vec2, isReef: boolean): vec3 => {
  let color = vec3(
    mix(
      vec3(WATER_TOP_R, WATER_TOP_G, WATER_TOP_B) / 255,
      vec3(WATER_MID_R, WATER_MID_G, WATER_MID_B) / 255,
      (s.y - WATER_TOP) / (WATER_MID - WATER_TOP),
    ),
  );
  if (isReef) {
    const down = s.y / TINT_UNTIL;
    color = vec3(
      mix(
        color,
        mix(
          vec3(TINT_TOP_R, TINT_TOP_G, TINT_TOP_B) / 255,
          vec3(TINT_FOOT_R, TINT_FOOT_G, TINT_FOOT_B) / 255,
          down,
        ),
        mix(TINT_TOP, TINT_FOOT, down),
      ),
    );
  }
  if (s.x < WALL_REACH || s.x > WIDTH - WALL_REACH) {
    // the wall's edge there: between the two points it runs through, above
    // and below
    const row = (s.y - WALL_TOP) / WALL_STEP;
    const above = WALLS.at(floor(row));
    const below = WALLS.at(floor(row) + 1);
    const isLeft = s.x < WIDTH * 0.5;
    const from = isLeft ? above.x : above.y;
    const to = isLeft ? below.x : below.y;
    const inward = isLeft ? s.x : WIDTH - s.x;
    const slope = (to - from) / WALL_STEP;
    // how far out of the wall, across its edge
    const d =
      (inward - mix(from, to, row - floor(row))) / sqrt(1 + slope * slope);
    const rock = vec3(
      mix(
        vec3(WALL_NEAR_R, WALL_NEAR_G, WALL_NEAR_B) / 255,
        vec3(WALL_FAR_R, WALL_FAR_G, WALL_FAR_B) / 255,
        clamp(inward / WALL_FAR_AT, 0, 1),
      ),
    );
    color = vec3(mix(color, rock, coverOf(d)));
    color = vec3(
      mix(
        color,
        vec3(WALL_EDGE_R, WALL_EDGE_G, WALL_EDGE_B) / 255,
        coverOf(abs(d) - WALL_EDGE_HALF),
      ),
    );
  }
  return color;
};

/** The pool, lit, with its water up to where the tide stands and the den
 * hidden, and the dot on it where no creature is drawn. */
const pool = picture(p => {
  const s = pictureOf(p.uv);
  const point = vec2(p.uv * size);
  const middle = vec2(SIGNAL_IN, size.y * 0.5);
  const head = told.at(vec2(MOST_CREATURES, 0));
  if (
    warm < 0.01 &&
    head.y < 0.5 &&
    length(vec2(point - middle)) < SIGNAL_SIZE
  ) {
    if (head.z > CROPPED - 0.5) {
      return vec4(0.2, 0.45, 0.95, 1);
    }
    if (head.z > LAST_WRONG - 0.5) {
      return vec4(0.85, 0.2, 0.85, 1);
    }
    if (head.z > COUNTS_WRONG - 0.5) {
      return vec4(0.95, 0.6, 0.1, 1);
    }
    return vec4(0.85, 0.1, 0.1, 1);
  }
  if (head.y < 0.5) {
    // no den to read: a plain picture, lit as it is and whole, shows as it
    // is
    return scene.sample(p.uv);
  }
  const edges = told.at(vec2(MOST_CREATURES, 1));
  const isReef = edges.w > 0.5;
  let color = vec3(0);
  if (s.x > edges.x && s.x < edges.y && s.y > DEN_TOP) {
    // the den, under sand as the painter lays it
    color = overDen(s);
  } else {
    color = vec3(scene.sample(p.uv).rgb);
    const foot = (isReef ? BAND_FOOT_REEF : BAND_FOOT) + BAND_PAST;
    if (s.y > BAND_TOP && s.y < foot) {
      // the band: the picture shows sky there, and the water is drawn over
      // it below the wave
      const level = told.at(vec2(MOST_CREATURES, 3)).x;
      const under = coverOf(waveAt(s.x, level) - s.y);
      color = vec3(mix(color, waterAt(s, isReef), under));
    }
  }
  // the pool's light over all of it
  const lit = lightNow(s);
  return vec4(vec3(color * lit.w + lit.rgb), 1);
});

/**
 * @param going How fast it goes across: its direction is what counts.
 * @return How wide it is drawn, as the painter turns its own: the way it
 *     goes, and narrow (never flat) as it turns round.
 */
const widthOf = (going: number): number => {
  const turning = clamp(going * 5, -1, 1);
  if (abs(turning) < NARROWEST) {
    return turning < 0 ? -NARROWEST : NARROWEST;
  }
  return turning;
};

/**
 * @param x Across.
 * @param first Where the first swell was when painted.
 * @param second Where the second was.
 * @param t Seconds since.
 * @return How far the surface stands off its middle there.
 */
const swellAt = (x: number, first: number, second: number, t: number): number =>
  sin(x * WAVE_ACROSS_0 + first + WAVE_RATE_0 * t) * WAVE_HEIGHT_0 +
  sin(x * WAVE_ACROSS_1 + second + WAVE_RATE_1 * t) * WAVE_HEIGHT_1;

/**
 * Every creature, in the order the painter put them down: each its drawing's
 * box, placed where it is now, as wide as it is drawn, stretched and leaning
 * as it is. `a` carries the point of the atlas on black it draws, and 1 for
 * one that floats; `b`, the pool's light at each corner.
 */
const creatures = shapes(
  {count: 4, instances: MOST_CREATURES, draw: 'strip', cover: COVER},
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5 || index > head.x - 0.5) {
      return {hide: true};
    }
    const at = told.at(vec2(index, 0));
    const one = told.at(vec2(index, 1));
    const two = told.at(vec2(index, 2));
    const flags = one.w;
    const cell = kinds.at(vec2(at.w, 0));
    const reach = kinds.at(vec2(at.w, 1));
    // where in each motion it is now, from where it was when painted
    const aNow = one.y + one.z * time;
    const bNow = two.y + two.z * time;
    // as high as the tide has it now
    const level = told.at(vec2(MOST_CREATURES, 3)).x;
    let x = at.x;
    let y = at.y - two.w * level;
    let across = has(flags, FLIPPED) ? -1 : 1;
    let lean = 0;
    let long = 1;
    if (has(flags, LEANS)) {
      lean = one.x * sin(aNow);
    } else {
      x = x + one.x * (sin(aNow) - sin(one.y));
      if (has(flags, TURNS)) {
        across = widthOf(cos(aNow));
      }
    }
    if (has(flags, HOPS)) {
      y =
        y +
        two.x *
          (abs(sin(two.y)) * abs(cos(one.y)) - abs(sin(bNow)) * abs(cos(aNow)));
    } else if (has(flags, FLOATS)) {
      y = y + swellAt(x, two.y, two.x, time) - swellAt(at.x, two.y, two.x, 0);
    } else {
      y = y + two.x * (sin(bNow) - sin(two.y));
      if (has(flags, STRETCHES)) {
        long = 1 - cos(bNow) * STRETCH;
      }
    }
    // the corner of its box, from its foot, as it stands
    const corner = vec2(
      vertex === 0 || vertex === 2 ? cell.z : cell.w,
      vertex < 2 ? reach.x : reach.y,
    );
    // where that corner lies in the atlas: turned a quarter round there,
    // what stands right of its foot lies below it
    const inAtlas =
      reach.w > 0.5 ? vec2(-corner.y, corner.x) : vec2(corner.x, corner.y);
    const grown = at.z / max(reach.z, 0.01);
    const sideways = corner.x * grown * across * long;
    const upright = (corner.y * grown) / long;
    const point = vec2(
      x + sideways * cos(lean) - upright * sin(lean),
      y + sideways * sin(lean) + upright * cos(lean),
    );
    const uv = uvOf(point);
    return {
      at: vec4(uv.x * 2 - 1, uv.y * 2 - 1, 0, 1),
      a: vec4(
        cell.x + inAtlas.x,
        cell.y + inAtlas.y,
        has(flags, FLOATS) ? 1 : 0,
        0,
      ),
      b: lightNow(point),
    };
  },
  (spot: Spot) => {
    let own = ownAt(vec2(spot.a.x, spot.a.y));
    // its edge, blurred over a few of the den's pixels and drawn larger,
    // sharpened back. How fast it fades across the den's pixels says what
    // it fades to (from the next pixel of the screen across and up, and
    // how far through the den each of those steps)
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    const across = vec2(dx(vec2(spot.a.x, spot.a.y)) * k);
    const up = vec2(dy(vec2(spot.a.x, spot.a.y)) * k);
    const onScreen = vec2(dx(own.a), dy(own.a));
    const det = across.x * up.y - across.y * up.x;
    const inDen = vec2(
      vec2(
        up.y * onScreen.x - across.y * onScreen.y,
        across.x * onScreen.y - up.x * onScreen.x,
      ) / (abs(det) > 0.000001 ? det : 1),
    );
    const step = EDGE_BLUR * length(inDen);
    const full = clamp(max(own.a, step), 0.001, 1);
    // how many of the screen's pixels it rises over, brought to one
    const wide = full / max(length(onScreen), 0.001);
    const sharp = full * clamp((own.a / full - 0.5) * max(wide, 1) + 0.5, 0, 1);
    const shown = mix(own.a, sharp, smoothstep(EDGE_FROM, EDGE_TO, step));
    own = vec4(vec3(own.rgb / max(own.a, 0.001)) * shown, shown);
    // what is all but clear is clear water
    const kept = clamp((own.a - FAINT) / (SOLID - FAINT), 0, 1);
    // in the pool's light where it is
    const lit = vec4(vec3(own.rgb * spot.b.w + spot.b.rgb * own.a), own.a);
    // under the water's surface, unless it floats on it
    const s = pictureOf(spot.uv);
    const level = told.at(vec2(MOST_CREATURES, 3)).x;
    const under = max(spot.a.z, coverOf(waveAt(s.x, level) - s.y));
    // behind the foreground: as much of it shows as the foreground does not
    // hide
    return vec4(lit * (kept * under * (1 - frontAt(s))));
  },
);

export default shader({fps: 30, passes: [told, kinds, light, pool, creatures]});
