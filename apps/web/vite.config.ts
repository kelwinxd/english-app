import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // o three.js é grande e só serve ao personagem 3D: baixa quando ele aparece
      workbox: {
        globIgnores: ['**/CharacterStage-*.js', '**/loader-*.js'],
        // da segunda vez em diante o personagem abre do aparelho e se atualiza por trás
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/avatars/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'personagens', expiration: { maxEntries: 40 } },
          },
        ],
      },
      manifest: {
        name: 'Bikuda',
        short_name: 'Bikuda',
        description: 'Aprenda inglês: lições CEFR-J, jogos e conversa por áudio.',
        theme_color: '#1e40af',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/logo.png', sizes: '192x192', type: 'image/png' },
          { src: '/logo.png', sizes: '512x512', type: 'image/png' },
          { src: '/logo.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  // importado só junto com o 3D: sem isto o servidor de desenvolvimento o descobre tarde e trava
  optimizeDeps: { include: ['three/examples/jsm/libs/meshopt_decoder.module.js'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5280,
    proxy: {
      // /api/* no front -> API local, removendo o prefixo /api
      '/api': {
        target: 'http://127.0.0.1:4545',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
});
