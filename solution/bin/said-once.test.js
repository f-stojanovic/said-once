#!/usr/bin/env node
// Self-check for said-once: node solution/bin/said-once.test.js
const { spawnSync, execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const BIN = path.join(__dirname, "said-once");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-cli-"));
const proj = path.join(tmp, "proj");
fs.mkdirSync(path.join(proj, "src"), { recursive: true });
// Isolated git config so the test never reads or writes the real user's.
const env = { ...process.env, HOME: tmp, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "gitconfig") };
execFileSync("git", ["init", "-q", proj], { env });
const setUser = (name) => execFileSync("git", ["-C", proj, "config", "user.name", name], { env });
setUser("Ada Tester");

const run = (args, cwd = proj) => spawnSync(process.execPath, [BIN, ...args], { cwd, env, encoding: "utf8" });
const ok = (args, cwd) => { const r = run(args, cwd); assert.strictEqual(r.status, 0, `${args.join(" ")} failed: ${r.stderr}`); return r.stdout; };
const bad = (args, match) => { const r = run(args); assert.strictEqual(r.status, 1, `${args.join(" ")} should fail`); assert.match(r.stderr, match); };
const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const RULES = path.join(proj, ".claude/rules/said-once"), ARCHIVE = path.join(proj, ".claude/said-once/archive");
const rule = (id) => fs.readFileSync(path.join(RULES, `${id}.md`), "utf8");

// add, from a subfolder: lands at the repo root, every field spelled out, paths in frontmatter.
assert.match(ok(["add", "--rule=Leave src/checkout alone until the redesign is merged", "--why=the redesign PR rewrites it",
  "--source=instruction", "--quote=don't touch checkout,\n  it's being  redesigned", "--paths=src/checkout/**, lib/*.ts", "--ends=when the redesign PR is merged"], path.join(proj, "src")),
  /added leave-src-checkout-alone-until-the/);
const a = rule("leave-src-checkout-alone-until-the");
assert.ok(a.startsWith('---\npaths:\n  - "src/checkout/**"\n  - "lib/*.ts"\n---\n# Leave src/checkout alone until the redesign is merged\n'), a);
for (const line of ["- **Why:** the redesign PR rewrites it", `- **Said by:** Ada Tester, ${today}`, "- **Source:** the person's instruction in a session\n- **Their words:** \"don't touch checkout, it's being redesigned\"\n",
  "- **Applies to:** src/checkout/**, lib/*.ts", "- **Ends:** when the redesign PR is merged (not checked automatically: not a date, tag, branch or path)", "- **Status:** active"]) assert.ok(a.includes(line), line);

// add with only the rule and its source: nothing invented, no frontmatter. --flag value form works too.
ok(["add", "--rule", "Use pnpm,\nnot npm", "--source", "claude-md", "--quote", "We use pnpm."]);
const b = rule("use-pnpm-not-npm");
assert.ok(b.startsWith("# Use pnpm, not npm\n"), b);
for (const line of ["- **Why:** reason not given", '- **Source:** an existing line in CLAUDE.md\n- **Line in CLAUDE.md:** "We use pnpm."\n', "- **Applies to:** the whole project", "- **Ends:** no end set"]) assert.ok(b.includes(line), line);

// duplicate refused; same slug but different text gets -2.
bad(["add", "--rule=use PNPM, not npm ", "--source=other", "--detail=x"], /already exists as use-pnpm-not-npm/);
assert.match(ok(["add", "--rule=Use pnpm not npm!", "--separate", "--source=other", "--detail=team habit, nobody remembers who said it"]), /added use-pnpm-not-npm-2/);
assert.ok(rule("use-pnpm-not-npm-2").includes("- **Source:** other\n- **Details:** team habit, nobody remembers who said it\n"));

