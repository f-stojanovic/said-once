**Their words:**

[pasted: a bug report and request, about 5 lines] In job five of the demo, Claude added a correction ("in src/rules, only new rules require a test file") next to the active rule "every rule in src/rules needs a matching test file" instead of replacing it. They asked for a code check: when an active rule covers the same paths or shares most of its meaningful words with a new one, refuse the add, show the candidate ids and their text, and require either `replace <id>` or an explicit flag saying it is a separate rule. They asked for brief options, the simplest build, tests with this exact pair, and what I couldn't verify. Nothing beyond that.

**What I did:**

- I added an overlap check to `said-once add`. It refuses when an active rule shares a path folder (the glob's part before any wildcard) or shares more than half of the larger rule's meaningful words (stopwords dropped, trailing "s" stripped). The refusal lists each candidate's id and text, and says to use `said-once replace <id>` or add again with `--separate`. Nothing is written.
- I added the `--separate` flag and documented it in USAGE. I added one short line to the session-start instructions.
- I added tests with the exact pair. Both phrasings are refused by words alone, and a different rule in the same folder is refused by path alone. Replace works, `--separate` lets the add through, and an unrelated rule still adds normally.
- Two existing tests add near-duplicate rules on purpose. I marked them `--separate`. My first ratio (overlap over the smaller rule) flagged "Run tests with pnpm test" against "Use pnpm, not npm", so I switched to the larger rule.
- All 8 test files pass and `./check` passes. I also ran the pair by hand in a scratch repo and it was refused.

**Files changed:** solution/bin/said-once, solution/bin/said-once.test.js, solution/hooks/session-start.js, solution/lib/enforce.test.js

**Where it stands:** Done, not committed. Not verified: a live Claude session re-running job five (whether Claude then picks `replace` rather than `--separate`), and false positives or misses on real rule sets. The word check only matches the same words, not the same meaning.
