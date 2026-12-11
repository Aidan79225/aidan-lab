import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import {
  castKey,
  poolPicture,
  uncovered,
  wantsIn,
} from '../src/adapter/claude/pool_picture.js';
import * as STAGE from '../src/adapter/claude/stage.js';
import {DAY_STARTS_H, TIDE_S, highsBegun, sea} from '../src/domain/clock.js';
import * as R from '../src/domain/residents.js';
import * as sim from '../src/domain/sim.js';
import {MEAL} from '../src/presenter/meal.js';
import {SHOWN} from '../src/presenter/pool_painter.js';

const NOW = 1e12;

/**
 * A store holding a pool of ten algae, with nutrients to buy more. It keeps
 * a save only over the version its writer last read, as the app's does.
 */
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

/** How far east of UTC each game's clock stands, in minutes. */
const ZONES = new WeakMap<Game, {minutes: number}>();

/**
 * A game over a pool of ten algae, with nutrients to buy more, on a
 * machine whose clock stands so many minutes east of UTC.
 */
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

/**
 * @return How many minutes east of UTC a clock stands that says `hour` at
 *     the moment `at`.
 */
function zoneFor(hour: number, at: number): number {
  return (hour * 3600 - ((at / 1000) % STAGE.DAY)) / 60;
}

/** A stage's picture read back as its shader reads it (stage.js). */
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

/** The painter's clock the stage's pictures are handed, in seconds. */
function wrapped(ms: number): number {
  return (ms % (STAGE.TM_SPAN * 1000)) / 1000;
}

/**
 * The stage asked ten times a second, as the backdrop's clock does, while
 * time passes for the pool once a second, as its own does.
 * @return The pictures painted, each as it is under its cover: a picture
 *     the stage starts on is handed under a cover and then with it taken
 *     off, and is one picture all the same.
 */
function askedFrom(game: Game, from: number, to: number): Set<string> {
  const pictures = new Set<string>();
  // the stage hands the very same picture back while it holds, and that
  // one is looked at once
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

/**
 * A game whose pool has food to spare and two residents of eating age: a
 * walker that eats shelled creatures, its next bite `first` seconds on,
 * and a swimmer that eats fish, its next `second` seconds on.
 */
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

/** The meals a stage's picture tells of, by the seconds between bites. */
function mealsOf(picture: string): Map<number, any> {
  const meals: any[] = stageOf(uncovered(picture)).meals;
  return new Map(meals.map(meal => [meal.every, meal]));
}

/** How near the bite a picture tells of is to the pool's own, in seconds:
 * the stage is asked ten times a second, and a dot says a sixteenth. */
const BITE_NEAR = 0.11 + 1 / STAGE.MEAL_FINE;

/** The pool behind a game, as its tests may reach it. */
function poolOf(game: Game): any {
  return (game as any).session.state;
}

/**
 * The clock the stage plays a game's pool by at a moment: the player's
 * own, in seconds since a day of theirs began, at six in the morning (not
 * wrapped to the day, as the stage's dot is).
 */
function clockAt(game: Game, at: number): number {
  return (game as any).poolClock(at) - DAY_STARTS_H * 3600;
}

/**
 * Moves that clock on by so many seconds, or back, as summer time and a
 * journey do: the machine's zone changes, and the moment does not.
 */
function jump(game: Game, seconds: number): void {
  ZONES.get(game)!.minutes += seconds / 60;
}

/** How far apart two clocks are within the stage's day, which wraps. */
function apart(a: number, b: number): number {
  const gap = (((a - b) % STAGE.DAY) + STAGE.DAY) % STAGE.DAY;
  return Math.min(gap, STAGE.DAY - gap);
}

/** How near its moment a dot says the day, in seconds, and the tide. */
const DAY_NEAR = STAGE.DAY / 2 ** 24;
const SEA_NEAR = STAGE.TIDE_S / 2 ** 24;

const MINUTE = 60 * 1000;

/** The group a picture's cover is (pool_picture.js). */
const COVER = '<g id="pool-cover">';

/**
 * What would make a picture move by itself or be moved by a rule. No
 * picture of the stage's holds any, covered or not: the app was seen to
 * draw such a picture afresh all the time, and not to uncover it.
 */
const MOVING = /<style|@keyframes|<set|<animate|class=|animation/;

/**
 * How long after a start the game hands the picture with its cover taken
 * off, in milliseconds (game.ts's `STAGE_COVER_S`): just past the second
 * and a half to two seconds the app takes before a shader first draws.
 */
const UNCOVER_MS = 2200;

/**
 * How far on from its paint a picture with no cover is painted, in
 * milliseconds (game.ts's `STAGE_AHEAD_MS`): what the game allows for its
 * shader to start over on it after it is handed over (an allowance, not a
 * measured time).
 */
const AHEAD_MS = 1000;

/**
 * How long the stage may go unasked and not be taken to have been away, in
 * milliseconds (game.ts's `STAGE_AWAY_MS`): while it shows it is asked ten
 * times a second, and a session switched from is not asked at all.
 */
const AWAY_MS = 500;

type Scene = ReturnType<Game['stageScene']>;

/**
 * Holds what follows a start of the stage: asked ten times a second from
 * `from`, where it handed `start`, until `to`, it hands that source, cover
 * and all, before `UNCOVER_MS` have gone by, and from then on the picture
 * under the cover letter for letter, with no cover; neither holds anything
 * that moves, and the shader's file and what it is told are the same
 * throughout.
 * @param isTicking Whether time passes for the pool once a second.
 */
function expectCoverTakenOff(
  game: Game,
  start: Scene,
  from: number,
  to: number,
  isTicking = false,
): void {
  const own = uncovered(start.source);
  expect(start.source.includes(COVER)).toBe(true);
  expect(MOVING.test(start.source)).toBe(false);
  expect(own.includes('pool-cover')).toBe(false);
  expect(MOVING.test(own)).toBe(false);
  expect(to - from).toBeGreaterThan(UNCOVER_MS);
  for (let at = from + 100; at <= to; at += 100) {
    if (isTicking && (at - from) % 1000 === 0) {
      game.tick(at);
    }
    const source = at - from < UNCOVER_MS ? start.source : own;
    expect(game.stageScene(at)).toEqual({...start, source});
  }
}

test('the stage keeps its picture while its creatures look the same', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  // asked for most of an hour, while the light and the tide move and
  // through a bloom, the picture holds: the GPU draws all of that
  const from = clockAt(game, NOW);
  expect(askedFrom(game, NOW, NOW + 30 * MINUTE)).toEqual(new Set([first]));
  expect(clockAt(game, NOW + 30 * MINUTE) - from).toBe(1800);
  poolOf(game).bloom = 1;
  poolOf(game).pearls = 0;
  expect(
    askedFrom(game, NOW + 30 * MINUTE + 100, NOW + 60 * MINUTE - 100),
  ).toEqual(new Set([first]));
  // after an hour it is painted anew, once: the GPU's seconds grow coarse
  const later = askedFrom(game, NOW + 60 * MINUTE, NOW + 65 * MINUTE);
  expect(later.size).toBe(1);
  expect(later.has(first)).toBe(false);
});

