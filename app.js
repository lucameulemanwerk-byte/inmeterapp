/* Inmeet Werkregistratie – kern en dashboard */
{
'use strict';
const S = window.Store;
const $ = (q, el) => (el || document).querySelector(q);
const $$ = (q, el) => [...(el || document).querySelectorAll(q)];
const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MISS = '<span class="missing">ontbreekt</span>';
const dur = (m, partial) => (m === null || m === undefined ? MISS : `<span class="num">${L.fmtDur(m)}</span>${partial ? '<span class="missing">*</span>' : ''}`);
const kmS = (v) => L.fmtNum(v, v % 1 ? 1 : 0);
const kmTxt = (v) => (v === null || v === undefined ? MISS : kmS(v) + ' km');
const ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  archive: '<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  up: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
  pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  week: '<path d="M4 5h16v15H4zM4 9h16M9 3v4M15 3v4M8 13h8M8 16h5"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  img: '<path d="M4 5h16v14H4z"/><path d="m4 16 5-5 4 4 3-3 4 4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ai: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  copy: '<path d="M8 8h12v12H8z"/><path d="M4 16V4h12"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  xls: '<path d="M5 3h14v18H5z"/><path d="m9 8 6 8M15 8l-6 8"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  open: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  cal: '<path d="M4 5h16v15H4zM4 9h16M9 3v4M15 3v4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-7 8-7s7 2.5 8 7"/>',
  folder: '<path d="M3 6h7l2 2h9v11H3z"/><path d="M12 11v5M9.5 13.5h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
const ic = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ''}</svg>`;

/* ---------- Capabilities ---------- */
const CAP = { downloads: null, sample: null };
claude.use('downloads').then((d) => { CAP.downloads = d; }).catch(() => {});
claude.use('sample').then((s) => { CAP.sample = s; const b = document.getElementById('ai-go'); if (b && s) { b.disabled = false; const st = document.getElementById('ai-st'); if (st) st.textContent = ''; } }).catch(() => {});

const libs = {};
function loadScript(src) {
  if (!libs[src]) libs[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete libs[src]; rej(new Error('Kon onderdeel niet laden (geen internet?)')); }; document.head.appendChild(s); });
  return libs[src];
}
async function pdfLibs() { await loadScript('lib/jspdf.umd.min.js'); await loadScript('lib/jspdf.plugin.autotable.min.js'); return { jsPDF: window.jspdf.jsPDF, autoTable: window.autoTable }; }

/* ---------- Toast, modal ---------- */
let toastT;
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, err ? 6000 : 2800); }
let modalClose = null;
function modal(html, opts) {
  const m = $('#modal');
  m.innerHTML = `<div class="box${opts && opts.wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  m.classList.add('on');
  const first = $('input:not([type=checkbox]),select,textarea', m); if (first && !(opts && opts.noFocus)) setTimeout(() => first.focus(), 30);
  return new Promise((res) => { modalClose = (v) => { m.classList.remove('on'); m.innerHTML = ''; modalClose = null; res(v); }; });
}
function closeModal(v) { if (modalClose) modalClose(v); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalClose) closeModal(null); });
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(null); const b = e.target.closest('[data-close]'); if (b) closeModal(b.dataset.close === 'ok' ? true : (b.dataset.close || null)); });
function confirmBox(title, text, okLabel, danger) {
  return modal(`<h2>${esc(title)}</h2><p class="small">${esc(text)}</p><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn ${danger ? 'danger' : 'pri'}" data-close="ok">${esc(okLabel || 'Bevestigen')}</button></div>`);
}
async function saveFile(filename, data) {
  if (!CAP.downloads) { toast('Downloaden is in deze weergave niet beschikbaar.', true); return false; }
  try { await CAP.downloads.save({ filename, data }); toast('Bestand klaar: ' + filename); return true; }
  catch (e) { if (e && e.code === 'declined') toast('Download geannuleerd'); else toast('Downloaden mislukt: ' + (e && (e.message || e.code)), true); return false; }
}

