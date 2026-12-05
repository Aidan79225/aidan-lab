/**
 * @fileoverview Keeps the save in Claude's own store, which outlives the
 * session and which every session shares.
 */

import type {EngineInterface} from 'claude-code';

const KEY = 'save';

/** The store of the mod, as a place to keep one save. */
export function storeSave($: EngineInterface) {
  return {
    async read(): Promise<{save: unknown; version: number}> {
      const {value, version} = await $.store.get(KEY, {isVersioned: true});
      return {save: value ?? null, version};
    },
    async write(
      save: unknown,
      version: number,
    ): Promise<{isKept: boolean; version: number}> {
      const result = await $.store.set(KEY, save as never, {
        ifVersion: version,
      });
      return {isKept: result.isSet, version: result.version};
    },
  };
}
