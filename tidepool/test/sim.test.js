import assert from 'assert';
import * as C from '../src/domain/clock.js';
import * as R from '../src/domain/residents.js';
import * as S from '../src/domain/sim.js';
import {check} from './check.js';

const st = () => S.newState(0);
const REEF_PEARLS = S.HABITATS.find(habitat => habitat.id === 'reef').pearls;
const TIDE_MS = C.TIDE_S * 1000;
const FRANCHISE_WORDS = ['gloom', 'champion', 'rookie', 'mega', 'ultimate'];
const WORTH_RATIO_MOST = 2000;
const momentAtTideShare = (phi, tides = 0) => (tides + phi) * TIDE_MS;

check('a lone producer is always fed', () => {
  const s = st();
  s.counts.algae = 5;
  const r = S.rates(s);
  assert.strictEqual(r.per.algae.out, 5);
  assert.strictEqual(r.harmony, 1);
});

check(
  'consumers starve in proportion to missing prey, and prey is shared between its consumers',
  () => {
    const s = st();
    s.counts.algae = 3;
    s.counts.barnacle = 2;
    assert.strictEqual(S.rates(s).per.barnacle.fed, 0.5);
    s.counts.snail = 1;
    const r = S.rates(s);
    assert.strictEqual(r.per.barnacle.fed, 0.3);
    assert.strictEqual(r.per.snail.fed, 0.3);
    assert.strictEqual(r.harmony, 0.3);
    assert.ok(Math.abs(r.per.snail.out - 70 * 0.09) < 1e-9);
  },
);

check(
  'a fed, varied pool earns the harmony bonus; a starving one does not',
  () => {
    const s = st();
    s.counts.algae = 3;
    s.counts.barnacle = 1;
    assert.ok(Math.abs(S.rates(s).harmonyMult - 1.1) < 1e-9);
    s.counts.algae = 0;
    assert.strictEqual(S.rates(s).harmonyMult, 1);
  },
);

check('milestones double output', () => {
  assert.strictEqual(S.milestoneMult(9), 1);
  assert.strictEqual(S.milestoneMult(10), 2);
  assert.strictEqual(S.milestoneMult(25), 4);
  assert.strictEqual(S.nextMilestone(25), 50);
});

check(
  'buying: cost grows, capacity blocks, locked species cannot be bought',
  () => {
    const s = st();
    assert.ok(S.buy(s, 'algae'));
    assert.strictEqual(s.n, 0);
    assert.strictEqual(S.cost('algae', 1), 12);
    s.n = 1e9;
    assert.ok(!S.unlocked(s, 'snail'));
    assert.ok(!S.buy(s, 'snail'));
    assert.ok(S.buy(s, 'barnacle'));
    assert.ok(S.unlocked(s, 'snail'));
    s.counts.algae = S.capacity(0) - 1;
    assert.ok(!S.buy(s, 'algae'));
    assert.ok(S.expand(s));
    assert.ok(S.buy(s, 'algae'));
  },
);

check('high tide boosts production and tides are counted', () => {
  const s = st();
  s.counts.algae = 10;
  const low = S.rates(s).total;
  assert.ok(!S.isHighTide(s));
  s.wall = momentAtTideShare(0.5);
  assert.strictEqual(S.rates(s).total, low * 1.5);
  s.wall = momentAtTideShare(1 / 3) - 1000;
  assert.ok(!S.isHighTide(s));
  S.tick(s, 2);
  assert.ok(S.isHighTide(s));
  assert.strictEqual(s.wall, momentAtTideShare(1 / 3) + 1000);
  assert.strictEqual(s.tides, 1);
  S.tick(s, 2);
  assert.strictEqual(s.tides, 1);
});

check(
  'spring tide: pearls from lifetime earnings, everything else resets, pearls boost output',
  () => {
    const s = st();
    assert.strictEqual(S.springTide(s), 0);
    s.life = S.lifeFor(2);
    s.counts.algae = 7;
    s.level = 2;
    assert.strictEqual(S.springTide(s), 2);
    assert.strictEqual(s.counts.algae, 0);
    assert.strictEqual(s.level, 0);
    assert.strictEqual(s.pearls, 2);
    s.counts.algae = 1;
    assert.ok(Math.abs(S.rates(s).total - 1.04) < 1e-9);
  },
);

check(
  'offline: nothing under a minute, half rate, capped at four hours, tide averaged out',
  () => {
    const s = st();
    s.counts.algae = 10;
    s.wall = momentAtTideShare(0.5);
    assert.strictEqual(S.rates(s).total, 30);
    assert.strictEqual(S.offline(s, 30), 0);
    assert.strictEqual(S.offline(s, 100), 20 * 100 * 0.5);
    assert.strictEqual(S.offline(s, 1e9), 20 * 4 * 3600 * 0.5);
  },
);

check('number formatting', () => {
  assert.strictEqual(S.fmt(0), '0');
  assert.strictEqual(S.fmt(2.5), '2.5');
  assert.strictEqual(S.fmt(999.9), '999');
  assert.strictEqual(S.fmt(1500), '1.50K');
  assert.strictEqual(S.fmt(2.5e7), '25.0M');
});

check('a kind past a milestone feeds more mouths', () => {
  const s = st();
  s.counts.algae = 10;
  s.counts.barnacle = 6;
  assert.strictEqual(S.food(s, 'algae'), 20);
  assert.strictEqual(S.rates(s).per.barnacle.fed, 1);
});

check(
  'bloom: fills while everyone is fed, doubles output, drains when someone goes hungry',
  () => {
    const s = st();
    s.counts.algae = 3;
    s.counts.barnacle = 1;
    const base = S.rates(s).total;
    S.tick(s, 39);
    assert.strictEqual(S.rates(s).total, base);
    S.tick(s, 2);
    assert.strictEqual(S.rates(s).total, base * 2);
    assert.strictEqual(s.blooms, 1);
    s.counts.barnacle = 5;
    S.tick(s, 1);
    assert.ok(s.bloom < 1);
  },
);

check(
  'pearl upgrades: paid from unspent pearls, kept through a spring tide',
  () => {
    const s = st();
    assert.ok(!S.upgrade(s, 'tap'));
    s.pearls = 4;
    const v = S.tapValue(s);
    assert.ok(S.upgrade(s, 'tap'));
    assert.strictEqual(S.tapValue(s), v * 2);
    assert.strictEqual(S.pearlsFree(s), 3);
    assert.ok(S.upgrade(s, 'tap'));
    assert.strictEqual(S.pearlsFree(s), 0);
    assert.ok(!S.upgrade(s, 'room'));
    s.pearls = 100;
    assert.ok(S.upgrade(s, 'room'));
    assert.strictEqual(S.cap(s), 35);
    assert.ok(S.upgrade(s, 'cheap'));
    assert.strictEqual(S.price(s, 'algae'), 10);
    assert.strictEqual(S.price(s, 'barnacle'), 114);
    assert.ok(S.upgrade(s, 'start'));
    s.life = S.lifeFor(s.pearls + 1);
    S.springTide(s);
    assert.strictEqual(s.n, 1000);
    assert.strictEqual(s.up.tap, 2);
    assert.strictEqual(s.springs, 1);
  },
);

check('achievements: earned once, kept, and each adds to output', () => {
  const s = st();
  s.counts.algae = 50;
  const base = S.rates(s).total;
  const got = S.checkAchievements(s).map(a => a.id);
  assert.deepStrictEqual(got, ['algae_50', 'total_50']);
  assert.strictEqual(S.checkAchievements(s).length, 0);
  assert.ok(Math.abs(S.rates(s).total - base * 1.04) < 1e-6);
  s.life = S.lifeFor(1);
  S.springTide(s);
  S.checkAchievements(s);
  assert.strictEqual(S.achCount(s), 3);
});

