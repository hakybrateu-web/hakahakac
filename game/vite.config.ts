import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./client/', import.meta.url));
export default defineConfig({
  root,
  base: '/',
  build: { outDir: '../dist/client', emptyOutDir: true, target: 'es2020', cssCodeSplit: false },
  // Dev runs Vite in the same Node HTTP server as the API. There is no
  // localhost URL in browser code and no cross-origin websocket dependency.
  server: { host: '0.0.0.0', allowedHosts: true },
});
