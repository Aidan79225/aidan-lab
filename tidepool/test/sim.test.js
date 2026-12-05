// Run: node tidepool/test/sim.test.js
const assert = require("assert");
const S = require("../sim.js");

const st = () => S.newState(0);

// a lone producer is always fed
{ const s = st(); s.counts.algae = 5; const r = S.rates(s); assert.strictEqual(r.per.algae.out, 5); assert.strictEqual(r.harmony, 1); }

// consumers starve in proportion to missing prey, and prey is shared between its consumers
{ const s = st(); s.counts.algae = 3; s.counts.barnacle = 2;
  assert.strictEqual(S.rates(s).per.barnacle.fed, 0.5);
  s.counts.snail = 1;                       // demand 6 + 4 = 10 against 3 algae
  const r = S.rates(s); assert.strictEqual(r.per.barnacle.fed, 0.3); assert.strictEqual(r.per.snail.fed, 0.3); assert.strictEqual(r.harmony, 0.3);
  assert.ok(Math.abs(r.per.snail.out - 70 * 0.09) < 1e-9); }           // hunger bites twice

// a fed, varied pool earns the harmony bonus; a starving one does not
{ const s = st(); s.counts.algae = 3; s.counts.barnacle = 1; assert.ok(Math.abs(S.rates(s).harmonyMult - 1.1) < 1e-9);
  s.counts.algae = 0; assert.strictEqual(S.rates(s).harmonyMult, 1); }

// milestones double output
{ assert.strictEqual(S.milestoneMult(9), 1); assert.strictEqual(S.milestoneMult(10), 2); assert.strictEqual(S.milestoneMult(25), 4); assert.strictEqual(S.nextMilestone(25), 50); }

// buying: cost grows, capacity blocks, locked species cannot be bought
{ const s = st(); assert.ok(S.buy(s, "algae")); assert.strictEqual(s.n, 0); assert.strictEqual(S.cost("algae", 1), 12);
  s.n = 1e9; assert.ok(!S.unlocked(s, "snail")); assert.ok(!S.buy(s, "snail")); assert.ok(S.buy(s, "barnacle")); assert.ok(S.unlocked(s, "snail"));
  s.counts.algae = S.capacity(0) - 1; assert.ok(!S.buy(s, "algae")); assert.ok(S.expand(s)); assert.ok(S.buy(s, "algae")); }

// high tide boosts production and tides are counted
{ const s = st(); s.counts.algae = 10; const low = S.rates(s).total; s.tideT = S.TIDE_HIGH_FROM; assert.strictEqual(S.rates(s).total, low * 1.5);
  s.tideT = 89; S.tick(s, 2); assert.strictEqual(s.tides, 1); }

// spring tide: pearls from lifetime earnings, everything else resets, pearls boost output
{ const s = st(); assert.strictEqual(S.springTide(s), 0); s.life = 4 * S.PRESTIGE_AT; s.counts.algae = 7; s.level = 2;
  assert.strictEqual(S.springTide(s), 2); assert.strictEqual(s.counts.algae, 0); assert.strictEqual(s.level, 0); assert.strictEqual(s.pearls, 2);
  s.counts.algae = 1; assert.ok(Math.abs(S.rates(s).total - 1.2) < 1e-9); }

// offline: nothing under a minute, half rate, capped at four hours, tide averaged out
{ const s = st(); s.counts.algae = 10; s.tideT = S.TIDE_HIGH_FROM; assert.strictEqual(S.offline(s, 30), 0);
  assert.strictEqual(S.offline(s, 100), 20 * 100 * 0.5); assert.strictEqual(S.offline(s, 1e9), 20 * 4 * 3600 * 0.5); }

// number formatting
{ assert.strictEqual(S.fmt(0), "0"); assert.strictEqual(S.fmt(2.5), "2.5"); assert.strictEqual(S.fmt(999.9), "999"); assert.strictEqual(S.fmt(1500), "1.50K"); assert.strictEqual(S.fmt(2.5e7), "25.0M"); }

// a kind past a milestone feeds more mouths
{ const s = st(); s.counts.algae = 10; s.counts.barnacle = 6; assert.strictEqual(S.food(s, "algae"), 20); assert.strictEqual(S.rates(s).per.barnacle.fed, 1); }

