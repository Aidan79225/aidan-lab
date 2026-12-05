/**
 * @fileoverview Keeps the save in Claude's own store, which outlives the
 * session.
 */

import type {EngineInterface} from 'claude-code';

const KEY = 'save';

/** The store of the mod, as a place to keep one save. */
export function storeSave($: EngineInterface) {
  return {
    async read(): Promise<unknown> {
      return (await $.store.get(KEY)) ?? null;
    },
    async write(save: unknown): Promise<void> {
      await $.store.set(KEY, save as never);
    },
  };
}
