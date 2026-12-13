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
(migrations `v1` for the valley and `v2` for the accounts' ledger, both SQLite storage) and serves it at `https://emberwick-valley.<your-subdomain>.workers.dev`
(for this account: `https://emberwick-valley.ptxero.workers.dev`). The first request wakes the valley: it picks a fresh
seed and lives it three game years ahead (a minute or two of alarms) before anyone can watch it.

## The owner's key

The owner's paths (`POST /owner/pace`, `/owner/restart`, `/owner/keep`, `/owner/hash`, `/owner/stream`, `/owner/a.stats`) are off until
the secret is set. Make a long random key on your own machine and give it to Cloudflare as a secret:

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
```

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

Changing the pepper signs everybody out and makes every recovery code useless (the kept hashes no longer match), so do
it only if it may have leaked, and say so on the page. `wrangler secret delete ACCOUNT_PEPPER` turns accounts off (the
valley goes on). `KEEP_NAMES` in `[vars]`: "0" (the default) makes a deleted account's Chronicle lines say "someone";
"1" keeps its generated name on them.

## The page

`demo/saga/page/shared.js` holds the server's address (`SERVER`). The page at `saga.html?valley=shared` (and the
"Shared valley" button in the clock) connects there over `wss://`. After deploying, upload the changed page files to
Neocities as usual (`saga.html` is unchanged; `privacy.html`, `demo/saga.js`, `demo/saga.css`, `demo/saga/tally.js`,
`demo/saga/page/shared.js`, `clockpane.js`, `belt.js` are new or changed).

## Settings (wrangler.toml `[vars]`)

| Var | Default | What |
|---|---|---|
| `PACE` | 12 | game seconds per real second |
| `LEAD_DAYS` | 1095 | how far a new valley is lived before it opens |
| `TICK_MS` | 10000 | the alarm's cadence while live |
| `SLICE_MS` | 5000 | the most one alarm spends living the world |
| `ALLOWED_ORIGINS` | "" | more exact origins besides `https://ptxero.neocities.org` |
| `LIMIT_*` | see `src/proto.js` | the caps: `LIMIT_WATCHERS`, `LIMIT_PERIP`, `LIMIT_JOINSPERIP`, `LIMIT_DAYREQUESTS`, ... |

`DEV` is never set in a deploy: it only exists in the tests' `.dev.vars` (git-ignored), where it allows localhost
origins, a test address header and the test-only owner operations (`save`, `to`).

## Checks before and after

```sh
npm test                                   # the server's own tests on this machine (wrangler dev)
node test/watchers.mjs --url=wss://emberwick-valley.ptxero.workers.dev --n=8   # gently, against the live server
curl -sI https://emberwick-valley.ptxero.workers.dev/ | grep -i -E 'content-security|referrer|nosniff|strict-transport'
```

## Logs

Workers Logs are off (`[observability] enabled = false`). The valley writes a line only when it begins, opens or is
brought back, with no visitor in it. `npx wrangler tail` shows them live if you want to look.
