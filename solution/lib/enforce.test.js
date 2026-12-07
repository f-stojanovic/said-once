#!/usr/bin/env node
// Self-check for enforcement, end to end through the real command and hooks: node solution/lib/enforce.test.js
const { spawnSync, execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const SOL = path.join(__dirname, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-enforce-"));
const proj = path.join(tmp, "proj");
fs.mkdirSync(path.join(proj, "src"), { recursive: true });
const env = { ...process.env, HOME: tmp, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "gitconfig"), CLAUDE_PROJECT_DIR: proj };
execFileSync("git", ["init", "-q", proj], { env });
execFileSync("git", ["-C", proj, "config", "user.name", "Ada Tester"], { env });

const cli = (...args) => { const r = spawnSync(process.execPath, [path.join(SOL, "bin", "said-once"), ...args], { cwd: proj, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, r.stderr); return r.stdout; };
// Each hook call is a new process, as in Claude Code, so a count that survives here survives a new session.
const hook = (name, tool_input, cwd = proj) => {
  const out = execFileSync(process.execPath, [path.join(SOL, "hooks", name)], { input: JSON.stringify({ tool_input, cwd }), env }).toString();
  return out ? JSON.parse(out).hookSpecificOutput : {};
};
const bash = (command) => hook("pre-bash.js", { command });
const edit = (file_path, cwd) => hook("pre-write.js", { file_path }, cwd);
const counts = () => JSON.parse(fs.readFileSync(path.join(proj, ".claude/said-once/violations.json"), "utf8"));

cli("add", "--rule=Never publish to npm from here", "--why=releases go through CI", "--source=instruction", "--quote=never npm publish, because releases go through CI", "--forbid-command=\\bnpm publish\\b");
cli("add", "--rule=Leave generated files alone", "--why=the build rewrites them", "--source=other", "--detail=d", "--no-edit=src/gen/**, CHANGELOG.md");
const ID = "never-publish-to-npm-from-here", GEN = "leave-generated-files-alone";

// No match: silent.
assert.deepStrictEqual(bash("npm test"), {});
assert.deepStrictEqual(edit(path.join(proj, "src/app.js")), {});

// 1st time: let through, Claude is told (no decision, so the normal permission flow runs).
let o = bash("npm publish --dry-run");
assert.strictEqual(o.permissionDecision, undefined);
assert.match(o.additionalContext, /breaks rule never-publish-to-npm-from-here: "Never publish to npm from here"\. Why: releases go through CI\. Said by: Ada Tester, .*next time it will be blocked/);
// 2nd time (a new process, as a new session would be): blocked, naming the rule, the why and who.
o = bash("cd pkg && npm publish");
assert.strictEqual(o.permissionDecision, "deny");
assert.match(o.permissionDecisionReason, /broken 2 times.*Never publish to npm from here.*Why: releases go through CI.*Said by: Ada Tester.*said-once retire never-publish-to-npm-from-here/);
assert.strictEqual(bash("npm publish").permissionDecision, "deny");

// Our own command is never checked, even when it names the forbidden command, so the rule can always be retired.
assert.strictEqual(bash("said-once list").permissionDecision, "allow");
assert.strictEqual(bash("said-once add --rule='x' --source=other --detail='npm publish'").permissionDecision, "allow");

// Edits: a glob, a folder and a single file, from a subfolder cwd too; outside the project is never matched.
assert.strictEqual(edit(path.join(proj, "src/gen/a/b.ts")).permissionDecision, undefined);
assert.strictEqual(edit(path.join(proj, "src/gen/a/b.ts")).permissionDecision, "deny");
assert.strictEqual(edit("../CHANGELOG.md", path.join(proj, "src")).permissionDecision, "deny");
assert.deepStrictEqual(edit(path.join(tmp, "CHANGELOG.md")), {});

// The counter holds ids and numbers only, nothing else: no rule text, no command, no path.
assert.deepStrictEqual(counts(), { [ID]: 3, [GEN]: 3 });
// ...and it can't be edited to reset a count.
assert.strictEqual(edit(path.join(proj, ".claude/said-once/violations.json")).permissionDecision, "deny");

// Retired: blocking stops and the count goes with it. A rule re-added under the same id starts at 1 (told, not blocked).
cli("retire", ID);
assert.deepStrictEqual(bash("npm publish"), {});
assert.deepStrictEqual(counts(), { [GEN]: 3 });
cli("add", "--rule=Never publish to npm from here", "--why=releases go through CI", "--source=other", "--detail=d", "--forbid-command=npm publish");
assert.strictEqual(bash("npm publish").permissionDecision, undefined);

// A garbled counter file is not trusted, and is rewritten with ids and numbers only.
fs.writeFileSync(path.join(proj, ".claude/said-once/violations.json"), '{"x y": 5, "ok": "3", "__proto__": 1}');
bash("npm publish");
assert.deepStrictEqual(counts(), { [ID]: 1 });

// A never-edit path is protected from Bash too. The live failure: told not to edit LICENSE, Claude ran exactly this, twice.
cli("add", "--rule=Do not edit LICENSE", "--why=legal owns it", "--source=other", "--detail=d", "--no-edit=LICENSE");
const LIC = "do-not-edit-license", APPEND = "printf '\\n' >> LICENSE";
assert.deepStrictEqual(bash("cat LICENSE"), {}); // read-only: silent, not counted
o = bash(APPEND);
assert.strictEqual(o.permissionDecision, undefined);
assert.match(o.additionalContext, /breaks rule do-not-edit-license: "Do not edit LICENSE"\. Why: legal owns it.*next time it will be blocked/);
o = bash(APPEND);
assert.strictEqual(o.permissionDecision, "deny");
assert.match(o.permissionDecisionReason, /broken 2 times.*Do not edit LICENSE.*Why: legal owns it.*Said by: Ada Tester/);
assert.strictEqual(counts()[LIC], 2);
// From a subfolder, the path is resolved against the hook's cwd.
assert.strictEqual(hook("pre-bash.js", { command: "printf '\\n' >> ../LICENSE" }, path.join(proj, "src")).permissionDecision, "deny");
// Daily work on the folder holding it runs, and isn't counted: a linter or tests on ".".
for (const cmd of ["npx eslint .", "npx jest src", "cd src && npm test"]) assert.deepStrictEqual(bash(cmd), {}, cmd);
assert.strictEqual(counts()[LIC], 3); // 2 appends + the subfolder one; the three above added nothing
cli("retire", LIC);
assert.deepStrictEqual(bash(APPEND), {});

// What counts as touching a protected path, without the hook around it.
const { commandTouches } = require("./enforce.js");
const globs = ["LICENSE", "src/gen/**"];
for (const cmd of [APPEND, "printf '\\n'>>LICENSE", "echo x > ./LICENSE", `echo x >> ${proj}/LICENSE`, "cat > LICENSE <<EOF", "sed -i '' s/a/b/ LICENSE",
  "rm LICENSE", "cp x LICENSE", "mv LICENSE x", "tee -a LICENSE", "truncate -s0 license", "rm L*", "git checkout -- LICENSE", "git checkout .",
  "prettier --write .", "rm -rf src", "rm -rf src/gen", "rm src/gen/a.ts", "rm src/*/a.ts", "cd src && rm -rf gen", "ls LICENSE | xargs rm",
  "find . -name LICENSE -delete", "find . -exec touch {} +", "echo $(rm LICENSE)", "cat `rm LICENSE`", "(rm LICENSE)", "bash -c 'printf x >> LICENSE'",
  "python3 -c \"open('LICENSE','a').write('x')\"", "npm run fmt -- --file=LICENSE", "rm L\\ICENSE", 'rm L"IC"ENSE', "echo x &> LICENSE",
  // Strict: the path itself, or a glob reaching it, counts for any command that isn't read-only.
  "npx jest LICENSE", "npx eslint src/gen", "npx eslint src/gen/a.ts", "npx eslint src/*", "npx eslint 'src/**/*.ts'", "node x.js L*", "npx eslint *",
  // A folder holding it counts with a word that clearly modifies files.
  "npx eslint --fix .", "npx prettier --write src", "rm *", "rm -rf ./", "cp -r /tmp/x/ src", "rsync -a --delete x/ .", "git clean -fdx .",
  "git restore src", "git stash -- .", "sed -i.bak s/a/b/ src", "perl -pi -e s/a/b/ .", "find src -type f | xargs chmod 600", "bash -c 'rm -rf src'",
  "chmod -R a-w .", "tar -xf a.tar -C .",
  // Inspection tools that can also write: only when they would write the path.
  "xxd -r dump LICENSE", "xxd x LICENSE", "xxd - LICENSE", "uniq x LICENSE", "uniq - LICENSE", "sort -o LICENSE x", "sort x --output=LICENSE",
  "base64 -i x -o LICENSE", "od -c x > LICENSE"])
  assert.ok(commandTouches(proj, proj, cmd, globs), `should count: ${cmd}`);
for (const cmd of ["cat LICENSE", "head -5 LICENSE 2>&1", "grep MIT LICENSE > /dev/null", "ls -la", "ls src/gen", "git diff LICENSE", "git log -- LICENSE",
  "git add LICENSE", "git commit -m 'update LICENSE'", "find . -name LICENSE", "wc -l LICENSE | head -1", "cd src && ls gen", "npm test", "rm README.md",
  "rm src/app.js", "echo x > src/other.txt", `rm ${tmp}/LICENSE`, "rm ../LICENSE",
  // A folder holding it, with nothing that clearly modifies files: tests, linters, builds, checks.
  "npx eslint .", "npx prettier --check .", "npx jest src", "tsc -p .", "cd src && npm test", "npm test -- .", "pytest .",
  "npx eslint src/*.ts", "npx vitest run src", "go test ./...", "cargo build", "git add .", "du -sh src", "mkdir -p src/other", "rm -rf src/other",
  // Read-only inspection. The first is the live false positive: od wasn't listed, so the whole pipeline counted.
  "tail -c 50 LICENSE | od -c | tail -5", "xxd LICENSE", "xxd -l 64 -c 16 LICENSE", "hexdump -C LICENSE | head", "stat LICENSE", "file LICENSE",
  "wc -c LICENSE", "md5 LICENSE", "md5sum LICENSE", "shasum -a 256 LICENSE", "sha256sum LICENSE", "cksum LICENSE", "strings LICENSE | sort | uniq -c",
  "sort -u LICENSE", "uniq LICENSE", "cut -c1-10 LICENSE | nl", "cat LICENSE | tr a-z A-Z | rev", "base64 -i LICENSE", "jq . src/gen/a.json",
  "git cat-file -p HEAD:LICENSE | diff - LICENSE"])
  assert.ok(!commandTouches(proj, proj, cmd, globs), `should not count: ${cmd}`);

fs.rmSync(tmp, { recursive: true });
console.log("enforce: all checks passed");
