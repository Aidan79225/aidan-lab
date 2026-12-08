/**
 * @fileoverview What the page render.js writes does, once its pictures
 * have loaded: rasterises the Svg at the target's size, runs the shader
 * over it for each time asked for, and leaves each frame in the document
 * as a PNG, for render.js to read out of the page's text.
 */

import {Engine, Texture} from './engine.js';
import {OPERATORS} from './language.js';

/** What stands before and after the result in the page's text. */
export const MARK = '@@shader_cpu@@';

/** How far apart, of 255, a lane of two pixels is for them to count as
 * differing. */
const APART = 24;

/**
 * @param {number} width
 * @param {number} height
 * @return {!CanvasRenderingContext2D} A canvas of that size, to draw on.
 */
function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', {willReadFrequently: true});
}

/**
 * @param {string} id An image element's, holding an Svg.
 * @param {number} width The target's, in pixels.
 * @param {number} height
 * @return {!ImageData} The Svg as the window shows it, at that size.
 */
function rasterOf(id, width, height) {
  const image = document.getElementById(id);
  if (!(image.naturalWidth > 0)) {
    throw new Error(`the picture "${id}" did not load`);
  }
  const context = canvasOf(width, height);
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

/**
 * @param {!Uint8ClampedArray} frame A frame's RGBA.
 * @param {!Uint8ClampedArray} other The picture beside it, the same size.
 * @return {{mean: number, share: number}} How far apart they are: a
 *     lane's mean difference, of 255, and the share of pixels one of
 *     whose lanes differs by more than `APART`.
 */
function differenceOf(frame, other) {
  let sum = 0;
  let apart = 0;
  for (let i = 0; i < frame.length; i += 4) {
    const lanes = [0, 1, 2].map(lane =>
      Math.abs(frame[i + lane] - other[i + lane]),
    );
    sum += lanes[0] + lanes[1] + lanes[2];
    apart += Math.max(...lanes) > APART ? 1 : 0;
  }
  const pixels = frame.length / 4;
  return {
    mean: Math.round((sum / pixels / 3) * 100) / 100,
    share: Math.round((apart / pixels) * 10000) / 10000,
  };
}

/**
 * @param {!CanvasRenderingContext2D} sheet The frame, and perhaps a
 *     picture beside it, each `width` wide.
 * @param {number} width
 * @param {?Array<number>} crop The part of each to keep: left, top, width
 *     and height, in pixels; null for all of it.
 * @param {number} zoom How many times larger to write it, pixel for pixel.
 * @return {string} The sheet as a PNG, in a data URL.
 */
function pngOf(sheet, width, crop, zoom) {
  const {canvas} = sheet;
  if (crop === null && zoom === 1) {
    return canvas.toDataURL('image/png');
  }
  const [left, top, wide, high] = crop ?? [0, 0, width, canvas.height];
  const halves = canvas.width / width;
  const cut = canvasOf(wide * zoom * halves, high * zoom);
  cut.imageSmoothingEnabled = false;
  for (let half = 0; half < halves; half++) {
    cut.drawImage(
      canvas,
      half * width + left,
      top,
      wide,
      high,
      half * wide * zoom,
      0,
      wide * zoom,
      high * zoom,
    );
  }
  return cut.canvas.toDataURL('image/png');
}

/**
 * @param {!Object} result
 * @return {string} It, as the page's text carries it: JSON in base64,
 *     between two marks.
 */
function written(result) {
  const json = JSON.stringify(result).replace(
    /[\u0080-\uffff]/g,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );
  return MARK + btoa(json) + MARK;
}

/**
 * @param {{size: !Array<number>, scale: number, times: !Array<number>,
 *     values: !Object<string, number>, still: number, besides: number,
 *     crop: ?Array<number>, zoom: number}} job The window, in points;
 *     pixels a point; the moments to draw, in seconds; the shader's
 *     `values`; 1 for Reduce Motion; how many pictures there are to draw
 *     beside the frames (none, one for all, or one each: the images
 *     `beside0`, `beside1`, ...); what part of each frame to write, and
 *     how many times larger.
 * @param {function(function(string): !Object, !Object, !Object)} shader
 *     The shader, as transform.js wrote it.
 * @return {!Object} Each frame as a PNG, and what there is to say of the
 *     run.
 */
function render(job, shader) {
  const width = Math.round(job.size[0] * job.scale);
  const height = Math.round(job.size[1] * job.scale);
  const under = rasterOf('scene', width, height);
  const engine = new Engine({
    scene: Texture.ofBytes(under.data, width, height),
    size: job.size,
    values: job.values,
    still: job.still,
  });
  const require = name => {
    if (name !== 'claude-code/shader') {
      throw new Error(`the shader imports "${name}"`);
    }
    return engine.api;
  };
  shader(require, {}, OPERATORS);

  const sheet = canvasOf(job.besides > 0 ? width * 2 : width, height);
  const besides = [];
  for (let i = 0; i < job.besides; i++) {
    besides.push(rasterOf('beside' + i, width, height));
  }
  const frames = [];
  let last = null;
  for (const time of job.times) {
    const from = performance.now();
    // the first moment drawn is the shader's first frame, whenever it is
    engine.run({
      time,
      dt: last === null ? 1 / engine.fps : Math.max(0, time - last),
      frame: Math.round(time * engine.fps),
      isFirst: last === null,
    });
    last = time;
    const shown = engine.shown();
    sheet.putImageData(new ImageData(shown, width, height), 0, 0);
    const beside = besides[Math.min(frames.length, besides.length - 1)];
    if (beside !== undefined) {
      sheet.putImageData(beside, width, 0);
    }
    frames.push({
      time,
      png: pngOf(sheet, width, job.crop, job.zoom),
      differs: beside === undefined ? null : differenceOf(shown, beside.data),
      ms: Math.round(performance.now() - from),
      passes: engine.timings,
    });
  }
  return {frames, notes: engine.notes, width, height, fps: engine.fps};
}

/**
 * Renders, and puts the result (or what went wrong) in place of the
 * page's body.
 * @param {!Object} job As `render` takes it.
 * @param {function(function(string): !Object, !Object, !Object)} shader
 */
export function main(job, shader) {
  let result;
  try {
    result = render(job, shader);
  } catch (error) {
    result = {error: String(error?.stack ?? error)};
  }
  document.body.textContent = written(result);
}
