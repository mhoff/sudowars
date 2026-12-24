import { VitePWA } from 'vite-plugin-pwa';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { licenses } from './scripts/licenses.ts';

/** Tells the app its network address, so invites created at localhost work on other devices. */
function lanAddress(): Plugin {
  const serve = (server: { middlewares: Connect.Server; resolvedUrls: { network: string[] } | null }) => {
    server.middlewares.use('/lan.json', (_req, res) => {
      const urls = server.resolvedUrls?.network ?? [];
      // 172.x is often a Docker bridge, which other devices cannot reach.
      const url = urls.find((u) => /\/\/(192\.168|10)\./.test(u)) ?? urls[0] ?? null;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ url }));
    });
  };
  return { name: 'lan-address', configureServer: serve, configurePreviewServer: serve };
}

export default defineConfig({
  base: './', // works from any folder, e.g. GitHub Pages
  worker: { format: 'es' },
  plugins: [
    lanAddress(),
    licenses(),
    VitePWA({
      // Never reload on its own: that would end a running match.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Sudowars',
        short_name: 'Sudowars',
        description: 'Sudoku in many shapes, alone, together or against each other.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#dfe8e4',
        theme_color: '#dfe8e4',
        categories: ['games', 'puzzle'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json}'] },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
