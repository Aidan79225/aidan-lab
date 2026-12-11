import {isRepoPush} from './commands.js';
import {readHookInput} from './repo.js';

async function main() {
  const input = await readHookInput();
  const command = String(input.tool_input?.command ?? '');
  if (!isRepoPush(command, input.cwd ?? process.cwd())) {
    return;
  }
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason:
          'A push publishes to GitHub. The owner says yes to every push: ' +
          'ask first, in Traditional Chinese, and push only on a yes.',
      },
    }),
  );
}

main().catch(() => undefined);
