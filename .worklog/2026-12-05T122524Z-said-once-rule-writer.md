**Their words:**

> Now the first real piece. I want said-once to be the only thing that writes rules. It needs four actions: 1 add a rule 2 replace an existing rule, 3 retire a rule, 4 list rules.
>
> One rule = one small markdown file in the project, under .claude/rules/said-once/, because the probes showed Claude Code loads those by itself. Each file must say plainly: the rule, why it exists, who said it and when, where it came from, where it applies, when it ends, and its status. A stranger should understand it without context.
>
> "Who" comes from git config user.name, the date from the system. If no reason was given, write "reason not given", never invent something. If a rule applies only to a folder, put that in paths: frontmatter.
>
> Plain Node, no packages! Give me a plan first, with options where there is a real choice.

Their answers to my three questions: "Single-quoted flags (Recommended)", "Archive folder (Recommended)", "Yes, block direct edits (Recommended)". Then they approved the plan.

**What I did:**

- In plan mode, I read the plugin files and the earlier log entries. I asked them three questions: how rule text reaches the command (the auto-approve hook only passed plain words), where retired or replaced rules go (anything left in `.claude/rules/` keeps loading), and whether to block Claude from editing rule files directly. Then I wrote the plan. I couldn't write a log entry while plan mode was on, so this one covers the whole exchange.
- I wrote `said-once add|replace|retire|list` in `solution/bin/said-once`, in plain Node. Each rule is `.claude/rules/said-once/<id>.md`: `paths:` in frontmatter only when a folder is given, and the body has labeled lines for why, said by, source, applies to, ends, status and id. Missing fields say "reason not given", "not given", "the whole project" or "no end set". `add` refuses an exact duplicate. `replace` keeps the id, carries over the fields that weren't given, and archives the old version. `retire` moves the rule to `.claude/said-once/archive/<id>.<n>.md`.
- I widened the regex in `pre-bash.js` so single-quoted args (no `'` or newline inside) are auto-approved too, and added accept and reject cases to its test.
- I added `pre-write.js`, which denies Write, Edit, MultiEdit and NotebookEdit inside `.claude/rules/said-once/`, with a test, and registered it in `hooks.json`.
- I wrote `said-once.test.js`, which runs every action in a temporary git repo with an isolated git config. All three test files pass, and `claude plugin validate solution` passed.
- I ran one headless `claude -p` session with only the plugin in a scratch repo. The quoted `said-once add` ran and wrote the expected file. Write into the rules folder was denied with the hook's reason. `said-once list` showed the rule. I tried to delete the scratch folder afterwards, but Claude Code's safety check blocked it because it was my working directory, so it's still in the session scratchpad.

**Files changed:** solution/bin/said-once, solution/bin/said-once.test.js (new), solution/hooks/pre-bash.js, solution/hooks/pre-bash.test.js, solution/hooks/pre-write.js (new), solution/hooks/pre-write.test.js (new), solution/hooks/hooks.json

**Where it stands:** Done and tested headlessly. Not committed. Nothing tells Claude the command exists yet (that's the next piece), and a rule with an apostrophe in it gets the normal permission prompt instead of auto-approval.
