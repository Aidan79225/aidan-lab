import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {uncovered} from '../../src/adapter/claude/pool_picture.js';

import {listOf, optionsOf} from './args.js';
import {documentOf} from './chromium.js';
import {MARK} from './runtime/page.js';
import {moduleBody, transformShader} from './transform.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const OUT = join(ROOT, '_emu');

const RUNTIME = ['./language.js', './engine.js', './page.js'];

function inScript(code) {
  return code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
}

function svgSizedAsWindowUrl(svg, width, height) {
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
      ([id, text]) =>
        `<img id="${id}" src="${svgSizedAsWindowUrl(text, width, height)}">`,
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
