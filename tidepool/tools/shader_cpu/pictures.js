/**
 * @fileoverview Writes test pictures of the pool from the real code, for
 * render.js to run a shader over: for each of four pools, the stage's
 * picture (as game.ts asks for it: the creatures left out, the den at its
 * foot) and the plain picture, lit and with everyone in it.
 *
 *   node tools/shader_cpu/pictures.js --out _emu/pictures --time 1234.5
 *       --hour 18.5 --tide 0.5 --ahead 0,1.5 --without moving
 *
 * writes <pool>_stage.svg, painted at --time (seconds, the painter's
 * clock) for the moment whose hour on the player's clock is --hour (0 to
 * 24: 12 unless given; full night from 19.25 to 4.5, dusk deepest at 18,
 * dawn at 5.5) and whose tide is --tide of its way through (0 at low
 * water, 0.5 at high, short of 1; 0 unless given; the shower falls from
 * 0.2 to 0.232 and its rainbow stands from 0.23 to 0.262, by daylight
 * only). --at 2026-12-11T18:30:00+08:00 with --zone 480 (minutes east of
 * UTC) gives a real moment in their place, whose tide is the sea's own
 * then. And for each number in --ahead, <pool>_plain_<ahead>.svg: the
 * plain picture that many seconds later on every clock, to set beside the
 * shader's frame at that time. --without leaves parts of
 * the painter's scenery out of the plain pictures (pool_painter.js's
 * `SCENERY`, with commas between), for a shader that does not draw them
 * yet; 'moving' is all of them but the light. --bloom 1 puts the pool in
 * bloom. --limit is how many characters a plain picture may take, the
 * backdrop's own 100000 unless given: the fullest reef's does not fit in
 * that and is painted thinner, so to see every creature the stage draws
 * beside the painter's, give it more. --cover 1 paints the stage's picture
 * as game.ts starts the stage on it, under a cover, and
 * writes <pool>_plain_cover.svg besides: the plain picture of the moment
 * the cover shows, to set beside it (render.js draws a picture at its
 * first instant, the cover on; its --uncovered draws it with the cover
 * gone). The pools: new (empty), owner (a
 * pool some way on), nest (the same with residents: one that swims and one
 * that walks, each ready to molt, one asleep and an egg, and a kind gone
 * hungry), tide and reef (the fullest of each), and eat and eatreef (a
 * pool some way on, of either shore, with food to spare and residents at
 * their meals). --pools new,reef writes only those. No save is read.
 *
 * The residents of eat and eatreef: --forms scutlet,pincerpage,bulwark
 * names them, --diets fish,shell,shell what each is set to eat, and --bites
 * 5,9,-1 how many seconds after the stage's picture's moment each first
 * bites (less than 0: it bit that long ago, and its next meal is one beat
 * on). The stage's picture tells its shader of those meals, which
 * render.js plays with --times; a plain picture --ahead shows the meal as
 * it is that many seconds on. --played 8.5 lets that many seconds pass for
 * the residents first, as the pool's own time passes: with --time moved on
 * as far, the pictures are those painted anew in the middle of the meals,
 * to set beside the ones still running.
 */

import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

import {poolPicture} from '../../src/adapter/claude/pool_picture.js';
import {PICTURE} from '../../src/adapter/claude/stage.js';
import {Session} from '../../src/application/session.js';
import {momentAt} from '../../src/domain/clock.js';
import * as R from '../../src/domain/residents.js';
import * as sim from '../../src/domain/sim.js';
import {SCENERY, SHOWN} from '../../src/presenter/pool_painter.js';

import {listOf, optionsOf} from './args.js';
import {OUT} from './render.js';

/** The backdrop's picture and the stage's, as game.ts asks for them. */
const PLAIN = {...PICTURE, isCalm: true, isStill: true, limit: 100000};
const STAGE = {...PLAIN, isStaging: true, limit: 120000};

/** The cover game.ts starts the stage under: how far on from the picture's
 * own moment it shows the pool (no way: the picture is painted for the
 * moment its cover comes off), and the most characters the picture may
 * take with it. */
const COVERED = {lead: 0, limit: 131072};

/** How many of each kind the pool some way on holds, from the first kind
 * its shore has to the last. */
