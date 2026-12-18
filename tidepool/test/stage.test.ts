import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import {
  castKey,
  poolPicture,
  stillLengthOf,
  uncovered,
  wantsIn,
} from '../src/adapter/claude/pool_picture.js';
import {
  SAFE_SVG_SOURCE_LENGTH,
  STAGE_AHEAD_MS,
  STAGE_COVER,
  STAGE_COVER_S,
  STAGE_PICTURE,
  SVG_SOURCE_LIMIT,
} from '../src/adapter/claude/picture_options.js';
import * as STAGE from '../src/adapter/claude/stage.js';
import {
  DAY_STARTS_H,
  TIDE_S,
  highsBegun,
  secondsSinceLowWater,
} from '../src/domain/clock.js';
import * as R from '../src/domain/residents.js';
import * as sim from '../src/domain/sim.js';
import {MEAL} from '../src/presenter/meal.js';
import {SHOWN} from '../src/presenter/pool_painter.js';

const NOW = 1e12;

function storeAt(now: number): SaveStore {
  const st = sim.newState(now);
  st.counts.algae = 10;
  st.n = 1e9;
  st.last = now;
  let save: unknown = {st, lang: 'en', by: 'closed', passing: null};
  let version = 1;
  return {
    async read() {
      return {save: JSON.parse(JSON.stringify(save)), version};
    },
    async write(next, read) {
      if (read !== undefined && read !== version) {
        return {isKept: false, version};
      }
      save = JSON.parse(JSON.stringify(next));
      version++;
      return {isKept: true, version};
    },
  };
}

const ZONES = new WeakMap<Game, {minutes: number}>();

async function gameAt(
  now: number,
  store = storeAt(now),
  minutes = 0,
): Promise<Game> {
  const zone = {minutes};
  const game = new Game(store, storeAt(now), () => zone.minutes);
  ZONES.set(game, zone);
  await game.load(now);
  return game;
}

function zoneFor(hour: number, at: number): number {
  return (hour * 3600 - ((at / 1000) % STAGE.DAY)) / 60;
}

function stageOf(picture: string): any {
  const colors = new Map<string, string>();
  const side = STAGE.DOT;
  const dot = new RegExp(
    `<path d="M([0-9.]+) ([0-9.]+)h${side}v${side}h-${side}z"` +
      '(?: fill="#([0-9a-f]{3}|[0-9a-f]{6})")?/>',
    'g',
  );
  for (const [, x, y, color = '000'] of picture.matchAll(dot)) {
    colors.set(
      x + ',' + y,
      color.length === 3 ? color.replace(/./g, d => d + d) : color,
    );
  }
  const dots: number[] = [];
  for (let i = 0; ; i++) {
    const {x, y} = STAGE.dotAt(i);
    const color = colors.get(x - side / 2 + ',' + (y - side / 2));
    if (color === undefined) {
      return STAGE.readStage(dots);
    }
    dots.push(parseInt(color, 16));
  }
}

function painterClockOf(ms: number): number {
  return (ms % (STAGE.TM_SPAN * 1000)) / 1000;
}

function askedFrom(game: Game, from: number, to: number): Set<string> {
  const pictures = new Set<string>();
  let last: string | undefined;
  for (let at = from; at <= to; at += 100) {
    if ((at - from) % 1000 === 0) {
      game.tick(at);
    }
    const handed = game.stagePicture(at);
    if (handed !== last) {
      pictures.add(uncovered(handed));
      last = handed;
    }
  }
  return pictures;
}

async function eatingAt(first: number, second: number): Promise<Game> {
  const store = storeAt(NOW);
  const {save} = (await store.read()) as any;
  const st = save.st;
  Object.assign(st.counts, {
    algae: 400,
    barnacle: R.SPARE + 20,
    snail: R.SPARE + 10,
    goby: R.SPARE + 20,
  });
  st.best.goby = 1;
  const eater = (uid: string, form: string, diet: string, mealIn: number) => ({
    uid,
    form,
    diet,
    mealIn,
  });
  st.res = R.restoreResidents({
    v: R.RES_VERSION,
    top: 3,
    laid: 2,
    list: [
      eater('r0', 'bulwark', 'shell', first),
      eater('r1', 'finling', 'fish', second),
    ],
  });
  await store.write(save);
  return gameAt(NOW, store);
}

function mealsOf(picture: string): Map<number, any> {
  const meals: any[] = stageOf(uncovered(picture)).meals;
  return new Map(meals.map(meal => [meal.every, meal]));
}

const ASK_GAP_S = 0.11;
const MEAL_DOT_STEP_S = 1 / STAGE.MEAL_FINE;
const BITE_WITHIN_S = ASK_GAP_S + MEAL_DOT_STEP_S;

function poolOf(game: Game): any {
  return (game as any).session.state;
}

function clockAt(game: Game, at: number): number {
  return (game as any).poolClock(at) - DAY_STARTS_H * 3600;
}

function shiftZoneBySeconds(game: Game, seconds: number): void {
  ZONES.get(game)!.minutes += seconds / 60;
}

function gapWithinDay(a: number, b: number): number {
  const gap = (((a - b) % STAGE.DAY) + STAGE.DAY) % STAGE.DAY;
  return Math.min(gap, STAGE.DAY - gap);
}

const DAY_DOT_STEP_S = STAGE.DAY / 2 ** 24;
const SEA_DOT_STEP_S = STAGE.TIDE_S / 2 ** 24;

const MINUTE = 60 * 1000;

const COVER = '<g id="pool-cover">';

const SELF_MOVING_MARKUP = /<style|@keyframes|<set|<animate|class=|animation/;

const STAGE_COVER_MS = STAGE_COVER_S * 1000;

const LEAST_STAGE_AWAY_MS = 500;

const APP_ASK_GAP_MS = 450;

const MEASURED_ASK_GAP_LEAST_MS = 510;
const MEASURED_ASK_GAP_MOST_MS = 570;

function measuredAskGapMs(nth: number): number {
  const spread = MEASURED_ASK_GAP_MOST_MS - MEASURED_ASK_GAP_LEAST_MS + 1;
  return MEASURED_ASK_GAP_LEAST_MS + ((nth * 37) % spread);
}

type Scene = ReturnType<Game['stageScene']>;

function expectCoverTakenOff(
  game: Game,
  start: Scene,
  from: number,
  to: number,
  isTicking = false,
): void {
  const own = uncovered(start.source);
  expect(start.source.includes(COVER)).toBe(true);
  expect(SELF_MOVING_MARKUP.test(start.source)).toBe(false);
  expect(own.includes('pool-cover')).toBe(false);
  expect(SELF_MOVING_MARKUP.test(own)).toBe(false);
  expect(to - from).toBeGreaterThan(STAGE_COVER_MS);
  for (let at = from + 100; at <= to; at += 100) {
    if (isTicking && (at - from) % 1000 === 0) {
      game.tick(at);
    }
    const source = at - from < STAGE_COVER_MS ? start.source : own;
    expect(game.stageScene(at)).toEqual({...start, source});
  }
}

