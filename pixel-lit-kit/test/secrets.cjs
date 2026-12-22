// The repository is public: nothing that looks like a key, a token, a private key or an email address may be committed.
// Reads every file git tracks or has staged in this repository (text files; binaries are skipped), and fails on:
//   a known token's shape (Cloudflare, GitHub, npm, Slack, Google, AWS, Stripe, OpenAI/Anthropic-style sk- keys), a
//   private key block, a secret assigned in the open (key/token/secret/password = "...16+ characters"), a 64-digit hex
//   string (the shape of the owner's key as DEPLOY.md makes it), an email address, and the exact owner key if a copy of
//   it is on this machine (OWNER_KEY_FILE, the pepper's PEPPER_FILE, and server/.dev.vars).
// A few files are let through for a named reason (ALLOW). Run: node test/secrets.cjs
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: __dirname }).toString().trim();
const files = [...new Set(execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo }).toString().split('\0').filter(Boolean))];
const RULES = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['github token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['google key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['aws key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['stripe key', /\b[rs]k_(live|test)_[0-9A-Za-z]{16,}/],
  ['sk- key', /\bsk-(ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ['cloudflare token', /\b(CLOUDFLARE_API_TOKEN|CF_API_TOKEN|CLOUDFLARE_ACCOUNT_ID)\s*[=:]\s*['"]?[A-Za-z0-9_-]{20,}/],
  ['secret in the open', /\b(api[_-]?key|secret|token|passw(or)?d|owner[_-]?key|auth)\b["']?\s*[:=]\s*["'][^"'\s]{16,}["']/i],
  ['64 hex digits', /(?<![0-9a-fA-F])[0-9a-f]{64}(?![0-9a-fA-F])/],
  ['email address', /[A-Za-z0-9._%+-]+@[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/],
];
// (each rule is first shown to catch what it is for, on made-up values)
const SAMPLES = ['-----BEGIN ' + 'RSA PRIVATE KEY-----', 'ghp_' + 'a'.repeat(36), 'npm_' + 'b'.repeat(36), 'xox' + 'b-1234567890-abc', 'AIza' + 'c'.repeat(35), 'AKIA' + 'D'.repeat(16), 'sk_live_' + 'e'.repeat(20), 'sk-ant-' + 'f'.repeat(40),
  'CLOUDFLARE_API_TOKEN=' + 'g'.repeat(40), 'owner_key = "' + 'h'.repeat(20) + '"', '0123456789abcdef'.repeat(4), 'someone' + '@' + 'example.org'];
for (const [i, [name, re]] of RULES.entries()) if (!re.test(SAMPLES[i])) { console.log(`FAIL the ${name} rule does not catch its sample`); process.exitCode = 1; }
// file (relative to the repository) -> the rules it may match, and why
const ALLOW = {
  // (another project in this repository: fediverse handles, name@server, are its subject, as examples and in its tests)
  'reel-vault/index.html': [['email address'], 'fediverse handles shown as examples'],
  'reel-vault/server/test_reelvault.py': [['email address'], 'fediverse handles in its tests'],
  'reel-vault/worker/index.html': [['email address'], 'a fediverse handle as a placeholder'],
  'reel-vault/worker/searchnet-worker.js': [['email address'], 'a fediverse handle in a comment'],
  // (the list of served files: the SHA-256 of each file and of the list, which is what it is for)
  'pixel-lit-kit/kit-files.json': [['64 hex digits'], 'the SHA-256 of each served file'],
};
// the owner's key and the accounts' pepper, if this machine holds a copy, must appear nowhere
const exact = [];
for (const f of [process.env.OWNER_KEY_FILE, process.env.PEPPER_FILE, path.join(repo, 'pixel-lit-kit/server/.dev.vars')].filter(Boolean)) {
  try { const t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/(?:[A-Z_]+=)?([0-9a-f]{32,})/g)) exact.push(m[1]); } catch { /* none here */ }
}
let bad = 0, read = 0;
for (const rel of files) {
  const abs = path.join(repo, rel);
  let buf; try { buf = fs.readFileSync(abs); } catch { continue; }
  if (buf.subarray(0, 8192).includes(0)) continue;                          // (binary)
  read++;
  const text = buf.toString('utf8'), allow = ALLOW[rel] ? ALLOW[rel][0] : [];
  for (const [name, re] of RULES) {
    if (allow.includes(name)) continue;
    const m = text.match(re);
    // (where and which rule only: what matched may be a real secret, and this output can end up in a log)
    if (m) { bad++; const line = text.slice(0, m.index).split('\n').length; console.log(`FAIL ${rel}:${line} looks like ${name}`); }
  }
  for (const k of exact) { const i = text.indexOf(k); if (i >= 0) { bad++; console.log(`FAIL ${rel}:${text.slice(0, i).split('\n').length} holds the owner's key or the pepper`); } }
}
console.log(`secrets: ${read} text files read, ${bad ? `${bad} FOUND` : 'nothing that looks like a key, a token or an email'}${exact.length ? ` (and the owner's key, checked by value)` : ''}`);
process.exit(bad || process.exitCode ? 1 : 0);
