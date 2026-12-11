import {spawnSync} from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

import {
  REPO,
  STAGE_SHADER,
  STAMP,
  TIDEPOOL,
  VERSION_PLACES,
  crlfFiles,
  endingsOf,
  findAppCli,
  findTypesFile,
  forbiddenAmong,
  gitLines,
  lineEndingProblem,
  stagedPaths,
  stagedText,
  workingTreeHash,
} from './repo.js';
import {shaderProblemsOf} from './shader_lines.js';
import {commentRangesOf, isCovered} from './strip_comments.js';

const TAIL_LINES = 30;
const PASS = 'pass';
const FAIL = 'fail';
const SKIP = 'skip';

const FAILED_TEST = /✖|^\s*not ok\b|FAIL\b/;
const ERROR_START = /\b(AssertionError|Error)\b/;
const LINES_AFTER_ERROR = 6;

function tailOf(text) {
  return text.trimEnd().split('\n').slice(-TAIL_LINES).join('\n');
}

function failuresOf(text) {
  const lines = text.trimEnd().split('\n');
  const kept = new Set();
  lines.forEach((line, i) => {
    if (FAILED_TEST.test(line)) {
      kept.add(i);
    }
    if (ERROR_START.test(line)) {
      for (let j = i; j < Math.min(lines.length, i + LINES_AFTER_ERROR); j++) {
        kept.add(j);
      }
    }
  });
  if (kept.size === 0) {
    return tailOf(text);
  }
  return [...kept]
    .sort((a, b) => a - b)
    .slice(0, TAIL_LINES * 2)
    .map(i => lines[i])
    .join('\n');
}

function run(program, args, options = {}) {
  const started = Date.now();
  const result = spawnSync(program, args, {
    cwd: options.cwd ?? TIDEPOOL,
    encoding: 'utf8',
    shell: options.shell ?? false,
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    code: result.status ?? 1,
    output:
      (result.stdout ?? '') +
      (result.stderr ?? '') +
      (result.error ? String(result.error) : ''),
    seconds: (Date.now() - started) / 1000,
  };
}

function node(script, args) {
  return run(process.execPath, [join(TIDEPOOL, script), ...args]);
}

function outcomeOf(ran, extraProblems = [], summarize = tailOf) {
  const problems = [...extraProblems];
  if (ran.code !== 0) {
    problems.unshift(`exited with ${ran.code}`);
  }
  return {
    status: problems.length === 0 ? PASS : FAIL,
    problems,
    tail: problems.length === 0 ? '' : summarize(ran.output),
  };
}

function checkTests() {
  const scripts = JSON.parse(
    readFileSync(join(TIDEPOOL, 'package.json'), 'utf8'),
  ).scripts;
  return outcomeOf(run(scripts.test, [], {shell: true}), [], failuresOf);
}

function checkEslint() {
  return outcomeOf(node('node_modules/eslint/bin/eslint.js', ['.']));
}

function checkLintRules() {
  return outcomeOf(
    node('tools/harness/no_comments.test.js', []),
    [],
    failuresOf,
  );
}

const SCRIPT_OR_PAGE = /\.(js|mjs|cjs|ts|tsx|jsx|css|html)$/;
const LINTED_BY_ESLINT = /^tidepool\/.*\.(js|mjs|cjs|ts|tsx|jsx)$/;

function lineAt(text, offset) {
  return text.slice(0, offset).split('\n').length;
}

function checkCommentsEslintDoesNotSee() {
  const problems = [];
  const files = gitLines([
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
  ])
    .filter(path => SCRIPT_OR_PAGE.test(path) && !LINTED_BY_ESLINT.test(path))
    .filter(
      path =>
        !path.startsWith('tidepool/') ||
        isCovered(path.slice('tidepool/'.length)),
    );
  for (const path of files) {
    let text;
    try {
      text = readFileSync(join(REPO, path), 'utf8');
    } catch {
      continue;
    }
    const lines = commentRangesOf(path, text).map(([start]) =>
      lineAt(text, start),
    );
    if (lines.length > 0) {
      problems.push(
        `${path}: comments at lines ${[...new Set(lines)].join(', ')}`,
      );
    }
  }
  return {
    status: problems.length ? FAIL : PASS,
    problems,
    tail: '',
    note: `${files.length} files`,
  };
}

function checkGuards() {
  return outcomeOf(node('tools/harness/guards.test.js', []), [], failuresOf);
}

function checkPrettier() {
  return outcomeOf(
    node('node_modules/prettier/bin/prettier.cjs', [
      '--check',
      'src',
      'test',
      'tools',
      'hooks',
      'README.md',
      'docs',
    ]),
  );
}

async function shaderFiles() {
  const {COVERS} = await import(
    pathToFileURL(join(TIDEPOOL, 'src/adapter/claude/stage.js')).href
  );
  const {shaderFileOf, shaderOf} = await import(
    pathToFileURL(join(TIDEPOOL, 'tools/stage_shaders.js')).href
  );
  return COVERS.map(cover => ({
    cover,
    name: shaderFileOf(cover),
    write: source => shaderOf(source, cover),
  }));
}

async function checkShaderTypes() {
  const types = findTypesFile();
  if (types === '') {
    return {
      status: SKIP,
      problems: [
        'no types file: none under %TEMP%/claude/bundled-skills/*/*/' +
          'plugin-authoring/types/claude-code.d.ts (load the plugin-authoring ' +
          'skill once, or set TIDEPOOL_TYPES)',
      ],
      tail: '',
    };
  }
  const folder = mkdtempSync(join(tmpdir(), 'tidepool-shader-tsc-'));
  try {
    const names = (await shaderFiles()).map(file => file.name);
    for (const name of names) {
      copyFileSync(
        join(TIDEPOOL, 'src/adapter/claude', name),
        join(folder, name),
      );
    }
    copyFileSync(types, join(folder, 'claude-code.d.ts'));
    writeFileSync(
      join(folder, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'es2023',
          lib: ['es2023'],
          types: [],
          module: 'esnext',
          moduleResolution: 'bundler',
          strict: true,
          noUncheckedIndexedAccess: true,
          noEmit: true,
          skipLibCheck: true,
        },
        files: ['claude-code.d.ts', ...names],
      }),
    );
    const ran = node('node_modules/typescript/bin/tsc', [
      '-p',
      join(folder, 'tsconfig.json'),
    ]);
    const outcome = outcomeOf(ran);
    outcome.note = `types: ${types}`;
    return outcome;
  } finally {
    rmSync(folder, {recursive: true, force: true});
  }
}

