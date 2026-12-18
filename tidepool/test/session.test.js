import assert from 'assert';

import {
  castKey,
  isThinned,
  creatureIcon,
  effectSeconds,
  effectsPicture,
  calmKey,
  paneKey,
  poolPicture,
  residentIcon,
  spotsIn,
  stillLengthOf,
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
import {
  BACKDROP_SOURCE_LIMIT,
  SAFE_SVG_SOURCE_LENGTH,
  SVG_SOURCE_LIMIT,
} from '../src/adapter/claude/picture_options.js';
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
import {BEYOND_WALLS, rnd, sandMarks, unitOf} from '../src/presenter/art.js';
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
import {presentHud, tideSpanText} from '../src/presenter/hud.js';
import {moltNews, presentNest, readyNews} from '../src/presenter/nest.js';
import {presentFollowed, presentNextStep} from '../src/presenter/next_step.js';
import * as RA from '../src/presenter/resident_art.js';
import {TEXT} from '../src/presenter/text.js';
import {presentTimeAway} from '../src/presenter/time_away.js';
import {makeTranslator} from '../src/presenter/translator.js';
import {check} from './check.js';

const t = makeTranslator(() => 'en');
const REEF_PEARLS = sim.HABITATS.find(habitat => habitat.id === 'reef').pearls;
function saveFromRulesBeforePaceOfWeeks(fields) {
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
const GOLD_WITHIN_OF_255 = 2.5;
const STREAKS_APART_UNITS = 4;
const FLASHES_A_SECOND_MOST = 3;
const PAINT_POOL_CALL_ORDER = [
  'paintSky(frame);',
  'c.drawImage(scene.under, 0, 0, W, H);',
  'paintRays(frame);',
  'paintSchool(frame);',
  'paintBloom(frame, st);',
  'paintMotes(frame);',
  'c.restore();',
  "if (shows('surface')) {",
  "still('fore', scene.fore);",
  "if (shows('weeds')) {",
  'view.front(false);',
  'paintLight(frame);',
];
function bodyOfFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, 'no function ' + name);
  const next = source.slice(start + 1).search(/\n(export )?function /);
  return next < 0 ? source.slice(start) : source.slice(start, start + 1 + next);
}
function expectPaintPoolCallsInOrder(painter) {
  const body = bodyOfFunction(painter, 'paintPool');
  let from = -1;
  for (const part of PAINT_POOL_CALL_ORDER) {
    const at = body.indexOf(part, from + 1);
    assert.ok(at > from, 'paintPool calls in this order: ' + part);
    from = at;
  }
  const light = bodyOfFunction(painter, 'paintLight');
  const lastPaint = [...light.matchAll(/\bpaint[A-Z]\w*\(frame\);/g)].at(-1);
  assert.equal(
    lastPaint?.[0],
    'paintSpecks(frame);',
    'paintLight ends with paintSpecks',
  );
}
check(
  'a picture is measured as the app writes a still out again, each self-closed tag spelled out',
  () => {
    assert.equal(
      stillLengthOf('<a/><b x="1"/><c></c>'),
      '<a></a><b x="1"></b><c></c>'.length,
    );
    assert.equal(
      stillLengthOf('<svg><path d="M0 0"/></svg>'),
      '<svg><path d="M0 0"></path></svg>'.length,
    );
    assert.equal(
      stillLengthOf('<g fill="#fff">x</g>'),
      '<g fill="#fff">x</g>'.length,
    );
  },
);
check('the picture limits fit what the app takes in an Svg', () => {
  assert.equal(SVG_SOURCE_LIMIT, 131072);
  assert.ok(SAFE_SVG_SOURCE_LENGTH < SVG_SOURCE_LIMIT);
  assert.ok(BACKDROP_SOURCE_LIMIT < SAFE_SVG_SOURCE_LENGTH);
});
const momentAtTideShare = (phi, tides = 0) => (tides + phi) * TIDE_MS;
const momentAtPlayerHour = (hour, zone = 0, days = 0) =>
  Date.UTC(2027, 0, 1 + days) + (hour * 60 - zone) * 60000;

check(
  'buying: a quote is what a purchase then costs, and a milestone is told',
  () => {
    const session = fresh();
    session.state.n = 1e6;
    const {count, sum} = session.quote('algae', 10);
    assert.strictEqual(count, 10);
    const bought = session.buy('algae', 10);
    assert.deepStrictEqual(bought, {count: 10, firstEver: true, milestone: 10});
    assert.ok(Math.abs(session.state.n - (1e6 - sum)) < 1e-6);
    assert.strictEqual(
      session.buy('crab', 1).count,
      0,
      'crabs are still locked',
    );
  },
);

check(
  'time passing: bubbles come, the tide comes in, visitors once the pool is lively',
  () => {
    const session = fresh();
    session.state.counts.algae = 20;
    session.keepTime(momentAtTideShare(1 / 3) - 100e3, 0);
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
  },
);

check('a title screen keeps the pool alive but lets nobody in', () => {
  const session = fresh();
  session.state.counts.algae = 20;
  for (let i = 0; i < 400; i++) {
    session.advance(0.5, {encounters: false});
  }
  assert.strictEqual(session.visitor, null);
});

check(
  'a save survives being copied as text, and an old one is brought up to date',
  () => {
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
  },
);

check('what the screens are told', () => {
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
});

check(
  'coming back: how long it was, and what the pool gathered meanwhile',
  () => {
    const zh = makeTranslator(() => 'zh');
    const session = fresh();
    session.state.counts.algae = 10;
    const short = session.welcomeBack(30);
    assert.deepStrictEqual(short, {
      gained: 0,
      minutes: 0,
      awayMinutes: 0,
      ate: 0,
    });
    assert.strictEqual(presentTimeAway(t, short), null);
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
    const long = session.welcomeBack(9 * 3600 + 12 * 60);
    assert.strictEqual(long.minutes, sim.OFFLINE_CAP_SECONDS / 60);
    assert.strictEqual(long.awayMinutes, 552);
    assert.deepStrictEqual(presentTimeAway(t, long).lines, [
      'You were away for 9h 12m.',
      `The pool gathered ${sim.fmt(long.gained)} nutrients in the first 4h 0m, then rested.`,
    ]);
    assert.ok(presentTimeAway(zh, long).lines[1].includes('4小時 0分'));
    session.state.up = {offline: 1};
    assert.strictEqual(session.welcomeBack(1e9).minutes, 480);
    assert.strictEqual(presentTimeAway(t, fresh().welcomeBack(1e6)), null);
  },
);

check('the next step: one line, the most useful thing to do now', () => {
  const next = session => presentNextStep(session, t);
  let session = fresh();
  assert.strictEqual(next(session), t('nextBuyNew', 'Algae', '10'));
  assert.strictEqual(presentHud(session, t, 1).next, next(session));
  session.buy('algae', 1);
  assert.strictEqual(next(session), t('nextSave', 'Algae', '12', '12s'));
  session.state.counts.algae = 0;
  session.state.n = 4;
  assert.strictEqual(next(session), t('nextTap', 'Algae', '6'));

  session = fresh();
  Object.assign(session.state.counts, {algae: 3, barnacle: 1});
  session.state.n = 1e6;
  assert.strictEqual(next(session), t('nextBuy', 'Algae', '16'));
  Object.assign(session.state.counts, {algae: 20, barnacle: 4});
  assert.strictEqual(next(session), t('nextBuyNew', 'Snail', '1.50K'));

  session.state.pearls = 20;
  session.callVisitor('turtle');
  session.drifts.push({x: 0.5, p: 0, span: 8});
  assert.strictEqual(next(session), t('nextGreet', 'Sea turtle'));
  session.greet();
  assert.strictEqual(next(session), t('nextBubble'));
  session.state.up.auto = 1;
  session.state.spent = 25;
  assert.strictEqual(next(session), t('nextBubble'));
  session.state.up.auto = 0;
  session.state.spent = 0;
  session.drifts.length = 0;
  assert.strictEqual(next(session), t('nextPearl', 20, 'Strong fingers', 1));
  session.state.spent = 20;
  assert.strictEqual(next(session), t('nextBuyNew', 'Snail', '1.50K'));
  session.state.n = 0;
  assert.strictEqual(next(session), t('nextDecor', 2, 'Red stem plant', 2));
  sim.decorate(session.state, 'red');
  assert.ok(next(session).startsWith('Save for Snail (1.50K): about '));
  session.state.shells = 3;
  assert.strictEqual(next(session), t('nextDecor', 3, 'Seiryu stone', 3));

  session.state.shells = 0;
  session.state.pearls = REEF_PEARLS - 1;
  session.state.spent = REEF_PEARLS - 1;
  session.advance(0.3);
  assert.notStrictEqual(next(session), t('nextShore', 'Coral reef'));
  session.state.pearls = REEF_PEARLS;
  session.state.spent = REEF_PEARLS;
  session.advance(0.3);
  assert.strictEqual(next(session), t('nextShore', 'Coral reef'));
  session.goTo('reef', 1000);
  session.goTo('tide', 2000);
  assert.notStrictEqual(next(session), t('nextShore', 'Coral reef'));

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

  session = fresh();
  session.state.counts.algae = 5;
  session.state.life = sim.lifeFor(19);
  assert.notStrictEqual(next(session), t('nextSpring', 19));
  session.state.life = sim.lifeFor(20);
  assert.strictEqual(next(session), t('nextSpring', 20));
  sim.visit(session.state, 'seahorse');
  session.state.spent = 1;
  assert.strictEqual(next(session), t('nextSpring', 20));
  session.state.springs = 1;
  assert.notStrictEqual(next(session), t('nextSpring', 20));
  session.state.life = sim.lifeFor(30);
  assert.strictEqual(next(session), t('nextSpring', 30));
  session.state.life = sim.lifeFor(sim.pearlMax(session.state));
  session.state.pearls = sim.pearlMax(session.state) - 4;
  session.state.spent = session.state.pearls;
  assert.strictEqual(next(session), t('nextSpring', 4));
  assert.ok(sim.isShellFull(session.state));
  session.state.pearls = sim.pearlMax(session.state);
  session.state.spent = session.state.pearls;
  assert.ok(!sim.isShellFull(session.state), 'no pearls to bring: not full');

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

  const keys = Object.keys(TEXT.en).filter(key => key.startsWith('next'));
  assert.ok(keys.length >= 12 && keys.every(key => TEXT.zh[key]));
});

check(
  "the pool as a picture: the web page's own painter, within what Claude takes",
  () => {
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
    const options = {
      width: 640,
      height: 400,
      time: 3,
      limit: SAFE_SVG_SOURCE_LENGTH,
    };
    const picture = poolPicture(session, options);
    assert.ok(picture.startsWith('<svg') && picture.endsWith('</svg>'));
    assert.ok(picture.length <= options.limit, 'fits: ' + picture.length);
    assert.ok(picture.includes('id="seal"'), 'each kind is drawn once');
    assert.ok(!/NaN|undefined/.test(picture));
  },
);

