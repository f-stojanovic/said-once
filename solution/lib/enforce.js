// Shared by the said-once command and the hooks: reads rule files, and turns an action that breaks
// a rule into the hook's answer. 1st time: Claude is told. From the 2nd: blocked.
const fs = require("fs");
const path = require("path");
const { REMOVED } = require("./secrets.js");

const rulesDir = (root) => path.join(root, ".claude", "rules", "said-once");
// said-once's own files: written only by the said-once command, never by Edit/Write or another Bash command.
const OWN = [".claude/rules/said-once/**", ".claude/said-once/**"];
const OWN_DENY = "Rules in .claude/rules/said-once/ and said-once's own files in .claude/said-once/ (the counter, the archive) are changed only by the said-once command. Use: said-once add --rule='…' --source=… (run it without --source to see the kinds), said-once replace <id> --rule='…', or said-once retire <id> (said-once list shows ids).";
const countsFile = (root) => path.join(root, ".claude", "said-once", "violations.json");

// A rule file: optional paths frontmatter, "# rule" title, then "- **Label:** value" lines.
function read(file) {
  const text = fs.readFileSync(file, "utf8");
  const fields = {};
  for (const m of text.matchAll(/^- \*\*([^*]+):\*\* (.*)$/gm)) fields[m[1]] = m[2];
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  const paths = fm ? [...fm[1].matchAll(/^\s+- (".*")$/gm)].map((m) => JSON.parse(m[1])) : [];
  return { file, text, rule: (text.match(/^# (.*)$/m) || [])[1] || "", fields, paths };
}
const ruleFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => read(path.join(dir, f))) : []);

// What a rule lets code check. Stored as "- **Forbids command:** /regex/" and "- **Never edit:** a/**, b/*.ts".
// A line the secret filter blanked is no pattern: as a regex, "[removed by …]" would match nearly every command.
const forbidsOf = (fields) => (fields["Forbids command"] || "").match(/^\/([\s\S]+)\/$/)?.[1] || "";
const noEditOf = (fields) => (fields["Never edit"] && fields["Never edit"] !== REMOVED ? fields["Never edit"].split(", ") : []);
// The file name is the id (retire and replace find a rule by it), so a blanked Id line can't break the count.
const idOf = (r) => path.basename(r.file, ".md");

// The counter holds only {id: number}: anything else found in the file is dropped, never written back.
function counts(root) {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(countsFile(root), "utf8")); } catch {}
  return Object.fromEntries(Object.entries(c && typeof c === "object" ? c : {}).filter(([id, n]) => /^[a-z0-9-]+$/.test(id) && Number.isInteger(n) && n > 0));
}
function saveCounts(root, c) {
  fs.mkdirSync(path.dirname(countsFile(root)), { recursive: true });
  fs.writeFileSync(countsFile(root), JSON.stringify(c, null, 2) + "\n");
}
function forget(root, id) {
  const c = counts(root);
  if (id in c) { delete c[id]; saveCounts(root, c); }
}

// Bash can change a never-edit file too (printf x >> LICENSE). Unless a command is plainly read-only, it breaks the rule
// when it names the path or a glob reaching it (strict), or a folder holding it (`.`, `src`) together with a word that
// clearly modifies files (rm -rf src, prettier --write .), so `npx jest src` and `eslint .` run. Quotes and backslashes
// are dropped before splitting, so `git commit -m "fix LICENSE"` is let through only because commit is listed.
// shortcut: paths the text doesn't show ($VAR, ~, git -C, a script that writes the file) are missed, and so is a folder
// changed by a verb not listed below (prettier -w ., npm run format); a before/after hash in PostToolUse would catch
// those, but only after the change.
const READ_ONLY = new Set(("cat less more head tail ls grep egrep fgrep rg ag ack wc diff cmp file stat du df cd pwd echo printf test [ which type " +
  "realpath readlink basename dirname true od hexdump strings md5 md5sum shasum sha1sum sha224sum sha256sum sha384sum sha512sum b2sum " +
  "cksum sum nl cut tr tac rev column comm join paste fold fmt expand unexpand jq zcat gzcat bzcat xzcat").split(" "));
const GIT_READ_ONLY = new Set("status diff log show blame ls-files ls-tree cat-file grep add commit push fetch rev-parse".split(" "));
// File operands, skipping an option's value (xxd -l 64 f). A lone "-" is stdin, an operand.
const operands = (args, takesValue) => args.filter((w, i) => !/^-./.test(w) && !takesValue.test(args[i - 1] || "")).length;
const readOnly = ([cmd, ...args]) => READ_ONLY.has(cmd) || (cmd === "git" && GIT_READ_ONLY.has(args[0])) ||
  (cmd === "find" && !args.some((w) => /^-(delete|exec|execdir|ok|okdir|fprint|fprintf|fls)$/.test(w))) ||
  // These can write a file too: sort, base64 and tree with -o, uniq and xxd to a second operand (uniq in out, xxd -r dump out).
  (/^(sort|base64|tree)$/.test(cmd) && !args.some((w) => /^-\w*o|^--output/.test(w))) ||
  (cmd === "uniq" && operands(args, /^-[fsw]$/) <= 1) ||
  (cmd === "xxd" && operands(args, /^-(c|g|l|o|s|n|R|cols|groupsize|len|seek|name|offset)$/) <= 1);
