process.env.TZ = 'UTC';

import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import ts from 'typescript';

import {
  decodeSave,
  encodeSave,
  restoreState,
  secondsAway,
  standAt,
} from '../../src/application/save.js';
import {
  backupsOf,
  isHourlyDue,
  withBackup,
} from '../../src/application/backups.js';
import {spendings, bestSpending} from '../../src/application/advice.js';
import {Session} from '../../src/application/session.js';
import * as clock from '../../src/domain/clock.js';
import * as R from '../../src/domain/residents.js';
import * as sim from '../../src/domain/sim.js';
import {buildScene} from '../../src/presenter/art.js';
import {presentHud} from '../../src/presenter/hud.js';
import {mealsNow} from '../../src/presenter/meal.js';
import {presentNest} from '../../src/presenter/nest.js';
import {presentNextStep} from '../../src/presenter/next_step.js';
import {
  SHOWN,
  paintPool,
  tideLevelOf,
} from '../../src/presenter/pool_painter.js';
import {TEXT} from '../../src/presenter/text.js';
import {makeTranslator} from '../../src/presenter/translator.js';
import {poolPicture, uncovered} from '../../src/adapter/claude/pool_picture.js';
import * as STAGE from '../../src/adapter/claude/stage.js';
import {
  BACKDROP_PICTURE as BACKDROP,
  PANE_PICTURE as PANE,
  STAGE_AHEAD_MS,
  STAGE_COVER as STAGE_COVERED,
  STAGE_COVER_S,
  STAGE_PICTURE,
} from '../../src/adapter/claude/picture_options.js';
import {shaderFileOf, shaderOf} from '../stage_shaders.js';

const ROOT = new URL('../../', import.meta.url);
const ZONE = 480;
const SEED = 20270101;
const STAGE_COVER_MS = STAGE_COVER_S * 1000;
const CANVAS = {width: 960, height: 600};

function seeded(seed) {
  let value = seed % 2147483647 || 1;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

Math.random = seeded(SEED);

function canonical(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'function') {
    return '[function]';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value instanceof Map) {
    return {map: [...value.entries()].map(entry => canonical(entry))};
  }
  if (value instanceof Set) {
    return {set: [...value].map(canonical)};
  }
  if (ArrayBuffer.isView(value)) {
    return Array.from(value);
  }
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) {
      sorted[key] = canonical(value[key]);
    }
  }
  return sorted;
}

const textOf = value =>
  typeof value === 'string' ? value : JSON.stringify(canonical(value));

const sha = text => createHash('sha256').update(text).digest('hex');

const pictureMs = ms => {
  const span = STAGE.TM_SPAN * 1000;
  return (((ms % span) + span) % span) / 1000;
};

const momentMs = (hour, days) =>
  Date.UTC(2027, 0, 1 + days) + (hour * 60 - ZONE) * 60000;

const MOMENTS = [
  {name: 'night-low-water', ms: momentMs(3 + 5 / 60, 5)},
  {name: 'dawn', ms: momentMs(5.6, 3)},
  {name: 'morning-rain', ms: momentMs(10.5, 11)},
  {name: 'noon-ebb', ms: momentMs(12.5, 6)},
  {name: 'afternoon-rainbow', ms: momentMs(15.8, 2)},
  {name: 'dusk-high-water', ms: momentMs(18.75, 1)},
  {name: 'night-flood', ms: momentMs(21.1, 14)},
];

function fullest(hab) {
  const state = sim.newState(0);
  state.hab = hab;
  state.level = 30;
  if (hab !== 'tide') {
    state.habs = {...(state.habs || {}), [hab]: true};
  }
  for (const species of sim.speciesOf(state)) {
    state.counts[species.id] = SHOWN[species.id];
  }
  return state;
}

function midPool() {
  const state = sim.newState(0);
  state.level = 12;
  sim.speciesOf(state).forEach((species, i) => {
    state.counts[species.id] = [14, 9, 7, 6, 5, 4, 4, 3, 2, 2][i] ?? 1;
  });
  const grown = R.FORMS.filter(form => form.stage > 0 && form.stage < 4);
  const swimmer = grown.find(form => form.swim);
  for (const id of R.FOOD.fish) {
    if (id in state.counts) {
      state.counts[id] = 0;
    }
  }
  const ready = {uid: 'r1', form: swimmer.id, growth: 0, diet: 'shell'};
  ready.growth = R.growthNeeded(ready);
  const egg = {uid: 'r3', form: R.FORMS.find(f => f.stage === 0).id};
  egg.growth = 0.7 * R.growthNeeded(egg);
  const asleep = {uid: 'r2', form: swimmer.id, growth: 0, diet: 'fish'};
  state.res = R.restoreResidents({
    v: R.RES_VERSION,
    top: 3,
    list: [ready, asleep, egg],
  });
  return state;
}

