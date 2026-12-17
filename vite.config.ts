import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Rutas relativas: la app puede publicarse en la raíz de un dominio o en una subcarpeta
  base: './',
  plugins: [
    react(),
    VitePWA({
      // La versión nueva espera a que el usuario la acepte (ver components/Pwa.tsx)
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Distribución Auto Escaneo · Surgicorp',
        short_name: 'Auto Escaneo',
        description: 'Escaneo de facturas, boletas y guías para asignarlas a un vehículo y un auxiliar de distribución',
        lang: 'es-PE',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0a0e27',
        theme_color: '#0a0e27',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Solo se guardan los archivos de la app. Las respuestas de la API nunca quedan en caché.
      workbox: { globPatterns: ['**/*.{js,css,html,png}'] },
    }),
  ],
  // Puertos propios: Instrumentista usa 3080
  server: { port: 3090 },
  preview: { port: 3091 },
})
