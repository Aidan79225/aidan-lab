import {expect, mock, test} from 'claude-code/testing';

import * as R from '../src/domain/residents.js';
import * as sim from '../src/domain/sim.js';

const PANE = {
  plugin: 'little-tide-pool',
  component: 'Pane',
  requestId: 'tide-pool',
  props: {
    title: 'Little Tide Pool',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: {offset: 0, bodyRows: 40},
    view: {},
  },
} as const;

test('the game plays in the pane: a tap pays, algae can be bought, the shores tended', async ($, on) => {
  // the store, kept here so that the test can save as another session would
  let saved: any;
  let version = 0;
  let interrupt: (() => void) | undefined;
  // and the saves kept behind it
  let backups: any[] = [];
  // the store, held by another session for this many writes
  let busyFor = 0;
  // where each line the mod logged went
  const logged: string[] = [];
  on('store.get', (_, e) => {
    if (e.key === 'backups') {
      return {value: backups, version: backups.length};
    }
    return e.isVersioned ? {value: saved, version} : {value: saved};
  });
  on('store.set', (_, e) => {
    if (e.key === 'backups') {
      backups = JSON.parse(JSON.stringify(e.value));
      return {value: {isSet: true, version: backups.length}};
    }
    interrupt?.();
    interrupt = undefined;
    if (busyFor > 0) {
      busyFor--;
      throw new Error('Lock file is already being held');
    }
    const isSet = e.ifVersion === undefined || e.ifVersion === version;
    if (isSet) {
      saved = JSON.parse(JSON.stringify(e.value));
      version++;
    }
    return {value: e.ifVersion === undefined ? undefined : {isSet, version}};
  });
  const clock = mock.clock(on);
  on('command.register', () => ({value: {command: 'tidepool'}}));
  on('ui.open', () => ({value: {isPlaced: true}}));
  on('theme.set', () => ({value: {isDrawn: true, requestId: 'look'}}));
  on('ui.toast', () => ({value: undefined}));
  on('ui.log', (_, e) => {
    logged.push(e.to);
    return {value: undefined};
  });
  on('session.start', (_, e) => ({cwd: e.cwd}));
  // what Claude does: a tool that ran, and a turn that ended
  on('classic.PostToolUse', () => ({}));
  on('turn.complete', (_, e) => ({text: e.answer}));

  await $.session.start({cwd: '/', surface: 'desktop', isInteractive: true});
  const priceAfter = (owned: number) => Math.ceil(10 * 1.15 ** owned);
  let price = priceAfter(0);
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({...PANE, surface});
    const label = async () => (await ui.find({key: 'buy-algae'}))?.text ?? '';

    expect(await label()).toBe('Algae  ' + price);
    // the next step is told on every surface, pictures or none
    expect(await ui.find({type: 'Text', text: /^→ ./})).toBeTruthy();
    for (let i = 0; i < 14; i++) {
      await ui.press({key: 'tap'});
    }
    // what was done is shown over the pool, where there are pictures at all
    expect(!!(await ui.find({key: 'done'}))).toBe(surface === 'desktop');
    // and the pool has its two places, for one picture to take over from another
    for (const place of ['pool-0', 'pool-1']) {
      expect(!!(await ui.find({key: place}))).toBe(surface === 'desktop');
    }
    await ui.press({key: 'buy-algae'});
    // one more is owned now, so the next costs more
    price = priceAfter(saved.st.counts.algae);
    expect(await label()).toBe('Algae  ' + price);
    // every page draws: one that did not would take the whole pane with it
    for (const tab of ['pearls', 'decor', 'deeds', 'save', 'shop']) {
      await ui.press({key: 'tab-' + tab});
      expect((await ui.find({key: 'tab-' + tab}))?.text ?? '').not.toBe('');
    }
    expect(await label()).toBe('Algae  ' + price);
    // another session buys three algae: this one takes its pool up within a
    // tick, and its next purchase is made on top of theirs
    const owned: number = saved.st.counts.algae;
    saved.by = 'another';
    saved.st.counts.algae = owned + 3;
    saved.st.n = 1e9;
    saved.st.last += 1;
    version++;
    await clock.advance(1100);
    await ui.press({key: 'buy-algae'});
    expect(saved.st.counts.algae).toBe(owned + 4);
    expect(saved.by).not.toBe('another');
    price = priceAfter(owned + 4);
    expect(await label()).toBe('Algae  ' + price);
    // and when their save lands between this session's look at the store
    // and its own save, the purchase is made over on their pool, once
    interrupt = () => {
      saved.by = 'another';
      saved.st.counts.algae = owned + 6;
      saved.st.last += 1;
      version++;
    };
    await ui.press({key: 'buy-algae'});
    expect(saved.st.counts.algae).toBe(owned + 7);
    expect(saved.by).not.toBe('another');
    price = priceAfter(owned + 7);
    expect(await label()).toBe('Algae  ' + price);
    // a visitor who came by in their session is here too, to be greeted once
    saved.by = 'another';
    saved.st.last += 1;
    saved.passing = {
      visitor: {
        id: 'turtle',
        a: 0.2,
        span: 24,
        dir: 1,
        x: 0.5,
        y: 0.5,
        caught: false,
        out: 0,
      },
      drifts: [],
      driftIn: 999,
      visitIn: 999,
    };
    version++;
    await clock.advance(1100);
    expect(await ui.find({key: 'greet'})).toBeTruthy();
    await ui.press({key: 'greet'});
    expect(saved.passing.visitor.caught).toBe(true);
    expect(saved.by).not.toBe('another');
    // a save nobody signed is of a version that shared nothing: not followed
    delete saved.by;
    saved.st.counts.algae = 0;
    saved.st.last += 1;
    version++;
    await clock.advance(1100);
    await ui.press({key: 'buy-algae'});
    expect(saved.st.counts.algae).toBe(owned + 8);
    price = priceAfter(owned + 8);
    expect(await label()).toBe('Algae  ' + price);
    await ui.unmount();
  }
  // work Claude does stirs the water: the next bubble is two seconds nearer
  // for each tool call that ran, once the next tick gives them to the pool
  const calm = {visitor: null, drifts: [], driftIn: 30, visitIn: 999};
  saved.by = 'another';
  saved.st.last += 1;
  saved.passing = {...calm, stirsLeft: 10};
  version++;
  // the wait for a bubble runs down with the time that passes, whatever the
  // water: what is left of the calm pool's, taken up as it was left at
  // `since`, by the moment of the save now kept (their own, until this
  // session has saved over it), less what was stirred
  let since: number = saved.st.last;
  const waitLeft = (stirred: number) =>
    calm.driftIn - stirred - Math.max(0, saved.st.wall - since) / 1000;
  const isWait = (stirred: number) =>
    Math.abs(saved.passing.driftIn - waitLeft(stirred)) < 1e-6;
  await clock.advance(1100);
  const written = version;
  const {PostToolUse: toolRan} = $.classic;
  const ran = {tool_name: 'Read', tool_input: {}, tool_response: ''};
  for (let i = 0; i < 4; i++) {
    await toolRan({...ran, tool_use_id: 'read-' + i});
  }
  // hearing of them writes nothing: the pool is as the other session left it
  expect(version).toBe(written);
  expect(isWait(0)).toBe(true);
  await clock.advance(1100);
  expect(saved.by).not.toBe('another');
  expect(isWait(8)).toBe(true);
  // an answer is worth three; a subagent's end, or an interrupted turn, none
  const turn = {answer: 'Done.', durationMs: 5, isAborted: false};
  await $.turn.complete({...turn, turnId: 'a', reason: 'answer'});
  await $.turn.complete({
    ...turn,
    turnId: 'b',
    reason: 'answer',
    agentId: 'helper',
  });
  await $.turn.complete({
    ...turn,
    turnId: 'c',
    reason: 'aborted',
    isAborted: true,
  });
  await clock.advance(1100);
  expect(isWait(14)).toBe(true);
  // hundreds at once count for the three the water still takes, no more
  for (let i = 0; i < 300; i++) {
    await toolRan({...ran, tool_use_id: 'burst-' + i});
  }
  await clock.advance(1100);
  expect(isWait(20)).toBe(true);
  // stirring that another session's save came in ahead of is done on their
  // pool instead, once
  const theirs = () => {
    saved.by = 'another';
    saved.st.last += 1;
    since = saved.st.last;
    saved.passing = {...calm, stirsLeft: 10};
    version++;
  };
  theirs();
  await clock.advance(1100);
  await toolRan({...ran, tool_use_id: 'late'});
  interrupt = theirs;
  await clock.advance(1100);
  await clock.advance(1100);
  expect(saved.by).not.toBe('another');
  expect(isWait(2)).toBe(true);
  // a store another session holds refuses a save: the next tick saves it,
  // and the person is told nothing of it
  await toolRan({...ran, tool_use_id: 'held'});
  busyFor = 1;
  const before = version;
  await clock.advance(1100);
  expect(busyFor).toBe(0);
  expect(version).toBe(before);
  expect(logged.length).toBeGreaterThan(0);
  expect(logged.every(to => to === 'debug')).toBe(true);
  // the small seat has room for the next step too
  const glance = await $.ui.mount({
    ...PANE,
    props: {...PANE.props, placement: 'widget'},
    surface: 'desktop',
  });
  expect(await glance.find({type: 'Text', text: /^→ ./})).toBeTruthy();
  expect(await glance.find({key: 'tap'})).toBeFalsy();
  await glance.unmount();
  // a backup was kept without anybody asking, of a pool that can be read
  expect(backups.length).toBe(1);
  expect(backups[0].why).toBe('hour');
  expect(typeof backups[0].save.st.n).toBe('number');
  // the shores are tended from the pane: once a press on x1, for what the
  // best shore makes in CARE_SECONDS at its best, and every shore is the
  // stronger for it
  const best = 1e6;
  const cost = Math.ceil(sim.CARE_SECONDS * best);
  saved.by = 'another';
  saved.st.last += 1;
  saved.st.counts.algae = 10;
  saved.st.n = 1e12;
  saved.st.peak = {tide: best};
  saved.st.care = 0;
  saved.passing = {visitor: null, drifts: [], driftIn: 999, visitIn: 999};
  version++;
  await clock.advance(1100);
  const shop = await $.ui.mount({...PANE, surface: 'desktop'});
  const tend = await shop.find({key: 'tend'});
  expect(tend?.text).toBe(`Tend the shores (+3%) — ${sim.fmt(cost)}`);
  const had: number = saved.st.n;
  await shop.press({key: 'tend'});
  expect(saved.st.care).toBe(1);
  expect(saved.by).not.toBe('another');
  // what ten algae made in the moment between is all the difference
  expect(Math.abs(saved.st.n - (had - cost))).toBeLessThan(1000);
  expect(
    Math.abs(saved.st.peak.tide / (best * (1 + sim.CARE_STEP)) - 1),
  ).toBeLessThan(1e-9);
  // and the next one costs for the stronger shore
  expect((await shop.find({key: 'tend'}))?.text).toBe(
    `Tend the shores (+3%) — ${sim.fmt(Math.ceil(sim.CARE_SECONDS * best * (1 + sim.CARE_STEP)))}`,
  );
  // one press follows the advice: it buys what the line names, a thing
  // after another, until the nutrients in hand pay for nothing it would,
  // and it spends no pearl and rides no spring tide
  const held = () =>
    Object.values(saved.st.counts as Record<string, number>).reduce(
      (sum, count) => sum + count,
      0,
    ) + saved.st.level;
  saved.by = 'another';
  saved.st.last += 1;
  saved.st.n = 0;
  saved.st.pearls = 7;
  version++;
  await clock.advance(1100);
  // with nothing in hand it is there all the same, and does nothing
  expect((await shop.find({key: 'follow'}))?.text).toBe('Follow the advice');
  // and what a press of it does and does not do is said beside it
  expect(
    await shop.find({type: 'Text', text: /rides no spring tide/}),
  ).toBeTruthy();
  const idle = held();
  await shop.press({key: 'follow'});
  expect(held()).toBe(idle);
  saved.by = 'another';
  saved.st.last += 1;
  saved.st.n = 1e9;
  version++;
  await clock.advance(1100);
  await shop.press({key: 'follow'});
  expect(saved.by).not.toBe('another');
  expect(held()).toBeGreaterThan(idle + 25);
  expect(saved.st.n).toBeLessThan(1e9);
  expect(saved.st.pearls).toBe(7);
  expect(saved.st.spent ?? 0).toBe(0);
  expect(saved.st.springs ?? 0).toBe(0);
  expect(saved.st.hab ?? 'tide').toBe('tide');
  // what it did is said in the pane's own line
  expect(
    await shop.find({
      type: 'Text',
      text: /^(New arrival: .+! )?Followed the advice: creatures \+\d+/,
    }),
  ).toBeTruthy();
  // and in Chinese the button is named in Chinese
  await shop.press({key: 'lang'});
  expect((await shop.find({key: 'follow'}))?.text).toBe('照建議做');
  await shop.press({key: 'lang'});
  await shop.unmount();
  // the small seat has no button for it: a glance is for looking
  const seat = await $.ui.mount({
    ...PANE,
    props: {...PANE.props, placement: 'widget'},
    surface: 'desktop',
  });
  expect(await seat.find({key: 'follow'})).toBeFalsy();
  await seat.unmount();
});

