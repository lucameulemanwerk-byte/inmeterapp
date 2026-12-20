/* Opslaglaag: lokale buffer (IndexedDB) + synchronisatie met de beveiligde database en bestandsopslag.
   Alles wordt eerst lokaal bewaard (werkt zonder internet) en daarna gesynchroniseerd. */
(function () {
  'use strict';
  const COLLS = ['workdays', 'projects', 'tpcodes', 'periods', 'settings'];
  const DEVICE = (() => { try { let d = localStorage.getItem('gvwr-device'); if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('gvwr-device', d); } return d; } catch (e) { return 'dev-' + Math.random().toString(36).slice(2, 10); } })();

  /* ---------- IndexedDB ---------- */
  let idbP = null;
  function idb() {
    if (idbP) return idbP;
    idbP = new Promise((res) => {
      try {
        const r = indexedDB.open('glasvezel-werkregistratie', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('docs', { keyPath: 'key' });
          d.createObjectStore('outbox', { keyPath: 'key' });
          d.createObjectStore('blobs', { keyPath: 'id' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
    return idbP;
  }
  async function tx(store, mode, fn) {
    const d = await idb(); if (!d) return null;
    return new Promise((res) => {
      try {
        const t = d.transaction(store, mode); const s = t.objectStore(store);
        const out = fn(s);
        t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
        t.onerror = () => res(null); t.onabort = () => res(null);
      } catch (e) { res(null); }
    });
  }
  const idbAll = (store) => tx(store, 'readonly', (s) => s.getAll());
  const idbGet = (store, key) => tx(store, 'readonly', (s) => s.get(key));
  const idbPut = (store, val) => tx(store, 'readwrite', (s) => s.put(val));
  const idbDel = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));

  /* ---------- State ---------- */
  const S = {
    DEVICE, uid: null, db: null, assets: null, base: null,
    data: { workdays: new Map(), projects: new Map(), tpcodes: new Map(), periods: new Map(), settings: new Map() },
    synced: new Set(), outbox: new Map(), status: 'start', statusText: 'Lokaal geladen', lastSync: null, error: null,
    loaded: false, remoteReady: false, subs: [], listeners: new Set(), blobUrls: new Map(), conflicts: 0,
  };
  window.Store = S;
  const emit = (what) => { for (const fn of S.listeners) { try { fn(what); } catch (e) { console.error(e); } } };
  S.on = (fn) => { S.listeners.add(fn); return () => S.listeners.delete(fn); };
  S.list = (coll) => [...S.data[coll].values()];
  S.get = (coll, id) => S.data[coll].get(id) || null;
  S.settings = () => S.data.settings.get('main') || {};
  const clone = (o) => JSON.parse(JSON.stringify(o));
  S.newId = (p) => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function setStatus(status, text) { S.status = status; S.statusText = text; emit('status'); }
  function refreshStatus() {
    const n = S.outbox.size;
    if (!S.db) {
      if (S.remoteReady === 'none') setStatus('off', n ? `Alleen lokaal · ${n} wachtend` : 'Alleen lokaal opgeslagen');
      else setStatus('wait', 'Verbinden…');
    } else if (!navigator.onLine) setStatus('off', n ? `Offline · ${L.pl(n, 'wijziging', 'wijzigingen')} lokaal bewaard` : 'Offline · lokaal opgeslagen');
    else if (n) setStatus('wait', `${L.pl(n, 'wijziging', 'wijzigingen')} synchroniseren…`);
    else setStatus('ok', 'Gesynchroniseerd');
  }

  /* ---------- Opstart ---------- */
  S.init = async function () {
    const [docs, outbox] = await Promise.all([idbAll('docs'), idbAll('outbox')]);
    for (const d of docs || []) { if (S.data[d.coll]) { S.data[d.coll].set(d.id, d.data); if (d.synced) S.synced.add(d.key); } }
    for (const o of outbox || []) S.outbox.set(o.key, o);
    for (const o of outbox || []) { if (S.data[o.coll]) { if (o.data) S.data[o.coll].set(o.id, o.data); else S.data[o.coll].delete(o.id); } }
    S.loaded = true; refreshStatus(); emit('data');
    connect();
    window.addEventListener('online', () => { refreshStatus(); flushSoon(200); });
    window.addEventListener('offline', refreshStatus);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) flushSoon(300); });
    setInterval(() => { if (S.outbox.size) flush(); }, 30000);
  };

  async function connect() {
    const timer = setTimeout(() => { if (!S.db) { S.remoteReady = 'none'; refreshStatus(); } }, 15000);
    try {
      const [db, user, assets] = await Promise.all([claude.use('db'), claude.use('user'), claude.use('assets')]);
      S.assets = assets;
      const uid = user ? await user.id() : null;
      if (!db || !uid) { S.remoteReady = 'none'; clearTimeout(timer); refreshStatus(); return; }
      clearTimeout(timer);
      // Andere gebruiker op dit apparaat? Lokale cache van die gebruiker niet tonen.
      try { const prev = localStorage.getItem('gvwr-uid'); if (prev && prev !== uid && !S.outbox.size) { for (const c of COLLS) S.data[c].clear(); await tx('docs', 'readwrite', (s) => s.clear()); } localStorage.setItem('gvwr-uid', uid); } catch (e) { /* */ }
      S.db = db; S.uid = uid; S.base = db.doc('data/users/' + uid + '/app');
      S.remoteReady = true; refreshStatus();
      for (const c of COLLS) subscribe(c);
      flushSoon(500);
    } catch (e) { clearTimeout(timer); S.remoteReady = 'none'; S.error = String(e && e.message || e); refreshStatus(); }
  }

  function subscribe(coll) {
    const ref = S.base.collection(coll);
    const un = ref.onSnapshot((snap) => {
      let changed = false;
      const seen = new Set();
      for (const d of snap.docs) {
        const key = coll + '/' + d.id; seen.add(d.id);
        if (S.outbox.has(key)) continue; // lokale wijziging wacht: lokaal wint tot gesynchroniseerd
        const data = d.data();
        const cur = S.data[coll].get(d.id);
        if (!cur || JSON.stringify(cur) !== JSON.stringify(data)) {
          const copy = clone(data);
          S.data[coll].set(d.id, copy); idbPut('docs', { key, coll, id: d.id, data: copy, synced: true }); changed = true;
        }
        S.synced.add(key);
      }
      if (!snap.metadata.fromCache) {
        for (const id of [...S.data[coll].keys()]) {
          const key = coll + '/' + id;
          if (!seen.has(id) && !S.outbox.has(key) && S.synced.has(key)) { S.data[coll].delete(id); idbDel('docs', key); S.synced.delete(key); changed = true; }
        }
        S.lastSync = Date.now();
      }
      if (changed) emit('data:' + coll);
      refreshStatus();
    }, (err) => { S.error = err && err.message; console.warn('snapshot', coll, err); refreshStatus(); });
    S.subs.push(un);
  }

  /* ---------- Schrijven ---------- */
  S.save = async function (coll, id, data) {
    const prev = S.data[coll].get(id);
    const d = clone(data);
    d.updatedAt = Date.now(); d.device = DEVICE;
    if (!d.createdAt) d.createdAt = prev && prev.createdAt || d.updatedAt;
    S.data[coll].set(id, d);
    const key = coll + '/' + id;
    const existing = S.outbox.get(key);
    const base = existing ? existing.base : (S.synced.has(key) && prev ? prev.updatedAt || 0 : 0);
    const item = { key, coll, id, data: d, base };
    S.outbox.set(key, item);
    await idbPut('docs', { key, coll, id, data: d, synced: S.synced.has(key) });
    await idbPut('outbox', item);
    emit('data:' + coll); refreshStatus(); flushSoon();
    return d;
  };

  /* Verwijderen (alleen voor stamgegevens zoals ongebruikte TP-codes; werkdagen gaan naar de prullenbak) */
  S.remove = async function (coll, id) {
    const key = coll + '/' + id;
    S.data[coll].delete(id); await idbDel('docs', key);
    const item = { key, coll, id, data: null, base: 0 };
    S.outbox.set(key, item); await idbPut('outbox', item);
    emit('data:' + coll); refreshStatus(); flushSoon();
  };

  /* Foto's en PDF's eerst lokaal (IndexedDB) bewaren; upload bij synchronisatie */
  S.putBlob = async function (blob, name) {
    const id = S.newId('b');
    await idbPut('blobs', { id, blob, name: name || '', type: blob.type || '' });
    return id;
  };
  // Kleine versie (400px) voor lijsten en overzichten: scheelt veel data bij meekijkers
  S.makeThumb = async function (blob) {
    try {
      const bmp = window.GPSCAM && window.GPSCAM.decode ? await window.GPSCAM.decode(blob, 400) : await createImageBitmap(blob); const k = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
      const out = await new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.72)); c.width = c.height = 0; return out;
    } catch (e) { return null; }
  };
  S.putThumb = async function (blob, name) { const t = await S.makeThumb(blob); return t ? S.putBlob(t, 'thumb-' + (name || 'foto.jpg')) : null; };
  S.thumbUrl = (item) => (item.thumbId ? S.assetUrl(item.thumbId) : item.assetId ? S.assetUrl(item.assetId) : null);
  S.assetUrl = (id) => (window.CLOUD && window.CLOUD.uid ? window.CLOUD.assetUrl(id) : '/_blob/' + id);
  S.blobUrl = async function (item) {
    if (!item) return null;
    if (item.assetId) return S.assetUrl(item.assetId);
    if (!item.localId) return null;
    if (S.blobUrls.has(item.localId)) return S.blobUrls.get(item.localId);
    const r = await idbGet('blobs', item.localId);
    if (!r) return null;
    const u = URL.createObjectURL(r.blob); S.blobUrls.set(item.localId, u); return u;
  };
  S.getBlob = async function (item) {
    if (item.localId) { const r = await idbGet('blobs', item.localId); if (r) return r.blob; }
    if (item.assetId) { const res = await fetch(S.assetUrl(item.assetId)); if (!res.ok) throw new Error('Bestand niet bereikbaar (' + res.status + ')'); return await res.blob(); }
    throw new Error('Bestand niet gevonden');
  };

  let flushT = null, flushing = false;
  function flushSoon(ms) { clearTimeout(flushT); flushT = setTimeout(flush, ms === undefined ? 700 : ms); }
  S.flush = flush;

  async function uploadPending(data, uploaded) {
    for (const field of ['photos', 'reports', 'versions', 'scans', 'logo', 'map']) {
      const arr = (field === 'logo' || field === 'map') ? (data[field] ? [data[field]] : []) : (data[field] || []);
      for (const it of arr) {
        if (it && it.localId && !it.assetId) {
          const r = await idbGet('blobs', it.localId);
          if (!r) continue;
          const res = await S.assets.upload(r.blob);
          it.assetId = res.id; it.size = res.sizeBytes;
          uploaded.push(it.localId);
        }
        if (it && it.thumbLocalId && !it.thumbId) {
          const r = await idbGet('blobs', it.thumbLocalId);
          if (r) { const res = await S.assets.upload(r.blob); it.thumbId = res.id; uploaded.push(it.thumbLocalId); }
        }
      }
    }
  }

  async function flush() {
    if (flushing || !S.db || !navigator.onLine || !S.outbox.size) { refreshStatus(); return; }
    flushing = true; refreshStatus();
    try {
      for (const [key, item] of [...S.outbox]) {
        const ref = S.base.collection(item.coll).doc(item.id);
        const data = item.data === null ? null : clone(item.data);
        const uploaded = [];
        if (S.assets && data) await uploadPending(data, uploaded);
        // Geüploade bestanden direct onthouden: bij een fout daarna wordt niet opnieuw (dubbel) geüpload.
        if (uploaded.length && S.outbox.get(key) === item) { mergeAssetIds(item.data, data); try { await idbPut('outbox', item); } catch (e) { /* */ } }
        // Conflictcontrole: is het document elders gewijzigd sinds onze laatste bekende versie?
        if (item.base && data) {
          try {
            const snap = await ref.get();
            if (snap.exists) {
              const remote = snap.data();
              if ((remote.updatedAt || 0) > item.base && remote.device !== DEVICE) {
                await S.base.collection('conflicts').doc(item.coll + '-' + item.id + '-' + Date.now()).set({ coll: item.coll, docId: item.id, savedAt: Date.now(), remote: clone(remote) });
                S.conflicts++;
              }
            }
          } catch (e) { /* lezen mislukt: gewoon doorgaan met schrijven */ }
        }
        if (item.data === null) {
          await ref.delete();
          const cur0 = S.outbox.get(key);
          if (cur0 === item) { S.outbox.delete(key); await idbDel('outbox', key); S.synced.delete(key); }
          continue;
        }
        await ref.set(data);
        // Alleen verwijderen uit wachtrij als er intussen geen nieuwere lokale wijziging is
        const cur = S.outbox.get(key);
        if (cur === item) {
          S.outbox.delete(key); await idbDel('outbox', key);
          S.synced.add(key);
          S.data[item.coll].set(item.id, data);
          await idbPut('docs', { key, coll: item.coll, id: item.id, data, synced: true });
        } else if (cur) {
          // nieuwere wijziging: neem geüploade asset-id's over zodat niet dubbel geüpload wordt
          mergeAssetIds(cur.data, data); cur.base = data.updatedAt; await idbPut('outbox', cur);
          S.synced.add(key);
        }
        if (!S.outbox.has(key)) {
          // bevestigd in de database: lokale kopieën van geüploade bestanden opruimen
          for (const f of ['photos', 'reports', 'versions', 'scans']) for (const it of data[f] || []) { if (it.localId && it.assetId) await idbDel('blobs', it.localId); if (it.thumbLocalId && it.thumbId) await idbDel('blobs', it.thumbLocalId); }
          for (const f of ['logo', 'map']) if (data[f] && data[f].localId && data[f].assetId) await idbDel('blobs', data[f].localId);
        }
        emit('data:' + item.coll);
      }
      S.lastSync = Date.now(); S.error = null;
    } catch (e) {
      S.error = (e && (e.code ? e.code + ': ' : '') + (e.message || '')) || String(e);
      console.warn('sync', e);
      if (e && e.code === 'quota_exceeded') emit('quota');
    } finally {
      flushing = false; refreshStatus();
      if (S.outbox.size && navigator.onLine && S.db && !S.error) flushSoon(1500);
    }
  }
  function mergeAssetIds(target, src) {
    for (const field of ['photos', 'reports', 'versions', 'scans']) {
      const m = new Map((src[field] || []).filter((x) => x.localId && x.assetId).map((x) => [x.localId, x]));
      for (const it of target[field] || []) { const s = m.get(it.localId); if (s && !it.assetId) { it.assetId = s.assetId; it.size = s.size; } if (s && s.thumbId && !it.thumbId) it.thumbId = s.thumbId; }
    }
    for (const f of ['logo', 'map']) if (target[f] && src[f] && target[f].localId === src[f].localId && src[f].assetId) target[f].assetId = src[f].assetId;
  }

  S.assetUsage = async function () {
    if (!S.assets) return null;
    try { const r = await S.assets.list(); return r.usage || null; } catch (e) { return null; }
  };
  S.deleteAsset = async function (assetId) { if (S.assets && assetId) { try { await S.assets.delete(assetId); } catch (e) { console.warn(e); } } };
  S.listConflicts = async function () {
    if (!S.base) return [];
    try { const s = await S.base.collection('conflicts').get(); return s.docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { return []; }
  };
})();