// a failed command: the command and what went wrong in Claude's own words; never an error-output quote.
ok(["add", "--rule=Run tests with pnpm test, not npm test", "--source=failed-command", "--command=npm test", "--detail=npm can't find the workspace packages"]);
assert.ok(rule("run-tests-with-pnpm-test-not").includes('- **Source:** a command that failed\n- **Command:** "npm test"\n- **What went wrong:** npm can\'t find the workspace packages\n'));
// a lesson's why is what went wrong, and Claude learned it in Ada's session: nobody said it.
assert.ok(rule("run-tests-with-pnpm-test-not").includes(`- **Why:** npm can't find the workspace packages\n- **Learned by:** Claude, from a command that failed in Ada Tester's session, ${today}\n`), rule("run-tests-with-pnpm-test-not"));
assert.ok(!/Said by|reason not given/.test(rule("run-tests-with-pnpm-test-not")));
bad(["add", "--rule=y", "--source=failed-command", "--command=npm test", "--detail=d", "--quote=Error: token=abc"], /--quote does not go with --source=failed-command \(don't store error output/);
bad(["add", "--rule=y", "--source=failed-command", "--command=npm test"], /--source=failed-command needs --detail/);
bad(["add", "--rule=y", "--source=failed-command", "--detail=d"], /needs --command/);

// strict: no source, an unknown kind, a missing or blank detail, or a detail of another kind is refused.
bad(["add", "--rule=y"], /--source is required, one of: instruction, failed-command, claude-md, other/);
bad(["add", "--rule=y", "--source=session"], /--source is required, one of/);
bad(["add", "--rule=y", "--source=instruction"], /--source=instruction needs --quote/);
bad(["add", "--rule=y", "--source=instruction", "--quote=  \n "], /needs --quote/);
bad(["add", "--rule=y", "--source=instruction", "--quote=q", "--detail=d"], /--detail does not go with --source=instruction/);
bad(["add", "--rule=y", "--source=other"], /--source=other needs --detail/);
bad(["add", "--rule=y", "--source=claude-md", "--quote=l", "--command=c"], /--command does not go with/);
assert.ok(!fs.existsSync(path.join(RULES, "y.md")), "a refused add writes nothing");

// a reason in the quote or the rule, with no --why, is refused; with --why it is kept as the Why.
bad(["add", "--rule=Don't edit CHANGELOG.md by hand", "--source=instruction", "--quote=don't touch the changelog because it is generated from them"], /give a reason \("because …"\): put it in --why/);
bad(["add", "--rule=Squash commits so that the changelog stays clean", "--source=other", "--detail=d"], /"so that …"/);
assert.ok(!fs.existsSync(path.join(RULES, "don-t-edit-changelog-md-by.md")), "a refused add writes nothing");
ok(["add", "--rule=Don't edit CHANGELOG.md by hand", "--why=the changelog is generated from the commits", "--source=instruction", "--quote=don't touch the changelog because it is generated from them"]);
assert.ok(rule("don-t-edit-changelog-md-by").includes("- **Why:** the changelog is generated from the commits\n"));
bad(["replace", "use-pnpm-not-npm-2", "--rule=Use pnpm because npm breaks the lockfile"], /put it in --why/);

// enforcement fields: a regex, checked; paths, checked; both written, carried over by replace, changed by it.
bad(["add", "--rule=z", "--source=other", "--detail=d", "--forbid-command=npm (publish"], /not a valid regex/);
for (const re of [".*", ".", "\\S", "\\w", "[a-z]"]) bad(["add", "--rule=z", "--source=other", "--detail=d", `--forbid-command=${re}`], /matches every command/);
bad(["add", "--rule=z", "--source=other", "--detail=d", "--no-edit=../x/**"], /inside the project/);
ok(["add", "--rule=Never publish from a laptop", "--source=other", "--detail=d", "--forbid-command=\\bnpm publish\\b", "--no-edit=dist/**, release.json"]);
assert.ok(rule("never-publish-from-a-laptop").includes("- **Forbids command:** /\\bnpm publish\\b/\n- **Never edit:** dist/**, release.json\n- **Status:** active"), rule("never-publish-from-a-laptop"));
ok(["replace", "never-publish-from-a-laptop", "--rule=Never publish from a laptop, use CI", "--why=CI signs the package"]);
assert.ok(rule("never-publish-from-a-laptop").includes("- **Forbids command:** /\\bnpm publish\\b/\n- **Never edit:** dist/**, release.json\n"));
ok(["replace", "never-publish-from-a-laptop", "--rule=Never publish from a laptop, use CI", "--forbid-command=", "--no-edit=dist/**"]);
assert.ok(!rule("never-publish-from-a-laptop").includes("Forbids command") && rule("never-publish-from-a-laptop").includes("(changed: forbids, noEdit)"), rule("never-publish-from-a-laptop"));

// bad input
bad(["add"], /--rule is required/);
bad(["add", "--rule=x", "--reason=y"], /unknown option --reason/);
bad(["add", "--rule=x", "--source=other", "--detail=d", "--paths=../outside/**"], /inside the project/);
bad(["add", "--rule=x", "--source=other", "--detail=d", "--paths=/etc/**"], /inside the project/);
bad(["replace", "nope", "--rule=x"], /no active rule with id nope/);
bad(["retire", "../../etc"], /give the rule's id/);
bad(["frobnicate"], /usage/);

// replace: same id; "Said by" stays the original author (carried-over fields are theirs); the changer gets
// a "Changed by" line naming what they changed; old version archived as replaced.
setUser("Bo Other");
ok(["replace", "leave-src-checkout-alone-until-the", "--rule=Leave src/checkout alone until the redesign ships", "--ends="]);
const r = rule("leave-src-checkout-alone-until-the");
for (const line of ["# Leave src/checkout alone until the redesign ships", "- **Why:** the redesign PR rewrites it",
  `- **Said by:** Ada Tester, ${today}\n- **Changed by:** Bo Other, ${today} (changed: rule, ends)\n`,
  "- **Applies to:** src/checkout/**, lib/*.ts", "- **Ends:** no end set",
  '- **Replaces:** "Leave src/checkout alone until the redesign is merged" (old version: .claude/said-once/archive/leave-src-checkout-alone-until-the.1.md)'])
  assert.ok(r.includes(line), `${line}\n---\n${r}`);
assert.ok(r.startsWith('---\npaths:\n  - "src/checkout/**"'));
const old = fs.readFileSync(path.join(ARCHIVE, "leave-src-checkout-alone-until-the.1.md"), "utf8");
assert.ok(old.includes("# Leave src/checkout alone until the redesign is merged"));
assert.ok(old.includes(`- **Status:** replaced on ${today} by Bo Other`));
assert.ok(!old.includes("Changed by"), "the first version had no changer");

// a second replace by someone else: original author kept, only the latest changer in the live file,
// Bo's change still readable in the archive copy.
setUser("Cy Third");
bad(["replace", "leave-src-checkout-alone-until-the", "--rule=Leave src/checkout alone until the redesign ships", "--why=the redesign PR rewrites it"], /nothing to change/);
assert.ok(!fs.existsSync(path.join(ARCHIVE, "leave-src-checkout-alone-until-the.2.md")), "a no-op replace archives nothing");
ok(["replace", "leave-src-checkout-alone-until-the", "--rule=Third wording", "--paths="]);
const r2 = rule("leave-src-checkout-alone-until-the");
assert.ok(r2.startsWith("# Third wording"), "--paths= clears the folder limit");
assert.ok(r2.includes(`- **Said by:** Ada Tester, ${today}\n- **Changed by:** Cy Third, ${today} (changed: rule, paths)\n`), r2);
assert.ok(!r2.includes("Bo Other"));
assert.ok(fs.readFileSync(path.join(ARCHIVE, "leave-src-checkout-alone-until-the.2.md"), "utf8").includes(`- **Changed by:** Bo Other, ${today} (changed: rule, ends)`));

// replace and the source: kept when not given (r2 above kept Ada's exact words), details merged within
// the same kind, all of them new when the kind changes.
assert.ok(r2.includes("- **Their words:** \"don't touch checkout, it's being redesigned\"\n"), r2);
const FC = "run-tests-with-pnpm-test-not";
ok(["replace", FC, "--rule=Run tests with pnpm test", "--detail=npm skips the workspace packages"]);
assert.ok(rule(FC).includes('- **Command:** "npm test"\n- **What went wrong:** npm skips the workspace packages\n'), rule(FC));
assert.ok(rule(FC).includes("(changed: rule, why, source)") && rule(FC).includes("- **Why:** npm skips the workspace packages\n- **Learned by:** Claude"), rule(FC));
bad(["replace", FC, "--rule=z", "--quote=Error: token=abc"], /--quote does not go with --source=failed-command/);
ok(["replace", FC, "--rule=Run tests with pnpm test", "--source=instruction", "--quote=use pnpm test"]);
assert.ok(rule(FC).includes("- **Source:** the person's instruction in a session\n- **Their words:** \"use pnpm test\"\n") && !rule(FC).includes("Command"), rule(FC));
bad(["replace", FC, "--rule=z", "--source=other"], /--source=other needs --detail/);

// rules written before source kinds: free text is kept as "other"; "not given" has to be told a source.
const legacy = (id, source) => fs.writeFileSync(path.join(RULES, `${id}.md`),
  `# ${id}\n\n- **Why:** w\n- **Said by:** Old Author, 2026-01-01\n- **Source:** ${source}\n- **Applies to:** the whole project\n- **Ends:** no end set\n- **Status:** active\n- **Id:** ${id}\n`);
legacy("old-free-text", "said in standup");
ok(["replace", "old-free-text", "--rule=old free text, reworded"]);
assert.ok(rule("old-free-text").includes("- **Source:** other\n- **Details:** said in standup\n"), rule("old-free-text"));
assert.ok(rule("old-free-text").includes("(changed: rule)"), "same meaning, so the source is not listed as changed");
legacy("old-not-given", "not given");
bad(["replace", "old-not-given", "--rule=z"], /--source is required/);
ok(["replace", "old-not-given", "--rule=z", "--source=instruction", "--quote=it's what we do"]);
assert.ok(rule("old-not-given").includes('- **Their words:** "it\'s what we do"\n'));

// retire: gone from the loaded folder, archived with reason; without a reason nothing is invented.
setUser("Bo Other");
ok(["retire", "use-pnpm-not-npm", "--why=we moved to bun"]);
assert.ok(!fs.existsSync(path.join(RULES, "use-pnpm-not-npm.md")));
const ret = fs.readFileSync(path.join(ARCHIVE, "use-pnpm-not-npm.1.md"), "utf8");
assert.ok(ret.includes(`- **Status:** retired on ${today} by Bo Other\n- **Retired because:** we moved to bun`), ret);
ok(["retire", "use-pnpm-not-npm-2"]);
assert.ok(fs.readFileSync(path.join(ARCHIVE, "use-pnpm-not-npm-2.1.md"), "utf8").includes("- **Retired because:** reason not given"));

// list
const list = ok(["list"]);
assert.match(list, /leave-src-checkout-alone-until-the  \[active\]\n  rule: Third wording\n  applies to: the whole project/);
assert.ok(!list.includes("use-pnpm"), "retired rules are not listed by default");
assert.match(ok(["list", "--all"]), /use-pnpm-not-npm  \[retired on/);

// secrets: refused in every field of add, replace and retire, before anything is written or echoed back.
// Values are built at runtime so no file in the repo holds a token (./check greps for them).
fs.writeFileSync(path.join(proj, ".env"), "DB_PASSWORD=pineapple\nNODE_ENV=production\n");
const tok = ["ghp_", "Zq8", "x".repeat(10), "7Lm2Pw9Rt4Yk1Vb6Nc3Hd5Js0"].join("");
const snapshot = () => { const out = {}; const walk = (d) => { if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : (out[p] = fs.readFileSync(p, "utf8")); } }; walk(path.join(proj, ".claude")); return out; };
const refused = (args, flag, secret) => {
  const before = snapshot(), r = run(args);
  assert.strictEqual(r.status, 1, `${flag} should be refused`);
  assert.match(r.stderr, new RegExp(`refused, nothing was written[\\s\\S]*  ${flag}: [\\s\\S]*where it lives`));
  for (let i = 0; i + 8 <= secret.length; i++) assert.ok(!(r.stdout + r.stderr).toLowerCase().includes(secret.slice(i, i + 8).toLowerCase()), `${flag}: printed part of the secret back`);
  assert.deepStrictEqual(snapshot(), before, `${flag}: something was written`);
};
const ADD = ["add", "--rule=Deploy through staging", "--source=instruction", "--quote=deploy through staging"];
const withFlag = (args, flag, v) => [...args.filter((a) => !a.startsWith(`--${flag}=`)), `--${flag}=${v}`];
for (const [flag, v] of [["rule", `Use ${tok} for the API`], ["why", "the password is pineapple"], ["quote", "the staging password is pineapple, deploy through staging"],
  ["paths", `/abs/${tok}`], ["ends", `when ${tok} expires`]]) refused(withFlag(ADD, flag, v), `--${flag}`, v.includes(tok) ? tok : "pineapple");
refused(["add", "--rule=Use the api", "--source=failed-command", `--command=curl -H 'Authorization: Bearer ${tok}' api`, "--detail=401"], "--command", tok);
refused(["add", "--rule=Use the db", "--source=other", "--detail=it uses DB_PASSWORD=pineapple"], "--detail", "pineapple");
assert.match(run(withFlag(ADD, "why", "Pineapple is the db password")).stderr, /--why: the value of DB_PASSWORD in \.env/);
refused(["replace", "leave-src-checkout-alone-until-the", "--rule=Third wording", `--why=token ${tok}`], "--why", tok);
refused(["retire", "leave-src-checkout-alone-until-the", "--why=the password was pineapple"], "--why", "pineapple");
// What the refusal asks for goes through, and so does a .env value that isn't a secret.
ok(withFlag(withFlag(ADD, "quote", "the staging password is [secret removed], deploy through staging"), "why", "the staging password is in .env as DB_PASSWORD; never deploy to production on Fridays"));

// A secret already on disk (a rule edited by hand) can't be refused, so it's blanked wherever it's written next.
legacy("hand-edited", "said in standup");
fs.writeFileSync(path.join(RULES, "hand-edited.md"), rule("hand-edited").replace("- **Why:** w", "- **Why:** the password is pineapple"));
assert.match(ok(["replace", "hand-edited", "--rule=hand edited, reworded"]), /removed what looked like a secret from \.claude\/said-once\/archive\/hand-edited\.1\.md \(Why\)\n.*removed what looked like a secret from \.claude\/rules\/said-once\/hand-edited\.md \(Why\)/);
ok(["retire", "hand-edited"]);
for (const [f, text] of Object.entries(snapshot())) assert.ok(!text.toLowerCase().includes("pineapple") && !text.includes(tok), `secret kept in ${f}`);
fs.rmSync(path.join(proj, ".env"));

// --replaces-claude-md: the contradicted line goes (every copy, list marker or not), is named in the rule, the rest
// of CLAUDE.md is untouched. A line that isn't there refuses the whole command.
const CMD = path.join(proj, "CLAUDE.md");
fs.writeFileSync(CMD, "# Proj\r\n\r\n- Use npm for everything\r\nKeep this line\r\nUse npm for everything\r\n");
const beforeMissing = snapshot();
bad(["add", "--rule=Use pnpm", "--source=instruction", "--quote=we switched to pnpm", "--replaces-claude-md=Use yarn"], /no line in CLAUDE.md or \.claude\/CLAUDE.md reads: Use yarn\n.*Nothing was written/);
assert.deepStrictEqual(snapshot(), beforeMissing);
assert.match(ok(["add", "--rule=Use pnpm", "--source=instruction", "--quote=we switched to pnpm", "--replaces-claude-md=- Use npm for everything"]), /added use-pnpm: .*\nremoved the contradicted line from CLAUDE.md/);
assert.strictEqual(fs.readFileSync(CMD, "utf8"), "# Proj\r\n\r\nKeep this line\r\n");
assert.ok(rule("use-pnpm").includes('- **Replaces:** CLAUDE.md line "- Use npm for everything" (removed from CLAUDE.md)\n'), rule("use-pnpm"));
// replace: the line alone counts as a change; .claude/CLAUDE.md is looked at too.
fs.writeFileSync(path.join(proj, ".claude", "CLAUDE.md"), "Run tests with npm test\n");
assert.match(ok(["replace", "use-pnpm", "--rule=Use pnpm", "--replaces-claude-md=Run tests with npm test"]), /removed the contradicted line from \.claude\/CLAUDE\.md/);
assert.ok(rule("use-pnpm").includes('(changed: CLAUDE.md line)') && rule("use-pnpm").includes('; .claude/CLAUDE.md line "Run tests with npm test" (removed from .claude/CLAUDE.md)'), rule("use-pnpm"));
assert.strictEqual(fs.readFileSync(path.join(proj, ".claude", "CLAUDE.md"), "utf8"), "");

// no git user.name: says so instead of guessing.
execFileSync("git", ["-C", proj, "config", "--unset", "user.name"], { env });
ok(["add", "--rule=Nameless", "--source=other", "--detail=d"]);
assert.ok(rule("nameless").includes(`- **Said by:** unknown (git user.name not set), ${today}`));

// a correction of an active rule is refused as an add (it would sit beside the rule it contradicts): it names the
// rule and asks for replace <id> or --separate. Caught by words alone, and by paths alone.
ok(["add", "--rule=Every rule in src/rules needs a matching test file", "--paths=src/rules/**", "--source=instruction", "--quote=every rule in src/rules needs a matching test file"]);
const OLD = "every-rule-in-src-rules-needs";
const FIX = ["--source=instruction", "--why=the old ones are covered by the corpus tests",
  "--quote=Actually, in src/rules, only new rules require a test file, since the old ones are covered by the corpus tests."];
const refusedAsSame = new RegExp(`looks like the same rule[\\s\\S]*replace <id>[\\s\\S]*--separate[\\s\\S]*${OLD}: Every rule in src/rules needs a matching test file`);
for (const r of ["In src/rules, only new rules require a test file", "In src/rules only new rules need a matching test file; old rules are covered by the corpus tests"])
  bad(["add", `--rule=${r}`, ...FIX], refusedAsSame);
bad(["add", "--rule=Snapshot fixtures are generated", "--source=other", "--detail=d", "--paths=src/rules/*.test.ts"], refusedAsSame);
assert.deepStrictEqual(fs.readdirSync(RULES).filter((f) => f.startsWith("in-src")), [], "a refused add writes nothing");
ok(["replace", OLD, "--rule=In src/rules, only new rules require a test file", ...FIX]);
assert.ok(rule(OLD).includes("\n# In src/rules, only new rules require a test file\n") && fs.existsSync(path.join(ARCHIVE, `${OLD}.1.md`)));
// --separate: they are different rules, add it anyway. An unrelated rule needs no flag.
bad(["add", "--rule=Each file in src/rules exports one function", "--paths=src/rules/**", "--source=other", "--detail=d"], /looks like the same rule/);
assert.match(ok(["add", "--rule=Each file in src/rules exports one function", "--paths=src/rules/**", "--separate", "--source=other", "--detail=d"]), /added each-file-in-src-rules-exports/);
ok(["add", "--rule=Run the linter before pushing", "--source=other", "--detail=d"]);

assert.match(ok(["--version"]), /^said-once \d/);
fs.rmSync(tmp, { recursive: true });
console.log("said-once: all checks passed");
