# Emberwick on the desktop

A small desktop app: one window that shows the valley page from files on this computer and joins the shared valley's
server, as the page on the site does. My valley works with no network at all.

It is an Electron app, because the page must run the same simulation code as the server, to the letter.

## Run it

You need Node 22.12 or newer and git.

```
cd pixel-lit-kit/desktop
npm install
npm start
```

`npm install` runs no install scripts. The first `npm start` downloads the Electron program itself (about 130 MB, from
Electron's own releases, checked against the checksums in the `electron` package) and then opens the window.

Menu: Reload (Ctrl+R), Full screen (F11), Open in browser, Check for a newer version, Quit (Ctrl+Q).

## Make the Windows program

```
npm run package
```

This makes `dist/Emberwick-win32-x64/` (on Windows; the folder is named for the system it is made on). Inside is
`Emberwick.exe`. The whole folder is the program: zip it, or copy it anywhere, and start `Emberwick.exe`. Nothing is
installed and nothing is signed, so Windows may ask once whether to run a program from an unknown publisher.

`node tools/package.mjs win32 x64` makes the Windows folder from another system (it downloads that Electron).

## How it is built

- `main.cjs` is the whole app: the window, the menu, the rules below.
- The pages are served to the window under one fixed address, `emberwick://app/`, from a kit folder. A kit is the
  pages as the site serves them: the `*.html` files at the top of `pixel-lit-kit/` and the folders `demo/`, `src/`,
  `vendor/` and `prev/`. `lib/kit.cjs` decides what may be served: only those, by plain names, no `..`, nothing hidden,
  only kinds of file the site has; never `server/`, `test/`, `tools/` or `desktop/`. A packed app and a fetched kit
  serve only the files named in the kit's list (`kit-files.json`).
- The page gets nothing of the computer: no Node, no preload script, no bridge to the app; Chromium's sandbox is on. It
  may open only the app's own pages. Any other web link opens in the system's browser. Its requests may go only to the
  app's own files and to the shared valley's server. It may copy to the clipboard and go full screen; it is given no
  camera, microphone, place or notices.
- The server lets the app in by its origin, `emberwick://app` (`server/src/proto.js`). No web page can have that origin.

## Keeping in step with the site

The shared valley's server and the page must be the same build, or the page's copy of the world drifts from the
server's. The site and the server are shipped together, so the app follows the site:

- The site carries a list of its files, `kit-files.json` (made by `node tools/kit-files.cjs` in `pixel-lit-kit/`): the
  build number, and every file's size and SHA-256.
- When the app starts, and every twenty minutes while it runs, it reads that list from
  `https://ptxero.neocities.org/pixel-lit-kit/`. If the list names a newer build than the one in use, the app fetches
  the files into a new folder, checks each against the list, checks the whole folder again from disk, and only then
  uses it. At start this happens before the page opens (if it takes longer than 45 seconds the page opens with what is
  here, and the newer kit is offered when ready). While running, the app asks: Reload now, or Later.
- A fetch that is not whole (a file missing, changed, or answered from another address) is thrown away, and the kit in
  use stays. If the site has a newer build and it cannot be fetched, the app says that this copy is older than the
  shared valley.
- With no network, the newest whole kit already on the computer is used: the fetched one, or the one that came with
  the app.
- Nothing is ever fetched from anywhere but `https://ptxero.neocities.org/pixel-lit-kit/`.

The server does not say which build it runs, so the app cannot ask it; the site's list is the signal.

## Where things are kept

Everything is in the app's own data folder, never in the install folder:

| | Windows | Linux |
|---|---|---|
| data folder | `%APPDATA%\Emberwick` | `~/.config/Emberwick` |
| fetched kits | `kits\` in it (`b<build>-<digest>` folders and `current.json`) | `kits/` |
| window size | `window.json` | `window.json` |
| My valley, settings, the anonymous id | Chromium's own storage in the same folder | same |

Deleting `kits` is safe: the app goes back to the kit that came with it and fetches again. My valley in the app is
separate from My valley in a browser (they are different origins).

## For each new build of the site

After `tools/stamp.cjs` and any other change to a served file:

1. `node tools/kit-files.cjs` (writes `kit-files.json`; `--check` says whether it is up to date).
2. Upload `kit-files.json` to the site **last**, after every file it names is there.

A build shipped without a fresh list leaves desktop apps on the build before (they keep working, but the shared valley
in them may drift until the list is there).

## Tests

- `npm test` (`test/unit.cjs`): plain Node, no network. The rules of what is served and the whole fetch-check-switch
  path, against a made-up site.
- `node test/app.cjs live | update | local` (needs Playwright; on Linux under `xvfb-run -a`): the app itself. `live`
  looks at the page, My valley, what the window may not do, and what the live server answers. `update` puts a newer
  build on a folder standing in for the site. `local` runs the server on this machine (`server/node_modules` must be
  installed) and opens the shared valley from it.

While developing only (a packed app ignores them): `EMBERWICK_KIT_DIR` (another kit folder to show),
`EMBERWICK_DEV_SERVER=127.0.0.1:<port>` (lets the window reach a server on this machine), `EMBERWICK_DEV_SITE` (a
folder standing in for the site), `EMBERWICK_NO_UPDATE=1` (do not ask the site).

## What was tested, and what was not

Tested on Linux (Electron 45.8.2, under a virtual screen):

- The page loads from `emberwick://app/valley.html`; My valley runs; the worker starts; nothing of Node is in the page;
  the server, test, tools and desktop folders and paths that climb out are not served; no new windows; outside links
  go to the system's browser; permissions are refused; the window's size is kept.
- The shared valley opens from a server on the same machine, with the ticket and the socket asked under the origin
  `emberwick://app`.
- A newer build is fetched at start and opened, kept for the next start, offered while running, and refused when not
  whole. Electron's own fetch read the real site and fetched a whole build from it.
- A packed Linux app (sandbox on) starts and serves its packed kit.

Not tested:

- Windows: running, packing, the icon in the taskbar, the data folder, a proxy or a virus scanner in the way.
- The live server with the app's origin: until the server's change is deployed it refuses the app, and the page says
  "The Valley can't be reached" and offers My valley.
- The message boxes as a person sees them (the tests answer them in code).
- macOS.