function formOf(stage, isSwimmer) {
  const forms = R.FORMS.filter(form => form.stage === stage);
  return (forms.find(form => !!form.swim === isSwimmer) || forms[0]).id;
}

function residentsPool(hab, plan) {
  const state = hab === 'tide' ? sim.newState(0) : fullest(hab);
  if (hab === 'tide') {
    state.level = 20;
    for (const species of sim.speciesOf(state)) {
      state.counts[species.id] = 6;
    }
  }
  const plenty = {shell: 40, fish: 35};
  for (const [diet, ids] of Object.entries(R.FOOD)) {
    for (const id of ids) {
      if (sim.speciesOf(state).some(species => species.id === id)) {
        state.counts[id] = Math.max(state.counts[id], plenty[diet]);
      }
    }
  }
  const list = plan.map((one, i) => {
    const resident = {
      uid: 'r' + (i + 1),
      form: formOf(one.stage, one.isSwimmer),
      name: i,
      born: 0,
      diet: one.diet,
      portion: one.portion,
      mealIn: one.mealIn,
      growth: 0,
    };
    if (one.ate) {
      resident.ate = one.ate;
    }
    return resident;
  });
  state.res = R.restoreResidents({v: R.RES_VERSION, list, top: 5, laid: 4});
  return state;
}

const POOLS = {
  new: () => sim.newState(0),
  mid: midPool,
  fullestTide: () => fullest('tide'),
  fullestReef: () => fullest('reef'),
  residentsYoung: () =>
    residentsPool('tide', [
      {stage: 1, isSwimmer: true, diet: 'shell', portion: 'full', mealIn: 0.4},
      {stage: 2, isSwimmer: false, diet: 'fish', portion: 'lean', mealIn: 1.1},
      {stage: 0, isSwimmer: false, diet: 'shell', portion: 'full', mealIn: 0},
    ]),
  residentsGrown: () =>
    residentsPool('tide', [
      {stage: 3, isSwimmer: true, diet: 'fish', portion: 'full', mealIn: 0.2},
      {stage: 4, isSwimmer: false, diet: 'shell', portion: 'lean', mealIn: 0.9},
      {stage: 5, isSwimmer: true, diet: 'fish', portion: 'full', mealIn: 1.6},
    ]),
  residentsReef: () =>
    residentsPool('reef', [
      {stage: 5, isSwimmer: false, diet: 'shell', portion: 'full', mealIn: 0.3},
      {stage: 3, isSwimmer: false, diet: 'shell', portion: 'full', mealIn: 1.3},
      {stage: 2, isSwimmer: true, diet: 'fish', portion: 'lean', mealIn: 0.7},
    ]),
};

function sessionAt(poolName, ms) {
  const session = new Session(POOLS[poolName](), seeded(SEED));
  session.keepTime(ms, ZONE);
  session.state.last = ms;
  session.advance(1, {encounters: false});
  session.keepTime(ms + 1000, ZONE);
  return session;
}

function recordingCanvas(log, name, width, height) {
  const defaults = () => ({
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    filter: 'none',
    shadowBlur: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
  });
  let props = defaults();
  const stack = [];
  let gradients = 0;
  const encode = value =>
    value && typeof value === 'object' && value.recordedAs
      ? value.recordedAs
      : value;
  const gradient = kind => {
    const id = name + ':' + kind + gradients++;
    return {
      recordedAs: id,
      addColorStop: (at, color) => log.push([id, 'stop', at, color]),
    };
  };
  const methods = {
    save: () => {
      stack.push({...props});
      log.push([name, 'save']);
    },
    restore: () => {
      props = stack.pop() || defaults();
      log.push([name, 'restore']);
    },
    createLinearGradient: (...args) => {
      const made = gradient('linear');
      log.push([name, 'createLinearGradient', made.recordedAs, ...args]);
      return made;
    },
    createRadialGradient: (...args) => {
      const made = gradient('radial');
      log.push([name, 'createRadialGradient', made.recordedAs, ...args]);
      return made;
    },
    measureText: text => {
      log.push([name, 'measureText', text, props.font]);
      const size = Number(/([0-9.]+)px/.exec(props.font)?.[1] || 10);
      return {width: String(text).length * size * 0.55};
    },
  };
  const canvas = {recordedAs: name, width, height};
  return new Proxy(
    {},
    {
      get(target, key) {
        if (key === 'canvas') {
          return canvas;
        }
        if (key in methods) {
          return methods[key];
        }
        if (key in props) {
          return props[key];
        }
        if (typeof key === 'symbol') {
          return undefined;
        }
        return (...args) => {
          log.push([name, key, ...args.map(encode)]);
          return undefined;
        };
      },
      set(target, key, value) {
        props[key] = value;
        log.push([name, '=', key, encode(value)]);
        return true;
      },
    },
  );
}