check(
  'the shell holds 20 new pearls at first, and ten more after every spring tide',
  () => {
    const s = S.newState(0);
    s.life = 1e30;
    assert.strictEqual(S.pearlsOnReset(s), 20);
    S.springTide(s);
    assert.strictEqual(s.pearls, 20);
    s.life = 1e30;
    assert.strictEqual(S.pearlsOnReset(s), 30);
  },
);
check(
  'visitors: a gift of nutrients, a pearl from the seahorse, bloom from the jellyfish; kept through a spring tide',
  () => {
    const s = S.newState(0);
    s.counts.algae = 9;
    s.counts.barnacle = 1;
    const n0 = s.n;
    const a = S.visit(s, 'turtle');
    assert.ok(a.n > 0 && s.n === n0 + a.n);
    S.visit(s, 'seahorse');
    assert.strictEqual(s.pearls, 1);
    S.visit(s, 'jelly');
    assert.strictEqual(s.bloom, 1);
    assert.strictEqual(s.blooms, 1);
    assert.strictEqual(S.achValue(s, 'visit'), 3);
    assert.strictEqual(S.achValue(s, 'guests'), 3);
    s.life = S.lifeFor(1);
    S.springTide(s);
    assert.strictEqual(s.visits.turtle, 1);
  },
);
check('a pool never owns more than PEARL_MAX pearls', () => {
  const s = S.newState(0);
  s.pearls = S.pearlMax(s) - 5;
  s.springs = 50;
  s.life = 1e60;
  assert.strictEqual(S.pearlsOnReset(s), 5);
  S.springTide(s);
  assert.strictEqual(s.pearls, S.pearlMax(s));
  s.life = 1e60;
  assert.strictEqual(S.pearlsOnReset(s), 0);
  S.visit(s, 'seahorse');
  assert.strictEqual(s.pearls, S.pearlMax(s));
});
check(
  'decorations: each copy dearer, a limit on how many, kept through a spring tide',
  () => {
    const s = S.newState(0);
    assert.strictEqual(S.decorate(s, 'carpet'), -1);
    s.shells = 1e6;
    assert.strictEqual(S.decorate(s, 'carpet'), 0);
    assert.strictEqual(S.decorPrice(s, 'carpet'), 4);
    for (let i = 0; i < 40; i++) {
      S.decorate(s, 'seiryu');
    }
    assert.strictEqual(s.decor.length, S.DECOR_MAX);
    assert.ok(S.undecorate(s, 'carpet'));
    assert.strictEqual(S.decorOwned(s, 'carpet'), 0);
    s.life = S.lifeFor(1);
    S.springTide(s);
    assert.strictEqual(s.decor.length, S.DECOR_MAX - 1);
  },
);
check(
  'a second shore: opens with pearls, keeps its own pool, shares the nutrients, and keeps working',
  () => {
    const s = S.newState(0);
    s.counts.algae = 20;
    s.n = 500;
    s.level = 2;
    s.decor.push({id: 'wood', x: 0.5, y: 0.5, f: 0});
    assert.strictEqual(S.switchTo(s, 'reef', 1000), -1);
    assert.strictEqual(REEF_PEARLS, 650);
    assert.ok(REEF_PEARLS < 1200);
    s.pearls = REEF_PEARLS - 1;
    assert.deepStrictEqual(S.openHabitats(s), []);
    assert.strictEqual(S.pearlMax(s), 1200);
    s.pearls = REEF_PEARLS;
    assert.deepStrictEqual(S.openHabitats(s), ['reef']);
    assert.strictEqual(S.pearlMax(s), 4000);
    check(
      'a pool kept by the rules before these had it at 250, and has it still',
      () => {
        const before = S.newState(0);
        before.pearls = 249;
        S.openHabitatsAsBefore(before);
        assert.ok(!S.habOpen(before, 'reef'));
        before.pearls = 250;
        S.openHabitatsAsBefore(before);
        assert.ok(S.habOpen(before, 'reef'));
        assert.deepStrictEqual(
          S.openHabitats(before),
          [],
          'and is not opened twice',
        );
      },
    );
    assert.ok(S.habSeen(s, 'tide') && !S.habSeen(s, 'reef'));
    const alone = S.rates(s).total;
    assert.strictEqual(S.switchTo(s, 'reef', 1000), 0);
    assert.ok(S.habSeen(s, 'tide') && S.habSeen(s, 'reef'));
    assert.strictEqual(s.hab, 'reef');
    assert.strictEqual(s.counts.algae, 0);
    assert.strictEqual(s.n, 500);
    assert.strictEqual(s.decor.length, 0);
    assert.ok(!S.canBuy(s, 'algae'));
    assert.ok(S.buy(s, 'coral'));
    assert.ok(S.unlocked(s, 'urchin'));
    assert.ok(!S.unlocked(s, 'shrimp'));
    assert.strictEqual(S.everyShore(s), alone + S.rates(s).total);
    const had = s.n;
    S.tick(s, 1);
    assert.strictEqual(s.n, had + S.everyShore(s));
    assert.ok(S.tapValue(s) > alone * 0.1);
    const still = S.offline(s, 100);
    assert.ok(still >= (alone / S.rates({...s, hab: 'tide'}).tideMult) * 50);
    s.wall = momentAtTideShare(0.5);
    assert.ok(S.isHighTide(s));
    s.wall = momentAtTideShare(0.1);
    assert.ok(!S.isHighTide(s));
    assert.strictEqual(S.switchTo(s, 'tide', 1000 + 3600e3), 0);
    assert.ok(S.habSeen(s, 'tide') && S.habSeen(s, 'reef'));
    assert.strictEqual(s.counts.algae, 20);
    assert.strictEqual(s.level, 2);
    assert.strictEqual(s.decor.length, 1);
    assert.strictEqual(s.away.reef.counts.coral, 1);
    s.life = S.lifeFor(1);
    S.springTide(s);
    assert.strictEqual(s.away.reef.counts.coral, 1);
    assert.strictEqual(s.hab, 'tide');
    assert.strictEqual(s.shells, 0);
    S.visit(s, 'turtle');
    assert.strictEqual(s.shells, 2);
  },
);
check(
  'a shore set aside before nutrients were shared still has its own: they come along on crossing',
  () => {
    const s = S.newState(0);
    s.habs = {reef: true};
    s.away = {reef: {...S.newState(0), n: 70, last: 1}};
    s.n = 30;
    S.switchTo(s, 'reef', 1000);
    assert.strictEqual(s.n, 100);
    assert.strictEqual(s.away.tide.n, 0);
    S.switchTo(s, 'tide', 2000);
    assert.strictEqual(s.n, 100);
  },
);
check(
  'tending: costs what the shores make at their best, adds to every shore, and outlives a spring tide',
  () => {
    const s = S.newState(0);
    assert.ok(!S.canTend(s));
    s.counts.algae = 10;
    S.tick(s, 1);
    const rate = S.rates(s).total;
    assert.strictEqual(S.careCost(s), Math.ceil(S.CARE_SECONDS * rate));
    assert.ok(S.CARE_STEP >= 0.03 && S.CARE_SECONDS <= 2 * 3600);
    s.n = S.careCost(s) - 1;
    assert.ok(!S.tend(s));
    s.n = S.careCost(s) * 3;
    const first = S.careCost(s);
    assert.ok(S.tend(s));
    assert.strictEqual(s.care, 1);
    assert.ok(Math.abs(S.rates(s).total - rate * (1 + S.CARE_STEP)) < 1e-9);
    assert.ok(Math.abs(S.careCost(s) - first * (1 + S.CARE_STEP)) <= 1);
    s.life = S.lifeFor(1);
    S.springTide(s);
    assert.strictEqual(s.care, 1);
    s.counts.algae = 1;
    assert.ok(S.careCost(s) > first);
    assert.ok(Math.abs(S.rates(s).total - 1 * 1.02 * (1 + S.CARE_STEP)) < 1e-9);
  },
);
check(
  'pearls are counted over all the life the tides have carried off: when a tide is ridden changes nothing',
  () => {
    const early = S.newState(0);
    early.life = S.lifeFor(10);
    assert.strictEqual(S.springTide(early), 10);
    early.life = S.lifeFor(20) - S.lifeFor(10);
    assert.strictEqual(S.springTide(early), 10);
    const late = S.newState(0);
    late.life = S.lifeFor(20);
    assert.strictEqual(S.springTide(late), 20);
    assert.strictEqual(early.pearls, late.pearls);
    const over = S.newState(0);
    over.life = S.lifeFor(50);
    assert.strictEqual(S.pearlsWaiting(over), 50);
    assert.strictEqual(S.springTide(over), 20);
    assert.strictEqual(over.life, 0);
    assert.strictEqual(S.pearlsOnReset(over), 30);
    assert.strictEqual(S.springTide(over), 30);
    assert.strictEqual(over.pearls, 50);
    const one = S.newState(0);
    one.life = S.lifeFor(1);
    assert.ok(S.canRide(one) && !S.isShellFull(one));
  },
);
check(
  'a pearl a seahorse gives is beside the count: it takes nothing from what is waiting',
  () => {
    const s = S.newState(0);
    s.counts.algae = 5;
    s.pearls = 100;
    s.life = S.lifeFor(115) - S.lifeFor(100);
    assert.strictEqual(S.pearlsOnReset(s), 15);
    S.visit(s, 'seahorse');
    assert.strictEqual(s.pearls, 101);
    assert.strictEqual(s.gifts, 1);
    assert.ok(S.pearlsOnReset(s) >= 15);
  },
);
check('a gift of shells once a day, growing with the days in a row', () => {
  const s = S.newState(0);
  assert.deepStrictEqual(S.claimDaily(s, 100), {streak: 1, shells: 2});
  assert.strictEqual(S.claimDaily(s, 100), null);
  assert.strictEqual(S.claimDaily(s, 101).shells, 3);
  assert.strictEqual(S.claimDaily(s, 105).streak, 1);
  for (let d = 106; d < 120; d++) {
    S.claimDaily(s, d);
  }
  assert.strictEqual(s.daily.streak, 7);
  s.pearls = 999;
  S.upgrade(s, 'shells');
  const b = s.shells;
  S.visit(s, 'hermit');
  assert.strictEqual(s.shells, b + 2);
});
check(
  'tending is priced by the best shore alone: a second shore as good as the first has it come twice as often',
  () => {
    const s = S.newState(0);
    s.habs = {reef: true};
    s.counts.algae = 10;
    S.tick(s, 1);
    const one = S.careCost(s);
    S.switchTo(s, 'reef', 0);
    s.counts.coral = 10;
    S.tick(s, 1);
    assert.ok(S.everyShore(s) > S.rates(s).total * 1.5);
    assert.ok(Math.abs(S.careCost(s) - one) <= 1);
    s.counts.coral = 20;
    S.tick(s, 1);
    assert.ok(S.careCost(s) > one * 1.5);
    assert.ok(S.SPECIES.every(k => !k.care));
  },
);

