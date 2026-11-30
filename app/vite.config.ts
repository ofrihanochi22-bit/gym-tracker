import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** Cache for Free Exercise DB demo images; the app also fills it from Settings (see src/offline.ts). */
const MEDIA_CACHE = 'exercise-media-v1';

/** GitHub Pages serves the app at https://<user>.github.io/gym-tracker/ (D22). Dev stays at the root. */
const PAGES_BASE = '/gym-tracker/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? PAGES_BASE : '/',
  plugins: [
    react(),
    VitePWA({
      // The app shows its own "new version" toast (src/components/UpdateToast.tsx) instead of reloading mid-workout.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Gym Tracker – מעקב אימונים',
        short_name: 'Gym Tracker',
        description: 'מעקב אימוני כוח בחדר הכושר',
        lang: 'he',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#2563eb',
        background_color: '#2563eb',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.origin === 'https://raw.githubusercontent.com' && url.pathname.startsWith('/yuhonas/free-exercise-db/'),
            handler: 'CacheFirst',
            options: {
              cacheName: MEDIA_CACHE,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 400, maxAgeSeconds: 180 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ],
  server: { port: 5173 },
}));