function firstDifferentLine(expected, actual) {
  const wanted = expected.split('\n');
  const found = actual.split('\n');
  for (let i = 0; i < Math.max(wanted.length, found.length); i++) {
    if (wanted[i] !== found[i]) {
      return i + 1;
    }
  }
  return 0;
}

async function checkShaderCovers() {
  const source = readFileSync(join(TIDEPOOL, STAGE_SHADER), 'utf8');
  const problems = [];
  for (const file of await shaderFiles()) {
    const path = join(TIDEPOOL, 'src/adapter/claude', file.name);
    const expected = file.write(source);
    const actual = readFileSync(path, 'utf8');
    if (expected !== actual) {
      problems.push(
        `${file.name} is not what npm run shaders writes from ` +
          `stage_shader.ts (first difference at line ` +
          `${firstDifferentLine(expected, actual)}): run npm run shaders`,
      );
    }
  }
  return {status: problems.length ? FAIL : PASS, problems, tail: ''};
}

function checkVersions() {
  const found = VERSION_PLACES.map(place => {
    const json = JSON.parse(readFileSync(join(TIDEPOOL, place.file), 'utf8'));
    return {file: place.file, version: place.read(json)};
  });
  const versions = new Set(found.map(place => place.version));
  const listed = found.map(place => `${place.file}: ${place.version}`);
  return {
    status: versions.size === 1 ? PASS : FAIL,
    problems: versions.size === 1 ? [] : ['the version differs', ...listed],
    tail: '',
    note: versions.size === 1 ? `version ${found[0].version}` : '',
  };
}

function checkLineEndings() {
  const problems = [];
  const keptCrlf = crlfFiles();
  for (const line of gitLines(['ls-files', '--eol'])) {
    const match = /^i\/(\S*)\s+w\/(\S*)\s+attr\/\S*\s+(.+)$/.exec(line);
    if (match === null) {
      continue;
    }
    const [, inIndex, inTree, path] = match;
    if (inIndex === 'crlf' || inIndex === 'mixed') {
      problems.push(`${path}: the index holds ${inIndex} line endings`);
    }
    if (inTree === '' || inTree === '-text' || inTree === 'none') {
      continue;
    }
    const problem = lineEndingProblem(path, inTree, keptCrlf);
    if (problem !== '') {
      problems.push(problem);
    }
  }
  for (const path of gitLines(['ls-files', '--others', '--exclude-standard'])) {
    let buffer;
    try {
      buffer = readFileSync(join(REPO, path));
    } catch {
      continue;
    }
    const ending = endingsOf(buffer);
    const problem =
      ending === 'binary' ? '' : lineEndingProblem(path, ending, keptCrlf);
    if (problem !== '') {
      problems.push(`${problem} (untracked)`);
    }
  }
  return {status: problems.length ? FAIL : PASS, problems, tail: ''};
}

function checkStaged() {
  const problems = forbiddenAmong(stagedPaths(), stagedText);
  return {status: problems.length ? FAIL : PASS, problems, tail: ''};
}

function checkValidate(cli) {
  const ran = run(cli, ['plugin', 'validate', '.']);
  const {problems, lines} = shaderProblemsOf(ran.output);
  if (!/Validation passed/.test(ran.output)) {
    problems.push('validate did not say "Validation passed"');
  }
  const outcome = outcomeOf(ran, problems);
  outcome.note = Object.entries(lines)
    .map(([file, line]) => `${file.split('/').pop()} ${line.weak}`)
    .join(', ');
  return outcome;
}

