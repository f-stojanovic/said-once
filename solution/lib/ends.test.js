#!/usr/bin/env node
// Self-check for ends.js, `said-once check-ends`, post-bash.js and the session-start report: node solution/lib/ends.test.js
const { spawnSync, execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { loosens } = require("./enforce.js");
const { today } = require("./ends.js");

const BIN = path.join(__dirname, "..", "bin", "said-once"), HOOKS = path.join(__dirname, "..", "hooks");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-ends-"));
const proj = path.join(tmp, "proj");
const env = { ...process.env, HOME: tmp, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "gitconfig"), CLAUDE_PROJECT_DIR: proj };
const git = (...a) => execFileSync("git", ["-C", proj, ...a], { env, stdio: "pipe" }).toString().trim();
const put = (f, t = "x\n") => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), t); };
fs.mkdirSync(proj);
git("init", "-q", "-b", "main");
git("config", "user.name", "Ada Tester"); git("config", "user.email", "ada@test.invalid");
put("old.txt"); put("src/old/a.ts"); put("scripts/deploy.sh");
git("add", "."); git("commit", "-qm", "one");
git("checkout", "-qb", "redesign"); put("new.txt"); git("add", "."); git("commit", "-qm", "redesign");
git("checkout", "-qb", "feature"); put("feat.txt"); git("add", "."); git("commit", "-qm", "feature");
git("checkout", "-q", "main"); git("branch", "fresh");

const run = (args) => spawnSync(process.execPath, [BIN, ...args], { cwd: proj, env, encoding: "utf8" });
const ok = (args) => { const r = run(args); assert.strictEqual(r.status, 0, `${args.join(" ")}: ${r.stderr}`); return r.stdout; };
const bad = (args, match) => { const r = run(args); assert.strictEqual(r.status, 1, `${args.join(" ")} should fail`); assert.match(r.stderr, match); };
const add = (rule, ends, ...more) => ok(["add", `--rule=${rule}`, "--source=other", "--detail=d", `--ends=${ends}`, ...more]).match(/added ([a-z0-9-]+)/)[1];
const RULES = path.join(proj, ".claude/rules/said-once"), ARCHIVE = path.join(proj, ".claude/said-once/archive");
const rule = (id) => fs.readFileSync(path.join(RULES, `${id}.md`), "utf8");
const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();

// Refused: malformed, or already come. Nothing is written.
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=date:Friday"], /not a date: give it as date:YYYY-MM-DD.*plain text/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=date:2026-02-30"], /not a date/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=date:2020-01-01"], /already passed/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=merged:nope"], /no branch nope/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=merged:fresh"], /no commits of its own/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=gone:missing.txt"], /already doesn't exist/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=exists:old.txt"], /already exists/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=gone:../x"], /inside the project/);
bad(["add", "--rule=r", "--source=other", "--detail=d", "--ends=tag:"], /needs a value/);
assert.ok(!fs.existsSync(RULES), "a refused add writes nothing");

// Accepted, stored with what it means; free text kept with a note.
const ids = {
  date: add("Freeze the API", `date:${today()}`), tag: add("No new deps", "tag:v1"), merged: add("Leave checkout alone", "merged:redesign"),
  gone: add("Keep old.txt in sync", "gone:old.txt"), exists: add("Use the stub", "exists:real.txt"), text: add("Be careful", "when the moon is full"),
};
assert.ok(rule(ids.merged).includes("- **Ends:** merged:redesign (checked by said-once: when branch redesign is merged into the main branch)\n"), rule(ids.merged));
assert.ok(rule(ids.date).includes(`- **Ends:** date:${today()} (checked by said-once: after ${today()}, the last day it applies)\n`));
assert.ok(rule(ids.text).includes("- **Ends:** when the moon is full (not checked automatically: not a date, tag, branch or path)\n"));

// Nothing has come yet: check-ends retires nothing; a non-git command makes post-bash say nothing.
assert.strictEqual(ok(["check-ends"]), "");
const postBash = (command) => execFileSync(process.execPath, [path.join(HOOKS, "post-bash.js")], { input: JSON.stringify({ tool_input: { command }, cwd: proj }), env }).toString().trim();
assert.strictEqual(postBash("git status"), "");

// Each end comes. A git command retires them all and tells Claude; the free-text one stays.
git("tag", "v1"); git("merge", "-q", "--ff-only", "redesign"); fs.rmSync(path.join(proj, "old.txt")); put("real.txt");
fs.writeFileSync(path.join(RULES, `${ids.date}.md`), rule(ids.date).replace(`date:${today()}`, "date:2020-01-01")); // past, as if days went by
assert.strictEqual(postBash("ls"), "", "only git/gh commands run the check");
const said = JSON.parse(postBash("git merge redesign")).hookSpecificOutput;
assert.strictEqual(said.hookEventName, "PostToolUse");
for (const why of ["2020-01-01 has passed", "tag v1 exists", "branch redesign was merged into main", "old.txt no longer exists", "real.txt now exists"]) assert.ok(said.additionalContext.includes(why), why);
assert.deepStrictEqual(fs.readdirSync(RULES), [`${ids.text}.md`]);
const arch = fs.readFileSync(path.join(ARCHIVE, `${ids.merged}.1.md`), "utf8");
assert.ok(arch.includes(`- **Status:** retired on ${today()} by said-once: its end came\n- **Retired because:** branch redesign was merged into main\n`), arch);
assert.strictEqual(ok(["check-ends"]), "", "nothing left to retire");