test('the stage keeps its picture while its creatures look the same', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  const from = clockAt(game, NOW);
  expect(askedFrom(game, NOW, NOW + 30 * MINUTE)).toEqual(new Set([first]));
  expect(clockAt(game, NOW + 30 * MINUTE) - from).toBe(1800);
  poolOf(game).bloom = 1;
  poolOf(game).pearls = 0;
  expect(
    askedFrom(game, NOW + 30 * MINUTE + 100, NOW + 60 * MINUTE - 100),
  ).toEqual(new Set([first]));
  const later = askedFrom(game, NOW + 60 * MINUTE, NOW + 65 * MINUTE);
  expect(later.size).toBe(1);
  expect(later.has(first)).toBe(false);
});

test('a pool whose clock has jumped is painted anew, once, and not often', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 2000);
  shiftZoneBySeconds(game, 30);
  expect(askedFrom(game, NOW + 2100, NOW + 4900)).toEqual(new Set([first]));
  const after = askedFrom(game, NOW + 5000, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  shiftZoneBySeconds(game, 30);
  expect(askedFrom(game, NOW + 20100, NOW + 64900)).toEqual(new Set([second]));
  const last = askedFrom(game, NOW + 65000, NOW + 80000);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
  const [third] = [...last];
  shiftZoneBySeconds(game, -6);
  expect(askedFrom(game, NOW + 80100, NOW + 4 * MINUTE)).toEqual(
    new Set([third]),
  );
});

test('a pool whose clock has fallen back is painted anew too, past a few seconds', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  shiftZoneBySeconds(game, -30);
  const after = askedFrom(game, NOW + 10100, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  shiftZoneBySeconds(game, 7);
  expect(askedFrom(game, NOW + 20100, NOW + 3 * MINUTE)).toEqual(
    new Set([second]),
  );
  shiftZoneBySeconds(game, 2);
  const last = askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 4 * MINUTE);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
});

test("the stage's picture says the day, the tide and the painter's clock as its shader starts over on it", async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const at = NOW + 400;
  const clock = clockAt(game, NOW) + 0.4 + STAGE_COVER_MS / 1000;
  const covered = game.stagePicture(at);
  expect(covered.includes(COVER)).toBe(true);
  const stage = stageOf(uncovered(covered));
  expect(gapWithinDay(stage.day, clock)).toBeLessThan(DAY_DOT_STEP_S);
  expect(
    Math.abs(stage.sea - secondsSinceLowWater(at + STAGE_COVER_MS)),
  ).toBeLessThan(SEA_DOT_STEP_S);
  expect(
    Math.abs(stage.time - painterClockOf(at + STAGE_COVER_MS)),
  ).toBeLessThan(1e-3);
  expect(game.stagePicture(NOW + 700)).toBe(covered);
  askedFrom(game, NOW + 1000, NOW + 9000);
  const before = game.stagePicture(NOW + 9000);
  shiftZoneBySeconds(game, 100);
  let moment = NOW + 9000;
  let jumped = before;
  while (jumped === before && moment < NOW + 20000) {
    moment += 100;
    jumped = game.stagePicture(moment);
  }
  expect(jumped).not.toBe(before);
  expect(jumped.includes(COVER)).toBe(false);
  const later = stageOf(jumped);
  const then = clockAt(game, moment) + STAGE_AHEAD_MS / 1000;
  expect(gapWithinDay(later.day, then)).toBeLessThan(DAY_DOT_STEP_S);
  expect(
    Math.abs(later.sea - secondsSinceLowWater(moment + STAGE_AHEAD_MS)),
  ).toBeLessThan(SEA_DOT_STEP_S);
  expect(
    Math.abs(later.time - painterClockOf(moment + STAGE_AHEAD_MS)),
  ).toBeLessThan(1e-3);
});

test('the cover comes off at its time and not before, however often the stage is asked', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  expect(first.includes(COVER)).toBe(true);
  for (let at = NOW + 7; at < NOW + STAGE_COVER_MS; at += 7) {
    expect(game.stagePicture(at)).toBe(first);
  }
  expect(game.stagePicture(NOW + STAGE_COVER_MS - 1)).toBe(first);
  const bare = game.stagePicture(NOW + STAGE_COVER_MS);
  expect(bare.includes(COVER)).toBe(false);
  expect(bare).toBe(uncovered(first));
  expect(game.stagePicture(NOW + STAGE_COVER_MS + 1)).toBe(bare);
});

test('a pool that plays on is nought adrift across the uncover: what its shader shows is the pool', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const from = NOW + 300;
  const first = game.stagePicture(from);
  let source = first;
  let startedAt = from;
  const pictures = new Set<string>();
  for (let at = from + 100; at <= from + 2 * MINUTE; at += 100) {
    if ((at - NOW) % 1000 === 0) {
      game.tick(at);
    }
    const now = game.stagePicture(at);
    if (now !== source) {
      source = now;
      startedAt = at;
    }
    pictures.add(uncovered(now));
    if (source.includes(COVER)) {
      continue;
    }
    const said = stageOf(source);
    const played = (at - startedAt) / 1000;
    expect(gapWithinDay(said.day + played, clockAt(game, at))).toBeLessThan(
      DAY_DOT_STEP_S,
    );
    expect(
      gapWithinDay(said.sea + played, secondsSinceLowWater(at)),
    ).toBeLessThan(DAY_DOT_STEP_S);
  }
  expect(pictures).toEqual(new Set([uncovered(first)]));
  expect(startedAt).toBe(from + STAGE_COVER_MS);
  shiftZoneBySeconds(game, 7.9);
  expect(askedFrom(game, from + 2 * MINUTE + 100, from + 4 * MINUTE)).toEqual(
    new Set([uncovered(first)]),
  );
  shiftZoneBySeconds(game, -2 * 7.9);
  expect(askedFrom(game, from + 4 * MINUTE + 100, from + 6 * MINUTE)).toEqual(
    new Set([uncovered(first)]),
  );
});

test('with another session at the pool, what is done loses the pool no time and paints no picture', async () => {
  const store = storeAt(NOW);
  const here = {game: await gameAt(NOW, store), passes: 0};
  const there = {game: await gameAt(NOW, store), passes: 7};
  const pass = async (sitting: typeof here, at: number) => {
    await sitting.game.look(at);
    sitting.game.stir();
    sitting.game.tick(at);
    const isDue = ++sitting.passes % 15 === 0;
    if (sitting.game.takeNews() || isDue) {
      await sitting.game.save(at);
    }
  };
  await here.game.save(NOW);
  await there.game.save(NOW);
  const pictures = new Set<string>();
  const from = poolOf(here.game).wall / 1000;
  const seconds = 10 * 60;
  for (let second = 0; second < seconds; second++) {
    const at = NOW + second * 1000;
    await pass(here, at);
    for (let part = 0; part < 10; part++) {
      const now = at + part * 100;
      if (part === 3) {
        await pass(there, now);
      }
      if (part === 6 && second % 3 === 0) {
        expect(await here.game.play(() => {}, now)).toBe(true);
      }
      pictures.add(uncovered(here.game.stagePicture(now)));
    }
  }
  const ran = poolOf(here.game).wall / 1000 - from;
  expect(seconds - ran).toBeLessThan(3);
  expect(seconds - ran).toBeGreaterThan(-3);
  expect(pictures.size).toBe(1);
});

