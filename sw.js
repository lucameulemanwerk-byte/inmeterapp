/* Offline: de app werkt zonder internet. Eerst netwerk (altijd de nieuwste versie), anders de bewaarde kopie. */
const CACHE = 'inmeter-v2';
const SHELL = ['./', './index.html', './style.css', './privacy.js', './native.js', './cloud.js', './logic.js', './pdf.js', './store.js', './app.js', './gpscam.js', './workday.js', './snap.js', './views.js', './kaart.js', './live.js', './team.js', './help.js', './tour.js', './lib/supabase.js', './manifest.webmanifest', './icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return; // Supabase en kaarten: altijd live
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (font) { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }
    try {
      const res = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(() => rej(new Error('traag')), 4000))]);
      if (res && res.ok) c.put(r, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await c.match('./index.html') : null);
      if (hit) return hit; throw err;
    }
  })());
});
