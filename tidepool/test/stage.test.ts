import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import {
  castKey,
  poolPicture,
  wantsIn,
} from '../src/adapter/claude/pool_picture.js';
import * as STAGE from '../src/adapter/claude/stage.js';
import * as sim from '../src/domain/sim.js';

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

/** A game over a pool of ten algae, with nutrients to buy more. */
async function gameAt(now: number, store = storeAt(now)): Promise<Game> {
  const game = new Game(store, storeAt(now));
  await game.load(now);
  return game;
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
 */
function askedFrom(game: Game, from: number, to: number): Set<string> {
  const pictures = new Set<string>();
  for (let at = from; at <= to; at += 100) {
    if ((at - from) % 1000 === 0) {
      game.tick(at);
    }
    pictures.add(game.stagePicture(at));
  }
  return pictures;
}

/** The pool behind a game, as its tests may reach it. */
function poolOf(game: Game): any {
  return (game as any).session.state;
}

const MINUTE = 60 * 1000;

test('the stage keeps its picture while its creatures look the same', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  const tides = poolOf(game).tides;
  // asked for most of an hour, through every tide and the night of many
  // days, and through a bloom, the picture holds: the GPU draws all of that
  expect(askedFrom(game, NOW, NOW + 30 * MINUTE)).toEqual(new Set([first]));
  expect(poolOf(game).tides).toBeGreaterThan(tides + 15);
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
  const first = game.stagePicture(NOW);
  askedFrom(game, NOW, NOW + 2000);
  // the pool's clock jumps, as a save taken up or a spring tide moves it:
  // the picture holds until it has been up a while, then is painted once
  poolOf(game).tideT += 30;
  expect(askedFrom(game, NOW + 2100, NOW + 4900)).toEqual(new Set([first]));
  const after = askedFrom(game, NOW + 5000, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  // another jump soon after waits a minute from that
  poolOf(game).tideT += 30;
  expect(askedFrom(game, NOW + 20100, NOW + 64900)).toEqual(new Set([second]));
  const last = askedFrom(game, NOW + 65000, NOW + 80000);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
  // a few seconds apart is left alone
  const [third] = [...last];
  poolOf(game).tideT -= 6;
  expect(askedFrom(game, NOW + 80100, NOW + 4 * MINUTE)).toEqual(
    new Set([third]),
  );
});

test('a pool whose clock has fallen back is painted anew too, past a few seconds', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  askedFrom(game, NOW, NOW + 10000);
  // the clock falls back, as a pool started over does
  poolOf(game).tideT -= 30;
  const after = askedFrom(game, NOW + 10100, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
  const [second] = [...after];
  // seven seconds apart is left alone, however long
  poolOf(game).tideT += 7;
  expect(askedFrom(game, NOW + 20100, NOW + 3 * MINUTE)).toEqual(
    new Set([second]),
  );
  // nine is not
  poolOf(game).tideT += 2;
  const last = askedFrom(game, NOW + 3 * MINUTE + 100, NOW + 4 * MINUTE);
  expect(last.size).toBe(1);
  expect(last.has(second)).toBe(false);
});

test("the stage's picture says the pool's clock and the painter's, a second on", async () => {
  const game = await gameAt(NOW);
  poolOf(game).tideT = 123.25;
  game.tick(NOW);
  // between two passes of time: what has gone by since the last counts
  const at = NOW + 400;
  const stage = stageOf(game.stagePicture(at));
  const clock = poolOf(game).tideT + 0.4 + 1;
  expect(Math.abs(stage.clock - clock)).toBeLessThan(1e-4);
  expect(Math.abs(stage.time - wrapped(at + 1000))).toBeLessThan(1e-3);
  // and so again in the picture painted for a clock that has jumped
  askedFrom(game, NOW + 1000, NOW + 9000);
  const before = game.stagePicture(NOW + 9000);
  poolOf(game).tideT += 100;
  let moment = NOW + 9000;
  let jumped = before;
  while (jumped === before && moment < NOW + 20000) {
    moment += 100;
    jumped = game.stagePicture(moment);
  }
  expect(jumped).not.toBe(before);
  const later = stageOf(jumped);
  // (time last passed for the pool at NOW + 9000)
  const then = poolOf(game).tideT + (moment - (NOW + 9000)) / 1000 + 1;
  expect(Math.abs(later.clock - (then % STAGE.DAY))).toBeLessThan(1e-4);
  expect(Math.abs(later.time - wrapped(moment + 1000))).toBeLessThan(1e-3);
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
  const from = poolOf(here.game).tideT;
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
      pictures.add(here.game.stagePicture(now));
    }
  }
  // the pool's clock ran as the wall's did, to within a pass or two
  const ran = poolOf(here.game).tideT - from;
  expect(seconds - ran).toBeLessThan(3);
  expect(seconds - ran).toBeGreaterThan(-3);
  expect(pictures.size).toBe(1);
});

