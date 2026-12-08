**Their words:**

Sure, add the remote test using a local bare repo as the origin. Keep it within 15 minutes. If it reveals a real bug, go ahead and fix it. If it just highlights a limitation, note it in KNOWN-LIMITS.md and stop there. No new features from this point on: after this, I'll focus solely on testing, writing the README, and recording the video.

**What I did:**
- I added remote tests to `ends.test.js`. A bare repo is origin, and a second clone stands in for GitHub, where branches are pushed and merged. The three cases are: a clone waiting on a branch that exists only on origin, a repo whose origin was added by hand, and a merge where the branch is deleted on the hub and then pruned on fetch.
- All three passed at first. That was only because git 2.48 and newer set origin/HEAD on every fetch. When I removed origin/HEAD to act like older git (Ubuntu 22.04, Debian 12), a merge that was fetched but not pulled never retired the rule. That is a real bug. I fixed it by also checking origin/main and origin/master, and the test now covers that case.
- The pruned-branch case behaves as designed: the rule is reported as out of date, not retired. I added that to the merges entry in KNOWN-LIMITS, along with the fact that a merge on GitHub is seen only after a fetch or pull.
- All tests pass. `./check` fails only on README.md, and warns that 2 work log entries are not committed yet.

**Files changed:** solution/lib/ends.js, solution/lib/ends.test.js, solution/KNOWN-LIMITS.md

**Where it stands:** Done, not committed. As they asked, I'm adding no more features.