test('a pool whose clock has jumped is painted anew, once, and not often', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 2000);
  // the stage's clock jumps: the picture holds until it has been up a
  // while, then is painted once
  jump(game, 30);
  expect(askedFrom(game, NOW + 2100, NOW + 4900)).toEqual(new Set([first]));
  const after = askedFrom(game, NOW + 5000, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  // another jump soon after waits a minute from that
  jump(game, 30);
  expect(askedFrom(game, NOW + 20100, NOW + 64900)).toEqual(new Set([second]));
  const last = askedFrom(game, NOW + 65000, NOW + 80000);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
  // a few seconds apart is left alone
  const [third] = [...last];
  jump(game, -6);
  expect(askedFrom(game, NOW + 80100, NOW + 4 * MINUTE)).toEqual(
    new Set([third]),
  );
});

test('a pool whose clock has fallen back is painted anew too, past a few seconds', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  // the clock falls back
  jump(game, -30);
  const after = askedFrom(game, NOW + 10100, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  // seven seconds apart is left alone, however long
  jump(game, 7);
  expect(askedFrom(game, NOW + 20100, NOW + 3 * MINUTE)).toEqual(
    new Set([second]),
  );
  // nine is not
  jump(game, 2);
  const last = askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 4 * MINUTE);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
});

test("the stage's picture says the day, the tide and the painter's clock as its shader starts over on it", async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  // between two passes of time: what has gone by since the last counts.
  // The first picture lies under a cover, and its shader starts over as
  // the cover is taken off: it says that moment
  const at = NOW + 400;
  const clock = clockAt(game, NOW) + 0.4 + UNCOVER_MS / 1000;
  const covered = game.stagePicture(at);
  expect(covered.includes(COVER)).toBe(true);
  const stage = stageOf(uncovered(covered));
  expect(apart(stage.day, clock)).toBeLessThan(DAY_NEAR);
  expect(Math.abs(stage.sea - sea(at + UNCOVER_MS))).toBeLessThan(SEA_NEAR);
  expect(Math.abs(stage.time - wrapped(at + UNCOVER_MS))).toBeLessThan(1e-3);
  // a picture painted later, for a clock that has jumped, has no cover: it
  // says a second on, as its shader starts over on it then
  expect(game.stagePicture(NOW + 700)).toBe(covered);
  askedFrom(game, NOW + 1000, NOW + 9000);
  const before = game.stagePicture(NOW + 9000);
  jump(game, 100);
  let moment = NOW + 9000;
  let jumped = before;
  while (jumped === before && moment < NOW + 20000) {
    moment += 100;
    jumped = game.stagePicture(moment);
  }
  expect(jumped).not.toBe(before);
  expect(jumped.includes(COVER)).toBe(false);
  const later = stageOf(jumped);
  // (time last passed for the pool at NOW + 9000)
  const then = clockAt(game, moment) + AHEAD_MS / 1000;
  expect(apart(later.day, then)).toBeLessThan(DAY_NEAR);
  // (the zone moved, and the sea did not)
  expect(Math.abs(later.sea - sea(moment + AHEAD_MS))).toBeLessThan(SEA_NEAR);
  expect(Math.abs(later.time - wrapped(moment + AHEAD_MS))).toBeLessThan(1e-3);
});

test('the cover comes off at its time and not before, however often the stage is asked', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  expect(first.includes(COVER)).toBe(true);
  // asked every few milliseconds up to the last one before its time: on
  for (let at = NOW + 7; at < NOW + UNCOVER_MS; at += 7) {
    expect(game.stagePicture(at)).toBe(first);
  }
  expect(game.stagePicture(NOW + UNCOVER_MS - 1)).toBe(first);
  // at its time: off, and the picture under it letter for letter
  const bare = game.stagePicture(NOW + UNCOVER_MS);
  expect(bare.includes(COVER)).toBe(false);
  expect(bare).toBe(uncovered(first));
  expect(game.stagePicture(NOW + UNCOVER_MS + 1)).toBe(bare);
});

test('a pool that plays on is nought adrift across the uncover: what its shader shows is the pool', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const from = NOW + 300;
  const first = game.stagePicture(from);
  // what a shader shows of a picture: the day its dots say, and its own
  // `time`, which counts from nought where the source last changed (a new
  // source starts a shader over; the game allows a moment for that under
  // one with no cover, and none is painted in this run)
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
      // under its cover the pool stands still, as it will be as it goes
      continue;
    }
    const said = stageOf(source);
    const played = (at - startedAt) / 1000;
    // (the dots say the clock within the day, which wraps)
    expect(apart(said.day + played, clockAt(game, at))).toBeLessThan(DAY_NEAR);
    expect(apart(said.sea + played, sea(at))).toBeLessThan(DAY_NEAR);
  }
  // one picture all the while: none was painted for a clock adrift
  expect(pictures).toEqual(new Set([uncovered(first)]));
  expect(startedAt).toBe(from + UNCOVER_MS);
  // and the game's own count agrees: with the pool's clock moved less than
  // the eight seconds it allows, the picture stays; it was not most of the
  // way there already
  jump(game, 7.9);
  expect(askedFrom(game, from + 2 * MINUTE + 100, from + 4 * MINUTE)).toEqual(
    new Set([uncovered(first)]),
  );
  jump(game, -2 * 7.9);
  expect(askedFrom(game, from + 4 * MINUTE + 100, from + 6 * MINUTE)).toEqual(
    new Set([uncovered(first)]),
  );
});

