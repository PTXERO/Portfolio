# The shared valley's server: threat model

What is defended: the world (that it is the server's and nobody else's to change), the owner's control of it, the free
daily allowance it runs on, the visitors' privacy, and the pages that show it. Each mitigation names the check that
proves it: `test/security.mjs` (S*, P*, and H*, M*, L* for the findings of the attack review of 2026-12-13),
`test/restore.mjs`, `test/same.mjs`, `test/watchers.mjs`, the page test `../test/page/SV.cjs`, the accounts'
`test/accounts.mjs` (A*) and page test `../test/page/AC.cjs`, Influence's cheat checker `test/cheat.mjs` (C*), the real clock's and the Turning's `test/turning.mjs` (T*), the stamp check `../test/page/R0.cjs`, and the repository
check `../test/secrets.cjs`. All of them run in the release gate.

## What the server holds

Everything lives in one SQLite-backed Durable Object per valley (`src/valley.js`); the accounts' ledger
(`src/ledger.js`) is a part of it, not an object of its own.

- The world: its snapshot (gzipped save text, in parts), its full hash, and the stream of hourly tallies.
- The day's counts (UTC day): requests let in, every request that reached it, estimated busy time, estimated rows
  written, accounts made, wrong codes, presses. Written at most two seconds after they change and with every alarm,
  and at once on a wrong code or a new account.
- Per place, written (table `addr`): the counts the limits need (joins, status asks, account asks, account creations,
  wrong codes, sign-in tries, a lock, presses, the place's share of the day). The address is never kept: only a keyed
  hash of its place (an IPv4 address whole, an IPv6 address by its first half, the /64), made with a key derived for
  that UTC day from a server secret (`ACCOUNT_PEPPER`, else `OWNER_KEY`, else a random key in memory). Rows older than
  yesterday are deleted at the first alarm of a day; the counts that must outlive midnight (new accounts in 24 hours,
  a lock, sign-in tries) are carried over under the new day's hash while yesterday's row still exists.
  (`src/proto.js addressHash`, `src/valley.js CARRY`.)
- Influence (`src/pools.js`, table `pools`): one row per pool. A device's pool is named by a keyed hash
  (HMAC with the pepper) of a random secret the browser made and keeps (32 random bytes; the secret itself is never
  kept); an account's pool by the account id. A row holds the points, the New York day the free points were last given,
  the day and count of ads, a keyed hash of the ad being watched (its ticket) and when it began, the day and count of
  merges, the days it was made and last seen. Table `spends`: pool, the page's press number, power, cost, world moment,
  day; the newest 100 per pool. A device pool not seen for 60 days is deleted. Nothing links a device pool to an
  account, and no address is kept.
- (build 55) The hourglass (table `sand`): one row per pool that added sand since the last Turning, with the grains it
  added, so the glass can say how many people added sand (never who). All its rows are deleted at every Turning and when
  a new age begins; an account's row goes with the account. The glass itself (when it last turned, when it is due, the
  grains added, how many people) and the Turnings so far (when, why, the grains and the count of people, never who)
  are in the valley's own record. Spending a grain is an Influence spend like a press (`spends`, power `sand`).
- (build 55) The ages before (tables `ages`, `agestream`, and the `ages` list in `meta`): when the owner begins a new
  age (`/owner/newage`), the valley that was is kept as it last stood, its snapshot and its stream, read-only. They
  hold the world only, as the snapshot does: nothing about visitors. Anyone can read them (`GET /v/shared/ages`,
  `/v/shared/age?e=`), as anyone can watch the valley.
- Callers (`callers`): for each event a press made, the account and its generated name if one was signed in, else
  nothing (the Chronicle says "a visitor").
- On an open connection, as its WebSocket tag and attachment: the same keyed hash, the anonymous id it said hello with,
  when it joined and when it last spoke.
- Nothing else about watchers. No address, user agent, real name or cookie. Cloudflare, as the host, sees connection
  metadata under its own policy; Workers Logs are off.

Proof: P1 (the storage files and the log searched for the test addresses, the ids and their plain hashes: none);
H2/M2 "an address is kept only as a keyed hash of its prefix"; A8 (the `addr` rows are keyed hashes).

## What an account keeps (only if a visitor makes one)