// Words that clearly modify or delete files. xargs is here because it runs whatever follows it.
const MODIFIES = new Set("rm rmdir unlink shred truncate mv cp ln install rsync chmod chown touch dd tar unzip patch xargs --write --fix -delete -exec -execdir -ok -okdir".split(" "));
const GIT_MODIFIES = new Set("checkout restore switch reset clean stash apply am merge rebase pull cherry-pick revert rm mv".split(" "));
const modifies = (words) => words.some((w, i) => MODIFIES.has(w) || (w === "git" && GIT_MODIFIES.has(words[i + 1])) ||
  (/^(sed|perl|ruby)$/.test(w) && words.slice(i + 1).some((x) => /^-\w*i|^--in-place/.test(x))));

// Glob matching for rule paths and command words, in place of path.matchesGlob (experimental, and missing before
// Node 20.17): * ? [a-z] [!a] within one part, ** as a whole part (any number of parts), {a,b}. As in the shell, a
// wildcard skips a name starting with "." unless the pattern part starts with "." too. Case-sensitive: callers lowercase.
// shortcut: no extglob (+(a|b)), escapes (\*) or nested braces; such a part matches nothing. Add them if rules need them.
const expandBraces = (g) => {
  const m = g.match(/\{([^{}]*,[^{}]*)\}/);
  return m ? m[1].split(",").flatMap((a) => expandBraces(g.slice(0, m.index) + a + g.slice(m.index + m[0].length))) : [g];
};
function partMatch(pat, name) {
  if (name[0] === "." && pat[0] !== ".") return false;
  let re = "";
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i], close = c === "[" ? pat.indexOf("]", i + 2) : -1;
    if (c === "*") re += ".*";
    else if (c === "?") re += ".";
    else if (close > 0) { re += `[${pat.slice(i + 1, close).replace(/^[!^]/, "^").replace(/\\/g, "\\\\")}]`; i = close; }
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  try { return new RegExp(`^${re}$`).test(name); } catch { return false; } // a bad range like [z-a]
}
function globMatch(file, glob) {
  const f = file.split("/");
  return expandBraces(glob).some((g) => {
    const p = g.split("/");
    // A trailing ** ("src/**") needs at least one part: it matches what is inside src, not src itself.
    const at = (i, j) => (j === p.length ? i === f.length
      : p[j] === "**" && j > 0 && j === p.length - 1 ? i < f.length && f.slice(i).every((x) => x[0] !== ".")
      : p[j] === "**" ? at(i, j + 1) || (i < f.length && f[i][0] !== "." && at(i + 1, j))
      : i < f.length && partMatch(p[j], f[i]) && at(i + 1, j + 1));
    return at(0, 0);
  });
}

function commandTouches(root, cwd, command, globs) {
  if (!globs.length) return false;
  const lc = (s) => s.toLowerCase(); // macOS folders are case-insensitive: `license` is LICENSE
  // Each glob's fixed part, and every folder above it ("src/gen/**": fixed src/gen, above "." and "src").
  const targets = globs.map((g) => {
    const segs = lc(g).split("/"), i = segs.findIndex((s) => /[*?[{]/.test(s)), fixed = i < 0 ? segs : segs.slice(0, i);
    return { g: lc(g), fixed, up: [".", ...fixed.slice(0, -1).map((_, j) => fixed.slice(0, j + 1).join("/"))] };
  });
  const DIRECT = 2, FOLDER = 1;
  // A glob word reaches a target when each of its parts matches the target's: all the way (rm src/*/a.ts, rm L*) is
  // direct; stopping above it (rm *, which takes in src) only names a folder holding it.
  const reaches = (t, fixed) => {
    for (let k = 0; k < t.length; k++) {
      if (t[k] === "**" || k >= fixed.length) return DIRECT;
      if (!globMatch(fixed[k], t[k])) return 0;
    }
    return t.length < fixed.length ? FOLDER : DIRECT;
  };
  const hits = (word, dir) => {
    const rel = lc(path.relative(root, path.resolve(dir, word)).split(path.sep).join("/") || ".");
    if (rel === ".." || rel.startsWith("../") || path.isAbsolute(rel)) return 0;
    return Math.max(0, ...targets.map(({ g, fixed, up }) =>
      globMatch(rel, g) || globMatch(rel, `${g}/**`) || rel === fixed.join("/") ? DIRECT
        : /[*?[]/.test(rel) ? reaches(rel.split("/"), fixed) : up.includes(rel) ? FOLDER : 0));
  };
  // $(…), `…`, <(…) can run anything, so no part counts as read-only.
  const subst = /\$\(|`|[<>]\(/.test(command);
  let dir = cwd;
  for (const unit of command.replace(/['"\\]/g, "").replace(/\d*[<>]&[\d-]+/g, " ").split(/&&|\|\||[;&\n]/)) {
    const stages = unit.split("|").map((s) => s.split(/[\s(){}=,<>`]+/).filter(Boolean));
    if (stages.length === 1 && stages[0][0] === "cd") dir = path.resolve(dir, stages[0][1] || root);
    // A read-only command can still write through a redirect, so its redirect targets are always checked.
    const words = subst || !stages.every(readOnly) ? stages.flat() : [...unit.matchAll(/>\|?\s*([^\s<>|()]+)/g)].map((m) => m[1]);
    const needed = modifies(words) ? FOLDER : DIRECT;
    if (words.some((w) => hits(w, dir) >= needed)) return true;
  }
  return false;
}

