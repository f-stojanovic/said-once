// Finds secrets in text said-once is about to keep. It reports only what kind of secret it saw,
// never the text itself, so a refusal can't print the secret back.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// Known key and token shapes: ./check's list, plus a few more vendors.
const SHAPES = [
  ["an Anthropic or OpenAI API key", /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ["a GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["an npm token", /\bnpm_[A-Za-z0-9]{30,}/],
  ["an AWS access key id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["a Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["a Slack webhook URL", /hooks\.slack\.com\/services\/[A-Za-z0-9]+\/[A-Za-z0-9]+/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a bearer token", /\bBearer\s+[A-Za-z0-9._~+\/-]{16,}/i],
  ["a Basic auth header", /\bBasic\s+(?=[A-Za-z0-9+\/]*[A-Z])(?=[A-Za-z0-9+\/]*[0-9+\/])[A-Za-z0-9+\/]{12,}/],
  ["a Stripe key", /\b[rsp]k_(?:live|test)_[A-Za-z0-9]{10,}/],
  ["a Google API key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["a GitLab token", /\bglpat-[A-Za-z0-9_-]{20,}/],
  ["a SendGrid key", /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ["a JWT", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\./],
];
const URL_CREDS = /[a-z][a-z0-9+.-]*:\/\/[^\/\s:@]+:([^\/\s@]+)@/gi;
const MYSQL = /\bmysql(?:dump|admin)?\b[^\n]*?\s-p([^\s-]\S*)/g;

// Words for a secret. A strong one (a password) is followed by its value unless the next word is grammar;
// a weak one (key, token) has many other meanings, so only a value that looks like a token counts.
const STRONG = "password|passwd|passphrase|passcode|pwd|pw|pin";
const WEAK = "(?:api|access|private|secret|client|auth)[ _-]?keys?|tokens?|secrets?|keys?|credentials?|creds|pass";
const IS_STRONG = new RegExp(`^(?:${STRONG})$`, "i");
// "<noun> is|=|: <value>". A noun with a suffix (TOKEN_TTL, PASSWORD_MIN_LENGTH) names a property, so it counts as weak.
const NAMED = new RegExp(String.raw`(?<![\w$])((?:--?)?(?:[A-Za-z0-9]+[_-])*)(${STRONG}|${WEAK})((?:[_-][A-Za-z0-9]+)*)(?!\w)["'\x60]?\s*(=|:|->|\bis\b(?:\s+set\s+to\b)?|\bwas\b|'s\b|\bequals\b|\bset\s+to\b)\s*(\S+)`, "gi");
// "use <value> as the password (for …)"
const AS_THE = new RegExp(String.raw`(\S+)\s+as\s+(?:(?:the|a|my|our|your)\s+)?(?:[\w-]+\s+)?(?:${STRONG})(?=\s*$|\s*[.,;:!?)]|\s+(?:for|to|on|in|at|when|and|so|of)\b)`, "gi");
// "password hunter2", "pin 4821": no verb, so only a value that looks like one.
const BARE = new RegExp(String.raw`(?<![\w$])(${STRONG}|pass)\s+(\S+)`, "gi");
// "login: admin/hunter2"
const LOGIN = /\b(?:log ?in|sign ?in|credentials?|creds)\b(?:\s+(?:with|is|are|as))?\s*[:=]?\s*["'`]?([^\s\/:"'`,]+)\s*[\/:]\s*(["'`]?[^\s"'`,]+)/gi;

const PLACEHOLDER = /^(?:\$\{?\w+\}?|%\w+%|<[^>]*>|\[[^\]]*\]|\{\{.*\}\}|[x*.…_-]+)$/i;
const GRAMMAR = new Set(`a an the in inside into kept stored saved held set not never no from under at on still now only also
  just being been be to for with by of available required needed missing empty wrong correct same different there here
  somewhere elsewhere managed shared given provided defined documented secret private sensitive long short strong weak
  hidden what whatever unknown none null nil undefined n/a tbd it this that these those one always usually 1password
  vault keychain bitwarden lastpass env environment ask see check use get read look find request whoever your my our
  their his her its yet already currently probably`.split(/\s+/));

const count = (s, re) => (s.match(re) || []).length;
// Looks like a generated value rather than a word: letters with digits, letters with symbols, or long and mixed.
const tokenLike = (v) =>
  (v.length >= 6 && /[A-Za-z]/.test(v) && /\d/.test(v) && !/^v?\d+(?:\.\d+)+/.test(v)) ||
  (v.length >= 8 && /[A-Za-z]/.test(v) && /[!@#$%^&*+=?~]/.test(v)) ||
  (v.length >= 16 && /[a-z]/.test(v) && /[A-Z0-9]/.test(v) && !/[.\/]/.test(v));

function isValue(raw, strong) {
  if (/^["'`]?[\[<$%{]/.test(raw)) return false; // a placeholder or a variable
  const v = raw.replace(/^["'`(]+/, "").replace(/["'`)\],;:.!?]+$/, "");
  if (!v || PLACEHOLDER.test(v)) return false;
  if (/^[.\/~]/.test(v) || /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(v) || /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) return false; // path, variable name, email
  if (GRAMMAR.has(v.toLowerCase()) || /^[a-z]+(?:ed|ing|ly|able|ible)$/i.test(v) || /^\d{1,3}$/.test(v)) return false;
  return strong || tokenLike(v);
}

// A long string that isn't made of words, as generated keys are. Identifiers and paths (test_user_v2,
// src/UserCard2, NEXT_PUBLIC_URL_V2) are mostly words of 3+ letters and switch between letters and digits rarely.
// Measured on random 32-character keys: misses ~0.8% of mixed-case ones and ~0.1% of lowercase-and-digit ones.
function longRandom(text) {
  for (const piece of text.split(/[\s"'`()<>\[\]{},;:=|&]+/)) {
    for (const w of [piece, ...piece.split("/")]) {
      if (w.length < 24 || w.includes(".") || !/[A-Za-z]/.test(w) || !/\d/.test(w)) continue;
      const words = /[a-z]/.test(w) || !w.includes("_") ? w : w.toLowerCase(); // CONSTANT_CASE names are words too
      const wordShare = count(words, /[A-Z]?[a-z]{3,}/g) && words.match(/[A-Z]?[a-z]{3,}/g).join("").length / w.length;
      if (count(w, /[A-Za-z](?=\d)|\d(?=[A-Za-z])/g) >= 4 || wordShare < 0.4) return true;
    }
  }
  return false;
}

// A known value counts when the text holds it; short values only as a whole word, so "test" doesn't match "testing".
function holds(text, value) {
  if (value.length >= 8) return text.toLowerCase().includes(value.toLowerCase());
  const esc = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![A-Za-z0-9])${esc}(?![A-Za-z0-9])`, "i").test(text);
}

function findSecrets(text, known = []) {
  const s = String(text), kinds = new Set();
  for (const [kind, re] of SHAPES) if (re.test(s)) kinds.add(kind);
  for (const m of s.matchAll(URL_CREDS)) if (!isPlaceholder(m[1])) kinds.add("a password in a URL");
  for (const m of s.matchAll(MYSQL)) if (!isPlaceholder(m[1])) kinds.add("a password on a mysql command line");
  for (const m of s.matchAll(NAMED)) {
    const strong = IS_STRONG.test(m[2]) && !m[3];
    if (isValue(m[5], strong)) kinds.add(strong ? "a value given for a password" : "a value given for a key, token or secret");
  }
  for (const m of s.matchAll(AS_THE)) if (isValue(m[1], true)) kinds.add("a value given for a password");
  for (const m of s.matchAll(BARE)) {
    const noun = m[1].toLowerCase(), v = m[2].replace(/[.,;:!?)]+$/, "");
    if (noun === "pin" ? /^\d{4,}$/.test(v) : isValue(m[2], false) || (noun !== "pass" && /^\d{4,}$/.test(v))) kinds.add("a value given for a password");
  }
  for (const m of s.matchAll(LOGIN)) if (isValue(m[2], false)) kinds.add("a login's password");
  if (longRandom(s)) kinds.add("a long random string that looks like a key or token");
  for (const k of known) if (holds(s, k.value)) kinds.add(k.label);
  return [...kinds];
}
const isPlaceholder = (v) => /^[\[<$%{]/.test(v) || PLACEHOLDER.test(v);

// .env values and environment variables to look for. A secret-named key (DB_PASSWORD, API_KEY) counts at
// 4+ characters; any other key only when its value looks generated, so NODE_ENV=production doesn't block "production".
const SECRET_NAME = /(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD|PASS|PASSPHRASE|PIN|PASSCODE|DSN|SALT|SIGNATURE|CREDENTIALS?|CREDS|AUTH)S?$/i;
const secretNamed = (name) => SECRET_NAME.test(name.split(/[_.-]/).pop()); // the last part: TOKEN_TTL is not a token
function worthLooking(name, v) {
  if (!v || /^(?:true|false|yes|no|on|off|null|none|undefined|nil)$/i.test(v) || isPlaceholder(v) || /^(?:\.{0,2}\/|~\/)/.test(v)) return false;
  if (secretNamed(name)) return v.length >= 4;
  return v.length >= 8 && !/\s/.test(v) && count(v, /[A-Za-z]/g) >= 2 && count(v, /\d/g) >= 2 &&
    !/^[a-z][a-z0-9+.-]*:\/\/[^@]*$/i.test(v) && !/^[\w.-]+:\d+$/.test(v) && !/^v?\d+(?:\.\d+)+/.test(v);
}

const ENV_FILE = /(?:^|\/)\.env(?:rc|\.[^\/]+)?$/;
function envFiles(root) {
  const git = (...args) => { try { return execFileSync("git", ["-C", root, ...args], { stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch { return ""; } };
  // Tracked and untracked files, plus ignored ones with ignored folders (node_modules/) folded into one line.
  const listed = git("ls-files", "-z", "-co", "--exclude-standard") + git("ls-files", "-z", "-oi", "--exclude-standard", "--directory");
  const names = listed ? listed.split("\0") : fs.readdirSync(root); // shortcut: outside git, only the root's .env files
  return names.filter((f) => ENV_FILE.test(f) && !/\.(?:example|sample|template)$/.test(f));
}

function knownValues(root, env = process.env) {
  const out = [];
  for (const f of envFiles(root)) {
    let text;
    try { text = fs.readFileSync(path.join(root, f), "utf8"); } catch { continue; }
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/);
      if (!m) continue;
      let v = m[2].trim();
      if (/^["'`]/.test(v)) { const end = v.indexOf(v[0], 1); v = end > 0 ? v.slice(1, end) : v.slice(1); }
      else v = v.replace(/\s+#.*$/, "");
      if (worthLooking(m[1], v)) out.push({ value: v, label: `the value of ${m[1]} in ${f}` });
    }
  }
  for (const [k, v] of Object.entries(env)) if (secretNamed(k) && worthLooking(k, v)) out.push({ value: v, label: `the value of $${k} in the environment` });
  return out;
}

// For text already on disk (an old version being archived, a field carried over): blank the value of every
// line that holds a secret, keeping its label. Returns the clean text and the labels it blanked.
const REMOVED = "[removed by said-once: held a secret]";
function redact(text, known = []) {
  const removed = [];
  const clean = text.split("\n").map((line) => {
    if (!findSecrets(line, known).length) return line;
    const m = line.match(/^(- \*\*([^*]+):\*\* |# |\s+- )/);
    removed.push(m ? m[2] || (m[1] === "# " ? "Rule" : "Paths") : "a line");
    return m ? m[1] + (m[1].startsWith("  ") ? JSON.stringify(REMOVED) : REMOVED) : REMOVED;
  });
  return { text: clean.join("\n"), removed };
}

module.exports = { findSecrets, knownValues, redact, REMOVED };