test('with another session at the pool, what is done loses the pool no time and paints no picture', async () => {
  const store = storeAt(NOW);
  const here = {game: await gameAt(NOW, store), passes: 0};
  const there = {game: await gameAt(NOW, store), passes: 7};
  // each session's pass of the clock, as the hook makes it once a second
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
      // something is done here every three seconds, between two passes
      if (part === 6 && second % 3 === 0) {
        expect(await here.game.play(() => {}, now)).toBe(true);
      }
      pictures.add(uncovered(here.game.stagePicture(now)));
    }
  }
  // the pool's clock ran as the wall's did, to within a pass or two
  const ran = poolOf(here.game).wall / 1000 - from;
  expect(seconds - ran).toBeLessThan(3);
  expect(seconds - ran).toBeGreaterThan(-3);
  // one picture, its cover taken off after its time
  expect(pictures.size).toBe(1);
});

test('what is done between two passes of time tells what that time brought at the next', async () => {
  // the tide is about to come in, half a second from now on the wall's
  // clock: the time let pass ahead of what is done brings it in, and the
  // next pass tells of it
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
  // once
  const again = game.tick(from + 2000).map(notice => notice.text);
  expect(again.some(text => text.startsWith('The tide is in'))).toBe(false);
});

test('a stage come back to after time away starts under a cover again, and then holds', async () => {
  const game = await gameAt(NOW);
  // the pictures of a while, each as it is under its cover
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
  // nobody sat here for a while, this session's own clock included, as
  // when the machine slept. The stage starts over under a cover before
  // the clock's next pass, which comes most of a second later; time
  // passes for the pool up to that moment first, so the picture says the
  // clock the pool goes on from, which has run on as the wall's did
  const before = clockAt(game, NOW + 20000);
  const back = NOW + 20000 + 70 * 1000;
  const again = game.stageScene(back).source;
  expect(first.has(uncovered(again))).toBe(false);
  expect(again.includes(COVER)).toBe(true);
  expect(poolOf(game).wall).toBe(back);
  const clock = clockAt(game, back);
  expect(Math.abs(clock - (before + 70))).toBeLessThan(1e-6);
  expect(
    apart(stageOf(uncovered(again)).day, clock + UNCOVER_MS / 1000),
  ).toBeLessThan(DAY_NEAR);
  // and the picture it starts over on is the only one: nothing follows it
  // when time next passes, but the same with its cover taken off
  for (let at = back + 100; at <= back + 3 * MINUTE; at += 100) {
    if ((at - back) % 1000 === 900) {
      game.tick(at);
    }
    const source = at - back < UNCOVER_MS ? again : uncovered(again);
    expect(game.stageScene(at).source).toBe(source);
  }
  // so too where time went on passing for the pool, as when another
  // session was looked at meanwhile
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
  // the machine's clock is put back an hour: the light is an hour off what
  // the shader plays, so once the picture has been up a few seconds it is
  // painted anew, with no cover, and that is all
  const back = NOW - 60 * MINUTE;
  expect(askedFrom(game, back, back + 4900)).toEqual(new Set([first]));
  const after = askedFrom(game, back + 5000, back + 4 * MINUTE);
  expect(after.size).toBe(1);
  const [second] = [...after];
  expect(second).not.toBe(first);
  const said = stageOf(second!);
  expect(apart(said.day, clockAt(game, back + 5000 + AHEAD_MS))).toBeLessThan(
    DAY_NEAR,
  );
  expect(Math.abs(said.sea - sea(back + 5000 + AHEAD_MS))).toBeLessThan(
    SEA_NEAR,
  );
});

test('summer time, or a journey, makes one new picture: an hour on in the day, on the same sea', async () => {
  const game = await gameAt(NOW, storeAt(NOW), 480);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 30000);
  jump(game, 3600);
  const after = askedFrom(game, NOW + 30100, NOW + 4 * MINUTE);
  expect(after.size).toBe(1);
  const [second] = [...after];
  expect(second).not.toBe(first);
  expect(second!.includes(COVER)).toBe(false);
  expect(poolOf(game).zone).toBe(540);
  const was = stageOf(first);
  const said = stageOf(second!);
  const on = (NOW + 30100 + AHEAD_MS - (NOW + UNCOVER_MS)) / 1000;
  expect(apart(said.day, was.day + on + 3600)).toBeLessThan(2 * DAY_NEAR);
  expect(apart(said.sea, was.sea + on)).toBeLessThan(2 * DAY_NEAR);
  // and back again: one more, no sooner than a minute after the last
  jump(game, -3600);
  const back = askedFrom(game, NOW + 4 * MINUTE + 100, NOW + 8 * MINUTE);
  expect(back.size).toBe(1);
  expect(apart(stageOf([...back][0]!).day, was.day)).toBeLessThan(10 * 60);
});

test('a game made at a moment in a zone paints that hour, at that tide', async () => {
  const looks = [];
  for (const hour of [12, 23]) {
    const game = await gameAt(NOW, storeAt(NOW), zoneFor(hour, NOW));
    game.tick(NOW);
    const covered = game.stagePicture(NOW);
    const said = stageOf(uncovered(covered));
    expect(
      apart(said.day, (hour - DAY_STARTS_H) * 3600 + UNCOVER_MS / 1000),
    ).toBeLessThan(DAY_NEAR);
    expect(Math.abs(said.sea - sea(NOW + UNCOVER_MS))).toBeLessThan(SEA_NEAR);
    // its cover is lit for that hour, as the classic backdrop is: the
    // night's blue lies over both at eleven at night and over neither at
    // noon
    const cover = covered.slice(covered.indexOf(COVER));
    expect(cover.includes('fill="#08103e')).toBe(hour === 23);
    expect(game.backdropPicture(NOW).includes('fill="#08103e')).toBe(
      hour === 23,
    );
    looks.push(uncovered(covered));
  }
  // and under the cover the two are one picture, but for the dot that says
  // the day
  expect(looks[0]).not.toBe(looks[1]);
  expect(looks[0]!.length).toBe(looks[1]!.length);
});

