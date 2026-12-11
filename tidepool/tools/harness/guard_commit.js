import {readFileSync} from 'node:fs';

import {
  addsBeforeCommitting,
  commitMessageFiles,
  commitsAllTracked,
  isRepoCommit,
  stagingBeforeCommitting,
} from './commands.js';
import {
  changedAndUntrackedPaths,
  forbiddenAmong,
  readHookInput,
  readStamp,
  stagedPaths,
  stagedText,
  workingText,
  treeTheCommitWouldRecord,
  workingTreeHash,
} from './repo.js';

const MODEL_FAMILY = /\b(Opus|Sonnet|Haiku|Fable|OPUS|SONNET|HAIKU|FABLE)\b/;
const MODEL_ID =
  /\b(claude[- ](opus|sonnet|haiku|fable|\d)[\w.-]*|(opus|sonnet|haiku|fable)[- ]?\d[\w.-]*|claude-\d[\w.-]*|gpt-?\d[\w.-]*|chatgpt|gemini)\b/i;
const ATTRIBUTION = /co-authored-by|generated with/i;

function stampProblems(command, cwd) {
  const stamp = readStamp();
  const tree = workingTreeHash();
  const said = stamp === '' ? 'there is no stamp' : `the stamp is for ${stamp}`;
  if (stamp !== tree) {
    return [
      `npm run check has not passed on the tree as it stands (${said}, ` +
        `the tree is ${tree}): run npm run check in tidepool/ and commit ` +
        'once it passes',
    ];
  }
  const recorded = treeTheCommitWouldRecord(
    stagingBeforeCommitting(command, cwd),
    commitsAllTracked(command, cwd),
  );
  if (recorded === stamp) {
    return [];
  }
  return [
    `the commit would record a tree that was never checked (the index, ` +
      `after this command's own git add, is ${recorded}; the checked ` +
      `working tree is ${stamp}): stage everything (git add -A) or ` +
      'check what is staged',
  ];
}

function stagedProblems(command, cwd) {
  const found = forbiddenAmong(stagedPaths(), stagedText);
  if (addsBeforeCommitting(command, cwd)) {
    found.push(...forbiddenAmong(changedAndUntrackedPaths(), workingText));
  }
  return [...new Set(found)].map(line => `would commit ${line}`);
}

function messageProblems(command, cwd) {
  const texts = [command];
  for (const file of commitMessageFiles(command, cwd)) {
    try {
      texts.push(readFileSync(file, 'utf8'));
    } catch {
      texts.push('');
    }
  }
  const message = texts.join('\n');
  const problems = [];
  const model = MODEL_ID.exec(message) ?? MODEL_FAMILY.exec(message);
  if (model) {
    problems.push(`the message names a model ("${model[0]}")`);
  }
  const attribution = ATTRIBUTION.exec(message);
  if (attribution) {
    problems.push(
      `the message carries an attribution ("${attribution[0]}"): ` +
        'no Co-Authored-By, no "Generated with"',
    );
  }
  return problems;
}

function refuse(problems) {
  process.stderr.write(
    'The commit guard refused this commit:\n' +
      problems.map(problem => `- ${problem}`).join('\n') +
      '\n',
  );
  process.exit(2);
}

const seen = {isCommit: false};

async function main() {
  const input = await readHookInput();
  const command = String(input.tool_input?.command ?? '');
  const cwd = input.cwd ?? process.cwd();
  if (!isRepoCommit(command, cwd)) {
    return;
  }
  seen.isCommit = true;
  const problems = [
    ...messageProblems(command, cwd),
    ...stagedProblems(command, cwd),
    ...stampProblems(command, cwd),
  ];
  if (problems.length > 0) {
    refuse(problems);
  }
}

main().catch(error => {
  if (!seen.isCommit) {
    return;
  }
  refuse([
    `the guard itself failed (${error.message}); it refuses rather than ` +
      'let an unchecked commit through. Fix tools/harness/guard_commit.js',
  ]);
});