function canvasPicture(session, time) {
  const log = [];
  const state = session.state;
  const {width, height} = CANVAS;
  let layers = 0;
  const layer = (w, h) => {
    const id = 'layer' + layers++;
    const context = recordingCanvas(log, id, w, h);
    return [{recordedAs: id, width: w, height: h}, context];
  };
  const scene = buildScene(width, height, 1, state.level, state.hab, layer);
  scene.level = state.level;
  scene.hab = state.hab;
  const view = {
    W: width,
    H: height,
    scene,
    st: state,
    session,
    inHand: null,
    tideLevel: tideLevelOf(state),
    things: [],
    tap: {x: 0, y: 0, t: -9},
    seen: {...state.counts},
    born: {},
    hearts: [],
    sparks: [],
    ripples: [],
    floats: [],
    moved: {},
    washSeconds: -1,
    reveal: null,
    nextHeart: 0,
    shedShells: [],
  };
  const main = recordingCanvas(log, 'main', width, height);
  paintPool(main, view, time, sim.rates(state));
  return log;
}

function dotsOf(svg) {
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
}

function stagePicture(session, now, isCovered) {
  const ahead = isCovered ? STAGE_COVER_MS : STAGE_AHEAD_MS;
  const staged = {cover: STAGE.COVERS[0]};
  const source = poolPicture(session, {
    ...STAGE_PICTURE,
    time: pictureMs(now + ahead),
    at: now + ahead,
    ahead: (now + ahead - session.state.wall) / 1000,
    zone: ZONE,
    staged,
    covered: isCovered ? STAGE_COVERED : undefined,
  });
  return {source, cover: staged.cover};
}

function pictureItems(add) {
  add(
    'picture/moments',
    MOMENTS.map(moment => ({
      ...moment,
      tidePhase: clock.tidePhase(moment.ms),
      secondsIntoDay: clock.secondsIntoDay(moment.ms, ZONE),
    })),
  );
  for (const poolName of Object.keys(POOLS)) {
    for (const moment of MOMENTS) {
      const key = `picture/${poolName}/${moment.name}`;
      const now = moment.ms + 1000;
      const pane = poolPicture(sessionAt(poolName, moment.ms), {
        ...PANE,
        time: now / 1000,
        ahead: 0.5,
      });
      add(`${key}/pane`, pane);
      const backdrop = poolPicture(sessionAt(poolName, moment.ms), {
        ...BACKDROP,
        time: pictureMs(now),
        ahead: 0.9,
      });
      add(`${key}/backdrop`, backdrop);
      add(
        `${key}/canvas`,
        canvasPicture(sessionAt(poolName, moment.ms), pictureMs(now)),
      );
      const bare = stagePicture(sessionAt(poolName, moment.ms), now, false);
      add(`${key}/stage-bare`, bare);
      const covered = stagePicture(sessionAt(poolName, moment.ms), now, true);
      add(`${key}/stage-covered`, covered);
      add(`${key}/stage-uncovered`, {
        hasCover: uncovered(covered.source) !== covered.source,
        uncovered: uncovered(covered.source),
      });
      add(`${key}/stage-dots`, STAGE.readStage(dotsOf(bare.source)));
      const meals = sessionAt(poolName, moment.ms);
      add(
        `${key}/meals`,
        [0, 0.9, 2, 3].map(ahead => mealsNow(meals.state, ahead)),
      );
    }
  }
}

function presenterItems(add) {
  for (const language of Object.keys(TEXT)) {
    const t = makeTranslator(() => language);
    for (const poolName of Object.keys(POOLS)) {
      const session = sessionAt(poolName, MOMENTS[2].ms);
      add(`present/${language}/${poolName}`, {
        hud: presentHud(session, t, 1),
        hudTen: presentHud(session, t, 10),
        nest: presentNest(session, t),
        next: presentNextStep(session, t, MOMENTS[2].ms + 1000),
      });
    }
  }
}

