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

const {bloom} = values({bloom: [0, 1]});

const WIDTH = 800;
const HEIGHT = 500;
const CANVAS_LEFT = -400;
const CANVAS_WIDTH = 1600;

const DEN_TOP = 416;
const GAP = 2;
const DOT = 3;
const ROWS = 26;
const DOTS_X = 166;

const FRONT_X = 104;
const FRONT_BLACK_Y = 418;
const FRONT_WHITE_Y = 457.5;
const FRONT_SCALE = 0.075;

const KNOWN_R = 37;
const KNOWN_G = 200;
const KNOWN_B = 113;

const COVERED_R = 118;
const COVERED_G = 106;
const COVERED_B = 92;
const COVERED_NEAR = 12;

const HEADER_DOTS = 19;
const KIND_DOTS = 5;
const CREATURE_DOTS = 7;

const MEALS_FROM = 10;
const EATERS = 3;
const MEAL_DOTS = 3;
const NOBODY = 255;
const MEAL_FINE = 16;
const MEAL_BEFORE = 4;

const MEAL_LEAD = 1.8;
const MEAL_HOLD = 0.6;
const MEAL_BACK = 1.4;
const MEAL_TURN = 0.15;

const HOP = 0.45;
const BOBS = 0.5;
const REGROW_AT = 2.2;
const REGROW = 0.8;
const CHOMP = 0.16;
const CHOMPS = 2;
const MOUTH = 20;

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

const MOST_CREATURES = 240;
const MOST_KINDS = 64;

const FINE = 16;
const SCALE_FINE = 1e6;

const TURNED = 8388608;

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

const TURNS = 1;
const FLIPPED = 2;
const LEANS = 4;
const HOPS = 8;
const STRETCHES = 16;
const FLOATS = 32;

const STRETCH = 0.05;

const NARROWEST = 0.18;

const WAVE_ACROSS_0 = 0.03;
const WAVE_ACROSS_1 = 0.011;
const WAVE_HEIGHT_0 = 3;
const WAVE_HEIGHT_1 = 2;
const WAVE_RATE_0 = 1.5;
const WAVE_RATE_1 = -0.8;

const TURN = 6.283185307179586;

const WHOLE = 16777215;
const HALF_WHOLE = 4095;
const TWO_THIRDS_WHOLE = 65535;
const THIRD_WHOLE = 255;

const DAY = 86400;
const TIDE_S = 44700;
const REEF_LEVEL = 0.5;

const TM_SPAN = 4096;

const WAKE_S = 4.5;

const NIGHT_FROM = 0.4895833333333333;
const NIGHT_FULL = 0.5520833333333334;
const NIGHT_UNTIL = 0.9375;
const DUSK_AT = 0.5;
const DUSK_REACH = 0.052083333333333336;
const DAWN_AT = 0.9791666666666666;
const DAWN_REACH = 0.041666666666666664;

const SUN_BACK = 0.96875;

const SURFACE_LOW = 0.3;
const SURFACE_TIDE = 0.12;

const BAND_TOP = 84;
const BAND_FOOT = 156;
const BAND_FOOT_REEF = 130;
const BAND_PAST = 2.5;

const WATER_TOP = 75;
const WATER_MID = 266.25;
const WATER_TOP_R = 88;
const WATER_TOP_G = 203;
const WATER_TOP_B = 212;
const WATER_MID_R = 36;
const WATER_MID_G = 153;
const WATER_MID_B = 182;

const TINT_UNTIL = 375;
const TINT_TOP_R = 90;
const TINT_TOP_G = 255;
const TINT_TOP_B = 225;
const TINT_TOP = 0.28;
const TINT_FOOT_R = 70;
const TINT_FOOT_G = 225;
const TINT_FOOT_B = 215;
const TINT_FOOT = 0.16;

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

const WALL_REACH = 40;

const WALL_WIDEST = 86;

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

