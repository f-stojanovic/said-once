**Their words:**

The live test of the failed-command lesson was successful: the command did indeed fail, the Stop hook redirected Claude back once, the lesson was recorded without any error output, and the following session executed the correct command right away.

There are two mistakes in the lesson file that need fixing first. It says "Why: reason not given," but the reason is clearly stated under "What went wrong"; for a failed-command rule, the why should never be left empty. Also, it says "Said by: [removed]," but I didn't say it-Claude learned it. For a failed-command rule, it should show that it was learned from a failure in my session, not that I said it.

Finally, the sixth and last task is to recognize when a rule no longer applies. This involves two key points: first, to end a rule once its condition is fulfilled, and second, to detect when an instruction becomes outdated due to changes in the code.

Part one. Currently, --ends is just free text, so nothing can verify it. I want an end condition that the code can actually test: like a date, an existing git tag, a branch that has been merged into the default branch, or a path that either exists or no longer exists. Hooks should check these conditions at the start of a session and after git commands, then retire the rule themselves, recording the reason and date, and notify Claude that the rule no longer applies. For example, "Until Friday" should be converted into an actual date, and "until the redesign is merged" should correspond to a real branch if one matches. If a condition can't be made testable, it should remain as text with a note explaining this in the rule.

Part two. A rule that refers to a folder or file that no longer exists is considered stale. The same applies to any line in the project's CLAUDE.md that mentions a path that's missing. When the session begins, inform Claude about these so it can work with the person to update or remove them. Avoid retiring a stale rule automatically.

Keep the session-start message brief; put the details in the help text. Provide a short plan with options, and let me know which part you'd cut if time is tight.

**What I did:**
- I wrote a plan. It covers the lesson-file fix, the end conditions and the stale report, and names what I'd cut first: the CLAUDE.md scan, then the post-git hook. They approved it.
- Lesson file: a failed-command rule's Why is now its "What went wrong" text, and the rule says "Learned by: Claude, from a command that failed in <git user>'s session, <date>" in place of "Said by".
- `--ends` now takes `date:`, `tag:`, `merged:<branch>`, `gone:<path>` or `exists:<path>`, checked when the rule is added. An end that is malformed or has already come is refused. Anything else is kept as words, with a "not checked automatically" note.
- A new `said-once check-ends` retires rules whose end came, recording the date and reason. Session start runs it, and so does a new PostToolUse hook after commands that name git or gh. Changing `--ends` on an enforced rule now asks the person.
- Session start also lists rules and CLAUDE.md lines that name paths that no longer exist, or that wait for a branch that is gone. It never retires them. The details are in `said-once help`.
- While testing I found that a bare `public/user-facing` and a backticked `Node.js` showed up as missing paths. I narrowed the check: a word not in backticks now needs git history showing it once existed, and bare file names are skipped.
- I added `ends.test.js`, extended the CLI and session-start tests, and added three entries to KNOWN-LIMITS. All tests pass.
- Live run with `claude -p` in a scratch repo: Claude recorded `merged:redesign` and `date:2026-12-11` from "until the redesign is merged" and "until Friday", and raised the stale CLAUDE.md line. In the next session, merging the branch retired the rule with the reason, and Claude told the person.

**Files changed:** solution/bin/said-once, solution/bin/said-once.test.js, solution/lib/ends.js, solution/lib/ends.test.js, solution/lib/enforce.js, solution/hooks/session-start.js, solution/hooks/session-start.test.js, solution/hooks/post-bash.js, solution/hooks/hooks.json, solution/KNOWN-LIMITS.md

**Where it stands:** Done and tested, not committed. ./check fails only on README.md still being the challenge brief, as before.