check(
  'the picture moves by itself, and a calm one leaves out whoever is passing',
  () => {
    const session = fresh();
    Object.assign(session.state.counts, {
      algae: 9,
      crab: 4,
      goby: 5,
      octopus: 2,
    });
    session.callVisitor('turtle');
    const count = (text, part) => text.split(part).length - 1;
    const pane = poolPicture(session, {
      width: 640,
      height: 400,
      time: 1.7e9,
      limit: SAFE_SVG_SOURCE_LENGTH,
    });
    assert.ok(pane.includes('xMidYMax slice'), 'fills the frame it is put in');
    const alone = {
      width: 640,
      height: 400,
      time: 1.7e9,
      limit: SAFE_SVG_SOURCE_LENGTH,
    };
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
    const still = poolPicture(session, {...calm, isStill: true});
    assert.ok(!still.includes('<style>'), 'no motion is written');
    assert.ok(!/class="[swfglo]"|--p:|animation/.test(still), 'nothing moves');
    assert.strictEqual(
      count(still, '<g'),
      count(still, '</g>'),
      'groups close',
    );
    assert.ok(still.includes('<use') && !/NaN|undefined|Infinity/.test(still));
    assert.ok(/opacity="0\.\d+" transform="/.test(still), 'trails are drawn');
    assert.notStrictEqual(paneKey(session), calmKey(session));
    session.visitor = null;
    assert.strictEqual(paneKey(session), calmKey(session));

    const icon = creatureIcon('goby', 40);
    assert.ok(icon.startsWith('<svg') && icon.includes('width="40"'));
  },
);

check(
  'the stage: every creature left out of a still picture for the GPU to draw, carried in a den at its foot, with dots that say where each stood and how it moves',
  () => {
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
      assert.ok(
        Math.abs(read.x - creature.x) <= (SPANS.x[1] - SPANS.x[0]) / 65535,
        'x',
      );
      assert.ok(Math.abs(read.rise - creature.rise) <= 0.125 + 1e-9, 'rise');
      assert.strictEqual(
        STAGE.motionAt(read, 0, 1).y,
        STAGE.motionAt(read, 0).y - read.rise,
      );
      assert.strictEqual(
        STAGE.motionAt(read, 0, 0.5).y,
        STAGE.motionAt(read, 0).y - read.rise / 2,
      );
      assert.strictEqual(
        STAGE.motionAt(read, 0, 1).x,
        STAGE.motionAt(read, 0).x,
      );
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
    assert.strictEqual(
      STAGE.motionAt(weed, 0).x,
      1,
      'a lean stays on its foot',
    );
    const still = STAGE.creatureOf({x: 5, y: 6, scale: 1, dir: 1}, 1);
    assert.deepStrictEqual(STAGE.motionAt(still, 99), {
      x: 5,
      y: 6,
      across: 1,
      long: 1,
      lean: 0,
    });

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
      limit: SAFE_SVG_SOURCE_LENGTH,
    };
    check(
      "nothing jumps where one day ends and the next begins: the dawn's warmth is gone, the sun is up where it rises, and the shafts lean so. The painter's picture a moment before and a moment after is the same but for the last figure of a colour (the shader's formulas are held to the painter's below)",
      () => {
        const moment = 1e-3 / 3600;
        const starts = clock.DAY_STARTS_H;
        const skyAt = hour => skyOf(clock.momentAt({hour, phi: 0}));
        const before = skyAt(starts - moment);
        const after = skyAt(starts + moment);
        assert.ok(before.dusk < 1e-4 && after.dusk < 1e-4, 'the dawn is over');
        assert.ok(
          skyAt(clock.LIGHT_HOURS.dawnAt).dusk > 0.99,
          'which was warm',
        );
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
        const night = read(across(1));
        assert.notStrictEqual(night.drawn, late.drawn, 'the sun is up');
        assert.ok(late.drawn.includes('<radialGradient'), 'with its glow');
      },
    );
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
      assert.ok(
        stillLengthOf(picture) <= SAFE_SVG_SOURCE_LENGTH,
        hab + ' fits',
      );
      assert.ok(!/NaN|undefined|Infinity/.test(picture));
      const stage = STAGE.readStage(dotsOf(picture));
      assert.ok(stage !== null, hab + ' reads');
      const {den} = stage;
      const crowd = sim
        .speciesOf(state)
        .reduce((sum, s) => sum + SHOWN[s.id], 0);
      assert.ok(stage.creatures.length >= crowd, hab + ' carries everyone');
      assert.ok(stage.creatures.length <= STAGE.MOST_CREATURES);
      assert.ok(STAGE.ALWAYS_SHOWN.left >= 0);
      assert.ok(STAGE.ALWAYS_SHOWN.right <= STAGE.PICTURE.width);
      assert.ok(STAGE.CANVAS.left <= 0, 'the canvas reaches past the left');
      assert.ok(
        STAGE.CANVAS.left + STAGE.CANVAS.width >= STAGE.PICTURE.width,
        'the canvas reaches past the right',
      );
      assert.ok(
        STAGE.PICTURE.width * BEYOND_WALLS >= -STAGE.CANVAS.left,
        'the sky and walls are painted as far as the canvas reaches',
      );
      assert.ok(den.left >= STAGE.ALWAYS_SHOWN.left, hab + ' left');
      assert.ok(den.right <= STAGE.ALWAYS_SHOWN.right, hab + ' right');
      assert.ok(Math.abs(stage.day - 8.5 * 3600) < STAGE.DAY / 2 ** 24, 'day');
      assert.ok(
        Math.abs(stage.sea - 0.3 * STAGE.TIDE_S) < STAGE.TIDE_S / 2 ** 24,
        'sea',
      );
      assert.ok(
        STAGE.DAY / 2 ** 24 < 0.0052 && STAGE.TIDE_S / 2 ** 24 < 0.0027,
      );
      assert.ok(Math.abs(stage.time - at) < STAGE.TM_SPAN / 2 ** 24, 'time');
      assert.strictEqual(stage.isReef, hab === 'reef');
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
      const whole =
        surfaceYOf(STAGE.PICTURE.height, 0) -
        surfaceYOf(STAGE.PICTURE.height, 1);
      assert.ok(whole <= SPANS.rise[1], 'the dots can say a whole tide');
      if (hab === 'reef') {
        assert.ok(stage.creatures.every(creature => creature.rise === 0));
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
              spot =>
                Math.hypot(spot.x - creature.x, spot.y - creature.y) > 0.5,
            ),
          ).length;
        };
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
        const between = stage.creatures.filter(
          c => c.rise > 0 && c.rise < whole,
        );
        assert.ok(
          between.length >= SHOWN.goby + SHOWN.octopus + SHOWN.seal,
          'swimmers rise with the tide: ' + between.length,
        );
        for (let i = 0; i < SHOWN.goby; i++) {
          const b = rnd(i * 3.1 + 'goby'.charCodeAt(0));
          const rise = (1 - b) * whole;
          assert.ok(
            between.some(creature => Math.abs(creature.rise - rise) <= 0.125),
            'goby ' + i,
          );
        }
      }
      for (const creature of stage.creatures) {
        const grown = creature.scale / den.cells[creature.kind].scale;
        assert.ok(grown < 3, `${hab}: drawn ${grown} times as large`);
      }
      const dotsRight =
        STAGE.dotAt(dotsOf(picture).length - 1).x + STAGE.DOT / 2;
      const atlasLeft = dotsRight + STAGE.GAP;
      const whiteLeft = atlasLeft + den.whiteOffset;
      assert.strictEqual(den.left, STAGE.FRONT.onBlack.x - STAGE.GAP);
      assert.ok(
        STAGE.FRONT.onBlack.x + STAGE.FRONT.onBlack.width <= STAGE.DOTS_X,
      );
      assert.ok(
        whiteLeft + den.whiteOffset - STAGE.GAP <= den.right - STAGE.GAP,
      );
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
          t >= STAGE.DEN_TOP + STAGE.GAP &&
            b <= STAGE.PICTURE.height - STAGE.GAP,
        );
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
      const plain = poolPicture(session, {
        ...staging,
        isStaging: false,
        time: at,
      });
      const uses = text => text.split('<use').length - 1;
      assert.ok(uses(picture) < uses(plain), 'fewer stamps in the pool');
      const count = (text, part) => text.split(part).length - 1;
      assert.strictEqual(count(picture, 'id="pool-front"'), 1, hab);
      assert.strictEqual(count(picture, 'href="#pool-front"'), 2, hab);
      assert.ok(!plain.includes('pool-front'), hab);
      assert.strictEqual(count(picture, '<g'), count(picture, '</g>'), hab);
      assert.ok(!/NaN|undefined|Infinity/.test(picture), hab);
    }

    check(
      "the cover its shader declares: the least of COVERS that the creatures' boxes fit in, with room to spare, over what the narrowest window shows",
      () => {
        const den = {
          cells: [{left: -10, top: -10, right: 10, bottom: 0, scale: 1}],
        };
        const crowd = n => new Array(n).fill({kind: 0, scale: 1});
        assert.strictEqual(STAGE.coverOf(den, crowd(10)), 0.5);
        assert.strictEqual(STAGE.coverOf(den, crowd(600)), 0.5);
        assert.strictEqual(STAGE.coverOf(den, crowd(610)), 1, 'one 21 by 9');
        assert.strictEqual(STAGE.coverOf(den, crowd(1400)), 2);
        assert.strictEqual(STAGE.coverOf(den, crowd(9000)), 2, 'the most');
        assert.strictEqual(
          STAGE.coverOf(den, new Array(200).fill({kind: 0, scale: 2})),
          1,
        );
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
      },
    );
    check('each shader file is stage_shader.ts declaring its own cover', () => {
      const folder = new URL('../src/adapter/claude/', import.meta.url);
      const source = readFileSync(new URL('stage_shader.ts', folder), 'utf8');
      for (const cover of STAGE.COVERS) {
        const file = readFileSync(new URL(shaderFileOf(cover), folder), 'utf8');
        assert.strictEqual(file, shaderOf(source, cover), shaderFileOf(cover));
        assert.ok(file.includes(`const COVER = ${cover};`));
      }
    });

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

    const shader = readFileSync(
      new URL('../src/adapter/claude/stage_shader.ts', import.meta.url),
      'utf8',
    );
    const art = readFileSync(
      new URL('../src/presenter/art.js', import.meta.url),
      'utf8',
    );
    const shaderTableRows = name =>
      new RegExp(`const ${name} = table\\(\\[([^;]*)\\]\\);`)
        .exec(shader)[1]
        .match(/\[[^\]]*\]/g)
        .map(row => JSON.parse(row));
    const shaderConstant = name =>
      Number(new RegExp(`const ${name} = (-?[0-9.e]+);`).exec(shader)[1]);
    assert.ok(!/\bres\b/.test(shader), 'no res');
    const PICTURE_UNIT = unitOf(STAGE.PICTURE.width, STAGE.PICTURE.height);
    const expected = {
      WIDTH: STAGE.PICTURE.width,
      HEIGHT: STAGE.PICTURE.height,
      CANVAS_LEFT: STAGE.CANVAS.left,
      CANVAS_WIDTH: STAGE.CANVAS.width,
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
      WAKE_S: STAGE.WAKE_S,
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
      MEAL_TURN: Meal.TURN_HOME_S,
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
    assert.ok(
      STAGE.MEAL_BEFORE > Meal.LAST_SEEN_AFTER_BITE_S,
      'a bite just past is told whole',
    );
    for (const [name, value] of Object.entries(expected)) {
      assert.strictEqual(shaderConstant(name), value, name);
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

    assert.strictEqual(STAGE.DAY, clock.DAY_S);
    assert.strictEqual(STAGE.TIDE_S, clock.TIDE_S);
    assert.strictEqual(
      STAGE.HEADER_DOTS,
      STAGE.MEALS_FROM + STAGE.EATERS * STAGE.MEAL_DOTS,
    );
    check(
      "the hours of the light, the rain and the rainbow the shader keeps are clock.js's",
      () => {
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
          assert.strictEqual(shaderConstant(name), value, name);
        }
      },
    );
    for (const part of [
      `const surfaceYOf = (H, tideLevel) => H * (${shaderConstant('SURFACE_LOW')} - ${shaderConstant('SURFACE_TIDE')} * tideLevel);`,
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
      'const isReef = lowOf(wholeAt(8)) > 0.5;',
      'const level = isReef ? REEF_LEVEL : tide;',
      'min(ramp(RAIN_FROM, RAIN_FULL, phi), 1 - ramp(RAIN_EASING, RAIN_UNTIL, phi));',
      'min(ramp(BOW_COMES, BOW_FULL, phi), 1 - ramp(BOW_GOES, BOW_GONE, phi));',
      'const rain = rainOf(phi) * (1 - night);',
      'const bow = bowOf(phi) * (1 - night);',
      'VEIL_ALPHA * rain,',
      'return vec4(moved, tm, rain, bow);',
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
    assert.strictEqual(shader.split('rainOf(').length, 2);
    assert.strictEqual(shader.split('bowOf(').length, 2);
    check(
      "the tide on the stage is the sea's own height, as the painter has it; the reef's never moves",
      () => {
        const seconds = STAGE.TIDE_S;
        for (let into = -seconds; into < 2 * seconds; into += 149) {
          const wall = into * 1000;
          assert.strictEqual(
            STAGE.tideLevelAt(clock.secondsSinceLowWater(wall), false),
            tideLevelOf({hab: 'tide', wall}),
            'at ' + into,
          );
          assert.strictEqual(STAGE.tideLevelAt(into, true), STAGE.REEF_LEVEL);
          assert.strictEqual(
            tideLevelOf({hab: 'reef', wall}),
            STAGE.REEF_LEVEL,
          );
        }
        assert.strictEqual(STAGE.tideLevelAt(0, false), 0, 'low water');
        assert.ok(
          Math.abs(STAGE.tideLevelAt(seconds / 4, false) - 0.5) < 1e-12,
        );
        assert.strictEqual(STAGE.tideLevelAt(seconds / 2, false), 1, 'high');
        assert.ok(
          Math.abs(STAGE.tideLevelAt(seconds * 0.75, false) - 0.5) < 1e-12,
        );
      },
    );
    check(
      "the shader's arithmetic in the 32-bit numbers a GPU keeps, its own constants read from its text, run on from the dots of a thousand moments by up to an hour and a little (a picture is up no longer: game.ts's `STAGE_LONGEST_MS`), against what clock.js and the painter make of the moment itself: the day's and the tide's seconds, the light, the sun, the water's height, the shower and the rainbow",
      () => {
        const f = Math.fround;
        const DAY_CLOCK_WITHIN_S = 0.02;
        const SEA_CLOCK_WITHIN_S = 0.01;
        const LIGHT_WITHIN = 1e-5;
        const SHOWER_WITHIN = 1e-4;
        const shaderConstant32 = name => f(shaderConstant(name));
        const most = f(2 ** 24 - 1);
        const valueOf = (whole, high) => f(f(f(high) * f(whole)) / most);
        const modOf = (x, y) => f(x - f(y * Math.floor(f(x / y))));
        const rampOf = (a, b, x) =>
          f(Math.min(1, Math.max(0, f(f(x - a) / f(b - a)))));
        const shaderAt = (dots, time, isReef) => {
          const day = f(valueOf(dots[6], shaderConstant32('DAY')) + f(time));
          const dayP = f(
            modOf(day, shaderConstant32('DAY')) / shaderConstant32('DAY'),
          );
          const night = f(
            rampOf(
              shaderConstant32('NIGHT_FROM'),
              shaderConstant32('NIGHT_FULL'),
              dayP,
            ) - rampOf(shaderConstant32('NIGHT_UNTIL'), 1, dayP),
          );
          const dusk = f(
            f(
              Math.max(
                0,
                f(
                  1 -
                    f(
                      Math.abs(f(dayP - shaderConstant32('DUSK_AT'))) /
                        shaderConstant32('DUSK_REACH'),
                    ),
                ),
              ),
            ) +
              f(
                Math.max(
                  0,
                  f(
                    1 -
                      Math.max(
                        f(
                          f(shaderConstant32('DAWN_AT') - dayP) /
                            shaderConstant32('DAWN_REACH'),
                        ),
                        f(
                          f(dayP - shaderConstant32('DAWN_AT')) /
                            f(1 - shaderConstant32('DAWN_AT')),
                        ),
                      ),
                  ),
                ),
              ),
          );
          const seaT = f(
            valueOf(dots[9], shaderConstant32('TIDE_S')) + f(time),
          );
          const phi = f(
            modOf(seaT, shaderConstant32('TIDE_S')) /
              shaderConstant32('TIDE_S'),
          );
          const tide = f(
            0.5 - f(0.5 * f(Math.cos(f(shaderConstant32('TURN') * phi)))),
          );
          const passing = (a, b, c, d) =>
            f(
              f(
                Math.min(
                  rampOf(shaderConstant32(a), shaderConstant32(b), phi),
                  f(1 - rampOf(shaderConstant32(c), shaderConstant32(d), phi)),
                ),
              ) * f(1 - night),
            );
          return {
            day,
            seaT,
            night,
            dusk,
            level: isReef ? shaderConstant32('REEF_LEVEL') : tide,
            rain: passing(
              'RAIN_FROM',
              'RAIN_FULL',
              'RAIN_EASING',
              'RAIN_UNTIL',
            ),
            bow: passing('BOW_COMES', 'BOW_FULL', 'BOW_GOES', 'BOW_GONE'),
            across: f(
              f(Math.min(1, f(dayP / shaderConstant32('SUN_UNTIL')))) -
                rampOf(
                  shaderConstant32('NIGHT_UNTIL'),
                  shaderConstant32('SUN_BACK'),
                  dayP,
                ),
            ),
            up: f(
              f(
                1 -
                  rampOf(
                    shaderConstant32('SUN_FADES'),
                    shaderConstant32('SUN_GONE'),
                    dayP,
                  ),
              ) + rampOf(shaderConstant32('SUN_BACK'), 1, dayP),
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
            day: clock.secondsIntoDay(moment.wall, moment.zone),
            sea: clock.secondsSinceLowWater(moment.wall),
            time: 0,
            isReef,
          });
          for (const time of [0, 3660, rnd(i * 2.9 + 1) * 3700]) {
            const got = shaderAt(dots, time, isReef);
            const wall = moment.wall + time * 1000;
            const seconds = clock.secondsIntoDay(wall, moment.zone);
            const sky = skyOf({wall, zone: moment.zone});
            const sun = clock.sunAt(seconds);
            const level = tideLevelOf({hab: isReef ? 'reef' : 'tide', wall});
            worst.day = Math.max(worst.day, apart(got.day, seconds, STAGE.DAY));
            worst.sea = Math.max(
              worst.sea,
              apart(got.seaT, clock.secondsSinceLowWater(wall), STAGE.TIDE_S),
            );
            worst.light = Math.max(
              worst.light,
              Math.abs(got.night - sky.night),
              Math.abs(got.dusk - sky.dusk),
            );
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
        assert.ok(worst.day < DAY_CLOCK_WITHIN_S, 'the day: ' + worst.day);
        assert.ok(worst.sea < SEA_CLOCK_WITHIN_S, 'the sea: ' + worst.sea);
        assert.ok(worst.light < LIGHT_WITHIN, 'the light: ' + worst.light);
        assert.ok(worst.sun < LIGHT_WITHIN, 'the sun: ' + worst.sun);
        assert.ok(worst.level < LIGHT_WITHIN, 'the water: ' + worst.level);
        assert.ok(
          worst.passing < SHOWER_WITHIN,
          'the shower: ' + worst.passing,
        );
        if (process.env.STAGE_PRECISION) {
          console.log('stage precision', worst);
        }
      },
    );

    check(
      "the pool wakes as its cover comes off: the clock its creatures and its scenery move by starts where the cover stood, at no speed, never runs back, never faster than a third over, and is the true clock from the wake's end on, to the last figure; and the shader reckons it so",
      () => {
        const {WAKE_S, movedAt} = STAGE;
        assert.strictEqual(movedAt(0, 0), 0, 'where the cover stood');
        const step = 1 / 256;
        const speedAt = t => (movedAt(t + step, 0) - movedAt(t, 0)) / step;
        assert.ok(speedAt(0) < 0.01, 'from a stand: ' + speedAt(0));
        let most = 0;
        for (let t = 0; t < 2 * WAKE_S; t += step) {
          assert.ok(speedAt(t) >= 0, 'it never runs back: ' + t);
          assert.ok(movedAt(t, 0) <= t, 'nor ahead: ' + t);
          most = Math.max(most, speedAt(t));
        }
        assert.ok(Math.abs(most - 4 / 3) < 0.01, 'at its fastest: ' + most);
        assert.ok(Math.abs(speedAt(WAKE_S - step) - 1) < 0.01);
        for (const t of [WAKE_S, WAKE_S + step, 60, 3700]) {
          assert.strictEqual(movedAt(t, 0), t, 'the true clock at ' + t);
        }
        for (const t of [0, step, 1, 60]) {
          assert.strictEqual(movedAt(t), t, 'awake from the first: ' + t);
        }
        for (const part of [
          'const asleep = 1 - min(wokenFor / WAKE_S, 1);',
          'return wokenFor * asleep * asleep;',
          'const wokenBefore = valueOf(highOf(wholeAt(8)), 0, WAKE_S, HALF_WHOLE);',
          'const moved = time - lagAt(wokenBefore + time);',
          'const tm = valueOf(wholeAt(7), 0, TM_SPAN, WHOLE) + moved;',
          'told.at(vec2(MOST_CREATURES, 2)).x;',
          'told.at(vec2(MOST_CREATURES, 2)).y;',
          'const aNow = one.y + one.z * moved;',
          'const bNow = two.y + two.z * moved;',
          'swellAt(x, two.y, two.x, moved)',
          'const prey = footOf(meal.y, moved);',
          'footOf(meal.y, movedNow()) +',
        ]) {
          assert.ok(shader.includes(part), 'the shader wakes so: ' + part);
        }
      },
    );

    check(
      'a picture painted while the pool wakes takes the wake up where it is: from its first moment on its clock is the one the picture before it keeps',
      () => {
        const {WAKE_S, movedAt} = STAGE;
        for (const wokenFor of [0.5, 2.8, 3.8, WAKE_S, 9]) {
          for (const t of [0, 0.25, 1, 3, 20]) {
            const goesOn = wokenFor + movedAt(t, wokenFor);
            const before = movedAt(wokenFor + t, 0);
            assert.ok(
              Math.abs(goesOn - before) < 1e-12,
              `${wokenFor} and ${t}: ${goesOn - before}`,
            );
          }
        }
      },
    );

    check(
      "a picture's dots say how long the pool has been awake: not at all under a cover and with it gone, as long as it is told where it is told, and awake where not; and the reef beside it",
      () => {
        const stepS = STAGE.WAKE_S / 4095;
        for (const hab of ['tide', 'reef']) {
          const state = sim.newState(0);
          state.hab = hab;
          const session = new Session(state, () => 0.5);
          const said = options =>
            STAGE.readStage(
              dotsOf(poolPicture(session, {...staging, time: 9, ...options})),
            );
          const covered = poolPicture(session, {
            ...staging,
            time: 9,
            covered: {lead: 0, limit: 131072},
          });
          const uncoveredStage = STAGE.readStage(dotsOf(uncovered(covered)));
          assert.strictEqual(uncoveredStage.wokenFor, 0);
          assert.strictEqual(said({}).wokenFor, STAGE.WAKE_S);
          assert.strictEqual(said({wokenFor: 70}).wokenFor, STAGE.WAKE_S);
          assert.ok(Math.abs(said({wokenFor: 2.5}).wokenFor - 2.5) < stepS);
          for (const wokenFor of [0, 2.5, STAGE.WAKE_S]) {
            assert.strictEqual(said({wokenFor}).isReef, hab === 'reef');
          }
        }
      },
    );

    check(
      "the band the water's edge moves in holds the wave at every tide, and the walls stand in it as art.js builds them: the shader's table is their edge",
      () => {
        const {width, height} = STAGE.PICTURE;
        const reach = WAVE.height[0] + WAVE.height[1];
        assert.ok(STAGE.BAND.top < surfaceYOf(height, 1) - reach);
        assert.ok(STAGE.BAND.foot.tide > surfaceYOf(height, 0) + reach);
        assert.ok(
          STAGE.BAND.foot.reef > surfaceYOf(height, STAGE.REEF_LEVEL) + reach,
        );
        for (const part of [
          'const base = Math.max(14, W * 0.032);',
          'f.moveTo(mirror(-W * BEYOND_WALLS), H * 0.11);',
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
        const walls = shaderTableRows('WALLS');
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
          assert.ok(Math.abs(shaderConstant(name) - value) < 1e-9, name);
        }
        const foot = STAGE.BAND.foot.tide + STAGE.BAND.past;
        const rows = Math.ceil((foot - band.WALL_TOP) / band.WALL_STEP);
        assert.ok(STAGE.BAND.top > band.WALL_TOP);
        for (const row of walls.slice(0, rows + 1)) {
          assert.ok(
            Math.max(...row) + band.WALL_EDGE_HALF + 1 <
              shaderConstant('WALL_REACH'),
          );
        }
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
        assert.strictEqual(
          (shaderConstant('LIGHT_COLUMNS') - 1) *
            shaderConstant('LIGHT_STEP_X'),
          width,
        );
        assert.strictEqual(
          (shaderConstant('LIGHT_ROWS') - 1) * shaderConstant('LIGHT_STEP_Y'),
          height,
        );
        for (const stop of ['DUSK_UPPER_AT', 'DUSK_LOWER_AT']) {
          const at =
            (shaderConstant(stop) * height) / shaderConstant('LIGHT_STEP_Y');
          assert.ok(Math.abs(at - Math.round(at)) < 1e-9, stop);
        }
      },
    );

    const lightOrder = [
      'Math.min(W, H) * 0.45',
      "g.addColorStop(1, 'rgba(4,30,46,0.32)');",
      'g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`);',
      'g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`);',
      'g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`);',
      'g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`);',
      'c.fillStyle = `rgba(8,16,62,${0.56 * night})`;',
    ];
    expectPaintPoolCallsInOrder(painter);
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
      assert.strictEqual(shaderConstant(name), value, name);
    }
    for (const color of [
      '255, 96, 60',
      '255, 170, 80',
      '255, 150, 90',
      '90, 50, 130',
    ]) {
      assert.ok(shader.includes(`vec3(${color})`), color);
    }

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
      assert.strictEqual(shaderConstant(name), value, name);
    }

    const near = (a, b, by) => Math.abs(a - b) < by;
    const marks = sandMarks(STAGE.PICTURE.width, STAGE.PICTURE.height);
    const u = unitOf(STAGE.PICTURE.width, STAGE.PICTURE.height);
    const hex = color =>
      [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const ripples = shaderTableRows('RIPPLES');
    assert.strictEqual(ripples.length, marks.ripples.length);
    marks.ripples.forEach(({x, y, w}, i) => {
      const [rx, ry, rw] = ripples[i];
      assert.ok(near(rx, x, 1e-3) && near(ry, y, 1e-3) && near(rw, w, 1e-3));
    });
    const pebbles = shaderTableRows('PEBBLES');
    const pebbleColors = shaderTableRows('PEBBLE_COLORS');
    assert.strictEqual(pebbles.length, marks.pebbles.length);
    marks.pebbles.forEach(({x, y, q, fill}, i) => {
      const [px, py, pq, color] = pebbles[i];
      assert.ok(near(px, x, 1e-3) && near(py, y, 1e-3) && near(pq, q, 1e-3));
      assert.deepStrictEqual(pebbleColors[color], hex(fill));
    });
    const scallops = shaderTableRows('SCALLOPS');
    const scallopColors = shaderTableRows('SCALLOP_COLORS');
    assert.strictEqual(scallops.length, marks.scallops.length);
    marks.scallops.forEach(({x, y, q, turn, fill}, i) => {
      const [sx, sy, sTurn, color] = scallops[i];
      assert.ok(near(sx, x, 1e-3) && near(sy, y, 1e-3));
      assert.ok(near(sTurn, turn, 1e-5));
      assert.strictEqual(shaderConstant('SCALLOP_SIZE'), q);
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
      assert.ok(Math.abs(shaderConstant(name) - value) < 1e-9, name);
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

    check(
      "what moves under and on the water is drawn by the shader as the painter draws it: the same things, in its order, by its numbers, a length in the painter's unit being that many of the picture's",
      () => {
        const W = STAGE.PICTURE.width;
        const H = STAGE.PICTURE.height;
        const unit = unitOf(W, H);
        const inPainterUnits = value => Number((value / unit).toFixed(6));
        const rgb = name =>
          [
            shaderConstant(name + '_R'),
            shaderConstant(name + '_G'),
            shaderConstant(name + '_B'),
          ].join();
        const sandTop = shaderConstant('SAND_TOP');
        expectPaintPoolCallsInOrder(painter);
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
          `if (tideLevel > ${shaderConstant('SPARKLE_FROM')}) {`,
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
          `const lean = (0.5 - (${shaderConstant('SUN_FROM')} + ${shaderConstant('SUN_ACROSS')} * sunK)) * ${inPainterUnits(shaderConstant('SHAFT_LEAN'))} * u;`,
          `for (let i = 0; i < ${shaderConstant('SHAFTS')}; i++) {`,
          `const drift = swing(tm, ${shaderConstant('SHAFT_RATE')}, i * ${shaderConstant('SHAFT_TURN')}, ${shaderConstant('SHAFT_DRIFT')});`,
          'const angle = tm * speed + phase;',
          'at: Math.sin(angle) * range};',
          `const x = W * (${shaderConstant('SHAFT_FIRST')} + i * ${shaderConstant('SHAFT_APART')}) + drift.at;`,
          `const w = (${inPainterUnits(shaderConstant('SHAFT_WIDTH'))} + (i % 2) * ${inPainterUnits(shaderConstant('SHAFT_WIDER'))}) * u;`,
          'const g = c.createLinearGradient(0, sy, 0, fy);',
          '`rgba(' +
            rgb('SHAFT') +
            ',${(' +
            `${shaderConstant('SHAFT_ALPHA')} + ${shaderConstant('SHAFT_TIDE')} * tideLevel) * (1 - night * ${shaderConstant('SHAFT_NIGHT')})` +
            '})`,',
          `g.addColorStop(1, 'rgba(${rgb('SHAFT')},0)');`,
          `c.moveTo(x, sy - ${shaderConstant('SHAFT_ABOVE')});`,
          `c.lineTo(x + w, sy - ${shaderConstant('SHAFT_ABOVE')});`,
          `c.lineTo(x + w * ${1 + shaderConstant('SHAFT_SPREAD')} + lean, fy + ${shaderConstant('SHAFT_BELOW')});`,
          `c.lineTo(x + lean - w * ${shaderConstant('SHAFT_SPREAD')}, fy + ${shaderConstant('SHAFT_BELOW')});`,
          `c.lineWidth = ${inPainterUnits(2 * shaderConstant('CAUSTIC_HALF'))} * u;`,
          `c.strokeStyle = 'rgba(${rgb('CAUSTIC')},${shaderConstant('CAUSTIC_ALPHA')})';`,
          `for (let k = 0; k < ${shaderConstant('CAUSTICS')}; k++) {`,
          `for (let x = ${shaderConstant('CAUSTIC_FROM')}; x <= W + 20; x += ${shaderConstant('CAUSTIC_STEP')}) {`,
          `(k * (H - fy)) / ${shaderConstant('CAUSTICS')} +`,
          `Math.sin(x * ${shaderConstant('CAUSTIC_ACROSS_0')} + tm * ${shaderConstant('CAUSTIC_RATE_0')} + k * ${shaderConstant('CAUSTIC_APART_0')}) * ${inPainterUnits(shaderConstant('CAUSTIC_HEIGHT_0'))} * u +`,
          `Math.sin(x * ${shaderConstant('CAUSTIC_ACROSS_1')} - tm * ${-shaderConstant('CAUSTIC_RATE_1')} + k) * ${inPainterUnits(shaderConstant('CAUSTIC_HEIGHT_1'))} * u;`,
          `c.fillStyle = 'rgba(${rgb('SCHOOL')},${shaderConstant('SCHOOL_ALPHA')})';`,
          `for (let i = 0; i < ${shaderConstant('SCHOOL')}; i++) {`,
          `const way = (tm * ${shaderConstant('SCHOOL_PACE')} + i * 0.045 + rnd(i * 2.2) * 0.05) % ${shaderConstant('SCHOOL_SPAN')};`,
          `const x = (way - ${shaderConstant('SCHOOL_LEAD')}) * W;`,
          `sy + (fy - sy) * (0.32 + rnd(i * 3.7) * 0.16) + Math.sin(tm + i) * ${shaderConstant('SCHOOL_BOB')};`,
          'const q = (4 + rnd(i) * 2.5) * u;',
          `c.ellipse(x, y, q, q * ${shaderConstant('SCHOOL_FLAT')}, 0, 0, 7);`,
          `c.moveTo(x - q * ${shaderConstant('TAIL_FROM')}, y);`,
          `c.lineTo(x - q * ${shaderConstant('TAIL_TO')}, y - q * ${shaderConstant('TAIL_HALF')});`,
          `c.lineTo(x - q * ${shaderConstant('TAIL_TO')}, y + q * ${shaderConstant('TAIL_HALF')});`,
          'const g = c.createLinearGradient(0, sy, 0, H);',
          `g.addColorStop(0, 'rgba(${rgb('WASH_TOP')},${shaderConstant('WASH_TOP').toFixed(2)})');`,
          `g.addColorStop(1, 'rgba(${rgb('WASH_FOOT')},${shaderConstant('WASH_FOOT')})');`,
          'c.fillRect(0, sy, W, H - sy);',
          `for (let i = 0; i < ${shaderConstant('BLOOM_LIGHTS')}; i++) {`,
          'const a = rnd(i * 3.7 + 9);',
          'const b = rnd(i * 1.3 + 4);',
          `const k = (tm / (${shaderConstant('BLOOM_RISE')} + a * ${shaderConstant('BLOOM_RISE_MORE')}) + b) % 1;`,
          `const x = (${shaderConstant('BLOOM_FROM')} + ${shaderConstant('BLOOM_ACROSS')} * a) * W + Math.sin(tm + i) * ${inPainterUnits(shaderConstant('BLOOM_SWAY'))} * u;`,
          'const y = H - k * (H - sy);',
          `const tw = 0.5 + 0.5 * Math.sin(tm * ${shaderConstant('BLOOM_TWINKLE')} + i * ${shaderConstant('BLOOM_APART')});`,
          `A.blob(c, x, y, ${inPainterUnits(shaderConstant('HALO_SIZE'))} * u, ${inPainterUnits(shaderConstant('HALO_SIZE'))} * u, ` +
            '`rgba(' +
            rgb('HALO') +
            ',${' +
            shaderConstant('HALO_ALPHA') +
            ' * tw})`);',
          `${inPainterUnits(shaderConstant('HEART_SIZE'))} * u,`,
          '`rgba(' +
            rgb('HEART') +
            ',${' +
            shaderConstant('HEART_ALPHA') +
            ' * tw * Math.sin(k * Math.PI)})`,',
          `for (let i = 0; i < ${shaderConstant('SPECKS')}; i++) {`,
          'const a = rnd(i * 2.3 + 5);',
          'const b = rnd(i * 4.1 + 2);',
          `((a + tm * ${shaderConstant('SPECK_PACE')} * (${shaderConstant('SPECK_PACE_LEAST')} + b)) % 1) * W,`,
          `sy + ${shaderConstant('SPECK_DOWN')} + ((b + Math.sin(tm * ${shaderConstant('SPECK_BOB_RATE')} + a * ${shaderConstant('SPECK_BOB_APART')}) * ${shaderConstant('SPECK_BOB')} + 1) % 1) * (fy - sy),`,
          `(${inPainterUnits(shaderConstant('SPECK_SIZE'))} + a * ${inPainterUnits(shaderConstant('SPECK_LARGER'))}) * u,`,
          `'rgba(${rgb('SPECK')},${shaderConstant('SPECK_ALPHA')})',`,
          `c.lineWidth = ${2 * shaderConstant('BUBBLE_EDGE_HALF')};`,
          `for (let i = 0; i < ${shaderConstant('BUBBLES')}; i++) {`,
          'const a = rnd(i * 6.7 + 3);',
          'const b = rnd(i * 1.9 + 8);',
          `const p = (tm / (${shaderConstant('BUBBLE_RISE')} + a * ${shaderConstant('BUBBLE_RISE_MORE')}) + a) % 1;`,
          `const q = (${inPainterUnits(shaderConstant('BUBBLE_SIZE'))} + a * ${inPainterUnits(shaderConstant('BUBBLE_LARGER'))}) * u;`,
          `const wobble = swing(tm, ${shaderConstant('BUBBLE_WOBBLE_RATE')}, a * ${shaderConstant('BUBBLE_WOBBLE_APART')}, ${shaderConstant('BUBBLE_WOBBLE')});`,
          `const x = (${shaderConstant('BUBBLE_FROM')} + ${shaderConstant('BUBBLE_ACROSS')} * b) * W + wobble.at;`,
          `const y = fy - p * (fy - sy - ${shaderConstant('BUBBLE_UNDER')});`,
          `c.fillStyle = 'rgba(255,255,255,${shaderConstant('BUBBLE_ALPHA').toFixed(2)})';`,
          `c.strokeStyle = 'rgba(255,255,255,${shaderConstant('BUBBLE_EDGE_ALPHA')})';`,
          `x - q * ${shaderConstant('SHINE_AT')},`,
          `y - q * ${shaderConstant('SHINE_AT')},`,
          `q * ${shaderConstant('SHINE_SIZE')},`,
          `'rgba(255,255,255,${shaderConstant('SHINE_ALPHA')})',`,
          `[0, 'rgba(255,255,255,${shaderConstant('LINE_ALPHA')})', ${2 * shaderConstant('LINE_HALF')}],`,
          `[${shaderConstant('UNDERLINE_DOWN')}, 'rgba(255,255,255,${shaderConstant('UNDERLINE_ALPHA')})', ${2 * shaderConstant('UNDERLINE_HALF')}],`,
          'c.lineTo(x, waveY(x, tm) + pass[0]);',
          'c.strokeStyle = `rgba(255,255,255,${' +
            shaderConstant('RING_ALPHA') +
            ' * rain})`;',
          `c.lineWidth = ${2 * shaderConstant('RING_HALF')};`,
          `for (let i = 0; i < ${shaderConstant('RINGS')}; i++) {`,
          `const k = (tm * ${shaderConstant('RING_RATE')} + rnd(i * 3.3)) % 1;`,
          `const x = rnd(i * 7.1 + Math.floor(tm * ${shaderConstant('RING_RATE')} + rnd(i * 3.3))) * W;`,
          `waveY(x, tm) + ${shaderConstant('RING_DOWN')},`,
          `(${inPainterUnits(shaderConstant('RING_WIDE'))} + k * ${inPainterUnits(shaderConstant('RING_WIDER'))}) * u,`,
          `(${inPainterUnits(shaderConstant('RING_HIGH'))} + k * ${inPainterUnits(shaderConstant('RING_HIGHER'))}) * u,`,
          'c.globalAlpha = 1 - k;',
          `c.fillStyle = 'rgba(255,255,255,${shaderConstant('FOAM_ALPHA')})';`,
          `for (let x = ${shaderConstant('FOAM_FROM')}; x <= W + 10; x += ${inPainterUnits(shaderConstant('FOAM_STEP'))} * u) {`,
          `Math.sin(x * ${shaderConstant('FOAM_ACROSS_0')} + tm * ${shaderConstant('FOAM_RATE_0')}) +`,
          `Math.sin(x * ${shaderConstant('FOAM_ACROSS_1')} - tm * ${-shaderConstant('FOAM_RATE_1')}) * ${shaderConstant('FOAM_WEAKER')} +`,
          `tideLevel * ${shaderConstant('FOAM_TIDE')};`,
          `if (patch < ${shaderConstant('FOAM_LEAST')}) {`,
          `(${inPainterUnits(shaderConstant('FOAM_SIZE'))} + (patch - ${shaderConstant('FOAM_LEAST')}) * ${inPainterUnits(shaderConstant('FOAM_LARGER'))}) *`,
          `(${shaderConstant('FOAM_SMALL')} + ${shaderConstant('FOAM_FLUTTER')} * Math.sin(x * ${shaderConstant('FOAM_FLUTTER_ACROSS')} + tm * ${shaderConstant('FOAM_FLUTTER_RATE')}));`,
          `c.arc(x, waveY(x, tm) - q * ${shaderConstant('FOAM_LIFT')}, q, 0, 7);`,
          `for (let i = 0; i < ${shaderConstant('SPARKLES')}; i++) {`,
          'const x = rnd(i * 3.3 + 1) * W;',
          `const tw = Math.max(0, Math.sin(tm * ${shaderConstant('SPARKLE_RATE')} + i * ${shaderConstant('SPARKLE_APART')}));`,
          `waveY(x, tm) + ${shaderConstant('SPARKLE_DOWN')},`,
          `${inPainterUnits(shaderConstant('SPARKLE_SIZE'))} * tw * tideLevel * u,`,
          `'rgba(${rgb('SPARKLE')},${shaderConstant('SPARKLE_ALPHA')})',`,
        ]) {
          assert.ok(painter.includes(part), 'the painter draws so: ' + part);
        }
        assert.ok(
          new RegExp(
            `fy \\+\\s+${shaderConstant('CAUSTIC_DOWN')} \\+\\s+\\(k \\*`,
          ).test(painter),
        );
        for (const part of [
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
          'vec4(vec3(shine + behind * (shine.g - shine)), shine.g);',
          '(line * (HEIGHT - SAND_TOP)) / CAUSTICS +',
          'sin(x * CAUSTIC_ACROSS_0 + tm * CAUSTIC_RATE_0 + line * CAUSTIC_APART_0) *',
          'sin(x * CAUSTIC_ACROSS_1 + tm * CAUSTIC_RATE_1 + line * CAUSTIC_APART_1) *',
          '(index - line * CAUSTIC_PARTS + CAUSTIC_FIRST) * CAUSTIC_STEP;',
          'vec3(paintOf(CAUSTIC_R, CAUSTIC_G, CAUSTIC_B, CAUSTIC_ALPHA).rgb),',
          'vec4(spot.a * (coverOf(abs(spot.b.x) - CAUSTIC_HALF) * coverOf(-spot.b.w))),',
          'const fish = SCATTERED.at(SCHOOL_ROW + one);',
          'const way = mod(tm * SCHOOL_PACE + fish.x, SCHOOL_SPAN);',
          '(way - SCHOOL_LEAD) * WIDTH + own.x,',
          'top + (SAND_TOP - top) * fish.y + sin(tm + one) * SCHOOL_BOB + own.y,',
          'paintOf(SCHOOL_R, SCHOOL_G, SCHOOL_B, SCHOOL_ALPHA),',
          'const body = ovalOut(off, vec2(which, which * SCHOOL_FLAT));',
          'const slope = TAIL_HALF / (TAIL_TO - TAIL_FROM);',
          '-off.x - which * TAIL_TO,',
          '(abs(off.y) + (off.x + which * TAIL_FROM) * slope) /',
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
          'const speck = SCATTERED.at(one);',
          'fract(speck.x + tm * SPECK_PACE * (SPECK_PACE_LEAST + speck.y)) * WIDTH,',
          'sin(tm * SPECK_BOB_RATE + speck.x * SPECK_BOB_APART) * SPECK_BOB +',
          '(SAND_TOP - top),',
          'reach = SPECK_SIZE + SCATTERED.at(one).x * SPECK_LARGER;',
          'paint = paintOf(SPECK_R, SPECK_G, SPECK_B, SPECK_ALPHA);',
          'const bubble = SCATTERED.at(BUBBLE_ROW + one - SPECKS);',
          'tm / (BUBBLE_RISE + bubble.x * BUBBLE_RISE_MORE) + bubble.x,',
          '(BUBBLE_FROM + BUBBLE_ACROSS * bubble.y) * WIDTH +',
          'sin(tm * BUBBLE_WOBBLE_RATE + bubble.x * BUBBLE_WOBBLE_APART) *',
          'SAND_TOP - risen * (SAND_TOP - top - BUBBLE_UNDER),',
          'reach = BUBBLE_SIZE + bubble.x * BUBBLE_LARGER;',
          '(1 - BUBBLE_ALPHA * amount) *',
          '(1 - BUBBLE_EDGE_ALPHA * coverOf(abs(d) - BUBBLE_EDGE_HALF)) *',
          'length(vec2(off + reach * SHINE_AT)) - reach * SHINE_SIZE,',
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
          '? min(point.y - waveAt(point.x, level), shownAt(point))',
          'const shownAt = (s: vec2): number => outOfWalls(s) - WALL_EDGE_HALF;',
          'instances: CAUSTICS * CAUSTIC_PARTS,',
          'instances: SCHOOL + LINE_PARTS + RINGS,',
          'if (row > 3.5 || column > SCHOOL * 4 - 0.5) {',
          'const corner = fishAt(fish, column - fish * 4, tm, top);',
          'return vec4(1 - frontAt(vec2(corner.xy)), 0, 0, 0);',
          'const fish = fishAt(one, vertex, tm, surfaceAt(now.x));',
          ') * told.at(vec2(one * 4 + vertex, 3)).x,',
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
        const svgContext = readFileSync(
          new URL('../src/adapter/claude/svg_context.js', import.meta.url),
          'utf8',
        );
        assert.ok(
          svgContext.includes("this.globalCompositeOperation === 'lighter'"),
        );
        assert.ok(svgContext.includes('? \' style="mix-blend-mode:screen"\''));
        assert.ok(!/blend:/.test(shader), 'no pass adds');
        assert.ok(
          shaderConstant('SCHOOL') * 4 <= shaderConstant('MOST_CREATURES'),
        );
        check(
          "the gold the pool's paint takes out again where no water is runs straight from the gold at the highest surface to the gold at the foot, and is never more than 2.5 of 255 from the gold itself, wherever the tide stands",
          () => {
            const lanes = name =>
              ['_R', '_G', '_B'].map(lane => shaderConstant(name + lane) / 255);
            const mixed = (from, to, t) =>
              from.map((v, i) => v + (to[i] - v) * t);
            const within = t => Math.min(1, Math.max(0, t));
            const behindAt = y =>
              y < sandTop
                ? mixed(
                    lanes('WATER_TOP'),
                    lanes('WATER_MID'),
                    within(
                      (y - shaderConstant('WATER_TOP')) /
                        (shaderConstant('WATER_MID') -
                          shaderConstant('WATER_TOP')),
                    ),
                  )
                : mixed(
                    lanes('SAND_TOP'),
                    lanes('SAND_FOOT'),
                    (y - sandTop) / (H - sandTop),
                  );
            const goldAt = (y, top) => {
              const wash = mixed(
                [...lanes('WASH_TOP'), shaderConstant('WASH_TOP')],
                [...lanes('WASH_FOOT'), shaderConstant('WASH_FOOT')],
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
              H *
              (shaderConstant('SURFACE_LOW') -
                shaderConstant('SURFACE_TIDE') * level);
            const ends = ['GOLD_TOP', 'GOLD_FOOT'].map(name => [
              shaderConstant(name + '_R'),
              shaderConstant(name + '_G'),
              shaderConstant(name + '_B'),
              shaderConstant(name + '_G'),
            ]);
            [
              goldAt(surfaceAt(1), surfaceAt(1)),
              goldAt(H, surfaceAt(1)),
            ].forEach((gold, end) =>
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
                    Math.abs(lane - about[i]) * 255 < GOLD_WITHIN_OF_255,
                    `gold about ${level} ${y}`,
                  ),
                );
              }
            }
          },
        );

        const scattered = shaderTableRows('SCATTERED');
        const coarse = 5.1e-4;
        const fine = 5.1e-7;
        const specks = shaderConstant('SPECKS');
        const lights = shaderConstant('BLOOM_LIGHTS');
        const school = shaderConstant('SCHOOL');
        const sparkles = shaderConstant('SPARKLES');
        const bubbles = shaderConstant('BUBBLES');
        assert.strictEqual(shaderConstant('SCHOOL_ROW'), specks);
        assert.strictEqual(
          shaderConstant('BUBBLE_ROW'),
          specks + Math.max(school, sparkles),
        );
        assert.strictEqual(
          scattered.length,
          shaderConstant('BUBBLE_ROW') + bubbles,
        );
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
          const row = scattered[shaderConstant('SCHOOL_ROW') + i];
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
          const row = scattered[shaderConstant('BUBBLE_ROW') + i];
          assert.ok(near(row[0], rnd(i * 6.7 + 3), fine), 'bubble ' + i);
          assert.ok(near(row[1], rnd(i * 1.9 + 8), coarse), 'bubble ' + i);
          assert.deepStrictEqual(row.slice(2), [0, 0]);
        }

        let foams = 0;
        for (
          let x = shaderConstant('FOAM_FROM');
          x <= W + 10;
          x += shaderConstant('FOAM_STEP')
        ) {
          foams++;
        }
        assert.strictEqual(shaderConstant('FOAMS'), foams);
        assert.ok(painter.includes('for (let x = 0; x <= W + 12; x += 12) {'));
        assert.ok(W / shaderConstant('LINE_PARTS') <= 2 * 12);

        const walls = shaderTableRows('WALLS');
        const edge = shaderConstant('WALL_EDGE_HALF');
        const widest = Math.max(...walls.flat());
        assert.ok(
          widest + edge + 1 <= shaderConstant('WALL_WIDEST'),
          String(widest),
        );
        assert.ok(
          shaderConstant('WALL_WIDEST') < widest + edge + 8,
          'and not much more',
        );
        const swell =
          shaderConstant('CAUSTIC_HEIGHT_0') +
          shaderConstant('CAUSTIC_HEIGHT_1');
        const linesTop =
          sandTop +
          shaderConstant('CAUSTIC_DOWN') -
          swell -
          shaderConstant('CAUSTIC_HALF');
        const firstX =
          shaderConstant('CAUSTIC_FROM') +
          shaderConstant('CAUSTIC_FIRST') * shaderConstant('CAUSTIC_STEP');
        const lastX =
          firstX +
          shaderConstant('CAUSTIC_PARTS') * shaderConstant('CAUSTIC_STEP');
        for (let y = Math.ceil(linesTop); y <= H; y++) {
          const row = Math.min(
            (y - shaderConstant('WALL_TOP')) / shaderConstant('WALL_STEP'),
            walls.length - 1,
          );
          const upper = Math.min(Math.floor(row), walls.length - 2);
          const edgeAt = side =>
            walls[upper][side] +
            (walls[upper + 1][side] - walls[upper][side]) * (row - upper);
          assert.ok(edgeAt(0) + edge > firstX, 'left wall hides their start');
          assert.ok(W - edgeAt(1) - edge < lastX, 'right wall hides their end');
        }

        const leans = [0, 1].map(
          p =>
            (0.5 -
              (shaderConstant('SUN_FROM') + shaderConstant('SUN_ACROSS') * p)) *
            shaderConstant('SHAFT_LEAN'),
        );
        assert.ok(shaderConstant('GLOW_FROM') <= -Math.max(...leans));
        assert.ok(
          shaderConstant('GLOW_FROM') +
            (shaderConstant('GLOW_COLUMNS') - 1) *
              shaderConstant('GLOW_STEP') >=
            W - Math.min(...leans),
        );
        assert.ok(shaderConstant('GLOW_FAR') > 4 * shaderConstant('GLOW_STEP'));

        const stageSource = readFileSync(
          new URL('../src/adapter/claude/stage.js', import.meta.url),
          'utf8',
        );
        const widestWindow = Number(
          /const WIDEST_WINDOW = ([0-9.]+);/.exec(stageSource)[1],
        );
        const windowArea = W * (W / widestWindow);
        const pad = shaderConstant('PAD');
        const HONEST_SLACK = 0.006;
        const expectCoverDeclaredHonestly = (name, area) => {
          const cover = shaderConstant(name);
          assert.ok(cover >= area / windowArea, `${name} ${area / windowArea}`);
          assert.ok(
            cover < area / windowArea + HONEST_SLACK,
            `${name} is small`,
          );
        };
        const steepest =
          shaderConstant('CAUSTIC_ACROSS_0') *
            shaderConstant('CAUSTIC_HEIGHT_0') +
          shaderConstant('CAUSTIC_ACROSS_1') *
            shaderConstant('CAUSTIC_HEIGHT_1');
        expectCoverDeclaredHonestly(
          'CAUSTIC_COVER',
          shaderConstant('CAUSTICS') *
            shaderConstant('CAUSTIC_PARTS') *
            shaderConstant('CAUSTIC_STEP') *
            2 *
            (shaderConstant('CAUSTIC_HALF') + pad) *
            Math.sqrt(1 + steepest * steepest),
        );
        let fishArea = 0;
        for (let i = 0; i < school; i++) {
          const long = scattered[shaderConstant('SCHOOL_ROW') + i][2];
          fishArea +=
            (long + long * shaderConstant('TAIL_TO') + 2 * pad) *
            2 *
            (long * shaderConstant('TAIL_HALF') + pad);
        }
        const linesArea =
          W *
          (shaderConstant('LINE_HALF') +
            shaderConstant('UNDERLINE_DOWN') +
            shaderConstant('UNDERLINE_HALF') +
            2 * pad);
        const ringsArea =
          shaderConstant('RINGS') *
          2 *
          (shaderConstant('RING_WIDE') +
            shaderConstant('RING_WIDER') +
            shaderConstant('RING_HALF') +
            pad) *
          2 *
          (shaderConstant('RING_HIGH') +
            shaderConstant('RING_HIGHER') +
            shaderConstant('RING_HALF') +
            pad);
        expectCoverDeclaredHonestly(
          'UNDER_COVER',
          fishArea + linesArea + ringsArea,
        );
        const square = reach => (2 * (reach + pad)) ** 2;
        let roundArea =
          lights *
            (square(shaderConstant('HALO_SIZE')) +
              square(shaderConstant('HEART_SIZE'))) +
          sparkles * square(shaderConstant('SPARKLE_SIZE'));
        for (let i = 0; i < specks; i++) {
          roundArea += square(
            shaderConstant('SPECK_SIZE') +
              scattered[i][0] * shaderConstant('SPECK_LARGER'),
          );
        }
        for (let i = 0; i < bubbles; i++) {
          roundArea += square(
            shaderConstant('BUBBLE_SIZE') +
              scattered[shaderConstant('BUBBLE_ROW') + i][0] *
                shaderConstant('BUBBLE_LARGER') +
              shaderConstant('BUBBLE_EDGE_HALF'),
          );
        }
        let foamArea = 0;
        for (let tm = 0; tm < 2000; tm += 0.37) {
          let area = 0;
          for (let i = 0; i < foams; i++) {
            const x =
              shaderConstant('FOAM_FROM') + i * shaderConstant('FOAM_STEP');
            const thick =
              Math.sin(
                x * shaderConstant('FOAM_ACROSS_0') +
                  tm * shaderConstant('FOAM_RATE_0'),
              ) +
              Math.sin(
                x * shaderConstant('FOAM_ACROSS_1') +
                  tm * shaderConstant('FOAM_RATE_1'),
              ) *
                shaderConstant('FOAM_WEAKER') +
              shaderConstant('FOAM_TIDE');
            if (thick >= shaderConstant('FOAM_LEAST')) {
              area += square(
                (shaderConstant('FOAM_SIZE') +
                  (thick - shaderConstant('FOAM_LEAST')) *
                    shaderConstant('FOAM_LARGER')) *
                  (shaderConstant('FOAM_SMALL') +
                    shaderConstant('FOAM_FLUTTER') *
                      Math.sin(
                        x * shaderConstant('FOAM_FLUTTER_ACROSS') +
                          tm * shaderConstant('FOAM_FLUTTER_RATE'),
                      )),
              );
            }
          }
          foamArea = Math.max(foamArea, area);
        }
        const crumbsArea =
          shaderConstant('EATERS') *
          shaderConstant('CRUMBS') *
          square(
            shaderConstant('CRUMB_SIZE') +
              shaderConstant('CRUMB_LEAST') +
              shaderConstant('BUBBLE_EDGE_HALF'),
          );
        expectCoverDeclaredHonestly(
          'OVER_COVER',
          roundArea + foamArea + crumbsArea,
        );

        expectPaintPoolCallsInOrder(painter);
        from = 0;
        for (const part of [
          "if (shows('sky')) {",
          'const sunK = sun.across;',
          'if (bow > 0.01) {',
          'const pace = 0.006 + k * 0.002;',
          'if (rain > 0.01) {',
          'A.fillPictureAndBeyond(c, W, 0, sy + 6);',
          'for (let i = 0; i < 70; i++) {',
          'const sail = (tm * 0.004 + 0.35) % 1.2;',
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
          'for (let i = 0; shows(SPECKS) && i < 30; i++) {',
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
              shaderConstant(name + lane)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('');
        const bowRows = shaderTableRows('BOW');
        for (const part of [
          `const sunX = W * (${shaderConstant('SUN_FROM')} + ${shaderConstant('SUN_ACROSS')} * sunK);`,
          `const sunY = H * (${shaderConstant('SUN_DOWN')} - Math.sin(sunK * Math.PI) * ${shaderConstant('SUN_CLIMB')});`,
          'const sunUp = sun.up;',
          'if (sunUp > 0.01) {',
          'const low = 1 - Math.sin(sunK * Math.PI);',
          `const sr = (${inPainterUnits(shaderConstant('SUN_SIZE'))} + low * ${inPainterUnits(shaderConstant('SUN_LARGER'))}) * u;`,
          `const warm = Math.round(${shaderConstant('SUN_G')} - low * ${shaderConstant('SUN_G_LESS')});`,
          `sr * ${shaderConstant('SUN_GLOW_FROM')},`,
          `sr * ${shaderConstant('SUN_GLOW_TO')},`,
          '`rgba(255,${warm},${Math.round(' +
            `${shaderConstant('SUN_GLOW_B')} - low * ${shaderConstant('SUN_GLOW_B_LESS')}` +
            ')},${' +
            `${shaderConstant('SUN_GLOW_ALPHA')} * sunUp` +
            '})`,',
          `g.addColorStop(1, 'rgba(255,${shaderConstant('SUN_GLOW_END_G')},${shaderConstant('SUN_GLOW_END_B')},0)');`,
          'c.fillStyle = `rgba(255,${warm},${Math.round(' +
            `${shaderConstant('SUN_B')} - low * ${shaderConstant('SUN_B_LESS')}` +
            ')},${sunUp})`;',
          'c.arc(sunX, sunY, sr, 0, 7);',
          ...bowRows.map(row => `'${row.join()}',`),
          `c.lineWidth = ${inPainterUnits(2 * shaderConstant('BOW_HALF'))} * u;`,
          'c.strokeStyle = `rgba(${col},${' +
            `${shaderConstant('BOW_ALPHA')} * bow` +
            '})`;',
          `c.arc(W * ${shaderConstant('BOW_X')}, sy + H * ${share(shaderConstant('BOW_DOWN') / H)}, H * ${share(shaderConstant('BOW_SIZE') / H)} - i * ${inPainterUnits(2 * shaderConstant('BOW_HALF'))} * u, Math.PI, 0);`,
          `for (let k = 0; k < ${shaderConstant('CLOUDS')}; k++) {`,
          `const row = k % ${shaderConstant('CLOUD_ROWS')};`,
          `const pace = ${shaderConstant('CLOUD_PACE')} + k * ${shaderConstant('CLOUD_FASTER')};`,
          `const way = (tm * pace + k * ${shaderConstant('CLOUD_APART')}) % ${shaderConstant('SKY_SPAN')};`,
          `const x = (way - ${shaderConstant('SKY_LEAD')}) * W;`,
          `const y = H * (${shaderConstant('CLOUD_DOWN')} + row * ${shaderConstant('CLOUD_LOWER')});`,
          `const q = (${inPainterUnits(shaderConstant('CLOUD_SIZE'))} + row * ${inPainterUnits(shaderConstant('CLOUD_LARGER'))}) * u;`,
          `const shade = Math.round(255 - rain * ${shaderConstant('CLOUD_DARKER')});`,
          'c.fillStyle = `rgba(${shade},${shade},${Math.min(255, shade + ' +
            shaderConstant('CLOUD_BLUER') +
            ')},${' +
            shaderConstant('CLOUD_ALPHA') +
            '})`;',
          'for (let j = -1; j <= 1; j++) {',
          `x + j * q * ${shaderConstant('PUFF_APART')},`,
          `y + Math.abs(j) * q * ${shaderConstant('PUFF_DOWN')},`,
          `q * ${shaderConstant('PUFF_WIDE')},`,
          `q * ${shaderConstant('PUFF_HIGH')},`,
          'c.fillStyle = `rgba(' +
            rgb('VEIL') +
            ',${' +
            `${shaderConstant('VEIL_ALPHA')} * rain` +
            '})`;',
          'c.strokeStyle = `rgba(' +
            rgb('STREAK') +
            ',${' +
            `${shaderConstant('STREAK_ALPHA')} * rain` +
            '})`;',
          `c.lineWidth = ${inPainterUnits(2 * shaderConstant('STREAK_HALF'))} * u;`,
          `for (let i = 0; i < ${shaderConstant('STREAKS')}; i++) {`,
          `const x = rnd(i * 1.9 + 4) * W * ${shaderConstant('STREAK_SPAN')};`,
          `const y = ((rnd(i * 5.3) + tm * (${shaderConstant('STREAK_RATE')} + rnd(i) * ${shaderConstant('STREAK_FASTER')})) % 1) * (sy + ${shaderConstant('STREAK_BELOW')});`,
          `c.moveTo(x - y * ${shaderConstant('STREAK_DRIFT')}, y);`,
          `c.lineTo(x - y * ${shaderConstant('STREAK_DRIFT')} - ${inPainterUnits(shaderConstant('STREAK_LEFT'))} * u, y + ${inPainterUnits(shaderConstant('STREAK_LONG'))} * u);`,
          `const sail = (tm * ${shaderConstant('BOAT_PACE')} + ${shaderConstant('BOAT_START')}) % ${shaderConstant('BOAT_SPAN')};`,
          `const bx = (sail - ${shaderConstant('BOAT_LEAD')}) * W;`,
          `const by = H * ${share(shaderConstant('BOAT_DOWN') / H)} + Math.sin(tm * ${shaderConstant('BOAT_BOB_RATE')}) * 1;`,
          `const q = ${inPainterUnits(shaderConstant('BOAT_SIZE'))} * u;`,
          `c.fillStyle = '${hexOf('HULL')}';`,
          `c.moveTo(bx - q, by - q * ${shaderConstant('HULL_HIGH')});`,
          `c.lineTo(bx + q, by - q * ${shaderConstant('HULL_HIGH')});`,
          `c.lineTo(bx + q * ${shaderConstant('HULL_BOW')}, by);`,
          `c.lineTo(bx - q * ${shaderConstant('HULL_STERN')}, by);`,
          "c.fillStyle = '#fff';",
          `c.moveTo(bx, by - q * ${shaderConstant('SAIL_FOOT')});`,
          `c.lineTo(bx, by - q * ${shaderConstant('SAIL_TOP')});`,
          `c.lineTo(bx + q * ${shaderConstant('SAIL_OUT')}, by - q * ${shaderConstant('SAIL_CORNER_FOOT')});`,
          `c.fillStyle = '#ff${shaderConstant('JIB_G').toString(16)}${shaderConstant('JIB_B').toString(16)}';`,
          `c.moveTo(bx - q * ${shaderConstant('JIB_MAST')}, by - q * ${shaderConstant('SAIL_FOOT')});`,
          `c.lineTo(bx - q * ${shaderConstant('JIB_MAST')}, by - q * ${shaderConstant('JIB_TOP')});`,
          `c.lineTo(bx - q * ${shaderConstant('JIB_OUT')}, by - q * ${shaderConstant('SAIL_CORNER_FOOT')});`,
          'c.strokeStyle = `rgba(' +
            rgb('GULL') +
            ',${' +
            `${shaderConstant('GULL_ALPHA')} * (1 - night)` +
            '})`;',
          `c.lineWidth = ${inPainterUnits(2 * shaderConstant('GULL_HALF'))} * u;`,
          `for (let k = 0; k < ${shaderConstant('GULLS')}; k++) {`,
          `const row = k % ${shaderConstant('GULL_ROWS')};`,
          `const pace = ${shaderConstant('GULL_PACE')} + k * ${shaderConstant('GULL_FASTER')};`,
          `const way = (tm * pace + k * ${shaderConstant('GULL_APART')}) % ${shaderConstant('SKY_SPAN')};`,
          `const soar = swing(tm, ${shaderConstant('GULL_SOAR_RATE')}, k * ${shaderConstant('GULL_TURN')}, ${shaderConstant('GULL_SOAR')});`,
          `const gx = (way - ${shaderConstant('SKY_LEAD')}) * W;`,
          `const gy = H * (${shaderConstant('GULL_DOWN')} + row * ${shaderConstant('GULL_LOWER')}) + soar.at;`,
          `const flap = Math.sin(tm * ${shaderConstant('GULL_FLAP_RATE')} + k * ${shaderConstant('GULL_TURN')}) * ${inPainterUnits(shaderConstant('GULL_FLAP'))} * u;`,
          `const g = (${inPainterUnits(shaderConstant('GULL_SIZE'))} + row) * u;`,
          'c.moveTo(gx - g, gy - flap);',
          `c.quadraticCurveTo(gx - g * ${shaderConstant('GULL_BEND')}, gy - g * ${shaderConstant('GULL_ARCH')}, gx, gy);`,
          `c.quadraticCurveTo(gx + g * ${shaderConstant('GULL_BEND')}, gy - g * ${shaderConstant('GULL_ARCH')}, gx + g, gy - flap);`,
          `c.fillStyle = 'rgba(${rgb('WEED')},${shaderConstant('WEED_ALPHA')})';`,
          'for (const side of [0, 1]) {',
          `for (let k = 0; k < ${shaderConstant('WEEDS')}; k++) {`,
          `const bx = side ? W - (${inPainterUnits(shaderConstant('WEED_FIRST'))} + k * ${inPainterUnits(shaderConstant('WEED_APART'))}) * u : (${inPainterUnits(shaderConstant('WEED_FIRST'))} + k * ${inPainterUnits(shaderConstant('WEED_APART'))}) * u;`,
          `const h = H * (${shaderConstant('WEED_HIGH')} - k * ${shaderConstant('WEED_LOWER')});`,
          `const tilt = swing(tm, ${shaderConstant('WEED_RATE')}, k * ${shaderConstant('WEED_TURN')} + side * ${shaderConstant('WEED_SIDE_TURN')}, (${inPainterUnits(shaderConstant('WEED_SWAY'))} * u) / h);`,
          `const sway = tilt.at * h + (side ? -1 : 1) * h * ${shaderConstant('WEED_LEAN')};`,
          `const w = ${inPainterUnits(shaderConstant('WEED_HALF'))} * u;`,
          `c.moveTo(bx - w, H + ${shaderConstant('WEED_BELOW')});`,
          `c.quadraticCurveTo(bx - w + sway * ${shaderConstant('WEED_LEFT_BEND')}, H - h * ${shaderConstant('WEED_LEFT_UP')}, bx + sway, H - h);`,
          `c.quadraticCurveTo(bx + w + sway * ${shaderConstant('WEED_RIGHT_BEND')}, H - h * ${shaderConstant('WEED_RIGHT_UP')}, bx + w, H + ${shaderConstant('WEED_BELOW')});`,
          'const x = rnd(i * 3.1 + 7) * W;',
          `const y = rnd(i * 5.7 + 1) * H * ${shaderConstant('STAR_SKY')};`,
          `const tw = 0.5 + 0.5 * Math.sin(tm * ${shaderConstant('STAR_RATE')} + i * ${shaderConstant('STAR_APART')});`,
          `if (y < waveY(x, tm) - ${shaderConstant('STAR_CLEAR')}) {`,
          `(${inPainterUnits(shaderConstant('STAR_SIZE'))} + rnd(i) * ${inPainterUnits(shaderConstant('STAR_LARGER'))}) * u,`,
          '`rgba(' +
            rgb('STAR') +
            ',${night * (' +
            `${shaderConstant('STAR_FAINT')} + ${share(1 - shaderConstant('STAR_FAINT'))} * tw` +
            ')})`,',
          `const mx = W * ${share(shaderConstant('MOON_X') / W)};`,
          `const my = Math.min(H * ${share(shaderConstant('MOON_Y') / H)}, sy - 26 * u);`,
          `const mr = ${inPainterUnits(shaderConstant('MOON_SIZE'))} * u;`,
          'if (my > mr) {',
          `const g = c.createRadialGradient(mx, my, mr * ${shaderConstant('MOON_GLOW_FROM')}, mx, my, mr * ${shaderConstant('MOON_GLOW_TO')});`,
          'g.addColorStop(0, `rgba(' +
            rgb('MOON_GLOW') +
            ',${' +
            `${shaderConstant('MOON_GLOW_ALPHA')} * night` +
            '})`);',
          `g.addColorStop(1, 'rgba(${rgb('MOON_GLOW')},0)');`,
          'A.blob(c, mx, my, mr, mr, `rgba(' + rgb('MOON') + ',${night})`);',
          `mx + mr * ${shaderConstant('DARK_RIGHT')},`,
          `my - mr * ${shaderConstant('DARK_UP')},`,
          `mr * ${shaderConstant('DARK_SIZE')},`,
          '`rgba(' + rgb('DARK') + ',${night})`,',
          `for (let i = 0; i < ${shaderConstant('PATH_BARS')}; i++) {`,
          `const w = (${inPainterUnits(shaderConstant('PATH_WIDE'))} - i * ${inPainterUnits(shaderConstant('PATH_NARROWER'))}) * u * (${shaderConstant('PATH_LEAST')} + ${share(1 - shaderConstant('PATH_LEAST'))} * Math.sin(tm * ${shaderConstant('PATH_RATE')} + i * ${shaderConstant('PATH_APART')}));`,
          `const y = sy + ${shaderConstant('PATH_DOWN')} + i * ${inPainterUnits(shaderConstant('PATH_STEP'))} * u;`,
          'c.fillStyle = `rgba(' +
            rgb('PATH') +
            ',${' +
            `${shaderConstant('PATH_ALPHA')} * night` +
            '})`;',
          `c.fillRect(mx - w / 2 + Math.sin(tm * ${shaderConstant('PATH_SWAY_RATE')} + i) * ${shaderConstant('PATH_SWAY')}, y, w, ${inPainterUnits(2 * shaderConstant('PATH_HALF'))} * u);`,
          `const k = night * (0.5 + 0.5 * Math.sin(tm * ${shaderConstant('GLIMMER_RATE')} + i));`,
          `A.blob(c, x, y, ${inPainterUnits(shaderConstant('GLIMMER_SIZE'))} * u, ${inPainterUnits(shaderConstant('GLIMMER_SIZE'))} * u, ` +
            '`rgba(' +
            rgb('GLIMMER') +
            ',${' +
            `${shaderConstant('GLIMMER_ALPHA')} * k` +
            '})`);',
          `A.blob(c, x, y, ${inPainterUnits(shaderConstant('SPARK_SIZE'))} * u, ${inPainterUnits(shaderConstant('SPARK_SIZE'))} * u, ` +
            '`rgba(' +
            rgb('SPARK') +
            ',${' +
            `${shaderConstant('SPARK_ALPHA')} * k` +
            '})`);',
        ]) {
          assert.ok(painter.includes(part), 'the painter draws so: ' + part);
        }
        assert.strictEqual(inPainterUnits(shaderConstant('GULL_LARGER')), 1);
        for (const part of [
          'const a = rnd(i * 2.3 + 5);',
          'const b = rnd(i * 4.1 + 2);',
          `((a + tm * ${shaderConstant('SPECK_PACE')} * (${shaderConstant('SPECK_PACE_LEAST')} + b)) % 1) * W`,
          `((b + Math.sin(tm * ${shaderConstant('SPECK_BOB_RATE')} + a * ${shaderConstant('SPECK_BOB_APART')}) * ${shaderConstant('SPECK_BOB')} + 1) % 1) *`,
        ]) {
          assert.strictEqual(painter.split(part).length - 1, 2, part);
        }
        for (const part of [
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
          'const bow = passing.w;',
          'if (bow <= 0.01) {',
          '(PI - 2 * BOW_START)) /',
          'const r = BOW_SIZE - band * 2 * BOW_HALF + own.x;',
          'WIDTH * BOW_X - cos(turn) * r,',
          'top + BOW_DOWN - sin(turn) * r,',
          'color = vec3(BOW.at(band));',
          'alpha = BOW_ALPHA * bow;',
          'tm * (CLOUD_PACE + cloud * CLOUD_FASTER) + cloud * CLOUD_APART,',
          'const cloudRow = mod(cloud, CLOUD_ROWS);',
          'const q = CLOUD_SIZE + cloudRow * CLOUD_LARGER;',
          'const off = vec2(corner * (vec2(q * PUFF_WIDE, q * PUFF_HIGH) + PAD));',
          '(way - SKY_LEAD) * WIDTH + puff * q * PUFF_APART + off.x,',
          'HEIGHT * (CLOUD_DOWN + cloudRow * CLOUD_LOWER) +',
          'abs(puff) * q * PUFF_DOWN +',
          'const shade = floor(255 - rain * CLOUD_DARKER + 0.5);',
          'color = vec3(shade, shade, min(255, shade + CLOUD_BLUER));',
          'alpha = CLOUD_ALPHA;',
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
          'tm * (GULL_PACE + gull * GULL_FASTER) + gull * GULL_APART,',
          'const gullRow = mod(gull, GULL_ROWS);',
          'const g = GULL_SIZE + gullRow * GULL_LARGER;',
          '-sin(tm * GULL_FLAP_RATE + gull * GULL_TURN) * GULL_FLAP,',
          'const bend = vec2((isRight ? g : -g) * GULL_BEND, -g * GULL_ARCH);',
          'HEIGHT * (GULL_DOWN + gullRow * GULL_LOWER) +',
          'sin(tm * GULL_SOAR_RATE + gull * GULL_TURN) * GULL_SOAR,',
          'curveAt(tip, bend, vec2(0), t) +',
          'color = vec3(GULL_R, GULL_G, GULL_B);',
          'alpha = GULL_ALPHA * (1 - now.z);',
          'vec2(from * ((1 - t) * (1 - t)) + bend * (2 * t * (1 - t)) + to * (t * t));',
          'isCut ? waveAt(point.x, level) - point.y : WIDTH,',
          'isWalled ? shownAt(point) : WIDTH,',
          'a: litOf(vec4(vec3(mixed * (alpha / 255)), alpha), plainLight(point)),',
          'spot.uv.y * size.y > (HEIGHT - WALL_TOP + WALL_EDGE_HALF) * k',
          'spot.a * (clamp((spot.b.z - length(vec2(spot.b.xy))) * k, 0, 1) * shown),',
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
          'const star = STARS.at(index);',
          'middle = vec2(star.x * WIDTH, star.y * (HEIGHT * STAR_SKY));',
          'if (middle.y >= waveAt(middle.x, level) - STAR_CLEAR) {',
          'reach = STAR_SIZE + star.z * STAR_LARGER;',
          '(1 - STAR_FAINT) *',
          '(0.5 + 0.5 * sin(tm * STAR_RATE + index * STAR_APART))),',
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
          '(PATH_WIDE - bar * PATH_NARROWER) *',
          '(1 - PATH_LEAST) * sin(tm * PATH_RATE + bar * PATH_APART));',
          'MOON_X + sin(tm * PATH_SWAY_RATE + bar) * PATH_SWAY,',
          'top + PATH_DOWN + bar * PATH_STEP + PATH_HALF,',
          'half = vec2(wide / 2, PATH_HALF + PAD);',
          'shine = vec3(paintOf(PATH_R, PATH_G, PATH_B, PATH_ALPHA * night).rgb);',
          'const glimmer = night * (0.5 + 0.5 * sin(tm * GLIMMER_RATE + one));',
          'middle = speckAt(one, tm, top);',
          'reach = isSpark ? SPARK_SIZE : GLIMMER_SIZE;',
          '? vec3(paintOf(SPARK_R, SPARK_G, SPARK_B, SPARK_ALPHA * glimmer).rgb)',
          'paintOf(GLIMMER_R, GLIMMER_G, GLIMMER_B, GLIMMER_ALPHA * glimmer)',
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
        const stars = shaderTableRows('STARS');
        assert.strictEqual(stars.length, 40);
        stars.forEach((row, i) => {
          assert.strictEqual(row.length, 3, 'star ' + i);
          assert.ok(near(row[0], rnd(i * 3.1 + 7), coarse), 'star ' + i);
          assert.ok(near(row[1], rnd(i * 5.7 + 1), 5.1e-3), 'star ' + i);
          assert.ok(near(row[2], rnd(i), 5.1e-2), 'star ' + i);
        });
        assert.strictEqual(bowRows.length, 6);

        const skyFrom = shader.indexOf('const sky = shapes(');
        const veilAt = painter.indexOf(
          'A.fillPictureAndBeyond(c, W, 0, sy + 6);',
        );
        const skyParts = [
          ['if (bands < -1.5) {', 'c.fillRect(sunX - sr * 5', false, true],
          [
            'own = vec2(corner * (sr + PAD));',
            'c.arc(sunX, sunY, sr, 0, 7);',
            true,
            false,
          ],
          ['} else if (puffs < -0.5) {', 'if (bow > 0.01) {', true, false],
          [
            '} else if (streak < -0.5) {',
            'const pace = 0.006 + k * 0.002;',
            false,
            true,
          ],
          [
            '} else if (boatPart < -0.5) {',
            'for (let i = 0; i < 70; i++) {',
            true,
            true,
          ],
          [
            '} else if (wings < -0.5) {',
            'const sail = (tm * 0.004 + 0.35) % 1.2;',
            false,
            true,
          ],
          [
            'const gull = floor(wings / (2 * GULL_PARTS));',
            "c.lineCap = 'round';",
            false,
            true,
          ],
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
          assert.strictEqual(
            !part.includes('isWalled = false;'),
            isWalled,
            start,
          );
        });
        for (const part of [
          'let isCut = true;',
          'let isWalled = true;',
          'const row = min((s.y - WALL_TOP) / WALL_STEP, WALLS.length - 1);',
          'const upper = clamp(floor(row), 0, WALLS.length - 2);',
          'own = vec2((off.x * PUFF_HIGH) / PUFF_WIDE, off.y);',
          'normalize(vec2(STREAK_LONG, STREAK_LEFT)) * own.x,',
          'const going = normalize(vec2((bend - tip) * (1 - t) - bend * t));',
          'const across = vec2(-going.y, going.x);',
          '(t > 1 - 0.5 / GULL_PARTS',
          '? vec2(0, own.x / across.y)',
          ': across * own.x) -',
          'going * (t < 0.5 / GULL_PARTS ? GULL_HALF * GULL_CAP : 0),',
        ]) {
          assert.ok(shader.includes(part), 'the shader draws so: ' + part);
        }
        assert.ok(near(shaderConstant('GULL_CAP'), Math.PI / 4, 1e-3));
        assert.ok(
          H * shaderConstant('CLOUD_DOWN') -
            shaderConstant('CLOUD_SIZE') * shaderConstant('PUFF_HIGH') <
            shaderConstant('WALL_TOP'),
        );

        const swellHigh =
          shaderConstant('WAVE_HEIGHT_0') + shaderConstant('WAVE_HEIGHT_1');
        const highest =
          H * (shaderConstant('SURFACE_LOW') - shaderConstant('SURFACE_TIDE')) -
          swellHigh;
        assert.ok(shaderConstant('BAND_TOP') <= highest);
        const lowestCloudRow = shaderConstant('CLOUD_ROWS') - 1;
        assert.ok(
          H *
            (shaderConstant('CLOUD_DOWN') +
              lowestCloudRow * shaderConstant('CLOUD_LOWER')) +
            (shaderConstant('CLOUD_SIZE') +
              lowestCloudRow * shaderConstant('CLOUD_LARGER')) *
              (shaderConstant('PUFF_DOWN') + shaderConstant('PUFF_HIGH')) +
            pad <
            shaderConstant('BAND_TOP'),
        );
        assert.ok(
          shaderConstant('BOAT_DOWN') + 1 + pad < shaderConstant('BAND_TOP'),
        );
        assert.ok(
          H *
            (shaderConstant('GULL_DOWN') +
              (shaderConstant('GULL_ROWS') - 1) *
                shaderConstant('GULL_LOWER')) +
            shaderConstant('GULL_SOAR') +
            shaderConstant('GULL_FLAP') +
            shaderConstant('GULL_HALF') +
            pad <
            shaderConstant('BAND_TOP'),
        );
        assert.ok(H * shaderConstant('SUN_DOWN') < highest);
        const sunMost =
          shaderConstant('SUN_SIZE') + shaderConstant('SUN_LARGER') + pad;
        assert.ok(
          W * shaderConstant('SUN_FROM') - sunMost >
            shaderConstant('WALL_WIDEST'),
        );
        assert.ok(
          W * (shaderConstant('SUN_FROM') + shaderConstant('SUN_ACROSS')) +
            sunMost <
            W - shaderConstant('WALL_WIDEST'),
        );
        const bowMost =
          shaderConstant('BOW_SIZE') + shaderConstant('BOW_HALF') + pad;
        assert.ok(
          W * shaderConstant('BOW_X') - bowMost > shaderConstant('WALL_WIDEST'),
        );
        assert.ok(
          W * shaderConstant('BOW_X') + bowMost <
            W - shaderConstant('WALL_WIDEST'),
        );
        assert.ok(
          (shaderConstant('BOW_SIZE') + shaderConstant('BOW_HALF')) *
            Math.sin(shaderConstant('BOW_START')) <=
            shaderConstant('BOW_DOWN') - swellHigh,
        );
        const bowTurn =
          (Math.PI - 2 * shaderConstant('BOW_START')) /
          shaderConstant('BOW_PARTS');
        assert.ok(
          shaderConstant('BOW_SIZE') * (1 - Math.cos(bowTurn / 2)) < 0.5,
        );
        assert.ok(6 > swellHigh);
        const slant = Math.cos(Math.atan(shaderConstant('STREAK_DRIFT')));
        const between =
          (W * shaderConstant('STREAK_SPAN')) / shaderConstant('STREAKS');
        assert.ok(
          between * (1 - shaderConstant('STREAK_MOVED')) * slant >=
            STREAKS_APART_UNITS,
        );
        assert.ok(
          shaderConstant('STREAK_RATE') + shaderConstant('STREAK_FASTER') <
            FLASHES_A_SECOND_MOST,
        );
        assert.ok(shaderConstant('MOON_Y') <= highest + swellHigh - 26 * unit);
        assert.ok(shaderConstant('MOON_Y') > shaderConstant('MOON_SIZE'));

        const rampOf = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
        const cutAt = (shape, y, isBelow) => {
          const kept = [];
          const isIn = point => (isBelow ? point[1] >= y : point[1] <= y);
          shape.forEach((a, i) => {
            const b = shape[(i + 1) % shape.length];
            if (isIn(a)) {
              kept.push(a);
            }
            if (isIn(a) !== isIn(b)) {
              kept.push([
                a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]),
                y,
              ]);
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
        for (let i = 0; i < shaderConstant('CLOUDS'); i++) {
          const q =
            shaderConstant('CLOUD_SIZE') + i * shaderConstant('CLOUD_LARGER');
          cloudsArea +=
            3 *
            4 *
            (q * shaderConstant('PUFF_WIDE') + pad) *
            (q * shaderConstant('PUFF_HIGH') + pad);
        }
        let bowArea = 0;
        bowRows.forEach((row, i) => {
          bowArea +=
            (Math.PI - 2 * shaderConstant('BOW_START')) *
            (shaderConstant('BOW_SIZE') - i * 2 * shaderConstant('BOW_HALF')) *
            2 *
            (shaderConstant('BOW_HALF') + pad);
        });
        const streaksArea =
          shaderConstant('STREAKS') *
          Math.hypot(
            shaderConstant('STREAK_LEFT'),
            shaderConstant('STREAK_LONG'),
          ) *
          2 *
          (shaderConstant('STREAK_HALF') + pad);
        const boat = shaderConstant('BOAT_SIZE');
        const boatArea =
          (2 * boat + 2 * pad) *
            (boat * shaderConstant('HULL_HIGH') + 2 * pad) +
          (boat * shaderConstant('SAIL_OUT') + 2 * pad) *
            (boat * shaderConstant('SAIL_TOP') + pad) +
          (boat * shaderConstant('JIB_OUT') + 2 * pad) *
            (boat * shaderConstant('JIB_TOP') + pad);
        let gullsArea = 0;
        for (let i = 0; i < shaderConstant('GULLS'); i++) {
          const g =
            shaderConstant('GULL_SIZE') + i * shaderConstant('GULL_LARGER');
          gullsArea +=
            2 *
            (Math.hypot(
              g * (1 - shaderConstant('GULL_BEND')),
              g * shaderConstant('GULL_ARCH') + shaderConstant('GULL_FLAP'),
            ) +
              Math.hypot(
                g * shaderConstant('GULL_BEND'),
                g * shaderConstant('GULL_ARCH'),
              ) +
              shaderConstant('GULL_HALF') * shaderConstant('GULL_CAP')) *
            2 *
            (shaderConstant('GULL_HALF') + pad);
        }
        let skyArea = 0;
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
              const top =
                H *
                (shaderConstant('SURFACE_LOW') -
                  shaderConstant('SURFACE_TIDE') * level);
              let area = cloudsArea + boatArea + gullsArea;
              const sunUp =
                1 -
                rampOf(
                  shaderConstant('SUN_FADES'),
                  shaderConstant('SUN_GONE'),
                  dayP,
                ) +
                rampOf(shaderConstant('SUN_BACK'), 1, dayP);
              if (sunUp > 0.01) {
                const sunK =
                  Math.min(1, dayP / shaderConstant('SUN_UNTIL')) -
                  rampOf(
                    shaderConstant('NIGHT_UNTIL'),
                    shaderConstant('SUN_BACK'),
                    dayP,
                  );
                const low = 1 - Math.sin(sunK * Math.PI);
                const sr =
                  shaderConstant('SUN_SIZE') +
                  low * shaderConstant('SUN_LARGER');
                const sun = [
                  W *
                    (shaderConstant('SUN_FROM') +
                      shaderConstant('SUN_ACROSS') * sunK),
                  H *
                    (shaderConstant('SUN_DOWN') -
                      Math.sin(sunK * Math.PI) * shaderConstant('SUN_CLIMB')),
                ];
                const parts = shaderConstant('SUN_PARTS');
                const rim =
                  (sr * shaderConstant('SUN_GLOW_TO')) /
                  Math.cos(Math.PI / parts);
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
              area +=
                (bow > 0.01 ? bowArea : 0) + (rain > 0.01 ? streaksArea : 0);
              skyArea = Math.max(skyArea, area);
            }
          }
        }
        expectCoverDeclaredHonestly('SKY_COVER', skyArea);
        const curveAt = (a, b, c, t) =>
          a.map(
            (v, i) => v * (1 - t) ** 2 + b[i] * 2 * t * (1 - t) + c[i] * t * t,
          );
        let weedArea = 0;
        for (let tm = 0; tm < 60; tm += 0.05) {
          let area = 0;
          for (const side of [0, 1]) {
            for (let i = 0; i < shaderConstant('WEEDS'); i++) {
              const inward = side ? -1 : 1;
              const foot =
                (side ? W : 0) +
                inward *
                  (shaderConstant('WEED_FIRST') +
                    i * shaderConstant('WEED_APART'));
              const high =
                H *
                (shaderConstant('WEED_HIGH') -
                  i * shaderConstant('WEED_LOWER'));
              const sway =
                Math.sin(
                  tm * shaderConstant('WEED_RATE') +
                    i * shaderConstant('WEED_TURN') +
                    side * shaderConstant('WEED_SIDE_TURN'),
                ) *
                  shaderConstant('WEED_SWAY') +
                inward * high * shaderConstant('WEED_LEAN');
              const tip = [foot + sway, H - high];
              const half = shaderConstant('WEED_HALF');
              const rung = t => {
                const left = curveAt(
                  [foot - half, H + shaderConstant('WEED_BELOW')],
                  [
                    foot - half + sway * shaderConstant('WEED_LEFT_BEND'),
                    H - high * shaderConstant('WEED_LEFT_UP'),
                  ],
                  tip,
                  t,
                );
                const right = curveAt(
                  [foot + half, H + shaderConstant('WEED_BELOW')],
                  [
                    foot + half + sway * shaderConstant('WEED_RIGHT_BEND'),
                    H - high * shaderConstant('WEED_RIGHT_UP'),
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
              const parts = shaderConstant('WEED_PARTS');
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
        expectCoverDeclaredHonestly('WEED_COVER', weedArea);
        let darkArea =
          (2 * shaderConstant('MOON_SIZE') * shaderConstant('MOON_GLOW_TO')) **
            2 +
          square(shaderConstant('MOON_SIZE')) +
          square(shaderConstant('MOON_SIZE') * shaderConstant('DARK_SIZE')) +
          specks *
            (square(shaderConstant('GLIMMER_SIZE')) +
              square(shaderConstant('SPARK_SIZE')));
        for (const star of stars) {
          darkArea += square(
            shaderConstant('STAR_SIZE') +
              star[2] * shaderConstant('STAR_LARGER'),
          );
        }
        for (let i = 0; i < shaderConstant('PATH_BARS'); i++) {
          darkArea +=
            (shaderConstant('PATH_WIDE') -
              i * shaderConstant('PATH_NARROWER')) *
            2 *
            (shaderConstant('PATH_HALF') + pad);
        }
        expectCoverDeclaredHonestly('DARK_COVER', darkArea);
      },
    );

    check(
      "the pool's moment is said in the dots, and an egg stays in the pool, where its cracks are painted over it",
      () => {
        const session = fresh();
        Object.assign(session.state.counts, {algae: 9, crab: 4});
        const evening = clock.momentAt({hour: 20.4, phi: 0.6});
        Object.assign(session.state, evening);
        session.state.res = {
          list: [
            {uid: 1, form: R.FORMS.find(f => f.stage === 0).id, growth: 0},
          ],
        };
        const staged = poolPicture(session, {...staging, time: 50});
        const read = STAGE.readStage(dotsOf(staged));
        assert.ok(Math.abs(read.day - 14.4 * 3600) < 0.01, String(read.day));
        assert.ok(
          Math.abs(read.sea - 0.6 * STAGE.TIDE_S) < 0.01,
          String(read.sea),
        );
        const without = fresh();
        Object.assign(without.state.counts, {algae: 9, crab: 4});
        Object.assign(without.state, evening);
        const bare = STAGE.readStage(
          dotsOf(poolPicture(without, {...staging, time: 50})),
        );
        assert.strictEqual(read.creatures.length, bare.creatures.length, 'egg');
        assert.strictEqual(read.den.cells.length, bare.den.cells.length);
      },
    );

    check(
      "the stage's picture does not depend on the clock: the same pool at low tide and high, by day and by night, in rain, in bloom or not, is the same picture but for the dots that say its day and its tide; and at another moment, the same but for its dots, which say where each creature is",
      () => {
        const CLOCK_DOTS = [6, 7, 9];
        const dotPath = index => {
          const {x, y} = STAGE.dotAt(index);
          const side = STAGE.DOT;
          return `<path d="M${x - side / 2} ${y - side / 2}h${side}v${side}h-${side}z"`;
        };
        const without = (svg, isEvery) => {
          const dot = new RegExp(
            '<path d="M([0-9.]+) ([0-9.]+)' +
              `h${STAGE.DOT}v${STAGE.DOT}h-${STAGE.DOT}z"` +
              '(?: fill="#[0-9a-f]+")?/>',
            'g',
          );
          const clocks = CLOCK_DOTS.map(dotPath);
          let gone = 0;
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
              resident.growth = R.growthNeeded(resident);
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
          check(
            'its still water is cut straight at the foot of the band the GPU draws the wave in, once',
            () => {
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
            },
          );
          for (const [when, bloom] of [
            [{hour: 12, phi: 0}, 0],
            [{hour: 12, phi: 0.5}, 0],
            [{hour: 12, phi: 0.216}, 1],
            [{hour: 12, phi: 0.243}, 0],
            [{hour: 18, phi: 0.9}, 1],
            [night, 1],
            [{hour: 5.5, phi: 0.3}, 0],
          ]) {
            const other = poolPicture(pool(when, bloom), {
              ...staging,
              time: 700,
            });
            assert.strictEqual(
              without(other, false),
              without(first, false),
              `${hab} at ${when.hour} and ${when.phi}`,
            );
            assert.notStrictEqual(other, first, 'its moment is said');
          }
          const snailless = (when, bloom, time) => {
            const session = pool(when, bloom);
            session.state.counts.snail = 0;
            return poolPicture(session, {...staging, time});
          };
          const early = snailless(morning, 0, 700);
          const later = snailless(night, 1, 1900.25);
          assert.notStrictEqual(without(later, false), without(early, false));
          assert.strictEqual(without(later, true), without(early, true), hab);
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
            STAGE.readStage(
              dotsOf(poolPicture(session, {...staging, time: 700})),
            );
          assert.strictEqual(
            count(cells(fed)),
            count(cells(asleep)) + 2,
            'glows',
          );
          const bubble = said(eats.id).creatures.find(
            c =>
              Math.abs(c.bRate - 2.2) < 1e-5 &&
              c.bRange > 1.9 &&
              c.bRange < 2.1,
          );
          assert.ok(bubble !== undefined, 'the bubble nods');
          assert.strictEqual(bubble.flags, 0);
        }
      },
    );

    check(
      "a picture that starts the stage lies under a cover: over the stage's own picture, which is letter for letter what it is without one, lies the pool as a plain picture shows it a moment on, in a plain group that nothing in the picture hides (the game takes it off). The shader tells it by the colour where the first dot is. (The painter takes any lead, and is held to one here; the game's own is none, the picture being painted for the moment its cover comes off: stage.test.ts)",
      () => {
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
        const some = () => {
          const state = sim.newState(0);
          state.level = 12;
          sim.speciesOf(state).forEach((species, i) => {
            state.counts[species.id] = [14, 9, 7, 6, 5, 4, 4, 3, 2, 2][i] ?? 1;
          });
          const grown = R.FORMS.filter(
            form => form.stage > 0 && form.stage < 4,
          );
          const swimmer = grown.find(form => form.swim);
          const ready = {uid: 1, form: swimmer.id, growth: 0, diet: 'algae'};
          ready.growth = R.growthNeeded(ready);
          const egg = {uid: 3, form: R.FORMS.find(f => f.stage === 0).id};
          egg.growth = 0.7 * R.growthNeeded(egg);
          state.res = {
            list: [
              ready,
              {uid: 2, form: swimmer.id, growth: 0, diet: 'none'},
              egg,
            ],
          };
          return state;
        };
        const opening = '<g id="pool-cover">';
        const moving = /<style|@keyframes|<set|<animate|class=|animation/;
        const at = STAGE.dotAt(0);
        const side = STAGE.DOT + 2 * STAGE.COVERED_MARGIN;
        const mark =
          `<path d="M${at.x - side / 2} ${at.y - side / 2}h${side}v${side}h-${side}z"` +
          ` fill="${STAGE.hex(STAGE.COVERED)}"/>`;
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
        assert.ok(shaderConstant('COVERED') > shaderConstant('CROPPED'));
        assert.deepStrictEqual(
          ['R', 'G', 'B'].map(lane => shaderConstant('COVERED_' + lane)),
          STAGE.COVERED,
        );
        assert.ok(shaderConstant('COVERED_NEAR') >= 6);
        assert.ok(shaderConstant('COVERED_NEAR') <= 16);
        assert.ok(!/\bwarm\b/.test(shader), 'no warm value');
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
            const shown = {
              wall: moment.wall + covering.lead * 1000,
              zone: moment.zone,
            };
            state.bloom = bloom;
            const session = new Session(state, () => 0.5);
            const isReef = sim.habOf(state) === 'reef';
            const options = {...staging, time: 1234.5, wokenFor: 0};
            const own = poolPicture(session, options);
            const covered = poolPicture(session, {
              ...options,
              covered: covering,
            });
            assert.ok(
              stillLengthOf(own) <= staging.limit,
              where + ': its own fits',
            );
            assert.ok(
              stillLengthOf(covered) <= covering.limit,
              where + ': it fits',
            );
            assert.ok(!/NaN|undefined|Infinity/.test(covered), where);
            assert.ok(uncovered(covered) === own, where + ': the same under');
            assert.ok(uncovered(own) === own);
            assert.ok(!own.includes('pool-cover'));
            const tail = '</svg>'.length;
            assert.ok(
              covered.slice(0, own.length - tail) === own.slice(0, -tail),
              where + ': the cover comes last',
            );
            assert.ok(!moving.test(covered), where + ': nothing that moves');
            assert.ok(!moving.test(own));
            const cover = covered.slice(own.length - tail, -tail);
            assert.ok(
              cover.startsWith(opening + '<'),
              where + ': a plain group',
            );
            assert.strictEqual(covered.split('pool-cover').length, 2, where);
            assert.ok(cover.endsWith(mark + '</g>'), where + ': its mark');
            assert.ok(side > STAGE.DOT && side < 2 * STAGE.DOT + 1);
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
              assert.strictEqual(
                cover.split(`<use href="#${id}"/>`).length,
                2,
                id,
              );
            }
            const foot = STAGE.BAND.foot[isReef ? 'reef' : 'tide'];
            const level = STAGE.tideLevelAt(
              clock.secondsSinceLowWater(shown.wall),
              isReef,
            );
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
            assert.ok(
              cover.includes('stop-color="#041e2e52"'),
              where + ': edges',
            );
            const {night, rain} = skyOf(shown);
            assert.strictEqual(night > 0.01, when.hour >= 18, where);
            assert.strictEqual(rain > 0.01, when.phi === 0.216, where);
            assert.strictEqual(
              cover.includes(`fill="#08103e`),
              night > 0.01,
              where + ': the night',
            );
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
            if (name === 'tide') {
              assert.ok(
                stamped.length >= stage.creatures.length * 0.55,
                `${where}: ${stamped.length} of ${stage.creatures.length} creatures`,
              );
            } else {
              assert.strictEqual(
                stamped.length,
                stage.creatures.length,
                where + ': every creature',
              );
            }
            const drawn = tally(usesOf(plain));
            const own2 = use => /href="#[wg]-/.test(use);
            for (const [use, count] of tally(stamped)) {
              if (!own2(use)) {
                assert.ok((drawn.get(use) ?? 0) >= count, where + ': ' + use);
              }
              const key = /href="#([^"]*)"/.exec(use)[1];
              assert.ok(
                own.includes(`<g id="${key}">`),
                where + ': kept ' + key,
              );
            }
            assert.ok(stamped.filter(own2).length <= 2, where);
            assert.ok(!cover.includes('<text'), where + ': no z');
            assert.ok(own.includes('#ffecaa') || name !== 'some', where);
            assert.ok(!cover.includes('#ffecaa'), where + ': no glow twice');
            if (name === 'some') {
              assert.strictEqual(
                cover.includes('fill="#3cffdc'),
                night > 0.01,
                where + ': specks',
              );
            }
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
            assert.ok(least.length <= less.length, where);
            assert.ok(less.length <= covered.length, where);
            assert.ok(least.length < covered.length, where);
            assert.strictEqual(usesOf(least.slice(own.length)).length, 0);
            assert.ok(least.includes('<use href="#pool-all"/>'), where);
            assert.ok(least.length - own.length < 12000, where + ': bare');
            assert.ok(
              less.length <= own.length + 14000,
              where + ': within less',
            );
          }
        }
        check(
          "a moment given, and not the pool's own, is the one the cover is lit and levelled for, as its dots say it: a pool at noon and low water, painted for eleven at night and high water, and the other way round",
          () => {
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
                wokenFor: 0,
                at: given.wall,
                zone: given.zone,
              };
              const session = new Session(state, () => 0.5);
              const bare = poolPicture(session, options);
              const covered = poolPicture(session, {
                ...options,
                covered: covering,
              });
              assert.ok(uncovered(covered) === bare);
              const said = STAGE.readStage(dotsOf(bare));
              const seconds = clock.secondsIntoDay(given.wall, given.zone);
              assert.ok(Math.abs(said.day - seconds) < 0.01);
              assert.ok(
                Math.abs(said.sea - clock.secondsSinceLowWater(given.wall)) <
                  0.01,
              );
              return covered.slice(bare.length - '</svg>'.length);
            };
            const byNight = coverAt(noon, late);
            const byDay = coverAt(late, noon);
            assert.ok(byNight.includes('fill="#08103e'), 'night, as given');
            assert.ok(!byDay.includes('fill="#08103e'), 'day, as given');
            assert.ok(STAGE.BAND.foot.tide === 156);
            const rise = waveOf(byDay) - waveOf(byNight);
            assert.ok(
              Math.abs(rise - 0.12 * STAGE.PICTURE.height) < 8,
              String(rise),
            );
          },
        );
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
            const options = {...staging, time: 1234.5, wokenFor: 0};
            const own = poolPicture(session, options);
            const covered = poolPicture(session, {
              ...options,
              covered: covering,
            });
            assert.ok(stillLengthOf(own) > 110000, where + ': little room');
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
              assert.ok(
                !cover.includes('fill="#3cffdc'),
                where + ': no specks',
              );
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
                    assert.ok(
                      scaleOf(other) >= scaleOf(use) - 1e-3,
                      where + kind,
                    );
                  }
                }
              }
            }
          }
        }
      },
    );
  },
);

