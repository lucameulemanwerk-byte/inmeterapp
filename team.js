/* Team-overzicht (met Supabase): voor meekijkers (aannemer) en voor inmeters.
   Alles van het hele team: wie is waar, incheck/uitcheck, elk project, elke DP en elke foto. */
{
'use strict';
const A = window.APP, S = window.Store;
const { $, $$, esc, ic, modal, pagehead, renderSync, VIEWS } = A;
const T = { wds: null, err: null, members: [], unsub: null };
const SVG = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">${d}</svg>`;
const I = {
  team: SVG('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3 3 0 0 1 0 6M18 14c2 .6 3 2.6 3 6"/>'),
  proj: SVG('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>'),
  foto: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>'),
  user: SVG('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'),
};
const CHECK = { in: 'Incheck', uit: 'Uitcheck' };

function start() {
  if (T.unsub || !window.CLOUD || !window.CLOUD.uid) return;
  T.unsub = window.CLOUD.teamWorkdays((rows, err) => { if (rows) T.wds = rows; T.err = err ? String(err.message || err) : null; rerender(); });
  window.CLOUD.members().then((ms) => { T.members = ms || []; rerender(); }).catch(() => {});
}
function rerender() { const h = (location.hash || '').replace(/^#/, ''); const v = h.startsWith('tp-') ? VIEWS.tproj : VIEWS[h] || (window.CLOUD && window.CLOUD.viewer && !h ? VIEWS.team : null); if (v && v.refresh && ['team', 'tfotos', 'tproj', 'tprojs'].includes(v.key)) v.refresh(); }

const member = (uid) => T.members.find((m) => m.user_id === uid);
const who = (w) => w.employee || (member(w.uid) || {}).name || 'Onbekend';
const pName = (id) => { const p = id && S.get('projects', id); return p ? p.name : ''; };
const rowProj = (r, w) => pName(r.projectId) || pName((S.get('tpcodes', L.normCode(r.code)) || {}).projectId) || w.projectName || pName(w.projectId) || '';
function photos(filter) {
  const out = [];
  for (const w of T.wds || []) for (const p of w.photos || []) if (!p.deleted && p.assetId && (!filter || filter(p, w))) out.push({ p, w });
  return out.sort((a, b) => (b.p.takenAt || 0) - (a.p.takenAt || 0));
}
const thumb = (x, i, set) => `<button class="tph" data-ph="${esc(set)}|${i}" aria-label="Foto bekijken"><img src="${esc(S.thumbUrl(x.p))}" alt="" loading="lazy" decoding="async">${x.p.check ? `<span class="ck-b ${x.p.check}">${CHECK[x.p.check]}</span>` : x.p.tpCode ? `<span>${esc(x.p.tpCode.split('-').pop())}</span>` : ''}</button>`;
const SETS = new Map();
function bindPhotos(root) {
  $$('[data-ph]', root).forEach((b) => b.addEventListener('click', () => { const [set, i] = b.dataset.ph.split('|'); const list = SETS.get(set); if (list) viewer(list, Number(i)); }));
}
function viewer(list, i) {
  const x = list[i]; if (!x) return; const { p, w } = x;
  const label = p.check ? CHECK[p.check] : L.catLabel(p.cat);
  const r = modal(`<div class="tview"><div class="tv-top"><b>${esc(who(w))}</b><span class="mut"> · ${esc(label)}${p.tpCode ? ' · ' + esc(p.tpCode) : ''}</span><span class="grow"></span><span class="mut small">${i + 1} / ${list.length}</span></div>
    <div class="viewer"><img src="${esc(S.assetUrl(p.assetId))}" alt="Foto"></div>
    <div class="small">${esc(L.fmtTimestamp(p.takenAt))}${(p.tpRow && rowProj(w.tpRows.find((r0) => r0.id === p.tpRow) || {}, w)) || w.projectName ? ' · ' + esc((p.tpRow && rowProj(w.tpRows.find((r0) => r0.id === p.tpRow) || {}, w)) || w.projectName) : ''}</div>
    ${p.addr ? `<div class="small mut">${esc(p.addr)}</div>` : ''}
    <div class="acts">${i > 0 ? '<button class="btn" id="tv-prev">‹ Vorige</button>' : ''}${i < list.length - 1 ? '<button class="btn" id="tv-next">Volgende ›</button>' : ''}<span class="grow"></span>${p.geo ? `<a class="btn" href="${esc(L.mapsUrl(p.geo))}" target="_blank" rel="noopener">${ic('pin')} Google Maps</a>` : ''}<button class="btn pri" data-close>Sluiten</button></div></div>`, { wide: true, noFocus: true });
  const pv = $('#tv-prev'), nx = $('#tv-next');
  if (pv) pv.addEventListener('click', () => { A.closeModal(null); viewer(list, i - 1); });
  if (nx) nx.addEventListener('click', () => { A.closeModal(null); viewer(list, i + 1); });
  return r;
}
function dayStatus(w) {
  const t = w.times || {};
  if (t.endWork || w.status === 'afgerond') return { k: 'klaar', txt: `Uitgecheckt ${t.endWork || ''}`.trim() };
  if (t.arriveSite) return { k: 'aan', txt: `Op locatie sinds ${t.arriveSite}` };
  if (t.departHome) return { k: 'weg', txt: `Onderweg sinds ${t.departHome}` };
  return { k: 'plan', txt: 'Werkdag gestart' };
}
const place = (w, k) => { const p = (w.photos || []).filter((x) => !x.deleted && x.check === k).pop(); return p ? ((p.addr || '').split(/[,·]/)[0].trim() || (p.geo ? 'locatie bekend' : '')) : ''; };
const lastGeo = (w) => { const g = (w.photos || []).filter((x) => !x.deleted && x.geo).sort((a, b) => (b.takenAt || 0) - (a.takenAt || 0))[0]; return g ? g.geo : null; };
const dpChip = (c) => { const t = S.get('tpcodes', c); const st = t ? L.dpState(t).key : 'groen'; return `<span class="ldp ${st === 'rood' ? 'rood' : 'groen'}">${esc(c)}</span>`; };
function projectsHtml() {
  const ps = A.projects().map((p) => ({ p, o: L.dpProgress(S.list('tpcodes').filter((c) => c.projectId === p.id)) })).filter((x) => x.o.total);
  if (!ps.length) return '<div class="calm-empty">Nog geen projecten met DP\'s.</div>';
  return ps.map(({ p, o }) => `<a class="tproj-li" href="#tp-${esc(p.id)}"><span class="grow"><b>${esc(p.name)}</b><span class="pbar"><span class="groen" style="width:${o.groen / o.total * 100}%"></span><span class="oranje" style="width:${o.oranje / o.total * 100}%"></span><span class="rood" style="width:${o.rood / o.total * 100}%"></span></span><small class="mut">${o.groen} geüpload · ${o.rood} open</small></span><span class="num">${o.groen}/${o.total}</span>${ic('right')}</a>`).join('');
}
const loading = () => (T.err ? `<div class="calm-empty">Laden mislukt: ${esc(T.err)}</div>` : '<div class="calm-empty">Gegevens van het team laden…</div>');

/* ---------- Overzicht ---------- */
// Project van een foto: bij een DP-foto het project van die DP, anders dat van de werkdag.
const photoProj = (p, w) => { const r = p.tpRow && (w.tpRows || []).find((x) => x.id === p.tpRow); const n = r ? rowProj(r, w) : ''; return n || (p.tpCode && pName((S.get('tpcodes', p.tpCode) || {}).projectId)) || A.dayProjects(w)[0] || 'Zonder project'; };
const fig = (n, l) => `<div class="fig"><b>${n}</b><span>${esc(l)}</span></div>`;
const bar = (o) => `<div class="pbar thin"><span class="groen" style="width:${o.total ? o.groen / o.total * 100 : 0}%"></span></div>`;
VIEWS.team = {
  key: 'team', range: 'vandaag',
  mount(el) {
    this.el = el; start();
    el.innerHTML = `<div class="ov"><header class="ov-h"><div><h1 id="ov-t">Vandaag</h1><p class="mut" id="ov-d"></p></div><div class="seg" id="tm-r"><button data-r="vandaag">Vandaag</button><button data-r="week">7 dagen</button></div></header><div id="tm-body"></div></div>`;
    $$('#tm-r button').forEach((b) => b.addEventListener('click', () => { this.range = b.dataset.r; this.refresh(); }));
    this.refresh();
    if (window.TOUR && !window.TOUR.done()) setTimeout(() => { if (location.hash === '#team' || !location.hash) window.TOUR.start(); }, 900);
  },
  refresh() {
    const body = $('#tm-body'); if (!body) return;
    const today = L.todayISO(), from = this.range === 'vandaag' ? today : L.addDays(today, -6);
    $$('#tm-r button').forEach((b) => b.classList.toggle('on', b.dataset.r === this.range));
    $('#ov-t').textContent = this.range === 'vandaag' ? 'Vandaag' : 'Afgelopen 7 dagen';
    $('#ov-d').textContent = this.range === 'vandaag' ? L.fmtDateLong(today).replace(/^./, (c) => c.toUpperCase()) : `${L.fmtDateShort(from)} t/m ${L.fmtDateShort(today)}`;
    if (!T.wds) { body.innerHTML = loading(); return; }
    const days = T.wds.filter((w) => w.date >= from && w.date <= today).sort((a, b) => b.date.localeCompare(a.date) || who(a).localeCompare(who(b)));
    const ph = photos((p, w) => days.includes(w));
    const codes = new Set(); for (const w of days) for (const r of w.tpRows || []) { const c = L.normCode(r.code); if (c) codes.add(c); }
    const onSite = days.filter((w) => w.date === today && (w.times || {}).arriveSite && !(w.times || {}).endWork).length;

    // Inmeters: één regel per werkdag
    const team = T.members.filter((m) => m.approved && m.role !== 'kijker');
    const idle = this.range === 'vandaag' ? team.filter((m) => !days.some((w) => w.uid === m.user_id)) : [];
    const rows = days.map((w) => {
      const t = w.times || {}; const c = L.computeDay(w); const pin = place(w, 'in'), pout = place(w, 'uit');
      const n = new Set((w.tpRows || []).map((r) => L.normCode(r.code)).filter(Boolean)).size;
      const st = t.endWork ? 'klaar' : t.arriveSite ? 'aan' : 'weg';
      return `<tr><td><span class="sdot ${st}"></span><b>${esc(who(w))}</b>${this.range === 'week' ? `<small>${esc(L.dayName(w.date).slice(0, 2))} ${esc(L.fmtDateShort(w.date).slice(0, 5))}</small>` : ''}</td>
        <td>${t.arriveSite ? `${esc(t.arriveSite)}${pin ? `<small>${esc(pin)}</small>` : ''}` : '<span class="mut">–</span>'}</td>
        <td>${t.endWork ? `${esc(t.endWork)}${pout ? `<small>${esc(pout)}</small>` : ''}` : t.arriveSite ? '<span class="live">bezig</span>' : '<span class="mut">–</span>'}</td>
        <td>${esc(A.dayProjects(w).join(', ') || '–')}<small>${L.pl(n, 'DP', "DP's")}${c.netWork ? ' · ' + esc(L.fmtDur(c.netWork)) + ' u' : ''}</small></td></tr>`;
    }).join('') + idle.map((m) => `<tr class="idle"><td><span class="sdot"></span><b>${esc(m.name || '')}</b></td><td colspan="3" class="mut">Nog niet ingecheckt</td></tr>`).join('');

    // Per project: voortgang + activiteit + foto's
    const byProj = new Map();
    for (const x of ph) { const k = photoProj(x.p, x.w); if (!byProj.has(k)) byProj.set(k, []); byProj.get(k).push(x); }
    const touched = new Map(); for (const w of days) for (const r of w.tpRows || []) { const c = L.normCode(r.code); if (!c) continue; const k = rowProj(r, w) || 'Zonder project'; if (!touched.has(k)) touched.set(k, new Set()); touched.get(k).add(c); }
    const projs = A.projects().map((p) => ({ p, o: L.dpProgress(S.list('tpcodes').filter((c) => c.projectId === p.id)) }))
      .filter((x) => x.o.total || byProj.has(x.p.name) || touched.has(x.p.name))
      .sort((a, b) => ((byProj.get(b.p.name) || []).length + (touched.get(b.p.name) || new Set()).size) - ((byProj.get(a.p.name) || []).length + (touched.get(a.p.name) || new Set()).size) || a.p.name.localeCompare(b.p.name));
    let n = 0;
    const projHtml = projs.map(({ p, o }) => {
      const list = byProj.get(p.name) || []; const set = 'p' + (n++); SETS.set(set, list);
      const dps = [...(touched.get(p.name) || [])].sort();
      return `<section class="pj"><a class="pj-h" href="#tp-${esc(p.id)}"><h2>${esc(p.name)}</h2><span class="pj-n"><b>${o.groen}</b>/${o.total} geüpload</span>${ic('right')}</a>${bar(o)}
        ${dps.length || list.length ? `<p class="pj-a">${dps.length ? `${L.pl(dps.length, 'DP', "DP's")} ${this.range === 'vandaag' ? 'vandaag' : 'deze week'}: ${dps.map(dpChip).join(' ')}` : 'Geen DP\'s in deze periode.'}</p>` : `<p class="pj-a mut">Geen activiteit in deze periode.</p>`}
        ${list.length ? `<div class="strip">${list.slice(0, 16).map((x, i) => thumb(x, i, set)).join('')}${list.length > 16 ? `<a class="tmore" href="#tp-${esc(p.id)}">+${list.length - 16}</a>` : ''}</div>` : ''}</section>`;
    }).join('');
    const loose = byProj.get('Zonder project') || []; SETS.set('z', loose);

    body.innerHTML = `<div class="figs">${fig(onSite, 'nu op locatie')}${fig(days.length, this.range === 'vandaag' ? 'werkdagen vandaag' : 'werkdagen')}${fig(codes.size, "DP's ingemeten")}${fig(ph.length, "foto's")}</div>
      <h2 class="sec">Inmeters</h2>
      ${rows ? `<div class="scroll"><table class="reg"><thead><tr><th>Inmeter</th><th>In</th><th>Uit</th><th>Project</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="mut">Nog geen inmeters in het team.</p>'}
      <h2 class="sec">Projecten</h2>
      ${projHtml || '<p class="mut">Nog geen projecten.</p>'}
      ${loose.length ? `<section class="pj"><div class="pj-h"><h2>Zonder project</h2></div><div class="strip">${loose.map((x, i) => thumb(x, i, 'z')).join('')}</div></section>` : ''}`;
    bindPhotos(body);
  },
};

/* ---------- Projecten ---------- */
VIEWS.tprojs = {
  key: 'tprojs',
  mount(el) { this.el = el; start(); el.innerHTML = '<div class="ov"><header class="ov-h"><div><h1>Projecten</h1><p class="mut">Voortgang per project. Tik voor alle DP\'s en foto\'s.</p></div></header><div id="tps-body"></div></div>'; this.refresh(); },
  refresh() {
    const b = $('#tps-body'); if (!b) return;
    const ps = A.projects().map((p) => ({ p, o: L.dpProgress(S.list('tpcodes').filter((c) => c.projectId === p.id)) }));
    b.innerHTML = ps.length ? ps.map(({ p, o }) => { const nph = photos((ph, w) => photoProj(ph, w) === p.name).length; return `<a class="pj pj-link" href="#tp-${esc(p.id)}"><div class="pj-h"><h2>${esc(p.name)}</h2><span class="pj-n"><b>${o.groen}</b>/${o.total} geüpload</span>${ic('right')}</div>${bar(o)}<p class="pj-a mut">${o.rood} open · ${L.pl(nph, 'foto', "foto's")}</p></a>`; }).join('') : '<p class="mut">Nog geen projecten.</p>';
  },
};
VIEWS.tproj = {
  key: 'tproj', filter: 'alle', q: '', open: new Set(),
  mount(el, pid) {
    this.el = el; this.pid = pid; start();
    const p = S.get('projects', pid);
    el.innerHTML = `<div class="ov"><a class="back" href="#tprojs">‹ Projecten</a><header class="ov-h"><div><h1>${esc(p ? p.name : 'Project')}</h1><p class="mut" id="tp-sum"></p></div></header><div id="tp-figs"></div>
      <div class="tp-tools"><div class="seg" id="tp-f"><button data-f="alle">Alle</button><button data-f="rood">Open</button><button data-f="groen">Geüpload</button></div><input id="tp-q" type="search" placeholder="Zoek DP-code" autocapitalize="characters"></div><div id="tp-list"></div></div>`;
    $$('#tp-f button').forEach((b) => b.addEventListener('click', () => { this.filter = b.dataset.f; this.refresh(); }));
    $('#tp-q').addEventListener('input', (e) => { this.q = e.target.value.trim().toUpperCase(); this.refresh(); });
    this.refresh();
  },
  refresh() {
    const list = $('#tp-list'); if (!list) return;
    $$('#tp-f button').forEach((b) => b.classList.toggle('on', b.dataset.f === this.filter));
    const all = S.list('tpcodes').filter((c) => c.projectId === this.pid).sort((a, b) => a.code.localeCompare(b.code));
    const o = L.dpProgress(all);
    $('#tp-sum').textContent = `${o.total} DP's`;
    $('#tp-figs').innerHTML = `<div class="figs">${fig(o.groen, 'geüpload')}${fig(o.rood, 'open')}${fig(o.total ? Math.round(o.groen / o.total * 100) + '%' : '–', 'klaar')}</div>${bar(o)}`;
    const info = new Map();
    for (const w of T.wds || []) for (const r of w.tpRows || []) { const c = L.normCode(r.code); if (!c) continue; const cur = info.get(c); if (!cur || w.date > cur.date) info.set(c, { date: w.date, who: who(w) }); }
    const rows = all.filter((c) => (this.filter === 'alle' || L.dpState(c).key === this.filter) && (!this.q || c.code.includes(this.q)));
    let n = 0;
    list.innerHTML = rows.length ? `<div class="dpl">${rows.map((c) => {
      const st = L.dpState(c).key; const inf = info.get(c.code);
      const ph = photos((p) => p.tpCode === c.code); const set = 'd' + (n++); SETS.set(set, ph);
      return `<div class="dpr"><div class="dpr-h"><span class="sdot ${st}"></span><b class="code">${esc(c.code)}</b><span class="st ${st}">${st === 'groen' ? 'Geüpload' : 'Open'}</span><span class="grow mut small">${inf ? `${esc(L.fmtDateShort(inf.date).slice(0, 5))} · ${esc(inf.who)}` : ''}</span>${c.geo ? `<a class="btn sm ic" href="${esc(L.mapsUrl(c.geo))}" target="_blank" rel="noopener" aria-label="Open in Google Maps">${ic('pin')}</a>` : ''}</div>
        ${ph.length ? `<div class="strip sm">${ph.map((x, i) => thumb(x, i, set)).join('')}</div>` : ''}</div>`;
    }).join('')}</div>` : '<p class="mut">Geen DP\'s in deze selectie.</p>';
    if (!T.wds) list.insertAdjacentHTML('afterbegin', loading());
    bindPhotos(list);
  },
};

/* ---------- Alle foto's ---------- */
VIEWS.tfotos = {
  key: 'tfotos', who: '', proj: '', kind: '',
  mount(el) {
    this.el = el; start();
    el.innerHTML = '<div class="ov"><header class="ov-h"><div><h1>Foto\'s</h1><p class="mut">Alle foto\'s van het team, nieuwste eerst</p></div></header><div class="tp-tools" id="tf-tools"></div><div id="tf-body"></div></div>';
    this.refresh();
  },
  refresh() {
    const body = $('#tf-body'); if (!body) return;
    if (!T.wds) { body.innerHTML = loading(); return; }
    const names = [...new Set(T.wds.map(who))].sort();
    $('#tf-tools').innerHTML = `<select id="tf-w"><option value="">Iedereen</option>${names.map((n) => `<option${n === this.who ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select id="tf-p"><option value="">Alle projecten</option>${A.projects().map((p) => `<option value="${esc(p.name)}"${p.name === this.proj ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <select id="tf-k"><option value="">Alle soorten</option><option value="in"${this.kind === 'in' ? ' selected' : ''}>Incheck</option><option value="tp"${this.kind === 'tp' ? ' selected' : ''}>DP-foto's</option><option value="uit"${this.kind === 'uit' ? ' selected' : ''}>Uitcheck</option></select>`;
    $('#tf-w').onchange = (e) => { this.who = e.target.value; this.refresh(); };
    $('#tf-p').onchange = (e) => { this.proj = e.target.value; this.refresh(); };
    $('#tf-k').onchange = (e) => { this.kind = e.target.value; this.refresh(); };
    const list = photos((p, w) => (!this.who || who(w) === this.who) && (!this.proj || A.dayProjects(w).includes(this.proj)) && (!this.kind || (this.kind === 'tp' ? p.cat === 'tp' : p.check === this.kind))).slice(0, 400);
    SETS.set('f', list);
    if (!list.length) { body.innerHTML = '<div class="calm-empty">Geen foto\'s gevonden.</div>'; return; }
    let html = '', day = '';
    list.forEach((x, i) => { const d = x.w.date; if (d !== day) { html += `${day ? '</div>' : ''}<h2 class="sec">${esc(L.fmtDateLong(d).replace(/^./, (c) => c.toUpperCase()))}</h2><div class="tgridph">`; day = d; } html += thumb(x, i, 'f'); });
    body.innerHTML = html + '</div>'; bindPhotos(body);
  },
};

/* ---------- Account (meekijker) ---------- */
VIEWS.account = {
  key: 'account',
  mount(el) {
    const C = window.CLOUD; if (!C || !C.uid) { el.innerHTML = '<div class="calm-empty">Niet ingelogd.</div>'; return; }
    el.innerHTML = `<div class="ov"><header class="ov-h"><div><h1>Account</h1></div></header><div class="panel"><div class="pb stack"><div><b>${esc(C.me.name || '')}</b><div class="mut">${esc(C.email)} · ${C.me.role === 'kijker' ? 'meekijker' : 'inmeter'}${C.me.admin ? ' · beheerder' : ''}</div></div>
      <p class="small mut">Je ziet live alle projecten, DP's, foto's, incheck en uitcheck van het team${C.portal ? ', en je chat met de inmeters. Op de website kijk je mee; inmeten, foto\'s en DP\'s doen de inmeters met de app' : '. Meekijkers kunnen niets wijzigen'}.</p>
      ${C.portal && C.me.role !== 'kijker' ? `<div class="alert">Je bent inmeter. Op de website zie je het kantooroverzicht. Registreren doe je in de app: <a href="${C.apkUrl}">download de Android-app</a></div>` : ''}
      ${C.roleSwitch()}
      <div class="row"><a class="btn" href="#hulp">Uitleg</a><button class="btn" id="ac-out">Uitloggen</button></div>${A.accountActions()}<p class="tiny mut" style="margin:0">InmeterApp 1.0 beta</p></div></div>${C.teams ? '<h2 class="set-h" style="margin-top:16px">Teams</h2><div id="teams-box" class="stack"><span class="mut">Teams laden…</span></div>' : ''}</div>`;
    C.bindRoleSwitch(el); A.bindAccountActions(el);
    const tb = $('#teams-box', el); if (tb) A.bindTeams(tb);
    $('#ac-out').addEventListener('click', () => C.signOut());
  },
};

/* ---------- Menu per rol ---------- */
function applyRole() {
  const C = window.CLOUD; if (!C || !C.uid) return;
  start();
  const live = $$('a[data-v="live"], a[href="#archief"][data-v="archief"]').filter((a) => a.closest('#tabbar'));
  if (C.viewer) {
    document.body.classList.add('viewer');
    $('#tabbar').innerHTML = `<a href="#team" data-v="team">${I.team}Overzicht</a><a href="#tprojs" data-v="tprojs">${I.proj}Projecten</a><a href="#tfotos" data-v="tfotos">${I.foto}Foto's</a><a href="#chat" data-v="chat" class="chat-link" hidden>${window.CHAT ? window.CHAT.icon : ''}Chat<i class="chat-badge" hidden></i></a><a href="#account" data-v="account">${I.user}Account</a>`;
    $('#tabbar').style.gridTemplateColumns = 'repeat(4,1fr)';
    $$('#side > a').forEach((a) => a.remove());
    $('#side .brand').insertAdjacentHTML('afterend', `<a href="#team" data-v="team">${I.team}Overzicht</a><a href="#tprojs" data-v="tprojs">${I.proj}Projecten</a><a href="#tfotos" data-v="tfotos">${I.foto}Foto's</a><a href="#chat" data-v="chat" class="chat-link" hidden>${window.CHAT ? window.CHAT.icon : ''}Chat<i class="chat-badge" hidden></i></a><a href="#account" data-v="account">${I.user}Account</a>`);
  } else {
    for (const a of live) { a.href = '#team'; a.dataset.v = 'team'; a.innerHTML = I.team + 'Team'; }
    const sl = $('#side a[data-v="live"]'); if (sl) { sl.href = '#team'; sl.dataset.v = 'team'; sl.style.display = ''; sl.innerHTML = I.team + 'Team-overzicht'; }
  }
}
window.TEAM = { applyRole, start, T };
}
