// Run: node tidepool/test/session.test.js
// The game flow, the save and what the screens are told, without a screen.
import assert from 'assert';

import {
  castKey,
  isThinned,
  creatureIcon,
  effectSeconds,
  effectsPicture,
  pictureKey,
  poolPicture,
  residentIcon,
  spotsIn,
  uncovered,
  wantsIn,
} from '../src/adapter/claude/pool_picture.js';
import {SvgContext} from '../src/adapter/claude/svg_context.js';
import {
  MOTION_STYLE,
  TRAIL,
  creatureMotion,
  creaturePose,
  creatureTrail,
  sceneryTrail,
} from '../src/adapter/claude/svg_motion.js';
import * as STAGE from '../src/adapter/claude/stage.js';
import {shaderFileOf, shaderOf} from '../tools/stage_shaders.js';
import {extentOf} from '../src/adapter/claude/extent.js';
import {
  SCENERY,
  SHOWN,
  skyOf,
  surfaceYOf,
  tideLevelOf,
  wantsOf,
} from '../src/presenter/pool_painter.js';
import {rnd, sandMarks, unitOf} from '../src/presenter/art.js';
import * as Meal from '../src/presenter/meal.js';
import {readFileSync} from 'fs';
import {
  HOURLY,
  backupsOf,
  isHourlyDue,
  withBackup,
} from '../src/application/backups.js';
import {
  decodeSave,
  encodeSave,
  restoreState,
  secondsAway,
} from '../src/application/save.js';
import {bestSpending, spendings} from '../src/application/advice.js';
import {MOST_FOLLOWED, Session} from '../src/application/session.js';
import * as clock from '../src/domain/clock.js';
import * as R from '../src/domain/residents.js';
import * as sim from '../src/domain/sim.js';
import {
  presentDecor,
  presentForms,
  presentPearls,
} from '../src/presenter/book.js';
import {presentHud, presentSpan} from '../src/presenter/hud.js';
import {moltNews, presentNest, readyNews} from '../src/presenter/nest.js';
import {presentFollowed, presentNextStep} from '../src/presenter/next_step.js';
import * as RA from '../src/presenter/resident_art.js';
import {TEXT} from '../src/presenter/text.js';
import {presentTimeAway} from '../src/presenter/time_away.js';
import {makeTranslator} from '../src/presenter/translator.js';

const t = makeTranslator(() => 'en');
/** The pearls the reef asks. */
const REEF_AT = sim.HABITATS.find(habitat => habitat.id === 'reef').pearls;
/**
 * A save as the rules before the pace of weeks kept it (0.6.0), with these
 * fields: marked by those rules, and with no word of a shore kept as before.
 */
