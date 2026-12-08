#!/usr/bin/env node
// SessionStart: whatever this prints to stdout (exit 0) is added to Claude's context, in every session: keep it short.
// First it retires rules whose end came, and lists what may be stale (said-once help has the details).
const path = require("path");
const { retireEnded, stale } = require(path.join(__dirname, "..", "lib", "ends.js"));

const OURS = path.join(__dirname, "..", "bin", "said-once");
const shellQuote = (s) => `'${s.replace(/'/g, `'\\''`)}'`; // same quoting as pre-bash.js, which approves this path
const root = path.resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const few = (list) => list.slice(0, 5).join("; ") + (list.length > 5 ? `; and ${list.length - 5} more` : "");

const retired = retireEnded(root), old = stale(root);
console.log(`said-once keeps this project's rules. Record without being asked: whenever the person states a decision, rule, correction or temporary instruction, even in passing, run
  said-once add --rule='<the rule>' --source=instruction --quote='<their exact words>'
(if said-once is not found, run ${shellQuote(OURS)} in its place; run it alone, not chained).
- A reason they gave (because…, so that…) goes in --why='…', never in --rule.
- It forbids a command or editing files: add --forbid-command='<JS regex>' and/or --no-edit='dir/**', so it is enforced (blocked from the 2nd time).
- Only part of the project: --paths='dir/**'. It stops at some point: --ends= date:YYYY-MM-DD, tag:, merged:<branch>, gone:<path> or exists:<path> (said-once help).
- It changes a rule said-once has: said-once replace <id> --rule='…' (said-once list shows ids). If add says one looks the same: replace it, or --separate if both hold.
- Check CLAUDE.md first: a line there that says otherwise goes in --replaces-claude-md='<that line, exactly>' so it is removed.
- Learned from a failed command: --source=failed-command --command='…' --detail='what went wrong, in your words'.
- Never put a secret's value in a field: say where it lives (e.g. "in .env as DB_PASSWORD"); [secret removed] in a quote.
Then tell the person in one line what you recorded.${retired.length ? `
Retired just now, their end came (they no longer apply): ${few(retired)}.` : ""}${old.length ? `
May be out of date, they name what no longer exists: ${few(old)}. Ask the person whether to update or remove each (said-once help).` : ""}`);