const SPECKS = 30;
const BLOOM_LIGHTS = 22;
const SCHOOL = 11;
const SPARKLES = 12;
const BUBBLES = 10;
const SCHOOL_ROW = 30;
const BUBBLE_ROW = 42;

const PAD = 1;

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

const GLOW_COLUMNS = 128;
const GLOW_ROWS = 32;
const GLOW_FROM = -140;
const GLOW_STEP = 8.5;
const GLOW_FAR = 64;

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

const WASH_TOP_R = 255;
const WASH_TOP_G = 220;
const WASH_TOP_B = 120;
const WASH_TOP = 0.1;
const WASH_FOOT_R = 255;
const WASH_FOOT_G = 170;
const WASH_FOOT_B = 190;
const WASH_FOOT = 0.05;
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

const SPARKLE_FROM = 0.05;
const SPARKLE_RATE = 3;
const SPARKLE_APART = 2.1;
const SPARKLE_SIZE = 3;
const SPARKLE_DOWN = 1;
const SPARKLE_R = 255;
const SPARKLE_G = 250;
const SPARKLE_B = 200;
const SPARKLE_ALPHA = 0.95;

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

const SKY_SPAN = 2.2;
const SKY_LEAD = 0.6;
const CLOUDS = 5;
const CLOUD_ROWS = 3;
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

const GULLS = 5;
const GULL_ROWS = 3;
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

const LIGHT_COLUMNS = 41;
const LIGHT_ROWS = 51;
const LIGHT_STEP_X = 20;
const LIGHT_STEP_Y = 10;

const CLEAR_BELOW = 0.03;
const SOLID_FROM = 0.12;

const FRONT_INSET = 1;
const FRONT_SOFT = 0.25;
const FRONT_HARD = 0.75;

const SIGNAL_IN = 24;
const SIGNAL_SIZE = 9;

const FIRST_WRONG = 1;
const COUNTS_WRONG = 2;
const LAST_WRONG = 3;
const CROPPED = 4;
const COVERED = 5;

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

const MATCH_ROW_ABOVE_DEN = 1.5;
const MATCH_FADE = 4;

const SAND_TOP = 400;
const SAND_TOP_R = 245;
const SAND_TOP_G = 227;
const SAND_TOP_B = 176;
const SAND_FOOT_R = 199;
const SAND_FOOT_G = 168;
const SAND_FOOT_B = 108;

const EDGE_BLUR = 2;

const EDGE_FROM = 0.5;
const EDGE_TO = 0.8;

const DEEP_R = 8;
const DEEP_G = 40;
const DEEP_B = 60;
const DEEP_FROM = 360;
const DEEP_MOST = 0.28;

const REEF_FROM = 410;
const REEF_TOP = 0.3;
const REEF_FOOT = 0.16;
const REEF_FOOT_G = 240;
const REEF_FOOT_B = 225;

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

const COVER = 0.5;

const CAUSTIC_COVER = 0.09;
const UNDER_COVER = 0.065;
const OVER_COVER = 0.089;
const SKY_COVER = 0.34;
const WEED_COVER = 0.054;
const DARK_COVER = 0.093;

const pixelsPerUnit = (): number => max(size.x / CANVAS_WIDTH, size.y / HEIGHT);

const uvOf = (s: vec2): vec2 => {
  const k = pixelsPerUnit();
  return vec2(
    ((size.x - CANVAS_WIDTH * k) * 0.5 + (s.x - CANVAS_LEFT) * k) / size.x,
    ((HEIGHT - s.y) * k) / size.y,
  );
};

const pictureOf = (uv: vec2): vec2 => {
  const k = pixelsPerUnit();
  const point = vec2(uv * size);
  return vec2(
    (point.x - (size.x - CANVAS_WIDTH * k) * 0.5) / k + CANVAS_LEFT,
    HEIGHT - point.y / k,
  );
};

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

const wholeAt = (index: number): number => {
  const c = dotColor(index);
  return (
    floor(c.r * 255 + 0.5) * 65536 +
    floor(c.g * 255 + 0.5) * 256 +
    floor(c.b * 255 + 0.5)
  );
};

