// Written by tools/stage_shaders.js from stage_shader.ts, declaring a cover
// of 0.5: change that file and run the tool again.
/**
 * @fileoverview The stage's shader, over a still picture of the pool: the
 * stage's own, which leaves out of it every creature and all that moves by
 * the clock (stage.js lays its den out; the numbers here are the same, and
 * a test holds them to it). A picture that starts the stage lies for its
 * first few seconds under a cover of its own, the pool as a plain picture
 * shows it (pool_picture.js), which this shows as it is: where the first
 * dot is, the cover says so in its colour (`COVERED_R`). The game takes
 * the cover off (game.ts), handing the same picture without it, and this
 * starts over on that one and shows its den's creatures. The den, at the
 * picture's foot, carries the pool's foreground drawn small on black and
 * on white, dots that say where each creature stood and how it moves and
 * where in the player's day and the sea's tide the picture was painted for
 * and what the painter's clock was, and each kind of creature's one
 * drawing in an atlas on black and on white.
 *
 * Every frame, the day, the tide and the painter's clock are run on from
 * the dots by the seconds since the picture came. From the day, as the
 * painter has it (clock.js keeps its hours): how far into dusk and night
 * the pool is, which lights the whole picture, painted unlit, and where
 * the sun is. From the tide: how high the sea stands, up to which the
 * water is drawn over the picture's sky, between the rock walls, and by
 * daylight the shower that passes as it rises and the rainbow after. Each
 * creature is drawn where it is now, as the painter would have it:
 * swinging back and forth and up and down, facing the way it goes and
 * narrow as it turns, leaning about its foot, hopping, bobbing and
 * stretching, or riding the surface wave; as high as the tide has it; in
 * the order the painter put them down, behind the rock walls, under the
 * water's surface unless it floats, and lit as the pool is. The den is
 * hidden under sand drawn as the painter lays it, with what lies on it.
 *
 * All that moves under and on the water is drawn here too, as the painter
 * draws it and in its order, by its own numbers (a test holds each to the
 * painter's source): the shafts of light from the surface, worked out in a
 * small buffer and read in the pool's own pass; the light's lines on the
 * sand, den and all; the far school; the surface's two lines and, in rain,
 * the rings where drops land, under the creatures; and over them a bloom's
 * rising lights, the drifting specks, the bubbles, the foam and the
 * surface's sparkles. A bloom's gold is in the pool's light. What the
 * painter adds as light the app shows as a screen (svg_context.js), so
 * each such light is laid here as a paint that does the same (`shineOf`).
 * None of it shows within the rock walls, whose edge is a table here.
 *
 * So is the sky, in the painter's order and by its numbers: the sun and
 * its glow, the rainbow, the drifting clouds, the boat and the gulls, and
 * in rain a grey veil (laid in the pool's own pass) and the streaks, which
 * alone fall where the shader's own scattering puts them; each hidden by
 * the wave and by the rock walls as the painter's is. Over the creatures,
 * the dark weed in the bottom corners sways. And over the pool's light,
 * at night, as the painter draws them last: the stars, the moon, its path
 * on the water and the drifting specks' glow.
 *
 * Where it draws no creature on the stage's own picture, a dot by the
 * window's left edge, halfway up, says why in its colour (see
 * `FIRST_WRONG`). Where the shader does not play, the picture shows as it
 * is: under its cover the pool with its creatures in it, after that the
 * pool with nobody in it and the den at its foot.
 */

import {
  PI,
  abs,
  buffer,
  clamp,
  cos,
  dot,
  dx,
  dy,
  floor,
  fract,
  int,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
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
  unsigned,
  vec2,
  vec3,
  values,
  vec4,
} from 'claude-code/shader';
import type {Buffer, Spot} from 'claude-code/shader';

/** 1 while the pool is in bloom, which no picture of the stage's shows:
 * the app eases it, and the bloom's gold and its lights are drawn here as
 * strong as it says, so they fade in and out. */
const {bloom} = values({bloom: [0, 1]});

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

/** The colour that lies where the first dot is while the picture's cover
 * is over it, as bytes, and how near it the colour read must be, the three
 * lanes' distances summed: the cover's mark is wider than a dot and has no
 * other beside it, and a picture taken for covered only shows as it is. */
const COVERED_R = 118;
const COVERED_G = 106;
const COVERED_B = 92;
const COVERED_NEAR = 12;

/** How many dots the header takes, each kind, and each creature. */
const HEADER_DOTS = 19;
const KIND_DOTS = 5;
const CREATURE_DOTS = 7;

/** The residents' meals (stage.js): where in the header their dots start,
 * how many residents' are told, the dots of each, what a prey's place says
 * where there is none, and how the first bite is kept: to a sixteenth of a
 * second, from so many seconds before the picture's moment. */
const MEALS_FROM = 10;
const EATERS = 3;
const MEAL_DOTS = 3;
const NOBODY = 255;
const MEAL_FINE = 16;
const MEAL_BEFORE = 4;

/** A meal as it is played (meal.js), in seconds about the bite: how long
 * before it the resident sets off, how long it stays at its prey, how long
 * it takes home; when another of the prey's kind comes out where the eaten
 * one was, and how long it takes to. How much a bite stretches it, and how
 * many bites; how far short of its prey its own place stops, for each
 * unit of its size; and how long its turn for home takes. */
const MEAL_LEAD = 1.8;
const MEAL_HOLD = 0.6;
const MEAL_BACK = 1.4;
const MEAL_TURN = 0.15;

/** One that keeps to the floor hops for its prey (meal.js): how long before
 * the bite it leaves the floor, and after it is down again; and how little
 * one bobs, in the picture's units, that keeps to the floor. */
const HOP = 0.45;
const BOBS = 0.5;
const REGROW_AT = 2.2;
const REGROW = 0.8;
const CHOMP = 0.16;
const CHOMPS = 2;
const MOUTH = 20;

/** A bite's crumbs (meal.js, in the picture's units): how many, how long
 * they last, how large each begins and ends, how far out and up they go,
 * how far above the prey's place they start, how much flatter than wide
 * their ring is, and where round it the first goes. */
const CRUMBS = 5;
const CRUMB_S = 1.6;
const CRUMB_SIZE = 6.75;
const CRUMB_LEAST = 0.625;
const CRUMB_OUT = 32.5;
const CRUMB_UP = 30;
const CRUMB_ABOVE = 7.5;
const CRUMB_FLAT = 0.6;
const CRUMB_TURN = 0.5;
const CRUMB_NEAR = 0.6;
const CRUMB_APART = 0.37;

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

/** The stage's two clocks (stage.js, clock.js): how long the player's day
 * is, in seconds, and the sea's tide, low water to low water; and how high
 * the reef's water stands, always. */
const DAY = 86400;
const TIDE_S = 44700;
const REEF_LEVEL = 0.5;

/** How many seconds the painter's clock is wrapped to in its dot. */
const TM_SPAN = 4096;

/** Where in the day (clock.js's `lightAt`), 0 to 1 from six in the
 * morning, the night comes on, from the first to the second, and lifts,
 * from the third to the day's end; and where the dusk and the dawn are
 * deepest, and how far before that each reaches (the dusk after it too;
 * the dawn is gone by the day's end, so that nothing jumps where the next
 * begins). Each is an hour of clock.js's `LIGHT_HOURS` as a share of the
 * day, written whole: 17:45, 19:15 and 04:30; 18:00 and an hour and a
 * quarter; 05:30 and an hour. */
const NIGHT_FROM = 0.4895833333333333;
const NIGHT_FULL = 0.5520833333333334;
const NIGHT_UNTIL = 0.9375;
const DUSK_AT = 0.5;
const DUSK_REACH = 0.052083333333333336;
const DAWN_AT = 0.9791666666666666;
const DAWN_REACH = 0.041666666666666664;

/** By when in the day the sun is back where it rises, and from when it
 * does (05:15): it is whole as the day ends. */
const SUN_BACK = 0.96875;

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

/** How far in from either edge of the picture the walls reach at their
 * widest, outline and all: only there does the pool's own pass ask whether
 * a wall hides the light in the water. */
const WALL_WIDEST = 86;

/**
 * What of the painter's scenery is put where art.js's `rnd` says, which
 * cannot be worked out here: its numbers, kept. The first rows are the
 * drifting specks, each its two numbers; beside the first of them, the
 * bloom's lights, each its two. Then the far school's fish, each where in
 * its crossing it starts, how deep it swims and how long it is; beside
 * them, how far across each of the surface's sparkles is. Then the bubbles,
 * each its two numbers.
 */
const SCATTERED = table([
  [0.562, 0.800107, 0.948763, 0.779],
  [0.122, 0.818584, 0.767787, 0.498],
  [0.611, 0.588174, 0.142762, 0.659],
  [0.489, 0.816984, 0.882913, 0.246],
  [0.055, 0.997125, 0.645973, 0.419],
  [0.601, 0.719825, 0.662024, 0.147],
  [0.012, 0.210163, 0.048607, 0.977],
  [0.066, 0.311364, 0.916743, 0.941],
  [0.567, 0.817603, 0.407298, 0.793],
  [0.101, 0.742977, 0.719119, 0.214],
  [0.054, 0.555118, 0.639007, 0.067],
  [0.949, 0.058419, 0.364752, 0.747],
  [0.637, 0.146729, 0.572084, 0.943],
  [0.917, 0.511923, 0.327713, 0.769],
  [0.801, 0.613308, 0.782322, 0.895],
  [0.323, 0.368221, 0.273214, 0.257],
  [0.996, 0.482424, 0.227779, 0.045],
  [0.141, 0.651992, 0.396089, 0.432],
  [0.003, 0.303584, 0.559312, 0.106],
  [0.042, 0.652743, 0.633402, 0.468],
  [0.465, 0.022841, 0.996408, 0.291],
  [0.862, 0.17378, 0.497627, 0.299],
  [0.346, 0.869131, 0, 0],
  [0.689, 0.524881, 0, 0],
  [0.459, 0.201436, 0, 0],
  [0.951, 0.890011, 0, 0],
  [0.167, 0.737446, 0, 0],
  [0.868, 0.974574, 0, 0],
  [0.445, 0.454029, 0, 0],
  [0.652, 0.223914, 0, 0],
  [0.041, 0.451, 7.56, 0.105],
  [0.069, 0.478, 5.327, 0.032],
  [0.122, 0.324, 7.5, 0.463],
  [0.168, 0.431, 6.968, 0.953],
  [0.222, 0.465, 7.433, 0.055],
  [0.257, 0.47, 6.757, 0.349],
  [0.272, 0.463, 8.069, 0.575],
  [0.36, 0.331, 7.868, 0.375],
  [0.397, 0.388, 7.57, 0.106],
  [0.45, 0.432, 7.965, 0.311],
  [0.47, 0.328, 7.343, 0.745],
  [0, 0, 0, 0.418],
  [0.629702, 0.822, 0, 0],
  [0.181985, 0.286, 0, 0],
  [0.142762, 0.977, 0, 0],
  [0.086201, 0.307, 0, 0],
  [0.99169, 0.459, 0, 0],
  [0.543558, 0.349, 0, 0],
  [0.580728, 0.074, 0, 0],
  [0.459808, 0.606, 0, 0],
  [0.34297, 0.66, 0, 0],
  [0.508839, 0.805, 0, 0],
]);

/** How many of each there are, and the row the school's fish and the
 * sparkles start at, and the bubbles. */
const SPECKS = 30;
const BLOOM_LIGHTS = 22;
const SCHOOL = 11;
const SPARKLES = 12;
const BUBBLES = 10;
const SCHOOL_ROW = 30;
const BUBBLE_ROW = 42;

/** How far past its edge each thing drawn as a shape reaches, so that its
 * edge is smooth. */
const PAD = 1;

/**
 * The shafts of light (pool_painter.js): how many; how far across the
 * first stands, as a share of the picture's width, and each next one; how
 * far either way each drifts, how fast, and how far apart in that they
 * are; how wide one is at its top, and every other one how much wider; how
 * far over the surface they start and under the sand's top they end; how
 * much wider than its top, as a share of it, each is at its foot, to either
 * side; how far the foot leans from the top when the sun stands at the
 * picture's edge, and where across the sky, as shares of its width, the sun
 * rises and how far it goes, by which share of the day; their colour, how
 * strong at their top at low tide, how much stronger at high, and how much
 * of that the night takes.
 */
const SHAFTS = 5;
const SHAFT_FIRST = 0.08;
const SHAFT_APART = 0.21;
const SHAFT_DRIFT = 26;
const SHAFT_RATE = 0.25;
const SHAFT_TURN = 1.7;
const SHAFT_WIDTH = 42.5;
const SHAFT_WIDER = 37.5;
const SHAFT_ABOVE = 6;
const SHAFT_BELOW = 10;
const SHAFT_SPREAD = 0.5;
const SHAFT_LEAN = 325;
const SUN_FROM = 0.14;
const SUN_ACROSS = 0.72;
const SUN_UNTIL = 0.5208333333333334;
const SHAFT_R = 255;
const SHAFT_G = 255;
const SHAFT_B = 220;
const SHAFT_ALPHA = 0.13;
const SHAFT_TIDE = 0.09;
const SHAFT_NIGHT = 0.6;