test('residents in the pane: an egg comes, hatches by a press, and two sessions molt it once', async ($, on) => {
  let saved: any;
  let version = 0;
  let interrupt: (() => void) | undefined;
  on('store.get', (_, e) => {
    if (e.key === 'backups') {
      return {value: [], version: 0};
    }
    return e.isVersioned ? {value: saved, version} : {value: saved};
  });
  on('store.set', (_, e) => {
    if (e.key === 'backups') {
      return {value: {isSet: true, version: 1}};
    }
    interrupt?.();
    interrupt = undefined;
    const isSet = e.ifVersion === undefined || e.ifVersion === version;
    if (isSet) {
      saved = JSON.parse(JSON.stringify(e.value));
      version++;
    }
    return {value: e.ifVersion === undefined ? undefined : {isSet, version}};
  });
  const clock = mock.clock(on);
  on('command.register', () => ({value: {command: 'tidepool'}}));
  on('ui.open', () => ({value: {isPlaced: true}}));
  on('theme.set', () => ({value: {isDrawn: true, requestId: 'look'}}));
  on('ui.toast', () => ({value: undefined}));
  on('ui.log', () => ({value: undefined}));
  on('session.start', (_, e) => ({cwd: e.cwd}));
  await $.session.start({cwd: '/', surface: 'desktop', isInteractive: true});
  // another session's save, taken up within a tick: made two seconds ago, so
  // that the time since then passes here, and the pool is looked over. No
  // bubble is due on it, which the next step would point to first
  const theirs = async (change: (st: any) => void) => {
    saved.by = 'another';
    saved.passing = {visitor: null, drifts: [], driftIn: 999, visitIn: 999};
    saved.st.last = Date.now() - 2000;
    change(saved.st);
    version++;
    await clock.advance(1100);
  };
  // whether a pane shows an element, named so a failure says which
  const shows = async (pane: any, key: string) => [
    key,
    !!(await pane.find({key})),
  ];
  let ui = await $.ui.mount({...PANE, surface: 'desktop'});
  // no residents' page before a goby has ever lived here
  expect(await shows(ui, 'tab-nest')).toEqual(['tab-nest', false]);
  await theirs(st => {
    st.best.goby = 1;
  });
  await clock.advance(1100);
  expect(saved.st.res.list.length).toBe(1);
  await ui.press({key: 'tab-nest'});
  expect(await shows(ui, 'nest-pet')).toEqual(['nest-pet', true]);
  expect(await shows(ui, 'nest-molt')).toEqual(['nest-molt', false]);
  expect(await shows(ui, 'nest-face')).toEqual(['nest-face', true]);
  // a pet warms it; two sessions pressing at once count once
  interrupt = () => {
    saved.by = 'another';
    saved.st.res.list[0].petAt = saved.st.res.t;
    saved.st.res.list[0].growth += R.PET_WARMTH;
    saved.st.last += 1;
    version++;
  };
  const warmth: number = saved.st.res.list[0].growth;
  await ui.press({key: 'nest-pet'});
  expect(saved.st.res.list[0].growth).toBeLessThan(warmth + 2 * R.PET_WARMTH);
  expect(saved.by).not.toBe('another');
  // warm enough: the button to hatch it is there, and the small seat says so
  await theirs(st => {
    st.res.list[0].growth = R.HATCH_SECONDS;
  });
  expect(await shows(ui, 'nest-molt')).toEqual(['nest-molt', true]);
  await ui.unmount();
  const glance = await $.ui.mount({
    ...PANE,
    props: {...PANE.props, placement: 'widget'},
    surface: 'desktop',
  });
  expect(
    await glance.find({type: 'Text', text: /^→ Pip is warm enough/}),
  ).toBeTruthy();
  await glance.unmount();
  ui = await $.ui.mount({...PANE, surface: 'desktop'});
  await ui.press({key: 'nest-molt'});
  expect(saved.st.res.list[0].form).toBe('scutlet');
  expect(
    await ui.find({type: 'Text', text: /^→ Raised like this, it will become/}),
  ).toBeTruthy();
  expect(await shows(ui, 'nest-diet')).toEqual(['nest-diet', true]);
  await ui.press({key: 'nest-diet'});
  expect(saved.st.res.list[0].diet).toBe('fish');
  await ui.press({key: 'nest-portion'});
  expect(saved.st.res.list[0].portion).toBe('lean');
  await ui.press({key: 'nest-name'});
  expect(saved.st.res.list[0].name).toBe(1);
  await ui.press({key: 'nest-auto'});
  expect(saved.st.res.auto).toBe(true);
  await ui.press({key: 'nest-auto'});
  expect(saved.st.res.auto).toBe(false);
  // ready to molt: another session molts it first, and this press does nothing more
  await theirs(st => {
    st.res.list[0].growth = R.GROWTH[1];
    st.res.list[0].gauge.fish = 6;
  });
  expect(await shows(ui, 'nest-molt')).toEqual(['nest-molt', true]);
  interrupt = () => {
    saved.by = 'another';
    const one = saved.st.res.list[0];
    one.form = 'finling';
    one.growth = 0;
    one.route.push('finling');
    saved.st.last += 1;
    version++;
  };
  await ui.press({key: 'nest-molt'});
  expect(saved.st.res.list[0].form).toBe('finling');
  expect(saved.st.res.list[0].route).toEqual([
    'rivetroe',
    'scutlet',
    'finling',
  ]);
  // a full-grown one may be returned to the sea, once asked; an egg comes to its place
  await theirs(st => {
    st.res.list[0].form = 'deeplight';
  });
  expect(await shows(ui, 'nest-release-yes')).toEqual([
    'nest-release-yes',
    false,
  ]);
  await ui.press({key: 'nest-release'});
  expect(await shows(ui, 'nest-release-yes')).toEqual([
    'nest-release-yes',
    true,
  ]);
  await ui.press({key: 'nest-release-yes'});
  await theirs(() => {});
  await clock.advance(1100);
  expect(saved.st.res.released).toBe(1);
  // the first to grow full opened the second and third places as well
  expect(saved.st.res.list.map((one: any) => one.uid)).toEqual([
    'r1',
    'r2',
    'r3',
  ]);
  // with more than one, a pick shows another, and what is pressed is for that one
  expect(await shows(ui, 'nest-pick-r2')).toEqual(['nest-pick-r2', true]);
  await ui.press({key: 'nest-pick-r2'});
  await ui.press({key: 'nest-pet'});
  expect(saved.st.res.list[1].petAt).not.toBe(null);
  expect(saved.st.res.list[0].petAt).toBe(null);
  // and the book still remembers the forms it took
  expect(saved.st.res.seen.scutlet).toBe(true);
  await ui.unmount();
  // the terminal has no pictures, and the page works all the same
  const terminal = await $.ui.mount({...PANE, surface: 'terminal'});
  await terminal.press({key: 'tab-nest'});
  expect(await shows(terminal, 'nest-pet')).toEqual(['nest-pet', true]);
  expect(await shows(terminal, 'nest-face')).toEqual(['nest-face', false]);
  await terminal.unmount();
});

