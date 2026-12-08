#!/usr/bin/env node
// Stop: if commands failed this session and no failed-command lesson was recorded since the first failure, send
// Claude back once to decide. At most once per session; after that, Claude's choice stands.
const fs = require("fs");
const path = require("path");
const session = require(path.join(__dirname, "..", "lib", "session.js"));
const { ruleFiles, rulesDir } = require(path.join(__dirname, "..", "lib", "enforce.js"));

const FAILED = "a command that failed"; // the Source label said-once writes for --source=failed-command

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { session_id: id, stop_hook_active: again, cwd } = JSON.parse(input);
    if (again || !session.file(id)) return;
    const s = session.load(id);
    if (!s.failures || s.nudged) return;
    const root = path.resolve(process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd());
    // A rule written or replaced after the first failure counts, however said-once was run (chained, by path).
    if (ruleFiles(rulesDir(root)).some((r) => r.fields.Source === FAILED && fs.statSync(r.file).mtimeMs >= s.since)) return;
    s.nudged = true;
    session.save(id, s);
    console.log(JSON.stringify({ decision: "block", reason:
      `said-once: ${s.failures} command${s.failures > 1 ? "s" : ""} failed this session and no lesson was recorded. Decide now: ` +
      "if a fix showed how this project really works (a different command, a missed step, a wrong path), record it with " +
      "said-once add --rule='…' --source=failed-command --command='…' --detail='…' (in your words, no error output). " +
      "If none did (a failing test, an empty grep, a typo), just finish: you won't be asked again." }));
  } catch {} // unreadable input: say nothing, Claude stops
});
