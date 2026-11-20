import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { nimiWebViteConfig } from '@nimiplatform/app-tools/web';
import existing from './electron.vite.config';

const repoRoot = resolve(import.meta.dirname, '..');
const rootPkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
  version: string;
};
const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;

export default defineConfig(({ command, mode }) => {
  const rawEnv = { ...loadEnv(mode, repoRoot, ''), ...process.env };
  const isRelease =
    mode === 'release' || Boolean(rawEnv.NIMI_WEB_ARCHIVE) || rawEnv.NIMI_WEB_RELEASE === '1';
  const version = rawEnv.NIMI_WEB_VERSION || rootPkg.version;
  const releasePrefix = `/_releases/${version}`;
  const env = { ...rawEnv };
  if (env.NIMI_WEB_ARCHIVE) {
    const resolvedArchive = resolve(repoRoot, env.NIMI_WEB_ARCHIVE);
    mkdirSync(dirname(resolvedArchive), { recursive: true });
    env.NIMI_WEB_ARCHIVE = resolvedArchive;
  }

  return mergeConfig(
    {
      ...renderer,
      base: isRelease ? '/' : './',
      cacheDir: resolve(repoRoot, '.nimi/local/vite-web'),
      define: {
        ...(renderer.define as Record<string, unknown>),
        __NIMI_WEB_RELEASE_BASE__: JSON.stringify(isRelease ? releasePrefix : ''),
      },
      plugins: [
        ...(renderer.plugins as []),
        {
          name: 'voicestudio-web-entry',
          transformIndexHtml: {
            order: 'pre',
            handler: (html: string) => {
              let next = html
                .replace('/src/main.tsx', '/src/main.web.tsx')
                .replace("connect-src 'self'", "connect-src 'self' https: wss:")
                .replace('frame-src ', "frame-src 'self' ");
              if (isRelease) {
                next = next.replace(
                  '/early-error-capture.js',
                  `${releasePrefix}/early-error-capture.js`,
                );
              }
              return next;
            },
          },
        },
        ...(isRelease
          ? [
              {
                name: 'voicestudio-hosted-web-layout',
                writeBundle(options: { dir?: string }) {
                  if (!options.dir) return;
                  const targetDir = join(options.dir, '_releases', version);
                  mkdirSync(targetDir, { recursive: true });
                  for (const file of [
                    'early-error-capture.js',
                    'aec-worklet.js',
                    'voicestudio-worker.js',
                    'workspace.html',
                  ]) {
                    const sourcePath = join(options.dir, file);
                    if (existsSync(sourcePath)) {
                      renameSync(sourcePath, join(targetDir, file));
                    }
                  }
                },
              },
            ]
          : []),
      ],
      build: {
        outDir: resolve(repoRoot, 'dist-web'),
        emptyOutDir: true,
        rollupOptions: {
          input: {
            index: resolve(import.meta.dirname, 'src/renderer/index.html'),
            workspace: resolve(import.meta.dirname, 'src/renderer/workspace.html'),
          },
        },
      },
    },
    nimiWebViteConfig({
      root: repoRoot,
      env,
      serve: command === 'serve',
      release: isRelease,
    }),
  );
});