test('a spring tide and a pool put back paint for their creatures, and none for the clock', async () => {
  const game = await gameAt(NOW);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 30000);
  const tides = highsBegun(NOW + 30000);
  const kept = JSON.parse(JSON.stringify(poolOf(game)));
  // a spring tide empties the pool: one picture, of the pool begun again
  poolOf(game).life = sim.lifeFor(2);
  game.springTide(NOW + 30000);
  expect(poolOf(game).springs).toBe(1);
  const after = askedFrom(game, NOW + 30100, NOW + 3 * MINUTE);
  expect(after.size).toBe(2);
  const [, emptied] = [...after];
  expect([...after][0]).toBe(first);
  expect(stageOf(emptied!).creatures.length).toBeLessThan(10);
  // the pool put back from a backup: one more, of its creatures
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
    (NOW + 6 * MINUTE - (game as any).stage.since - AHEAD_MS) / 1000;
  expect(
    apart(restored.day + played, clockAt(game, NOW + 6 * MINUTE)),
  ).toBeLessThan(DAY_NEAR);
  expect(apart(restored.sea + played, sea(NOW + 6 * MINUTE))).toBeLessThan(
    DAY_NEAR,
  );
  // none of them was painted for a clock adrift, and no tide was counted
  // twice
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
  // barnacles, more than the pool shows, with a little too little to eat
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
  // they are fed (more algae than the pool shows changes nothing else):
  // the bubble holds for ten seconds, then goes
  counts.algae = 1e6;
  expect(fed()).toBe(1);
  expect(askedFrom(game, NOW + 10100, NOW + 20000)).toEqual(new Set([hungry]));
  const after = askedFrom(game, NOW + 20100, NOW + 30000);
  expect(after.size).toBe(1);
  expect(after.has(hungry)).toBe(false);
  const [full] = [...after];
  expect(full!.length).toBeLessThan(hungry.length);
  // hungry again, and fed again before the ten seconds are up: no picture
  counts.algae = few;
  askedFrom(game, NOW + 30100, NOW + 36000);
  counts.algae = 1e6;
  expect(askedFrom(game, NOW + 36100, NOW + 60000)).toEqual(after);
  // hungry, and a creature come with it: painted as soon as any creature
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
  // more of each kind than the pool shows, so that only who is hungry
  // changes: crabs with too few snails, barnacles with algae enough
  Object.assign(counts, {algae: 1e6, barnacle: 40, snail: 30, crab: 70});
  expect(fed('crab')).toBeGreaterThan(0.8);
  expect(fed('crab')).toBeLessThan(0.9);
  expect(fed('barnacle')).toBe(1);
  const cast = castKey(session);
  const first = uncovered(game.stagePicture(NOW));
  askedFrom(game, NOW, NOW + 10000);
  expect(wantsIn(session)).toBe('crab');
  // the barnacles come to be a little the hungrier: the crabs keep it
  counts.algae = 400;
  while (fed('barnacle') > fed('crab') - 0.01) {
    counts.algae--;
  }
  expect(fed('barnacle')).toBeGreaterThan(fed('crab') - 0.05);
  const hungriest = wantsIn(session);
  expect(hungriest).not.toBe('crab');
  expect(castKey(session)).toBe(cast);
  expect(askedFrom(game, NOW + 10100, NOW + 45900)).toEqual(new Set([first]));
  // a picture painted meanwhile for another reason (the oyster comes)
  // still shows the crabs' want, not the hungriest's
  poolOf(game).pearls = 1;
  const painted = (at: number, wants: string): string =>
    poolPicture(session, {
      ...STAGE.PICTURE,
      isCalm: true,
      isStill: true,
      isStaging: true,
      limit: 120000,
      time: wrapped(at + 1000),
      at: at + 1000,
      zone: 0,
      wants,
    });
  game.tick(NOW + 46000);
  expect(game.stagePicture(NOW + 46000)).toBe(first);
  // (asked on meanwhile: a stage unasked for over half a second has been
  // away)
  for (const ms of [46500, 47000, 47400]) {
    expect(game.stagePicture(NOW + ms)).toBe(first);
  }
  const oysterAt = NOW + 47900;
  game.tick(oysterAt);
  const withOyster = game.stagePicture(oysterAt);
  expect(withOyster).not.toBe(first);
  expect(painted(oysterAt, 'crab')).not.toBe(painted(oysterAt, hungriest));
  expect(withOyster).toBe(painted(oysterAt, 'crab'));
  // hungrier by more than the margin, the barnacles take it, after the
  // moment a want waits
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
  // one is eaten, and two minutes on another: no picture for five minutes
  // from the first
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
  // a meal, and then a creature bought: painted as soon as any purchase,
  // the meal with it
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
  // the last of a kind eaten is gone from the stage at once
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
  // the same pool a whole span on is the same picture, moving as it did
  const first = game.backdropPicture(NOW);
  expect(game.backdropPicture(NOW + span)).toBe(first);
  expect(game.backdropPicture(NOW + span / 2)).not.toBe(first);
  // and its pictures go on across the end of one: one each moment, as ever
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
  // the picture holds a moment, so that a run of purchases makes one picture
  expect(askedFrom(game, NOW + 10100, NOW + 11500)).toEqual(new Set([first]));
  // the first started the stage, under a cover; this one has none as it is
  // first handed: the shader's last frame stays up until it draws the new
  // picture
  expect(start.includes(COVER)).toBe(true);
  const second = game.stagePicture(NOW + 11600);
  expect(second).not.toBe(first);
  expect(second.includes(COVER)).toBe(false);
  expect(MOVING.test(second)).toBe(false);
  expect(stageOf(second).creatures.length).toBe(11);
  // and it is handed as it is from then on, through the time a cover
  // would have been taken off in and after it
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
  // unasked for a while, then asked again: a new picture straight away
  const back = game.stagePicture(NOW + 10000);
  expect(back).not.toBe(first);
  // the app has started its GPU over: under a cover, as a first picture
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
  // a creature comes, and while it waits to be painted the clock goes back
  game.buy('algae');
  askedFrom(game, NOW + 10100, NOW + 10500);
  const back = NOW - 60 * 60 * 1000;
  const after = askedFrom(game, back, back + 9000);
  expect(after.size).toBe(2);
  expect([...after][0]).toBe(first);
  // and that is all: the picture painted for the creature says the clock
  // as it now is, and no other follows for the clock
  const [, second] = [...after];
  expect(askedFrom(game, back + 9100, back + 2 * MINUTE)).toEqual(
    new Set([second]),
  );
});

