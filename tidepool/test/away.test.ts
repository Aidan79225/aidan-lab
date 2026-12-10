import {expect, test} from 'claude-code/testing';

import {Game, type SaveStore} from '../src/adapter/claude/game.js';
import {highsBegun} from '../src/domain/clock.js';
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
    /** The pool as the store has it. */
    get pool(): any {
      return (save as {st: unknown}).st;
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

/**
 * One session, as the wiring starts it and then lets a second pass.
 * @param zoneAt How many minutes east of UTC its clock stands at a moment;
 *     the machine's own unless said.
 */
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

test("the pool stands at the moment on the wall, in the player's zone, however the time passed", async () => {
  const shared = sharedStore();
  // thirty hours with no session: two tides and more
  const left = NOW - 30 * HOUR;
  shared.put(poolLeftAt(left));
  let zone = 480;
  const session = sessionAt(shared, () => zone);
  const pool = () => session.game.session.state;
  await session.start(NOW);
  expect(pool().wall).toBe(NOW);
  expect(pool().zone).toBe(480);
  // the high waters begun meanwhile are counted, and nothing else of them
  const begun = highsBegun(NOW) - highsBegun(left);
  expect(begun).toBeGreaterThanOrEqual(2);
  expect(pool().tides).toBe(begun);
  expect(shared.pool.wall).toBe(NOW);
  expect(shared.pool.tides).toBe(begun);
  // a second passes: the pool is at that moment, not a step past it
  await session.pass(NOW + 1000);
  expect(pool().wall).toBe(NOW + 1000);
  await session.pass(NOW + 1700);
  expect(pool().wall).toBe(NOW + 1700);
  // the machine sleeps through a tide and a half, and summer time begins
  // meanwhile: paid as time away, and the pool is at the moment it woke,
  // in the zone it woke in
  const woke = NOW + 19 * HOUR;
  zone = 540;
  const told = await session.pass(woke);
  expect(told.length).toBe(1);
  expect(pool().wall).toBe(woke);
  expect(pool().zone).toBe(540);
  expect(pool().tides).toBe(highsBegun(woke) - highsBegun(left));
  // summer time ends, or the player has travelled: the zone follows at the
  // next pass, and the tide is not moved by it
  const tides = pool().tides;
  zone = 420;
  await session.pass(woke + 1000);
  expect(pool().zone).toBe(420);
  expect(pool().wall).toBe(woke + 1000);
  expect(pool().tides).toBe(tides);
  // the clock is set back a day: the pool goes with it, no tide is taken
  // away, and none is counted again on the way forward
  await session.pass(woke - 24 * HOUR);
  expect(pool().wall).toBe(woke - 24 * HOUR);
  expect(pool().tides).toBe(tides);
  await session.pass(woke - 24 * HOUR + 1000);
  expect(pool().tides).toBe(tides);
  await session.pass(woke + 2000);
  expect(pool().tides).toBe(tides);
  expect(pool().wall).toBe(woke + 2000);
  // a spring tide moves neither the light nor the sea
  pool().life = sim.lifeFor(2);
  session.game.springTide(woke + 2000);
  expect(pool().springs).toBe(1);
  expect(pool().counts.algae).toBe(0);
  expect(pool().wall).toBe(woke + 2000);
  expect(pool().zone).toBe(420);
  expect(pool().tides).toBe(tides);
  // and a pool put back from a backup is at this moment too
  session.game.restore(
    {at: left, why: 'hour', save: poolLeftAt(left)},
    woke + 4000,
  );
  expect(pool().wall).toBe(woke + 4000);
  expect(pool().zone).toBe(420);
});

test('a save from before the pool kept real time is told of once, and keeps what it held', async () => {
  const shared = sharedStore();
  // as a version of those days saved it: a tide clock, no moment, and the
  // deeds of counting tides under their old names
  const old = poolLeftAt(NOW - 3 * HOUR) as any;
  for (const key of ['wall', 'zone', 'tideN']) {
    delete old.st[key];
  }
  old.st.tideT = 4321.5;
  // and it is of the rules before the pace of weeks, as every save of those
  // days is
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
  // and of the slower pace, once too
  const pace = 'The pool keeps a slower pace now';
  expect(told.filter(text => text.startsWith(pace)).length).toBe(1);
  // which is news: it is saved at once, for no other session to tell it
  expect(first.game.takeNews()).toBe(true);
  await first.game.save(NOW + 1000);
  // what it held is there, the three hours away brought no tide, and the
  // deed is the same deed under its new name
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
  // told once: not again here, nor by a session that sits down after
  const again = first.game.tick(NOW + 2000).map(notice => notice.text);
  expect(again.some(text => text.startsWith(note))).toBe(false);
  const second = sessionAt(shared, () => 60);
  await second.start(NOW + 3000);
  const there = second.game.tick(NOW + 4000).map(notice => notice.text);
  expect(there.some(text => text.startsWith(note))).toBe(false);
  // a session begun before the change and still open keeps what it does not
  // know of a save and adds its own tide clock: each save of its, taken up
  // here, is nothing to tell of again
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
  // kept by a version of before, and the machine's clock set back since
  const old = poolLeftAt(NOW + 30 * HOUR) as any;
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
  // nor when the clock comes to where it was
  await session.pass(NOW + 30 * HOUR);
  expect(shared.pool.tides).toBe(12);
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
  // nor counted the high waters since, however long ago it was kept: the
  // deeds of a day, a week and a month are not to be had from an old backup
  const month = 31 * 24 * HOUR;
  const texts = session.game
    .restore(
      {at: NOW - month, why: 'hour', save: poolLeftAt(NOW - month)},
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
  // from then on they are counted as they come
  session.game.tick(NOW + 13 * HOUR);
  expect(pool.tides).toBe(1);
});
