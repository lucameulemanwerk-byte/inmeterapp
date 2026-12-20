/* GPS-camera: zet locatie, adres, tijd en notitie op de foto (zoals een GPS-kaartcamera)
   en schrijft de GPS-coördinaten ook in de EXIF van het JPEG-bestand. */
(function () {
  'use strict';
  const TZ = 'Europe/Amsterdam';
  const STANDALONE = !!(window.claude && window.claude.standalone);

  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

  /* ---------- Adres (alleen in de app; in de online weergave is internet buiten Claude geblokkeerd) ---------- */
  async function reverse(g) {
    if (!STANDALONE || !g || !navigator.onLine) return null;
    try {
      const r = await withTimeout(fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=nl&lat=${g.lat}&lon=${g.lng}`, { headers: { Accept: 'application/json' } }), 5000);
      if (!r || !r.ok) return null;
      const j = await r.json(); const a = j.address || {};
      const place = a.village || a.town || a.city || a.hamlet || a.suburb || a.municipality || '';
      const street = [a.road || a.pedestrian || a.path || '', a.house_number || ''].join(' ').trim();
      const head = [place, a.state, a.country].filter(Boolean).join(', ');
      const flag = a.country_code ? String.fromCodePoint(...a.country_code.toUpperCase().split('').map((c) => 0x1F1A5 + c.charCodeAt(0))) : '';
      const addr = [street, [a.postcode, place].filter(Boolean).join(' '), a.state, a.country].filter(Boolean).join(', ');
      return { head: head ? head + (flag ? ' ' + flag : '') : '', addr: addr || j.display_name || '' };
    } catch (e) { return null; }
  }

  /* ---------- Satellietkaartje (alleen in de app) ---------- */
  function tileXY(g, z) {
    const n = 2 ** z, x = (g.lng + 180) / 360 * n;
    const lr = g.lat * Math.PI / 180, y = (1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2 * n;
    return { x, y };
  }
  function loadImg(src) {
    return withTimeout(new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }), 5000);
  }
  // 3x3 tegels rond het punt, zodat de pin altijd in het midden kan staan.
  async function mapTiles(g) {
    if (!STANDALONE || !g || !navigator.onLine) return null;
    const z = 17, t = tileXY(g, z), cx = Math.floor(t.x), cy = Math.floor(t.y);
    const jobs = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) jobs.push(loadImg(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${cy + dy}/${cx + dx}`).then((img) => ({ img, dx, dy })));
    const tiles = await Promise.all(jobs);
    if (!tiles.some((x) => x.img)) return null;
    const c = document.createElement('canvas'); c.width = c.height = 768; const ctx = c.getContext('2d');
    ctx.fillStyle = '#2a3340'; ctx.fillRect(0, 0, 768, 768);
    for (const { img, dx, dy } of tiles) if (img) ctx.drawImage(img, (dx + 1) * 256, (dy + 1) * 256, 256, 256);
    try { c.getContext('2d').getImageData(0, 0, 1, 1); } catch (e) { return null; } // geen CORS: niet bruikbaar
    return { canvas: c, px: (t.x - cx + 1) * 256, py: (t.y - cy + 1) * 256 };
  }

  // Onthoud adres en kaart per plek, zodat ze al klaar staan als de foto binnenkomt.
  const memo = new Map();
  function prep(g) {
    if (!g) return Promise.resolve({ addr: null, map: null });
    const k = g.lat.toFixed(4) + ',' + g.lng.toFixed(4);
    if (!memo.has(k)) memo.set(k, Promise.all([reverse(g), mapTiles(g)]).then(([addr, map]) => ({ addr, map })));
    return memo.get(k);
  }

  /* ---------- Tijd ---------- */
  function stampTime(ms) {
    const d = new Date(ms);
    const day = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, weekday: 'long' }).format(d);
    const date = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d).replace(/\//g, '-');
    const time = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    let off = 'GMT +01:00';
    try { const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' }).formatToParts(d).find((x) => x.type === 'timeZoneName'); if (p) off = p.value.replace('GMT', 'GMT ') || off; } catch (e) { /* oude browser */ }
    return `${day.charAt(0).toUpperCase() + day.slice(1)}, ${date} ${time} ${off}`;
  }
  function exifTime(ms) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return `${p.year}:${p.month}:${p.day} ${p.hour}:${p.minute}:${p.second}`;
  }

  /* ---------- EXIF (GPS + opnametijd) ---------- */
  function exifSegment(g, ms) {
    // TIFF big-endian. Velden: [tag, type, count, waarde(n)]; type 1=BYTE 2=ASCII 3=SHORT 4=LONG 5=RATIONAL
    const ascii = (s) => [...s].map((c) => c.charCodeAt(0)).concat(0);
    const dms = (v) => { v = Math.abs(v); const d = Math.floor(v), mF = (v - d) * 60, m = Math.floor(mF), s = Math.round((mF - m) * 60 * 10000); return [[d, 1], [m, 1], [s, 10000]]; };
    const time = ascii(exifTime(ms));
    const ifd0 = [[0x0131, 2, ascii('InmeterApp')], [0x0132, 2, time], [0x8769, 4, [0]]];
    if (g) ifd0.push([0x8825, 4, [0]]);
    const exif = [[0x9003, 2, time], [0x9004, 2, time]];
    const gps = g ? [[0x0000, 1, [2, 3, 0, 0]], [0x0001, 2, ascii(g.lat < 0 ? 'S' : 'N')], [0x0002, 5, dms(g.lat)], [0x0003, 2, ascii(g.lng < 0 ? 'W' : 'E')], [0x0004, 5, dms(g.lng)]] : null;
    const size = (t, v) => (t === 5 ? v.length * 8 : t === 4 ? v.length * 4 : t === 3 ? v.length * 2 : v.length);
    const ifdLen = (list) => 2 + list.length * 12 + 4 + list.reduce((a, [, t, v]) => a + (size(t, v) > 4 ? size(t, v) + (size(t, v) & 1) : 0), 0);
    const o0 = 8, oE = o0 + ifdLen(ifd0), oG = oE + ifdLen(exif), total = oG + (gps ? ifdLen(gps) : 0);
    ifd0.find((e) => e[0] === 0x8769)[2] = [oE];
    if (gps) ifd0.find((e) => e[0] === 0x8825)[2] = [oG];
    const buf = new ArrayBuffer(total), v = new DataView(buf);
    v.setUint16(0, 0x4D4D); v.setUint16(2, 42); v.setUint32(4, o0);
    const put = (t, val, at) => {
      if (t === 5) val.forEach(([n, d], i) => { v.setUint32(at + i * 8, n); v.setUint32(at + i * 8 + 4, d); });
      else if (t === 4) val.forEach((n, i) => v.setUint32(at + i * 4, n));
      else if (t === 3) val.forEach((n, i) => v.setUint16(at + i * 2, n));
      else val.forEach((n, i) => v.setUint8(at + i, n));
    };
    const write = (list, off) => {
      list.sort((a, b) => a[0] - b[0]);
      v.setUint16(off, list.length); let data = off + 2 + list.length * 12 + 4;
      list.forEach(([tag, t, val], i) => {
        const e = off + 2 + i * 12, sz = size(t, val);
        v.setUint16(e, tag); v.setUint16(e + 2, t); v.setUint32(e + 4, t === 5 || t === 4 || t === 3 ? val.length : val.length);
        if (sz <= 4) put(t, val, e + 8); else { v.setUint32(e + 8, data); put(t, val, data); data += sz + (sz & 1); }
      });
      v.setUint32(off + 2 + list.length * 12, 0);
    };
    write(ifd0, o0); write(exif, oE); if (gps) write(gps, oG);
    const tiff = new Uint8Array(buf), seg = new Uint8Array(10 + tiff.length);
    seg.set([0xFF, 0xE1, ((tiff.length + 8) >> 8) & 255, (tiff.length + 8) & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]); seg.set(tiff, 10);
    return seg;
  }
  async function withExif(blob, g, ms) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[0] !== 0xFF || b[1] !== 0xD8) return blob;
    let at = 2; if (b[2] === 0xFF && b[3] === 0xE0) at = 4 + ((b[4] << 8) | b[5]); // na JFIF
    return new Blob([b.slice(0, at), exifSegment(g, ms), b.slice(at)], { type: 'image/jpeg' });
  }

  /* ---------- Tekenen ---------- */
  // Afmetingen en draaiing uit de JPEG-kop lezen (zonder de hele foto te openen).
  async function jpegInfo(file) {
    try {
      const b = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
      if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
      let i = 2, orient = 1, w = 0, h = 0;
      while (i + 9 < b.length) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
        if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) { // Exif
          const t = i + 10, le = b[t] === 0x49, r16 = (o) => le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1], r32 = (o) => le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
          const ifd = t + r32(t + 4), n = r16(ifd);
          for (let k = 0; k < n && ifd + 2 + k * 12 + 10 < b.length; k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) orient = r16(e + 8); }
        }
        if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) { h = (b[i + 5] << 8) | b[i + 6]; w = (b[i + 7] << 8) | b[i + 8]; break; }
        if (m === 0xDA) break;
        i += 2 + len;
      }
      if (!w || !h) return null;
      return orient >= 5 && orient <= 8 ? { w: h, h: w } : { w, h };
    } catch (e) { return null; }
  }
  // Foto openen op de maat die nodig is. Een volle 50 MP-foto kost honderden MB geheugen en laat telefoons crashen.
  async function decode(file, maxPx) {
    const info = maxPx ? await jpegInfo(file) : null;
    if (info) {
      const sc = Math.min(1, maxPx / Math.max(info.w, info.h));
      try { return await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: Math.max(1, Math.round(info.w * sc)), resizeHeight: Math.max(1, Math.round(info.h * sc)), resizeQuality: 'high' }); } catch (e) { /* oudere browser */ }
    }
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* val terug op <img> */ }
    const u = URL.createObjectURL(file);
    try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  }
  // Klein voorbeeld (voor het scherm), zonder de volle foto in het geheugen te houden.
  async function preview(file, maxPx) {
    const img = await decode(file, maxPx || 900);
    const c = document.createElement('canvas'); const sc = Math.min(1, (maxPx || 900) / Math.max(img.width, img.height));
    c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); if (img.close) img.close();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8)); c.width = c.height = 0;
    return blob ? URL.createObjectURL(blob) : null;
  }
  // Eén foto tegelijk verwerken: voorkomt vastlopen als je snel achter elkaar fotografeert.
  let chain = Promise.resolve();
  const one = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
  function fit(ctx, txt, max) {
    if (ctx.measureText(txt).width <= max) return txt;
    let s = txt; while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function pin(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#e53935'; ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.12;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-s * 0.15, -s * 0.45, -s * 0.5, -s * 0.6, -s * 0.5, -s); ctx.arc(0, -s, s * 0.5, Math.PI, 0); ctx.bezierCurveTo(s * 0.5, -s * 0.6, s * 0.15, -s * 0.45, 0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s, s * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /**
   * Maakt de gestempelde foto.
   * info: { geo, at(ms), note, label }   geeft { blob, addr }
   */
  function stamp(file, info) { return one(() => stampNow(file, info)); }
  async function stampNow(file, info) {
    const g = info.geo || null, at = info.at || Date.now();
    const opt = (window.Store && window.Store.settings && window.Store.settings().stamp) || {};
    const showMap = opt.map !== false, showAddr = opt.addr !== false, maxPx = opt.hq ? 3200 : 2200, q = opt.hq ? 0.93 : 0.9;
    // Adres en kaartje: wat binnen 3 s klaar is (meestal al vooraf geladen); de foto wacht er niet langer op.
    const prepped = Promise.race([prep(g), new Promise((r) => setTimeout(() => r({ addr: null, map: null }), 3000))]);
    const [img, { addr: addr0, map: map0 }] = await Promise.all([decode(file, maxPx), prepped]);
    const addr = showAddr ? addr0 : null, map = showMap ? map0 : null;
    const iw = img.width, ih = img.height, sc = Math.min(1, maxPx / Math.max(iw, ih));
    const w = Math.round(iw * sc), h = Math.round(ih * sc);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();

    const u = Math.min(w, h) / 100, font = (px, wt) => `${wt || 400} ${Math.round(px)}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    const pad = 1.6 * u, bh = 22 * u, bx = 2 * u, by = h - bh - 2 * u, bw = w - 4 * u;
    ctx.save(); rrect(ctx, bx, by, bw, bh, 1.6 * u); ctx.fillStyle = 'rgba(0,0,0,0.58)'; ctx.fill(); ctx.restore();

    // kaartje links
    const ms = showMap ? bh - 2 * pad : 0, mx = bx + pad, my = by + pad;
    if (showMap) { ctx.save(); rrect(ctx, mx, my, ms, ms, 1.1 * u); ctx.clip();
    if (map) { const half = 140; ctx.drawImage(map.canvas, map.px - half, map.py - half, half * 2, half * 2, mx, my, ms, ms); }
    else {
      const gr = ctx.createLinearGradient(mx, my, mx + ms, my + ms); gr.addColorStop(0, '#2f4a3a'); gr.addColorStop(1, '#1f3346'); ctx.fillStyle = gr; ctx.fillRect(mx, my, ms, ms);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = Math.max(1, u * 0.18);
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(mx + ms * i / 4, my); ctx.lineTo(mx + ms * i / 4, my + ms); ctx.moveTo(mx, my + ms * i / 4); ctx.lineTo(mx + ms, my + ms * i / 4); ctx.stroke(); }
    }
    ctx.restore();
    if (g) pin(ctx, mx + ms / 2, my + ms / 2 + 1.8 * u, 3.6 * u); }
    if (map) { ctx.font = font(1.3 * u, 600); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.textAlign = 'right'; ctx.fillText('Esri', mx + ms - 0.6 * u, my + ms - 0.6 * u); ctx.textAlign = 'left'; }

    // tekst rechts
    const tx = mx + (showMap ? ms + 2 * u : 0.4 * u), tw = bx + bw - pad - tx;
    const lines = [];
    const head = (addr && addr.head) || (opt.name === false ? '' : info.label) || (g ? 'Locatie vastgelegd' : 'Locatie niet beschikbaar');
    lines.push([head, 3.4 * u, 700, '#fff']);
    lines.push([(addr && addr.addr) || (g ? '' : 'Zet locatie aan op je telefoon voor GPS op de foto'), 2.3 * u, 400, 'rgba(255,255,255,0.92)']);
    lines.push([g ? `Lat ${g.lat.toFixed(6)}°  Long ${g.lng.toFixed(6)}°${g.acc ? `  ±${g.acc} m` : ''}` : 'Lat –  Long –', 2.3 * u, 400, 'rgba(255,255,255,0.92)']);
    lines.push([stampTime(at), 2.3 * u, 400, 'rgba(255,255,255,0.92)']);
    lines.push([`Notitie: ${info.note || 'Vastgelegd met InmeterApp'}`, 2.0 * u, 400, 'rgba(255,255,255,0.8)']);
    const used = lines.filter((l) => l[0]);
    const totalH = used.reduce((a, l) => a + l[1] * 1.32, 0);
    let y = by + (bh - totalH) / 2;
    ctx.textBaseline = 'top';
    for (const [t, px, wt, col] of used) { ctx.font = font(px, wt); ctx.fillStyle = col; ctx.fillText(fit(ctx, t, tw), tx, y + px * 0.12); y += px * 1.32; }

    const raw = await new Promise((res) => c.toBlob(res, 'image/jpeg', q)); c.width = c.height = 0; // geheugen direct vrijgeven
    if (!raw) throw new Error('Foto kon niet worden gemaakt');
    return { blob: await withExif(raw, g, at), addr };
  }

  window.GPSCAM = { stamp, preview, decode, jpegInfo, prep, reverse, stampTime, exifSegment, withExif };
})();