test('the stage starts on its own picture under a cover, which is taken off after its time', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  // its own picture, den and all, letter for letter what is painted
  // without a cover for the moment the cover is taken off: its shader
  // starts over there, and counts on from what the dots say
  const staging = {
    ...STAGE.PICTURE,
    isCalm: true,
    isStill: true,
    isStaging: true,
    limit: 120000,
    wants: null,
  };
  const uncover = {time: wrapped(NOW + UNCOVER_MS), at: NOW + UNCOVER_MS};
  expect(first.source.includes('fill="#25c871"')).toBe(true);
  expect(uncovered(first.source)).toBe(
    poolPicture((game as any).session, {...staging, ...uncover}),
  );
  // the cover shows the pool at that very moment, no further on: the
  // creatures stand under it where the shader has them as it goes
  expect(first.source).toBe(
    poolPicture((game as any).session, {
      ...staging,
      ...uncover,
      covered: {lead: 0, limit: 131072},
    }),
  );
  // (which is not the moment of the paint, nor a second on from it: a
  // cover that shows either stands its creatures elsewhere)
  const coverOf = (source: string) => source.slice(source.indexOf(COVER));
  for (const ms of [0, AHEAD_MS]) {
    const other = poolPicture((game as any).session, {
      ...staging,
      time: wrapped(NOW + ms),
      at: NOW + ms,
      covered: {lead: 0, limit: 131072},
    });
    expect(coverOf(other)).not.toBe(coverOf(first.source));
  }
  const stage = stageOf(uncovered(first.source));
  expect(stage.creatures.length).toBe(10);
  expect(apart(stage.day, clockAt(game, uncover.at))).toBeLessThan(DAY_NEAR);
  expect(Math.abs(stage.sea - sea(uncover.at))).toBeLessThan(SEA_NEAR);
  expect(Math.abs(stage.time - uncover.time)).toBeLessThan(1e-3);
  // and over it a cover, a plain group, last in the picture: the pool
  // with its ten algae in it. Nothing in the picture hides it or moves: no
  // style, no class, no timed change
  expect(first.source.includes(COVER)).toBe(true);
  expect(first.source.split('pool-cover').length).toBe(2);
  expect(MOVING.test(first.source)).toBe(false);
  const cover = first.source.slice(first.source.indexOf(COVER));
  expect(cover.match(/<use href="#algae"/g)?.length).toBe(10);
  // where the shader reads the first dot, the colour that says so
  const at = STAGE.dotAt(0);
  expect(
    cover.endsWith(
      `<path d="M${at.x - 2.5} ${at.y - 2.5}h5v5h-5z" ` +
        `fill="${STAGE.hex(STAGE.COVERED)}"/></g></svg>`,
    ),
  ).toBe(true);
  expect(first.source.length).toBeLessThanOrEqual(131072);
  // ten algae cover little: the shader that declares least plays them
  expect(first.cover).toBe(0.5);
  // it is the same picture through the cover's time and after it. The
  // game takes the cover off, 2.2 seconds after the start: until then
  // the source is the first, from then on the picture under the cover,
  // letter for letter. Nothing else follows it, and the shader's file and
  // what it is told stay; the shader starts over on the new source all
  // the same, at the moment the picture says
  expectCoverTakenOff(game, first, NOW, NOW + 12000, true);
  const own = uncovered(first.source);
  expect(game.stageScene(NOW + 12000).source).toBe(own);
  // and it is told whether the pool is in bloom, which no picture of the
  // stage's own shows
  expect(first.isBlooming).toBe(false);
  poolOf(game).bloom = 1;
  expect(game.stageScene(NOW + 12100)).toEqual({
    ...first,
    source: own,
    isBlooming: true,
  });
  // (a bloom still gathering is none)
  poolOf(game).bloom = 0.99;
  expect(game.stageScene(NOW + 12200).isBlooming).toBe(false);
});

test('the stage starts under a cover again once left, or come back to', async () => {
  const game = await gameAt(NOW);
  const first = game.stageScene(NOW);
  expectCoverTakenOff(game, first, NOW, NOW + 6000);
  // switched away and back: a cover again, taken off after its time as
  // the first was
  game.leaveStage();
  const second = game.stageScene(NOW + 6200);
  expect(uncovered(second.source)).not.toBe(uncovered(first.source));
  expectCoverTakenOff(game, second, NOW + 6200, NOW + 12000);
  // unasked for a while: the app has started its GPU over
  const third = game.stageScene(NOW + 20000);
  expect(uncovered(third.source)).not.toBe(uncovered(second.source));
  expectCoverTakenOff(game, third, NOW + 20000, NOW + 26000);
  // and once more, to set the clock back while the cover is on
  const fourth = game.stageScene(NOW + 40000).source;
  expect(fourth.includes(COVER)).toBe(true);
  for (let at = NOW + 40100; at <= NOW + 42000; at += 100) {
    expect(game.stageScene(at).source).toBe(fourth);
  }
  game.tick(NOW + 42000);
  // a clock set back is no start: the picture stays, and its cover's time
  // counts from where the clock now is
  for (let at = NOW + 1000; at < NOW + 6000; at += 100) {
    if ((at - NOW) % 1000 === 0) {
      game.tick(at);
    }
    const source = at - (NOW + 1000) < UNCOVER_MS ? fourth : uncovered(fourth);
    expect(game.stageScene(at).source).toBe(source);
  }
  // then, most of a minute off what its shader plays, it is painted anew
  // for the clock as it now is, with no cover: its shader has drawn
  const fifth = game.stageScene(NOW + 6000).source;
  expect(fifth).not.toBe(uncovered(fourth));
  expect(fifth.includes(COVER)).toBe(false);
  expect(
    apart(stageOf(fifth).day, clockAt(game, NOW + 6000 + AHEAD_MS)),
  ).toBeLessThan(DAY_NEAR);
  for (let at = NOW + 6100; at <= NOW + 9000; at += 100) {
    expect(game.stageScene(at).source).toBe(fifth);
  }
  // set back again by a few seconds, it stays as it is, its cover off
  expect(game.stageScene(NOW + 4000).source).toBe(fifth);
});

