**Their words:**

What did you not verify?

**What I did:**
- I listed what I had not checked in the end-conditions and stale-path work:
  - Never tested: remotes (`origin/` branches and `origin/HEAD`), merges done on GitHub, projects outside git, and repos without `main`.
  - Unit tests only, never seen live: the ends other than `merged:`, a date really passing, session start retiring a rule, the ask when an enforced rule's end changes, stale rules, and the lesson-file fix.
  - Not checked at all: speed on large repos, false positives beyond 4 projects, a code review, and a `./check` run after the last work log entry.
- I offered to add a test with a local bare repo as `origin`. I changed nothing else.

**Files changed:** none (only this entry)

**Where it stands:** Waiting for them: they need to say whether I should add the remote test.
