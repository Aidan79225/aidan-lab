import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import * as sim from '../src/domain/sim.js';

/** A store in memory, as every session of one computer shares it. */
function sharedStore() {
  let save: unknown = null;
  let version = 0;
  const store: SaveStore = {
    async read() {
      return {save: JSON.parse(JSON.stringify(save)), version};
    },
    async write(next, over) {
      const isKept = over === version;
      if (isKept) {
        save = JSON.parse(JSON.stringify(next));
        version++;
      }
      return {isKept, version};
    },
  };
  return {
    store,
    put(next: unknown) {
      save = next;
      version++;
    },
    get nutrients(): number {
      return (save as {st: {n: number}}).st.n;
    },
  };
}

const HOUR = 3600 * 1000;
const NOW = 1e12;

/** A pool of ten algae, last saved at `last` by a session long closed. */
function poolLeftAt(last: number) {
  const st = sim.newState(last);
  st.counts.algae = 10;
  st.n = 0;
  st.last = last;
  return {st, lang: 'en', by: 'closed', passing: null};
}

/** One session, as the wiring starts it and then lets a second pass. */
function sessionAt(shared: ReturnType<typeof sharedStore>) {
  const game = new Game(shared.store, shared.store);
  return {
    game,
    async start(now: number) {
      await game.load(now);
      await game.save(now);
      return game.takeReturn();
    },
    async pass(now: number) {
      await game.sync(now);
      game.tick(now);
      if (game.takeNews()) {
        await game.save(now);
      }
      return game.takeReturn();
    },
  };
}