/** The shafts are kept in a small picture of their own, read smoothly:
 * how far out of the nearest shaft each of its points is, across. Its
 * points stand so many across, so far apart, the first so far across the
 * picture, and so many down, from the shafts' top to their foot; each row
 * is shifted with the shafts' lean, so that they stand all but upright in
 * it. Where no shaft is near, it says this far. */
const GLOW_COLUMNS = 128;
const GLOW_ROWS = 32;
const GLOW_FROM = -140;
const GLOW_STEP = 8.5;
const GLOW_FAR = 64;

/**
 * The light's lines on the sand (pool_painter.js): how many, each drawn
 * from point to point, the first so far across, each next so much farther,
 * of which the walls hide all before the first here and after so many
 * more; how far under the sand's top the first line lies; its two swells,
 * each how far it moves across, how fast in time, how far apart in it the
 * lines are, and how high; half its thickness, its colour, and how strong.
 */
const CAUSTICS = 6;
const CAUSTIC_FROM = -10;
const CAUSTIC_STEP = 14;
const CAUSTIC_FIRST = 3;
const CAUSTIC_PARTS = 52;
const CAUSTIC_DOWN = 6;
const CAUSTIC_ACROSS_0 = 0.021;
const CAUSTIC_RATE_0 = 0.9;
const CAUSTIC_APART_0 = 1.9;
const CAUSTIC_HEIGHT_0 = 8.75;
const CAUSTIC_ACROSS_1 = 0.047;
const CAUSTIC_RATE_1 = -1.3;
const CAUSTIC_APART_1 = 1;
const CAUSTIC_HEIGHT_1 = 5;
const CAUSTIC_HALF = 1.5;
const CAUSTIC_R = 255;
const CAUSTIC_G = 255;
const CAUSTIC_B = 215;
const CAUSTIC_ALPHA = 0.11;

/**
 * The far school (pool_painter.js): how fast its fish cross, in crossings
 * a second, how far a crossing is, in widths of the picture, and how far
 * left of the picture it starts; how far up and down each bobs; how high a
 * fish's body is to its length; where behind its middle its tail starts
 * and ends, and how far up and down the tail's end reaches, all in its
 * lengths; its colour, and how strong.
 */
const SCHOOL_PACE = 0.018;
const SCHOOL_SPAN = 1.3;
const SCHOOL_LEAD = 0.15;
const SCHOOL_BOB = 4;
const SCHOOL_FLAT = 0.42;
const TAIL_FROM = 0.8;
const TAIL_TO = 1.6;
const TAIL_HALF = 0.5;
const SCHOOL_R = 14;
const SCHOOL_G = 92;
const SCHOOL_B = 122;
const SCHOOL_ALPHA = 0.38;

/**
 * The water's surface (pool_painter.js): its line along the wave, drawn
 * here in so many parts, half so thick and so strong, and a second line so
 * far under it, half so thick and so strong. The rain's rings on it: how
 * many, how many times a second each spreads anew, how wide and high one
 * starts and how much it grows, how far under the wave it lies, half its
 * line's thickness, and how strong it starts. When in the tide it rains,
 * as shares of it from low water (clock.js's `RAIN`): it comes on from the
 * first to the second, and stops from the third to the fourth.
 */
const LINE_PARTS = 40;
const LINE_HALF = 1.25;
const LINE_ALPHA = 0.85;
const UNDERLINE_DOWN = 5;
const UNDERLINE_HALF = 1;
const UNDERLINE_ALPHA = 0.3;
const RINGS = 16;
const RING_RATE = 1.4;
const RING_WIDE = 3.75;
const RING_WIDER = 11.25;
const RING_HIGH = 1.25;
const RING_HIGHER = 3.125;
const RING_DOWN = 2;
const RING_HALF = 0.65;
const RING_ALPHA = 0.75;
const RAIN_FROM = 0.2;
const RAIN_FULL = 0.206;
const RAIN_EASING = 0.226;
const RAIN_UNTIL = 0.232;

/**
 * A bloom (pool_painter.js): its gold over all the water, from one colour
 * so strong at the surface to another so strong at the picture's foot. Its
 * rising lights: the fewest seconds one takes to rise, and how many more
 * the slowest; how far across the first can stand, as a share of the
 * picture's width, and how far the last; how far each sways; how fast it
 * twinkles, and how far apart in that they are; its halo's size, colour and
 * strength; its heart's size, colour and strength.
 */
const WASH_TOP_R = 255;
const WASH_TOP_G = 220;
const WASH_TOP_B = 120;
const WASH_TOP = 0.1;
const WASH_FOOT_R = 255;
const WASH_FOOT_G = 170;
const WASH_FOOT_B = 190;
const WASH_FOOT = 0.05;
/** A full bloom's gold as `goldAt` has it, a paint as strong as its
 * green: at the surface where that stands highest, and at the picture's
 * foot. */
const GOLD_TOP_R = 0.0955;
const GOLD_TOP_G = 0.0863;
const GOLD_TOP_B = 0.0793;
const GOLD_FOOT_R = 0.037;
const GOLD_FOOT_G = 0.0333;
const GOLD_FOOT_B = 0.0356;
const BLOOM_RISE = 6;
const BLOOM_RISE_MORE = 5;
const BLOOM_FROM = 0.04;
const BLOOM_ACROSS = 0.92;
const BLOOM_SWAY = 10;
const BLOOM_TWINKLE = 3;
const BLOOM_APART = 2;
const HALO_SIZE = 8.75;
const HALO_R = 255;
const HALO_G = 225;
const HALO_B = 130;
const HALO_ALPHA = 0.1;
const HEART_SIZE = 2.375;
const HEART_R = 255;
const HEART_G = 245;
const HEART_B = 200;
const HEART_ALPHA = 0.9;

/**
 * The drifting specks (pool_painter.js): how fast they drift across, in
 * widths of the picture a second, and the least of that; how far under the
 * surface the highest floats; how fast each bobs, how far apart in that
 * they are and how far it bobs, as a share of the water's depth; the
 * smallest one's size and how much larger the largest; their colour, and
 * how strong.
 */
const SPECK_PACE = 0.008;
const SPECK_PACE_LEAST = 0.4;
const SPECK_DOWN = 8;
const SPECK_BOB_RATE = 0.3;
const SPECK_BOB_APART = 9;
const SPECK_BOB = 0.03;
const SPECK_SIZE = 1;
const SPECK_LARGER = 1.5;
const SPECK_R = 235;
const SPECK_G = 255;
const SPECK_B = 250;
const SPECK_ALPHA = 0.28;

/**
 * The bubbles (pool_painter.js): the fewest seconds one takes to rise, and
 * how many more the slowest; the smallest one's size and how much larger
 * the largest; how far across the first can stand, as a share of the
 * picture's width, and how far the last; how fast each wobbles, how far
 * apart in that they are, and how far; how far under the surface it ends;
 * how strong its white is within, and on its edge, half so thick; its
 * shine, how far up and left of its middle, how large (both in its sizes)
 * and how strong.
 */
const BUBBLE_RISE = 7;
const BUBBLE_RISE_MORE = 6;
const BUBBLE_SIZE = 2.5;
const BUBBLE_LARGER = 4.375;
const BUBBLE_FROM = 0.06;
const BUBBLE_ACROSS = 0.88;
const BUBBLE_WOBBLE_RATE = 2;
const BUBBLE_WOBBLE_APART = 9;
const BUBBLE_WOBBLE = 4;
const BUBBLE_UNDER = 6;
const BUBBLE_ALPHA = 0.1;
const BUBBLE_EDGE_ALPHA = 0.55;
const BUBBLE_EDGE_HALF = 0.6;
const SHINE_AT = 0.35;
const SHINE_SIZE = 0.25;
const SHINE_ALPHA = 0.8;

/**
 * The foam on the surface (pool_painter.js): how many places a patch may
 * lie, the first so far across, each next so much farther; how thick the
 * foam is along the surface, two swells of it, each how far it moves
 * across and how fast in time, the second so much weaker, and how much the
 * high tide adds; from how thick it shows; its size where it just shows,
 * and how much larger for each more; how small it flutters to, by how
 * much, how far across that moves and how fast; how far over the wave it
 * lies, in its sizes; and how strong its white is.
 */
const FOAMS = 73;
const FOAM_FROM = -10;
const FOAM_STEP = 11.25;
const FOAM_ACROSS_0 = 0.012;
const FOAM_RATE_0 = 0.35;
const FOAM_ACROSS_1 = 0.031;
const FOAM_RATE_1 = -0.2;
const FOAM_WEAKER = 0.6;
const FOAM_TIDE = 0.5;
const FOAM_LEAST = 0.55;
const FOAM_SIZE = 2.75;
const FOAM_LARGER = 4;
const FOAM_SMALL = 0.8;
const FOAM_FLUTTER = 0.2;
const FOAM_FLUTTER_ACROSS = 1.7;
const FOAM_FLUTTER_RATE = 2;
const FOAM_LIFT = 0.2;
const FOAM_ALPHA = 0.9;

/**
 * The surface's sparkles (pool_painter.js), which show from this high a
 * tide: how fast each twinkles, and how far apart in that they are; its
 * size at high tide; how far under the wave it lies; its colour, and how
 * strong.
 */
const SPARKLE_FROM = 0.05;
const SPARKLE_RATE = 3;
const SPARKLE_APART = 2.1;
const SPARKLE_SIZE = 3;
const SPARKLE_DOWN = 1;
const SPARKLE_R = 255;
const SPARKLE_G = 250;
const SPARKLE_B = 200;
const SPARKLE_ALPHA = 0.95;

/**
 * The sun (pool_painter.js), which crosses the sky as the shafts lean
 * away from it (`SUN_FROM`): how far down the picture it stands at its
 * lowest, as a share of the picture's height, and how much higher at its
 * highest; from when in the day it fades, and by when it is gone (17:30
 * and 18:30, clock.js's hours); its size
 * at its highest, and how much larger at its lowest; its green at its
 * highest, and how much less at its lowest; its glow's blue and its own,
 * likewise; from how many of its sizes out the glow fades, and to how
 * many; how strong the glow is within that, and the colour it fades
 * toward; and in how many parts round the sun the glow is drawn here.
 */
const SUN_DOWN = 0.135;
const SUN_CLIMB = 0.085;
const SUN_FADES = 0.4791666666666667;
const SUN_GONE = 0.5208333333333334;
const SUN_SIZE = 13.75;
const SUN_LARGER = 7.5;
const SUN_G = 250;
const SUN_G_LESS = 70;
const SUN_GLOW_B = 200;
const SUN_GLOW_B_LESS = 120;
const SUN_B = 215;
const SUN_B_LESS = 110;
const SUN_GLOW_FROM = 0.5;
const SUN_GLOW_TO = 5;
const SUN_GLOW_ALPHA = 0.6;
const SUN_GLOW_END_G = 240;
const SUN_GLOW_END_B = 190;
const SUN_PARTS = 16;

/**
 * The rainbow (pool_painter.js): when in the tide it comes, from the first
 * to the second, and goes, from the third to the fourth (clock.js's
 * `BOW`); how far across
 * the picture its middle is, as a share of the picture's width, and how
 * far under the water's surface; its outermost band's size; half a band's
 * width, each band lying a whole width within the last; how strong; in
 * how many parts each band is drawn here, and from what angle off the
 * level, below which the water hides it; and its bands' colours, from the
 * outermost in.
 */
const BOW_COMES = 0.23;
const BOW_FULL = 0.236;
const BOW_GOES = 0.256;
const BOW_GONE = 0.262;
const BOW_X = 0.42;
const BOW_DOWN = 50;
const BOW_SIZE = 170;
const BOW_HALF = 3.125;
const BOW_ALPHA = 0.5;
const BOW_PARTS = 20;
const BOW_START = 0.24;
const BOW = table([
  [255, 90, 90],
  [255, 170, 70],
  [255, 235, 90],
  [110, 220, 120],
  [90, 170, 255],
  [170, 120, 240],
]);

/**
 * What crosses the sky from left to right and comes round again
 * (pool_painter.js), the clouds and the gulls: how far a crossing is, in
 * widths of the picture, and how far left of the picture it starts. The
 * clouds: how many; how fast the first crosses, in crossings a second, and
 * each next one how much faster; how far apart in their crossing they
 * start; how far down the first is, as a share of the picture's height,
 * and each next one how much lower; the first one's size, and each next
 * one how much larger; its three puffs, how far apart and how much lower
 * the outer two, how wide and how high each, all in its sizes; how much
 * darker the rain makes it, and how much bluer than grey it is; and how
 * strong.
 */
