// Packs the app into a folder that runs on its own (no Node, no install): dist/Emberwick-<platform>-<arch>/, with
// Emberwick.exe in it on Windows. The kit goes in beside the app (resources/kit) with a list made fresh from the files
// as they are, and the packed app serves only what that list names.
// Run: node tools/package.mjs            (for this machine; `npm run package`)
//      node tools/package.mjs win32 x64  (for another: the packager fetches that Electron from Electron's releases)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const require = createRequire(import.meta.url);
const kit = require('../lib/kit.cjs');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), KIT = path.resolve(APP, '..');
const platform = process.argv[2] || process.platform, arch = process.argv[3] || process.arch;

// the kit, staged: exactly the files of the list, and the list
const stage = path.join(APP, 'build', 'kit');
fs.rmSync(path.join(APP, 'build'), { recursive: true, force: true });
const list = kit.scanKit(KIT);
for (const [rel] of list.files) { const to = path.join(stage, ...rel.split('/')); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(KIT, ...rel.split('/')), to); }
fs.writeFileSync(path.join(stage, kit.LIST_NAME), kit.listText(list));
// (three.js's licence goes with it; the app does not serve it)
fs.copyFileSync(path.join(KIT, 'vendor', 'THREE-LICENSE'), path.join(stage, 'vendor', 'THREE-LICENSE'));
const staged = kit.openKit(stage, { strict: true });
if (!staged || !kit.verifyKit(staged)) throw new Error('the staged kit is not whole');
console.log(`kit staged: build ${list.build}, ${list.files.length} files`);

// the app itself: main.cjs, lib/, the icon and package.json; nothing else of this folder
const keep = ['/package.json', '/main.cjs', '/icon.png', '/lib', '/lib/kit.cjs', '/lib/update.cjs'];
const out = await packager({
  dir: APP, out: path.join(APP, 'dist'), overwrite: true, name: 'Emberwick', executableName: 'Emberwick', platform, arch,
  electronVersion: require('electron/package.json').version,
  icon: path.join(APP, platform === 'win32' ? 'icon.ico' : 'icon.png'),
  asar: true, prune: true,
  ignore: (file) => file !== '' && !keep.includes(file.replace(/\\/g, '/')),
  extraResource: [stage],
  win32metadata: { CompanyName: 'Emberwick', FileDescription: 'Emberwick', ProductName: 'Emberwick', InternalName: 'Emberwick' },
});
for (const dir of out) console.log(`packed: ${dir}`);
