**Their words:**

> Create an executable Node.js script at `solution/bin/said-once` (using only built-in Node modules, no external packages, with the `#!/usr/bin/env node` shebang and `chmod +x`). When invoked with `--version`, it should print `said-once 0.1.0` and exit 0. Ensure the plugin configuration exposes `bin` so `said-once` is available on PATH when the plugin is loaded.

**What I did:**

- I wrote `solution/bin/said-once` with the node shebang and no imports, and ran `chmod +x` on it. Run directly, `--version` prints `said-once 0.1.0` and exits 0. `claude plugin validate solution` passed.
- I ran a headless `claude -p` session in a scratch folder with only the plugin loaded. `said-once` was not found on PATH (exit 127).
- I searched the installed Claude Code 2.1.89 binary for plugin `bin` handling and found none.
- A docs helper agent told me that Claude Code adds a plugin's `bin/` folder to the Bash tool's PATH by convention, with no `plugin.json` field. It said this started in v2.1.91 (from the Week 14 digest; it did not find the changelog line). It also said v2.1.336 added a `claude plugin validate` warning because claude.ai refuses plugins with a `bin/` folder, and that the docs say nothing about whether hooks see this PATH.
- So I changed no plugin config. I did not upgrade Claude Code and did not test on a newer version.

**Files changed:**

- solution/bin/said-once (new)

**Where it stands:** The script is done. Getting it on PATH is blocked: their Claude Code 2.1.89 is older than the version that supports plugin `bin/`. Waiting for them to decide whether to upgrade.