check(
  "a still picture's fading copies stand where the thing was a moment before",
  () => {
    assert.ok(TRAIL.every((step, i) => i === 0 || step.ago < TRAIL[i - 1].ago));
    assert.ok(TRAIL.every(step => step.ago > 0 && step.ago < 0.1));
    const crossing = {from: -200, to: 200, period: 10, done: 0.5};
    assert.strictEqual(
      creatureTrail({x: crossing}, 50, 80, 0.05),
      ' transform="translate(-2 0)"',
      'a twentieth of a second back, two units behind',
    );
    const setOut = {...crossing, from: 0, to: 400, done: 0.001};
    assert.strictEqual(creatureTrail({x: setOut}, 50, 80, 0.05), null);
    const creeping = {from: -2, to: 2, period: 10, done: 0.5};
    assert.strictEqual(creatureTrail({x: creeping}, 50, 80, 0.05), null);
    assert.strictEqual(creatureTrail(undefined, 50, 80, 0.05), null);
    const bob = {range: 10, period: 1, angle: Math.PI, at: 0};
    const then = creatureTrail({y: bob}, 50, 80, 0.05);
    const dy = Math.round(Math.sin(Math.PI - 2 * Math.PI * 0.05) * 10);
    assert.strictEqual(then, ` transform="translate(0 ${dy})"`);
    const lean = {range: 0.3, period: 4, angle: 1, at: Math.sin(1) * 0.3};
    assert.ok(/rotate\(14\.5 50 80\)/.test(creaturePose({lean}, 50, 80)));
    assert.strictEqual(creaturePose({x: crossing}, 50, 80), '');
    const weed = {lean: {...lean, period: 0.4}, pivot: [10, 300]};
    assert.ok(/rotate\(-?[0-9.]+ 10 300\)/.test(sceneryTrail(weed, 0.05)));
  },
);