function checkPluginTests(cli) {
  const ran = run(cli, ['plugin', 'test', '.']);
  const passed = Number(/(\d+) pass/.exec(ran.output)?.[1] ?? NaN);
  const failed = Number(/(\d+) fail/.exec(ran.output)?.[1] ?? NaN);
  const problems = [];
  if (!Number.isFinite(passed) || !Number.isFinite(failed)) {
    problems.push('no "N pass / N fail" summary in its output');
  } else if (failed > 0) {
    problems.push(`${failed} failed`);
  }
  const outcome = outcomeOf(ran, problems);
  outcome.note = Number.isFinite(passed)
    ? `${passed} pass, ${failed} fail`
    : '';
  return outcome;
}

function optionsOf(words) {
  const known = new Set(['--quick', '--allow-skip']);
  for (const word of words) {
    if (!known.has(word)) {
      throw new Error(`unknown option ${word}; known: ${[...known].join(' ')}`);
    }
  }
  return {
    isQuick: words.includes('--quick'),
    mayBeSkipped: words.includes('--allow-skip'),
  };
}

function printOutcome(name, outcome, seconds) {
  const label = {[PASS]: 'PASS', [FAIL]: 'FAIL', [SKIP]: 'SKIP'}[
    outcome.status
  ];
  const note = outcome.note ? ` - ${outcome.note}` : '';
  console.log(`[${label}] ${name} (${seconds.toFixed(1)}s)${note}`);
  for (const problem of outcome.problems) {
    console.log(`       ${problem}`);
  }
  if (outcome.tail) {
    console.log(
      outcome.tail
        .split('\n')
        .map(line => `       | ${line}`)
        .join('\n'),
    );
  }
}

async function main() {
  const {isQuick, mayBeSkipped} = optionsOf(process.argv.slice(2));
  const before = workingTreeHash();
  const cli = isQuick ? '' : findAppCli();
  const appChecks = [
    ['plugin validate', () => checkValidate(cli)],
    ['plugin test', () => checkPluginTests(cli)],
  ];
  const checks = [
    ['npm test', checkTests],
    ['eslint', checkEslint],
    ['the no-comment rule on its fixtures', checkLintRules],
    ['the hooks on their hostile cases', checkGuards],
    ['no comments where ESLint does not look', checkCommentsEslintDoesNotSee],
    ['prettier', checkPrettier],
    ['shader types (strict tsc)', checkShaderTypes],
    ['shader covers in step with stage_shader.ts', checkShaderCovers],
    ['version in its four places', checkVersions],
    ['line endings', checkLineEndings],
    ['nothing forbidden staged', checkStaged],
  ];
  if (!isQuick) {
    checks.push(...appChecks);
  }
  if (!isQuick && cli === '') {
    console.log(
      'No app CLI: no claude.exe under ' +
        '%LOCALAPPDATA%/Claude-Data/*/claude-code/*/*/ (or set ' +
        'TIDEPOOL_APP_CLI). plugin validate and plugin test are skipped.',
    );
  } else if (cli !== '') {
    console.log(`app CLI: ${cli}`);
  }
  const outcomes = [];
  for (const [name, check] of checks) {
    const started = Date.now();
    const needsCli = appChecks.some(([appName]) => appName === name);
    let outcome;
    if (needsCli && cli === '') {
      outcome = {status: SKIP, problems: ['skipped: no app CLI'], tail: ''};
    } else {
      try {
        outcome = await check();
      } catch (error) {
        outcome = {
          status: FAIL,
          problems: [String(error.stack ?? error)],
          tail: '',
        };
      }
    }
    printOutcome(name, outcome, (Date.now() - started) / 1000);
    outcomes.push(outcome.status);
  }
  const after = workingTreeHash();
  const failed = outcomes.filter(status => status === FAIL).length;
  const skipped = outcomes.filter(status => status === SKIP).length;
  if (before !== after) {
    console.log(
      `The tree changed while the checks ran (${before} -> ${after}): ` +
        'no stamp written; run the check again.',
    );
  }
  const isWhole = failed === 0 && skipped === 0 && !isQuick && before === after;
  if (isWhole) {
    writeFileSync(STAMP, `${after}\n`);
    console.log(
      `All checks passed. Stamp ${after} written for the commit guard.`,
    );
  } else if (isQuick && failed === 0) {
    console.log(
      'The quick checks passed. The stamp is left as it was: a commit needs the full check.',
    );
  } else {
    rmSync(STAMP, {force: true});
    console.log(
      `Not all checks passed (${failed} failed, ${skipped} skipped): ` +
        'no stamp, a commit is refused.',
    );
  }
  const isGood =
    failed === 0 &&
    before === after &&
    (skipped === 0 || mayBeSkipped || isQuick);
  process.exitCode = isGood ? 0 : 1;
}

main().catch(error => {
  console.error(error.stack ?? String(error));
  process.exitCode = 1;
});
