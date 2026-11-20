import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import existing from './electron.vite.config.ts';
import { mobileAccess } from '../capacitor.config.ts';
const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;
export default defineConfig({
  ...renderer,
  base: './',
  cacheDir: resolve(import.meta.dirname, '../.nimi/local/vite-mobile'),
  define: {
    ...(renderer.define as object),
    __NIMI_APP_MOBILE_CONFIG__: JSON.stringify(mobileAccess),
  },
  plugins: [
    ...(renderer.plugins as []),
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
            .replace("connect-src 'self'", "connect-src 'self' https: wss:")
            .replace('frame-src ', "frame-src 'self' "),
      },
    },
  ],
  build: {
    outDir: resolve(import.meta.dirname, '../dist-mobile'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'src/renderer/index.html'),
        workspace: resolve(import.meta.dirname, 'src/renderer/workspace.html'),
      },
    },
  },
});