function playDay(add) {
  const start = momentMs(8, 2);
  const state = sim.newState(start);
  const session = new Session(state, seeded(SEED + 1));
  session.keepTime(start, ZONE);
  state.last = start;
  const hash = createHash('sha256');
  const tally = {};
  const note = (what, value) => {
    hash.update(what + ' ' + textOf(value) + '\n');
  };
  const DAY_S = 86400;
  const AWAY_FROM = 6 * 3600;
  const AWAY_S = 5 * 3600;
  let second = 0;
  while (second < DAY_S) {
    const now = start + second * 1000;
    if (second === AWAY_FROM) {
      note('away', session.welcomeBack(AWAY_S));
      second += AWAY_S;
      session.keepTime(start + second * 1000, ZONE);
      continue;
    }
    session.keepTime(now, ZONE);
    const events = session.advance(1);
    for (const event of events) {
      tally[event.type] = (tally[event.type] || 0) + 1;
    }
    if (events.length) {
      note('events@' + second, events);
    }
    if (second < 3600 && second % 7 === 0) {
      note('tap@' + second, session.tap());
    }
    if (second % 5 === 0 && session.drifts.length) {
      note('drift@' + second, session.collectDrift(session.drifts[0]));
    }
    if (session.canGreet()) {
      note('greet@' + second, session.greet());
    }
    if (second % 120 === 0) {
      note('stir@' + second, session.stir(3));
    }
    if (second % 60 === 0 && session.canFollow()) {
      note('follow@' + second, session.follow());
    }
    if (second % 30 === 0) {
      for (const resident of session.residents()) {
        if (R.isReady(resident)) {
          note(
            'molt@' + second,
            session.moltResident(resident.uid, resident.form),
          );
        } else {
          note('pet@' + second, session.petResident(resident.uid));
          note('feed@' + second, session.feedResident(resident.uid));
        }
      }
    }
    if (second % 600 === 0 && sim.isShellFull(state)) {
      note('spring@' + second, session.springTide());
    }
    if (second % 900 === 0) {
      note('advice@' + second, {
        best: bestSpending(state, sim.rates(state)),
        all: spendings(state, sim.rates(state)),
      });
    }
    second++;
  }
  note('daily', session.claimDaily(new Date(start + DAY_S * 1000)));
  add('session/day/log', hash.digest('hex'));
  add('session/day/tally', tally);
  add('session/day/state', {
    state: session.state,
    passers: session.passers(),
    drifts: session.drifts,
    visitor: session.visitor,
    residents: session.residents(),
    rates: sim.rates(session.state),
    isNight: session.isNight(),
  });
  return session;
}

function fromRulesBefore(fields) {
  const save = {...sim.newState(0), rules: 3, ...fields};
  delete save.asBefore;
  return save;
}

function fromFirstRules(fields) {
  const save = {...sim.newState(0), ...fields};
  for (const later of ['rules', 'care', 'carry', 'gifts', 'peak', 'asBefore']) {
    delete save[later];
  }
  return save;
}

