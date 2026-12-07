// Run: node tidepool/test/sim.test.js
import assert from 'assert';
import * as S from '../src/domain/sim.js';

const st = () => S.newState(0);

// a lone producer is always fed
{
  const s = st();
  s.counts.algae = 5;
  const r = S.rates(s);
  assert.strictEqual(r.per.algae.out, 5);
  assert.strictEqual(r.harmony, 1);
}

// consumers starve in proportion to missing prey, and prey is shared between its consumers
{
  const s = st();
  s.counts.algae = 3;
  s.counts.barnacle = 2;
  assert.strictEqual(S.rates(s).per.barnacle.fed, 0.5);
  s.counts.snail = 1; // demand 6 + 4 = 10 against 3 algae
  const r = S.rates(s);
  assert.strictEqual(r.per.barnacle.fed, 0.3);
  assert.strictEqual(r.per.snail.fed, 0.3);
  assert.strictEqual(r.harmony, 0.3);
  assert.ok(Math.abs(r.per.snail.out - 70 * 0.09) < 1e-9);
} // hunger bites twice

// a fed, varied pool earns the harmony bonus; a starving one does not
{
  const s = st();
  s.counts.algae = 3;
  s.counts.barnacle = 1;
  assert.ok(Math.abs(S.rates(s).harmonyMult - 1.1) < 1e-9);
  s.counts.algae = 0;
  assert.strictEqual(S.rates(s).harmonyMult, 1);
}

// milestones double output
{
  assert.strictEqual(S.milestoneMult(9), 1);
  assert.strictEqual(S.milestoneMult(10), 2);
  assert.strictEqual(S.milestoneMult(25), 4);
  assert.strictEqual(S.nextMilestone(25), 50);
}

// buying: cost grows, capacity blocks, locked species cannot be bought
{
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
}

// high tide boosts production and tides are counted
{
  const s = st();
  s.counts.algae = 10;
  const low = S.rates(s).total;
  s.tideT = S.TIDE_HIGH_FROM;
  assert.strictEqual(S.rates(s).total, low * 1.5);
  s.tideT = 89;
  S.tick(s, 2);
  assert.strictEqual(s.tides, 1);
}

// spring tide: pearls from lifetime earnings, everything else resets, pearls boost output
{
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
}

// offline: nothing under a minute, half rate, capped at four hours, tide averaged out
{
  const s = st();
  s.counts.algae = 10;
  s.tideT = S.TIDE_HIGH_FROM;
  assert.strictEqual(S.offline(s, 30), 0);
  assert.strictEqual(S.offline(s, 100), 20 * 100 * 0.5);
  assert.strictEqual(S.offline(s, 1e9), 20 * 4 * 3600 * 0.5);
}

// number formatting
{
  assert.strictEqual(S.fmt(0), '0');
  assert.strictEqual(S.fmt(2.5), '2.5');
  assert.strictEqual(S.fmt(999.9), '999');
  assert.strictEqual(S.fmt(1500), '1.50K');
  assert.strictEqual(S.fmt(2.5e7), '25.0M');
}

// a kind past a milestone feeds more mouths
{
  const s = st();
  s.counts.algae = 10;
  s.counts.barnacle = 6;
  assert.strictEqual(S.food(s, 'algae'), 20);
  assert.strictEqual(S.rates(s).per.barnacle.fed, 1);
}

// bloom: fills while everyone is fed, doubles output, drains when someone goes hungry
{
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
}

// pearl upgrades: paid from unspent pearls, kept through a spring tide
{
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
}

// achievements: earned once, kept, and each adds to output
{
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
} // the spring tide itself is one more

