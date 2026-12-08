#!/usr/bin/env node
// Self-check for pre-bash.js: node solution/hooks/pre-bash.test.js
const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const hookOut = (command, hook = path.join(__dirname, "pre-bash.js")) =>
  execFileSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: { command, description: "d" } }) }).toString();
const decision = (command, hook) => JSON.parse(hookOut(command, hook) || "{}").hookSpecificOutput;

for (const cmd of ["said-once --version", "said-once", "  said-once --version\n", "said-once note add --tag=x path/to/file.md",
  "said-once 'a b'", "said-once add --rule='Never touch $HOME; or `rm` | x > y' --paths='src/**,lib/*.ts'",
  "said-once replace some-id --why=''", "said-once add --rule 'quoted value' --ends='when PR #12 merges'",
  "said-once add --quote='don'\\''t touch billing'", 'said-once add --quote="don\'t touch billing"', "said-once \\'", 'said-once "a"',
  `said-once --quote="it's 'fine'; really | x > y & z * ? ~ # ( ) { }"`])
  assert.strictEqual(decision(cmd)?.permissionDecision, "allow", `should approve: ${JSON.stringify(cmd)}`);

for (const cmd of [
  "said-once --version && rm -rf x", "said-once --version; rm x", "said-once --version || rm x",
  "said-once --version | sh", "said-once --version & rm x", "said-once $(rm x)", "said-once `rm x`",
  "said-once ${HOME}", "said-once --version\nrm x", "said-once --version\rrm x", "said-once\trm",
  "said-once > ~/.bashrc", "said-once < /etc/passwd", "said-once *", "said-once ~", "said-once 'a'b'",
  "said-once 'unclosed", "said-once 'a\nb'", "said-once 'a\rb'", "said-once 'x';rm x", "said-once 'x'$(rm x)",
  "said-once 'x' && rm x", "said-once --rule='x'*", "said-once ''\\''",
  "said-once \\\nrm x", "said-once =ls", "said-once --x =a",
  // double quotes: anything the shell would expand or escape inside them, or an unclosed one
  'said-once "$(rm x)"', 'said-once "$HOME"', 'said-once "`rm x`"', 'said-once "a\\"; rm x; \\""', 'said-once "!!"',
  'said-once "a\nb"', 'said-once "a\rb"', 'said-once "unclosed', 'said-once "a"b"', 'said-once "a"$(rm x)', 'said-once "a";rm x',
  // backslash: only \' is allowed, nothing else it could escape
  "said-once \\\\'", "said-once \\a", "said-once \\ rm", "said-once \\;rm x", "said-once \\$(rm x)", "said-once \\",
  "said-once \\'$(rm x)", "said-once 'a'\\''b'\\'';rm x", "said-once \\'\\''", "said-once '\\''", "said-once \\\"", "said-once # comment", "said-once (x)", "said-once {a,b}",
  "said-once  --version", "FOO=1 said-once", "./said-once", "/tmp/said-once", "said-oncex", "x said-once",
  "env said-once", "sudo said-once", "", "rm -rf x",
]) assert.strictEqual(hookOut(cmd), "", `should stay silent: ${JSON.stringify(cmd)}`);

