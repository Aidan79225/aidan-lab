// Run: node tidepool/test/session.test.js
// The game flow, the save and what the screens are told, without a screen.
import assert from 'assert';

import {
  castKey,
  creatureIcon,
  effectSeconds,
  effectsPicture,
  pictureKey,
  poolPicture,
  residentIcon,
  spotsIn,
} from '../src/adapter/claude/pool_picture.js';
import {SvgContext} from '../src/adapter/claude/svg_context.js';
import {
  TRAIL,
  creatureMotion,
  creaturePose,
  creatureTrail,
  sceneryTrail,
} from '../src/adapter/claude/svg_motion.js';
import {
  CORNER,
  DOT,
  DOT_STEP,
  FRONT_SCALE,
  HAS,
  HALF,
  KNOWN,
  PICTURE,
  RANGES,
  dotColors,
  isSwimmer,
  valueOf,
} from '../src/adapter/claude/gpu_swim.js';
import * as STAGE from '../src/adapter/claude/stage.js';
import {extentOf} from '../src/adapter/claude/extent.js';
import {SHOWN} from '../src/presenter/pool_painter.js';
import {sandMarks, unitOf} from '../src/presenter/art.js';
import {readFileSync} from 'fs';
import {
  HOURLY,
  backupsOf,
  isHourlyDue,
  withBackup,
} from '../src/application/backups.js';
import {decodeSave, encodeSave, restoreState} from '../src/application/save.js';
import {Session} from '../src/application/session.js';
import * as R from '../src/domain/residents.js';
import * as sim from '../src/domain/sim.js';
import {
  presentDecor,
  presentForms,
  presentPearls,
} from '../src/presenter/book.js';
import {presentHud} from '../src/presenter/hud.js';
import {moltNews, presentNest, readyNews} from '../src/presenter/nest.js';
import {presentNextStep, spendings} from '../src/presenter/next_step.js';
import * as RA from '../src/presenter/resident_art.js';
import {TEXT} from '../src/presenter/text.js';
import {presentTimeAway} from '../src/presenter/time_away.js';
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
  session.state.pearls = 300;
  session.state.spent = 300;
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