const poolWithAnEgg = () => {
  const s = st();
  s.best.goby = 1;
  R.layEggs(s);
  return s;
};
const residentRaisedTo = (form, gauge = {}, ready = true) => {
  const s = poolWithAnEgg();
  const r = s.res.list[0];
  r.form = form;
  r.growth = ready ? R.growthNeeded(r) : 0;
  Object.assign(r.gauge, gauge);
  return [s, r];
};

check('a resident overdue by two meals eats twice in one step', () => {
  const [s, r] = residentRaisedTo('scutlet', {}, false);
  s.counts.barnacle = R.SPARE + 5;
  s.res.t = 500;
  r.mealIn = 0.25;
  const every = R.mealSeconds(r);
  const events = R.tickResidents(s, 0.25 + every + 0.5);
  assert.deepStrictEqual(events, [
    {type: 'residentAte', uid: 'r0', id: 'barnacle', n: 1},
    {type: 'residentAte', uid: 'r0', id: 'barnacle', n: 1},
  ]);
  assert.strictEqual(s.counts.barnacle, R.SPARE + 3);
  assert.ok(r.mealIn >= 0, 'nothing is left owing');
});

check(
  'a new pool has no residents; any spoilt or missing residents load as safe ones',
  () => {
    assert.deepStrictEqual(st().res, R.newResidents());
    assert.deepStrictEqual(R.restoreResidents(undefined), R.newResidents());
    assert.deepStrictEqual(R.restoreResidents('junk'), R.newResidents());
    assert.deepStrictEqual(R.restoreResidents([1, 2]), R.newResidents());
    const raw = {
      t: 'x',
      top: NaN,
      laid: 2,
      auto: 'yes',
      seen: {rivetroe: true, scutlet: 'no'},
      list: [
        {
          uid: 'r0',
          form: 'scutlet',
          name: 'Bo\u0007b\u0000   ',
          growth: -3,
          diet: 'coral',
          portion: 'huge',
          gauge: {shell: 'many', care: 2},
          route: 'no',
          mine: 'kept',
        },
        {uid: 'r1', form: 'moonroe', name: 4, anything: [1]},
        null,
        {uid: 'r2', form: 'rivetroe', name: 99},
        {uid: 'r3', form: 'rivetroe'},
      ],
    };
    const kept = JSON.stringify(raw);
    const res = R.restoreResidents(raw);
    assert.strictEqual(
      JSON.stringify(raw),
      kept,
      'what was stored is untouched',
    );
    assert.strictEqual(res.t, 0);
    assert.strictEqual(res.top, 1, 'the highest stage of a known resident');
    assert.strictEqual(res.auto, true);
    assert.deepStrictEqual(res.seen, {rivetroe: true});
    assert.strictEqual(res.list.length, R.SLOTS_MAX);
    const [one, unknown, egg] = res.list;
    assert.strictEqual(one.name, 'Bob');
    assert.strictEqual(one.growth, 0);
    assert.strictEqual(one.diet, 'shell');
    assert.strictEqual(one.portion, 'full');
    assert.strictEqual(one.gauge.shell, 0);
    assert.strictEqual(one.gauge.care, 2);
    assert.strictEqual(one.gauge.springs, 0);
    assert.deepStrictEqual(one.route, ['scutlet']);
    assert.strictEqual(one.mine, 'kept', 'a field this version does not know');
    assert.strictEqual(egg.name, 0);
    assert.deepStrictEqual(unknown, raw.list[1]);
    assert.ok(!R.isKnown(unknown));
    const s = st();
    s.res = res;
    s.best.goby = 1;
    s.counts.barnacle = 5;
    s.res.auto = false;
    R.tickResidents(s, 1000);
    R.markBubble(s);
    assert.deepStrictEqual(s.res.list[1], raw.list[1]);
    assert.strictEqual(R.giftMult(s), 1 + R.OUTPUT_GIFT_BY_STAGE[1]);
    assert.deepStrictEqual(R.layEggs(s), [], 'every place is taken');
    assert.strictEqual(
      R.restoreResidents({list: [{form: 'x', name: '  '}]}).list[0].name,
      '  ',
    );
    assert.strictEqual(
      R.restoreResidents({list: [{form: 'scutlet', name: ' \n '}]}).list[0]
        .name,
      0,
    );
  },
);

check(
  'a save that lost its count of eggs laid never lays one with a uid already here',
  () => {
    const s = st();
    s.best.goby = 1;
    s.res = R.restoreResidents({top: 5, list: [{uid: 'r0', form: 'reefwall'}]});
    assert.ok(s.res.laid >= 1);
    R.layEggs(s);
    const uids = s.res.list.map(r => r.uid);
    assert.strictEqual(new Set(uids).size, uids.length);
  },
);

check(
  'an egg comes once a goby has ever lived here, one to each place, each named by its turn',
  () => {
    const s = st();
    assert.deepStrictEqual(R.layEggs(s), []);
    s.best.goby = 1;
    assert.deepStrictEqual(R.layEggs(s), ['r0']);
    assert.deepStrictEqual(R.layEggs(s), [], 'one place, one egg');
    const r = s.res.list[0];
    assert.strictEqual(r.name, 0);
    assert.strictEqual(r.diet, 'shell');
    assert.strictEqual(r.portion, 'full');
    assert.ok(s.res.seen.rivetroe);
    r.form = 'reefwall';
    assert.ok(!R.release(s, 'r0', 'scutlet'), 'only as it was seen');
    assert.ok(R.release(s, 'r0', 'reefwall'));
    assert.ok(!R.release(s, 'r0', 'reefwall'), 'and only once');
    assert.strictEqual(s.res.released, 1);
    assert.ok(s.res.seen.rivetroe, 'the book remembers');
    assert.deepStrictEqual(R.layEggs(s), ['r1']);
    assert.strictEqual(s.res.list[0].name, 1);
    assert.ok(!R.release(s, 'r1', 'rivetroe'));
  },
);

check(
  'an egg warms with time and with a pet, at most once a minute; it waits for a hand to hatch',
  () => {
    const s = poolWithAnEgg();
    const r = s.res.list[0];
    assert.deepStrictEqual(R.tickResidents(s, 100), []);
    assert.strictEqual(r.growth, 100);
    assert.ok(R.pet(s, 'r0'));
    assert.strictEqual(r.growth, 100 + R.PET_WARMTH_SECONDS);
    assert.ok(!R.pet(s, 'r0'), 'a hand rests a moment first');
    R.tickResidents(s, R.PET_REST_SECONDS);
    assert.ok(R.pet(s, 'r0'));
    const until = R.HATCH_SECONDS - r.growth;
    const events = R.tickResidents(s, until + 50);
    assert.deepStrictEqual(events, [{type: 'residentReady', uid: 'r0'}]);
    assert.deepStrictEqual(R.tickResidents(s, 500), [], 'told once');
    assert.strictEqual(r.form, 'rivetroe', 'not hatched without a hand');
    assert.strictEqual(R.heading(s, r).to, 'scutlet');
    assert.deepStrictEqual(R.molt(s, 'r0', 'rivetroe'), {
      uid: 'r0',
      from: 'rivetroe',
      to: 'scutlet',
    });
    assert.strictEqual(r.mealIn, R.MEAL_SECONDS[1]);
    const auto = poolWithAnEgg();
    R.setAutoMolt(auto, true);
    const done = R.tickResidents(auto, R.HATCH_SECONDS);
    assert.deepStrictEqual(done, [
      {
        type: 'residentMolted',
        uid: 'r0',
        from: 'rivetroe',
        to: 'scutlet',
        isAuto: true,
      },
    ]);
    assert.strictEqual(auto.res.list[0].form, 'scutlet');
  },
);

