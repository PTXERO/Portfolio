// All the server's tests, one after another (each starts and stops its own local server): npm test
// (The release gate runs them as separate steps; test/watchers.mjs is the 200-watcher trial, a few minutes.)
import { spawnSync } from 'child_process';
let bad = 0;
for (const t of ['same', 'restore', 'security', 'accounts', 'cheat', 'turning', 'quota', 'brake', 'watchers']) {
  console.log(`--- ${t}`);
  const r = spawnSync(process.execPath, [new URL(`./${t}.mjs`, import.meta.url).pathname], { stdio: 'inherit' });
  if (r.status !== 0) bad++;
}
console.log(bad ? `${bad} test file(s) failed` : 'all the server\'s tests passed');
process.exit(bad ? 1 : 0);
