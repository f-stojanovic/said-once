#!/usr/bin/env node
// PostToolUse(Bash): after a git or gh command (a merge, a tag, a pull), retire rules whose end came and tell Claude.
// shortcut: other commands (rm, a build) can also bring an end; those are caught at the next session start.
const path = require("path");
const { retireEnded } = require(path.join(__dirname, "..", "lib", "ends.js"));

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { tool_input: toolInput, cwd } = JSON.parse(input);
    if (!/\b(git|gh)\b/.test(toolInput?.command || "")) return;
    const retired = retireEnded(path.resolve(process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd()));
    if (retired.length) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse",
      additionalContext: `said-once retired ${retired.length > 1 ? "these rules" : "this rule"}, its end came, so it no longer applies: ${retired.join("; ")}. Tell the person in one line.` } }));
  } catch {} // unreadable input: say nothing
});