// the trial: one swimmer left out of a still picture for the GPU to move,
// carried in a corner of it beside the foreground and dots that say how it
// swims
{
  const swing = {range: 10, period: 2 * Math.PI, angle: 0, at: 0};
  const bob = {range: 5, period: Math.PI, angle: Math.PI / 2, at: 5};
  assert.ok(isSwimmer({x: swing, y: bob, turns: true}), 'a fish');
  assert.ok(!isSwimmer({x: swing, turns: true}), 'one on the sand is slow');
  assert.ok(!isSwimmer({x: swing, y: bob}), 'nor one that never turns');
  assert.ok(!isSwimmer({x: swing, y: bob, turns: true, lean: swing}));
  assert.ok(!isSwimmer({x: {...swing, period: 0}, y: bob, turns: true}));
  assert.ok(!isSwimmer(undefined));

  // each dot says its number to within a hair of it
  const swimmer = {
    x: 204.5,
    y: 350,
    size: 1.68,
    said: {
      x: {range: 272, period: (2 * Math.PI) / 0.2, angle: 31.4},
      y: {range: 5, period: (2 * Math.PI) / 0.7, angle: -2},
    },
  };
  const said = {
    x: 204.5,
    y: 350,
    xRange: 272,
    xRate: 0.2,
    xAngle: 31.4 - 4 * 2 * Math.PI,
    yRange: 5,
    yRate: 0.7,
    yAngle: 2 * Math.PI - 2,
    size: 1.68,
  };
  const bytes = color =>
    [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));
  const colors = dotColors(swimmer);
  assert.deepStrictEqual(bytes(colors[0]), KNOWN);
  Object.keys(RANGES).forEach((key, index) => {
    const [low, high] = RANGES[key];
    const read = valueOf(bytes(colors[index + 1]), RANGES[key]);
    assert.ok(Math.abs(read - said[key]) <= (high - low) / 65535, key);
  });
  const last = Object.keys(RANGES).length;
  assert.strictEqual(bytes(colors[last])[2], HAS.one, 'there is one');
  assert.deepStrictEqual(bytes(dotColors(null)[last]), [0, 0, HAS.none]);
  assert.strictEqual(dotColors(null).length, colors.length);

  // the corner lies at the foot of the picture, in the middle, within it,
  // and nothing in it overlaps
  assert.ok(CORNER.left > 0 && CORNER.right < PICTURE.width);
  assert.strictEqual(CORNER.top, PICTURE.height - 2 * HALF - 4);
  assert.ok(CORNER.dots.y + last * DOT_STEP + DOT <= PICTURE.height);
  assert.ok(CORNER.white.x + HALF < CORNER.frontOnBlack.x);
  assert.ok(CORNER.frontOnBlack.x + CORNER.frontOnBlack.width < CORNER.dots.x);
  assert.ok(
    CORNER.frontOnBlack.y + CORNER.frontOnBlack.height < CORNER.frontOnWhite.y,
  );
  assert.ok(CORNER.frontOnWhite.y + CORNER.frontOnWhite.height <= 500);
  assert.ok(CORNER.dots.x + DOT <= CORNER.right);

  // the shader reads the very corner this lays out
  const shader = readFileSync(
    new URL('../src/adapter/claude/gpu_swim_shader.ts', import.meta.url),
    'utf8',
  );
  const constant = name =>
    Number(new RegExp(`const ${name} = (-?[0-9.]+);`).exec(shader)[1]);
  const expected = {
    WIDTH: PICTURE.width,
    HEIGHT: PICTURE.height,
    HALF,
    LEFT: CORNER.left,
    RIGHT: CORNER.right,
    TOP: CORNER.top,
    BLACK_X: CORNER.black.x,
    WHITE_X: CORNER.white.x,
    SQUARE_Y: CORNER.black.y,
    FRONT_X: CORNER.frontOnBlack.x,
    FRONT_BLACK_Y: CORNER.frontOnBlack.y,
    FRONT_WHITE_Y: CORNER.frontOnWhite.y,
    FRONT_SCALE,
    DOT_X: CORNER.dots.x + DOT / 2,
    DOT_Y: CORNER.dots.y + DOT / 2,
    DOT_STEP,
    KNOWN_R: KNOWN[0],
    KNOWN_G: KNOWN[1],
    KNOWN_B: KNOWN[2],
    TURN: 2 * Math.PI,
  };
  for (const [name, value] of Object.entries(expected)) {
    assert.strictEqual(constant(name), value, name);
  }
  Object.entries(RANGES).forEach(([key, [low, high]], index) => {
    const end = high === 2 * Math.PI ? 'TURN' : String(high);
    assert.ok(
      shader.includes(`wide(dot(${index + 1}), ${low}, ${end})`),
      'the shader reads ' + key + ' over its range',
    );
  });

  // a still picture lifts the first fish, and carries it in the corner
  const session = fresh();
  Object.assign(session.state.counts, {algae: 9, crab: 4, goby: 5});
  const still = {...PICTURE, isCalm: true, isStill: true, time: 9};
  const lifted = poolPicture(session, {...still, isLifting: true, limit: 1e5});
  const plain = poolPicture(session, {...still, limit: 1e5});
  assert.ok(lifted.includes('fill="#25c871"'), 'the first dot is there');
  assert.ok(!plain.includes('#25c871'), 'and only when lifting');
  assert.ok(lifted.includes('fill="#000"') && lifted.includes('fill="#fff"'));
  // a fish was lifted: it left the pool, and two stamps of it went into the
  // corner; nothing fades behind anything
  const fishes = text => text.split('href="#goby').length - 1;
  const count = (text, part) => text.split(part).length - 1;
  assert.strictEqual(fishes(lifted), 5 - 1 + 2, 'one fish is in the corner');
  // the foreground is a group of its own, copied twice into the corner
  assert.strictEqual(count(lifted, 'id="pool-front"'), 1);
  assert.strictEqual(count(lifted, 'href="#pool-front"'), 2);
  assert.ok(!plain.includes('pool-front'), 'only in the trial picture');
  assert.ok(fishes(plain) > 5, 'a still picture has fading copies');
  assert.ok(count(lifted, '<use') < count(plain, '<use') / 2, 'none here');
  assert.ok(!/NaN|undefined|Infinity/.test(lifted));
  assert.strictEqual(count(lifted, '<g'), count(lifted, '</g>'));
  // without a fish there is nothing to lift: the dots are still there
  const empty = fresh();
  Object.assign(empty.state.counts, {algae: 9, crab: 4});
  const bare = poolPicture(empty, {...still, isLifting: true, limit: 1e5});
  assert.ok(bare.includes('fill="#25c871"'));
  // moving pictures never lift
  const moving = poolPicture(session, {
    ...still,
    isStill: false,
    isLifting: true,
    limit: 1e5,
  });
  assert.ok(!moving.includes('#25c871'));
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
    const hair = {x: SPANS.x, y: SPANS.y, aRate: SPANS.rate, bRate: SPANS.rate};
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
  );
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
  for (const hab of ['tide', 'reef']) {
    const state = sim.newState(0);
    state.hab = hab;
    state.level = 30;
    for (const species of sim.speciesOf(state)) {
      state.counts[species.id] = SHOWN[species.id];
    }
    const session = new Session(state, () => 0.5);
    const at = 1234.5;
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
    // the light the pool lies in, and what its sand shows, read back
    assert.deepStrictEqual(stage.light, {dusk: 0, night: 0});
    assert.strictEqual(stage.sand.isReef, hab === 'reef');
    STAGE.GLINT_RATES.forEach((rate, i) => {
      const turned = (i === 0 ? 1 : -1) * rate * at;
      const wrapped = turned - 2 * Math.PI * Math.floor(turned / (2 * Math.PI));
      assert.ok(Math.abs(stage.sand.glints[i] - wrapped) < 1e-5, 'glint');
    });
    // each kind kept large enough that none is drawn much larger than kept
    for (const creature of stage.creatures) {
      const grown = creature.scale / den.cells[creature.kind].scale;
      assert.ok(grown < 2.7, `${hab}: drawn ${grown} times as large`);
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
    STAGE.stageDots(
      turnedDen,
      [],
      {dusk: 0, night: 0},
      {time: 0, isReef: false},
    ),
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
  const constant = name =>
    Number(new RegExp(`const ${name} = (-?[0-9.e]+);`).exec(shader)[1]);
  // the shader reads the picture at the screen's own pixels: in a buffer's
  // pass, `res` is the buffer's
  const code = shader.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.ok(!/\bres\b/.test(code), 'no res');
  assert.ok(code.includes('const screenPixels = (): vec2 => vec2(size / px);'));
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
  };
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
  ]) {
    assert.strictEqual(low, 0, 'the shader reads these from 0');
  }
  assert.strictEqual(SPANS.angle[1], 2 * Math.PI);

  // the shader lights each creature as the painter lights the pool
  const lightOrder = [
    'Math.min(W, H) * 0.45',
    "g.addColorStop(1, 'rgba(4,30,46,0.32)');",
    'g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`);',
    'g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`);',
    'g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`);',
    'g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`);',
    'c.fillStyle = `rgba(8,16,62,${0.56 * night})`;',
  ];
  let from = painter.indexOf('view.beforeLight(c)');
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
  const art = readFileSync(
    new URL('../src/presenter/art.js', import.meta.url),
    'utf8',
  );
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
  const rowsOf = name =>
    new RegExp(`const ${name} = table\\(\\[([^;]*)\\]\\);`)
      .exec(shader)[1]
      .match(/\[[^\]]*\]/g)
      .map(row => JSON.parse(row));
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
  const fy = STAGE.PICTURE.height * floor;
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
    GLINT_LINES: 6,
    GLINT_TOP: fy + 6,
    GLINT_APART: (STAGE.PICTURE.height - fy) / 6,
    GLINT_FROM: -10,
    GLINT_STEP: 14,
    GLINT_ACROSS_0: 0.021,
    GLINT_ACROSS_1: 0.047,
    GLINT_HEIGHT_0: 7 * u,
    GLINT_HEIGHT_1: 4 * u,
    GLINT_SHIFT_0: 1.9,
    GLINT_HALF: (2.4 * u) / 2,
    GLINT_B: 215,
    GLINT_ALPHA: 0.11,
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
  for (const part of [
    'c.lineWidth = 2.4 * u;',
    "c.strokeStyle = 'rgba(255,255,215,0.11)';",
    'for (let k = 0; k < 6; k++) {',
    'for (let x = -10; x <= W + 20; x += 14) {',
    `Math.sin(x * 0.021 + tm * ${STAGE.GLINT_RATES[0]} + k * 1.9) * 7 * u +`,
    `Math.sin(x * 0.047 - tm * ${STAGE.GLINT_RATES[1]} + k) * 4 * u;`,
  ]) {
    assert.ok(painter.includes(part), 'the painter lays light so: ' + part);
  }

  // dusk and night are said in the dots, and an egg stays in the pool, where
  // its cracks are painted over it
  {
    const session = fresh();
    Object.assign(session.state.counts, {algae: 9, crab: 4});
    session.state.tideT = 0.6 * 360;
    session.state.res = {
      list: [{uid: 1, form: R.FORMS.find(f => f.stage === 0).id, growth: 0}],
    };
    const staged = poolPicture(session, {...staging, time: 50});
    const read = STAGE.readStage(dotsOf(staged));
    assert.ok(
      read.light.dusk > 0.5 && read.light.night > 0.3,
      JSON.stringify(read.light),
    );
    // the egg is not one of the creatures the stage carries: the same pool
    // without it carries as many, in as many kinds
    const without = fresh();
    Object.assign(without.state.counts, {algae: 9, crab: 4});
    without.state.tideT = session.state.tideT;
    const bare = STAGE.readStage(
      dotsOf(poolPicture(without, {...staging, time: 50})),
    );
    assert.strictEqual(read.creatures.length, bare.creatures.length, 'egg');
    assert.strictEqual(read.den.cells.length, bare.den.cells.length);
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
    tide.state.tideT = sim.TIDE_HIGH_FROM;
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
  for (const later of ['rules', 'care', 'carry', 'gifts', 'peak']) {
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
  session.state.counts.barnacle = 4;
  resident.mealIn = 1;
  const woke = pass(session, 2);
  assert.ok(woke.some(e => e.type === 'residentAte' && e.id === 'barnacle'));
  assert.strictEqual(
    session.state.counts.barnacle,
    3,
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
  session.state.counts.barnacle = 50;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
  resident.mealIn = 1;
  const back = session.welcomeBack(3600);
  assert.strictEqual(back.ate, R.GROWTH[1]);
  assert.strictEqual(session.state.counts.barnacle, 50 - R.GROWTH[1]);
  const lines = presentTimeAway(t, back).lines;
  assert.strictEqual(lines[lines.length - 1], t('backAte', R.GROWTH[1]));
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
  session.state.counts.barnacle = 50;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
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
  assert.strictEqual(card.status, t('resStatusAsleep', 'shelled creatures'));
  assert.ok(card.isAsleep);
  assert.strictEqual(card.feed.text, t('resFeedNone'));
  assert.strictEqual(nest().gift, t('resGift', 1));
  card = look('pincerpage', {care: 3});
  assert.strictEqual(card.gauge, 'Cared for by hand: 3/6');
  assert.strictEqual(card.fork, '6 or more: Bulwark Crab · fewer: Lance Prawn');
  assert.strictEqual(card.will, t('willBecome', 'Lance Prawn'));
  assert.strictEqual(card.how, t('howCare'));
  card = look('finling', {full: 1, lean: 2});
  assert.strictEqual(card.gauge, 'Meals: full 1 · lean 2');
  assert.strictEqual(card.will, t('willBecome', 'Lance Prawn'));
  card = look('bulwark');
  assert.strictEqual(card.will, t('gaugeNone', 'Castellan Crab'));
  assert.strictEqual(card.gauge + card.fork + card.how, '');
  card = look('castellan', {tends: 5});
  assert.strictEqual(card.gauge, 'Shores tended: 5/5');
  assert.strictEqual(card.will, t('willBecome', 'Reefwall Colossus'));
  card = look('halberd', {bubbles: 7});
  assert.strictEqual(card.gauge, 'Bubbles caught by hand: 7/12');
  assert.strictEqual(card.how, t('howBubbles'));
  session.state.res.stirLeft = 10;
  assert.strictEqual(nest().stirred, t('resStirred'));
  card = look('sabre');
  assert.strictEqual(card.gauge, 'Spring tides lived through: 0/1');
  assert.strictEqual(card.will, t('willBecome', 'Deeplight Warden'));
  card = look('deeplight');
  assert.strictEqual(card.will, '');
  assert.strictEqual(card.status, t('resStatusFinal'));
  assert.ok(card.canRelease && !card.feed.isShown);
  assert.strictEqual(card.releaseAsk, t('resReleaseAsk', 'Pip'));
  assert.ok(card.route.startsWith('Rivetroe'));
  // a ready one can be molted, and feeding stops
  session.state.counts.barnacle = 9;
  card = look('scutlet', {shell: 9});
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
    t('nextAsleepBuy', 'Pip', 'Barnacle'),
  );
  session.state.counts.goby = 1;
  session.state.counts.snail = 0;
  assert.strictEqual(
    presentNextStep(session, t),
    t('nextAsleep', 'Pip', 'Barnacle', 'fish'),
  );
  for (const key of [
    'nextHatch',
    'nextMolt',
    'nextAsleep',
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
  const cast = castKey(session);
  const picture = pictureKey(session, true);
  session.state.bloom = 1;
  session.state.pearls = 3;
  assert.notStrictEqual(pictureKey(session, true), picture);
  assert.strictEqual(castKey(session), cast, 'the bloom and the pearls');
  session.state.counts.barnacle = 3;
  assert.notStrictEqual(castKey(session), cast, 'a barnacle more');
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

console.log('session tests passed');
