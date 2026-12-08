/**
 * @fileoverview Writes the stage's shader once for each cover it may
 * declare (COVERS in src/adapter/claude/stage.js) from stage_shader.ts,
 * which declares the most. A shader file may import nothing but the
 * shader language, so each is a whole copy; only its cover differs.
 *
 *   node tools/stage_shaders.js
 */

import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {COVERS} from '../src/adapter/claude/stage.js';

const FOLDER = new URL('../src/adapter/claude/', import.meta.url);
const SOURCE = 'stage_shader.ts';
const DECLARED = /^const COVER = ([0-9.]+);$/m;

/**
 * @param {number} cover
 * @return {string} The name of the shader file that declares it.
 */
export function shaderFileOf(cover) {
  if (cover === COVERS[COVERS.length - 1]) {
    return SOURCE;
  }
  return `stage_shader_cover_${String(cover).replace('.', '_')}.ts`;
}

/**
 * @param {string} source stage_shader.ts as it is.
 * @param {number} cover
 * @return {string} The same shader, declaring `cover`.
 */
export function shaderOf(source, cover) {
  const most = Number(DECLARED.exec(source)?.[1]);
  if (most !== COVERS[COVERS.length - 1]) {
    throw new Error(`${SOURCE} declares ${most}, not the last of COVERS`);
  }
  if (cover === most) {
    return source;
  }
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const note =
    `// Written by tools/stage_shaders.js from ${SOURCE}, declaring a cover` +
    `${eol}// of ${cover}: change that file and run the tool again.${eol}`;
  return note + source.replace(DECLARED, `const COVER = ${cover};`);
}

if (
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) ===
    realpathSync(resolve(process.argv[1]))
) {
  const source = readFileSync(new URL(SOURCE, FOLDER), 'utf8');
  for (const cover of COVERS) {
    const file = shaderFileOf(cover);
    if (file !== SOURCE) {
      writeFileSync(new URL(file, FOLDER), shaderOf(source, cover));
      console.log('wrote', file);
    }
  }
}
