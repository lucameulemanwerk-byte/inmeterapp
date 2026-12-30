/* Offline: de app werkt zonder internet. Eerst netwerk (altijd de nieuwste versie), anders de bewaarde kopie. */
const CACHE = 'inmeter-v14';
const SHELL = ['./', './index.html', './style.css', './privacy.js', './native.js', './cloud.js', './logic.js', './pdf.js', './store.js', './app.js', './gpscam.js', './workday.js', './snap.js', './incam.js', './projpick.js', './views.js', './kaart.js', './live.js', './team.js', './help.js', './chat.js', './tour.js', './lib/supabase.js', './manifest.webmanifest', './icons/icon-192.png'];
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
    // Netwerk krijgt 1,5 s; trager (slecht bereik) dan de bewaarde kopie, en de download loopt door voor de volgende keer.
    const net = fetch(r).then((res) => { if (res && res.ok) c.put(r, res.clone()); return res; });
    net.catch(() => {});
    try {
      const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('traag')), 1500))]);
      return res;
    } catch (err) {
      const hit0 = await c.match(r, { ignoreSearch: true });
      if (hit0) return hit0;
      try { return await net; } catch (e2) { /* offline */ }
      const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' ? await c.match('./index.html') : null);
      if (hit) return hit; throw err;
    }
  })());
});
