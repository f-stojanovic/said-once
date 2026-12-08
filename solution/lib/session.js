// Per-session state for the failed-command hooks: only {failures, since, nudged}, never a command or its error
// output (they can hold secrets). It lives in the OS temp folder, outside the project, so nothing of a failure
// outlives the session except a lesson Claude records with said-once.
const fs = require("fs");
const os = require("os");
const path = require("path");

const file = (id) => (/^[\w-]{1,100}$/.test(id || "") ? path.join(os.tmpdir(), `said-once-${id}.json`) : null);
function load(id) {
  try {
    const s = JSON.parse(fs.readFileSync(file(id), "utf8"));
    return { failures: Number.isInteger(s.failures) ? s.failures : 0, since: Number(s.since) || 0, nudged: s.nudged === true };
  } catch { return { failures: 0, since: 0, nudged: false }; }
}
function save(id, s) {
  if (file(id)) fs.writeFileSync(file(id), JSON.stringify({ failures: s.failures, since: s.since, nudged: s.nudged }) + "\n", { mode: 0o600 });
}

module.exports = { file, load, save };
