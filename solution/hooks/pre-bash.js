#!/usr/bin/env node
// PreToolUse(Bash): auto-approve our own said-once command and nothing else, and never check it against a rule
// (so a rule can always be retired), except that retiring or loosening an enforced rule asks the person first.
// Any other command that changes said-once's own files is denied; the rest is checked against the rules:
// no match means no output, so Claude Code shows its normal permission prompt.
const path = require("path");
const { check, commandTouches, loosens, OWN, OWN_DENY } = require(path.join(__dirname, "..", "lib", "enforce.js"));

// One simple command: said-once plus words built from four kinds of part, each starting with its own
// character, so this regex splits a word exactly as bash and zsh do:
//   plain characters (no $ ; & | < > ` * ? [ ~ # \ ' " ! ( ) { } spaces or newlines);
//   '…'  single quotes: the shell expands nothing inside, so any text but ' and newlines;
//   \'   an apostrophe, so exact words like don't work as 'don'\''t';
//   "…"  double quotes without $ ` \ ! or newlines, the only characters special inside them, so "don't" works.
// A word can't start with =, which zsh expands to a command's path. Nothing can be chained, substituted or redirected.
const ONLY_OURS = /^said-once(?: (?!=)(?:[A-Za-z0-9._=\/:@,+-]|'[^'\n\r]*'|\\'|"[^"$`\\!\n\r]*")+)*$/;
// The arguments the shell passes for a command ONLY_OURS approved (checked against bash and zsh by the test).
const decode = (cmd) => {
  const args = [];
  for (const m of cmd.slice("said-once".length).matchAll(/( )|'([^']*)'|\\(')|"([^"]*)"|(.)/g))
    if (m[1]) args.push(""); else args[args.length - 1] += m[2] ?? m[3] ?? m[4] ?? m[5];
  return args;
};
// The hook can't see the Bash tool's PATH (plugin bin/ is on it, not on ours), so it can't tell which
// said-once the name would run. Instead the approved command is rewritten to our own file's full path.
const OURS = path.join(__dirname, "..", "bin", "said-once");
const shellQuote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
// Our own full path (as the SessionStart message prints it, or unquoted) counts as the name: it is
// checked the same way and rewritten to the same file below.
const toName = (cmd) => {
  const c = cmd.trim();
  for (const p of [shellQuote(OURS), OURS]) if (c === p || c.startsWith(p + " ")) return "said-once" + c.slice(p.length);
  return c;
};
module.exports = { ONLY_OURS, decode, toName };
if (require.main !== module) return; // required by the test and post-bash-failure.js: export, don't read stdin

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { tool_input: toolInput, cwd } = JSON.parse(input);
    const cmd = toolInput?.command;
    if (typeof cmd !== "string") return;
    const c = toName(cmd);
    const root = path.resolve(process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd());
    if (!ONLY_OURS.test(c)) {
      // Only a command naming .claude is checked: `prettier --write .` or `cp -r . x` would otherwise be denied too.
      if (/\.claude/i.test(cmd) && commandTouches(root, cwd || root, cmd, OWN))
        return console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: OWN_DENY } }));
      const out = check(root, { command: cmd, cwd: cwd || root });
      if (out) console.log(JSON.stringify(out));
      return;
    }
    const why = loosens(root, decode(c));
    console.log(JSON.stringify({ hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: why ? "ask" : "allow",
      permissionDecisionReason: why ? `said-once: ${why} Approve only if you want that rule loosened.` : "said-once: our own command, run on its own.",
      // The Bash tool has no CLAUDE_PROJECT_DIR, so the command is handed this hook's root: both use the same folder.
      updatedInput: { ...toolInput, command: `CLAUDE_PROJECT_DIR=${shellQuote(root)} ${shellQuote(OURS)}${c.slice("said-once".length)}` },
    } }));
  } catch {} // unreadable input: say nothing, the normal prompt decides
});
