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
  mock.store(on);
  mock.clock(on);
  on('command.register', () => ({value: {command: 'tidepool'}}));
  on('ui.open', () => ({value: {isPlaced: true}}));
  on('theme.set', () => ({value: {isDrawn: true, requestId: 'look'}}));
  on('ui.toast', () => ({value: undefined}));
  on('ui.log', () => ({value: undefined}));
  on('session.start', (_, e) => ({cwd: e.cwd}));

  await $.session.start({cwd: '/', surface: 'desktop', isInteractive: true});
  let price = 10;
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({...PANE, surface});
    const label = async () => (await ui.find({key: 'buy-algae'}))?.text ?? '';

    expect(await label()).toBe('Algae  ' + price);
    for (let i = 0; i < 14; i++) {
      await ui.press({key: 'tap'});
    }
    await ui.press({key: 'buy-algae'});
    // one more is owned now, so the next costs more
    price = Math.ceil(price * 1.15);
    expect(await label()).toBe('Algae  ' + price);
    // every page draws: one that did not would take the whole pane with it
    for (const tab of ['pearls', 'decor', 'deeds', 'save', 'shop']) {
      await ui.press({key: 'tab-' + tab});
      expect((await ui.find({key: 'tab-' + tab}))?.text ?? '').not.toBe('');
    }
    expect(await label()).toBe('Algae  ' + price);
    await ui.unmount();
  }
});