test('what is done between two passes of time tells what that time brought at the next', async () => {
  const game = await gameAt(NOW);
  game.tick(NOW);
  // the tide is about to come in: the time let pass ahead of what is done
  // brings it in, and the next pass tells of it
  poolOf(game).tideT = sim.TIDE_HIGH_FROM - 0.5;
  expect(sim.isHighTide(poolOf(game))).toBe(false);
  expect(await game.play(() => {}, NOW + 600)).toBe(true);
  expect(sim.isHighTide(poolOf(game))).toBe(true);
  const into = () => poolOf(game).tideT - sim.TIDE_HIGH_FROM;
  expect(Math.abs(into() - 0.1)).toBeLessThan(1e-6);
  const told = game.tick(NOW + 1000).map(notice => notice.text);
  expect(told.some(text => text.startsWith('The tide is in'))).toBe(true);
  expect(Math.abs(into() - 0.5)).toBeLessThan(1e-6);
  // once
  const again = game.tick(NOW + 2000).map(notice => notice.text);
  expect(again.some(text => text.startsWith('The tide is in'))).toBe(false);
});

test('a stage come back to after time away warms up again, and then holds', async () => {
  const game = await gameAt(NOW);
  const scenes = (from: number, to: number) => {
    const sources = new Set<string>();
    for (let at = from; at <= to; at += 100) {
      if ((at - from) % 1000 === 0) {
        game.tick(at);
      }
      const scene = game.stageScene(at);
      if (!scene.isWarming) {
        sources.add(scene.source);
      }
    }
    return sources;
  };
  expect(scenes(NOW, NOW + 20000).size).toBe(1);
  // nobody sat here for a while: the pool's clock did not run on with the
  // wall's. The stage starts over, and its own picture, painted for the
  // pool's clock as it now is, is not painted again for that
  const back = NOW + 20000 + 70 * 1000;
  expect(game.stageScene(back).isWarming).toBe(true);
  expect(scenes(back + 100, back + 3 * MINUTE).size).toBe(1);
});

test('a clock set back alone makes no new picture', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  askedFrom(game, NOW, NOW + 30000);
  const back = NOW - 60 * MINUTE;
  expect(askedFrom(game, back, back + 2 * MINUTE)).toEqual(new Set([first]));
});

test('the oyster is in the picture: the first pearl paints it, more do not', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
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
  const hungry = game.stagePicture(NOW);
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
  const first = game.stagePicture(NOW);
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
  expect(askedFrom(game, NOW + 10100, NOW + 45000)).toEqual(new Set([first]));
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
      clock: poolOf(game).tideT + 1,
      wants,
    });
  game.tick(NOW + 46000);
  expect(game.stagePicture(NOW + 46000)).toBe(first);
  game.tick(NOW + 48000);
  const withOyster = game.stagePicture(NOW + 48000);
  expect(withOyster).not.toBe(first);
  expect(painted(NOW + 48000, 'crab')).not.toBe(
    painted(NOW + 48000, hungriest),
  );
  expect(withOyster).toBe(painted(NOW + 48000, 'crab'));
  // hungrier by more than the margin, the barnacles take it, after the
  // moment a want waits
  while (fed('barnacle') > fed('crab') - 0.1) {
    counts.algae--;
  }
  expect(fed('barnacle')).toBeGreaterThan(fed('crab') - 0.2);
  expect(castKey(session)).toBe(cast.replace('|false|', '|true|'));
  expect(askedFrom(game, NOW + 48100, NOW + 57000)).toEqual(
    new Set([withOyster]),
  );
  const after = askedFrom(game, NOW + 59000, NOW + 90000);
  expect(after.size).toBe(1);
  expect(after.has(withOyster)).toBe(false);
  expect((game as any).stage.wants).toBe(hungriest);
});

test('a kind shown fewer, as after a meal, waits minutes, and the meals of a while make one picture', async () => {
  const game = await gameAt(NOW);
  const counts = poolOf(game).counts;
  const first = game.stagePicture(NOW);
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
  expect(game.stageScene(NOW + 3 * span).source).toBe(first);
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
  const first = game.stagePicture(NOW);
  askedFrom(game, NOW, NOW + 10000);
  game.buy('algae');
  // the picture holds a moment, so that a run of purchases makes one picture
  expect(askedFrom(game, NOW + 10100, NOW + 11500)).toEqual(new Set([first]));
  const after = askedFrom(game, NOW + 11600, NOW + 20000);
  expect(after.size).toBe(1);
  expect(after.has(first)).toBe(false);
});

test('a stage come back to shows its creatures as they are at once', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  game.buy('algae');
  // unasked for a while, then asked again: a new picture straight away
  const back = game.stagePicture(NOW + 10000);
  expect(back).not.toBe(first);
  expect(askedFrom(game, NOW + 10000, NOW + 20000)).toEqual(new Set([back]));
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
  const first = game.stagePicture(NOW);
  askedFrom(game, NOW, NOW + 10000);
  // a creature comes, and while it waits to be painted the clock goes back
  game.buy('algae');
  askedFrom(game, NOW + 10100, NOW + 10500);
  const back = NOW - 60 * 60 * 1000;
  const after = askedFrom(game, back, back + 9000);
  expect(after.size).toBe(2);
  expect([...after][0]).toBe(first);
  // and that is all: its clock, set back with it, makes no other
  const [, second] = [...after];
  expect(askedFrom(game, back + 9100, back + 2 * MINUTE)).toEqual(
    new Set([second]),
  );
});