test('what is done between two passes of time tells what that time brought at the next', async () => {
  const tide = TIDE_S * 1000;
  const high = Math.ceil(NOW / tide) * tide + tide / 3;
  const from = high - 500;
  const game = await gameAt(from);
  game.tick(from);
  expect(sim.isHighTide(poolOf(game))).toBe(false);
  expect(await game.play(() => {}, from + 600)).toBe(true);
  expect(sim.isHighTide(poolOf(game))).toBe(true);
  const into = () => (poolOf(game).wall - high) / 1000;
  expect(Math.abs(into() - 0.1)).toBeLessThan(1e-6);
  const told = game.tick(from + 1000).map(notice => notice.text);
  expect(told.some(text => text.startsWith('The tide is in'))).toBe(true);
  expect(Math.abs(into() - 0.5)).toBeLessThan(1e-6);
  const again = game.tick(from + 2000).map(notice => notice.text);
  expect(again.some(text => text.startsWith('The tide is in'))).toBe(false);
});

async function swimmingAt(now: number): Promise<Game> {
  const game = await gameAt(now);
  Object.assign(poolOf(game).counts, {goby: 9, crab: 4});
  return game;
}

function changedPictureFrom(
  game: Game,
  from: number,
  before: string,
  askGapMs = 100,
): {picture: string; at: number} {
  for (let at = from; at < from + MINUTE; at += askGapMs) {
    const picture = game.stageScene(at).source;
    if (picture !== before) {
      return {picture, at};
    }
  }
  throw new Error('no new picture came');
}

test('the pool wakes after a cover and only then: at a first start, one come back to and one for a larger file, and not where its picture changes while it is watched', async () => {
  const game = await swimmingAt(NOW);
  const first = game.stageScene(NOW).source;
  expect(first.includes(COVER)).toBe(true);
  expect(stageOf(uncovered(first)).wokenFor).toBe(0);
  askedFrom(game, NOW + 100, NOW + 20000);
  const bare = game.stageScene(NOW + 20000).source;
  expect(bare).toBe(uncovered(first));

  poolOf(game).counts.crab = 5;
  const changed = changedPictureFrom(game, NOW + 20100, bare);
  expect(changed.picture.includes(COVER)).toBe(false);
  expect(stageOf(changed.picture).wokenFor).toBe(STAGE.WAKE_S);

  const back = changed.at + MINUTE;
  const again = game.stageScene(back).source;
  expect(again.includes(COVER)).toBe(true);
  expect(stageOf(uncovered(again)).wokenFor).toBe(0);

  askedFrom(game, back + 100, back + 20000);
  for (const kind of Object.keys(poolOf(game).counts)) {
    if (kind in SHOWN) {
      poolOf(game).counts[kind] = SHOWN[kind as keyof typeof SHOWN];
    }
  }
  const fuller = changedPictureFrom(
    game,
    back + 20100,
    game.stageScene(back + 20000).source,
  );
  expect(fuller.picture.includes(COVER)).toBe(true);
  expect(stageOf(uncovered(fuller.picture)).wokenFor).toBe(0);
});

async function expectWakeTakenUp(askGapMs: number): Promise<void> {
  const game = await swimmingAt(NOW);
  const first = stageOf(uncovered(game.stageScene(NOW).source));
  let woke = NOW;
  let bare = '';
  do {
    woke += askGapMs;
    bare = game.stageScene(woke).source;
  } while (bare.includes(COVER));
  poolOf(game).counts.crab = 5;
  const changed = changedPictureFrom(game, woke + askGapMs, bare, askGapMs);
  const next = stageOf(changed.picture);
  const into = (changed.at + STAGE_AHEAD_MS - woke) / 1000;
  const uncoveredLateS = (woke - NOW - STAGE_COVER_MS) / 1000;
  expect(into).toBeLessThan(STAGE.WAKE_S);
  expect(Math.abs(next.wokenFor - into)).toBeLessThan(0.01);
  const footsOf = (stage: any, moved: number) =>
    stage.creatures.map((creature: any) => STAGE.motionAt(creature, moved));
  const farthestOff = (moved: number) => {
    const there = footsOf(next, moved);
    return Math.max(
      ...footsOf(first, uncoveredLateS + STAGE.movedAt(into, 0)).map(
        (foot: any) =>
          Math.min(
            ...there.map((other: any) =>
              Math.hypot(other.x - foot.x, other.y - foot.y),
            ),
          ),
      ),
    );
  };
  const asItSays = farthestOff(STAGE.movedAt(0, next.wokenFor));
  const asIfAwake = farthestOff(STAGE.movedAt(0, STAGE.WAKE_S));
  expect(asItSays).toBeLessThan(1);
  expect(asIfAwake).toBeGreaterThan(5);
}

test('a picture changed while the pool still wakes stands its creatures where the one before it would have them, at the gap the app was measured to ask at as at a short one', async () => {
  await expectWakeTakenUp(100);
  await expectWakeTakenUp(500);
  await expectWakeTakenUp(MEASURED_ASK_GAP_LEAST_MS);
  await expectWakeTakenUp(MEASURED_ASK_GAP_MOST_MS);
});

test('a pool long awake stays awake in the new picture a clock set back brings, by seconds as by an hour', async () => {
  for (const setBackMs of [4000, 10000, 60 * MINUTE]) {
    const game = await swimmingAt(NOW);
    askedFrom(game, NOW, NOW + 20000);
    poolOf(game).counts.crab = 5;
    const shown = changedPictureFrom(
      game,
      NOW + 20100,
      game.stageScene(NOW + 20000).source,
    );
    const back = shown.at + 5000 - setBackMs;
    askedFrom(game, shown.at + 100, shown.at + 5000);
    poolOf(game).counts.crab = 6;
    const next = changedPictureFrom(game, back, shown.picture);
    expect(next.picture.includes(COVER)).toBe(false);
    expect(stageOf(next.picture).wokenFor).toBe(STAGE.WAKE_S);
  }
});

test('a stage come back to after time away starts under a cover again, and then holds', async () => {
  const game = await gameAt(NOW);
  const scenes = (from: number, to: number) => {
    const sources = new Set<string>();
    for (let at = from; at <= to; at += 100) {
      if ((at - from) % 1000 === 0) {
        game.tick(at);
      }
      sources.add(uncovered(game.stageScene(at).source));
    }
    return sources;
  };
  const first = scenes(NOW, NOW + 20000);
  expect(first.size).toBe(1);
  const before = clockAt(game, NOW + 20000);
  const back = NOW + 20000 + 70 * 1000;
  const again = game.stageScene(back).source;
  expect(first.has(uncovered(again))).toBe(false);
  expect(again.includes(COVER)).toBe(true);
  expect(poolOf(game).wall).toBe(back);
  const clock = clockAt(game, back);
  expect(Math.abs(clock - (before + 70))).toBeLessThan(1e-6);
  expect(
    gapWithinDay(stageOf(uncovered(again)).day, clock + STAGE_COVER_MS / 1000),
  ).toBeLessThan(DAY_DOT_STEP_S);
  for (let at = back + 100; at <= back + 3 * MINUTE; at += 100) {
    if ((at - back) % 1000 === 900) {
      game.tick(at);
    }
    const source = at - back < STAGE_COVER_MS ? again : uncovered(again);
    expect(game.stageScene(at).source).toBe(source);
  }
  const there = back + 4 * MINUTE;
  for (let at = back + 3 * MINUTE + 1000; at <= there; at += 1000) {
    game.tick(at);
  }
  const shown = game.stageScene(there).source;
  expect(shown.includes(COVER)).toBe(true);
  expect(scenes(there + 100, there + 3 * MINUTE)).toEqual(
    new Set([uncovered(shown)]),
  );
});