check(
  'meals: of the kinds the pool has to spare, the most plentiful of its food, the cheaper of a tie, taken from the pool for good, one creature a meal',
  () => {
    const most = R.SPARE;
    assert.ok(
      R.CREATURES_A_MEAL_BY_STAGE.every(bites => bites <= 1),
      'a meal seen is one creature',
    );
    const [s, r] = residentRaisedTo('scutlet', {}, false);
    s.counts.barnacle = most + 3;
    s.counts.snail = most + 3;
    s.counts.crab = most + 2;
    s.counts.lobster = most;
    s.counts.goby = most + 9;
    assert.strictEqual(R.foodFor(s, 'shell'), 'barnacle');
    assert.strictEqual(R.foodFor(s, 'fish'), 'goby');
    assert.strictEqual(R.mealFor(s, r), 'barnacle');
    s.res.t = 500;
    r.mealIn = 0.25;
    const events = R.tickResidents(s, 1);
    assert.deepStrictEqual(events, [
      {type: 'residentAte', uid: 'r0', id: 'barnacle', n: 1},
    ]);
    assert.strictEqual(s.counts.barnacle, most + 2);
    assert.strictEqual(r.growth, 1);
    assert.strictEqual(r.gauge.shell, 1);
    assert.strictEqual(r.gauge.full, 1);
    assert.deepStrictEqual(r.ate, {
      id: 'barnacle',
      at: 500.25,
      isByHand: false,
    });
    assert.strictEqual(r.mealIn, R.MEAL_SECONDS[1] - 0.75);
    R.tickResidents(s, R.MEAL_SECONDS[1]);
    assert.strictEqual(s.counts.snail, most + 2);
    assert.strictEqual(r.ate.id, 'snail');
    assert.strictEqual(r.ate.at, 500.25 + R.MEAL_SECONDS[1]);
    const kept = JSON.stringify(s);
    const ahead = R.mealsAhead(s, R.MEAL_SECONDS[1] * 3);
    assert.strictEqual(JSON.stringify(s), kept);
    assert.deepStrictEqual(
      ahead.map(meal => meal.uid + meal.id),
      ['r0barnacle', 'r0snail', 'r0crab'],
    );
    assert.deepStrictEqual(
      ahead.map(meal => meal.in),
      [0, 1, 2].map(n => r.mealIn + n * R.MEAL_SECONDS[1]),
    );
    for (const meal of ahead) {
      const told = R.tickResidents(
        s,
        meal.in - (ahead[ahead.indexOf(meal) - 1]?.in ?? 0),
      );
      assert.deepStrictEqual(told, [
        {type: 'residentAte', uid: 'r0', id: meal.id, n: 1},
      ]);
    }
    R.setPortion(s, 'r0', 'lean');
    const before = r.growth;
    R.tickResidents(s, R.MEAL_SECONDS[1] * 4);
    assert.strictEqual(r.growth - before, 2);
    assert.strictEqual(r.gauge.lean, 2);
    assert.strictEqual(R.mealSeconds(r), R.MEAL_SECONDS[1] * R.LEAN_EVERY);
    const shells = ['barnacle', 'snail', 'crab', 'lobster'];
    R.tickResidents(s, R.MEAL_SECONDS[1] * R.LEAN_EVERY * 20);
    assert.deepStrictEqual(
      shells.map(id => s.counts[id]),
      shells.map(() => most),
    );
    assert.strictEqual(R.foodFor(s, 'shell'), null);
    assert.ok(s.counts.goby >= most, 'nor the other food');
    s.counts.goby = most + 9;
    assert.ok(R.isMakingDo(s, r));
    assert.ok(!R.isAsleep(s, r));
    assert.strictEqual(R.mealFor(s, r), 'goby');
    const shellMeals = r.gauge.shell;
    r.mealIn = 1;
    const made = R.tickResidents(s, 1);
    assert.deepStrictEqual(made, [
      {type: 'residentAte', uid: 'r0', id: 'goby', n: 1},
    ]);
    assert.strictEqual(r.gauge.shell, shellMeals + 1);
    assert.strictEqual(r.gauge.fish, 0);
    s.counts.goby = most;
    assert.ok(R.isAsleep(s, r));
    assert.ok(!R.isMakingDo(s, r));
    assert.deepStrictEqual(R.mealsAhead(s, 1e5), []);
    const waiting = r.mealIn;
    R.tickResidents(s, 1000);
    assert.strictEqual(r.mealIn, waiting);
    assert.ok(R.setDiet(s, 'r0', 'fish'));
    assert.ok(!R.setDiet(s, 'r0', 'coral'));
    assert.ok(R.isAsleep(s, r));
    s.counts.goby = 1e4;
    assert.ok(!R.isAsleep(s, r));
    assert.ok(!R.isMakingDo(s, r));
    R.tickResidents(
      s,
      R.CREATURES_TO_GROW_BY_STAGE[1] * R.MEAL_SECONDS[1] * R.LEAN_EVERY * 2,
    );
    assert.ok(R.isReady(r));
    assert.strictEqual(r.growth, R.growthNeeded(r), 'no more than it needs');
    const gobies = s.counts.goby;
    R.tickResidents(s, 10000);
    assert.strictEqual(s.counts.goby, gobies);
    assert.ok(!R.isAsleep(s, r));
    assert.deepStrictEqual(R.mealsAhead(s, 1e5), []);
    const [last] = residentRaisedTo('deeplight', {}, false);
    last.counts.goby = most + 5;
    R.tickResidents(last, 10000);
    assert.strictEqual(last.counts.goby, most + 5);
    const egg = poolWithAnEgg();
    egg.counts.barnacle = most + 5;
    R.tickResidents(egg, 10000);
    assert.strictEqual(egg.counts.barnacle, most + 5);
    assert.ok(!R.isAsleep(egg, egg.res.list[0]));
  },
);

check(
  'two at their meals are told in the order the meals fall, each from the pool as the other left it',
  () => {
    const [s, r] = residentRaisedTo('scutlet', {}, false);
    s.res.top = 3;
    R.layEggs(s);
    const other = s.res.list[1];
    other.form = 'finling';
    other.diet = 'fish';
    s.counts.barnacle = R.SPARE + 2;
    s.counts.goby = R.SPARE + 50;
    r.mealIn = 30;
    other.mealIn = 10;
    const ahead = R.mealsAhead(s, 10 + R.MEAL_SECONDS[2]);
    assert.deepStrictEqual(
      ahead.map(meal => [meal.uid, meal.id, meal.in]),
      [
        ['r1', 'goby', 10],
        ['r0', 'barnacle', 30],
        ['r1', 'goby', 10 + R.MEAL_SECONDS[2]],
      ],
    );
  },
);

check(
  'feeding one by hand: a creature the pool has to spare, a care, and a rest before the next',
  () => {
    const most = R.SPARE;
    const [s, r] = residentRaisedTo('pincerpage', {}, false);
    s.counts.crab = most;
    assert.strictEqual(R.feedOne(s, 'r0'), null, 'nothing here to spare');
    s.counts.crab = most + 2;
    s.res.t = 77;
    assert.strictEqual(R.feedOne(s, 'r0'), 'crab');
    assert.strictEqual(s.counts.crab, most + 1);
    assert.deepStrictEqual([r.growth, r.gauge.shell, r.gauge.care], [1, 1, 1]);
    assert.deepStrictEqual(r.ate, {id: 'crab', at: 77, isByHand: true});
    assert.strictEqual(R.feedOne(s, 'r0'), null);
    s.counts.crab = most + 10;
    R.tickResidents(s, R.FEED_REST_SECONDS);
    assert.strictEqual(R.feedOne(s, 'r0'), 'crab');
    assert.strictEqual(R.feedOne(poolWithAnEgg(), 'r0'), null, 'not an egg');
    assert.ok(R.pet(s, 'r0'));
    assert.strictEqual(r.gauge.care, 3);
    const back = R.restoreResidents(JSON.parse(JSON.stringify(s.res))).list[0];
    assert.deepStrictEqual(back.ate, r.ate);
    for (const spoilt of ['crab', {id: 3, at: 1}, {id: 'crab', at: 'x'}, 7]) {
      const raw = {v: R.RES_VERSION, list: [{...r, ate: spoilt}]};
      assert.strictEqual(R.restoreResidents(raw).list[0].ate, null);
    }
  },
);

