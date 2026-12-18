import {spawnSync} from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {
  basename,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import {fileURLToPath} from 'node:url';

export const TIDEPOOL = fileURLToPath(new URL('../../', import.meta.url));
export const REPO = resolve(TIDEPOOL, '..');
export const STAMP = join(TIDEPOOL, 'tools', 'harness', '.check-stamp');
export const STAGE_SHADER = 'src/adapter/claude/stage_shader.ts';
export const APP_CLI_ROOT = join(
  process.env.LOCALAPPDATA ??
    join(process.env.USERPROFILE ?? '', 'AppData', 'Local'),
  'Claude-Data',
);
export const VERSION_PLACES = [
  {file: 'package.json', read: json => json.version},
  {file: 'package-lock.json', read: json => json.version},
  {file: 'package-lock.json', read: json => json.packages?.['']?.version},
  {file: '.claude-plugin/plugin.json', read: json => json.version},
];
export const STORE_KEYS = ['save', 'backups', 'backdrop', 'watch'];
export const SAVE_KEYS = ['st', 'lang'];
export const POOL_KEYS = [
  'life',
  'counts',
  'level',
  'pearls',
  'springs',
  'habs',
];

export function git(args, options = {}) {
  const run = spawnSync('git', args, {
    cwd: options.cwd ?? REPO,
    env: {...process.env, ...options.env},
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    code: run.status ?? 1,
    out: run.stdout ?? '',
    err: (run.stderr ?? '') + (run.error ? String(run.error) : ''),
  };
}

export function gitLines(args, options) {
  return git(args, options)
    .out.split('\n')
    .map(line => line.trim())
    .filter(line => line !== '');
}

export function workingTreeHash() {
  const index = git(['rev-parse', '--git-path', 'index']).out.trim();
  const copy = join(tmpdir(), `tidepool-check-index-${process.pid}`);
  try {
    const indexPath = resolve(REPO, index);
    if (existsSync(indexPath)) {
      copyFileSync(indexPath, copy);
    }
    const env = {GIT_INDEX_FILE: copy};
    const added = git(['add', '-A', '--', '.'], {env});
    if (added.code !== 0) {
      throw new Error(`git add into a spare index failed: ${added.err}`);
    }
    const tree = git(['write-tree'], {env});
    if (tree.code !== 0) {
      throw new Error(`git write-tree failed: ${tree.err}`);
    }
    return tree.out.trim();
  } finally {
    rmSync(copy, {force: true});
  }
}

export function treeTheCommitWouldRecord(stagings, commitsAllTracked) {
  const index = git(['rev-parse', '--git-path', 'index']).out.trim();
  const copy = join(tmpdir(), `tidepool-commit-index-${process.pid}`);
  try {
    const indexPath = resolve(REPO, index);
    if (existsSync(indexPath)) {
      copyFileSync(indexPath, copy);
    }
    const env = {GIT_INDEX_FILE: copy};
    for (const staging of stagings) {
      const added = git(['add', ...staging.args], {
        env,
        cwd: staging.directory,
      });
      if (added.code !== 0) {
        throw new Error(
          `git add ${staging.args.join(' ')} failed: ${added.err}`,
        );
      }
    }
    if (commitsAllTracked) {
      git(['add', '-u', '--', '.'], {env});
    }
    const tree = git(['write-tree'], {env});
    if (tree.code !== 0) {
      throw new Error(`git write-tree failed: ${tree.err}`);
    }
    return tree.out.trim();
  } finally {
    rmSync(copy, {force: true});
  }
}

export const CRLF_FILES = join(TIDEPOOL, 'tools', 'harness', 'crlf_files.json');

export function isCheckedOutWithCrlf() {
  return git(['config', '--get', 'core.autocrlf']).out.trim() === 'true';
}

export function crlfFiles() {
  if (!isCheckedOutWithCrlf()) {
    return new Set();
  }
  return new Set(JSON.parse(readFileSync(CRLF_FILES, 'utf8')));
}

export function endingsOf(buffer) {
  if (buffer.includes(0)) {
    return 'binary';
  }
  let crlf = 0;
  let lf = 0;
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] === 10) {
      if (i > 0 && buffer[i - 1] === 13) {
        crlf++;
      } else {
        lf++;
      }
    }
  }
  if (crlf > 0 && lf > 0) {
    return 'mixed';
  }
  return crlf > 0 ? 'crlf' : 'lf';
}

