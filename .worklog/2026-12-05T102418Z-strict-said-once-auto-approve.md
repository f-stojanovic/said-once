**Their words:**

Go with the strict one. If there's any doubt, don't approve, just let the normal permission prompt happen. Being asked once too often is fine; approving something by mistake is not.

**What I did:**

- I rewrote solution/hooks/pre-bash.js. It now returns "allow" only when the whole command is `said-once` followed by plain words (letters, digits and `. _ = / : @ , + -`, single spaces). Anything else, including unreadable input, gets no output, so the normal permission prompt shows. It never denies. I removed both old probes: the `echo forbidden` deny (Probe A, already confirmed working) and the `curl -I https://example.com` auto-approve, which would have approved something other than said-once.
- My first version also checked that `said-once` on PATH was our own file. A headless test showed the hook never approved: with a debug copy of the plugin in my scratchpad I saw that the hook process's PATH doesn't include the plugin's bin/ folder, even though the Bash tool's PATH does. So I replaced that check: when the hook approves, it also rewrites the command (updatedInput) to the full, shell-quoted path of the plugin's own bin/said-once. That way only our file can run, whatever is on PATH.
- I added solution/hooks/pre-bash.test.js. It covers 4 approved commands and 31 that must get no output (chaining, pipes, substitution, redirects, newlines, globs, quotes, env prefixes, other paths). It also checks that the rewritten command runs ours when a fake said-once comes first on PATH, with the plugin in a folder whose name has a space and a quote. It passes.
- I ran two headless sessions (`claude -p`) in a scratch project with only this plugin loaded. `said-once --version` ran without a prompt and printed `said-once 0.1.0`. `said-once --version && echo CHAINED` was refused ("requires approval"). `claude plugin validate solution` passed. I deleted the scratch debug copy.

**Files changed:** solution/hooks/pre-bash.js, solution/hooks/pre-bash.test.js (new)

**Where it stands:** done and tested headlessly. Not committed. They haven't yet seen it in an interactive session, where the chained command should show a normal prompt.
