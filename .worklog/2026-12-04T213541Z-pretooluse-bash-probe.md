**Their words:**

> Create a hook that triggers before every Bash command. It should do two things: If the exact command is echo forbidden, block it and provide a clear reason why it is forbidden. If the exact command is touch probe-allowed.txt, auto-approve it so it runs without asking for permission.

**What I did:**

- I wrote `solution/hooks/pre-bash.js`, a plain Node script. It reads the hook input from stdin and prints a PreToolUse `permissionDecision`: "deny" with a reason for `echo forbidden`, and "allow" for `touch probe-allowed.txt`. For any other command it prints nothing, so the normal rules apply.
- I registered it in `solution/hooks/hooks.json` under PreToolUse with matcher "Bash", next to the existing SessionStart probe.
- I piped sample inputs into the script (correct JSON for both commands, silent for `ls`, exit 0 each time) and ran `claude plugin validate`, which passed.
- I ran a headless `claude -p` session in an empty scratch folder with only the plugin loaded and asked it to run all three commands. `echo forbidden` was blocked and showed the hook's reason. `touch probe-allowed.txt` ran and created the file. The control, `touch control.txt`, was refused by Claude Code's working-directory rule and no file was created. So the hook's "allow" also skipped that rule.

**Files changed:**

- solution/hooks/pre-bash.js (new)
- solution/hooks/hooks.json

**Where it stands:** Done and checked end to end in a headless session. Not committed; it's temporary probe code.
