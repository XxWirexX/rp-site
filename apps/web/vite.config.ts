import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // En dev, /api est redirigé vers l'API NestJS.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