/* ---------- Data ---------- */
const workdays = () => S.list('workdays').filter((w) => !w.deleted).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
const projects = () => S.list('projects').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
const projOf = (w) => (w && w.projectId ? S.get('projects', w.projectId) : null);
function rowProject(r, w) {
  if (r && r.projectId) { const p = S.get('projects', r.projectId); if (p) return p; }
  const c = r && L.normCode(r.code);
  if (c) { const t = S.get('tpcodes', c); if (t && t.projectId) { const p = S.get('projects', t.projectId); if (p) return p; } const p2 = projectForCode(c); if (p2) return p2; }
  return w ? projOf(w) : null;
}
const rowProjName = (w) => (r) => { const p = rowProject(r, w); return p ? p.name : (w.projectName || ''); };
const dayProjects = (w) => { const out = []; for (const r of w.tpRows || []) { if (!L.normCode(r.code)) continue; const p = rowProject(r, w); const n = p ? p.name : ''; if (n && !out.includes(n)) out.push(n); } for (const id of w.projectIds || []) { const p = S.get('projects', id); if (p && !out.includes(p.name)) out.push(p.name); } if (!out.length) { const p = projOf(w); if (p) out.push(p.name); else if (w.projectName) out.push(w.projectName); } return out; };
const projName = (w) => dayProjects(w).join(', ');
// Aannemers/opdrachtgevers van alle projecten van een werkdag (uit Projecten, veld Aannemer / opdrachtgever).
const dayClients = (w) => { const out = []; const add = (p) => { const c = p && (p.client || '').trim(); if (c && !out.includes(c)) out.push(c); }; for (const r of w.tpRows || []) if (L.normCode(r.code)) add(rowProject(r, w)); for (const id of w.projectIds || []) add(S.get('projects', id)); add(projOf(w)); return out; };
// DP-status bijwerken in de DP-lijst (kaart): geüpload met datum
async function markDp(code, projectId, status, date) {
  const c = L.normCode(code); if (!c || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(c)) return;
  await ensureTpCode(c, projectId);
  const cur = S.get('tpcodes', c); if (!cur) return;
  const upd = { ...cur };
  if (!upd.projectId && projectId) upd.projectId = projectId;
  if (!upd.scanned || date < upd.scanned) upd.scanned = date;
  if (!upd.uploaded) upd.uploaded = date;
  upd.uploadedBy = upd.uploadedBy || 'dag';
  if (JSON.stringify(upd) !== JSON.stringify(cur)) await S.save('tpcodes', c, upd);
}
const lastVersion = (arr) => (arr || []).slice().sort((a, b) => b.v - a.v)[0] || null;
const codesHtml = (codes, max) => { const c = codes.slice(0, max || 99); return `<span class="codes">${c.map((x) => `<span>${esc(x)}</span>`).join('')}${codes.length > c.length ? `<span>+${codes.length - c.length}</span>` : ''}</span>`; };
function projectForCode(code) {
  const c = L.parseCode(code);
  if (!c.valid) return null;
  return projects().find((p) => (p.prefixes || '').toUpperCase().split(/[\s,;]+/).filter(Boolean).includes(c.prefix)) || null;
}
async function ensureTpCode(code, projectId, extra) {
  const c = L.normCode(code);
  if (!c || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(c)) return;
  const cur = S.get('tpcodes', c);
  if (cur) {
    const upd = { ...cur }; let ch = false;
    if (!cur.projectId && projectId) { upd.projectId = projectId; ch = true; }
    if (extra) for (const k of ['area', 'street', 'workType']) if (extra[k] && !cur[k]) { upd[k] = extra[k]; ch = true; }
    if (ch) await S.save('tpcodes', c, upd);
    return;
  }
  await S.save('tpcodes', c, { code: c, projectId: projectId || (projectForCode(c) || {}).id || null, area: extra && extra.area || '', street: extra && extra.street || '', workType: extra && extra.workType || '', notes: '' });
}
// Laatste status per DP-code over alle werkdagen
function dpStatus() {
  const per = new Map();
  for (const w of workdays()) for (const r of w.tpRows || []) {
    const c = L.normCode(r.code); if (!c) continue;
    if (!per.has(c)) per.set(c, { code: c, n: 0, m: 0, days: 0, last: '', status: '', projectId: w.projectId, workType: '' });
    const e = per.get(c); e.days++; if (typeof r.count === 'number') e.n += r.count; if (typeof r.meters === 'number') e.m += r.meters;
    if (w.date >= e.last) { e.last = w.date; e.status = r.status || ''; e.workType = r.workType || e.workType; if (w.projectId) e.projectId = w.projectId; }
  }
  return per;
}


