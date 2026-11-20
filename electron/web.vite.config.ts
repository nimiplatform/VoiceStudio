import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { nimiWebViteConfig } from '@nimiplatform/app-tools/web';
import { resolve } from 'node:path';
import existing from './electron.vite.config';

const { server: _nativeServer, ...renderer } = (existing as { renderer: Record<string, unknown> })
  .renderer;
export default defineConfig(({ command, mode }) =>
  mergeConfig(
    {
      ...renderer,
      base: './',
      cacheDir: resolve(import.meta.dirname, '../.nimi/local/vite-web'),
      plugins: [
        ...(renderer.plugins as []),
        {
          name: 'voicestudio-web-entry',
          transformIndexHtml: {
            order: 'pre',
            handler: (html: string) =>
              html
                .replace('/src/main.tsx', '/src/main.web.tsx')
                .replace("connect-src 'self'", "connect-src 'self' https: wss:"),
          },
        },
      ],
      build: {
        outDir: resolve(import.meta.dirname, '../dist-web'),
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
      root: resolve(import.meta.dirname, '..'),
      env: { ...loadEnv(mode, resolve(import.meta.dirname, '..'), ''), ...process.env },
      serve: command === 'serve',
    }),
  ),
);
