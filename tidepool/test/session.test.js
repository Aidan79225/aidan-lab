// Run: node tidepool/test/session.test.js
// The game flow, the save and what the screens are told, without a screen.
import assert from 'assert';

import {
  creatureIcon,
  pictureKey,
  poolPicture,
} from '../src/adapter/claude/pool_picture.js';
import {creatureMotion} from '../src/adapter/claude/svg_motion.js';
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
  const pasted = '<pasted_content id="b1">\n' + text + '\n</pasted_content>';
  assert.strictEqual(decodeSave(pasted).note, '小潮池', 'a wrapped paste');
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

// the picture moves by itself, and a calm one leaves out whoever is passing
{
  const session = fresh();
  Object.assign(session.state.counts, {algae: 9, crab: 4, goby: 5, octopus: 2});
  session.callVisitor('turtle');
  const count = (text, part) => text.split(part).length - 1;
  const pane = poolPicture(session, {
    width: 640,
    height: 400,
    time: 1.7e9,
    limit: 120000,
  });
  assert.ok(pane.includes('xMidYMax slice'), 'fills the frame it is put in');
  const alone = {width: 640, height: 400, time: 1.7e9, limit: 120000};
  const passes = text => count(text, 'class="w"');
  session.visitor = null;
  const without = passes(poolPicture(session, alone));
  session.callVisitor('turtle');
  assert.strictEqual(passes(pane), without + 1, 'the visitor crosses');
  assert.ok(/class="[fg]"/.test(pane), 'a fish turns as it swims');
  assert.ok(pane.includes('class="w"'), 'clouds and bubbles pass');
  assert.ok(pane.includes('class="l"'), 'what is rooted leans');
  assert.ok(pane.includes('id="turtle"'), 'the visitor is in the pane');
  assert.strictEqual(count(pane, '<g'), count(pane, '</g>'), 'groups close');
  // a stamp is placed by its transform, which a pivot of its own would move
  assert.ok(
    !/<use[^>]*transform-origin/.test(pane),
    'a group does the turning',
  );
  assert.ok(!/NaN|undefined|Infinity/.test(pane));

  const calm = {width: 800, height: 500, isCalm: true, time: 9, limit: 80000};
  const backdrop = poolPicture(session, calm);
  assert.ok(backdrop.includes('preserveAspectRatio="xMidYMax slice"'));
  assert.ok(!backdrop.includes('id="turtle"'), 'nobody passes through it');
  assert.ok(backdrop.length < pane.length, 'and it is drawn plainly');
  assert.notStrictEqual(pictureKey(session), pictureKey(session, true));
  session.visitor = null;
  assert.strictEqual(pictureKey(session), pictureKey(session, true));

  const icon = creatureIcon('goby', 40);
  assert.ok(icon.startsWith('<svg') && icon.includes('width="40"'));
}

// motion is written so that it carries on from where the thing was painted
{
  const read = (text, name) =>
    parseFloat(new RegExp('--' + name + ':(-?[0-9.]+)').exec(text)[1]);
  for (const angle of [0.3, 2, 4.4, -7.1, 123.4]) {
    const swing = {range: 100, period: 20, angle, at: Math.sin(angle) * 100};
    const {own} = creatureMotion({x: swing, turns: true}, 320, 200, 1);
    const [from, to, half, start, round] = ['a', 'b', 'p', 'd', 'q'].map(name =>
      read(own, name),
    );
    assert.strictEqual(round, half * 2, 'it turns once each way');
    // where the swing has got to, that long after setting out from one end
    const eased = (1 - Math.cos((Math.PI * -start) / half)) / 2;
    const here = from + (to - from) * eased;
    assert.ok(Math.abs(here) < 4, 'starts where it was painted: ' + here);
    const goingOut = Math.floor(-start / half) % 2 === 0;
    assert.strictEqual(goingOut, Math.cos(angle) > 0, 'and heading its way');
  }
  const sweep = {from: -30, to: 70, period: 50, done: 0.3};
  const lean = {range: 0.05, period: 5, angle: 1, at: Math.sin(1) * 0.05};
  const rooted = creatureMotion({lean}, 9, 9, 1).own;
  assert.ok(rooted.includes('--a:-2.9deg;--b:2.9deg'), 'leans about upright');
  const {around} = creatureMotion({y: sweep}, 0, 0, 1);
  assert.ok(around.includes('--d:-15s') && around.includes('--b:0 70px'));
  assert.deepStrictEqual(creatureMotion(undefined, 0, 0, 1), {
    around: '',
    own: '',
  });
}

// sessions sharing one pool: whoever is passing stays, and can be brought back
{
  const session = fresh();
  session.callVisitor('turtle');
  session.drifts.push({x: 0.5, p: 0.2, span: 8});
  const passers = session.passers();
  session.greet();
  session.drifts.length = 0;
  const theirs = sim.newState(0);
  theirs.counts.algae = 3;
  session.share(theirs);
  assert.strictEqual(session.state.counts.algae, 3, 'their pool is taken up');
  assert.ok(session.visitor && session.visitor.caught, 'the visitor stays');
  session.bringBack(passers);
  assert.ok(session.canGreet() && session.drifts.length === 1, 'as they were');
  const sprung = sim.newState(0);
  sprung.springs = 1;
  session.share(sprung);
  assert.strictEqual(session.visitor, null, 'new water, nobody passing');
  // a sitting that says who is passing is believed, timers and all
  const other = fresh();
  other.callVisitor('jelly');
  other.drifts.push({x: 0.2, p: 0.5, span: 8});
  session.share(sim.newState(0), JSON.parse(JSON.stringify(other.passers())));
  assert.strictEqual(session.visitor.id, 'jelly');
  assert.strictEqual(session.drifts.length, 1);
  assert.deepStrictEqual(session.passers(), other.passers());
  session.callVisitor('turtle');
  const elsewhere = {...session.visitor, dir: -session.visitor.dir};
  const here = pictureKey(session);
  session.visitor = elsewhere;
  assert.notStrictEqual(pictureKey(session), here, 'one turtle from another');
  session.share(sim.newState(0), {visitor: null, drifts: []});
  assert.ok(session.visitor === null && session.drifts.length === 0);
}

console.log('session tests passed');
