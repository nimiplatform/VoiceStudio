import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';
import existing from './electron.vite.config';

const repoRoot = resolve(import.meta.dirname, '..');
const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;
const { __NIMI_APP_SHELL_BOOTSTRAP__: _desktopBootstrap, ...webRendererDefine } =
  (renderer.define as Record<string, unknown>) ?? {};

export default defineConfig(({ mode }) => {
  const rawEnv = { ...loadEnv(mode, repoRoot, ''), ...process.env };
  const isRelease =
    mode === 'web-release' ||
    mode === 'release' ||
    Boolean(rawEnv.NIMI_WEB_ARCHIVE) ||
    rawEnv.NIMI_WEB_RELEASE === '1';
  const env = { ...rawEnv };
  if (env.NIMI_WEB_ARCHIVE) {
    const resolvedArchive = resolve(repoRoot, env.NIMI_WEB_ARCHIVE);
    mkdirSync(dirname(resolvedArchive), { recursive: true });
    env.NIMI_WEB_ARCHIVE = resolvedArchive;
  }

  return {
    ...renderer,
    cacheDir: resolve(import.meta.dirname, 'node_modules/.vite-web'),
    optimizeDeps: {
      ...(renderer.optimizeDeps as Record<string, unknown>),
      entries: ['src/main.web.tsx'],
    },
    define: {
      ...webRendererDefine,
      __NIMI_CARRIER__: JSON.stringify('web'),
    },
    plugins: [
      ...(renderer.plugins as Plugin[]),
      {
        name: 'voicestudio-web-entry',
        transformIndexHtml: {
          order: 'pre',
          handler: (html: string) => {
            let next = html
              .replace('/src/main.tsx', '/src/main.web.tsx')
              .replace("img-src 'self' data: blob:;", "img-src 'self' data: blob: https:;")
              .replace("connect-src 'self'", "connect-src 'self' https: wss:");
            if (isRelease) {
              next = next.replace(' ws: http://localhost:* http://127.0.0.1:*', '');
            }
            return next;
          },
        },
      },
      nimiAppVitePlugin({
        root: repoRoot,
        env,
        release: isRelease,
      }) as Plugin,
    ],
    build: {
      outDir: resolve(repoRoot, 'dist-web'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          index: resolve(import.meta.dirname, 'src/renderer/index.html'),
        },
      },
    },
  };
});
