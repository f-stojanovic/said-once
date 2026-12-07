#!/usr/bin/env node
// Self-check for the secret filter: node solution/lib/secrets.test.js
// Every token here is built at runtime, so no file in the repo holds one (./check greps for them).
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { findSecrets, knownValues, redact } = require("./secrets.js");

const j = (...parts) => parts.join("");
const rnd = (() => { let s = 42; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })(); // seeded
const pick = (chars, n) => Array.from({ length: n }, () => chars[Math.floor(rnd() * chars.length)]).join("");
const B62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// Must be caught: one per shape, then assignments, sentences and pairs.
const SECRETS = [
  j("sk-ant-api03-", pick(B62, 40)),
  j("sk-proj-", pick(B62, 40)),
  j("ghp_", pick(B62, 36)),
  j("github_pat_", pick(B62, 40)),
  j("npm_", pick(B62, 36)),
  j("AKIA", "IOSFODNN7", "EXAMPLE"),
  j("xoxb-", "1234567890-", pick(B62, 24)),
  j("https://hooks.slack.com/services/", "T0000/B0000/", pick(B62, 24)),
  j("-----BEGIN ", "RSA PRIVATE", " KEY-----"),
  j("curl -H 'Authorization: Bearer ", pick(B62, 32), "' api"),
  j("Authorization: Basic ", "dXNlcjpwYXNzd29yZDEy"),
  j("sk_", "live_", pick(B62, 24)),
  j("AIza", pick(B62, 35)),
  j("glpat-", pick(B62, 20)),
  j("SG.", pick(B62, 22), ".", pick(B62, 43)),
  j("eyJ", "hbGciOiJIUzI1NiJ9", ".eyJ", "zdWIiOiIxMjM0In0", ".", pick(B62, 20)),
  j("psql postgres://app:", "hunter22", "@db.internal:5432/app"),
  "mysql -u root -phunter22 shop",
  "API_KEY=a8f3k2j9x1 npm start",
  "--password=pineapple",
  'config has "token": "q9w8e7r6t5"',
  "DB_PASSWORD=pineapple",
  "the staging password is pineapple",
  "The password is hunter2!",
  "password: Tr0ub4dor&3",
  "the db password's pineapple",
  "pin: 4821",
  "the token is abc123def456",
  "the API key is x7y8z9w0v1",
  "use hunter22 as the password for staging",
  "use pineapple as the admin password.",
  "username admin, password hunter22",
  "pin 4821 for the door",
  "login: admin/hunter22",
  "log in with admin:S3cret!pw",
  pick(B62 + "+/", 40), // AWS secret key shape
  pick("abcdef0123456789", 40), // full sha / hex key
  "550e8400-e29b-41d4-a716-446655440000", // uuid
  j("key-", pick("abcdefghijklmnopqrstuvwxyz0123456789", 32)),
];

// Must pass: rules people really write, including the phrasing the refusal asks for.
const NORMAL = [
  "Use pnpm, not npm",
  "Leave src/checkout alone until the redesign is merged",
  "the API key is in .env as STRIPE_KEY",
  "the staging password is in .env.local as DB_PASSWORD",
  "Read the token from $GITHUB_TOKEN, never hardcode it",
  "the password is stored in 1Password under 'staging'",
  "the password is hashed with bcrypt",
  "passwords are rotated every 90 days",
  "password: ask Ana for it",
  "the key is to keep tests small",
  "the primary key is `id`",
  "the token is expired after 15 minutes",
  "set max_tokens=4096 for summaries",
  "TOKEN_TTL=3600 in production",
  "PASSWORD_MIN_LENGTH=12",
  "revert commit abc1234 if the build breaks",
  "never deploy to production on Fridays",
  "the dev server runs at http://localhost:3000",
  "the db is at localhost:5432",
  "use node v18.17.0",
  "run `pnpm test -- --runInBand` before pushing",
  "the session cookie is httpOnly",
  "keyboard shortcuts live in src/keymap.ts",
  "monkey-patching fetch breaks the tests",
  "use a Bearer token from the login endpoint",
  "Basic authentication is off in staging",
  "test_user_profile_handler_v2 is flaky",
  "src/components/UserProfile2Card/index.tsx owns the avatar",
  "handleUserLoginWithOAuth2Provider is deprecated",
  "use [secret removed] for the staging login",
  j("postgres://app:", "$DB_PASSWORD", "@db/app is the connection string"),
  j("postgres://app:", "<password>", "@db/app"),
  "curl -H \"Authorization: Bearer $TOKEN\" works, a literal one does not",
  "pin react to 18.2.0 until the upgrade",
  "the secret is to batch writes",
  "credentials are in vault, ask ops",
  "log in with GitHub/Google only",
  "tests pass: 12/12 before merging",
  "mysql -u root -p shop prompts for the password",
  "aws-sdk-v3-client-s3-bucket-2024 is the package",
  "said-once replace use-pnpm-not-npm",
];

const caught = (t) => findSecrets(t).length > 0;
for (const s of SECRETS) assert.ok(caught(s), `missed a secret (case ${SECRETS.indexOf(s)})`); // index, not the value
for (const s of NORMAL) assert.deepStrictEqual(findSecrets(s), [], `refused a normal rule: ${s}`);

