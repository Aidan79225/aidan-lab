import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import {highsBegun} from '../src/domain/clock.js';
import * as sim from '../src/domain/sim.js';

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
    get pool(): any {
      return (save as {st: unknown}).st;
    },
  };
}

const HOUR = 3600 * 1000;
const NOW = 1e12;

function tenAlgaePoolLastSavedAt(last: number) {
  const st = sim.newState(last);
  st.counts.algae = 10;
  st.n = 0;
  st.last = last;
  return {st, lang: 'en', by: 'closed', passing: null};
}

function sessionAt(
  shared: ReturnType<typeof sharedStore>,
  zoneAt?: (ms: number) => number,
) {
  const game = new Game(shared.store, shared.store, zoneAt);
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
  const shared = sharedStore();
  shared.put(tenAlgaePoolLastSavedAt(NOW - 3 * HOUR));
  const paid = sim.offline(tenAlgaePoolLastSavedAt(0).st, 3 * 3600);
  const first = sessionAt(shared);
  const told = await first.start(NOW);
  expect(told.length).toBe(1);
  expect(told[0]!.text).toBe(
    'You were away for 3h 0m. The pool gathered ' +
      sim.fmt(paid) +
      ' nutrients meanwhile.',
  );
  expect(shared.nutrients).toBe(paid);
  const second = sessionAt(shared);
  expect(await second.start(NOW + 5000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
  expect(await first.pass(NOW + 6000)).toEqual([]);
  expect(await second.pass(NOW + 7000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
});

test('two sessions starting at once: one tells, the pool is paid once', async () => {
  const shared = sharedStore();
  shared.put(tenAlgaePoolLastSavedAt(NOW - 3 * HOUR));
  const paid = sim.offline(tenAlgaePoolLastSavedAt(0).st, 3 * 3600);
  const first = sessionAt(shared);
  const second = sessionAt(shared);
  await first.game.load(NOW);
  await second.game.load(NOW);
  expect(await first.game.save(NOW)).toBe(true);
  expect(await second.game.save(NOW)).toBe(false);
  expect(first.game.takeReturn().length).toBe(1);
  expect(second.game.takeReturn()).toEqual([]);
  expect(await second.pass(NOW + 1000)).toEqual([]);
  expect(await first.pass(NOW + 2000)).toEqual([]);
  expect(shared.nutrients - paid).toBeLessThan(paid / 100);
  expect(first.game.takeReturn()).toEqual([]);
});

test('sessions left open while the computer slept: paid and told once', async () => {
  const shared = sharedStore();
  shared.put(tenAlgaePoolLastSavedAt(NOW - 1000));
  const first = sessionAt(shared);
  const second = sessionAt(shared);
  expect(await first.start(NOW)).toEqual([]);
  expect(await second.start(NOW + 1000)).toEqual([]);
  expect(await first.pass(NOW + 2000)).toEqual([]);
  expect(await second.pass(NOW + 3000)).toEqual([]);
  const before = shared.nutrients;
  const woke = NOW + 2 * HOUR;
  const told = await second.pass(woke);
  expect(told.length).toBe(1);
  expect(told[0]!.text).toContain('You were away for 1h 59m.');
  const paid = shared.nutrients - before;
  expect(paid).toBeGreaterThan(0);
  expect(await first.pass(woke + 500)).toEqual([]);
  expect(await second.pass(woke + 1000)).toEqual([]);
  expect(shared.nutrients - before - paid).toBeLessThan(paid / 100);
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
  shared.put(tenAlgaePoolLastSavedAt(NOW - 1000));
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
  expect(shared.nutrients - before).toBeLessThan(100);
});

test('alone, the store is read every other pass; in company, every pass', async () => {
  const shared = sharedStore();
  shared.put(tenAlgaePoolLastSavedAt(NOW - 3 * HOUR));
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
  const storeReadsOverSeconds = async (from: number, seconds: number) => {
    reads = 0;
    for (let i = 1; i <= seconds; i++) {
      await game.look(from + i * 1000);
    }
    return reads;
  };
  expect(await storeReadsOverSeconds(NOW, 10)).toBe(5);
  const other = sessionAt(shared);
  await other.start(NOW + 10500);
  expect(await storeReadsOverSeconds(NOW + 10000, 2)).toBe(1);
  expect(await storeReadsOverSeconds(NOW + 12000, 10)).toBe(10);
  await other.game.save(NOW + 40000);
  expect(await storeReadsOverSeconds(NOW + 40000, 50)).toBe(50);
  expect(await storeReadsOverSeconds(NOW + 100000, 10)).toBe(5);
  await other.game.sync(NOW + 110000);
  await other.game.save(NOW - HOUR);
  expect(await game.save(NOW + 110000)).toBe(false);
  expect(await storeReadsOverSeconds(NOW + 110000, 10)).toBe(10);
});

test("the pool stands at the moment on the wall, in the player's zone, however the time passed", async () => {
  const shared = sharedStore();
  const left = NOW - 30 * HOUR;
  shared.put(tenAlgaePoolLastSavedAt(left));
  let zone = 480;
  const session = sessionAt(shared, () => zone);
  const pool = () => session.game.session.state;
  await session.start(NOW);
  expect(pool().wall).toBe(NOW);
  expect(pool().zone).toBe(480);
  const begun = highsBegun(NOW) - highsBegun(left);
  expect(begun).toBeGreaterThanOrEqual(2);
  expect(pool().tides).toBe(begun);
  expect(shared.pool.wall).toBe(NOW);
  expect(shared.pool.tides).toBe(begun);
  await session.pass(NOW + 1000);
  expect(pool().wall).toBe(NOW + 1000);
  await session.pass(NOW + 1700);
  expect(pool().wall).toBe(NOW + 1700);
  const woke = NOW + 19 * HOUR;
  zone = 540;
  const told = await session.pass(woke);
  expect(told.length).toBe(1);
  expect(pool().wall).toBe(woke);
  expect(pool().zone).toBe(540);
  expect(pool().tides).toBe(highsBegun(woke) - highsBegun(left));
  const tides = pool().tides;
  zone = 420;
  await session.pass(woke + 1000);
  expect(pool().zone).toBe(420);
  expect(pool().wall).toBe(woke + 1000);
  expect(pool().tides).toBe(tides);
  await session.pass(woke - 24 * HOUR);
  expect(pool().wall).toBe(woke - 24 * HOUR);
  expect(pool().tides).toBe(tides);
  await session.pass(woke - 24 * HOUR + 1000);
  expect(pool().tides).toBe(tides);
  await session.pass(woke + 2000);
  expect(pool().tides).toBe(tides);
  expect(pool().wall).toBe(woke + 2000);
  pool().life = sim.lifeFor(2);
  session.game.springTide(woke + 2000);
  expect(pool().springs).toBe(1);
  expect(pool().counts.algae).toBe(0);
  expect(pool().wall).toBe(woke + 2000);
  expect(pool().zone).toBe(420);
  expect(pool().tides).toBe(tides);
  session.game.restore(
    {at: left, why: 'hour', save: tenAlgaePoolLastSavedAt(left)},
    woke + 4000,
  );
  expect(pool().wall).toBe(woke + 4000);
  expect(pool().zone).toBe(420);
});

test('a save from before the pool kept real time is told of once, and keeps what it held', async () => {
  const shared = sharedStore();
  const old = tenAlgaePoolLastSavedAt(NOW - 3 * HOUR) as any;
  for (const key of ['wall', 'zone', 'tideN']) {
    delete old.st[key];
  }
  old.st.tideT = 4321.5;
  old.st.rules = 3;
  delete old.st.asBefore;
  old.st.tides = 12;
  old.st.ach = {tides_10: true};
  old.st.pearls = 3;
  shared.put(old);
  const first = sessionAt(shared, () => 60);
  const away = await first.start(NOW);
  expect(away.length).toBe(1);
  expect(away[0]!.text).toContain('You were away for 3h 0m.');
  const note = 'The pool now keeps your time';
  first.game.takeNews();
  const told = first.game.tick(NOW + 1000).map(notice => notice.text);
  expect(told.filter(text => text.startsWith(note)).length).toBe(1);
  const pace = 'The pool keeps a slower pace now';
  expect(told.filter(text => text.startsWith(pace)).length).toBe(1);
  expect(first.game.takeNews()).toBe(true);
  await first.game.save(NOW + 1000);
  const pool = shared.pool;
  expect('tideT' in pool).toBe(false);
  expect('notes' in pool).toBe(false);
  expect(pool.wall).toBe(NOW + 1000);
  expect(pool.zone).toBe(60);
  expect(pool.tides).toBe(12);
  expect(pool.tideN).toBe(highsBegun(NOW));
  expect(pool.pearls).toBe(3);
  expect(pool.counts.algae).toBe(10);
  expect(pool.ach.tides_2).toBe(true);
  expect('tides_10' in pool.ach).toBe(false);
  const again = first.game.tick(NOW + 2000).map(notice => notice.text);
  expect(again.some(text => text.startsWith(note))).toBe(false);
  const second = sessionAt(shared, () => 60);
  await second.start(NOW + 3000);
  const there = second.game.tick(NOW + 4000).map(notice => notice.text);
  expect(there.some(text => text.startsWith(note))).toBe(false);
  let heard = 0;
  for (let i = 1; i <= 4; i++) {
    const at = NOW + 4000 + i * 10000;
    shared.put({
      st: {...shared.pool, tideT: i, last: at - 1000},
      lang: 'en',
      by: 'old-session',
      passing: null,
    });
    expect(await first.game.sync(at)).toBe(true);
    const texts = first.game.tick(at).map(notice => notice.text);
    heard += texts.filter(text => text.startsWith(note)).length;
    await first.game.save(at);
    expect('tideT' in shared.pool).toBe(false);
  }
  expect(heard).toBe(0);
  expect(shared.pool.tides).toBe(12);
  expect(shared.pool.ach.tides_2).toBe(true);
});

test('a save whose moment is ahead of the clock is counted no tide for it', async () => {
  const shared = sharedStore();
  const old = tenAlgaePoolLastSavedAt(NOW + 30 * HOUR) as any;
  for (const key of ['wall', 'zone', 'tideN']) {
    delete old.st[key];
  }
  old.st.tideT = 12;
  old.st.tides = 12;
  shared.put(old);
  const session = sessionAt(shared);
  await session.start(NOW);
  await session.pass(NOW + 1000);
  expect(shared.pool.tides).toBe(12);
  expect(shared.pool.wall).toBe(NOW + 1000);
  await session.pass(NOW + 30 * HOUR);
  expect(shared.pool.tides).toBe(12);
});

test('a pool put back from a backup is not paid for the time since', async () => {
  const shared = sharedStore();
  const session = sessionAt(shared);
  await session.start(NOW);
  const old = tenAlgaePoolLastSavedAt(NOW - 5 * HOUR);
  const told = session.game.restore(
    {at: NOW - 5 * HOUR, why: 'hour', save: old},
    NOW,
  );
  expect(told).toEqual([]);
  expect(session.game.session.state.n).toBe(0);
  expect(session.game.session.state.counts.algae).toBe(10);
  const month = 31 * 24 * HOUR;
  const texts = session.game
    .restore(
      {
        at: NOW - month,
        why: 'hour',
        save: tenAlgaePoolLastSavedAt(NOW - month),
      },
      NOW,
    )!
    .map(notice => notice.text);
  const pool = session.game.session.state;
  expect(pool.tides).toBe(0);
  expect(pool.wall).toBe(NOW);
  expect(pool.tideN).toBe(highsBegun(NOW));
  const later = session.game.tick(NOW + 1000).map(notice => notice.text);
  expect([...texts, ...later].some(text => /high tides/.test(text))).toBe(
    false,
  );
  expect(Object.keys(pool.ach).some(id => id.startsWith('tides_'))).toBe(false);
  session.game.tick(NOW + 13 * HOUR);
  expect(pool.tides).toBe(1);
});
