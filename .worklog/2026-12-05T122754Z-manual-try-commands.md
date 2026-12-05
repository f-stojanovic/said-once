**Their words:**

> Give me four exact commands I can paste in a terminal to try add, list, replace and retire by hand in another project.

**What I did:**

- I gave them four commands that call the plugin's `bin/said-once` by its full path. In their own terminal the command isn't on PATH (Claude Code adds the plugin's `bin/` only to its own Bash tool). The replace and retire commands use the id that the add command creates: `leave-src-checkout-alone-until-the`.
- I didn't run them in another project myself.

**Files changed:** none (only this log entry)

**Where it stands:** Done. Waiting for them to try the commands.
