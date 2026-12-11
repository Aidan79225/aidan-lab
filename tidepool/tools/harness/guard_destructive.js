import {destructiveProblems} from './commands.js';
import {readHookInput} from './repo.js';

async function main() {
  const input = await readHookInput();
  const command = String(input.tool_input?.command ?? '');
  const isPowerShell = input.tool_name === 'PowerShell';
  const problems = destructiveProblems(
    command,
    input.cwd ?? process.cwd(),
    isPowerShell,
  );
  if (problems.length === 0) {
    return;
  }
  process.stderr.write(
    'Refused: ' +
      problems.join('; ') +
      ". This repository holds the owner's work: no recursive remove, " +
      'git clean, git reset --hard or git stash here. Scratch goes under ' +
      "the session's scratchpad, which may be removed freely; to undo a " +
      'change to a file, edit it back.\n',
  );
  process.exit(2);
}

main().catch(() => undefined);
