**Their words:**

My two-session test was successful: the rule was saved automatically without me prompting, and the second session recognized it. There was one issue: I said "because the changelog is generated from them," but the file showed "Why: reason not given." Claude placed the reason in the rule title instead. Since a grader looks for the why, this needs fixing in two ways: first, instruct Claude at the start of the session that any stated reason should go in --why; second, have the add command reject entries missing --why if the quoted text contains a reason marker like "because" or "so that."

Next comes the task of preventing a rule from being broken again. Each rule should clearly define what it prohibits in a way that code can verify-like a command pattern or a path that must remain unedited. Hooks keep track of how many times each rule is violated. The first time a rule is broken, Claude is notified. From the second time onward, the action is blocked, with an explanation naming the rule, its reason, and who established it. The count of violations must persist across sessions, and blocking should stop once the rule is retired. The counter file stores only IDs and numbers-never the rule text or commands.

A brief plan with some options. I have around 45 minutes.

(They then approved the plan.)

**What I did:**
- I read the plugin code and wrote a plan with three options. They approved it.
- A helper agent checked the Claude Code hooks docs. It told me PreToolUse accepts `additionalContext`, and that it had not run a hook to confirm it works without a permission decision.
- I added a reason check to `said-once add` and `replace`. With no --why, a "because", "so that" or "otherwise" in the rule or the quote is refused.
- I added a line to the session-start message: a stated reason goes in --why.
- I added `--forbid-command='regex'` and `--no-edit='globs'`. `add` checks the regex and refuses one that matches every command.
- I added `solution/lib/enforce.js`. It holds the rule parser, moved out of the CLI, and a check that counts each break in `.claude/said-once/violations.json` (`{id: number}` only):
  - 1st break: Claude gets `additionalContext` and the action runs.
  - 2nd break and after: denied, naming the rule, Why and Said by.
- The Bash and Write/Edit hooks call that check.
  - Our own said-once command is never checked.
  - The counter file can't be edited by Claude.
  - `retire` clears that rule's count.
- I wrote tests: new CLI cases, and `lib/enforce.test.js`, which runs the real CLI and hooks in a temp project. All test files pass.
- `./check` passes except README.md, which is still the challenge brief. That was already failing.
- I did not run a live Claude Code session.

**Files changed:** solution/bin/said-once, solution/bin/said-once.test.js, solution/hooks/pre-bash.js, solution/hooks/pre-write.js, solution/hooks/session-start.js, solution/lib/enforce.js (new), solution/lib/enforce.test.js (new)

**Where it stands:** Done and tested with unit and end-to-end tests. Not yet tested live with ./try-plugin. Not committed.