function fromRulesBefore(fields) {
  const save = {...sim.newState(0), rules: 3, ...fields};
  delete save.asBefore;
  return save;
}
const seeded = () => {
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const fresh = () => new Session(sim.newState(0), seeded());
const TIDE_MS = clock.TIDE_S * 1000;
/** The moment so far through a tide (0 low water, 0.5 high), some tides on. */
const tideAt = (phi, tides = 0) => (tides + phi) * TIDE_MS;
/**
 * A moment at an hour of the player's clock, in a zone so many minutes east
 * of UTC, on a day some days after the first of 2027.
 */
const hourAt = (hour, zone = 0, days = 0) =>
  Date.UTC(2027, 0, 1 + days) + (hour * 60 - zone) * 60000;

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

// time passing: bubbles come, the tide comes in, visitors once the pool is lively
{
  const session = fresh();
  session.state.counts.algae = 20;
  session.keepTime(tideAt(1 / 3) - 100e3, 0);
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
  assert.strictEqual(hud.hint, t('hintFirst', t('algae')));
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

// coming back: how long it was, and what the pool gathered meanwhile
{
  const zh = makeTranslator(() => 'zh');
  const session = fresh();
  session.state.counts.algae = 10;
  // under a minute nothing is paid, and nothing is said
  const short = session.welcomeBack(30);
  assert.deepStrictEqual(short, {
    gained: 0,
    minutes: 0,
    awayMinutes: 0,
    ate: 0,
  });
  assert.strictEqual(presentTimeAway(t, short), null);
  // two hours and five minutes, all of them paid for
  const back = session.welcomeBack(2 * 3600 + 5 * 60 + 20);
  assert.strictEqual(back.minutes, 125);
  assert.strictEqual(back.awayMinutes, 125);
  assert.strictEqual(back.gained, 20 * (125 * 60 + 20) * 0.5);
  const told = presentTimeAway(t, back);
  assert.strictEqual(told.title, t('backTitle'));
  assert.deepStrictEqual(told.lines, [
    'You were away for 2h 5m.',
    `The pool gathered ${sim.fmt(back.gained)} nutrients meanwhile.`,
  ]);
  assert.deepStrictEqual(presentTimeAway(zh, back).lines, [
    '你離開了 2小時 5分。',
    `這段時間潮池累積了 ${sim.fmt(back.gained)} 養分。`,
  ]);
  // longer than the pool gathers for: both spans are told, the real one first
  const long = session.welcomeBack(9 * 3600 + 12 * 60);
  assert.strictEqual(long.minutes, sim.OFFLINE_CAP / 60);
  assert.strictEqual(long.awayMinutes, 552);
  assert.deepStrictEqual(presentTimeAway(t, long).lines, [
    'You were away for 9h 12m.',
    `The pool gathered ${sim.fmt(long.gained)} nutrients in the first 4h 0m, then rested.`,
  ]);
  assert.ok(presentTimeAway(zh, long).lines[1].includes('4小時 0分'));
  // Long nights in the book makes the pool gather for longer
  session.state.up = {offline: 1};
  assert.strictEqual(session.welcomeBack(1e9).minutes, 480);
  // a pool with nobody in it gathers nothing, however long: not told
  assert.strictEqual(presentTimeAway(t, fresh().welcomeBack(1e6)), null);
}

// the next step: one line, the most useful thing to do now
{
  const next = session => presentNextStep(session, t);
  // an empty pool: the first of a kind, which brings the kind after it
  let session = fresh();
  assert.strictEqual(next(session), t('nextBuyNew', 'Algae', '10'));
  assert.strictEqual(presentHud(session, t, 1).next, next(session));
  // nothing in reach: the soonest to pay for itself, and how long it takes
  // at one a second. A barnacle would go hungry on one alga, and waits.
  session.buy('algae', 1);
  assert.strictEqual(next(session), t('nextSave', 'Algae', '12', '12s'));
  // with nothing coming in, there is only the water to tap
  session.state.counts.algae = 0;
  session.state.n = 4;
  assert.strictEqual(next(session), t('nextTap', 'Algae', '6'));

  // one that would eat the others' food is not the best buy, however cheap
  session = fresh();
  Object.assign(session.state.counts, {algae: 3, barnacle: 1});
  session.state.n = 1e6;
  assert.strictEqual(next(session), t('nextBuy', 'Algae', '16'));
  // fed well, the new kind in reach is, and it brings another
  Object.assign(session.state.counts, {algae: 20, barnacle: 4});
  assert.strictEqual(next(session), t('nextBuyNew', 'Snail', '1.50K'));

  // whoever is passing comes before everything
  session.state.pearls = 20;
  session.callVisitor('turtle');
  session.drifts.push({x: 0.5, p: 0, span: 8});
  assert.strictEqual(next(session), t('nextGreet', 'Sea turtle'));
  session.greet();
  assert.strictEqual(next(session), t('nextBubble'));
  // the current only brings in a bubble nobody caught: catching one is still worth telling
  session.state.up.auto = 1;
  session.state.spent = 25;
  assert.strictEqual(next(session), t('nextBubble'));
  session.state.up.auto = 0;
  session.state.spent = 0;
  session.drifts.length = 0;
  // then unspent pearls: the cheapest thing they buy
  assert.strictEqual(next(session), t('nextPearl', 20, 'Strong fingers', 1));
  session.state.spent = 20;
  // the turtle's two shells wait for a moment with nothing to buy; then
  // the dearest piece they reach is named
  assert.strictEqual(next(session), t('nextBuyNew', 'Snail', '1.50K'));
  session.state.n = 0;
  assert.strictEqual(next(session), t('nextDecor', 2, 'Red stem plant', 2));
  sim.decorate(session.state, 'red');
  assert.ok(next(session).startsWith('Save for Snail (1.50K): about '));
  session.state.shells = 3;
  assert.strictEqual(next(session), t('nextDecor', 3, 'Seiryu stone', 3));

  // a shore that lies open and was never gone to
  session.state.shells = 0;
  session.state.pearls = REEF_AT - 1;
  session.state.spent = REEF_AT - 1;
  session.advance(0.3);
  assert.notStrictEqual(next(session), t('nextShore', 'Coral reef'));
  session.state.pearls = REEF_AT;
  session.state.spent = REEF_AT;
  session.advance(0.3);
  assert.strictEqual(next(session), t('nextShore', 'Coral reef'));
  session.goTo('reef', 1000);
  session.goTo('tide', 2000);
  assert.notStrictEqual(next(session), t('nextShore', 'Coral reef'));

  // a full pool can only grow: now, or after a wait told in its own units
  session = fresh();
  session.state.counts.algae = 25;
  session.state.n = 0;
  assert.strictEqual(next(session), t('nextExpandWait', '400', '4s'));
  session.state.shells = 2;
  assert.strictEqual(next(session), t('nextDecor', 2, 'Red stem plant', 2));
  session.state.shells = 0;
  session.state.n = 400;
  assert.strictEqual(next(session), t('nextExpand', '400'));
  session.state.level = 3;
  session.state.counts.algae = 100;
  session.state.n = 0;
  assert.strictEqual(next(session), t('nextExpandWait', '1.35K', '1s'));

  // the spring tide, only when the shell is full, the first one too
  session = fresh();
  session.state.counts.algae = 5;
  session.state.life = sim.lifeFor(19);
  assert.notStrictEqual(next(session), t('nextSpring', 19));
  session.state.life = sim.lifeFor(20);
  assert.strictEqual(next(session), t('nextSpring', 20));
  // a pearl a visitor left, spent since, does not make it any less the first
  sim.visit(session.state, 'seahorse');
  session.state.spent = 1;
  assert.strictEqual(next(session), t('nextSpring', 20));
  session.state.springs = 1;
  assert.notStrictEqual(next(session), t('nextSpring', 20));
  session.state.life = sim.lifeFor(30);
  assert.strictEqual(next(session), t('nextSpring', 30));
  // near the most pearls there can ever be, the shell is full with fewer
  session.state.life = sim.lifeFor(sim.pearlMax(session.state));
  session.state.pearls = sim.pearlMax(session.state) - 4;
  session.state.spent = session.state.pearls;
  assert.strictEqual(next(session), t('nextSpring', 4));
  assert.ok(sim.isShellFull(session.state));
  session.state.pearls = sim.pearlMax(session.state);
  session.state.spent = session.state.pearls;
  assert.ok(!sim.isShellFull(session.state), 'no pearls to bring: not full');

  // a purchase that would end the bloom is weighed without the bloom
  session = fresh();
  Object.assign(session.state.counts, {algae: 18, barnacle: 11});
  session.state.level = 3;
  session.state.bloom = 1;
  session.state.n = 1751;
  const inBloom = sim.rates(session.state).total;
  const line = next(session);
  assert.ok(!line.includes(t('snail')), 'not the snail that would starve it');
  for (const species of sim.speciesOf(session.state)) {
    if (
      !line.includes(t(species.id)) ||
      !sim.canBuy(session.state, species.id)
    ) {
      continue;
    }
    const state = structuredClone(session.state);
    sim.buy(state, species.id);
    for (let i = 0; i < 30; i++) {
      sim.tick(state, 1);
    }
    assert.ok(
      sim.rates(state).total >= inBloom,
      'what is advised does not leave the pool making less: ' + line,
    );
  }

  // every line is written in both languages
  const keys = Object.keys(TEXT.en).filter(key => key.startsWith('next'));
  assert.ok(keys.length >= 12 && keys.every(key => TEXT.zh[key]));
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
  assert.ok(backdrop.includes('<style>'), 'a calm picture may still move');
  // behind the conversation nothing moves: a moving picture is drawn afresh,
  // the whole window of it, at every frame
  const still = poolPicture(session, {...calm, isStill: true});
  assert.ok(!still.includes('<style>'), 'no motion is written');
  assert.ok(!/class="[swfglo]"|--p:|animation/.test(still), 'nothing moves');
  assert.strictEqual(count(still, '<g'), count(still, '</g>'), 'groups close');
  assert.ok(still.includes('<use') && !/NaN|undefined|Infinity/.test(still));
  // with fading copies of what moves, where it was a moment before
  assert.ok(/opacity="0\.\d+" transform="/.test(still), 'trails are drawn');
  assert.notStrictEqual(pictureKey(session), pictureKey(session, true));
  session.visitor = null;
  assert.strictEqual(pictureKey(session), pictureKey(session, true));

  const icon = creatureIcon('goby', 40);
  assert.ok(icon.startsWith('<svg') && icon.includes('width="40"'));
}

// the stage: every creature left out of a still picture for the GPU to draw,
// carried in a den at its foot, with dots that say where each stood and how
// it moves
{
  // a drawing's reach, found by painting it into a canvas that draws nothing
  assert.deepStrictEqual(
    extentOf(c => {
      c.translate(10, 0);
      c.fillRect(-5, -20, 10, 20);
    }),
    {left: 5, top: -20, right: 15, bottom: 0},
  );
  const ring = extentOf(c => {
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 10, 0, 2 * Math.PI);
    c.stroke();
  });
  assert.ok(
    Math.abs(ring.left + 11) < 0.01 && Math.abs(ring.bottom - 11) < 0.01,
  );
  assert.deepStrictEqual(
    extentOf(() => {}),
    {
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
    },
  );

  // each creature's dots say its numbers to within a hair of them
  const {FLAGS, RANGES: SPANS} = STAGE;
  const creatures = [
    {
      x: 204.5,
      y: 350,
      rise: 0,
      kind: 3,
      flags: FLAGS.turns,
      scale: 1.68,
      aRange: 272,
      aAngle: 5.1,
      aRate: 0.2,
      bRange: 5,
      bAngle: 2.2,
      bRate: 0.7,
    },
    {
      x: -12,
      y: 470.25,
      rise: 60,
      kind: 63,
      flags: FLAGS.leans | FLAGS.flipped,
      scale: 0.4,
      aRange: 0.05,
      aAngle: 1,
      aRate: 1.2,
      bRange: 0,
      bAngle: 0,
      bRate: 0,
    },
    {
      x: 640,
      y: 410,
      rise: 12.25,
      kind: 0,
      flags: FLAGS.hops,
      scale: 1.1,
      aRange: 34,
      aAngle: 6.2,
      aRate: 0.45,
      bRange: 1.5,
      bAngle: 3,
      bRate: 8,
    },
    {
      x: 300,
      y: 150,
      rise: 0,
      kind: 7,
      flags: FLAGS.floats,
      scale: 1,
      aRange: 120,
      aAngle: 0.5,
      aRate: 0.1,
      bRange: 4.4,
      bAngle: 1.9,
      bRate: 0,
    },
    {
      x: 520,
      y: 260,
      rise: 63.75,
      kind: 12,
      flags: FLAGS.stretches,
      scale: 1.3,
      aRange: 80,
      aAngle: 2,
      aRate: 0.3,
      bRange: 12,
      bAngle: 0.7,
      bRate: 1.1,
    },
  ];
  for (const creature of creatures) {
    const dots = STAGE.creatureDots(creature);
    assert.strictEqual(dots.length, STAGE.CREATURE_DOTS);
    assert.ok(
      dots.every(dot => Number.isInteger(dot) && dot >= 0 && dot < 2 ** 24),
    );
    const read = STAGE.readCreature(dots);
    assert.strictEqual(read.kind, creature.kind);
    assert.strictEqual(read.flags, creature.flags);
    const a = creature.flags & FLAGS.leans ? SPANS.lean : SPANS.across;
    const b = creature.flags & FLAGS.floats ? SPANS.angle : SPANS.upDown;
    const hair = {y: SPANS.y, aRate: SPANS.rate, bRate: SPANS.rate};
    // its place across and how much higher it stands at high tide share a
    // dot: 16 bits and 8, the second in quarters of a unit
    assert.ok(
      Math.abs(read.x - creature.x) <= (SPANS.x[1] - SPANS.x[0]) / 65535,
      'x',
    );
    assert.ok(Math.abs(read.rise - creature.rise) <= 0.125 + 1e-9, 'rise');
    // at high tide it stands that much higher, and halfway there between
    assert.strictEqual(
      STAGE.motionAt(read, 0, 1).y,
      STAGE.motionAt(read, 0).y - read.rise,
    );
    assert.strictEqual(
      STAGE.motionAt(read, 0, 0.5).y,
      STAGE.motionAt(read, 0).y - read.rise / 2,
    );
    assert.strictEqual(STAGE.motionAt(read, 0, 1).x, STAGE.motionAt(read, 0).x);
    const half = {
      scale: SPANS.scale,
      aRange: a,
      aAngle: SPANS.angle,
      bRange: b,
      bAngle: SPANS.angle,
    };
    for (const [key, [low, high]] of Object.entries(hair)) {
      assert.ok(
        Math.abs(read[key] - creature[key]) <= (high - low) / 2 ** 24,
        key,
      );
    }
    for (const [key, [low, high]] of Object.entries(half)) {
      assert.ok(
        Math.abs(read[key] - creature[key]) <= (high - low) / 4095,
        key,
      );
    }
  }

  // how the painter says a creature moves, taken down as the stage keeps it
  const swing = (range, speed, angle) => ({
    range,
    period: (2 * Math.PI) / speed,
    angle,
    at: 0,
  });
  const fish = STAGE.creatureOf(
    {
      x: 100,
      y: 200,
      scale: 1.2,
      dir: -1,
      said: {x: swing(50, 0.3, 7), y: swing(4, 0.8, -1), turns: true},
    },
    2,
    40,
  );
  assert.strictEqual(fish.rise, 40);
  assert.strictEqual(
    fish.flags,
    FLAGS.turns,
    'one that turns is never flipped',
  );
  assert.ok(Math.abs(fish.aAngle - (7 - 2 * Math.PI)) < 1e-9);
  assert.ok(Math.abs(fish.bAngle - (2 * Math.PI - 1)) < 1e-9);
  const snail = STAGE.creatureOf(
    {x: 1, y: 2, scale: -1, dir: 1, said: {x: swing(9, 0.1, 0)}},
    0,
  );
  assert.strictEqual(snail.flags, FLAGS.flipped);
  assert.strictEqual(snail.scale, 1);
  assert.strictEqual(snail.rise, 0, 'unless told, the tide does not move it');
  const weed = STAGE.creatureOf(
    {x: 1, y: 2, scale: 1, dir: 1, said: {lean: swing(0.05, 1.2, 3)}},
    0,
  );
  assert.strictEqual(weed.flags, FLAGS.leans);
  assert.strictEqual(STAGE.motionAt(weed, 0).x, 1, 'a lean stays on its foot');
  const still = STAGE.creatureOf({x: 5, y: 6, scale: 1, dir: 1}, 1);
  assert.deepStrictEqual(STAGE.motionAt(still, 99), {
    x: 5,
    y: 6,
    across: 1,
    long: 1,
    lean: 0,
  });

  // the surface wave is the painter's
  const painter = readFileSync(
    new URL('../src/presenter/pool_painter.js', import.meta.url),
    'utf8',
  );
  const {WAVE} = STAGE;
  assert.ok(
    painter.includes(
      `Math.sin(x * ${WAVE.across[0]} + tm * ${WAVE.rate[0]}) * ${WAVE.height[0]} +\n` +
        `  Math.sin(x * ${WAVE.across[1]} - tm * ${-WAVE.rate[1]}) * ${WAVE.height[1]};`,
    ),
    'the wave',
  );

  // the stage's pictures, read back as the shader reads them
  const dotsOf = svg => {
    const colors = new Map();
    const side = STAGE.DOT;
    const dot = new RegExp(
      `<path d="M([0-9.]+) ([0-9.]+)h${side}v${side}h-${side}z"` +
        '(?: fill="#([0-9a-f]{3}|[0-9a-f]{6})")?/>',
      'g',
    );
    for (const [, x, y, color = '000'] of svg.matchAll(dot)) {
      colors.set(
        x + ',' + y,
        color.length === 3 ? color.replace(/./g, d => d + d) : color,
      );
    }
    const dots = [];
    for (let i = 0; ; i++) {
      const {x, y} = STAGE.dotAt(i);
      const color = colors.get(x - STAGE.DOT / 2 + ',' + (y - STAGE.DOT / 2));
      if (color === undefined) {
        return dots;
      }
      dots.push(parseInt(color, 16));
    }
  };
  const staging = {
    ...STAGE.PICTURE,
    isCalm: true,
    isStill: true,
    isStaging: true,
    limit: 120000,
  };
  // nothing jumps where one day ends and the next begins: the dawn's
  // warmth is gone, the sun is up where it rises, and the shafts lean so.
  // The painter's picture a moment before and a moment after is the same
  // but for the last figure of a colour (the shader's formulas are held to
  // the painter's below)
  {
    // a thousandth of a second, which a moment in milliseconds still tells
    const moment = 1e-3 / 3600;
    const starts = clock.DAY_STARTS_H;
    const skyAt = hour => skyOf(clock.momentAt({hour, phi: 0}));
    const before = skyAt(starts - moment);
    const after = skyAt(starts + moment);
    assert.ok(before.dusk < 1e-4 && after.dusk < 1e-4, 'the dawn is over');
    assert.ok(skyAt(clock.LIGHT_HOURS.dawnAt).dusk > 0.99, 'which was warm');
    assert.ok(before.night < 1e-4 && after.night < 1e-4, 'and the night');
    assert.ok(Math.abs(before.sun.across - after.sun.across) < 1e-4);
    assert.ok(before.sun.up > 0.999 && after.sun.up === 1, 'the sun is up');
    const across = hour => {
      const session = new Session(sim.newState(0), () => 0.5);
      Object.assign(session.state, clock.momentAt({hour, phi: 0}));
      return poolPicture(session, {
        ...STAGE.PICTURE,
        isStill: true,
        time: 700,
        tideLevel: 0,
        limit: 400000,
      });
    };
    const parts = /-?\d+(?:\.\d+)?/g;
    const read = picture => {
      const plain = picture.replace(/#[0-9a-f]{3,8}\b/g, '#');
      return {
        drawn: plain.replace(parts, '0'),
        numbers: plain.match(parts).map(Number),
      };
    };
    const early = read(across(starts - moment));
    const late = read(across(starts + moment));
    assert.strictEqual(late.drawn, early.drawn, 'across the end of a day');
    early.numbers.forEach((number, i) => {
      assert.ok(Math.abs(number - late.numbers[i]) <= 1.01, 'by a figure');
    });
    // (the sun is in both: a night's picture is another)
    const night = read(across(1));
    assert.notStrictEqual(night.drawn, late.drawn, 'the sun is up');
    assert.ok(late.drawn.includes('<radialGradient'), 'with its glow');
  }
  for (const hab of ['tide', 'reef']) {
    const state = sim.newState(0);
    state.hab = hab;
    state.level = 30;
    for (const species of sim.speciesOf(state)) {
      state.counts[species.id] = SHOWN[species.id];
    }
    const session = new Session(state, () => 0.5);
    const at = 1234.5;
    const moment = clock.momentAt({hour: 14.5, phi: 0.3});
    Object.assign(state, moment);
    const picture = poolPicture(session, {...staging, time: at});
    assert.ok(picture.length <= 120000, hab + ' fits');
    assert.ok(!/NaN|undefined|Infinity/.test(picture));
    const stage = STAGE.readStage(dotsOf(picture));
    assert.ok(stage !== null, hab + ' reads');
    const {den} = stage;
    // the whole crowd, in a den inside the picture at its foot
    const crowd = sim.speciesOf(state).reduce((sum, s) => sum + SHOWN[s.id], 0);
    assert.ok(stage.creatures.length >= crowd, hab + ' carries everyone');
    assert.ok(stage.creatures.length <= STAGE.MOST_CREATURES);
    // within what the narrowest window shows
    assert.ok(STAGE.ALWAYS_SHOWN.left >= 0);
    assert.ok(STAGE.ALWAYS_SHOWN.right <= STAGE.PICTURE.width);
    assert.ok(den.left >= STAGE.ALWAYS_SHOWN.left, hab + ' left');
    assert.ok(den.right <= STAGE.ALWAYS_SHOWN.right, hab + ' right');
    // where in the player's day and in the sea's tide the pool is, the
    // painter's clock, and which pool it is, read back: the day to five
    // thousandths of a second, the tide to three
    assert.ok(Math.abs(stage.day - 8.5 * 3600) < STAGE.DAY / 2 ** 24, 'day');
    assert.ok(
      Math.abs(stage.sea - 0.3 * STAGE.TIDE_S) < STAGE.TIDE_S / 2 ** 24,
      'sea',
    );
    assert.ok(STAGE.DAY / 2 ** 24 < 0.0052 && STAGE.TIDE_S / 2 ** 24 < 0.0027);
    assert.ok(Math.abs(stage.time - at) < STAGE.TM_SPAN / 2 ** 24, 'time');
    assert.strictEqual(stage.isReef, hab === 'reef');
    // a moment given says the dots in place of the pool's own, and the
    // painter's wraps to its span
    const given = clock.momentAt({hour: 22.25, phi: 0.8});
    const wrapped = STAGE.readStage(
      dotsOf(
        poolPicture(session, {
          ...staging,
          time: at + 3 * STAGE.TM_SPAN,
          at: given.wall,
          zone: given.zone,
        }),
      ),
    );
    assert.ok(Math.abs(wrapped.day - 16.25 * 3600) < 0.01, 'a moment given');
    assert.ok(Math.abs(wrapped.sea - 0.8 * STAGE.TIDE_S) < 0.01, 'its tide');
    assert.ok(Math.abs(wrapped.time - at) < 1e-3, 'time wraps');
    // a clock an hour further east is an hour later in the day, on the
    // same sea; and the dots wrap, a day and a tide
    const east = STAGE.readStage(
      dotsOf(
        poolPicture(session, {
          ...staging,
          time: at,
          at: given.wall + 3 * STAGE.TIDE_S * 1000,
          zone: given.zone + 60 - (3 * STAGE.TIDE_S) / 60 + 2 * 1440,
        }),
      ),
    );
    assert.ok(Math.abs(east.day - 17.25 * 3600) < 0.01, 'an hour east');
    assert.ok(Math.abs(east.sea - 0.8 * STAGE.TIDE_S) < 0.01, 'the same sea');
    // how much higher each stands at high tide: on the reef none does, its
    // water standing at one height; in the tide pool one that floats rises
    // with the whole tide, one rooted or on the sand not at all, and the
    // swimmers between
    const whole =
      surfaceYOf(STAGE.PICTURE.height, 0) - surfaceYOf(STAGE.PICTURE.height, 1);
    assert.ok(whole <= SPANS.rise[1], 'the dots can say a whole tide');
    if (hab === 'reef') {
      assert.ok(stage.creatures.every(creature => creature.rise === 0));
      // and each stands where the painter puts it with the reef's water at
      // its one height, which is not where it would at low tide
      const placedAt = tideLevel => {
        const plain = poolPicture(session, {
          ...STAGE.PICTURE,
          isCalm: true,
          time: at,
          tideLevel,
          limit: 4000000,
        });
        const use = /<use href="#[a-z]+(?:-sad)?" transform="([^"]*)"\/>/g;
        return [...plain.matchAll(use)].map(([, transform]) => {
          const [, x, y] =
            /^matrix\(\S+ 0 0 \S+ (\S+) (\S+)\)$/.exec(transform) ||
            /^translate\(([-\d.]+) ([-\d.]+)\)/.exec(transform);
          return {x: Number(x), y: Number(y)};
        });
      };
      const astray = tideLevel => {
        const placed = placedAt(tideLevel);
        assert.ok(placed.length >= crowd, 'the plain picture has everyone');
        return stage.creatures.filter(creature =>
          placed.every(
            spot => Math.hypot(spot.x - creature.x, spot.y - creature.y) > 0.5,
          ),
        ).length;
      };
      // (all but the bubble of what a kind wants, which the plain picture
      // draws by itself)
      assert.ok(astray(STAGE.REEF_LEVEL) <= 1, 'as the reef stands');
      assert.ok(astray(0) >= 20, 'and not as at low tide');
    } else {
      const floating = stage.creatures.filter(c => c.flags & FLAGS.floats);
      assert.strictEqual(floating.length, SHOWN.otter);
      assert.ok(floating.every(creature => creature.rise === whole));
      assert.ok(
        stage.creatures
          .filter(c => c.flags & (FLAGS.leans | FLAGS.hops))
          .every(creature => creature.rise === 0),
      );
      const between = stage.creatures.filter(c => c.rise > 0 && c.rise < whole);
      assert.ok(
        between.length >= SHOWN.goby + SHOWN.octopus + SHOWN.seal,
        'swimmers rise with the tide: ' + between.length,
      );
      // a goby, as the painter places it, keeps a share b of the way from
      // the surface down to the sand: it rises 1 - b of the tide
      for (let i = 0; i < SHOWN.goby; i++) {
        const b = rnd(i * 3.1 + 'goby'.charCodeAt(0));
        const rise = (1 - b) * whole;
        assert.ok(
          between.some(creature => Math.abs(creature.rise - rise) <= 0.125),
          'goby ' + i,
        );
      }
    }
    // each kind kept large enough that none is drawn much larger than kept
    // (the bubble of what a kind wants is one more kind to keep)
    for (const creature of stage.creatures) {
      const grown = creature.scale / den.cells[creature.kind].scale;
      assert.ok(grown < 3, `${hab}: drawn ${grown} times as large`);
    }
    // its parts, left to right: foreground, dots, atlas on black, atlas on
    // white, none over another; each cell within its atlas (turned or not),
    // none over another
    const dotsRight = STAGE.dotAt(dotsOf(picture).length - 1).x + STAGE.DOT / 2;
    const atlasLeft = dotsRight + STAGE.GAP;
    const whiteLeft = atlasLeft + den.whiteOffset;
    assert.strictEqual(den.left, STAGE.FRONT.onBlack.x - STAGE.GAP);
    assert.ok(
      STAGE.FRONT.onBlack.x + STAGE.FRONT.onBlack.width <= STAGE.DOTS_X,
    );
    assert.ok(whiteLeft + den.whiteOffset - STAGE.GAP <= den.right - STAGE.GAP);
    const boxes = den.cells.map(c =>
      c.turned
        ? [
            c.footX - c.bottom,
            c.footY + c.left,
            c.footX - c.top,
            c.footY + c.right,
          ]
        : [
            c.footX + c.left,
            c.footY + c.top,
            c.footX + c.right,
            c.footY + c.bottom,
          ],
    );
    for (const [i, [l, t, r, b]] of boxes.entries()) {
      assert.ok(
        l >= atlasLeft - 1e-9 && r <= whiteLeft - STAGE.GAP + 1e-9,
        'within',
      );
      assert.ok(
        t >= STAGE.DEN_TOP + STAGE.GAP && b <= STAGE.PICTURE.height - STAGE.GAP,
      );
      // the corner each kind's light is read at lies clear of every drawing
      for (const [ol, ot, or, ob] of boxes.slice(i + 1)) {
        assert.ok(r <= ol || or <= l || b <= ot || ob <= t, 'apart');
      }
    }
    for (const [i, [l, t]] of boxes.entries()) {
      const [x, y] = [l - 1, t - 1];
      assert.ok(
        boxes.every(
          ([bl, bt, br, bb], j) =>
            j === i || !(x >= bl && x <= br && y >= bt && y <= bb),
        ),
      );
    }
    // a moment later, each creature is where the stage says it will be
    for (const t of [0.3, 11]) {
      const later = STAGE.readStage(
        dotsOf(poolPicture(session, {...staging, time: at + t})),
      );
      const taken = new Set();
      for (const creature of stage.creatures) {
        const now = STAGE.motionAt(creature, t);
        let best = null;
        for (const [j, other] of later.creatures.entries()) {
          if (taken.has(j) || other.kind !== creature.kind) {
            continue;
          }
          const there = STAGE.motionAt(other, 0);
          const off = Math.hypot(there.x - now.x, there.y - now.y);
          if (best === null || off < best.off) {
            best = {j, off, there};
          }
        }
        taken.add(best.j);
        assert.ok(best.off < 0.6, `${hab} at ${t}: ${best.off}`);
        assert.ok(Math.abs(best.there.across - now.across) < 0.02);
        assert.ok(Math.abs(best.there.lean - now.lean) < 0.001);
        assert.ok(Math.abs(best.there.long - now.long) < 0.001);
      }
    }
    // the stage leaves the pool empty: no creature is drawn outside the den
    const plain = poolPicture(session, {
      ...staging,
      isStaging: false,
      time: at,
    });
    const uses = text => text.split('<use').length - 1;
    assert.ok(uses(picture) < uses(plain), 'fewer stamps in the pool');
    // the foreground is a group of its own, copied on black and on white
    // into the den, and only in the stage's picture
    const count = (text, part) => text.split(part).length - 1;
    assert.strictEqual(count(picture, 'id="pool-front"'), 1, hab);
    assert.strictEqual(count(picture, 'href="#pool-front"'), 2, hab);
    assert.ok(!plain.includes('pool-front'), hab);
    assert.strictEqual(count(picture, '<g'), count(picture, '</g>'), hab);
    assert.ok(!/NaN|undefined|Infinity/.test(picture), hab);
  }

  // the cover its shader declares: the least of COVERS that the creatures'
  // boxes fit in, with room to spare, over what the narrowest window shows
  {
    const den = {
      cells: [{left: -10, top: -10, right: 10, bottom: 0, scale: 1}],
    };
    const crowd = n => new Array(n).fill({kind: 0, scale: 1});
    // 200 units each; a window 21 by 9 shows 800 by 333, less than the
    // narrowest's 600 by 500
    assert.strictEqual(STAGE.coverOf(den, crowd(10)), 0.5);
    assert.strictEqual(STAGE.coverOf(den, crowd(600)), 0.5);
    assert.strictEqual(STAGE.coverOf(den, crowd(610)), 1, 'one 21 by 9');
    assert.strictEqual(STAGE.coverOf(den, crowd(1400)), 2);
    assert.strictEqual(STAGE.coverOf(den, crowd(9000)), 2, 'the most');
    // drawn twice as large, four times the cover
    assert.strictEqual(
      STAGE.coverOf(den, new Array(200).fill({kind: 0, scale: 2})),
      1,
    );
    // a pool begun covers least; a full one, of either habitat, the most
    for (const [hab, isFull, want] of [
      ['tide', false, 0.5],
      ['tide', true, 2],
      ['reef', true, 2],
    ]) {
      const state = sim.newState(0);
      state.hab = hab;
      if (isFull) {
        state.level = 30;
        for (const species of sim.speciesOf(state)) {
          state.counts[species.id] = SHOWN[species.id];
        }
      }
      const staged = {cover: 0};
      poolPicture(new Session(state, () => 0.5), {
        ...staging,
        time: 9,
        staged,
      });
      assert.strictEqual(staged.cover, want, hab + ' cover');
    }
  }
  // each shader file is stage_shader.ts declaring its own cover
  {
    const folder = new URL('../src/adapter/claude/', import.meta.url);
    const source = readFileSync(new URL('stage_shader.ts', folder), 'utf8');
    for (const cover of STAGE.COVERS) {
      const file = readFileSync(new URL(shaderFileOf(cover), folder), 'utf8');
      assert.strictEqual(file, shaderOf(source, cover), shaderFileOf(cover));
      assert.ok(file.includes(`const COVER = ${cover};`));
    }
  }

  // a stage the den cannot carry is drawn as it stands
  assert.strictEqual(
    STAGE.layDen(
      new Array(65).fill({
        key: 'k',
        box: {left: -1, top: -1, right: 1, bottom: 1},
        largest: 1,
      }),
      1,
    ),
    null,
  );
  assert.strictEqual(STAGE.layDen([], STAGE.MOST_CREATURES + 1), null);

  // one too tall for the atlas is turned a quarter round, kept no smaller,
  // and read back so
  const tall = {
    key: 'tall',
    box: {left: -5, top: -60, right: 5, bottom: 4},
    largest: 1,
  };
  const wide = {
    key: 'wide',
    box: {left: -30, top: -10, right: 30, bottom: 4},
    largest: 1,
  };
  const turnedDen = STAGE.layDen([tall, wide], 2);
  assert.ok(turnedDen.cells[0].turned);
  assert.ok(!turnedDen.cells[1].turned);
  assert.strictEqual(turnedDen.cells[0].scale, turnedDen.cells[1].scale);
  const turnedBack = STAGE.readStage(
    STAGE.stageDots(turnedDen, [], {day: 0, sea: 0, time: 0, isReef: false}),
  );
  turnedDen.cells.forEach((cell, i) => {
    const back = turnedBack.den.cells[i];
    assert.strictEqual(back.turned, cell.turned);
    assert.ok(Math.abs(back.scale - cell.scale) < 1e-6);
    assert.strictEqual(back.footX, cell.footX);
  });

  // the shader reads the very den this lays out
  const shader = readFileSync(
    new URL('../src/adapter/claude/stage_shader.ts', import.meta.url),
    'utf8',
  );
  const art = readFileSync(
    new URL('../src/presenter/art.js', import.meta.url),
    'utf8',
  );
  const rowsOf = name =>
    new RegExp(`const ${name} = table\\(\\[([^;]*)\\]\\);`)
      .exec(shader)[1]
      .match(/\[[^\]]*\]/g)
      .map(row => JSON.parse(row));
  const constant = name =>
    Number(new RegExp(`const ${name} = (-?[0-9.e]+);`).exec(shader)[1]);
  // the shader never reads `res`: in a buffer's pass it is the buffer's
  // size, not the picture's
  const code = shader.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.ok(!/\bres\b/.test(code), 'no res');
  const PICTURE_UNIT = unitOf(STAGE.PICTURE.width, STAGE.PICTURE.height);
  const expected = {
    WIDTH: STAGE.PICTURE.width,
    HEIGHT: STAGE.PICTURE.height,
    DEN_TOP: STAGE.DEN_TOP,
    GAP: STAGE.GAP,
    DOT: STAGE.DOT,
    ROWS: STAGE.ROWS,
    DOTS_X: STAGE.DOTS_X,
    FRONT_X: STAGE.FRONT.onBlack.x,
    FRONT_BLACK_Y: STAGE.FRONT.onBlack.y,
    FRONT_WHITE_Y: STAGE.FRONT.onWhite.y,
    FRONT_SCALE: STAGE.FRONT_SCALE,
    KNOWN_R: STAGE.KNOWN[0],
    KNOWN_G: STAGE.KNOWN[1],
    KNOWN_B: STAGE.KNOWN[2],
    COVERED_R: STAGE.COVERED[0],
    COVERED_G: STAGE.COVERED[1],
    COVERED_B: STAGE.COVERED[2],
    HEADER_DOTS: STAGE.HEADER_DOTS,
    KIND_DOTS: STAGE.KIND_DOTS,
    CREATURE_DOTS: STAGE.CREATURE_DOTS,
    MOST_CREATURES: STAGE.MOST_CREATURES,
    MOST_KINDS: STAGE.MOST_KINDS,
    FINE: STAGE.FINE,
    SCALE_FINE: STAGE.SCALE_FINE,
    TURNED: STAGE.TURNED,
    X_LOW: SPANS.x[0],
    X_HIGH: SPANS.x[1],
    Y_LOW: SPANS.y[0],
    Y_HIGH: SPANS.y[1],
    RISE_HIGH: SPANS.rise[1],
    TWO_THIRDS_WHOLE: 2 ** 16 - 1,
    THIRD_WHOLE: 2 ** 8 - 1,
    DAY: STAGE.DAY,
    TIDE_S: STAGE.TIDE_S,
    REEF_LEVEL: STAGE.REEF_LEVEL,
    TM_SPAN: STAGE.TM_SPAN,
    BAND_TOP: STAGE.BAND.top,
    BAND_FOOT: STAGE.BAND.foot.tide,
    BAND_FOOT_REEF: STAGE.BAND.foot.reef,
    BAND_PAST: STAGE.BAND.past,
    SCALE_HIGH: SPANS.scale[1],
    ACROSS_HIGH: SPANS.across[1],
    LEAN_HIGH: SPANS.lean[1],
    RATE_HIGH: SPANS.rate[1],
    UP_DOWN_HIGH: SPANS.upDown[1],
    TURNS: FLAGS.turns,
    FLIPPED: FLAGS.flipped,
    LEANS: FLAGS.leans,
    HOPS: FLAGS.hops,
    STRETCHES: FLAGS.stretches,
    FLOATS: FLAGS.floats,
    STRETCH: STAGE.STRETCH,
    NARROWEST: STAGE.NARROWEST,
    WAVE_ACROSS_0: WAVE.across[0],
    WAVE_ACROSS_1: WAVE.across[1],
    WAVE_HEIGHT_0: WAVE.height[0],
    WAVE_HEIGHT_1: WAVE.height[1],
    WAVE_RATE_0: WAVE.rate[0],
    WAVE_RATE_1: WAVE.rate[1],
    TURN: 2 * Math.PI,
    WHOLE: 2 ** 24 - 1,
    EDGE_X: STAGE.PICTURE.width / 2,
    EDGE_Y: STAGE.PICTURE.height * 0.55,
    EDGE_NEAR: Math.min(STAGE.PICTURE.width, STAGE.PICTURE.height) * 0.45,
    EDGE_FAR: Math.max(STAGE.PICTURE.width, STAGE.PICTURE.height) * 0.8,
    HALF_WHOLE: 4095,
    // a resident's meal is the presenter's (meal.js), and its dots the
    // stage's; the crumbs are in the picture's units, as the painter
    // draws them there
    MEALS_FROM: STAGE.MEALS_FROM,
    EATERS: STAGE.EATERS,
    MEAL_DOTS: STAGE.MEAL_DOTS,
    NOBODY: STAGE.NOBODY,
    MEAL_FINE: STAGE.MEAL_FINE,
    MEAL_BEFORE: STAGE.MEAL_BEFORE,
    MEAL_LEAD: Meal.MEAL.lead,
    MEAL_HOLD: Meal.MEAL.hold,
    MEAL_BACK: Meal.MEAL.back,
    REGROW_AT: Meal.MEAL.regrowAt,
    REGROW: Meal.MEAL.regrow,
    CHOMP: Meal.CHOMP,
    CHOMPS: Meal.CHOMPS,
    MOUTH: Meal.MOUTH,
    MEAL_TURN: Meal.TURN,
    HOP: Meal.HOP,
    CRUMBS: Meal.CRUMBS,
    CRUMB_S: Meal.MEAL.crumbs,
    CRUMB_SIZE: Meal.CRUMB.size * PICTURE_UNIT,
    CRUMB_LEAST: Meal.CRUMB.least * PICTURE_UNIT,
    CRUMB_OUT: Meal.CRUMB.out * PICTURE_UNIT,
    CRUMB_UP: Meal.CRUMB.up * PICTURE_UNIT,
    CRUMB_ABOVE: Meal.CRUMB.above * PICTURE_UNIT,
    CRUMB_FLAT: Meal.CRUMB.flat,
    CRUMB_TURN: Meal.CRUMB.turn,
    CRUMB_NEAR: Meal.CRUMB.near,
    CRUMB_APART: Meal.CRUMB.apart,
  };
  assert.strictEqual(STAGE.PREY, 2, 'the shader takes two prey in turn');
  assert.strictEqual(STAGE.EATERS, R.SLOTS_MAX);
  assert.ok(STAGE.MEAL_BEFORE > Meal.TAIL, 'a bite just past is told whole');
  for (const [name, value] of Object.entries(expected)) {
    assert.strictEqual(constant(name), value, name);
  }
  for (const low of [
    SPANS.across[0],
    SPANS.lean[0],
    SPANS.angle[0],
    SPANS.rate[0],
    SPANS.upDown[0],
    SPANS.scale[0],
    SPANS.rise[0],
  ]) {
    assert.strictEqual(low, 0, 'the shader reads these from 0');
  }
  assert.strictEqual(SPANS.angle[1], 2 * Math.PI);

  // the shader's clocks are clock.js's: the player's day and the sea's
  // tide, the hours the light keeps as shares of the day, and when in the
  // tide the shower passes and its rainbow stands. The shader may import
  // nothing, so it holds its own copy of each number, written whole
  assert.strictEqual(STAGE.DAY, clock.DAY_S);
  assert.strictEqual(STAGE.TIDE_S, clock.TIDE_S);
  assert.strictEqual(
    STAGE.HEADER_DOTS,
    STAGE.MEALS_FROM + STAGE.EATERS * STAGE.MEAL_DOTS,
  );
  {
    const hours = clock.LIGHT_HOURS;
    const kept = {
      NIGHT_FROM: clock.shareOfHour(hours.nightFrom),
      NIGHT_FULL: clock.shareOfHour(hours.nightFull),
      NIGHT_UNTIL: clock.shareOfHour(hours.nightUntil),
      DUSK_AT: clock.shareOfHour(hours.duskAt),
      DUSK_REACH: hours.duskReach / 24,
      DAWN_AT: clock.shareOfHour(hours.dawnAt),
      DAWN_REACH: hours.dawnReach / 24,
      SUN_UNTIL: clock.shareOfHour(hours.sunGone),
      SUN_FADES: clock.shareOfHour(hours.sunFades),
      SUN_GONE: clock.shareOfHour(hours.sunGone),
      SUN_BACK: clock.shareOfHour(hours.sunBack),
      RAIN_FROM: clock.RAIN[0],
      RAIN_FULL: clock.RAIN[1],
      RAIN_EASING: clock.RAIN[2],
      RAIN_UNTIL: clock.RAIN[3],
      BOW_COMES: clock.BOW[0],
      BOW_FULL: clock.BOW[1],
      BOW_GOES: clock.BOW[2],
      BOW_GONE: clock.BOW[3],
    };
    for (const [name, value] of Object.entries(kept)) {
      assert.strictEqual(constant(name), value, name);
    }
  }
  for (const part of [
    `const surfaceYOf = (H, tideLevel) => H * (${constant('SURFACE_LOW')} - ${constant('SURFACE_TIDE')} * tideLevel);`,
    `return ${STAGE.REEF_LEVEL};`,
  ]) {
    assert.ok(painter.includes(part), 'the painter keeps time so: ' + part);
  }
  for (const part of [
    'const painted = valueOf(wholeAt(6), 0, DAY, WHOLE);',
    'const day = painted + time;',
    'const dayP = mod(day, DAY) / DAY;',
    'clamp((x - a) / (b - a), 0, 1);',
    'ramp(NIGHT_FROM, NIGHT_FULL, dayP) - ramp(NIGHT_UNTIL, 1, dayP);',
    'max(0, 1 - abs(dayP - DUSK_AT) / DUSK_REACH) +',
    'max((DAWN_AT - dayP) / DAWN_REACH, (dayP - DAWN_AT) / (1 - DAWN_AT)),',
    'min(1, dayP / SUN_UNTIL) - ramp(NIGHT_UNTIL, SUN_BACK, dayP);',
    '1 - ramp(SUN_FADES, SUN_GONE, dayP) + ramp(SUN_BACK, 1, dayP);',
    'const seaT = valueOf(wholeAt(9), 0, TIDE_S, WHOLE) + time;',
    'const phi = mod(seaT, TIDE_S) / TIDE_S;',
    'const tide = 0.5 - 0.5 * cos(TURN * phi);',
    'const level = wholeAt(8) > 0.5 ? REEF_LEVEL : tide;',
    'min(ramp(RAIN_FROM, RAIN_FULL, phi), 1 - ramp(RAIN_EASING, RAIN_UNTIL, phi));',
    'min(ramp(BOW_COMES, BOW_FULL, phi), 1 - ramp(BOW_GOES, BOW_GONE, phi));',
    'const rain = rainOf(phi) * (1 - night);',
    'const bow = bowOf(phi) * (1 - night);',
    'VEIL_ALPHA * rain,',
    'return vec4(painted, tm, rain, bow);',
    'return vec4(level, dusk, night, dayP);',
    'const passing = told.at(vec2(MOST_CREATURES, 2));',
    'const rain = passing.z;',
    'const bow = passing.w;',
    'const rain = told.at(vec2(MOST_CREATURES, 2)).z;',
    '): number => low + ((high - low) * whole) / most;',
    'surfaceAt(level) +',
    'sin(x * WAVE_ACROSS_0 + tm * WAVE_RATE_0) * WAVE_HEIGHT_0 +',
    'sin(x * WAVE_ACROSS_1 + tm * WAVE_RATE_1) * WAVE_HEIGHT_1',
    'let y = at.y - two.w * level;',
  ]) {
    assert.ok(shader.includes(part), 'the shader keeps time so: ' + part);
  }
  // the shower and the rainbow are worked out once, where the night is
  // known, and read from there
  assert.strictEqual(shader.split('rainOf(').length, 2);
  assert.strictEqual(shader.split('bowOf(').length, 2);
  // the tide on the stage is the sea's own height, as the painter has it;
  // the reef's never moves
  {
    const seconds = STAGE.TIDE_S;
    for (let into = -seconds; into < 2 * seconds; into += 149) {
      const wall = into * 1000;
      assert.strictEqual(
        STAGE.tideLevelAt(clock.sea(wall), false),
        tideLevelOf({hab: 'tide', wall}),
        'at ' + into,
      );
      assert.strictEqual(STAGE.tideLevelAt(into, true), STAGE.REEF_LEVEL);
      assert.strictEqual(tideLevelOf({hab: 'reef', wall}), STAGE.REEF_LEVEL);
    }
    assert.strictEqual(STAGE.tideLevelAt(0, false), 0, 'low water');
    assert.ok(Math.abs(STAGE.tideLevelAt(seconds / 4, false) - 0.5) < 1e-12);
    assert.strictEqual(STAGE.tideLevelAt(seconds / 2, false), 1, 'high');
    assert.ok(Math.abs(STAGE.tideLevelAt(seconds * 0.75, false) - 0.5) < 1e-12);
  }
  // the shader's arithmetic in the 32-bit numbers a GPU keeps, its own
  // constants read from its text, run on from the dots of a thousand
  // moments by up to an hour and a little (a picture is up no longer:
  // game.ts's `STAGE_LONGEST_MS`), against what clock.js and the painter
  // make of the moment itself: the day's and the tide's seconds, the
  // light, the sun, the water's height, the shower and the rainbow
  {
    const f = Math.fround;
    const k = name => f(constant(name));
    const most = f(2 ** 24 - 1);
    const valueOf = (whole, high) => f(f(f(high) * f(whole)) / most);
    const modOf = (x, y) => f(x - f(y * Math.floor(f(x / y))));
    const rampOf = (a, b, x) =>
      f(Math.min(1, Math.max(0, f(f(x - a) / f(b - a)))));
    const shaderAt = (dots, time, isReef) => {
      const day = f(valueOf(dots[6], k('DAY')) + f(time));
      const dayP = f(modOf(day, k('DAY')) / k('DAY'));
      const night = f(
        rampOf(k('NIGHT_FROM'), k('NIGHT_FULL'), dayP) -
          rampOf(k('NIGHT_UNTIL'), 1, dayP),
      );
      const dusk = f(
        f(
          Math.max(
            0,
            f(1 - f(Math.abs(f(dayP - k('DUSK_AT'))) / k('DUSK_REACH'))),
          ),
        ) +
          f(
            Math.max(
              0,
              f(
                1 -
                  Math.max(
                    f(f(k('DAWN_AT') - dayP) / k('DAWN_REACH')),
                    f(f(dayP - k('DAWN_AT')) / f(1 - k('DAWN_AT'))),
                  ),
              ),
            ),
          ),
      );
      const seaT = f(valueOf(dots[9], k('TIDE_S')) + f(time));
      const phi = f(modOf(seaT, k('TIDE_S')) / k('TIDE_S'));
      const tide = f(0.5 - f(0.5 * f(Math.cos(f(k('TURN') * phi)))));
      const passing = (a, b, c, d) =>
        f(
          f(Math.min(rampOf(k(a), k(b), phi), f(1 - rampOf(k(c), k(d), phi)))) *
            f(1 - night),
        );
      return {
        day,
        seaT,
        night,
        dusk,
        level: isReef ? k('REEF_LEVEL') : tide,
        rain: passing('RAIN_FROM', 'RAIN_FULL', 'RAIN_EASING', 'RAIN_UNTIL'),
        bow: passing('BOW_COMES', 'BOW_FULL', 'BOW_GOES', 'BOW_GONE'),
        across: f(
          f(Math.min(1, f(dayP / k('SUN_UNTIL')))) -
            rampOf(k('NIGHT_UNTIL'), k('SUN_BACK'), dayP),
        ),
        up: f(
          f(1 - rampOf(k('SUN_FADES'), k('SUN_GONE'), dayP)) +
            rampOf(k('SUN_BACK'), 1, dayP),
        ),
      };
    };
    const den = {cells: [], left: 0, right: 0, whiteOffset: 0};
    const worst = {day: 0, sea: 0, light: 0, sun: 0, level: 0, passing: 0};
    const apart = (a, b, span) => {
      const d = Math.abs(a - b) % span;
      return Math.min(d, span - d);
    };
    for (let i = 0; i < 1000; i++) {
      // ten years of moments, in every zone, each looked at as it is
      // painted, an hour and a minute on, and at a moment between; some
      // set where the light and the shower turn
      const isReef = i % 7 === 0;
      let moment = {
        wall: 1.7e12 + rnd(i * 3.7) * 3.15e11,
        zone: Math.round(rnd(i * 1.3 + 5) * 26 * 4 - 12 * 4) * 15,
      };
      if (i % 3 === 1) {
        moment = clock.momentAt({
          hour: [4.5, 5.25, 5.5, 6, 17.5, 17.75, 18, 18.5, 19.25][i % 9],
          phi: [...clock.RAIN, ...clock.BOW, 0, 0.5][i % 10],
        });
        moment.wall += (rnd(i * 9.1) - 0.5) * 600000;
      }
      const dots = STAGE.stageDots(den, [], {
        day: clock.dayS(moment.wall, moment.zone),
        sea: clock.sea(moment.wall),
        time: 0,
        isReef,
      });
      for (const time of [0, 3660, rnd(i * 2.9 + 1) * 3700]) {
        const got = shaderAt(dots, time, isReef);
        const wall = moment.wall + time * 1000;
        const seconds = clock.dayS(wall, moment.zone);
        const sky = skyOf({wall, zone: moment.zone});
        const sun = clock.sunAt(seconds);
        const level = tideLevelOf({hab: isReef ? 'reef' : 'tide', wall});
        worst.day = Math.max(worst.day, apart(got.day, seconds, STAGE.DAY));
        worst.sea = Math.max(
          worst.sea,
          apart(got.seaT, clock.sea(wall), STAGE.TIDE_S),
        );
        worst.light = Math.max(
          worst.light,
          Math.abs(got.night - sky.night),
          Math.abs(got.dusk - sky.dusk),
        );
        // (as the day turns the sun is back where it rises either way)
        worst.sun = Math.max(
          worst.sun,
          apart(got.across, sun.across, 1) < 1e-4
            ? 0
            : Math.abs(got.across - sun.across),
          Math.abs(got.up - sun.up),
        );
        worst.level = Math.max(worst.level, Math.abs(got.level - level));
        worst.passing = Math.max(
          worst.passing,
          Math.abs(got.rain - sky.rain),
          Math.abs(got.bow - sky.bow),
        );
      }
    }
    // the clocks to a fiftieth of a second, the light and the water to a
    // hundred-thousandth of their range, the shower to a ten-thousandth
    assert.ok(worst.day < 0.02, 'the day: ' + worst.day);
    assert.ok(worst.sea < 0.01, 'the sea: ' + worst.sea);
    assert.ok(worst.light < 1e-5, 'the light: ' + worst.light);
    assert.ok(worst.sun < 1e-5, 'the sun: ' + worst.sun);
    assert.ok(worst.level < 1e-5, 'the water: ' + worst.level);
    assert.ok(worst.passing < 1e-4, 'the shower: ' + worst.passing);
    if (process.env.STAGE_PRECISION) {
      console.log('stage precision', worst);
    }
  }

  // the band the water's edge moves in holds the wave at every tide, and
  // the walls stand in it as art.js builds them: the shader's table is
  // their edge
  {
    const {width, height} = STAGE.PICTURE;
    const reach = WAVE.height[0] + WAVE.height[1];
    assert.ok(STAGE.BAND.top < surfaceYOf(height, 1) - reach);
    assert.ok(STAGE.BAND.foot.tide > surfaceYOf(height, 0) + reach);
    assert.ok(
      STAGE.BAND.foot.reef > surfaceYOf(height, STAGE.REEF_LEVEL) + reach,
    );
    for (const part of [
      'const base = Math.max(14, W * 0.032);',
      'f.moveTo(mirror(-2), H * 0.11);',
      'const n = 12;',
      'const y = H * 0.11 + (H * 0.89 * i) / n;',
      'const bulge = Math.pow(i / n, 3) * W * 0.06;',
      'mirror(base * (0.55 + rnd(i * 3.1 + side * 50) * 0.9) + bulge),',
      "grad(f, mirror(0), 0, mirror(base * 2.6), 0, '#2c3840', '#5c6c75'),",
      "'#222d34',\n      2,\n    );",
      'g = c.createLinearGradient(0, H * 0.15, 0, H);',
      "g.addColorStop(0, '#58cbd4');",
      "g.addColorStop(0.45, '#2499b6');",
      "c.globalCompositeOperation = 'source-atop';",
      'g = c.createLinearGradient(0, 0, 0, H);',
      "g.addColorStop(0, 'rgba(90,255,225,0.28)');",
      "g.addColorStop(0.75, 'rgba(70,225,215,0.16)');",
    ]) {
      assert.ok(
        art.replace(/\r\n/g, '\n').includes(part),
        'art.js builds the walls and the water so: ' + part,
      );
    }
    const base = Math.max(14, width * 0.032);
    const walls = rowsOf('WALLS');
    assert.strictEqual(walls.length, 13);
    walls.forEach((row, i) => {
      [0, 1].forEach(side => {
        const edge =
          base * (0.55 + rnd(i * 3.1 + side * 50) * 0.9) +
          Math.pow(i / 12, 3) * width * 0.06;
        assert.ok(Math.abs(row[side] - edge) < 1e-3, `wall ${side} ${i}`);
      });
    });
    const band = {
      WALL_TOP: height * 0.11,
      WALL_STEP: (height * 0.89) / 12,
      WALL_NEAR_R: 0x2c,
      WALL_NEAR_G: 0x38,
      WALL_NEAR_B: 0x40,
      WALL_FAR_R: 0x5c,
      WALL_FAR_G: 0x6c,
      WALL_FAR_B: 0x75,
      WALL_FAR_AT: base * 2.6,
      WALL_EDGE_R: 0x22,
      WALL_EDGE_G: 0x2d,
      WALL_EDGE_B: 0x34,
      WALL_EDGE_HALF: (2 + 0.3) / 2,
      WATER_TOP: height * 0.15,
      WATER_MID: height * 0.15 + 0.45 * height * 0.85,
      WATER_TOP_R: 0x58,
      WATER_TOP_G: 0xcb,
      WATER_TOP_B: 0xd4,
      WATER_MID_R: 0x24,
      WATER_MID_G: 0x99,
      WATER_MID_B: 0xb6,
      TINT_UNTIL: height * 0.75,
      TINT_TOP_R: 90,
      TINT_TOP_G: 255,
      TINT_TOP_B: 225,
      TINT_TOP: 0.28,
      TINT_FOOT_R: 70,
      TINT_FOOT_G: 225,
      TINT_FOOT_B: 215,
      TINT_FOOT: 0.16,
    };
    for (const [name, value] of Object.entries(band)) {
      assert.ok(Math.abs(constant(name) - value) < 1e-9, name);
    }
    // within the band the walls' edges lie inside what the shader draws of
    // them, and the band lies within the table's first rows
    const foot = STAGE.BAND.foot.tide + STAGE.BAND.past;
    const rows = Math.ceil((foot - band.WALL_TOP) / band.WALL_STEP);
    assert.ok(STAGE.BAND.top > band.WALL_TOP);
    for (const row of walls.slice(0, rows + 1)) {
      assert.ok(
        Math.max(...row) + band.WALL_EDGE_HALF + 1 < constant('WALL_REACH'),
      );
    }
    // and nothing grows on the walls there, which the shader would paint
    // the plain wall over: the moss and the reef's polyps start below it
    for (const part of [
      'const y = H * (0.3 + rnd(i * 2.7 + side * 9) * 0.65);',
      "blob(f, mirror(base * 0.9), y, 6 * u, 3.4 * u, 'rgba(86,170,104,0.9)');",
      'for (let i = 0; i < 6; i++) {\n      const y = H * (0.3 + rnd(i * 2.7',
      'const y = H * (0.3 + rnd(i * 3.7 + side * 5) * 0.65);',
      'for (let i = 0; i < 7; i++) {\n        const y = H * (0.3 + rnd(i * 3.7',
      'y,\n          5.5 * u,\n          4 * u,',
    ]) {
      assert.ok(
        art.replace(/\r\n/g, '\n').includes(part),
        'art.js grows the walls over so: ' + part,
      );
    }
    const unit = Math.min(width, height) / 400;
    assert.ok(art.includes('Math.min(1.7, Math.min(W, H) / 400)'));
    [0, 1].forEach(side => {
      for (let i = 0; i < 6; i++) {
        const y = height * (0.3 + rnd(i * 2.7 + side * 9) * 0.65);
        assert.ok(y - 3.4 * unit - 1 > foot, `moss ${side} ${i}`);
      }
      for (let i = 0; i < 7; i++) {
        const y = height * (0.3 + rnd(i * 3.7 + side * 5) * 0.65);
        assert.ok(
          y - 4 * unit - 1 > STAGE.BAND.foot.reef + STAGE.BAND.past,
          `polyp ${side} ${i}`,
        );
      }
    });
    // the light's small picture has a point on each of the picture's
    // edges and on each of the dusk's stops
    assert.strictEqual(
      (constant('LIGHT_COLUMNS') - 1) * constant('LIGHT_STEP_X'),
      width,
    );
    assert.strictEqual(
      (constant('LIGHT_ROWS') - 1) * constant('LIGHT_STEP_Y'),
      height,
    );
    for (const stop of ['DUSK_UPPER_AT', 'DUSK_LOWER_AT']) {
      const at = (constant(stop) * height) / constant('LIGHT_STEP_Y');
      assert.ok(Math.abs(at - Math.round(at)) < 1e-9, stop);
    }
  }

  // the shader lights the pool, and each creature in it, as the painter
  // lights the pool
  const lightOrder = [
    'Math.min(W, H) * 0.45',
    "g.addColorStop(1, 'rgba(4,30,46,0.32)');",
    'g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`);',
    'g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`);',
    'g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`);',
    'g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`);',
    'c.fillStyle = `rgba(8,16,62,${0.56 * night})`;',
  ];
  let from = painter.indexOf('view.front(false)');
  for (const part of lightOrder) {
    const at = painter.indexOf(part, from);
    assert.ok(at > from, 'the painter lights the pool so: ' + part);
    from = at;
  }
  const lights = {
    EDGE_R: 4,
    EDGE_G: 30,
    EDGE_B: 46,
    EDGE_ALPHA: 0.32,
    DUSK_UPPER_AT: 0.3,
    DUSK_LOWER_AT: 0.6,
    DUSK_TOP: 0.5,
    DUSK_UPPER: 0.22,
    DUSK_LOWER: 0.06,
    DUSK_FOOT: 0.16,
    NIGHT_R: 8,
    NIGHT_G: 16,
    NIGHT_B: 62,
    NIGHT_ALPHA: 0.56,
  };
  for (const [name, value] of Object.entries(lights)) {
    assert.strictEqual(constant(name), value, name);
  }
  for (const color of [
    '255, 96, 60',
    '255, 170, 80',
    '255, 150, 90',
    '90, 50, 130',
  ]) {
    assert.ok(shader.includes(`vec3(${color})`), color);
  }

  // the sand the den is hidden under is drawn as the painter lays it
  // (art.js): from its wavy top edge, which lies above the den, down to the
  // picture's foot, from one colour to the other
  const floor = Number(/const FLOOR = ([0-9.]+);/.exec(art)[1]);
  assert.ok(STAGE.DEN_TOP > STAGE.PICTURE.height * floor + 4);
  assert.ok(art.includes("grad(c, 0, fy, 0, H, '#f5e3b0', '#c7a86c')"));
  const sand = {
    SAND_TOP: STAGE.PICTURE.height * floor,
    SAND_TOP_R: 0xf5,
    SAND_TOP_G: 0xe3,
    SAND_TOP_B: 0xb0,
    SAND_FOOT_R: 0xc7,
    SAND_FOOT_G: 0xa8,
    SAND_FOOT_B: 0x6c,
  };
  for (const [name, value] of Object.entries(sand)) {
    assert.strictEqual(constant(name), value, name);
  }

  // what lies on the sand under the den is drawn by the shader as the
  // painter draws it: the same marks, in the same places, colours and sizes
  const near = (a, b, by) => Math.abs(a - b) < by;
  const marks = sandMarks(STAGE.PICTURE.width, STAGE.PICTURE.height);
  const u = unitOf(STAGE.PICTURE.width, STAGE.PICTURE.height);
  const hex = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const ripples = rowsOf('RIPPLES');
  assert.strictEqual(ripples.length, marks.ripples.length);
  marks.ripples.forEach(({x, y, w}, i) => {
    const [rx, ry, rw] = ripples[i];
    assert.ok(near(rx, x, 1e-3) && near(ry, y, 1e-3) && near(rw, w, 1e-3));
  });
  const pebbles = rowsOf('PEBBLES');
  const pebbleColors = rowsOf('PEBBLE_COLORS');
  assert.strictEqual(pebbles.length, marks.pebbles.length);
  marks.pebbles.forEach(({x, y, q, fill}, i) => {
    const [px, py, pq, color] = pebbles[i];
    assert.ok(near(px, x, 1e-3) && near(py, y, 1e-3) && near(pq, q, 1e-3));
    assert.deepStrictEqual(pebbleColors[color], hex(fill));
  });
  const scallops = rowsOf('SCALLOPS');
  const scallopColors = rowsOf('SCALLOP_COLORS');
  assert.strictEqual(scallops.length, marks.scallops.length);
  marks.scallops.forEach(({x, y, q, turn, fill}, i) => {
    const [sx, sy, sTurn, color] = scallops[i];
    assert.ok(near(sx, x, 1e-3) && near(sy, y, 1e-3));
    assert.ok(near(sTurn, turn, 1e-5));
    assert.strictEqual(constant('SCALLOP_SIZE'), q);
    assert.deepStrictEqual(scallopColors[color], hex(fill));
  });
  const marked = {
    DEEP_R: 8,
    DEEP_G: 40,
    DEEP_B: 60,
    DEEP_FROM: STAGE.PICTURE.height * 0.72,
    DEEP_MOST: 0.28,
    REEF_FROM: STAGE.PICTURE.height * 0.82,
    REEF_TOP: 0.3,
    REEF_FOOT: 0.16,
    REEF_FOOT_G: 240,
    REEF_FOOT_B: 225,
    RIPPLE_BOW: 2 * 5 * u,
    RIPPLE_HALF: (1.6 * u) / 2,
    RIPPLE_R: 150,
    RIPPLE_G: 118,
    RIPPLE_B: 62,
    RIPPLE_ALPHA: 0.28,
    PEBBLE_FLAT: 0.68,
    PEBBLE_EDGE_HALF: (1 + 0.3) / 2,
    PEBBLE_EDGE_R: 40,
    PEBBLE_EDGE_G: 50,
    PEBBLE_EDGE_B: 56,
    PEBBLE_EDGE_ALPHA: 0.5,
    SCALLOP_HALF_ANGLE: Math.PI * 0.38,
    SCALLOP_EDGE_HALF: (1 + 0.3) / 2,
    SCALLOP_EDGE_R: 168,
    SCALLOP_EDGE_G: 128,
    SCALLOP_EDGE_B: 138,
    RIB_HALF: 0.8 / 2,
    RIB_ALPHA: 0.6,
    RIB_TURN: 0.28,
  };
  for (const [name, value] of Object.entries(marked)) {
    assert.ok(Math.abs(constant(name) - value) < 1e-9, name);
  }
  for (const part of [
    'g = c.createLinearGradient(0, H * 0.72, 0, H);',
    "g.addColorStop(1, 'rgba(8,40,60,0.28)');",
    "g.addColorStop(0.82, 'rgba(255,255,255,0.3)');",
    "g.addColorStop(1, 'rgba(255,240,225,0.16)');",
    "c.strokeStyle = 'rgba(150,118,62,0.28)';",
    'c.quadraticCurveTo(x + w / 2, y - 5 * u, x + w, y);',
    "'rgba(40,50,56,0.5)',",
    'c.arc(0, 0, q, Math.PI * 1.12, Math.PI * 1.88);',
    "paint(c, fill, '#a8808a', 1);",
    "c.strokeStyle = 'rgba(168,128,138,0.6)';",
    'c.lineTo(Math.sin(k * 0.28) * q, -Math.cos(k * 0.28) * q);',
    'c.lineWidth = (lw || 1.4) + 0.3;',
  ]) {
    assert.ok(art.includes(part), 'art.js draws the sand so: ' + part);
  }

  // what moves under and on the water is drawn by the shader as the
  // painter draws it: the same things, in its order, by its numbers, a
  // length in the painter's unit being that many of the picture's
  {
    const W = STAGE.PICTURE.width;
    const H = STAGE.PICTURE.height;
    const unit = unitOf(W, H);
    const per = value => Number((value / unit).toFixed(6));
    const k = constant;
    const rgb = name => [k(name + '_R'), k(name + '_G'), k(name + '_B')].join();
    const sandTop = k('SAND_TOP');
    // the painter's order, which the shader's passes keep, but that the
    // bloom's lights, the specks and the bubbles are drawn after the
    // creatures (the design: one pass for all that is round)
    let from = 0;
    for (const part of [
      "if (shows('rays')) {",
      "if (shows('school')) {",
      "if (st.bloom >= 1 && shows('bloom')) {",
      "if (shows('motes')) {",
      'c.restore();',
      "if (shows('surface')) {",
      'if (rain > 0.01) {',
      'for (const o of otters) {',
      "if (shows('surface')) {",
      `if (tideLevel > ${k('SPARKLE_FROM')}) {`,
    ]) {
      const at = painter.indexOf(part, from);
      assert.ok(at > from, 'the painter draws in this order: ' + part);
      from = at + 1;
    }
    assert.ok(
      shader
        .replace(/\s+/g, '')
        .includes(
          'passes:[told,kinds,light,glow,pool,sky,caustics,underlay,creatures,overlay,weeds,afterDark,],',
        ),
      'the passes, in the painter’s order',
    );
    for (const part of [
      // the shafts of light
      `const lean = (0.5 - (${k('SUN_FROM')} + ${k('SUN_ACROSS')} * sunK)) * ${per(k('SHAFT_LEAN'))} * u;`,
      `for (let i = 0; i < ${k('SHAFTS')}; i++) {`,
      `const drift = swing(tm, ${k('SHAFT_RATE')}, i * ${k('SHAFT_TURN')}, ${k('SHAFT_DRIFT')});`,
      'const angle = tm * speed + phase;',
      'at: Math.sin(angle) * range};',
      `const x = W * (${k('SHAFT_FIRST')} + i * ${k('SHAFT_APART')}) + drift.at;`,
      `const w = (${per(k('SHAFT_WIDTH'))} + (i % 2) * ${per(k('SHAFT_WIDER'))}) * u;`,
      'const g = c.createLinearGradient(0, sy, 0, fy);',
      '`rgba(' +
        rgb('SHAFT') +
        ',${(' +
        `${k('SHAFT_ALPHA')} + ${k('SHAFT_TIDE')} * tideLevel) * (1 - night * ${k('SHAFT_NIGHT')})` +
        '})`,',
      `g.addColorStop(1, 'rgba(${rgb('SHAFT')},0)');`,
      `c.moveTo(x, sy - ${k('SHAFT_ABOVE')});`,
      `c.lineTo(x + w, sy - ${k('SHAFT_ABOVE')});`,
      `c.lineTo(x + w * ${1 + k('SHAFT_SPREAD')} + lean, fy + ${k('SHAFT_BELOW')});`,
      `c.lineTo(x + lean - w * ${k('SHAFT_SPREAD')}, fy + ${k('SHAFT_BELOW')});`,
      // the light's lines on the sand
      `c.lineWidth = ${per(2 * k('CAUSTIC_HALF'))} * u;`,
      `c.strokeStyle = 'rgba(${rgb('CAUSTIC')},${k('CAUSTIC_ALPHA')})';`,
      `for (let k = 0; k < ${k('CAUSTICS')}; k++) {`,
      `for (let x = ${k('CAUSTIC_FROM')}; x <= W + 20; x += ${k('CAUSTIC_STEP')}) {`,
      `(k * (H - fy)) / ${k('CAUSTICS')} +`,
      `Math.sin(x * ${k('CAUSTIC_ACROSS_0')} + tm * ${k('CAUSTIC_RATE_0')} + k * ${k('CAUSTIC_APART_0')}) * ${per(k('CAUSTIC_HEIGHT_0'))} * u +`,
      `Math.sin(x * ${k('CAUSTIC_ACROSS_1')} - tm * ${-k('CAUSTIC_RATE_1')} + k) * ${per(k('CAUSTIC_HEIGHT_1'))} * u;`,
      // the far school
      `c.fillStyle = 'rgba(${rgb('SCHOOL')},${k('SCHOOL_ALPHA')})';`,
      `for (let i = 0; i < ${k('SCHOOL')}; i++) {`,
      `const way = (tm * ${k('SCHOOL_PACE')} + i * 0.045 + rnd(i * 2.2) * 0.05) % ${k('SCHOOL_SPAN')};`,
      `const x = (way - ${k('SCHOOL_LEAD')}) * W;`,
      `sy + (fy - sy) * (0.32 + rnd(i * 3.7) * 0.16) + Math.sin(tm + i) * ${k('SCHOOL_BOB')};`,
      'const q = (4 + rnd(i) * 2.5) * u;',
      `c.ellipse(x, y, q, q * ${k('SCHOOL_FLAT')}, 0, 0, 7);`,
      `c.moveTo(x - q * ${k('TAIL_FROM')}, y);`,
      `c.lineTo(x - q * ${k('TAIL_TO')}, y - q * ${k('TAIL_HALF')});`,
      `c.lineTo(x - q * ${k('TAIL_TO')}, y + q * ${k('TAIL_HALF')});`,
      // a bloom's gold and its rising lights
      'const g = c.createLinearGradient(0, sy, 0, H);',
      `g.addColorStop(0, 'rgba(${rgb('WASH_TOP')},${k('WASH_TOP').toFixed(2)})');`,
      `g.addColorStop(1, 'rgba(${rgb('WASH_FOOT')},${k('WASH_FOOT')})');`,
      'c.fillRect(0, sy, W, H - sy);',
      `for (let i = 0; i < ${k('BLOOM_LIGHTS')}; i++) {`,
      'const a = rnd(i * 3.7 + 9);',
      'const b = rnd(i * 1.3 + 4);',
      `const k = (tm / (${k('BLOOM_RISE')} + a * ${k('BLOOM_RISE_MORE')}) + b) % 1;`,
      `const x = (${k('BLOOM_FROM')} + ${k('BLOOM_ACROSS')} * a) * W + Math.sin(tm + i) * ${per(k('BLOOM_SWAY'))} * u;`,
      'const y = H - k * (H - sy);',
      `const tw = 0.5 + 0.5 * Math.sin(tm * ${k('BLOOM_TWINKLE')} + i * ${k('BLOOM_APART')});`,
      `A.blob(c, x, y, ${per(k('HALO_SIZE'))} * u, ${per(k('HALO_SIZE'))} * u, ` +
        '`rgba(' +
        rgb('HALO') +
        ',${' +
        k('HALO_ALPHA') +
        ' * tw})`);',
      `${per(k('HEART_SIZE'))} * u,`,
      '`rgba(' +
        rgb('HEART') +
        ',${' +
        k('HEART_ALPHA') +
        ' * tw * Math.sin(k * Math.PI)})`,',
      // the drifting specks
      `for (let i = 0; i < ${k('SPECKS')}; i++) {`,
      'const a = rnd(i * 2.3 + 5);',
      'const b = rnd(i * 4.1 + 2);',
      `((a + tm * ${k('SPECK_PACE')} * (${k('SPECK_PACE_LEAST')} + b)) % 1) * W,`,
      `sy + ${k('SPECK_DOWN')} + ((b + Math.sin(tm * ${k('SPECK_BOB_RATE')} + a * ${k('SPECK_BOB_APART')}) * ${k('SPECK_BOB')} + 1) % 1) * (fy - sy),`,
      `(${per(k('SPECK_SIZE'))} + a * ${per(k('SPECK_LARGER'))}) * u,`,
      `'rgba(${rgb('SPECK')},${k('SPECK_ALPHA')})',`,
      // the bubbles
      `c.lineWidth = ${2 * k('BUBBLE_EDGE_HALF')};`,
      `for (let i = 0; i < ${k('BUBBLES')}; i++) {`,
      'const a = rnd(i * 6.7 + 3);',
      'const b = rnd(i * 1.9 + 8);',
      `const p = (tm / (${k('BUBBLE_RISE')} + a * ${k('BUBBLE_RISE_MORE')}) + a) % 1;`,
      `const q = (${per(k('BUBBLE_SIZE'))} + a * ${per(k('BUBBLE_LARGER'))}) * u;`,
      `const wobble = swing(tm, ${k('BUBBLE_WOBBLE_RATE')}, a * ${k('BUBBLE_WOBBLE_APART')}, ${k('BUBBLE_WOBBLE')});`,
      `const x = (${k('BUBBLE_FROM')} + ${k('BUBBLE_ACROSS')} * b) * W + wobble.at;`,
      `const y = fy - p * (fy - sy - ${k('BUBBLE_UNDER')});`,
      `c.fillStyle = 'rgba(255,255,255,${k('BUBBLE_ALPHA').toFixed(2)})';`,
      `c.strokeStyle = 'rgba(255,255,255,${k('BUBBLE_EDGE_ALPHA')})';`,
      `x - q * ${k('SHINE_AT')},`,
      `y - q * ${k('SHINE_AT')},`,
      `q * ${k('SHINE_SIZE')},`,
      `'rgba(255,255,255,${k('SHINE_ALPHA')})',`,
      // the surface's two lines, and the rain's rings
      `[0, 'rgba(255,255,255,${k('LINE_ALPHA')})', ${2 * k('LINE_HALF')}],`,
      `[${k('UNDERLINE_DOWN')}, 'rgba(255,255,255,${k('UNDERLINE_ALPHA')})', ${2 * k('UNDERLINE_HALF')}],`,
      'c.lineTo(x, waveY(x, tm) + pass[0]);',
      'c.strokeStyle = `rgba(255,255,255,${' + k('RING_ALPHA') + ' * rain})`;',
      `c.lineWidth = ${2 * k('RING_HALF')};`,
      `for (let i = 0; i < ${k('RINGS')}; i++) {`,
      `const k = (tm * ${k('RING_RATE')} + rnd(i * 3.3)) % 1;`,
      `const x = rnd(i * 7.1 + Math.floor(tm * ${k('RING_RATE')} + rnd(i * 3.3))) * W;`,
      `waveY(x, tm) + ${k('RING_DOWN')},`,
      `(${per(k('RING_WIDE'))} + k * ${per(k('RING_WIDER'))}) * u,`,
      `(${per(k('RING_HIGH'))} + k * ${per(k('RING_HIGHER'))}) * u,`,
      'c.globalAlpha = 1 - k;',
      // the foam and the sparkles
      `c.fillStyle = 'rgba(255,255,255,${k('FOAM_ALPHA')})';`,
      `for (let x = ${k('FOAM_FROM')}; x <= W + 10; x += ${per(k('FOAM_STEP'))} * u) {`,
      `Math.sin(x * ${k('FOAM_ACROSS_0')} + tm * ${k('FOAM_RATE_0')}) +`,
      `Math.sin(x * ${k('FOAM_ACROSS_1')} - tm * ${-k('FOAM_RATE_1')}) * ${k('FOAM_WEAKER')} +`,
      `tideLevel * ${k('FOAM_TIDE')};`,
      `if (patch < ${k('FOAM_LEAST')}) {`,
      `(${per(k('FOAM_SIZE'))} + (patch - ${k('FOAM_LEAST')}) * ${per(k('FOAM_LARGER'))}) *`,
      `(${k('FOAM_SMALL')} + ${k('FOAM_FLUTTER')} * Math.sin(x * ${k('FOAM_FLUTTER_ACROSS')} + tm * ${k('FOAM_FLUTTER_RATE')}));`,
      `c.arc(x, waveY(x, tm) - q * ${k('FOAM_LIFT')}, q, 0, 7);`,
      `for (let i = 0; i < ${k('SPARKLES')}; i++) {`,
      'const x = rnd(i * 3.3 + 1) * W;',
      `const tw = Math.max(0, Math.sin(tm * ${k('SPARKLE_RATE')} + i * ${k('SPARKLE_APART')}));`,
      `waveY(x, tm) + ${k('SPARKLE_DOWN')},`,
      `${per(k('SPARKLE_SIZE'))} * tw * tideLevel * u,`,
      `'rgba(${rgb('SPARKLE')},${k('SPARKLE_ALPHA')})',`,
    ]) {
      assert.ok(painter.includes(part), 'the painter draws so: ' + part);
    }
    // the caustics' first number down is on a line of its own
    assert.ok(
      new RegExp(`fy \\+\\s+${k('CAUSTIC_DOWN')} \\+\\s+\\(k \\*`).test(
        painter,
      ),
    );
    for (const part of [
      // the shafts
      'const top = HEIGHT * (SURFACE_LOW - SURFACE_TIDE * level);',
      'mix(HEIGHT * SURFACE_LOW, HEIGHT * (SURFACE_LOW - SURFACE_TIDE), level);',
      '(0.5 - (SUN_FROM + SUN_ACROSS * sunAcross(dayP))) * SHAFT_LEAN,',
      '1 / (SAND_TOP + SHAFT_BELOW - top + SHAFT_ABOVE),',
      'const wide = SHAFT_WIDTH + (isOdd ? SHAFT_WIDER : 0);',
      'WIDTH * (SHAFT_FIRST + i * SHAFT_APART) +',
      'sin(tm * SHAFT_RATE + i * SHAFT_TURN) * SHAFT_DRIFT;',
      'const spread = wide * SHAFT_SPREAD * down;',
      'const d = max(left - spread - across, across - left - wide - spread);',
      'const y = mix(top - SHAFT_ABOVE, SAND_TOP + SHAFT_BELOW, down);',
      '(SHAFT_ALPHA + SHAFT_TIDE * now.x) *',
      '(1 - SHAFT_NIGHT * now.z) *',
      'clamp((SAND_TOP - y) / (SAND_TOP - top), 0, 1),',
      'const across = GLOW_FROM + (p.uv.x * GLOW_COLUMNS - 0.5) * GLOW_STEP;',
      'const down = (p.uv.y * GLOW_ROWS - 0.5) / (GLOW_ROWS - 1);',
      '(s.x - shaft.z * down - GLOW_FROM) / (GLOW_STEP * GLOW_COLUMNS) +',
      '(down * (GLOW_ROWS - 1) + 0.5) / GLOW_ROWS,',
      '(vec3(SHAFT_R, SHAFT_G, SHAFT_B) / 255) *',
      // added light, as the app shows it
      'vec4(vec3(shine + behind * (shine.g - shine)), shine.g);',
      // the light's lines
      '(line * (HEIGHT - SAND_TOP)) / CAUSTICS +',
      'sin(x * CAUSTIC_ACROSS_0 + tm * CAUSTIC_RATE_0 + line * CAUSTIC_APART_0) *',
      'sin(x * CAUSTIC_ACROSS_1 + tm * CAUSTIC_RATE_1 + line * CAUSTIC_APART_1) *',
      '(index - line * CAUSTIC_PARTS + CAUSTIC_FIRST) * CAUSTIC_STEP;',
      'vec3(paintOf(CAUSTIC_R, CAUSTIC_G, CAUSTIC_B, CAUSTIC_ALPHA).rgb),',
      'vec4(spot.a * (coverOf(abs(spot.b.x) - CAUSTIC_HALF) * coverOf(-spot.b.w))),',
      // the school
      'const fish = SCATTERED.at(SCHOOL_ROW + one);',
      'const way = mod(tm * SCHOOL_PACE + fish.x, SCHOOL_SPAN);',
      '(way - SCHOOL_LEAD) * WIDTH + own.x,',
      'top + (SAND_TOP - top) * fish.y + sin(tm + one) * SCHOOL_BOB + own.y,',
      'paintOf(SCHOOL_R, SCHOOL_G, SCHOOL_B, SCHOOL_ALPHA),',
      'const body = ovalOut(off, vec2(which, which * SCHOOL_FLAT));',
      'const slope = TAIL_HALF / (TAIL_TO - TAIL_FROM);',
      '-off.x - which * TAIL_TO,',
      '(abs(off.y) + (off.x + which * TAIL_FROM) * slope) /',
      // the surface's lines and the rings
      'point = vec2(x, waveAt(x, now.x) + own.y);',
      '(1 - LINE_ALPHA * coverOf(abs(off.y) - LINE_HALF)) *',
      'coverOf(abs(off.y - UNDERLINE_DOWN) - UNDERLINE_HALF));',
      'const rain = told.at(vec2(MOST_CREATURES, 2)).z;',
      'if (rain <= 0.01) {',
      'const turn = tm * RING_RATE + scatterOf(ring);',
      'const x = scatterOf((floor(turn) + 1) * RINGS + ring) * WIDTH;',
      'point = vec2(x + own.x, waveAt(x, now.x) + RING_DOWN + own.y);',
      'color = litOf(vec4((1 - spread) * RING_ALPHA * rain), plainLight(point));',
      'vec2(RING_WIDE + RING_WIDER * spread, RING_HIGH + RING_HIGHER * spread),',
      'amount = coverOf(abs(out) - RING_HALF);',
      // the gold and the lights
      'vec4(vec3(WASH_TOP_R, WASH_TOP_G, WASH_TOP_B) / 255, WASH_TOP),',
      'vec4(vec3(WASH_FOOT_R, WASH_FOOT_G, WASH_FOOT_B) / 255, WASH_FOOT),',
      'clamp((y - top) / (HEIGHT - top), 0, 1),',
      'return shineOf(vec3(mixed.rgb * (mixed.a * bloom)), behindAt(max(y, top)));',
      'return vec4(vec3(lit.rgb + gold.rgb * lit.w), lit.w * (1 - gold.a));',
      'const rising = SCATTERED.at(which);',
      'tm / (BLOOM_RISE + rising.z * BLOOM_RISE_MORE) + rising.w,',
      '(0.5 + 0.5 * sin(tm * BLOOM_TWINKLE + which * BLOOM_APART)) * bloom;',
      '(BLOOM_FROM + BLOOM_ACROSS * rising.z) * WIDTH +',
      'sin(tm + which) * BLOOM_SWAY,',
      'HEIGHT - risen * (HEIGHT - top),',
      'reach = isHeart ? HEART_SIZE : HALO_SIZE;',
      'paintOf(HEART_R, HEART_G, HEART_B, HEART_ALPHA) *',
      '(twinkle * sin(risen * PI)),',
      ': vec4(paintOf(HALO_R, HALO_G, HALO_B, HALO_ALPHA) * twinkle);',
      // the specks
      'const speck = SCATTERED.at(one);',
      'fract(speck.x + tm * SPECK_PACE * (SPECK_PACE_LEAST + speck.y)) * WIDTH,',
      'sin(tm * SPECK_BOB_RATE + speck.x * SPECK_BOB_APART) * SPECK_BOB +',
      '(SAND_TOP - top),',
      'reach = SPECK_SIZE + SCATTERED.at(one).x * SPECK_LARGER;',
      'paint = paintOf(SPECK_R, SPECK_G, SPECK_B, SPECK_ALPHA);',
      // the bubbles
      'const bubble = SCATTERED.at(BUBBLE_ROW + one - SPECKS);',
      'tm / (BUBBLE_RISE + bubble.x * BUBBLE_RISE_MORE) + bubble.x,',
      '(BUBBLE_FROM + BUBBLE_ACROSS * bubble.y) * WIDTH +',
      'sin(tm * BUBBLE_WOBBLE_RATE + bubble.x * BUBBLE_WOBBLE_APART) *',
      'SAND_TOP - risen * (SAND_TOP - top - BUBBLE_UNDER),',
      'reach = BUBBLE_SIZE + bubble.x * BUBBLE_LARGER;',
      '(1 - BUBBLE_ALPHA * amount) *',
      '(1 - BUBBLE_EDGE_ALPHA * coverOf(abs(d) - BUBBLE_EDGE_HALF)) *',
      'length(vec2(off + reach * SHINE_AT)) - reach * SHINE_SIZE,',
      // the foam and the sparkles
      'const x = FOAM_FROM + (one - SPECKS - BUBBLES) * FOAM_STEP;',
      'sin(x * FOAM_ACROSS_0 + tm * FOAM_RATE_0) +',
      'sin(x * FOAM_ACROSS_1 + tm * FOAM_RATE_1) * FOAM_WEAKER +',
      'level * FOAM_TIDE;',
      'if (thick < FOAM_LEAST) {',
      '(FOAM_SIZE + (thick - FOAM_LEAST) * FOAM_LARGER) *',
      'FOAM_FLUTTER * sin(x * FOAM_FLUTTER_ACROSS + tm * FOAM_FLUTTER_RATE));',
      'middle = vec2(x, waveAt(x, level) - reach * FOAM_LIFT);',
      'paint = vec4(FOAM_ALPHA);',
      'max(0, sin(tm * SPARKLE_RATE + sparkle * SPARKLE_APART)) *',
      'if (level <= SPARKLE_FROM || reach < 0.01) {',
      'const x = SCATTERED.at(SCHOOL_ROW + sparkle).w * WIDTH;',
      'middle = vec2(x, waveAt(x, level) + SPARKLE_DOWN);',
      'paint = paintOf(SPARKLE_R, SPARKLE_G, SPARKLE_B, SPARKLE_ALPHA);',
      // under the wave, and out of the walls
      '? min(point.y - waveAt(point.x, level), shownAt(point))',
      'const shownAt = (s: vec2): number => outOfWalls(s) - WALL_EDGE_HALF;',
      'instances: CAUSTICS * CAUSTIC_PARTS,',
      'instances: SCHOOL + LINE_PARTS + RINGS,',
      // a fish passes behind the moss that hangs over a wall: how much of
      // each of its corners the foreground leaves is read in `told`
      'if (row > 3.5 || column > SCHOOL * 4 - 0.5) {',
      'const corner = fishAt(fish, column - fish * 4, tm + time, top);',
      'return vec4(1 - frontAt(vec2(corner.xy)), 0, 0, 0);',
      'const fish = fishAt(one, vertex, tm, surfaceAt(now.x));',
      ') * told.at(vec2(one * 4 + vertex, 3)).x,',
      // the shafts reach up to the wave; a bloom's gold starts at the
      // surface's own height, and is taken out where no water is by what
      // it is at that depth
      'under = coverOf(waveAt(s.x, now.x) - s.y);',
      'gilded = under * coverOf(shaft.w - s.y);',
      'under = under * shown;',
      'gilded = gilded * shown;',
      '(shafts.z * under)),',
      'if (gilded < 1) {',
      'const gold = goldAbout(s.y, shaft.w);',
      'color = vec3(mix((color - gold.rgb) / (1 - gold.a), color, gilded));',
      'vec4(GOLD_TOP_R, GOLD_TOP_G, GOLD_TOP_B, GOLD_TOP_G),',
      'vec4(GOLD_FOOT_R, GOLD_FOOT_G, GOLD_FOOT_B, GOLD_FOOT_G),',
      ') * bloom,',
      'const gold = goldAt(s.y, surfaceAt(now.x));',
      '2 * BLOOM_LIGHTS + SPECKS + BUBBLES + FOAMS + SPARKLES + EATERS * CRUMBS,',
    ]) {
      assert.ok(shader.includes(part), 'the shader draws so: ' + part);
    }
    // the painter's added light shows in the app as a screen, which is
    // what `shineOf` lays
    const svgContext = readFileSync(
      new URL('../src/adapter/claude/svg_context.js', import.meta.url),
      'utf8',
    );
    assert.ok(
      svgContext.includes("this.globalCompositeOperation === 'lighter'"),
    );
    assert.ok(svgContext.includes('? \' style="mix-blend-mode:screen"\''));
    // no pass adds: every one lays its paint over
    assert.ok(!/blend:/.test(code), 'no pass adds');
    // the school's corners fit in the row of `told` that holds them
    assert.ok(k('SCHOOL') * 4 <= k('MOST_CREATURES'));
    // the gold the pool's paint takes out again where no water is runs
    // straight from the gold at the highest surface to the gold at the
    // foot, and is never more than 2.5 of 255 from the gold itself,
    // wherever the tide stands
    {
      const lanes = name =>
        ['_R', '_G', '_B'].map(lane => k(name + lane) / 255);
      const mixed = (from, to, t) => from.map((v, i) => v + (to[i] - v) * t);
      const within = t => Math.min(1, Math.max(0, t));
      const behindAt = y =>
        y < sandTop
          ? mixed(
              lanes('WATER_TOP'),
              lanes('WATER_MID'),
              within((y - k('WATER_TOP')) / (k('WATER_MID') - k('WATER_TOP'))),
            )
          : mixed(
              lanes('SAND_TOP'),
              lanes('SAND_FOOT'),
              (y - sandTop) / (H - sandTop),
            );
      const goldAt = (y, top) => {
        const wash = mixed(
          [...lanes('WASH_TOP'), k('WASH_TOP')],
          [...lanes('WASH_FOOT'), k('WASH_FOOT')],
          within((y - top) / (H - top)),
        );
        const shine = wash.slice(0, 3).map(v => v * wash[3]);
        const behind = behindAt(Math.max(y, top));
        return [
          ...shine.map((v, i) => v + behind[i] * (shine[1] - v)),
          shine[1],
        ];
      };
      const surfaceAt = level =>
        H * (k('SURFACE_LOW') - k('SURFACE_TIDE') * level);
      const ends = ['GOLD_TOP', 'GOLD_FOOT'].map(name => [
        k(name + '_R'),
        k(name + '_G'),
        k(name + '_B'),
        k(name + '_G'),
      ]);
      [goldAt(surfaceAt(1), surfaceAt(1)), goldAt(H, surfaceAt(1))].forEach(
        (gold, end) =>
          gold.forEach((lane, i) =>
            assert.ok(Math.abs(lane - ends[end][i]) <= 0.00005, 'gold'),
          ),
      );
      for (let level = 0; level <= 1; level += 0.05) {
        const top = surfaceAt(level);
        for (let y = 0; y <= H; y++) {
          const about = mixed(...ends, within((y - top) / (H - top)));
          goldAt(y, top).forEach((lane, i) =>
            assert.ok(
              Math.abs(lane - about[i]) * 255 < 2.5,
              `gold about ${level} ${y}`,
            ),
          );
        }
      }
    }

    // what the painter scatters by `rnd` is in the table, row by row, as
    // closely as the table's numbers are written
    const scattered = rowsOf('SCATTERED');
    const coarse = 5.1e-4;
    const fine = 5.1e-7;
    const specks = k('SPECKS');
    const lights = k('BLOOM_LIGHTS');
    const school = k('SCHOOL');
    const sparkles = k('SPARKLES');
    const bubbles = k('BUBBLES');
    assert.strictEqual(k('SCHOOL_ROW'), specks);
    assert.strictEqual(k('BUBBLE_ROW'), specks + Math.max(school, sparkles));
    assert.strictEqual(scattered.length, k('BUBBLE_ROW') + bubbles);
    assert.ok(lights <= specks);
    scattered.forEach((row, at) => assert.strictEqual(row.length, 4, at));
    for (let i = 0; i < specks; i++) {
      const row = scattered[i];
      assert.ok(near(row[0], rnd(i * 2.3 + 5), coarse), 'speck ' + i);
      assert.ok(near(row[1], rnd(i * 4.1 + 2), fine), 'speck ' + i);
      assert.ok(near(row[2], i < lights ? rnd(i * 3.7 + 9) : 0, fine), i);
      assert.ok(near(row[3], i < lights ? rnd(i * 1.3 + 4) : 0, coarse), i);
    }
    for (let i = 0; i < Math.max(school, sparkles); i++) {
      const row = scattered[k('SCHOOL_ROW') + i];
      const isFish = i < school;
      assert.ok(
        near(row[0], isFish ? i * 0.045 + rnd(i * 2.2) * 0.05 : 0, coarse),
        'fish ' + i,
      );
      assert.ok(
        near(row[1], isFish ? 0.32 + rnd(i * 3.7) * 0.16 : 0, coarse),
        'fish ' + i,
      );
      assert.ok(
        near(row[2], isFish ? (4 + rnd(i) * 2.5) * unit : 0, coarse),
        'fish ' + i,
      );
      assert.ok(
        near(row[3], i < sparkles ? rnd(i * 3.3 + 1) : 0, coarse),
        'sparkle ' + i,
      );
    }
    for (let i = 0; i < bubbles; i++) {
      const row = scattered[k('BUBBLE_ROW') + i];
      assert.ok(near(row[0], rnd(i * 6.7 + 3), fine), 'bubble ' + i);
      assert.ok(near(row[1], rnd(i * 1.9 + 8), coarse), 'bubble ' + i);
      assert.deepStrictEqual(row.slice(2), [0, 0]);
    }

    // the foam's patches: as many as the painter steps through
    let foams = 0;
    for (let x = k('FOAM_FROM'); x <= W + 10; x += k('FOAM_STEP')) {
      foams++;
    }
    assert.strictEqual(k('FOAMS'), foams);
    // the surface's lines run the picture's width in parts no longer than
    // two of the painter's
    assert.ok(painter.includes('for (let x = 0; x <= W + 12; x += 12) {'));
    assert.ok(W / k('LINE_PARTS') <= 2 * 12);

    // the walls: nowhere wider than WALL_WIDEST, their outline counted;
    // and they hide the ends of the light's lines, which the shader does
    // not draw
    const walls = rowsOf('WALLS');
    const edge = k('WALL_EDGE_HALF');
    const widest = Math.max(...walls.flat());
    assert.ok(widest + edge + 1 <= k('WALL_WIDEST'), String(widest));
    assert.ok(k('WALL_WIDEST') < widest + edge + 8, 'and not much more');
    const swell = k('CAUSTIC_HEIGHT_0') + k('CAUSTIC_HEIGHT_1');
    const linesTop = sandTop + k('CAUSTIC_DOWN') - swell - k('CAUSTIC_HALF');
    const firstX = k('CAUSTIC_FROM') + k('CAUSTIC_FIRST') * k('CAUSTIC_STEP');
    const lastX = firstX + k('CAUSTIC_PARTS') * k('CAUSTIC_STEP');
    for (let y = Math.ceil(linesTop); y <= H; y++) {
      // the walls' edges there, as `outOfWalls` has them
      const row = Math.min(
        (y - k('WALL_TOP')) / k('WALL_STEP'),
        walls.length - 1,
      );
      const upper = Math.min(Math.floor(row), walls.length - 2);
      const edgeAt = side =>
        walls[upper][side] +
        (walls[upper + 1][side] - walls[upper][side]) * (row - upper);
      assert.ok(edgeAt(0) + edge > firstX, 'left wall hides their start');
      assert.ok(W - edgeAt(1) - edge < lastX, 'right wall hides their end');
    }

    // the shafts' buffer reaches as far as a shaft leans, both ways
    const leans = [0, 1].map(
      p => (0.5 - (k('SUN_FROM') + k('SUN_ACROSS') * p)) * k('SHAFT_LEAN'),
    );
    assert.ok(k('GLOW_FROM') <= -Math.max(...leans));
    assert.ok(
      k('GLOW_FROM') + (k('GLOW_COLUMNS') - 1) * k('GLOW_STEP') >=
        W - Math.min(...leans),
    );
    // and no distance out of a shaft is kept past GLOW_FAR, which is well
    // more than from one of the buffer's points to the next
    assert.ok(k('GLOW_FAR') > 4 * k('GLOW_STEP'));

    // each pass says honestly how much of the widest window its shapes
    // can cover at most, and little more
    const stageSource = readFileSync(
      new URL('../src/adapter/claude/stage.js', import.meta.url),
      'utf8',
    );
    const widestWindow = Number(
      /const WIDEST_WINDOW = ([0-9.]+);/.exec(stageSource)[1],
    );
    const windowArea = W * (W / widestWindow);
    const pad = k('PAD');
    const honest = (name, area) => {
      const cover = k(name);
      assert.ok(cover >= area / windowArea, `${name} ${area / windowArea}`);
      assert.ok(cover < area / windowArea + 0.006, `${name} is small`);
    };
    // the light's lines: each part as long as its step, and as high as the
    // line is thick, which is more straight down the steeper it runs
    const steepest =
      k('CAUSTIC_ACROSS_0') * k('CAUSTIC_HEIGHT_0') +
      k('CAUSTIC_ACROSS_1') * k('CAUSTIC_HEIGHT_1');
    honest(
      'CAUSTIC_COVER',
      k('CAUSTICS') *
        k('CAUSTIC_PARTS') *
        k('CAUSTIC_STEP') *
        2 *
        (k('CAUSTIC_HALF') + pad) *
        Math.sqrt(1 + steepest * steepest),
    );
    let fishArea = 0;
    for (let i = 0; i < school; i++) {
      const long = scattered[k('SCHOOL_ROW') + i][2];
      fishArea +=
        (long + long * k('TAIL_TO') + 2 * pad) *
        2 *
        (long * k('TAIL_HALF') + pad);
    }
    const linesArea =
      W *
      (k('LINE_HALF') + k('UNDERLINE_DOWN') + k('UNDERLINE_HALF') + 2 * pad);
    const ringsArea =
      k('RINGS') *
      2 *
      (k('RING_WIDE') + k('RING_WIDER') + k('RING_HALF') + pad) *
      2 *
      (k('RING_HIGH') + k('RING_HIGHER') + k('RING_HALF') + pad);
    honest('UNDER_COVER', fishArea + linesArea + ringsArea);
    const square = reach => (2 * (reach + pad)) ** 2;
    let roundArea =
      lights * (square(k('HALO_SIZE')) + square(k('HEART_SIZE'))) +
      sparkles * square(k('SPARKLE_SIZE'));
    for (let i = 0; i < specks; i++) {
      roundArea += square(
        k('SPECK_SIZE') + scattered[i][0] * k('SPECK_LARGER'),
      );
    }
    for (let i = 0; i < bubbles; i++) {
      roundArea += square(
        k('BUBBLE_SIZE') +
          scattered[k('BUBBLE_ROW') + i][0] * k('BUBBLE_LARGER') +
          k('BUBBLE_EDGE_HALF'),
      );
    }
    // the foam at its thickest, the tide in: over a long while, the most
    // its patches cover at once
    let foamArea = 0;
    for (let tm = 0; tm < 2000; tm += 0.37) {
      let area = 0;
      for (let i = 0; i < foams; i++) {
        const x = k('FOAM_FROM') + i * k('FOAM_STEP');
        const thick =
          Math.sin(x * k('FOAM_ACROSS_0') + tm * k('FOAM_RATE_0')) +
          Math.sin(x * k('FOAM_ACROSS_1') + tm * k('FOAM_RATE_1')) *
            k('FOAM_WEAKER') +
          k('FOAM_TIDE');
        if (thick >= k('FOAM_LEAST')) {
          area += square(
            (k('FOAM_SIZE') + (thick - k('FOAM_LEAST')) * k('FOAM_LARGER')) *
              (k('FOAM_SMALL') +
                k('FOAM_FLUTTER') *
                  Math.sin(
                    x * k('FOAM_FLUTTER_ACROSS') + tm * k('FOAM_FLUTTER_RATE'),
                  )),
          );
        }
      }
      foamArea = Math.max(foamArea, area);
    }
    // a bite's crumbs, every resident biting at once, each as large as it
    // begins
    const crumbsArea =
      k('EATERS') *
      k('CRUMBS') *
      square(k('CRUMB_SIZE') + k('CRUMB_LEAST') + k('BUBBLE_EDGE_HALF'));
    honest('OVER_COVER', roundArea + foamArea + crumbsArea);

    // the sky, the weed in the corners and what shows after dark are
    // drawn by the shader too, as the painter draws them: in its order,
    // by its numbers
    from = 0;
    for (const part of [
      "if (shows('sky')) {",
      'const sunK = sun.across;',
      'if (bow > 0.01) {',
      '// clouds that drift, grey when it rains',
      'if (rain > 0.01) {',
      'c.fillRect(0, 0, W, sy + 6);',
      'for (let i = 0; i < 70; i++) {',
      '// far off: a little boat on the horizon, gulls overhead by day',
      "c.lineCap = 'round';",
      'c.drawImage(scene.under, 0, 0, W, H);',
      "still('fore', scene.fore);",
      "if (shows('weeds')) {",
      "if (shows('light')) {",
      'if (night > 0.01) {',
      'for (let i = 0; i < 40; i++) {',
      'const mx = W * ',
      "c.globalCompositeOperation = 'lighter';",
      'for (let i = 0; i < 7; i++) {',
      '// the specks in the water glow after dark',
    ]) {
      const at = painter.indexOf(part, from);
      assert.ok(at > from, 'the painter draws in this order: ' + part);
      from = at + 1;
    }
    const share = value => Number(value.toFixed(6));
    const hexOf = name =>
      '#' +
      ['_R', '_G', '_B']
        .map(lane =>
          k(name + lane)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    const bowRows = rowsOf('BOW');
    for (const part of [
      // the sun
      `const sunX = W * (${k('SUN_FROM')} + ${k('SUN_ACROSS')} * sunK);`,
      `const sunY = H * (${k('SUN_DOWN')} - Math.sin(sunK * Math.PI) * ${k('SUN_CLIMB')});`,
      'const sunUp = sun.up;',
      'if (sunUp > 0.01) {',
      'const low = 1 - Math.sin(sunK * Math.PI);',
      `const sr = (${per(k('SUN_SIZE'))} + low * ${per(k('SUN_LARGER'))}) * u;`,
      `const warm = Math.round(${k('SUN_G')} - low * ${k('SUN_G_LESS')});`,
      `sr * ${k('SUN_GLOW_FROM')},`,
      `sr * ${k('SUN_GLOW_TO')},`,
      '`rgba(255,${warm},${Math.round(' +
        `${k('SUN_GLOW_B')} - low * ${k('SUN_GLOW_B_LESS')}` +
        ')},${' +
        `${k('SUN_GLOW_ALPHA')} * sunUp` +
        '})`,',
      `g.addColorStop(1, 'rgba(255,${k('SUN_GLOW_END_G')},${k('SUN_GLOW_END_B')},0)');`,
      'c.fillStyle = `rgba(255,${warm},${Math.round(' +
        `${k('SUN_B')} - low * ${k('SUN_B_LESS')}` +
        ')},${sunUp})`;',
      'c.arc(sunX, sunY, sr, 0, 7);',
      // the rainbow
      ...bowRows.map(row => `'${row.join()}',`),
      `c.lineWidth = ${per(2 * k('BOW_HALF'))} * u;`,
      'c.strokeStyle = `rgba(${col},${' + `${k('BOW_ALPHA')} * bow` + '})`;',
      `c.arc(W * ${k('BOW_X')}, sy + H * ${share(k('BOW_DOWN') / H)}, H * ${share(k('BOW_SIZE') / H)} - i * ${per(2 * k('BOW_HALF'))} * u, Math.PI, 0);`,
      // the clouds
      `for (let k = 0; k < ${k('CLOUDS')}; k++) {`,
      `const pace = ${k('CLOUD_PACE')} + k * ${k('CLOUD_FASTER')};`,
      `const way = (tm * pace + k * ${k('CLOUD_APART')}) % ${k('SKY_SPAN')};`,
      `const x = (way - ${k('SKY_LEAD')}) * W;`,
      `const y = H * (${k('CLOUD_DOWN')} + k * ${k('CLOUD_LOWER')});`,
      `const q = (${per(k('CLOUD_SIZE'))} + k * ${per(k('CLOUD_LARGER'))}) * u;`,
      `const shade = Math.round(255 - rain * ${k('CLOUD_DARKER')});`,
      'c.fillStyle = `rgba(${shade},${shade},${Math.min(255, shade + ' +
        k('CLOUD_BLUER') +
        ')},${' +
        k('CLOUD_ALPHA') +
        '})`;',
      'for (let j = -1; j <= 1; j++) {',
      `x + j * q * ${k('PUFF_APART')},`,
      `y + Math.abs(j) * q * ${k('PUFF_DOWN')},`,
      `q * ${k('PUFF_WIDE')},`,
      `q * ${k('PUFF_HIGH')},`,
      // the rain
      'c.fillStyle = `rgba(' +
        rgb('VEIL') +
        ',${' +
        `${k('VEIL_ALPHA')} * rain` +
        '})`;',
      'c.strokeStyle = `rgba(' +
        rgb('STREAK') +
        ',${' +
        `${k('STREAK_ALPHA')} * rain` +
        '})`;',
      `c.lineWidth = ${per(2 * k('STREAK_HALF'))} * u;`,
      `for (let i = 0; i < ${k('STREAKS')}; i++) {`,
      `const x = rnd(i * 1.9 + 4) * W * ${k('STREAK_SPAN')};`,
      `const y = ((rnd(i * 5.3) + tm * (${k('STREAK_RATE')} + rnd(i) * ${k('STREAK_FASTER')})) % 1) * (sy + ${k('STREAK_BELOW')});`,
      `c.moveTo(x - y * ${k('STREAK_DRIFT')}, y);`,
      `c.lineTo(x - y * ${k('STREAK_DRIFT')} - ${per(k('STREAK_LEFT'))} * u, y + ${per(k('STREAK_LONG'))} * u);`,
      // the boat
      `const sail = (tm * ${k('BOAT_PACE')} + ${k('BOAT_START')}) % ${k('BOAT_SPAN')};`,
      `const bx = (sail - ${k('BOAT_LEAD')}) * W;`,
      `const by = H * ${share(k('BOAT_DOWN') / H)} + Math.sin(tm * ${k('BOAT_BOB_RATE')}) * 1;`,
      `const q = ${per(k('BOAT_SIZE'))} * u;`,
      `c.fillStyle = '${hexOf('HULL')}';`,
      `c.moveTo(bx - q, by - q * ${k('HULL_HIGH')});`,
      `c.lineTo(bx + q, by - q * ${k('HULL_HIGH')});`,
      `c.lineTo(bx + q * ${k('HULL_BOW')}, by);`,
      `c.lineTo(bx - q * ${k('HULL_STERN')}, by);`,
      "c.fillStyle = '#fff';",
      `c.moveTo(bx, by - q * ${k('SAIL_FOOT')});`,
      `c.lineTo(bx, by - q * ${k('SAIL_TOP')});`,
      `c.lineTo(bx + q * ${k('SAIL_OUT')}, by - q * ${k('SAIL_CORNER_FOOT')});`,
      `c.fillStyle = '#ff${k('JIB_G').toString(16)}${k('JIB_B').toString(16)}';`,
      `c.moveTo(bx - q * ${k('JIB_MAST')}, by - q * ${k('SAIL_FOOT')});`,
      `c.lineTo(bx - q * ${k('JIB_MAST')}, by - q * ${k('JIB_TOP')});`,
      `c.lineTo(bx - q * ${k('JIB_OUT')}, by - q * ${k('SAIL_CORNER_FOOT')});`,
      // the gulls
      'c.strokeStyle = `rgba(' +
        rgb('GULL') +
        ',${' +
        `${k('GULL_ALPHA')} * (1 - night)` +
        '})`;',
      `c.lineWidth = ${per(2 * k('GULL_HALF'))} * u;`,
      `for (let k = 0; k < ${k('GULLS')}; k++) {`,
      `const pace = ${k('GULL_PACE')} + k * ${k('GULL_FASTER')};`,
      `const way = (tm * pace + k * ${k('GULL_APART')}) % ${k('SKY_SPAN')};`,
      `const soar = swing(tm, ${k('GULL_SOAR_RATE')}, k * ${k('GULL_TURN')}, ${k('GULL_SOAR')});`,
      `const gx = (way - ${k('SKY_LEAD')}) * W;`,
      `const gy = H * (${k('GULL_DOWN')} + k * ${k('GULL_LOWER')}) + soar.at;`,
      `const flap = Math.sin(tm * ${k('GULL_FLAP_RATE')} + k * ${k('GULL_TURN')}) * ${per(k('GULL_FLAP'))} * u;`,
      `const g = (${per(k('GULL_SIZE'))} + k) * u;`,
      'c.moveTo(gx - g, gy - flap);',
      `c.quadraticCurveTo(gx - g * ${k('GULL_BEND')}, gy - g * ${k('GULL_ARCH')}, gx, gy);`,
      `c.quadraticCurveTo(gx + g * ${k('GULL_BEND')}, gy - g * ${k('GULL_ARCH')}, gx + g, gy - flap);`,
      // the weed
      `c.fillStyle = 'rgba(${rgb('WEED')},${k('WEED_ALPHA')})';`,
      'for (const side of [0, 1]) {',
      `for (let k = 0; k < ${k('WEEDS')}; k++) {`,
      `const bx = side ? W - (${per(k('WEED_FIRST'))} + k * ${per(k('WEED_APART'))}) * u : (${per(k('WEED_FIRST'))} + k * ${per(k('WEED_APART'))}) * u;`,
      `const h = H * (${k('WEED_HIGH')} - k * ${k('WEED_LOWER')});`,
      `const tilt = swing(tm, ${k('WEED_RATE')}, k * ${k('WEED_TURN')} + side * ${k('WEED_SIDE_TURN')}, (${per(k('WEED_SWAY'))} * u) / h);`,
      `const sway = tilt.at * h + (side ? -1 : 1) * h * ${k('WEED_LEAN')};`,
      `const w = ${per(k('WEED_HALF'))} * u;`,
      `c.moveTo(bx - w, H + ${k('WEED_BELOW')});`,
      `c.quadraticCurveTo(bx - w + sway * ${k('WEED_LEFT_BEND')}, H - h * ${k('WEED_LEFT_UP')}, bx + sway, H - h);`,
      `c.quadraticCurveTo(bx + w + sway * ${k('WEED_RIGHT_BEND')}, H - h * ${k('WEED_RIGHT_UP')}, bx + w, H + ${k('WEED_BELOW')});`,
      // the stars
      'const x = rnd(i * 3.1 + 7) * W;',
      `const y = rnd(i * 5.7 + 1) * H * ${k('STAR_SKY')};`,
      `const tw = 0.5 + 0.5 * Math.sin(tm * ${k('STAR_RATE')} + i * ${k('STAR_APART')});`,
      `if (y < waveY(x, tm) - ${k('STAR_CLEAR')}) {`,
      `(${per(k('STAR_SIZE'))} + rnd(i) * ${per(k('STAR_LARGER'))}) * u,`,
      '`rgba(' +
        rgb('STAR') +
        ',${night * (' +
        `${k('STAR_FAINT')} + ${share(1 - k('STAR_FAINT'))} * tw` +
        ')})`,',
      // the moon
      `const mx = W * ${share(k('MOON_X') / W)};`,
      `const my = Math.min(H * ${share(k('MOON_Y') / H)}, sy - 26 * u);`,
      `const mr = ${per(k('MOON_SIZE'))} * u;`,
      'if (my > mr) {',
      `const g = c.createRadialGradient(mx, my, mr * ${k('MOON_GLOW_FROM')}, mx, my, mr * ${k('MOON_GLOW_TO')});`,
      'g.addColorStop(0, `rgba(' +
        rgb('MOON_GLOW') +
        ',${' +
        `${k('MOON_GLOW_ALPHA')} * night` +
        '})`);',
      `g.addColorStop(1, 'rgba(${rgb('MOON_GLOW')},0)');`,
      'A.blob(c, mx, my, mr, mr, `rgba(' + rgb('MOON') + ',${night})`);',
      `mx + mr * ${k('DARK_RIGHT')},`,
      `my - mr * ${k('DARK_UP')},`,
      `mr * ${k('DARK_SIZE')},`,
      '`rgba(' + rgb('DARK') + ',${night})`,',
      // its path on the water
      `for (let i = 0; i < ${k('PATH_BARS')}; i++) {`,
      `const w = (${per(k('PATH_WIDE'))} - i * ${per(k('PATH_NARROWER'))}) * u * (${k('PATH_LEAST')} + ${share(1 - k('PATH_LEAST'))} * Math.sin(tm * ${k('PATH_RATE')} + i * ${k('PATH_APART')}));`,
      `const y = sy + ${k('PATH_DOWN')} + i * ${per(k('PATH_STEP'))} * u;`,
      'c.fillStyle = `rgba(' +
        rgb('PATH') +
        ',${' +
        `${k('PATH_ALPHA')} * night` +
        '})`;',
      `c.fillRect(mx - w / 2 + Math.sin(tm * ${k('PATH_SWAY_RATE')} + i) * ${k('PATH_SWAY')}, y, w, ${per(2 * k('PATH_HALF'))} * u);`,
      // the specks' glow
      `const k = night * (0.5 + 0.5 * Math.sin(tm * ${k('GLIMMER_RATE')} + i));`,
      `A.blob(c, x, y, ${per(k('GLIMMER_SIZE'))} * u, ${per(k('GLIMMER_SIZE'))} * u, ` +
        '`rgba(' +
        rgb('GLIMMER') +
        ',${' +
        `${k('GLIMMER_ALPHA')} * k` +
        '})`);',
      `A.blob(c, x, y, ${per(k('SPARK_SIZE'))} * u, ${per(k('SPARK_SIZE'))} * u, ` +
        '`rgba(' +
        rgb('SPARK') +
        ',${' +
        `${k('SPARK_ALPHA')} * k` +
        '})`);',
    ]) {
      assert.ok(painter.includes(part), 'the painter draws so: ' + part);
    }
    // each gull is one unit larger than the last
    assert.strictEqual(per(k('GULL_LARGER')), 1);
    // the glow's specks drift where the specks do, by the same two numbers
    // (the painter says each twice), and lie as deep
    for (const part of [
      'const a = rnd(i * 2.3 + 5);',
      'const b = rnd(i * 4.1 + 2);',
      `((a + tm * ${k('SPECK_PACE')} * (${k('SPECK_PACE_LEAST')} + b)) % 1) * W`,
      `((b + Math.sin(tm * ${k('SPECK_BOB_RATE')} + a * ${k('SPECK_BOB_APART')}) * ${k('SPECK_BOB')} + 1) % 1) *`,
    ]) {
      assert.strictEqual(painter.split(part).length - 1, 2, part);
    }
    for (const part of [
      // the sun, its glow in parts, cut at the wave
      '1 - ramp(SUN_FADES, SUN_GONE, dayP) + ramp(SUN_BACK, 1, dayP);',
      'if (sunUp <= 0.01) {',
      'const sunK = sunAcross(dayP);',
      'const low = 1 - sin(sunK * PI);',
      'WIDTH * (SUN_FROM + SUN_ACROSS * sunK),',
      'HEIGHT * (SUN_DOWN - sin(sunK * PI) * SUN_CLIMB),',
      'const sr = SUN_SIZE + low * SUN_LARGER;',
      'const green = floor(SUN_G - low * SUN_G_LESS + 0.5);',
      'const rim = (sr * SUN_GLOW_TO) / cos(PI / SUN_PARTS);',
      '(waveAt(sun.x + way.x * out, level) - sun.y) / max(way.y, 0.001),',
      'mix(firstEnd, secondEnd, firstUnder / (firstUnder - secondUnder)),',
      'const share = (isBetween ? rim : out) / (sr * SUN_GLOW_TO);',
      'const inner = SUN_GLOW_FROM / SUN_GLOW_TO;',
      'vec3(255, green, floor(SUN_GLOW_B - low * SUN_GLOW_B_LESS + 0.5)),',
      'vec3(255, SUN_GLOW_END_G, SUN_GLOW_END_B),',
      '(share - inner) / (1 - inner),',
      'alpha = SUN_GLOW_ALPHA * sunUp;',
      'reach = 1 / ((1 - inner) * k);',
      'own = vec2(share * reach, 0);',
      'color = vec3(255, green, floor(SUN_B - low * SUN_B_LESS + 0.5));',
      'alpha = sunUp;',
      // the rainbow
      'const bow = passing.w;',
      'if (bow <= 0.01) {',
      '(PI - 2 * BOW_START)) /',
      'const r = BOW_SIZE - band * 2 * BOW_HALF + own.x;',
      'WIDTH * BOW_X - cos(turn) * r,',
      'top + BOW_DOWN - sin(turn) * r,',
      'color = vec3(BOW.at(band));',
      'alpha = BOW_ALPHA * bow;',
      // the clouds
      'tm * (CLOUD_PACE + cloud * CLOUD_FASTER) + cloud * CLOUD_APART,',
      'const q = CLOUD_SIZE + cloud * CLOUD_LARGER;',
      'const off = vec2(corner * (vec2(q * PUFF_WIDE, q * PUFF_HIGH) + PAD));',
      '(way - SKY_LEAD) * WIDTH + puff * q * PUFF_APART + off.x,',
      'HEIGHT * (CLOUD_DOWN + cloud * CLOUD_LOWER) +',
      'abs(puff) * q * PUFF_DOWN +',
      'const shade = floor(255 - rain * CLOUD_DARKER + 0.5);',
      'color = vec3(shade, shade, min(255, shade + CLOUD_BLUER));',
      'alpha = CLOUD_ALPHA;',
      // the rain: its veil in the pool's pass, and under it by mixing
      'VEIL_ALPHA * rain,',
      'vec3(VEIL_R, VEIL_G, VEIL_B) / 255,',
      'edges.z * (s.y < WALL_TOP - WALL_EDGE_HALF ? 1 : shown),',
      'let veiled = VEIL_ALPHA * rain;',
      'const mixed = vec3(mix(color, vec3(VEIL_R, VEIL_G, VEIL_B), veiled));',
      'if (rain <= 0.01) {',
      'scatterOf(streak * 3 + 1) +',
      'tm * (STREAK_RATE + scatterOf(streak * 3 + 2) * STREAK_FASTER),',
      '(top + STREAK_BELOW);',
      '((streak + 0.5 + (scatterOf(streak * 3) - 0.5) * STREAK_MOVED) *',
      '(WIDTH * STREAK_SPAN)) /',
      'vec2(column - fall * STREAK_DRIFT, fall) +',
      '(isLater ? vec2(-STREAK_LEFT, STREAK_LONG) : vec2(0)) +',
      'normalize(vec2(STREAK_LONG, STREAK_LEFT)) * own.x,',
      'color = vec3(STREAK_R, STREAK_G, STREAK_B);',
      'alpha = STREAK_ALPHA * rain;',
      // the boat
      'const sail = mod(tm * BOAT_PACE + BOAT_START, BOAT_SPAN);',
      '(sail - BOAT_LEAD) * WIDTH,',
      'BOAT_DOWN + sin(tm * BOAT_BOB_RATE),',
      'const q = BOAT_SIZE;',
      'const half = (q * HULL_HIGH) / 2;',
      'const end = isLeft ? HULL_STERN : HULL_BOW;',
      'color = vec3(HULL_R, HULL_G, HULL_B);',
      'const mast = boat.x - (isJib ? q * JIB_MAST : 0);',
      'const peak = vec2(mast, boat.y - q * (isJib ? JIB_TOP : SAIL_TOP));',
      'boat.x + way * q * (isJib ? JIB_OUT : SAIL_OUT),',
      'boat.y - q * SAIL_CORNER_FOOT,',
      '? mix(boat.y - q * SAIL_FOOT, out.y, (x - mast) / (out.x - mast))',
      'color = isJib ? vec3(255, JIB_G, JIB_B) : vec3(255);',
      // the gulls
      'tm * (GULL_PACE + gull * GULL_FASTER) + gull * GULL_APART,',
      'const g = GULL_SIZE + gull * GULL_LARGER;',
      '-sin(tm * GULL_FLAP_RATE + gull * GULL_TURN) * GULL_FLAP,',
      'const bend = vec2((isRight ? g : -g) * GULL_BEND, -g * GULL_ARCH);',
      'HEIGHT * (GULL_DOWN + gull * GULL_LOWER) +',
      'sin(tm * GULL_SOAR_RATE + gull * GULL_TURN) * GULL_SOAR,',
      'curveAt(tip, bend, vec2(0), t) +',
      'color = vec3(GULL_R, GULL_G, GULL_B);',
      'alpha = GULL_ALPHA * (1 - now.z);',
      // a curve, as a canvas draws it
      'vec2(from * ((1 - t) * (1 - t)) + bend * (2 * t * (1 - t)) + to * (t * t));',
      // hidden by the wave and the walls, and lit
      'isCut ? waveAt(point.x, level) - point.y : WIDTH,',
      'isWalled ? shownAt(point) : WIDTH,',
      'a: litOf(vec4(vec3(mixed * (alpha / 255)), alpha), plainLight(point)),',
      'spot.uv.y * size.y > (HEIGHT - WALL_TOP + WALL_EDGE_HALF) * k',
      'spot.a * (clamp((spot.b.z - length(vec2(spot.b.xy))) * k, 0, 1) * shown),',
      // the weed
      '(isRight ? WIDTH : 0) + inward * (WEED_FIRST + one * WEED_APART);',
      'const high = HEIGHT * (WEED_HIGH - one * WEED_LOWER);',
      'sin(tm * WEED_RATE + one * WEED_TURN + (isRight ? WEED_SIDE_TURN : 0)) *',
      'inward * high * WEED_LEAN;',
      'const tip = vec2(foot + sway, HEIGHT - high);',
      'vec2(foot - WEED_HALF, HEIGHT + WEED_BELOW),',
      'foot - WEED_HALF + sway * WEED_LEFT_BEND,',
      'HEIGHT - high * WEED_LEFT_UP,',
      'vec2(foot + WEED_HALF, HEIGHT + WEED_BELOW),',
      'foot + WEED_HALF + sway * WEED_RIGHT_BEND,',
      'HEIGHT - high * WEED_RIGHT_UP,',
      'a: litOf(paintOf(WEED_R, WEED_G, WEED_B, WEED_ALPHA), plainLight(point)),',
      'clamp(spot.b.x * k + 0.5, 0, 1) + clamp(spot.b.y * k + 0.5, 0, 1) - 1,',
      // the stars
      'const star = STARS.at(index);',
      'middle = vec2(star.x * WIDTH, star.y * (HEIGHT * STAR_SKY));',
      'if (middle.y >= waveAt(middle.x, level) - STAR_CLEAR) {',
      'reach = STAR_SIZE + star.z * STAR_LARGER;',
      '(1 - STAR_FAINT) *',
      '(0.5 + 0.5 * sin(tm * STAR_RATE + index * STAR_APART))),',
      // the moon
      'let middle = vec2(MOON_X, MOON_Y);',
      'half = vec2(MOON_SIZE * MOON_GLOW_TO);',
      'scale = 1 / (MOON_SIZE * (MOON_GLOW_TO - MOON_GLOW_FROM) * k);',
      'reach = MOON_SIZE * MOON_GLOW_TO * scale;',
      'MOON_GLOW_ALPHA * night,',
      'paint = paintOf(MOON_R, MOON_G, MOON_B, night);',
      'MOON_X + MOON_SIZE * DARK_RIGHT,',
      'MOON_Y - MOON_SIZE * DARK_UP,',
      'reach = MOON_SIZE * DARK_SIZE + 0.5 / k;',
      'paint = paintOf(DARK_R, DARK_G, DARK_B, night);',
      // its path
      '(PATH_WIDE - bar * PATH_NARROWER) *',
      '(1 - PATH_LEAST) * sin(tm * PATH_RATE + bar * PATH_APART));',
      'MOON_X + sin(tm * PATH_SWAY_RATE + bar) * PATH_SWAY,',
      'top + PATH_DOWN + bar * PATH_STEP + PATH_HALF,',
      'half = vec2(wide / 2, PATH_HALF + PAD);',
      'shine = vec3(paintOf(PATH_R, PATH_G, PATH_B, PATH_ALPHA * night).rgb);',
      // the specks' glow, where the specks drift
      'const glimmer = night * (0.5 + 0.5 * sin(tm * GLIMMER_RATE + one));',
      'middle = speckAt(one, tm, top);',
      'reach = isSpark ? SPARK_SIZE : GLIMMER_SIZE;',
      '? vec3(paintOf(SPARK_R, SPARK_G, SPARK_B, SPARK_ALPHA * glimmer).rgb)',
      'paintOf(GLIMMER_R, GLIMMER_G, GLIMMER_B, GLIMMER_ALPHA * glimmer)',
      // lights laid over the water as the night shows it, and none of
      // this lit by the pool's light
      'paint = shineOf(shine, vec3(behindAt(middle.y) * lit.w + lit.rgb));',
      'a: paint,',
      'if (head.y < 0.5 || night <= 0.01) {',
      'instances: 2 * WEEDS * WEED_PARTS,',
      'instances: STARS.length + 3 + PATH_BARS + 2 * SPECKS,',
    ]) {
      assert.ok(shader.includes(part), 'the shader draws so: ' + part);
    }
    assert.ok(
      shader
        .replace(/\s+/g, '')
        .includes(
          'instances:SUN_PARTS+1+BOW.length*BOW_PARTS+CLOUDS*3+STREAKS+3+GULLS*2*GULL_PARTS,',
        ),
    );
    // the stars are in their table as `rnd` places them, as closely as
    // the table's numbers are written
    const stars = rowsOf('STARS');
    assert.strictEqual(stars.length, 40);
    stars.forEach((row, i) => {
      assert.strictEqual(row.length, 3, 'star ' + i);
      assert.ok(near(row[0], rnd(i * 3.1 + 7), coarse), 'star ' + i);
      assert.ok(near(row[1], rnd(i * 5.7 + 1), 5.1e-3), 'star ' + i);
      assert.ok(near(row[2], rnd(i), 5.1e-2), 'star ' + i);
    });
    assert.strictEqual(bowRows.length, 6);

    // each thing on the sky says in the shader what the painter's order
    // makes of it. What the painter draws after the rain's veil is not
    // mixed with the veil's colour, what it draws before is; and only
    // what the bounds below keep clear of the wave is never asked about
    // the wave, only what they keep between the walls, never about them
    const skyFrom = shader.indexOf('const sky = shapes(');
    const veilAt = painter.indexOf('c.fillRect(0, 0, W, sy + 6);');
    const skyParts = [
      // where its part of the pass starts, where the painter draws it,
      // and whether it is asked about the wave and about the walls
      ['if (bands < -1.5) {', 'c.fillRect(sunX - sr * 5', false, true],
      [
        'own = vec2(corner * (sr + PAD));',
        'c.arc(sunX, sunY, sr, 0, 7);',
        true,
        false,
      ],
      ['} else if (puffs < -0.5) {', 'if (bow > 0.01) {', true, false],
      ['} else if (streak < -0.5) {', '// clouds that drift', false, true],
      [
        '} else if (boatPart < -0.5) {',
        'for (let i = 0; i < 70; i++) {',
        true,
        true,
      ],
      ['} else if (wings < -0.5) {', '// far off: a little boat', false, true],
      ["// a part of a gull's wing", "c.lineCap = 'round';", false, true],
      ['const mixed = vec3(', '', false, false],
    ];
    assert.ok(skyFrom > 0 && veilAt > 0);
    let partFrom = skyFrom;
    skyParts.forEach(([start, drawn, isCut, isWalled], i) => {
      const at = shader.indexOf(start, partFrom);
      assert.ok(at > partFrom, 'the sky pass has its parts so: ' + start);
      partFrom = at;
      if (i === skyParts.length - 1) {
        return;
      }
      const part = shader.slice(at, shader.indexOf(skyParts[i + 1][0], at));
      const drawnAt = painter.indexOf(drawn);
      assert.ok(drawnAt > 0, drawn);
      assert.strictEqual(
        part.includes('veiled = 0;'),
        drawnAt > veilAt,
        'under the veil or over it: ' + start,
      );
      assert.strictEqual(!part.includes('isCut = false;'), isCut, start);
      assert.strictEqual(!part.includes('isWalled = false;'), isWalled, start);
    });
    for (const part of [
      'let isCut = true;',
      'let isWalled = true;',
      // a wall's edge runs on over the walls' top, for a shape that
      // reaches over it (a cloud's puff)
      'const row = min((s.y - WALL_TOP) / WALL_STEP, WALLS.length - 1);',
      'const upper = clamp(floor(row), 0, WALLS.length - 2);',
      // a puff is an oval: counted round by its height
      'own = vec2((off.x * PUFF_HIGH) / PUFF_WIDE, off.y);',
      // a streak's width lies across its fall
      'normalize(vec2(STREAK_LONG, STREAK_LEFT)) * own.x,',
      // a wing's width lies across the way its curve goes, which is from
      // its tip toward where it bends, then on to the gull's middle; it
      // starts before its tip and ends cut straight down
      'const going = normalize(vec2((bend - tip) * (1 - t) - bend * t));',
      'const across = vec2(-going.y, going.x);',
      '(t > 1 - 0.5 / GULL_PARTS',
      '? vec2(0, own.x / across.y)',
      ': across * own.x) -',
      'going * (t < 0.5 / GULL_PARTS ? GULL_HALF * GULL_CAP : 0),',
    ]) {
      assert.ok(shader.includes(part), 'the shader draws so: ' + part);
    }
    assert.ok(near(k('GULL_CAP'), Math.PI / 4, 1e-3));
    // the highest cloud's puffs do reach over the walls' top
    assert.ok(
      H * k('CLOUD_DOWN') - k('CLOUD_SIZE') * k('PUFF_HIGH') < k('WALL_TOP'),
    );

    // where the tide stands highest the wave still lies under the band's
    // top, and whatever is drawn on the sky and never asked whether the
    // wave hides it stays over that: the clouds, the boat, the gulls
    const swellHigh = k('WAVE_HEIGHT_0') + k('WAVE_HEIGHT_1');
    const highest = H * (k('SURFACE_LOW') - k('SURFACE_TIDE')) - swellHigh;
    assert.ok(k('BAND_TOP') <= highest);
    const lastCloud = k('CLOUDS') - 1;
    assert.ok(
      H * (k('CLOUD_DOWN') + lastCloud * k('CLOUD_LOWER')) +
        (k('CLOUD_SIZE') + lastCloud * k('CLOUD_LARGER')) *
          (k('PUFF_DOWN') + k('PUFF_HIGH')) +
        pad <
        k('BAND_TOP'),
    );
    assert.ok(k('BOAT_DOWN') + 1 + pad < k('BAND_TOP'));
    assert.ok(
      H * (k('GULL_DOWN') + (k('GULLS') - 1) * k('GULL_LOWER')) +
        k('GULL_SOAR') +
        k('GULL_FLAP') +
        k('GULL_HALF') +
        pad <
        k('BAND_TOP'),
    );
    // and the sun stands over it, so its glow can be cut along its sides
    assert.ok(H * k('SUN_DOWN') < highest);
    // what is never asked whether a wall hides it stays between the
    // walls: the sun, the rainbow
    const sunMost = k('SUN_SIZE') + k('SUN_LARGER') + pad;
    assert.ok(W * k('SUN_FROM') - sunMost > k('WALL_WIDEST'));
    assert.ok(
      W * (k('SUN_FROM') + k('SUN_ACROSS')) + sunMost < W - k('WALL_WIDEST'),
    );
    const bowMost = k('BOW_SIZE') + k('BOW_HALF') + pad;
    assert.ok(W * k('BOW_X') - bowMost > k('WALL_WIDEST'));
    assert.ok(W * k('BOW_X') + bowMost < W - k('WALL_WIDEST'));
    // the rainbow's ends, which are not drawn, lie under the lowest the
    // wave goes; and its parts are short enough to pass for round
    assert.ok(
      (k('BOW_SIZE') + k('BOW_HALF')) * Math.sin(k('BOW_START')) <=
        k('BOW_DOWN') - swellHigh,
    );
    const bowTurn = (Math.PI - 2 * k('BOW_START')) / k('BOW_PARTS');
    assert.ok(k('BOW_SIZE') * (1 - Math.cos(bowTurn / 2)) < 0.5);
    // the rain's veil reaches below the wave wherever that is, so the
    // shader lays it down to the wave
    assert.ok(6 > swellHigh);
    // no two streaks fall within 4 units of one another: side by side
    // they would flicker faster than anything may
    const slant = Math.cos(Math.atan(k('STREAK_DRIFT')));
    const between = (W * k('STREAK_SPAN')) / k('STREAKS');
    assert.ok(between * (1 - k('STREAK_MOVED')) * slant >= 4);
    // nor does a streak fall through one place more than three times a
    // second
    assert.ok(k('STREAK_RATE') + k('STREAK_FASTER') < 3);
    // the moon stands where the painter has it at every tide
    assert.ok(k('MOON_Y') <= highest + swellHigh - 26 * unit);
    assert.ok(k('MOON_Y') > k('MOON_SIZE'));

    // and these passes too say honestly how much they can cover. The sky:
    // through a day of either pool at every height of its water, and in
    // its shower and under its rainbow, the most at once of the sun's glow
    // (its parts, as far as the picture's top and the lowest the wave
    // goes), the sun, the rainbow, the clouds, the streaks, the boat and
    // the gulls
    const rampOf = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
    const cutAt = (shape, y, isBelow) => {
      // what of a shape lies below a height, or above it
      const kept = [];
      const isIn = point => (isBelow ? point[1] >= y : point[1] <= y);
      shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length];
        if (isIn(a)) {
          kept.push(a);
        }
        if (isIn(a) !== isIn(b)) {
          kept.push([a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]);
        }
      });
      return kept;
    };
    const areaOf = shape =>
      Math.abs(
        shape.reduce((sum, a, i) => {
          const b = shape[(i + 1) % shape.length];
          return sum + a[0] * b[1] - b[0] * a[1];
        }, 0),
      ) / 2;
    let cloudsArea = 0;
    for (let i = 0; i < k('CLOUDS'); i++) {
      const q = k('CLOUD_SIZE') + i * k('CLOUD_LARGER');
      cloudsArea +=
        3 * 4 * (q * k('PUFF_WIDE') + pad) * (q * k('PUFF_HIGH') + pad);
    }
    let bowArea = 0;
    bowRows.forEach((row, i) => {
      bowArea +=
        (Math.PI - 2 * k('BOW_START')) *
        (k('BOW_SIZE') - i * 2 * k('BOW_HALF')) *
        2 *
        (k('BOW_HALF') + pad);
    });
    const streaksArea =
      k('STREAKS') *
      Math.hypot(k('STREAK_LEFT'), k('STREAK_LONG')) *
      2 *
      (k('STREAK_HALF') + pad);
    const boat = k('BOAT_SIZE');
    const boatArea =
      (2 * boat + 2 * pad) * (boat * k('HULL_HIGH') + 2 * pad) +
      (boat * k('SAIL_OUT') + 2 * pad) * (boat * k('SAIL_TOP') + pad) +
      (boat * k('JIB_OUT') + 2 * pad) * (boat * k('JIB_TOP') + pad);
    let gullsArea = 0;
    for (let i = 0; i < k('GULLS'); i++) {
      const g = k('GULL_SIZE') + i * k('GULL_LARGER');
      // a wing is no longer than from its tip to where it bends toward,
      // and on to the gull's middle, and its start before the tip
      gullsArea +=
        2 *
        (Math.hypot(
          g * (1 - k('GULL_BEND')),
          g * k('GULL_ARCH') + k('GULL_FLAP'),
        ) +
          Math.hypot(g * k('GULL_BEND'), g * k('GULL_ARCH')) +
          k('GULL_HALF') * k('GULL_CAP')) *
        2 *
        (k('GULL_HALF') + pad);
    }
    let skyArea = 0;
    // the tide at low water and at each step through its shower and its
    // rainbow, which is where the most is drawn; the day, every two minutes
    const tides = [0];
    for (let phi = clock.RAIN[0]; phi <= clock.BOW[3]; phi += 0.0005) {
      tides.push(phi);
    }
    for (const isReef of [false, true]) {
      for (const phi of tides) {
        for (let seconds = 0; seconds < STAGE.DAY; seconds += 120) {
          const dayP = seconds / STAGE.DAY;
          const daylight = 1 - clock.lightAt(seconds).night;
          const level = STAGE.tideLevelAt(phi * STAGE.TIDE_S, isReef);
          const top = H * (k('SURFACE_LOW') - k('SURFACE_TIDE') * level);
          let area = cloudsArea + boatArea + gullsArea;
          const sunUp =
            1 -
            rampOf(k('SUN_FADES'), k('SUN_GONE'), dayP) +
            rampOf(k('SUN_BACK'), 1, dayP);
          if (sunUp > 0.01) {
            const sunK =
              Math.min(1, dayP / k('SUN_UNTIL')) -
              rampOf(k('NIGHT_UNTIL'), k('SUN_BACK'), dayP);
            const low = 1 - Math.sin(sunK * Math.PI);
            const sr = k('SUN_SIZE') + low * k('SUN_LARGER');
            const sun = [
              W * (k('SUN_FROM') + k('SUN_ACROSS') * sunK),
              H * (k('SUN_DOWN') - Math.sin(sunK * Math.PI) * k('SUN_CLIMB')),
            ];
            const parts = k('SUN_PARTS');
            const rim = (sr * k('SUN_GLOW_TO')) / Math.cos(Math.PI / parts);
            const glow = Array.from({length: parts}, (_, i) => [
              sun[0] + Math.cos((i * 2 * Math.PI) / parts) * rim,
              sun[1] + Math.sin((i * 2 * Math.PI) / parts) * rim,
            ]);
            area +=
              areaOf(cutAt(cutAt(glow, 0, true), top + swellHigh, false)) +
              (2 * (sr + pad)) ** 2;
          }
          const bow = clock.bowAt(phi) * daylight;
          const rain = clock.rainAt(phi) * daylight;
          area += (bow > 0.01 ? bowArea : 0) + (rain > 0.01 ? streaksArea : 0);
          skyArea = Math.max(skyArea, area);
        }
      }
    }
    honest('SKY_COVER', skyArea);
    // the weed: over a long while, the most its strips cover at once of
    // what is over the picture's foot
    const curveAt = (a, b, c, t) =>
      a.map((v, i) => v * (1 - t) ** 2 + b[i] * 2 * t * (1 - t) + c[i] * t * t);
    let weedArea = 0;
    for (let tm = 0; tm < 60; tm += 0.05) {
      let area = 0;
      for (const side of [0, 1]) {
        for (let i = 0; i < k('WEEDS'); i++) {
          const inward = side ? -1 : 1;
          const foot =
            (side ? W : 0) + inward * (k('WEED_FIRST') + i * k('WEED_APART'));
          const high = H * (k('WEED_HIGH') - i * k('WEED_LOWER'));
          const sway =
            Math.sin(
              tm * k('WEED_RATE') +
                i * k('WEED_TURN') +
                side * k('WEED_SIDE_TURN'),
            ) *
              k('WEED_SWAY') +
            inward * high * k('WEED_LEAN');
          const tip = [foot + sway, H - high];
          const half = k('WEED_HALF');
          const rung = t => {
            const left = curveAt(
              [foot - half, H + k('WEED_BELOW')],
              [
                foot - half + sway * k('WEED_LEFT_BEND'),
                H - high * k('WEED_LEFT_UP'),
              ],
              tip,
              t,
            );
            const right = curveAt(
              [foot + half, H + k('WEED_BELOW')],
              [
                foot + half + sway * k('WEED_RIGHT_BEND'),
                H - high * k('WEED_RIGHT_UP'),
              ],
              tip,
              t,
            );
            const across = [right[0] - left[0] + 0.001, right[1] - left[1]];
            const wide = Math.hypot(...across);
            return [
              left.map((v, lane) => v - (across[lane] * pad) / wide),
              right.map((v, lane) => v + (across[lane] * pad) / wide),
            ];
          };
          const parts = k('WEED_PARTS');
          for (let part = 0; part < parts; part++) {
            const lower = rung(part / parts);
            const upper = rung((part + 1) / parts);
            const strip = cutAt([...lower, upper[1], upper[0]], H, false);
            area += strip.length > 2 ? areaOf(strip) : 0;
          }
        }
      }
      weedArea = Math.max(weedArea, area);
    }
    honest('WEED_COVER', weedArea);
    // after dark: every star, the moon's glow, the moon and its dark,
    // the path's bars at their widest, and each speck's glimmer and spark
    let darkArea =
      (2 * k('MOON_SIZE') * k('MOON_GLOW_TO')) ** 2 +
      square(k('MOON_SIZE')) +
      square(k('MOON_SIZE') * k('DARK_SIZE')) +
      specks * (square(k('GLIMMER_SIZE')) + square(k('SPARK_SIZE')));
    for (const star of stars) {
      darkArea += square(k('STAR_SIZE') + star[2] * k('STAR_LARGER'));
    }
    for (let i = 0; i < k('PATH_BARS'); i++) {
      darkArea +=
        (k('PATH_WIDE') - i * k('PATH_NARROWER')) * 2 * (k('PATH_HALF') + pad);
    }
    honest('DARK_COVER', darkArea);
  }

  // the pool's moment is said in the dots, and an egg stays in the pool,
  // where its cracks are painted over it
  {
    const session = fresh();
    Object.assign(session.state.counts, {algae: 9, crab: 4});
    const evening = clock.momentAt({hour: 20.4, phi: 0.6});
    Object.assign(session.state, evening);
    session.state.res = {
      list: [{uid: 1, form: R.FORMS.find(f => f.stage === 0).id, growth: 0}],
    };
    const staged = poolPicture(session, {...staging, time: 50});
    const read = STAGE.readStage(dotsOf(staged));
    assert.ok(Math.abs(read.day - 14.4 * 3600) < 0.01, String(read.day));
    assert.ok(Math.abs(read.sea - 0.6 * STAGE.TIDE_S) < 0.01, String(read.sea));
    // the egg is not one of the creatures the stage carries: the same pool
    // without it carries as many, in as many kinds
    const without = fresh();
    Object.assign(without.state.counts, {algae: 9, crab: 4});
    Object.assign(without.state, evening);
    const bare = STAGE.readStage(
      dotsOf(poolPicture(without, {...staging, time: 50})),
    );
    assert.strictEqual(read.creatures.length, bare.creatures.length, 'egg');
    assert.strictEqual(read.den.cells.length, bare.den.cells.length);
  }

  // the stage's picture does not depend on the clock: the same pool at low
  // tide and high, by day and by night, in rain, in bloom or not, is the
  // same picture but for the dots that say its day and its tide; and at
  // another moment, the same but for its dots, which say where each
  // creature is
  {
    const CLOCK_DOTS = [6, 7, 9];
    const dotPath = index => {
      const {x, y} = STAGE.dotAt(index);
      const side = STAGE.DOT;
      return `<path d="M${x - side / 2} ${y - side / 2}h${side}v${side}h-${side}z"`;
    };
    // a picture with one dot, or every dot, painted over
    const without = (svg, isEvery) => {
      const dot = new RegExp(
        '<path d="M([0-9.]+) ([0-9.]+)' +
          `h${STAGE.DOT}v${STAGE.DOT}h-${STAGE.DOT}z"` +
          '(?: fill="#[0-9a-f]+")?/>',
        'g',
      );
      const clocks = CLOCK_DOTS.map(dotPath);
      let gone = 0;
      // dots of one colour that stand together share a group, so a clock's
      // dot may or may not be in one with its neighbours: each is given its
      // own colour back first
      const side = STAGE.DOT;
      const apart = svg.replace(
        new RegExp(
          '<g fill="(#[0-9a-f]+)">((?:<path d="M[0-9.]+ [0-9.]+' +
            `h${side}v${side}h-${side}z"/>)+)</g>`,
          'g',
        ),
        (group, fill, dots) => dots.replaceAll('"/>', `" fill="${fill}"/>`),
      );
      const rest = apart.replace(dot, found => {
        if (isEvery || clocks.some(path => found.startsWith(path))) {
          gone++;
          return '';
        }
        return found;
      });
      assert.ok(gone >= CLOCK_DOTS.length, 'the dots are found');
      return rest;
    };
    for (const hab of ['tide', 'reef']) {
      const pool = (when, bloom) => {
        const state = sim.newState(0);
        state.hab = hab;
        state.level = 12;
        sim.speciesOf(state).forEach((species, i) => {
          state.counts[species.id] = 1 + (i % 4);
        });
        state.pearls = 2;
        const grown = R.FORMS.filter(f => f.stage > 0 && f.stage < 4);
        const ready = (uid, form) => {
          const resident = {uid, form: form.id, growth: 0, diet: 'algae'};
          resident.growth = R.need(resident);
          return resident;
        };
        state.res = {
          list: [
            ready(
              1,
              grown.find(form => form.swim),
            ),
            ready(
              2,
              grown.find(form => !form.swim),
            ),
            {uid: 3, form: R.FORMS.find(f => f.stage === 0).id, growth: 0},
          ],
        };
        Object.assign(state, clock.momentAt(when));
        state.bloom = bloom;
        return new Session(state, () => 0.5);
      };
      const morning = {hour: 9, phi: 0.05};
      const night = {hour: 23, phi: 0.5};
      const first = poolPicture(pool(morning, 0), {...staging, time: 700});
      assert.ok(STAGE.readStage(dotsOf(first)) !== null, hab);
      // its still water is cut straight at the foot of the band the GPU
      // draws the wave in, once
      {
        const {width: W, height: H} = STAGE.PICTURE;
        const foot = STAGE.BAND.foot[hab];
        assert.ok(
          first.includes(`d="M0 ${H}V${foot}h${W}v${H - foot}z"`),
          hab + ': the still water is cut at the foot of the band',
        );
        assert.strictEqual(
          first.match(/d="M0 \d+V[\d.]+h\d+v[\d.]+z"/g).length,
          1,
          hab,
        );
      }
      // low tide by day; high tide; rain; the rainbow; dusk; night, in bloom
      for (const [when, bloom] of [
        [{hour: 12, phi: 0}, 0],
        [{hour: 12, phi: 0.5}, 0],
        [{hour: 12, phi: 0.216}, 1],
        [{hour: 12, phi: 0.243}, 0],
        [{hour: 18, phi: 0.9}, 1],
        [night, 1],
        [{hour: 5.5, phi: 0.3}, 0],
      ]) {
        const other = poolPicture(pool(when, bloom), {...staging, time: 700});
        assert.strictEqual(
          without(other, false),
          without(first, false),
          `${hab} at ${when.hour} and ${when.phi}`,
        );
        assert.notStrictEqual(other, first, 'its moment is said');
      }
      // (a snail's trail stays in the picture, where the snail was when it
      // was painted, and the moment moves it; so it does an egg nearly out,
      // which rocks, an egg's cracks, and the glow of an egg or of a
      // sleeper that is ready, which pulses: this pool's egg is cold and
      // its ready ones are about)
      const snailless = (when, bloom, time) => {
        const session = pool(when, bloom);
        session.state.counts.snail = 0;
        return poolPicture(session, {...staging, time});
      };
      const early = snailless(morning, 0, 700);
      const later = snailless(night, 1, 1900.25);
      assert.notStrictEqual(without(later, false), without(early, false));
      assert.strictEqual(without(later, true), without(early, true), hab);
      // all that moves by the clock is left out of it, and so the painter
      // told to leave all of that out paints the same whatever the clock
      const bare = when => {
        const session = pool(when, when === night ? 1 : 0);
        return poolPicture(session, {
          ...staging,
          isStaging: false,
          time: 700,
          tideLevel: 0,
          without: SCENERY,
        });
      };
      assert.strictEqual(
        bare(night),
        bare(morning),
        hab + ' without its scenery',
      );
      const lit = poolPicture(pool(night, 1), {
        ...staging,
        isStaging: false,
        time: 700,
      });
      assert.ok(lit.length > bare(night).length, 'and with it, more');
      // the bubble of what a kind wants and the glow of each resident that
      // is ready and about are creatures of their own kinds: with a hungry
      // kind there is one more, and with its residents ready, two more
      const fed = pool(10, 0);
      const hungry = pool(10, 0);
      Object.assign(hungry.state.counts, {goby: 14, algae: 1, clown: 14});
      const eats = wantsOf(hungry.state, sim.rates(hungry.state));
      assert.ok(eats !== null, 'a kind is hungry');
      const said = wants =>
        STAGE.readStage(
          dotsOf(poolPicture(hungry, {...staging, time: 700, wants})),
        );
      const count = stage => stage.creatures.length;
      assert.strictEqual(count(said(undefined)), count(said(null)) + 1);
      assert.strictEqual(count(said(eats.id)), count(said(null)) + 1);
      assert.strictEqual(
        said(eats.id).den.cells.length,
        said(null).den.cells.length + 1,
      );
      const asleep = pool(10, 0);
      for (const resident of asleep.state.res.list) {
        resident.growth = 0;
      }
      const cells = session =>
        STAGE.readStage(dotsOf(poolPicture(session, {...staging, time: 700})));
      assert.strictEqual(count(cells(fed)), count(cells(asleep)) + 2, 'glows');
      // the bubble goes across with its host and nods by itself; neither
      // it nor a glow turns or is flipped
      const bubble = said(eats.id).creatures.find(
        c => Math.abs(c.bRate - 2.2) < 1e-5 && c.bRange > 1.9 && c.bRange < 2.1,
      );
      assert.ok(bubble !== undefined, 'the bubble nods');
      assert.strictEqual(bubble.flags, 0);
    }
  }

  // a picture that starts the stage lies under a cover: over the stage's
  // own picture, which is letter for letter what it is without one, lies
  // the pool as a plain picture shows it a moment on, in a plain group
  // that nothing in the picture hides (the game takes it off). The shader
  // tells it by the colour where the first dot is. (The painter takes any
  // lead, and is held to one here; the game's own is none, the picture
  // being painted for the moment its cover comes off: stage.test.ts)
  {
    const covering = {lead: 2, limit: 131072};
    const H = STAGE.PICTURE.height;
    const fullest = hab => {
      const state = sim.newState(0);
      state.hab = hab;
      state.level = 30;
      for (const species of sim.speciesOf(state)) {
        state.counts[species.id] = SHOWN[species.id];
      }
      return state;
    };
    // a pool some way on, with a resident about and ready, one asleep and
    // an egg
    const some = () => {
      const state = sim.newState(0);
      state.level = 12;
      sim.speciesOf(state).forEach((species, i) => {
        state.counts[species.id] = [14, 9, 7, 6, 5, 4, 4, 3, 2, 2][i] ?? 1;
      });
      const grown = R.FORMS.filter(form => form.stage > 0 && form.stage < 4);
      const swimmer = grown.find(form => form.swim);
      const ready = {uid: 1, form: swimmer.id, growth: 0, diet: 'algae'};
      ready.growth = R.need(ready);
      // (the egg is warm, and glows)
      const egg = {uid: 3, form: R.FORMS.find(f => f.stage === 0).id};
      egg.growth = 0.7 * R.need(egg);
      state.res = {
        list: [ready, {uid: 2, form: swimmer.id, growth: 0, diet: 'none'}, egg],
      };
      return state;
    };
    const opening = '<g id="pool-cover">';
    // what would make a picture move by itself, or be moved by a rule
    const moving = /<style|@keyframes|<set|<animate|class=|animation/;
    const at = STAGE.dotAt(0);
    const side = STAGE.DOT + 2 * STAGE.COVERED_MARGIN;
    const mark =
      `<path d="M${at.x - side / 2} ${at.y - side / 2}h${side}v${side}h-${side}z"` +
      ` fill="${STAGE.hex(STAGE.COVERED)}"/>`;
    // the cover's colour is far from the known one and from the four the
    // shader's own dot says a misreading in
    for (const other of [
      STAGE.KNOWN,
      [0.2, 0.45, 0.95].map(lane => lane * 255),
      [0.85, 0.2, 0.85].map(lane => lane * 255),
      [0.95, 0.6, 0.1].map(lane => lane * 255),
      [0.85, 0.1, 0.1].map(lane => lane * 255),
    ]) {
      const apart = other.reduce(
        (sum, lane, i) => sum + Math.abs(lane - STAGE.COVERED[i]),
        0,
      );
      assert.ok(apart > 150, "the cover's colour is like no other");
    }
    for (const lanes of [
      'vec4(0.2, 0.45, 0.95, 1)',
      'vec4(0.85, 0.2, 0.85, 1)',
      'vec4(0.95, 0.6, 0.1, 1)',
      'vec4(0.85, 0.1, 0.1, 1)',
    ]) {
      assert.ok(shader.includes(`return ${lanes};`), lanes);
    }
    // the shader: a covered picture is no misreading, shows as it is with
    // every pass of shapes hidden, and has no dot; `warm` is gone
    for (const part of [
      'const {bloom} = values({bloom: [0, 1]});',
      'const c = dotColor(0);',
      'abs(c.b * 255 - COVERED_B) <',
      'wrong = isCovered() > 0.5 ? COVERED : FIRST_WRONG;',
      'return vec4(creatures, wrong > 0.5 ? 0 : 1, wrong, wholeAt(5) / FINE);',
      'head.z < COVERED - 0.5 &&',
    ]) {
      assert.ok(shader.includes(part), 'the shader: ' + part);
    }
    assert.ok(constant('COVERED') > constant('CROPPED'));
    // it is the cover's colour the shader looks for, and a colour is taken
    // for it only within a little of it: far less than any other is apart,
    // so that a picture misread still says so
    assert.deepStrictEqual(
      ['R', 'G', 'B'].map(lane => constant('COVERED_' + lane)),
      STAGE.COVERED,
    );
    assert.ok(constant('COVERED_NEAR') >= 6);
    assert.ok(constant('COVERED_NEAR') <= 16);
    assert.ok(!/\bwarm\b/.test(code), 'no warm value');
    const poolPass = /const pool = picture\(p => \{[\s\S]*?\n\}\);/.exec(
      shader,
    )[0];
    assert.ok(
      /if \(head\.y < 0\.5\) \{\s*(?:\/\/.*\s*)*return scene\.sample\(p\.uv\);/.test(
        poolPass,
      ),
      'a picture not read shows as it is',
    );
    const hidden = shader.match(
      /const head = told\.at\(vec2\(MOST_CREATURES, 0\)\);\s*(?:const [^;]*;\s*)*if \(head\.y < 0\.5[^)]*\) \{\s*return \{hide: true\};/g,
    );
    assert.strictEqual(
      hidden.length,
      shader.match(/= shapes\(/g).length,
      'every pass of shapes hides while the dots do not read',
    );
    const usesOf = text =>
      text.match(/<use href="#(?!pool-)[^"]*"[^>]*\/>/g) ?? [];
    const tally = uses => {
      const counts = new Map();
      for (const use of uses) {
        counts.set(use, (counts.get(use) ?? 0) + 1);
      }
      return counts;
    };
    const pools = [
      ['some', some],
      ['tide', () => fullest('tide')],
      ['reef', () => fullest('reef')],
    ];
    // by day at low water, on the rising tide and in its shower, at high
    // water, at dusk, and by night, in bloom or not
    const hours = [
      [{hour: 10, phi: 0.05}, 0],
      [{hour: 10, phi: 0.3}, 0],
      [{hour: 12, phi: 0.216}, 0],
      [{hour: 12, phi: 0.5}, 0],
      [{hour: 18, phi: 0.7}, 0],
      [{hour: 23, phi: 0.1}, 0],
      [{hour: 23, phi: 0.5}, 1],
    ];
    for (const [name, make] of pools) {
      for (const [when, bloom] of hours) {
        const where = `${name} at ${when.hour} and ${when.phi}`;
        const state = make();
        const moment = clock.momentAt(when);
        Object.assign(state, moment);
        // the moment the cover shows
        const shown = {
          wall: moment.wall + covering.lead * 1000,
          zone: moment.zone,
        };
        state.bloom = bloom;
        const session = new Session(state, () => 0.5);
        const isReef = sim.habOf(state) === 'reef';
        const options = {...staging, time: 1234.5};
        const own = poolPicture(session, options);
        const covered = poolPicture(session, {...options, covered: covering});
        assert.ok(own.length <= staging.limit, where + ': its own fits');
        assert.ok(covered.length <= covering.limit, where + ': it fits');
        assert.ok(!/NaN|undefined|Infinity/.test(covered), where);
        // the stage's own part, letter for letter
        assert.ok(uncovered(covered) === own, where + ': the same under');
        assert.ok(uncovered(own) === own);
        assert.ok(!own.includes('pool-cover'));
        const tail = '</svg>'.length;
        assert.ok(
          covered.slice(0, own.length - tail) === own.slice(0, -tail),
          where + ': the cover comes last',
        );
        // nothing in it moves or hides by itself: the app was seen to
        // draw such a picture afresh all the time, and not to uncover it
        assert.ok(!moving.test(covered), where + ': nothing that moves');
        assert.ok(!moving.test(own));
        const cover = covered.slice(own.length - tail, -tail);
        assert.ok(cover.startsWith(opening + '<'), where + ': a plain group');
        assert.strictEqual(covered.split('pool-cover').length, 2, where);
        // where the shader reads the first dot, the cover's colour, over
        // all else
        assert.ok(cover.endsWith(mark + '</g>'), where + ': its mark');
        assert.ok(side > STAGE.DOT && side < 2 * STAGE.DOT + 1);
        // sand over the den: the pool as it lies under it, copied within
        // the den's box; the water up to the wave; the walls over all
        const stage = STAGE.readStage(dotsOf(own));
        const {left, right} = stage.den;
        const box = `M${left} ${STAGE.DEN_TOP}h${right - left}v${H - STAGE.DEN_TOP}h-${right - left}z`;
        const boxed = new RegExp(
          `<clipPath id="(c[0-9a-z]+)"><path d="${box}"/></clipPath>`,
        ).exec(cover);
        assert.ok(boxed !== null, where + ": the den's box");
        assert.ok(
          cover.includes(
            `<g clip-path="url(#${boxed[1]})"><use href="#pool-all"/></g>`,
          ),
          where + ': sand over the den',
        );
        for (const id of ['pool-all', 'pool-under', 'pool-front']) {
          assert.strictEqual(own.split(`<g id="${id}">`).length, 2, id);
          assert.strictEqual(cover.split(`<use href="#${id}"/>`).length, 2, id);
        }
        const foot = STAGE.BAND.foot[isReef ? 'reef' : 'tide'];
        const level = STAGE.tideLevelAt(clock.sea(shown.wall), isReef);
        assert.strictEqual(level, tideLevelOf({...state, ...shown}), where);
        const wave = surfaceYOf(H, level);
        const band = new RegExp(
          `<clipPath id="(c[0-9a-z]+)"><path d="M0 ${foot}[vV](-?[0-9.]+)[^"]*z"/></clipPath>`,
        ).exec(cover);
        assert.ok(band !== null, where + ': the band of water');
        const first = Number(band[2]);
        const top = /V/.test(band[0]) ? first : foot + first;
        assert.ok(Math.abs(top - wave) <= 6, where + ': up to the wave');
        assert.ok(
          cover.includes(
            `<g clip-path="url(#${band[1]})"><use href="#pool-under"/></g>`,
          ),
          where + ': the water up to the wave',
        );
        // the pool's light of that hour, always
        assert.ok(cover.includes('stop-color="#041e2e52"'), where + ': edges');
        const {night, rain} = skyOf(shown);
        assert.strictEqual(night > 0.01, when.hour >= 18, where);
        assert.strictEqual(rain > 0.01, when.phi === 0.216, where);
        assert.strictEqual(
          cover.includes(`fill="#08103e`),
          night > 0.01,
          where + ': the night',
        );
        // every creature the stage lifted, stamped where the plain
        // picture of that moment draws it, from the drawing the den's
        // atlas is stamped from; an egg is in the picture under it
        const later = make();
        Object.assign(later, shown);
        later.bloom = bloom;
        const plain = poolPicture(new Session(later, () => 0.5), {
          ...STAGE.PICTURE,
          isCalm: true,
          isStill: true,
          time: options.time + covering.lead,
          tideLevel: level,
          limit: 4000000,
        });
        const stamped = usesOf(cover);
        assert.strictEqual(
          stamped.length,
          stage.creatures.length,
          where + ': every creature',
        );
        const drawn = tally(usesOf(plain));
        // (the plain picture draws a want's bubble and a glow itself)
        const own2 = use => /href="#[wg]-/.test(use);
        for (const [use, count] of tally(stamped)) {
          if (!own2(use)) {
            assert.ok((drawn.get(use) ?? 0) >= count, where + ': ' + use);
          }
          const key = /href="#([^"]*)"/.exec(use)[1];
          assert.ok(own.includes(`<g id="${key}">`), where + ': kept ' + key);
        }
        assert.ok(stamped.filter(own2).length <= 2, where);
        assert.ok(!cover.includes('<text'), where + ': no z');
        // nor an egg's glow or a walker's a second time: those are in the
        // picture under it (one about and ready has its glow stamped)
        assert.ok(own.includes('#ffecaa') || name !== 'some', where);
        assert.ok(!cover.includes('#ffecaa'), where + ': no glow twice');
        // with all this room the night's glowing specks are in it
        if (name === 'some') {
          assert.strictEqual(
            cover.includes('fill="#3cffdc'),
            night > 0.01,
            where + ': specks',
          );
        }
        // the cover takes the room that is left, and no more: with less,
        // it shows less of the scenery, and with next to none, the sand,
        // the water, the light and its mark alone
        const less = poolPicture(session, {
          ...options,
          covered: {...covering, limit: own.length + 14000},
        });
        assert.ok(uncovered(less) === own, where + ': under less');
        assert.ok(less.endsWith(mark + '</g></svg>'), where);
        const least = poolPicture(session, {
          ...options,
          covered: {...covering, limit: own.length},
        });
        assert.ok(uncovered(least) === own, where + ': under least');
        assert.ok(least.endsWith(mark + '</g></svg>'), where);
        // (by night the light alone, with its stars and glowing specks,
        // may leave the creatures no room in so little)
        assert.ok(least.length <= less.length, where);
        assert.ok(less.length <= covered.length, where);
        assert.ok(least.length < covered.length, where);
        assert.strictEqual(usesOf(least.slice(own.length)).length, 0);
        assert.ok(least.includes('<use href="#pool-all"/>'), where);
        assert.ok(least.length - own.length < 12000, where + ': bare');
        assert.ok(less.length <= own.length + 14000, where + ': within less');
      }
    }
    // a moment given, and not the pool's own, is the one the cover is lit
    // and levelled for, as its dots say it: a pool at noon and low water,
    // painted for eleven at night and high water, and the other way round
    {
      const noon = clock.momentAt({hour: 12, phi: 0});
      const late = clock.momentAt({hour: 23, phi: 0.5});
      const waveOf = cover => {
        const [, way, first] =
          /<clipPath id="c[0-9a-z]+"><path d="M0 156([vV])(-?[0-9.]+)/.exec(
            cover,
          );
        return way === 'V' ? Number(first) : 156 + Number(first);
      };
      const coverAt = (own, given) => {
        const state = some();
        Object.assign(state, own);
        const options = {
          ...staging,
          time: 1234.5,
          at: given.wall,
          zone: given.zone,
        };
        const session = new Session(state, () => 0.5);
        const bare = poolPicture(session, options);
        const covered = poolPicture(session, {...options, covered: covering});
        assert.ok(uncovered(covered) === bare);
        const said = STAGE.readStage(dotsOf(bare));
        const seconds = clock.dayS(given.wall, given.zone);
        assert.ok(Math.abs(said.day - seconds) < 0.01);
        assert.ok(Math.abs(said.sea - clock.sea(given.wall)) < 0.01);
        return covered.slice(bare.length - '</svg>'.length);
      };
      const byNight = coverAt(noon, late);
      const byDay = coverAt(late, noon);
      assert.ok(byNight.includes('fill="#08103e'), 'night, as given');
      assert.ok(!byDay.includes('fill="#08103e'), 'day, as given');
      // the water a tide's rise higher at high water than at low
      assert.ok(STAGE.BAND.foot.tide === 156);
      const rise = waveOf(byDay) - waveOf(byNight);
      assert.ok(Math.abs(rise - 0.12 * STAGE.PICTURE.height) < 8, String(rise));
    }
    // a full pool with residents by night leaves a cover little room, and
    // still its creatures stand in it: the scenery goes first and the
    // night's glowing specks, then the smallest of the creatures, a part
    // at a time, and never all of them while there is room to speak of
    // (how tall it is drawn: one caught turning is drawn narrow)
    const scaleOf = use => {
      const [, both, down] =
        /scale\((-?[0-9.]+)(?: (-?[0-9.]+))?\)/.exec(use) ?? [];
      const [, tall] = /matrix\(\S+ \S+ \S+ (-?[0-9.]+) /.exec(use) ?? [];
      return Math.abs(Number(tall ?? down ?? both ?? 1));
    };
    const grown = R.FORMS.filter(form => form.stage > 0);
    for (const hab of ['tide', 'reef']) {
      for (const count of [2, R.SLOTS_MAX]) {
        const where = `${hab} with ${count} residents by night`;
        const state = fullest(hab);
        Object.assign(state, clock.momentAt({hour: 23, phi: 0}));
        state.res = {
          list: Array.from({length: count}, (unused, i) => ({
            uid: i + 1,
            form: grown[(i * 5) % grown.length].id,
            growth: 0,
            diet: 'algae',
          })),
        };
        const session = new Session(state, () => 0.5);
        const options = {...staging, time: 1234.5};
        const own = poolPicture(session, options);
        const covered = poolPicture(session, {...options, covered: covering});
        assert.ok(own.length > 110000, where + ': little room');
        assert.ok(covered.length <= covering.limit, where + ': it fits');
        assert.ok(uncovered(covered) === own, where + ': the same under');
        const cover = covered.slice(own.length - '</svg>'.length);
        const stamped = usesOf(cover);
        const every = usesOf(
          poolPicture(session, {
            ...options,
            covered: {...covering, limit: 4000000},
          }).slice(own.length - '</svg>'.length),
        );
        assert.ok(every.length > 60, where);
        assert.ok(
          stamped.length >= every.length * 0.55,
          `${where}: ${stamped.length} of ${every.length} creatures`,
        );
        assert.ok(cover.includes('fill="#08103e'), where + ': the night');
        if (stamped.length < every.length) {
          // none is left out while the specks are in
          assert.ok(!cover.includes('fill="#3cffdc'), where + ': no specks');
          // of one kind, those left out are no larger than any left in
          const left = tally(stamped);
          const out = every.filter(use => {
            const count = left.get(use) ?? 0;
            left.set(use, count - 1);
            return count <= 0;
          });
          assert.strictEqual(out.length, every.length - stamped.length);
          for (const use of out) {
            const kind = /href="#[^"]*"/.exec(use)[0];
            for (const other of stamped) {
              if (other.includes(kind)) {
                assert.ok(scaleOf(other) >= scaleOf(use) - 1e-3, where + kind);
              }
            }
          }
        }
      }
    }
  }
}

