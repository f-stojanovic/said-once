#!/usr/bin/env node
// PreToolUse(Write|Edit|MultiEdit|NotebookEdit): rule files are written only by the said-once command.
// Denies edits inside any .claude/rules/said-once/ or .claude/said-once/ folder (counter, archive). Other files are
// checked against the rules' --no-edit paths; no match means no output (normal rules apply).
const path = require("path");
const { check, OWN_DENY } = require(path.join(__dirname, "..", "lib", "enforce.js"));

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { tool_input: t = {}, cwd = process.cwd() } = JSON.parse(input);
    const file = t.file_path || t.notebook_path;
    if (typeof file !== "string") return;
    // Lowercased because macOS folders are case-insensitive. shortcut: a symlink into the folder isn't caught.
    const full = path.resolve(cwd, file).toLowerCase() + path.sep;
    const ours = [[".claude", "rules", "said-once"], [".claude", "said-once"]].some((p) => full.includes(path.sep + p.join(path.sep) + path.sep));
    if (!ours) {
      const root = process.env.CLAUDE_PROJECT_DIR || cwd;
      const rel = path.relative(root, path.resolve(cwd, file)).split(path.sep).join("/");
      if (rel.startsWith("../") || path.isAbsolute(rel)) return; // outside the project: no rule covers it
      const out = check(root, { file: rel });
      if (out) console.log(JSON.stringify(out));
      return;
    }
    console.log(JSON.stringify({ hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: OWN_DENY,
    } }));
  } catch {} // unreadable input: say nothing
});
