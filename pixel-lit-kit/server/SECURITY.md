# The shared valley's server: threat model

What is defended: the world (that it is the server's and nobody else's to change), the owner's control of it, the free
daily allowance it runs on, the visitors' privacy, and the pages that show it. Each mitigation names the check that
proves it: `test/security.mjs` (S*, P*), `test/restore.mjs`, `test/same.mjs`, `test/watchers.mjs`, the page test
`../test/page/SV.cjs`, the accounts' `test/accounts.mjs` (A*) and page test `../test/page/AC.cjs`, and the repository
check `../test/secrets.cjs`. All of them run in the release gate.

## What the server holds

- The world: its snapshot (gzipped save text, in parts), its full hash, and the stream of hourly tallies.
- Counts: requests handled today (for the daily cap).
- In memory only, never written: a random salt made each UTC day, the hashes of connecting addresses made with it
  (as a WebSocket tag, to count connections from one place), the anonymous id each open connection said hello with.
- Nothing else about watchers. No address, user agent, real name or cookie. Cloudflare, as the host, sees connection metadata
  under its own policy; Workers Logs are off.

## What an account keeps (only if a visitor makes one)

Accounts are optional; without one a visitor watches just the same and what they follow stays in their browser. The
ledger (`src/ledger.js`, one SQLite Durable Object) keeps exactly this, and `"Download my data"` returns all of it:

| Table | Columns | Notes |
|---|---|---|
| accounts | id (128 random bits), name (generated: "Grey Heron"), made_day (UTC day), export_day, exports | no email, password, real name, address or device |
| credentials | id, account, kind, secret, sign_count, made_day | kind `code`: secret = HMAC-SHA-256(pepper, code). Kind `passkey` later: id = credential id, secret = public key, sign_count, no change of tables |
| sessions | hash = HMAC(pepper, token), account, made, expires | the token (256 random bits) is only in the browser's storage; 30 days unused and it runs out; at most 5 per account |
| follows | account, kind (person, family, village, legend), ref, day | at most 200 |
| actions | account, power, ms (world moment), day (UTC), outcome (event ids) | the newest 1,000 per account |
| counts | account, power, n | |
| callers | event, account, name | the Chronicle's "called by Grey Heron"; on delete the account is cleared and the name becomes "someone" (or stays, if the owner sets `KEEP_NAMES=1`) |
| meta | the day's counts for the whole ledger | requests, accounts made, wrong codes, presses |

In memory only, never written: the day's random salt, hashed addresses and their counts and locks.

## Threats and mitigations

