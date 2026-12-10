/**
 * @fileoverview Writes test pictures of the pool from the real code, for
 * render.js to run a shader over: for each of four pools, the stage's
 * picture (as game.ts asks for it: the creatures left out, the den at its
 * foot) and the plain picture, lit and with everyone in it.
 *
 *   node tools/shader_cpu/pictures.js --out _emu/pictures --time 1234.5
 *       --tideT 0 --ahead 0,1.5 --without moving
 *
 * writes <pool>_stage.svg, painted at --time (seconds, the painter's
 * clock) with the pool's tide clock at --tideT (0 to 360 is one day: day
 * until about 195, dusk about 200, night from 240, dawn about 345; a tide
 * pool's tide is high in the last third of every 90), and for each number
 * in --ahead, <pool>_plain_<ahead>.svg: the plain picture that much later
 * on both clocks, to set beside the shader's frame at that time, its water
 * as high as the stage has it then (the stage eases the tide from one
 * height to the other; the painter steps it). --without leaves parts of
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
 * hungry), tide and reef (the fullest of each). --pools new,reef writes
 * only those. No save is read.
 */

import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

import {poolPicture} from '../../src/adapter/claude/pool_picture.js';
import {PICTURE, tideLevelAt} from '../../src/adapter/claude/stage.js';
import {Session} from '../../src/application/session.js';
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
};

/**
 * @param {string} pool One of `POOLS`.
 * @param {!Object} options As `poolPicture` takes them, without the time.
 * @param {number} time The painter's clock, in seconds.
 * @param {number} tideT The pool's tide clock.
 * @param {boolean} isBlooming Whether the pool is in bloom.
 * @return {string} The picture, as an Svg document.
 */
function pictureOf(pool, options, time, tideT, isBlooming) {
  const state = POOLS[pool]();
  state.tideT = tideT;
  state.bloom = isBlooming ? 1 : 0;
  // a picture to set beside the stage's has its water where the stage does
  const tideLevel = options.isStaging
    ? undefined
    : tideLevelAt(tideT, sim.habOf(state) === 'reef');
  return poolPicture(new Session(state, () => 0.5), {
    ...options,
    time,
    tideLevel,
  });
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
    tideT: '0',
    ahead: '0',
    without: '',
    bloom: '0',
    cover: '0',
    limit: String(PLAIN.limit),
    pools: Object.keys(POOLS).join(','),
  });
  const out = resolve(given.out);
  const time = Number(given.time);
  const tideT = Number(given.tideT);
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
      [`${pool}_stage.svg`, pictureOf(pool, stage, time, tideT, isBlooming)],
    ];
    if (isCovered) {
      const lead = COVERED.lead;
      files.push([
        `${pool}_plain_cover.svg`,
        pictureOf(pool, plain, time + lead, tideT + lead, isBlooming),
      ]);
    }
    for (const ahead of listOf(given.ahead)) {
      const later = Number(ahead);
      files.push([
        `${pool}_plain_${ahead}.svg`,
        pictureOf(pool, plain, time + later, tideT + later, isBlooming),
      ]);
    }
    for (const [name, svg] of files) {
      writeFileSync(join(out, name), svg);
      console.log(`${join(out, name)}  ${svg.length} characters`);
    }
  }
}

main();