test('a clock set back makes one new picture, for the hour it now says', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 30000);
  const back = NOW - 60 * MINUTE;
  expect(askedFrom(game, back, back + 4900)).toEqual(new Set([first]));
  const after = askedFrom(game, back + 5000, back + 4 * MINUTE);
  expect(after.size).toBe(1);
  const [second] = [...after];
  expect(second).not.toBe(first);
  const said = stageOf(second!);
  expect(
    gapWithinDay(said.day, clockAt(game, back + 5000 + STAGE_AHEAD_MS)),
  ).toBeLessThan(DAY_DOT_STEP_S);
  expect(
    Math.abs(said.sea - secondsSinceLowWater(back + 5000 + STAGE_AHEAD_MS)),
  ).toBeLessThan(SEA_DOT_STEP_S);
});

test('summer time, or a journey, makes one new picture: an hour on in the day, on the same sea', async () => {
  const game = await gameAt(NOW, storeAt(NOW), 480);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 30000);
  shiftZoneBySeconds(game, 3600);
  const after = askedFrom(game, NOW + 30100, NOW + 4 * MINUTE);
  expect(after.size).toBe(1);
  const [second] = [...after];
  expect(second).not.toBe(first);
  expect(second!.includes(COVER)).toBe(false);
  expect(poolOf(game).zone).toBe(540);
  const was = stageOf(first);
  const said = stageOf(second!);
  const on = (NOW + 30100 + STAGE_AHEAD_MS - (NOW + STAGE_COVER_MS)) / 1000;
  expect(gapWithinDay(said.day, was.day + on + 3600)).toBeLessThan(
    2 * DAY_DOT_STEP_S,
  );
  expect(gapWithinDay(said.sea, was.sea + on)).toBeLessThan(2 * DAY_DOT_STEP_S);
  shiftZoneBySeconds(game, -3600);
  const back = askedFrom(game, NOW + 4 * MINUTE + 100, NOW + 8 * MINUTE);
  expect(back.size).toBe(1);
  expect(gapWithinDay(stageOf([...back][0]!).day, was.day)).toBeLessThan(
    10 * 60,
  );
});

test('a game made at a moment in a zone paints that hour, at that tide', async () => {
  const looks = [];
  for (const hour of [12, 23]) {
    const game = await gameAt(NOW, storeAt(NOW), zoneFor(hour, NOW));
    game.tick(NOW);
    const covered = game.stagePicture(NOW);
    const said = stageOf(uncovered(covered));
    expect(
      gapWithinDay(
        said.day,
        (hour - DAY_STARTS_H) * 3600 + STAGE_COVER_MS / 1000,
      ),
    ).toBeLessThan(DAY_DOT_STEP_S);
    expect(
      Math.abs(said.sea - secondsSinceLowWater(NOW + STAGE_COVER_MS)),
    ).toBeLessThan(SEA_DOT_STEP_S);
    const cover = covered.slice(covered.indexOf(COVER));
    expect(cover.includes('fill="#08103e')).toBe(hour === 23);
    expect(game.backdropPicture(NOW).includes('fill="#08103e')).toBe(
      hour === 23,
    );
    looks.push(uncovered(covered));
  }
  expect(looks[0]).not.toBe(looks[1]);
  expect(looks[0]!.length).toBe(looks[1]!.length);
});

test('a spring tide and a pool put back paint for their creatures, and none for the clock', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 30000);
  const tides = highsBegun(NOW + 30000);
  const kept = JSON.parse(JSON.stringify(poolOf(game)));
  poolOf(game).life = sim.lifeFor(2);
  game.springTide(NOW + 30000);
  expect(poolOf(game).springs).toBe(1);
  const after = askedFrom(game, NOW + 30100, NOW + 3 * MINUTE);
  expect(after.size).toBe(2);
  const [, emptied] = [...after];
  expect([...after][0]).toBe(first);
  expect(stageOf(emptied!).creatures.length).toBeLessThan(10);
  game.restore(
    {at: NOW, why: 'hour', save: {st: kept, lang: 'en'}} as any,
    NOW + 3 * MINUTE,
  );
  const back = askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 6 * MINUTE);
  expect(back.size).toBe(2);
  expect([...back][0]).toBe(emptied);
  const restored = stageOf([...back][1]!);
  expect(restored.creatures.length).toBe(10);
  const played =
    (NOW + 6 * MINUTE - (game as any).stage.since - STAGE_AHEAD_MS) / 1000;
  expect(
    gapWithinDay(restored.day + played, clockAt(game, NOW + 6 * MINUTE)),
  ).toBeLessThan(DAY_DOT_STEP_S);
  expect(
    gapWithinDay(restored.sea + played, secondsSinceLowWater(NOW + 6 * MINUTE)),
  ).toBeLessThan(DAY_DOT_STEP_S);
  expect((game as any).stageDriftAt).toBe(-Infinity);
  expect(highsBegun(poolOf(game).wall)).toBe(tides);
});

test('the oyster is in the picture: the first pearl paints it, more do not', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  poolOf(game).pearls = 1;
  const after = askedFrom(game, NOW + 10100, NOW + 20000);
  expect(after.size).toBe(2);
  expect(after.has(first)).toBe(true);
  const [, second] = [...after];
  poolOf(game).pearls = 5;
  expect(askedFrom(game, NOW + 20100, NOW + 40000)).toEqual(new Set([second]));
});

test('a change of what a kind wants alone waits longer to be painted', async () => {
  const game = await gameAt(NOW);
  const counts = poolOf(game).counts;
  const fed = () => sim.rates(poolOf(game)).per.barnacle.fed;
  counts.algae = 26;
  counts.barnacle = 30;
  while (fed() > 0.9) {
    counts.barnacle++;
  }
  expect(fed()).toBeGreaterThan(0.6);
  const few = counts.algae;
  const hungry = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  counts.algae = 1e6;
  expect(fed()).toBe(1);
  expect(askedFrom(game, NOW + 10100, NOW + 20000)).toEqual(new Set([hungry]));
  const after = askedFrom(game, NOW + 20100, NOW + 30000);
  expect(after.size).toBe(1);
  expect(after.has(hungry)).toBe(false);
  const [full] = [...after];
  expect(full!.length).toBeLessThan(hungry.length);
  counts.algae = few;
  askedFrom(game, NOW + 30100, NOW + 36000);
  counts.algae = 1e6;
  expect(askedFrom(game, NOW + 36100, NOW + 60000)).toEqual(after);
  counts.algae = few;
  counts.snail = 1;
  expect(askedFrom(game, NOW + 60100, NOW + 61500)).toEqual(after);
  const both = askedFrom(game, NOW + 61600, NOW + 70000);
  expect(both.size).toBe(1);
  expect(both.has(full!)).toBe(false);
});

