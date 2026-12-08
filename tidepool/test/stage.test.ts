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

/** The stage asked ten times a second, as the backdrop's clock does. */
function askedFrom(game: Game, from: number, to: number): Set<string> {
  const pictures = new Set<string>();
  for (let at = from; at <= to; at += 100) {
    pictures.add(game.stagePicture(at));
  }
  return pictures;
}

test('the stage keeps its picture while its creatures look the same', async () => {
  const game = await gameAt(NOW);
  const first = game.stagePicture(NOW);
  // asked for four minutes, the picture holds
  expect(askedFrom(game, NOW, NOW + 4 * 60 * 1000)).toEqual(new Set([first]));
  // after a few minutes it is painted anew, once
  const later = askedFrom(
    game,
    NOW + 5 * 60 * 1000,
    NOW + 5 * 60 * 1000 + 3000,
  );
  expect(later.size).toBe(1);
  expect(later.has(first)).toBe(false);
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