check(
  'residents kept by the numbers before the pace of weeks are as far along as they were',
  () => {
    const old = {
      v: 1,
      t: 9000,
      top: 4,
      list: [
        {uid: 'r0', form: 'rivetroe', growth: 150},
        {
          uid: 'r1',
          form: 'pincerpage',
          growth: 8,
          mealIn: 40,
          gauge: {care: 6},
        },
        {
          uid: 'r2',
          form: 'sabre',
          growth: 30,
          diet: 'fish',
          gauge: {springs: 1, tends: 4, fish: 30},
          route: ['rivetroe', 'scutlet', 'finling', 'bladefin', 'sabre'],
        },
      ],
    };
    const res = R.restoreResidents(old);
    assert.strictEqual(res.v, R.RES_VERSION);
    const [egg, grower, ready] = res.list;
    assert.strictEqual(egg.growth, R.HATCH_SECONDS / 2, 'half warm, as it was');
    assert.strictEqual(grower.form, 'pincerpage');
    assert.strictEqual(
      grower.growth,
      Math.ceil((8 / 12) * R.CREATURES_TO_GROW_BY_STAGE[2]),
    );
    assert.strictEqual(
      grower.gauge.care,
      R.CARE_MARK,
      'at its mark, as it was',
    );
    assert.ok(!R.isReady(grower));
    assert.ok(R.isReady(ready), 'one that was ready is ready');
    assert.strictEqual(ready.growth, R.CREATURES_TO_GROW_BY_STAGE[4]);
    assert.strictEqual(ready.gauge.springs, R.SPRING_MARK);
    assert.strictEqual(
      ready.gauge.tends,
      4,
      'a gauge its form is not decided by',
    );
    assert.strictEqual(ready.gauge.fish, 30);
    assert.deepStrictEqual(ready.route, old.list[2].route);
    const s = st();
    s.res = res;
    assert.strictEqual(R.heading(s, ready).to, 'tidecleaver');
    assert.strictEqual(R.heading(s, grower).to, 'bulwark');
    const again = R.restoreResidents(JSON.parse(JSON.stringify(res)));
    assert.deepStrictEqual(again, res);
    const last = R.FORMS.filter(form => form.stage === R.STAGES.length - 1);
    assert.strictEqual(last.length, 6);
    for (const {id, from} of last) {
      const grown = {
        uid: 'r0',
        form: id,
        growth: 20,
        gauge: {tends: 4, shell: 30},
        route: ['rivetroe', from[0], id],
      };
      const kept = R.restoreResidents({v: 1, top: 5, list: [grown]}).list[0];
      assert.strictEqual(kept.form, id);
      assert.strictEqual(kept.growth, 20);
      assert.deepStrictEqual([kept.gauge.tends, kept.gauge.shell], [4, 30]);
      assert.deepStrictEqual(kept.route, grown.route);
      assert.ok(R.isFinal(kept) && !R.isReady(kept));
    }
    const unknown = {uid: 'r1', form: 'krakenlet', growth: 3, gauge: {care: 2}};
    assert.deepStrictEqual(
      R.restoreResidents({v: 1, list: [unknown]}).list[0],
      unknown,
    );
    const fork = R.restoreResidents({
      v: 1,
      list: [
        {uid: 'r0', form: 'scutlet', growth: 5, gauge: {shell: 4, fish: 1}},
        {uid: 'r1', form: 'finling', growth: 6, gauge: {full: 2, lean: 4}},
      ],
    }).list;
    assert.strictEqual(
      fork[0].growth,
      (5 / 6) * R.CREATURES_TO_GROW_BY_STAGE[1],
    );
    assert.deepStrictEqual(
      [fork[0].gauge.shell, fork[0].gauge.fish],
      [
        (4 / 6) * R.CREATURES_TO_GROW_BY_STAGE[1],
        Math.ceil(R.CREATURES_TO_GROW_BY_STAGE[1] / 6),
      ],
    );
    assert.deepStrictEqual(
      [fork[1].gauge.full, fork[1].gauge.lean],
      [
        Math.ceil((2 / 12) * R.CREATURES_TO_GROW_BY_STAGE[2]),
        Math.ceil((4 / 12) * R.CREATURES_TO_GROW_BY_STAGE[2]),
      ],
    );
    s.res = {...res, list: fork};
    assert.strictEqual(R.heading(s, fork[0]).to, 'pincerpage');
    assert.strictEqual(R.heading(s, fork[1]).to, 'lanceprawn');
  },
);

check(
  'time away is eaten unseen: the last meal a picture could show the end of is forgotten, and one who ate nothing meanwhile keeps its own',
  () => {
    const s = st();
    s.best.goby = 1;
    R.layEggs(s);
    s.res.top = 3;
    R.layEggs(s);
    const [eater, sleeper] = s.res.list;
    Object.assign(eater, {form: 'scutlet', mealIn: 5});
    Object.assign(sleeper, {form: 'finling', diet: 'fish', mealIn: 5});
    s.counts.barnacle = R.SPARE + 50;
    s.counts.goby = R.SPARE + 1;
    R.tickResidents(s, 6);
    assert.ok(eater.ate !== null && sleeper.ate !== null);
    const kept = {...sleeper.ate};
    s.counts.goby = R.SPARE;
    s.counts.barnacle = R.SPARE;
    R.residentsAway(s, 4000, 4000);
    assert.deepStrictEqual(sleeper.ate, kept, 'asleep: as it was');
    s.counts.barnacle = R.SPARE + 50;
    R.residentsAway(s, 4000, 4000);
    assert.strictEqual(eater.ate, null, 'eaten unseen');
    eater.ate = {id: 'barnacle', at: 3, isByHand: false};
    assert.ok(R.mealsAhead(s, 2000).length > 0);
    assert.deepStrictEqual(eater.ate, {id: 'barnacle', at: 3, isByHand: false});
  },
);

check(
  'every fork and every outcome: one measure each, a mark reached goes up, a tie goes by what is set',
  () => {
    const to = (form, gauge, set = {}) => {
      const [s, r] = residentRaisedTo(form, gauge);
      Object.assign(r, set);
      const will = R.heading(s, r).to;
      assert.strictEqual(
        R.molt(s, 'r0', form).to,
        will,
        'it becomes what the card said',
      );
      return will;
    };
    assert.strictEqual(to('scutlet', {shell: 4, fish: 2}), 'pincerpage');
    assert.strictEqual(to('scutlet', {shell: 1, fish: 2}), 'finling');
    assert.strictEqual(
      to('scutlet', {shell: 3, fish: 3}, {diet: 'fish'}),
      'finling',
    );
    assert.strictEqual(
      to('scutlet', {shell: 3, fish: 3}, {diet: 'shell'}),
      'pincerpage',
    );
    assert.strictEqual(to('pincerpage', {care: R.CARE_MARK}), 'bulwark');
    assert.strictEqual(to('pincerpage', {care: R.CARE_MARK - 1}), 'lanceprawn');
    assert.strictEqual(to('finling', {full: 3, lean: 4}), 'lanceprawn');
    assert.strictEqual(to('finling', {full: 4, lean: 3}), 'bladefin');
    assert.strictEqual(
      to('finling', {full: 2, lean: 2}, {portion: 'lean'}),
      'lanceprawn',
    );
    assert.strictEqual(
      to('finling', {full: 2, lean: 2}, {portion: 'full'}),
      'bladefin',
    );
    assert.strictEqual(to('castellan', {tends: R.TEND_MARK}), 'reefwall');
    assert.strictEqual(to('castellan', {tends: R.TEND_MARK - 1}), 'barbican');
    assert.strictEqual(to('halberd', {bubbles: R.BUBBLE_MARK}), 'stormfist');
    assert.strictEqual(
      to('halberd', {bubbles: R.BUBBLE_MARK - 1}),
      'thornlance',
    );
    assert.strictEqual(to('sabre', {springs: R.SPRING_MARK}), 'tidecleaver');
    assert.strictEqual(to('sabre', {springs: 0}), 'deeplight');
    assert.strictEqual(to('bulwark', {care: 99}), 'castellan');
    assert.strictEqual(to('lanceprawn', {}), 'halberd');
    assert.strictEqual(to('bladefin', {}), 'sabre');
    const [s, r] = residentRaisedTo('bulwark');
    assert.ok(R.heading(s, r).isFixed);
    const [, last] = residentRaisedTo('stormfist');
    assert.strictEqual(R.heading(s, last).to, null);
    assert.ok(!R.isReady(last), 'the last stage never molts');
  },
);

check(
  'a molt clears the gauge and remembers the road; a wrong form, an unready one or a stranger is refused',
  () => {
    const [s, r] = residentRaisedTo('pincerpage', {
      care: R.CARE_MARK + 3,
      bubbles: 3,
    });
    assert.strictEqual(R.molt(s, 'r0', 'scutlet'), null);
    assert.strictEqual(R.molt(s, 'r9', 'pincerpage'), null);
    assert.ok(R.molt(s, 'r0', 'pincerpage'));
    assert.strictEqual(R.molt(s, 'r0', 'pincerpage'), null, 'done once');
    assert.strictEqual(r.form, 'bulwark');
    assert.strictEqual(r.growth, 0);
    assert.ok(Object.values(r.gauge).every(v => v === 0));
    assert.deepStrictEqual(r.route, ['rivetroe', 'bulwark']);
    assert.ok(s.res.seen.bulwark);
    assert.strictEqual(s.res.top, 3);
    assert.strictEqual(R.molt(s, 'r0', 'bulwark'), null, 'not ready');
  },
);

check(
  'places: a second at the first Crest, a third at the first Deepcrown, and they stay',
  () => {
    const s = poolWithAnEgg();
    assert.strictEqual(R.slots(s), 1);
    s.res.top = 3;
    assert.strictEqual(R.slots(s), 2);
    assert.deepStrictEqual(R.layEggs(s), ['r1']);
    s.res.top = 5;
    assert.strictEqual(R.slots(s), 3);
    s.res.list[0].form = 'barbican';
    R.release(s, 'r0', 'barbican');
    assert.strictEqual(
      R.slots(s),
      3,
      'returning one to the sea closes nothing',
    );
    assert.deepStrictEqual(R.layEggs(s), ['r2', 'r3']);
    assert.deepStrictEqual(
      s.res.list.map(r => r.name),
      [1, 2, 3],
    );
  },
);

