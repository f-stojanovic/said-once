**Their words:**

The next step is to learn from mistakes. When a command fails and Claude figures out a working solution, the next time shouldn't fail in the same way. The tools are already there: --source=failed-command along with --command and --detail.

What's missing is the trigger. I want a hook on a failed Bash command that tells Claude: when you discover what works, note down the lesson. Not every failure teaches something; a failing test or an empty grep doesn't count. A real lesson comes when the fix reveals how the project actually works-whether it's a different command, a missed step, or an incorrect path.

As a safety measure, if commands fail during a session and no lesson gets recorded, the Stop hook sends Claude back one time to make a decision. This happens no more than once per session.

Nothing about the failure can be saved between sessions except for the lesson learned, since error messages might contain sensitive information. A brief plan with some options is needed, as I have limited time today.

**What I did:**
- I wrote a short plan with four options and my picks, and they approved it.
- I added a PostToolUseFailure hook on Bash that counts the failure and reminds Claude to record a lesson once the fix works. It never reads the command or the error.
- I added a Stop hook that sends Claude back once per session if commands failed and no failed-command rule was written since the first failure.
- The per-session state holds only {failures, since, nudged} and lives in the OS temp folder, outside the project.
- I added a self-check test. I tried it live with `claude -p` in a scratch project: after an `npm test` failure, Claude found `make test` and recorded the lesson, and Stop stayed quiet. After an `ls` failure with no lesson, Stop sent Claude back exactly once. An empty grep didn't count as a failure in Claude Code at all.
- I added a line to KNOWN-LIMITS. I didn't touch README.md, which is still the challenge brief.

**Files changed:** solution/hooks/hooks.json, solution/hooks/post-bash-failure.js, solution/hooks/stop.js, solution/lib/session.js, solution/hooks/failed-command.test.js, solution/KNOWN-LIMITS.md

**Where it stands:** Done and tested; not committed. ./check still fails only on README.md being the challenge brief, which was already the case before this work.