// a still picture's fading copies stand where the thing was a moment before
{
  assert.ok(TRAIL.every((step, i) => i === 0 || step.ago < TRAIL[i - 1].ago));
  assert.ok(TRAIL.every(step => step.ago > 0 && step.ago < 0.1));
  // a fish crossing 400 units in ten seconds, halfway over
  const crossing = {from: -200, to: 200, period: 10, done: 0.5};
  assert.strictEqual(
    creatureTrail({x: crossing}, 50, 80, 0.05),
    ' transform="translate(-2 0)"',
    'a twentieth of a second back, two units behind',
  );
  // just set out: a moment before, it was coming round from the far end
  const setOut = {...crossing, from: 0, to: 400, done: 0.001};
  assert.strictEqual(creatureTrail({x: setOut}, 50, 80, 0.05), null);
  // too slow to show apart, and nothing said of it at all
  const creeping = {from: -2, to: 2, period: 10, done: 0.5};
  assert.strictEqual(creatureTrail({x: creeping}, 50, 80, 0.05), null);
  assert.strictEqual(creatureTrail(undefined, 50, 80, 0.05), null);
  // a bob, a quarter of the way round: a moment before it was a little lower
  const bob = {range: 10, period: 1, angle: Math.PI, at: 0};
  const then = creatureTrail({y: bob}, 50, 80, 0.05);
  const dy = Math.round(Math.sin(Math.PI - 2 * Math.PI * 0.05) * 10);
  assert.strictEqual(then, ` transform="translate(0 ${dy})"`);
  // a creature's lean is all in its motion, so a still one leans as it is now
  const lean = {range: 0.3, period: 4, angle: 1, at: Math.sin(1) * 0.3};
  assert.ok(/rotate\(14\.5 50 80\)/.test(creaturePose({lean}, 50, 80)));
  assert.strictEqual(creaturePose({x: crossing}, 50, 80), '');
  // scenery is painted as it leans now, so its copy turns only by the change
  const weed = {lean: {...lean, period: 0.4}, pivot: [10, 300]};
  assert.ok(/rotate\(-?[0-9.]+ 10 300\)/.test(sceneryTrail(weed, 0.05)));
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

// work beside the pool stirs the water: the next come sooner, within bounds
{
  const session = fresh();
  session.bringBack({drifts: [], visitor: null, driftIn: 30, visitIn: 80});
  assert.strictEqual(session.stir(3), 3);
  let passers = session.passers();
  assert.strictEqual(passers.driftIn, 24, 'two seconds nearer for each');
  assert.strictEqual(passers.visitIn, 74);
  assert.strictEqual(passers.stirsLeft, 7);
  assert.strictEqual(session.stir(0.5), 0, 'only a whole stir counts');
  assert.strictEqual(session.stir(NaN), 0);
  assert.strictEqual(session.stir(-4), 0);
  assert.deepStrictEqual(session.passers(), passers, 'and nothing moved');
  // a burst of hundreds counts for what the water still takes, then nothing
  assert.strictEqual(session.stir(500), 7);
  assert.strictEqual(session.stir(500), 0);
  passers = session.passers();
  assert.strictEqual(passers.driftIn, 10);
  assert.strictEqual(passers.visitIn, 60);
  // it takes one more for every six seconds of rest, and never over ten
  session.advance(6);
  assert.strictEqual(session.stir(500), 1);
  for (let i = 0; i < 600; i++) {
    session.advance(1);
  }
  assert.strictEqual(session.stir(500), 10);
  // so a minute of nothing but work brings twenty seconds, however much work
  const busy = fresh();
  busy.bringBack({drifts: [], visitor: null, driftIn: 999, visitIn: 999});
  busy.stir(500);
  const visitIn = busy.passers().visitIn;
  for (let i = 0; i < 60; i++) {
    busy.advance(1);
    busy.stir(100);
  }
  // no creatures live here, so nobody came and the wait only ran down
  const gone = visitIn - busy.passers().visitIn;
  // (a stir whose rest is a hair short of whole waits for the next second)
  assert.ok(gone > 60 + 17 && gone < 60 + 20 + 1e-6, 'twenty at most');
  // never nearer than a second, and what is nearer already is left alone
  const near = fresh();
  near.bringBack({drifts: [], visitor: null, driftIn: 4, visitIn: 0.5});
  assert.strictEqual(near.stir(5), 5);
  assert.strictEqual(near.passers().driftIn, 1);
  assert.strictEqual(near.passers().visitIn, 0.5);
  // with somebody here, the next visitor is counted from their leaving
  const visited = fresh();
  visited.callVisitor('turtle');
  const before = visited.passers().visitIn;
  visited.stir(2);
  assert.strictEqual(visited.passers().visitIn, before);
  // nothing is earned by it: the pool is as rich as it was, and only the
  // water is stirred, for the residents to know
  const rich = fresh();
  const had = JSON.stringify(rich.state);
  rich.stir(10);
  assert.strictEqual(rich.state.res.stirLeft, R.STIR_WINDOW);
  rich.state.res.stirLeft = 0;
  assert.strictEqual(JSON.stringify(rich.state), had);
  // sittings at one pool share what the water still takes, within its bounds
  rich.bringBack({...visited.passers(), stirsLeft: 8});
  assert.strictEqual(rich.stir(500), 8);
  rich.bringBack({...visited.passers(), stirsLeft: 1e9});
  assert.strictEqual(rich.stir(500), 10);
  rich.bringBack({drifts: [], visitor: null});
  assert.strictEqual(rich.stir(500), 0, 'one that does not say is not asked');
  // and a stirred pool does bring its bubble sooner
  const bubbleAfter = stirs => {
    const tide = new Session(sim.newState(0), () => 0.5);
    tide.bringBack({drifts: [], visitor: null, driftIn: 20, visitIn: 999});
    tide.stir(stirs);
    let seconds = 0;
    while (tide.drifts.length === 0) {
      tide.advance(0.5);
      seconds += 0.5;
    }
    return seconds;
  };
  assert.strictEqual(bubbleAfter(0), 20);
  assert.strictEqual(bubbleAfter(4), 12);
  assert.strictEqual(bubbleAfter(500), 1);
}

// the saves kept behind the one in play
{
  const hour = 3600 * 1000;
  const save = {st: {n: 1}};
  let kept = [];
  assert.ok(isHourlyDue(kept, 0), 'the first is always due');
  for (let i = 1; i <= 9; i++) {
    kept = withBackup(kept, {at: i * hour, why: HOURLY, save});
  }
  assert.strictEqual(kept.length, 6, 'the last few hourly ones');
  assert.strictEqual(kept[0].at, 9 * hour, 'newest first');
  assert.ok(!isHourlyDue(kept, 9.5 * hour) && isHourlyDue(kept, 10 * hour));
  kept = withBackup(kept, {at: 9.2 * hour, why: 'spring', save});
  for (let i = 10; i <= 20; i++) {
    kept = withBackup(kept, {at: i * hour, why: HOURLY, save});
  }
  assert.ok(
    kept.some(backup => backup.why === 'spring'),
    'hourly ones do not push out the rest',
  );
  // a pool lost and left open is backed up every hour: the last backup of
  // each day before is still there days later
  let lost = [];
  for (let i = 1; i <= 20; i++) {
    lost = withBackup(lost, {at: i * hour, why: HOURLY, save});
  }
  for (let i = 24; i <= 24 * 4; i++) {
    lost = withBackup(lost, {at: i * hour, why: HOURLY, save: {st: {n: 0}}});
  }
  assert.ok(
    lost.some(backup => backup.at === 20 * hour),
    'the last of the first day',
  );
  assert.ok(lost.length <= 6 + 7 + 6, 'and never very many');
  for (let i = 100; i <= 24 * 30; i++) {
    lost = withBackup(lost, {at: i * hour, why: HOURLY, save});
  }
  assert.ok(lost.length <= 6 + 7 + 1 && lost[lost.length - 1].at > 20 * hour);
  assert.deepStrictEqual(backupsOf('junk'), []);
  assert.strictEqual(backupsOf([null, {at: 1, save}, {at: 'x'}]).length, 1);
}

// what was just done lies over the pool: each mark where the thing was, and
// going on from however old it is
{
  const session = fresh();
  const frame = {width: 640, height: 400};
  session.drifts.push({x: 0.25, p: 0.5, span: 8});
  const spots = spotsIn(session, frame);
  const bubble = spots.drift(session.drifts[0]);
  assert.strictEqual(bubble.x, 160);
  const water = spots.water(0.5, 0);
  assert.ok(bubble.y > water.y && bubble.y < spots.water(0.5, 1).y);
  session.callVisitor('turtle');
  session.visitor.a = 0.5;
  assert.strictEqual(Math.round(spots.visitor(session.visitor).x), 320);
  // one that does not cross stays where it came in, painted or not, and one
  // painted by an older version still has a place
  session.callVisitor('jelly');
  session.visitor.x = 0.5;
  session.visitor.dir = -1;
  const unpainted = spots.visitor(session.visitor);
  assert.deepStrictEqual(unpainted, {x: 320, y: 200});
  const older = spots.visitor({...session.visitor, px: 100, py: 150});
  assert.deepStrictEqual(older, {x: 100, y: 150});
  // painted, a jellyfish is followed up as it rises
  poolPicture(session, {...frame, time: 1, limit: 1e6});
  const low = spots.visitor(session.visitor).y;
  session.visitor.a += 0.25;
  assert.ok(spots.visitor(session.visitor).y < low - 20, 'it has risen');
  const marks = [
    {kind: 'ripple', ...bubble, born: 10},
    {kind: 'float', ...bubble, born: 10, text: '+5 <b>', isBig: true},
    {kind: 'heart', ...bubble, born: 10},
  ];
  const half = effectsPicture(marks, {...frame, time: 10.5});
  assert.ok(half.includes('xMidYMax slice'), 'framed as the pool is');
  assert.ok(half.includes('+5 &lt;b>'), 'the figure, safely written');
  assert.ok(half.includes('class="o"'), 'each happens once');
  assert.ok(half.includes('--d:-0.5s'), 'and is half a second in');
  assert.ok(
    effectsPicture(marks, {...frame, time: 10.37}).includes('--d:-0.37s'),
    'to the hundredth: two pictures of one pool have to agree',
  );
  assert.ok(half.includes('<circle'), 'the ring is still there');
  const later = effectsPicture(marks, {
    ...frame,
    time: 10 + (effectSeconds('ripple') + effectSeconds('float')) / 2,
  });
  // the ring is over by then, and all of them a while later
  assert.ok(!later.includes('<circle') && later.includes('<text'));
  const late = effectsPicture(marks, {...frame, time: 99});
  assert.ok(!late.includes('<text') && !late.includes('<path'));
}

// tending: the button tends as many times as the buy mode says, the hud
// shows it once there is a pool, and a full pool at its biggest is told to
{
  const session = fresh();
  assert.ok(!presentHud(session, t, 1).tend.isShown);
  session.state.counts.algae = 25;
  session.state.level = sim.MAX_LEVEL;
  session.state.counts.algae = sim.cap(session.state);
  session.advance(0.3);
  const cost = sim.careCost(session.state);
  session.state.n = cost * 20;
  const hud = presentHud(session, t, 10);
  assert.ok(hud.tend.isShown && hud.tend.canTend);
  // the label tells what a press does in this mode: ten tendings, each dearer than the last
  const quote = session.quoteTend(10);
  assert.strictEqual(quote.count, 10);
  assert.ok(quote.sum > cost * 10);
  assert.strictEqual(hud.tend.text, t('tend', '×10 ' + sim.fmt(quote.sum), 34));
  assert.strictEqual(
    presentHud(session, t, 1).tend.text,
    t('tend', sim.fmt(cost), 3),
  );
  assert.strictEqual(hud.next, t('nextTend', sim.fmt(cost)));
  const had = session.state.n;
  assert.strictEqual(session.tend(10), 10);
  assert.strictEqual(session.state.care, 10);
  assert.ok(Math.abs(had - session.state.n - quote.sum) < 1e-6 * quote.sum);
  session.state.n = 0;
  assert.strictEqual(session.tend(1), 0);
  assert.ok(presentHud(session, t, 1).next.startsWith('Save to tend'));
}

// buying several at once stops before one that would leave the pool making less
{
  const session = fresh();
  const state = session.state;
  state.n = 1e12;
  state.level = 10;
  state.counts.algae = 6;
  state.counts.barnacle = 1;
  // barnacles eat algae: past two, each more starves the rest
  const {count} = session.quote('barnacle', Infinity);
  assert.ok(count >= 1);
  const counts = {...state.counts, barnacle: state.counts.barnacle + count};
  const after = sim.rates({...state, counts}).total;
  const more = {...counts, barnacle: counts.barnacle + 1};
  assert.ok(sim.rates({...state, counts: more}).total <= after);
  assert.strictEqual(session.buy('barnacle', Infinity).count, count);
  // one at a time is still the player's to choose
  assert.strictEqual(session.buy('barnacle', 1).count, 1);
}

// a save from the first rules, once: pearls spent on upgrades that now work otherwise come back, the
// shell it had filled is given, and the shores are tended enough to make what they made before
{
  const old = {
    ...sim.newState(0),
    pearls: 230,
    spent: 15,
    up: {tap: 3, drift: 1},
    springs: 3,
    life: 9.4e14,
  };
  old.counts.algae = 25;
  delete old.rules;
  for (const later of ['care', 'carry', 'gifts', 'peak']) {
    delete old[later];
  }
  const before =
    (sim.rates({...old, up: {}}).total / (1 + 230 * sim.PEARL_BONUS)) *
    (1 + 230 * 0.1);
  const state = restoreState(JSON.parse(JSON.stringify(old)), 0);
  assert.deepStrictEqual(state.up, {});
  // the first rules had a shell of 50 ready: it is given beside the pearls the life counts
  assert.strictEqual(state.pearls, 280);
  assert.strictEqual(state.gifts, 50);
  assert.strictEqual(sim.pearlsEarned(state), 230);
  assert.strictEqual(sim.pearlsFree(state), 280);
  assert.ok(sim.habOpen(state, 'reef'));
  assert.ok(state.care > 0);
  assert.ok(sim.rates(state).total >= before * 0.999);
  assert.ok(sim.rates(state).total < before * (1 + sim.CARE_STEP));
  assert.deepStrictEqual(state.refund, {
    pearls: 15,
    ups: ['tap', 'drift'],
    shell: 50,
    care: state.care,
    was: 0.1,
    spent: 0,
    springs: 3,
  });
  assert.strictEqual(state.rules, sim.RULES);
  const session = new Session(state, seeded());
  const line = presentNextStep(session, t, 0);
  assert.ok(line.startsWith(t('nextRules', 2, 10)));
  assert.ok(
    line.includes(t('nextRefund', 15, 'Strong fingers and Fat bubbles')),
  );
  // and names something other than what it just gave back
  assert.ok(!line.includes('Strong fingers costs'));
  const zh = makeTranslator(() => 'zh');
  assert.ok(!presentNextStep(session, zh, 0).includes('。 '));
  // bought again and read back, nothing is given twice, a spring tide or not
  sim.upgrade(state, 'tap');
  assert.ok(!presentNextStep(session, t, 0).includes('rules have changed'));
  state.life = sim.lifeFor(sim.pearlsEarned(state) + 1);
  sim.springTide(state);
  const again = restoreState(JSON.parse(JSON.stringify(state)), 0);
  assert.strictEqual(again.up.tap, 1);
  assert.strictEqual(again.care, state.care);
  assert.strictEqual(sim.pearlsFree(again), sim.pearlsFree(state));
  // a pool begun under these rules is never given anything
  const today = restoreState(
    JSON.parse(
      JSON.stringify({...sim.newState(0), up: {tap: 1}, spent: 1, pearls: 5}),
    ),
    0,
  );
  assert.strictEqual(today.up.tap, 1);
  assert.strictEqual(today.refund, undefined);
  assert.strictEqual(today.care, 0);
  assert.strictEqual(today.pearls, 5);
  assert.ok(
    !presentNextStep(new Session(today, seeded()), t, 0).includes(
      'rules have changed',
    ),
  );
}

/** A save as the first rules kept it, with these fields. */
function fromFirstRules(fields) {
  const save = {...sim.newState(0), ...fields};
  for (const later of ['rules', 'care', 'carry', 'gifts', 'peak', 'asBefore']) {
    delete save[later];
  }
  return save;
}

// what was done when the rules changed is told beside the next step, not in place of it, and only
// until a pearl is spent or a spring tide ridden: with no pearl free, the tide is still named
{
  const old = fromFirstRules({
    pearls: sim.upCost('room', 0),
    spent: sim.upCost('room', 0),
    up: {room: 1},
    springs: 2,
  });
  old.counts.algae = 10;
  const state = restoreState(old, 0);
  assert.strictEqual(sim.pearlsFree(state), 0);
  assert.ok(state.refund && state.refund.care > 0);
  const session = new Session(state, seeded());
  state.life = sim.lifeFor(sim.pearlsEarned(state) + 200);
  assert.ok(sim.isShellFull(state));
  const line = presentNextStep(session, t, 0);
  assert.ok(line.startsWith(t('nextRules', 2, 10)));
  assert.ok(line.endsWith(t('nextSpring', sim.pearlsOnReset(state))));
  session.springTide();
  assert.ok(!presentNextStep(session, t, 0).includes('rules have changed'));
}

// with the reef open the first rules let a pool own 2000 pearls, all of which counted then: the
// tending given makes up for every one
{
  const old = fromFirstRules({pearls: 1500, habs: {reef: true}, springs: 9});
  old.counts.algae = 10;
  const before =
    (sim.rates(old).total / (1 + 1500 * sim.PEARL_BONUS)) * (1 + 1500 * 0.1);
  const state = restoreState(old, 0);
  assert.ok(sim.rates(state).total >= before * 0.999);
  assert.ok(sim.rates(state).total < before * (1 + sim.CARE_STEP));
}

// the reef asks more pearls than the 250 it asked: a pool kept by the rules before has the reef it
// had the pearls for, and all else it holds; a pool of these rules has not
{
  const before = fromRulesBefore({pearls: 300});
  before.counts.algae = 9;
  before.care = 12;
  before.shells = 7;
  before.up = {room: 2, cheap: 1};
  before.spent =
    sim.upCost('room', 0) + sim.upCost('room', 1) + sim.upCost('cheap', 0);
  before.ach = {algae_50: true};
  before.decor = [{id: 'wood', x: 0.5, y: 0.5, f: 0}];
  before.res = {...before.res, eggs: 2};
  delete before.habs;
  assert.ok(REEF_AT > 300, 'the reef asks more than it did');
  const state = restoreState(JSON.parse(JSON.stringify(before)), 0);
  assert.ok(sim.habOpen(state, 'reef'), 'open at 250 then, open now');
  assert.strictEqual(state.rules, sim.RULES);
  assert.strictEqual(state.pearls, 300);
  assert.strictEqual(state.spent, before.spent);
  assert.strictEqual(state.care, 12);
  assert.strictEqual(state.shells, 7);
  assert.strictEqual(state.counts.algae, 9);
  assert.deepStrictEqual(state.up, {room: 2, cheap: 1});
  assert.deepStrictEqual(state.ach, {algae_50: true});
  assert.strictEqual(state.decor.length, 1);
  assert.deepStrictEqual(
    state.res,
    restoreState({...JSON.parse(JSON.stringify(before)), rules: sim.RULES}, 0)
      .res,
    'the residents are read back as they would be anyway',
  );
  // it holds no kind whose figures changed, so no shore of it is kept as before
  assert.strictEqual(state.asBefore, false);
  // read back again once kept by these rules, it is open still
  assert.ok(
    sim.habOpen(restoreState(JSON.parse(JSON.stringify(state)), 0), 'reef'),
  );

  const short = restoreState(fromRulesBefore({pearls: 249}), 0);
  assert.ok(!sim.habOpen(short, 'reef'), 'short of it then, short of it now');
  const today = restoreState({...sim.newState(0), pearls: 300}, 0);
  assert.ok(!sim.habOpen(today, 'reef'), 'a pool of these rules waits');
  assert.ok(!('notes' in today), 'and has nothing to be told');
}

// a pool kept by the rules before that stands on a reef with the kinds whose prices and outputs
// changed keeps every one of them, and its pearls; they make and cost what they did until a spring
// tide washes that reef, so the pool makes on the day of the change what it made the day before
{
  const far = fromRulesBefore({pearls: 2000, hab: 'reef', springs: 30});
  far.habs = {reef: true};
  far.counts.coral = 60;
  far.counts.urchin = 20;
  far.counts.shrimp = 20;
  far.counts.clown = 9;
  far.counts.lion = 3;
  far.counts.mantis = 4;
  far.counts.ray = 2;
  far.counts.shark = 1;
  far.best = {coral: 60, clown: 9, lion: 3, mantis: 4, ray: 2, shark: 1};
  far.away = {
    tide: {
      n: 0,
      life: 0,
      counts: {algae: 30, lobster: 3, eel: 2, seal: 1, otter: 1},
      level: 3,
      bloom: 0,
      decor: [],
      last: 1,
    },
  };
  // what 0.6.0 made of it: its own figures for the kinds that changed
  const then = {
    clown: {cost: 3e4, prod: 800},
    lion: {cost: 9e6, prod: 1e5},
    mantis: {cost: 1.6e8, prod: 1.3e6},
    ray: {cost: 1.4e10, prod: 2e7},
    shark: {cost: 2e15, prod: 2e10},
  };
  const kept = restoreState(JSON.parse(JSON.stringify(far)), 0);
  assert.strictEqual(kept.pearls, 2000);
  assert.strictEqual(sim.pearlMax(kept), 4000);
  for (const [id, count] of Object.entries(far.counts)) {
    assert.strictEqual(kept.counts[id], count, id);
  }
  assert.deepStrictEqual(kept.away.tide.counts.seal, 1);
  assert.deepStrictEqual(kept.away.tide.counts.otter, 1);
  assert.strictEqual(kept.away.tide.level, 3);
  assert.deepStrictEqual(kept.best, far.best);
  assert.strictEqual(kept.asBefore, true, 'the reef is kept as before');
  assert.strictEqual(kept.away.tide.asBefore, true, 'and so is the pool');
  const rates = sim.rates(kept);
  for (const [id, was] of Object.entries(then)) {
    assert.strictEqual(
      rates.per[id].out,
      kept.counts[id] * was.prod * rates.per[id].fed ** 2,
      id + ' makes what it made',
    );
    assert.strictEqual(
      sim.price(kept, id),
      Math.ceil(was.cost * 1.15 ** kept.counts[id]),
      id + ' costs what it cost',
    );
    assert.ok(sim.BY_ID[id].cost > was.cost * 1e6, id + ' is dearer now');
  }
  // the card says what one makes there
  const cards = presentHud(new Session(kept, seeded()), t, 1).cards;
  assert.ok(
    cards.find(card => card.id === 'lion').info.includes(sim.fmt(1e5)),
    cards.find(card => card.id === 'lion').info,
  );
  // the pool across the water makes what it made, whichever shore is stood on
  const pool = sim.rates({...kept, ...kept.away.tide, hab: 'tide'});
  assert.strictEqual(pool.per.seal.out, sim.BY_ID.seal.prod);
  // told once, in both languages
  const session = new Session(kept, seeded());
  const notes = session.advance(0.1).filter(event => event.type === 'note');
  assert.deepStrictEqual(notes, [{type: 'note', id: 'notePace'}]);
  assert.ok(/slower pace/.test(TEXT.en.notePace) && TEXT.zh.notePace);
  assert.ok(!('notes' in kept));
  // crossing takes the mark with the shore
  session.goTo('tide', 0);
  assert.strictEqual(kept.asBefore, true);
  assert.strictEqual(kept.away.reef.asBefore, true);
  assert.strictEqual(sim.price(kept, 'seal'), Math.ceil(5e17 * 1.15));
  assert.ok(sim.cost('seal', 1) > sim.price(kept, 'seal') * 1000);
  const reefBefore = sim.rates({...kept, ...kept.away.reef, hab: 'reef'});
  assert.strictEqual(
    reefBefore.per.lion.out,
    3 * 1e5 * reefBefore.per.lion.fed ** 2,
  );
  // read back once kept by these rules, nothing is changed again or told again
  const again = restoreState(JSON.parse(JSON.stringify(kept)), 0);
  assert.strictEqual(again.away.reef.asBefore, true);
  assert.strictEqual(again.asBefore, true);
  assert.ok(!('notes' in again));
  // a session of the old code still open marks it by the old rules again and forgets the shore's
  // mark: it is found again, and nothing is told twice
  const byOld = JSON.parse(JSON.stringify(kept));
  byOld.rules = 3;
  delete byOld.away.reef.asBefore;
  const back = restoreState(byOld, 0);
  assert.strictEqual(back.away.reef.asBefore, true);
  assert.ok(!('notes' in back));
  // a spring tide on the pool leaves the reef as it was; one on the reef washes it, and what is
  // bought there after is at today's figures
  session.goTo('reef', 0);
  assert.strictEqual(kept.asBefore, true);
  kept.life = sim.lifeFor(sim.pearlsEarned(kept) + 1);
  assert.ok(session.springTide() > 0);
  assert.strictEqual(kept.asBefore, false);
  assert.strictEqual(sim.total(kept), 0);
  assert.strictEqual(sim.price(kept, 'lion'), sim.cost('lion', 0));
  assert.strictEqual(sim.cost('lion', 0), sim.BY_ID.lion.cost);
  assert.strictEqual(kept.away.tide.counts.seal, 1, 'the pool is left be');
  assert.strictEqual(kept.away.tide.asBefore, true);
}

// a pool kept by the rules before whose pool shore holds otters and seals bought at the old prices:
// they stay, and cost what they did until a spring tide washes that shore. The best the shore made
// goes with them, so the next tending costs an hour of what is there and not of seals that today's
// prices will not bring back for weeks
{
  const old = fromRulesBefore({pearls: 200, springs: 5, care: 3});
  Object.assign(old.counts, {algae: 200, barnacle: 30, snail: 20, crab: 8});
  Object.assign(old.counts, {anemone: 6, goby: 2, starfish: 2, octopus: 1});
  Object.assign(old.counts, {lobster: 12, eel: 8, otter: 4, seal: 4});
  old.level = 30;
  const made = sim.rates(old);
  old.peak = {tide: made.total / made.tideMult};
  const kept = restoreState(JSON.parse(JSON.stringify(old)), 0);
  assert.strictEqual(kept.asBefore, true);
  assert.ok(!sim.habOpen(kept, 'reef'), 'short of 250 then, short now');
  assert.strictEqual(kept.counts.seal, 4);
  assert.strictEqual(kept.counts.otter, 4);
  assert.strictEqual(sim.rates(kept).per.seal.out, made.per.seal.out);
  assert.strictEqual(sim.price(kept, 'seal'), Math.ceil(5e17 * 1.15 ** 4));
  assert.strictEqual(sim.price(kept, 'otter'), Math.ceil(2e16 * 1.15 ** 4));
  assert.strictEqual(
    sim.careCost(kept),
    Math.ceil(sim.CARE_SECONDS * old.peak.tide),
  );
  const session = new Session(kept, seeded());
  kept.life = sim.lifeFor(sim.pearlsEarned(kept) + 70);
  assert.ok(session.springTide() > 0);
  assert.strictEqual(kept.asBefore, false);
  assert.ok(
    !('tide' in kept.peak),
    'the best of the washed shore is forgotten',
  );
  assert.strictEqual(kept.care, 3, 'the tending is not');
  // the shore grown again as far as the eel, which is all today's prices allow it for now
  Object.assign(kept.counts, {algae: 200, barnacle: 30, snail: 20, crab: 8});
  Object.assign(kept.counts, {anemone: 6, goby: 2, starfish: 2, octopus: 1});
  Object.assign(kept.counts, {lobster: 12, eel: 8});
  kept.n = 0;
  session.advance(1);
  const now = sim.rates(kept);
  assert.ok(
    sim.careCost(kept) <= sim.CARE_SECONDS * (now.total / now.tideMult) * 1.01,
    'a tending costs about an hour of what the shore makes',
  );
  assert.ok(sim.careCost(kept) < sim.CARE_SECONDS * old.peak.tide);
  assert.strictEqual(sim.price(kept, 'seal'), sim.cost('seal', 0));
  assert.strictEqual(sim.price(kept, 'otter'), sim.cost('otter', 0));
  // a pool of these rules keeps the best its shore made through a spring tide, as it always did
  const today = sim.newState(0);
  today.counts.algae = 10;
  today.peak = {tide: 5};
  today.life = sim.lifeFor(1);
  assert.ok(sim.springTide(today) > 0);
  assert.strictEqual(today.peak.tide, 5);
}

// one press follows the advice until the nutrients pay for nothing it would name: it buys what the
// next step says, grows a full pool, and leaves pearls, the spring tide and the other shore alone
{
  const zh = makeTranslator(() => 'zh');
  const session = new Session(sim.newState(0), seeded());
  const state = session.state;
  const nothing = {creatures: 0, tendings: 0, rooms: 0, firsts: []};
  state.n = 0;
  assert.ok(!session.canFollow(), 'nothing in hand buys nothing');
  assert.deepStrictEqual(session.follow(), nothing);
  assert.strictEqual(presentFollowed(session.follow(), t), '');
  // a press is the advice taken by hand, a purchase at a time
  state.n = 1e6;
  state.pearls = 5;
  const byHand = new Session(structuredClone(state), seeded());
  const hand = {creatures: 0, tendings: 0, rooms: 0};
  for (;;) {
    const purchase = bestSpending(byHand.state, sim.rates(byHand.state));
    if (!purchase) {
      break;
    }
    if (purchase.isRoom) {
      hand.rooms += byHand.expand() ? 1 : 0;
    } else if (purchase.isCare) {
      hand.tendings += byHand.tend(1);
    } else {
      hand.creatures += byHand.buy(purchase.id, 1).count;
    }
  }
  assert.ok(session.canFollow());
  const done = session.follow();
  assert.deepStrictEqual(
    {...done, firsts: undefined},
    {
      ...hand,
      firsts: undefined,
    },
  );
  assert.deepStrictEqual(state.counts, byHand.state.counts);
  assert.strictEqual(state.n, byHand.state.n);
  assert.ok(done.creatures > 25, 'more than a pool that never grew holds');
  assert.ok(done.rooms > 0, 'so it grew');
  assert.ok(done.firsts.includes('algae') && done.firsts.includes('barnacle'));
  assert.strictEqual(sim.total(state), done.creatures);
  assert.strictEqual(state.level, done.rooms);
  assert.strictEqual(state.care, done.tendings);
  assert.ok(state.n >= 0 && state.n < 1e6);
  assert.ok(!session.canFollow(), 'until nothing it would name is in reach');
  assert.strictEqual(state.pearls, 5);
  assert.strictEqual(sim.pearlsFree(state), 5, 'no pearl is spent');
  assert.strictEqual(state.springs, 0);
  assert.strictEqual(sim.habOf(state), 'tide');
  // it never leaves the pool making less than a press before
  const made = sim.rates(state).total;
  state.n += 1e5;
  session.follow();
  assert.ok(sim.rates(state).total >= made);
  // a full shell is not ridden, nor an open shore crossed to
  state.pearls = REEF_AT;
  session.advance(0.3);
  assert.ok(sim.habOpen(state, 'reef'));
  state.life = sim.lifeFor(sim.pearlsEarned(state) + 400);
  assert.ok(sim.isShellFull(state));
  state.n += 1e9;
  const springs = state.springs;
  assert.ok(session.follow().creatures > 0);
  assert.strictEqual(state.springs, springs);
  assert.strictEqual(sim.habOf(state), 'tide');
  assert.strictEqual(sim.pearlsFree(state), REEF_AT);
  // tending is part of it, when tending is what the line names
  const tended = new Session(sim.newState(0), seeded());
  tended.state.counts.algae = 10;
  tended.state.peak = {tide: 0.001};
  tended.state.n = sim.careCost(tended.state) * 3;
  assert.ok(tended.follow().tendings >= 1);
  assert.strictEqual(
    presentFollowed({creatures: 12, tendings: 2, rooms: 3, firsts: []}, t),
    'Followed the advice: creatures +12, the pool grew ×3, tended ×2',
  );
  // one is one, with no word to put in the plural; and a kind never kept before is told first
  assert.strictEqual(
    presentFollowed(
      {creatures: 1, tendings: 0, rooms: 0, firsts: ['crab', 'otter']},
      t,
    ),
    'New arrival: Sea otter! Followed the advice: creatures +1',
  );
  assert.strictEqual(
    presentFollowed(
      {creatures: 3, tendings: 0, rooms: 0, firsts: ['otter']},
      zh,
    ),
    '新成員：海獺！照建議做了：生物 +3',
  );
  assert.strictEqual(
    presentFollowed({creatures: 0, tendings: 2, rooms: 0, firsts: []}, zh),
    '照建議做了：照料 2 次',
  );
  for (const language of ['en', 'zh']) {
    for (const key of [
      'follow',
      'followHint',
      'toastFollow',
      'followKinds',
      'followRoom',
      'followCare',
      'comma',
    ]) {
      assert.ok(TEXT[language][key], language + ' ' + key);
    }
  }
  assert.ok(/spring tide/.test(TEXT.en.followHint));
  assert.ok(/大潮/.test(TEXT.zh.followHint));
  // a press stops by itself, however much there is to spend
  state.n = 1e300;
  const most = session.follow();
  assert.strictEqual(MOST_FOLLOWED, 500);
  assert.strictEqual(most.creatures + most.tendings + most.rooms, 500);
  // and the heads-up display says whether a press would do anything
  assert.strictEqual(presentHud(session, t, 1).follow.canFollow, true);
  assert.strictEqual(
    presentHud(session, t, 1).follow.text,
    'Follow the advice',
  );
  assert.strictEqual(presentHud(session, zh, 1).follow.text, '照建議做');
  state.n = 0;
  assert.strictEqual(presentHud(session, t, 1).follow.canFollow, false);
}

// reading a save back leaves what was stored as it was, and a shore set aside before some kinds
// existed is given none of them, so that it goes on working
{
  const old = fromFirstRules({
    hab: 'reef',
    habs: {reef: true},
    pearls: 300,
    up: {tap: 2},
    spent: sim.upCost('tap', 0) + sim.upCost('tap', 1),
    away: {
      tide: {n: 5, life: 0, counts: {algae: 4, barnacle: 1}, level: 0, last: 1},
    },
  });
  const kept = JSON.stringify(old);
  const state = restoreState(old, 0);
  assert.strictEqual(JSON.stringify(old), kept);
  assert.strictEqual(restoreState(old, 0).refund.pearls, state.refund.pearls);
  assert.ok(state.refund.pearls > 0);
  assert.strictEqual(state.away.tide.counts.coral, 0);
  const session = new Session(state, seeded());
  session.advance(1);
  assert.ok(Number.isFinite(state.n) && state.n > 0);
}

// a tap is worth its full share once a second: tapping faster brings no more
{
  const session = fresh();
  session.state.counts.algae = 10;
  session.advance(1);
  const full = sim.tapValue(session.state);
  assert.strictEqual(session.tap(), full);
  let fast = 0;
  for (let i = 0; i < 5; i++) {
    session.advance(0.2);
    fast += session.tap();
  }
  assert.ok(Math.abs(fast - full) / full < 0.01);
}

// the current brings in only the bubbles nobody caught, as they fade
{
  const session = fresh();
  session.state.counts.algae = 10;
  session.state.up.auto = 1;
  const drift = {x: 0.5, p: 0.5, span: 8};
  session.drifts.push(drift);
  session.advance(1);
  assert.ok(session.drifts.includes(drift));
  session.advance(3);
  assert.ok(!session.drifts.includes(drift));
}

// tending is weighed for every shore it makes stronger, and so is the wait
{
  const session = fresh();
  const state = session.state;
  state.habs = {reef: true};
  state.counts.algae = 25;
  sim.switchTo(state, 'reef', 0);
  state.counts.coral = 1;
  const rates = sim.rates(state);
  const tending = spendings(state, rates).find(p => p.isCare);
  assert.ok(
    Math.abs(tending.more - sim.everyShore(state) * sim.CARE_STEP) < 1e-9,
  );
  assert.ok(sim.everyShore(state) > rates.total);
  // tending outlives the tide, so it is weighed above what it adds; a kind slower than it is not named
  assert.ok(tending.payback < tending.price / tending.more);
  for (const purchase of spendings(state, rates)) {
    assert.ok(purchase.isCare || purchase.payback <= tending.payback * 1.25);
  }
}

// ---------- residents ----------

// a sitting at a pool a goby has lived in: its first egg comes at the first look
const nesting = () => {
  const session = fresh();
  session.state.best.goby = 1;
  return session;
};
const typesOf = events => events.map(event => event.type);
// lets time pass a second at a time, and gathers what it brought
const pass = (session, seconds) => {
  const events = [];
  for (let i = 0; i < seconds; i++) {
    events.push(...session.advance(1));
  }
  return events;
};

// the first egg comes once a goby has been bought, and a save from before residents gets one at once
{
  const session = fresh();
  assert.ok(!typesOf(pass(session, 2)).includes('eggLaid'));
  session.state.n = 1e9;
  session.state.counts.anemone = 1;
  assert.strictEqual(session.buy('goby', 1).count, 1);
  const events = pass(session, 1);
  assert.deepStrictEqual(
    events.filter(event => event.type === 'eggLaid'),
    [{type: 'eggLaid', uid: 'r0'}],
  );
  assert.ok(!typesOf(pass(session, 5)).includes('eggLaid'), 'once');
  // a save from 0.2.0, which knew nothing of residents
  const old = JSON.parse(JSON.stringify(sim.newState(0)));
  delete old.res;
  old.best.goby = 3;
  const kept = JSON.stringify(old);
  const state = restoreState(old, 0);
  assert.strictEqual(JSON.stringify(old), kept, 'what was stored is untouched');
  assert.deepStrictEqual(state.res, R.newResidents());
  const back = new Session(state, seeded());
  assert.ok(typesOf(back.advance(1)).includes('eggLaid'));
  // and a save with residents in it reads back as it was, its input untouched
  const saved = JSON.parse(JSON.stringify(back.state));
  saved.res.list[0].name = 'Pip\u0007';
  const text = JSON.stringify(saved);
  const read = restoreState(saved, 0);
  assert.strictEqual(JSON.stringify(saved), text);
  assert.strictEqual(read.res.list[0].name, 'Pip');
  assert.strictEqual(read.res.list[0].form, 'rivetroe');
}

// hatching by a press, the ready news told once, and the next place opened at the first Crest
{
  const session = nesting();
  pass(session, 1);
  const egg = session.residents()[0];
  assert.ok(session.petResident('r0'));
  assert.ok(!session.petResident('r0'), 'a hand rests first');
  egg.growth = R.HATCH_SECONDS - 1;
  const ready = pass(session, 3).filter(e => e.type === 'residentReady');
  assert.deepStrictEqual(ready, [{type: 'residentReady', uid: 'r0'}]);
  assert.strictEqual(session.moltResident('r0', 'scutlet'), null);
  assert.deepStrictEqual(session.moltResident('r0', 'rivetroe'), {
    uid: 'r0',
    from: 'rivetroe',
    to: 'scutlet',
  });
  assert.strictEqual(session.moltResident('r0', 'rivetroe'), null, 'once');
  // a pet that makes an egg ready is told with the next news
  const warm = nesting();
  pass(warm, 1);
  warm.residents()[0].growth = R.HATCH_SECONDS - 5;
  warm.petResident('r0');
  assert.ok(typesOf(warm.advance(0.01)).includes('residentReady'));
  // the first to reach the Crest opens a place, and an egg comes to it
  const resident = session.residents()[0];
  resident.form = 'bladefin';
  resident.growth = 0;
  session.state.res.top = 2;
  resident.form = 'finling';
  resident.growth = R.GROWTH[2];
  session.moltResident('r0', 'finling');
  const opened = pass(session, 1);
  assert.ok(opened.some(e => e.type === 'slotOpened' && e.slots === 2));
  assert.ok(opened.some(e => e.type === 'eggLaid' && e.uid === 'r1'));
  // with the switch on, a ready one molts by itself, and is told so
  session.setAutoMolt(true);
  session.residents()[1].growth = R.HATCH_SECONDS;
  const auto = pass(session, 1).find(e => e.type === 'residentMolted');
  assert.deepStrictEqual(auto, {
    type: 'residentMolted',
    uid: 'r1',
    from: 'rivetroe',
    to: 'scutlet',
    isAuto: true,
  });
}

// a resident with nothing to eat falls asleep, and is told of once; food wakes it
{
  const session = nesting();
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
  const asleep = typesOf(pass(session, 3)).filter(t => t === 'residentAsleep');
  assert.deepStrictEqual(asleep, ['residentAsleep']);
  // the same pool taken up again, as a load or a restore, does not tell it twice
  const again = fresh();
  again.adopt(restoreState(JSON.parse(JSON.stringify(session.state)), 0));
  assert.ok(!typesOf(pass(again, 2)).includes('residentAsleep'));
  // (a kind the pool has no more of than it may show is left be)
  session.state.counts.barnacle = R.SPARE;
  assert.ok(R.isAsleep(session.state, resident));
  session.state.counts.barnacle = R.SPARE + 4;
  resident.mealIn = 1;
  const woke = pass(session, 2);
  assert.ok(woke.some(e => e.type === 'residentAte' && e.id === 'barnacle'));
  assert.strictEqual(
    session.state.counts.barnacle,
    R.SPARE + 3,
    'the pool has one fewer',
  );
  // and a pet, a feeding by hand
  assert.strictEqual(session.feedResident('r0'), 'barnacle');
  assert.strictEqual(session.feedResident('r0'), null);
  assert.ok(session.setResidentDiet('r0', 'fish'));
  assert.ok(!session.setResidentDiet('r0', 'coral'));
  assert.ok(session.setResidentPortion('r0', 'lean'));
  assert.ok(session.renameResident('r0', 'Wave'));
  assert.strictEqual(session.residents()[0].name, 'Wave');
  assert.ok(!session.releaseResident('r0', 'scutlet'), 'not yet grown');
}

// what the player does by hand counts for the residents; what the current does, not
{
  const session = nesting();
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'halberd';
  const drift = {x: 0.5, p: 0.1, span: 8};
  session.drifts.push(drift);
  session.collectDrift(drift);
  assert.strictEqual(resident.gauge.bubbles, 1);
  const carried = {x: 0.5, p: 0.1, span: 8};
  session.drifts.push(carried);
  session.collectDrift(carried, sim.AUTO_SHARE);
  assert.strictEqual(resident.gauge.bubbles, 1);
  // Claude's work stirs the water, and a bubble caught then counts double
  session.bringBack({drifts: [], visitor: null, stirsLeft: 10});
  assert.strictEqual(session.stir(2), 2);
  assert.ok(R.isStirred(session.state));
  const stirred = {x: 0.5, p: 0.1, span: 8};
  session.drifts.push(stirred);
  session.collectDrift(stirred);
  assert.strictEqual(resident.gauge.bubbles, 1 + R.STIRRED_BUBBLE);
  // tending ten times at once counts ten
  session.state.counts.algae = 30;
  session.state.n = 1e12;
  assert.strictEqual(session.tend(10), 10);
  assert.strictEqual(resident.gauge.tends, 10);
  // a spring tide is lived through, and the resident stays as it was
  session.state.life = sim.lifeFor(25);
  const before = JSON.parse(JSON.stringify(resident));
  assert.ok(session.springTide() > 0);
  const after = session.residents()[0];
  assert.strictEqual(after.gauge.springs, 1);
  assert.deepStrictEqual({...after, gauge: before.gauge}, before);
  assert.strictEqual(
    sim.total(session.state),
    0,
    'the tide took the creatures',
  );
}

// time away: the residents eat in part of it, and that is told
{
  const session = nesting();
  session.state.counts.algae = 10;
  session.state.counts.barnacle = 500;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
  resident.mealIn = 1;
  const back = session.welcomeBack(3600);
  const meals = Math.ceil((3600 * R.AWAY_RATE - 1) / R.MEAL_SECONDS[1]);
  assert.strictEqual(back.ate, meals);
  assert.strictEqual(session.state.counts.barnacle, 500 - meals);
  const lines = presentTimeAway(t, back).lines;
  assert.strictEqual(lines[lines.length - 1], t('backAte', meals));
  const zh = makeTranslator(() => 'zh');
  assert.ok(presentTimeAway(zh, back).lines.pop().includes('住民'));
  // a short absence simply passes, the egg warming with it
  const short = nesting();
  pass(short, 1);
  short.welcomeBack(30);
  assert.ok(short.residents()[0].growth >= 30);
}

// one made ready while away is told on the return; a pool that made nothing still tells what was eaten
{
  const session = nesting();
  session.state.counts.algae = 10;
  session.state.counts.barnacle = 500;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
  resident.growth = R.GROWTH[1] - 2;
  resident.mealIn = 1;
  session.welcomeBack(3600);
  assert.ok(R.isReady(resident));
  const told = session.advance(0.1).filter(e => e.type === 'residentReady');
  assert.deepStrictEqual(
    told.map(e => e.uid),
    [resident.uid],
  );
  assert.strictEqual(readyNews(t, resident), t('toastReady', 'Pip'));
  const ateOnly = {gained: 0, minutes: 0, awayMinutes: 0, ate: 3};
  assert.deepStrictEqual(presentTimeAway(t, ateOnly), {
    title: t('backTitle'),
    lines: [t('backAte', 3)],
  });
  assert.strictEqual(presentTimeAway(t, {...ateOnly, ate: 0}), null);
}

// what is told of a hatching and of a molt, the same wherever the game is played
{
  const resident = {uid: 'r0', form: 'pincerpage', name: 0};
  assert.strictEqual(
    moltNews(t, resident, 'rivetroe', 'scutlet'),
    t('toastHatch', 'Pip'),
  );
  assert.strictEqual(
    moltNews(t, resident, 'scutlet', 'pincerpage'),
    t('toastMolt', 'Pip', t('rf_pincerpage'), t('why_scutlet_pincerpage')),
  );
}

// the residents' page: what each card says, at every stage
{
  const session = nesting();
  const nest = () => presentNest(session, t);
  assert.ok(!nest().isShown, 'nothing until the first egg');
  pass(session, 1);
  let card = nest().residents[0];
  assert.ok(nest().isShown);
  assert.strictEqual(nest().slots, t('resSlots', 1, 1));
  assert.strictEqual(nest().slotNext, t('resSlotNext', t('stage_crest')));
  assert.strictEqual(nest().gift, '');
  assert.strictEqual(card.name, 'Pip');
  assert.strictEqual(card.nextName, 1);
  assert.strictEqual(card.will, t('willBecomeEgg', 'Scutlet'));
  assert.strictEqual(card.stageLine, 'Slack Water · Rivetroe · 1/6');
  assert.ok(card.status.startsWith('Warming: '));
  assert.ok(!card.feed.isShown && !card.molt.can);
  assert.strictEqual(card.molt.text, t('resHatch'));
  session.petResident('r0');
  card = nest().residents[0];
  assert.ok(!card.pet.can);
  assert.strictEqual(card.pet.text, t('resPetWait', '60s'));
  const resident = session.residents()[0];
  const look = (form, gauge = {}) => {
    Object.assign(resident, {form, growth: 0});
    Object.assign(resident.gauge, gauge);
    return nest().residents[0];
  };
  card = look('scutlet', {shell: 4, fish: 2});
  assert.strictEqual(card.will, t('willBecome', 'Pincer Page'));
  assert.strictEqual(card.gauge, 'Eaten: shelled 4 · fish 2');
  assert.strictEqual(
    card.fork,
    'More shelled creatures: Pincer Page · more fish: Finling Squire',
  );
  assert.ok(
    card.how.startsWith(t('howDiet')) && card.how.endsWith(t('gaugeTie')),
  );
  assert.strictEqual(card.status, t('resStatusAsleep'));
  assert.ok(card.isAsleep);
  assert.strictEqual(card.feed.text, t('resFeedNone'));
  assert.strictEqual(nest().gift, t('resGift', 1));
  card = look('pincerpage', {care: 3});
  assert.strictEqual(card.gauge, `Cared for by hand: 3/${R.CARE_MARK}`);
  assert.strictEqual(
    card.fork,
    `${R.CARE_MARK} or more: Bulwark Crab · fewer: Lance Prawn`,
  );
  assert.strictEqual(card.will, t('willBecome', 'Lance Prawn'));
  assert.strictEqual(card.how, t('howCare'));
  card = look('finling', {full: 1, lean: 2});
  assert.strictEqual(card.gauge, 'Meals: full 1 · lean 2');
  assert.strictEqual(card.will, t('willBecome', 'Lance Prawn'));
  card = look('bulwark');
  assert.strictEqual(card.will, t('gaugeNone', 'Castellan Crab'));
  assert.strictEqual(card.gauge + card.fork + card.how, '');
  card = look('castellan', {tends: R.TEND_MARK});
  assert.strictEqual(
    card.gauge,
    `Shores tended: ${R.TEND_MARK}/${R.TEND_MARK}`,
  );
  assert.strictEqual(card.will, t('willBecome', 'Reefwall Colossus'));
  card = look('halberd', {bubbles: 7});
  assert.strictEqual(card.gauge, `Bubbles caught by hand: 7/${R.BUBBLE_MARK}`);
  assert.strictEqual(card.how, t('howBubbles'));
  session.state.res.stirLeft = 10;
  assert.strictEqual(nest().stirred, t('resStirred'));
  card = look('sabre');
  assert.strictEqual(
    card.gauge,
    `Spring tides lived through: 0/${R.SPRING_MARK}`,
  );
  assert.strictEqual(card.will, t('willBecome', 'Deeplight Warden'));
  card = look('deeplight');
  assert.strictEqual(card.will, '');
  assert.strictEqual(card.status, t('resStatusFinal'));
  assert.ok(card.canRelease && !card.feed.isShown);
  assert.strictEqual(card.releaseAsk, t('resReleaseAsk', 'Pip'));
  assert.ok(card.route.startsWith('Rivetroe'));
  // a ready one can be molted, and feeding stops
  session.state.counts.barnacle = R.SPARE + 9;
  card = look('scutlet', {shell: 9});
  assert.ok(card.feed.can && !card.isAsleep);
  // with none of its own food to spare it makes do with the other, and the card says so
  session.state.counts.barnacle = R.SPARE;
  session.state.counts.goby = R.SPARE + 1;
  card = look('scutlet', {shell: 9});
  assert.strictEqual(
    card.status,
    t('resStatusMakingDo', 'Goby', 'shelled creatures'),
  );
  assert.ok(card.feed.can && !card.isAsleep);
  session.state.counts.goby = 0;
  session.state.counts.barnacle = R.SPARE + 9;
  resident.growth = R.GROWTH[1];
  card = nest().residents[0];
  assert.ok(card.molt.can && !card.feed.can && card.isReady);
  assert.strictEqual(card.status, t('resStatusReady'));
  assert.strictEqual(nest().auto.text, t('resAutoOff'));
  // the same in Chinese
  const zh = makeTranslator(() => 'zh');
  assert.strictEqual(
    presentNest(session, zh).residents[0].will,
    '照這樣養，牠會變成鉗侍。',
  );
  // the book's page of forms: only those seen are named
  const forms = presentForms(session.state, t);
  assert.strictEqual(forms.forms.length, 16);
  assert.strictEqual(forms.forms[0].name, 'Rivetroe');
  assert.strictEqual(forms.forms[15].name, t('formUnseen'));
  assert.strictEqual(forms.head, t('formsHead', 1, 16));
  // and the hud carries the page
  assert.deepStrictEqual(presentHud(session, t, 1).nest, nest());
}

// the next step: a resident ready to molt comes before the pearls; one asleep is told what to buy
{
  const session = nesting();
  session.state.counts.algae = 30;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.growth = R.HATCH_SECONDS;
  session.state.pearls = 20;
  assert.strictEqual(presentNextStep(session, t), t('nextHatch', 'Pip'));
  Object.assign(resident, {form: 'pincerpage', growth: R.GROWTH[2]});
  assert.strictEqual(
    presentNextStep(session, t),
    t('nextMolt', 'Pip', 'Lance Prawn'),
  );
  // asleep: the cheapest shelled creature to be had here is named
  session.state.pearls = 0;
  resident.growth = 0;
  assert.strictEqual(
    presentNextStep(session, t),
    t('nextAsleepBuy', 'Pip', 'Barnacle', R.SPARE),
  );
  // a kind the pool holds no more of than it shows is not food, and the line stays
  session.state.counts.goby = R.SPARE;
  session.state.counts.snail = 0;
  assert.strictEqual(
    presentNextStep(session, t),
    t('nextAsleepBuy', 'Pip', 'Barnacle', R.SPARE),
  );
  // with fish to spare it makes do, and is not asleep
  session.state.counts.goby = R.SPARE + 1;
  assert.ok(!presentNextStep(session, t).includes('asleep'));
  session.state.counts.goby = 1;
  // food that is weeks away is not named: on a young reef a fish eater's nearest fish is the
  // clownfish, and what is named is the shelled kind it would make do with meanwhile
  const state = session.state;
  state.habs = {reef: true};
  session.goTo('reef', 0);
  Object.assign(state.counts, {coral: 40, urchin: 6, shrimp: 4});
  state.level = 3;
  resident.diet = 'fish';
  state.n = 1e9;
  assert.ok(R.isAsleep(state, resident) && sim.unlocked(state, 'clown'));
  assert.ok(sim.secondsToGather(state, sim.price(state, 'clown')) > 86400);
  assert.ok(session.canFollow());
  const line = presentNextStep(session, t, 0);
  assert.strictEqual(line, t('nextAsleepBuy', 'Pip', 'Sea urchin', R.SPARE));
  // and with those to spare it eats them and sleeps no more
  state.counts.urchin = R.SPARE + 1;
  assert.ok(R.isMakingDo(state, resident));
  assert.ok(!presentNextStep(session, t, 0).includes('asleep'));
  state.counts.urchin = 6;
  // with nothing to buy it is the wait that is told, and never a clownfish to save weeks for
  state.n = 0;
  assert.ok(!presentNextStep(session, t, 0).includes('Clownfish'));
  // once one is within reach it is named
  state.n = sim.price(state, 'clown');
  assert.strictEqual(
    presentNextStep(session, t, 0),
    t('nextAsleepBuy', 'Pip', 'Clownfish', R.SPARE),
  );
  for (const key of [
    'nextHatch',
    'nextMolt',
    'nextAsleepBuy',
    'nextAsleepWait',
  ]) {
    assert.ok(TEXT.zh[key] && TEXT.en[key], key);
  }
}

// every word is in both languages, and the word for residents is theirs alone
{
  const en = Object.keys(TEXT.en).sort();
  const zh = Object.keys(TEXT.zh).sort();
  assert.deepStrictEqual(en, zh);
  assert.ok(!TEXT.zh.toastNew.includes('住民'));
  for (const form of R.FORMS) {
    for (const key of ['rf_', 'rd_']) {
      assert.ok(
        TEXT.en[key + form.id] && TEXT.zh[key + form.id],
        key + form.id,
      );
    }
    for (const from of form.from) {
      assert.ok(TEXT.en[`why_${from}_${form.id}`], `why_${from}_${form.id}`);
    }
  }
  for (let n = 0; n < R.NAMES; n++) {
    assert.ok(TEXT.en['resName' + n] && TEXT.zh['resName' + n]);
  }
  for (const stage of R.STAGES) {
    assert.ok(TEXT.en['stage_' + stage] && TEXT.zh['stage_' + stage]);
  }
}

// the stage's cast key holds still for the scenery and moves for a creature
{
  const session = nesting();
  session.state.counts.algae = 10;
  pass(session, 1);
  session.keepTime(hourAt(12), 0);
  const cast = castKey(session);
  const picture = pictureKey(session, true);
  session.state.bloom = 1;
  assert.ok(!sim.isHighTide(session.state) && !session.isNight());
  let nightAndHigh = hourAt(23);
  while (!sim.isHighTide({...session.state, wall: nightAndHigh})) {
    nightAndHigh += 864e5;
  }
  session.keepTime(nightAndHigh, 0);
  assert.ok(sim.isHighTide(session.state) && session.isNight());
  assert.notStrictEqual(pictureKey(session, true), picture);
  assert.strictEqual(castKey(session), cast, 'the bloom, the tide, the night');
  // the first pearl brings the oyster, which is in the picture; more do not
  session.state.pearls = 3;
  const withOyster = castKey(session);
  assert.notStrictEqual(withOyster, cast, 'the oyster');
  session.state.pearls = 5;
  assert.strictEqual(castKey(session), withOyster, 'more pearls');
  session.state.counts.barnacle = 3;
  assert.notStrictEqual(castKey(session), withOyster, 'a barnacle more');
  // an egg's warmth is in the pane's picture, and not in the stage's cast:
  // its cracks wait for the next picture, or for the egg to hatch
  const egg = session.residents()[0];
  assert.ok(R.isEgg(egg), 'an egg');
  const cold = [castKey(session), pictureKey(session, true)];
  egg.growth = R.need(egg) * 0.6;
  assert.strictEqual(castKey(session), cold[0], 'a warmer egg');
  assert.notStrictEqual(pictureKey(session, true), cold[1]);
  egg.growth = R.need(egg);
  assert.notStrictEqual(castKey(session), cold[0], 'an egg ready to hatch');
}

// a cast is thinned where kinds are shown fewer and nothing else has changed
{
  const session = fresh();
  Object.assign(session.state.counts, {algae: 12, barnacle: 6, snail: 3});
  const keyOf = counts => {
    Object.assign(session.state.counts, counts);
    return castKey(session);
  };
  const full = keyOf({});
  assert.strictEqual(isThinned(full, full), false, 'the same');
  const fewer = keyOf({barnacle: 5, snail: 2});
  assert.strictEqual(isThinned(full, fewer), true, 'two kinds fewer');
  assert.strictEqual(isThinned(fewer, full), false, 'more');
  assert.strictEqual(
    isThinned(full, keyOf({barnacle: 5, snail: 4})),
    false,
    'one fewer, one more',
  );
  assert.strictEqual(
    isThinned(full, keyOf({barnacle: 6, snail: 0})),
    false,
    'a kind gone',
  );
  session.state.pearls = 1;
  assert.strictEqual(
    isThinned(full, keyOf({barnacle: 5, snail: 3})),
    false,
    'fewer, and the oyster come',
  );
  session.state.pearls = 0;
  // fewer, and a kind gone hungry with it
  session.state.counts.algae = 12;
  const hungry = keyOf({algae: 1, barnacle: 6, snail: 3});
  assert.ok(hungry.includes('-'), 'a kind looks hungry');
  assert.strictEqual(isThinned(full, hungry), false, 'a kind looks different');
}

// the kind whose want is shown holds while it is still hungry, until another
// is hungrier by a margin
{
  const session = fresh();
  assert.strictEqual(wantsIn(session), '', 'nobody is hungry');
  const fedOf = id => sim.rates(session.state).per[id].fed;
  // two kinds that eat, the second a little the hungrier
  Object.assign(session.state.counts, {algae: 40, barnacle: 30});
  const eaters = sim.SPECIES.filter(
    species => species.eats && sim.speciesOf(session.state).includes(species),
  );
  const [one, other] = eaters;
  session.state.counts[one.id] = 1;
  session.state.counts[other.id] = 1;
  const hungriest = () => {
    const wants = wantsOf(session.state, sim.rates(session.state));
    return wants === null ? '' : wants.id;
  };
  // crowd each until it goes hungry
  for (let n = 1; n < 400 && fedOf(one.id) >= 0.9; n++) {
    session.state.counts[one.id] = n;
  }
  assert.ok(fedOf(one.id) < 0.999, 'the first goes hungry');
  const shown = wantsIn(session);
  assert.strictEqual(shown, hungriest(), 'unless one was shown, the hungriest');
  assert.strictEqual(wantsIn(session, shown), shown);
  // whoever is the hungriest, one shown and nearly as hungry is kept
  for (const kind of eaters) {
    const kept = wantsIn(session, kind.id);
    const isHungry =
      session.state.counts[kind.id] > 0 && fedOf(kind.id) < 0.999;
    if (!isHungry) {
      assert.strictEqual(kept, hungriest(), kind.id + ' is not hungry');
    } else if (fedOf(hungriest()) > fedOf(kind.id) - 0.05) {
      assert.strictEqual(kept, kind.id, kind.id + ' is kept');
    } else {
      assert.strictEqual(kept, hungriest(), kind.id + ' gives way');
    }
  }
  assert.strictEqual(wantsIn(session, 'nobody'), hungriest());
}

// the picture of the pool changes as a resident molts, sleeps or is ready; its portrait is an SVG
{
  const session = nesting();
  session.state.counts.algae = 10;
  pass(session, 1);
  const resident = session.residents()[0];
  const keys = new Set([pictureKey(session)]);
  resident.growth = R.HATCH_SECONDS;
  keys.add(pictureKey(session));
  session.moltResident('r0', 'rivetroe');
  keys.add(pictureKey(session));
  session.state.counts.barnacle = 3;
  keys.add(pictureKey(session));
  resident.growth = R.GROWTH[1];
  keys.add(pictureKey(session));
  assert.strictEqual(keys.size, 5);
  const picture = poolPicture(session, {
    width: 640,
    height: 400,
    time: 3,
    limit: 120000,
  });
  assert.ok(picture.includes('r-scutlet'));
  const icon = residentIcon('scutlet', 80, true);
  assert.ok(icon.startsWith('<svg') && icon.endsWith('</svg>'));
}

// every form is drawn with only what the Claude pane's context can do
{
  const SETTABLE = new Set([
    'fillStyle',
    'strokeStyle',
    'lineWidth',
    'lineCap',
    'lineJoin',
    'globalAlpha',
    'globalCompositeOperation',
    'font',
  ]);
  const strict = () =>
    new Proxy(new SvgContext(), {
      get(target, key) {
        if (typeof key === 'string' && !(key in target)) {
          throw new Error('the pane cannot ' + key);
        }
        const value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
      },
      set(target, key, value) {
        if (!SETTABLE.has(key)) {
          throw new Error('the pane cannot set ' + String(key));
        }
        target[key] = value;
        return true;
      },
    });
  for (const form of R.FORMS) {
    assert.ok(RA.RESIDENT_DRAW[form.id], form.id);
    assert.ok(RA.RESIDENT_SCALE[form.id] > 0, form.id);
    assert.ok(RA.RESIDENT_ICON_AT[form.id], form.id);
    for (const mood of [1, 0]) {
      RA.putResident(strict(), form.id, 10, 10, 1, -1, 2, 0.3, mood, true, 1);
      RA.residentIcon88(strict(), form.id, mood);
    }
  }
  for (let stage = 1; stage <= 4; stage++) {
    RA.drawMoltShell(strict(), 1, 0.4, stage, 0.5);
  }
  RA.drawEggCracks(strict(), 1, 0.4, 0.8);
}

// the pool keeps the player's time: whoever runs it lets time pass and then hands the moment in
{
  const session = new Session(sim.newState(hourAt(9)), seeded());
  session.state.counts.algae = 10;
  assert.strictEqual(session.state.zone, 0);
  // run by itself, a pool's moment moves with the time that passes
  session.advance(2.5);
  assert.strictEqual(session.state.wall, hourAt(9) + 2500);
  // handed the moment, it is there, in the player's zone: the wall is `now`, not `now` and the step
  session.keepTime(hourAt(9) + 2600, 480);
  assert.strictEqual(session.state.wall, hourAt(9) + 2600);
  assert.strictEqual(session.state.zone, 480);
  session.advance(0.5);
  session.keepTime(hourAt(9) + 3100, 480);
  assert.strictEqual(session.state.wall, hourAt(9) + 3100);
  // time away ends exactly as far on as it was long, paid or not, short or long
  for (const seconds of [0, 12.5, 59, 60, 3600, 5 * 86400]) {
    for (const lives of [0, 10]) {
      const away = new Session(sim.newState(hourAt(9)), seeded());
      away.state.counts.algae = lives;
      away.welcomeBack(seconds);
      assert.strictEqual(away.state.wall, hourAt(9) + seconds * 1000);
    }
  }
  const back = new Session(sim.newState(hourAt(9)), seeded());
  back.welcomeBack(-50);
  assert.strictEqual(back.state.wall, hourAt(9), 'a clock set back');
}

// the jellyfish is in the lot only by real night, half past six in the evening to a quarter past five
// by the player's own clock: when the pool looks dark and when it may come are one rule
{
  /** Everybody who can be drawn at an hour of the player's clock. */
  const lotAt = (hour, zone = 0, at = hourAt(hour, zone)) => {
    const ids = new Set();
    for (let lot = 0; lot < 1; lot += 1 / 512) {
      const session = new Session(sim.newState(0), () => lot);
      session.keepTime(at, zone);
      assert.strictEqual(
        session.isNight(),
        clock.isNight(clock.dayS(at, zone)),
      );
      ids.add(session.callVisitor().id);
    }
    return ids;
  };
  const everybody = sim.VISITORS.map(v => v.id);
  const byDay = everybody.filter(id => id !== 'jelly');
  assert.deepStrictEqual([...lotAt(12)].sort(), [...byDay].sort());
  assert.ok(!lotAt(18 + 29 / 60).has('jelly'));
  assert.ok(lotAt(18 + 31 / 60).has('jelly'));
  assert.deepStrictEqual([...lotAt(23)].sort(), [...everybody].sort());
  assert.ok(lotAt(0).has('jelly'));
  assert.ok(lotAt(5 + 14 / 60).has('jelly'));
  assert.ok(!lotAt(5 + 16 / 60).has('jelly'));
  assert.ok(!lotAt(9).has('jelly'));
  // by the player's clock, not UTC's: the same hours in Taipei and in New York
  for (const zone of [480, -300, 345]) {
    assert.ok(!lotAt(18 + 29 / 60, zone).has('jelly'), 'evening in ' + zone);
    assert.ok(lotAt(18 + 31 / 60, zone).has('jelly'), 'night in ' + zone);
    assert.ok(!lotAt(5 + 16 / 60, zone).has('jelly'), 'morning in ' + zone);
  }
  // and the same moment is night for one player and day for another
  assert.ok(!lotAt(0, 0, hourAt(12)).has('jelly'));
  assert.ok(lotAt(0, 600, hourAt(12)).has('jelly'));
  // nobody comes during time away, night or not
  const away = new Session(sim.newState(hourAt(20)), () => 0.8);
  away.state.counts.algae = 20;
  away.welcomeBack(4 * 3600);
  assert.ok(away.isNight());
  assert.strictEqual(away.visitor, null);
  assert.deepStrictEqual(away.state.visits, {});
}

// bubbles come in all waters, thinner off the good time, and over a whole tide as many as when they
// came in the good time only
{
  /** The bubbles of one tide on a shore, counted in its good time and out. */
  const bubbles = (hab, from) => {
    const session = new Session(sim.newState(tideAt(from, 3)), () => 0.5);
    session.state.hab = hab;
    const count = {good: 0, other: 0};
    for (let s = 0; s < clock.TIDE_S; s++) {
      const isGood = sim.isHighTide(session.state);
      for (const event of session.advance(1)) {
        if (event.type === 'driftSpawned') {
          count[isGood ? 'good' : 'other']++;
        }
      }
    }
    return count;
  };
  // the pool: one every 10 seconds at high water and every 20 otherwise, where it was every 5 at high
  // water only
  const pool = bubbles('tide', 2 / 3);
  assert.ok(Math.abs(pool.other - (clock.TIDE_S * 2) / 3 / 20) <= 2, 'low');
  assert.ok(Math.abs(pool.good - clock.TIDE_S / 3 / 10) <= 2, 'high');
  assert.ok(Math.abs(pool.good + pool.other - clock.TIDE_S / 3 / 5) <= 2);
  // the reef: every 30 seconds in its good time and every 75 out of it, where it was every 20 in its
  // good time only
  const reef = bubbles('reef', 0.725);
  assert.ok(Math.abs(reef.other - (clock.TIDE_S * 0.55) / 75) <= 2, 'off');
  assert.ok(Math.abs(reef.good - (clock.TIDE_S * 0.45) / 30) <= 2, 'on');
  const before = (clock.TIDE_S * 0.45) / 20;
  assert.ok(Math.abs(reef.good + reef.other - before) / before < 0.01);
  // at low water there is a bubble within moments of sitting down, as at high
  for (const phi of [0, 0.5]) {
    const session = new Session(sim.newState(tideAt(phi)), () => 0.5);
    const types = [];
    for (let s = 0; s < 3; s++) {
      types.push(...session.advance(1).map(event => event.type));
    }
    assert.ok(types.includes('driftSpawned'), 'at ' + phi);
    // and it is worth what the rules say at that moment
    const worth = sim.driftValue(session.state);
    assert.strictEqual(session.collectDrift(session.drifts[0]), worth);
  }
}

// the tide coming in is told when it turns while somebody watches, on either shore: not at the start
// of a sitting in high water, nor on a return to one
{
  const peaks = (session, seconds) =>
    pass(session, seconds).filter(event => event.type === 'peak').length;
  for (const [hab, from, until] of [
    ['tide', 1 / 3, 2 / 3],
    ['reef', 0.275, 0.725],
  ]) {
    const sitting = phi => {
      const session = new Session(sim.newState(tideAt(phi, 8)), seeded());
      session.state.hab = hab;
      session.adopt(session.state);
      return session;
    };
    // it turns while the pool is watched: told once, and not as it goes out
    const watched = sitting(from - 5 / clock.TIDE_S);
    assert.strictEqual(peaks(watched, 4), 0, hab);
    assert.strictEqual(peaks(watched, 4), 1, hab);
    assert.strictEqual(peaks(watched, 60), 0, hab);
    const ebb = sitting(until - 5 / clock.TIDE_S);
    assert.strictEqual(peaks(ebb, 60), 0, hab + ' going out');
    // a sitting begun in the good time has not seen it come
    assert.strictEqual(peaks(sitting((from + until) / 2), 5), 0, hab);
    // nor has one come back to it, after time away
    const back = sitting(from - 0.1);
    back.welcomeBack(0.2 * clock.TIDE_S);
    assert.ok(sim.isHighTide(back.state));
    assert.strictEqual(peaks(back, 5), 0, hab + ' on return');
    // nor one whose clock was moved on a minute or more with nobody watching
    const moved = sitting(from - 0.1);
    moved.keepTime(tideAt(from + 0.1, 8), 0);
    assert.ok(sim.isHighTide(moved.state));
    assert.strictEqual(peaks(moved, 5), 0, hab + ' on a moved clock');
    // a step of the clock shorter than that is watched: the turn in it is told
    const stepped = sitting(from - 20 / clock.TIDE_S);
    stepped.keepTime(tideAt(from, 8) + 20e3, 0);
    assert.ok(sim.isHighTide(stepped.state));
    assert.strictEqual(peaks(stepped, 1), 1, hab + ' in a step');
    // and gone out and come in again unseen, it is the next turn that is told
    const twice = sitting(from + 0.01);
    twice.keepTime(tideAt(from - 0.01, 9), 0);
    assert.strictEqual(peaks(twice, 5), 0);
    twice.keepTime(tideAt(from, 9) - 2000, 0);
    assert.strictEqual(peaks(twice, 5), 1);
  }
}

// a save from before the pool kept real time keeps all it held: its old clock goes, its tides stand,
// its deeds of counting tides are the same deeds under their new names, and a note says so once
{
  const before = nesting();
  Object.assign(before.state.counts, {algae: 40, barnacle: 9});
  Object.assign(before.state, {
    n: 1234,
    life: 5e6,
    level: 3,
    care: 2,
    shells: 7,
    pearls: 12,
    spent: 3,
    up: {tide: 1},
    best: {algae: 40, barnacle: 9, goby: 1},
    tides: 77,
    taps: 5,
    driftsHit: 6,
    blooms: 1,
    springs: 1,
    allTime: 9e6,
    visits: {hermit: 2},
    decor: [{id: 'carpet', x: 0.5, y: 0.5, f: 0}],
  });
  pass(before, 2);
  assert.strictEqual(before.residents().length, 1, 'with a resident');
  const leftAt = hourAt(9);
  const now = leftAt + 3 * 86400e3;
  // the shape of a save of those days: a tide clock in seconds, and no moment
  const old = JSON.parse(JSON.stringify(before.state));
  for (const key of ['wall', 'zone', 'tideN']) {
    delete old[key];
  }
  old.tideT = 4321.5;
  old.last = leftAt;
  // the deeds as they were named then: ten tides and fifty seen, not yet two hundred
  old.ach = {tides_10: true, tides_50: true, bloom_1: true};
  const asStored = JSON.stringify(old);
  const state = restoreState(old, now);
  assert.strictEqual(JSON.stringify(old), asStored, 'what was stored stays');
  assert.ok(!('tideT' in state));
  for (const key of [
    'n',
    'life',
    'counts',
    'level',
    'care',
    'shells',
    'pearls',
    'spent',
    'up',
    'best',
    'tides',
    'taps',
    'driftsHit',
    'blooms',
    'springs',
    'allTime',
    'visits',
    'decor',
    'res',
    'last',
  ]) {
    assert.deepStrictEqual(state[key], old[key], key);
  }
  // the deeds: earned then, earned now, each once
  assert.deepStrictEqual(Object.keys(state.ach).sort(), [
    'bloom_1',
    'tides_14',
    'tides_2',
  ]);
  assert.strictEqual(sim.achCount(state), sim.achCount(old));
  assert.strictEqual(sim.rates(state).achMult, sim.rates(old).achMult);
  // it is at the moment it was left, and no high water of before is counted
  assert.strictEqual(state.wall, leftAt);
  assert.strictEqual(state.zone, 0);
  assert.strictEqual(state.tideN, clock.highsBegun(now));
  assert.deepStrictEqual(state.notes, ['noteRealTime']);
  const session = new Session(state, seeded());
  session.welcomeBack(secondsAway(state, now));
  session.keepTime(now, 480);
  assert.strictEqual(state.wall, now);
  assert.strictEqual(state.tides, 77, 'nothing for the three days away');
  // the note waits on a title screen, and is told once
  const title = session.advance(1, {encounters: false});
  assert.ok(!typesOf(title).includes('note'));
  assert.deepStrictEqual(state.notes, ['noteRealTime']);
  const told = [...title, ...pass(session, 3)];
  assert.deepStrictEqual(
    told.filter(event => event.type === 'note'),
    [{type: 'note', id: 'noteRealTime'}],
  );
  assert.ok(TEXT.en.noteRealTime && TEXT.zh.noteRealTime);
  assert.ok(!('notes' in state));
  assert.ok(!typesOf(pass(session, 3)).includes('note'));
  // old counts stand: 77 tides seen is past the month's deed, which was not earned at 200; the two
  // earned before are not earned again
  const deeds = told
    .filter(event => event.type === 'achievement')
    .map(event => event.achievement.id)
    .filter(id => id.startsWith('tides_'));
  assert.deepStrictEqual(deeds, ['tides_60']);
  // saved as it now is and read back, it is a save of these days: nothing to tell, nothing renamed
  const saved = JSON.parse(JSON.stringify(state));
  const again = restoreState(saved, now + 1000);
  assert.ok(!('notes' in again));
  assert.deepStrictEqual(again.ach, state.ach);
  assert.strictEqual(again.tides, 77);
  assert.strictEqual(again.tideN, state.tideN);
  assert.strictEqual(again.zone, 480);
  // a session begun before the change keeps what it does not know and saves its own tide clock beside
  // it: that goes, and is nothing to tell of a second time
  const byOld = restoreState({...saved, tideT: 0}, now + 1000);
  assert.ok(!('tideT' in byOld));
  assert.ok(!('notes' in byOld));
  assert.strictEqual(byOld.tideN, state.tideN);
  // an old save whose moment is ahead of the clock, which has been set back since, is counted no tide
  // for the way between
  {
    const ahead = restoreState({...old, last: now + 30 * 3600e3}, now);
    const back = new Session(ahead, seeded());
    back.welcomeBack(secondsAway(ahead, now));
    back.keepTime(now, 0);
    assert.strictEqual(ahead.tides, 77);
    back.keepTime(now + 30 * 3600e3, 0);
    assert.strictEqual(ahead.tides, 77);
  }
  // all three deeds earned then are all three now
  const all = restoreState(
    {...old, ach: {tides_10: true, tides_50: true, tides_200: true}},
    now,
  );
  assert.deepStrictEqual(Object.keys(all.ach).sort(), [
    'tides_14',
    'tides_2',
    'tides_60',
  ]);
  const earned = sim.checkAchievements(all).filter(a => a.kind === 'tides');
  assert.strictEqual(earned.length, 0, 'none of them twice');
  // a save read twice before it is told has one note, not two
  const twice = restoreState(
    {...saved, notes: ['noteRealTime'], tideT: 5},
    now,
  );
  assert.deepStrictEqual(twice.notes, ['noteRealTime']);
  // and a spring tide ridden before the note was told does not lose it
  assert.ok(sim.KEPT.includes('notes'));
}

// a save of these days is at the moment it was left, and is counted the high waters begun while away
{
  const leftAt = tideAt(0.1, 5000);
  const session = new Session(sim.newState(leftAt), seeded());
  session.state.counts.algae = 10;
  pass(session, 5);
  session.keepTime(leftAt + 5000, -300);
  session.state.last = leftAt + 5000;
  const saved = JSON.parse(JSON.stringify(session.state));
  assert.ok(!('tideT' in saved));
  const now = leftAt + 3 * TIDE_MS + 5000;
  const state = restoreState(saved, now);
  assert.ok(!('notes' in state));
  assert.strictEqual(state.wall, leftAt + 5000);
  assert.strictEqual(state.zone, -300);
  assert.strictEqual(state.tides, 0);
  const back = new Session(state, seeded());
  const away = back.welcomeBack(secondsAway(state, now));
  assert.strictEqual(state.wall, now);
  assert.strictEqual(state.tides, 3);
  // which is all the tide did meanwhile: time away pays the still rate, whatever the water
  assert.strictEqual(away.gained, 20 * sim.OFFLINE_CAP * 0.5);
  back.keepTime(now, -300);
  assert.strictEqual(state.tides, 3);
}

// the painter lights the pool by the player's own clock, at the hours clock.js keeps, and draws the sea
// as high as it stands
{
  const poolAt = (hour, phi = 0) => ({
    ...sim.newState(0),
    ...clock.momentAt({hour, phi}),
  });
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  // the hour, how far into night, how much of dusk's or dawn's warmth
  for (const [hour, night, dusk] of [
    [6, 0, 0],
    [12, 0, 0],
    [16.75, 0, 0],
    [17.75, 0, 0.8],
    [18, 1 / 6, 1],
    [18.5, 0.5, 0.6],
    [19.25, 1, 0],
    [21, 1, 0],
    [2, 1, 0],
    [4.5, 1, 0],
    [5.25, 0.5, 0.75],
    [5.5, 1 / 3, 1],
  ]) {
    const sky = skyOf(poolAt(hour));
    assert.ok(near(sky.night, night), `night at ${hour}: ${sky.night}`);
    assert.ok(near(sky.dusk, dusk), `dusk at ${hour}: ${sky.dusk}`);
    assert.deepStrictEqual(
      sky.sun,
      clock.sunAt(clock.shareOfHour(hour) * clock.DAY_S),
    );
  }
  // the same hour is the same light at every tide, and in every zone
  assert.deepStrictEqual(skyOf(poolAt(21, 0.7)), skyOf(poolAt(21, 0.1)));
  assert.ok(
    near(skyOf({wall: hourAt(18, 480), zone: 480}).dusk, 1),
    'six in the evening in Taipei',
  );
  assert.ok(near(skyOf({wall: hourAt(18, -300), zone: -300}).dusk, 1));
  // the shower rides the rising tide and leaves its rainbow, by daylight only
  const [, rainFull, rainEasing] = clock.RAIN;
  const [, bowFull, bowGoes] = clock.BOW;
  const wet = (rainFull + rainEasing) / 2;
  const after = (bowFull + bowGoes) / 2;
  assert.strictEqual(skyOf(poolAt(12, wet)).rain, 1);
  assert.strictEqual(skyOf(poolAt(12, wet)).bow, 0);
  assert.strictEqual(skyOf(poolAt(12, after)).bow, 1);
  assert.strictEqual(skyOf(poolAt(12, after)).rain, 0);
  assert.strictEqual(skyOf(poolAt(12, 0.5)).rain, 0);
  assert.strictEqual(skyOf(poolAt(21, wet)).rain, 0, 'none over the stars');
  assert.strictEqual(skyOf(poolAt(21, after)).bow, 0);
  assert.ok(near(skyOf(poolAt(18.5, wet)).rain, 0.5), 'thinner as it darkens');
  // the water: the sea's own height on the pool, one height on the reef
  assert.strictEqual(tideLevelOf(poolAt(12, 0)), 0);
  assert.ok(near(tideLevelOf(poolAt(12, 0.25)), 0.5));
  assert.ok(near(tideLevelOf(poolAt(3, 0.5)), 1));
  assert.ok(near(tideLevelOf(poolAt(12, 1 / 3)), 0.75), 'high water begins');
  assert.ok(
    near(tideLevelOf(poolAt(12, 0.75)), 0.5),
    'and it falls as it rose',
  );
  for (const phi of [0, 0.25, 0.5]) {
    const reef = {...poolAt(12, phi), hab: 'reef'};
    assert.strictEqual(tideLevelOf(reef), STAGE.REEF_LEVEL);
  }
  // a pool handed with the clock of the old days is not lit by it
  assert.deepStrictEqual(skyOf({...poolAt(12), tideT: 270}), skyOf(poolAt(12)));
  // and so the picture: night's blue and its stars at nine in the evening, dusk's warmth at six, neither
  // at noon; the water higher at high water
  const pictureAt = (hour, phi) => {
    const session = new Session(poolAt(hour, phi), () => 0.5);
    session.state.counts.algae = 5;
    return poolPicture(session, {
      ...STAGE.PICTURE,
      isCalm: true,
      isStill: true,
      time: 700,
      limit: 400000,
    });
  };
  const noon = pictureAt(12, 0);
  const evening = pictureAt(18, 0);
  const dark = pictureAt(21, 0);
  const NIGHT = 'fill="#08103e';
  const DUSK = 'stop-color="#ff603c';
  assert.ok(!noon.includes(NIGHT) && !noon.includes(DUSK), 'noon is plain');
  assert.ok(evening.includes(DUSK) && evening.includes(NIGHT), 'dusk');
  assert.ok(dark.includes(NIGHT) && !dark.includes(DUSK), 'night');
  assert.notStrictEqual(pictureAt(12, 0.5), noon, 'the tide is in it');
  assert.notStrictEqual(pictureAt(12, 0.3), pictureAt(12, 0.5));
  // (no shower passes at either)
  assert.ok(pictureAt(12, 0.3) === pictureAt(12, 0.7), 'by its height');
}

// a still picture of the pool stands ten minutes for the light and the tide, and is painted again as a
// shower comes on
{
  const session = fresh();
  session.state.counts.algae = 5;
  // a second past noon, at high water
  const {wall, zone} = clock.momentAt({hour: 12 + 1 / 3600, phi: 0.5});
  const keyAt = ms => {
    session.keepTime(ms, zone);
    return pictureKey(session);
  };
  const noon = keyAt(wall);
  assert.strictEqual(keyAt(wall + 1000), noon);
  assert.strictEqual(keyAt(wall + 598e3), noon, 'ten minutes less a moment');
  assert.notStrictEqual(keyAt(wall + 600e3), noon, 'and ten minutes on');
  assert.strictEqual(keyAt(wall + 1198e3), keyAt(wall + 600e3));
  // a day and a half of it, the tide in and out three times, a minute at a time: one picture in ten
  // minutes, and four more each time a shower comes on and passes by daylight
  let paintings = 0;
  let last = '';
  let showers = 0;
  let wasWet = false;
  const minutes = 36 * 60;
  for (let minute = 0; minute < minutes; minute++) {
    const key = keyAt(wall + minute * 60e3);
    paintings += key === last ? 0 : 1;
    last = key;
    const isWet = skyOf(session.state).rain > 0.5;
    showers += isWet && !wasWet ? 1 : 0;
    wasWet = isWet;
  }
  assert.ok(showers >= 1, 'it rained');
  assert.ok(paintings >= minutes / 10, String(paintings));
  assert.ok(paintings <= minutes / 10 + 8 * showers, String(paintings));
  // the clock on the wall moved an hour on, the sea where it was: another picture
  const here = keyAt(wall);
  session.keepTime(wall, zone + 60);
  assert.notStrictEqual(pictureKey(session), here, 'summer time');
  // a shower coming on is seen within the ten minutes
  const dry = clock.momentAt({hour: 12 + 100 / 3600, phi: clock.RAIN[0]});
  session.keepTime(dry.wall, dry.zone);
  const before = pictureKey(session);
  const ramp = (clock.RAIN[1] - clock.RAIN[0]) * clock.TIDE_S;
  assert.ok(ramp < 300, 'it comes on in under five minutes');
  session.keepTime(dry.wall + 300e3, dry.zone);
  assert.notStrictEqual(pictureKey(session), before, 'the rain is in it');
}

// what the bar and the toasts say of the tide: hours and minutes, the shore's own good time and what it
// is worth, in both languages
{
  const zh = makeTranslator(() => 'zh');
  for (const [seconds, english, chinese] of [
    [0, 'under a minute', '不到 1 分鐘'],
    [59.9, 'under a minute', '不到 1 分鐘'],
    [60, '1 min', '1 分鐘'],
    [3599, '59 min', '59 分鐘'],
    [3600, '1 h 0 min', '1 小時 0 分'],
    [11520, '3 h 12 min', '3 小時 12 分'],
    [11579, '3 h 12 min', '3 小時 12 分'],
    [clock.TIDE_S, '12 h 25 min', '12 小時 25 分'],
  ]) {
    assert.strictEqual(presentSpan(t, seconds), english);
    assert.strictEqual(presentSpan(zh, seconds), chinese);
  }
  const [from, until] = clock.HIGH_WATER;
  const reef = sim.HABITATS.find(habitat => habitat.id === 'reef').good;
  /** The bar of a shore, the tide so many seconds short of a share of it. */
  const cycle = (hab, share, short, translator, tide = 0) => {
    const state = sim.newState(0);
    state.wall = tideAt(share, 39800) - short * 1000;
    state.hab = hab;
    state.up = {...state.up, tide};
    return presentHud(new Session(state, seeded()), translator, 1).cycle;
  };
  // low water on the pool, three hours and twelve and a half minutes before the tide is in
  const low = cycle('tide', from, 11550, t);
  assert.strictEqual(low.text, 'Low tide · high in 3 h 12 min');
  assert.ok(!low.isPeak);
  assert.strictEqual(
    cycle('tide', from, 11550, zh).text,
    '退潮 · 3 小時 12 分後漲潮',
  );
  assert.strictEqual(
    cycle('tide', from, 30, t).text,
    'Low tide · high in under a minute',
  );
  assert.strictEqual(
    cycle('tide', from, 30, zh).text,
    '退潮 · 不到 1 分鐘後漲潮',
  );
  // high water, and what it is worth with the pearl upgrade and without
  const high = cycle('tide', until, 2730, t);
  assert.strictEqual(high.text, 'High tide ×1.5 · 45 min left');
  assert.ok(high.isPeak && high.progress > 66 && high.progress <= 100);
  assert.strictEqual(
    cycle('tide', until, 2730, zh, 2).text,
    '漲潮 ×2 · 45 分鐘後退潮',
  );
  assert.strictEqual(
    cycle('tide', until, 2730, t, 1).text,
    'High tide ×1.75 · 45 min left',
  );
  // its last minute reads as a sentence in both languages, on both shores
  assert.strictEqual(
    cycle('tide', until, 30, t).text,
    'High tide ×1.5 · under a minute left',
  );
  assert.strictEqual(
    cycle('tide', until, 30, zh).text,
    '漲潮 ×1.5 · 不到 1 分鐘後退潮',
  );
  assert.strictEqual(
    cycle('reef', reef[1], 30, t).text,
    'High water on the reef ×1.5 · under a minute left',
  );
  assert.strictEqual(
    cycle('reef', reef[1], 30, zh).text,
    '珊瑚礁漲潮 ×1.5 · 不到 1 分鐘後退潮',
  );
  // the whole of the pool's high water is four hours and eight minutes
  assert.strictEqual(
    cycle('tide', from, -1, t).text,
    'High tide ×1.5 · 4 h 8 min left',
  );
  // the reef: the same sea, in for five hours and thirty-five minutes
  assert.strictEqual(
    cycle('reef', reef[0], -1, t).text,
    'High water on the reef ×1.5 · 5 h 35 min left',
  );
  assert.strictEqual(
    cycle('reef', reef[0], -1, zh).text,
    '珊瑚礁漲潮 ×1.5 · 5 小時 35 分後退潮',
  );
  assert.strictEqual(
    cycle('reef', reef[0], 3660, t).text,
    'Low water on the reef · high in 1 h 1 min',
  );
  assert.strictEqual(
    cycle('reef', reef[0], 3660, zh).text,
    '珊瑚礁退潮 · 1 小時 1 分後漲潮',
  );
  // the reef's bar ends with its good time, as the pool's does
  assert.ok(cycle('reef', reef[1], 60, t).progress >= 99);
  assert.ok(cycle('reef', reef[1], -60, t).progress <= 1);
  for (const language of ['en', 'zh']) {
    const text = TEXT[language];
    const say = makeTranslator(() => language);
    // nothing of the tide is told in seconds any more
    for (const key of ['low', 'high', 'reefLow', 'reefHigh']) {
      assert.ok(!/\{0\}\s*(s\b|秒)/.test(text[key]), key);
      assert.ok(text[key].includes('{0}'), key);
    }
    for (const key of ['high', 'reefHigh']) {
      assert.ok(text[key].includes('×{1}'), key);
    }
    for (const gone of ['sunny', 'dusk', 'toastSun']) {
      assert.ok(!(gone in text), gone);
    }
    // the toasts say what the tide is worth to this player
    assert.ok(say('toastHigh', 1.75).includes('×1.75'));
    assert.ok(say('toastReef', 2.5).includes('×2.5'));
    assert.ok(!/\{\d\}/.test(say('toastHigh', 1.5) + say('toastReef', 1.5)));
    // the deeds count high tides: a day of them, a week, a month
    const deeds = sim.ACHIEVEMENTS.filter(deed => deed.kind === 'tides');
    assert.deepStrictEqual(
      deeds.map(deed => deed.n),
      [2, 14, 60],
    );
    for (const deed of deeds) {
      assert.ok(say('ach_tides', deed.n).includes(String(deed.n)));
    }
  }
  assert.strictEqual(t('ach_tides', 14), 'Keep the pool through 14 high tides');
  assert.strictEqual(zh('ach_tides', 14), '陪潮池度過 14 次漲潮');
  // the jellyfish's hours are the hours the pool looks dark, as clock.js has them
  const dark = hour =>
    clock.isNight(clock.shareOfHour(hour) * clock.DAY_S + 1e-6);
  assert.ok(dark(18.5) && !dark(18.49), 'from half past six');
  assert.ok(dark(5.24) && !dark(5.25), 'to a quarter past five');
  assert.ok(/6:30 in the evening to 5:15 in the morning/.test(TEXT.en.g_jelly));
  assert.ok(/晚上 6 點半到清晨 5 點 15 分/.test(TEXT.zh.g_jelly));
  // the second shore is told as it is: the same tide, and no sun to wait for
  assert.ok(/shares the pool's tide/.test(TEXT.en.habBody));
  assert.ok(/共用同一道潮水/.test(TEXT.zh.habBody));
  assert.ok(!/sun|陽光|日照/.test(TEXT.en.habBody + TEXT.zh.habBody));
  assert.ok(/by your own clock/.test(TEXT.en.backdropSmooth));
  assert.ok(/依你當地時間/.test(TEXT.zh.backdropSmooth));
  // the note to a save from before says twice a day, as the tide comes
  assert.ok(Math.round(clock.DAY_S / clock.TIDE_S) === 2);
  assert.ok(/twice a day/.test(TEXT.en.noteRealTime));
  assert.ok(/一天漲落兩次/.test(TEXT.zh.noteRealTime));
}

// what to spend on is weighed against the wait for the best as the tide will make it, not as the moment
// would: the same pool with the same nutrients chooses otherwise by where the tide stands
{
  const poolAt = (counts, n, phi) => {
    const state = sim.newState(0);
    Object.assign(state.counts, counts);
    state.level = 6;
    state.up = {tide: 4};
    state.n = n;
    state.wall = tideAt(phi, 39800);
    return new Session(state, seeded());
  };
  const chosen = session =>
    bestSpending(session.state, sim.rates(session.state));
  const next = session => presentNextStep(session, t);
  const [from, until] = clock.HIGH_WATER;
  const tenSeconds = 10 / clock.TIDE_S;
  // a crab is the best there is, some way off; a barnacle is in reach and pays for itself in 22 s
  const few = {algae: 13, barnacle: 5, snail: 2};
  // at low water the crab is 41 s away: the barnacle has paid for itself by then, and is bought
  const atLow = poolAt(few, 11660, 0);
  assert.strictEqual(chosen(atLow).id, 'barnacle');
  assert.strictEqual(next(atLow), t('nextBuy', 'Barnacle', '242'));
  // ten seconds before the tide is in, the crab is 22 s away and nothing is worth buying meanwhile:
  // the moment's rate would still say 41 s, and buy the barnacle
  const beforeHigh = poolAt(few, 11660, from - tenSeconds);
  const still = sim.everyShore(beforeHigh.state);
  assert.ok((22000 - 11660) / still > 40, 'at the rate of the moment');
  assert.strictEqual(chosen(beforeHigh), null);
  assert.strictEqual(
    next(beforeHigh),
    t('nextSave', 'Crab', sim.fmt(22000), '23s'),
  );
  // and the other way: in the middle of high water the crab is 23 s away, and the algae that pay for
  // themselves in 36 s wait; ten seconds before the tide goes out it is 42 s away, and they are bought
  const more = {algae: 22, barnacle: 7, snail: 3};
  const atHigh = poolAt(more, 220, 0.5);
  assert.strictEqual(chosen(atHigh), null);
  assert.strictEqual(
    next(atHigh),
    t('nextSave', 'Crab', sim.fmt(22000), '23s'),
  );
  const beforeLow = poolAt(more, 220, until - tenSeconds);
  assert.strictEqual(chosen(beforeLow).id, 'algae');
  // the wait that is told is the same wait: with nothing in reach, low water's is longer than high's
  beforeLow.state.n = 200;
  assert.strictEqual(
    next(beforeLow),
    t('nextSave', 'Crab', sim.fmt(22000), '43s'),
  );
}

// a resident's meal, as the presenter tells it to every surface
{
  const {lead, hold, back, regrowAt, regrow, crumbs} = Meal.MEAL;
  // the way there and back: at home as it sets off, at its prey for the
  // bite, home again after; never past its prey by much on the way
  assert.strictEqual(Meal.reachAt(-lead - 1), 0);
  assert.strictEqual(Meal.reachAt(-lead), 0);
  assert.ok(Meal.reachAt(-lead * 0.8) < 0, 'it draws back first');
  assert.strictEqual(Meal.reachAt(0), 1);
  assert.strictEqual(Meal.reachAt(hold), 1);
  assert.strictEqual(Meal.reachAt(hold + back), 0);
  for (let t = -lead; t < Meal.TAIL; t += 0.01) {
    const reach = Meal.reachAt(t);
    assert.ok(reach > -0.2 && reach <= 1, `reach at ${t}`);
    assert.ok(Math.abs(Meal.reachAt(t + 0.01) - reach) < 0.04, 'no jump');
    assert.ok(Math.abs(Meal.chompAt(t) - 1) <= Meal.CHOMP);
  }
  assert.strictEqual(Meal.chompAt(-0.1), 1);
  assert.strictEqual(Meal.chompAt(hold), 1);
  assert.ok(Meal.chompAt(hold / (4 * Meal.CHOMPS)) > 1.1);
  // the prey: whole until the bite, gone at it, another grown where it was
  assert.strictEqual(Meal.preyAt(-0.01), 1);
  assert.strictEqual(Meal.preyAt(0), 0);
  assert.strictEqual(Meal.preyAt(regrowAt), 0);
  assert.strictEqual(Meal.preyAt(regrowAt + regrow), 1);
  assert.strictEqual(Meal.TAIL, regrowAt + regrow);
  assert.ok(hold + back <= Meal.TAIL && crumbs <= Meal.TAIL);
  // it faces its prey until the bite is done, turns for home through the
  // narrow and not at a stroke, then faces as it likes
  assert.strictEqual(Meal.facingAt(-1, -1), -1);
  assert.strictEqual(Meal.facingAt(hold, -1), -1);
  assert.strictEqual(Meal.facingAt(hold + Meal.TURN, -1), 1);
  assert.strictEqual(Meal.facingAt(hold + back - 0.01, 1), -1);
  assert.strictEqual(Meal.facingAt(hold + back, -1), null);
  assert.strictEqual(Meal.facingAt(hold + Meal.TURN / 2, 1), Meal.NARROWEST);
  for (let t = hold; t < hold + Meal.TURN; t += 0.01) {
    const turn = Meal.facingAt(t + 0.01, 1) - Meal.facingAt(t, 1);
    assert.ok(Math.abs(turn) <= 2 * Meal.NARROWEST + 1e-9, 'no flip');
  }
  assert.strictEqual(Meal.NARROWEST, STAGE.NARROWEST);
  // a swimmer rises as it goes; a walker crosses on the floor and hops:
  // up at its prey for the bite, down again soon after, and no jump in it
  assert.strictEqual(Meal.riseAt(-0.7, false), Meal.reachAt(-0.7));
  assert.strictEqual(Meal.riseAt(-Meal.HOP, true), 0);
  assert.strictEqual(Meal.riseAt(-lead, true), 0);
  assert.strictEqual(Meal.riseAt(0, true), 1);
  assert.strictEqual(Meal.riseAt(Meal.HOP, true), 0);
  assert.ok(Meal.HOP < hold && Meal.HOP < lead, 'it lands before it turns');
  for (let t = -lead; t < Meal.TAIL; t += 0.01) {
    const rise = Meal.riseAt(t, true);
    assert.ok(rise >= 0 && rise <= 1);
    assert.ok(Math.abs(Meal.riseAt(t + 0.01, true) - rise) < 0.05, 'no jump');
  }
  // crumbs: from the bite, out and up, smaller as they go, then gone
  assert.strictEqual(Meal.crumbAt(0, -0.1), null);
  assert.strictEqual(Meal.crumbAt(0, crumbs), null);
  for (let i = 0; i < Meal.CRUMBS; i++) {
    const early = Meal.crumbAt(i, 0.1);
    const late = Meal.crumbAt(i, crumbs - 0.1);
    assert.ok(late.y < early.y && late.size < early.size);
    assert.ok(Math.hypot(late.x, late.y) > Math.hypot(early.x, early.y));
  }

  // the meal a resident is at: none until it sets off, then the seconds to
  // the bite, and on through it as the pool's time passes
  const eating = () => {
    const session = fresh();
    const state = session.state;
    state.best.goby = 1;
    R.layEggs(state);
    state.res.top = 3;
    R.layEggs(state);
    const [walker, swimmer] = state.res.list;
    Object.assign(walker, {form: 'bulwark', mealIn: 7});
    Object.assign(swimmer, {form: 'finling', diet: 'fish', mealIn: 20});
    Object.assign(state.counts, {
      barnacle: R.SPARE + 5,
      snail: R.SPARE + 5,
      goby: R.SPARE + 5,
    });
    state.res.t = 100;
    return {session, state, walker, swimmer};
  };
  {
    const {state, walker, swimmer} = eating();
    assert.strictEqual(Meal.mealOf(state, walker), null);
    assert.deepStrictEqual(Meal.mealsNow(state), []);
    assert.deepStrictEqual(Meal.mealOf(state, walker, 6), {
      uid: 'r0',
      id: 'barnacle',
      t: -1,
      nth: 0,
      isByHand: false,
    });
    assert.strictEqual(Meal.mealOf(state, walker, 0, Infinity).t, -7);
    // a picture painted a little on from the pool's moment shows it as far
    // on, and a bite the pool's time has not yet passed to is shown bitten
    assert.strictEqual(Meal.mealOf(state, walker, 7.25).t, 0.25);
    R.tickResidents(state, 6.5);
    assert.strictEqual(Meal.mealOf(state, walker).t, -0.5);
    assert.strictEqual(Meal.mealOf(state, walker, 0.75).t, 0.25);
    // across the bite it goes on without a step: what was half a second off
    // is, a second later, half a second past
    R.tickResidents(state, 1);
    assert.deepStrictEqual(walker.ate, {
      id: 'barnacle',
      at: 107,
      isByHand: false,
    });
    const past = {
      uid: 'r0',
      id: 'barnacle',
      t: 0.5,
      nth: 0,
      isByHand: false,
    };
    assert.deepStrictEqual(Meal.mealOf(state, walker), past);
    assert.deepStrictEqual(
      Meal.mealsNow(state).map(meal => meal.uid),
      ['r0'],
    );
    // a surface told of the meals to come is told of the last of this one
    // first, and of the next, which is its second, once this is over
    assert.deepStrictEqual(Meal.mealOf(state, walker, 0, Infinity), past);
    assert.ok(
      Math.abs(
        Meal.mealOf(state, walker, Meal.TAIL - 0.6, Infinity).t -
          (Meal.TAIL - 0.1),
      ) < 1e-9,
    );
    const next = Meal.mealOf(state, walker, Meal.TAIL - 0.5, Infinity);
    assert.deepStrictEqual(
      [next.t, next.nth],
      [Meal.TAIL - 0.5 - walker.mealIn, 1],
    );
    R.tickResidents(state, Meal.TAIL);
    assert.strictEqual(Meal.mealOf(state, walker), null, 'done');
    // two at once: each its own
    walker.mealIn = 1;
    swimmer.mealIn = 1.5;
    assert.deepStrictEqual(
      Meal.mealsNow(state).map(meal => [meal.uid, meal.id, meal.t]),
      [
        ['r0', 'snail', -1],
        ['r1', 'goby', -1.5],
      ],
    );
    // asleep, ready, an egg, full grown: no meal
    state.counts.goby = 0;
    state.counts.barnacle = state.counts.snail = R.SPARE;
    assert.deepStrictEqual(Meal.mealsNow(state), []);
    assert.deepStrictEqual(Meal.mealPlan(state, 0, 1e4), []);
    state.counts.goby = 1e4;
    walker.growth = R.need(walker);
    swimmer.form = 'deeplight';
    assert.deepStrictEqual(Meal.mealsNow(state, 0, Infinity), []);
    assert.strictEqual(Meal.mealOf(state, {uid: 'x', form: 'rivetroe'}), null);
    assert.strictEqual(Meal.mealOf(state, {uid: 'x', form: 'unknown'}), null);
  }
  {
    // by hand: a bite where it is, at once, and no part of its own beat
    const {state, walker} = eating();
    assert.strictEqual(R.feedOne(state, 'r0'), 'barnacle');
    assert.deepStrictEqual(Meal.mealOf(state, walker), {
      uid: 'r0',
      id: 'barnacle',
      t: 0,
      nth: -1,
      isByHand: true,
    });
    assert.strictEqual(Meal.mealPlan(state, 0, 100)[0].first, 7);
    assert.strictEqual(Meal.mealPlan(state, 0, 100)[0].nth, 0, 'no meal');
  }
  {
    // the meals to come, for a picture that plays them by itself: the
    // first bite from the picture's moment, the beat, and how many keep it
    const {state, walker, swimmer} = eating();
    const plan = Meal.mealPlan(state, 0.5, 600);
    assert.deepStrictEqual(plan, [
      {
        uid: 'r0',
        ids: ['barnacle', 'snail'],
        first: 6.5,
        nth: 0,
        every: R.MEAL_SECONDS[3],
        meals: 2,
      },
      {
        uid: 'r1',
        ids: ['goby', 'goby', 'goby'],
        first: 19.5,
        nth: 0,
        every: R.MEAL_SECONDS[2],
        meals: 3,
      },
    ]);
    // kept lean, half as often
    swimmer.portion = 'lean';
    assert.strictEqual(
      Meal.mealPlan(state, 0, 600)[1].every,
      R.MEAL_SECONDS[2] * R.LEAN_EVERY,
    );
    // the plan is what the pool then does
    const told = Meal.mealPlan(state, 0, 2000)[0];
    let at = 0;
    for (let n = 0; n < told.meals; n++) {
      const due = told.first + n * told.every;
      const events = R.tickResidents(state, due - at);
      at = due;
      assert.ok(
        events.some(e => e.type === 'residentAte' && e.uid === 'r0'),
        `bite ${n}`,
      );
    }
    // a bite just past is the plan's first, before the picture's moment,
    // so that a picture painted then goes on with it; long past, it is not
    R.tickResidents(state, 1);
    const had = walker.gauge.full;
    assert.strictEqual(had, told.meals);
    assert.strictEqual(Meal.mealPlan(state, 0.5, 600)[0].first, -1.5);
    assert.strictEqual(Meal.mealPlan(state, 0.5, 600)[0].nth, had - 1);
    assert.ok(walker.mealIn > 0);
    R.tickResidents(state, Meal.TAIL);
    assert.ok(Meal.mealPlan(state, 0, 600)[0].first > 0);
    assert.strictEqual(Meal.mealPlan(state, 0, 600)[0].nth, had);
    // with food for one more bite only, the plan ends there
    state.counts.barnacle = R.SPARE;
    state.counts.snail = R.SPARE + 1;
    state.counts.goby = 0;
    assert.strictEqual(Meal.mealPlan(state, 0, 1e4)[0].meals, 1);
  }
  // the prey: a resident keeps to its regulars of a kind and takes them in
  // turn. They are the nearest on the whole, over a few moments no
  // picture's own moment has a part in; not the kind's first, which a
  // want's bubble rides, while there is another; not one too near to be
  // gone for; and of the creatures dealt to its place, so that no two
  // residents go for one
  {
    const goby = (seed, x, y = 0) => ({
      id: 'goby',
      seed,
      x,
      y,
      isFirst: seed === 1,
    });
    const eater = {x: 0, y: 0, scale: 1};
    const cast = (...creatures) => ({
      creatures: [...creatures, {id: 'crab', seed: 2, x: 12, y: 0}],
      residents: {r0: eater, r1: {x: 400, y: 0, scale: 1}},
    });
    const seeds = (casts, uid, id, how) =>
      Meal.regularsOf(casts, uid, id, how).map(one => one.seed);
    const far = 2 * Meal.MOUTH;
    const one = cast(goby(1, 60), goby(2, 100), goby(3, 200), goby(4, 90));
    assert.deepStrictEqual(seeds([one], 'r0', 'goby'), [4, 2]);
    assert.deepStrictEqual(seeds([one], 'r1', 'goby'), [3, 2]);
    assert.deepStrictEqual(seeds([one], 'r0', 'crab'), [2], 'its only one');
    assert.deepStrictEqual(seeds([one], 'r0', 'eel'), []);
    assert.deepStrictEqual(seeds([one], 'nobody', 'goby'), []);
    // too near: there is no way to go
    const near = cast(goby(1, 60), goby(2, far - 1), goby(3, far), goby(4, 90));
    assert.deepStrictEqual(seeds([near], 'r0', 'goby'), [3, 4]);
    // over the moments: one near now and far the rest of the time is far
    const then = cast(goby(1, 60), goby(2, 700), goby(3, 200), goby(4, 90));
    assert.deepStrictEqual(seeds([one, then, then], 'r0', 'goby'), [4, 3]);
    // dealt round the places: each resident its own, however near
    const of3 = {places: 3};
    assert.deepStrictEqual(
      [0, 1, 2].map(place => seeds([one], 'r0', 'goby', {...of3, place})),
      [[4], [2], [3]],
    );
    // a walker keeps low: one above it counts further off than one beside
    const high = cast(goby(1, 60), goby(2, 50, -60), goby(3, 120));
    assert.deepStrictEqual(seeds([high], 'r0', 'goby'), [2, 3]);
    assert.deepStrictEqual(
      seeds([high], 'r0', 'goby', {isWalker: true}),
      [3, 2],
    );
    // in turn, by which of its meals it is, wherever the count began
    const regulars = Meal.regularsOf([one], 'r0', 'goby');
    assert.deepStrictEqual(
      [0, 1, 2, 7, -1].map(nth => Meal.preyOf(regulars, nth).seed),
      [4, 2, 4, 2, 2],
    );
    assert.strictEqual(Meal.preyOf([], 3), null);
    assert.strictEqual(Meal.REGULARS, STAGE.PREY);
  }
  // what a resident leaves be is more than any picture shows of a kind, so
  // that a meal never thins what is drawn
  assert.ok(R.SPARE >= Math.max(...Object.values(SHOWN)));

  // the stage's dots say a resident's meals, and are read back the same
  {
    const meal = {column: 61, prey: [7, 12], first: 6.5, every: 300, meals: 13};
    const dots = STAGE.mealDots(meal);
    assert.strictEqual(dots.length, STAGE.MEAL_DOTS);
    assert.ok(dots.every(dot => Number.isInteger(dot) && dot <= 2 ** 24 - 1));
    assert.deepStrictEqual(STAGE.readMeal(dots), meal);
    // a bite just past, and one prey only
    const past = {...meal, prey: [7], first: -2.25, meals: 1};
    assert.deepStrictEqual(STAGE.readMeal(STAGE.mealDots(past)), {
      ...past,
      prey: [7, 7],
    });
    // one further back than a picture carries is left out, and the beat
    // goes on from the next bite, which takes the other prey; with no next
    // there is no meal
    assert.deepStrictEqual(
      STAGE.readMeal(STAGE.mealDots({...meal, first: -6})),
      {...meal, prey: [12, 7], first: 294, meals: 12},
    );
    assert.deepStrictEqual(
      STAGE.readMeal(STAGE.mealDots({...meal, first: -STAGE.MEAL_BEFORE})),
      {...meal, first: -STAGE.MEAL_BEFORE},
    );
    assert.strictEqual(
      STAGE.readMeal(STAGE.mealDots({...meal, first: -6, meals: 1})),
      null,
    );
    assert.strictEqual(STAGE.readMeal(STAGE.mealDots(null)), null);
    assert.strictEqual(
      STAGE.readMeal(STAGE.mealDots({...meal, prey: []})),
      null,
    );
    assert.strictEqual(
      STAGE.readMeal(STAGE.mealDots({...meal, meals: 0})),
      null,
    );
    // as the shader plays them: the bite it is at or last was, each taking
    // one of its two prey in turn, the last going on for good
    const at = t => STAGE.mealAt(meal, t, Meal.MEAL.lead);
    assert.deepStrictEqual(at(0), {prey: 7, t: -6.5});
    assert.deepStrictEqual(at(6.5), {prey: 7, t: 0});
    assert.deepStrictEqual(at(6.5 + 300 - Meal.MEAL.lead - 0.5), {
      prey: 7,
      t: 300 - Meal.MEAL.lead - 0.5,
    });
    assert.deepStrictEqual(at(6.5 + 299), {prey: 12, t: -1});
    assert.deepStrictEqual(at(6.5 + 600), {prey: 7, t: 0});
    assert.strictEqual(at(6.5 + 12 * 300 + 5000).t, 5000);
    // the shader's own arithmetic, as written
    for (const line of [
      'const since = time - wholeAt(meal + 1) / MEAL_FINE + MEAL_BEFORE;',
      'const nth = clamp(floor((since + MEAL_LEAD) / every), 0, meals - 1);',
      'return vec4(column, isFirst ? first : second, since - nth * every, 0);',
      'return share * share * (2 * share - 1);',
      'return 1 - smoothstep(MEAL_HOLD, MEAL_HOLD + MEAL_BACK, t);',
      'long = 1 + CHOMP * sin((meal.z / MEAL_HOLD) * CHOMPS * TURN);',
      'fed = smoothstep(REGROW_AT, REGROW_AT + REGROW, meal.z);',
      'x = mix(x, prey.x - toward * MOUTH * at.z, reached);',
      'const turned = (MEAL_TURN + 2 * (MEAL_HOLD - meal.z)) / MEAL_TURN;',
      'across = toward * widthOf(turned / 5);',
      'const hopped = max(1 - (meal.z * meal.z) / (HOP * HOP), 0);',
      'y = mix(y, prey.y, abs(two.x) < BOBS ? hopped : reached);',
    ]) {
      const shader = readFileSync(
        new URL('../src/adapter/claude/stage_shader.ts', import.meta.url),
        'utf8',
      );
      assert.ok(shader.includes(line), 'the shader plays a meal so: ' + line);
    }
    assert.ok(STAGE.MEALS_AHEAD_S > 3600, 'longer than a picture stands');
  }

  // what paints: the stage's picture for what a resident eats and how
  // often, never for a meal; the pane's, which shows one meal, at each
  // bite, and again once the last of it is over, to tell of the next
  {
    const {session, state, walker} = eating();
    const cast = castKey(session);
    const pane = pictureKey(session, true);
    R.tickResidents(state, 8);
    assert.ok(walker.ate !== null);
    assert.strictEqual(castKey(session), cast, 'a meal');
    const bitten = pictureKey(session, true);
    assert.notStrictEqual(bitten, pane, 'a bite');
    R.tickResidents(state, Meal.TAIL - 1.5);
    assert.strictEqual(pictureKey(session, true), bitten, 'the last of it');
    R.tickResidents(state, 1);
    const over = pictureKey(session, true);
    assert.notStrictEqual(over, bitten, 'over');
    R.tickResidents(state, 3);
    assert.strictEqual(pictureKey(session, true), over);
    assert.strictEqual(castKey(session), cast);
    // making do with the other food: the stage's prey are another kind
    const own = {...state.counts};
    state.counts.barnacle = state.counts.snail = R.SPARE;
    assert.ok(R.isMakingDo(state, walker));
    const makingDo = castKey(session);
    assert.notStrictEqual(makingDo, cast, 'making do');
    Object.assign(state.counts, own);
    assert.strictEqual(castKey(session), cast, 'its own food again');
    R.setDiet(state, 'r0', 'fish');
    const fish = castKey(session);
    assert.notStrictEqual(fish, cast, 'another diet');
    R.setPortion(state, 'r0', 'lean');
    assert.notStrictEqual(castKey(session), fish, 'another portion');
  }
  // the pane's picture plays the meal itself: the resident's own mark is
  // hidden while a copy goes to its prey and back, the prey is gone at the
  // bite, and crumbs come; a still picture has none of that
  {
    const {session} = eating();
    const pane = {width: 420, height: 263, time: 50, limit: 100000};
    const moving = poolPicture(session, pane);
    const count = (svg, name) => svg.split(`class="${name}"`).length - 1;
    assert.deepStrictEqual(
      ['h', 'e', 'j', 'k', 'p', 'c'].map(name => count(moving, name)),
      [2, 1, 1, 2, 2, 2 * Meal.CRUMBS],
    );
    // each starts when its bite falls, 7 and 20 seconds on, and the
    // resident sets off before it
    const starts = (svg, name) =>
      [
        ...svg.matchAll(
          new RegExp(`class="${name}" style="[^"]*--d:([-0-9.]+)s`, 'g'),
        ),
      ]
        .map(found => Number(found[1]))
        .sort((a, b) => a - b);
    const {lead} = Meal.MEAL;
    const show = lead + Meal.MEAL.hold + Meal.MEAL.back;
    const share = s => Math.round((s / show) * 10000) / 100 + '%';
    const off = [7 - lead, 20 - lead].map(s => Math.round(s * 100) / 100);
    assert.deepStrictEqual(starts(moving, 'p'), [7, 20]);
    assert.deepStrictEqual(starts(moving, 'h'), off);
    // (the swimmer goes straight for its prey, the walker hops for it)
    assert.deepStrictEqual(starts(moving, 'j'), [off[0]]);
    assert.deepStrictEqual(starts(moving, 'e'), [off[1]]);
    // the walker's hop begins and ends on the floor it walks: where it
    // leaves it and where it lands are as high as it sets off and comes home
    const hop =
      /class="j" style="--a:\S+ (\S+)px;--b:(\S+)px (\S+)px;--c:\S+ (\S+)px;--m:\S+ (\S+)px;--n:(\S+)px (\S+)px;/.exec(
        moving,
      );
    assert.ok(hop !== null);
    const [, fromY, toX, toY, homeY, offY, downX, downY] = hop.map(Number);
    assert.deepStrictEqual([offY, downY, downX], [fromY, homeY, toX]);
    assert.ok(toY < fromY - 10, 'up to its prey');
    for (const key of [
      '.j{visibility:hidden;animation:mj',
      share(lead - Meal.HOP) + '{translate:var(--m);',
      share(lead + Meal.HOP) + '{translate:var(--n);',
    ]) {
      assert.ok(MOTION_STYLE.includes(key), key);
    }
    assert.deepStrictEqual(starts(moving, 'k'), off);
    assert.deepStrictEqual(starts(moving, 'c'), [
      ...Array(Meal.CRUMBS).fill(7),
      ...Array(Meal.CRUMBS).fill(20),
    ]);
    assert.ok(MOTION_STYLE.includes('@keyframes me'));
    // the bites are meal.js's: as many, as much longer and shorter, and
    // the turn for home as long
    const part = value => Math.round(value * 100) / 100;
    for (let i = 0; i < 2 * Meal.CHOMPS; i++) {
      const long = 1 + (i % 2 === 0 ? Meal.CHOMP : -Meal.CHOMP);
      const key =
        share(lead + (Meal.MEAL.hold * (2 * i + 1)) / (4 * Meal.CHOMPS)) +
        `{scale:calc(var(--s)*${part(long)}) ${part(1 / long)}}`;
      assert.ok(MOTION_STYLE.includes(key), key);
    }
    assert.ok(
      MOTION_STYLE.includes(
        share(lead + Meal.MEAL.hold + Meal.TURN) +
          ',100%{scale:calc(var(--s)*-1) 1}',
      ),
    );
    // painted again just after a bite, as the pane is, it goes on with the
    // rest of that meal: every part began before the paint. Once the last
    // of it is over the picture tells of the next
    {
      const {session, state} = eating();
      R.tickResidents(state, 7);
      const after = poolPicture(session, {...pane, ahead: 0.25});
      const begun = name => starts(after, name)[0];
      assert.strictEqual(begun('p'), -0.25);
      assert.strictEqual(begun('h'), -(0.25 + lead));
      assert.strictEqual(begun('j'), -(0.25 + lead));
      assert.strictEqual(begun('k'), -(0.25 + lead));
      assert.strictEqual(begun('c'), -0.25);
      assert.strictEqual(starts(after, 'p')[1], 13 - 0.25, 'the other one');
      const over = poolPicture(session, {...pane, ahead: Meal.TAIL});
      assert.strictEqual(
        starts(over, 'p')[1],
        R.mealSeconds(state.res.list[0]) - Meal.TAIL,
      );
      assert.strictEqual(starts(over, 'c').length, 2 * Meal.CRUMBS);
    }
    const still = poolPicture(session, {...pane, isStill: true});
    assert.deepStrictEqual(
      ['h', 'e', 'j', 'k', 'p', 'c'].map(name => count(still, name)),
      [0, 0, 0, 0, 0, 0],
    );
    // the still picture, as the classic backdrop paints it ten times a
    // second, shows the meal as far on as it is: before, at the bite
    // (the resident elsewhere, crumbs out), and after
    const at = ahead => poolPicture(session, {...pane, isStill: true, ahead});
    assert.strictEqual(at(0), at(7 - Meal.MEAL.lead - 0.1), 'not yet off');
    assert.notStrictEqual(at(7 - 0.5), at(0), 'on its way');
    assert.notStrictEqual(at(7.2), at(7 - 0.5), 'at the bite');
    assert.ok(at(7.2).length > at(0).length, 'crumbs');
    // the prey is gone from the bite, and another is there once the meal
    // is over; the resident is there throughout
    const stamps = (svg, id) =>
      svg.split(new RegExp(`href="#${id}[-"]`)).length - 1;
    const all = stamps(at(0), 'barnacle');
    assert.ok(all > 1);
    assert.strictEqual(stamps(at(7 - 0.1), 'barnacle'), all);
    assert.strictEqual(stamps(at(7.2), 'barnacle'), all - 1);
    assert.strictEqual(stamps(at(7 + Meal.TAIL), 'barnacle'), all);
    assert.strictEqual(stamps(at(7.2), 'r-bulwark'), 1);
    // the walker hops for it: up at its prey as it bites, and down on its
    // own floor again soon after, still where its prey was
    const walkerAt = ahead =>
      /<use href="#r-bulwark" transform="matrix\(([-0-9. ]+)\)"/
        .exec(at(ahead))[1]
        .split(' ')
        .map(Number);
    const home = walkerAt(0);
    assert.ok(walkerAt(7)[5] < home[5] - 20, 'up');
    assert.strictEqual(walkerAt(7 + Meal.HOP)[5], home[5], 'down again');
    assert.ok(Math.abs(walkerAt(7 + Meal.HOP)[4] - walkerAt(7)[4]) < 3);
    assert.ok(Math.abs(walkerAt(7 + Meal.HOP)[4] - home[4]) > 10);
    assert.strictEqual(walkerAt(7 - Meal.HOP)[5], home[5], 'on the floor');
    // fed by hand it bites where it is: longer and shorter, with crumbs at
    // its mouth, and nothing of the pool gone
    {
      const {session, state} = eating();
      const still = ahead =>
        poolPicture(session, {...pane, isStill: true, ahead});
      const stamp = svg =>
        /<use href="#r-bulwark" transform="matrix\(([-0-9. ]+)\)"/
          .exec(svg)[1]
          .split(' ')
          .map(Number);
      const peak = Meal.MEAL.hold / (4 * Meal.CHOMPS);
      const calm = stamp(still(peak));
      const plain = still(peak);
      R.feedOne(state, 'r0');
      const fed = still(peak);
      const bitten = stamp(fed);
      assert.ok(
        Math.abs(Math.abs(bitten[0] / calm[0]) - (1 + Meal.CHOMP)) < 0.01,
        'longer',
      );
      assert.ok(Math.abs(bitten[3] * (1 + Meal.CHOMP) - calm[3]) < 0.01);
      assert.deepStrictEqual(bitten.slice(4), calm.slice(4), 'where it is');
      assert.ok(fed.length > plain.length, 'crumbs');
      // the crumbs come from its mouth, at its front, not from its middle
      const crumbs = [
        .../<g fill="#ffffff38"[^>]*>((?:<circle [^>]*\/>)+)<\/g>/
          .exec(fed)[1]
          .matchAll(/cx="([-0-9.]+)"/g),
      ].map(found => Number(found[1]));
      assert.strictEqual(crumbs.length, Meal.CRUMBS);
      const reach = Meal.MOUTH * Math.abs(calm[3]);
      const mouth = calm[4] + Math.sign(calm[0]) * reach;
      const middle = crumbs.reduce((a, b) => a + b, 0) / crumbs.length;
      assert.ok(Math.abs(middle - mouth) < 0.4 * reach, 'at its mouth');
      assert.strictEqual(stamps(fed, 'barnacle'), all);
    }
    // the stage's own picture shows nothing of a meal: its shader plays
    // the meals its dots tell, so in the middle of one it is, its dots
    // apart, the picture of the pool with no meal on
    {
      const {session} = eating();
      const side = STAGE.DOT;
      const dot =
        `<path d="M[0-9.]+ [0-9.]+h${side}v${side}h-${side}z"` +
        '(?: fill="#[0-9a-f]+")?/>';
      const dotless = svg =>
        svg.replace(
          new RegExp(`<g fill="#[0-9a-f]+">(?:${dot})+</g>|${dot}`, 'g'),
          '',
        );
      const staged = ahead =>
        poolPicture(session, {
          ...STAGE.PICTURE,
          isCalm: true,
          isStill: true,
          isStaging: true,
          limit: 120000,
          time: 50,
          at: 0,
          zone: 0,
          ahead,
        });
      assert.notStrictEqual(staged(7.2), staged(0), 'its dots tell the meal');
      assert.strictEqual(dotless(staged(7.2)), dotless(staged(0)));
      assert.ok(dotless(staged(0)).length < staged(0).length);
    }
  }
  // a meal is the same meal in every picture: three residents of one food
  // biting close on one another each go for a creature of their own, the
  // one the stage's dots name is the one the painted picture has gone, and
  // a picture painted in the middle of it all names the same ones
  {
    const session = fresh();
    const state = session.state;
    state.best.goby = 1;
    state.res.top = 5;
    R.layEggs(state);
    const forms = ['finling', 'bladefin', 'pincerpage'];
    state.res.list.forEach((resident, nth) => {
      Object.assign(resident, {
        form: forms[nth],
        diet: 'fish',
        mealIn: 7 + nth,
      });
    });
    state.counts.goby = R.SPARE + 9;
    state.res.t = 100;
    const size = {...STAGE.PICTURE, isCalm: true, isStill: true, time: 50};
    const side = STAGE.DOT;
    const dot = new RegExp(
      `<path d="M([0-9.]+) ([0-9.]+)h${side}v${side}h-${side}z"` +
        '(?: fill="#([0-9a-f]{3}|[0-9a-f]{6})")?/>',
      'g',
    );
    // what a stage's picture says of the meals: for each resident, where
    // the creature its first bite takes is, and its next
    const told = ahead => {
      const svg = poolPicture(session, {
        ...size,
        isStaging: true,
        limit: 120000,
        at: 0,
        zone: 0,
        ahead,
      });
      const colors = new Map();
      for (const [, x, y, color = '000'] of svg.matchAll(dot)) {
        const whole =
          color.length === 3 ? color.replace(/./g, d => d + d) : color;
        colors.set(x + ',' + y, parseInt(whole, 16));
      }
      const dots = [];
      for (let i = 0; ; i++) {
        const {x, y} = STAGE.dotAt(i);
        const whole = colors.get(x - side / 2 + ',' + (y - side / 2));
        if (whole === undefined) {
          break;
        }
        dots.push(whole);
      }
      const stage = STAGE.readStage(dots);
      return stage.meals.map(meal => ({
        first: meal.first,
        prey: meal.prey.map(column => stage.creatures[column].x),
      }));
    };
    // where the gobies stand in the painted picture of a moment (a still
    // picture stamps one moving more than once: its fading copies)
    const gobies = ahead => [
      ...new Set(
        [
          ...poolPicture(session, {...size, limit: 400000, ahead}).matchAll(
            /<use href="#goby[^"]*" transform="(?:matrix\([-0-9.]+ 0 0 [-0-9.]+ |translate\()([-0-9.]+) /g,
          ),
        ].map(found => Number(found[1])),
      ),
    ];
    const gone = ahead => {
      const left = gobies(ahead);
      return gobies(0)
        .filter(x => !left.includes(x))
        .sort((a, b) => a - b);
    };
    const near = (xs, ys) =>
      xs.length === ys.length && xs.every((x, i) => Math.abs(x - ys[i]) < 0.05);
    const sorted = xs => [...xs].sort((a, b) => a - b);
    assert.strictEqual(gobies(0).length, SHOWN.goby);
    const before = told(0);
    assert.deepStrictEqual(
      before.map(meal => meal.first),
      [7, 8, 9],
    );
    const firsts = before.map(meal => meal.prey[0]);
    const all = before.flatMap(meal => meal.prey);
    assert.strictEqual(new Set(all).size, 6, 'no two go for one');
    assert.ok(near(gone(7.2), [firsts[0]]), 'the first one bitten');
    assert.ok(near(gone(8.2), sorted(firsts.slice(0, 2))), 'two');
    assert.ok(near(gone(9.2), sorted(firsts)), 'all three');
    assert.ok(
      near(gone(7 + Meal.TAIL), sorted(firsts.slice(1))),
      'grown again',
    );
    // the pool's time passes the first bite: a picture painted now tells
    // it as just past, and names every creature as before
    R.tickResidents(state, 7.5);
    assert.strictEqual(state.counts.goby, R.SPARE + 8);
    const amid = told(0);
    assert.deepStrictEqual(
      amid.map(meal => meal.first),
      [-0.5, 0.5, 1.5],
    );
    assert.ok(
      near(
        amid.map(meal => meal.prey[0]),
        firsts,
      ),
      'the same ones',
    );
    assert.ok(near(amid[1].prey, before[1].prey));
    // the first one's next bite is its second regular, in turn
    assert.ok(near([amid[0].prey[1]], [before[0].prey[1]]));
    // (the first one's is gone already in the picture of this moment)
    assert.ok(near(gone(0.7), [firsts[1]]), 'the second bitten');
    // and long after, with the bites counted on: its regulars still, the
    // other one first now
    R.tickResidents(state, 20);
    const later = told(0);
    assert.ok(near(later[0].prey, [before[0].prey[1], before[0].prey[0]]));
    assert.ok(near(later[2].prey, [before[2].prey[1], before[2].prey[0]]));
  }
}

console.log('session tests passed');
