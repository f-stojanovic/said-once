**Their words:**

> One fix. When replace keeps the old "why", it shows under the new person's name. That makes the record wrong about who said what. Keep the original "said by" and date for anything carried over, and add a separate line for who changed the rule and when. Give me options if there's more than one sensible way.

Their answer to my question: "One 'Changed by' line (Recommended)".

**What I did:**

- I asked them to choose between one "Changed by" line and per-field attribution. They chose the "Changed by" line.
- In `solution/bin/said-once`, `replace` now keeps the old "Said by" (original author and date) and adds `- **Changed by:** <who>, <date> (changed: <fields>)`, listing only the fields whose value actually changed. The `Replaces:` line now points to the archived old version instead of naming an author. A replace that changes nothing is refused, and nothing is archived.
- I updated the replace part of `solution/bin/said-once.test.js` to cover: the original author kept across two replaces by different people, the changed-field list, only the latest changer in the live file, the earlier changer still in the archive copy, and a no-op replace refused. All three self-checks pass.

**Files changed:** solution/bin/said-once, solution/bin/said-once.test.js

**Where it stands:** Done and tested with the self-checks. I didn't run a new headless session for this change. Not committed.
