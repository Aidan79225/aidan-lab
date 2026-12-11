import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {COVERS} from '../src/adapter/claude/stage.js';

const FOLDER = new URL('../src/adapter/claude/', import.meta.url);
const SOURCE = 'stage_shader.ts';
const COVER_DECLARATION = /^const COVER = ([0-9.]+);$/m;

export function shaderFileOf(cover) {
  if (cover === COVERS[COVERS.length - 1]) {
    return SOURCE;
  }
  return `stage_shader_cover_${String(cover).replace('.', '_')}.ts`;
}

export function shaderOf(source, cover) {
  const declaredCover = Number(COVER_DECLARATION.exec(source)?.[1]);
  if (declaredCover !== COVERS[COVERS.length - 1]) {
    throw new Error(
      `${SOURCE} declares ${declaredCover}, not the last of COVERS`,
    );
  }
  if (cover === declaredCover) {
    return source;
  }
  return source.replace(COVER_DECLARATION, `const COVER = ${cover};`);
}

function isRunAsScript() {
  return (
    process.argv[1] &&
    realpathSync(fileURLToPath(import.meta.url)) ===
      realpathSync(resolve(process.argv[1]))
  );
}

if (isRunAsScript()) {
  const source = readFileSync(new URL(SOURCE, FOLDER), 'utf8');
  for (const cover of COVERS) {
    const file = shaderFileOf(cover);
    if (file !== SOURCE) {
      writeFileSync(new URL(file, FOLDER), shaderOf(source, cover));
      console.log('wrote', file);
    }
  }
}