test('of two kinds about as hungry, the one whose want shows keeps the bubble', async () => {
  const game = await gameAt(NOW);
  const session = (game as any).session;
  const counts = poolOf(game).counts;
  const fed = (id: string) => sim.rates(poolOf(game)).per[id].fed;
  Object.assign(counts, {algae: 1e6, barnacle: 40, snail: 30, crab: 70});
  expect(fed('crab')).toBeGreaterThan(0.8);
  expect(fed('crab')).toBeLessThan(0.9);
  expect(fed('barnacle')).toBe(1);
  const cast = castKey(session);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  expect(wantsIn(session)).toBe('crab');
  counts.algae = 400;
  while (fed('barnacle') > fed('crab') - 0.01) {
    counts.algae--;
  }
  expect(fed('barnacle')).toBeGreaterThan(fed('crab') - 0.05);
  const hungriest = wantsIn(session);
  expect(hungriest).not.toBe('crab');
  expect(castKey(session)).toBe(cast);
  expect(askedFrom(game, NOW + 10100, NOW + 45900)).toEqual(new Set([first]));
  poolOf(game).pearls = 1;
  const painted = (at: number, wants: string): string =>
    poolPicture(session, {
      ...STAGE_PICTURE,
      time: painterClockOf(at + 1000),
      at: at + 1000,
      zone: 0,
      wants,
    });
  game.tick(NOW + 46000);
  expect(game.stagePicture(NOW + 46000)).toBe(first);
  for (const ms of [46500, 47000, 47400]) {
    expect(game.stagePicture(NOW + ms)).toBe(first);
  }
  const oysterAt = NOW + 47900;
  game.tick(oysterAt);
  const withOyster = game.stagePicture(oysterAt);
  expect(withOyster).not.toBe(first);
  expect(painted(oysterAt, 'crab')).not.toBe(painted(oysterAt, hungriest));
  expect(withOyster).toBe(painted(oysterAt, 'crab'));
  while (fed('barnacle') > fed('crab') - 0.1) {
    counts.algae--;
  }
  expect(fed('barnacle')).toBeGreaterThan(fed('crab') - 0.2);
  expect(castKey(session)).toBe(cast.replace('|false|', '|true|'));
  expect(askedFrom(game, NOW + 48100, NOW + 58000)).toEqual(
    new Set([withOyster]),
  );
  const after = askedFrom(game, NOW + 58100, NOW + 90000);
  expect(after.size).toBe(1);
  expect(after.has(withOyster)).toBe(false);
  expect((game as any).stage.wants).toBe(hungriest);
});

test('a kind shown fewer, as after a meal, waits minutes, and the meals of a while make one picture', async () => {
  const game = await gameAt(NOW);
  const counts = poolOf(game).counts;
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  counts.algae = 9;
  expect(askedFrom(game, NOW + 10100, NOW + 2 * MINUTE)).toEqual(
    new Set([first]),
  );
  counts.algae = 8;
  expect(
    askedFrom(game, NOW + 2 * MINUTE + 100, NOW + 10000 + 5 * MINUTE - 100),
  ).toEqual(new Set([first]));
  const after = askedFrom(
    game,
    NOW + 10000 + 5 * MINUTE + 100,
    NOW + 9 * MINUTE,
  );
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [thinned] = [...after];
  expect(stageOf(thinned!).creatures.length).toBe(8);
  counts.algae = 7;
  askedFrom(game, NOW + 9 * MINUTE + 100, NOW + 9 * MINUTE + 20000);
  counts.barnacle = 1;
  expect(
    askedFrom(game, NOW + 9 * MINUTE + 20100, NOW + 9 * MINUTE + 21500),
  ).toEqual(after);
  const both = askedFrom(
    game,
    NOW + 9 * MINUTE + 21600,
    NOW + 9 * MINUTE + 30000,
  );
  expect(both.size).toBe(1);
  expect(stageOf([...both][0]!).creatures.length).toBe(8);
  counts.barnacle = 0;
  askedFrom(game, NOW + 9 * MINUTE + 30100, NOW + 9 * MINUTE + 31500);
  const gone = askedFrom(
    game,
    NOW + 9 * MINUTE + 31600,
    NOW + 9 * MINUTE + 40000,
  );
  expect(gone.size).toBe(1);
  expect(stageOf([...gone][0]!).creatures.length).toBe(7);
});

test("the backdrop's pictures are handed the time wrapped, and agree across the wrap", async () => {
  const game = await gameAt(NOW);
  const span = 4096 * 1000;
  const first = game.backdropPicture(NOW);
  expect(game.backdropPicture(NOW + span)).toBe(first);
  expect(game.backdropPicture(NOW + span / 2)).not.toBe(first);
  const end = NOW - (NOW % span) + span;
  const across = new Set<string>();
  for (let at = end - 300; at <= end + 300; at += 100) {
    across.add(game.backdropPicture(at));
  }
  expect(across.size).toBe(7);
});

test('a new creature is painted once it has held a moment, once', async () => {
  const game = await gameAt(NOW);
  const start = game.stagePicture(NOW);
  const first = uncovered(start);
  askedFrom(game, NOW, NOW + 10000);
  game.buy('algae');
  expect(askedFrom(game, NOW + 10100, NOW + 11500)).toEqual(new Set([first]));
  expect(start.includes(COVER)).toBe(true);
  const second = game.stagePicture(NOW + 11600);
  expect(second).not.toBe(first);
  expect(second.includes(COVER)).toBe(false);
  expect(SELF_MOVING_MARKUP.test(second)).toBe(false);
  expect(stageOf(second).creatures.length).toBe(11);
  for (let at = NOW + 11700; at <= NOW + 20000; at += 100) {
    if ((at - NOW) % 1000 === 0) {
      game.tick(at);
    }
    expect(game.stagePicture(at)).toBe(second);
  }
});

test('a stage come back to shows its creatures as they are at once', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  game.buy('algae');
  const back = game.stagePicture(NOW + 10000);
  expect(back).not.toBe(first);
  expect(back.includes(COVER)).toBe(true);
  expect(askedFrom(game, NOW + 10000, NOW + 20000)).toEqual(
    new Set([uncovered(back)]),
  );
});

test('leaving the stage forgets its picture', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  expect(game.stagePicture(NOW + 100)).toBe(first);
  game.leaveStage();
  expect(game.stagePicture(NOW + 200)).not.toBe(first);
});

test('a clock set back does not hold the stage still', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  game.buy('algae');
  askedFrom(game, NOW + 10100, NOW + 10500);
  const back = NOW - 60 * 60 * 1000;
  const after = askedFrom(game, back, back + 9000);
  expect(after.size).toBe(2);
  expect([...after][0]).toBe(first);
  const [, second] = [...after];
  expect(askedFrom(game, back + 9100, back + 2 * MINUTE)).toEqual(
    new Set([second]),
  );
});

