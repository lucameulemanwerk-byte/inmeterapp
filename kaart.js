/* DP-kaart: per project alle DP-gebieden. Rood = open, groen = geüpload.
   Optioneel: een kaartafbeelding (bijv. screenshot uit TPG) met per DP een pin die mee kleurt. */
(function () {
'use strict';
const A = window.APP, L = window.L, S = window.Store;
const { $, $$, esc, ic, toast, modal, closeModal, confirmBox, saveFile, projects, pagehead, kpi, renderSync } = A;
const clone = (o) => JSON.parse(JSON.stringify(o || {}));
const COL = { rood: 'Open', groen: 'Geüpload' };
const lenTxt = (v) => (typeof v === 'number' ? L.fmtNum(v, v % 1 ? 2 : 0) + ' m' : '<span class="missing">lengte onbekend</span>');
const shortPt = (code) => { const p = L.parseCode(code); return p.valid ? p.point : code; };
const fmtSize = (b) => (typeof b === 'number' ? (b > 1048576 ? L.fmtNum(b / 1048576, 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB') : '');
const codesOf = (pid) => S.list('tpcodes').filter((c) => (pid === '__all' ? true : pid === '__none' ? !c.projectId || !S.get('projects', c.projectId) : c.projectId === pid)).sort((a, b) => a.code.localeCompare(b.code));

/* ---------- Scan uploaden: maakt de DP groen ---------- */
async function addScans(code, files, kind) {
  const c0 = S.get('tpcodes', code); if (!c0 || !files.length) return 0;
  const c = clone(c0); c.scans = c.scans || [];
  let n = 0;
  for (const f of files) {
    const localId = await S.putBlob(f, f.name); if (!localId) continue;
    c.scans.push({ id: S.newId('s'), kind: kind || 'scan', localId, assetId: null, name: f.name || 'scan', type: f.type || '', size: f.size, at: Date.now(), date: L.todayISO() });
    n++;
  }
  if (!n) { toast('Scan kon niet worden opgeslagen', true); return 0; }
  if (!c.scanDate) c.scanDate = L.todayISO();
  const imgs = files.filter((f) => /^image\//.test(f.type || '') || /\.jpe?g$/i.test(f.name || ''));
  const g = imgs.length ? await A.photosGeo(imgs) : null;
  const geoSet = !!(g && !(c.geo && c.geo.src === 'hand')); if (geoSet) c.geo = g;
  await S.save('tpcodes', code, c);
  toast(`${L.pl(n, 'bestand', 'bestanden')} bij ${code} opgeslagen${geoSet ? ` · locatie ${g.src === 'foto' ? 'uit foto' : 'van GPS'} gezet` : g ? ' · handmatige locatie blijft staan' : imgs.length ? ' · geen locatie in foto' : ''}${navigator.onLine ? '' : ' (offline, upload volgt)'}`);
  return n;
}
A.addScans = addScans;

async function openScan(it) {
  try {
    const blob = await S.getBlob(it);
    if (/^image\//.test(it.type || blob.type)) {
      const u = URL.createObjectURL(blob);
      await modal(`<h2>${esc(it.name)}</h2><img src="${u}" alt="${esc(it.name)}" style="width:100%;border-radius:6px;border:1px solid var(--line)"><div class="acts"><button class="btn" id="sc-dl">Downloaden</button><button class="btn pri" data-close>Sluiten</button></div>`, { wide: true, noFocus: true });
      URL.revokeObjectURL(u);
    } else await saveFile(it.name, blob);
  } catch (e) { toast('Scan niet bereikbaar: ' + e.message, true); }
}

/* ---------- DP-kaart (detail per DP) ---------- */
async function dpSheet(code, view) {
  const c = clone(S.get('tpcodes', code)); if (!c.code) return;
  const per = A.dpStatus().get(code);
  const p = c.projectId && S.get('projects', c.projectId);
  const st = L.dpState(c);
  const scans = (c.scans || []).filter((x) => !x.deleted);
  const r = modal(`<h2 style="display:flex;gap:8px;align-items:center"><span class="dot ${st.key}"></span>${esc(code)}</h2>
    <div class="small mut" style="margin:-4px 0 4px">${esc([p && p.name, c.area, st.label].filter(Boolean).join(' · '))}</div>
    <div class="fg"><div><span class="lbl">Status</span><label class="chk"><input type="checkbox" id="ds-up"${c.uploaded || c.scanned ? ' checked' : ''}> Geüpload${c.uploaded || c.scanned ? ` <span class="tiny mut">${esc(L.fmtDateShort(c.uploaded || c.scanned))}</span>` : ''}</label></div>
      <div><label for="ds-notes">Notitie</label><textarea id="ds-notes" rows="2">${esc(c.notes || '')}</textarea></div></div>
    <div><div class="lbl">Scans en foto's · ${scans.length}</div>
      ${scans.length ? `<div class="scl">${scans.map((s) => `<div class="li"><span class="grow"><b class="small">${s.kind === 'foto' ? 'Foto · ' : ''}${esc(s.name)}</b><div class="tiny mut">${esc(L.fmtDateShort(s.date))} · ${fmtSize(s.size)}${s.assetId ? '' : ' · nog niet gesynchroniseerd'}</div></span><button class="btn sm" data-open="${esc(s.id)}">Openen</button><button class="btn sm ic" data-del="${esc(s.id)}" aria-label="Scan verwijderen">${ic('trash')}</button></div>`).join('')}</div>` : '<div class="tiny mut">Een scan (Bestand) maakt de DP groen. Een foto legt alleen de locatie en het beeld vast.</div>'}
      <div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><label class="btn upl">${ic('up')} Bestand<input type="file" multiple id="ds-file"></label><label class="btn upl">${ic('cam')} Foto + locatie<input type="file" accept="image/*" capture="environment" id="ds-cam"></label>${p && p.map ? `<button class="btn" id="ds-pin">${ic('pin')} ${c.pin ? 'Pin verplaatsen' : 'Op kaart plaatsen'}</button>` : ''}</div></div>
    <div><div class="lbl">Locatie</div>
      ${c.geo ? `<div class="row geo">${ic('pin')}<span class="small"><b>${esc(L.fmtGeo(c.geo))}</b> <span class="mut">· ${esc(A.GEO_SRC[c.geo.src] || '')}${c.geo.at ? ' · ' + esc(L.fmtTimestamp(c.geo.at)) : ''}</span></span><span class="grow"></span>${A.geoLink(c.geo, 'Open in Google Maps')}</div>${A.STANDALONE ? `<iframe class="gmap" src="${esc(L.mapsEmbed(c.geo))}" loading="lazy" title="Google Maps ${esc(code)}" referrerpolicy="no-referrer-when-downgrade"></iframe>` : ''}`
        : '<div class="tiny mut">Nog geen locatie. Maak hieronder een foto: de locatie wordt uit de foto gehaald. Of plak een Google Maps-link.</div>'}
      <div class="row" style="margin-top:6px;gap:6px"><input id="ds-geo" placeholder="Plak Google Maps-link of 53.21, 6.56" style="flex:1;min-width:180px"><button class="btn sm" id="ds-geo-ok">Zetten</button>${A.STANDALONE && navigator.geolocation ? `<button class="btn sm" id="ds-here">${ic('pin')} Mijn locatie</button>` : ''}${c.geo ? '<button class="btn sm" id="ds-geo-del">Wissen</button>' : ''}</div></div>
    ${per ? `<div class="tiny mut">Op ${L.pl(per.days, 'werkdag', 'werkdagen')} geregistreerd, laatst ${esc(L.fmtDateShort(per.last))}.</div>` : ''}
    ${per ? '' : '<div class="acts" style="justify-content:flex-start"><button class="btn sm danger" id="ds-del">DP verwijderen</button></div>'}
    <div class="acts"><button class="btn" data-close>Sluiten</button><button class="btn pri" id="ds-ok">Opslaan</button></div>`, { noFocus: true });
  const persist = async () => {
    const cur = clone(S.get('tpcodes', code)); const today = L.todayISO();
    cur.uploaded = $('#ds-up').checked ? (cur.uploaded || cur.scanned || today) : null;
    cur.scanned = cur.uploaded;
    cur.notes = $('#ds-notes').value.trim();
    await S.save('tpcodes', code, cur);
    return true;
  };
  const dl = $('#ds-del');
  if (dl) dl.addEventListener('click', async () => { closeModal(null); if (await confirmBox('DP verwijderen?', `${code} wordt uit de lijst gehaald. De DP staat op geen enkele werkdag.`, 'Verwijderen', true)) { await S.remove('tpcodes', code); toast('DP verwijderd'); } });
  $('#ds-ok').addEventListener('click', async () => { if (await persist()) { closeModal(true); toast('DP opgeslagen'); } });
  for (const id of ['#ds-file', '#ds-cam']) $(id).addEventListener('change', async (e) => { const files = [...e.target.files]; if (!(await persist())) return; closeModal(null); await addScans(code, files, id === '#ds-cam' ? 'foto' : 'scan'); dpSheet(code, view); });
  $$('[data-open]', $('#modal')).forEach((b) => b.addEventListener('click', () => { const it = scans.find((s) => s.id === b.dataset.open); closeModal(null); openScan(it).then(() => dpSheet(code, view)); }));
  $$('[data-del]', $('#modal')).forEach((b) => b.addEventListener('click', async () => {
    const it = scans.find((s) => s.id === b.dataset.del); closeModal(null);
    if (await confirmBox('Scan verwijderen?', `${it.name} wordt uit ${code} gehaald. Zonder andere scan wordt de DP weer rood, tenzij hij als geüpload is gemarkeerd.`, 'Verwijderen', true)) {
      const cur = clone(S.get('tpcodes', code)); const s = (cur.scans || []).find((x) => x.id === it.id); if (s) { s.deleted = Date.now(); }
      await S.save('tpcodes', code, cur); toast('Scan verwijderd');
    }
    dpSheet(code, view);
  }));
  const reopen = () => { closeModal(null); dpSheet(code, view); };
  const putGeo = async (g) => { if (!(await persist())) return; await A.setDpGeo(code, g, true); toast(`Locatie van ${code} opgeslagen`); reopen(); };
  $('#ds-geo-ok').addEventListener('click', () => { const g = L.parseLatLng($('#ds-geo').value); if (!g) { toast('Geen coördinaten gevonden. Plak een Google Maps-link of bijv. 53.21, 6.56', true); return; } putGeo({ ...g, src: 'hand', at: Date.now() }); });
  const here = $('#ds-here'); if (here) here.addEventListener('click', async () => { here.disabled = true; here.textContent = 'Zoeken…'; const g = await A.deviceGeo(); if (!g) { here.disabled = false; here.textContent = 'Mijn locatie'; toast('Locatie niet beschikbaar. Zet locatie aan voor de app.', true); return; } putGeo({ ...g, src: 'hand' }); });
  const gd = $('#ds-geo-del'); if (gd) gd.addEventListener('click', async () => { if (!(await persist())) return; const cur = clone(S.get('tpcodes', code)); delete cur.geo; await S.save('tpcodes', code, cur); toast('Locatie gewist'); reopen(); });
  const pin = $('#ds-pin');
  if (pin) pin.addEventListener('click', async () => { if (await persist()) { closeModal(null); if (view && view.startPin) view.startPin(code); else { const K = A.VIEWS.kaart; K.pid = c.projectId; location.hash = 'kaart'; setTimeout(() => K.startPin(code), 300); } } });
  return r;
}
A.dpSheet = dpSheet;

/* ---------- View ---------- */
A.VIEWS.kaart = {
  pid: null, filter: 'alle', q: '', pinCode: null,
  pickProject() {
    const ps = projects(); const saved = localStorage.getItem('gw-kaart-p');
    if (this.pid && (this.pid === '__none' || this.pid === '__all' || S.get('projects', this.pid))) return;
    this.pid = (saved && (saved === '__all' || S.get('projects', saved))) ? saved : (ps.find((p) => codesOf(p.id).length) || ps[0] || {}).id || (S.list('tpcodes').length ? '__none' : null);
  },
  mount(el) {
    this.el = el; this.pinCode = null; this.pickProject();
    el.innerHTML = pagehead('DP-kaart', 'Rood is open, groen is geüpload.', `<button class="btn sm pri" id="k-bulk">${ic('plus')} DP's toevoegen</button><a class="btn sm" href="#projecten">Projecten</a>`) + '<div id="k-body"></div>';
    renderSync();
    $('#k-bulk').addEventListener('click', () => A.addDps(this.pid && this.pid !== '__none' && this.pid !== '__all' ? this.pid : ''));
    this.refresh();
  },
  chooseProject() {
    const ps = projects(); const loose = codesOf('__none').length;
    const items = [['__all', 'Alle projecten', S.list('tpcodes')], ...ps.map((p) => [p.id, p.name, codesOf(p.id), p.prefixes]), ...(loose ? [['__none', 'Zonder project', codesOf('__none')]] : [])];
    const row = ([id, name, list, pre]) => { const g = list.filter((c) => L.dpState(c).key === 'groen').length; const pct = list.length ? Math.round(g / list.length * 100) : 0; return `<button class="pitem${id === this.pid ? ' on' : ''}" data-pid="${esc(id)}" data-q="${esc((name + ' ' + (pre || '')).toLowerCase())}"><span class="grow"><b>${esc(name)}</b><span class="pbar"><span class="groen" style="width:${pct}%"></span></span></span><span class="num small">${g}/${list.length}</span>${id === this.pid ? ic('check') : ''}</button>`; };
    modal(`<h2>Kies project</h2>${items.length > 6 ? '<input id="pp-q" type="search" placeholder="Zoek project" style="margin-bottom:8px">' : ''}<div class="plist">${items.map(row).join('')}</div><div class="acts"><button class="btn" data-close>Sluiten</button></div>`, { noFocus: true });
    const m = $('#modal');
    $$('[data-pid]', m).forEach((b) => b.addEventListener('click', () => { this.pid = b.dataset.pid; localStorage.setItem('gw-kaart-p', this.pid); this.pinCode = null; closeModal(true); this.refresh(); window.scrollTo(0, 0); }));
    const q = $('#pp-q', m); if (q) q.addEventListener('input', () => { const v = q.value.trim().toLowerCase(); $$('[data-pid]', m).forEach((b) => { b.hidden = !!v && !b.dataset.q.includes(v); }); });
    const on = $('.pitem.on', m); if (on) on.scrollIntoView({ block: 'nearest' });
  },
  geoPanel(all) {
    const pts = all.filter((c) => c.geo);
    const head = (extra) => `<div class="panel"><div class="ph"><h2>Locaties · Google Maps</h2><span class="badge">${pts.length}/${all.length}</span>${extra || ''}</div>`;
    if (!pts.length) return head() + `<div class="pb"><div class="empty" style="text-align:left">Nog geen DP met locatie. Open een DP en maak een foto: de app haalt de plek uit de foto en zet de DP hier op de kaart. Je kunt ook een Google Maps-link plakken.</div></div></div>`;
    const lat0 = pts.reduce((a, c) => a + c.geo.lat, 0) / pts.length, lng0 = pts.reduce((a, c) => a + c.geo.lng, 0) / pts.length;
    const k = Math.cos(lat0 * Math.PI / 180);
    const xs = pts.map((c) => c.geo.lng * k), ys = pts.map((c) => -c.geo.lat);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 0.002), spanY = Math.max(maxY - minY, 0.002);
    const Wd = 1000, Ht = Math.round(Math.min(560, Math.max(300, Wd * spanY / spanX))), pad = 46;
    const sc = Math.min((Wd - 2 * pad) / spanX, (Ht - 2 * pad) / spanY);
    const ox = Wd / 2 - (minX + maxX) / 2 * sc, oy = Ht / 2 - (minY + maxY) / 2 * sc;
    const meters = Math.round(Math.max(maxX - minX, maxY - minY) * 111320);
    const zoom = meters < 400 ? 17 : meters < 1500 ? 16 : meters < 4000 ? 15 : meters < 9000 ? 14 : 12;
    const center = { lat: Math.round(lat0 * 1e6) / 1e6, lng: Math.round(lng0 * 1e6) / 1e6 };
    const svg = `<svg class="geoplot" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="Ligging van ${pts.length} DP's">${pts.map((c, i) => { const x = Math.round(xs[i] * sc + ox), y = Math.round(ys[i] * sc + oy); const st = L.dpState(c).key; return `<g class="gpt ${st}" data-gdp="${esc(c.code)}" tabindex="0" role="button" aria-label="${esc(c.code)}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y - 20}" text-anchor="middle">${esc(shortPt(c.code))}</text></g>`; }).join('')}</svg>`;
    return head(`<a class="btn sm" href="https://www.google.com/maps/@${center.lat},${center.lng},${zoom}z" target="_blank" rel="noopener">${ic('open')} Gebied in Google Maps</a>`) +
      `<div class="pb">${A.STANDALONE ? `<iframe class="gmap big" src="${esc(L.mapsEmbed(center, zoom))}" loading="lazy" title="Google Maps gebied"></iframe>` : ''}${svg}
      <div class="tiny mut" style="margin-top:4px">Ligging t.o.v. elkaar, ${meters < 1000 ? meters + ' m' : L.fmtNum(meters / 1000, 1) + ' km'} breed. Tik op een DP voor details en de link naar Google Maps.${pts.length < all.length ? ` ${L.pl(all.length - pts.length, 'DP', "DP's")} nog zonder locatie.` : ''}</div></div></div>`;
  },
  startPin(code) { this.pinCode = code; this.refresh(); const m = $('#k-map'); if (m) m.scrollIntoView({ block: 'center' }); },
  refresh() {
    const el = this.el; if (!el || !el.isConnected || !$('#k-body')) return;
    this.pickProject();
    const ps = projects(); const loose = codesOf('__none').length;

    const selName = this.pid === '__all' ? 'Alle projecten' : this.pid === '__none' ? 'Zonder project' : ((S.get('projects', this.pid) || {}).name || 'Kies project');
    const selList = codesOf(this.pid);
    const pickHtml = `<button class="ppick" id="k-proj" aria-haspopup="dialog"><span class="lbl">Project</span><b>${esc(selName)}</b><span class="mut">${L.pl(selList.length, 'DP', "DP's")} · ${selList.filter((c) => L.dpState(c).key === 'groen').length} geüpload</span><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
    const body = $('#k-body');
    if (!this.pid) { body.innerHTML = `<div class="panel"><div class="empty">Nog geen projecten of DP's. Maak eerst een project aan (bijv. Eemsdelta met voorvoegsel GN) en plak daarna de DP-codes, of registreer ze direct op een werkdag.<div style="margin-top:10px"><button class="btn pri" id="k-np">${ic('plus')} Project</button></div></div></div>`; $('#k-np').addEventListener('click', () => A.editProject(null)); return; }
    const p = this.pid !== '__none' && this.pid !== '__all' ? S.get('projects', this.pid) : null;
    const all = codesOf(this.pid); const pr = L.dpProgress(all);
    const q = this.q.trim().toUpperCase();
    const list = all.filter((c) => (this.filter === 'alle' || L.dpState(c).key === this.filter) && (!q || [c.code, c.area, c.street].join(' ').toUpperCase().includes(q)));
    const pct = (n) => (pr.total ? Math.round(n / pr.total * 100) : 0);
    const lenPct = pr.len ? Math.round(pr.lenGroen / pr.len * 100) : null;
    const per = A.dpStatus();
    const kpiHtml = `<div class="kpis">${kpi("DP's", String(pr.total), '', p ? esc(p.prefixes || '') : '', true)}${kpi('Geüpload', String(pr.groen), '', pr.total ? pct(pr.groen) + '%' : '&nbsp;')}${kpi('Open', String(pr.rood), '', '&nbsp;')}</div>
      <div class="pbar" role="img" aria-label="${pr.groen} gereed, ${pr.rood} open"><span class="groen" style="width:${pct(pr.groen)}%"></span><span class="rood" style="width:${pct(pr.rood)}%"></span></div>
`;
    const mapP = `<div class="panel"><div class="ph"><h2>Kaart${p ? ' · ' + esc(p.name) : ''}</h2>${p ? `<label class="btn sm upl">${ic('img')} ${p.map ? 'Kaart vervangen' : 'Kaart uploaden'}<input type="file" accept="image/*" id="k-mapf"></label>` : ''}</div>
          <div class="pb${p && p.map ? ' flush' : ''}" id="k-mapbox">${p ? (p.map ? '<div class="map" id="k-map"><div class="empty">Kaart laden…</div></div>' : '<div class="empty" style="text-align:left">Optioneel: upload een screenshot van de projectkaart. Zet daarna per DP een pin; die kleurt mee: rood open, groen geüpload.</div>') : '<div class="empty">Kies een project om een kaart te gebruiken.</div>'}</div>
          ${this.pinCode ? `<div class="pf pinbar"><b>Tik op de kaart waar ${esc(this.pinCode)} ligt.</b><span class="grow"></span><button class="btn sm" id="k-pinx">Annuleren</button></div>` : ''}</div>`;
    const tilesP = `<div class="panel"><div class="pb" style="padding-bottom:0">${pickHtml}</div><div class="ph" style="border-top:0;padding-top:0"><div class="seg" id="k-flt">${['alle', 'rood', 'groen'].map((f) => `<button data-f="${f}" class="${this.filter === f ? 'on' : ''}">${f === 'alle' ? 'Alle' : COL[f].split(' ')[0]}</button>`).join('')}</div></div>
          <div class="pb" style="padding-bottom:6px"><input id="k-q" type="search" placeholder="Zoek DP-code" value="${esc(this.q)}" autocapitalize="characters"></div>
          <div class="pb" style="padding-top:4px">${list.length ? `<div class="tiny mut" style="margin-bottom:6px">${L.pl(list.length, 'DP', "DP's")}${list.length > 12 ? ' · scroll voor meer' : ''}</div><div class="dpscroll"><div class="dpgrid">${list.map((c) => { const s = L.dpState(c); const m = per.get(c.code); return `<div class="dpc ${s.key}"><button class="dpb" data-dp="${esc(c.code)}"><span class="pt">${esc(shortPt(c.code))}</span><span class="cd">${esc(c.code)}${this.pid === '__all' && c.projectId && S.get('projects', c.projectId) ? ' · ' + esc(S.get('projects', c.projectId).name) : ''}</span>${c.geo ? `<span class="gp" title="Locatie bekend">${ic('pin')}</span>` : ''}<span class="st">${esc(s.label)}${c.uploaded ? ' ' + esc(L.fmtDateShort(c.uploaded).slice(0, 5)) : c.scanned ? ' ' + esc(L.fmtDateShort(c.scanned).slice(0, 5)) : ''}</span></button>${s.key === 'groen' ? '' : `<button class="sc" data-up="${esc(c.code)}" title="Markeer als geüpload" aria-label="${esc(c.code)} markeren als geüpload">${ic('check')}</button>`}</div>`; }).join('')}</div></div>` : `<div class="empty">${all.length ? 'Geen DP\'s met dit filter.' : 'Nog geen DP\'s in dit project. Registreer ze op een werkdag of gebruik "DP\'s toevoegen".'}</div>`}</div></div>`;
    const geoP = this.geoPanel(all);
    const mapOut = this.pid === '__all' ? '' : mapP;
    body.innerHTML = p && p.map ? `<div class="cols c21 kcols">${mapP}${tilesP}</div><div style="margin-top:12px">${kpiHtml}${geoP}</div>` : `<div class="stack">${tilesP}<div>${kpiHtml}</div>${geoP}${mapOut}</div>`;
    $('#k-proj', body).addEventListener('click', () => this.chooseProject());
    $$('[data-gdp]', body).forEach((g) => { g.addEventListener('click', () => dpSheet(g.dataset.gdp, this)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dpSheet(g.dataset.gdp, this); } }); });
    $$('#k-flt button').forEach((b) => b.addEventListener('click', () => { this.filter = b.dataset.f; this.refresh(); }));
    $('#k-q').addEventListener('input', (e) => { this.q = e.target.value; clearTimeout(this.qt); this.qt = setTimeout(() => { const pos = e.target.selectionStart; this.refresh(); const i = $('#k-q'); i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) { /* */ } }, 250); });
    $$('[data-dp]', body).forEach((b) => b.addEventListener('click', () => (this.pinCode ? null : dpSheet(b.dataset.dp, this))));
    $$('[data-up]', body).forEach((b) => b.addEventListener('click', async () => { const cur = clone(S.get('tpcodes', b.dataset.up)); const d = L.todayISO(); cur.uploaded = cur.uploaded || d; cur.scanned = cur.scanned || d; await S.save('tpcodes', cur.code, cur); toast(`${cur.code} geüpload`); }));
    const px = $('#k-pinx'); if (px) px.addEventListener('click', () => { this.pinCode = null; this.refresh(); });
    const mf = $('#k-mapf');
    if (mf) mf.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (p.map && !(await confirmBox('Kaart vervangen?', 'De nieuwe afbeelding vervangt de huidige kaart. De pins blijven op dezelfde plek staan; de oude afbeelding blijft bewaard.', 'Vervangen'))) return;
      const localId = await S.putBlob(f, f.name);
      const np = clone(S.get('projects', p.id)); if (np.map) (np.mapOld = np.mapOld || []).push(np.map);
      np.map = { localId, assetId: null, name: f.name, type: f.type, size: f.size, at: Date.now() };
      await S.save('projects', p.id, np); toast('Kaart opgeslagen');
    });
    if (p && p.map) this.drawMap(p, all);
  },
  async drawMap(p, all) {
    const box = $('#k-map'); if (!box) return;
    const url = await S.blobUrl(p.map);
    if (!url) { box.innerHTML = '<div class="empty">Kaart nog niet beschikbaar op dit apparaat (wacht op synchronisatie).</div>'; return; }
    if (!$('#k-map')) return;
    box.innerHTML = `<img src="${esc(url)}" alt="Projectkaart ${esc(p.name)}" draggable="false">${all.filter((c) => c.pin).map((c) => `<button class="pin ${L.dpState(c).key}${c.code === this.pinCode ? ' act' : ''}" style="left:${c.pin.x}%;top:${c.pin.y}%" data-pin="${esc(c.code)}" aria-label="${esc(c.code)}"><span>${esc(shortPt(c.code))}</span></button>`).join('')}`;
    box.classList.toggle('picking', !!this.pinCode);
    $$('[data-pin]', box).forEach((b) => b.addEventListener('click', (e) => { if (this.pinCode) return; e.stopPropagation(); dpSheet(b.dataset.pin, this); }));
    box.addEventListener('click', async (e) => {
      if (!this.pinCode) return;
      const img = $('img', box); const r = img.getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      if (x < 0 || x > 100 || y < 0 || y > 100) return;
      const code = this.pinCode; this.pinCode = null;
      await S.save('tpcodes', code, { ...clone(S.get('tpcodes', code)), pin: { x, y } });
      toast(`${code} geplaatst`);
    });
  },
};
})();