test('the stage starts on a plain picture of the pool, then shows its own', async () => {
  const game = await gameAt(NOW);
  const first = game.stageScene(NOW);
  expect(first.isWarming).toBe(true);
  // a plain picture: its creatures in it, and no den
  expect(first.source.includes('#25c871')).toBe(false);
  expect(first.source).toBe(game.backdropPicture(NOW));
  // it holds still while the shader warms up
  for (let at = NOW + 100; at < NOW + 5000; at += 100) {
    expect(game.stageScene(at)).toEqual(first);
  }
  // and it is told whether the pool is in bloom, which no picture shows
  expect(first.isBlooming).toBe(false);
  poolOf(game).bloom = 1;
  expect(game.stageScene(NOW + 4900)).toEqual({...first, isBlooming: true});
  // (a bloom still gathering is none)
  poolOf(game).bloom = 0.99;
  expect(game.stageScene(NOW + 4900).isBlooming).toBe(false);
  poolOf(game).bloom = 0;
  // ten algae cover little: the shader that declares least plays them
  expect(first.cover).toBe(0.5);
  const own = game.stageScene(NOW + 5000);
  expect(own.isWarming).toBe(false);
  expect(own.source.includes('fill="#25c871"')).toBe(true);
  expect(own.source.includes('<style>')).toBe(false);
  expect(own.source.length).toBeLessThanOrEqual(120000);
  expect(game.stageScene(NOW + 5100)).toEqual(own);
});

test('the stage warms up again once left, or come back to', async () => {
  const game = await gameAt(NOW);
  for (let at = NOW; at <= NOW + 6000; at += 100) {
    game.stageScene(at);
  }
  expect(game.stageScene(NOW + 6100).isWarming).toBe(false);
  // switched away and back
  game.leaveStage();
  expect(game.stageScene(NOW + 6200).isWarming).toBe(true);
  for (let at = NOW + 6300; at <= NOW + 12000; at += 100) {
    game.stageScene(at);
  }
  expect(game.stageScene(NOW + 12100).isWarming).toBe(false);
  // unasked for a while: the app has started its GPU over
  expect(game.stageScene(NOW + 20000).isWarming).toBe(true);
  // a clock set back during the warm-up keeps what of it has passed
  for (let at = NOW + 20100; at <= NOW + 22000; at += 100) {
    game.stageScene(at);
  }
  expect(game.stageScene(NOW + 1000).isWarming).toBe(true);
  for (let at = NOW + 1100; at < NOW + 4000; at += 100) {
    expect(game.stageScene(at).isWarming).toBe(true);
  }
  const live = game.stageScene(NOW + 4000);
  expect(live.isWarming).toBe(false);
  // and one set back once it is done keeps the stage as it is
  for (let at = NOW + 4100; at <= NOW + 9000; at += 100) {
    game.stageScene(at);
  }
  const back = game.stageScene(NOW + 2000);
  expect(back.isWarming).toBe(false);
  expect(back.source).toBe(live.source);
});

test('a stage whose creatures come to cover more warms up again under another shader', async () => {
  const game = await gameAt(NOW);
  for (let at = NOW; at <= NOW + 6000; at += 100) {
    game.stageScene(at);
  }
  expect(game.stageScene(NOW + 6100)).toMatchObject({
    isWarming: false,
    cover: 0.5,
  });
  // a crowd of the largest comes, and is painted once it has held a moment
  const st = (game as any).session.state;
  st.level = 30;
  for (const species of sim.speciesOf(st)) {
    st.counts[species.id] = 99;
  }
  let scene = game.stageScene(NOW + 6200);
  for (let at = NOW + 6300; at <= NOW + 14000 && !scene.isWarming; at += 100) {
    scene = game.stageScene(at);
  }
  expect(scene.isWarming).toBe(true);
  expect(scene.cover).toBeGreaterThan(0.5);
  expect(scene.source.includes('#25c871')).toBe(false);
});

test('the stage starts its own picture on the pool as it is once the warm-up is over', async () => {
  const game = await gameAt(NOW);
  expect(game.stageScene(NOW).isWarming).toBe(true);
  const painted = (game as any).stage.source;
  // a creature joins while the plain picture shows
  (game as any).session.state.counts.algae = 14;
  for (let at = NOW + 100; at < NOW + 5000; at += 100) {
    game.stageScene(at);
  }
  const scene = game.stageScene(NOW + 5000);
  expect(scene.isWarming).toBe(false);
  expect(scene.source === painted).toBe(false);
  expect(game.stageScene(NOW + 5100).source).toBe(scene.source);
});