function saveItems(add, played) {
  const now = momentMs(9, 20);
  const written = encodeSave({
    st: played.state,
    lang: 'zh',
    passing: played.passers(),
  });
  add('save/written', written);
  const read = decodeSave('save: [' + written + ']');
  add('save/decoded', read);
  const restored = restoreState(read.st, now);
  add('save/restored', restored);
  add('save/secondsAway', secondsAway(restored, now));
  const back = new Session(sim.newState(0), seeded(SEED + 2));
  back.share(restored, read.passing);
  add('save/welcomeBack', {
    away: back.welcomeBack(secondsAway(restored, now)),
    state: back.state,
    passers: back.passers(),
  });
  const stood = restoreState(read.st, now);
  standAt(stood, now);
  add('save/standAt', stood);
  const old = {
    rulesBefore: fromRulesBefore({
      n: 5e6,
      pearls: 700,
      habs: {reef: true},
      counts: {...sim.newState(0).counts, algae: 40, barnacle: 12},
    }),
    rulesBeforeAsBefore: {...fromRulesBefore({n: 1e4}), asBefore: false},
    firstRules: fromFirstRules({
      n: 2e5,
      life: 4e8,
      pearls: 300,
      spent: 120,
      up: {tap: 2, drift: 1},
      ach: {tides_10: true, tides_50: true},
    }),
    tideT: {...fromFirstRules({n: 10}), tideT: 1234, last: now - 3600e3},
    oldResidents: {
      ...sim.newState(0),
      res: {
        v: 1,
        list: [
          {uid: 'r0', form: 'scutlet', growth: 50, gauge: {full: 3, lean: 1}},
          {uid: 'r1', form: 'rivetroe', growth: 10},
          {uid: 7, form: 'nobody-knows', growth: 1},
        ],
      },
    },
    noResidents: (() => {
      const save = sim.newState(0);
      delete save.res;
      return save;
    })(),
    shellsFromVisits: {
      ...fromFirstRules({n: 1}),
      shells: 0,
      visits: {turtle: 3, jelly: 2},
    },
    notASave: {n: 'many'},
  };
  for (const [name, stored] of Object.entries(old)) {
    const encoded = encodeSave({st: stored});
    add(`save/old/${name}`, {
      encoded,
      decoded: decodeSave(encoded),
      restored: restoreState(stored, now),
    });
  }
  add('save/decode-junk', [
    decodeSave(''),
    decodeSave('!!!'),
    decodeSave('e30='),
  ]);
  let backups = backupsOf({});
  const hourly = [];
  for (let hour = 0; hour < 30; hour++) {
    const at = now + hour * 3600e3;
    if (isHourlyDue(backups, at)) {
      backups = withBackup(backups, {kind: 'hour', at, save: {st: {n: hour}}});
    }
    hourly.push(isHourlyDue(backups, at));
  }
  add('save/backups', {backups, hourly});
}

function pacingItem(add) {
  const env = {START: '2026-01-05', ZONE: '480', TZ: 'UTC'};
  for (const key of [
    'PATH',
    'Path',
    'SystemRoot',
    'SYSTEMROOT',
    'TEMP',
    'TMP',
  ]) {
    if (process.env[key] !== undefined) {
      env[key] = process.env[key];
    }
  }
  const run = spawnSync(
    process.execPath,
    ['tools/pacing.js', '3', '1', 'mod', '1'],
    {cwd: fileURLToPath(ROOT), env, encoding: 'utf8', maxBuffer: 1 << 26},
  );
  add('pacing/3-1-mod-1', {
    status: run.status,
    stdout: run.stdout.replace(/\r\n/g, '\n'),
    stderr: run.stderr.replace(/\r\n/g, '\n'),
  });
}

function textItems(add) {
  for (const [language, table] of Object.entries(TEXT)) {
    add(`text/${language}`, table);
  }
}