// Stale: a rule whose paths are gone, one waiting on a deleted branch, and CLAUDE.md lines naming a missing path.
// None is retired; session start reports them and anything it retired, briefly.
const staleId = add("Don't touch src/old/a.ts", "merged:feature", "--paths=src/old/**", "--no-edit=scripts/deploy.sh");
git("checkout", "-qb", "feature2"); put("f.txt"); git("add", "."); git("commit", "-qm", "f"); git("checkout", "-q", "main");
const soonId = add("Until feature2 lands", "merged:feature2");
git("branch", "-D", "feature"); fs.rmSync(path.join(proj, "src/old"), { recursive: true }); fs.rmSync(path.join(proj, "scripts/deploy.sh"));
git("merge", "-q", "--no-edit", "feature2");
put("CLAUDE.md", "# Proj\nUse pnpm/yarn, and/or `Node.js`.\nDeploy with `scripts/deploy.sh`.\nSee scripts/deploy.sh.\nTests live in src/.\n");
const out = execFileSync(process.execPath, [path.join(HOOKS, "session-start.js")], { env }).toString();
assert.ok(out.includes(`Retired just now, their end came (they no longer apply): ${soonId} (branch feature2 was merged into main).`), out);
assert.ok(out.includes(`May be out of date, they name what no longer exists: rule ${staleId} (src/old, scripts/deploy.sh, src/old/a.ts, its end, branch feature, no longer exists); CLAUDE.md line 3 (scripts/deploy.sh); CLAUDE.md line 4 (scripts/deploy.sh). Ask the person`), out);
assert.ok(fs.existsSync(path.join(RULES, `${staleId}.md`)), "a stale rule is never retired by itself");

// Changing when an enforced rule ends asks the person; the same end, as said-once stored it, doesn't.
const enforced = add("Never publish", `date:${tomorrow}`, "--forbid-command=\\bnpm publish\\b");
assert.match(loosens(proj, ["replace", enforced, "--rule=Never publish", `--ends=date:${today()}`]), /changes when rule/);
assert.strictEqual(loosens(proj, ["replace", enforced, "--rule=Never publish!", `--ends=date:${tomorrow}`]), null);

// Remotes: a bare repo is origin; "hub" is a second clone standing in for GitHub, where branches are pushed and merged.
const at = (dir) => (...a) => execFileSync("git", ["-C", dir, ...a], { env, stdio: "pipe" }).toString().trim();
const origin = path.join(tmp, "origin.git"), hub = at(path.join(tmp, "hub"));
execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin], { env });
execFileSync("git", ["clone", "-q", origin, path.join(tmp, "hub")], { env, stdio: "pipe" });
hub("config", "user.name", "Hub"); hub("config", "user.email", "hub@test.invalid");
const commit = (g, dir, f) => { fs.writeFileSync(path.join(dir, f), "x\n"); g("add", "."); g("commit", "-qm", f); };
commit(hub, path.join(tmp, "hub"), "base.txt"); hub("push", "-q", "origin", "main");
const pushBranch = (b) => { hub("checkout", "-qb", b, "main"); commit(hub, path.join(tmp, "hub"), `${b}.txt`); hub("push", "-q", "origin", b); hub("checkout", "-q", "main"); };
const mergeOnHub = (b) => { hub("merge", "-q", "--no-ff", "--no-edit", b); hub("push", "-q", "origin", "main"); };
const inProj = (dir) => {
  const r = (args) => spawnSync(process.execPath, [BIN, ...args], { cwd: dir, env: { ...env, CLAUDE_PROJECT_DIR: dir }, encoding: "utf8" });
  return { add: (b) => { const o = r(["add", `--rule=Wait for ${b}`, "--source=other", "--detail=d", `--ends=merged:${b}`]); assert.strictEqual(o.status, 0, o.stderr); },
    ends: () => r(["check-ends"]).stdout };
};

// A clone (origin/HEAD set): a branch that exists only on origin can be waited for; a merge on the hub ends the rule
// once it is fetched, without pulling main.
const cloneDir = path.join(tmp, "clone"), clone = at(cloneDir);
pushBranch("r1");
execFileSync("git", ["clone", "-q", origin, cloneDir], { env, stdio: "pipe" });
const c = inProj(cloneDir);
c.add("r1");
mergeOnHub("r1");
assert.strictEqual(c.ends(), "", "not fetched yet: it can't know");
clone("fetch", "-q");
assert.strictEqual(c.ends(), "retired wait-for-r1: branch r1 was merged into origin/main\n");

// A repo whose origin was added by hand (git init, remote add, push -u): before git 2.48, fetch never sets origin/HEAD
// (removed below to act like it). Fetching a merge still ends the rule, without pulling main.
const manDir = path.join(tmp, "manual"), man = at(manDir);
fs.mkdirSync(manDir); man("init", "-q", "-b", "main"); man("remote", "add", "origin", origin); man("fetch", "-q");
man("checkout", "-q", "-b", "main", "--track", "origin/main");
pushBranch("r2"); man("fetch", "-q");
const m = inProj(manDir);
m.add("r2");
mergeOnHub("r2"); man("fetch", "-q"); man("remote", "set-head", "origin", "-d");
assert.strictEqual(m.ends(), "retired wait-for-r2: branch r2 was merged into origin/main\n");

// Merged and the branch deleted on the hub (GitHub's "delete branch"), then fetched with --prune: the ref is gone before
// said-once could see the merge, so the rule is reported as out of date, not retired.
pushBranch("r3"); clone("fetch", "-q");
c.add("r3");
mergeOnHub("r3"); hub("push", "-q", "origin", "--delete", "r3"); clone("fetch", "-q", "--prune");
assert.strictEqual(c.ends(), "");
assert.ok(require("./ends.js").stale(cloneDir).includes("rule wait-for-r3 (its end, branch r3, no longer exists)"));

fs.rmSync(tmp, { recursive: true });
console.log("ends: all checks passed");
