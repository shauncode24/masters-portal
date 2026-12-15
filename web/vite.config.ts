/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readTheme } from './scripts/theme.mjs'

const theme = readTheme()

/** Writes the browser toolbar colour from theme.css into index.html. */
function themeColorMeta(): Plugin {
  return {
    name: 'theme-color-meta',
    transformIndexHtml: () =>
      (['light', 'dark'] as const).map((scheme) => ({
        tag: 'meta',
        attrs: {
          name: 'theme-color',
          content: theme[scheme].background,
          media: `(prefers-color-scheme: ${scheme})`,
        },
        injectTo: 'head',
      })),
  }
}

export default defineConfig({
  // One .env at the repository root. Only VITE_ names from it reach the bundle.
  envDir: '..',
  plugins: [
    react(),
    tailwindcss(),
    themeColorMeta(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-32.png'],
      manifest: {
        name: 'Departure',
        short_name: 'Departure',
        description: "Track a Master's journey to the US or Germany.",
        start_url: '/',
        display: 'standalone',
        background_color: theme.light.background,
        theme_color: theme.light.background,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell only. No runtime caching, so signed-in data is never stored.
        globPatterns: ['**/*.{js,css,html}', '**/inter-latin-*.woff2', '**/newsreader-latin-*.woff2'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    env: {
      VITE_SUPABASE_URL: 'http://supabase.test',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key',
      VITE_API_URL: 'http://api.test',
    },
    restoreMocks: true,
  },
})
