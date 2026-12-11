import {Engine, Texture} from './engine.js';
import {OPERATORS} from './language.js';

export const MARK = '@@shader_cpu@@';

const LANE_DIFFERS_OVER = 24;

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', {willReadFrequently: true});
}

function rasterOf(id, width, height) {
  const image = document.getElementById(id);
  if (!(image.naturalWidth > 0)) {
    throw new Error(`the picture "${id}" did not load`);
  }
  const context = canvasOf(width, height);
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function differenceOf(frame, other) {
  let sum = 0;
  let apart = 0;
  for (let i = 0; i < frame.length; i += 4) {
    const lanes = [0, 1, 2].map(lane =>
      Math.abs(frame[i + lane] - other[i + lane]),
    );
    sum += lanes[0] + lanes[1] + lanes[2];
    apart += Math.max(...lanes) > LANE_DIFFERS_OVER ? 1 : 0;
  }
  const pixels = frame.length / 4;
  return {
    mean: Math.round((sum / pixels / 3) * 100) / 100,
    share: Math.round((apart / pixels) * 10000) / 10000,
  };
}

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

function written(result) {
  const json = JSON.stringify(result).replace(
    /[\u0080-\uffff]/g,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
  );
  return MARK + btoa(json) + MARK;
}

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

export function main(job, shader) {
  let result;
  try {
    result = render(job, shader);
  } catch (error) {
    result = {error: String(error?.stack ?? error)};
  }
  document.body.textContent = written(result);
}
