import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { outDir: '../dist/propuestas', emptyOutDir: true, assetsInlineLimit: 0, target: 'es2022' },
});
