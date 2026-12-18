// Service worker: la app abre sin señal. Primero intenta la red (para
// tener siempre la última versión) y si no responde en 3 s usa la copia.
// Nunca guarda las llamadas a la hoja (son POST a otro dominio).
const CACHE = 'contenido-20261218a';
const ARCHIVOS = [
  './', './index.html', './styles.css?v=20261217e', './manifest.webmanifest',
  './js/main.js?v=20261217e', './js/util.js', './js/almacen.js', './js/api.js', './js/estado.js',
  './js/inicio.js', './js/detalle.js', './js/publicar.js', './js/calendario.js', './js/metricas.js',
  './js/estados.js', './js/produccion.js', './js/grabar.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/apple-touch-icon.png',
  './fuentes/inter-latin-400-normal.woff2', './fuentes/inter-latin-500-normal.woff2', './fuentes/inter-latin-700-normal.woff2',
  './fuentes/inter-latin-800-normal.woff2', './fuentes/inter-latin-900-normal.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const red = fetch(req).then((r) => {
      if (r.ok) cache.put(req, r.clone());
      return r;
    });
    const espera = new Promise((ok) => setTimeout(ok, 3000));
    try {
      const r = await Promise.race([red, espera]);
      // Una página de error (404, 5xx) no reemplaza a la copia buena.
      if (r && (r.ok || req.mode !== 'navigate')) return r;
    } catch { /* sin red */ }
    const copia = await cache.match(req, { ignoreSearch: req.mode === 'navigate' }) ||
      (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    return copia || red;
  })());
});
