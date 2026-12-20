/* Live meekijken: elke inmeter deelt automatisch een samenvatting (tijden, DP's, locatie, foto's) in live/<eigen id>.
   Aannemers en collega's met toegang tot de app zien dat realtime in het Live-scherm. Alleen in de online versie. */
(function () {
'use strict';
const A = window.APP, L = window.L, S = window.Store;
const { $, $$, esc, ic, toast, modal, pagehead, renderSync, VIEWS } = A;
const LIVE = { db: null, others: new Map(), ready: false, error: null, last: '', autoRouted: false };
A.LIVE = LIVE;
const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'zojuist'; if (m < 60) return `${m} min geleden`; const h = Math.round(m / 60); if (h < 24) return `${h} uur geleden`; return L.fmtTimestamp(t); };
const SHORT = { departHome: 'Vertrek', arriveSite: 'Aankomst', endWork: 'Einde werk', departSite: 'Terugreis', arriveHome: 'Thuis' };
const STATE_TXT = { groen: 'Geüpload', oranje: 'Geüpload', rood: 'Open' };

/* ---------- Publiceren ---------- */
function build() {
  const st = S.settings();
  if (st.liveShare === false) return { uid: S.uid, name: A.activeName() || '', off: true };
  const today = L.todayISO(), from = L.addDays(today, -6);
  const days = A.workdays().filter((w) => w.date >= from && w.date <= today).slice(0, 10).map((w) => {
    const c = L.computeDay(w); const pn = A.rowProjName(w);
    return {
      id: w.id, date: w.date, name: A.nameOf(w) || '', projects: A.dayProjects(w), done: w.status === 'afgerond',
      times: w.times || {}, km: w.km === undefined ? null : w.km, net: c.netWork, travel: c.travelTotal,
      dps: (w.tpRows || []).filter((r) => L.normCode(r.code)).map((r) => ({ c: L.normCode(r.code), p: pn(r) || '', s: L.dpRowStatus(r) })),
      photos: (w.photos || []).filter((p) => !p.deleted && p.assetId).slice(-30).map((p) => ({ a: p.assetId, t: p.thumbId || undefined, at: p.takenAt || p.addedAt || null, cat: p.cat || '', dp: p.tpCode || '', g: p.geo ? { lat: p.geo.lat, lng: p.geo.lng } : null, ...(p.check ? { ck: p.check } : {}), ...(p.addr ? { ad: String(p.addr).slice(0, 140) } : {}) })),
      note: String(w.remarks || '').slice(0, 400),
    };
  });
  const pName = (id) => { const p = id && S.get('projects', id); return p ? p.name : ''; };
  const dps = S.list('tpcodes').slice(0, 800).map((c) => ({ c: c.code, p: pName(c.projectId), s: L.dpState(c).key, g: c.geo ? { lat: c.geo.lat, lng: c.geo.lng } : null, d: c.uploaded || c.scanned || null }));
  let lastGeo = null;
  for (const d of days) for (const p of d.photos) if (p.g && (!lastGeo || (p.at || 0) > lastGeo.at)) lastGeo = { ...p.g, at: p.at || 0, dp: p.dp };
  for (const c of S.list('tpcodes')) if (c.geo && c.geo.at && (!lastGeo || c.geo.at > lastGeo.at)) lastGeo = { lat: c.geo.lat, lng: c.geo.lng, at: c.geo.at, dp: c.code };
  return { uid: S.uid, name: A.activeName() || '', company: st.company || '', days, dps, lastGeo };
}
let pubT = null;
function schedule(ms) { clearTimeout(pubT); pubT = setTimeout(publish, ms === undefined ? 2500 : ms); }
async function publish() {
  if (window.CLOUD && window.CLOUD.viewer) return;
  if (!LIVE.db || !S.uid) return;
  if (!S.list('workdays').length && !S.list('tpcodes').length && !LIVE.others.has(S.uid)) return; // nog niets te delen (bijv. een aannemer die alleen meekijkt)
  const doc = build(); const key = JSON.stringify(doc);
  if (key === LIVE.last) return;
  try { await LIVE.db.doc('live/' + S.uid).set({ ...doc, updatedAt: Date.now() }); LIVE.last = key; LIVE.error = null; }
  catch (e) { LIVE.error = String(e && (e.message || e.code) || e); }
}
A.livePublish = () => schedule(0);

function start() {
  if (LIVE.db || !S.db) return;
  LIVE.db = S.db;
  LIVE.db.collection('live').onSnapshot((snap) => {
    LIVE.others = new Map(snap.docs.map((d) => [d.id, d.data()]));
    LIVE.ready = true;
    const mine = S.list('workdays').length + S.list('projects').length;
    const team = [...LIVE.others.keys()].some((id) => id !== S.uid);
    if (!LIVE.autoRouted && (mine || team)) { LIVE.autoRouted = true; if (!mine && (!location.hash || location.hash === '#dashboard')) { location.hash = 'live'; return; } }
    if (VIEWS.live.el && VIEWS.live.el.isConnected) VIEWS.live.refresh();
  }, (e) => { LIVE.error = String(e && (e.message || e.code) || e); LIVE.ready = true; if (VIEWS.live.el && VIEWS.live.el.isConnected) VIEWS.live.refresh(); });
  schedule(1500);
}
S.on((what) => {
  if (what === 'status') { start(); return; }
  if (LIVE.db && (what === 'data' || /^data:(workdays|tpcodes|projects|settings)/.test(String(what)))) schedule();
});
setTimeout(start, 500);

/* ---------- Live-scherm ---------- */
function dayStatus(d) {
  const t = d.times || {};
  if (d.done || t.arriveHome) return { k: 'klaar', txt: t.arriveHome ? `Klaar · thuis ${t.arriveHome}` : 'Afgerond' };
  if (t.departSite) return { k: 'weg', txt: `Terug onderweg sinds ${t.departSite}` };
  if (t.endWork) return { k: 'weg', txt: `Werk klaar om ${t.endWork}` };
  if (t.arriveSite) return { k: 'aan', txt: `Op locatie sinds ${t.arriveSite}` };
  if (t.departHome) return { k: 'weg', txt: `Onderweg sinds ${t.departHome}` };
  return { k: 'plan', txt: 'Werkdag aangemaakt' };
}
function photoHtml(p, i, key) {
  return `<button class="lph" data-lp="${esc(key)}|${i}" aria-label="Foto bekijken"><img src="${esc(Store.assetUrl(p.t || p.a))}" alt="" loading="lazy" decoding="async">${p.dp ? `<span>${esc(p.dp.split('-').pop())}</span>` : ''}</button>`;
}
function checkRow(d, key) {
  const one = (k, lbl) => { let i = -1; d.photos.forEach((p, j) => { if (p.ck === k) i = j; }); if (i < 0) return ''; const p = d.photos[i]; const place = (p.ad || '').split(/[,·]/)[0].trim();
    return `<button class="lck ${k}" data-lp="${esc(key)}|${i}"><b>${esc(lbl)}</b> ${p.at ? esc(L.fmtTimestamp(p.at).slice(-5)) : ''}${place ? ' · ' + esc(place) : ''}${p.g ? ' ' + ic('pin') : ''}</button>`; };
  const h = one('in', 'Ingecheckt') + one('uit', 'Uitgecheckt');
  return h ? `<div class="lcks">${h}</div>` : '';
}
function dayHtml(d, key) {
  const s = dayStatus(d); const t = d.times || {};
  const tl = L.TIJDVELDEN.filter(([k]) => t[k]).map(([k, l]) => `<span><em>${esc(SHORT[k] || l)}</em> ${esc(t[k])}</span>`).join('');
  const up = d.dps.filter((x) => x.s === 'geupload').length;
  return `<div class="lday">
    <div class="lrow"><span class="lst ${s.k}"><i></i>${esc(s.txt)}</span><span class="mut small">${esc(L.dayName(d.date).slice(0, 2))} ${esc(L.fmtDateShort(d.date).slice(0, 5))}${d.projects.length ? ' · ' + esc(d.projects.join(', ')) : ''}</span></div>
    ${checkRow(d, key)}
    ${tl ? `<div class="ltimes">${tl}${d.net !== null && d.net !== undefined ? `<span><em>Werkuren</em> ${esc(L.fmtDur(d.net))}</span>` : ''}</div>` : ''}
    ${d.dps.length ? `<div class="ldps"><span class="mut small">${plural(d.dps.length, 'DP', "DP's")}${up ? ` · ${up} geüpload` : ''}</span>${d.dps.map((x) => `<span class="ldp groen" title="${esc(x.p)}">${esc(x.c)}</span>`).join('')}</div>` : ''}
    ${d.photos.length ? `<div class="lphotos">${d.photos.map((p, i) => photoHtml(p, i, key)).join('')}</div>` : ''}
    ${d.note ? `<p class="lnote">${esc(d.note)}</p>` : ''}
  </div>`;
}
VIEWS.live = {
  range: 'vandaag',
  mount(el) {
    this.el = el;
    el.innerHTML = pagehead('Live', 'Tijden, DP\'s, locaties en foto\'s van het team, realtime.', `<div class="seg" id="lv-r"><button data-r="vandaag">Vandaag</button><button data-r="week">7 dagen</button></div>`) + '<div id="lv-body"></div>';
    renderSync();
    $$('#lv-r button').forEach((b) => b.addEventListener('click', () => { this.range = b.dataset.r; this.refresh(); }));
    start(); this.refresh();
  },
  refresh() {
    const el = this.el; if (!el || !el.isConnected) return;
    $$('#lv-r button').forEach((b) => b.classList.toggle('on', b.dataset.r === this.range));
    const body = $('#lv-body'); if (!body) return;
    if (A.STANDALONE && !(window.CLOUD && window.CLOUD.uid)) { body.innerHTML = window.CLOUD ? '<div class="calm-empty">Log in bij Instellingen → Team om live mee te kijken.</div>' : '<div class="calm-empty">Live meekijken werkt in de online versie van de app. Deze telefoon-app bewaart alles alleen op dit toestel.</div>'; return; }
    if (!LIVE.db) { body.innerHTML = `<div class="calm-empty">${S.remoteReady === 'none' ? 'Live is niet beschikbaar in deze weergave. Log in om mee te kijken.' : 'Verbinden…'}</div>`; return; }
    if (!LIVE.ready) { body.innerHTML = '<div class="calm-empty">Live-gegevens laden…</div>'; return; }
    const today = L.todayISO();
    const people = [...LIVE.others.entries()].filter(([, p]) => p && !p.off && ((p.days || []).length || (p.dps || []).length)).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
    if (!people.length) { body.innerHTML = `<div class="calm-empty">Nog niemand deelt live.${LIVE.error ? ` <span class="small">(${esc(LIVE.error)})</span>` : ''}</div>`; return; }
    const blocks = people.map(([id, p]) => {
      const days = (p.days || []).filter((d) => (this.range === 'vandaag' ? d.date === today : true));
      const g = p.lastGeo;
      return `<section class="lperson">
        <header><div class="av">${esc((p.name || '?').trim().charAt(0).toUpperCase())}</div><div class="grow"><b>${esc(p.name || 'Naamloos')}</b>${id === S.uid ? ' <span class="mut small">(jij)</span>' : ''}<div class="mut small">${esc(p.company || '')}${p.company ? ' · ' : ''}bijgewerkt ${esc(ago(p.updatedAt))}</div></div>
        ${g ? `<a class="btn sm" href="${esc(L.mapsUrl(g))}" target="_blank" rel="noopener">${ic('pin')} Laatste locatie</a>` : ''}</header>
        ${days.length ? days.map((d) => dayHtml(d, id + '|' + d.id)).join('') : `<div class="mut small lday">${this.range === 'vandaag' ? 'Vandaag nog niets geregistreerd.' : 'Geen werkdagen in de afgelopen 7 dagen.'}</div>`}
      </section>`;
    }).join('');
    // DP-voortgang van het hele team per project
    const per = new Map();
    for (const [, p] of people) for (const c of p.dps || []) { const k = c.p || 'Zonder project'; if (!per.has(k)) per.set(k, new Map()); const m = per.get(k); const cur = m.get(c.c); const rank = { rood: 0, oranje: 1, groen: 2 }; if (!cur || rank[c.s] > rank[cur.s]) m.set(c.c, c); }
    const prog = [...per.entries()].map(([n, m]) => { const v = [...m.values()]; const o = { n, total: v.length, groen: v.filter((x) => x.s === 'groen').length, oranje: v.filter((x) => x.s === 'oranje').length }; o.rood = o.total - o.groen - o.oranje; return o; }).filter((o) => o.total).sort((a, b) => a.n.localeCompare(b.n));
    body.innerHTML = blocks + (prog.length ? `<section class="lsec"><h2>DP-voortgang</h2>${prog.map((o) => `<div class="lprog"><div class="lrow"><b>${esc(o.n)}</b><span class="mut small">${o.groen} van ${o.total} geüpload${o.oranje ? ` · ${o.oranje} ingescand` : ''}</span></div><div class="pbar"><span class="groen" style="width:${o.groen / o.total * 100}%"></span><span class="oranje" style="width:${o.oranje / o.total * 100}%"></span><span class="rood" style="width:${o.rood / o.total * 100}%"></span></div></div>`).join('')}</section>` : '');
    $$('[data-lp]', body).forEach((b) => b.addEventListener('click', () => {
      const [pid, did, i] = b.dataset.lp.split('|'); const p = LIVE.others.get(pid); const d = p && (p.days || []).find((x) => x.id === did); const ph = d && d.photos[Number(i)]; if (!ph) return;
      modal(`<h2>${esc(p.name || '')}${ph.dp ? ' · ' + esc(ph.dp) : ''}</h2><div class="viewer"><img src="${esc(Store.assetUrl(ph.a))}" alt="Foto"></div>
        <div class="row" style="gap:8px;margin-top:8px"><span class="small mut grow">${ph.ck ? (ph.ck === 'in' ? 'Incheck · ' : 'Uitcheck · ') : ''}${ph.at ? esc(L.fmtTimestamp(ph.at)) : esc(L.fmtDateShort(d.date))}${ph.ad ? '<br>' + esc(ph.ad) : ''}${d.projects.length ? ' · ' + esc(d.projects.join(', ')) : ''}</span>${ph.g ? `<a class="btn sm" href="${esc(L.mapsUrl(ph.g))}" target="_blank" rel="noopener">${ic('pin')} Google Maps</a>` : '<span class="tiny mut">geen locatie</span>'}</div>
        <div class="acts"><button class="btn pri" data-close>Sluiten</button></div>`, { wide: true, noFocus: true });
    }));
  },
};
})();
