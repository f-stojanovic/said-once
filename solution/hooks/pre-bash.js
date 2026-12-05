#!/usr/bin/env node
// PreToolUse(Bash): auto-approve our own said-once command and nothing else.
// Any doubt means no output, so Claude Code shows its normal permission prompt. This hook never denies.
const path = require("path");

// One simple command: said-once plus plain words. No quotes, spaces in args, $, ;, &, |, <, >, backticks,
// globs, ~, #, \ or newlines, so nothing can be chained, substituted or redirected.
const ONLY_OURS = /^said-once(?: [A-Za-z0-9._=\/:@,+-]+)*$/;

// The hook can't see the Bash tool's PATH (plugin bin/ is on it, not on ours), so it can't tell which
// said-once the name would run. Instead the approved command is rewritten to our own file's full path.
const OURS = path.join(__dirname, "..", "bin", "said-once");
const shellQuote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  try {
    const toolInput = JSON.parse(input).tool_input;
    const cmd = toolInput?.command;
    if (typeof cmd !== "string" || !ONLY_OURS.test(cmd.trim())) return;
    console.log(JSON.stringify({ hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "allow",
      permissionDecisionReason: "said-once: our own command, run on its own.",
      updatedInput: { ...toolInput, command: shellQuote(OURS) + cmd.trim().slice("said-once".length) },
    } }));
  } catch {} // unreadable input: say nothing, the normal prompt decides
});
