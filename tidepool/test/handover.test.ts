import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';

const NOW = 1e12;

/** A store nobody else writes to. */
function storeAlone(): SaveStore {
  let save: unknown = null;
  let version = 0;
  return {
    async read() {
      return {save: JSON.parse(JSON.stringify(save)), version};
    },
    async write(next) {
      save = JSON.parse(JSON.stringify(next));
      return {isKept: true, version: ++version};
    },
  };
}

async function gameAt(now: number): Promise<Game> {
  const store = storeAlone();
  const game = new Game(store, store);
  await game.load(now);
  return game;
}

/** Makes the pool look different: one more alga is one more in the picture. */
function grow(game: Game): void {
  game.session.state.counts.algae++;
}

test('a pool that looks new loads beside the old picture, then takes over', async () => {
  const game = await gameAt(NOW);
  const [first, none] = game.panePictures(NOW);
  expect(first?.source.startsWith('<svg')).toBe(true);
  expect(none).toBe(null);
  // while nothing changes, the very same picture: the app keeps its frame
  expect(game.panePictures(NOW + 1000)[0]).toBe(first);

  grow(game);
  const [under, over] = game.panePictures(NOW + 2000);
  expect(under).toBe(first);
  expect(over?.source).not.toBe(first?.source);
  // both stay while the new one loads
  expect(game.panePictures(NOW + 3000)).toEqual([under, over]);
  expect(game.panePictures(NOW + 3500)).toEqual([null, over]);
  expect(game.panePictures(NOW + 4500)).toEqual([null, over]);
});

test('a change made during a handover is painted the moment it ends', async () => {
  const game = await gameAt(NOW);
  const [first] = game.panePictures(NOW);
  grow(game);
  const second = game.panePictures(NOW + 1000)[1];
  grow(game);
  // not yet: the place under is still the first picture's
  expect(game.panePictures(NOW + 2000)).toEqual([first, second]);
  const [third, still] = game.panePictures(NOW + 2500);
  expect(still).toBe(second);
  expect(third).not.toBe(first);
  expect(third?.key).not.toBe(second?.key);
  expect(game.panePictures(NOW + 4000)).toEqual([third, null]);
});

test('a pane opened again starts from the pool as it is', async () => {
  const game = await gameAt(NOW);
  game.panePictures(NOW);
  grow(game);
  const old = game.panePictures(NOW + 1000)[1];
  game.panePictures(NOW + 3000);
  // an hour shut, and the pool has changed meanwhile
  grow(game);
  const shown = game.panePictures(NOW + 3600 * 1000);
  expect(shown.filter(Boolean).length).toBe(1);
  expect(shown.includes(old)).toBe(false);
});

test('the name read out follows the language, by a handover too', async () => {
  const game = await gameAt(NOW);
  const [first] = game.panePictures(NOW);
  game.toggleLanguage();
  const [under, over] = game.panePictures(NOW + 1000);
  expect(under).toBe(first);
  expect(over?.alt).not.toBe(first?.alt);
});
