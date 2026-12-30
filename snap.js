/* Snelcamera: één tik op de camera → foto met GPS, adres en tijd → kiezen wat het is
   (incheck, DP, werkfoto, uitcheck) → klaar. Maakt zo nodig de werkdag van vandaag aan. */
{
'use strict';
const A = window.APP, S = window.Store;
const { $, $$, esc, ic, toast, modal, closeModal } = A;
const clone = (o) => JSON.parse(JSON.stringify(o));

const ACTS = {
  in: { t: 'Incheck', s: 'Aankomst op locatie', cat: 'aankomst', time: 'arriveSite', icon: 'in' },
  dp: { t: 'DP-foto', s: 'DP geüpload', cat: 'tp' },
  werk: { t: 'Werkfoto', s: 'Tijdens het werk', cat: 'werk' },
  uit: { t: 'Uitcheck', s: 'Einde werk', cat: 'einde', time: 'endWork', icon: 'out' },
};
const SVG = {
  in: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><path d="m9 9.5 2 2 4-4"/></svg>',
  dp: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M7 12h10"/></svg>',
  werk: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  uit: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><path d="M9 9.5h6"/></svg>',
};

let geoP = null;
function warm() { geoP = A.deviceGeo().then((g) => { if (g && window.GPSCAM) window.GPSCAM.prep(g); return g; }); }

// Welke werkdag: de geopende, anders die van vandaag.
function target() {
  const h = (location.hash || '').replace(/^#/, '');
  if (h.startsWith('dag-')) { const w = S.get('workdays', h.slice(4)); if (w && !w.deleted) return w; }
  return A.workdays().find((w) => w.date === L.todayISO()) || null;
}
function suggest(w) {
  const t = (w && w.times) || {};
  if (!w || !t.arriveSite) return 'in';
  if (t.endWork) return 'werk';
  return 'dp';
}
function openDps(w) {
  const pids = new Set([w && w.projectId, ...((w && w.projectIds) || [])].filter(Boolean)); if (!pids.size && S.settings().lastProjectId) pids.add(S.settings().lastProjectId);
  const done = new Set(((w && w.tpRows) || []).map((r) => L.normCode(r.code)));
  return S.list('tpcodes').filter((c) => (!pids.size || pids.has(c.projectId)) && !done.has(c.code) && L.dpState(c).key === 'rood').map((c) => c.code).sort().slice(0, 12);
}

async function take(file, from) {
  if (!file) return;
  if (VIEWS_dag() && VIEWS_dag().flush) await VIEWS_dag().flush();
  const w0 = target(), sug = suggest(w0);
  let url = '';
  // Locatie: niet langer dan 3 s wachten; anders de laatst bekende locatie of die uit de foto.
  const gp = (async () => {
    const live = (async () => (geoP ? await geoP : null) || (await A.deviceGeo()))();
    const g = await Promise.race([live, new Promise((r) => setTimeout(() => r(null), 3000))]);
    return g || (await A.fileGeo(file)) || (A.lastGeo ? A.lastGeo(120000) : null) || (await Promise.race([live, new Promise((r) => setTimeout(() => r(null), 5000))]));
  })();
  geoP = null;
  const codes = openDps(w0);
  const btn = (k) => `<button class="sa${k === sug ? ' sug' : ''}" data-act="${k}">${SVG[k]}<span><b>${ACTS[k].t}</b><small>${esc(ACTS[k].s)}${ACTS[k].time ? ' · ' + esc(L.nowHHMM()) : ''}</small></span></button>`;
  modal(`<div class="snap">
    <div class="snap-prev"><img alt="Foto" id="sn-img"><span class="snap-loc" id="sn-loc">${ic('pin')} Locatie zoeken…</span></div>
    <h2>Wat is deze foto?</h2>
    <div class="snap-acts">${btn('in')}${btn('dp')}${btn('werk')}${btn('uit')}</div>
    <div class="snap-dp" id="sn-dp" hidden>
      <label for="sn-code">DP-code</label>
      <div class="row"><input id="sn-code" autocapitalize="characters" autocomplete="off" list="sn-dl" placeholder="Typ of kies een DP" style="flex:1"><button class="btn pri" id="sn-ok">Opslaan</button></div>
      <datalist id="sn-dl">${S.list('tpcodes').map((c) => `<option value="${esc(c.code)}">`).join('')}</datalist>
      ${codes.length ? `<div class="snap-chips">${codes.map((c) => `<button class="chip" data-code="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
    </div>
    <div class="acts"><button class="btn" data-close>Annuleren</button></div></div>`);
  (window.GPSCAM && window.GPSCAM.preview ? window.GPSCAM.preview(file) : Promise.resolve(URL.createObjectURL(file))).then((u) => { url = u || ''; const im = $('#sn-img'); if (im && u) im.src = u; else if (u) URL.revokeObjectURL(u); }).catch(() => {});
  let done = false;
  gp.then(async (g) => {
    const el = $('#sn-loc'); if (!el) return;
    if (!g) { el.classList.add('off'); el.innerHTML = `${ic('pin')} Geen locatie. Zet locatie aan.`; return; }
    el.innerHTML = `${ic('pin')} ${esc(L.fmtGeo(g))}`;
    const pr = window.GPSCAM ? await window.GPSCAM.prep(g) : null;
    if (pr && pr.addr && pr.addr.head && $('#sn-loc')) $('#sn-loc').innerHTML = `${ic('pin')} ${esc(pr.addr.head)}`;
  });
  const go = async (act, code) => {
    if (done) return; done = true;
    $$('.snap button').forEach((b) => { b.disabled = true; });
    const b = $(`.sa[data-act="${act}"]`); if (b) b.classList.add('busy');
    try { await save(file, act, code, await gp); closeModal(true); }
    catch (e) { done = false; $$('.snap button').forEach((x) => { x.disabled = false; }); toast('Foto opslaan mislukt: ' + (e && e.message || e), true); }
    finally { if (url) URL.revokeObjectURL(url); }
  };
  $$('.sa').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.act !== 'dp') { go(b.dataset.act); return; }
    $('#sn-dp').hidden = false; $$('.sa').forEach((x) => x.classList.toggle('sel', x === b)); $('#sn-code').focus();
  }));
  const okDp = () => { const c = L.normCode($('#sn-code').value); if (!c || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(c)) { toast('Vul een DP-code in', true); $('#sn-code').focus(); return; } go('dp', c); };
  $('#sn-ok').addEventListener('click', okDp);
  $('#sn-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); okDp(); } });
  $$('.snap-chips [data-code]').forEach((c) => c.addEventListener('click', () => go('dp', c.dataset.code)));
}

const VIEWS_dag = () => A.VIEWS.dag;

async function save(file, act, code, g) {
  const st = S.settings(), today = L.todayISO(), now = L.nowHHMM();
  let w = target(); let created = false;
  if (!w) {
    const pid = (code && (A.projectForCode(code) || {}).id) || st.lastProjectId || null; const pr = pid ? S.get('projects', pid) : null;
    w = { id: S.newId('w'), regNo: L.regNumber(today), ...L.dayMeta(today), status: 'concept', employee: A.activeName() || '', projectId: pr ? pr.id : null, projectName: pr ? pr.name : '', village: pr ? (pr.village || '') : '', times: {}, pauses: [], tpRows: [], photos: [], reports: [], km: null, arrivalNotes: '', remarks: '', endNotes: '', firstTp: '' };
    created = true;
  } else w = clone(w);
  w.times = w.times || {}; w.photos = w.photos || []; w.tpRows = w.tpRows || [];
  const a = ACTS[act];
  const isToday = w.date === today;
  if (a.time && isToday) w.times[a.time] = now;
  let row = null;
  if (act === 'dp') {
    const pid = (A.projectForCode(code) || {}).id || (S.get('tpcodes', code) || {}).projectId || w.projectId || null;
    row = w.tpRows.find((r) => L.normCode(r.code) === code);
    if (!row) { row = { id: S.newId('t'), code, projectId: pid, status: 'geupload', note: '' }; w.tpRows.push(row); }
    if (!w.projectId && pid) { const p = S.get('projects', pid); if (p) { w.projectId = p.id; w.projectName = p.name; } }
    if (!w.firstTp) w.firstTp = code;
  }
  const at = Date.now();
  const proj = (row && A.rowProject(row, w)) || A.projOf(w);
  const hideName = (S.settings().stamp || {}).name === false;
  const note = [a.time ? `${a.t} ${now}` : a.t, code && 'DP ' + code, hideName ? '' : (proj ? proj.name : w.projectName), hideName ? '' : A.nameOf(w)].filter(Boolean).join(' · ');
  const { blob, addr } = await window.GPSCAM.stamp(file, { geo: g, at, note, label: proj ? proj.name : '' });
  const name = `GPS_${w.date}_${now.replace(':', '')}_${act === 'dp' ? code : a.t.toLowerCase()}.jpg`;
  const localId = await S.putBlob(new File([blob], name, { type: 'image/jpeg', lastModified: at }), name);
  if (!localId) throw new Error('geen opslagruimte');
  const thumbLocalId = await S.putThumb(blob, name);
  w.photos.push({ id: S.newId('f'), localId, thumbLocalId, assetId: null, cat: a.cat, tpRow: row ? row.id : null, tpCode: code || '', caption: act === 'in' || act === 'uit' ? a.t : '', takenAt: at, addedAt: at, name, type: 'image/jpeg', size: blob.size, inPdf: true, geo: g || null, stamped: true, check: a.time ? act : undefined, addr: addr ? [addr.head, addr.addr].filter(Boolean).join(' · ') : '' });
  await S.save('workdays', w.id, w);
  if (created && w.projectId) await S.save('settings', 'main', { ...S.settings(), lastProjectId: w.projectId });
  if (row) { await A.markDp(code, row.projectId || w.projectId, 'geupload', w.date); if (g) await A.setDpGeo(code, g); }
  const place = addr && addr.head ? addr.head.split(',')[0] : '';
  const msg = act === 'in' ? `Ingecheckt om ${now}` : act === 'uit' ? `Uitgecheckt om ${now}` : act === 'dp' ? `${code} geüpload` : 'Werkfoto opgeslagen';
  toast(`${msg}${place ? ' · ' + place : ''}${g ? '' : ' · zonder locatie'}${created ? ' · werkdag gestart' : ''}`, !g);
  if (a.time && !isToday) toast(`${msg}. Tijd niet aangepast: dit is niet de werkdag van vandaag.`);
  const h = (location.hash || '').replace(/^#/, '');
  if (h === 'dag-' + w.id) A.route(); else A.rerender('workdays');
}

document.addEventListener('click', (e) => { if (e.target.matches && e.target.matches('input[data-snap]')) warm(); }, true);
document.addEventListener('change', (e) => { const t = e.target; if (!t.matches || !t.matches('input[data-snap]')) return; const f = t.files && t.files[0]; t.value = ''; take(f, t.dataset.snap); });

window.SNAP = { take, suggest };
}
