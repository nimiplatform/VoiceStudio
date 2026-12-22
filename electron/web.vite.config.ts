import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import { defineConfig, loadEnv, normalizePath, type Plugin } from 'vite';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';
import existing from './electron.vite.config';

const repoRoot = resolve(import.meta.dirname, '..');
const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;
const { __NIMI_APP_SHELL_BOOTSTRAP__: _desktopBootstrap, ...webRendererDefine } =
  (renderer.define as Record<string, unknown>) ?? {};

function hostedPublicAssets(): Plugin {
  let publicDir: string;
  let releasePath: string;
  return {
    name: 'hosted-public-assets',
    config(config) {
      // App Tools sets the versioned assets directory in its pre-config hook.
      releasePath = posix.dirname(config.build!.assetsDir!);
      return {
        build: { copyPublicDir: false },
        define: { 'import.meta.env.NIMI_WEB_RELEASE_PATH': JSON.stringify('/' + releasePath) },
      };
    },
    configResolved(config) {
      publicDir = config.publicDir;
    },
    transformIndexHtml(html) {
      return html.replace('src="/early-error-capture.js"', 'src="/' + releasePath + '/early-error-capture.js"');
    },
    generateBundle() {
      for (const entry of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const file = resolve(entry.parentPath, entry.name);
        const name = normalizePath(relative(publicDir, file));
        const fileName = /\.(?:[cm]?js|css|wasm)$/iu.test(name) ? releasePath + '/' + name : name;
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
      }
    },
  };
}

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
      ...(renderer.plugins as Plugin[]).filter((plugin) => !isRelease || plugin.name !== 'renderer-boot-script'),
      isRelease && hostedPublicAssets(),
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
