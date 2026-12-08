import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import {
  parseAppManifestV2,
  projectShellBootstrapFromManifest,
} from '@nimiplatform/app-tools/vite';
import existing from './electron.vite.config.ts';
import { mobileAccess } from '../capacitor.config.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const manifest = parseAppManifestV2(readFileSync(resolve(repoRoot, 'nimi.app.yaml'), 'utf8'));
const mobileBootstrap = projectShellBootstrapFromManifest(manifest, {
  carrier: 'mobile',
  clientId: mobileAccess.clientId,
  realmBaseUrl: mobileAccess.realmBaseUrl,
  officialWebBaseUrl: mobileAccess.officialWebBaseUrl,
  realmEnvironmentId: mobileAccess.realmEnvironmentId,
  redirectUri: mobileAccess.redirectUri,
});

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
    __NIMI_APP_SHELL_BOOTSTRAP__: JSON.stringify(mobileBootstrap),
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
