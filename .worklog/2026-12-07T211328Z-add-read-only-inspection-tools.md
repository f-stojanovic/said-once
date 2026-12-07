**Their words:**

Live test results show that blocking is effective and the message is clear. There was one false positive: the command tail -c 50 LICENSE | od -c | tail -5 only reads the file, but it was mistakenly counted as the first break, causing the actual edit to be blocked one step too early. I believe od isn't included in the read-only list. Please add the common read-only inspection tools that are currently missing-such as od, xxd, hexdump, stat, file, wc, md5 and sha sums, and any others you'd expect-include tests for them, and let me know which ones you decided not to add and your reasons.

**What I did:**

- I confirmed the cause: `od` was not in the read-only list, so the whole pipeline lost its read-only status and `LICENSE` counted as a direct hit.
- I added od, hexdump, strings, md5/md5sum, shasum and the sha*sum tools, b2sum, cksum, sum, nl, cut, tr, tac, rev, column, comm, join, paste, fold, fmt, expand, unexpand, jq, zcat/gzcat/bzcat/xzcat, ag, ack, df, plus `git ls-tree` and `git cat-file`. stat, file and wc were already on the list.
- Some tools can also write a file, so they only count as read-only under a condition: sort and base64 when there's no `-o`/`--output`, and uniq and xxd when they have at most one file operand (because `uniq in out` and `xxd -r dump out` write the second one). A lone `-` counts as an operand.
- I added tests: the live pipeline and about 20 other read-only uses must not count, and 9 writing forms (such as `xxd - LICENSE`, `sort -o LICENSE x` and `od -c x > LICENSE`) must count. Both test files pass. `./check` fails only on README.md, which is still the challenge brief and was not part of this change.
- I left out awk, sed without -i, env/xargs/timeout, tee/split/csplit, yq, iconv, openssl and sdiff, because each can write files or run other commands.

**Files changed:**

- solution/lib/enforce.js
- solution/lib/enforce.test.js

**Where it stands:** done. README.md still has to be replaced before hand-in (`./check` FAIL, not part of this change).