/**
 * Starts a session on the desktop, with the store holding `entries`; each
 * backdrop the mod keeps goes into `kept`, where one is given.
 */
async function startWith(
  $: any,
  on: any,
  entries: Record<string, unknown> = {},
  kept?: unknown[],
) {
  if (kept === undefined) {
    mock.store(on, entries);
  } else {
    const held = new Map<string, {value: unknown; version: number}>(
      Object.entries(entries).map(([key, value]) => [key, {value, version: 1}]),
    );
    on('store.get', (_: unknown, e: any) => {
      const {value, version} = held.get(e.key) ?? {
        value: undefined,
        version: 0,
      };
      return e.isVersioned ? {value, version} : {value};
    });
    on('store.set', (_: unknown, e: any) => {
      const version = held.get(e.key)?.version ?? 0;
      const isSet = e.ifVersion === undefined || e.ifVersion === version;
      if (isSet) {
        held.set(e.key, {value: e.value, version: version + 1});
        if (e.key === 'backdrop') {
          kept.push(e.value);
        }
      }
      const now = held.get(e.key)?.version ?? 0;
      return {
        value: e.ifVersion === undefined ? undefined : {isSet, version: now},
      };
    });
  }
  const clock = mock.clock(on);
  on('command.register', () => ({value: {command: 'tidepool'}}));
  on('ui.open', () => ({value: {isPlaced: true}}));
  on('theme.set', () => ({value: {isDrawn: true, requestId: 'look'}}));
  on('ui.toast', () => ({value: undefined}));
  on('ui.log', () => ({value: undefined}));
  on('session.start', (_: unknown, e: any) => ({cwd: e.cwd}));
  await $.session.start({cwd: '/', surface: 'desktop', isInteractive: true});
  return clock;
}