const SKY_SPAN = 1.4;
const SKY_LEAD = 0.2;
const CLOUDS = 3;
const CLOUD_PACE = 0.006;
const CLOUD_FASTER = 0.002;
const CLOUD_APART = 0.41;
const CLOUD_DOWN = 0.045;
const CLOUD_LOWER = 0.035;
const CLOUD_SIZE = 25;
const CLOUD_LARGER = 8.75;
const PUFF_APART = 0.8;
const PUFF_DOWN = 0.2;
const PUFF_WIDE = 0.78;
const PUFF_HIGH = 0.38;
const CLOUD_DARKER = 70;
const CLOUD_BLUER = 8;
const CLOUD_ALPHA = 0.85;

/**
 * The rain (pool_painter.js): its grey veil over the sky, its colour and
 * how strong. Its streaks: how many; over how many widths of the picture
 * they are spread, evenly here, each moved by up to this share of the
 * space between two (the painter scatters them by `rnd`; no two may fall
 * side by side, where they would flicker); how many times a second the
 * slowest falls, and how many more the fastest; how far below the water's
 * surface a fall ends; how far left a streak drifts for each unit it
 * falls; how far left and down one reaches from its top; half its
 * thickness, its colour, and how strong.
 */
const VEIL_R = 70;
const VEIL_G = 90;
const VEIL_B = 120;
const VEIL_ALPHA = 0.3;
const STREAKS = 70;
const STREAK_SPAN = 1.1;
const STREAK_MOVED = 0.6;
const STREAK_RATE = 1.6;
const STREAK_FASTER = 0.8;
const STREAK_BELOW = 10;
const STREAK_DRIFT = 0.12;
const STREAK_LEFT = 2.5;
const STREAK_LONG = 13.75;
const STREAK_HALF = 0.8125;
const STREAK_R = 225;
const STREAK_G = 240;
const STREAK_B = 255;
const STREAK_ALPHA = 0.6;

/**
 * The little boat on the horizon (pool_painter.js): how fast it sails, in
 * crossings a second, where in its crossing it starts, how far a crossing
 * is, in widths of the picture, and how far left of the picture it starts;
 * how far down the picture it sails, and how fast it bobs (one unit up and
 * down); its size, in which the rest is told. Its hull: how high, and how
 * far from the middle its foot ends at the bow and at the stern; its
 * colour. Its sails: how high over the boat's foot they start, and their
 * outer corners; how high the mainsail's top is and how far out its
 * corner; the jib's mast, how far behind the middle, its top and its
 * corner; and the jib's colour, the mainsail being white.
 */
const BOAT_PACE = 0.004;
const BOAT_START = 0.35;
const BOAT_SPAN = 1.2;
const BOAT_LEAD = 0.1;
const BOAT_DOWN = 76;
const BOAT_BOB_RATE = 1.2;
const BOAT_SIZE = 8.75;
const HULL_HIGH = 0.35;
const HULL_BOW = 0.6;
const HULL_STERN = 0.7;
const HULL_R = 122;
const HULL_G = 74;
const HULL_B = 58;
const SAIL_FOOT = 0.4;
const SAIL_CORNER_FOOT = 0.5;
const SAIL_TOP = 1.9;
const SAIL_OUT = 0.9;
const JIB_MAST = 0.12;
const JIB_TOP = 1.5;
const JIB_OUT = 0.7;
const JIB_G = 179;
const JIB_B = 160;

/**
 * The gulls (pool_painter.js): how many; how fast the first crosses, in
 * crossings a second, and each next one how much faster; how far apart in
 * their crossing they start; how far down the first flies, as a share of
 * the picture's height, and each next one how much lower; how far up and
 * down each soars, and how fast; how far apart in that, and in their
 * flapping, they are; how far up and down a wing's tip flaps, and how
 * fast; the first one's size, and each next one how much larger; where a
 * wing bends toward, out and up, in its sizes; half its line's thickness,
 * its colour, and how strong by day; in how many parts each wing is drawn
 * here; and how far before its tip a wing starts, in halves of its
 * thickness: the painter's line ends round, and a square end that long
 * covers as much (a quarter of pi).
 */
const GULLS = 3;
const GULL_PACE = 0.022;
const GULL_FASTER = 0.006;
const GULL_APART = 0.47;
const GULL_DOWN = 0.05;
const GULL_LOWER = 0.028;
const GULL_SOAR = 5;
const GULL_SOAR_RATE = 0.8;
const GULL_TURN = 2;
const GULL_FLAP = 3.75;
const GULL_FLAP_RATE = 7;
const GULL_SIZE = 6.25;
const GULL_LARGER = 1.25;
const GULL_BEND = 0.4;
const GULL_ARCH = 0.5;
const GULL_HALF = 1;
const GULL_R = 60;
const GULL_G = 70;
const GULL_B = 90;
const GULL_ALPHA = 0.8;
const GULL_PARTS = 3;
const GULL_CAP = 0.785;

/**
 * The stars (pool_painter.js), which art.js's `rnd` places: each how far
 * across the picture, how far down the sky, and how large, each 0 to 1 and
 * no finer than here. Then: how far down the picture the sky of stars
 * reaches, as a share of the picture's height; the smallest one's size and
 * how much larger the largest; how fast each twinkles, and how far apart
 * in that they are; how strong one is at its faintest; how far over the
 * wave one must be to show; and their colour.
 */
const STARS = table([
  [0.918, 0.1, 0.8],
  [0.649, 0.43, 0.1],
  [0.04, 0.66, 0.8],
  [0.48, 0.36, 0.6],
  [0.074, 0.65, 0.8],
  [0.72, 0.43, 0.6],
  [0.873, 0.99, 1],
  [0.468, 0.98, 0.9],
  [0.353, 0.27, 0.8],
  [0.917, 0.08, 0.9],
  [0.307, 0.43, 0.7],
  [0.922, 0.17, 0.6],
  [0.765, 0.44, 0.2],
  [0.639, 0.83, 0.9],
  [0.411, 0.98, 0.1],
  [0.253, 0.15, 0.8],
  [0.343, 0.87, 0.2],
  [0.327, 0.98, 0.1],
  [0.02, 0.49, 0.9],
  [0.379, 0.52, 0.2],
  [0.517, 0.54, 0.7],
  [0.524, 0.09, 0.1],
  [0.163, 0.4, 0.4],
  [0.816, 0.27, 0.9],
  [0.937, 0.64, 0.2],
  [0.143, 0.12, 0.5],
  [0.064, 0.69, 0.6],
  [0.246, 0.5, 0.5],
  [0.474, 0.61, 0.1],
  [0.873, 0.42, 0.1],
  [0.907, 0.27, 0.3],
  [0.189, 0.25, 0.6],
  [0.373, 0.15, 0],
  [0.52, 0.96, 0.4],
  [0.192, 0.53, 0.7],
  [0.358, 0.68, 0],
  [0.096, 0.32, 1],
  [0.479, 0.15, 0.1],
  [0.172, 0.94, 0.3],
  [0.737, 0.92, 0.9],
]);
const STAR_SKY = 0.28;
const STAR_SIZE = 0.875;
const STAR_LARGER = 1.375;
const STAR_RATE = 2;
const STAR_APART = 1.7;
const STAR_FAINT = 0.4;
const STAR_CLEAR = 6;
const STAR_R = 255;
const STAR_G = 255;
const STAR_B = 235;

/**
 * The moon (pool_painter.js): where it stands, and its size; from how
 * many of its sizes out its glow fades, and to how many, the glow's colour
 * and how strong within; its own colour; and the dark that makes a
 * crescent of it, how far right and up of its middle and how large, in the
 * moon's sizes, and its colour.
 */
const MOON_X = 240;
const MOON_Y = 50;
const MOON_SIZE = 16.25;
const MOON_GLOW_FROM = 0.6;
const MOON_GLOW_TO = 3.2;
const MOON_GLOW_R = 210;
const MOON_GLOW_G = 230;
const MOON_GLOW_B = 255;
const MOON_GLOW_ALPHA = 0.4;
const MOON_R = 250;
const MOON_G = 250;
const MOON_B = 230;
const DARK_RIGHT = 0.42;
const DARK_UP = 0.2;
const DARK_SIZE = 0.86;
const DARK_R = 40;
const DARK_G = 52;
const DARK_B = 104;

/**
 * The moon's path on the water (pool_painter.js), bars of light under
 * it: how many; how wide the first is at its widest, and each next one how
 * much narrower; how narrow each grows, as a share of that, how fast, and
 * how far apart in that they are; how far under the water's surface the
 * first lies, and each next one how much deeper; how far each sways from
 * side to side, and how fast; half a bar's height, its colour, and how
 * strong.
 */
const PATH_BARS = 7;
const PATH_WIDE = 32.5;
const PATH_NARROWER = 3.75;
const PATH_LEAST = 0.6;
const PATH_RATE = 3;
const PATH_APART = 2;
const PATH_DOWN = 4;
const PATH_STEP = 6.25;
const PATH_SWAY = 3;
const PATH_SWAY_RATE = 2;
const PATH_HALF = 1.25;
const PATH_R = 190;
const PATH_G = 220;
const PATH_B = 255;
const PATH_ALPHA = 0.22;

/**
 * The drifting specks glow after dark (pool_painter.js), each where it
 * drifts: how fast each one's glow comes and goes; its glimmer's size,
 * colour and strength; and its spark's.
 */
const GLIMMER_RATE = 1.3;
const GLIMMER_SIZE = 7.5;
const GLIMMER_R = 60;
const GLIMMER_G = 255;
const GLIMMER_B = 220;
const GLIMMER_ALPHA = 0.1;
const SPARK_SIZE = 2.25;
const SPARK_R = 150;
const SPARK_G = 255;
const SPARK_B = 235;
const SPARK_ALPHA = 0.8;

/**
 * The dark weed in the picture's two bottom corners (pool_painter.js): how
 * many a side; how far in from the picture's edge the first stands, and
 * each next one how much farther; how high the first is, as a share of
 * the picture's height, and each next one how much lower; how fast each
 * sways, how far apart in that they are, and the right side's from the
 * left's; how far its tip sways, and how far it leans inward, as a share
 * of its height; half its width at its foot, and how far under the
 * picture's foot it starts; where its left edge bends toward, as shares
 * of its tip's sway and of its height, and its right edge; its colour,
 * and how strong; and in how many parts, foot to tip, each is drawn here.
 */
const WEEDS = 5;
const WEED_FIRST = 5;
const WEED_APART = 18.75;
const WEED_HIGH = 0.24;
const WEED_LOWER = 0.036;
const WEED_RATE = 0.9;
const WEED_TURN = 1.3;
const WEED_SIDE_TURN = 2;
const WEED_SWAY = 11.25;
const WEED_LEAN = 0.18;
const WEED_HALF = 11.25;
const WEED_BELOW = 2;
const WEED_LEFT_BEND = 0.2;
const WEED_LEFT_UP = 0.55;
const WEED_RIGHT_BEND = 0.5;
const WEED_RIGHT_UP = 0.5;
const WEED_R = 6;
const WEED_G = 42;
const WEED_B = 58;
const WEED_ALPHA = 0.86;
const WEED_PARTS = 6;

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
 * window is too narrow to show the whole den. And no dot at all: the
 * picture's cover lies over it, and nothing is amiss. */
const FIRST_WRONG = 1;
const COUNTS_WRONG = 2;
const LAST_WRONG = 3;
const CROPPED = 4;
const COVERED = 5;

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
 * a colour so strong; its pebbles, each x, y, how far to either side and
 * which of their colours, as wide as high so much, edged so thick in a
 * colour so strong; its scallop shells, each x, y, how far turned and
 * which colour, a fan this wide, its edge so thick, its ribs so thick in
 * a colour so strong, and how far apart they turn. The light's lines on
 * the sand are not among them: they move by the clock, and the
 * `caustics` pass draws them.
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

/** How many windows the most that each other pass draws may cover, its
 * shapes' pads and all: the light's lines on the sand; what else lies
 * under the creatures (the far school, the surface's lines, the rain's
 * rings); and what lies over them (a bloom's lights, specks, bubbles,
 * foam, sparkles); what is drawn on the sky (the most is a low sun's
 * glow at low water, in the shower as its rainbow comes: the day and the
 * tide turn each by itself, so any hour may meet any water); the dark weed
 * in the corners; and what shows after dark (stars, moon, the moon's path,
 * the specks' glow). */
const CAUSTIC_COVER = 0.09;
const UNDER_COVER = 0.065;
const OVER_COVER = 0.089;
const SKY_COVER = 0.25;
const WEED_COVER = 0.054;
const DARK_COVER = 0.093;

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

/**
 * @return 1 if the first dot's place shows the colour of a picture's cover,
 *     else 0.
 */
