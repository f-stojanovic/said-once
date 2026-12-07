#!/usr/bin/env node
// Self-check for session-start.js: node solution/hooks/session-start.test.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const out = execFileSync(process.execPath, [path.join(__dirname, "session-start.js")]).toString();
const full = path.join(__dirname, "..", "bin", "said-once");
assert.ok(out.includes(`'${full}'`), "prints our full path, quoted");
assert.ok(fs.existsSync(full));
for (const s of ["--source=instruction", "--quote=", "--paths=", "--ends=", "said-once replace", "--replaces-claude-md=", "--source=failed-command", "secret"]) assert.ok(out.includes(s), s);
// It loads in every session.
assert.ok(out.length < 1400, `too long: ${out.length} characters`);
console.log(`session-start.js: all checks passed (${out.length} characters)`);