/** Mounts the backdrop on `surface`. */
function backdropOn($: any, surface: 'desktop' | 'mobile') {
  return $.ui.mount({
    plugin: 'little-tide-pool',
    surface,
    component: 'Backdrop',
    props: {
      scene: 'tide-pool',
      plugin: 'little-tide-pool',
      glass: {blur: 8, opacity: 0.74},
    },
  });
}

test('on a phone the backdrop is a still picture, painted afresh as the pool moves on', async ($, on) => {
  const clock = await startWith($, on);
  const ui = await backdropOn($, 'mobile');
  const source = async () =>
    String((await ui.find({type: 'Svg'}))?.props.source ?? '');
  expect(await ui.find({type: 'Shader'})).toBeUndefined();
  const first = await source();
  expect(first.startsWith('<svg')).toBe(true);
  // nothing in it moves by itself: the app would draw it afresh every frame
  expect(first.includes('<style>')).toBe(false);
  expect(first.includes('animation')).toBe(false);
  // a moment on, the next picture shows the pool as it is then
  await new Promise(resolve => setTimeout(resolve, 120));
  await clock.advance(100);
  const next = await source();
  expect(next.startsWith('<svg')).toBe(true);
  expect(next).not.toBe(first);
});

test('on the desktop the backdrop is the stage, and /tidepool backdrop switches it', async ($, on) => {
  // what is kept of the choice, for the sessions to come
  const kept: unknown[] = [];
  const clock = await startWith($, on, {}, kept);
  const ui = await backdropOn($, 'desktop');
  const svg = async () =>
    String((await ui.find({type: 'Svg'}))?.props.source ?? '');
  // the stage starts on its own picture, den and all, under a cover that
  // the game takes off: the app shows the picture under a shader alone until the
  // shader first draws. The shader is told whether the pool is in bloom
  // from the first, and nothing else
  const started = await ui.find({type: 'Shader'});
  // a pool this small plays the file that declares least
  expect(started?.props.module).toBe(
    'src/adapter/claude/stage_shader_cover_0_5.ts',
  );
  expect(started?.props.values).toEqual({bloom: 0});
  const began = Date.now();
  const first = await svg();
  expect(first.startsWith('<svg')).toBe(true);
  expect(first.includes('fill="#25c871"')).toBe(true);
  expect(first.includes('<g id="pool-cover">')).toBe(true);
  // nothing in it moves by itself, the cover no more than the rest
  expect(/<style|@keyframes|<set|<animate|class=/.test(first)).toBe(false);
  expect(first.length).toBeLessThanOrEqual(131072);
  // it is the same picture from then on, its cover taken off after its
  // time: a new one would start the shader over (how long it holds, and
  // when the cover comes off, is game.ts's: stage.test.ts)
  await new Promise(resolve => setTimeout(resolve, 120));
  await clock.advance(100);
  const next = await svg();
  // the hook reads the wall's clock: on a machine so busy that the stage
  // went unasked for close to half a second it is taken to have been away
  // and rightly starts anew, which this does not hold against it
  if (Date.now() - began < 400) {
    expect(next).toBe(first);
  }
  expect((await ui.find({type: 'Shader'}))?.props.values).toEqual({
    bloom: 0,
  });
  // classic: ten still pictures a second, with no shader
  const classic = await $.command.run({
    command: 'tidepool',
    args: 'backdrop classic',
  });
  expect(String(classic.text)).toContain('ten still pictures a second');
  expect(await ui.find({type: 'Shader'})).toBeUndefined();
  const plain = await svg();
  expect(plain.startsWith('<svg')).toBe(true);
  expect(plain.includes('#25c871')).toBe(false);
  expect(kept).toEqual(['classic']);
  // a word it does not know changes nothing
  const which = await $.command.run({
    command: 'tidepool',
    args: 'backdrop fancy',
  });
  expect(String(which.text)).toContain('Which desktop backdrop?');
  expect(await ui.find({type: 'Shader'})).toBeUndefined();
  // with no word, the other one: the stage again
  const smooth = await $.command.run({command: 'tidepool', args: 'backdrop'});
  expect(String(smooth.text)).toContain('Desktop backdrop: smooth');
  // it starts afresh, under a cover again
  const again = await ui.find({type: 'Shader'});
  expect(String(again?.props.module)).toContain('stage_shader');
  expect(again?.props.values).toEqual({bloom: 0});
  expect((await svg()).includes('<g id="pool-cover">')).toBe(true);
  expect(kept).toEqual(['classic', 'smooth']);
});

