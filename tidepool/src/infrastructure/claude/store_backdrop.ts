import type {EngineInterface} from 'claude-code';

const BACKDROP = 'backdrop';

export const BACKDROPS = ['smooth', 'classic'] as const;
export type Backdrop = (typeof BACKDROPS)[number];

export function isBackdrop(word: unknown): word is Backdrop {
  return BACKDROPS.includes(word as Backdrop);
}

export async function readBackdrop($: EngineInterface): Promise<Backdrop> {
  const chosen: unknown = await $.store.get(BACKDROP);
  return isBackdrop(chosen) ? chosen : 'smooth';
}

export async function writeBackdrop(
  $: EngineInterface,
  backdrop: Backdrop,
): Promise<void> {
  await $.store.set(BACKDROP, backdrop);
}
