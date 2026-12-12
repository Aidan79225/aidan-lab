import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

import {poolPicture} from '../../src/adapter/claude/pool_picture.js';
import {
  BACKDROP_PICTURE,
  STAGE_COVER,
  STAGE_PICTURE,
} from '../../src/adapter/claude/picture_options.js';
import {Session} from '../../src/application/session.js';
import {momentAt} from '../../src/domain/clock.js';
import * as R from '../../src/domain/residents.js';
import * as sim from '../../src/domain/sim.js';
import {SCENERY, SHOWN} from '../../src/presenter/pool_painter.js';

import {listOf, optionsOf} from './args.js';
import {OUT} from './render.js';

const BACKDROP_OPTIONS = BACKDROP_PICTURE;
const STAGE_PICTURE_OPTIONS = STAGE_PICTURE;
const STAGE_COVER_OPTIONS = STAGE_COVER;

const COUNTS_SOME_WAY_ON = [14, 9, 7, 6, 5, 4, 4, 3, 2, 2, 1, 1];

function fullest(hab) {
  const state = sim.newState(0);
  state.hab = hab;
  state.level = 30;
  for (const species of sim.speciesOf(state)) {
    state.counts[species.id] = SHOWN[species.id];
  }
  return state;
}

function some() {
  const state = sim.newState(0);
  state.level = 12;
  sim.speciesOf(state).forEach((species, i) => {
    state.counts[species.id] = COUNTS_SOME_WAY_ON[i] ?? 1;
  });
  return state;
}

const EATING = {
  forms: ['finling', 'bulwark', 'scutlet'],
  diets: ['fish', 'shell', 'shell'],
  bites: [5, 9, 13],
  played: 0,
};

const FOOD_TO_SPARE = R.SPARE + 10;

const RESIDENTS_CLOCK_S = 1000;

function eating(hab) {
  const state = sim.newState(0);
  state.hab = hab;
  state.level = 12;
  sim.speciesOf(state).forEach((species, i) => {
    const isFood = Object.values(R.FOOD).some(ids => ids.includes(species.id));
    state.counts[species.id] = isFood
      ? FOOD_TO_SPARE
      : (COUNTS_SOME_WAY_ON[i] ?? 1);
  });
  state.res = R.restoreResidents({
    t: RESIDENTS_CLOCK_S,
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
        made.mealIn = R.mealSeconds(made) + bite;
        made.ate = {id: R.mealFor(state, made), at: RESIDENTS_CLOCK_S + bite};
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

function resident(uid, isOne, isReady) {
  const form = R.FORMS.find(isOne);
  const made = {uid, form: form.id, growth: 0, diet: 'algae'};
  if (isReady) {
    made.growth = R.growthNeeded(made);
  }
  return made;
}

const GOBIES_TOO_MANY = 14;

function sleepsForWantOfFood(made) {
  made.diet = 'none';
}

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
    sleepsForWantOfFood(state.res.list[3]);
    state.counts.goby = GOBIES_TOO_MANY;
    state.counts.algae = 2;
    return state;
  },
  tide: () => fullest('tide'),
  reef: () => fullest('reef'),
  eat: () => eating('tide'),
  eatreef: () => eating('reef'),
};

function pictureOf(pool, options, time, moment, isBlooming) {
  const state = POOLS[pool]();
  state.wall = moment.wall;
  state.zone = moment.zone;
  state.bloom = isBlooming ? 1 : 0;
  return poolPicture(new Session(state, () => 0.5), {...options, time});
}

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
    woken: '',
    limit: String(BACKDROP_OPTIONS.limit),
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
  const onShow =
    given.woken === ''
      ? STAGE_PICTURE_OPTIONS
      : {...STAGE_PICTURE_OPTIONS, wokenFor: Number(given.woken)};
  const stage = isCovered
    ? {...STAGE_PICTURE_OPTIONS, covered: STAGE_COVER_OPTIONS}
    : onShow;
  const plain = {
    ...BACKDROP_OPTIONS,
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
      const lead = STAGE_COVER_OPTIONS.lead;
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
