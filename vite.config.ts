import { defineConfig } from 'vite';

// A relative base lets the built site run from any folder, which is what
// GitHub Pages needs (it serves the site from /<repository-name>/).
export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true },
  // three.js alone is about 450 kB before compression; that is expected here.
  build: { chunkSizeWarningLimit: 700 },
});
