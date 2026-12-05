#!/usr/bin/env node
// Self-check for pre-bash.js: node solution/hooks/pre-bash.test.js
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const hookOut = (command, hook = path.join(__dirname, "pre-bash.js")) =>
  execFileSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: { command, description: "d" } }) }).toString();
const decision = (command, hook) => JSON.parse(hookOut(command, hook) || "{}").hookSpecificOutput;

for (const cmd of ["said-once --version", "said-once", "  said-once --version\n", "said-once note add --tag=x path/to/file.md"])
  assert.strictEqual(decision(cmd)?.permissionDecision, "allow", `should approve: ${JSON.stringify(cmd)}`);

for (const cmd of [
  "said-once --version && rm -rf x", "said-once --version; rm x", "said-once --version || rm x",
  "said-once --version | sh", "said-once --version & rm x", "said-once $(rm x)", "said-once `rm x`",
  "said-once ${HOME}", "said-once --version\nrm x", "said-once --version\rrm x", "said-once\trm",
  "said-once > ~/.bashrc", "said-once < /etc/passwd", "said-once *", "said-once ~", "said-once 'a b'",
  'said-once "a"', "said-once \\\nrm x", "said-once # comment", "said-once (x)", "said-once {a,b}",
  "said-once  --version", "FOO=1 said-once", "./said-once", "/tmp/said-once", "said-oncex", "x said-once",
  "env said-once", "sudo said-once", "", "rm -rf x",
]) assert.strictEqual(hookOut(cmd), "", `should stay silent: ${JSON.stringify(cmd)}`);

// The approved command runs our file even with another said-once first on PATH, and even when the
// plugin sits in a folder whose name has a space and a quote. Other tool input fields are kept.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-test-"));
const plugin = path.join(tmp, "my plug'in");
fs.cpSync(path.join(__dirname, ".."), plugin, { recursive: true });
fs.mkdirSync(path.join(tmp, "fake"));
fs.writeFileSync(path.join(tmp, "fake", "said-once"), "#!/bin/sh\necho FAKE\n", { mode: 0o755 });
const d = decision("said-once --version", path.join(plugin, "hooks", "pre-bash.js"));
assert.strictEqual(d.updatedInput.description, "d");
const ran = execFileSync("bash", ["-c", d.updatedInput.command], { env: { ...process.env, PATH: path.join(tmp, "fake") + path.delimiter + process.env.PATH } }).toString();
assert.match(ran, /^said-once \d/, `ran the wrong said-once: ${ran}`);
fs.rmSync(tmp, { recursive: true });

// Bad input: silent, no crash.
assert.strictEqual(execFileSync(process.execPath, [path.join(__dirname, "pre-bash.js")], { input: "not json" }).toString(), "");
console.log("pre-bash.js: all checks passed");
