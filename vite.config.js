import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Shown in Settings → Haptics so we can confirm which build a phone is running.
const APP_VERSION = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').slice(2)

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // show an 'Update' button instead of reloading mid-entry
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-maskable-512.png'],
      manifest: {
        name: 'Hisaab Wise',
        short_name: 'Hisaab Wise',
        description: 'Private income & expense tracker',
        theme_color: '#6d5dfc',
        background_color: '#0c0c16',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['splash/**'], // iPhone launch screens: each phone needs only its own one
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1500,
  },
})
