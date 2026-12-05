/**
 * @fileoverview Keeps the save in Claude's own store, which outlives the
 * session and which every session shares.
 */

import type {EngineInterface} from 'claude-code';

const SAVE = 'save';
const BACKUPS = 'backups';

/** One thing kept in the store of the mod, read and written by version. */
function kept($: EngineInterface, key: string) {
  return {
    async read(): Promise<{save: unknown; version: number}> {
      const {value, version} = await $.store.get(key, {isVersioned: true});
      return {save: value ?? null, version};
    },
    async write(
      save: unknown,
      version: number,
    ): Promise<{isKept: boolean; version: number}> {
      const result = await $.store.set(key, save as never, {
        ifVersion: version,
      });
      return {isKept: result.isSet, version: result.version};
    },
  };
}

/** The store of the mod, as a place to keep the one save. */
export function storeSave($: EngineInterface) {
  return kept($, SAVE);
}

/** The store of the mod, as a place to keep the saves behind that one. */
export function storeBackups($: EngineInterface) {
  return kept($, BACKUPS);
}
