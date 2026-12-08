import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import * as sim from '../src/domain/sim.js';

const NOW = 1e12;

/** A game over a pool of ten algae, with nutrients to buy more. */
async function gameAt(now: number): Promise<Game> {
  const st = sim.newState(now);
  st.counts.algae = 10;
  st.n = 1e9;
  st.last = now;
  let save: unknown = {st, lang: 'en', by: 'closed', passing: null};
  let version = 1;
  const store: SaveStore = {
    async read() {
      return {save: JSON.parse(JSON.stringify(save)), version};
    },
    async write(next) {
      save = JSON.parse(JSON.stringify(next));
      version++;
      return {isKept: true, version};
    },
  };
  const game = new Game(store, store);
  await game.load(now);
  return game;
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
