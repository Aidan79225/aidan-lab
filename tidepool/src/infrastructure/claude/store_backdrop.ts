/**
 * @fileoverview Keeps which backdrop the person chose in Claude's own store,
 * which outlives the session and which every session shares.
 */

import type {EngineInterface} from 'claude-code';

const BACKDROP = 'backdrop';

/**
 * The backdrops there are: `smooth`, the stage, which the GPU moves; and
 * `classic`, ten still pictures a second, for a GPU that plays no shader.
 */
export const BACKDROPS = ['smooth', 'classic'] as const;
export type Backdrop = (typeof BACKDROPS)[number];

/** Whether `word` names one of the backdrops. */
export function isBackdrop(word: unknown): word is Backdrop {
  return BACKDROPS.includes(word as Backdrop);
}

/** The backdrop chosen, or `smooth` where none is. */
export async function readBackdrop($: EngineInterface): Promise<Backdrop> {
  const chosen: unknown = await $.store.get(BACKDROP);
  return isBackdrop(chosen) ? chosen : 'smooth';
}

/** Keeps the backdrop chosen, for this session and those to come. */
export async function writeBackdrop(
  $: EngineInterface,
  backdrop: Backdrop,
): Promise<void> {
  await $.store.set(BACKDROP, backdrop);
}