check(
  'bubbles by hand count, twice while the water is stirred; stirring twice is still stirred once',
  () => {
    const [s, r] = residentRaisedTo('halberd', {}, false);
    R.markBubble(s);
    assert.strictEqual(r.gauge.bubbles, 1);
    R.stirWater(s);
    R.tickResidents(s, 10);
    R.stirWater(s);
    assert.strictEqual(s.res.stirLeft, R.STIRRED_SECONDS);
    assert.ok(R.isStirred(s));
    R.markBubble(s);
    assert.strictEqual(r.gauge.bubbles, 1 + R.STIRRED_BUBBLE);
    R.tickResidents(s, R.STIRRED_SECONDS);
    assert.ok(!R.isStirred(s));
    assert.strictEqual(s.res.stirLeft, 0);
    const egg = poolWithAnEgg();
    R.markBubble(egg);
    assert.strictEqual(egg.res.list[0].gauge.bubbles, 0);
  },
);

check(
  'tending and spring tides count; a spring tide leaves the residents be and takes only the creatures',
  () => {
    const [s, r] = residentRaisedTo('sabre', {}, false);
    R.markTends(s, 10);
    assert.strictEqual(r.gauge.tends, 10);
    s.counts.goby = 7;
    r.growth = 5;
    r.diet = 'fish';
    r.portion = 'lean';
    r.name = 'Sabre';
    s.life = S.lifeFor(30);
    s.res.auto = true;
    const kept = JSON.stringify(s.res);
    assert.ok(S.springTide(s) > 0);
    assert.strictEqual(JSON.stringify(s.res), kept);
    assert.strictEqual(s.counts.goby, 0);
    R.markSpring(s);
    assert.strictEqual(r.gauge.springs, 1);
    const old = JSON.parse(JSON.stringify(s));
    const fresh = S.newState(0);
    delete fresh.res;
    Object.assign(old, fresh);
    assert.deepStrictEqual(old.res, s.res);
  },
);

check(
  'time away: meals and warmth in part of it, up to ready; the clocks run all of it; nothing else counts',
  () => {
    const [s, r] = residentRaisedTo('pincerpage', {}, false);
    s.counts.barnacle = 1e4;
    s.res.stirLeft = 30;
    r.mealIn = 1;
    const seconds = (R.MEAL_SECONDS[2] * 4) / R.AWAY_SHARE_EATEN;
    const {ate} = R.residentsAway(s, seconds * 3, seconds);
    assert.strictEqual(ate, 4);
    assert.strictEqual(s.counts.barnacle, 1e4 - 4);
    assert.strictEqual(s.res.t, seconds * 3);
    assert.strictEqual(s.res.stirLeft, 0);
    assert.strictEqual(r.ate, null, 'a meal nobody saw is not one to show');
    assert.deepStrictEqual(
      [r.gauge.care, r.gauge.bubbles, r.gauge.tends, r.gauge.springs],
      [0, 0, 0, 0],
    );
    assert.strictEqual(R.residentsAway(s, 1e9, 1e9).ate, R.growthNeeded(r) - 4);
    assert.ok(R.isReady(r));
    assert.strictEqual(r.form, 'pincerpage', 'nobody molts while away');
    const egg = poolWithAnEgg();
    R.residentsAway(egg, 100, 100);
    assert.strictEqual(egg.res.list[0].growth, 100 * R.AWAY_SHARE_EATEN);
  },
);

check(
  "names: a player's own is cleaned, a number names a default one, and an empty one is the first again",
  () => {
    const s = poolWithAnEgg();
    assert.ok(R.rename(s, 'r0', '  Mo\u0007ss\tie the Magnificent  '));
    assert.strictEqual(s.res.list[0].name, 'Mossie the M');
    assert.ok(R.rename(s, 'r0', 5));
    assert.strictEqual(s.res.list[0].name, 5);
    assert.ok(R.rename(s, 'r0', ''));
    assert.strictEqual(s.res.list[0].name, 0);
    assert.ok(R.rename(s, 'r0', 99));
    assert.strictEqual(s.res.list[0].name, 0);
    assert.ok(!R.rename(s, 'r0', {}));
    assert.ok(!R.rename(s, 'r7', 'Ghost'));
  },
);

check(
  'company: residents add a little to all the pool makes, more as they grow; an egg adds nothing',
  () => {
    const s = st();
    s.counts.algae = 10;
    assert.strictEqual(R.giftMult(s), 1);
    assert.strictEqual(S.rates(s).resMult, 1);
    const alone = S.rates(s).total;
    s.best.goby = 1;
    R.layEggs(s);
    assert.strictEqual(S.rates(s).total, alone);
    s.res.list[0].form = 'castellan';
    assert.strictEqual(S.rates(s).resMult, 1 + R.OUTPUT_GIFT_BY_STAGE[4]);
    assert.ok(
      Math.abs(S.rates(s).total / alone - (1 + R.OUTPUT_GIFT_BY_STAGE[4])) <
        1e-12,
    );
  },
);

check('the rules draw no lots and read no clock', () => {
  const random = Math.random;
  const now = Date.now;
  Math.random = () => {
    throw new Error('no chance in the rules');
  };
  Date.now = () => {
    throw new Error('no clock in the rules');
  };
  try {
    const s = poolWithAnEgg();
    s.counts.barnacle = 1e5;
    s.counts.goby = 1e5;
    R.setAutoMolt(s, true);
    for (let i = 0; i < 4000; i++) {
      R.tickResidents(s, R.MEAL_SECONDS[1]);
      R.pet(s, 'r0');
      R.feedOne(s, 'r0');
      R.markBubble(s);
    }
    R.mealsAhead(s, 3600);
    R.residentsAway(s, 3600, 3600);
    R.restoreResidents(JSON.parse(JSON.stringify(s.res)));
    assert.ok(R.stageOf(s.res.list[0].form) >= 3);
  } finally {
    Math.random = random;
    Date.now = now;
  }
});

check(
  'every creature eaten is a creature of the pool; every form has its road in and out; six last forms',
  () => {
    for (const id of [...R.FOOD.shell, ...R.FOOD.fish]) {
      assert.ok(S.BY_ID[id], id);
    }
    assert.strictEqual(R.FORMS.length, 16);
    assert.strictEqual(R.STAGES.length, 6);
    const finals = R.FORMS.filter(form => form.stage === R.STAGES.length - 1);
    assert.strictEqual(finals.length, 6);
    for (const form of R.FORMS) {
      const branch = R.BRANCHES[form.id];
      const outs = !branch
        ? []
        : branch.to
          ? [branch.to]
          : branch.pick
            ? Object.values(branch.pick)
            : [branch.at, branch.below];
      assert.strictEqual(!branch, form.stage === 5, form.id);
      for (const out of outs) {
        assert.ok(
          R.FORM_BY_ID[out].from.includes(form.id),
          form.id + ' > ' + out,
        );
        assert.strictEqual(R.FORM_BY_ID[out].stage, form.stage + 1);
      }
      for (const from of form.from) {
        assert.ok(R.BRANCHES[from], form.id + ' grows from ' + from);
      }
      assert.strictEqual(form.from.length === 0, form.stage === 0, form.id);
    }
    const ids = R.FORMS.map(form => form.id).concat(R.STAGES);
    for (const word of FRANCHISE_WORDS) {
      assert.ok(!ids.includes(word), word);
    }
  },
);

