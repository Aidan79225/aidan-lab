import {existsSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join, relative, resolve, sep} from 'node:path';

import {REPO, git, isInside, toNativePath} from './repo.js';

const SEPARATOR = /[;&|\n]/;
const OPTION_VALUE = String.raw`(?:"[^"]*"|'[^']*'|[^\s"';&|])+`;
const GIT_PROGRAM = String.raw`(?:["'](?:[^"'\n]*[\\/])?|(?:[^\s;&|'"(\`{]*[\\/])?)git(?:\.exe)?["']?`;
const GIT_INVOCATION = new RegExp(
  String.raw`(?:^|[\s;&|(\`{]|\$\()` +
    GIT_PROGRAM +
    String.raw`((?:\s+(?:-c\s+${OPTION_VALUE}|-C\s+${OPTION_VALUE}|--[a-z-]+(?:=${OPTION_VALUE})?|-[a-zA-Z]))*)\s+([a-z][\w-]*)`,
  'g',
);
const ELSEWHERE = new RegExp(String.raw`-C\s+(${OPTION_VALUE})`);
const INLINE_SETTING = new RegExp(String.raw`-c\s+(${OPTION_VALUE})`, 'g');
const HEREDOC =
  /<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
const SHELL_READING_STDIN =
  /(?:^|[\s;&|(])(?:bash|sh|zsh|dash|powershell|pwsh)(?:\.exe)?(?:\s+-[a-zA-Z]+)*\s*$/;
const SIMPLE_COMMAND =
  /(^|[;&|\n(]\s*)([^\s;&|'"()]+)((?:[ \t]+(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\s;&|]+))*)/g;
const QUOTED = /"(?:[^"\\]|\\.)*"|'[^']*'/g;
const PRINTERS = new Set(['echo', 'printf', 'write-output', 'write-host']);
const RUNS_ITS_ARGUMENTS = new Set([
  'git',
  'cd',
  'pushd',
  'set-location',
  'sl',
  'bash',
  'sh',
  'zsh',
  'dash',
  'pwsh',
  'powershell',
  'cmd',
  'eval',
  'exec',
  'env',
  'sudo',
  'xargs',
  'time',
  'nohup',
  'command',
  'invoke-expression',
  'iex',
  'start-process',
]);

function programNameOf(word) {
  return word
    .split(/[\\/]/)
    .at(-1)
    .toLowerCase()
    .replace(/\.exe$/, '');
}

function withoutQuotedMentions(all, before, program, args) {
  const name = programNameOf(program);
  if (PRINTERS.has(name)) {
    return before + program;
  }
  if (RUNS_ITS_ARGUMENTS.has(name) || /=/.test(program)) {
    return all;
  }
  return before + program + args.replace(QUOTED, "''");
}
const FIND_DELETE = /(?:^|[\s;&|(])find\s+([^;&|\n]*)/g;
const CD =
  /(?:^|[;&|(\n]\s*)(?:cd|Set-Location|sl|pushd)\s+("[^"]*"|'[^']*'|[^\s;&|]+)/g;
const BASH_REMOVE =
  /(?:^|[\s;&|(`]|\$\()(?:sudo\s+)?rm(?:\.exe)?\s+([^;&|\n]*)/g;
const POWERSHELL_REMOVE =
  /(?:^|[\s;|({])(?:Remove-Item|rm|ri|del|erase|rd|rmdir)\s+([^;|\n]*)/gi;
const SAFE_STASH = new Set(['list', 'show']);

export function scratchRoot() {
  return join(tmpdir(), 'claude', 's');
}

export function isUnderScratchpad(path) {
  const way = relative(scratchRoot(), path).split(sep);
  return (
    !way[0].startsWith('..') &&
    way.length >= 3 &&
    way[1] === 'scratchpad' &&
    way[2] !== ''
  );
}

export function wordsOf(text) {
  const words = [];
  const pattern = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  for (const match of text.matchAll(pattern)) {
    words.push(match[1] ?? match[2] ?? match[3]);
  }
  return words;
}

function assignmentsIn(command) {
  const values = {};
  const bash =
    /(?:^|[\s;&|(])([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|[^\s;&|]*)/g;
  for (const match of command.matchAll(bash)) {
    values[match[1]] = wordsOf(match[2])[0] ?? '';
  }
  const powershell = /\$([A-Za-z_][A-Za-z0-9_]*)\s*=\s*("[^"]*"|'[^']*')/g;
  for (const match of command.matchAll(powershell)) {
    values[match[1]] = wordsOf(match[2])[0] ?? '';
  }
  return values;
}

function expanded(word, values) {
  const named = name => values[name] ?? process.env[name];
  let text = word.replace(/^~(?=$|[\\/])/, homedir());
  text = text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (all, name) =>
    named(name) === undefined ? all : named(name),
  );
  text = text.replace(/\$env:([A-Za-z_][A-Za-z0-9_]*)/gi, (all, name) =>
    named(name) === undefined ? all : named(name),
  );
  text = text.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (all, name) =>
    named(name) === undefined ? all : named(name),
  );
  return text;
}

export function resolvedPath(word, from, values) {
  const text = expanded(word, values);
  if (/[$`]/.test(text)) {
    return null;
  }
  const beforeGlob = text.split(/[*?[]/)[0];
  const solid =
    beforeGlob === text ? text : beforeGlob.replace(/[^\\/]*$/, '') || '.';
  return resolve(from, toNativePath(solid));
}

function directoryAt(command, index, cwd, values) {
  let directory = cwd;
  for (const match of command.matchAll(CD)) {
    if (match.index >= index) {
      break;
    }
    const target = resolvedPath(wordsOf(match[1])[0] ?? '', directory, values);
    directory = target ?? directory;
  }
  return directory;
}

export function withoutMentions(command) {
  const withoutBodies = command.replace(
    HEREDOC,
    (all, quote, word, after, body, offset) => {
      const lineStart = command.lastIndexOf('\n', offset) + 1;
      const owner = command.slice(lineStart, offset).split(/[;&|]/).at(-1);
      return SHELL_READING_STDIN.test(owner)
        ? all
        : all.replace(body, () => '');
    },
  );
  return withoutBodies.replace(SIMPLE_COMMAND, withoutQuotedMentions);
}

const configuredAliases = {value: null};

function aliasesOf(options) {
  if (configuredAliases.value === null) {
    configuredAliases.value = {};
    const listed = git(['config', '--get-regexp', '^alias\\.']).out;
    for (const line of listed.split('\n')) {
      const match = /^alias\.(\S+)\s+(.*)$/.exec(line.trim());
      if (match) {
        configuredAliases.value[match[1]] = match[2];
      }
    }
  }
  const aliases = {...configuredAliases.value};
  for (const match of options.matchAll(INLINE_SETTING)) {
    const setting = /^alias\.([\w-]+)=([\s\S]*)$/.exec(
      wordsOf(match[1]).join(''),
    );
    if (setting) {
      aliases[setting[1]] = setting[2];
    }
  }
  return aliases;
}

function expandedAlias(subcommand, rest, aliases, depth = 0) {
  const meaning = aliases[subcommand];
  if (meaning === undefined || depth > 5) {
    return [{subcommand, rest}];
  }
  if (meaning.startsWith('!')) {
    return [...withoutMentions(meaning.slice(1)).matchAll(GIT_INVOCATION)].map(
      match => ({subcommand: match[2], rest: match[0] + ' ' + rest}),
    );
  }
  const [first, ...more] = wordsOf(meaning);
  return expandedAlias(first, [...more, rest].join(' '), aliases, depth + 1);
}

export function gitInvocations(command, cwd) {
  const values = assignmentsIn(command);
  const read = withoutMentions(command);
  const found = [];
  for (const match of read.matchAll(GIT_INVOCATION)) {
    const options = match[1] ?? '';
    const end = match.index + match[0].length;
    const rest = read.slice(end).split(SEPARATOR)[0];
    let directory = directoryAt(read, match.index, cwd, values);
    const elsewhere = ELSEWHERE.exec(options);
    if (elsewhere) {
      directory =
        resolvedPath(wordsOf(elsewhere[1]).join(''), directory, values) ??
        directory;
    }
    for (const meant of expandedAlias(match[2], rest, aliasesOf(options))) {
      found.push({...meant, directory});
    }
  }
  return found;
}

export function mentionsFolder(command, folder) {
  const lower = command.toLowerCase().replace(/\\\\/g, '\\');
  const forward = resolve(folder).split(sep).join('/');
  const variants = [forward, resolve(folder)];
  const drive = /^([A-Za-z]):\/(.*)$/.exec(forward);
  if (drive) {
    variants.push(`/${drive[1]}/${drive[2]}`);
  }
  return variants.some(variant => lower.includes(variant.toLowerCase()));
}

function concernsRepo(invocation, command) {
  return isInside(REPO, invocation.directory) || mentionsFolder(command, REPO);
}

export function repoGitInvocations(command, cwd, subcommand) {
  return gitInvocations(command, cwd).filter(
    invocation =>
      invocation.subcommand === subcommand && concernsRepo(invocation, command),
  );
}

export function isRepoCommit(command, cwd) {
  return repoGitInvocations(command, cwd, 'commit').length > 0;
}

export function isRepoPush(command, cwd) {
  return repoGitInvocations(command, cwd, 'push').length > 0;
}

export function commitsAllTracked(command, cwd) {
  return repoGitInvocations(command, cwd, 'commit').some(commit =>
    /(^|\s)(-a|--all|-[a-zA-Z]*a[a-zA-Z]*)(\s|$)/.test(commit.rest),
  );
}

export function stagingBeforeCommitting(command, cwd) {
  return repoGitInvocations(command, cwd, 'add').map(add => ({
    directory: add.directory,
    args: wordsOf(add.rest),
  }));
}

export function addsBeforeCommitting(command, cwd) {
  return (
    stagingBeforeCommitting(command, cwd).length > 0 ||
    commitsAllTracked(command, cwd)
  );
}

export function commitMessageFiles(command, cwd) {
  const files = [];
  for (const commit of repoGitInvocations(command, cwd, 'commit')) {
    const words = wordsOf(commit.rest);
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const given = /^--file=(.+)$/.exec(word);
      if (given) {
        files.push(resolve(commit.directory, toNativePath(given[1])));
      } else if ((word === '-F' || word === '--file') && words[i + 1]) {
        if (words[i + 1] !== '-') {
          files.push(resolve(commit.directory, toNativePath(words[i + 1])));
        }
        i++;
      }
    }
  }
  return files;
}

function isRecursiveFlag(word, isPowerShell) {
  if (isPowerShell) {
    return /^-r(e(c(u(r(s(e)?)?)?)?)?)?$/i.test(word);
  }
  return word === '--recursive' || /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(word);
}

function removalsIn(command, isPowerShell) {
  const pattern = isPowerShell ? POWERSHELL_REMOVE : BASH_REMOVE;
  const removals = [];
  for (const match of command.matchAll(pattern)) {
    const words = wordsOf(match[1]);
    if (!words.some(word => isRecursiveFlag(word, isPowerShell))) {
      continue;
    }
    const targets = [];
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      if (/^-(Path|LiteralPath)$/i.test(word) && words[i + 1]) {
        targets.push(words[i + 1]);
        i++;
      } else if (!word.startsWith('-') && !/^[<>]/.test(word)) {
        targets.push(word);
      }
    }
    removals.push({index: match.index, targets});
  }
  for (const match of command.matchAll(FIND_DELETE)) {
    const words = wordsOf(match[1]);
    const deletes =
      words.includes('-delete') ||
      words.some(
        (word, i) =>
          /^-exec(dir)?$/.test(word) && /^(rm|rmdir)$/.test(words[i + 1] ?? ''),
      );
    if (!deletes) {
      continue;
    }
    const firstOption = words.findIndex(word => /^[-(!]/.test(word));
    const roots = words.slice(
      0,
      firstOption === -1 ? words.length : firstOption,
    );
    removals.push({index: match.index, targets: roots.length ? roots : ['.']});
  }
  return removals;
}

const PIPED_IN = '$PIPED_IN';

function isFedTargets(command, index) {
  const before = command.slice(0, index + 1);
  return /\|\s*$|\bxargs(\s+-\S+)*\s+$/.test(before);
}

function refusedRemovalTargets(command, cwd, isPowerShell) {
  const values = assignmentsIn(command);
  const refused = [];
  for (const removal of removalsIn(command, isPowerShell)) {
    const directory = directoryAt(command, removal.index, cwd, values);
    const targets =
      removal.targets.length > 0 || !isFedTargets(command, removal.index)
        ? removal.targets
        : [PIPED_IN];
    for (const target of targets) {
      const path = resolvedPath(target, directory, values);
      if (path !== null && isUnderScratchpad(path)) {
        continue;
      }
      const isRepoTarget =
        path === null
          ? isInside(REPO, directory) || mentionsFolder(command, REPO)
          : isInside(REPO, path);
      if (isRepoTarget) {
        refused.push(
          path === null
            ? `${target === PIPED_IN ? 'what comes down the pipe' : target} (cannot be read as a plain path)`
            : `${target} (${path})`,
        );
      }
    }
  }
  return refused;
}

function discardsWorkingFiles(words, directory) {
  if (
    words.includes('--') ||
    words.includes('-f') ||
    words.includes('--force')
  ) {
    return true;
  }
  const isCreating = words.some(word => /^-[bB]$|^--orphan$/.test(word));
  if (isCreating) {
    return false;
  }
  return words
    .filter(word => !word.startsWith('-'))
    .some(
      word =>
        word === '.' ||
        /[*?]/.test(word) ||
        existsSync(resolve(directory, toNativePath(word))),
    );
}

function restoresWorkingFiles(words) {
  const staged = words.includes('--staged') || words.includes('-S');
  const worktree = words.includes('--worktree') || words.includes('-W');
  return !staged || worktree;
}

export function destructiveProblems(command, cwd, isPowerShell) {
  const problems = [];
  const targets = refusedRemovalTargets(command, cwd, isPowerShell);
  if (targets.length > 0) {
    problems.push(
      `a recursive remove of ${targets.join(', ')} inside this repository`,
    );
  }
  for (const invocation of gitInvocations(command, cwd)) {
    if (!concernsRepo(invocation, command)) {
      continue;
    }
    const words = wordsOf(invocation.rest);
    if (invocation.subcommand === 'clean') {
      problems.push('git clean in this repository');
    }
    if (invocation.subcommand === 'reset' && words.includes('--hard')) {
      problems.push('git reset --hard in this repository');
    }
    if (
      invocation.subcommand === 'checkout' &&
      discardsWorkingFiles(words, invocation.directory)
    ) {
      problems.push(
        'git checkout of files in this repository (it throws away their changes)',
      );
    }
    if (invocation.subcommand === 'restore' && restoresWorkingFiles(words)) {
      problems.push(
        'git restore of working files in this repository (it throws away their changes)',
      );
    }
    if (invocation.subcommand === 'stash' && !SAFE_STASH.has(words[0])) {
      problems.push(
        `git stash${words[0] ? ' ' + words[0] : ''} in this repository`,
      );
    }
  }
  return problems;
}
