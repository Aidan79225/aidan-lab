import {expect, mock, test} from 'claude-code/testing';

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

test('the game plays in the pane: a tap pays, and algae can be bought', async ($, on) => {
  // the store, kept here so that the test can save as another session would
  let saved: any;
  let version = 0;
  let interrupt: (() => void) | undefined;
  // and the saves kept behind it
  let backups: any[] = [];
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
  const priceAfter = (owned: number) => Math.ceil(10 * 1.15 ** owned);
  let price = priceAfter(0);
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({...PANE, surface});
    const label = async () => (await ui.find({key: 'buy-algae'}))?.text ?? '';

    expect(await label()).toBe('Algae  ' + price);
    for (let i = 0; i < 14; i++) {
      await ui.press({key: 'tap'});
    }
    // what was done is shown over the pool, where there are pictures at all
    expect(!!(await ui.find({key: 'done'}))).toBe(surface === 'desktop');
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
  // a backup was kept without anybody asking, of a pool that can be read
  expect(backups.length).toBe(1);
  expect(backups[0].why).toBe('hour');
  expect(typeof backups[0].save.st.n).toBe('number');
});
