import {expect, mock, test} from 'claude-code/testing';

import {decodeSave, encodeSave} from '../src/application/save.js';
import * as sim from '../src/domain/sim.js';
import {makeTranslator} from '../src/presenter/translator.js';

type On = Parameters<typeof mock.clock>[0];

const t: (key: string, ...values: unknown[]) => string = makeTranslator(
  () => 'en',
);

/**
 * The world a session of the mod needs, with a store kept here: the test
 * reads what was saved, and makes the store as busy as it likes.
 */
function world(on: On) {
  const kept = {
    save: undefined as any,
    version: 0,
    backups: [] as any[],
    /** How a write of the save is turned away, if it is. */
    refusal: undefined as 'stale' | 'deny' | undefined,
    /** Whether the saves behind it can be read. */
    isBehindBusy: false,
  };
  on('store.get', (_, e) => {
    if (e.key === 'backups') {
      return kept.isBehindBusy
        ? {deny: 'busy'}
        : {value: kept.backups, version: kept.backups.length};
    }
    return {value: kept.save, version: kept.version};
  });
  on('store.set', (_, e) => {
    if (e.key === 'backups') {
      kept.backups = JSON.parse(JSON.stringify(e.value));
      return {value: {isSet: true, version: kept.backups.length}};
    }
    if (kept.refusal === 'deny') {
      return {deny: 'busy'};
    }
    const isSet = kept.refusal === undefined && e.ifVersion === kept.version;
    if (isSet) {
      kept.save = JSON.parse(JSON.stringify(e.value));
      kept.version++;
    }
    return {value: {isSet, version: kept.version}};
  });
  const clock = mock.clock(on);
  on('command.register', () => ({value: {command: 'tidepool'}}));
  on('ui.open', () => ({value: {isPlaced: true}}));
  on('theme.set', () => ({value: {isDrawn: true, requestId: 'look'}}));
  on('ui.toast', () => ({value: undefined}));
  on('ui.log', () => ({value: undefined}));
  on('session.start', (_, e) => ({cwd: e.cwd}));
  return {kept, clock};
}

/** @return A save as the game prints it, of a pool with so many algae. */
function saveWith(algae: number): string {
  const st = sim.newState(Date.now());
  st.counts.algae = algae;
  return encodeSave({st, lang: 'en'});
}

const START = {cwd: '/', surface: 'desktop', isInteractive: true} as const;

test('/tidepool load, backups and restore: the pool goes there and back', async ($, on) => {
  const {kept} = world(on);
  await $.session.start(START);
  const run = async (args: string) =>
    (await $.command.run({command: 'tidepool', args})).text;
  const algae = () => kept.save.st.counts.algae;
  /** What this session itself holds, whatever the store does. */
  const held = async () =>
    (decodeSave(await run('save')) as any).st.counts.algae;

  expect(algae()).toBe(0);
  expect(await run('backups')).toBe(t('backupNone'));
  expect(await run('restore 1')).toBe(t('backupWhich'));

  // a save that is none changes nothing, and nothing is kept behind it
  expect(await run('load not-a-save')).toBe(t('badSave'));
  expect(await run('load')).toBe(t('badSave'));
  expect(algae()).toBe(0);
  expect(kept.backups.length).toBe(0);

  // a good one is taken up and saved, and the pool it replaced is kept
  expect(await run('load ' + saveWith(7))).toBe(t('tagline'));
  expect(algae()).toBe(7);
  expect(kept.backups.length).toBe(1);
  expect(kept.backups[0].why).toBe('load');
  expect(kept.backups[0].save.st.counts.algae).toBe(0);

  const listed = (await run('backups')).split('\n');
  expect(listed.length).toBe(2);
  expect(listed[0]).toBe(t('backupHead'));
  expect(listed[1]).toMatch(/^1\. /);
  expect(listed[1]).toContain(t('backup_load'));

  // a number no backup has, or no number at all
  for (const which of ['2', '0', '-1', '1.5', 'first', '']) {
    expect(await run('restore ' + which)).toBe(t('backupWhich'));
  }
  expect(algae()).toBe(7);
  expect(kept.backups.length).toBe(1);

  // the right one: back to the pool before the load, which is kept in turn
  expect(await run('restore 1')).toBe(t('backupRestored'));
  expect(algae()).toBe(0);
  expect(await held()).toBe(0);
  expect(kept.backups.length).toBe(2);
  expect(kept.backups[0].why).toBe('restore');
  expect(kept.backups[0].save.st.counts.algae).toBe(7);
  const again = (await run('backups')).split('\n');
  expect(again.length).toBe(3);
  expect(again[1]).toContain(t('backup_restore'));
  expect(again[2]).toContain(t('backup_load'));
});

for (const refusal of ['stale', 'deny'] as const) {
  test(`a restore the store will not keep (${refusal}) changes nothing, then or later`, async ($, on) => {
    const {kept, clock} = world(on);
    await $.session.start(START);
    const run = async (args: string) =>
      (await $.command.run({command: 'tidepool', args})).text;
    const held = async () =>
      (decodeSave(await run('save')) as any).st.counts.algae;
    await run('load ' + saveWith(7));
    await run('backups');
    expect(kept.save.st.counts.algae).toBe(7);

    kept.refusal = refusal;
    const version = kept.version;
    expect(await run('restore 1')).toBe(t('poolBusy'));
    expect(await run('load ' + saveWith(3))).toBe(t('poolBusy'));
    expect(kept.version).toBe(version);
    // the session let go of what it tried, and holds the pool as it is kept
    expect(await held()).toBe(7);
    expect(kept.backups.length).toBe(1);

    // and once the store takes writes again, it is still that pool: enough
    // seconds go by for the session to save of its own accord
    kept.refusal = undefined;
    for (let i = 0; i < 20; i++) {
      await clock.advance(1100);
    }
    expect(kept.version).toBeGreaterThan(version);
    expect(kept.save.st.counts.algae).toBe(7);
    expect(await held()).toBe(7);
    expect(kept.backups.map(backup => backup.why)).toEqual(['load']);

    // asked again, it is done
    expect(await run('restore 1')).toBe(t('backupRestored'));
    expect(kept.save.st.counts.algae).toBe(0);
  });
}

test('backups that cannot be read are said to be busy, and nothing is done', async ($, on) => {
  const {kept} = world(on);
  await $.session.start(START);
  const run = async (args: string) =>
    (await $.command.run({command: 'tidepool', args})).text;
  await run('load ' + saveWith(7));
  await run('backups');
  const version = kept.version;

  kept.isBehindBusy = true;
  expect(await run('backups')).toBe(t('backupBusy'));
  expect(await run('restore 1')).toBe(t('backupBusy'));
  expect(kept.save.st.counts.algae).toBe(7);
  expect(kept.version).toBe(version);

  // readable again, the numbers still mean what the last list said
  kept.isBehindBusy = false;
  expect(await run('restore 1')).toBe(t('backupRestored'));
  expect(kept.save.st.counts.algae).toBe(0);
});