test('a stage unasked for over half a second has been away and starts under a full cover; for half a second or less it has not', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  expectCoverTakenOff(game, first, NOW, NOW + 6000);
  const own = uncovered(first.source);
  // unasked for half a second to the millisecond: it showed all the while,
  // and its picture stays, its cover off
  let at = NOW + 6000 + AWAY_MS;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  // asked a little less often than twice a second, for minutes, as an app
  // held up might: one picture all the while, none painted for a clock
  // adrift, since each of those gaps is counted whole as time its shader
  // played
  const until = at + 3 * MINUTE;
  while (at < until) {
    at += AWAY_MS - 50;
    game.tick(at);
    expect(game.stageScene(at)).toEqual({...first, source: own});
  }
  // the app has been asking every 450 ms: a stage is away after two and a
  // half of the gaps it keeps, so a millisecond over half a second is no
  // longer one come back to, nor is a whole second
  at += AWAY_MS + 1;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  at += 1000;
  expect(game.stageScene(at)).toEqual({...first, source: own});
  // more than two and a half of its gaps: asks have been missed, as when
  // a session is switched from and back to. It starts over under a cover,
  // which says the moment it comes off and lasts its whole time from here
  at += 2000;
  const back = game.stageScene(at);
  expect(back.source.includes(COVER)).toBe(true);
  expect(uncovered(back.source)).not.toBe(own);
  const said = stageOf(uncovered(back.source));
  const clock = clockAt(game, at) + UNCOVER_MS / 1000;
  expect(Math.abs(said.time - wrapped(at + UNCOVER_MS))).toBeLessThan(1e-3);
  expect(apart(said.day, clock)).toBeLessThan(DAY_NEAR);
  expectCoverTakenOff(game, back, at, at + 6000);
});

test('a stage come back to while its first cover shows lies under a cover for its whole time from then', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  const first = game.stageScene(NOW);
  for (let at = NOW + 100; at <= NOW + 500; at += 100) {
    expect(game.stageScene(at)).toEqual(first);
  }
  // switched from half a second in, and back before the first cover's
  // time is over: the app starts a shader from nothing again, which takes
  // it as long as the first time
  const back = NOW + 500 + AWAY_MS + 1;
  expect(back - NOW).toBeLessThan(UNCOVER_MS);
  const again = game.stageScene(back);
  expect(again.source.includes(COVER)).toBe(true);
  // not the first picture with what was left of its cover's time: one
  // painted for the moment its own cover comes off, which its dots say
  expect(again.source).not.toBe(first.source);
  const said = stageOf(uncovered(again.source));
  const clock = clockAt(game, back) + UNCOVER_MS / 1000;
  expect(Math.abs(said.time - wrapped(back + UNCOVER_MS))).toBeLessThan(1e-3);
  expect(apart(said.day, clock)).toBeLessThan(DAY_NEAR);
  // the cover is on through the moment the first one would have gone at,
  // and comes off its whole time after the come-back
  expectCoverTakenOff(game, again, back, back + 6000);
});

test('sessions gone through quickly: each time the stage shows again it starts under a full cover', async () => {
  // a visit that starts at `at`: the picture handed lies under a cover,
  // never the bare one with the den, is none handed before, and says the
  // moment its own cover comes off, its whole time after the visit starts
  const seen = new Set<string>();
  const startsCovered = (game: Game, at: number): Scene => {
    const start = game.stageScene(at);
    expect(start.source.includes(COVER)).toBe(true);
    expect(seen.has(start.source)).toBe(false);
    seen.add(start.source);
    const said = stageOf(uncovered(start.source));
    expect(Math.abs(said.time - wrapped(at + UNCOVER_MS))).toBeLessThan(1e-3);
    return start;
  };
  const game = await gameAt(NOW);
  game.tick(NOW);
  // shown for a third of a second, then another session for a second and
  // a half, over and over: each visit starts a shader from nothing, and
  // each cover's time starts with its visit
  let at = NOW;
  for (let visit = 0; visit < 8; visit++) {
    const start = startsCovered(game, at);
    for (let part = 1; part <= 3; part++) {
      expect(game.stageScene(at + part * 100)).toEqual(start);
    }
    at += 300 + 1500;
  }
  // and the one stayed on at last loses its cover after its time
  const last = game.stageScene(at);
  expectCoverTakenOff(game, last, at, at + 6000);

  // two sessions flipped between every six tenths of a second: each shows
  // for that long, asked ten times a second, and is hidden for as long,
  // not asked. Every visit of either starts under a cover of its own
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
  // the one switched to last and stayed on loses its cover its whole time
  // after that visit began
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
  // hidden, it is not asked; shown again, the app starts its shader from
  // nothing, with over a second of the first cover's time still to go
  const back = NOW + 1000 + 700;
  expect(back - NOW).toBeLessThan(UNCOVER_MS);
  const again = game.stageScene(back);
  expect(again.source).not.toBe(first.source);
  const said = stageOf(uncovered(again.source));
  expect(Math.abs(said.time - wrapped(back + UNCOVER_MS))).toBeLessThan(1e-3);
  // under its cover through the moment the first would have gone at, and
  // for the cover's whole time from the come-back
  expectCoverTakenOff(game, again, back, back + 6000);
});

