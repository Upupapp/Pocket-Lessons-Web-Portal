// Netlify build of the main branch, the only branch. What is built depends on the site's Netlify settings:
//  - With POCKET_API_URL=https://<API_HOST>/api/v1 (the live site): the address is written into the staging environment,
//    and the site is built with the "Staging" ribbon.
//  - Without it: the sample version (the usual production build; data stays in the browser).
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const api = (process.env.POCKET_API_URL ?? '').trim().replace(/\/$/, '');
let config = 'production';
if (api) {
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/api\/v1$/i.test(api)) {
    console.error(`POCKET_API_URL must look like https://<server>/api/v1 (got "${api}")`);
    process.exit(1);
  }
  writeFileSync(
    'src/environments/environment.staging.ts',
    `// Written by scripts/netlify-build.mjs for this build only.\nexport const environment = {\n  apiUrl: '${api}',\n  stage: 'staging',\n};\n`,
  );
  config = 'staging';
  console.log(`Staging build against ${api}`);
}
const r = spawnSync('npx', ['ng', 'build', '--configuration', config], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
