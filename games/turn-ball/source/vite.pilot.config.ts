import { defineConfig } from 'vite';
// coolmath-pilot build: every mode, relative paths. The folder root only redirects to the mode menu;
// the classic 3D game lives at classic/ (upstream it is the site root).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { index: 'index.html', classic: 'classic/index.html', pixel: 'pixel/index.html', duel: '1v1/index.html', cards: 'cards/index.html', team: '5v5/index.html', anims: 'anims/index.html', menu: 'menu/index.html' } },
  },
});