// bloom: fills while everyone is fed, doubles output, drains when someone goes hungry
{ const s = st(); s.counts.algae = 3; s.counts.barnacle = 1; const base = S.rates(s).total; S.tick(s, 39); assert.strictEqual(S.rates(s).total, base); S.tick(s, 2);
  assert.strictEqual(S.rates(s).total, base * 2); assert.strictEqual(s.blooms, 1); s.counts.barnacle = 5; S.tick(s, 1); assert.ok(s.bloom < 1); }

// pearl upgrades: paid from unspent pearls, kept through a spring tide
{ const s = st(); assert.ok(!S.upgrade(s, "tap")); s.pearls = 4; const v = S.tapValue(s); assert.ok(S.upgrade(s, "tap")); assert.strictEqual(S.tapValue(s), v * 2);
  assert.strictEqual(S.pearlsFree(s), 3); assert.ok(S.upgrade(s, "tap")); assert.strictEqual(S.pearlsFree(s), 0); assert.ok(!S.upgrade(s, "room"));
  s.pearls = 100; assert.ok(S.upgrade(s, "room")); assert.strictEqual(S.cap(s), 35); assert.ok(S.upgrade(s, "cheap")); assert.strictEqual(S.price(s, "algae"), 10); assert.strictEqual(S.price(s, "barnacle"), 114);
  assert.ok(S.upgrade(s, "start")); s.life = S.PRESTIGE_AT; S.springTide(s); assert.strictEqual(s.n, 1000); assert.strictEqual(s.up.tap, 2); assert.strictEqual(s.springs, 1); }

// achievements: earned once, kept, and each adds to output
{ const s = st(); s.counts.algae = 50; const base = S.rates(s).total; const got = S.checkAchievements(s).map(a => a.id);
  assert.deepStrictEqual(got, ["algae_50", "total_50"]); assert.strictEqual(S.checkAchievements(s).length, 0);
  assert.ok(Math.abs(S.rates(s).total - base * 1.04) < 1e-6); s.life = S.PRESTIGE_AT; S.springTide(s); S.checkAchievements(s); assert.strictEqual(S.achCount(s), 3); } // the spring tide itself is one more


// the shell holds 20 new pearls at first, and ten more after every spring tide
{ const s = S.newState(0); s.life = 1e30; assert.strictEqual(S.pearlsOnReset(s), 20); S.springTide(s); assert.strictEqual(s.pearls, 20); s.life = 1e30; assert.strictEqual(S.pearlsOnReset(s), 30); }
// visitors: a gift of nutrients, a pearl from the seahorse, bloom from the jellyfish; kept through a spring tide
{ const s = S.newState(0); s.counts.algae = 9; s.counts.barnacle = 1; const n0 = s.n; const a = S.visit(s, "turtle"); assert.ok(a.n > 0 && s.n === n0 + a.n);
  S.visit(s, "seahorse"); assert.strictEqual(s.pearls, 1); S.visit(s, "jelly"); assert.strictEqual(s.bloom, 1); assert.strictEqual(s.blooms, 1);
  assert.strictEqual(S.achValue(s, "visit"), 3); assert.strictEqual(S.achValue(s, "guests"), 3); s.life = S.PRESTIGE_AT; S.springTide(s); assert.strictEqual(s.visits.turtle, 1); }
// a pool never owns more than PEARL_MAX pearls
{ const s = S.newState(0); s.pearls = S.PEARL_MAX - 5; s.springs = 50; s.life = 1e30; assert.strictEqual(S.pearlsOnReset(s), 5); S.springTide(s); assert.strictEqual(s.pearls, S.PEARL_MAX);
  s.life = 1e30; assert.strictEqual(S.pearlsOnReset(s), 0); S.visit(s, "seahorse"); assert.strictEqual(s.pearls, S.PEARL_MAX); }
// decorations: each copy dearer, a limit on how many, kept through a spring tide
{ const s = S.newState(0); assert.strictEqual(S.decorate(s, "carpet"), -1); s.n = 1e30; assert.strictEqual(S.decorate(s, "carpet"), 0); assert.strictEqual(S.decorPrice(s, "carpet"), 800);
  for (let i = 0; i < 40; i++) S.decorate(s, "seiryu"); assert.strictEqual(s.decor.length, S.DECOR_MAX); assert.ok(S.undecorate(s, "carpet")); assert.strictEqual(S.decorOwned(s, "carpet"), 0);
  s.life = S.PRESTIGE_AT; S.springTide(s); assert.strictEqual(s.decor.length, S.DECOR_MAX - 1); }
console.log("sim tests passed");
