import { schoolSeo } from './school-seo';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const API_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:4000';
const DEV_PORT = Number(process.env.PORT || 5173);

export default defineConfig({
  plugins: [schoolSeo(API_TARGET), react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  server: {
    fs: { allow: [fileURLToPath(new URL('.', import.meta.url)), fileURLToPath(new URL('../config/attribution.json', import.meta.url))] },
    host: '127.0.0.1',
    port: DEV_PORT,
    allowedHosts: (process.env.ERP_SCHOOL_HOSTS || '').split(',').map(h=>h.trim()).filter(Boolean),
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
      '/iclock': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
});