export function lineEndingProblem(path, ending, keptCrlf = crlfFiles()) {
  const name = repoRelative(path);
  if (ending === 'mixed') {
    return `${name}: the working copy mixes CRLF and LF (keep the file's own ending)`;
  }
  if (keptCrlf.has(name) && ending !== 'crlf') {
    return (
      `${name}: was CRLF and is now ${ending.toUpperCase()} (keep the file's ` +
      'own ending; tools/harness/crlf_files.json lists the CRLF files)'
    );
  }
  if (!keptCrlf.has(name) && ending === 'crlf') {
    return (
      `${name}: is now CRLF but is not in tools/harness/crlf_files.json ` +
      '(write it LF, or add it to the list if CRLF is meant)'
    );
  }
  return '';
}

export function readStamp() {
  if (!existsSync(STAMP)) {
    return '';
  }
  return readFileSync(STAMP, 'utf8').trim();
}

function numericVersionOf(name) {
  return name.split('.').map(part => Number(part) || 0);
}

function byVersion(a, b) {
  const left = numericVersionOf(a);
  const right = numericVersionOf(b);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

function foldersIn(folder) {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name);
}

export function findAppCli() {
  if (process.env.TIDEPOOL_APP_CLI) {
    return existsSync(process.env.TIDEPOOL_APP_CLI)
      ? process.env.TIDEPOOL_APP_CLI
      : '';
  }
  const found = [];
  for (const install of foldersIn(APP_CLI_ROOT)) {
    const codeFolder = join(APP_CLI_ROOT, install, 'claude-code');
    for (const version of foldersIn(codeFolder)) {
      for (const build of foldersIn(join(codeFolder, version))) {
        const program = join(codeFolder, version, build, 'claude.exe');
        if (existsSync(program)) {
          found.push({version, program});
        }
      }
    }
  }
  found.sort((a, b) => byVersion(a.version, b.version));
  return found.at(-1)?.program ?? '';
}

export function findTypesFile() {
  if (process.env.TIDEPOOL_TYPES) {
    return existsSync(process.env.TIDEPOOL_TYPES)
      ? process.env.TIDEPOOL_TYPES
      : '';
  }
  const skills = join(tmpdir(), 'claude', 'bundled-skills');
  const found = [];
  for (const version of foldersIn(skills)) {
    for (const build of foldersIn(join(skills, version))) {
      const file = join(
        skills,
        version,
        build,
        'plugin-authoring',
        'types',
        'claude-code.d.ts',
      );
      if (existsSync(file)) {
        found.push({version, file});
      }
    }
  }
  found.sort((a, b) => byVersion(a.version, b.version));
  return found.at(-1)?.file ?? '';
}

export function isInside(folder, path) {
  const way = relative(resolve(folder), resolve(path));
  return way === '' || (!way.startsWith('..') && !isAbsolute(way));
}

export function repoRelative(path) {
  return relative(REPO, resolve(REPO, path)).split(sep).join('/');
}

export function isClaudeScratch(path) {
  const parts = repoRelative(path).split('/');
  const at = parts.indexOf('.claude');
  if (at === -1) {
    return false;
  }
  const below = parts.slice(at + 1);
  if (below.length === 1 && below[0] === 'settings.json') {
    return false;
  }
  return below[0] !== 'skills';
}

