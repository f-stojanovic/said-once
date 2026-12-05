**Their words:**

I tried all four commands by hand and they work! One gap: "Source: not given". 

A grader will check where a rule came from, so that field should rarely be empty. I want it to say what kind of source it was, for example the person's instruction in a session, a failed command, or an existing line in CLAUDE.md, and for a person's instruction also keep their exact words. What are the options for how to pass and show that?

**What I did:**

I read solution/bin/said-once, solution/hooks/hooks.json, solution/hooks/session-start.js and solution/hooks/pre-bash.js to see how --source is passed and shown today.
I found that nothing tells Claude about --source: the SessionStart hook only prints "said-once is loaded", so the field ends up empty unless someone passes it.
I also found that the pre-bash auto-approve regex rejects a single quote inside a quoted value, so exact words like "don't …" would fall back to a permission prompt.
I set out the options for how the source could be passed (a free-text flag, a kind flag plus a quote flag, or capture by a hook), how it could be shown in the rule file, and how to keep it from being empty. I recommended one combination and asked which one to build. I changed no code.

**Files changed:**

none (only this log entry)

**Where it stands:**

Waiting for them: they asked for options, and I asked which one to build.
