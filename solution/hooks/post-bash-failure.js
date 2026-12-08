#!/usr/bin/env node
// PostToolUseFailure(Bash): counts the failure for this session and reminds Claude to record a lesson once the fix
// works. The command is read only to skip our own said-once; it and its error output are never stored.
const path = require("path");
const session = require(path.join(__dirname, "..", "lib", "session.js"));
const { ONLY_OURS, toName } = require(path.join(__dirname, "pre-bash.js"));

const REMINDER = "said-once: that command failed. If the fix you find shows how this project really works (a different command, " +
  "a missed step, a wrong path), record it once it works: said-once add --rule='<what to do instead>' --source=failed-command " +
  "--command='<the failed command>' --detail='<what went wrong, in your words, no error output>'. A failing test, an empty grep " +
  "or a typo is not a lesson: skip those.";

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { session_id: id, tool_input: toolInput } = JSON.parse(input);
    if (!session.file(id)) return;
    // said-once refusing (a look-alike rule, a bad field) is the plugin working, not a project failure. The command
    // may arrive as pre-bash.js rewrote it, so its CLAUDE_PROJECT_DIR='…' prefix is dropped first.
    const cmd = String(toolInput?.command ?? "").trim().replace(/^CLAUDE_PROJECT_DIR='(?:[^']|'\\'')*' /, "");
    if (ONLY_OURS.test(toName(cmd))) return;
    const s = session.load(id);
    s.failures += 1;
    s.since ||= Date.now();
    session.save(id, s);
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUseFailure", additionalContext: REMINDER } }));
  } catch {} // unreadable input: say nothing
});
