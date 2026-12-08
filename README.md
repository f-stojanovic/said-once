# said-once

A Claude Code plugin that keeps the rules you give Claude, so you only have to say them once.

**Demo video:** [LINK](https://youtu.be/ygr8QiZxasc)

## What it does

Claude Code starts every session from zero. Something you agree in passing, like "leave `src/checkout` alone until the redesign is merged", is gone in the next session. Putting it in `CLAUDE.md` makes it permanent, it goes stale when the code moves, and nothing stops Claude from breaking it.

With said-once, Claude records each rule when you say it. The rule goes in its own small file with who said it, when, why, where it applies and when it ends. Claude Code loads these files in later sessions. Hooks retire a rule when its end comes, point out rules that name paths that are gone, and block an action the second time it breaks a rule.

## Install

In Claude Code:

```
/plugin install said-once --marketplace f-stojanovic/said-once
```

You need Node.js 16 or newer, and git. There is nothing to `npm install`: it is plain Node with only built-in modules. All tests pass on Node 16.0.0, 20.19.4, 22.5.1 and 22.22.1, on macOS only. On Node 23.0.0 one check fails because of a bug in that release (`path.resolve` keeps a trailing slash), so `rm -rf ./` is not recognised as the project folder there.

## The six jobs

Paths are inside `solution/`.

- **Remember what was agreed, and why.** At session start, Claude is told to run `said-once add` whenever you state a rule, with your exact words, your reason in `--why`, and your git name and the date. If the rule text contains "because" or "so that" but has no `--why`, it is refused, so the reason doesn't get lost. (`hooks/session-start.js`, `bin/said-once`)
- **Know when a rule stops applying.** A rule can end on `date:`, `tag:`, `merged:<branch>`, `gone:<path>` or `exists:<path>`. This is checked at session start and after every `git` or `gh` command, and a rule that has ended moves to the archive. At session start, Claude also lists rules and `CLAUDE.md` lines that name a path that no longer exists, and asks you what to do. (`lib/ends.js`, `hooks/post-bash.js`)
- **Apply a rule only where it belongs.** `--paths='src/checkout/**'` writes `paths:` frontmatter, so Claude Code loads the rule only once Claude reads a file in that folder. A rule with `--forbid-command` or `--no-edit` only steps in when that command runs or one of those files is changed. Reading them is fine. (`bin/said-once`, Claude Code does the loading; `lib/enforce.js`)
- **Learn from what went wrong.** When a Bash command fails, Claude is reminded to record what fixed it. If Claude finishes without recording anything, the Stop hook sends it back once to decide. (`hooks/post-bash-failure.js`, `hooks/stop.js`)
- **Keep the instructions clean.** There is one file per rule. `add` refuses a rule that already exists. It also refuses a look-alike, a rule sharing an active one's folder or most of its words, and shows that rule's id and text: use `replace <id>`, or `--separate` if both should hold. `replace` rewrites a rule in place and archives the old version. `--replaces-claude-md` deletes the `CLAUDE.md` line the new rule contradicts. Only the `said-once` command can write rule files. (`bin/said-once`, `hooks/pre-write.js`)
- **Stop a rule being broken again.** A rule can carry `--forbid-command` (a regex) or `--no-edit` (paths). The first break is let through and Claude is told. From the second break on, the action is blocked, both in Bash and in Write/Edit. Retiring or loosening an enforced rule asks you first. (`lib/enforce.js`, `hooks/pre-bash.js`, `hooks/pre-write.js`)

## What it writes, and where

Everything goes inside your project, except one temp file.

| Path | What is in it |
|---|---|
| `.claude/rules/said-once/<id>.md` | One active rule: the rule, why, who said it and when (git `user.name`), where it came from (your words, or the failed command and what went wrong in Claude's words), where it applies, when it ends and what it blocks. Claude Code loads these by itself. |
| `.claude/said-once/archive/<id>.<n>.md` | Old versions and retired rules, with when, by whom and why. Claude Code does not load these. |
| `.claude/said-once/violations.json` | How many times each rule was broken, as `{"<rule id>": <count>}`. Nothing else. |
| `CLAUDE.md`, `.claude/CLAUDE.md` | Changed only to delete a line that a new rule replaces (`--replaces-claude-md`). Never added to. |
| `<OS temp folder>/said-once-<session id>.json` | `{failures, since, nudged}` for the failed-command reminder. No command and no error text. |

It never writes error output, transcripts, your settings, anything in `~/.claude`, or anything outside the project except that temp file. It reads `.env` files only to know which values to keep out. It never writes them.

## No model or network calls

said-once makes no model calls and no network calls. The hooks run local Node scripts and read-only git commands (`rev-parse`, `log`, `ls-files`, `merge-base`, `symbolic-ref`, `config user.name`). It never runs `git fetch`. The only model at work is Claude itself, which decides what to record and runs `said-once`.

## Secrets

- Every field is checked before anything is written. The check looks for known key shapes (Anthropic, GitHub, AWS, Stripe, Slack, JWTs and more), phrases like "the password is …", a password inside a URL, long random strings, and the actual values from the project's `.env` files and from environment variables with secret-sounding names.
- One match refuses the whole command, so nothing is written. The error names the field and the kind of secret, never the value.
- The hooks never read a failed command's error output. If text carried over from an old version holds a secret, that line is blanked before it is saved.

## Beyond the six jobs

- **A failed command becomes a rule.** When a Bash command fails and Claude finds what works, Claude records the lesson on its own, without you asking. It keeps the command and its own description of what went wrong, never the error output.
- **Ends are checked by code, not by memory.** A date, tag, merged branch or file is checked against git and the file system. The rule is retired when its end comes, with the reason recorded.
- **Stale `CLAUDE.md` lines are flagged.** At session start, lines in `CLAUDE.md` that name a path that no longer exists are listed for you to fix or remove.
- **Your `.env` values are kept out.** said-once reads the project's `.env` files and refuses any rule that contains one of their values.

## Known limits

The full list, with the reasons, is in [solution/KNOWN-LIMITS.md](solution/KNOWN-LIMITS.md).

- In `(cd src && rm a.ts); rm LICENSE`, the second `rm` is checked as if it ran in `src`.
- `git reset --hard`, `git clean` and `git stash` can change never-edit files without being caught.
- The never-edit check on Bash reads only the command text. It misses paths the text doesn't show (`$VAR`, `~`, `git -C`, a script that writes the file) and folders changed by words it doesn't know (`prettier -w .`).
- Only `said-once` run on its own is checked before it retires or loosens a rule. A chained run, or a run by its full path, gets the normal permission prompt instead. It can also save the rule at the git top level instead of the project folder.
- Changing an enforced rule's command pattern, or widening a never-edit path, asks you even when the change is harmless.
- If the secret filter blanks a rule's pattern, the rule stops blocking. The only warning is one printed line.
- Protection of said-once's own files in Bash only covers commands that name `.claude`, so `rm -rf .` is not caught.
- Never-edit paths ignore letter case, on Linux too.
- Every failed command gets the same reminder. Claude decides whether it taught anything.
- Claude can bring a rule's end itself (`git tag v2.0`, `rm old.txt`), and the rule is then retired without asking.
- Squash and rebase merges don't count as merged. A merge on GitHub is seen only after `git fetch` or `git pull`.
- Paths are found in plain text. A bare file name like `README.md` is not checked, and a path that is missing on purpose, like `build/`, is reported anyway.
- `add` matches look-alike rules by shared words and folders, not meaning, so a correction phrased in entirely different words is added beside the rule it contradicts.

## Run the tests

```
cd solution && node --test
```

This runs 8 test files in about 5 seconds. Node 16 has no `--test`, so there you run each file on its own, for example `node solution/lib/secrets.test.js`. That works on any version. From the repo root, `./check` checks the repo before hand-in.
