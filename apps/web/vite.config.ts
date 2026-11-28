import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Single-page app (React Router). In production, Cloudflare Pages serves index.html for any path
 * without a file (no 404.html = SPA mode) and Pages Functions answer /api/*. In dev, /api goes to the local API.
 */
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8788' } },
});