check(
  'one sea for both shores, and both do best while the tide is in: the pool for the third of a tide its water is high, the reef for the 45% of one with high water in its middle',
  () => {
    const pool = st();
    const reef = {...st(), hab: 'reef'};
    const good = {tide: 0, reef: 0, poolOnly: 0};
    const steps = 44700;
    for (let i = 0; i < steps; i++) {
      pool.wall = reef.wall = momentAtTideShare((i + 0.25) / steps, 3);
      const isPool = S.isHighTide(pool);
      const isReef = S.isHighTide(reef);
      good.tide += isPool ? 1 : 0;
      good.reef += isReef ? 1 : 0;
      good.poolOnly += isPool && !isReef ? 1 : 0;
      assert.strictEqual(isPool, C.tideLevel(C.tidePhase(pool.wall)) >= 0.75);
      assert.strictEqual(
        isReef,
        Math.abs(C.tidePhase(reef.wall) - 0.5) < 0.225,
      );
    }
    assert.strictEqual(good.tide, steps / 3);
    assert.strictEqual(good.reef, steps * 0.45);
    assert.strictEqual(good.poolOnly, 0);
    for (const [shore, from, until] of [
      [pool, 1 / 3, 2 / 3],
      [reef, 0.275, 0.725],
    ]) {
      shore.wall = momentAtTideShare(from) - 1000;
      assert.ok(!S.isHighTide(shore));
      assert.ok(Math.abs(S.phase(shore).secondsLeft - 1) < 1e-6);
      shore.wall = momentAtTideShare(from) + 1000;
      assert.ok(S.isHighTide(shore));
      assert.ok(
        Math.abs(S.phase(shore).secondsLeft - ((until - from) * C.TIDE_S - 1)) <
          1e-6,
      );
      shore.wall = momentAtTideShare(until) - 1000;
      assert.ok(S.isHighTide(shore));
      assert.ok(Math.abs(S.phase(shore).secondsLeft - 1) < 1e-6);
      shore.wall = momentAtTideShare(until) + 1000;
      assert.ok(!S.isHighTide(shore));
      assert.ok(
        Math.abs(
          S.phase(shore).secondsLeft - ((1 - until + from) * C.TIDE_S - 1),
        ) < 1e-6,
      );
      assert.ok(S.phase(shore).sinceGoodEnded < 1e-4);
      shore.wall = momentAtTideShare(from);
      assert.ok(
        Math.abs(S.phase(shore).sinceGoodEnded - (1 - (until - from))) < 1e-9,
      );
      shore.wall = momentAtTideShare(until) - 1000;
      assert.ok(S.phase(shore).sinceGoodEnded > 1 - 1e-4);
      shore.wall = momentAtTideShare(0, 5);
      assert.ok(Math.abs(S.phase(shore).secondsLeft - from * C.TIDE_S) < 1e-6);
    }
    for (const [hab, share, first] of [
      ['tide', 1 / 3, 'algae'],
      ['reef', 0.45, 'coral'],
    ]) {
      for (let level = 0; level <= 4; level++) {
        const s = {...st(), hab, up: {tide: level}};
        s.counts[first] = 10;
        let sum = 0;
        for (let i = 0; i < 6000; i++) {
          s.wall = momentAtTideShare((i + 0.5) / 6000, 9);
          sum += S.rates(s).tideMult;
        }
        const mean = 1 + share * (S.TIDE_BONUS + 0.25 * level - 1);
        assert.ok(Math.abs(sum / 6000 - mean) < 1e-9, hab + ' at ' + level);
      }
    }
    const s = st();
    s.pearls = REEF_PEARLS;
    S.openHabitats(s);
    s.counts.algae = 10;
    S.switchTo(s, 'reef', 0);
    s.counts.coral = 10;
    const reefMade = S.rates(s).total;
    const poolMade = S.everyShore(s) - reefMade;
    assert.ok(reefMade > 0 && poolMade > 0);
    s.wall = momentAtTideShare(0.3);
    assert.strictEqual(S.rates(s).tideMult, 1.5);
    assert.strictEqual(S.everyShore(s), reefMade * 1.5 + poolMade);
    s.wall = momentAtTideShare(0.5);
    assert.strictEqual(S.everyShore(s), (reefMade + poolMade) * 1.5);
  },
);

check(
  "tides are counted by the wall's clock: one for each high water begun, however the moment is reached, never one twice and never backwards",
  () => {
    const s = st();
    for (let i = 0; i < 3 * C.TIDE_S; i += 50) {
      S.tick(s, 50);
    }
    assert.strictEqual(s.tides, 3);
    assert.strictEqual(s.wall, 3 * TIDE_MS);
    assert.strictEqual(s.tideN, 3);
    S.setMoment(s, momentAtTideShare(0.4, 10), 480);
    assert.strictEqual(s.tides, 11);
    assert.strictEqual(s.wall, momentAtTideShare(0.4, 10));
    assert.strictEqual(s.zone, 480);
    S.setMoment(s, momentAtTideShare(0.4, 4), 480);
    assert.strictEqual(s.tides, 11);
    assert.strictEqual(s.tideN, 11);
    S.tick(s, C.TIDE_S * 2);
    assert.strictEqual(s.tides, 11);
    S.setMoment(s, momentAtTideShare(0.4, 10), 0);
    assert.strictEqual(s.tides, 11);
    S.setMoment(s, momentAtTideShare(0.4, 11), 0);
    assert.strictEqual(s.tides, 12);
    const late = S.newState(momentAtTideShare(0.5, 1000));
    assert.strictEqual(late.tides, 0);
    S.tick(late, C.TIDE_S * 0.5);
    assert.strictEqual(late.tides, 0);
    S.tick(late, C.TIDE_S * 0.5);
    assert.strictEqual(late.tides, 1);
    const deeds = S.ACHIEVEMENTS.filter(a => a.kind === 'tides');
    assert.deepStrictEqual(
      deeds.map(a => a.id),
      ['tides_2', 'tides_14', 'tides_60'],
    );
    const days = S.newState(momentAtTideShare(0, 2000));
    S.tick(days, 86400);
    assert.deepStrictEqual(
      S.checkAchievements(days).map(a => a.id),
      ['tides_2'],
    );
    S.tick(days, 86400 * 5.5);
    assert.strictEqual(days.tides, 13);
    assert.strictEqual(S.checkAchievements(days).length, 0);
    S.tick(days, 86400);
    assert.deepStrictEqual(
      S.checkAchievements(days).map(a => a.id),
      ['tides_14'],
    );
  },
);

check(
  "a spring tide has nothing to do with the light or the sea: the pool's moment stays where it is",
  () => {
    const s = S.newState(1000);
    S.setMoment(s, momentAtTideShare(0.5, 77) + 123, -300);
    const tides = s.tides;
    s.life = S.lifeFor(2);
    s.counts.algae = 7;
    s.last = 5000;
    assert.strictEqual(S.springTide(s), 2);
    assert.strictEqual(s.counts.algae, 0);
    assert.strictEqual(s.wall, momentAtTideShare(0.5, 77) + 123);
    assert.strictEqual(s.zone, -300);
    assert.strictEqual(s.tideN, 78);
    assert.strictEqual(s.tides, tides);
    assert.ok(S.isHighTide(s));
    for (const key of ['wall', 'zone', 'tideN', 'tides']) {
      assert.ok(S.KEPT_THROUGH_SPRING_TIDE.includes(key), key);
    }
    assert.ok(!('tideT' in S.newState(0)));
  },
);

check(
  'time away asks only how long: it pays the same at high water as at low, and moves no clock',
  () => {
    const paid = phi => {
      const s = st();
      s.counts.algae = 5;
      s.wall = momentAtTideShare(phi);
      const got = S.offline(s, 1000);
      assert.strictEqual(s.wall, momentAtTideShare(phi));
      assert.strictEqual(s.tides, 0);
      return got;
    };
    assert.strictEqual(paid(0.5), 5 * 1000 * 0.5);
    assert.strictEqual(paid(0), paid(0.5));
  },
);

check(
  "a wait is told through the tide as it will turn, not at the moment's rate",
  () => {
    const pool = phi => {
      const s = st();
      s.counts.algae = 10;
      s.wall = momentAtTideShare(phi, 3);
      return s;
    };
    const bonus = S.TIDE_BONUS;
    const still = S.rates(pool(0)).total;
    const third = C.TIDE_S / 3;
    const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, b);
    assert.ok(near(S.secondsToGather(pool(0), still * 100), 100));
    assert.ok(near(S.secondsToGather(pool(0.5), still * bonus * 100), 100));
    assert.strictEqual(S.secondsToGather(pool(0), 0), 0);
    assert.strictEqual(S.secondsToGather(pool(0), -5), 0);
    assert.strictEqual(S.secondsToGather(st(), 5), Infinity, 'nobody gathers');
    assert.ok(
      near(
        S.secondsToGather(pool(0), still * (third + bonus * 600)),
        third + 600,
      ),
    );
    assert.ok(
      near(
        S.secondsToGather(pool(0.5), still * ((bonus * third) / 2 + 900)),
        third / 2 + 900,
      ),
    );
    const tide = still * C.TIDE_S * (1 + (bonus - 1) / 3);
    for (const phi of [0, 0.2, 0.4, 0.9]) {
      assert.ok(near(S.secondsToGather(pool(phi), 7 * tide), 7 * C.TIDE_S));
    }
    check('what it says is what ticking gives', () => {
      const s = pool(0.3);
      const told = S.secondsToGather(s, still * 4e4);
      const before = s.n;
      for (let i = 0; i < Math.floor(told); i++) {
        S.tick(s, 1);
      }
      assert.ok(
        Math.abs(s.n - before - still * 4e4) < still * bonus,
        String(s.n - before),
      );
    });
    check(
      "and past the tide's end, where the walk begins again at low water: on the pool alone and with the reef stood on beside it, for most of a tide's worth and for seven tides less a little",
      () => {
        const alone = phi => pool(phi);
        const beside = phi => {
          const s = pool(phi);
          s.pearls = REEF_PEARLS;
          S.openHabitats(s);
          assert.strictEqual(S.switchTo(s, 'reef', 0), 0);
          s.counts.coral = 4;
          assert.ok(S.everyShore(s) > S.rates(s).total, 'both shores gather');
          return s;
        };
        for (const make of [alone, beside]) {
          for (const phi of [0.5, 0.9, 0.999]) {
            const whole = make(phi);
            for (let i = 0; i < C.TIDE_S / 10; i++) {
              S.tick(whole, 10);
            }
            const most = S.everyShore(make(0.5));
            for (const amount of [0.9 * whole.n, 7 * whole.n - most * 60]) {
              const s = make(phi);
              const told = S.secondsToGather(s, amount);
              for (let i = 0; i < Math.floor(told / 10); i++) {
                S.tick(s, 10);
              }
              S.tick(s, told % 10);
              assert.ok(
                Math.abs(s.n - amount) < most * 60,
                `${phi}: ${told} s gathered ${s.n} of ${amount}`,
              );
            }
          }
        }
      },
    );
    check(
      'the tide upgrade is in it, and a shore set aside gathers too, by its own good time',
      () => {
        const s = pool(0);
        s.up = {...s.up, tide: 2};
        assert.ok(
          near(
            S.secondsToGather(s, still * (third + (bonus + 0.5) * 600)),
            third + 600,
          ),
        );
        const both = pool(0.3);
        both.pearls = REEF_PEARLS;
        S.openHabitats(both);
        assert.strictEqual(S.switchTo(both, 'reef', 0), 0);
        both.counts.coral = 0;
        const until = (1 / 3 - 0.3) * C.TIDE_S;
        const rate = S.everyShore(both);
        assert.ok(rate > 0);
        assert.ok(
          near(
            S.secondsToGather(both, rate * until + rate * bonus * 50),
            until + 50,
          ),
        );
      },
    );
  },
);