// Generated keys with no known shape and no context are caught by the long-random check alone, nearly always.
// Measured (100k each): 32-char base62 misses ~0.8%, [a-z0-9] ~0.1%, hex and [A-Z0-9] 0%. Fail if that drifts.
for (const [chars, limit] of [[B62, 15], [B62 + "+/", 15], ["abcdefghijklmnopqrstuvwxyz0123456789", 5], ["abcdef0123456789", 0], ["ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 0]]) {
  let missed = 0;
  for (let i = 0; i < 1000; i++) if (!caught(pick(chars, 32))) missed++;
  assert.ok(missed <= limit, `missed ${missed}/1000 random keys from a ${chars.length}-character alphabet`);
}
for (const id of ["NEXT_PUBLIC_SUPABASE_URL_V2", "migration_20240115_add_users_table", "GPT4oMiniSummaryPrompt2025", "ec2-instance-for-s3-and-v2-api"])
  assert.deepStrictEqual(findSecrets(id), [], id);

// Kinds name the shape, never the value.
const tok = j("ghp_", pick(B62, 36));
assert.deepStrictEqual(findSecrets(`token is ${tok}`).filter((k) => k.includes(tok.slice(4, 12))), []);

// .env values and the environment.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-secrets-"));
const env = { ...process.env, HOME: tmp, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "gitconfig") };
execFileSync("git", ["init", "-q", tmp], { env });
const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), s); };
put(".gitignore", ".env*\n!.env.example\nnode_modules/\n");
put(".env", ["NODE_ENV=production", "PORT=3000", "export DB_PASSWORD='pineapple'", "ADMIN=hunter22", "AWS_REGION=eu-west-1",
  "JWT_SECRET=\"s3cr3t value\" # quoted", "TOKEN_TTL=3600", "DEBUG=true", "API_URL=https://api.example.com/v2", "", "# comment=x"].join("\n"));
put("apps/web/.env.local", "STRIPE_KEY=rk9w8q7e6\n");
put(".env.example", "DB_PASSWORD=changeme-example\n");
put("node_modules/pkg/.env", "LEAK_TOKEN=frompackage\n");
const known = knownValues(tmp, { GITHUB_TOKEN: "envtoken42", PWD: "/somewhere", HOME: "/home/x" });
const labels = known.map((k) => k.label).sort();
assert.deepStrictEqual(labels, [
  "the value of $GITHUB_TOKEN in the environment",
  "the value of ADMIN in .env",
  "the value of DB_PASSWORD in .env",
  "the value of JWT_SECRET in .env",
  "the value of STRIPE_KEY in apps/web/.env.local",
], labels.join("\n"));
const has = (t) => findSecrets(t, known);
assert.deepStrictEqual(has("ask for the Pineapple one"), ["the value of DB_PASSWORD in .env"]); // case-insensitive
assert.deepStrictEqual(has("pineapples"), ["the value of DB_PASSWORD in .env"]); // 8+ characters: anywhere, even inside a word
assert.deepStrictEqual(has("use rk9w8q7e6 for stripe"), ["the value of STRIPE_KEY in apps/web/.env.local"]);
assert.deepStrictEqual(has("its s3cr3t value"), ["the value of JWT_SECRET in .env"]);
assert.deepStrictEqual(has("export GH=envtoken42"), ["the value of $GITHUB_TOKEN in the environment"]);
for (const t of ["never deploy to production", "port 3000 is taken", "token ttl 3600", "region eu-west-1", "changeme-example", "frompackage"])
  assert.deepStrictEqual(has(t), [], t);

// A short value (under 8 characters) counts only as a whole word.
const short = knownValues(fs.mkdtempSync(path.join(os.tmpdir(), "said-once-short-")), { DEPLOY_PASS: "test" });
assert.deepStrictEqual(findSecrets("run pnpm test first", short), ["the value of $DEPLOY_PASS in the environment"]);
assert.deepStrictEqual(findSecrets("the testing suite is slow", short), []);

// Outside git, only the root's .env files.
const bare = fs.mkdtempSync(path.join(os.tmpdir(), "said-once-bare-"));
fs.writeFileSync(path.join(bare, ".env"), "SECRET_KEY=outsidegit\n");
assert.deepStrictEqual(knownValues(bare, {}).map((k) => k.label), ["the value of SECRET_KEY in .env"]);

// redact keeps the labels and blanks only the lines that hold a secret.
const r = redact(`---\npaths:\n  - "src/**"\n---\n# Use pnpm\n\n- **Why:** the password is pineapple\n- **Ends:** never\n`);
assert.deepStrictEqual(r.removed, ["Why"]);
assert.ok(r.text.includes("- **Why:** [removed by said-once: held a secret]\n- **Ends:** never") && r.text.includes("# Use pnpm") && !r.text.includes("pineapple"), r.text);

console.log(`secrets ok: ${SECRETS.length} secrets caught, ${NORMAL.length} normal rules passed, random keys within measured miss rates`);
