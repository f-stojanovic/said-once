#!/usr/bin/env node
// PreToolUse(Bash): auto-approve our own said-once command and nothing else, and never check it against a rule
// (so a rule can always be retired). Any other command is checked against the rules' --forbid-command patterns:
// no match means no output, so Claude Code shows its normal permission prompt.
const path = require("path");
const { check } = require(path.join(__dirname, "..", "lib", "enforce.js"));

// One simple command: said-once plus words built from four kinds of part, each starting with its own
// character, so this regex splits a word exactly as bash and zsh do:
//   plain characters (no $ ; & | < > ` * ? [ ~ # \ ' " ! ( ) { } spaces or newlines);
//   '…'  single quotes: the shell expands nothing inside, so any text but ' and newlines;
//   \'   an apostrophe, so exact words like don't work as 'don'\''t';
//   "…"  double quotes without $ ` \ ! or newlines, the only characters special inside them, so "don't" works.
// A word can't start with =, which zsh expands to a command's path. Nothing can be chained, substituted or redirected.
const ONLY_OURS = /^said-once(?: (?!=)(?:[A-Za-z0-9._=\/:@,+-]|'[^'\n\r]*'|\\'|"[^"$`\\!\n\r]*")+)*$/;
module.exports = { ONLY_OURS };
if (require.main !== module) return; // required by the test: export the pattern, don't read stdin

// The hook can't see the Bash tool's PATH (plugin bin/ is on it, not on ours), so it can't tell which
// said-once the name would run. Instead the approved command is rewritten to our own file's full path.
const OURS = path.join(__dirname, "..", "bin", "said-once");
const shellQuote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const { tool_input: toolInput, cwd } = JSON.parse(input);
    const cmd = toolInput?.command;
    if (typeof cmd !== "string") return;
    // Our own full path (as the SessionStart message prints it, or unquoted) counts as the name: it is
    // checked the same way and rewritten to the same file below.
    let c = cmd.trim();
    for (const p of [shellQuote(OURS), OURS]) if (c === p || c.startsWith(p + " ")) { c = "said-once" + c.slice(p.length); break; }
    if (!ONLY_OURS.test(c)) {
      const root = process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd();
      const out = check(root, { command: cmd, cwd: cwd || root });
      if (out) console.log(JSON.stringify(out));
      return;
    }
    console.log(JSON.stringify({ hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "said-once: our own command, run on its own.",
      updatedInput: { ...toolInput, command: shellQuote(OURS) + c.slice("said-once".length) },
    } }));
  } catch {} // unreadable input: say nothing, the normal prompt decides
});