export function isMakeColors(path) {
  return /(^|\/)tidepool\/hooks\/make-colors\.(js|d\.ts)$/.test(
    repoRelative(path),
  );
}

export function isCheckStamp(path) {
  return repoRelative(path).endsWith('tools/harness/.check-stamp');
}

function isSaveShaped(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  const holdsAll = wanted => wanted.every(key => keys.includes(key));
  const storeKeysHeld = STORE_KEYS.filter(key => keys.includes(key)).length;
  return (
    storeKeysHeld >= 2 ||
    holdsAll(SAVE_KEYS) ||
    holdsAll(POOL_KEYS) ||
    isSaveShaped(value.save) ||
    isSaveShaped(value.st)
  );
}

function decodedSave(text) {
  const bare = text.replace(/\s+/g, '');
  if (bare.length < 64 || !/^[A-Za-z0-9+/]+=*$/.test(bare)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(bare, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

export function isOwnerSaveName(path) {
  const name = basename(path).toLowerCase();
  if (name.startsWith('little-tide-pool_')) {
    return true;
  }
  const isDataFile = ['.json', '.txt', '.sav'].includes(extname(name));
  return isDataFile && /(save|backup)/.test(name);
}

export function isOwnerSaveContent(text) {
  try {
    if (isSaveShaped(JSON.parse(text))) {
      return true;
    }
  } catch {
    const decoded = decodedSave(text);
    return decoded !== null && isSaveShaped(decoded);
  }
  return false;
}

export function ownerSaveReason(path, text) {
  if (isOwnerSaveName(path)) {
    return "named like an owner's save";
  }
  if (
    text !== null &&
    text.length < 8 * 1024 * 1024 &&
    isOwnerSaveContent(text)
  ) {
    return "shaped like an owner's save (the store's keys)";
  }
  return '';
}

export function forbiddenReason(path, text) {
  if (isClaudeScratch(path)) {
    return '.claude scratch (only .claude/settings.json and .claude/skills/ belong in the repo)';
  }
  if (isMakeColors(path)) {
    return 'hooks/make-colors.* is never touched';
  }
  if (isCheckStamp(path)) {
    return 'the check stamp is local';
  }
  return ownerSaveReason(path, text);
}

export function stagedText(path) {
  const shown = git(['show', `:${repoRelative(path)}`]);
  return shown.code === 0 ? shown.out : null;
}

export function workingText(path) {
  const full = resolve(REPO, path);
  try {
    return readFileSync(full, 'utf8');
  } catch {
    return null;
  }
}

export function stagedPaths() {
  return gitLines(['diff', '--cached', '--name-only', '--diff-filter=ACMRT']);
}

export function changedAndUntrackedPaths() {
  const changed = gitLines(['diff', '--name-only', '--diff-filter=ACMRT']);
  const untracked = gitLines(['ls-files', '--others', '--exclude-standard']);
  return [...changed, ...untracked];
}

export function forbiddenAmong(paths, textOf) {
  const found = [];
  for (const path of new Set(paths)) {
    const reason = forbiddenReason(path, textOf(path));
    if (reason !== '') {
      found.push(`${path}: ${reason}`);
    }
  }
  return found;
}

export async function readHookInput() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text.trim() === '' ? {} : JSON.parse(text);
}

export function pathVariantsOf(folder) {
  const forward = resolve(folder).split(sep).join('/');
  const variants = new Set([forward, resolve(folder)]);
  const drive = /^([A-Za-z]):\/(.*)$/.exec(forward);
  if (drive) {
    variants.add(`/${drive[1].toLowerCase()}/${drive[2]}`);
    variants.add(`/${drive[1].toUpperCase()}/${drive[2]}`);
  }
  return [...variants];
}

export function toNativePath(path) {
  const drive = /^\/([A-Za-z])(\/.*)?$/.exec(path);
  if (drive) {
    return `${drive[1].toUpperCase()}:${drive[2] ?? '/'}`;
  }
  return path;
}