// The first active rule the action breaks. Retired rules are in the archive, not here, so they never block.
// action: { command, cwd } for Bash, { file } (relative to root, "/" separated) for edits.
function broken(root, action) {
  return ruleFiles(rulesDir(root)).find((r) => {
    if (typeof action.command === "string") {
      let hit = false;
      if (forbidsOf(r.fields)) try { hit = new RegExp(forbidsOf(r.fields)).test(action.command); } catch {}
      return hit || commandTouches(root, action.cwd || root, action.command, noEditOf(r.fields));
    }
    // Lowercased like commandTouches: on macOS `license` is LICENSE.
    const f = typeof action.file === "string" && action.file.toLowerCase();
    if (f) return noEditOf(r.fields).some((g) => globMatch(f, g.toLowerCase()) || globMatch(f, `${g.toLowerCase()}/**`));
    return false;
  });
}

function check(root, action) {
  const r = broken(root, action);
  if (!r) return null;
  const id = idOf(r), c = counts(root);
  c[id] = (c[id] || 0) + 1;
  saveCounts(root, c);
  const what = `rule ${id}: "${r.rule}". Why: ${r.fields.Why || "reason not given"}. ${r.fields["Learned by"] ? `Learned by: ${r.fields["Learned by"]}` : `Said by: ${r.fields["Said by"] || "unknown"}`}.`;
  if (c[id] === 1) return { hookSpecificOutput: { hookEventName: "PreToolUse",
    additionalContext: `said-once: this breaks ${what} This first time it was let through; the next time it will be blocked. The person may want it undone.` } };
  return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny",
    permissionDecisionReason: `said-once blocked this (broken ${c[id]} times): it breaks ${what} If the rule is out of date, ask the person, then run: said-once retire ${id}` } };
}

// A said-once retire or replace (args as the shell passes them) that drops or loosens what an enforced rule blocks:
// returns why, so the hook asks the person instead of approving it. Rewording and the rest stay automatic.
// shortcut: any changed --forbid-command counts as loosening (which of two regexes matches more can't be told), and so
// does a --no-edit list missing an old path, even when it widens it (src/a/** to src/**): those ask needlessly.
function loosens(root, [cmd, ...args]) {
  if (cmd !== "retire" && cmd !== "replace") return null;
  const flags = {}, pos = []; // read the same way said-once's parseArgs does: --k=v, --k v, else the id
  for (let i = 0; i < args.length; i++) {
    const m = args[i].match(/^--([a-z][a-z-]*)(?:=([\s\S]*))?$/);
    if (!m) pos.push(args[i]); else flags[m[1]] = m[2] ?? args[++i];
  }
  const id = pos[0] || "", file = path.join(rulesDir(root), `${id}.md`);
  if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(file)) return null; // said-once refuses it anyway
  const r = read(file), forbids = r.fields["Forbids command"], noEdit = noEditOf(r.fields);
  if (!forbids && !noEdit.length) return null;
  const what = `rule ${id} ("${r.rule}"), which blocks ${[forbids && `commands matching ${forbids}`, noEdit.length && `edits to ${noEdit.join(", ")}`].filter(Boolean).join(" and ")}`;
  if (cmd === "retire") return `this retires ${what}.`;
  const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const newNoEdit = one(flags["no-edit"]).split(",").map((p) => p.trim()).filter(Boolean);
  if (flags["forbid-command"] !== undefined && one(flags["forbid-command"]) !== forbidsOf(r.fields)) return `this changes or removes the command pattern of ${what}.`;
  if (flags["no-edit"] !== undefined && noEdit.some((g) => !newNoEdit.includes(g))) return `this drops paths from ${what}.`;
  // A new end (a date already close, a path about to go) can end the block, so any change asks. The note said-once adds is ignored.
  const oldEnds = (r.fields.Ends || "").replace(/ \((?:checked by said-once|not checked automatically): [^()]*\)$/, "");
  if (flags.ends !== undefined && one(flags.ends) !== (oldEnds === "no end set" ? "" : oldEnds)) return `this changes when ${what} ends.`;
  return null;
}

module.exports = { globMatch, read, ruleFiles, rulesDir, countsFile, forbidsOf, noEditOf, idOf, forget, check, commandTouches, loosens, OWN, OWN_DENY };
