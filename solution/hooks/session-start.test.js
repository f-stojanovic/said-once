#!/usr/bin/env node
// Self-check for session-start.js: node solution/hooks/session-start.test.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const os = require("os");
// An empty project: nothing to retire or report, so this is the message every session gets (ends.test.js covers the rest).
const proj = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-ss-"));
const out = execFileSync(process.execPath, [path.join(__dirname, "session-start.js")], { env: { ...process.env, CLAUDE_PROJECT_DIR: proj } }).toString();
fs.rmSync(proj, { recursive: true });
const full = path.join(__dirname, "..", "bin", "said-once");
assert.ok(out.includes(`'${full}'`), "prints our full path, quoted");
assert.ok(fs.existsSync(full));
for (const s of ["--source=instruction", "--quote=", "--paths=", "--ends=", "date:YYYY-MM-DD", "merged:", "said-once replace", "--replaces-claude-md=", "--source=failed-command", "secret"]) assert.ok(out.includes(s), s);
// It loads in every session.
assert.ok(out.length < 1400, `too long: ${out.length} characters`);
console.log(`session-start.js: all checks passed (${out.length} characters)`);