check(
  'the pace of weeks: the kinds a pool meets after its first day are each dearer than the last, and each takes a stronger pool to be worth its price (its price over what one makes), so that they are met one after another and not all at once',
  () => {
    const late = [
      'otter',
      'seal',
      'clown',
      'trigger',
      'lion',
      'mantis',
      'ray',
      'grouper',
      'shark',
      'dolphin',
      'orca',
    ];
    const worth = id => S.BY_ID[id].cost / S.BY_ID[id].prod;
    for (let i = 1; i < late.length; i++) {
      assert.ok(S.BY_ID[late[i]].cost > S.BY_ID[late[i - 1]].cost, late[i]);
      assert.ok(worth(late[i]) > worth(late[i - 1]), late[i]);
      assert.ok(
        worth(late[i]) < worth(late[i - 1]) * WORTH_RATIO_MOST,
        late[i],
      );
    }
    const paced = {
      otter: [4e17, 9e10],
      seal: [7.5e20, 2e12],
      clown: [4.8e24, 3e13],
      trigger: [1.8e25, 6e13],
      lion: [7e25, 1e14],
      mantis: [3e27, 4e14],
      ray: [1.6e29, 2e15],
      grouper: [2.1e31, 1e16],
      shark: [3e33, 3e16],
      dolphin: [2.3e36, 1e17],
      orca: [1e40, 5e17],
    };
    assert.deepStrictEqual(Object.keys(paced), late);
    for (const [id, [cost, prod]] of Object.entries(paced)) {
      assert.strictEqual(S.BY_ID[id].cost, cost, id);
      assert.strictEqual(S.BY_ID[id].prod, prod, id);
    }
    assert.strictEqual(S.BY_ID.eel.cost, 1.5e14);
    assert.strictEqual(S.BY_ID.lobster.cost, 1.2e12);
    assert.deepStrictEqual(
      ['coral', 'urchin', 'shrimp'].map(id => S.BY_ID[id].cost),
      [10, 150, 2e3],
    );
    assert.strictEqual(S.PEARL_LIFE_SCALE, 1.6e8);
    assert.strictEqual(S.CARE_STEP, 0.03);
    assert.strictEqual(S.CARE_SECONDS, 3700);
  },
);

check(
  'the last level of three upgrades is what the pearls of the third month are for: each costs more than any level there was before, and all the upgrades together cost more than a pool without the reef can hold and less than one with it can',
  () => {
    const sumOf = (id, max) =>
      Array.from({length: max}, (_, level) => S.upCost(id, level)).reduce(
        (a, b) => a + b,
        0,
      );
    const last = {harmony: 324, bloom: 400, shells: 320};
    const dearestBefore = Math.max(
      ...S.UPGRADES.flatMap(up =>
        Array.from({length: up.max - (up.id in last ? 1 : 0)}, (_, level) =>
          S.upCost(up.id, level),
        ),
      ),
    );
    for (const [id, cost] of Object.entries(last)) {
      const up = S.UPGRADES.find(u => u.id === id);
      assert.strictEqual(S.upCost(id, up.max - 1), cost, id);
      assert.ok(cost > dearestBefore, id);
    }
    const all = S.UPGRADES.reduce((sum, up) => sum + sumOf(up.id, up.max), 0);
    assert.strictEqual(all, 2969);
    assert.ok(all > 1200 && all < 4000);
    const s = st();
    s.pearls = 4000;
    s.up = {harmony: 4, bloom: 3, shells: 2};
    for (const id of Object.keys(last)) {
      assert.ok(S.canUpgrade(s, id), id);
      assert.ok(S.upgrade(s, id), id);
      assert.ok(!S.canUpgrade(s, id), id);
    }
    assert.strictEqual(s.spent, 324 + 400 + 320);
  },
);

check(
  'a shore kept as before (one whose creatures are from the rules before these) costs and makes what it did; the mark goes with the shore when it is set aside, and with the spring tide that washes it',
  () => {
    const s = st();
    s.pearls = REEF_PEARLS;
    S.openHabitats(s);
    S.switchTo(s, 'reef', 0);
    s.counts.coral = 30;
    s.counts.shrimp = 4;
    s.counts.clown = 2;
    assert.strictEqual(s.asBefore, false);
    const now = S.rates(s).per.clown.out;
    assert.strictEqual(now, 2 * S.BY_ID.clown.prod);
    assert.strictEqual(S.price(s, 'clown'), S.cost('clown', 2));
    assert.strictEqual(S.kindOn(s, 'clown'), S.BY_ID.clown);
    S.keepShoresAsBefore(s);
    assert.strictEqual(s.asBefore, true);
    assert.strictEqual(S.rates(s).per.clown.out, 2 * 800);
    assert.strictEqual(S.price(s, 'clown'), Math.ceil(3e4 * 1.15 ** 2));
    assert.strictEqual(S.kindOn(s, 'clown').prod, 800);
    assert.strictEqual(S.kindOn(s, 'coral'), S.BY_ID.coral);
    assert.strictEqual(S.price(s, 'coral'), S.cost('coral', 30));
    S.keepShoresAsBefore(s);
    assert.strictEqual(s.asBefore, true);
    S.switchTo(s, 'tide', 0);
    assert.strictEqual(s.asBefore, false);
    assert.strictEqual(s.away.reef.asBefore, true);
    s.counts.lobster = 3;
    s.counts.starfish = 6;
    s.counts.anemone = 12;
    s.counts.barnacle = 48;
    s.counts.algae = 200;
    s.counts.otter = 1;
    assert.strictEqual(S.rates(s).per.otter.out, S.BY_ID.otter.prod);
    const reef = S.rates({...s, ...s.away.reef, hab: 'reef'});
    assert.strictEqual(reef.per.clown.out, 2 * 800);
    assert.ok(S.everyShore(s) < S.rates(s).total + 2 * S.BY_ID.clown.prod);
    s.life = S.lifeFor(S.pearlsEarned(s) + 1);
    assert.ok(S.springTide(s) > 0);
    assert.strictEqual(s.asBefore, false);
    assert.strictEqual(s.away.reef.asBefore, true);
    S.switchTo(s, 'reef', 0);
    assert.strictEqual(s.asBefore, true);
    s.peak = {tide: 5e6, reef: 9e20};
    assert.strictEqual(S.careCost(s), Math.ceil(S.CARE_SECONDS * 9e20));
    s.life = S.lifeFor(S.pearlsEarned(s) + 1);
    assert.ok(S.springTide(s) > 0);
    assert.strictEqual(s.asBefore, false);
    assert.strictEqual(S.price(s, 'clown'), S.cost('clown', 0));
    assert.deepStrictEqual(s.peak, {tide: 5e6});
    assert.strictEqual(S.careCost(s), Math.ceil(S.CARE_SECONDS * 5e6));
    s.counts.coral = 5;
    S.tick(s, 1);
    const best = s.peak.reef;
    assert.ok(best > 0);
    s.life = S.lifeFor(S.pearlsEarned(s) + 1);
    assert.ok(S.springTide(s) > 0);
    assert.strictEqual(s.peak.reef, best);
    const plain = st();
    plain.counts.algae = 5;
    plain.away = {reef: {...st(), counts: {...st().counts, coral: 9}}};
    S.keepShoresAsBefore(plain);
    assert.strictEqual(plain.asBefore, false);
    assert.strictEqual(plain.away.reef.asBefore, false);
    assert.strictEqual(st().asBefore, false);
    assert.ok(!S.KEPT_THROUGH_SPRING_TIDE.includes('asBefore'));
  },
);

console.log('sim tests passed');