test('time away is paid once and told once, however many sessions', async () => {
  // three hours with no session: the one that starts pays, and tells
  const shared = sharedStore();
  shared.put(poolLeftAt(NOW - 3 * HOUR));
  const paid = sim.offline(poolLeftAt(0).st, 3 * 3600);
  const first = sessionAt(shared);
  const told = await first.start(NOW);
  expect(told.length).toBe(1);
  expect(told[0]!.text).toBe(
    'You were away for 3h 0m. The pool gathered ' +
      sim.fmt(paid) +
      ' nutrients meanwhile.',
  );
  expect(shared.nutrients).toBe(paid);
  // a session that starts seconds later sits down beside it: nothing is
  // paid over again, and no absence is spoken of
  const second = sessionAt(shared);
  expect(await second.start(NOW + 5000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
  expect(await first.pass(NOW + 6000)).toEqual([]);
  expect(await second.pass(NOW + 7000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
});

test('two sessions starting at once: one tells, the pool is paid once', async () => {
  const shared = sharedStore();
  shared.put(poolLeftAt(NOW - 3 * HOUR));
  const paid = sim.offline(poolLeftAt(0).st, 3 * 3600);
  const first = sessionAt(shared);
  const second = sessionAt(shared);
  // both read the old save before either has saved
  await first.game.load(NOW);
  await second.game.load(NOW);
  expect(await first.game.save(NOW)).toBe(true);
  expect(await second.game.save(NOW)).toBe(false);
  expect(first.game.takeReturn().length).toBe(1);
  expect(second.game.takeReturn()).toEqual([]);
  // the second takes up the first's pool, and still has nothing to tell
  expect(await second.pass(NOW + 1000)).toEqual([]);
  expect(await first.pass(NOW + 2000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
  expect(first.game.takeReturn()).toEqual([]);
});

test('sessions left open while the computer slept: paid and told once', async () => {
  const shared = sharedStore();
  shared.put(poolLeftAt(NOW - 1000));
  const first = sessionAt(shared);
  const second = sessionAt(shared);
  expect(await first.start(NOW)).toEqual([]);
  expect(await second.start(NOW + 1000)).toEqual([]);
  expect(await first.pass(NOW + 2000)).toEqual([]);
  expect(await second.pass(NOW + 3000)).toEqual([]);
  const before = shared.nutrients;
  // two hours later both clocks start again, and the first to pass pays
  const woke = NOW + 2 * HOUR;
  const told = await second.pass(woke);
  expect(told.length).toBe(1);
  expect(told[0]!.text).toContain('You were away for 1h 59m.');
  const paid = shared.nutrients - before;
  expect(paid).toBeGreaterThan(0);
  expect(await first.pass(woke + 500)).toEqual([]);
  expect(await second.pass(woke + 1000)).toEqual([]);
  expect(shared.nutrients - before - paid).toBeLessThan(paid / 100);
  // and where both paid before either saved, only the kept one tells
  const later = woke + 2 * HOUR;
  first.game.tick(later);
  second.game.tick(later);
  expect(await second.game.save(later)).toBe(true);
  expect(await first.game.save(later)).toBe(false);
  expect(second.game.takeReturn().length).toBe(1);
  expect(await first.pass(later + 1000)).toEqual([]);
  expect(first.game.takeReturn()).toEqual([]);
});

test('a session stalled alone is not away while another plays on', async () => {
  const shared = sharedStore();
  shared.put(poolLeftAt(NOW - 1000));
  const stalled = sessionAt(shared);
  const playing = sessionAt(shared);
  await stalled.start(NOW);
  await playing.start(NOW + 1000);
  let at = NOW + 1000;
  while (at < NOW + 10 * 60 * 1000) {
    at += 15000;
    playing.game.tick(at);
    await playing.game.save(at);
  }
  const before = shared.nutrients;
  expect(await stalled.pass(at + 1000)).toEqual([]);
  expect(await playing.pass(at + 2000)).toEqual([]);
  // ten algae make some twenty a second: seconds passed, not ten minutes
  expect(shared.nutrients - before).toBeLessThan(100);
});

test('alone, the store is read every other pass; in company, every pass', async () => {
  const shared = sharedStore();
  shared.put(poolLeftAt(NOW - 3 * HOUR));
  let reads = 0;
  const counted: SaveStore = {
    read() {
      reads++;
      return shared.store.read();
    },
    write: (save, version) => shared.store.write(save, version),
  };
  const game = new Game(counted, counted);
  await game.load(NOW);
  await game.save(NOW);
  /** Lets so many seconds pass, and counts the looks at the store. */
  const readsOver = async (from: number, seconds: number) => {
    reads = 0;
    for (let i = 1; i <= seconds; i++) {
      await game.look(from + i * 1000);
    }
    return reads;
  };
  // whoever saved three hours ago is long gone
  expect(await readsOver(NOW, 10)).toBe(5);
  // another session sits down and saves at once: it is seen within two
  // seconds, and from then on the store is read every second
  const other = sessionAt(shared);
  await other.start(NOW + 10500);
  expect(await readsOver(NOW + 10000, 2)).toBe(1);
  expect(await readsOver(NOW + 12000, 10)).toBe(10);
  // it saves now and then for as long as it is open, which keeps it so
  await other.game.save(NOW + 40000);
  expect(await readsOver(NOW + 40000, 50)).toBe(50);
  // a minute after its last save it is taken to have left
  expect(await readsOver(NOW + 100000, 10)).toBe(5);
  // a save of this session's that was refused says somebody is there,
  // before any look has shown who
  await other.game.sync(NOW + 110000);
  await other.game.save(NOW - HOUR);
  expect(await game.save(NOW + 110000)).toBe(false);
  expect(await readsOver(NOW + 110000, 10)).toBe(10);
});

test('a pool put back from a backup is not paid for the time since', async () => {
  const shared = sharedStore();
  const session = sessionAt(shared);
  await session.start(NOW);
  const old = poolLeftAt(NOW - 5 * HOUR);
  const told = session.game.restore(
    {at: NOW - 5 * HOUR, why: 'hour', save: old},
    NOW,
  );
  expect(told).toEqual([]);
  expect(session.game.session.state.n).toBe(0);
  expect(session.game.session.state.counts.algae).toBe(10);
});