const isKnown = (index: number): number => {
  const c = dotColor(index);
  return abs(c.r * 255 - KNOWN_R) +
    abs(c.g * 255 - KNOWN_G) +
    abs(c.b * 255 - KNOWN_B) <
    3
    ? 1
    : 0;
};

const isCovered = (): number => {
  const c = dotColor(0);
  return abs(c.r * 255 - COVERED_R) +
    abs(c.g * 255 - COVERED_G) +
    abs(c.b * 255 - COVERED_B) <
    COVERED_NEAR
    ? 1
    : 0;
};

const highOf = (whole: number): number => floor(whole / (HALF_WHOLE + 1));

const lowOf = (whole: number): number =>
  whole - highOf(whole) * (HALF_WHOLE + 1);

const valueOf = (
  whole: number,
  low: number,
  high: number,
  most: number,
): number => low + ((high - low) * whole) / most;

const has = (flags: number, bit: number): boolean =>
  mod(floor(flags / bit), 2) > 0.5;

const kindCount = (): number => wholeAt(2);

const ramp = (a: number, b: number, x: number): number =>
  clamp((x - a) / (b - a), 0, 1);

const sunAcross = (dayP: number): number =>
  min(1, dayP / SUN_UNTIL) - ramp(NIGHT_UNTIL, SUN_BACK, dayP);

const rainOf = (phi: number): number =>
  min(ramp(RAIN_FROM, RAIN_FULL, phi), 1 - ramp(RAIN_EASING, RAIN_UNTIL, phi));

const bowOf = (phi: number): number =>
  min(ramp(BOW_COMES, BOW_FULL, phi), 1 - ramp(BOW_GOES, BOW_GONE, phi));

const lagAt = (wokenFor: number): number => {
  const asleep = 1 - min(wokenFor / WAKE_S, 1);
  return wokenFor * asleep * asleep;
};

const throughOf = (onBlack: vec4, onWhite: vec4): number => {
  const shown = vec3(onWhite.rgb - onBlack.rgb);
  return clamp((shown.r + shown.g + shown.b) / 3, 0, 1);
};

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

const cornerOf = (vertex: number): vec2 =>
  vec2(vertex === 0 || vertex === 2 ? -1 : 1, vertex < 2 ? -1 : 1);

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

