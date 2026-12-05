**Their words:**

Go with B, two lines, strict. Fix the apostrophe now, with tests that try to break it, because exact words will often contain one.

Two changes to your proposal. First, don't touch the SessionStart message yet: I want the secret filter in place before Claude starts recording people's exact words on its own. That's the next step. Second, for a failed command, don't store the raw error line. Error output can contain tokens. Store the command and a short description of what went wrong in your own words.

Leave C for later. For old rules with no kind, keeping the text under "other" is fine.

When you're done, tell me what you didn't verify.

**What I did:**

- I changed solution/bin/said-once: `--source` is now required on add and must be instruction, failed-command, claude-md or other. Each kind needs its own details (`--quote`, `--command` + `--detail`, `--quote`, `--detail`) and refuses the others. A failed command refuses `--quote`, so no error output gets stored. The rule file shows a Source line plus one or two detail lines.
- On replace, source details not given are kept from the old version within the same kind. An old free-text source turns into "other" with the text kept. An old "not given" source has to be given a source.
- I widened the auto-approve pattern in solution/hooks/pre-bash.js so apostrophes work, both as 'don'\''t' and as "don't". Double quotes are allowed only without $ ` \ ! or newlines. While testing I found that zsh expands a word that starts with `=` into a command path, so I rejected words that start with `=`. The hook now exports its pattern for the test.
- In pre-bash.test.js I added attack cases and a seeded fuzz of 3000 commands. It runs each approved command (216 of them) in real bash and zsh with a stand-in said-once and checks the arguments, the exit code, stderr, and that no files were created. I broke the pattern four ways in a copy, and each time the tests failed.
- I added CLI tests for every kind, the strict refusals, replace merging and kind switching, and old rules.
- I updated the deny message in pre-write.js, because its suggested `add` command would now fail without `--source`.
- I did not touch the SessionStart message, as asked.
- I ran all three test files, `./check` (its only failure is the README, which still holds the challenge brief), and one end-to-end run: the hook rewrote a command, zsh ran the real CLI in a scratch repo, and the rule file came out with the person's words and their apostrophes intact.

**Files changed:**

- solution/bin/said-once
- solution/bin/said-once.test.js
- solution/hooks/pre-bash.js
- solution/hooks/pre-bash.test.js
- solution/hooks/pre-write.js

**Where it stands:**

Done, not committed. The next step they named is the secret filter, before the SessionStart message teaches Claude to record exact words.