test('a stage whose creatures come to cover more starts another shader, under a cover', async () => {
  const game = await gameAt(NOW);
  for (let at = NOW; at <= NOW + 6000; at += 100) {
    game.stageScene(at);
  }
  const small = game.stageScene(NOW + 6100);
  expect(small.cover).toBe(0.5);
  // a crowd of the largest comes, and is painted once it has held a moment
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
  // another file plays it: until that shader first draws the app shows the
  // picture alone, so it has a cover as a first picture has
  expect(scene.cover).toBeGreaterThan(0.5);
  expect(scene.source.includes(COVER)).toBe(true);
  expect(scene.source.length).toBeLessThanOrEqual(131072);
  expect(uncovered(scene.source).length).toBeLessThanOrEqual(120000);
  // its shader starts over as its cover is taken off, as the first one's
  // does: its dots say that moment, not a second on from the paint
  const restart = stageOf(uncovered(scene.source));
  const clock = clockAt(game, at) + UNCOVER_MS / 1000;
  expect(Math.abs(restart.time - wrapped(at + UNCOVER_MS))).toBeLessThan(1e-3);
  expect(apart(restart.day, clock)).toBeLessThan(DAY_NEAR);
  // its cover is taken off after its time too, and the file plays on
  expectCoverTakenOff(game, scene, at, at + 6000);
  at += 6000;
  const larger = game.stageScene(at);
  expect(larger.source).toBe(uncovered(scene.source));
  // fewer again: the file that plays stays, and the picture has no cover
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
  expect(MOVING.test(fewer.source)).toBe(false);
  // a picture with no cover is handed as it is, however long
  for (const end = at + 8000; at <= end; at += 100) {
    expect(game.stageScene(at)).toEqual(fewer);
  }
});

test('a full pool with residents, by night, starts under a cover that fits with its creatures in it', async () => {
  for (const hab of ['tide', 'reef']) {
    // eleven at night by the player's clock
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
    // the app takes no longer a source; the stage's own picture is no
    // plainer for its cover, and leaves it little room
    expect(source.length).toBeLessThanOrEqual(131072);
    const own = uncovered(source);
    expect(own.length).toBeGreaterThan(110000);
    expect(own.length).toBeLessThanOrEqual(120000);
    // the night lies over it, and the creatures stand in it: all of them
    // but the smallest
    const cover = source.slice(source.indexOf(COVER));
    expect(cover.includes('fill="#08103e')).toBe(true);
    const stamps = cover.match(/<use href="#(?!pool-)/g)?.length ?? 0;
    expect(stamps).toBeGreaterThan(50);
    // and it holds, its cover taken off after its time, as any picture
    // the stage starts on
    expectCoverTakenOff(game, scene, NOW, NOW + 8000, true);
  }
});

test('a creature that joins while the cover shows waits for it to go', async () => {
  const game = await gameAt(NOW);
  const first = game.stageScene(NOW).source;
  expect(first.includes(COVER)).toBe(true);
  // it joins at once: no picture follows the first for five seconds, longer
  // than its cover lasts, since a picture with no cover under a shader
  // that has not yet drawn would show the den. The first loses its cover
  // meanwhile, taken off after its 2.2 seconds, and is the same picture
  // under it
  (game as any).session.state.counts.algae = 14;
  for (let at = NOW + 100; at < NOW + 5000; at += 100) {
    const source = at - NOW < UNCOVER_MS ? first : uncovered(first);
    expect(game.stageScene(at).source).toBe(source);
  }
  const scene = game.stageScene(NOW + 5000);
  expect(scene.source).not.toBe(uncovered(first));
  expect(scene.source.includes(COVER)).toBe(false);
  expect(stageOf(scene.source).creatures.length).toBe(14);
  expect(game.stageScene(NOW + 5100).source).toBe(scene.source);
  // with no cover, it is painted a second on from its paint, not as far
  // on as a covered one
  expect(
    Math.abs(stageOf(scene.source).time - wrapped(NOW + 5000 + AHEAD_MS)),
  ).toBeLessThan(1e-3);
});

test("residents' meals are told by the picture's dots, and a meal paints no picture", async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const [walker, swimmer] = pool.res.list;
  const start = game.stagePicture(NOW);
  const began: number = pool.res.t;
  expect(start.includes(COVER)).toBe(true);
  // the picture is painted for the moment its cover comes off, and says
  // each resident's bites from then: when the first falls, how far apart
  // they are, how many keep that beat, who eats and which two it takes
  const told = mealsOf(start);
  const every = [R.mealSeconds(walker), R.mealSeconds(swimmer)];
  expect([...told.keys()].sort()).toEqual([...every].sort());
  const [walks, swims] = every.map(seconds => told.get(seconds));
  const lead = UNCOVER_MS / 1000;
  expect(Math.abs(walks.first - (30 - lead))).toBeLessThan(BITE_NEAR);
  expect(Math.abs(swims.first - (40 - lead))).toBeLessThan(BITE_NEAR);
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
  // before the meals, through both and long after, the stage is asked ten
  // times a second and hands one picture: the shader plays the meals
  const before = askedFrom(game, NOW, NOW + 29000);
  expect(walker.ate).toBe(null);
  const through = askedFrom(game, NOW + 29100, NOW + 45000);
  // the pool's own bites fell when the dots said they would
  expect(Math.abs(walker.ate.at - began - 30)).toBeLessThan(1e-6);
  expect(Math.abs(swimmer.ate.at - began - 40)).toBeLessThan(1e-6);
  const after = askedFrom(game, NOW + 45100, NOW + 4 * MINUTE);
  expect(before).toEqual(new Set([uncovered(start)]));
  expect(through).toEqual(before);
  expect(after).toEqual(before);
  expect(pool.counts.barnacle + pool.counts.snail).toBe(2 * R.SPARE + 30 - 1);
  // as the shader reads them: on its way a little before the bite, at its
  // prey at the bite, the next bite one beat on and of the other prey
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
  // a creature bought as the swimmer sets off: the picture painted for it
  // a moment later says the same bite, now just past, so that the swimmer
  // is on its way home in it and not back in its place at a blink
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
  const moment = (painted - NOW + AHEAD_MS) / 1000;
  expect(swims.first).toBeLessThan(0);
  expect(Math.abs(moment + swims.first - 40)).toBeLessThan(BITE_NEAR);
  // and the walker's next, most of a beat on
  const walks = mealsOf(source).get(R.mealSeconds(pool.res.list[0]));
  expect(Math.abs(moment + walks.first - 330)).toBeLessThan(BITE_NEAR);
  // nobody sits here a while; back, the stage starts under a cover, and
  // its picture says the bites from the moment the cover comes off
  askedFrom(game, painted + 100, NOW + 60000);
  const back = NOW + 5 * MINUTE;
  const again = game.stageScene(back).source;
  expect(again.includes(COVER)).toBe(true);
  const next = mealsOf(again);
  // (the residents ate a part of the time away, so their next bites are
  // where the pool now has them)
  const lead = UNCOVER_MS / 1000;
  expect(pool.wall).toBe(back);
  for (const resident of pool.res.list) {
    const meal = next.get(R.mealSeconds(resident));
    expect(Math.abs(meal.first + lead - resident.mealIn)).toBeLessThan(
      BITE_NEAR,
    );
  }
});

