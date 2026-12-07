**Their words:**

[pasted: their request for the SessionStart message, about 7 lines. They lost a day and have two evenings left, and the secret filter passed their manual review. The message should have Claude record decisions, rules, corrections and temporary instructions with said-once add without being reminded: which source kind to use, their exact words, a folder limit, an end time, replace for an existing rule, never a secret's value, and the full command path in case said-once isn't on PATH. A line in CLAUDE.md that the person contradicts should be replaced, and the message must stay short. "Give me a short plan with options, then build it."]

**What I did:**

- I read the hooks, the CLI and their tests. I found two problems. pre-bash.js only auto-approves commands that start with the bare word `said-once`, so a full-path call would get a permission prompt. Nothing in said-once touches CLAUDE.md.
- I wrote a plan with two options for each problem, and they approved the recommended ones.
- solution/hooks/session-start.js now prints a message of about 1,100 characters. It tells Claude to record without being asked, with --source=instruction and their exact words, --paths, --ends, replace for an existing rule, failed-command as the other source, and no secret values. It gives the plugin's own full path, shell-quoted, as the fallback.
- solution/hooks/pre-bash.js now treats a command that starts with that full path (quoted or plain) as `said-once …`. It goes through the same strict check and is still rewritten to our own file.
- solution/bin/said-once has a new flag, `--replaces-claude-md='the line'`, on add and replace. It looks in CLAUDE.md and .claude/CLAUDE.md, ignoring a list marker. If the line isn't there, it refuses before writing anything. Otherwise it writes the rule, removes every copy of the line and records it in the rule's Replaces field. Flag names can now contain hyphens. This differs from the plan in one way: the plan said to refuse a line that appears twice, and I remove every copy instead, because a copy left behind would still contradict the rule.
- Tests: new cases in said-once.test.js and pre-bash.test.js, and a new session-start.test.js that checks the path and a length cap. All five test files pass. ./check fails only on the README, as before.
- I ran two headless sessions through ./try-plugin -p in a scratch git project whose CLAUDE.md said "Use npm". The prompt asked a question and mentioned pnpm and src/legacy in passing. The first run recorded both rules on its own (exact words, src/legacy/** paths, Friday as the end) but left the npm line in CLAUDE.md. Its transcript showed it never tried the flag. I reworded that line of the message to "check CLAUDE.md first, each time". The second run also removed the npm line and recorded it in the pnpm rule. Neither run hit a permission refusal.

**Files changed:**

- solution/hooks/session-start.js
- solution/hooks/session-start.test.js (new)
- solution/hooks/pre-bash.js
- solution/hooks/pre-bash.test.js
- solution/bin/said-once
- solution/bin/said-once.test.js

**Where it stands:**

Done and tested, not committed. Each case was tried once in a live session, so how reliably Claude spots a contradiction isn't measured. Lines inside `<!-- DO NOT EDIT -->` blocks are not protected from --replaces-claude-md, and subfolder CLAUDE.md files and CLAUDE.local.md are not looked at.