check(
  'motion is written so that it carries on from where the thing was painted',
  () => {
    const read = (text, name) =>
      parseFloat(new RegExp('--' + name + ':(-?[0-9.]+)').exec(text)[1]);
    for (const angle of [0.3, 2, 4.4, -7.1, 123.4]) {
      const swing = {range: 100, period: 20, angle, at: Math.sin(angle) * 100};
      const {own} = creatureMotion({x: swing, turns: true}, 320, 200, 1);
      const [from, to, half, start, round] = ['a', 'b', 'p', 'd', 'q'].map(
        name => read(own, name),
      );
      assert.strictEqual(round, half * 2, 'it turns once each way');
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
  },
);

check(
  'sessions sharing one pool: whoever is passing stays, and can be brought back',
  () => {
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
    assert.ok(
      session.canGreet() && session.drifts.length === 1,
      'as they were',
    );
    const sprung = sim.newState(0);
    sprung.springs = 1;
    session.share(sprung);
    assert.strictEqual(session.visitor, null, 'new water, nobody passing');
    const other = fresh();
    other.callVisitor('jelly');
    other.drifts.push({x: 0.2, p: 0.5, span: 8});
    session.share(sim.newState(0), JSON.parse(JSON.stringify(other.passers())));
    assert.strictEqual(session.visitor.id, 'jelly');
    assert.strictEqual(session.drifts.length, 1);
    assert.deepStrictEqual(session.passers(), other.passers());
    session.callVisitor('turtle');
    const elsewhere = {...session.visitor, dir: -session.visitor.dir};
    const here = paneKey(session);
    session.visitor = elsewhere;
    assert.notStrictEqual(paneKey(session), here, 'one turtle from another');
    session.share(sim.newState(0), {visitor: null, drifts: []});
    assert.ok(session.visitor === null && session.drifts.length === 0);
  },
);

check(
  'work beside the pool stirs the water: the next come sooner, within bounds',
  () => {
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
    assert.strictEqual(session.stir(500), 7);
    assert.strictEqual(session.stir(500), 0);
    passers = session.passers();
    assert.strictEqual(passers.driftIn, 10);
    assert.strictEqual(passers.visitIn, 60);
    session.advance(6);
    assert.strictEqual(session.stir(500), 1);
    for (let i = 0; i < 600; i++) {
      session.advance(1);
    }
    assert.strictEqual(session.stir(500), 10);
    const busy = fresh();
    busy.bringBack({drifts: [], visitor: null, driftIn: 999, visitIn: 999});
    busy.stir(500);
    const visitIn = busy.passers().visitIn;
    for (let i = 0; i < 60; i++) {
      busy.advance(1);
      busy.stir(100);
    }
    const gone = visitIn - busy.passers().visitIn;
    assert.ok(gone > 60 + 17 && gone < 60 + 20 + 1e-6, 'twenty at most');
    const near = fresh();
    near.bringBack({drifts: [], visitor: null, driftIn: 4, visitIn: 0.5});
    assert.strictEqual(near.stir(5), 5);
    assert.strictEqual(near.passers().driftIn, 1);
    assert.strictEqual(near.passers().visitIn, 0.5);
    const visited = fresh();
    visited.callVisitor('turtle');
    const before = visited.passers().visitIn;
    visited.stir(2);
    assert.strictEqual(visited.passers().visitIn, before);
    const rich = fresh();
    const had = JSON.stringify(rich.state);
    rich.stir(10);
    assert.strictEqual(rich.state.res.stirLeft, R.STIRRED_SECONDS);
    rich.state.res.stirLeft = 0;
    assert.strictEqual(JSON.stringify(rich.state), had);
    rich.bringBack({...visited.passers(), stirsLeft: 8});
    assert.strictEqual(rich.stir(500), 8);
    rich.bringBack({...visited.passers(), stirsLeft: 1e9});
    assert.strictEqual(rich.stir(500), 10);
    rich.bringBack({drifts: [], visitor: null});
    assert.strictEqual(rich.stir(500), 0, 'one that does not say is not asked');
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
  },
);

check('the saves kept behind the one in play', () => {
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
});

check(
  'what was just done lies over the pool: each mark where the thing was, and going on from however old it is',
  () => {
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
    session.callVisitor('jelly');
    session.visitor.x = 0.5;
    session.visitor.dir = -1;
    const unpainted = spots.visitor(session.visitor);
    assert.deepStrictEqual(unpainted, {x: 320, y: 200});
    const older = spots.visitor({...session.visitor, px: 100, py: 150});
    assert.deepStrictEqual(older, {x: 100, y: 150});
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
    assert.ok(!later.includes('<circle') && later.includes('<text'));
    const late = effectsPicture(marks, {...frame, time: 99});
    assert.ok(!late.includes('<text') && !late.includes('<path'));
  },
);

check(
  'tending: the button tends as many times as the buy mode says, the hud shows it once there is a pool, and a full pool at its biggest is told to',
  () => {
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
    const quote = session.quoteTend(10);
    assert.strictEqual(quote.count, 10);
    assert.ok(quote.sum > cost * 10);
    assert.strictEqual(
      hud.tend.text,
      t('tend', '×10 ' + sim.fmt(quote.sum), 34),
    );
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
  },
);

check(
  'buying several at once stops before one that would leave the pool making less',
  () => {
    const session = fresh();
    const state = session.state;
    state.n = 1e12;
    state.level = 10;
    state.counts.algae = 6;
    state.counts.barnacle = 1;
    const {count} = session.quote('barnacle', Infinity);
    assert.ok(count >= 1);
    const counts = {...state.counts, barnacle: state.counts.barnacle + count};
    const after = sim.rates({...state, counts}).total;
    const more = {...counts, barnacle: counts.barnacle + 1};
    assert.ok(sim.rates({...state, counts: more}).total <= after);
    assert.strictEqual(session.buy('barnacle', Infinity).count, count);
    assert.strictEqual(session.buy('barnacle', 1).count, 1);
  },
);

check(
  'a save from the first rules, once: pearls spent on upgrades that now work otherwise come back, the shell it had filled is given, and the shores are tended enough to make what they made before',
  () => {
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
    assert.ok(!line.includes('Strong fingers costs'));
    const zh = makeTranslator(() => 'zh');
    assert.ok(!presentNextStep(session, zh, 0).includes('。 '));
    sim.upgrade(state, 'tap');
    assert.ok(!presentNextStep(session, t, 0).includes('rules have changed'));
    state.life = sim.lifeFor(sim.pearlsEarned(state) + 1);
    sim.springTide(state);
    const again = restoreState(JSON.parse(JSON.stringify(state)), 0);
    assert.strictEqual(again.up.tap, 1);
    assert.strictEqual(again.care, state.care);
    assert.strictEqual(sim.pearlsFree(again), sim.pearlsFree(state));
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
  },
);

function saveFromFirstRules(fields) {
  const save = {...sim.newState(0), ...fields};
  for (const later of ['rules', 'care', 'carry', 'gifts', 'peak', 'asBefore']) {
    delete save[later];
  }
  return save;
}

check(
  'what was done when the rules changed is told beside the next step, not in place of it, and only until a pearl is spent or a spring tide ridden: with no pearl free, the tide is still named',
  () => {
    const old = saveFromFirstRules({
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
  },
);

check(
  'with the reef open the first rules let a pool own 2000 pearls, all of which counted then: the tending given makes up for every one',
  () => {
    const old = saveFromFirstRules({
      pearls: 1500,
      habs: {reef: true},
      springs: 9,
    });
    old.counts.algae = 10;
    const before =
      (sim.rates(old).total / (1 + 1500 * sim.PEARL_BONUS)) * (1 + 1500 * 0.1);
    const state = restoreState(old, 0);
    assert.ok(sim.rates(state).total >= before * 0.999);
    assert.ok(sim.rates(state).total < before * (1 + sim.CARE_STEP));
  },
);

check(
  'the reef asks more pearls than the 250 it asked: a pool kept by the rules before has the reef it had the pearls for, and all else it holds; a pool of these rules has not',
  () => {
    const before = saveFromRulesBeforePaceOfWeeks({pearls: 300});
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
    assert.ok(REEF_PEARLS > 300, 'the reef asks more than it did');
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
    assert.strictEqual(state.asBefore, false);
    assert.ok(
      sim.habOpen(restoreState(JSON.parse(JSON.stringify(state)), 0), 'reef'),
    );

    const short = restoreState(
      saveFromRulesBeforePaceOfWeeks({pearls: 249}),
      0,
    );
    assert.ok(!sim.habOpen(short, 'reef'), 'short of it then, short of it now');
    const today = restoreState({...sim.newState(0), pearls: 300}, 0);
    assert.ok(!sim.habOpen(today, 'reef'), 'a pool of these rules waits');
    assert.ok(!('notes' in today), 'and has nothing to be told');
  },
);

check(
  'a pool kept by the rules before that stands on a reef with the kinds whose prices and outputs changed keeps every one of them, and its pearls; they make and cost what they did until a spring tide washes that reef, so the pool makes on the day of the change what it made the day before',
  () => {
    const far = saveFromRulesBeforePaceOfWeeks({
      pearls: 2000,
      hab: 'reef',
      springs: 30,
    });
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
    const cards = presentHud(new Session(kept, seeded()), t, 1).cards;
    assert.ok(
      cards.find(card => card.id === 'lion').info.includes(sim.fmt(1e5)),
      cards.find(card => card.id === 'lion').info,
    );
    const pool = sim.rates({...kept, ...kept.away.tide, hab: 'tide'});
    assert.strictEqual(pool.per.seal.out, sim.BY_ID.seal.prod);
    const session = new Session(kept, seeded());
    const notes = session.advance(0.1).filter(event => event.type === 'note');
    assert.deepStrictEqual(notes, [{type: 'note', id: 'notePace'}]);
    assert.ok(/slower pace/.test(TEXT.en.notePace) && TEXT.zh.notePace);
    assert.ok(!('notes' in kept));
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
    const again = restoreState(JSON.parse(JSON.stringify(kept)), 0);
    assert.strictEqual(again.away.reef.asBefore, true);
    assert.strictEqual(again.asBefore, true);
    assert.ok(!('notes' in again));
    const byOld = JSON.parse(JSON.stringify(kept));
    byOld.rules = 3;
    delete byOld.away.reef.asBefore;
    const back = restoreState(byOld, 0);
    assert.strictEqual(back.away.reef.asBefore, true);
    assert.ok(!('notes' in back));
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
  },
);

check(
  "a pool kept by the rules before whose pool shore holds otters and seals bought at the old prices: they stay, and cost what they did until a spring tide washes that shore. The best the shore made goes with them, so the next tending costs an hour of what is there and not of seals that today's prices will not bring back for weeks",
  () => {
    const old = saveFromRulesBeforePaceOfWeeks({
      pearls: 200,
      springs: 5,
      care: 3,
    });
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
    Object.assign(kept.counts, {algae: 200, barnacle: 30, snail: 20, crab: 8});
    Object.assign(kept.counts, {anemone: 6, goby: 2, starfish: 2, octopus: 1});
    Object.assign(kept.counts, {lobster: 12, eel: 8});
    kept.n = 0;
    session.advance(1);
    const now = sim.rates(kept);
    assert.ok(
      sim.careCost(kept) <=
        sim.CARE_SECONDS * (now.total / now.tideMult) * 1.01,
      'a tending costs about an hour of what the shore makes',
    );
    assert.ok(sim.careCost(kept) < sim.CARE_SECONDS * old.peak.tide);
    assert.strictEqual(sim.price(kept, 'seal'), sim.cost('seal', 0));
    assert.strictEqual(sim.price(kept, 'otter'), sim.cost('otter', 0));
    const today = sim.newState(0);
    today.counts.algae = 10;
    today.peak = {tide: 5};
    today.life = sim.lifeFor(1);
    assert.ok(sim.springTide(today) > 0);
    assert.strictEqual(today.peak.tide, 5);
  },
);

check(
  'one press follows the advice until the nutrients pay for nothing it would name: it buys what the next step says, grows a full pool, and leaves pearls, the spring tide and the other shore alone',
  () => {
    const zh = makeTranslator(() => 'zh');
    const session = new Session(sim.newState(0), seeded());
    const state = session.state;
    const nothing = {creatures: 0, tendings: 0, rooms: 0, firsts: []};
    state.n = 0;
    assert.ok(!session.canFollow(), 'nothing in hand buys nothing');
    assert.deepStrictEqual(session.follow(), nothing);
    assert.strictEqual(presentFollowed(session.follow(), t), '');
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
    assert.ok(
      done.firsts.includes('algae') && done.firsts.includes('barnacle'),
    );
    assert.strictEqual(sim.total(state), done.creatures);
    assert.strictEqual(state.level, done.rooms);
    assert.strictEqual(state.care, done.tendings);
    assert.ok(state.n >= 0 && state.n < 1e6);
    assert.ok(!session.canFollow(), 'until nothing it would name is in reach');
    assert.strictEqual(state.pearls, 5);
    assert.strictEqual(sim.pearlsFree(state), 5, 'no pearl is spent');
    assert.strictEqual(state.springs, 0);
    assert.strictEqual(sim.habOf(state), 'tide');
    const made = sim.rates(state).total;
    state.n += 1e5;
    session.follow();
    assert.ok(sim.rates(state).total >= made);
    state.pearls = REEF_PEARLS;
    session.advance(0.3);
    assert.ok(sim.habOpen(state, 'reef'));
    state.life = sim.lifeFor(sim.pearlsEarned(state) + 400);
    assert.ok(sim.isShellFull(state));
    state.n += 1e9;
    const springs = state.springs;
    assert.ok(session.follow().creatures > 0);
    assert.strictEqual(state.springs, springs);
    assert.strictEqual(sim.habOf(state), 'tide');
    assert.strictEqual(sim.pearlsFree(state), REEF_PEARLS);
    const tended = new Session(sim.newState(0), seeded());
    tended.state.counts.algae = 10;
    tended.state.peak = {tide: 0.001};
    tended.state.n = sim.careCost(tended.state) * 3;
    assert.ok(tended.follow().tendings >= 1);
    assert.strictEqual(
      presentFollowed({creatures: 12, tendings: 2, rooms: 3, firsts: []}, t),
      'Followed the advice: creatures +12, the pool grew ×3, tended ×2',
    );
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
    state.n = 1e300;
    const most = session.follow();
    assert.strictEqual(MOST_FOLLOWED, 500);
    assert.strictEqual(most.creatures + most.tendings + most.rooms, 500);
    assert.strictEqual(presentHud(session, t, 1).follow.canFollow, true);
    assert.strictEqual(
      presentHud(session, t, 1).follow.text,
      'Follow the advice',
    );
    assert.strictEqual(presentHud(session, zh, 1).follow.text, '照建議做');
    state.n = 0;
    assert.strictEqual(presentHud(session, t, 1).follow.canFollow, false);
  },
);

check(
  'reading a save back leaves what was stored as it was, and a shore set aside before some kinds existed is given none of them, so that it goes on working',
  () => {
    const old = saveFromFirstRules({
      hab: 'reef',
      habs: {reef: true},
      pearls: 300,
      up: {tap: 2},
      spent: sim.upCost('tap', 0) + sim.upCost('tap', 1),
      away: {
        tide: {
          n: 5,
          life: 0,
          counts: {algae: 4, barnacle: 1},
          level: 0,
          last: 1,
        },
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
  },
);

check(
  'a tap is worth its full share once a second: tapping faster brings no more',
  () => {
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
  },
);

check(
  'the current brings in only the bubbles nobody caught, as they fade',
  () => {
    const session = fresh();
    session.state.counts.algae = 10;
    session.state.up.auto = 1;
    const drift = {x: 0.5, p: 0.5, span: 8};
    session.drifts.push(drift);
    session.advance(1);
    assert.ok(session.drifts.includes(drift));
    session.advance(3);
    assert.ok(!session.drifts.includes(drift));
  },
);

check(
  'tending is weighed for every shore it makes stronger, and so is the wait',
  () => {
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
    assert.ok(tending.payback < tending.price / tending.more);
    for (const purchase of spendings(state, rates)) {
      assert.ok(purchase.isCare || purchase.payback <= tending.payback * 1.25);
    }
  },
);

const nesting = () => {
  const session = fresh();
  session.state.best.goby = 1;
  return session;
};
const typesOf = events => events.map(event => event.type);
const pass = (session, seconds) => {
  const events = [];
  for (let i = 0; i < seconds; i++) {
    events.push(...session.advance(1));
  }
  return events;
};

check(
  'the first egg comes once a goby has been bought, and a save from before residents gets one at once',
  () => {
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
    const old = JSON.parse(JSON.stringify(sim.newState(0)));
    delete old.res;
    old.best.goby = 3;
    const kept = JSON.stringify(old);
    const state = restoreState(old, 0);
    assert.strictEqual(
      JSON.stringify(old),
      kept,
      'what was stored is untouched',
    );
    assert.deepStrictEqual(state.res, R.newResidents());
    const back = new Session(state, seeded());
    assert.ok(typesOf(back.advance(1)).includes('eggLaid'));
    const saved = JSON.parse(JSON.stringify(back.state));
    saved.res.list[0].name = 'Pip\u0007';
    const text = JSON.stringify(saved);
    const read = restoreState(saved, 0);
    assert.strictEqual(JSON.stringify(saved), text);
    assert.strictEqual(read.res.list[0].name, 'Pip');
    assert.strictEqual(read.res.list[0].form, 'rivetroe');
  },
);

check(
  'hatching by a press, the ready news told once, and the next place opened at the first Crest',
  () => {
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
    const warm = nesting();
    pass(warm, 1);
    warm.residents()[0].growth = R.HATCH_SECONDS - 5;
    warm.petResident('r0');
    assert.ok(typesOf(warm.advance(0.01)).includes('residentReady'));
    const resident = session.residents()[0];
    resident.form = 'bladefin';
    resident.growth = 0;
    session.state.res.top = 2;
    resident.form = 'finling';
    resident.growth = R.CREATURES_TO_GROW_BY_STAGE[2];
    session.moltResident('r0', 'finling');
    const opened = pass(session, 1);
    assert.ok(opened.some(e => e.type === 'slotOpened' && e.slots === 2));
    assert.ok(opened.some(e => e.type === 'eggLaid' && e.uid === 'r1'));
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
  },
);

check(
  'a resident with nothing to eat falls asleep, and is told of once; food wakes it',
  () => {
    const session = nesting();
    pass(session, 1);
    const resident = session.residents()[0];
    resident.form = 'scutlet';
    const asleep = typesOf(pass(session, 3)).filter(
      t => t === 'residentAsleep',
    );
    assert.deepStrictEqual(asleep, ['residentAsleep']);
    const again = fresh();
    again.adopt(restoreState(JSON.parse(JSON.stringify(session.state)), 0));
    assert.ok(!typesOf(pass(again, 2)).includes('residentAsleep'));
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
    assert.strictEqual(session.feedResident('r0'), 'barnacle');
    assert.strictEqual(session.feedResident('r0'), null);
    assert.ok(session.setResidentDiet('r0', 'fish'));
    assert.ok(!session.setResidentDiet('r0', 'coral'));
    assert.ok(session.setResidentPortion('r0', 'lean'));
    assert.ok(session.renameResident('r0', 'Wave'));
    assert.strictEqual(session.residents()[0].name, 'Wave');
    assert.ok(!session.releaseResident('r0', 'scutlet'), 'not yet grown');
  },
);

check(
  'what the player does by hand counts for the residents; what the current does, not',
  () => {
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
    session.bringBack({drifts: [], visitor: null, stirsLeft: 10});
    assert.strictEqual(session.stir(2), 2);
    assert.ok(R.isStirred(session.state));
    const stirred = {x: 0.5, p: 0.1, span: 8};
    session.drifts.push(stirred);
    session.collectDrift(stirred);
    assert.strictEqual(resident.gauge.bubbles, 1 + R.STIRRED_BUBBLE);
    session.state.counts.algae = 30;
    session.state.n = 1e12;
    assert.strictEqual(session.tend(10), 10);
    assert.strictEqual(resident.gauge.tends, 10);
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
  },
);

check('time away: the residents eat in part of it, and that is told', () => {
  const session = nesting();
  session.state.counts.algae = 10;
  session.state.counts.barnacle = 500;
  pass(session, 1);
  const resident = session.residents()[0];
  resident.form = 'scutlet';
  resident.mealIn = 1;
  const back = session.welcomeBack(3600);
  const meals = Math.ceil((3600 * R.AWAY_SHARE_EATEN - 1) / R.MEAL_SECONDS[1]);
  assert.strictEqual(back.ate, meals);
  assert.strictEqual(session.state.counts.barnacle, 500 - meals);
  const lines = presentTimeAway(t, back).lines;
  assert.strictEqual(lines[lines.length - 1], t('backAte', meals));
  const zh = makeTranslator(() => 'zh');
  assert.ok(presentTimeAway(zh, back).lines.pop().includes('住民'));
  const short = nesting();
  pass(short, 1);
  short.welcomeBack(30);
  assert.ok(short.residents()[0].growth >= 30);
});

check(
  'one made ready while away is told on the return; a pool that made nothing still tells what was eaten',
  () => {
    const session = nesting();
    session.state.counts.algae = 10;
    session.state.counts.barnacle = 500;
    pass(session, 1);
    const resident = session.residents()[0];
    resident.form = 'scutlet';
    resident.growth = R.CREATURES_TO_GROW_BY_STAGE[1] - 2;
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
  },
);

check(
  'what is told of a hatching and of a molt, the same wherever the game is played',
  () => {
    const resident = {uid: 'r0', form: 'pincerpage', name: 0};
    assert.strictEqual(
      moltNews(t, resident, 'rivetroe', 'scutlet'),
      t('toastHatch', 'Pip'),
    );
    assert.strictEqual(
      moltNews(t, resident, 'scutlet', 'pincerpage'),
      t('toastMolt', 'Pip', t('rf_pincerpage'), t('why_scutlet_pincerpage')),
    );
  },
);

check("the residents' page: what each card says, at every stage", () => {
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
  session.state.counts.barnacle = R.SPARE + 9;
  card = look('scutlet', {shell: 9});
  assert.ok(card.feed.can && !card.isAsleep);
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
  resident.growth = R.CREATURES_TO_GROW_BY_STAGE[1];
  card = nest().residents[0];
  assert.ok(card.molt.can && !card.feed.can && card.isReady);
  assert.strictEqual(card.status, t('resStatusReady'));
  assert.strictEqual(nest().auto.text, t('resAutoOff'));
  const zh = makeTranslator(() => 'zh');
  assert.strictEqual(
    presentNest(session, zh).residents[0].will,
    '照這樣養，牠會變成鉗侍。',
  );
  const forms = presentForms(session.state, t);
  assert.strictEqual(forms.forms.length, 16);
  assert.strictEqual(forms.forms[0].name, 'Rivetroe');
  assert.strictEqual(forms.forms[15].name, t('formUnseen'));
  assert.strictEqual(forms.head, t('formsHead', 1, 16));
  assert.deepStrictEqual(presentHud(session, t, 1).nest, nest());
});

check(
  'the next step: a resident ready to molt comes before the pearls; one asleep is told what to buy',
  () => {
    const session = nesting();
    session.state.counts.algae = 30;
    pass(session, 1);
    const resident = session.residents()[0];
    resident.growth = R.HATCH_SECONDS;
    session.state.pearls = 20;
    assert.strictEqual(presentNextStep(session, t), t('nextHatch', 'Pip'));
    Object.assign(resident, {
      form: 'pincerpage',
      growth: R.CREATURES_TO_GROW_BY_STAGE[2],
    });
    assert.strictEqual(
      presentNextStep(session, t),
      t('nextMolt', 'Pip', 'Lance Prawn'),
    );
    session.state.pearls = 0;
    resident.growth = 0;
    assert.strictEqual(
      presentNextStep(session, t),
      t('nextAsleepBuy', 'Pip', 'Barnacle', R.SPARE),
    );
    session.state.counts.goby = R.SPARE;
    session.state.counts.snail = 0;
    assert.strictEqual(
      presentNextStep(session, t),
      t('nextAsleepBuy', 'Pip', 'Barnacle', R.SPARE),
    );
    session.state.counts.goby = R.SPARE + 1;
    assert.ok(!presentNextStep(session, t).includes('asleep'));
    session.state.counts.goby = 1;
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
    state.counts.urchin = R.SPARE + 1;
    assert.ok(R.isMakingDo(state, resident));
    assert.ok(!presentNextStep(session, t, 0).includes('asleep'));
    state.counts.urchin = 6;
    state.n = 0;
    assert.ok(!presentNextStep(session, t, 0).includes('Clownfish'));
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
  },
);

check(
  'every word is in both languages, and the word for residents is theirs alone',
  () => {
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
    for (let n = 0; n < R.DEFAULT_NAME_COUNT; n++) {
      assert.ok(TEXT.en['resName' + n] && TEXT.zh['resName' + n]);
    }
    for (const stage of R.STAGES) {
      assert.ok(TEXT.en['stage_' + stage] && TEXT.zh['stage_' + stage]);
    }
  },
);

check(
  "the stage's cast key holds still for the scenery and moves for a creature",
  () => {
    const session = nesting();
    session.state.counts.algae = 10;
    pass(session, 1);
    session.keepTime(momentAtPlayerHour(12), 0);
    const cast = castKey(session);
    const picture = calmKey(session);
    session.state.bloom = 1;
    assert.ok(!sim.isHighTide(session.state) && !session.isNight());
    let nightAndHigh = momentAtPlayerHour(23);
    while (!sim.isHighTide({...session.state, wall: nightAndHigh})) {
      nightAndHigh += 864e5;
    }
    session.keepTime(nightAndHigh, 0);
    assert.ok(sim.isHighTide(session.state) && session.isNight());
    assert.notStrictEqual(calmKey(session), picture);
    assert.strictEqual(
      castKey(session),
      cast,
      'the bloom, the tide, the night',
    );
    session.state.pearls = 3;
    const withOyster = castKey(session);
    assert.notStrictEqual(withOyster, cast, 'the oyster');
    session.state.pearls = 5;
    assert.strictEqual(castKey(session), withOyster, 'more pearls');
    session.state.counts.barnacle = 3;
    assert.notStrictEqual(castKey(session), withOyster, 'a barnacle more');
    const egg = session.residents()[0];
    assert.ok(R.isEgg(egg), 'an egg');
    const cold = [castKey(session), calmKey(session)];
    egg.growth = R.growthNeeded(egg) * 0.6;
    assert.strictEqual(castKey(session), cold[0], 'a warmer egg');
    assert.notStrictEqual(calmKey(session), cold[1]);
    egg.growth = R.growthNeeded(egg);
    assert.notStrictEqual(castKey(session), cold[0], 'an egg ready to hatch');
  },
);

check(
  'a cast is thinned where kinds are shown fewer and nothing else has changed',
  () => {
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
    session.state.counts.algae = 12;
    const hungry = keyOf({algae: 1, barnacle: 6, snail: 3});
    assert.ok(hungry.includes('-'), 'a kind looks hungry');
    assert.strictEqual(
      isThinned(full, hungry),
      false,
      'a kind looks different',
    );
  },
);

check(
  'the kind whose want is shown holds while it is still hungry, until another is hungrier by a margin',
  () => {
    const session = fresh();
    assert.strictEqual(wantsIn(session), '', 'nobody is hungry');
    const fedOf = id => sim.rates(session.state).per[id].fed;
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
    for (let n = 1; n < 400 && fedOf(one.id) >= 0.9; n++) {
      session.state.counts[one.id] = n;
    }
    assert.ok(fedOf(one.id) < 0.999, 'the first goes hungry');
    const shown = wantsIn(session);
    assert.strictEqual(
      shown,
      hungriest(),
      'unless one was shown, the hungriest',
    );
    assert.strictEqual(wantsIn(session, shown), shown);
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
  },
);

check(
  'the picture of the pool changes as a resident molts, sleeps or is ready; its portrait is an SVG',
  () => {
    const session = nesting();
    session.state.counts.algae = 10;
    pass(session, 1);
    const resident = session.residents()[0];
    const keys = new Set([paneKey(session)]);
    resident.growth = R.HATCH_SECONDS;
    keys.add(paneKey(session));
    session.moltResident('r0', 'rivetroe');
    keys.add(paneKey(session));
    session.state.counts.barnacle = 3;
    keys.add(paneKey(session));
    resident.growth = R.CREATURES_TO_GROW_BY_STAGE[1];
    keys.add(paneKey(session));
    assert.strictEqual(keys.size, 5);
    const picture = poolPicture(session, {
      width: 640,
      height: 400,
      time: 3,
      limit: SAFE_SVG_SOURCE_LENGTH,
    });
    assert.ok(picture.includes('r-scutlet'));
    const icon = residentIcon('scutlet', 80, true);
    assert.ok(icon.startsWith('<svg') && icon.endsWith('</svg>'));
  },
);

check(
  "every form is drawn with only what the Claude pane's context can do",
  () => {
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
  },
);

check(
  "the pool keeps the player's time: whoever runs it lets time pass and then hands the moment in",
  () => {
    const session = new Session(sim.newState(momentAtPlayerHour(9)), seeded());
    session.state.counts.algae = 10;
    assert.strictEqual(session.state.zone, 0);
    session.advance(2.5);
    assert.strictEqual(session.state.wall, momentAtPlayerHour(9) + 2500);
    session.keepTime(momentAtPlayerHour(9) + 2600, 480);
    assert.strictEqual(session.state.wall, momentAtPlayerHour(9) + 2600);
    assert.strictEqual(session.state.zone, 480);
    session.advance(0.5);
    session.keepTime(momentAtPlayerHour(9) + 3100, 480);
    assert.strictEqual(session.state.wall, momentAtPlayerHour(9) + 3100);
    for (const seconds of [0, 12.5, 59, 60, 3600, 5 * 86400]) {
      for (const lives of [0, 10]) {
        const away = new Session(sim.newState(momentAtPlayerHour(9)), seeded());
        away.state.counts.algae = lives;
        away.welcomeBack(seconds);
        assert.strictEqual(
          away.state.wall,
          momentAtPlayerHour(9) + seconds * 1000,
        );
      }
    }
    const back = new Session(sim.newState(momentAtPlayerHour(9)), seeded());
    back.welcomeBack(-50);
    assert.strictEqual(
      back.state.wall,
      momentAtPlayerHour(9),
      'a clock set back',
    );
  },
);

check(
  "the jellyfish is in the lot only by real night, half past six in the evening to a quarter past five by the player's own clock: when the pool looks dark and when it may come are one rule",
  () => {
    const lotAt = (hour, zone = 0, at = momentAtPlayerHour(hour, zone)) => {
      const ids = new Set();
      for (let lot = 0; lot < 1; lot += 1 / 512) {
        const session = new Session(sim.newState(0), () => lot);
        session.keepTime(at, zone);
        assert.strictEqual(
          session.isNight(),
          clock.isNight(clock.secondsIntoDay(at, zone)),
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
    for (const zone of [480, -300, 345]) {
      assert.ok(!lotAt(18 + 29 / 60, zone).has('jelly'), 'evening in ' + zone);
      assert.ok(lotAt(18 + 31 / 60, zone).has('jelly'), 'night in ' + zone);
      assert.ok(!lotAt(5 + 16 / 60, zone).has('jelly'), 'morning in ' + zone);
    }
    assert.ok(!lotAt(0, 0, momentAtPlayerHour(12)).has('jelly'));
    assert.ok(lotAt(0, 600, momentAtPlayerHour(12)).has('jelly'));
    const away = new Session(sim.newState(momentAtPlayerHour(20)), () => 0.8);
    away.state.counts.algae = 20;
    away.welcomeBack(4 * 3600);
    assert.ok(away.isNight());
    assert.strictEqual(away.visitor, null);
    assert.deepStrictEqual(away.state.visits, {});
  },
);

check(
  'bubbles come in all waters, thinner off the good time, and over a whole tide as many as when they came in the good time only',
  () => {
    const bubbles = (hab, from) => {
      const session = new Session(
        sim.newState(momentAtTideShare(from, 3)),
        () => 0.5,
      );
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
    const pool = bubbles('tide', 2 / 3);
    assert.ok(Math.abs(pool.other - (clock.TIDE_S * 2) / 3 / 20) <= 2, 'low');
    assert.ok(Math.abs(pool.good - clock.TIDE_S / 3 / 10) <= 2, 'high');
    assert.ok(Math.abs(pool.good + pool.other - clock.TIDE_S / 3 / 5) <= 2);
    const reef = bubbles('reef', 0.725);
    assert.ok(Math.abs(reef.other - (clock.TIDE_S * 0.55) / 75) <= 2, 'off');
    assert.ok(Math.abs(reef.good - (clock.TIDE_S * 0.45) / 30) <= 2, 'on');
    const before = (clock.TIDE_S * 0.45) / 20;
    assert.ok(Math.abs(reef.good + reef.other - before) / before < 0.01);
    for (const phi of [0, 0.5]) {
      const session = new Session(
        sim.newState(momentAtTideShare(phi)),
        () => 0.5,
      );
      const types = [];
      for (let s = 0; s < 3; s++) {
        types.push(...session.advance(1).map(event => event.type));
      }
      assert.ok(types.includes('driftSpawned'), 'at ' + phi);
      const worth = sim.driftValue(session.state);
      assert.strictEqual(session.collectDrift(session.drifts[0]), worth);
    }
  },
);

check(
  'the tide coming in is told when it turns while somebody watches, on either shore: not at the start of a sitting in high water, nor on a return to one',
  () => {
    const peaks = (session, seconds) =>
      pass(session, seconds).filter(event => event.type === 'peak').length;
    for (const [hab, from, until] of [
      ['tide', 1 / 3, 2 / 3],
      ['reef', 0.275, 0.725],
    ]) {
      const sitting = phi => {
        const session = new Session(
          sim.newState(momentAtTideShare(phi, 8)),
          seeded(),
        );
        session.state.hab = hab;
        session.adopt(session.state);
        return session;
      };
      const watched = sitting(from - 5 / clock.TIDE_S);
      assert.strictEqual(peaks(watched, 4), 0, hab);
      assert.strictEqual(peaks(watched, 4), 1, hab);
      assert.strictEqual(peaks(watched, 60), 0, hab);
      const ebb = sitting(until - 5 / clock.TIDE_S);
      assert.strictEqual(peaks(ebb, 60), 0, hab + ' going out');
      assert.strictEqual(peaks(sitting((from + until) / 2), 5), 0, hab);
      const back = sitting(from - 0.1);
      back.welcomeBack(0.2 * clock.TIDE_S);
      assert.ok(sim.isHighTide(back.state));
      assert.strictEqual(peaks(back, 5), 0, hab + ' on return');
      const moved = sitting(from - 0.1);
      moved.keepTime(momentAtTideShare(from + 0.1, 8), 0);
      assert.ok(sim.isHighTide(moved.state));
      assert.strictEqual(peaks(moved, 5), 0, hab + ' on a moved clock');
      const stepped = sitting(from - 20 / clock.TIDE_S);
      stepped.keepTime(momentAtTideShare(from, 8) + 20e3, 0);
      assert.ok(sim.isHighTide(stepped.state));
      assert.strictEqual(peaks(stepped, 1), 1, hab + ' in a step');
      const twice = sitting(from + 0.01);
      twice.keepTime(momentAtTideShare(from - 0.01, 9), 0);
      assert.strictEqual(peaks(twice, 5), 0);
      twice.keepTime(momentAtTideShare(from, 9) - 2000, 0);
      assert.strictEqual(peaks(twice, 5), 1);
    }
  },
);

check(
  'a save from before the pool kept real time keeps all it held: its old clock goes, its tides stand, its deeds of counting tides are the same deeds under their new names, and a note says so once',
  () => {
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
    const leftAt = momentAtPlayerHour(9);
    const now = leftAt + 3 * 86400e3;
    const old = JSON.parse(JSON.stringify(before.state));
    for (const key of ['wall', 'zone', 'tideN']) {
      delete old[key];
    }
    old.tideT = 4321.5;
    old.last = leftAt;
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
    assert.deepStrictEqual(Object.keys(state.ach).sort(), [
      'bloom_1',
      'tides_14',
      'tides_2',
    ]);
    assert.strictEqual(sim.achCount(state), sim.achCount(old));
    assert.strictEqual(sim.rates(state).achMult, sim.rates(old).achMult);
    assert.strictEqual(state.wall, leftAt);
    assert.strictEqual(state.zone, 0);
    assert.strictEqual(state.tideN, clock.highsBegun(now));
    assert.deepStrictEqual(state.notes, ['noteRealTime']);
    const session = new Session(state, seeded());
    session.welcomeBack(secondsAway(state, now));
    session.keepTime(now, 480);
    assert.strictEqual(state.wall, now);
    assert.strictEqual(state.tides, 77, 'nothing for the three days away');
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
    const deeds = told
      .filter(event => event.type === 'achievement')
      .map(event => event.achievement.id)
      .filter(id => id.startsWith('tides_'));
    assert.deepStrictEqual(deeds, ['tides_60']);
    const saved = JSON.parse(JSON.stringify(state));
    const again = restoreState(saved, now + 1000);
    assert.ok(!('notes' in again));
    assert.deepStrictEqual(again.ach, state.ach);
    assert.strictEqual(again.tides, 77);
    assert.strictEqual(again.tideN, state.tideN);
    assert.strictEqual(again.zone, 480);
    const byOld = restoreState({...saved, tideT: 0}, now + 1000);
    assert.ok(!('tideT' in byOld));
    assert.ok(!('notes' in byOld));
    assert.strictEqual(byOld.tideN, state.tideN);
    check(
      'an old save whose moment is ahead of the clock, which has been set back since, is counted no tide for the way between',
      () => {
        const ahead = restoreState({...old, last: now + 30 * 3600e3}, now);
        const back = new Session(ahead, seeded());
        back.welcomeBack(secondsAway(ahead, now));
        back.keepTime(now, 0);
        assert.strictEqual(ahead.tides, 77);
        back.keepTime(now + 30 * 3600e3, 0);
        assert.strictEqual(ahead.tides, 77);
      },
    );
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
    const twice = restoreState(
      {...saved, notes: ['noteRealTime'], tideT: 5},
      now,
    );
    assert.deepStrictEqual(twice.notes, ['noteRealTime']);
    assert.ok(sim.KEPT_THROUGH_SPRING_TIDE.includes('notes'));
  },
);

check(
  'a save of these days is at the moment it was left, and is counted the high waters begun while away',
  () => {
    const leftAt = momentAtTideShare(0.1, 5000);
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
    assert.strictEqual(away.gained, 20 * sim.OFFLINE_CAP_SECONDS * 0.5);
    back.keepTime(now, -300);
    assert.strictEqual(state.tides, 3);
  },
);

check(
  "the painter lights the pool by the player's own clock, at the hours clock.js keeps, and draws the sea as high as it stands",
  () => {
    const poolAt = (hour, phi = 0) => ({
      ...sim.newState(0),
      ...clock.momentAt({hour, phi}),
    });
    const near = (a, b) => Math.abs(a - b) < 1e-6;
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
    assert.deepStrictEqual(skyOf(poolAt(21, 0.7)), skyOf(poolAt(21, 0.1)));
    assert.ok(
      near(skyOf({wall: momentAtPlayerHour(18, 480), zone: 480}).dusk, 1),
      'six in the evening in Taipei',
    );
    assert.ok(
      near(skyOf({wall: momentAtPlayerHour(18, -300), zone: -300}).dusk, 1),
    );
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
    assert.ok(
      near(skyOf(poolAt(18.5, wet)).rain, 0.5),
      'thinner as it darkens',
    );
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
    assert.deepStrictEqual(
      skyOf({...poolAt(12), tideT: 270}),
      skyOf(poolAt(12)),
    );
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
    assert.ok(pictureAt(12, 0.3) === pictureAt(12, 0.7), 'by its height');
  },
);

check(
  'a still picture of the pool stands ten minutes for the light and the tide, and is painted again as a shower comes on',
  () => {
    const session = fresh();
    session.state.counts.algae = 5;
    const {wall, zone} = clock.momentAt({hour: 12 + 1 / 3600, phi: 0.5});
    const keyAt = ms => {
      session.keepTime(ms, zone);
      return paneKey(session);
    };
    const noon = keyAt(wall);
    assert.strictEqual(keyAt(wall + 1000), noon);
    assert.strictEqual(keyAt(wall + 598e3), noon, 'ten minutes less a moment');
    assert.notStrictEqual(keyAt(wall + 600e3), noon, 'and ten minutes on');
    assert.strictEqual(keyAt(wall + 1198e3), keyAt(wall + 600e3));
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
    const here = keyAt(wall);
    session.keepTime(wall, zone + 60);
    assert.notStrictEqual(paneKey(session), here, 'summer time');
    const dry = clock.momentAt({hour: 12 + 100 / 3600, phi: clock.RAIN[0]});
    session.keepTime(dry.wall, dry.zone);
    const before = paneKey(session);
    const ramp = (clock.RAIN[1] - clock.RAIN[0]) * clock.TIDE_S;
    assert.ok(ramp < 300, 'it comes on in under five minutes');
    session.keepTime(dry.wall + 300e3, dry.zone);
    assert.notStrictEqual(paneKey(session), before, 'the rain is in it');
  },
);

check(
  "what the bar and the toasts say of the tide: hours and minutes, the shore's own good time and what it is worth, in both languages",
  () => {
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
      assert.strictEqual(tideSpanText(t, seconds), english);
      assert.strictEqual(tideSpanText(zh, seconds), chinese);
    }
    const [from, until] = clock.HIGH_WATER;
    const reef = sim.HABITATS.find(habitat => habitat.id === 'reef').good;
    const cycle = (hab, share, short, translator, tide = 0) => {
      const state = sim.newState(0);
      state.wall = momentAtTideShare(share, 39800) - short * 1000;
      state.hab = hab;
      state.up = {...state.up, tide};
      return presentHud(new Session(state, seeded()), translator, 1).cycle;
    };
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
    assert.strictEqual(
      cycle('tide', from, -1, t).text,
      'High tide ×1.5 · 4 h 8 min left',
    );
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
    assert.ok(cycle('reef', reef[1], 60, t).progress >= 99);
    assert.ok(cycle('reef', reef[1], -60, t).progress <= 1);
    for (const language of ['en', 'zh']) {
      const text = TEXT[language];
      const say = makeTranslator(() => language);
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
      assert.ok(say('toastHigh', 1.75).includes('×1.75'));
      assert.ok(say('toastReef', 2.5).includes('×2.5'));
      assert.ok(!/\{\d\}/.test(say('toastHigh', 1.5) + say('toastReef', 1.5)));
      const deeds = sim.ACHIEVEMENTS.filter(deed => deed.kind === 'tides');
      assert.deepStrictEqual(
        deeds.map(deed => deed.n),
        [2, 14, 60],
      );
      for (const deed of deeds) {
        assert.ok(say('ach_tides', deed.n).includes(String(deed.n)));
      }
    }
    assert.strictEqual(
      t('ach_tides', 14),
      'Keep the pool through 14 high tides',
    );
    assert.strictEqual(zh('ach_tides', 14), '陪潮池度過 14 次漲潮');
    const dark = hour =>
      clock.isNight(clock.shareOfHour(hour) * clock.DAY_S + 1e-6);
    assert.ok(dark(18.5) && !dark(18.49), 'from half past six');
    assert.ok(dark(5.24) && !dark(5.25), 'to a quarter past five');
    assert.ok(
      /6:30 in the evening to 5:15 in the morning/.test(TEXT.en.g_jelly),
    );
    assert.ok(/晚上 6 點半到清晨 5 點 15 分/.test(TEXT.zh.g_jelly));
    assert.ok(/shares the pool's tide/.test(TEXT.en.habBody));
    assert.ok(/共用同一道潮水/.test(TEXT.zh.habBody));
    assert.ok(!/sun|陽光|日照/.test(TEXT.en.habBody + TEXT.zh.habBody));
    assert.ok(/by your own clock/.test(TEXT.en.backdropSmooth));
    assert.ok(/依你當地時間/.test(TEXT.zh.backdropSmooth));
    assert.ok(Math.round(clock.DAY_S / clock.TIDE_S) === 2);
    assert.ok(/twice a day/.test(TEXT.en.noteRealTime));
    assert.ok(/一天漲落兩次/.test(TEXT.zh.noteRealTime));
  },
);

check(
  'what to spend on is weighed against the wait for the best as the tide will make it, not as the moment would: the same pool with the same nutrients chooses otherwise by where the tide stands',
  () => {
    const poolAt = (counts, n, phi) => {
      const state = sim.newState(0);
      Object.assign(state.counts, counts);
      state.level = 6;
      state.up = {tide: 4};
      state.n = n;
      state.wall = momentAtTideShare(phi, 39800);
      return new Session(state, seeded());
    };
    const chosen = session =>
      bestSpending(session.state, sim.rates(session.state));
    const next = session => presentNextStep(session, t);
    const [from, until] = clock.HIGH_WATER;
    const tenSeconds = 10 / clock.TIDE_S;
    const few = {algae: 13, barnacle: 5, snail: 2};
    const atLow = poolAt(few, 11660, 0);
    assert.strictEqual(chosen(atLow).id, 'barnacle');
    assert.strictEqual(next(atLow), t('nextBuy', 'Barnacle', '242'));
    const beforeHigh = poolAt(few, 11660, from - tenSeconds);
    const still = sim.everyShore(beforeHigh.state);
    assert.ok((22000 - 11660) / still > 40, 'at the rate of the moment');
    assert.strictEqual(chosen(beforeHigh), null);
    assert.strictEqual(
      next(beforeHigh),
      t('nextSave', 'Crab', sim.fmt(22000), '23s'),
    );
    const more = {algae: 22, barnacle: 7, snail: 3};
    const atHigh = poolAt(more, 220, 0.5);
    assert.strictEqual(chosen(atHigh), null);
    assert.strictEqual(
      next(atHigh),
      t('nextSave', 'Crab', sim.fmt(22000), '23s'),
    );
    const beforeLow = poolAt(more, 220, until - tenSeconds);
    assert.strictEqual(chosen(beforeLow).id, 'algae');
    beforeLow.state.n = 200;
    assert.strictEqual(
      next(beforeLow),
      t('nextSave', 'Crab', sim.fmt(22000), '43s'),
    );
  },
);

check("a resident's meal, as the presenter tells it to every surface", () => {
  const {lead, hold, back, regrowAt, regrow, crumbs} = Meal.MEAL;
  assert.strictEqual(Meal.reachAt(-lead - 1), 0);
  assert.strictEqual(Meal.reachAt(-lead), 0);
  assert.ok(Meal.reachAt(-lead * 0.8) < 0, 'it draws back first');
  assert.strictEqual(Meal.reachAt(0), 1);
  assert.strictEqual(Meal.reachAt(hold), 1);
  assert.strictEqual(Meal.reachAt(hold + back), 0);
  for (let t = -lead; t < Meal.LAST_SEEN_AFTER_BITE_S; t += 0.01) {
    const reach = Meal.reachAt(t);
    assert.ok(reach > -0.2 && reach <= 1, `reach at ${t}`);
    assert.ok(Math.abs(Meal.reachAt(t + 0.01) - reach) < 0.04, 'no jump');
    assert.ok(Math.abs(Meal.chompAt(t) - 1) <= Meal.CHOMP);
  }
  assert.strictEqual(Meal.chompAt(-0.1), 1);
  assert.strictEqual(Meal.chompAt(hold), 1);
  assert.ok(Meal.chompAt(hold / (4 * Meal.CHOMPS)) > 1.1);
  assert.strictEqual(Meal.preyAt(-0.01), 1);
  assert.strictEqual(Meal.preyAt(0), 0);
  assert.strictEqual(Meal.preyAt(regrowAt), 0);
  assert.strictEqual(Meal.preyAt(regrowAt + regrow), 1);
  assert.strictEqual(Meal.LAST_SEEN_AFTER_BITE_S, regrowAt + regrow);
  assert.ok(
    hold + back <= Meal.LAST_SEEN_AFTER_BITE_S &&
      crumbs <= Meal.LAST_SEEN_AFTER_BITE_S,
  );
  assert.strictEqual(Meal.facingAt(-1, -1), -1);
  assert.strictEqual(Meal.facingAt(hold, -1), -1);
  assert.strictEqual(Meal.facingAt(hold + Meal.TURN_HOME_S, -1), 1);
  assert.strictEqual(Meal.facingAt(hold + back - 0.01, 1), -1);
  assert.strictEqual(Meal.facingAt(hold + back, -1), null);
  assert.strictEqual(
    Meal.facingAt(hold + Meal.TURN_HOME_S / 2, 1),
    Meal.NARROWEST,
  );
  for (let t = hold; t < hold + Meal.TURN_HOME_S; t += 0.01) {
    const turn = Meal.facingAt(t + 0.01, 1) - Meal.facingAt(t, 1);
    assert.ok(Math.abs(turn) <= 2 * Meal.NARROWEST + 1e-9, 'no flip');
  }
  assert.strictEqual(Meal.NARROWEST, STAGE.NARROWEST);
  assert.strictEqual(Meal.riseAt(-0.7, false), Meal.reachAt(-0.7));
  assert.strictEqual(Meal.riseAt(-Meal.HOP, true), 0);
  assert.strictEqual(Meal.riseAt(-lead, true), 0);
  assert.strictEqual(Meal.riseAt(0, true), 1);
  assert.strictEqual(Meal.riseAt(Meal.HOP, true), 0);
  assert.ok(Meal.HOP < hold && Meal.HOP < lead, 'it lands before it turns');
  for (let t = -lead; t < Meal.LAST_SEEN_AFTER_BITE_S; t += 0.01) {
    const rise = Meal.riseAt(t, true);
    assert.ok(rise >= 0 && rise <= 1);
    assert.ok(Math.abs(Meal.riseAt(t + 0.01, true) - rise) < 0.05, 'no jump');
  }
  assert.strictEqual(Meal.crumbAt(0, -0.1), null);
  assert.strictEqual(Meal.crumbAt(0, crumbs), null);
  for (let i = 0; i < Meal.CRUMBS; i++) {
    const early = Meal.crumbAt(i, 0.1);
    const late = Meal.crumbAt(i, crumbs - 0.1);
    assert.ok(late.y < early.y && late.size < early.size);
    assert.ok(Math.hypot(late.x, late.y) > Math.hypot(early.x, early.y));
  }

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
  check(
    "the meal a resident is at: none until it sets off, then the seconds to the bite, and on through it as the pool's time passes",
    () => {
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
      assert.strictEqual(Meal.mealOf(state, walker, 7.25).t, 0.25);
      R.tickResidents(state, 6.5);
      assert.strictEqual(Meal.mealOf(state, walker).t, -0.5);
      assert.strictEqual(Meal.mealOf(state, walker, 0.75).t, 0.25);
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
      assert.deepStrictEqual(Meal.mealOf(state, walker, 0, Infinity), past);
      assert.ok(
        Math.abs(
          Meal.mealOf(
            state,
            walker,
            Meal.LAST_SEEN_AFTER_BITE_S - 0.6,
            Infinity,
          ).t -
            (Meal.LAST_SEEN_AFTER_BITE_S - 0.1),
        ) < 1e-9,
      );
      const next = Meal.mealOf(
        state,
        walker,
        Meal.LAST_SEEN_AFTER_BITE_S - 0.5,
        Infinity,
      );
      assert.deepStrictEqual(
        [next.t, next.nth],
        [Meal.LAST_SEEN_AFTER_BITE_S - 0.5 - walker.mealIn, 1],
      );
      R.tickResidents(state, Meal.LAST_SEEN_AFTER_BITE_S);
      assert.strictEqual(Meal.mealOf(state, walker), null, 'done');
      walker.mealIn = 1;
      swimmer.mealIn = 1.5;
      assert.deepStrictEqual(
        Meal.mealsNow(state).map(meal => [meal.uid, meal.id, meal.t]),
        [
          ['r0', 'snail', -1],
          ['r1', 'goby', -1.5],
        ],
      );
      state.counts.goby = 0;
      state.counts.barnacle = state.counts.snail = R.SPARE;
      assert.deepStrictEqual(Meal.mealsNow(state), []);
      assert.deepStrictEqual(Meal.mealPlan(state, 0, 1e4), []);
      state.counts.goby = 1e4;
      walker.growth = R.growthNeeded(walker);
      swimmer.form = 'deeplight';
      assert.deepStrictEqual(Meal.mealsNow(state, 0, Infinity), []);
      assert.strictEqual(
        Meal.mealOf(state, {uid: 'x', form: 'rivetroe'}),
        null,
      );
      assert.strictEqual(Meal.mealOf(state, {uid: 'x', form: 'unknown'}), null);
    },
  );
  check(
    'by hand: a bite where it is, at once, and no part of its own beat',
    () => {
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
    },
  );
  check(
    "the meals to come, for a picture that plays them by itself: the first bite from the picture's moment, the beat, and how many keep it",
    () => {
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
      swimmer.portion = 'lean';
      assert.strictEqual(
        Meal.mealPlan(state, 0, 600)[1].every,
        R.MEAL_SECONDS[2] * R.LEAN_EVERY,
      );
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
      R.tickResidents(state, 1);
      const had = walker.gauge.full;
      assert.strictEqual(had, told.meals);
      assert.strictEqual(Meal.mealPlan(state, 0.5, 600)[0].first, -1.5);
      assert.strictEqual(Meal.mealPlan(state, 0.5, 600)[0].nth, had - 1);
      assert.ok(walker.mealIn > 0);
      R.tickResidents(state, Meal.LAST_SEEN_AFTER_BITE_S);
      assert.ok(Meal.mealPlan(state, 0, 600)[0].first > 0);
      assert.strictEqual(Meal.mealPlan(state, 0, 600)[0].nth, had);
      state.counts.barnacle = R.SPARE;
      state.counts.snail = R.SPARE + 1;
      state.counts.goby = 0;
      assert.strictEqual(Meal.mealPlan(state, 0, 1e4)[0].meals, 1);
    },
  );
  check(
    "the prey: a resident keeps to its regulars of a kind and takes them in turn. They are the nearest on the whole, over a few moments no picture's own moment has a part in; not the kind's first, which a want's bubble rides, while there is another; not one too near to be gone for; and of the creatures dealt to its place, so that no two residents go for one",
    () => {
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
      const near = cast(
        goby(1, 60),
        goby(2, far - 1),
        goby(3, far),
        goby(4, 90),
      );
      assert.deepStrictEqual(seeds([near], 'r0', 'goby'), [3, 4]);
      const then = cast(goby(1, 60), goby(2, 700), goby(3, 200), goby(4, 90));
      assert.deepStrictEqual(seeds([one, then, then], 'r0', 'goby'), [4, 3]);
      const of3 = {places: 3};
      assert.deepStrictEqual(
        [0, 1, 2].map(place => seeds([one], 'r0', 'goby', {...of3, place})),
        [[4], [2], [3]],
      );
      const high = cast(goby(1, 60), goby(2, 50, -60), goby(3, 120));
      assert.deepStrictEqual(seeds([high], 'r0', 'goby'), [2, 3]);
      assert.deepStrictEqual(
        seeds([high], 'r0', 'goby', {isWalker: true}),
        [3, 2],
      );
      const regulars = Meal.regularsOf([one], 'r0', 'goby');
      assert.deepStrictEqual(
        [0, 1, 2, 7, -1].map(nth => Meal.preyOf(regulars, nth).seed),
        [4, 2, 4, 2, 2],
      );
      assert.strictEqual(Meal.preyOf([], 3), null);
      assert.strictEqual(Meal.REGULARS, STAGE.PREY);
    },
  );
  assert.ok(R.SPARE >= Math.max(...Object.values(SHOWN)));

  check(
    "the stage's dots say a resident's meals, and are read back the same",
    () => {
      const meal = {
        column: 61,
        prey: [7, 12],
        first: 6.5,
        every: 300,
        meals: 13,
      };
      const dots = STAGE.mealDots(meal);
      assert.strictEqual(dots.length, STAGE.MEAL_DOTS);
      assert.ok(dots.every(dot => Number.isInteger(dot) && dot <= 2 ** 24 - 1));
      assert.deepStrictEqual(STAGE.readMeal(dots), meal);
      const past = {...meal, prey: [7], first: -2.25, meals: 1};
      assert.deepStrictEqual(STAGE.readMeal(STAGE.mealDots(past)), {
        ...past,
        prey: [7, 7],
      });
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
    },
  );

  check(
    "what paints: the stage's picture for what a resident eats and how often, never for a meal; the pane's, which shows one meal, at each bite, and again once the last of it is over, to tell of the next",
    () => {
      const {session, state, walker} = eating();
      const cast = castKey(session);
      const pane = calmKey(session);
      R.tickResidents(state, 8);
      assert.ok(walker.ate !== null);
      assert.strictEqual(castKey(session), cast, 'a meal');
      const bitten = calmKey(session);
      assert.notStrictEqual(bitten, pane, 'a bite');
      R.tickResidents(state, Meal.LAST_SEEN_AFTER_BITE_S - 1.5);
      assert.strictEqual(calmKey(session), bitten, 'the last of it');
      R.tickResidents(state, 1);
      const over = calmKey(session);
      assert.notStrictEqual(over, bitten, 'over');
      R.tickResidents(state, 3);
      assert.strictEqual(calmKey(session), over);
      assert.strictEqual(castKey(session), cast);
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
    },
  );
  check(
    "the pane's picture plays the meal itself: the resident's own mark is hidden while a copy goes to its prey and back, the prey is gone at the bite, and crumbs come; a still picture has none of that",
    () => {
      const {session} = eating();
      const pane = {width: 420, height: 263, time: 50, limit: 100000};
      const moving = poolPicture(session, pane);
      const count = (svg, name) => svg.split(`class="${name}"`).length - 1;
      assert.deepStrictEqual(
        ['h', 'e', 'j', 'k', 'p', 'c'].map(name => count(moving, name)),
        [2, 1, 1, 2, 2, 2 * Meal.CRUMBS],
      );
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
      assert.deepStrictEqual(starts(moving, 'j'), [off[0]]);
      assert.deepStrictEqual(starts(moving, 'e'), [off[1]]);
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
          share(lead + Meal.MEAL.hold + Meal.TURN_HOME_S) +
            ',100%{scale:calc(var(--s)*-1) 1}',
        ),
      );
      check(
        'painted again just after a bite, as the pane is, it goes on with the rest of that meal: every part began before the paint. Once the last of it is over the picture tells of the next',
        () => {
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
          const over = poolPicture(session, {
            ...pane,
            ahead: Meal.LAST_SEEN_AFTER_BITE_S,
          });
          assert.strictEqual(
            starts(over, 'p')[1],
            R.mealSeconds(state.res.list[0]) - Meal.LAST_SEEN_AFTER_BITE_S,
          );
          assert.strictEqual(starts(over, 'c').length, 2 * Meal.CRUMBS);
        },
      );
      const still = poolPicture(session, {...pane, isStill: true});
      assert.deepStrictEqual(
        ['h', 'e', 'j', 'k', 'p', 'c'].map(name => count(still, name)),
        [0, 0, 0, 0, 0, 0],
      );
      const at = ahead => poolPicture(session, {...pane, isStill: true, ahead});
      assert.strictEqual(at(0), at(7 - Meal.MEAL.lead - 0.1), 'not yet off');
      assert.notStrictEqual(at(7 - 0.5), at(0), 'on its way');
      assert.notStrictEqual(at(7.2), at(7 - 0.5), 'at the bite');
      assert.ok(at(7.2).length > at(0).length, 'crumbs');
      const stamps = (svg, id) =>
        svg.split(new RegExp(`href="#${id}[-"]`)).length - 1;
      const all = stamps(at(0), 'barnacle');
      assert.ok(all > 1);
      assert.strictEqual(stamps(at(7 - 0.1), 'barnacle'), all);
      assert.strictEqual(stamps(at(7.2), 'barnacle'), all - 1);
      assert.strictEqual(
        stamps(at(7 + Meal.LAST_SEEN_AFTER_BITE_S), 'barnacle'),
        all,
      );
      assert.strictEqual(stamps(at(7.2), 'r-bulwark'), 1);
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
      check(
        'fed by hand it bites where it is: longer and shorter, with crumbs at its mouth, and nothing of the pool gone',
        () => {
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
        },
      );
      check(
        "the stage's own picture shows nothing of a meal: its shader plays the meals its dots tell, so in the middle of one it is, its dots apart, the picture of the pool with no meal on",
        () => {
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
              limit: SAFE_SVG_SOURCE_LENGTH,
              time: 50,
              at: 0,
              zone: 0,
              ahead,
            });
          assert.notStrictEqual(
            staged(7.2),
            staged(0),
            'its dots tell the meal',
          );
          assert.strictEqual(dotless(staged(7.2)), dotless(staged(0)));
          assert.ok(dotless(staged(0)).length < staged(0).length);
        },
      );
    },
  );
  check(
    "a meal is the same meal in every picture: three residents of one food biting close on one another each go for a creature of their own, the one the stage's dots name is the one the painted picture has gone, and a picture painted in the middle of it all names the same ones",
    () => {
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
      const told = ahead => {
        const svg = poolPicture(session, {
          ...size,
          isStaging: true,
          limit: SAFE_SVG_SOURCE_LENGTH,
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
        xs.length === ys.length &&
        xs.every((x, i) => Math.abs(x - ys[i]) < 0.05);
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
        near(gone(7 + Meal.LAST_SEEN_AFTER_BITE_S), sorted(firsts.slice(1))),
        'grown again',
      );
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
      assert.ok(near([amid[0].prey[1]], [before[0].prey[1]]));
      assert.ok(near(gone(0.7), [firsts[1]]), 'the second bitten');
      R.tickResidents(state, 20);
      const later = told(0);
      assert.ok(near(later[0].prey, [before[0].prey[1], before[0].prey[0]]));
      assert.ok(near(later[2].prey, [before[2].prey[1], before[2].prey[0]]));
    },
  );
});

console.log('session tests passed');
