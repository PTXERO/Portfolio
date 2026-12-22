# Deploying the shared valley's server

The server is a Cloudflare Worker with one SQLite-backed Durable Object per valley (only `shared` for now), on the
Workers **Free** plan. It is deployed from this folder with the wrangler pinned in `package.json` (an exact version,
installed without running any package's install scripts: `.npmrc` sets `ignore-scripts=true`).

Nothing secret is in this repository, which is public: no account id, no token, no key. They live in Cloudflare only.

## Once

```sh
cd pixel-lit-kit/server
npm ci                                   # wrangler, exactly as pinned; no install scripts run
```

You need an API token with the "Edit Cloudflare Workers" template, and your account id
(`GET https://api.cloudflare.com/client/v4/accounts`). Give them to wrangler through the environment only, never in a
file in the repository:

```sh
export CLOUDFLARE_API_TOKEN=...          # or let a secure proxy inject it
export CLOUDFLARE_ACCOUNT_ID=...
```

## Deploy

```sh
npx wrangler deploy
```

That uploads `src/worker.js` (with the Saga's own simulation modules from `../demo/saga/`, bundled by wrangler's
esbuild, which strips the `?b=NN` build stamps from the import paths), creates the `Valley` Durable Object class
(migration `v1`, SQLite storage; `v2` once made a second class for the accounts' ledger and `v3` deletes it again: the
ledger now lives inside the valley, one object, see SECURITY.md "H3") and serves it at
`https://emberwick-valley.<your-subdomain>.workers.dev` (for this account: `https://emberwick-valley.ptxero.workers.dev`).
The first request wakes the valley: it picks a fresh seed and lives it three game years ahead (a minute or two of
alarms) before anyone can watch it. A redeploy keeps the valley: its storage stays, and the next alarm goes on from the
last snapshot. (Build 55: a valley keeps the clock and the land it began with, so a valley begun before it goes on at
`PACE` on the first land after the deploy; the new clock and land come with the next valley, from `/owner/newage`.
On the real clock a new valley is lived to the real date in its fourth year: some minutes of alarms.)

`v3` deletes the old `Ledger` class and its storage. Before the first deploy with `v3`, check that it holds nothing you
want (`curl -s -X POST -H "x-owner-key: $K" $U/owner/a.stats` on the old deploy: `accounts` 0); accounts made after it
live in the valley's own storage.

It also binds Cloudflare's rate limiting (`[[ratelimits]]` `DOOR`: 100 asks a minute per place, counted per location),
which the Free plan includes; no dashboard step is needed. The front asks it before waking the valley; if the binding is
missing the front goes on without it.

## The owner's key

The owner's paths (`POST /owner/pace`, `/owner/restart`, `/owner/newage`, `/owner/turn`, `/owner/keep`, `/owner/hash`, `/owner/stream`, `/owner/day`,
`/owner/a.stats`) are off until the secret is set. Any refusal (no key, a wrong key, a GET, a request with an Origin)
is a plain 404, the same as when they are off. Make a long random key on your own machine and give it to Cloudflare as a secret:

```sh
openssl rand -hex 32 > owner-key.txt && chmod 600 owner-key.txt     # keep this file outside the repository
npx wrangler secret put OWNER_KEY < owner-key.txt
```

Use it (never from a web page: the owner's paths refuse any request that carries an Origin):

```sh
K=$(cat owner-key.txt); U=https://emberwick-valley.ptxero.workers.dev
curl -s -X POST -H "x-owner-key: $K" $U/owner/hash
curl -s -X POST -H "x-owner-key: $K" -d '{"pace":12}' $U/owner/pace            # 0 pauses; up to 120
curl -s -X POST -H "x-owner-key: $K" -d '{"leadDays":1095}' $U/owner/restart   # a new valley (optional "seed")
curl -s -X POST -H "x-owner-key: $K" $U/owner/day     # today's counts and caps, and whether the valley rests
```

The public status no longer shows the day's counts; `/owner/day` does.

### A new age (build 55)

`/owner/restart` throws the valley away. To begin again and keep the valley that was, use `/owner/newage`: it keeps
the valley's last snapshot and its stream (the chronicle and the annals are inside the snapshot) read-only in the
`ages` and `agestream` tables, then begins a fresh valley (a new seed, the second land, real time) under a new valley
number. It is one-shot: `confirm` must be the valley number it ends (`.valley` in the public status), so a repeated or
stale call does nothing. It is refused while the valley is growing or turning.

```sh
V=$(curl -s $U/v/shared/status | sed -E 's/.*"valley":([0-9]+).*/\1/')
curl -s -X POST -H "x-owner-key: $K" -H 'content-type: application/json' -d "{\"confirm\":$V}" $U/owner/newage   # optional "seed", "leadDays"
curl -s $U/v/shared/ages -H 'origin: https://ptxero.neocities.org'                         # the ages kept (newest last)
```

Anyone can open an age before from the page ("The age before", in the hourglass sheet): `GET /v/shared/ages` lists
them, `GET /v/shared/age?e=<valley number>` sends one's snapshot (gzip, checked by its hash on the page; six asks in ten
minutes per address). Nothing in an age changes or is lived on.

