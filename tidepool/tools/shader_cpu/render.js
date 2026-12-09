/**
 * @fileoverview Runs a shader file on the CPU over an Svg and writes each
 * frame as a PNG, so that a frame can be looked at with no app and no GPU.
 * The shader file is the real one, rewritten (transform.js) to run against
 * a mock of its language (runtime/); headless Chromium rasterises the Svg
 * and runs it all in one page (chromium.js), with no window.
 *
 *   node tools/shader_cpu/render.js --shader src/adapter/claude/stage_shader.ts
 *       --svg _emu/pictures/owner_stage.svg --size 756x472 --times 0,1.5,7
 *       --values bloom=0 --beside _emu/pictures/owner_plain_{t}.svg
 *       --out _emu/owner
 *
 * writes frame_0.png, frame_1.5.png and frame_7.png into --out. With
 * --beside, each is twice as wide: the frame on the left, that picture on
 * the right (`{t}` in its path is each frame's time). Other options:
 * --scale, the target's pixels a point (1); --still 1, Reduce Motion;
 * --crop left,top,width,height, to write that part of each frame only (in
 * pixels, from the top), and --zoom 4, to write it that many times larger,
 * pixel for pixel; --keep-page, to leave the page it ran in --out as
 * page.html, to open in a browser. With --beside it also says how far
 * each frame is from the picture beside it. A picture of the stage's
 * under a cover (pool_picture.js) is drawn as it first shows, its cover on,
 * which the shader shows as it is; --uncovered draws it with the cover
 * taken off, as the game hands it a few seconds on, when the shader draws
 * the pool.
 *
 * The moments are drawn in the order given, as one run of the shader: the
 * first is its first frame, and a buffer keeps what the one before wrote.
 */

import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {uncovered} from '../../src/adapter/claude/pool_picture.js';

import {listOf, optionsOf} from './args.js';
import {documentOf} from './chromium.js';
import {moduleBody, transformShader} from './transform.js';

/** The tide pool's folder, and where pictures go unless told. */
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const OUT = join(ROOT, '_emu');

/** The runtime's modules, as they import each other; the last starts it. */
const RUNTIME = ['./language.js', './engine.js', './page.js'];

/** What stands about the result in the page's text (runtime/page.js). */
const MARK = '@@shader_cpu@@';

/**
 * @param {string} code JavaScript.
 * @return {string} It, safe inside a script element.
 */