const SOME = [14, 9, 7, 6, 5, 4, 4, 3, 2, 2, 1, 1];

/**
 * @param {string} hab 'tide' or 'reef'.
 * @return {!Object} The fullest pool of that shore, as test/session.test.js
 *     makes it.
 */
function fullest(hab) {
  const state = sim.newState(0);
  state.hab = hab;
  state.level = 30;
  for (const species of sim.speciesOf(state)) {
    state.counts[species.id] = SHOWN[species.id];
  }
  return state;
}

/**
 * @return {!Object} A pool some way on.
 */
function some() {
  const state = sim.newState(0);
  state.level = 12;
  sim.speciesOf(state).forEach((species, i) => {
    state.counts[species.id] = SOME[i] ?? 1;
  });
  return state;
}

/** The residents of the pools `eat` and `eatreef`, as the command line
 * names them: their forms, what each eats, and when each first bites. */
const EATING = {
  forms: ['finling', 'bulwark', 'scutlet'],
  diets: ['fish', 'shell', 'shell'],
  bites: [5, 9, 13],
  played: 0,
};

/** How many of each kind a resident eats the pools `eat` and `eatreef`
 * hold: more than the residents leave be. */
const PLENTY = R.SPARE + 10;

/** The residents' clock in those pools. */
const EATING_CLOCK = 1000;

/**
 * @param {string} hab 'tide' or 'reef'.
 * @return {!Object} A pool some way on, of that shore, with food to spare
 *     and the residents `EATING` names, each with its meal to come or
 *     just past.
 */
function eating(hab) {
  const state = sim.newState(0);
  state.hab = hab;
  state.level = 12;
  sim.speciesOf(state).forEach((species, i) => {
    const isFood = Object.values(R.FOOD).some(ids => ids.includes(species.id));
    state.counts[species.id] = isFood ? PLENTY : (SOME[i] ?? 1);
  });
  state.res = R.restoreResidents({
    t: EATING_CLOCK,
    list: EATING.forms.map((form, i) => {
      const made = {
        uid: 'r' + i,
        form,
        growth: 0,
        diet: EATING.diets[i] ?? 'shell',
        portion: 'full',
        mealIn: 0,
        ate: null,
      };
      const bite = EATING.bites[i] ?? 5 + 4 * i;
      if (bite >= 0) {
        made.mealIn = bite;
      } else {
        // (that bite was its first meal in this form, and is counted)
        made.mealIn = R.mealSeconds(made) + bite;
        made.ate = {id: R.mealFor(state, made), at: EATING_CLOCK + bite};
        made.gauge = {[made.portion]: 1};
      }
      return made;
    }),
  });
  if (EATING.played > 0) {
    R.tickResidents(state, EATING.played);
  }
  return state;
}

/**
 * @param {number} uid
 * @param {function(!Object): boolean} isOne Which form.
 * @param {boolean} isReady Whether it has grown enough to molt.
 * @return {!Object} A resident of the first such form.
 */
function resident(uid, isOne, isReady) {
  const form = R.FORMS.find(isOne);
  const made = {uid, form: form.id, growth: 0, diet: 'algae'};
  if (isReady) {
    made.growth = R.need(made);
  }
  return made;
}

/** Each pool by name: a function that makes its state anew. */
const POOLS = {
  new: () => sim.newState(0),
  owner: some,
  nest: () => {
    const state = some();
    const grown = form => form.stage > 0 && form.stage < 4;
    state.res = {
      list: [
        resident(1, form => grown(form) && form.swim, true),
        resident(2, form => grown(form) && !form.swim, true),
        resident(3, form => form.stage === 0, false),
        resident(4, form => grown(form) && form.swim, false),
      ],
    };
    // the last has nothing it eats here, and sleeps
    state.res.list[3].diet = 'none';
    // too many gobies for what they eat: they say so
    state.counts.goby = 14;
    state.counts.algae = 2;
    return state;
  },
  tide: () => fullest('tide'),
  reef: () => fullest('reef'),
  eat: () => eating('tide'),
  eatreef: () => eating('reef'),
};