/* ---------- Namen (meerdere inmeters) ---------- */
const STANDALONE = !!(window.claude && window.claude.standalone);
function names() { const st = S.settings(); const out = []; for (const n of [...(st.names || []), st.employee]) { const t = String(n || '').trim(); if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t); } const cn = window.CLOUD && window.CLOUD.me && String(window.CLOUD.me.name || '').trim(); if (cn && !out.some((x) => x.toLowerCase() === cn.toLowerCase())) out.unshift(cn); return out; }
const activeName = () => S.settings().employee || (window.CLOUD && window.CLOUD.me && window.CLOUD.me.name) || '';
const nameOf = (w) => (w && w.employee) || activeName();
async function setNames(list, active) { await S.save('settings', 'main', { ...S.settings(), names: list, employee: active }); }
async function pickName() {
  const draw = () => {
    const ns = names(), act = activeName();
    return `<h2>Wie is er aan het werk?</h2><p class="small mut" style="margin-top:-4px">Tik op een naam. Die komt op nieuwe werkdagen en in de PDF.</p>
      <div class="names">${ns.map((n, i) => `<div class="nm${n === act ? ' on' : ''}"><button class="pick" data-pick="${i}">${ic('user')}<b>${esc(n)}</b>${n === act ? '<span class="badge ok">actief</span>' : ''}</button><button class="btn sm ic" data-ren="${i}" aria-label="${esc(n)} hernoemen">${ic('edit')}</button><button class="btn sm ic" data-rm="${i}" aria-label="${esc(n)} verwijderen">${ic('trash')}</button></div>`).join('') || '<div class="empty">Nog geen namen opgeslagen.</div>'}</div>
      <div class="row" style="margin-top:10px"><input id="nm-new" placeholder="Nieuwe naam" autocomplete="off" style="flex:1"><button class="btn pri" id="nm-add">${ic('plus')} Toevoegen</button></div>
      <div class="acts"><button class="btn" data-close>Klaar</button></div>`;
  };
  const r = modal(draw(), { noFocus: true });
  const bind = () => {
    const m = $('#modal'), ns = names();
    $$('[data-pick]', m).forEach((b) => b.addEventListener('click', async () => { await setNames(ns, ns[b.dataset.pick]); closeModal(true); toast(`${ns[b.dataset.pick]} is actief`); rerender('data'); }));
    $$('[data-rm]', m).forEach((b) => b.addEventListener('click', async () => {
      const n = ns[b.dataset.rm]; const box = $('.box', m);
      box.innerHTML = `<h2>${esc(n)} verwijderen?</h2><p class="small">De naam gaat uit de lijst. Werkdagen en rapporten waar deze naam al op staat blijven ongewijzigd.</p><div class="acts"><button class="btn" id="nm-no">Annuleren</button><button class="btn danger" id="nm-yes">Verwijderen</button></div>`;
      $('#nm-no').addEventListener('click', () => { box.innerHTML = draw(); bind(); });
      $('#nm-yes').addEventListener('click', async () => { const rest = ns.filter((x) => x !== n); await setNames(rest, activeName() === n ? (rest[0] || '') : activeName()); box.innerHTML = draw(); bind(); toast('Naam verwijderd'); });
    }));
    $$('[data-ren]', m).forEach((b) => b.addEventListener('click', () => {
      const n = ns[b.dataset.ren]; const box = $('.box', m);
      box.innerHTML = `<h2>Naam wijzigen</h2><div><label for="nm-ed">Naam</label><input id="nm-ed" value="${esc(n)}"></div><p class="tiny mut">Open werkdagen van ${esc(n)} krijgen de nieuwe naam. Afgeronde werkdagen en gemaakte PDF's blijven zoals ze zijn.</p><div class="acts"><button class="btn" id="nm-no">Annuleren</button><button class="btn pri" id="nm-yes">Opslaan</button></div>`;
      $('#nm-ed').focus();
      $('#nm-no').addEventListener('click', () => { box.innerHTML = draw(); bind(); });
      $('#nm-yes').addEventListener('click', async () => {
        const v = $('#nm-ed').value.trim(); if (!v) return;
        if (ns.some((x) => x !== n && x.toLowerCase() === v.toLowerCase())) { toast('Die naam bestaat al', true); return; }
        await setNames(ns.map((x) => (x === n ? v : x)), activeName() === n ? v : activeName());
        for (const w of workdays()) if (w.employee === n && w.status !== 'afgerond') await S.save('workdays', w.id, { ...w, employee: v });
        box.innerHTML = draw(); bind(); toast('Naam gewijzigd');
      });
    }));
    const add = async () => { const v = $('#nm-new').value.trim(); if (!v) { $('#nm-new').focus(); return; } if (ns.some((x) => x.toLowerCase() === v.toLowerCase())) { toast('Die naam bestaat al', true); return; } await setNames([...ns, v], activeName() || v); $('.box', m).innerHTML = draw(); bind(); toast(`${v} toegevoegd`); };
    $('#nm-add').addEventListener('click', add);
    $('#nm-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  };
  bind();
  return r;
}
const nameOpts = (sel) => { const ns = names(); if (sel && !ns.includes(sel)) ns.push(sel); return `<option value="">Geen naam</option>${ns.map((n) => `<option${n === sel ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="__new">+ Nieuwe naam…</option>`; };
async function askNewName() {
  const r = modal(`<h2>Nieuwe naam</h2><div><label for="nn-v">Naam</label><input id="nn-v" autocomplete="off"></div><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="nn-ok">Opslaan</button></div>`);
  let out = null;
  const ok = async () => { const v = $('#nn-v').value.trim(); if (!v) return; const ns = names(); if (!ns.some((x) => x.toLowerCase() === v.toLowerCase())) await setNames([...ns, v], activeName() || v); out = ns.find((x) => x.toLowerCase() === v.toLowerCase()) || v; closeModal(true); };
  $('#nn-ok').addEventListener('click', ok); $('#nn-v').addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  await r; return out;
}

/* ---------- Locatie uit foto / toestel ---------- */
async function fileGeo(f) {
  if (!f || !/jpe?g$/i.test(f.type || '') && !/\.jpe?g$/i.test(f.name || '')) return null;
  try { const g = L.exifGps(await f.slice(0, 262144).arrayBuffer()); return g ? { ...g, src: 'foto', at: f.lastModified || Date.now() } : null; } catch (e) { return null; }
}
// Snelle GPS: laatste goede fix hergebruiken, snelle (grove) fix racen tegen nauwkeurige, en vooraf opwarmen.
let lastFix = null, geoBusy = null;
function fixOf(p) { const g = L.validGeo(p.coords.latitude, p.coords.longitude); return g ? { ...g, src: 'gps', acc: Math.round(p.coords.accuracy || 0), at: Date.now() } : null; }
function freshFix(maxAge, maxAcc) { return lastFix && Date.now() - lastFix.at < maxAge && (!lastFix.acc || lastFix.acc <= maxAcc) ? { ...lastFix } : null; }
function keepFix(g) { if (g && (!lastFix || !g.acc || !lastFix.acc || g.acc <= lastFix.acc * 1.5 || Date.now() - lastFix.at > 30000)) lastFix = g; return g; }
function deviceGeo() {
  if (!STANDALONE || !navigator.geolocation) return Promise.resolve(null);
  const quick = freshFix(120000, 100); if (quick) return Promise.resolve(quick);
  if (geoBusy) return geoBusy;
  geoBusy = new Promise((res) => {
    let done = false, rough = null;
    const finish = (g) => { if (done) return; done = true; res(g ? keepFix(g) : (lastFix ? { ...lastFix } : null)); };
    // Nauwkeurig: wint altijd als hij er is.
    navigator.geolocation.getCurrentPosition((p) => finish(fixOf(p)), () => { if (rough) finish(rough); }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 });
    // Grof/gecachet: snel antwoord als nauwkeurig lang duurt.
    navigator.geolocation.getCurrentPosition((p) => { rough = fixOf(p); if (rough && rough.acc && rough.acc <= 60) setTimeout(() => finish(rough), 1200); }, () => {}, { enableHighAccuracy: false, timeout: 3000, maximumAge: 300000 });
    setTimeout(() => { if (rough && (!rough.acc || rough.acc <= 150)) finish(rough); }, 2500);
    setTimeout(() => finish(rough), 9500);
  }).finally(() => { geoBusy = null; });
  return geoBusy;
}
// Laatst bekende locatie (bijv. als de GPS even traag is).
function lastGeo(maxAge) { return lastFix && Date.now() - lastFix.at < (maxAge || 600000) ? { ...lastFix } : null; }
// Opwarmen zodra de app opent of terugkomt, alleen als locatie al is toegestaan (geen vraag aan de gebruiker).
async function geoWarm() {
  try {
    if (!STANDALONE || !navigator.geolocation || !navigator.permissions) return;
    const st = await navigator.permissions.query({ name: 'geolocation' });
    if (st.state !== 'granted') return;
    const g = await deviceGeo(); if (g && window.GPSCAM && window.GPSCAM.prep) window.GPSCAM.prep(g);
  } catch (e) { /* niet ondersteund */ }
}
setTimeout(geoWarm, 1500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(geoWarm, 400); });
// Locatie voor een set foto's: eerst uit de foto zelf, anders (alleen in de app) de GPS van het toestel.
async function photosGeo(files) { for (const f of files) { const g = await fileGeo(f); if (g) return g; } return deviceGeo(); }
const GEO_SRC = { foto: 'uit foto', gps: 'GPS toestel', hand: 'handmatig' };
// Zet de locatie op een DP. Handmatig ingestelde locaties worden niet overschreven door een foto.
async function setDpGeo(code, g, force) {
  const c = L.normCode(code); const cur = c && S.get('tpcodes', c); if (!cur || !g) return false;
  if (!force && cur.geo && cur.geo.src === 'hand') return false;
  await S.save('tpcodes', c, { ...cur, geo: g }); return true;
}
const geoLink = (g, label) => `<a class="btn sm" href="${esc(L.mapsUrl(g))}" target="_blank" rel="noopener">${ic('pin')} ${esc(label || 'Google Maps')}</a>`;

/* ---------- DP's toevoegen (vooruit plannen) ---------- */
async function addDps(pid) {
  const ps = projects();
  const r = modal(`<h2>DP's toevoegen</h2><p class="small mut" style="margin-top:-4px">Voor nu of voor later. Ze staan daarna klaar op de DP-kaart en op de werkdag.</p>
    <div class="row"><select id="ad-proj" style="flex:1">${ps.map((p) => `<option value="${esc(p.id)}"${p.id === pid ? ' selected' : ''}>${esc(p.name)}${p.prefixes ? ' (' + esc(p.prefixes) + ')' : ''}</option>`).join('')}<option value=""${ps.length && pid !== '' ? '' : ' selected'}>Automatisch op voorvoegsel</option></select><button class="btn" id="ad-np">${ic('plus')} Project</button></div>
    <div><label for="ad-txt">DP-codes, één per regel</label><textarea id="ad-txt" rows="8" autocapitalize="characters" placeholder="GN-AZJ-ODP101&#10;GN-AZL-ODP005"></textarea></div>
    <div id="ad-res"></div><div class="acts"><button class="btn" data-close>Klaar</button><button class="btn pri" id="ad-ok">${ic('plus')} Toevoegen</button></div>`);
  $('#ad-np').addEventListener('click', async () => { const txt = $('#ad-txt').value; closeModal(null); const p = await window.APP.editProject(null); await addDps(p ? p.id : pid); if (txt) { const t = $('#ad-txt'); if (t) t.value = txt; } });
  $('#ad-ok').addEventListener('click', async () => {
    const sel = $('#ad-proj').value; let added = 0, dup = 0, bad = 0;
    for (const ln of $('#ad-txt').value.split(/[\n,]/).map((x) => x.trim()).filter(Boolean)) {
      const c = L.normCode(ln.split(/[;\t]/)[0]);
      if (!c || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(c)) { bad++; continue; }
      if (S.get('tpcodes', c)) { dup++; continue; }
      await S.save('tpcodes', c, { code: c, projectId: sel || (projectForCode(c) || {}).id || null, area: '', street: '', workType: '', notes: '' }); added++;
    }
    if (added) $('#ad-txt').value = '';
    $('#ad-res').innerHTML = `<div class="alert ${added ? 'ok' : 'warn'}">${added} toegevoegd${dup ? ` · ${dup} bestonden al` : ''}${bad ? ` · ${bad} ongeldig` : ''}</div>`;
  });
  return r;
}

/* ---------- Router ---------- */
const VIEWS = {};
let current = { name: null, arg: null };
function route() {
  const h = (location.hash || '').replace(/^#/, '');
  const viewer = !!(window.CLOUD && window.CLOUD.viewer);
  let name = viewer ? 'team' : 'dashboard', arg = null;
  if (h.startsWith('dag-')) { name = 'dag'; arg = h.slice(4); } else if (h.startsWith('tp-')) { name = 'tproj'; arg = h.slice(3); } else if (h.startsWith('chat-') && VIEWS.chat) { name = 'chat'; arg = h.slice(5); } else if (VIEWS[h]) name = h;
  if (viewer && !['team', 'tprojs', 'tproj', 'tfotos', 'account', 'hulp', 'privacy', 'chat'].includes(name)) name = 'team';
  const prevV = current && VIEWS[current.name]; if (prevV && prevV.unmount) { try { prevV.unmount(); } catch (e) { /* */ } }
  if (modalClose) closeModal(null);
  current = { name, arg };
  $$('#side a[data-v], #tabbar a[data-v]').forEach((a) => a.classList.toggle('on', a.dataset.v === name || (name === 'maand' && a.dataset.v === 'week') || (name === 'projecten' && a.dataset.v === 'kaart' && a.parentElement.id === 'tabbar') || (name === 'tproj' && a.dataset.v === 'tprojs')));
  const v = $('#view'); v.innerHTML = '';
  VIEWS[name].mount(v, arg);
  if (window.CHAT) window.CHAT.badges && window.CHAT.badges();
  window.scrollTo(0, 0);
}
function A_kaartPid(id) { if (VIEWS.kaart) VIEWS.kaart.pid = id; }
function rerender(what) { const v = VIEWS[current.name]; if (v && v.refresh) v.refresh(what); }
window.addEventListener('hashchange', route);
if (STANDALONE && !(window.claude && window.claude.cloud)) for (const a of $$('a[data-v="live"]')) { if (a.closest('#tabbar')) { a.href = '#archief'; a.dataset.v = 'archief'; a.innerHTML = ic('archive') + 'Archief'; } else a.style.display = 'none'; }
S.on((what) => {
  if (what === 'status') { renderSync(); return; }
  if (what === 'quota') { toast('Opslaglimiet bereikt. Ruim oude bestanden op in de prullenbak.', true); return; }
  rerender(what);
});
function renderSync() {
  const el = $('#sync'); if (!el) return;
  el.className = S.status === 'ok' ? 'ok' : S.status === 'off' ? 'off' : 'wait';
  el.innerHTML = `<i></i>${esc(S.statusText)}`;
  el.title = S.error ? 'Laatste fout: ' + S.error : (S.lastSync ? 'Laatst gesynchroniseerd ' + L.fmtTimestamp(S.lastSync) : '');
}
const chatBtn = () => (window.CHAT && window.CHAT.ok ? `<a class="btn sm ic chat-hd mob" href="#chat" aria-label="Chat">${window.CHAT.icon}<i class="chat-badge" hidden></i></a>` : '');
function pagehead(title, sub, actions) {
  return `<div class="pagehead"><div class="t"><h1>${title}</h1>${sub ? `<div class="mut">${sub}</div>` : ''}</div><div class="row">${actions || ''}<span id="sync"></span>${chatBtn()}<a class="btn sm ic mob" href="#instellingen" aria-label="Instellingen">${ic('gear')}</a></div></div>`;
}
const kpi = (l, v, unit, s, hl) => `<div class="kpi${hl ? ' hl' : ''}"><div class="l">${esc(l)}</div><div class="v">${v}${unit ? `<small>${esc(unit)}</small>` : ''}</div><div class="s">${s || '&nbsp;'}</div></div>`;
const statusBadge = (w) => (w.status === 'afgerond' ? '<span class="badge ok">afgerond</span>' : '<span class="badge warn">open</span>');
const dpBadge = (s) => (s ? `<span class="badge ${s === 'afgerond' ? 'ok' : s === 'bezig' ? 'warn' : 'acc'}">${esc(s)}</span>` : '');

/* =====================================================================
   NIEUWE WERKDAG / DUPLICEREN
   ===================================================================== */
async function newWorkday(prefill) {
  const today = L.todayISO();
  const st = S.settings();
  const last = prefill && prefill.projectId || st.lastProjectId || '';
  const p = modal(`<h2>Nieuwe werkdag</h2>
  <div class="fg">
    <div><label for="nw-date">Datum</label><input type="date" id="nw-date" value="${esc(prefill && prefill.date || today)}" max="${esc(L.addDays(today, 1))}"></div>
    <div><label for="nw-emp">Inmeter</label><select id="nw-emp">${nameOpts(activeName())}</select></div>
    <div><label for="nw-proj">Project</label><select id="nw-proj"><option value="">Later kiezen</option>${projects().map((x) => `<option value="${esc(x.id)}"${x.id === last ? ' selected' : ''}>${esc(x.name)}${x.prefixes ? ' (' + esc(x.prefixes) + ')' : ''}</option>`).join('')}</select></div>
  </div>
  <label class="chk"><input type="checkbox" id="nw-now" checked> Vertrek thuis nu registreren (<span class="num">${esc(L.nowHHMM())}</span>)</label>
  <div id="nw-meta" class="small mut"></div><div id="nw-warn"></div>
  <div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="nw-go">${ic('plus')} Werkdag starten</button></div>`);
  const upd = () => {
    const d = $('#nw-date').value;
    if (!L.parseISODate(d)) { $('#nw-meta').textContent = 'Kies een geldige datum.'; return; }
    const m = L.dayMeta(d);
    $('#nw-meta').textContent = `${L.fmtDateLong(d)} · week ${m.week}${d < today ? ' · registratie achteraf' : ''}`;
    const now = $('#nw-now'); if (d !== today) { now.checked = false; now.disabled = true; } else now.disabled = false;
    const dups = workdays().filter((w) => w.date === d);
    $('#nw-warn').innerHTML = dups.length ? `<div class="alert warn">Er staat al een registratie op deze datum: <a href="#dag-${esc(dups[0].id)}">bekijken</a>.</div>` : '';
  };
  $('#nw-date').addEventListener('input', upd); upd();
  $('#nw-emp').addEventListener('change', async (e) => { if (e.target.value !== '__new') return; const keep = { date: $('#nw-date').value, projectId: $('#nw-proj').value }; closeModal(null); const n = await askNewName(); if (n) await setNames(names(), n); newWorkday(keep); });
  $('#nw-go').addEventListener('click', async () => {
    const d = $('#nw-date').value; if (!L.parseISODate(d)) { toast('Kies een geldige datum', true); return; }
    const projectId = $('#nw-proj').value || null; const pr = projectId ? S.get('projects', projectId) : null;
    const id = S.newId('w');
    const emp = $('#nw-emp').value === '__new' ? '' : $('#nw-emp').value;
    if (emp && emp !== st.employee) await setNames(names(), emp);
    const w = { id, regNo: L.regNumber(d), ...L.dayMeta(d), status: 'concept', employee: emp, projectId, projectName: pr ? pr.name : '', village: pr ? (pr.village || '') : '', times: {}, pauses: [], tpRows: [], photos: [], reports: [], km: null, arrivalNotes: '', remarks: '', endNotes: '', firstTp: '' };
    if ($('#nw-now').checked && d === today) w.times.departHome = L.nowHHMM();
    await S.save('workdays', id, w);
    if (projectId) await S.save('settings', 'main', { ...S.settings(), lastProjectId: projectId });
    closeModal(true); location.hash = 'dag-' + id; toast('Werkdag gestart');
  });
  return p;
}
async function duplicateWorkday(src) {
  const today = L.todayISO();
  const p = modal(`<h2>Werkdag dupliceren</h2><p class="small mut">Neemt de DP's die nog niet geüpload zijn over naar een nieuwe datum. Tijden, km, foto's en verslag worden niet gekopieerd.</p>
  <div><label for="dp-date">Nieuwe datum</label><input type="date" id="dp-date" value="${esc(today > src.date ? today : L.addDays(src.date, 1))}"></div>
  <label class="chk"><input type="checkbox" id="dp-skip" checked> Geüploade DP's overslaan</label>
  <div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="dp-go">${ic('copy')} Dupliceren</button></div>`);
  $('#dp-go').addEventListener('click', async () => {
    const d = $('#dp-date').value; if (!L.parseISODate(d)) { toast('Kies een geldige datum', true); return; }
    const skip = $('#dp-skip').checked;
    const rows = (src.tpRows || []).filter((r) => L.normCode(r.code) && !(skip && L.dpRowStatus(r) === 'geupload')).map((r) => ({ id: S.newId('t'), code: r.code, projectId: r.projectId || null, status: 'geupload', note: '' }));
    const id = S.newId('w');
    const w = { id, regNo: L.regNumber(d), ...L.dayMeta(d), status: 'concept', employee: src.employee || activeName(), projectId: src.projectId || null, projectName: src.projectName || '', times: {}, pauses: [], tpRows: rows, photos: [], reports: [], km: null, arrivalNotes: '', remarks: '', endNotes: '', firstTp: rows[0] ? rows[0].code : '', duplicatedFrom: src.regNo };
    if (d === today) w.times.departHome = L.nowHHMM();
    await S.save('workdays', id, w);
    closeModal(true); location.hash = 'dag-' + id; toast('Werkdag gedupliceerd');
  });
  return p;
}

/* =====================================================================
   DASHBOARD
   ===================================================================== */
const SHORT = { departHome: 'Vertrek', arriveSite: 'Aankomst', endWork: 'Einde werk', departSite: 'Terugreis', arriveHome: 'Thuis' };
const nWord = (n, one, more) => `${n} ${n === 1 ? one : more}`;
function todayStatus(w) {
  const t = w.times || {};
  if (w.status === 'afgerond' || t.arriveHome) return { k: 'klaar', txt: 'Klaar' };
  if (t.departSite) return { k: 'weg', txt: 'Terug onderweg' };
  if (t.endWork) return { k: 'weg', txt: 'Werk klaar' };
  if (t.arriveSite) return { k: 'aan', txt: 'Op locatie' };
  if (t.departHome) return { k: 'weg', txt: 'Onderweg' };
  return { k: 'plan', txt: 'Nog niet gestart' };
}
const camBtn = (txt) => `<label class="btn pri big camb">${ic('cam')} ${esc(txt)}<input type="file" accept="image/*" capture="environment" data-snap="dash" hidden></label>`;
function checks(w) {
  const ph = (w.photos || []).filter((p) => !p.deleted && p.check);
  const one = (k, lbl) => { const p = ph.filter((x) => x.check === k).pop(); if (!p) return ''; const place = (p.addr || '').split(/[,·]/)[0].trim(); return `<span class="ck ${k}">${esc(lbl)} ${esc(L.fmtTimestamp(p.takenAt).slice(-5))}${place ? ' · ' + esc(place) : p.geo ? ' · locatie' : ''}</span>`; };
  const h = one('in', 'Ingecheckt') + one('uit', 'Uitgecheckt');
  return h ? `<div class="cks">${h}</div>` : '';
}
VIEWS.dashboard = {
  mount(el) { this.el = el; this.refresh(); },
  refresh() {
    const el = this.el; if (!el || !el.isConnected) return;
    const today = L.todayISO(), k = L.isoWeek(today), mon = L.mondayOfIsoWeek(k.week, k.weekYear);
    const all = workdays(), st = S.settings();
    const weekW = all.filter((w) => L.inWeek(w, k.week, k.weekYear));
    const aW = L.aggregate(weekW);
    const tw = all.find((w) => w.date === today);
    const stat = (label, val, empty, sub) => `<div class="st${empty ? ' nil' : ''}"><span>${esc(label)}</span><b>${empty ? '–' : val}</b>${sub && !empty ? `<small>${esc(sub)}</small>` : ''}</div>`;

    // Vandaag
    let todayHtml;
    if (tw) {
      const t = tw.times || {}; const lastI = L.TIJDVELDEN.reduce((m, [key], i) => (t[key] ? i : m), -1); const next = L.TIJDVELDEN.find(([key], i) => i > lastI && !t[key]); const s = todayStatus(tw); const c = L.computeDay(tw);
      todayHtml = `<div class="td-head"><span class="lst ${s.k}"><i></i>${esc(s.txt)}</span><span class="mut">${esc(projName(tw) || 'geen project')}${c.tp.uniqueCodes ? ' · ' + nWord(c.tp.uniqueCodes, 'DP', "DP's") : ''}</span></div>
        <ol class="steps">${L.TIJDVELDEN.map(([key]) => `<li class="${t[key] ? 'done' : ''}${next && next[0] === key ? ' next' : ''}"><span>${esc(SHORT[key])}</span><b>${t[key] ? esc(t[key]) : '·'}</b></li>`).join('')}</ol>
        ${checks(tw)}
        ${st.remindOut !== false && t.arriveSite && !t.endWork && L.nowHHMM() >= (st.remindAt || '17:30') ? `<div class="alert warn">Je bent nog niet uitgecheckt. Maak je uitcheck-foto als je klaar bent.</div>` : ''}
        <div class="td-act">${camBtn(!t.arriveSite ? 'Incheck met foto' : t.endWork ? 'Foto maken' : 'DP-foto of uitcheck')}${next ? `<button class="btn ghost" data-quick="${esc(tw.id)}" data-k="${next[0]}">${ic('clock')} ${esc(next[1])} nu</button>` : ''}<a class="btn ghost" href="#dag-${esc(tw.id)}">Werkdag openen</a></div>`;
    } else {
      todayHtml = `<p class="mut td-empty">Nog niet ingecheckt. Maak op locatie een foto: tijd, locatie en werkdag worden automatisch vastgelegd.</p><div class="td-act">${camBtn('Incheck met foto')}<button class="btn ghost" data-new>${ic('plus')} Werkdag zonder foto</button></div>`;
    }
    // Week
    let rows = '';
    for (let i = 0; i < 7; i++) {
      const d = L.addDays(mon, i); const ds = weekW.filter((w) => w.date === d);
      const lbl = `${esc(L.dayName(d).slice(0, 2))} ${esc(String(Number(d.slice(8))))}`;
      if (!ds.length) { if (i < 5 || d === today) rows += `<div class="wd nil${d === today ? ' today' : ''}"><span class="d">${lbl}</span><span class="p">${d === today ? 'vandaag' : ''}</span><span class="n"></span></div>`; continue; }
      for (const w of ds) { const c = L.computeDay(w); rows += `<a class="wd${d === today ? ' today' : ''}" href="#dag-${esc(w.id)}"><span class="d">${lbl}</span><span class="p">${esc(projName(w) || 'Geen project')}<small>${c.tp.uniqueCodes ? nWord(c.tp.uniqueCodes, 'DP', "DP's") : ''}${c.km ? (c.tp.uniqueCodes ? ' · ' : '') + kmS(c.km) + ' km' : ''}</small></span><span class="n">${c.netWork === null ? '<span class="mut">–</span>' : L.fmtDur(c.netWork)}</span></a>`; }
    }
    // Aandacht, uploads, voortgang, recent
    const alerts = [];
    for (const w of all.slice(0, 60)) if (w.date !== today) for (const a of L.warnings(w, all, st)) if (a.level !== 'info') alerts.push({ w, a });
    const pk = L.isoWeek(L.addDays(mon, -7)); const pwKey = `week-${pk.weekYear}-${String(pk.week).padStart(2, '0')}`;
    const pwDays = all.filter((w) => L.inWeek(w, pk.week, pk.weekYear));
    const needWeek = pwDays.length && !(S.get('periods', pwKey) || { versions: [] }).versions.length;
    const waiting = [].filter((c) => c).sort((a, b) => (a.scanned || '').localeCompare(b.scanned || '') || a.code.localeCompare(b.code));
    const prog = projects().map((p) => ({ p, o: L.dpProgress(S.list('tpcodes').filter((c) => c.projectId === p.id)) })).filter((x) => x.o.total);
    const live = (!STANDALONE || !!(window.CLOUD && window.CLOUD.uid)) && st.liveShare !== false;

    const side = [
      (alerts.length || needWeek) ? `<section class="dsec"><h2>Aandacht</h2>${needWeek ? `<a class="li" href="#week" data-prevweek="${pk.week}-${pk.weekYear}"><span class="grow">Weekrapport week ${pk.week} maken</span>${ic('right')}</a>` : ''}${alerts.slice(0, 4).map(({ w, a }) => `<a class="li" href="#dag-${esc(w.id)}"><span class="num mut" style="width:46px">${esc(L.fmtDateShort(w.date).slice(0, 5))}</span><span class="grow">${esc(a.text)}</span></a>`).join('')}</section>` : '',
      waiting.length ? `<section class="dsec"><h2>Nog uploaden <span class="mut">${waiting.length}</span></h2>${waiting.slice(0, 8).map((c) => `<button class="li" data-dpc="${esc(c.code)}"><span class="dot oranje"></span><span class="grow code">${esc(c.code)}</span><span class="mut small">${esc((c.projectId && (S.get('projects', c.projectId) || {}).name) || '')}</span></button>`).join('')}</section>` : '',
      prog.length ? `<section class="dsec"><h2>DP-voortgang <a class="more" href="#kaart">DP-kaart</a></h2>${prog.map(({ p, o }) => `<button class="li prog" data-kp="${esc(p.id)}"><span class="grow"><b>${esc(p.name)}</b><span class="pbar"><span class="groen" style="width:${o.groen / o.total * 100}%"></span><span class="oranje" style="width:${o.oranje / o.total * 100}%"></span><span class="rood" style="width:${o.rood / o.total * 100}%"></span></span></span><span class="num small">${o.groen}/${o.total}</span></button>`).join('')}</section>` : '',
    ].filter(Boolean).join('');

    el.innerHTML = `<div class="dash">
      <header class="dh"><div class="grow"><h1>${esc(L.fmtDateLong(today).replace(/ \d{4}$/, '').replace(/^./, (c) => c.toUpperCase()))}</h1>
        <div class="dh-sub">Week ${k.week} · <button class="namebtn" data-name>${ic('user')} ${esc(activeName() || 'Kies naam')}</button>${live ? ' · <a class="livebtn" href="#live"><i></i>Live</a>' : ''}</div></div>
        <span id="sync"></span>${chatBtn()}<a class="btn sm ic mob" href="#instellingen" aria-label="Instellingen">${ic('gear')}</a></header>
      <div class="dgrid${side ? '' : ' one'}"><div>
        <section class="today">${todayHtml}</section>
        <nav class="minor"><button data-qdp>${ic('plus')} DP's</button><button data-qproj>${ic('plus')} Project</button><a href="#archief">${ic('archive')} Archief</a></nav>
        <section class="dsec"><h2>Week ${k.week} <span class="mut">${esc(L.fmtDateShort(mon).slice(0, 5))} – ${esc(L.fmtDateShort(L.addDays(mon, 6)).slice(0, 5))}</span><a class="more" href="#week">Weekrapport</a></h2>
          <div class="stats">${stat('Werkuren', L.fmtDur(aW.net), !aW.net, aW.days ? nWord(aW.days, 'werkdag', 'werkdagen') : '')}${stat('Reisuren', L.fmtDur(aW.travel), !aW.travel)}${stat('Gereden km', kmS(aW.km), !aW.km)}${stat("DP's", String(aW.uniqueCodes), !aW.uniqueCodes)}</div>
          <div class="week">${rows}</div></section>
      </div><div>${side || ''}</div></div></div>`;
    renderSync();
    $$('[data-new]', el).forEach((b) => b.addEventListener('click', () => newWorkday()));
    $$('[data-name]', el).forEach((b) => b.addEventListener('click', () => pickName()));
    if (window.TOUR && !window.TOUR.done() && !document.querySelector('#auth')) setTimeout(() => { if (location.hash.replace('#', '') in { '': 1, dashboard: 1 }) window.TOUR.start(); }, 600);
    $$('[data-qdp]', el).forEach((b) => b.addEventListener('click', () => addDps(st.lastProjectId || '')));
    $$('[data-qproj]', el).forEach((b) => b.addEventListener('click', () => window.APP.editProject(null)));
    $$('[data-dpc]', el).forEach((b) => b.addEventListener('click', () => window.APP.dpSheet(b.dataset.dpc, null)));
    $$('[data-kp]', el).forEach((b) => b.addEventListener('click', () => { localStorage.setItem('gw-kaart-p', b.dataset.kp); A_kaartPid(b.dataset.kp); location.hash = 'kaart'; }));
    $$('[data-quick]', el).forEach((b) => b.addEventListener('click', async () => {
      const w = S.get('workdays', b.dataset.quick); if (!w) return;
      const nw = JSON.parse(JSON.stringify(w)); nw.times = nw.times || {}; nw.times[b.dataset.k] = L.nowHHMM();
      await S.save('workdays', w.id, nw); toast(`${L.TIJDVELDEN.find((x) => x[0] === b.dataset.k)[1]}: ${nw.times[b.dataset.k]}`);
    }));
    $$('[data-prevweek]', el).forEach((a) => a.addEventListener('click', () => { const [w, y] = a.dataset.prevweek.split('-').map(Number); VIEWS.week.sel = { week: w, weekYear: y }; }));
  },
};

function setTheme(t) { try { if (t === 'light' || t === 'dark') localStorage.setItem('gw-theme', t); else localStorage.removeItem('gw-theme'); } catch (e) { /* */ } if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; syncBars(); }
function syncBars() { try { const t = document.documentElement.dataset.theme; const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; const SB = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars; if (SB && SB.setStyle) SB.setStyle({ style: dark ? 'DARK' : 'LIGHT' }); } catch (e) { /* */ } }
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncBars); } catch (e) { /* */ }
setTimeout(syncBars, 0);
function setBig(on) { try { if (on) localStorage.setItem('gw-big', '1'); else localStorage.removeItem('gw-big'); } catch (e) { /* */ } document.documentElement.classList.toggle('big', on); }
function showHelp() {
  modal(`<h2>Zo werkt de app</h2>
    <h3 class="help-h">Als inmeter</h3>
    <ol class="help"><li><b>Op locatie:</b> tik op de gele camera en kies <b>Incheck</b>. De werkdag start, met tijd en locatie.</li>
    <li><b>Bij elke DP:</b> camera, <b>DP-foto</b>, tik op de DP. Hij wordt groen (geüpload) en krijgt de locatie.</li>
    <li><b>Klaar:</b> camera, <b>Uitcheck</b>. Je eindtijd staat erin.</li>
    <li><b>Einde week:</b> Week, weekrapport maken. Klaar als PDF.</li></ol>
    <h3 class="help-h">Als meekijker</h3>
    <ol class="help"><li><b>Overzicht:</b> wie is waar, in- en uitchecktijden, DP's en foto's van vandaag.</li>
    <li><b>Projecten:</b> per project elke DP met status, wie hem deed en de foto's.</li>
    <li><b>Foto's:</b> alles, te filteren op persoon, project en soort.</li></ol>
    <p class="tiny mut">Zonder internet gaat alles gewoon door; de app stuurt het later.</p>
    <div class="acts"><a class="btn" href="#hulp" data-close>Volledige uitleg</a><button class="btn pri" data-close>Begrepen</button></div>`);
}
window.APP = { current: () => current && current.name, setTheme, setBig, showHelp, nWord, todayStatus, STANDALONE, names, activeName, nameOf, setNames, pickName, nameOpts, askNewName, fileGeo, deviceGeo, lastGeo, photosGeo, setDpGeo, GEO_SRC, geoLink, addDps, rowProject, rowProjName, dayProjects, dayClients, markDp, $, $$, esc, ic, MISS, dur, kmS, kmTxt, toast, modal, closeModal, confirmBox, saveFile, workdays, projects, projOf, projName, lastVersion, ensureTpCode, projectForCode, VIEWS, pagehead, topbar: pagehead, renderSync, newWorkday, duplicateWorkday, loadScript, pdfLibs, CAP, route, rerender, kpi, statusBadge, dpBadge, codesHtml, dpStatus };
}

// Vraag de browser om de opgeslagen gegevens (foto's die nog niet verstuurd zijn) nooit zelf op te ruimen bij weinig ruimte.
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {}); } catch (e) { /* niet ondersteund */ }
