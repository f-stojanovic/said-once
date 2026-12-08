#!/usr/bin/env node
// Self-check for post-bash-failure.js and stop.js: node solution/hooks/failed-command.test.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const session = require(path.join(__dirname, "..", "lib", "session.js"));

const run = (hook, input, env = {}) =>
  execFileSync(process.execPath, [path.join(__dirname, hook)], { input: JSON.stringify(input), env: { ...process.env, ...env } }).toString().trim();
const root = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-fc-"));
const env = { CLAUDE_PROJECT_DIR: root };
const id = `test-${process.pid}`;
const stop = () => run("stop.js", { session_id: id, cwd: root, stop_hook_active: false }, env);
fs.rmSync(session.file(id), { force: true });

// No failures: Stop is quiet.
assert.strictEqual(stop(), "");

// A failure is counted and reminded; the command and error are not stored.
const out = JSON.parse(run("post-bash-failure.js", { session_id: id, tool_name: "Bash", tool_input: { command: "cat SECRET_CMD" }, error: "TOKEN=abc123" }));
assert.ok(out.hookSpecificOutput.additionalContext.includes("--source=failed-command"));
assert.strictEqual(out.hookSpecificOutput.hookEventName, "PostToolUseFailure");
run("post-bash-failure.js", { session_id: id });
const saved = fs.readFileSync(session.file(id), "utf8");
assert.ok(!/SECRET_CMD|abc123/.test(saved), "nothing of the failure is stored");
assert.strictEqual(session.load(id).failures, 2);

// Stop blocks once, then never again; and never while already continuing from a Stop hook.
assert.strictEqual(run("stop.js", { session_id: id, cwd: root, stop_hook_active: true }, env), "");
const block = JSON.parse(stop());
assert.strictEqual(block.decision, "block");
assert.ok(block.reason.startsWith("said-once: 2 commands failed"));
assert.strictEqual(stop(), "", "only once per session");

// A lesson recorded after the first failure keeps Stop quiet.
const id2 = `${id}-b`;
fs.rmSync(session.file(id2), { force: true });
run("post-bash-failure.js", { session_id: id2 });
execFileSync(path.join(__dirname, "..", "bin", "said-once"), ["add", "--rule=Run tests with make test, not npm test",
  "--source=failed-command", "--command=npm test", "--detail=there is no package.json; the Makefile runs the tests"], { env: { ...process.env, ...env }, cwd: root });
assert.strictEqual(run("stop.js", { session_id: id2, cwd: root }, env), "");

// said-once's own refusal is not counted, typed by name or as pre-bash.js rewrote it.
const id3 = `${id}-c`;
const ours = path.join(__dirname, "..", "bin", "said-once");
run("post-bash-failure.js", { session_id: id3, tool_input: { command: "said-once add --rule='x' --source=other --detail=y" } });
run("post-bash-failure.js", { session_id: id3, tool_input: { command: `CLAUDE_PROJECT_DIR='${root}' '${ours}' add --rule='x'` } });
assert.strictEqual(session.load(id3).failures, 0, "our own refusal is not a project failure");
run("post-bash-failure.js", { session_id: id3, tool_input: { command: "said-once list && npm test" } });
assert.strictEqual(session.load(id3).failures, 1, "a chained command still counts");

// A session_id that could leave the temp folder is ignored.
assert.strictEqual(run("post-bash-failure.js", { session_id: "../../x" }), "");
assert.strictEqual(session.file("../../x"), null);

for (const i of [id, id2, id3]) fs.rmSync(session.file(i), { force: true });
fs.rmSync(root, { recursive: true, force: true });
console.log("failed-command hooks: all checks passed");