function inScript(code) {
  return code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

/**
 * @param {string} svg An Svg document.
 * @param {number} width The window's, in points.
 * @param {number} height
 * @return {string} A data URL of it, its root sized as the window: it is
 *     then laid out as the app lays the backdrop out, by its own
 *     `preserveAspectRatio`.
 */
function sizedUrl(svg, width, height) {
  const root = /<svg\b[^>]*>/.exec(svg);
  if (root === null) {
    throw new Error('not an Svg: it has no <svg> element');
  }
  const bare = root[0].replace(/\s(width|height)="[^"]*"/g, '');
  const sized = bare.replace(
    /^<svg/,
    `<svg width="${width}" height="${height}"`,
  );
  const whole =
    svg.slice(0, root.index) + sized + svg.slice(root.index + root[0].length);
  return 'data:image/svg+xml;base64,' + Buffer.from(whole).toString('base64');
}

/**
 * @param {{shader: string, shaderName: string, svg: string,
 *     besides: !Array<string>, job: !Object}} parts The shader's text and
 *     name, the Svg under it, the pictures to draw beside the frames, and
 *     the job as runtime/page.js takes it.
 * @return {string} A page that needs nothing but itself and renders the
 *     job once it has loaded.
 */
export function pageOf({shader, shaderName, svg, besides, job}) {
  const [width, height] = job.size;
  const modules = RUNTIME.map(name => {
    const file = new URL('./runtime/' + name.slice(2), import.meta.url);
    const body = moduleBody(readFileSync(file, 'utf8'), name);
    return `${JSON.stringify(name)}: function (require, exports) {\n${body}\n}`;
  });
  const images = [
    ['scene', svg],
    ...besides.map((text, i) => ['beside' + i, text]),
  ]
    .map(
      ([id, text]) => `<img id="${id}" src="${sizedUrl(text, width, height)}">`,
    )
    .join('\n');
  const script = `'use strict';
const MODULES = {\n${modules.join(',\n')}\n};
const LOADED = {};
const load = name => {
  if (!(name in LOADED)) {
    LOADED[name] = {};
    MODULES[name](load, LOADED[name]);
  }
  return LOADED[name];
};
const SHADER = function (require, exports, __ops) {
${transformShader(shader, shaderName)}
};
const JOB = ${JSON.stringify(job).replace(/</g, '\\u003c')};
addEventListener('load', () => load('./page.js').main(JOB, SHADER));`;
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>shader_cpu: ${shaderName}</title></head>
<body style="margin:0;background:#888">
${images}
<script>
${inScript(script)}
</script>
</body>
</html>
`;
}

/**
 * @param {{shader: string, svg: string, size: !Array<number>,
 *     times: !Array<string>, out: string,
 *     beside: (string|undefined), scale: (number|undefined),
 *     values: (!Object<string, number>|undefined),
 *     still: (number|undefined), keepPage: (boolean|undefined),
 *     crop: (?Array<number>|undefined), zoom: (number|undefined),
 *     isUncovered: (boolean|undefined)}} options
 *     The shader file and the Svg file; the window, in points; the
 *     moments, as they are to be named; the folder to write to; and the
 *     command line's other options.
 * @return {!Promise<!Object>} What was written: each frame's file and how
 *     long it took, and what the run had to say.
 */
export async function render(options) {
  const {shader, svg, size, times, out} = options;
  const {beside, scale = 1, values = {}, still = 0, keepPage = false} = options;
  const {crop = null, zoom = 1, isUncovered = false} = options;
  const picture = readFileSync(svg, 'utf8');
  mkdirSync(out, {recursive: true});
  const pagePath = join(
    out,
    keepPage ? 'page.html' : `page_${process.pid}.html`,
  );
  // one picture beside every frame, or with {t} in its path one for each
  let besidePaths = [];
  if (beside !== undefined) {
    besidePaths = beside.includes('{t}')
      ? times.map(time => beside.replace('{t}', time))
      : [beside];
  }
  const page = pageOf({
    shader: readFileSync(shader, 'utf8'),
    shaderName: basename(shader),
    svg: isUncovered ? uncovered(picture) : picture,
    besides: besidePaths.map(path => readFileSync(path, 'utf8')),
    job: {
      size,
      scale,
      times: times.map(Number),
      values,
      still,
      besides: besidePaths.length,
      crop,
      zoom,
    },
  });
  writeFileSync(pagePath, page);
  let text;
  try {
    text = await documentOf(pagePath);
  } finally {
    if (!keepPage) {
      rmSync(pagePath, {force: true});
    }
  }
  const [, packed] = text.split(MARK);
  if (packed === undefined) {
    throw new Error('the page did not finish: ' + text.slice(0, 500));
  }
  const result = JSON.parse(Buffer.from(packed, 'base64').toString('utf8'));
  if (result.error !== undefined) {
    throw new Error('in the page: ' + result.error);
  }
  const frames = result.frames.map((frame, i) => {
    const file = join(out, `frame_${times[i]}.png`);
    const png = frame.png.slice(frame.png.indexOf(',') + 1);
    writeFileSync(file, Buffer.from(png, 'base64'));
    return {...frame, png: undefined, file};
  });
  return {frames, notes: result.notes};
}

/**
 * @param {string} given `name=number` pairs with commas between.
 * @return {!Object<string, number>} The shader's `values`.
 */
function valuesOf(given) {
  const values = {};
  for (const pair of given.split(',').filter(part => part !== '')) {
    const [name, value] = pair.split('=');
    if (!Number.isFinite(Number(value))) {
      throw new Error(`--values ${pair}: not name=number`);
    }
    values[name.trim()] = Number(value);
  }
  return values;
}

/** Reads the command line, renders, and says what it wrote. */
async function main() {
  const given = optionsOf(process.argv.slice(2), {
    shader: '',
    svg: '',
    size: '756x472',
    scale: '1',
    times: '0',
    values: '',
    still: '0',
    beside: '',
    out: OUT,
    'keep-page': '',
    crop: '',
    zoom: '1',
    uncovered: '',
  });
  if (given.shader === '' || given.svg === '') {
    throw new Error('--shader <file.ts> and --svg <file.svg> are needed');
  }
  const size = given.size.split('x').map(Number);
  if (size.length !== 2 || !size.every(side => side > 0)) {
    throw new Error(`--size ${given.size}: not WIDTHxHEIGHT`);
  }
  const started = Date.now();
  const {frames, notes} = await render({
    shader: resolve(given.shader),
    svg: resolve(given.svg),
    size,
    times: listOf(given.times),
    out: resolve(given.out),
    beside: given.beside === '' ? undefined : resolve(given.beside),
    scale: Number(given.scale),
    values: valuesOf(given.values),
    still: Number(given.still),
    keepPage: given['keep-page'] !== '',
    crop: given.crop === '' ? null : listOf(given.crop).map(Number),
    zoom: Number(given.zoom),
    isUncovered: given.uncovered !== '',
  });
  for (const frame of frames) {
    const passes = frame.passes.map(p => `${p.pass} ${p.ms}`).join(', ');
    console.log(`${frame.file}  ${frame.ms} ms (${passes})`);
    if (frame.differs !== null) {
      console.log(
        `  from the picture beside it: a lane differs by ${frame.differs.mean}` +
          ` of 255 on average, ${(frame.differs.share * 100).toFixed(2)}% of` +
          ' pixels by more than 24',
      );
    }
  }
  for (const [note, count] of Object.entries(notes)) {
    console.log(`note: ${note}: ${count}`);
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s in all`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch(error => {
    console.error(String(error?.message ?? error));
    process.exitCode = 1;
  });
}
