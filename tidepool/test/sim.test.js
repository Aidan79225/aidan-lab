// Run: node tidepool/test/sim.test.js
const assert = require("assert");
const S = require("../sim.js");

const st = () => S.newState(0);

// a lone producer is always fed
{ const s = st(); s.counts.algae = 5; const r = S.rates(s); assert.strictEqual(r.per.algae.out, 5); assert.strictEqual(r.harmony, 1); }

// consumers starve in proportion to missing prey, and prey is shared between its consumers
{ const s = st(); s.counts.algae = 3; s.counts.barnacle = 2;
  assert.strictEqual(S.rates(s).per.barnacle.fed, 0.5);
  s.counts.snail = 1;                       // demand 6 + 6 = 12 against 3 algae
  const r = S.rates(s); assert.strictEqual(r.per.barnacle.fed, 0.25); assert.strictEqual(r.per.snail.fed, 0.25); assert.strictEqual(r.harmony, 0.25); }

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

console.log("sim tests passed");
