/**
 * @fileoverview How Claude looks and sounds with the pool behind it: a
 * shallow lagoon by day, the same water after dark by night.
 */

import type {ThemeSetArgs} from 'claude-code';

import {makeColors} from '../../../hooks/make-colors.js';

const {theme, problems} = makeColors({
  label: 'Little Tide Pool',
  roles: {
    accent: '#12879c',
    danger: '#d2573a',
    success: '#2f9a52',
    warning: '#d69a1c',
    pro: '#8a5fd0',
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e3f3f4',
        'surface-1': '#edf8f8',
        'surface-2': '#f6fbfb',
        'text-primary': '#0c2b36',
        'text-secondary': '#2a4f5c',
        'text-muted': '#44646f',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#07202c',
        'surface-1': '#0b2835',
        'surface-2': '#0f303f',
        'surface-3': '#123646',
        'text-primary': '#e6f6f7',
        'text-secondary': '#bcd9de',
        'text-muted': '#9bbcc4',
      },
    },
  },
});

/** The name the backdrop is drawn under. */
export const BACKDROP_SCENE = 'tide-pool';

/** The colours and the pool: what every version of the app can show. */
export const BASE_LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: {scene: BACKDROP_SCENE, glass: {blur: 8, opacity: 0.74}},
};

/** The whole look. An older app may refuse the style or the sound. */
export const FULL_LOOK: ThemeSetArgs = {
  ...BASE_LOOK,
  style: {
    // what you say is written on sand, one corner square like a speech bubble
    UserMessage: {
      color: '#2a2416',
      backgroundColor: '#f5e3b0',
      radius: [18, 18, 4, 18],
      paddingX: 14,
      paddingY: 9,
      shadow: {y: 2, blur: 6, color: '#0b344633'},
    },
    ToolUse: {radius: 12},
  },
  sound: {
    ambience: {
      reverb: 0.25,
      layers: [
        // surf that swells and falls, a little hiss, a bubble now and then
        {
          wave: 'brown',
          drone: true,
          gain: 0.22,
          filter: {type: 'lowpass', hz: 420, to: 900},
          tremolo: {hz: 0.09, depth: 0.6},
        },
        {
          wave: 'pink',
          drone: true,
          gain: 0.03,
          filter: {type: 'highpass', hz: 4200},
        },
        {
          wave: 'sine',
          notes: ['C6', 'E6', 'G6', 'A6'],
          scatter: 0.2,
          gain: 0.05,
          glide: 7,
          attack: 0.01,
          release: 0.12,
        },
      ],
    },
    cues: {
      send: {
        layers: [
          {wave: 'sine', notes: ['G5'], glide: 9, gain: 0.18, release: 0.16},
        ],
      },
      tool: {
        layers: [
          {wave: 'sine', notes: ['E6'], glide: 5, gain: 0.07, release: 0.06},
        ],
      },
      done: {
        reverb: 0.3,
        layers: [
          {
            wave: 'bell',
            notes: ['E5', 'G5', 'C6'],
            step: 0.11,
            gain: 0.2,
            release: 0.8,
          },
        ],
      },
      ask: {
        layers: [
          {
            wave: 'bell',
            notes: ['A5', 'E6'],
            step: 0.14,
            gain: 0.2,
            release: 0.5,
          },
        ],
      },
      error: {
        layers: [
          {
            wave: 'triangle',
            notes: ['E4', 'C4'],
            step: 0.16,
            gain: 0.2,
            glide: -3,
            release: 0.35,
          },
        ],
      },
      click: {
        layers: [
          {
            wave: 'bell',
            notes: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'],
            gain: 0.16,
            release: 0.6,
          },
        ],
      },
    },
  },
};

/** What the desktop app would refuse to paint, if anything. */
export const UNPAINTABLE: string | undefined = problems.find((line: string) =>
  line.startsWith("Desktop won't paint"),
);