test('a resident that comes to make do with the other food gets a picture whose dots name that food', async () => {
  const game = await eatingAt(30, 40);
  const pool = poolOf(game);
  const [walker, swimmer] = pool.res.list;
  // one goby to spare: the swimmer's next bite is its last of its own food
  pool.counts.goby = R.SPARE + 1;
  const start = game.stagePicture(NOW);
  /** The kind of drawing a resident's dots name as its prey. */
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
  // it bites, and the pool has no goby left to spare: one new picture,
  // soon, in which both of its prey are of the food it makes do with, as
  // the card says and the other pictures show
  const then = [...askedFrom(game, NOW + 40000, NOW + 50000)];
  expect(R.isMakingDo(pool, swimmer)).toBe(true);
  expect(R.mealFor(pool, swimmer)).toBe(R.mealFor(pool, walker));
  expect(then.length).toBe(2);
  expect(then[0]).toBe(uncovered(start));
  const told = mealsOf(then[1]!).get(R.mealSeconds(swimmer));
  expect(told.first).toBeGreaterThan(0);
  expect(preyOf(then[1]!, swimmer)).toEqual(shells);
  expect(preyOf(then[1]!, walker)).toEqual(shells);
  // and none after, bite upon bite
  const after = askedFrom(game, NOW + 50100, NOW + 11 * MINUTE);
  expect(after).toEqual(new Set([then[1]]));
  // gobies bought: its own food again, and a picture that says so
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
  // kept lean: a new picture, whose bites are twice as far apart
  game.setResidentPortion('r1', 'lean');
  const lean = [...askedFrom(game, NOW + 10100, NOW + 20000)].pop()!;
  const beat = R.MEAL_SECONDS[2]! * R.LEAN_EVERY;
  expect(R.mealSeconds(swimmer)).toBe(beat);
  expect(mealsOf(lean).has(beat)).toBe(true);
  // nothing to spare for either: both sleep, and no meal is told
  Object.assign(pool.counts, {barnacle: R.SPARE, snail: R.SPARE, goby: 3});
  const asleep = [...askedFrom(game, NOW + 20100, NOW + 2 * MINUTE)].pop()!;
  expect(R.isAsleep(pool, walker) && R.isAsleep(pool, swimmer)).toBe(true);
  expect(mealsOf(asleep).size).toBe(0);
  // fish to spare again: the swimmer wakes, and the walker makes do with
  // them too
  pool.counts.goby = R.SPARE + 30;
  const awake = [
    ...askedFrom(game, NOW + 2 * MINUTE + 100, NOW + 3 * MINUTE),
  ].pop()!;
  expect(mealsOf(awake).size).toBe(2);
  // grown enough to molt, it eats no more
  walker.growth = R.need(walker);
  const ready = [
    ...askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 4 * MINUTE),
  ].pop()!;
  expect([...mealsOf(ready).keys()]).toEqual([beat]);
});

test('an app slow to take up a new picture is not taken for a stage come back to', async () => {
  // the app parses a new picture and starts a shader on it before it asks
  // again: here that takes eight tenths of a second, over the half second
  // a steady stage may go unasked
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
  // its first picture under a cover, and the same without it: no more
  expect(sources.length).toBe(2);
  expect(uncovered(sources[0] as string)).toBe(sources[1] as string);
  // and once the asks have come close together again, half a second
  // unasked is a stage come back to, as before
  const back = game.stageScene(at + 600).source;
  expect(back).not.toBe(last);
  expect(uncovered(back)).not.toBe(back);
});

test('the app asks twice a second, as it was measured to: the stage keeps its one picture and its shader plays', async () => {
  // measured in the desktop app (0.6.3): 21 asks in ten seconds, the gaps
  // 510 to 570 ms, each just over the half second
  const game = await gameAt(NOW);
  const sources: string[] = [];
  let at = NOW;
  for (let i = 0; i < 1200; i++) {
    game.tick(at);
    const {source} = game.stageScene(at);
    if (source !== sources[sources.length - 1]) {
      sources.push(source);
    }
    at += 510 + ((i * 37) % 61);
  }
  // ten minutes: the picture under its cover and the same without it, and
  // none painted for a clock adrift, each gap counted whole as played
  expect(sources.length).toBe(2);
  expect(uncovered(sources[0] as string)).toBe(sources[1] as string);
  // a session switched from for a second and a half is one come back to
  const back = game.stageScene(at + 1500).source;
  expect(back.includes(COVER)).toBe(true);
  expect(sources.includes(back)).toBe(false);
});
