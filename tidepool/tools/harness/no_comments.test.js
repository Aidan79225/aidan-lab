import assert from 'node:assert/strict';
import {join} from 'node:path';

import {ESLint} from 'eslint';

import {TIDEPOOL} from './repo.js';

const RULE = 'harness/no-comments';

const CASES = [
  {
    name: 'a line comment is reported',
    file: 'tools/fixture.js',
    source: 'const a = 1; // says what a is\n',
    lines: [1],
  },
  {
    name: 'a block comment is reported',
    file: 'tools/fixture.js',
    source: 'const a = 1;\n/* says what a is */\nexport {a};\n',
    lines: [2],
  },
  {
    name: 'a JSDoc block is reported',
    file: 'tools/fixture.js',
    source:
      '/**\n * @param {number} a\n */\nexport function f(a) {\n  return a;\n}\n',
    lines: [1],
  },
  {
    name: 'a comment in a .ts file is reported',
    file: 'src/domain/fixture.ts',
    source: 'export const a: number = 1; // typed\n',
    lines: [1],
  },
  {
    name: 'a comment in JSX braces is reported',
    file: 'src/adapter/claude/fixture.tsx',
    source:
      'export function F() {\n  return (\n    <div>\n      {/* a note */}\n    </div>\n  );\n}\n',
    lines: [4],
  },
  {
    name: 'a comment in a .d.ts file is reported',
    file: 'types/fixture.d.ts',
    source: '// a note\nexport declare const a: number;\n',
    lines: [1],
  },
  {
    name: 'a "//" inside a string is not a comment',
    file: 'tools/fixture.js',
    source: "export const a = 'a // b /* c */';\n",
    lines: [],
  },
  {
    name: 'a URL is not a comment',
    file: 'tools/fixture.js',
    source: "export const url = 'http://localhost:8765/index.html';\n",
    lines: [],
  },
  {
    name: 'a regex holding slashes and stars is not a comment',
    file: 'tools/fixture.js',
    source: 'export const slashes = /\\/\\/x\\/\\*y\\*\\//;\n',
    lines: [],
  },
  {
    name: 'a template literal holding "//" and "/* */" is not a comment',
    file: 'tools/fixture.js',
    source: 'export const t = `// a ${1} /* b */ http://c`;\n',
    lines: [],
  },
  {
    name: 'a comment inside a template substitution is reported',
    file: 'tools/fixture.js',
    source: 'export const t = `a ${/* inside */ 1} b`;\n',
    lines: [1],
  },
  {
    name: 'a shebang is not a comment',
    file: 'tools/fixture.js',
    source: '#!/usr/bin/env node\nexport const a = 1;\n',
    lines: [],
  },
  {
    name: 'a shebang followed by a comment reports only the comment',
    file: 'tools/fixture.js',
    source: '#!/usr/bin/env node\n// a note\nexport const a = 1;\n',
    lines: [2],
  },
  {
    name: 'an eslint-disable block comment does not switch the rule off',
    file: 'src/domain/fixture.js',
    source: '/* eslint-disable */\nexport const a = 1;\n',
    lines: [1],
  },
  {
    name: 'an eslint-disable-line comment does not switch the rule off',
    file: 'src/domain/fixture.js',
    source: 'export const a = 1; // eslint-disable-line\n',
    lines: [1],
  },
  {
    name: 'an inline rule setting does not switch the rule off',
    file: 'src/domain/fixture.js',
    source: '/* eslint harness/no-comments: "off" */\nexport const a = 1;\n',
    lines: [1],
  },
  {
    name: 'an eslint-disable comment does not switch the layer rule off',
    file: 'src/domain/fixture.js',
    source:
      "/* eslint-disable */\nimport {x} from '../presenter/text.js';\nexport const a = x;\n",
    lines: [1],
    alsoReported: 'harness/layers',
  },
  {
    name: 'hooks/make-colors.js is left alone',
    file: 'hooks/make-colors.js',
    source: '// its own note\nexport const a = 1;\n',
    lines: [],
  },
];

async function reportedLines(eslint, {file, source, alsoReported}) {
  const [result] = await eslint.lintText(source, {
    filePath: join(TIDEPOOL, file),
  });
  const fatal = result.messages.filter(message => message.fatal);
  assert.deepEqual(fatal, [], `${file} did not parse`);
  if (alsoReported) {
    assert.ok(
      result.messages.some(message => message.ruleId === alsoReported),
      `${alsoReported} was not reported`,
    );
  }
  return result.messages
    .filter(message => message.ruleId === RULE)
    .map(message => message.line);
}

async function main() {
  const eslint = new ESLint({cwd: TIDEPOOL});
  let failed = 0;
  for (const testCase of CASES) {
    try {
      assert.deepEqual(await reportedLines(eslint, testCase), testCase.lines);
      console.log(`ok   ${testCase.name}`);
    } catch (error) {
      failed++;
      console.log(`FAIL ${testCase.name}: ${error.message}`);
    }
  }
  console.log(`${CASES.length - failed} pass, ${failed} fail`);
  process.exitCode = failed === 0 ? 0 : 1;
}

await main();