| Threat | Mitigation | Proof |
|---|---|---|
| **Code guessing** (trying recovery codes until one opens an account) | A code is four made-up words and four digits, 79.9 bits, from the platform's random bytes. Per hashed address: 5 wrong codes, then locked out for a minute, doubling with each further wrong code (a day at most), and the right code is refused while locked; 20 tries an hour whatever the answer. Whole ledger: 2,000 wrong codes a UTC day, then sign-in rests until midnight (fails closed; signed-in devices go on). At that rate a guess hits any one of a million accounts about once in 10^12 years (2,000 × 10^6 / 2^80 a day). The keyed hash is made even for a code of the wrong shape, and both lookups compare keyed hashes with `timingSafeEqual`. | A1, A4, A12 |
| **Stolen database** | Codes and tokens are kept only as HMACs keyed by the pepper, a Cloudflare secret (`wrangler secret put ACCOUNT_PEPPER`) that is never in the repository, a served file or the database; without it nothing in the database can be tried offline or replayed. No table holds an address, a code, a token or a plain hash of a code. | A2; `../test/secrets.cjs` (the pepper by value, with PEPPER_FILE) |
| **Session theft** | The token is 256 random bits, sent only in an `Authorization` header (never a cookie, so no cross-site request can carry it; CORS allows only the site's origin and no credentials). It is replaced once a day of use (the old one lasts two minutes more), runs out after 30 days unused, is let go on sign-out, and every session goes with a deleted account. A token in the browser's storage could be read by script on the page: the page shows every server word with `textContent`, loads nothing from any other host, and the world's text is refused if it holds markup. | A5, A9, AC "sent" and "delete" |
| **Account farming** (many accounts made to multiply allowances) | 3 new accounts a UTC day per hashed address and 500 for the whole ledger, then a kind refusal. A new account may use one power a day, one more for each week it has been kept, five at most, and on top of that the valley has a cap for everyone (300 a day). | A6 |
| **Data export abuse** (downloading someone else's data, or exporting to burn requests) | Export needs a valid session and returns only that account's rows (hashes are described, not given); 10 a day per account; every signed-in ask is limited to 120 per account in ten minutes; the ledger has its own 20,000 requests a day, after which accounts rest and the valley does not (60,000 + 20,000 stays under the plan's 100,000). | A8, A11 |
| **Account asks from elsewhere, or malformed** | POST only, from an allowed Origin only; a JSON object of 1 KB at most; known asks and known fields only, each typed; no query string; without the pepper secret accounts do not exist (404). | A10, A11 |
| **Deleting leaves traces** | Delete runs in one transaction: credentials, sessions, follows, actions, counts and the account row are removed; Chronicle lines are cleared of the account and say "someone". After it, no row anywhere holds the account's id. | A9, AC "delete" |
| **Cheating presses** (a page sending presses beyond its allowance, or forged ones) | Powers on the shared valley are off in this build: every press is refused with its reason ("coming soon") and changes nothing. When they come, the server will check and apply them itself against per-visitor and per-valley allowances; the page only asks. | S8: five presses, the world's hash and moment unchanged |
| **Forged world** (a page claiming a world of its own) | The page never sends world state: only a hello, "send it again" and (later) presses. The world lives only in the Durable Object. | S1 (schema has no field for it); SV "sent" (every frame the page sent) |
| **Flooding / burning the free daily quota** | Per connection: 20 messages a minute, then closed. Per hashed address: 8 open at once, 40 joins in ten minutes, 60 status asks in ten minutes. Whole valley: 500 watchers at once; 60,000 Durable Object requests a UTC day (alarms included, WebSocket messages counted as Cloudflare counts them, 20 to one), after which it rests until midnight UTC, saying so kindly ("The valley is resting until midnight (UTC)...") and the front stops waking it. A connection that never says hello is let go. Keep-alive pings are answered by the runtime's auto-response (not charged, not waking the object). Cloudflare itself refuses Worker requests over the plan's 100,000 a day. | S4 (each cap, with the caps lowered for the test), S5 (no hello) |
| **Oversized messages** | 512 bytes at most, measured before parsing; binary refused; owner bodies 1 KB; addresses 64 characters of query at most. An oversized message closes the connection (1009). | S1, S5, S6 (owner body), "overlong address" |
| **Malformed or unexpected messages** | Strict schema: known kinds only, known fields only, each typed and bounded (`src/proto.js`); `__proto__` refused; three refusals close the connection. | S1, S5 |
| **Replay** | A second hello on a connection is ignored; "send it again" is answered at most once a minute; presses carry a number (`n`) so that, when they come, a repeated press can be told from a new one. | S7 |
| **Owner-key theft or guessing** | The key is a Cloudflare secret (`wrangler secret put OWNER_KEY`), never in the repository or a served file; at least 32 characters (DEPLOY.md makes 64 hex digits, 256 bits); compared in constant time (both sides SHA-256 hashed, then `timingSafeEqual`); sent only in a header; owner paths accept only POST and refuse any request with an Origin (no web page can use them, even with the key); with the secret unset they do not exist (404). | S6; `../test/secrets.cjs` (the key, by value, and anything shaped like a key, token or email in any committed file) |
| **Other sites using the server** (cross-site requests, a hostile page opening the socket in a visitor's browser) | CORS and the WebSocket Origin check allow only `https://ptxero.neocities.org` (and `localhost` in local tests only); no Origin, or any other, is refused, with no CORS headers. | S2 |
| **XSS via world text** | Visitors cannot send text: names are generated by the world, never typed, and no field of any message is free text. The page refuses a snapshot whose text contains `<` or `>` (the world's own text never does), and shows the server's words only as text (`textContent`). The server sends `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` with everything. | S1 (no name field, markup in an id refused); `same.mjs` (the world's text holds no `<` or `>`); `page/shared.js` check |
| **Clickjacking, sniffing, leaking where people came from** | Every response: CSP `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security`, `Permissions-Policy`, `Cache-Control: no-store`. The privacy page carries its own CSP and no-referrer. | S3 (on the root, a 404, the status, an unknown valley) |
| **Tracking visitors** | No cookies, analytics, third-party scripts or fonts, fingerprinting; accounts only if a visitor makes one, and then only what the table above lists. The anonymous id is 16 random bytes made in the browser. Addresses are only hashed in memory with a daily random salt. Nothing about a visitor is logged. | P1 (storage files and the server's log searched for the test addresses and ids: none); SV "nothing" (no request to any other host), "sent" |
| **Plain-text transport** | The page uses `wss://` only; `ws://` only to this machine for tests (`?server=` is honoured only when the page itself is on localhost). HSTS on every answer. | SV (runs on localhost); `page/shared.js serverUrl` |
| **Losing or corrupting the world** | The snapshot is replaced whole in one SQLite transaction with its hash; on bringing it back the hash is checked; a killed server comes back from its last snapshot and lives on to the same world. | `restore.mjs` (paused stop: same moment, same hash; a kill and two stops: the same world as a never-stopped server at the same moment) |
| **A server that is not the page's world** | The server bundles the Saga's own modules (no copy). | `same.mjs` (node, from the seed, gets the server's tally every hour and its world but for the last bit of headings) |
| **Test switches left on** | `DEV` (localhost origins, the test address header, the test-only owner operations) is set only in the git-ignored `.dev.vars`; wrangler.toml sets no DEV, no key, no account id. | S9 |

## Known limits

- The per-address counts live in the object's memory: when Cloudflare lets the object go (it hibernates between
  alarms), the windows start again. The global daily count is written with every snapshot (every five minutes), so a
  restart loses at most five minutes of it; the cap (60,000) leaves room for that under the plan's 100,000.
- The front Worker's own 100,000 requests a day are Cloudflare's to enforce: over them, Cloudflare answers with its
  own error page until midnight UTC. A determined flood from many addresses can therefore spend the day's requests;
  it cannot cost money on the Free plan, and the valley itself goes on living (alarms are within the cap).
- The claude.ai artifact copy of the page is not allowed. An artifact is served from a sandbox host of its own, so its
  Origin is not one fixed name, and allowing the sandbox's whole domain would let any page anyone publishes there talk
  to the server, which is what the origin check exists to stop (I did not check whether the artifact sandbox's own
  CSP would even let the page open the connection). The trade-off: the shared valley is for the Neocities page; one
  exact artifact origin can be added at deploy with `ALLOWED_ORIGINS` if the owner wants it.
- On workers.dev, Cloudflare's edge adds its own `report-to` and `nel` (Network Error Logging) headers to every answer,
  after the Worker's. They ask the browser to report failed connections (`success_fraction` 0: failures only) to
  Cloudflare, not to this server. A Worker cannot remove them on workers.dev; NEL is a per-zone setting that only a
  custom domain's own zone could turn off. The privacy note says so. Seen on the live deploy, 2026-12-12.