test('the stage starts on its own picture under a cover, which is taken off after its time', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  const staging = {
    ...STAGE_PICTURE,
    wants: null,
  };
  const uncover = {
    time: painterClockOf(NOW + STAGE_COVER_MS),
    at: NOW + STAGE_COVER_MS,
  };
  expect(first.source.includes('fill="#25c871"')).toBe(true);
  expect(uncovered(first.source)).toBe(
    poolPicture((game as any).session, {
      ...staging,
      ...uncover,
      wokenFor: 0,
    }),
  );
  expect(first.source).toBe(
    poolPicture((game as any).session, {
      ...staging,
      ...uncover,
      covered: STAGE_COVER,
    }),
  );
  const coverOf = (source: string) => source.slice(source.indexOf(COVER));
  for (const ms of [0, STAGE_AHEAD_MS]) {
    const other = poolPicture((game as any).session, {
      ...staging,
      time: painterClockOf(NOW + ms),
      at: NOW + ms,
      covered: STAGE_COVER,
    });
    expect(coverOf(other)).not.toBe(coverOf(first.source));
  }
  const stage = stageOf(uncovered(first.source));
  expect(stage.creatures.length).toBe(10);
  expect(gapWithinDay(stage.day, clockAt(game, uncover.at))).toBeLessThan(
    DAY_DOT_STEP_S,
  );
  expect(Math.abs(stage.sea - secondsSinceLowWater(uncover.at))).toBeLessThan(
    SEA_DOT_STEP_S,
  );
  expect(Math.abs(stage.time - uncover.time)).toBeLessThan(1e-3);
  expect(first.source.includes(COVER)).toBe(true);
  expect(first.source.split('pool-cover').length).toBe(2);
  expect(SELF_MOVING_MARKUP.test(first.source)).toBe(false);
  const cover = first.source.slice(first.source.indexOf(COVER));
  expect(cover.match(/<use href="#algae"/g)?.length).toBe(10);
  const at = STAGE.dotAt(0);
  expect(
    cover.endsWith(
      `<path d="M${at.x - 2.5} ${at.y - 2.5}h5v5h-5z" ` +
        `fill="${STAGE.hex(STAGE.COVERED)}"/></g></svg>`,
    ),
  ).toBe(true);
  expect(stillLengthOf(first.source)).toBeLessThanOrEqual(SVG_SOURCE_LIMIT);
  expect(first.cover).toBe(0.5);
  expectCoverTakenOff(game, first, NOW, NOW + 12000, true);
  const own = uncovered(first.source);
  expect(game.stageScene(NOW + 12000).source).toBe(own);
  expect(first.isBlooming).toBe(false);
  poolOf(game).bloom = 1;
  expect(game.stageScene(NOW + 12100)).toEqual({
    ...first,
    source: own,
    isBlooming: true,
  });
  poolOf(game).bloom = 0.99;
  expect(game.stageScene(NOW + 12200).isBlooming).toBe(false);
});

test('the stage starts under a cover again once left, or come back to', async () => {
  const game = await gameAt(NOW);
  const first = game.stageScene(NOW);
  expectCoverTakenOff(game, first, NOW, NOW + 6000);
  game.leaveStage();
  const second = game.stageScene(NOW + 6200);
  expect(uncovered(second.source)).not.toBe(uncovered(first.source));
  expectCoverTakenOff(game, second, NOW + 6200, NOW + 12000);
  const third = game.stageScene(NOW + 20000);
  expect(uncovered(third.source)).not.toBe(uncovered(second.source));
  expectCoverTakenOff(game, third, NOW + 20000, NOW + 26000);
  const fourth = game.stageScene(NOW + 40000).source;
  expect(fourth.includes(COVER)).toBe(true);
  for (let at = NOW + 40100; at <= NOW + 42000; at += 100) {
    expect(game.stageScene(at).source).toBe(fourth);
  }
  game.tick(NOW + 42000);
  for (let at = NOW + 1000; at < NOW + 6000; at += 100) {
    if ((at - NOW) % 1000 === 0) {
      game.tick(at);
    }
    const source =
      at - (NOW + 1000) < STAGE_COVER_MS ? fourth : uncovered(fourth);
    expect(game.stageScene(at).source).toBe(source);
  }
  const fifth = game.stageScene(NOW + 6000).source;
  expect(fifth).not.toBe(uncovered(fourth));
  expect(fifth.includes(COVER)).toBe(false);
  expect(
    gapWithinDay(
      stageOf(fifth).day,
      clockAt(game, NOW + 6000 + STAGE_AHEAD_MS),
    ),
  ).toBeLessThan(DAY_DOT_STEP_S);
  for (let at = NOW + 6100; at <= NOW + 9000; at += 100) {
    expect(game.stageScene(at).source).toBe(fifth);
  }
  expect(game.stageScene(NOW + 4000).source).toBe(fifth);
});

test('a stage unasked for over half a second has been away and starts under a full cover; for half a second or less it has not', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  expectCoverTakenOff(game, first, NOW, NOW + 6000);
  const own = uncovered(first.source);
  let at = NOW + 6000 + LEAST_STAGE_AWAY_MS;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  const until = at + 3 * MINUTE;
  while (at < until) {
    at += APP_ASK_GAP_MS;
    game.tick(at);
    expect(game.stageScene(at)).toEqual({...first, source: own});
  }
  at += LEAST_STAGE_AWAY_MS + 1;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  at += 1000;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  at += 2000;
  const back = game.stageScene(at);
  expect(back.source.includes(COVER)).toBe(true);
  expect(uncovered(back.source)).not.toBe(own);
  const said = stageOf(uncovered(back.source));
  const clock = clockAt(game, at) + STAGE_COVER_MS / 1000;
  expect(
    Math.abs(said.time - painterClockOf(at + STAGE_COVER_MS)),
  ).toBeLessThan(1e-3);
  expect(gapWithinDay(said.day, clock)).toBeLessThan(DAY_DOT_STEP_S);
  expectCoverTakenOff(game, back, at, at + 6000);
});

test('a stage come back to while its first cover shows lies under a cover for its whole time from then', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  for (let at = NOW + 100; at <= NOW + 500; at += 100) {
    expect(game.stageScene(at)).toEqual(first);
  }
  const back = NOW + 500 + LEAST_STAGE_AWAY_MS + 1;
  expect(back - NOW).toBeLessThan(STAGE_COVER_MS);
  const again = game.stageScene(back);
  expect(again.source.includes(COVER)).toBe(true);
  expect(again.source).not.toBe(first.source);
  const said = stageOf(uncovered(again.source));
  const clock = clockAt(game, back) + STAGE_COVER_MS / 1000;
  expect(
    Math.abs(said.time - painterClockOf(back + STAGE_COVER_MS)),
  ).toBeLessThan(1e-3);
  expect(gapWithinDay(said.day, clock)).toBeLessThan(DAY_DOT_STEP_S);
  expectCoverTakenOff(game, again, back, back + 6000);
});

test('sessions gone through quickly: each time the stage shows again it starts under a full cover', async () => {
  const seen = new Set<string>();
  const startsCovered = (game: Game, at: number): Scene => {
    const start = game.stageScene(at);
    expect(start.source.includes(COVER)).toBe(true);
    expect(seen.has(start.source)).toBe(false);
    seen.add(start.source);
    const said = stageOf(uncovered(start.source));
    expect(
      Math.abs(said.time - painterClockOf(at + STAGE_COVER_MS)),
    ).toBeLessThan(1e-3);
    return start;
  };
  const game = await gameAt(NOW);
  game.tick(NOW);
  let at = NOW;
  for (let visit = 0; visit < 8; visit++) {
    const start = startsCovered(game, at);
    for (let part = 1; part <= 3; part++) {
      expect(game.stageScene(at + part * 100)).toEqual(start);
    }
    at += 300 + 1500;
  }
  const last = game.stageScene(at);
  expectCoverTakenOff(game, last, at, at + 6000);

  const other = await gameAt(NOW);
  other.tick(NOW);
  at += 20000;
  for (let visit = 0; visit < 11; visit++) {
    const shown = visit % 2 === 0 ? game : other;
    const start = startsCovered(shown, at);
    for (let part = 1; part < 6; part++) {
      expect(shown.stageScene(at + part * 100)).toEqual(start);
    }
    at += 600;
  }
  const stayed = startsCovered(other, at);
  expectCoverTakenOff(other, stayed, at, at + 6000);
});