const told: Buffer = buffer(
  {size: [MOST_CREATURES + 1, 5], float: 32, filter: 'nearest'},
  p => {
    const column = p.cell.x;
    const row = p.cell.y;
    const painted = valueOf(wholeAt(6), 0, DAY, WHOLE);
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
    const seaT = valueOf(wholeAt(9), 0, TIDE_S, WHOLE) + time;
    const phi = mod(seaT, TIDE_S) / TIDE_S;
    const tide = 0.5 - 0.5 * cos(TURN * phi);
    const isReef = lowOf(wholeAt(8)) > 0.5;
    const level = isReef ? REEF_LEVEL : tide;
    const rain = rainOf(phi) * (1 - night);
    const bow = bowOf(phi) * (1 - night);
    const top = HEIGHT * (SURFACE_LOW - SURFACE_TIDE * level);
    const wokenBefore = valueOf(highOf(wholeAt(8)), 0, WAKE_S, HALF_WHOLE);
    const moved = time - lagAt(wokenBefore + time);
    const tm = valueOf(wholeAt(7), 0, TM_SPAN, WHOLE) + moved;
    if (column > MOST_CREATURES - 0.5) {
      if (row < 0.5) {
        const creatures = wholeAt(1);
        const kinds = kindCount();
        const last =
          HEADER_DOTS + kinds * KIND_DOTS + creatures * CREATURE_DOTS;
        const isShown =
          wholeAt(3) / FINE >= pictureOf(vec2(0, 0)).x &&
          wholeAt(4) / FINE <= pictureOf(vec2(1, 0)).x;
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
          isReef ? 1 : 0,
        );
      }
      if (row < 2.5) {
        return vec4(moved, tm, rain, bow);
      }
      if (row < 3.5) {
        return vec4(level, dusk, night, dayP);
      }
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
      const fish = floor(column / 4);
      const corner = fishAt(fish, column - fish * 4, tm, top);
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

const movedNow = (): number => told.at(vec2(MOST_CREATURES, 2)).x;

const tmNow = (): number => told.at(vec2(MOST_CREATURES, 2)).y;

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

const reachAt = (t: number): number => {
  if (t < 0) {
    const share = clamp(1 + t / MEAL_LEAD, 0, 1);
    return share * share * (2 * share - 1);
  }
  return 1 - smoothstep(MEAL_HOLD, MEAL_HOLD + MEAL_BACK, t);
};

const surfaceAt = (level: number): number =>
  mix(HEIGHT * SURFACE_LOW, HEIGHT * (SURFACE_LOW - SURFACE_TIDE), level);

const scatterOf = (seed: number): number => {
  const mixed = int(int(seed) * 1103515245 + 12345);
  const stirred = int(int(mixed ^ (mixed >>> 15)) * 739982445);
  return unsigned(int(int(stirred ^ (stirred >>> 13)) & 65535)) / 65536;
};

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

const ownAt = (at: vec2): vec4 => {
  const offset = told.at(vec2(MOST_CREATURES, 0)).w;
  const onBlack = scene.sample(uvOf(at));
  const onWhite = scene.sample(uvOf(vec2(at.x + offset, at.y)));
  return vec4(onBlack.rgb, 1 - throughOf(onBlack, onWhite));
};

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

const shineOf = (shine: vec3, behind: vec3): vec4 =>
  vec4(vec3(shine + behind * (shine.g - shine)), shine.g);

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

const goldAbout = (y: number, top: number): vec4 =>
  vec4(
    mix(
      vec4(GOLD_TOP_R, GOLD_TOP_G, GOLD_TOP_B, GOLD_TOP_G),
      vec4(GOLD_FOOT_R, GOLD_FOOT_G, GOLD_FOOT_B, GOLD_FOOT_G),
      clamp((y - top) / (HEIGHT - top), 0, 1),
    ) * bloom,
  );

const lightOf = (s: vec2): vec4 => {
  const now = told.at(vec2(MOST_CREATURES, 3));
  const lit = lightAt(s, now.y, now.z);
  const gold = goldAt(s.y, surfaceAt(now.x));
  return vec4(vec3(lit.rgb + gold.rgb * lit.w), lit.w * (1 - gold.a));
};

const light: Buffer = buffer(
  {size: [LIGHT_COLUMNS, LIGHT_ROWS], float: 16, filter: 'linear'},
  p =>
    lightOf(
      vec2(
        (p.uv.x * LIGHT_COLUMNS - 0.5) * LIGHT_STEP_X,
        HEIGHT - (p.uv.y * LIGHT_ROWS - 0.5) * LIGHT_STEP_Y,
      ),
    ),
);

const lightNow = (s: vec2): vec4 => {
  if (s.x < 0 || s.x > WIDTH) {
    return lightOf(s);
  }
  return light.sample(
    vec2(
      (s.x / LIGHT_STEP_X + 0.5) / LIGHT_COLUMNS,
      ((HEIGHT - s.y) / LIGHT_STEP_Y + 0.5) / LIGHT_ROWS,
    ),
  );
};

const coverOf = (d: number): number => {
  const k = pixelsPerUnit();
  return clamp(0.5 - d * k, 0, 1);
};

const outOfWalls = (s: vec2): number => {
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

const shownAt = (s: vec2): number => outOfWalls(s) - WALL_EDGE_HALF;

const ovalOut = (off: vec2, radiiLargerFirst: vec2): number => {
  const round = length(vec2(off / radiiLargerFirst));
  const growth = clamp(
    length(vec2(off / (radiiLargerFirst * radiiLargerFirst))) /
      max(round, 0.0001),
    1 / radiiLargerFirst.x,
    1 / radiiLargerFirst.y,
  );
  return (round - 1) / growth;
};

const placed = (point: vec2): vec4 => {
  const uv = uvOf(point);
  return vec4(uv.x * 2 - 1, uv.y * 2 - 1, 0, 1);
};

const litOf = (paint: vec4, lit: vec4): vec4 =>
  vec4(vec3(paint.rgb * lit.w + lit.rgb * paint.a), paint.a);

const paintOf = (r: number, g: number, b: number, alpha: number): vec4 =>
  vec4(vec3(r, g, b) * (alpha / 255), alpha);

const plainLight = (s: vec2): vec4 => {
  const lit = lightNow(s);
  const gold = goldAt(s.y, told.at(vec2(MOST_CREATURES, 4)).w);
  const keep = lit.w / (1 - gold.a);
  return vec4(vec3(lit.rgb - gold.rgb * keep), keep);
};

const goldenLight = (s: vec2): vec4 =>
  vec4(
    mix(
      plainLight(s),
      lightNow(s),
      coverOf(told.at(vec2(MOST_CREATURES, 4)).w - s.y),
    ),
  );

const lineDistance = (s: vec2, from: vec2, to: vec2): number => {
  const along = vec2(to - from);
  const share = clamp(
    dot(vec2(s - from), along) / max(dot(along, along), 0.0001),
    0,
    1,
  );
  return length(vec2(s - from - along * share));
};

const markedAt = (s: vec2, bare: vec3): vec3 => {
  let color = vec3(bare);
  const ripple = sunk(vec3(vec3(RIPPLE_R, RIPPLE_G, RIPPLE_B) / 255), s.y);
  for (const i of range(RIPPLES.length)) {
    const r = RIPPLES.at(i);
    const isNear =
      s.x > r.x - RIPPLE_HALF - 1 &&
      s.x < r.x + r.z + RIPPLE_HALF + 1 &&
      s.y > r.y - RIPPLE_BOW / 4 - RIPPLE_HALF - 1 &&
      s.y < r.y + RIPPLE_HALF + 1;
    if (isNear) {
      const share = clamp((s.x - r.x) / r.z, 0, 1);
      const bow = RIPPLE_BOW * share * (1 - share);
      const off = vec2(s - vec2(r.x + r.z * share, r.y - bow));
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

const overDen = (s: vec2): vec3 => {
  const over = vec2(s.x, DEN_TOP - MATCH_ROW_ABOVE_DEN);
  const near = clamp(1 - (s.y - DEN_TOP) / MATCH_FADE, 0, 1);
  const off =
    near > 0
      ? vec3(scene.sample(uvOf(over)).rgb - markedAt(over, bareSandAt(over.y)))
      : vec3(0);
  return vec3(markedAt(s, bareSandAt(s.y)) + off * near);
};

const waveAt = (x: number, level: number): number => {
  const tm = tmNow();
  return (
    surfaceAt(level) +
    sin(x * WAVE_ACROSS_0 + tm * WAVE_RATE_0) * WAVE_HEIGHT_0 +
    sin(x * WAVE_ACROSS_1 + tm * WAVE_RATE_1) * WAVE_HEIGHT_1
  );
};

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
    const k = pixelsPerUnit();
    return vec4(
      vec2(0.5 - out * k),
      (SHAFT_ALPHA + SHAFT_TIDE * now.x) *
        (1 - SHAFT_NIGHT * now.z) *
        clamp((SAND_TOP - y) / (SAND_TOP - top), 0, 1),
      0,
    );
  },
);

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
    return scene.sample(p.uv);
  }
  const edges = told.at(vec2(MOST_CREATURES, 1));
  const now = told.at(vec2(MOST_CREATURES, 3));
  const isReef = edges.w > 0.5;
  const shaft = told.at(vec2(MOST_CREATURES, 4));
  let color = vec3(0);
  let under = s.y > BAND_TOP ? 1 : 0;
  let gilded = under;
  const shown =
    s.x < WALL_WIDEST || s.x > WIDTH - WALL_WIDEST ? coverOf(-shownAt(s)) : 1;
  if (s.x > edges.x && s.x < edges.y && s.y > DEN_TOP) {
    color = overDen(s);
  } else {
    color = vec3(scene.sample(p.uv).rgb);
    const foot = (isReef ? BAND_FOOT_REEF : BAND_FOOT) + BAND_PAST;
    if (s.y < foot) {
      color = vec3(
        mix(
          color,
          vec3(VEIL_R, VEIL_G, VEIL_B) / 255,
          edges.z * (s.y < WALL_TOP - WALL_EDGE_HALF ? 1 : shown),
        ),
      );
      if (s.y > BAND_TOP) {
        under = coverOf(waveAt(s.x, now.x) - s.y);
        color = vec3(mix(color, waterAt(s, isReef), under));
        gilded = under * coverOf(shaft.w - s.y);
      }
    }
  }
  under = under * shown;
  gilded = gilded * shown;
  if (under > 0 && s.y > shaft.x && s.y < SAND_TOP) {
    const down = (s.y - shaft.x) * shaft.y;
    const shafts = glow.sample(
      vec2(
        (s.x - shaft.z * down - GLOW_FROM) / (GLOW_STEP * GLOW_COLUMNS) +
          0.5 / GLOW_COLUMNS,
        (down * (GLOW_ROWS - 1) + 0.5) / GLOW_ROWS,
      ),
    );
    color = vec3(
      color +
        (vec3(SHAFT_R, SHAFT_G, SHAFT_B) / 255) *
          (1 - color) *
          ((clamp(shafts.x, 0, 1) + clamp(shafts.y, 0, 1)) *
            (shafts.z * under)),
    );
  }
  if (gilded < 1) {
    const gold = goldAbout(s.y, shaft.w);
    color = vec3(mix((color - gold.rgb) / (1 - gold.a), color, gilded));
  }
  const lit = lightNow(s);
  return vec4(vec3(color * lit.w + lit.rgb), 1);
});

const curveAt = (from: vec2, bend: vec2, to: vec2, t: number): vec2 =>
  vec2(from * ((1 - t) * (1 - t)) + bend * (2 * t * (1 - t)) + to * (t * t));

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
    const k = pixelsPerUnit();
    const top = surfaceAt(level);
    const passing = told.at(vec2(MOST_CREATURES, 2));
    const rain = passing.z;
    const corner = cornerOf(vertex);
    const isLater = vertex > 1.5;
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
      const cloudRow = mod(cloud, CLOUD_ROWS);
      const q = CLOUD_SIZE + cloudRow * CLOUD_LARGER;
      const off = vec2(corner * (vec2(q * PUFF_WIDE, q * PUFF_HIGH) + PAD));
      point = vec2(
        (way - SKY_LEAD) * WIDTH + puff * q * PUFF_APART + off.x,
        HEIGHT * (CLOUD_DOWN + cloudRow * CLOUD_LOWER) +
          abs(puff) * q * PUFF_DOWN +
          off.y,
      );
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
      const gull = floor(wings / (2 * GULL_PARTS));
      const part = wings - gull * 2 * GULL_PARTS;
      const isRight = part > GULL_PARTS - 0.5;
      const t =
        (part - (isRight ? GULL_PARTS : 0) + (isLater ? 1 : 0)) / GULL_PARTS;
      const way = mod(
        tm * (GULL_PACE + gull * GULL_FASTER) + gull * GULL_APART,
        SKY_SPAN,
      );
      const gullRow = mod(gull, GULL_ROWS);
      const g = GULL_SIZE + gullRow * GULL_LARGER;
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
          HEIGHT * (GULL_DOWN + gullRow * GULL_LOWER) +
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
    const k = pixelsPerUnit();
    const shown =
      spot.uv.y * size.y > (HEIGHT - WALL_TOP + WALL_EDGE_HALF) * k
        ? 1
        : clamp(0.5 + spot.b.w * k, 0, 1);
    return vec4(
      spot.a * (clamp((spot.b.z - length(vec2(spot.b.xy))) * k, 0, 1) * shown),
    );
  },
);