const isCovered = (): number => {
  const c = dotColor(0);
  return abs(c.r * 255 - COVERED_R) +
    abs(c.g * 255 - COVERED_G) +
    abs(c.b * 255 - COVERED_B) <
    COVERED_NEAR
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
 * @param dayP Where in its day the pool is, 0 to 1.
 * @return How far across the sky the sun is, 0 to 1 (pool_painter.js's
 *     `sunK`): it goes back, unseen, as the night lifts, so that the shafts
 *     that lean away from it do not jump where one day ends.
 */
const sunAcross = (dayP: number): number =>
  min(1, dayP / SUN_UNTIL) - ramp(NIGHT_UNTIL, SUN_BACK, dayP);

/**
 * @param phi How far through the tide the sea is, 0 at low water to 1.
 * @return How hard the shower falls, 0 to 1, were it day (clock.js's
 *     `rainAt`): it passes as the tide rises.
 */
const rainOf = (phi: number): number =>
  min(ramp(RAIN_FROM, RAIN_FULL, phi), 1 - ramp(RAIN_EASING, RAIN_UNTIL, phi));

/**
 * @param phi How far through the tide the sea is, 0 at low water to 1.
 * @return How bright the rainbow stands, 0 to 1, were it day (clock.js's
 *     `bowAt`): it follows the shower.
 */
const bowOf = (phi: number): number =>
  min(ramp(BOW_COMES, BOW_FULL, phi), 1 - ramp(BOW_GOES, BOW_GONE, phi));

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
 * @param vertex Which corner of a shape of four, 0 to 3.
 * @return Where it stands from the shape's middle: -1 or 1 across, and
 *     the same down.
 */
const cornerOf = (vertex: number): vec2 =>
  vec2(vertex === 0 || vertex === 2 ? -1 : 1, vertex < 2 ? -1 : 1);

/**
 * @param one Which fish of the far school, from 0.
 * @param vertex Which corner of its shape, 0 to 3.
 * @param tm The painter's clock.
 * @param top How far down the water's surface stands.
 * @return Where that corner is now, and where it is from the fish's
 *     middle (pool_painter.js).
 */
const fishAt = (one: number, vertex: number, tm: number, top: number): vec4 => {
  const corner = cornerOf(vertex);
  const fish = SCATTERED.at(SCHOOL_ROW + one);
  const way = mod(tm * SCHOOL_PACE + fish.x, SCHOOL_SPAN);
  const long = fish.z;
  const own = vec2(
    corner.x > 0 ? long + PAD : -long * TAIL_TO - PAD,
    corner.y * (long * TAIL_HALF + PAD),
  );
  return vec4(
    (way - SCHOOL_LEAD) * WIDTH + own.x,
    top + (SAND_TOP - top) * fish.y + sin(tm + one) * SCHOOL_BOB + own.y,
    own,
  );
};

/**
 * What the dots say, read once a frame. Each column but the last is one
 * creature: where it stood when painted, how large, and which drawing (the
 * first texel); its first motion, and its flags (the second); its second
 * motion, and how much higher it stands at high tide (the third). The last
 * column is the header: how many creatures, 1 if the dots read right, why
 * not if they do not (`FIRST_WRONG`), and how far the atlas on white is
 * from the one on black (the first texel); the den's two edges, how
 * strong the rain's veil is now, and 1 for the reef (the second); where
 * in the player's day the picture was painted for, in seconds, the
 * painter's clock then, and now how hard it rains and how bright the
 * rainbow stands, 0 to 1 each (the third); as the day and the tide have
 * it now: how high the water stands, 0 to 1, how far into dusk and into
 * night the pool is, and where in its day (the fourth); and of the shafts
 * of light now:
 * how far down their top is, 1 over how far below that their foot, how far
 * the foot leans from the top, and how far down the water's surface
 * stands, its wave apart (the fifth). The fourth row's first texels, which
 * no creature needs, hold how much of each corner of each of the far
 * school's fish the foreground leaves to be seen, four to a fish: read
 * here, where the picture is read anyway, since a pass of shapes that
 * reads the picture costs as much however small its shapes.
 */
const told: Buffer = buffer(
  {size: [MOST_CREATURES + 1, 5], float: 32, filter: 'nearest'},
  p => {
    const column = p.cell.x;
    const row = p.cell.y;
    const painted = valueOf(wholeAt(6), 0, DAY, WHOLE);
    // where in the player's day the pool is now, and its light (clock.js's
    // `lightAt`)
    const day = painted + time;
    const dayP = mod(day, DAY) / DAY;
    const night =
      ramp(NIGHT_FROM, NIGHT_FULL, dayP) - ramp(NIGHT_UNTIL, 1, dayP);
    const dusk =
      max(0, 1 - abs(dayP - DUSK_AT) / DUSK_REACH) +
      max(
        0,
        1 -
          max((DAWN_AT - dayP) / DAWN_REACH, (dayP - DAWN_AT) / (1 - DAWN_AT)),
      );
    // how far through its tide the sea is now, and how high it stands; the
    // shower and its rainbow pass with the tide, by daylight only
    const seaT = valueOf(wholeAt(9), 0, TIDE_S, WHOLE) + time;
    const phi = mod(seaT, TIDE_S) / TIDE_S;
    const tide = 0.5 - 0.5 * cos(TURN * phi);
    const level = wholeAt(8) > 0.5 ? REEF_LEVEL : tide;
    const rain = rainOf(phi) * (1 - night);
    const bow = bowOf(phi) * (1 - night);
    const top = HEIGHT * (SURFACE_LOW - SURFACE_TIDE * level);
    const tm = valueOf(wholeAt(7), 0, TM_SPAN, WHOLE);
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
        // the known colour (the picture's cover lies over it, or it is
        // misread), the counts are past the most, the last is not the
        // known colour, or the window crops the den
        let wrong = 0;
        if (isKnown(0) < 0.5) {
          wrong = isCovered() > 0.5 ? COVERED : FIRST_WRONG;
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
        return vec4(
          wholeAt(3) / FINE,
          wholeAt(4) / FINE,
          VEIL_ALPHA * rain,
          wholeAt(8),
        );
      }
      if (row < 2.5) {
        return vec4(painted, tm, rain, bow);
      }
      if (row < 3.5) {
        return vec4(level, dusk, night, dayP);
      }
      // the shafts of light start a little over the surface, and lean
      // away from the sun
      return vec4(
        top - SHAFT_ABOVE,
        1 / (SAND_TOP + SHAFT_BELOW - top + SHAFT_ABOVE),
        (0.5 - (SUN_FROM + SUN_ACROSS * sunAcross(dayP))) * SHAFT_LEAN,
        top,
      );
    }
    if (row > 2.5) {
      if (row > 3.5 || column > SCHOOL * 4 - 0.5) {
        return vec4(0);
      }
      // a corner of one of the far school's fish: how much of it shows
      const fish = floor(column / 4);
      const corner = fishAt(fish, column - fish * 4, tm + time, top);
      return vec4(1 - frontAt(vec2(corner.xy)), 0, 0, 0);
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

/** @return The painter's clock now, in seconds. */
const tmNow = (): number => told.at(vec2(MOST_CREATURES, 2)).y + time;

/**
 * @param index Which creature.
 * @param t Seconds since the picture's moment.
 * @return Where its foot is then, as its own motions have it (the
 *     creatures' pass works the same out for its own).
 */
const footOf = (index: number, t: number): vec2 => {
  const at = told.at(vec2(index, 0));
  const one = told.at(vec2(index, 1));
  const two = told.at(vec2(index, 2));
  const flags = one.w;
  const aNow = one.y + one.z * t;
  const bNow = two.y + two.z * t;
  let x = at.x;
  let y = at.y - two.w * told.at(vec2(MOST_CREATURES, 3)).x;
  if (!has(flags, LEANS)) {
    x = x + one.x * (sin(aNow) - sin(one.y));
  }
  if (has(flags, HOPS)) {
    y =
      y +
      two.x *
        (abs(sin(two.y)) * abs(cos(one.y)) - abs(sin(bNow)) * abs(cos(aNow)));
  } else if (!has(flags, FLOATS)) {
    y = y + two.x * (sin(bNow) - sin(two.y));
  }
  return vec2(x, y);
};

/**
 * @param t Seconds from a meal's bite.
 * @return How far from its own place to its prey the resident is (meal.js's
 *     `reachAt`): it draws back a little, goes faster and faster, stays
 *     for the bite, and goes home.
 */
const reachAt = (t: number): number => {
  if (t < 0) {
    const share = clamp(1 + t / MEAL_LEAD, 0, 1);
    return share * share * (2 * share - 1);
  }
  return 1 - smoothstep(MEAL_HOLD, MEAL_HOLD + MEAL_BACK, t);
};

/**
 * @param level How high the tide stands, 0 to 1.
 * @return How far down the water's surface stands, its wave apart
 *     (pool_painter.js's `surfaceYOf`).
 */
const surfaceAt = (level: number): number =>
  mix(HEIGHT * SURFACE_LOW, HEIGHT * (SURFACE_LOW - SURFACE_TIDE), level);

/**
 * @param seed A whole number.
 * @return A number from 0 to 1 that has nothing to do with the next
 *     seed's: the shader's own scattering, for what the painter scatters
 *     by a seed that grows without end.
 */
const scatterOf = (seed: number): number => {
  const mixed = int(int(seed) * 1103515245 + 12345);
  const stirred = int(int(mixed ^ (mixed >>> 15)) * 739982445);
  return unsigned(int(int(stirred ^ (stirred >>> 13)) & 65535)) / 65536;
};

/**
 * Each kind of drawing, read once a frame, a column each: its foot in the
 * atlas on black, and how far it reaches left and right of it (the first
 * texel); up and down, how much larger than its own size it is kept there,
 * and 1 where it is turned a quarter round there, clockwise (the second).
 * The third row's first texels hold the residents' meals, one each: which
 * creature eats (less than 0 for none), which it takes, and how many
 * seconds it is from the bite now (before it, less than 0): of the bites
 * its dots tell, the one it is at or last was, each taking one of its two
 * prey in turn.
 */
const kinds: Buffer = buffer(
  {size: [MOST_KINDS, 3], float: 32, filter: 'nearest'},
  p => {
    if (p.cell.y > 1.5) {
      const eater = p.cell.x;
      if (eater > EATERS - 0.5) {
        return vec4(-1, 0, 0, 0);
      }
      const meal = MEALS_FROM + eater * MEAL_DOTS;
      const often = wholeAt(meal);
      const meals = highOf(often);
      const every = lowOf(often);
      const who = wholeAt(meal + 2);
      const column = floor(who / 65536);
      const first = floor(who / 256) - column * 256;
      if (meals < 0.5 || every < 0.5 || first > NOBODY - 0.5) {
        return vec4(-1, 0, 0, 0);
      }
      const since = time - wholeAt(meal + 1) / MEAL_FINE + MEAL_BEFORE;
      const nth = clamp(floor((since + MEAL_LEAD) / every), 0, meals - 1);
      const second = who - floor(who / 256) * 256;
      const isFirst = nth - floor(nth / 2) * 2 < 0.5;
      return vec4(column, isFirst ? first : second, since - nth * every, 0);
    }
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
 * @param y How far down the picture, in its units.
 * @return About what lies behind a light in the water there: the still
 *     water's colour, or the bare sand's.
 */
const behindAt = (y: number): vec3 =>
  y < SAND_TOP
    ? vec3(
        mix(
          vec3(WATER_TOP_R, WATER_TOP_G, WATER_TOP_B) / 255,
          vec3(WATER_MID_R, WATER_MID_G, WATER_MID_B) / 255,
          clamp((y - WATER_TOP) / (WATER_MID - WATER_TOP), 0, 1),
        ),
      )
    : bareSandAt(y);

/**
 * @param shine A light, as strong as it is in each of its lanes.
 * @param behind About what lies behind it.
 * @return A paint that, laid over what is behind, lightens it as the app
 *     shows the painter's added light (svg_context.js: 'screen'): each
 *     lane by as much of the light as the lane lacks of full. A paint has
 *     one strength for all its lanes, here the light's green; what that
 *     does wrongly to the other two is made up for from `behind`.
 */
const shineOf = (shine: vec3, behind: vec3): vec4 =>
  vec4(vec3(shine + behind * (shine.g - shine)), shine.g);

/**
 * @param y How far down the picture, in its units.
 * @param top How far down the water's surface stands.
 * @return A bloom's gold in the water there, as strong as `bloom` says,
 *     a paint (pool_painter.js); over the surface, as it is at the surface.
 */
const goldAt = (y: number, top: number): vec4 => {
  const mixed = vec4(
    mix(
      vec4(vec3(WASH_TOP_R, WASH_TOP_G, WASH_TOP_B) / 255, WASH_TOP),
      vec4(vec3(WASH_FOOT_R, WASH_FOOT_G, WASH_FOOT_B) / 255, WASH_FOOT),
      clamp((y - top) / (HEIGHT - top), 0, 1),
    ),
  );
  return shineOf(vec3(mixed.rgb * (mixed.a * bloom)), behindAt(max(y, top)));
};

/**
 * @param y How far down the picture, in its units.
 * @param top How far down the water's surface stands.
 * @return About `goldAt` there, for a pixel's paint, where that costs too
 *     much: a straight run from the gold at the surface to the gold at the
 *     picture's foot. What is behind the gold does not run straight (water,
 *     then sand), so its red and blue are a little off: 2 of 255 or so at
 *     most, which a test holds.
 */
const goldAbout = (y: number, top: number): vec4 =>
  vec4(
    mix(
      vec4(GOLD_TOP_R, GOLD_TOP_G, GOLD_TOP_B, GOLD_TOP_G),
      vec4(GOLD_FOOT_R, GOLD_FOOT_G, GOLD_FOOT_B, GOLD_FOOT_G),
      clamp((y - top) / (HEIGHT - top), 0, 1),
    ) * bloom,
  );

/**
 * The pool's light now, all over the picture and a little past its edges,
 * worked out once a frame at a few points: what it makes of a colour c at
 * each is c * w + rgb. A bloom's gold is in it, laid under the light, over
 * the surface too, where it has to be taken out again.
 */
const light: Buffer = buffer(
  {size: [LIGHT_COLUMNS, LIGHT_ROWS], float: 16, filter: 'linear'},
  p => {
    const now = told.at(vec2(MOST_CREATURES, 3));
    const s = vec2(
      (p.uv.x * LIGHT_COLUMNS - 0.5) * LIGHT_STEP_X,
      HEIGHT - (p.uv.y * LIGHT_ROWS - 0.5) * LIGHT_STEP_Y,
    );
    const lit = lightAt(s, now.y, now.z);
    const gold = goldAt(s.y, surfaceAt(now.x));
    return vec4(vec3(lit.rgb + gold.rgb * lit.w), lit.w * (1 - gold.a));
  },
);

/**
 * @param s A point in the picture, in its units.
 * @return The pool's light there now, as `lightAt` has it, and a bloom's
 *     gold in it.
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
 * @param s A point in the picture, in its units.
 * @return How far out of the nearer rock wall it is, across the wall's
 *     edge, its outline not counted: within the wall, less than 0. Over
 *     the walls' top, how far out of the wall's edge run on upward.
 */
const outOfWalls = (s: vec2): number => {
  // the wall's edge there: between the two points it runs through, above
  // and below. Over the walls' top it runs on as its first stretch does:
  // no wall stands there, but a shape that reaches over the top says the
  // distance at its corners, and the stretch must be one line between them
  const row = min((s.y - WALL_TOP) / WALL_STEP, WALLS.length - 1);
  const upper = clamp(floor(row), 0, WALLS.length - 2);
  const above = WALLS.at(upper);
  const below = WALLS.at(upper + 1);
  const isLeft = s.x < WIDTH * 0.5;
  const from = isLeft ? above.x : above.y;
  const to = isLeft ? below.x : below.y;
  const inward = isLeft ? s.x : WIDTH - s.x;
  const slope = (to - from) / WALL_STEP;
  return (inward - mix(from, to, row - upper)) / sqrt(1 + slope * slope);
};

/**
 * @param s A point in the picture, in its units.
 * @return How far within what the walls leave to be seen it is: the
 *     painter draws them, outline and all, over all but the creatures'
 *     weeds. A shape carries this from its corners, and `coverOf` of it,
 *     turned round, is how much of a pixel shows.
 */
const shownAt = (s: vec2): number => outOfWalls(s) - WALL_EDGE_HALF;

/**
 * @param off A point, from an oval's middle.
 * @param radii The oval's two radii, the first no less than the second.
 * @return How far out of the oval's edge the point is, from how fast it
 *     leaves the oval there.
 */
const ovalOut = (off: vec2, radii: vec2): number => {
  const round = length(vec2(off / radii));
  const growth = clamp(
    length(vec2(off / (radii * radii))) / max(round, 0.0001),
    1 / radii.x,
    1 / radii.y,
  );
  return (round - 1) / growth;
};

/**
 * @param point A point in the picture, in its units.
 * @return Where a shape's corner there is put.
 */
const placed = (point: vec2): vec4 => {
  const uv = uvOf(point);
  return vec4(uv.x * 2 - 1, uv.y * 2 - 1, 0, 1);
};

/**
 * @param paint A colour, premultiplied.
 * @param lit The pool's light where it is.
 * @return It in that light, premultiplied.
 */
const litOf = (paint: vec4, lit: vec4): vec4 =>
  vec4(vec3(paint.rgb * lit.w + lit.rgb * paint.a), paint.a);

/**
 * @param r A colour's red, 0 to 255.
 * @param g Its green.
 * @param b Its blue.
 * @param alpha How strong it is.
 * @return It, premultiplied.
 */
const paintOf = (r: number, g: number, b: number, alpha: number): vec4 =>
  vec4(vec3(r, g, b) * (alpha / 255), alpha);

/**
 * @param s A point in the picture, in its units.
 * @return The pool's light there now with no gold in it: the light of what
 *     the painter draws after a bloom's gold, and so over it.
 */
const plainLight = (s: vec2): vec4 => {
  const lit = lightNow(s);
  const gold = goldAt(s.y, told.at(vec2(MOST_CREATURES, 4)).w);
  const keep = lit.w / (1 - gold.a);
  return vec4(vec3(lit.rgb - gold.rgb * keep), keep);
};

/**
 * @param s A point in the picture, in its units.
 * @return The pool's light there now, a bloom's gold in it under the
 *     surface only: the light of what the painter draws before the gold.
 */
const goldenLight = (s: vec2): vec4 =>
  vec4(
    mix(
      plainLight(s),
      lightNow(s),
      coverOf(told.at(vec2(MOST_CREATURES, 4)).w - s.y),
    ),
  );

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
      const d = ovalOut(
        vec2(s - pebble.xy),
        vec2(pebble.z, pebble.z * PEBBLE_FLAT),
      );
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
  const tm = tmNow();
  return (
    surfaceAt(level) +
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
    const d = outOfWalls(s);
    const rock = vec3(
      mix(
        vec3(WALL_NEAR_R, WALL_NEAR_G, WALL_NEAR_B) / 255,
        vec3(WALL_FAR_R, WALL_FAR_G, WALL_FAR_B) / 255,
        clamp(min(s.x, WIDTH - s.x) / WALL_FAR_AT, 0, 1),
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

/**
 * The shafts of light now, worked out once a frame at a few points.
 * Across, the points run with the shafts' lean; down, from the shafts' top
 * to their foot. At each: how much of a pixel there the nearest shaft
 * covers, for as long as that lies between 0 and 1 (less than 0 farther
 * out, more than 1 farther in), of every other shaft from the first (x)
 * and of those between them (y), which may lie over the others at their
 * feet; and how strong a shaft's light is so far down (z).
 */
const glow: Buffer = buffer(
  {size: [GLOW_COLUMNS, GLOW_ROWS], float: 16, filter: 'linear'},
  p => {
    const now = told.at(vec2(MOST_CREATURES, 3));
    const tm = tmNow();
    const across = GLOW_FROM + (p.uv.x * GLOW_COLUMNS - 0.5) * GLOW_STEP;
    const down = (p.uv.y * GLOW_ROWS - 0.5) / (GLOW_ROWS - 1);
    const out = vec2(GLOW_FAR);
    for (let i = 0; i < SHAFTS; i++) {
      const isOdd = mod(i, 2) > 0.5;
      const wide = SHAFT_WIDTH + (isOdd ? SHAFT_WIDER : 0);
      const left =
        WIDTH * (SHAFT_FIRST + i * SHAFT_APART) +
        sin(tm * SHAFT_RATE + i * SHAFT_TURN) * SHAFT_DRIFT;
      const spread = wide * SHAFT_SPREAD * down;
      const d = max(left - spread - across, across - left - wide - spread);
      if (isOdd) {
        out.y = min(out.y, d);
      } else {
        out.x = min(out.x, d);
      }
    }
    const top = surfaceAt(now.x);
    const y = mix(top - SHAFT_ABOVE, SAND_TOP + SHAFT_BELOW, down);
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    return vec4(
      vec2(0.5 - out * k),
      (SHAFT_ALPHA + SHAFT_TIDE * now.x) *
        (1 - SHAFT_NIGHT * now.z) *
        clamp((SAND_TOP - y) / (SAND_TOP - top), 0, 1),
      0,
    );
  },
);

/** The pool, lit, with its water up to where the tide stands and the light
 * in it, the den hidden, and the dot on it where no creature is drawn. */
const pool = picture(p => {
  const s = pictureOf(p.uv);
  const point = vec2(p.uv * size);
  const middle = vec2(SIGNAL_IN, size.y * 0.5);
  const head = told.at(vec2(MOST_CREATURES, 0));
  if (
    head.y < 0.5 &&
    head.z < COVERED - 0.5 &&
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
    // no den to read: a picture under its cover, lit as it is and whole,
    // shows as it is, and so does one misread
    return scene.sample(p.uv);
  }
  const edges = told.at(vec2(MOST_CREATURES, 1));
  const now = told.at(vec2(MOST_CREATURES, 3));
  const isReef = edges.w > 0.5;
  // where the shafts of light start and the surface stands
  const shaft = told.at(vec2(MOST_CREATURES, 4));
  let color = vec3(0);
  // how much of the water's shafts of light shows: none of it over the
  // band; and how much of a bloom's gold
  let under = s.y > BAND_TOP ? 1 : 0;
  let gilded = under;
  // how much of what the rock walls hide shows: none where one stands
  const shown =
    s.x < WALL_WIDEST || s.x > WIDTH - WALL_WIDEST ? coverOf(-shownAt(s)) : 1;
  if (s.x > edges.x && s.x < edges.y && s.y > DEN_TOP) {
    // the den, under sand as the painter lays it
    color = overDen(s);
  } else {
    color = vec3(scene.sample(p.uv).rgb);
    const foot = (isReef ? BAND_FOOT_REEF : BAND_FOOT) + BAND_PAST;
    if (s.y < foot) {
      // the sky: in rain a grey veil lies over it, but not over a rock
      // wall, which starts at its top
      color = vec3(
        mix(
          color,
          vec3(VEIL_R, VEIL_G, VEIL_B) / 255,
          edges.z * (s.y < WALL_TOP - WALL_EDGE_HALF ? 1 : shown),
        ),
      );
      if (s.y > BAND_TOP) {
        // the band: the picture shows sky there, and the water is drawn
        // over it below the wave
        under = coverOf(waveAt(s.x, now.x) - s.y);
        color = vec3(mix(color, waterAt(s, isReef), under));
        // the gold starts at the surface's own height, wave or none; the
        // shafts reach the wave
        gilded = under * coverOf(shaft.w - s.y);
      }
    }
  }
  // none of the light in the water shows where a rock wall stands
  under = under * shown;
  gilded = gilded * shown;
  // the shafts of light from the surface
  if (under > 0 && s.y > shaft.x && s.y < SAND_TOP) {
    const down = (s.y - shaft.x) * shaft.y;
    const shafts = glow.sample(
      vec2(
        (s.x - shaft.z * down - GLOW_FROM) / (GLOW_STEP * GLOW_COLUMNS) +
          0.5 / GLOW_COLUMNS,
        (down * (GLOW_ROWS - 1) + 0.5) / GLOW_ROWS,
      ),
    );
    // each lane lit by as much as it lacks of full (`shineOf`)
    color = vec3(
      color +
        (vec3(SHAFT_R, SHAFT_G, SHAFT_B) / 255) *
          (1 - color) *
          ((clamp(shafts.x, 0, 1) + clamp(shafts.y, 0, 1)) *
            (shafts.z * under)),
    );
  }
  if (gilded < 1) {
    // a bloom's gold, which the pool's light holds all over as it is at
    // each depth, taken out again wherever the water is not: over the
    // surface, and on the rock walls
    const gold = goldAbout(s.y, shaft.w);
    color = vec3(mix((color - gold.rgb) / (1 - gold.a), color, gilded));
  }
  // the pool's light over all of it
  const lit = lightNow(s);
  return vec4(vec3(color * lit.w + lit.rgb), 1);
});

/**
 * @param from Where a curve starts.
 * @param bend The point it bends toward.
 * @param to Where it ends.
 * @param t How far along it, 0 to 1.
 * @return The curve's point there, as a canvas draws a
 *     `quadraticCurveTo`.
 */
const curveAt = (from: vec2, bend: vec2, to: vec2, t: number): vec2 =>
  vec2(from * ((1 - t) * (1 - t)) + bend * (2 * t * (1 - t)) + to * (t * t));

/**
 * What the painter draws on the sky, in its order, each lit as the pool
 * is: the sun's glow, in parts round it, each a corner at the sun and two
 * on the glow's rim, or on the wave where that is nearer; the
 * sun; the rainbow's bands, each in parts along it; the clouds, three
 * puffs each; in rain the streaks; the boat's hull and its two sails; and
 * the gulls' wings, in parts along each. The rain's veil is in the pool's
 * own pass, laid before these: the sun, the bow and the clouds, which the
 * painter draws under it, are mixed with its colour here instead, which
 * comes to the same. `a` carries each one's paint in the pool's light;
 * `b`, where in the shape a pixel is and how far from its middle the
 * shape reaches there, so that it covers a pixel as far as the second is
 * more than the first's length, and how far within what shows of the sky
 * the pixel is: over the wave and out of the rock walls.
 */
const sky = shapes(
  {
    count: 4,
    instances:
      SUN_PARTS +
      1 +
      BOW.length * BOW_PARTS +
      CLOUDS * 3 +
      STREAKS +
      3 +
      GULLS * 2 * GULL_PARTS,
    draw: 'strip',
    cover: SKY_COVER,
  },
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5) {
      return {hide: true};
    }
    const now = told.at(vec2(MOST_CREATURES, 3));
    const level = now.x;
    const dayP = now.w;
    const tm = tmNow();
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    const top = surfaceAt(level);
    const passing = told.at(vec2(MOST_CREATURES, 2));
    const rain = passing.z;
    const corner = cornerOf(vertex);
    const isLater = vertex > 1.5;
    // where the corner is; its colour, 0 to 255, and how strong; how much
    // of the veil's colour is mixed into it; what `b` carries; and
    // whether the wave may hide it, and the rock walls. (Each is asked only
    // of a shape that can reach it: a shape's corners say one distance
    // between them, the lesser, and that runs straight across the shape
    // only where one of the two is the lesser at every corner.)
    let point = vec2(0);
    let color = vec3(0);
    let alpha = 1;
    let veiled = VEIL_ALPHA * rain;
    let own = vec2(0);
    let reach = 0;
    let isCut = true;
    let isWalled = true;
    const bands = index - SUN_PARTS - 1;
    const puffs = bands - BOW.length * BOW_PARTS;
    const streak = puffs - CLOUDS * 3;
    const boatPart = streak - STREAKS;
    const wings = boatPart - 3;
    if (bands < -0.5) {
      const sunUp =
        1 - ramp(SUN_FADES, SUN_GONE, dayP) + ramp(SUN_BACK, 1, dayP);
      if (sunUp <= 0.01) {
        return {hide: true};
      }
      const sunK = sunAcross(dayP);
      const low = 1 - sin(sunK * PI);
      const sun = vec2(
        WIDTH * (SUN_FROM + SUN_ACROSS * sunK),
        HEIGHT * (SUN_DOWN - sin(sunK * PI) * SUN_CLIMB),
      );
      const sr = SUN_SIZE + low * SUN_LARGER;
      const green = floor(SUN_G - low * SUN_G_LESS + 0.5);
      if (bands < -1.5) {
        // a part of the glow: a corner at the sun, and two out along the
        // part's two sides, on the rim, which stands out far enough for
        // the round glow to lie within the parts, or on the wave if that
        // is nearer: the glow ends at the wave by its shape. Where the
        // wave cuts one side only, the last corner is where it cuts the
        // rim between the two; else it is the third again
        const rim = (sr * SUN_GLOW_TO) / cos(PI / SUN_PARTS);
        const first = (index * TURN) / SUN_PARTS;
        const second = ((index + 1) * TURN) / SUN_PARTS;
        const firstEnd = vec2(sun + vec2(cos(first), sin(first)) * rim);
        const secondEnd = vec2(sun + vec2(cos(second), sin(second)) * rim);
        const firstUnder = firstEnd.y - waveAt(firstEnd.x, level);
        const secondUnder = secondEnd.y - waveAt(secondEnd.x, level);
        const isBetween = vertex === 3 && firstUnder * secondUnder < 0;
        const turn = vertex === 1 ? first : second;
        const way = vec2(cos(turn), sin(turn));
        let out = 0;
        if (vertex > 0.5) {
          // the wave along that side, found in a few steps
          out = min(rim, (top - sun.y) / max(way.y, 0.001));
          for (let i = 0; i < 3; i++) {
            out = min(
              rim,
              (waveAt(sun.x + way.x * out, level) - sun.y) / max(way.y, 0.001),
            );
          }
        }
        point = isBetween
          ? vec2(
              mix(firstEnd, secondEnd, firstUnder / (firstUnder - secondUnder)),
            )
          : vec2(sun + way * out);
        isCut = false;
        // the glow's colour runs from its inner ring to its rim; its
        // strength, from full within the inner ring to none at the rim
        const share = (isBetween ? rim : out) / (sr * SUN_GLOW_TO);
        const inner = SUN_GLOW_FROM / SUN_GLOW_TO;
        color = vec3(
          mix(
            vec3(255, green, floor(SUN_GLOW_B - low * SUN_GLOW_B_LESS + 0.5)),
            vec3(255, SUN_GLOW_END_G, SUN_GLOW_END_B),
            (share - inner) / (1 - inner),
          ),
        );
        alpha = SUN_GLOW_ALPHA * sunUp;
        reach = 1 / ((1 - inner) * k);
        own = vec2(share * reach, 0);
      } else {
        own = vec2(corner * (sr + PAD));
        point = vec2(sun + own);
        color = vec3(255, green, floor(SUN_B - low * SUN_B_LESS + 0.5));
        alpha = sunUp;
        reach = sr + 0.5 / k;
        isWalled = false;
      }
    } else if (puffs < -0.5) {
      const bow = passing.w;
      if (bow <= 0.01) {
        return {hide: true};
      }
      const band = floor(bands / BOW_PARTS);
      const turn =
        BOW_START +
        ((bands - band * BOW_PARTS + (isLater ? 1 : 0)) *
          (PI - 2 * BOW_START)) /
          BOW_PARTS;
      own = vec2(corner.x * (BOW_HALF + PAD), 0);
      const r = BOW_SIZE - band * 2 * BOW_HALF + own.x;
      point = vec2(
        WIDTH * BOW_X - cos(turn) * r,
        top + BOW_DOWN - sin(turn) * r,
      );
      color = vec3(BOW.at(band));
      alpha = BOW_ALPHA * bow;
      reach = BOW_HALF + 0.5 / k;
      isWalled = false;
    } else if (streak < -0.5) {
      const cloud = floor(puffs / 3);
      const puff = puffs - cloud * 3 - 1;
      const way = mod(
        tm * (CLOUD_PACE + cloud * CLOUD_FASTER) + cloud * CLOUD_APART,
        SKY_SPAN,
      );
      const q = CLOUD_SIZE + cloud * CLOUD_LARGER;
      const off = vec2(corner * (vec2(q * PUFF_WIDE, q * PUFF_HIGH) + PAD));
      point = vec2(
        (way - SKY_LEAD) * WIDTH + puff * q * PUFF_APART + off.x,
        HEIGHT * (CLOUD_DOWN + cloud * CLOUD_LOWER) +
          abs(puff) * q * PUFF_DOWN +
          off.y,
      );
      // a puff is wider than high: across, a pixel counts as that much
      // nearer its middle
      own = vec2((off.x * PUFF_HIGH) / PUFF_WIDE, off.y);
      const shade = floor(255 - rain * CLOUD_DARKER + 0.5);
      color = vec3(shade, shade, min(255, shade + CLOUD_BLUER));
      alpha = CLOUD_ALPHA;
      reach = q * PUFF_HIGH + 0.5 / k;
      isCut = false;
    } else if (boatPart < -0.5) {
      if (rain <= 0.01) {
        return {hide: true};
      }
      // a streak, where the shader's own scattering has it: its column,
      // and where in its fall it is
      const fall =
        fract(
          scatterOf(streak * 3 + 1) +
            tm * (STREAK_RATE + scatterOf(streak * 3 + 2) * STREAK_FASTER),
        ) *
        (top + STREAK_BELOW);
      const column =
        ((streak + 0.5 + (scatterOf(streak * 3) - 0.5) * STREAK_MOVED) *
          (WIDTH * STREAK_SPAN)) /
        STREAKS;
      own = vec2(corner.x * (STREAK_HALF + PAD), 0);
      point = vec2(
        vec2(column - fall * STREAK_DRIFT, fall) +
          (isLater ? vec2(-STREAK_LEFT, STREAK_LONG) : vec2(0)) +
          normalize(vec2(STREAK_LONG, STREAK_LEFT)) * own.x,
      );
      color = vec3(STREAK_R, STREAK_G, STREAK_B);
      alpha = STREAK_ALPHA * rain;
      veiled = 0;
      reach = STREAK_HALF + 0.5 / k;
    } else if (wings < -0.5) {
      const sail = mod(tm * BOAT_PACE + BOAT_START, BOAT_SPAN);
      const boat = vec2(
        (sail - BOAT_LEAD) * WIDTH,
        BOAT_DOWN + sin(tm * BOAT_BOB_RATE),
      );
      const q = BOAT_SIZE;
      const isLeft = corner.x < 0;
      if (boatPart < 0.5) {
        // the hull: its top and its foot, each end slanting between them
        const half = (q * HULL_HIGH) / 2;
        const end = isLeft ? HULL_STERN : HULL_BOW;
        own = vec2((isLater ? 1 : -1) * (half + PAD), 0);
        point = vec2(
          boat.x +
            (isLeft ? -1 : 1) *
              (q * (isLater ? end : 1) -
                ((isLater ? 1 : -1) * PAD * (1 - end)) / HULL_HIGH),
          boat.y - half + own.x,
        );
        color = vec3(HULL_R, HULL_G, HULL_B);
        reach = half + 0.5 / k;
      } else {
        // a sail: a mast, a slant from its top out to a corner, and a
        // foot from there back to the mast. `b` carries how far within
        // the mast and the slant a pixel is, as half their difference and
        // half their sum
        const isJib = boatPart > 1.5;
        const way = isJib ? -1 : 1;
        const mast = boat.x - (isJib ? q * JIB_MAST : 0);
        const peak = vec2(mast, boat.y - q * (isJib ? JIB_TOP : SAIL_TOP));
        const out = vec2(
          boat.x + way * q * (isJib ? JIB_OUT : SAIL_OUT),
          boat.y - q * SAIL_CORNER_FOOT,
        );
        const x = isLeft ? mast - way * PAD : out.x + way * PAD;
        point = vec2(
          x,
          isLater
            ? mix(boat.y - q * SAIL_FOOT, out.y, (x - mast) / (out.x - mast))
            : peak.y - PAD,
        );
        const slant = vec2(out - peak);
        const inMast = way * (x - mast);
        const inSlant =
          dot(vec2(point - peak), vec2(-way * slant.y, way * slant.x)) /
          length(slant);
        own = vec2((inMast - inSlant) / 2, 0);
        color = isJib ? vec3(255, JIB_G, JIB_B) : vec3(255);
        reach = (inMast + inSlant) / 2 + 0.5 / k;
      }
      veiled = 0;
      isCut = false;
    } else {
      // a part of a gull's wing, which curves from its tip in to the
      // gull's middle. The painter strokes both wings as one line, round
      // at its two ends and pointed where the wings meet: so a wing
      // starts a little before its tip, and ends cut straight down
      // through the gull's middle, where the other wing's end lies
      // against it
      const gull = floor(wings / (2 * GULL_PARTS));
      const part = wings - gull * 2 * GULL_PARTS;
      const isRight = part > GULL_PARTS - 0.5;
      const t =
        (part - (isRight ? GULL_PARTS : 0) + (isLater ? 1 : 0)) / GULL_PARTS;
      const way = mod(
        tm * (GULL_PACE + gull * GULL_FASTER) + gull * GULL_APART,
        SKY_SPAN,
      );
      const g = GULL_SIZE + gull * GULL_LARGER;
      const tip = vec2(
        isRight ? g : -g,
        -sin(tm * GULL_FLAP_RATE + gull * GULL_TURN) * GULL_FLAP,
      );
      const bend = vec2((isRight ? g : -g) * GULL_BEND, -g * GULL_ARCH);
      const going = normalize(vec2((bend - tip) * (1 - t) - bend * t));
      const across = vec2(-going.y, going.x);
      own = vec2(corner.x * (GULL_HALF + PAD), 0);
      point = vec2(
        vec2(
          (way - SKY_LEAD) * WIDTH,
          HEIGHT * (GULL_DOWN + gull * GULL_LOWER) +
            sin(tm * GULL_SOAR_RATE + gull * GULL_TURN) * GULL_SOAR,
        ) +
          curveAt(tip, bend, vec2(0), t) +
          (t > 1 - 0.5 / GULL_PARTS
            ? vec2(0, own.x / across.y)
            : across * own.x) -
          going * (t < 0.5 / GULL_PARTS ? GULL_HALF * GULL_CAP : 0),
      );
      color = vec3(GULL_R, GULL_G, GULL_B);
      alpha = GULL_ALPHA * (1 - now.z);
      veiled = 0;
      reach = GULL_HALF + 0.5 / k;
      isCut = false;
    }
    const mixed = vec3(mix(color, vec3(VEIL_R, VEIL_G, VEIL_B), veiled));
    return {
      at: placed(point),
      a: litOf(vec4(vec3(mixed * (alpha / 255)), alpha), plainLight(point)),
      b: vec4(
        own,
        reach,
        min(
          isCut ? waveAt(point.x, level) - point.y : WIDTH,
          isWalled ? shownAt(point) : WIDTH,
        ),
      ),
    };
  },
  (spot: Spot) => {
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    // the rock walls start at their top: over that, all the sky shows
    const shown =
      spot.uv.y * size.y > (HEIGHT - WALL_TOP + WALL_EDGE_HALF) * k
        ? 1
        : clamp(0.5 + spot.b.w * k, 0, 1);
    return vec4(
      spot.a * (clamp((spot.b.z - length(vec2(spot.b.xy))) * k, 0, 1) * shown),
    );
  },
);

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
 * @param x Across, in the picture's units.
 * @param line Which of the light's lines on the sand, from 0.
 * @param tm The painter's clock.
 * @return How far down that line runs there (pool_painter.js).
 */
const causticAt = (x: number, line: number, tm: number): number =>
  SAND_TOP +
  CAUSTIC_DOWN +
  (line * (HEIGHT - SAND_TOP)) / CAUSTICS +
  sin(x * CAUSTIC_ACROSS_0 + tm * CAUSTIC_RATE_0 + line * CAUSTIC_APART_0) *
    CAUSTIC_HEIGHT_0 +
  sin(x * CAUSTIC_ACROSS_1 + tm * CAUSTIC_RATE_1 + line * CAUSTIC_APART_1) *
    CAUSTIC_HEIGHT_1;

/**
 * The light's lines on the sand, den and all, each in parts from point to
 * point as the painter draws it. `a` carries a part's paint in the pool's
 * light; `b`, how far across the line a pixel is, and how far within what
 * the walls leave to be seen.
 */
const caustics = shapes(
  {
    count: 4,
    instances: CAUSTICS * CAUSTIC_PARTS,
    draw: 'strip',
    cover: CAUSTIC_COVER,
  },
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5) {
      return {hide: true};
    }
    const tm = tmNow();
    const corner = cornerOf(vertex);
    const line = floor(index / CAUSTIC_PARTS);
    const from =
      CAUSTIC_FROM +
      (index - line * CAUSTIC_PARTS + CAUSTIC_FIRST) * CAUSTIC_STEP;
    const to = from + CAUSTIC_STEP;
    const fromY = causticAt(from, line, tm);
    const toY = causticAt(to, line, tm);
    const slope = (toY - fromY) / CAUSTIC_STEP;
    // across the line; straight down, that is farther as the part slopes
    const off = corner.y * (CAUSTIC_HALF + PAD);
    const point = vec2(
      corner.x < 0 ? from : to,
      (corner.x < 0 ? fromY : toY) + off * sqrt(1 + slope * slope),
    );
    return {
      at: placed(point),
      a: litOf(
        shineOf(
          vec3(paintOf(CAUSTIC_R, CAUSTIC_G, CAUSTIC_B, CAUSTIC_ALPHA).rgb),
          bareSandAt(point.y),
        ),
        lightNow(point),
      ),
      b: vec4(off, 0, 0, shownAt(point)),
    };
  },
  (spot: Spot) =>
    vec4(spot.a * (coverOf(abs(spot.b.x) - CAUSTIC_HALF) * coverOf(-spot.b.w))),
);

/**
 * What the painter draws on the water before the creatures that float:
 * the far school's fish, each a body and a tail, fading where the
 * foreground hides it; the surface's two lines,
 * in parts along the wave; and, while it rains, the rings where drops
 * land, each scattered anew as it starts over. `a` carries each one's
 * paint in the pool's light; `b`, where in the shape a pixel is, which
 * shape it is (a fish's length; 0 for the lines; for a ring, less than -1
 * by how far it has spread) and how far within what the walls leave to be
 * seen.
 */
const underlay = shapes(
  {
    count: 4,
    instances: SCHOOL + LINE_PARTS + RINGS,
    draw: 'strip',
    cover: UNDER_COVER,
  },
  (vertex, one) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5) {
      return {hide: true};
    }
    const now = told.at(vec2(MOST_CREATURES, 3));
    const tm = tmNow();
    const corner = cornerOf(vertex);
    let point = vec2(0);
    let color = vec4(0);
    let own = vec3(0);
    if (one < SCHOOL - 0.5) {
      const fish = fishAt(one, vertex, tm, surfaceAt(now.x));
      own = vec3(fish.zw, SCATTERED.at(SCHOOL_ROW + one).z);
      point = vec2(fish.xy);
      // behind the moss that hangs over a wall's edge, as the creatures
      // are: each corner as much as the foreground leaves of it (`told`)
      color = vec4(
        litOf(
          paintOf(SCHOOL_R, SCHOOL_G, SCHOOL_B, SCHOOL_ALPHA),
          goldenLight(point),
        ) * told.at(vec2(one * 4 + vertex, 3)).x,
      );
    } else if (one < SCHOOL + LINE_PARTS - 0.5) {
      const x = ((one - SCHOOL + (corner.x > 0 ? 1 : 0)) * WIDTH) / LINE_PARTS;
      own = vec3(
        0,
        corner.y < 0 ? -LINE_HALF - PAD : UNDERLINE_DOWN + UNDERLINE_HALF + PAD,
        0,
      );
      point = vec2(x, waveAt(x, now.x) + own.y);
      color = litOf(vec4(1), plainLight(point));
    } else {
      const rain = told.at(vec2(MOST_CREATURES, 2)).z;
      if (rain <= 0.01) {
        return {hide: true};
      }
      const ring = one - SCHOOL - LINE_PARTS;
      const turn = tm * RING_RATE + scatterOf(ring);
      const spread = fract(turn);
      const x = scatterOf((floor(turn) + 1) * RINGS + ring) * WIDTH;
      own = vec3(
        corner.x * (RING_WIDE + RING_WIDER * spread + RING_HALF + PAD),
        corner.y * (RING_HIGH + RING_HIGHER * spread + RING_HALF + PAD),
        -1 - spread,
      );
      point = vec2(x + own.x, waveAt(x, now.x) + RING_DOWN + own.y);
      color = litOf(vec4((1 - spread) * RING_ALPHA * rain), plainLight(point));
    }
    return {at: placed(point), a: color, b: vec4(own, shownAt(point))};
  },
  (spot: Spot) => {
    const which = spot.b.z;
    const off = vec2(spot.b.xy);
    let amount = 0;
    if (which > 0.5) {
      // a fish: its body, and its tail, which widens from a point
      const body = ovalOut(off, vec2(which, which * SCHOOL_FLAT));
      const slope = TAIL_HALF / (TAIL_TO - TAIL_FROM);
      const tail = max(
        -off.x - which * TAIL_TO,
        (abs(off.y) + (off.x + which * TAIL_FROM) * slope) /
          sqrt(1 + slope * slope),
      );
      amount = max(coverOf(body), coverOf(tail));
    } else if (which < -0.5) {
      const spread = -1 - which;
      const out = ovalOut(
        off,
        vec2(RING_WIDE + RING_WIDER * spread, RING_HIGH + RING_HIGHER * spread),
      );
      amount = coverOf(abs(out) - RING_HALF);
    } else {
      // the surface's line, and the second under it, over it
      amount =
        1 -
        (1 - LINE_ALPHA * coverOf(abs(off.y) - LINE_HALF)) *
          (1 -
            UNDERLINE_ALPHA *
              coverOf(abs(off.y - UNDERLINE_DOWN) - UNDERLINE_HALF));
    }
    return vec4(spot.a * (amount * coverOf(-spot.b.w)));
  },
);

/**
 * Every creature, in the order the painter put them down: each its drawing's
 * box, placed where it is now, as wide as it is drawn, stretched and leaning
 * as it is. `a` carries the point of the atlas on black it draws, and 1 for
 * one that floats; `b`, the pool's light at each corner, a bloom's gold
 * in it.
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
    // at a meal (meal.js): the resident goes to its prey, bites and comes
    // home; the prey is gone at the bite, and another of its kind comes out
    // where it was
    let fed = 1;
    for (let i = 0; i < EATERS; i++) {
      const meal = kinds.at(vec2(i, 2));
      if (meal.x > -0.5 && meal.z > -MEAL_LEAD && meal.z < REGROW_AT + REGROW) {
        if (abs(meal.x - index) < 0.5) {
          // the side it comes from is the one its prey lay on at the bite:
          // both swing on meanwhile, and may pass each other
          const then = time - meal.z;
          const toward =
            footOf(meal.y, then).x < footOf(index, then).x ? -1 : 1;
          const prey = footOf(meal.y, time);
          const reached = reachAt(meal.z);
          if (meal.z < MEAL_HOLD + MEAL_BACK) {
            // it faces its prey, and turns for home through the narrow
            const turned = (MEAL_TURN + 2 * (MEAL_HOLD - meal.z)) / MEAL_TURN;
            across = toward * widthOf(turned / 5);
          }
          if (meal.z > 0 && meal.z < MEAL_HOLD) {
            long = 1 + CHOMP * sin((meal.z / MEAL_HOLD) * CHOMPS * TURN);
          }
          x = mix(x, prey.x - toward * MOUTH * at.z, reached);
          const hopped = max(1 - (meal.z * meal.z) / (HOP * HOP), 0);
          y = mix(y, prey.y, abs(two.x) < BOBS ? hopped : reached);
        } else if (abs(meal.y - index) < 0.5 && meal.z > 0) {
          fed = smoothstep(REGROW_AT, REGROW_AT + REGROW, meal.z);
        }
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
    const grown = (at.z * fed) / max(reach.z, 0.01);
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
      b: goldenLight(point),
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

/**
 * @param one Which of the drifting specks, from 0.
 * @param tm The painter's clock.
 * @param top How far down the water's surface stands.
 * @return Where it drifts now (pool_painter.js).
 */
const speckAt = (one: number, tm: number, top: number): vec2 => {
  const speck = SCATTERED.at(one);
  return vec2(
    fract(speck.x + tm * SPECK_PACE * (SPECK_PACE_LEAST + speck.y)) * WIDTH,
    top +
      SPECK_DOWN +
      fract(
        speck.y +
          sin(tm * SPECK_BOB_RATE + speck.x * SPECK_BOB_APART) * SPECK_BOB +
          1,
      ) *
        (SAND_TOP - top),
  );
};

/**
 * What is drawn over the creatures, each a round shape (the painter draws
 * the first three before the otters, and they show over an otter here;
 * the foam and the sparkles it draws after, as here): a bloom's
 * rising lights, as strong as `bloom` says, each a halo and a heart,
 * swaying, twinkling, under the surface; the drifting specks; the bubbles,
 * rising and wobbling, each with its edge and its shine, under the
 * surface; the foam's patches on the wave, where the foam is thick enough;
 * the surface's sparkles, when the tide is in; and the crumbs of a
 * resident's bite, small bubbles out and up from where its prey was.
 * `a` carries each one's
 * paint in the pool's light; `b`, where in it a pixel is, its size (less
 * than 0 for a bubble) and how far within what the walls, and for a light
 * or a bubble the wave, leave to be seen.
 */
const overlay = shapes(
  {
    count: 4,
    instances:
      2 * BLOOM_LIGHTS + SPECKS + BUBBLES + FOAMS + SPARKLES + EATERS * CRUMBS,
    draw: 'strip',
    cover: OVER_COVER,
  },
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5) {
      return {hide: true};
    }
    const level = told.at(vec2(MOST_CREATURES, 3)).x;
    const tm = tmNow();
    const top = surfaceAt(level);
    const one = index - 2 * BLOOM_LIGHTS;
    let middle = vec2(0);
    let reach = 0;
    let paint = vec4(0);
    let isBubble = false;
    let isUnder = false;
    if (one < -0.5) {
      if (bloom < 0.004) {
        return {hide: true};
      }
      // a light's halo, then its heart
      const which = floor(index / 2);
      const isHeart = index - which * 2 > 0.5;
      const rising = SCATTERED.at(which);
      const risen = fract(
        tm / (BLOOM_RISE + rising.z * BLOOM_RISE_MORE) + rising.w,
      );
      const twinkle =
        (0.5 + 0.5 * sin(tm * BLOOM_TWINKLE + which * BLOOM_APART)) * bloom;
      middle = vec2(
        (BLOOM_FROM + BLOOM_ACROSS * rising.z) * WIDTH +
          sin(tm + which) * BLOOM_SWAY,
        HEIGHT - risen * (HEIGHT - top),
      );
      reach = isHeart ? HEART_SIZE : HALO_SIZE;
      const shine = isHeart
        ? vec4(
            paintOf(HEART_R, HEART_G, HEART_B, HEART_ALPHA) *
              (twinkle * sin(risen * PI)),
          )
        : vec4(paintOf(HALO_R, HALO_G, HALO_B, HALO_ALPHA) * twinkle);
      paint = shineOf(vec3(shine.rgb), behindAt(middle.y));
      isUnder = true;
    } else if (one < SPECKS - 0.5) {
      middle = speckAt(one, tm, top);
      reach = SPECK_SIZE + SCATTERED.at(one).x * SPECK_LARGER;
      paint = paintOf(SPECK_R, SPECK_G, SPECK_B, SPECK_ALPHA);
    } else if (one < SPECKS + BUBBLES - 0.5) {
      const bubble = SCATTERED.at(BUBBLE_ROW + one - SPECKS);
      const risen = fract(
        tm / (BUBBLE_RISE + bubble.x * BUBBLE_RISE_MORE) + bubble.x,
      );
      middle = vec2(
        (BUBBLE_FROM + BUBBLE_ACROSS * bubble.y) * WIDTH +
          sin(tm * BUBBLE_WOBBLE_RATE + bubble.x * BUBBLE_WOBBLE_APART) *
            BUBBLE_WOBBLE,
        SAND_TOP - risen * (SAND_TOP - top - BUBBLE_UNDER),
      );
      reach = BUBBLE_SIZE + bubble.x * BUBBLE_LARGER;
      paint = vec4(1);
      isBubble = true;
      isUnder = true;
    } else if (one < SPECKS + BUBBLES + FOAMS - 0.5) {
      const x = FOAM_FROM + (one - SPECKS - BUBBLES) * FOAM_STEP;
      const thick =
        sin(x * FOAM_ACROSS_0 + tm * FOAM_RATE_0) +
        sin(x * FOAM_ACROSS_1 + tm * FOAM_RATE_1) * FOAM_WEAKER +
        level * FOAM_TIDE;
      if (thick < FOAM_LEAST) {
        return {hide: true};
      }
      reach =
        (FOAM_SIZE + (thick - FOAM_LEAST) * FOAM_LARGER) *
        (FOAM_SMALL +
          FOAM_FLUTTER * sin(x * FOAM_FLUTTER_ACROSS + tm * FOAM_FLUTTER_RATE));
      middle = vec2(x, waveAt(x, level) - reach * FOAM_LIFT);
      paint = vec4(FOAM_ALPHA);
    } else if (one > SPECKS + BUBBLES + FOAMS + SPARKLES - 0.5) {
      // a bite's crumbs (meal.js's `crumbAt`)
      const crumb = one - SPECKS - BUBBLES - FOAMS - SPARKLES;
      const eater = floor(crumb / CRUMBS);
      const which = crumb - eater * CRUMBS;
      const meal = kinds.at(vec2(eater, 2));
      if (meal.x < -0.5 || meal.z < 0 || meal.z > CRUMB_S) {
        return {hide: true};
      }
      const out = meal.z / CRUMB_S;
      const way = (which * TURN) / CRUMBS + CRUMB_TURN;
      const far =
        CRUMB_OUT *
        sqrt(out) *
        (CRUMB_NEAR + (1 - CRUMB_NEAR) * fract(which * CRUMB_APART));
      middle = vec2(
        footOf(meal.y, time) +
          vec2(
            cos(way) * far,
            sin(way) * far * CRUMB_FLAT - CRUMB_UP * out - CRUMB_ABOVE,
          ),
      );
      reach = CRUMB_SIZE * (1 - out) + CRUMB_LEAST;
      paint = vec4(1);
      isBubble = true;
      isUnder = true;
    } else {
      const sparkle = one - SPECKS - BUBBLES - FOAMS;
      reach =
        SPARKLE_SIZE *
        max(0, sin(tm * SPARKLE_RATE + sparkle * SPARKLE_APART)) *
        level;
      if (level <= SPARKLE_FROM || reach < 0.01) {
        return {hide: true};
      }
      const x = SCATTERED.at(SCHOOL_ROW + sparkle).w * WIDTH;
      middle = vec2(x, waveAt(x, level) + SPARKLE_DOWN);
      paint = paintOf(SPARKLE_R, SPARKLE_G, SPARKLE_B, SPARKLE_ALPHA);
    }
    const own = vec2(
      cornerOf(vertex) * (reach + (isBubble ? BUBBLE_EDGE_HALF : 0) + PAD),
    );
    const point = vec2(middle + own);
    const shown = isUnder
      ? min(point.y - waveAt(point.x, level), shownAt(point))
      : shownAt(point);
    return {
      at: placed(point),
      a: litOf(paint, plainLight(middle)),
      b: vec4(own, isBubble ? -reach : reach, shown),
    };
  },
  (spot: Spot) => {
    const reach = abs(spot.b.z);
    const off = vec2(spot.b.xy);
    const d = length(off) - reach;
    let amount = coverOf(d);
    if (spot.b.z < 0) {
      // a bubble: faint within, its edge over that, its shine over both
      amount =
        1 -
        (1 - BUBBLE_ALPHA * amount) *
          (1 - BUBBLE_EDGE_ALPHA * coverOf(abs(d) - BUBBLE_EDGE_HALF)) *
          (1 -
            SHINE_ALPHA *
              coverOf(
                length(vec2(off + reach * SHINE_AT)) - reach * SHINE_SIZE,
              ));
    }
    return vec4(spot.a * (amount * coverOf(-spot.b.w)));
  },
);

