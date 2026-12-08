**Their words:**
The live run of job five was successful: the add was refused, Claude switched to replace, and the old version was archived. One minor issue: the Stop hook complained about "2 commands failed," and one of those was the said-once command refusing. A refusal from our own command isn't a project failure, so don't count it. Just one test, nothing more.

**What I did:**
- I changed the failure counter (`post-bash-failure.js`) so it no longer counts a failed command that is only said-once itself. That covers both the plain `said-once …` form and the full-path form that `pre-bash.js` rewrites it to. A chained command like `said-once list && npm test` still counts, because the failure could come from the other part.
- To do that, I moved the existing "our full path counts as the name" logic in `pre-bash.js` into a small exported `toName` helper. Both hooks now use it, and `pre-bash.js` behaves the same as before.
- I added one test block to `failed-command.test.js`. I ran every self-check and `./check`, and all of them passed.
- I did not re-run the live job.

**Files changed:**
- solution/hooks/post-bash-failure.js
- solution/hooks/pre-bash.js
- solution/hooks/failed-command.test.js

**Where it stands:** Done, not committed. I haven't confirmed in a live session which form of the command the failure hook receives, so the fix handles both.
