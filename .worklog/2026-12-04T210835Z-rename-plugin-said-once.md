**Their words:**

> This is my entry for the Never-say-it-twice hackathon. Read README.md first. I did research and planning before kick-off in a separate chat, no code. First step: rename the plugin to said-once in both manifest files and set me as owner. Don't build anything else yet. Tell me what you didn't verify.

**What I did:**

- I read README.md, both manifests, and grepped `check` and `try-plugin` for anything tied to the old name (nothing was).
- I renamed `never-say-it-twice` to `said-once` in all three places: the plugin name in `solution/.claude-plugin/plugin.json`, and both the marketplace name and the plugin entry name in `.claude-plugin/marketplace.json`.
- I set the marketplace owner name to the git user's name. I added no email.
- I checked both files still parse as JSON. I did not run `./check`, `try-plugin`, or install the plugin. Nothing committed.

**Files changed:**

- `.claude-plugin/marketplace.json`
- `solution/.claude-plugin/plugin.json`

**Where it stands:** done; waiting for their next step.