/**
 * The dark weed in the bottom corners, nearest of all, over the creatures
 * and the rock walls: each a strip from its foot up to its tip, between
 * the two curves the painter draws it with, which sway with its tip. `a`
 * carries its paint in the pool's light; `b`, how far within its left
 * edge a pixel is, and within its right.
 */
const weeds = shapes(
  {
    count: 4,
    instances: 2 * WEEDS * WEED_PARTS,
    draw: 'strip',
    cover: WEED_COVER,
  },
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    if (head.y < 0.5) {
      return {hide: true};
    }
    const tm = tmNow();
    const weed = floor(index / WEED_PARTS);
    const isRight = weed > WEEDS - 0.5;
    const one = weed - (isRight ? WEEDS : 0);
    const t = (index - weed * WEED_PARTS + (vertex > 1.5 ? 1 : 0)) / WEED_PARTS;
    const inward = isRight ? -1 : 1;
    const foot =
      (isRight ? WIDTH : 0) + inward * (WEED_FIRST + one * WEED_APART);
    const high = HEIGHT * (WEED_HIGH - one * WEED_LOWER);
    const sway =
      sin(tm * WEED_RATE + one * WEED_TURN + (isRight ? WEED_SIDE_TURN : 0)) *
        WEED_SWAY +
      inward * high * WEED_LEAN;
    const tip = vec2(foot + sway, HEIGHT - high);
    const left = curveAt(
      vec2(foot - WEED_HALF, HEIGHT + WEED_BELOW),
      vec2(
        foot - WEED_HALF + sway * WEED_LEFT_BEND,
        HEIGHT - high * WEED_LEFT_UP,
      ),
      tip,
      t,
    );
    const right = curveAt(
      vec2(foot + WEED_HALF, HEIGHT + WEED_BELOW),
      vec2(
        foot + WEED_HALF + sway * WEED_RIGHT_BEND,
        HEIGHT - high * WEED_RIGHT_UP,
      ),
      tip,
      t,
    );
    // from its left edge to its right there; at the tip, where they meet,
    // straight across
    const across = vec2(right - left + vec2(0.001, 0));
    const wide = length(across);
    const isLeft = vertex === 0 || vertex === 2;
    const point = vec2(
      (isLeft ? left : right) + across * (((isLeft ? -1 : 1) * PAD) / wide),
    );
    return {
      at: placed(point),
      a: litOf(paintOf(WEED_R, WEED_G, WEED_B, WEED_ALPHA), plainLight(point)),
      b: vec4(isLeft ? -PAD : wide + PAD, isLeft ? wide + PAD : -PAD, 0, 0),
    };
  },
  (spot: Spot) => {
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    // as much of a pixel as lies within both edges
    return vec4(
      spot.a *
        max(
          0,
          clamp(spot.b.x * k + 0.5, 0, 1) + clamp(spot.b.y * k + 0.5, 0, 1) - 1,
        ),
    );
  },
);

