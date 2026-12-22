/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Turns the site into an installable app (PWA):
    //  * writes the web app MANIFEST (name, icons, colours, start page)
    //  * builds our service worker (src/sw.ts) and injects the file list
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt', // we decide WHEN to apply updates (see PatientApp)
      injectRegister: false, // registered by useRegisterSW in the app
      manifest: {
        name: 'Gugu — Blood Sugar',
        short_name: 'Gugu',
        description: 'Record blood sugar readings',
        lang: 've',
        start_url: '/',
        scope: '/',
        display: 'standalone', // opens full-screen, like an app
        orientation: 'portrait',
        background_color: '#fffdf8', // splash screen background
        theme_color: '#0b5394',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        // Grandma's phone never needs the dashboard code, so don't precache it.
        globIgnores: ['**/AdminApp-*.{js,css}'],
      },
      devOptions: {
        enabled: true, // lets us test install + push with `npm run dev`
        type: 'module',
      },
    }),
  ],
  test: {
    environment: 'jsdom', // a pretend browser, so screens can be tested
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
