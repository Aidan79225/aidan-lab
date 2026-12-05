// Run: node tidepool/test/session.test.js
// The game flow, the save and what the screens are told, without a screen.
import assert from 'assert';

import {poolPicture} from '../src/adapter/claude/pool_picture.js';
import {decodeSave, encodeSave, restoreState} from '../src/application/save.js';
import {Session} from '../src/application/session.js';
import * as sim from '../src/domain/sim.js';
import {presentDecor, presentPearls} from '../src/presenter/book.js';
import {presentHud} from '../src/presenter/hud.js';
import {makeTranslator} from '../src/presenter/translator.js';

const t = makeTranslator(() => 'en');
const seeded = () => {
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const fresh = () => new Session(sim.newState(0), seeded());

// buying: a quote is what a purchase then costs, and a milestone is told
{
  const session = fresh();
  session.state.n = 1e6;
  const {count, sum} = session.quote('algae', 10);
  assert.strictEqual(count, 10);
  const bought = session.buy('algae', 10);
  assert.deepStrictEqual(bought, {count: 10, firstEver: true, milestone: 10});
  assert.ok(Math.abs(session.state.n - (1e6 - sum)) < 1e-6);
  assert.strictEqual(session.buy('crab', 1).count, 0, 'crabs are still locked');
}

// time passing: bubbles come at high tide, visitors once the pool is lively
{
  const session = fresh();
  session.state.counts.algae = 20;
  const seen = new Set();
  for (let i = 0; i < 600; i++) {
    for (const event of session.advance(0.5)) {
      seen.add(event.type);
    }
    if (session.canGreet()) {
      const before = session.state.shells || 0;
      assert.ok(session.greet().shells > 0);
      assert.ok(session.state.shells > before);
      assert.strictEqual(session.greet(), null, 'nobody is greeted twice');
    }
  }
  for (const type of [
    'peak',
    'driftSpawned',
    'visitorArrived',
    'visitorLeft',
  ]) {
    assert.ok(seen.has(type), type + ' happened');
  }
  assert.ok(seen.has('achievement'));
}

// a title screen keeps the pool alive but lets nobody in
{
  const session = fresh();
  session.state.counts.algae = 20;
  for (let i = 0; i < 400; i++) {
    session.advance(0.5, {encounters: false});
  }
  assert.strictEqual(session.visitor, null);
}

// a save survives being copied as text, and an old one is brought up to date
{
  const session = fresh();
  session.state.counts.algae = 7;
  session.state.pearls = 99999;
  const text = encodeSave({st: session.state, lang: 'zh', note: '小潮池'});
  const save = decodeSave(' ' + text + '\n');
  assert.strictEqual(save.note, '小潮池');
  const state = restoreState(save.st, 1000);
  assert.strictEqual(state.counts.algae, 7);
  assert.strictEqual(state.pearls, sim.pearlMax(state), 'pearls are capped');
  assert.strictEqual(state.habs.reef, true, 'the reef opens on loading');
  assert.strictEqual(decodeSave('not a save'), null);
  assert.strictEqual(restoreState({}, 0), null);
}

// what the screens are told
{
  const session = fresh();
  let hud = presentHud(session, t, 1);
  assert.strictEqual(hud.hint, t('hintFirst'));
  assert.strictEqual(hud.cards[0].name, 'Algae');
  assert.strictEqual(hud.cards[1].isLocked, true);
  session.state.counts.algae = 1;
  session.state.counts.barnacle = 30;
  hud = presentHud(session, t, 1);
  assert.ok(hud.cards[1].isHungry);
  assert.ok(hud.hint.includes('Barnacle'), 'the hungriest is named');
  assert.strictEqual(presentPearls(session.state, t).head, t('pearlNone'));
  assert.strictEqual(presentDecor(session.state, t).pieces.length, 12);
}

// the pool as a picture: the web page's own painter, within what Claude takes
{
  const session = fresh();
  for (const species of sim.speciesOf(session.state)) {
    session.state.counts[species.id] = 400;
  }
  session.state.level = sim.MAX_LEVEL;
  session.state.decor = sim.DECOR.map((piece, i) => ({
    id: piece.id,
    x: i / 12,
    y: 0.5,
    f: 0,
  }));
  session.callVisitor('turtle');
  const options = {width: 640, height: 400, time: 3, limit: 120000};
  const picture = poolPicture(session, options);
  assert.ok(picture.startsWith('<svg') && picture.endsWith('</svg>'));
  assert.ok(picture.length <= options.limit, 'fits: ' + picture.length);
  assert.ok(picture.includes('id="seal"'), 'each kind is drawn once');
  assert.ok(!/NaN|undefined/.test(picture));
}

console.log('session tests passed');