/**
 * What the painter draws last, over the pool's light and so not lit by
 * it, at night: the stars, each where the table has it, twinkling, and
 * only while it is well over the wave; the moon's glow, the moon, and the
 * dark that makes a crescent of it; the moon's path on the water, bars
 * that widen and narrow and sway; and the drifting specks' glow, each a
 * glimmer and a spark, over the walls and the weed too. The path and the
 * glow are lights the painter adds, laid here as `shineOf` has them, over
 * the water as the night shows it. `a` carries each one's paint; `b`,
 * where in the shape a pixel is and how far from its middle the shape
 * reaches there, as in `sky`.
 */
const afterDark = shapes(
  {
    count: 4,
    instances: STARS.length + 3 + PATH_BARS + 2 * SPECKS,
    draw: 'strip',
    cover: DARK_COVER,
  },
  (vertex, index) => {
    const head = told.at(vec2(MOST_CREATURES, 0));
    const now = told.at(vec2(MOST_CREATURES, 3));
    const night = now.z;
    if (head.y < 0.5 || night <= 0.01) {
      return {hide: true};
    }
    const level = now.x;
    const tm = tmNow();
    const k = max(size.x / WIDTH, size.y / HEIGHT);
    const top = surfaceAt(level);
    // the shape's middle, how far its corners stand from it, its paint,
    // and what `b` carries: where a pixel is, so many times over, and how
    // far the shape reaches
    let middle = vec2(MOON_X, MOON_Y);
    let half = vec2(0);
    let paint = vec4(0);
    let shine = vec3(0);
    let isLight = false;
    let scale = 1;
    let reach = 0;
    let isBar = false;
    const moonPart = index - STARS.length;
    const bar = moonPart - 3;
    const glows = bar - PATH_BARS;
    if (moonPart < -0.5) {
      const star = STARS.at(index);
      middle = vec2(star.x * WIDTH, star.y * (HEIGHT * STAR_SKY));
      if (middle.y >= waveAt(middle.x, level) - STAR_CLEAR) {
        return {hide: true};
      }
      reach = STAR_SIZE + star.z * STAR_LARGER;
      half = vec2(reach + PAD);
      reach = reach + 0.5 / k;
      paint = paintOf(
        STAR_R,
        STAR_G,
        STAR_B,
        night *
          (STAR_FAINT +
            (1 - STAR_FAINT) *
              (0.5 + 0.5 * sin(tm * STAR_RATE + index * STAR_APART))),
      );
    } else if (moonPart < 0.5) {
      // the moon's glow: full within its inner ring, none at its rim
      half = vec2(MOON_SIZE * MOON_GLOW_TO);
      scale = 1 / (MOON_SIZE * (MOON_GLOW_TO - MOON_GLOW_FROM) * k);
      reach = MOON_SIZE * MOON_GLOW_TO * scale;
      paint = paintOf(
        MOON_GLOW_R,
        MOON_GLOW_G,
        MOON_GLOW_B,
        MOON_GLOW_ALPHA * night,
      );
    } else if (moonPart < 1.5) {
      half = vec2(MOON_SIZE + PAD);
      reach = MOON_SIZE + 0.5 / k;
      paint = paintOf(MOON_R, MOON_G, MOON_B, night);
    } else if (bar < -0.5) {
      middle = vec2(
        MOON_X + MOON_SIZE * DARK_RIGHT,
        MOON_Y - MOON_SIZE * DARK_UP,
      );
      half = vec2(MOON_SIZE * DARK_SIZE + PAD);
      reach = MOON_SIZE * DARK_SIZE + 0.5 / k;
      paint = paintOf(DARK_R, DARK_G, DARK_B, night);
    } else if (glows < -0.5) {
      const wide =
        (PATH_WIDE - bar * PATH_NARROWER) *
        (PATH_LEAST +
          (1 - PATH_LEAST) * sin(tm * PATH_RATE + bar * PATH_APART));
      middle = vec2(
        MOON_X + sin(tm * PATH_SWAY_RATE + bar) * PATH_SWAY,
        top + PATH_DOWN + bar * PATH_STEP + PATH_HALF,
      );
      half = vec2(wide / 2, PATH_HALF + PAD);
      reach = PATH_HALF + 0.5 / k;
      shine = vec3(paintOf(PATH_R, PATH_G, PATH_B, PATH_ALPHA * night).rgb);
      isLight = true;
      isBar = true;
    } else {
      // a speck's glimmer, then its spark
      const one = floor(glows / 2);
      const isSpark = glows - one * 2 > 0.5;
      const glimmer = night * (0.5 + 0.5 * sin(tm * GLIMMER_RATE + one));
      middle = speckAt(one, tm, top);
      reach = isSpark ? SPARK_SIZE : GLIMMER_SIZE;
      half = vec2(reach + PAD);
      reach = reach + 0.5 / k;
      shine = isSpark
        ? vec3(paintOf(SPARK_R, SPARK_G, SPARK_B, SPARK_ALPHA * glimmer).rgb)
        : vec3(
            paintOf(GLIMMER_R, GLIMMER_G, GLIMMER_B, GLIMMER_ALPHA * glimmer)
              .rgb,
          );
      isLight = true;
    }
    if (isLight) {
      // over the water as the night shows it there
      const lit = lightNow(middle);
      paint = shineOf(shine, vec3(behindAt(middle.y) * lit.w + lit.rgb));
    }
    const off = vec2(cornerOf(vertex) * half);
    return {
      at: placed(vec2(middle + off)),
      a: paint,
      b: vec4(isBar ? vec2(off.y, 0) : vec2(off * scale), reach, 0),
    };
  },
  (spot: Spot) =>
    vec4(
      spot.a *
        clamp(
          (spot.b.z - length(vec2(spot.b.xy))) *
            max(size.x / WIDTH, size.y / HEIGHT),
          0,
          1,
        ),
    ),
);

export default shader({
  fps: 30,
  passes: [
    told,
    kinds,
    light,
    glow,
    pool,
    sky,
    caustics,
    underlay,
    creatures,
    overlay,
    weeds,
    afterDark,
  ],
});
