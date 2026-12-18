import {CANVAS, PICTURE} from './stage.js';

export const SVG_SOURCE_LIMIT = 131072;

export const SAFE_SVG_SOURCE_LENGTH = 120000;

export const BACKDROP_SOURCE_LIMIT = 100000;

export const COVER_LEAD_S = 0;

export const STAGE_COVER_S = 2.2;

export const STAGE_AHEAD_MS = 1000;

export const PANE_PICTURE = {
  width: 640,
  height: 400,
  limit: SAFE_SVG_SOURCE_LENGTH,
};

export const BACKDROP_PICTURE = {
  ...PICTURE,
  canvas: CANVAS,
  isCalm: true,
  isStill: true,
  limit: BACKDROP_SOURCE_LIMIT,
};

export const STAGE_PICTURE = {
  ...BACKDROP_PICTURE,
  limit: SAFE_SVG_SOURCE_LENGTH,
  isStaging: true,
};

export const STAGE_COVER = {lead: COVER_LEAD_S, limit: SVG_SOURCE_LIMIT};
