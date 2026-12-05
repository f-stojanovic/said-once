**Their words:**

I upgraded Claude Code to the latest version. Probe C works now: said-once --version runs by name in a test session. But this time it asked me for permission before running it. On the old version nothing asked, so probe B was never really tested.

I want the pre-Bash hook to auto-approve our own said-once command, and nothing else. Before you write code: what are 2–3 ways to decide that a command is "only ours"? I'm worried about things like said-once --version && rm -rf x getting approved by name. Give me the trade-offs.

**What I did:**

I read solution/hooks/hooks.json, solution/hooks/pre-bash.js and solution/bin/said-once to see what the hook and the command do today.
I wrote no code, as asked. I described three ways to decide a command is only ours (exact string match, a strict whole-string pattern with no shell special characters, a real shell parser) with their trade-offs, and recommended the strict pattern. I also named the risk of another said-once earlier on PATH.

**Files changed:** none (only this log entry).

**Where it stands:** waiting for them to pick an approach before I change pre-bash.js.
