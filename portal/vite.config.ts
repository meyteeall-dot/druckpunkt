import { defineConfig } from 'vite';

// Relative Pfade: der Build läuft unter jedem Unterpfad (Hosting noch offen).
export default defineConfig({
  base: './',
  server: { host: true },
  build: { chunkSizeWarningLimit: 6000 }, // three + Rapier (WASM eingebettet) bewusst ein Bundle, offline-fähig
});
