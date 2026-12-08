**Their words:**

Great. Please add a line to KNOWN-LIMITS.md and to the README under limits explaining that a correction phrased with entirely different words won't be matched, since the comparison is based on words and folders, not on meaning. Also, update the README's "Keep the instructions clean" section to note that the add command rejects a look-alike rule. After that, run the tests and execute./check.

**What I did:**

- I added a limit to solution/KNOWN-LIMITS.md and to the README's "Known limits" list: the look-alike check compares words and folders, not meaning, so a correction in entirely different words is added beside the rule it contradicts.
- I added a sentence to the README's "Keep the instructions clean" item: `add` also refuses a look-alike, shows that rule's id and text, and asks for `replace <id>` or `--separate`. I changed "rewrites it" to "rewrites a rule" in that item so the next sentence still reads correctly.
- I ran all 8 test files: all pass. I ran ./check: no FAIL, 1 WARN. The WARN is that 1 work-log entry is not committed: the previous one, because nothing is committed yet.

**Files changed:** README.md, solution/KNOWN-LIMITS.md

**Where it stands:** Done. Nothing is committed: the code change from the previous entry, these doc edits and the work-log entries are all still uncommitted.
