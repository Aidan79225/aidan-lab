import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

import {
  destructiveProblems,
  isRepoCommit,
  isRepoPush,
  scratchRoot,
} from './commands.js';
import {REPO, TIDEPOOL} from './repo.js';

const SCRATCH = join(scratchRoot(), '1', 'scratchpad', 'work').replace(
  /\\/g,
  '/',
);
const ELSEWHERE = scratchRoot();
const BASH = 'Bash';
const POWERSHELL = 'PowerShell';

const COMMITS = [
  ['git commit -m x', true],
  ['"git" commit -m x', true],
  ['/mingw64/bin/git commit -m x', true],
  ['"C:/Program Files/Git/bin/git.exe" commit -m x', true],
  ["bash -c 'git commit -m x'", true],
  ['git -c user.name="A B" commit -m x', true],
  ['git -c alias.x=commit x -m x', true],
  ["git -c 'alias.y=!git commit' y -m x", true],
  ['git status', false],
  ["cat > a.txt <<'EOF'\ngit commit -m x\nEOF", false],
  ['echo "never git commit here"', false],
  ['bash <<EOF\ngit commit -m x\nEOF', true],
  ['node -e "run(\'git commit -m x\')"', false],
];

const PUSHES = [
  ['git push origin main', true],
  ['"git" push', true],
  ['/usr/bin/git push', true],
  ['git -c user.name="A B" push', true],
  ['git -c alias.p=push p', true],
  ['git log', false],
];

const PUSHES_FROM_ELSEWHERE = [
  [`cd "${REPO.replace(/\\/g, '/')}" && git push`, true],
  ['git push', false],
];

const DESTRUCTIVE = [
  [BASH, TIDEPOOL, 'rm -rf src', true],
  [BASH, TIDEPOOL, `rm -rf ${SCRATCH}/tmp`, false],
  [BASH, REPO, 'git stash', true],
  [BASH, REPO, 'git -c user.name="A B" stash', true],
  [BASH, REPO, 'git stash list', false],
  [BASH, REPO, 'git reset --hard', true],
  [BASH, REPO, 'git clean -fdx', true],
  [BASH, TIDEPOOL, 'git checkout -- .', true],
  [BASH, TIDEPOOL, 'git checkout src/domain/sim.js', true],
  [BASH, TIDEPOOL, 'git checkout -f main', true],
  [BASH, TIDEPOOL, 'git checkout -b topic', false],
  [BASH, TIDEPOOL, 'git restore .', true],
  [BASH, TIDEPOOL, 'git restore --staged src/domain/sim.js', false],
  [BASH, TIDEPOOL, 'git restore --staged --worktree .', true],
  [BASH, TIDEPOOL, 'find . -name "*.tmp" -delete', true],
  [BASH, TIDEPOOL, 'find src -exec rm {} +', true],
  [BASH, TIDEPOOL, `find ${SCRATCH} -delete`, false],
  [BASH, TIDEPOOL, 'find src -name "*.js"', false],
  [BASH, TIDEPOOL, 'ls src | xargs rm -rf', true],
  [POWERSHELL, TIDEPOOL, 'Get-ChildItem src | Remove-Item -Recurse', true],
  [POWERSHELL, TIDEPOOL, 'Remove-Item -Recurse .\\_emu', true],
  [BASH, TIDEPOOL, 'echo "do not git clean"', false],
  [BASH, TIDEPOOL, 'npm test', false],
];

const COMMIT_MESSAGES = [
  ['Tide pool 0.6.5: a haiku-like pool', false],
  ['Tide pool 0.6.5: a fable of the tide', false],
  ['Tide pool 0.6.5: written with Sonnet', true],
  ['Tide pool 0.6.5: by claude-opus-4', true],
  ['Tide pool 0.6.5: by opus 4.1', true],
  ['Tide pool 0.6.5: a pool\n\nCo-Authored-By: someone', true],
];

function commitGuardSays(message) {
  const run = spawnSync(
    process.execPath,
    [join(TIDEPOOL, 'tools/harness/guard_commit.js')],
    {
      input: JSON.stringify({
        cwd: REPO,
        tool_name: BASH,
        tool_input: {command: `git commit -m ${JSON.stringify(message)}`},
      }),
      encoding: 'utf8',
    },
  );
  return run.stderr;
}

function main() {
  const failures = [];
  const expect = (name, actual, wanted) => {
    try {
      assert.equal(actual, wanted);
    } catch {
      failures.push(`${name}: got ${actual}, wanted ${wanted}`);
    }
  };
  for (const [command, wanted] of COMMITS) {
    expect(`commit seen in ${command}`, isRepoCommit(command, REPO), wanted);
  }
  for (const [command, wanted] of PUSHES) {
    expect(`push seen in ${command}`, isRepoPush(command, REPO), wanted);
  }
  for (const [command, wanted] of PUSHES_FROM_ELSEWHERE) {
    expect(
      `push seen from outside in ${command}`,
      isRepoPush(command, ELSEWHERE),
      wanted,
    );
  }
  for (const [tool, cwd, command, wanted] of DESTRUCTIVE) {
    const problems = destructiveProblems(command, cwd, tool === POWERSHELL);
    expect(`${tool} refuses ${command}`, problems.length > 0, wanted);
  }
  for (const [message, wanted] of COMMIT_MESSAGES) {
    const said = commitGuardSays(message);
    const refusedMessage = /names a model|carries an attribution/.test(said);
    expect(`message refused: ${message}`, refusedMessage, wanted);
  }
  const total =
    COMMITS.length +
    PUSHES.length +
    PUSHES_FROM_ELSEWHERE.length +
    DESTRUCTIVE.length +
    COMMIT_MESSAGES.length;
  for (const failure of failures) {
    console.log(`FAIL ${failure}`);
  }
  console.log(`${total - failures.length} pass, ${failures.length} fail`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

main();