Accounts are optional; without one a visitor watches just the same and what they follow stays in their browser.
`"Download my data"` returns all of it:

| Table | Columns | Notes |
|---|---|---|
| accounts | id (128 random bits), name (generated: "Grey Heron"), made_day (UTC day), export_day, exports | no email, password, real name, address or device |
| credentials | id, account, kind, secret, sign_count, made_day | kind `code`: secret = HMAC-SHA-256(pepper, code). Kind `passkey` later: id = credential id, secret = public key, sign_count, no change of tables |
| sessions | hash = HMAC(pepper, token), account, made, expires | the token (256 random bits) is only in the browser's storage; 30 days unused and it runs out; at most 5 per account |
| follows | account, kind (person, family, village, legend), ref, day | at most 200 |
| actions | id, account, n (the page's number for the press), power, ms (world moment), day (UTC), outcome (event ids) | the newest 1,000 per account; one row per (account, n) |
| counts | account, power, n | |
| callers | event, account, name | the Chronicle's "called by Grey Heron"; on delete the account is cleared and the name becomes "someone" |
| pools (its row: id `a:` + account id) | points, free_day, ad_day, ads, ad_ticket (keyed hash), ad_at, merge_day, merges, made_day, seen_day | its Influence; follows it to every device signed in; erased with the account |
| spends | pool, n, power, cost, ms, day | the newest 100 |

The per-place counts (table `addr`) are the valley's, not an account's, and hold no account id.

## Threats and mitigations

| Threat | Mitigation | Proof |
|---|---|---|
| **One place making the valley rest for everyone** (H1) | The valley rests for the day only when its whole-day counts run out (requests let in, 60,000; every request that reached it, 90,000; busy time; rows). Every per-place check is made before the day is charged: an ask from a place that has used its share (3,000 of the day's requests; 1,000 account asks; 50 wrong codes; 15 presses) is refused with 429 and adds only to the count of all requests. The front (`src/worker.js`) refuses without waking the valley: any malformed account ask, any signed-in ask without a well-formed token (401), a WebSocket without a join ticket for its own place, and a place the valley has said is limited (it remembers `x-limited-until` per isolate). Cloudflare's rate limiting binding (`DOOR`, 100 a minute per place, approximate and per location) and a per-isolate count (120 a minute) stand in front of that. Origin is checked but not relied on: a script can send any Origin. An IPv6 visitor counts by its /64. | H1 "a flood from one address (and from one IPv6 /64) ... never makes the valley rest"; H1 "account asks with no token or a malformed one are refused at the front"; A11 |
| **Squatting the valley's connections** (H2) | 500 connections at once for the valley, 8 per place, 40 joins in ten minutes per place (sliding). A WebSocket needs a join ticket: an HMAC (two minutes) naming the place's keyed hash, made by the front without waking the valley; the socket is counted as the place its ticket names, wherever it is opened from, so tickets made at one place and used from many count against that one place, and a visitor whose connections leave by different exits (a pool of addresses, a relay) still gets in. When the valley is full, a newcomer from a place with fewer connections takes the oldest connection of the most crowded place (closed 4014, "the valley is busy"); only if no place has more than one more than the newcomer's is it refused as full. A connection that says nothing for three minutes (no message, no keep-alive) is let go (4011), and every connection after two hours (4012). The page pings only while it is looked at and joins again by itself. | H2 "a WebSocket needs a good join ticket", "a socket counts as the place its ticket was made for"; H2 "a squat: 500 connections from 63 places ... cannot keep a newcomer out"; H2 "a silent connection is let go"; H2 "the page pings only while it is looked at"; S4 |
| **Burning the day's duration (GB-s)** (H3) | Measured on the live deploy (below): a Durable Object is billed for the time it is busy, not for the time it stays in memory between asks when it can hibernate. So the server has one Durable Object (the ledger lives inside the valley; migration `v3` deletes the old `Ledger` class), uses only the WebSocket Hibernation API in it (no `accept()`, no intervals), and counts its own estimated busy time: each alarm, ask and message adds its wall time (with a floor). Over 70,000 s in a UTC day (x 128 MB = 8,960 GB-s of the Free plan's 13,000) the valley rests until midnight (fails closed, as for requests). One object cannot be busy more than 86,400 s a day (11,059 GB-s), so the plan's 13,000 GB-s holds even past the count. | H3 "over the day's estimated duration the valley rests"; H3 "one Durable Object ... Hibernation API only" |
| **The rest not honoured** (M1) | While the valley rests, every way in is refused: the status (503, `resting`), account asks (503), sockets (closed 4003, "resting until midnight"). The valley's answers carry `x-resting` (until when) and the front, once it has seen it, refuses without waking the valley until then (the header is not passed on). A socket the valley refuses is never taken by it: it answers with the close code and reason, and the front closes the page's socket with them, so a refused socket holds nothing open in the valley. | M1 "while it rests, a socket, an account ask and the status are all refused by the front, without waking the valley"; S4 "over the day's cap of requests, the valley rests" |
| **Counters forgotten on a restart** (M2) | Every per-place count is written (table `addr`). Windows slide (a log of times for small caps, two windows weighed for large ones): "3 a day" is 3 in any 24 hours, not 3 before and 3 after a boundary. The day's counts are written within seconds. Sign-in's whole-day cap (2,000 wrong codes) cannot be spent by one place: each place has at most 50 of it. | M2 "limits slide, per key"; A13 (a restart forgets neither a lock, nor new accounts, nor one place's share of wrong codes, nor the day's counts) |
| **Code guessing** | A code is four made-up words and four digits, 79.9 bits, from the platform's random bytes. Per place: 5 wrong codes, then locked out for a minute, doubling with each further wrong code (a day at most), and the right code is refused while locked; 20 tries an hour whatever the answer; 50 wrong codes a day. Whole valley: 2,000 wrong codes a UTC day, then sign-in rests until midnight (fails closed; signed-in devices go on). At that rate a guess hits any one of a million accounts about once in 10^12 years. The keyed hash is made even for a code of the wrong shape, and both lookups compare keyed hashes with `timingSafeEqual`. | A1, A4, A12, A13 |
| **Stolen database** | Codes and tokens are kept only as HMACs keyed by the pepper, a Cloudflare secret (`wrangler secret put ACCOUNT_PEPPER`) never in the repository, a served file or the database. No table holds an address, a code, a token or a plain hash of either. | A2, P1; `../test/secrets.cjs` (the pepper by value) |
| **Session theft** | The token is 256 random bits, sent only in an `Authorization` header (never a cookie; CORS allows only the site's origin, no credentials). It is replaced once a day of use, and only by an ask that succeeded (the old one lasts two minutes more); signing out lets it go and hands back no new one; it runs out after 30 days unused. "Sign out everywhere" lets every session of the account go. A token in the browser's storage could be read by script on the page, so the page allows no script but its own (CSP, below) and shows every server word as text. | A5, A9, A16 (L5), A15 (L4), AC "everywhere" |
| **A stolen token deleting the account** (L4) | Delete needs the account's recovery code as well as a session; a wrong code is refused (403) and counts as a wrong code (this place's lock and caps apply; the whole server's sign-in rest does not stop a signed-in device from deleting). | A15, AC "delete" |
| **Account farming** | 3 new accounts in any 24 hours per place and 500 a UTC day for the whole valley. An account brings no powers of its own: its pool gets the same 3 free points a New York day as a device's, and merging a device into it gives nothing twice (below). One place may press 40 times a day, the valley as a whole 300. | A6, C10 |
| **Influence: farming free points** | 3 free points a New York day per pool, given by the server when the pool is asked for (`POST /i/pool`), at most 30 in a pool. A new device pool is made only by that ask, and a place may make 4 in any 24 hours; after that a cleared browser gets no pool (and so no points) until the next day. The day is the server's (America/New_York, its own reckoning of daylight saving, checked against `Intl`); a page cannot send a day or a time. | C1, C2, C8, C11, C12 |
| **Influence: ads beyond ten, ads not watched** (pretend in this build) | An ad is two asks: `start` (refused after 10 that New York day, or with a full pool) gives a one-time ticket of 128 random bits, kept only as a keyed hash; `done` with that ticket, no sooner than the ad's length (5 s) after `start` and no later than ten minutes, gives 1 point and spends the ticket. A ticket is good once, for its own pool. `adProof` in `src/influence.js` is where a real rewarded-ad network's signed server-to-server proof would be checked instead. | C3, C4 |
| **Influence: forging spends, double-spends** | A press (`POST /i/press`) says only the device secret, which power (one of eleven), where (0..4096), the page's number `n` and, for Hasten only, whom it is aimed at (`w`, a person's number; on any other power it is refused); the cost is the server's table (`COSTS`). The checks and the taking of the cost are one synchronous stretch after every `await` (a Durable Object runs one stretch at a time), and a pool has one press in flight at most; a number used twice is refused (409, `PRIMARY KEY (pool, n)`); too little is refused (402) with why and when there will be enough. A press the valley refuses (a power it has had all it can take of) changes nothing and gives the cost back; a blessing with nothing to answer costs nothing, and so does a hasten with nobody at work there or a task hastened already, and a blessing on a village blessed already. Every number is an integer in range; unknown fields, a body over 512 bytes, another origin, GET and a query string are refused at the front. | C5, C6, C7, C13, C17 |
| **Influence: spoofing a pool** | A device pool is reached only with its secret (256 bits; the server keeps an HMAC of it); an account's pool only with a valid session; a malformed or unknown token is refused (401), never taken as "no account". Merge (a device's pool joins the account's when it asks signed in): its points are added (capped at 30), the day's free points are not given twice, the day's ads count together (10 at most), the device pool is emptied but keeps what it was given that day, at most 3 merges per account a New York day. | C9, C10 |
| **Data export abuse** | Export needs a valid session and returns only that account's rows (hashes are described, not given); 10 a day per account; every signed-in ask is limited to 120 per account in ten minutes (sliding); accounts as a whole have 20,000 of the valley's day, then accounts rest and the valley does not. | A8, A11 |
| **Account asks from elsewhere, or malformed** | POST only; an allowed Origin; a JSON object of 1 KB at most (16 KB for a batch of follows), read no further than that even when it comes chunked; known asks and known fields only, each typed; no query string; without the pepper secret accounts do not exist (404). | A10, A11, L2 |
| **Many follows, many requests** (L6) | Following what a visitor followed before signing in is one ask (up to 200 at once). | A17, AC "carry" |
| **Deleting leaves traces** | Delete runs in one transaction: credentials, sessions, follows, actions, counts and the account row are removed; Chronicle lines are cleared of the account and say "someone". After it, no row anywhere holds the account's id. | A9, AC "delete" |
| **Cheating presses** (M3, L10) | Presses on the shared valley come only through Influence (`/i/press`); a press over the socket is refused with why (spent from Influence), and the old account press path (`/a/press`) is gone. A press cannot say when or what came of it. The valley chooses when it lands, after the cost is taken: a few seconds ahead of what watchers are shown, at a moment drawn from the platform's random bytes (never from the world), so a page that knows the world cannot choose a press's outcome by choosing when to send it. It applies it, keeps the world at once, and tells every watcher the power, place, moment and its number; pages apply it at that moment and stay the same world (the hourly tally). The Chronicle's callers are only events the valley made. | S8; M3; A14; C14, C15 |
| **Forged world** | The page never sends world state: only a hello, "send it again" and (later) presses. The world lives only in the Durable Object. | S1; SV "sent" |
| **Oversized messages** | 512 bytes at most, measured before parsing; binary refused; owner bodies 1 KB; account bodies as above, read with a cap so a chunked body without `Content-Length` is cut off too; addresses 96 characters of query at most (a join ticket is 66). An oversized message closes the connection (1009). | S1, S5, S6, L2, "overlong address" |
| **Malformed or unexpected messages** | Strict schema: known kinds only, known fields only, each typed and bounded (`src/proto.js`); `__proto__` refused; three refusals close the connection. | S1, S5 |
| **Replay** | A second hello on a connection is ignored; "send it again" is answered at most once a minute; a press's number cannot be used twice by a pool; an ad ticket is good once; the day's free points once a day. | S7, A14, C2, C3, C6 |
| **Owner-key theft or guessing** | The key is a Cloudflare secret (`wrangler secret put OWNER_KEY`), never in the repository or a served file; at least 32 characters (DEPLOY.md makes 64 hex digits); compared in constant time (both sides SHA-256 hashed, then `timingSafeEqual`); sent only in a header; owner paths accept only POST and refuse any request with an Origin. Every refusal is the same 404 as when the secret is unset, so a wrong key does not learn the paths exist (L11). The owner's stream gives 1 to 500 hours (L7). | S6, S6/L11, L7; `../test/secrets.cjs` |
| **Other sites using the server** | CORS and the WebSocket Origin check allow only `https://ptxero.neocities.org` and the desktop app's one origin, `emberwick://app` (and `localhost` in local tests only). No web page can have the desktop app's origin. This keeps other web pages out, not scripts, which is what the per-place limits are for. | S2 |
| **XSS on the page** (M4) | `saga.html` carries a Content-Security-Policy `<meta>` (Neocities serves no headers of ours): `default-src 'self'`; `script-src 'self'` plus the hashes of its two inline scripts (kept right by `tools/stamp.cjs` when it stamps); `connect-src 'self'` and the server's `https://` and `wss://` origin only; `object-src 'none'`; `base-uri 'none'`; `form-action 'none'`. Styles may be inline (the page sets them); scripts may not. `privacy.html` allows nothing to run. World-made refs put into attributes are escaped (`inview.js`, the cards' links, the lives' chips); the shared valley's own modules use no `innerHTML`. Visitors cannot send text: names are generated, never typed. | M4 (each directive, the hashes, the escaping, no innerHTML); R0 (the hashes match before and after a stamp); SV and AC "csp" (no policy violation, the valley shown); `same.mjs` (the world's text holds no `<` or `>`) |
| **A snapshot that hurts the page** (L3) | The page takes at most 32 parts, unzips at most 16 MB and stops there, and opens the snapshot only if it is the size announced, its hash is the one the server kept, and its text has no `<`, `>` or `\u` escape. | L3/M4 "the page opens the snapshot only at its announced size" |
| **Clickjacking, sniffing, leaking where people came from** | Every server response: CSP `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security`, `Permissions-Policy`, `Cache-Control: no-store`. The pages carry their own CSP and no-referrer. | S3; M4 |
| **Telling the world how busy the server is** (L1) | The public status says live or not, the moment, the pace and how many watch; the day's counts and caps are the owner's (`POST /owner/day`). | L1 |
| **Tracking visitors** | No cookies, analytics, third-party scripts or fonts, fingerprinting; accounts only if a visitor makes one, and then only what the table above lists. The anonymous id is 16 random bytes made in the browser and never used for an allowance. Addresses are kept only as keyed hashes of their place, unrelated from one day to the next. Nothing about a visitor is logged. | P1; SV "nothing", "sent" |
| **Plain-text transport** | The page uses `wss://` only; `ws://` only to this machine for tests (`?server=` is honoured only when the page itself is on localhost). HSTS on every answer. | SV; `page/shared.js serverUrl` |
| **Losing or corrupting the world** | The snapshot is replaced whole in one SQLite transaction with its hash; on bringing it back the hash is checked; a killed server comes back from its last snapshot and lives on to the same world. | `restore.mjs` |
| **A server that is not the page's world** | The server bundles the Saga's own modules (no copy). | `same.mjs` |
| **Test switches left on** | `DEV` (localhost origins, the test address header, the test-only owner operations, a skewed server clock for Influence's tests) is set only in the git-ignored `.dev.vars`; wrangler.toml sets no DEV, no key, no account id. | S9, M3 |
| **The repository check leaking what it found** (L8) | `../test/secrets.cjs` names the file, the line and the rule of a match, never the matched text. | L8 |

## H3: what a Durable Object's duration costs, measured

Cloudflare's documentation (Durable Objects pricing, 2026-12): duration is billed while an object is active, or idle
in memory but unable to hibernate; an object that could hibernate is not billed while idle, even before it is evicted.
Measured on the live deploy with the GraphQL analytics (`durableObjectsPeriodicGroups`, per minute and per hour):

- The valley, steady (an alarm every ten seconds, a few watchers): about 0.15 s of `activeTime` a minute, `duration`
  about 0.019 GB-s a minute (activeTime x 128 MB): 1.3 GB-s an hour, about 30 GB-s a day.
- The old ledger object, kept awake on purpose with an ask every two seconds for five minutes (2026-12-13, 01:12 to
  01:18 UTC, 150 asks): 0.56 to 0.62 s of `activeTime` a minute and 0.072 to 0.080 GB-s a minute, the same as the
  asks' own wall time. In memory for five minutes, billed for about three seconds.

So duration is busy time, and every ask adds to it. The valley counts it and rests over 70,000 s; a single object
cannot be billed more than 11,059 GB-s a day whatever is done to it. A second object (the old ledger) could have
doubled that ceiling past the plan's 13,000, which is why there is now one.

## Powers on the shared valley (L10, met in build 52)

- The server resolves every press itself: it chooses the moment (a few seconds ahead, from random bytes only it
  draws, after the cost is taken) and applies the power to its own world; what comes of it is the sim's at that moment.
  A page that knows the world cannot choose the moment, so it cannot choose the outcome. (C14)
- The page sends only the device secret, which power, where and its number; the outcome it shows is the one the
  server sends to every watcher. (C5, C15)

## The hourglass and a new age (build 55)

- Sand is spent as a press is (`/i/sand`, the same door, origin check, pool, rate limit and spend number): the page
  sends only the device secret (or the account's session), how many grains and its number. The server takes the
  points only after the glass has taken the grains, and refuses (nothing taken) when the valley is not on the real
  clock, is turning or resting, the glass is full, the grains would not bring the Turning sooner (the three days), or
  the pool cannot pay; a repeated number is refused (409). What a watcher is told of sand is how many grains and the
  glass as it now is, never whose. (`test/turning.mjs` T4)
- The Turning is the server's: it begins when the glass says (or the owner), lives the year in alarm slices of at most
  `SLICE_MS` (a year of a lived-in valley is some 100 to 130 s of CPU in node, so twenty to thirty slices, never one
  long request), and no page can make it begin or end. Presses and sand are refused while it runs. (T5)
- A new age is owner-only (`/owner/newage`, behind the owner's key like every owner path), one-shot (it must name the
  valley number it ends), and keeps the valley before read-only instead of deleting it. (T6, T7)

## Known limits

- Per-isolate memory at the front: "resting until" and "this place is limited until" are remembered per Worker
  isolate, so each new isolate wakes the valley once to learn them.
- Cloudflare's rate limiting binding is approximate and counted per location: a first fence, not the count the valley
  relies on.
- A flood from many places (many addresses, or many IPv6 /64s) can still spend the day: each place's share is 3,000 of
  60,000 requests, so twenty places together can make the valley rest until midnight. It cannot cost money on the
  Free plan. Cloudflare Turnstile (a check that a person is there before a ticket is given) would raise the cost of
  that; it was not added, as it needs a site key made in the Cloudflare dashboard (DEPLOY.md says how).
- The front Worker's own 100,000 requests a day are Cloudflare's to enforce: over them, Cloudflare answers with its
  own error page until midnight UTC. Requests refused at the front count against them without reaching the valley.
- Busy time and rows written are the valley's own estimates (its clock and a count of its writes), not Cloudflare's
  figures; their caps leave room (8,960 of 13,000 GB-s; 80,000 of 100,000 rows).
- The page's CSP is a `<meta>`, so `frame-ancestors` cannot be set for it (Neocities serves no custom headers); the
  server's own answers set it.
- The claude.ai artifact copy of the page is not allowed: an artifact's Origin is not one fixed name, and allowing the
  sandbox's whole domain would let any page published there talk to the server. One exact origin can be added with
  `ALLOWED_ORIGINS`.
- Influence: a press is kept with the world at once, but the valley could stop between applying it and keeping it
  (a crash in that moment); then the press is lost with the world's last seconds and its cost is not given back.
- Influence pools per place are a fence, not a wall: someone with many addresses can make many device pools and so
  more free points a day. Points buy only powers the valley itself also limits (each power's own allowance, 300
  presses a day for everyone).
- On workers.dev, Cloudflare's edge adds its own `report-to` and `nel` (Network Error Logging) headers to every answer.
  They ask the browser to report failed connections to Cloudflare, not to this server; a Worker cannot remove them on
  workers.dev. The privacy note says so. Seen on the live deploy, 2026-12-12.