const widthOf = (going: number): number => {
  const turning = clamp(going * 5, -1, 1);
  if (abs(turning) < NARROWEST) {
    return turning < 0 ? -NARROWEST : NARROWEST;
  }
  return turning;
};

const swellAt = (x: number, first: number, second: number, t: number): number =>
  sin(x * WAVE_ACROSS_0 + first + WAVE_RATE_0 * t) * WAVE_HEIGHT_0 +
  sin(x * WAVE_ACROSS_1 + second + WAVE_RATE_1 * t) * WAVE_HEIGHT_1;

const causticAt = (x: number, line: number, tm: number): number =>
  SAND_TOP +
  CAUSTIC_DOWN +
  (line * (HEIGHT - SAND_TOP)) / CAUSTICS +
  sin(x * CAUSTIC_ACROSS_0 + tm * CAUSTIC_RATE_0 + line * CAUSTIC_APART_0) *
    CAUSTIC_HEIGHT_0 +
  sin(x * CAUSTIC_ACROSS_1 + tm * CAUSTIC_RATE_1 + line * CAUSTIC_APART_1) *
    CAUSTIC_HEIGHT_1;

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
    const moved = movedNow();
    const aNow = one.y + one.z * moved;
    const bNow = two.y + two.z * moved;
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
      y = y + swellAt(x, two.y, two.x, moved) - swellAt(at.x, two.y, two.x, 0);
    } else {
      y = y + two.x * (sin(bNow) - sin(two.y));
      if (has(flags, STRETCHES)) {
        long = 1 - cos(bNow) * STRETCH;
      }
    }
    let fed = 1;
    for (let i = 0; i < EATERS; i++) {
      const meal = kinds.at(vec2(i, 2));
      if (meal.x > -0.5 && meal.z > -MEAL_LEAD && meal.z < REGROW_AT + REGROW) {
        if (abs(meal.x - index) < 0.5) {
          const then = time - meal.z;
          const toward =
            footOf(meal.y, then).x < footOf(index, then).x ? -1 : 1;
          const prey = footOf(meal.y, moved);
          const reached = reachAt(meal.z);
          if (meal.z < MEAL_HOLD + MEAL_BACK) {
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
    const corner = vec2(
      vertex === 0 || vertex === 2 ? cell.z : cell.w,
      vertex < 2 ? reach.x : reach.y,
    );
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
    const k = pixelsPerUnit();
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
    const wide = full / max(length(onScreen), 0.001);
    const sharp = full * clamp((own.a / full - 0.5) * max(wide, 1) + 0.5, 0, 1);
    const shown = mix(own.a, sharp, smoothstep(EDGE_FROM, EDGE_TO, step));
    own = vec4(vec3(own.rgb / max(own.a, 0.001)) * shown, shown);
    const kept = clamp(
      (own.a - CLEAR_BELOW) / (SOLID_FROM - CLEAR_BELOW),
      0,
      1,
    );
    const lit = vec4(vec3(own.rgb * spot.b.w + spot.b.rgb * own.a), own.a);
    const s = pictureOf(spot.uv);
    const level = told.at(vec2(MOST_CREATURES, 3)).x;
    const under = max(spot.a.z, coverOf(waveAt(s.x, level) - s.y));
    return vec4(lit * (kept * under * (1 - frontAt(s))));
  },
);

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
        footOf(meal.y, movedNow()) +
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
    const k = pixelsPerUnit();
    return vec4(
      spot.a *
        max(
          0,
          clamp(spot.b.x * k + 0.5, 0, 1) + clamp(spot.b.y * k + 0.5, 0, 1) - 1,
        ),
    );
  },
);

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
    const k = pixelsPerUnit();
    const top = surfaceAt(level);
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
        clamp((spot.b.z - length(vec2(spot.b.xy))) * pixelsPerUnit(), 0, 1),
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