test('a stage shown a second, hidden seven tenths of one and shown again lies under a cover for its whole time from the come-back', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  for (let at = NOW + 100; at <= NOW + 1000; at += 100) {
    expect(game.stageScene(at)).toEqual(first);
  }
  const back = NOW + 1000 + 700;
  expect(back - NOW).toBeLessThan(STAGE_COVER_MS);
  const again = game.stageScene(back);
  expect(again.source).not.toBe(first.source);
  const said = stageOf(uncovered(again.source));
  expect(
    Math.abs(said.time - painterClockOf(back + STAGE_COVER_MS)),
  ).toBeLessThan(1e-3);
  expectCoverTakenOff(game, again, back, back + 6000);
});

test('a stage whose creatures come to cover more starts another shader, under a cover', async () => {
  const game = await gameAt(NOW);
  for (let at = NOW; at <= NOW + 6000; at += 100) {
    game.stageScene(at);
  }
  const small = game.stageScene(NOW + 6100);
  expect(small.cover).toBe(0.5);
  const st = (game as any).session.state;
  st.level = 30;
  for (const species of sim.speciesOf(st)) {
    st.counts[species.id] = 99;
  }
  let at = NOW + 6200;
  let scene = game.stageScene(at);
  while (at <= NOW + 14000 && scene.source === small.source) {
    at += 100;
    scene = game.stageScene(at);
  }
  expect(scene.cover).toBeGreaterThan(0.5);
  expect(scene.source.includes(COVER)).toBe(true);
  expect(stillLengthOf(scene.source)).toBeLessThanOrEqual(SVG_SOURCE_LIMIT);
  expect(stillLengthOf(uncovered(scene.source))).toBeLessThanOrEqual(
    SAFE_SVG_SOURCE_LENGTH,
  );
  const restart = stageOf(uncovered(scene.source));
  const clock = clockAt(game, at) + STAGE_COVER_MS / 1000;
  expect(
    Math.abs(restart.time - painterClockOf(at + STAGE_COVER_MS)),
  ).toBeLessThan(1e-3);
  expect(gapWithinDay(restart.day, clock)).toBeLessThan(DAY_DOT_STEP_S);
  expectCoverTakenOff(game, scene, at, at + 6000);
  at += 6000;
  const larger = game.stageScene(at);
  expect(larger.source).toBe(uncovered(scene.source));
  for (const species of sim.speciesOf(st)) {
    st.counts[species.id] = species.id === 'algae' ? 10 : 0;
  }
  st.level = 1;
  let fewer = larger;
  const until = at + 16000;
  while (at <= until && fewer.source === larger.source) {
    at += 100;
    fewer = game.stageScene(at);
  }
  expect(fewer.source).not.toBe(larger.source);
  expect(fewer.cover).toBe(scene.cover);
  expect(fewer.source.includes(COVER)).toBe(false);
  expect(SELF_MOVING_MARKUP.test(fewer.source)).toBe(false);
  for (const end = at + 8000; at <= end; at += 100) {
    expect(game.stageScene(at)).toEqual(fewer);
  }
});

test('a full pool with residents, by night, starts under a cover that fits with its creatures in it', async () => {
  for (const hab of ['tide', 'reef']) {
    const game = await gameAt(NOW, storeAt(NOW), zoneFor(23, NOW));
    const st = poolOf(game);
    st.hab = hab;
    st.level = 30;
    for (const species of sim.speciesOf(st)) {
      st.counts[species.id] = (SHOWN as Record<string, number>)[species.id];
    }
    const grown = R.FORMS.filter((form: {stage: number}) => form.stage > 0);
    st.res = {
      list: Array.from({length: R.SLOTS_MAX}, (unused, i) => ({
        uid: i + 1,
        form: grown[(i * 5) % grown.length].id,
        growth: 0,
        diet: 'shell',
      })),
    };
    game.tick(NOW);
    const scene = game.stageScene(NOW);
    const {source} = scene;
    expect(stillLengthOf(source)).toBeLessThanOrEqual(SVG_SOURCE_LIMIT);
    const own = uncovered(source);
    expect(stillLengthOf(own)).toBeGreaterThan(110000);
    expect(stillLengthOf(own)).toBeLessThanOrEqual(SAFE_SVG_SOURCE_LENGTH);
    const cover = source.slice(source.indexOf(COVER));
    expect(cover.includes('fill="#08103e')).toBe(true);
    const stamps = cover.match(/<use href="#(?!pool-)/g)?.length ?? 0;
    expect(stamps).toBeGreaterThan(50);
    expectCoverTakenOff(game, scene, NOW, NOW + 8000, true);
  }
});

test('a creature that joins while the cover shows waits for it to go', async () => {
  const game = await gameAt(NOW);
  const first = game.stageScene(NOW).source;
  expect(first.includes(COVER)).toBe(true);
  (game as any).session.state.counts.algae = 14;
  for (let at = NOW + 100; at < NOW + 5000; at += 100) {
    const source = at - NOW < STAGE_COVER_MS ? first : uncovered(first);
    expect(game.stageScene(at).source).toBe(source);
  }
  const scene = game.stageScene(NOW + 5000);
  expect(scene.source).not.toBe(uncovered(first));
  expect(scene.source.includes(COVER)).toBe(false);
  expect(stageOf(scene.source).creatures.length).toBe(14);
  expect(game.stageScene(NOW + 5100).source).toBe(scene.source);
  expect(
    Math.abs(
      stageOf(scene.source).time - painterClockOf(NOW + 5000 + STAGE_AHEAD_MS),
    ),
  ).toBeLessThan(1e-3);
});

test("residents' meals are told by the picture's dots, and a meal paints no picture", async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const [walker, swimmer] = pool.res.list;
  const start = game.stagePicture(NOW);
  const began: number = pool.res.t;
  expect(start.includes(COVER)).toBe(true);
  const told = mealsOf(start);
  const every = [R.mealSeconds(walker), R.mealSeconds(swimmer)];
  expect([...told.keys()].sort()).toEqual([...every].sort());
  const [walks, swims] = every.map(seconds => told.get(seconds));
  const lead = STAGE_COVER_MS / 1000;
  expect(Math.abs(walks.first - (30 - lead))).toBeLessThan(BITE_WITHIN_S);
  expect(Math.abs(swims.first - (40 - lead))).toBeLessThan(BITE_WITHIN_S);
  expect(walks.meals).toBe(
    Math.floor((STAGE.MEALS_AHEAD_S - walks.first) / every[0]!) + 1,
  );
  const creatures = stageOf(uncovered(start)).creatures.length;
  for (const meal of [walks, swims]) {
    for (const column of [meal.column, ...meal.prey]) {
      expect(column).toBeLessThan(creatures);
    }
    expect(meal.prey.includes(meal.column)).toBe(false);
    expect(meal.prey[0]).not.toBe(meal.prey[1]);
  }
  expect(walks.column).not.toBe(swims.column);
  expect(walks.prey.some((prey: number) => swims.prey.includes(prey))).toBe(
    false,
  );
  const before = askedFrom(game, NOW, NOW + 29000);
  expect(walker.ate).toBe(null);
  const through = askedFrom(game, NOW + 29100, NOW + 45000);
  expect(Math.abs(walker.ate.at - began - 30)).toBeLessThan(1e-6);
  expect(Math.abs(swimmer.ate.at - began - 40)).toBeLessThan(1e-6);
  const after = askedFrom(game, NOW + 45100, NOW + 4 * MINUTE);
  expect(before).toEqual(new Set([uncovered(start)]));
  expect(through).toEqual(before);
  expect(after).toEqual(before);
  expect(pool.counts.barnacle + pool.counts.snail).toBe(2 * R.SPARE + 30 - 1);
  const at = (seconds: number) => STAGE.mealAt(walks, seconds, MEAL.lead);
  expect(Math.abs(at(walks.first - 1).t - -1)).toBeLessThan(1e-6);
  expect(at(walks.first).prey).toBe(walks.prey[0]);
  expect(Math.abs(at(walks.first + 2).t - 2)).toBeLessThan(1e-6);
  expect(at(walks.first + every[0]! - 1).prey).toBe(walks.prey[1]);
  expect(Math.abs(at(walks.first + every[0]! - 1).t - -1)).toBeLessThan(1e-6);
});

