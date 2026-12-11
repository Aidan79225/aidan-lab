import type {EngineInterface} from 'claude-code';

const WATCH = 'watch';
const STRETCH_MS = 10000;
const GAP_BOUNDS_MS = [150, 500, 3000, Infinity] as const;
const KEPT_STRETCHES = 18;

interface Stretch {
  from: number;
  asks: number;
  gaps: number[];
  longest: number;
  pictures: number;
  covered: number;
  drawn: Record<string, number>;
}

function newStretch(from: number): Stretch {
  return {
    from,
    asks: 0,
    gaps: GAP_BOUNDS_MS.map(() => 0),
    longest: 0,
    pictures: 0,
    covered: 0,
    drawn: {},
  };
}

let stretchNow: Stretch | null = null;
let lastAskedAtMs = 0;
let sourceNow = '';
const kept: unknown[] = [];

export function countBackdrop(
  $: EngineInterface,
  now: number,
  drawn: string,
  source: string,
  isCovered: boolean,
): void {
  const stretch = (stretchNow ??= newStretch(now));
  if (stretch.asks > 0 || lastAskedAtMs > 0) {
    const gap = now - lastAskedAtMs;
    stretch.gaps[GAP_BOUNDS_MS.findIndex(most => gap <= most)]++;
    stretch.longest = Math.max(stretch.longest, gap);
  }
  lastAskedAtMs = now;
  stretch.asks++;
  stretch.drawn[drawn] = (stretch.drawn[drawn] ?? 0) + 1;
  if (source !== sourceNow) {
    sourceNow = source;
    stretch.pictures++;
    if (isCovered) {
      stretch.covered++;
    }
  }
  closeStretchIfDue($, stretch, now, source);
}

function closeStretchIfDue(
  $: EngineInterface,
  stretch: Stretch,
  now: number,
  source: string,
): void {
  if (now - stretch.from >= STRETCH_MS) {
    stretchNow = null;
    kept.push({...stretch, until: now, bytes: source.length});
    kept.splice(0, Math.max(0, kept.length - KEPT_STRETCHES));
    void $.store.set(WATCH, kept).catch(() => undefined);
  }
}
