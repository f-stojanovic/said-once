#!/usr/bin/env node
// PostToolUseFailure(Bash): counts the failure for this session and reminds Claude to record a lesson once the fix
// works. It reads only session_id: the command and its error output are never read or stored.
const path = require("path");
const session = require(path.join(__dirname, "..", "lib", "session.js"));

const REMINDER = "said-once: that command failed. If the fix you find shows how this project really works (a different command, " +
  "a missed step, a wrong path), record it once it works: said-once add --rule='<what to do instead>' --source=failed-command " +
  "--command='<the failed command>' --detail='<what went wrong, in your words, no error output>'. A failing test, an empty grep " +
  "or a typo is not a lesson: skip those.";

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const id = JSON.parse(input).session_id;
    if (!session.file(id)) return;
    const s = session.load(id);
    s.failures += 1;
    s.since ||= Date.now();
    session.save(id, s);
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUseFailure", additionalContext: REMINDER } }));
  } catch {} // unreadable input: say nothing
});
