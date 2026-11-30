import { defineConfig, type Plugin } from 'vite';
import { readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

/**
 * Erzeugt beim Build einen kleinen Service Worker mit exakter Dateiliste (gehashte Bundles +
 * public/), damit die App nach dem ersten Besuch komplett offline läuft. Kein Workbox nötig.
 */
function serviceWorker(): Plugin {
  return {
    name: 'portal-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const pub = (dir: string): string[] => readdirSync(new URL(`./public/${dir}`, import.meta.url), { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? pub(`${dir}${e.name}/`) : [`${dir}${e.name}`]));
      const files = ['./', ...Object.keys(bundle).filter((f) => !f.endsWith('.map')), ...pub('')];
      const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Erzeugt von vite.config.ts – nicht von Hand ändern.
const CACHE = 'portal-labor-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Alte Versionen löschen, sofort übernehmen.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('portal-labor-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Seite: Netz zuerst (neue Version), offline aus dem Cache. Gehashte Dateien: Cache zuerst.
  if (req.mode === 'navigate') e.respondWith(fetch(req).catch(() => caches.match('./')));
  else e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});
`,
      });
    },
  };
}

// Relative Pfade: läuft unter jedem Unterpfad (GitHub Pages: /<repo>/portal/).
export default defineConfig({
  base: './',
  server: { host: true },
  build: { chunkSizeWarningLimit: 6000 }, // three + Rapier2D (WASM eingebettet) bewusst ein Bundle, offline-fähig
  plugins: [serviceWorker()],
});
