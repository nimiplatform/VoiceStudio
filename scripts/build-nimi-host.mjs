import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { buildCommit } from '../config/build-commit.mjs';
import { DISTRIBUTION_TARGET } from '../config/distributions.mjs';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const production = process.argv.includes('--production');
const sharedDefine = {
  __APP_VERSION__: JSON.stringify(version),
  __BUILD_COMMIT__: JSON.stringify(buildCommit()),
  __DISTRIBUTION_TARGET__: JSON.stringify(DISTRIBUTION_TARGET),
  __WEB_DEPLOYMENT__: 'false',
};
await build({
  entryPoints: ['electron/src/main/index.ts'], outfile: 'dist-electron/main.js',
  bundle: true, packages: 'external', platform: 'node', target: 'node22', format: 'esm',
  define: { ...sharedDefine, __NIMI_ELECTRON_PRODUCTION__: String(production), __SUPERMETRY_APP_CONFIG__: '{}' },
});
await build({
  entryPoints: ['electron/src/preload/index.ts'], outfile: 'dist-electron/preload.cjs',
  bundle: true, external: ['electron'], platform: 'node', target: 'node22', format: 'cjs',
  define: sharedDefine,
});
