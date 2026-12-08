// When a rule stops applying. An end the code can test ("date:", "tag:", "merged:", "gone:", "exists:") is checked by
// the hooks, which retire the rule when it comes; anything else stays the person's words. Also finds what has gone
// stale: rules and CLAUDE.md lines naming paths that no longer exist. Those are only reported, never retired.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { ruleFiles, rulesDir, noEditOf, idOf } = require("./enforce.js");

const BIN = path.join(__dirname, "..", "bin", "said-once");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// null when git fails (or exits non-zero: merge-base --is-ancestor answers "no" that way).
const git = (root, ...args) => { try { return execFileSync("git", ["-C", root, ...args], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return null; } };
const sha = (root, ref) => git(root, "rev-parse", "-q", "--verify", `${ref}^{commit}`);

const UNCHECKED = " (not checked automatically: not a date, tag, branch or path)";
// "merged:redesign (checked by said-once: …)": only the kind:value prefix counts.
const parseEnds = (s) => { const m = String(s || "").match(/^(date|tag|merged|gone|exists):(\S*)/); return m && { kind: m[1], value: m[2] }; };
const exists = (root, p) => fs.existsSync(path.join(root, p));

const branchRef = (root, b) => (sha(root, `refs/heads/${b}`) ? b : sha(root, `refs/remotes/origin/${b}`) ? `origin/${b}` : null);
// The branches a merge lands in: origin's default, its local copy, main, master, and origin's main and master (git
// before 2.48 sets origin/HEAD only on clone, so a fetched merge would otherwise wait for a pull).
function bases(root) {
  const head = git(root, "symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD");
  return [...new Set([head, head && head.replace(/^origin\//, ""), "main", "master", "origin/main", "origin/master"].filter(Boolean))].filter((b) => sha(root, b));
}
const mergedInto = (root, ref) => bases(root).find((b) => git(root, "merge-base", "--is-ancestor", sha(root, ref), b) !== null);

const describe = ({ kind, value }) => ({
  date: `after ${value}, the last day it applies`, tag: `when tag ${value} exists`, merged: `when branch ${value} is merged into the main branch`,
  gone: `when ${value} no longer exists`, exists: `when ${value} exists`,
}[kind]);

// Why a new end can't be used (it's malformed, or already came), or null. Paths were checked by said-once's parsePaths.
function invalid(root, { kind, value }) {
  if (!value || value.startsWith("-")) return `${kind}: needs a value`;
  if (kind === "date") {
    const [y, m, d] = value.split("-").map(Number), t = new Date(y, m - 1, d);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || t.getMonth() !== m - 1 || t.getDate() !== d) return `date:${value} is not a date: give it as date:YYYY-MM-DD`;
    if (value < today()) return `date:${value} has already passed (today is ${today()})`;
  }
  if (kind === "tag" && sha(root, `refs/tags/${value}`)) return `tag ${value} already exists`;
  if (kind === "merged") {
    const ref = branchRef(root, value);
    if (!ref) return `there is no branch ${value} (git branch -a lists them)`;
    if (!bases(root).length) return "there is no main or master branch to merge into";
    if (mergedInto(root, ref)) return `branch ${value} has no commits of its own yet, so it already counts as merged`;
  }
  if (kind === "gone" && !exists(root, value)) return `${value} already doesn't exist`;
  if (kind === "exists" && exists(root, value)) return `${value} already exists`;
  return null;
}

// {done: why it ended} once it has, {unknown: why it can't be checked} for a merged: branch that is gone, else {}.
function ended(root, { kind, value }) {
  if (kind === "date") return value < today() ? { done: `${value} has passed` } : {};
  if (kind === "tag") return sha(root, `refs/tags/${value}`) ? { done: `tag ${value} exists` } : {};
  if (kind === "merged") {
    const ref = branchRef(root, value);
    if (!ref) return { unknown: `its end, branch ${value}, no longer exists` };
    const into = mergedInto(root, ref);
    return into ? { done: `branch ${value} was merged into ${into}` } : {};
  }
  if (kind === "gone") return exists(root, value) ? {} : { done: `${value} no longer exists` };
  if (kind === "exists") return exists(root, value) ? { done: `${value} now exists` } : {};
  return {};
}

// The part of a path or glob before any wildcard or <placeholder>: "src/gen/**" is src/gen.
const fixedPart = (p) => p.replace(/^\.\//, "").split(/[*?[{<]/)[0].replace(/\/+$/, "");
// Words in a line that name a project path that no longer exists. A word counts as a path when it starts with "./", or
// has a "/" and is in backticks; a bare word with a "/" counts only if git history shows it once existed (so prose like
// pnpm/yarn, and/or or public/user-facing doesn't).
// shortcut: a bare file name (`README.md`) isn't checked, since `Node.js` looks the same; a path missing on purpose
// (a gitignored build/ folder in a fresh clone) is reported too, which is only a prompt to ask.
function missingIn(root, line) {
  const out = [];
  for (const m of line.matchAll(/`([^`\s]+)`|(\S+)/g)) {
    const ticked = m[1] !== undefined, w = (m[1] ?? m[2]).replace(/^[`("'[<]+|[`)"'\]>,.;:!?]+$/g, "");
    if (!w || /:\/\/|^[/~$@-]|(^|\/)\.\.(\/|$)/.test(w)) continue;
    const p = fixedPart(w);
    if (!p || exists(root, p) || !w.includes("/") && !w.startsWith("./")) continue;
    if (ticked || w.startsWith("./") || git(root, "log", "-1", "--format=%h", "--", p)) out.push(p);
  }
  return [...new Set(out)];
}

// One short entry per stale rule or CLAUDE.md line, e.g. `rule x (src/old)` or `CLAUDE.md line 12 (scripts/a.sh)`.
function stale(root) {
  const out = [];
  for (const r of ruleFiles(rulesDir(root))) {
    const globs = [...r.paths, ...noEditOf(r.fields)].map(fixedPart).filter((p) => p && !exists(root, p));
    const e = parseEnds(r.fields.Ends), why = [...new Set([...globs, ...missingIn(root, r.rule)])];
    if (e) { const u = ended(root, e).unknown; if (u) why.push(u); }
    if (why.length) out.push(`rule ${idOf(r)} (${why.join(", ")})`);
  }
  for (const name of ["CLAUDE.md", ".claude/CLAUDE.md"]) {
    if (!exists(root, name)) continue;
    fs.readFileSync(path.join(root, name), "utf8").split("\n").forEach((l, i) => {
      const gone = missingIn(root, l);
      if (gone.length) out.push(`${name} line ${i + 1} (${gone.join(", ")})`);
    });
  }
  return out;
}

// Runs `said-once check-ends` (the one writer of rule files) and returns "id (why)" per rule it retired.
function retireEnded(root) {
  try {
    const out = execFileSync(process.execPath, [BIN, "check-ends"], { cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: root }, stdio: ["ignore", "pipe", "ignore"] }).toString();
    return [...out.matchAll(/^retired ([a-z0-9-]+): (.*)$/gm)].map((m) => `${m[1]} (${m[2]})`);
  } catch { return []; }
}

module.exports = { UNCHECKED, parseEnds, describe, invalid, ended, missingIn, stale, retireEnded, today };
