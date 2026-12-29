import { readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Escribe un service worker con la lista de archivos, para que funcione sin conexión tras la primera visita. */
const offline = (): Plugin => ({
  name: 'sin-conexion',
  apply: 'build',
  generateBundle(_options, bundle) {
    const statics = readdirSync('public', { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath.replaceAll('\\', '/').replace(/^public\/?/, '')}/${entry.name}`.replace(/^\//, ''));
    // `reload`: GitHub Pages deja diez minutos de caché, y sin esto se guardaría la página anterior con los archivos nuevos.
    // Los nombres compilados cambian con su contenido; los de public, no: por eso la versión lleva también la fecha.
    const files = ['./', ...Object.keys(bundle).filter((name) => name !== 'index.html'), ...statics];
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: `const CACHE = 'jaque-${Date.now()}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(caches.keys()
  .then((names) => Promise.all(names.filter((name) => name.startsWith('jaque-') && name !== CACHE).map((name) => caches.delete(name))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // La página se pide a la red para recibir las novedades; lo demás sale de lo guardado.
  event.respondWith(request.mode === 'navigate'
    ? fetch(request).catch(() => caches.match('./'))
    // Muchos servidores mandan «Vary: Origin» y, sin esto, lo guardado no se reconocería. Los archivos son los mismos para todos.
    : caches.match(request, { ignoreVary: true }).then((found) => found ?? fetch(request)));
});
`,
    });
  },
});

export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0 }, plugins: [offline()] });
