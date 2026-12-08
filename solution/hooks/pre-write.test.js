#!/usr/bin/env node
// Self-check for pre-write.js: node solution/hooks/pre-write.test.js
const { execFileSync } = require("child_process");
const path = require("path");
const assert = require("assert");

const run = (input) => execFileSync(process.execPath, [path.join(__dirname, "pre-write.js")], { input }).toString();
const decision = (tool_input, cwd = "/proj") => JSON.parse(run(JSON.stringify({ tool_input, cwd })) || "{}").hookSpecificOutput?.permissionDecision;

for (const t of [
  { file_path: "/proj/.claude/rules/said-once/x.md" }, { file_path: ".claude/rules/said-once/x.md" },
  { file_path: "/proj/sub/../.claude/rules/said-once/x.md" }, { file_path: "/proj/.Claude/Rules/Said-Once/x.md" },
  { file_path: "/proj/.claude/rules/said-once" }, { notebook_path: "/proj/.claude/rules/said-once/n.ipynb" },
  // the counter and the archive (old versions) too
  { file_path: "/proj/.claude/said-once/violations.json" }, { file_path: "/proj/.claude/said-once/archive/x.1.md" }, { file_path: "/proj/.Claude/Said-Once/archive/x.1.md" },
]) assert.strictEqual(decision(t), "deny", `should deny: ${JSON.stringify(t)}`);

for (const t of [
  { file_path: "/proj/.claude/rules/other.md" }, { file_path: "/proj/.claude/said-once-notes.md" }, { file_path: "/proj/.claude/settings.json" },
  { file_path: "/proj/.claude/rules/said-once-notes.md" }, { file_path: "/proj/src/app.js" }, {},
]) assert.strictEqual(decision(t), undefined, `should stay silent: ${JSON.stringify(t)}`);

assert.strictEqual(run("not json"), "");
console.log("pre-write.js: all checks passed");