test('a picture painted in the middle of a meal goes on with it, a stage come back to as well', async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const start = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 38900);
  pool.counts.crab = 1;
  let painted = 0;
  let source = start;
  for (let at = NOW + 39000; at <= NOW + 44000 && painted === 0; at += 100) {
    if (at % 1000 === 0) {
      game.tick(at);
    }
    source = game.stagePicture(at);
    if (uncovered(source) !== start) {
      painted = at;
    }
  }
  expect(painted).toBeGreaterThan(NOW + 40000);
  expect(source.includes(COVER)).toBe(false);
  const swims = mealsOf(source).get(R.mealSeconds(pool.res.list[1]));
  const moment = (painted - NOW + STAGE_AHEAD_MS) / 1000;
  expect(swims.first).toBeLessThan(0);
  expect(Math.abs(moment + swims.first - 40)).toBeLessThan(BITE_WITHIN_S);
  const walks = mealsOf(source).get(R.mealSeconds(pool.res.list[0]));
  expect(Math.abs(moment + walks.first - 330)).toBeLessThan(BITE_WITHIN_S);
  askedFrom(game, painted + 100, NOW + 60000);
  const back = NOW + 5 * MINUTE;
  const again = game.stageScene(back).source;
  expect(again.includes(COVER)).toBe(true);
  const next = mealsOf(again);
  const lead = STAGE_COVER_MS / 1000;
  expect(pool.wall).toBe(back);
  for (const resident of pool.res.list) {
    const meal = next.get(R.mealSeconds(resident));
    expect(Math.abs(meal.first + lead - resident.mealIn)).toBeLessThan(
      BITE_WITHIN_S,
    );
  }
});

test('a resident that comes to make do with the other food gets a picture whose dots name that food', async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const [walker, swimmer] = pool.res.list;
  pool.counts.goby = R.SPARE + 1;
  const start = game.stagePicture(NOW);
  const preyOf = (picture: string, resident: any): number[] => {
    const stage = stageOf(uncovered(picture));
    const meal = mealsOf(picture).get(R.mealSeconds(resident));
    return meal.prey.map((column: number) => stage.creatures[column].kind);
  };
  const shells = preyOf(start, walker);
  expect(shells[0]).toBe(shells[1]);
  expect(preyOf(start, swimmer)[0]).not.toBe(shells[0]);
  expect(R.isMakingDo(pool, swimmer)).toBe(false);
  const first = askedFrom(game, NOW, NOW + 39900);
  expect(first).toEqual(new Set([uncovered(start)]));
  const then = [...askedFrom(game, NOW + 40000, NOW + 50000)];
  expect(R.isMakingDo(pool, swimmer)).toBe(true);
  expect(R.mealFor(pool, swimmer)).toBe(R.mealFor(pool, walker));
  expect(then.length).toBe(2);
  expect(then[0]).toBe(uncovered(start));
  const told = mealsOf(then[1]!).get(R.mealSeconds(swimmer));
  expect(told.first).toBeGreaterThan(0);
  expect(preyOf(then[1]!, swimmer)).toEqual(shells);
  expect(preyOf(then[1]!, walker)).toEqual(shells);
  const after = askedFrom(game, NOW + 50100, NOW + 11 * MINUTE);
  expect(after).toEqual(new Set([then[1]]));
  pool.counts.goby = R.SPARE + 20;
  const own = [...askedFrom(game, NOW + 11 * MINUTE, NOW + 12 * MINUTE)];
  expect(own.length).toBe(2);
  expect(preyOf(own[1]!, swimmer)[0]).not.toBe(shells[0]);
});

test('one asleep, ready or full grown has no meal in the picture, and one kept lean eats half as often', async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const [walker, swimmer] = pool.res.list;
  const first = game.stagePicture(NOW);
  expect(mealsOf(first).size).toBe(2);
  askedFrom(game, NOW, NOW + 10000);
  game.setResidentPortion('r1', 'lean');
  const lean = [...askedFrom(game, NOW + 10100, NOW + 20000)].pop()!;
  const beat = R.MEAL_SECONDS[2]! * R.LEAN_EVERY;
  expect(R.mealSeconds(swimmer)).toBe(beat);
  expect(mealsOf(lean).has(beat)).toBe(true);
  Object.assign(pool.counts, {barnacle: R.SPARE, snail: R.SPARE, goby: 3});
  const asleep = [...askedFrom(game, NOW + 20100, NOW + 2 * MINUTE)].pop()!;
  expect(R.isAsleep(pool, walker) && R.isAsleep(pool, swimmer)).toBe(true);
  expect(mealsOf(asleep).size).toBe(0);
  pool.counts.goby = R.SPARE + 30;
  const awake = [
    ...askedFrom(game, NOW + 2 * MINUTE + 100, NOW + 3 * MINUTE),
  ].pop()!;
  expect(mealsOf(awake).size).toBe(2);
  walker.growth = R.growthNeeded(walker);
  const ready = [
    ...askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 4 * MINUTE),
  ].pop()!;
  expect([...mealsOf(ready).keys()]).toEqual([beat]);
});

test('an app slow to take up a new picture is not taken for a stage come back to', async () => {
  const game = await gameAt(NOW);
  const sources: string[] = [];
  let at = NOW;
  let last = '';
  for (let i = 0; i < 300; i++) {
    const {source} = game.stageScene(at);
    if (source !== last) {
      sources.push(source);
      last = source;
      at += 800;
    } else {
      at += 100;
    }
  }
  expect(sources.length).toBe(2);
  expect(uncovered(sources[0] as string)).toBe(sources[1] as string);
  const back = game.stageScene(at + 600).source;
  expect(back).not.toBe(last);
  expect(uncovered(back)).not.toBe(back);
});

test('the app asks twice a second, as it was measured to: the stage keeps its one picture and its shader plays', async () => {
  const game = await gameAt(NOW);
  const sources: string[] = [];
  let at = NOW;
  for (let i = 0; i < 1200; i++) {
    game.tick(at);
    const {source} = game.stageScene(at);
    if (source !== sources[sources.length - 1]) {
      sources.push(source);
    }
    at += measuredAskGapMs(i);
  }
  expect(sources.length).toBe(2);
  expect(uncovered(sources[0] as string)).toBe(sources[1] as string);
  const back = game.stageScene(at + 1500).source;
  expect(back.includes(COVER)).toBe(true);
  expect(sources.includes(back)).toBe(false);
});