// the shell holds 20 new pearls at first, and ten more after every spring tide
{
  const s = S.newState(0);
  s.life = 1e30;
  assert.strictEqual(S.pearlsOnReset(s), 20);
  S.springTide(s);
  assert.strictEqual(s.pearls, 20);
  s.life = 1e30;
  assert.strictEqual(S.pearlsOnReset(s), 30);
}
// visitors: a gift of nutrients, a pearl from the seahorse, bloom from the jellyfish; kept through a spring tide
{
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
}
// a pool never owns more than PEARL_MAX pearls
{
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
}
// decorations: each copy dearer, a limit on how many, kept through a spring tide
{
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
}
// a second shore: opens with pearls, keeps its own pool, shares the nutrients, and keeps working
{
  const s = S.newState(0);
  s.counts.algae = 20;
  s.n = 500;
  s.level = 2;
  s.decor.push({id: 'wood', x: 0.5, y: 0.5, f: 0});
  assert.strictEqual(S.switchTo(s, 'reef', 1000), -1);
  s.pearls = 250;
  assert.deepStrictEqual(S.openHabitats(s), ['reef']);
  assert.strictEqual(S.pearlMax(s), 2000);
  // open is not yet seen: a shore is seen once the player has stood on it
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
  // the shore set aside keeps working: its output comes here, and a tap counts it
  assert.strictEqual(S.everyShore(s), alone + S.rates(s).total);
  const had = s.n;
  S.tick(s, 1);
  assert.strictEqual(s.n, had + S.everyShore(s));
  assert.ok(S.tapValue(s) > alone * 0.1);
  // and so it does while the game is closed, at the rate time away pays
  const still = S.offline(s, 100);
  assert.ok(still >= (alone / S.rates({...s, hab: 'tide'}).tideMult) * 50);
  s.tideT = 10;
  assert.ok(S.isHighTide(s));
  s.tideT = 300;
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
}
// a shore set aside before nutrients were shared still has its own: they come along on crossing
{
  const s = S.newState(0);
  s.habs = {reef: true};
  s.away = {reef: {...S.newState(0), n: 70, last: 1}};
  s.n = 30;
  S.switchTo(s, 'reef', 1000);
  assert.strictEqual(s.n, 100);
  // none stay behind, and a game from before sharing finds a number there, not nothing
  assert.strictEqual(s.away.tide.n, 0);
  S.switchTo(s, 'tide', 2000);
  assert.strictEqual(s.n, 100);
}
// tending: costs what the shores make at their best, adds to every shore, and outlives a spring tide
{
  const s = S.newState(0);
  assert.ok(!S.canTend(s));
  s.counts.algae = 10;
  S.tick(s, 1);
  const rate = S.rates(s).total;
  assert.strictEqual(S.careCost(s), Math.ceil(S.CARE_SECONDS * rate));
  // a step big enough to count as a purchase of its own, within reach in a sitting or two
  assert.ok(S.CARE_STEP >= 0.03 && S.CARE_SECONDS <= 2 * 3600);
  s.n = S.careCost(s) - 1;
  assert.ok(!S.tend(s));
  s.n = S.careCost(s) * 3;
  const first = S.careCost(s);
  assert.ok(S.tend(s));
  assert.strictEqual(s.care, 1);
  assert.ok(Math.abs(S.rates(s).total - rate * (1 + S.CARE_STEP)) < 1e-9);
  // the next one costs for the stronger shore: the price follows the pool
  assert.ok(Math.abs(S.careCost(s) - first * (1 + S.CARE_STEP)) <= 1);
  // it does not get cheaper for a smaller pool, nor for a tide ridden
  s.life = S.lifeFor(1);
  S.springTide(s);
  assert.strictEqual(s.care, 1);
  s.counts.algae = 1;
  assert.ok(S.careCost(s) > first);
  assert.ok(Math.abs(S.rates(s).total - 1 * 1.02 * (1 + S.CARE_STEP)) < 1e-9);
}
// pearls are counted over all the life the tides have carried off: when a tide is ridden changes nothing
{
  const early = S.newState(0);
  early.life = S.lifeFor(10);
  assert.strictEqual(S.springTide(early), 10);
  early.life = S.lifeFor(20) - S.lifeFor(10);
  assert.strictEqual(S.springTide(early), 10);
  const late = S.newState(0);
  late.life = S.lifeFor(20);
  assert.strictEqual(S.springTide(late), 20);
  assert.strictEqual(early.pearls, late.pearls);
  // what the shell cannot hold waits for the next tide
  const over = S.newState(0);
  over.life = S.lifeFor(50);
  assert.strictEqual(S.pearlsWaiting(over), 50);
  assert.strictEqual(S.springTide(over), 20);
  assert.strictEqual(over.life, 0);
  assert.strictEqual(S.pearlsOnReset(over), 30);
  assert.strictEqual(S.springTide(over), 30);
  assert.strictEqual(over.pearls, 50);
  // a single pearl is enough to ride for
  const one = S.newState(0);
  one.life = S.lifeFor(1);
  assert.ok(S.canRide(one) && !S.isShellFull(one));
}
// a pearl a seahorse gives is beside the count: it takes nothing from what is waiting
{
  const s = S.newState(0);
  s.counts.algae = 5;
  s.pearls = 100;
  s.life = S.lifeFor(115) - S.lifeFor(100);
  assert.strictEqual(S.pearlsOnReset(s), 15);
  S.visit(s, 'seahorse');
  assert.strictEqual(s.pearls, 101);
  assert.strictEqual(s.gifts, 1);
  assert.ok(S.pearlsOnReset(s) >= 15);
}
// a gift of shells once a day, growing with the days in a row
{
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
}
// tending is priced by the best shore alone: a second shore as good as the first has it come twice as often
{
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
  // a stronger reef sets the price instead
  s.counts.coral = 20;
  S.tick(s, 1);
  assert.ok(S.careCost(s) > one * 1.5);
  // and no kind waits for anything but the kind before it
  assert.ok(S.SPECIES.every(k => !k.care));
}

console.log('sim tests passed');