Other owner operations on the real clock: `/owner/turn` turns the year now (as the glass would), and `/owner/pace`
takes 0 (stopped) or 1 (on, catching up to the date).

To change the key, `wrangler secret put OWNER_KEY` again; to turn the owner's paths off, `wrangler secret delete OWNER_KEY`.

## The accounts' pepper

Anonymous accounts (`POST /a/...`, see SECURITY.md) are off until a second secret is set: the pepper, the key of the
HMAC that the recovery codes and session tokens are kept under. Make it as the owner's key is made, and keep it as
carefully: with the database alone a code cannot be tried offline; with the database and the pepper it could.

```sh
openssl rand -hex 32 > pepper.txt && chmod 600 pepper.txt          # outside the repository
npx wrangler secret put ACCOUNT_PEPPER < pepper.txt
curl -s -X POST -H "x-owner-key: $K" $U/owner/a.stats                # how many accounts, today's counts, open or not
```

The pepper is also the key the day's address keys are derived from (the per-place counts are kept under a keyed hash,
never the address); without it the owner's key is used, and without either a random key made in memory.

Changing the pepper signs everybody out and makes every recovery code useless (the kept hashes no longer match), so do
it only if it may have leaked, and say so on the page. It also starts the day's per-place counts afresh, and it
loses every device's Influence (a device pool is found by a keyed hash of its secret; accounts keep theirs).
`wrangler secret delete ACCOUNT_PEPPER` turns accounts and Influence off (the valley goes on, and its powers are
refused with why). Influence needs no other secret or setting; its limits can be changed with `INFLUENCE_<NAME>`
variables (`src/influence.js`), and presses land `PRESS_LEAD_MS` (6000) to twice that ahead of what watchers see. A deleted account's Chronicle lines
always say "someone" (the old `KEEP_NAMES` setting is gone).

## The page

`demo/saga/page/shared.js` holds the server's address (`SERVER`). The page at `saga.html?valley=shared` (and the
"Shared valley" button in the clock) connects there over `wss://`. After deploying, upload the changed page files to
Neocities as usual (`saga.html` now carries a Content-Security-Policy whose `connect-src` names the server: change it
there too if the server moves, and keep its script hashes right with `node tools/stamp.cjs --csp saga.html` after any
edit of its inline scripts; `privacy.html`, `demo/saga.js`, `demo/saga.css`, `demo/saga/tally.js`,
`demo/saga/page/shared.js`, `clockpane.js`, `belt.js` are new or changed).

## Settings (wrangler.toml `[vars]`)

| Var | Default | What |
|---|---|---|
| `CLOCK` | et | `et`: a new valley keeps real time (New York's date, hour and season) with a Turning every Sunday at 7 pm; `pace`: it keeps `PACE`. A valley keeps the clock it began with |
| `GEN` | 2 | the land a new valley is made of (1 the first land, 2 rivers, lakes and bridges); a valley keeps its own |
| `PACE` | 12 | game seconds per real second, on the `pace` clock only |
| `LEAD_DAYS` | 1095 | how far a new valley is lived before it opens |
| `TICK_MS` | 10000 | the alarm's cadence while live |
| `SLICE_MS` | 5000 | the most one alarm spends living the world |
| `ALLOWED_ORIGINS` | "" | more exact origins besides `https://ptxero.neocities.org` and the desktop app's `emberwick://app` |
| `LIMIT_*` | see `src/proto.js` | the caps: `LIMIT_WATCHERS`, `LIMIT_PERIP`, `LIMIT_JOINSPERIP`, `LIMIT_DAYREQUESTS`, ... |

`DEV` is never set in a deploy: it only exists in the tests' `.dev.vars` (git-ignored), where it allows localhost
origins, a test address header and the test-only owner operations (`save`, `to`, `a.dump`, `a.age`, `skew`, the last
moving Influence's clock for its cheat checker; `clock`, the real clock's now, with `CLOCK_AT`, build 55).

## Turnstile (not added)

Cloudflare Turnstile would let the front give a join ticket only to a page that passed its check, which raises the cost
of a flood from many addresses (SECURITY.md, "Known limits"). It needs a site key and a secret made in the Cloudflare
dashboard (Turnstile, Add widget, the site's hostname), so it is not in this deploy. To add it later: put the site key
in `demo/saga/page/shared.js`, the secret with `wrangler secret put TURNSTILE_SECRET`, check the token in the front's
`/v/shared/ticket` path with `https://challenges.cloudflare.com/turnstile/v0/siteverify`, and add
`https://challenges.cloudflare.com` to `saga.html`'s CSP (`script-src` and `frame-src`).

## Checks before and after

```sh
npm test                                   # the server's own tests on this machine (wrangler dev)
node test/watchers.mjs --url=wss://emberwick-valley.ptxero.workers.dev --n=8   # gently, against the live server
curl -sI https://emberwick-valley.ptxero.workers.dev/ | grep -i -E 'content-security|referrer|nosniff|strict-transport'
```

## Logs

Workers Logs are off (`[observability] enabled = false`). The valley writes a line only when it begins, opens or is
brought back, with no visitor in it. `npx wrangler tail` shows them live if you want to look.
