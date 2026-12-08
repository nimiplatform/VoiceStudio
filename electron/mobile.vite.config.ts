import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { parse as parseYaml } from 'yaml';
import existing from './electron.vite.config.ts';
import { mobileAccess } from '../capacitor.config.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const manifest = parseYaml(readFileSync(resolve(repoRoot, 'nimi.app.yaml'), 'utf8')) as {
  remote_access?: { routes?: unknown[] };
};
const tunnelRoutes = Array.isArray(manifest?.remote_access?.routes)
  ? manifest.remote_access.routes
  : [];

const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;

export default defineConfig({
  ...renderer,
  base: './',
  cacheDir: resolve(import.meta.dirname, '../.nimi/local/vite-mobile'),
  define: {
    ...(renderer.define as Record<string, unknown>),
    __NIMI_CARRIER__: JSON.stringify('mobile'),
    __NIMI_APP_MOBILE_CONFIG__: JSON.stringify(mobileAccess),
    __VOICESTUDIO_TUNNEL_ROUTES__: JSON.stringify(tunnelRoutes),
  },
  plugins: [
    ...(renderer.plugins as Plugin[]),
    {
      name: 'voicestudio-mobile-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (html: string) =>
          html
            .replace('/src/main.tsx', '/src/main.mobile.tsx')
            .replace(
              'width=device-width, initial-scale=1.0',
              'width=device-width, initial-scale=1.0, viewport-fit=cover',
            )
            .replace("img-src 'self' data: blob:;", "img-src 'self' data: blob: https:;")
            .replace("connect-src 'self'", "connect-src 'self' https: wss:"),
      },
    },
  ],
  build: {
    outDir: resolve(import.meta.dirname, '../dist-mobile'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'src/renderer/index.html'),
      },
    },
  },
});