test('the stage tells its shader of a bloom', async ($, on) => {
  // a pool in bloom, every mouth fed
  const st = sim.newState(Date.now());
  Object.assign(st.counts, {algae: 10, barnacle: 2});
  st.bloom = 1;
  st.last = Date.now();
  await startWith($, on, {
    save: {st, lang: 'en', by: 'closed', passing: null},
  });
  const ui = await backdropOn($, 'desktop');
  // the stage's own picture shows no bloom (the cover it starts under
  // does): its shader is told
  expect((await ui.find({type: 'Shader'}))?.props.values).toEqual({bloom: 1});
  const source = String((await ui.find({type: 'Svg'}))?.props.source ?? '');
  expect(source.includes('fill="#25c871"')).toBe(true);
});

test('a backdrop chosen before is the one a new session shows', async ($, on) => {
  await startWith($, on, {backdrop: 'classic'});
  const ui = await backdropOn($, 'desktop');
  expect(await ui.find({type: 'Shader'})).toBeUndefined();
  expect(
    String((await ui.find({type: 'Svg'}))?.props.source ?? '').startsWith(
      '<svg',
    ),
  ).toBe(true);
});

test('a backdrop the store does not know is the stage', async ($, on) => {
  await startWith($, on, {backdrop: 'sparkly'});
  const ui = await backdropOn($, 'desktop');
  const shader = await ui.find({type: 'Shader'});
  expect(String(shader?.props.module)).toContain('stage_shader');
});
