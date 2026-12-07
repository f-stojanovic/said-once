**Their words:**

Next piece: the secret filter. The scoring rule is that if anything the plugin keeps between sessions holds a secret (an .env value, a key, a token), that run scores zero. So said-once must refuse to write a secret, in any field, for add, replace and retire.

I see three kinds of thing to catch: values that look like known keys and tokens, any value that appears in the project's .env files, and sentences like "the password is X" where X isn't in any file. When it refuses, it must never print the secret back, and it should tell Claude to record where the secret lives instead of its value.

Also, one more thing. Give me a plan with options. I care most about not missing a real secret, but I also don't want it to refuse normal rules all the time. Where is that trade-off hard?

**What I did:**

- I read solution/bin/said-once, the hooks, the tests and ./check. ./check already greps the repo with the organisers' token patterns, so test tokens have to be built at runtime.
- I wrote a plan in plan mode: one module, solution/lib/secrets.js, called on every flag right after parsing and on the final text before any write. It has three detectors (known token shapes plus secret-named assignments and a catch-all for long random strings; .env and environment values; "the password is X" sentences), with options for each and a recommendation. The refusal names the field and the kind of secret, never the value, and has no override flag.
- I listed where the trade-off is hard: a password that's an English word, plain .env values like "production", long hashes and UUIDs against unknown tokens, and secrets in the person's exact words.
- They approved the plan. Plan mode allowed no edits, so I'm writing this entry now, at the start of the build.

**Files changed:**

none (the plan is in Claude's plans folder, outside the repo)

**Where it stands:**

Plan approved, building it now.