/**
 * @param {string} pool One of `POOLS`.
 * @param {!Object} options As `poolPicture` takes them, without the time.
 * @param {number} time The painter's clock, in seconds.
 * @param {{wall: number, zone: number}} moment The pool's moment, in
 *     milliseconds, and how far east of UTC the player's clock stands, in
 *     minutes: the stage's dots say it, and the painter lights a plain
 *     picture and raises its water by it.
 * @param {boolean} isBlooming Whether the pool is in bloom.
 * @return {string} The picture, as an Svg document.
 */
function pictureOf(pool, options, time, moment, isBlooming) {
  const state = POOLS[pool]();
  state.wall = moment.wall;
  state.zone = moment.zone;
  state.bloom = isBlooming ? 1 : 0;
  return poolPicture(new Session(state, () => 0.5), {...options, time});
}

/**
 * @param {!Object<string, string>} given The command line's options.
 * @return {{wall: number, zone: number}} The moment they name: --at and
 *     --zone, or else --hour and --tide.
 */
function momentOf(given) {
  if (given.at !== '') {
    const wall = Date.parse(given.at);
    if (!Number.isFinite(wall)) {
      throw new Error(`--at ${given.at}: not a moment`);
    }
    return {wall, zone: Number(given.zone)};
  }
  return momentAt({hour: Number(given.hour), phi: Number(given.tide)});
}

/**
 * @param {string} given What --without was given.
 * @return {!Array<string>} The parts of the scenery it names.
 */
function withoutOf(given) {
  if (given === 'moving') {
    return SCENERY.filter(part => part !== 'light');
  }
  const parts = given.split(',').filter(part => part !== '');
  for (const part of parts) {
    if (!SCENERY.includes(part)) {
      throw new Error(`--without ${part}: not one of ${SCENERY}`);
    }
  }
  return parts;
}

/** Reads the command line and writes the pictures. */
function main() {
  const given = optionsOf(process.argv.slice(2), {
    out: join(OUT, 'pictures'),
    time: '1234.5',
    hour: '12',
    tide: '0',
    at: '',
    zone: '0',
    ahead: '0',
    without: '',
    bloom: '0',
    cover: '0',
    limit: String(PLAIN.limit),
    pools: Object.keys(POOLS).join(','),
    forms: EATING.forms.join(','),
    diets: EATING.diets.join(','),
    bites: EATING.bites.join(','),
    played: '0',
  });
  const named = list => list.split(',').filter(part => part !== '');
  EATING.forms = named(given.forms);
  EATING.diets = named(given.diets);
  EATING.bites = listOf(given.bites).map(Number);
  EATING.played = Number(given.played);
  for (const form of EATING.forms) {
    if (!R.FORM_BY_ID[form]) {
      throw new Error(
        `--forms ${form}: not one of ${Object.keys(R.FORM_BY_ID)}`,
      );
    }
  }
  const out = resolve(given.out);
  const time = Number(given.time);
  const moment = momentOf(given);
  const later = seconds => ({...moment, wall: moment.wall + seconds * 1000});
  const isBlooming = given.bloom === '1' || given.bloom === 'true';
  const isCovered = given.cover === '1' || given.cover === 'true';
  const stage = isCovered ? {...STAGE, covered: COVERED} : STAGE;
  const plain = {
    ...PLAIN,
    limit: Number(given.limit),
    without: withoutOf(given.without),
  };
  mkdirSync(out, {recursive: true});
  for (const pool of given.pools.split(',')) {
    if (!(pool in POOLS)) {
      throw new Error(`--pools ${pool}: not one of ${Object.keys(POOLS)}`);
    }
    const files = [
      [`${pool}_stage.svg`, pictureOf(pool, stage, time, moment, isBlooming)],
    ];
    if (isCovered) {
      const lead = COVERED.lead;
      files.push([
        `${pool}_plain_cover.svg`,
        pictureOf(
          pool,
          {...plain, ahead: lead},
          time + lead,
          later(lead),
          isBlooming,
        ),
      ]);
    }
    for (const ahead of listOf(given.ahead)) {
      const on = Number(ahead);
      files.push([
        `${pool}_plain_${ahead}.svg`,
        pictureOf(
          pool,
          {...plain, ahead: on},
          time + on,
          later(on),
          isBlooming,
        ),
      ]);
    }
    for (const [name, svg] of files) {
      writeFileSync(join(out, name), svg);
      console.log(`${join(out, name)}  ${svg.length} characters`);
    }
  }
}

main();