export function shaderTokens(source) {
  const file = ts.createSourceFile(
    'shader.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const declared = new Set();
  const visit = node => {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isBindingElement(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isInterfaceDeclaration(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    ) {
      declared.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  const renamed = new Map();
  const tokens = [];
  const isKeyPosition = node => {
    const parent = node.parent;
    return (
      (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
      (ts.isPropertyAssignment(parent) && parent.name === node) ||
      ts.isShorthandPropertyAssignment(parent) ||
      (ts.isPropertySignature(parent) && parent.name === node) ||
      (ts.isImportSpecifier(parent) && parent.propertyName === node) ||
      (ts.isBindingElement(parent) && parent.propertyName === node)
    );
  };
  const walk = node => {
    if (
      node.kind >= ts.SyntaxKind.FirstJSDocNode &&
      node.kind <= ts.SyntaxKind.LastJSDocNode
    ) {
      return;
    }
    if (
      node.kind >= ts.SyntaxKind.FirstToken &&
      node.kind <= ts.SyntaxKind.LastToken
    ) {
      if (
        ts.isIdentifier(node) &&
        declared.has(node.text) &&
        !isKeyPosition(node)
      ) {
        if (!renamed.has(node.text)) {
          renamed.set(node.text, '$' + renamed.size);
        }
        tokens.push(renamed.get(node.text));
      } else {
        tokens.push(node.getText(file));
      }
      return;
    }
    const children = node.getChildren(file);
    if (children.length === 0) {
      tokens.push(node.getText(file));
      return;
    }
    for (const child of children) {
      walk(child);
    }
  };
  walk(file);
  const closers = new Set([')', ']', '}', '>']);
  return tokens
    .filter((token, i) => token !== ',' || !closers.has(tokens[i + 1]))
    .join(' ');
}

function shaderItems(add) {
  const folder = new URL('src/adapter/claude/', ROOT);
  const source = readFileSync(new URL('stage_shader.ts', folder), 'utf8');
  for (const cover of STAGE.COVERS) {
    const file = shaderFileOf(cover);
    const onDisk = readFileSync(new URL(file, folder), 'utf8');
    add(`shader/${file}`, shaderTokens(onDisk));
    add(`shader/generated/${cover}`, shaderTokens(shaderOf(source, cover)));
  }
}

function stageItems(add) {
  const constants = {};
  for (const [name, value] of Object.entries(STAGE)) {
    if (typeof value !== 'function') {
      constants[name] = value;
    }
  }
  add('stage/constants', constants);
  const swing = (range, angle, period) => ({range, angle, period});
  const puts = [
    {x: 120, y: 300, scale: 0.8, dir: 1},
    {x: 220, y: 310, scale: -1.1, dir: 1, said: {x: swing(30, 1.2, 9)}},
    {
      x: 320,
      y: 320,
      scale: 1,
      dir: -1,
      said: {x: swing(12, 0.3, 5), turns: true},
    },
    {x: 420, y: 280, scale: 0.6, dir: 1, said: {lean: swing(0.2, 2.1, 4)}},
    {
      x: 520,
      y: 290,
      scale: 0.9,
      dir: -1,
      said: {x: swing(40, 0, 7), hop: {height: 6, angle: 0.5, rate: 3}},
    },
    {x: 620, y: 150, scale: 1.2, dir: 1, said: {wave: {angles: [0.4, 2.2]}}},
    {
      x: 700,
      y: 260,
      scale: 1,
      dir: 1,
      said: {y: swing(5, 1, 6), stretch: true},
    },
  ];
  add(
    'stage/creatures',
    puts.map((put, kind) => {
      const creature = STAGE.creatureOf(put, kind, kind * 0.5);
      const dots = STAGE.creatureDots(creature);
      return {
        creature,
        dots,
        read: STAGE.readCreature(dots),
        motion: [0, 1.7, 33.3, 4000].flatMap(t =>
          [0, 0.5, 1].map(level => STAGE.motionAt(creature, t, level)),
        ),
      };
    }),
  );
  add(
    'stage/waves',
    [0, 100, 400, 799].flatMap(x =>
      [0, 2.5, 60].map(t => STAGE.waveAt(x, 0.3, 1.9, t)),
    ),
  );
}

export function collect(dumpTo) {
  const items = new Map();
  const add = (name, value) => {
    if (items.has(name)) {
      throw new Error('two items named ' + name);
    }
    const text = textOf(value);
    items.set(name, sha(text));
    if (dumpTo) {
      mkdirSync(dumpTo, {recursive: true});
      writeFileSync(join(dumpTo, name.replace(/[/\\]/g, '__') + '.txt'), text);
    }
  };
  textItems(add);
  shaderItems(add);
  stageItems(add);
  pictureItems(add);
  presenterItems(add);
  const played = playDay(add);
  saveItems(add, played);
  pacingItem(add);
  return items;
}

function overallOf(items) {
  return sha(
    [...items].map(([name, digest]) => `${digest}  ${name}\n`).join(''),
  );
}

function main(argv) {
  const dump = argv.indexOf('--dump');
  const items = collect(dump >= 0 ? argv[dump + 1] : null);
  const overall = overallOf(items);
  const record = {overall, items: Object.fromEntries(items)};
  const at = argv.indexOf('--write');
  const against = argv.indexOf('--compare');
  if (at >= 0) {
    writeFileSync(argv[at + 1], JSON.stringify(record, null, 2) + '\n');
  }
  if (against >= 0) {
    const before = JSON.parse(readFileSync(argv[against + 1], 'utf8'));
    const names = new Set([...Object.keys(before.items), ...items.keys()]);
    const differ = [...names].filter(
      name => before.items[name] !== items.get(name),
    );
    for (const name of differ) {
      const was = before.items[name] ?? 'missing';
      const is = items.get(name) ?? 'missing';
      console.log(`DIFFERS ${name}\n  before ${was}\n  now    ${is}`);
    }
    console.log(
      `${differ.length} of ${names.size} items differ; overall ${before.overall} -> ${overall}`,
    );
    process.exitCode = differ.length ? 1 : 0;
    return;
  }
  for (const [name, digest] of items) {
    console.log(`${digest}  ${name}`);
  }
  console.log(`${overall}  overall (${items.size} items)`);
}

if (
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) ===
    realpathSync(resolve(process.argv[1]))
) {
  main(process.argv.slice(2));
}
