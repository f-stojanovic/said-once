**Their words:**

> Create the smallest possible proof-of-concept Claude hook just to test that hooks work. Trigger on session start and inject a single sentence into Claude's context: "said-once is loaded".  Please use plain Node.js only, with zero external npm packages or `package.json` dependencies. Give me the exact script and the minimal `settings.json` config needed to run it.

**What I did:**

- I wrote a one-line Node script that prints "said-once is loaded" to stdout. SessionStart adds a hook's stdout to Claude's context.
- I registered the script in the plugin's `hooks/hooks.json`, not in `settings.json`. The repo ships as a plugin loaded with `--plugin-dir`, so its hooks have to live there. The JSON has the same shape as a `settings.json` `hooks` block, and I showed that version in my reply.
- I ran the script (exit 0, correct output) and ran `claude plugin validate solution`, which passed.
- I started a headless `claude -p` session in /private/tmp with only the plugin loaded and asked whether the sentence was in its context. It answered "Yes".

**Files changed:**

- solution/hooks/session-start.js (new)
- solution/hooks/hooks.json (new)

**Where it stands:** Done. The hook is verified end to end in a headless session. Nothing is committed yet.
