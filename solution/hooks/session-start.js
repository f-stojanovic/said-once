#!/usr/bin/env node
// SessionStart: whatever this prints to stdout (exit 0) is added to Claude's context, in every session: keep it short.
const path = require("path");

const OURS = path.join(__dirname, "..", "bin", "said-once");
const shellQuote = (s) => `'${s.replace(/'/g, `'\\''`)}'`; // same quoting as pre-bash.js, which approves this path

console.log(`said-once keeps this project's rules. Record without being asked: whenever the person states a decision, rule, correction or temporary instruction, even in passing, run
  said-once add --rule='<the rule>' --source=instruction --quote='<their exact words>'
(if said-once is not found, run ${shellQuote(OURS)} in its place; run it alone, not chained).
- They gave a reason (because…, so that…): put it in --why='<the reason>', never in --rule.
- It forbids a command or editing files: add --forbid-command='<JS regex>' and/or --no-edit='dir/**', so it is enforced (blocked from the 2nd time).
- Only part of the project: add --paths='dir/**'. They said when it stops: add --ends='<when>'.
- It changes a rule said-once already has: said-once replace <id> --rule='…' (ids are in the rules and said-once list).
- Each time, check CLAUDE.md first: if a line there says otherwise (an old tool, an old rule), add --replaces-claude-md='<that line, exactly>' so it is removed, never left to contradict.
- Learned from a command that failed: --source=failed-command --command='…' --detail='what went wrong, in your words'.
- Never put a secret's value in any field: say where it lives (e.g. "in .env as DB_PASSWORD"), and write [secret removed] in a quote.
Then tell the person in one line what you recorded.`);
