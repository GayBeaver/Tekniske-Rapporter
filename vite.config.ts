import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Tekniske Rapporter',
        short_name: 'Rapporter',
        description: 'Tilstandsrapporter og byggetekniske rapporter, også uden net',
        lang: 'da',
        start_url: '/',
        display: 'standalone',
        background_color: '#f5f6f8',
        theme_color: '#1f4e79',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // Kald til Supabase caches ikke af service workeren; data ligger i IndexedDB.
        navigateFallbackDenylist: [/^\/auth\//],
      },
    }),
  ],
})
