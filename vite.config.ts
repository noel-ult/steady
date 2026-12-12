import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.VITE_BASE_PATH ?? '/'

export default defineConfig({
  base,
  worker: { format: 'es' },
  build: { license: true },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      injectRegister: false,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      manifest: {
        name: 'Steady',
        short_name: 'Steady',
        description: 'Seated guidance in English and Malayalam, a 3D example, standing check-ins and family help',
        lang: 'en-IN',
        start_url: base,
        scope: base,
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [192, 512].map(size => ({
          src: 'icons/icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      injectManifest: {
        rollupFormat: 'iife',
        globPatterns: ['**/*.{html,js,css,webp,png,glb,woff2,mp3,mp4,webm,webmanifest}'],
        globIgnores: ['vision/**', 'notices/**'],
      },
    }),
  ],
})