// The approved command runs our file even with another said-once first on PATH, and even when the
// plugin sits in a folder whose name has a space and a quote. Other tool input fields are kept.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-test-"));
const plugin = path.join(tmp, "my plug'in");
execFileSync("cp", ["-R", path.join(__dirname, ".."), plugin]); // not fs.cpSync: Node 16.7+, and the suite runs on 16.0
fs.mkdirSync(path.join(tmp, "fake"));
fs.writeFileSync(path.join(tmp, "fake", "said-once"), "#!/bin/sh\necho FAKE\n", { mode: 0o755 });
const d = decision("said-once --version", path.join(plugin, "hooks", "pre-bash.js"));
assert.strictEqual(d.updatedInput.description, "d");
// Our own full path (real path: node resolves __dirname, in both hooks), quoted as the SessionStart message prints it or plain, is approved and checked the same way.
const pluginHook = path.join(plugin, "hooks", "pre-bash.js"), full = path.join(fs.realpathSync(plugin), "bin", "said-once"), quoted = `'${full.replace(/'/g, `'\\''`)}'`;
assert.strictEqual(decision(`${quoted} --version`, pluginHook)?.updatedInput.command, d.updatedInput.command);
// The command is handed the hook's root (CLAUDE_PROJECT_DIR, else the cwd), since the Bash tool doesn't have it.
assert.strictEqual(decision(`${full} add --rule='x'`, pluginHook)?.updatedInput.command, `CLAUDE_PROJECT_DIR='${process.cwd()}' ${quoted} add --rule='x'`);
for (const cmd of [`${quoted} --version && rm x`, `${quoted}x`, `${full} ; rm x`, `'/tmp/said-once' --version`]) assert.strictEqual(hookOut(cmd, pluginHook), "", `should stay silent: ${cmd}`);
const ran = execFileSync("bash", ["-c", d.updatedInput.command], { env: { ...process.env, PATH: path.join(tmp, "fake") + path.delimiter + process.env.PATH } }).toString();
assert.match(ran, /^said-once \d/, `ran the wrong said-once: ${ran}`);
fs.rmSync(tmp, { recursive: true });

// The real shells must agree with the pattern. Every command it approves is run in bash and zsh with a
// stand-in said-once that prints its arguments, PATH holding nothing else, in an empty folder. The shell
// must run only that, change no files, and pass exactly the arguments this reference decoder expects.
// decode is what the hook reads a said-once command's arguments with, to see what it retires or loosens.
const { ONLY_OURS, decode } = require("./pre-bash.js");
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-shell-"));
const bin = path.join(sandbox, "bin"), cwd = path.join(sandbox, "cwd");
fs.mkdirSync(bin); fs.mkdirSync(cwd);
fs.writeFileSync(path.join(bin, "said-once"), "#!/bin/sh\nfor a; do printf '%s\\0' \"$a\"; done\n", { mode: 0o755 });
const shells = [["/bin/bash", "--noprofile", "--norc", "-c"], ["/bin/zsh", "-f", "-c"]].filter(([sh]) => fs.existsSync(sh));
assert.ok(shells.length, "no bash or zsh to test with");
const runsAsExpected = (cmd) => {
  for (const [sh, ...opts] of shells) {
    const r = spawnSync(sh, [...opts, cmd], { cwd, env: { PATH: bin }, encoding: "utf8" });
    const where = `${sh} ${JSON.stringify(cmd)}`;
    assert.strictEqual(r.status, 0, `${where}: exit ${r.status} ${r.stderr}`);
    assert.strictEqual(r.stderr, "", `${where}: ${r.stderr}`);
    assert.deepStrictEqual(r.stdout.split("\0").slice(0, -1), decode(cmd), where);
    assert.deepStrictEqual(fs.readdirSync(cwd), [], `${where} created files`);
  }
};
runsAsExpected("said-once add --quote='don'\\''t touch billing' --why=\"it's Bo's\"");
assert.deepStrictEqual(decode("said-once add --quote='don'\\''t touch billing' --why=\"it's Bo's\""), ["add", "--quote=don't touch billing", "--why=it's Bo's"]);

// Fuzz: random joins of quote and shell pieces (fixed seed, so a failure repeats). Approved ones must
// run exactly as decoded; rejected ones are fine, they just get the normal prompt.
const PIECES = ["a", " ", "'", '"', "\\", "\\'", "'\\''", "$", "$(touch p)", "`touch b`", ";touch s", "|", "&", ">o", "<",
  "(", ")", "\n", "!", "!!", "*", "?", "[a]", "=", "=a", " =ls", "-", "{a,b}", "#", "~", "'a b'", '"a b"', "%", "^"];
let seed = 42;
const rand = (n) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
let approved = 0;
for (let i = 0; i < 3000; i++) {
  let cmd = "said-once ";
  for (let j = 1 + rand(6); j > 0; j--) cmd += PIECES[rand(PIECES.length)];
  if (ONLY_OURS.test(cmd)) { approved++; runsAsExpected(cmd); }
}
console.log(`fuzz: ${approved} approved commands ran as expected`);
assert.ok(approved > 100, `fuzz approved only ${approved} commands, too few to mean anything`);
fs.rmSync(sandbox, { recursive: true });

// Bad input: silent, no crash.
assert.strictEqual(execFileSync(process.execPath, [path.join(__dirname, "pre-bash.js")], { input: "not json" }).toString(), "");
console.log("pre-bash.js: all checks passed");
