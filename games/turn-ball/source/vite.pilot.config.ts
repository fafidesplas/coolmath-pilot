import { defineConfig } from 'vite';
// coolmath-pilot build: only the 3D classic game (the pixel modes need licensed art that cannot be redistributed)
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html' } } },
});
