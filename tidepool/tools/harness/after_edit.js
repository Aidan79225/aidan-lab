import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import {
  REPO,
  STAGE_SHADER,
  TIDEPOOL,
  endingsOf,
  isInside,
  lineEndingProblem,
  readHookInput,
} from './repo.js';

async function commentLines(file) {
  const {ESLint} = await import('eslint');
  const eslint = new ESLint({cwd: TIDEPOOL});
  if (await eslint.isPathIgnored(file)) {
    return [];
  }
  const [result] = await eslint.lintFiles([file]);
  return (result?.messages ?? [])
    .filter(message => message.ruleId === 'harness/no-comments')
    .map(message => message.line);
}

function lineEndingNote(file) {
  const ending = endingsOf(readFileSync(file));
  return ending === 'binary' ? '' : lineEndingProblem(file, ending);
}

async function notesFor(file) {
  const notes = [];
  if (resolve(file) === resolve(TIDEPOOL, STAGE_SHADER)) {
    notes.push(
      'stage_shader.ts changed: run `npm run shaders` in tidepool/ so the ' +
        'cover copies follow, then `npm run check` (validate must still say ' +
        '"runs on any GPU" and keep its sharpness).',
    );
  }
  if (!isInside(REPO, file)) {
    return notes;
  }
  const ending = lineEndingNote(file);
  if (ending !== '') {
    notes.push(ending);
  }
  if (!isInside(TIDEPOOL, file)) {
    return notes;
  }
  const lines = await commentLines(file);
  if (lines.length > 0) {
    notes.push(
      `${file} has comments at lines ${lines.join(', ')}. This project ` +
        'has no comments: say it with a name, a smaller function or a ' +
        'test name, and put why a number is what it is, or what was ' +
        'measured in the app, in docs/.',
    );
  }
  return notes;
}

async function main() {
  const input = await readHookInput();
  const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (typeof file !== 'string' || file === '') {
    return;
  }
  const notes = await notesFor(file);
  if (notes.length === 0) {
    return;
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: notes.join('\n'),
      },
    }),
  );
}

main().catch(() => undefined);
