/* Weekrapport, maand, archief, projecten & DP-beheer, instellingen, exports */
{
'use strict';
const A = window.APP;
const { $, $$, esc, ic, MISS, dur, kmS, toast, modal, closeModal, confirmBox, saveFile, workdays, projects, projName, VIEWS, pagehead, renderSync, pdfLibs, kpi, statusBadge, dpBadge, codesHtml } = A;
const S = window.Store;
const clone = (o) => JSON.parse(JSON.stringify(o));

/* =====================================================================
   EXPORTS
   ===================================================================== */
async function exportExcel(days, filename, rates) {
  if (!window.XLSX) { try { await A.loadScript('lib/xlsx.full.min.js'); } catch (e) { await A.loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); } }
  const X = window.XLSX;
  const o = (m) => (m === null || m === undefined ? '' : L.fmtDur(m));
  const od = (m) => (m === null || m === undefined ? '' : Math.round(m / 60 * 100) / 100);
  days = days.slice().sort((a, b) => a.date.localeCompare(b.date));
  const rows = days.map((w) => {
    const c = L.computeDay(w), t = w.times || {}, k = L.isoWeek(w.date);
    return { Datum: L.fmtDateShort(w.date), Dag: L.dayName(w.date), Week: k.week, Project: projName(w), "DP's": c.tp.codes.join(', '), 'Vertrek thuis': t.departHome || '', 'Aankomst locatie': t.arriveSite || '', 'Einde werk': t.endWork || '', 'Vertrek locatie': t.departSite || '', 'Aankomst thuis': t.arriveHome || '', ...(c.pausesRegistered ? { 'Pauze (u:mm)': L.fmtDur(c.pauses) } : {}), 'Werkuren (u:mm)': o(c.netWork), 'Werkuren (dec.)': od(c.netWork), 'Reistijd (u:mm)': c.travelTotal === null ? '' : L.fmtDur(c.travelTotal), 'Reistijd (dec.)': od(c.travelTotal), 'Aanwezig (u:mm)': o(c.presence), Km: c.km === null ? '' : c.km, 'Aantal DP\'s': c.tp.uniqueCodes, Status: w.status === 'afgerond' ? 'afgerond' : 'open', Bijzonderheden: w.remarks || '' };
  });
  const tp = [];
  for (const w of days) for (const g of L.dpGroups(w, A.rowProjName(w))) for (const r of g.rows) tp.push({ Datum: L.fmtDateShort(w.date), Week: L.isoWeek(w.date).week, Project: g.project, 'DP-code': r.code, Status: L.DP_STATUS_TXT[r.status], Opmerking: r.note });
  const b = L.billing(days, rates || S.settings().rates);
  const a = b.agg;
  const sum = [['Samenvatting'], ['Gegenereerd', L.fmtTimestamp(Date.now())], ['Werkdagen', a.days], ['Werkuren (u:mm)', L.fmtDur(a.net)], ['Werkuren (dec.)', Math.round(a.net / 60 * 100) / 100], ['Reistijd (u:mm)', L.fmtDur(a.travel)], ['Km', a.km], ["DP's ingemeten", a.uniqueCodes], []];
  if (b.lines.length) { sum.push(['Specificatie (excl. btw)', 'Aantal', 'Tarief', 'Bedrag']); for (const l of b.lines) sum.push([l.label, Math.round(l.qty * 100) / 100, l.rate, l.amount]); sum.push(['Subtotaal', '', '', b.subtotal], [`Btw ${b.vatPct}%`, '', '', b.vat], ['Totaal', '', '', b.total]); }
  const wb = X.utils.book_new();
  const s1 = X.utils.json_to_sheet(rows.length ? rows : [{ Melding: 'Geen werkdagen' }]); s1['!cols'] = Object.keys(rows[0] || { a: 1 }).map((k) => ({ wch: Math.max(9, Math.min(26, k.length + 3)) }));
  X.utils.book_append_sheet(wb, s1, 'Weekrapport');
  X.utils.book_append_sheet(wb, X.utils.json_to_sheet(tp.length ? tp : [{ Melding: "Geen DP's" }]), "DP's");
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sum), 'Samenvatting');
  return saveFile(filename, new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })]));
}
async function zipReports(days) {
  await A.loadScript('lib/jszip.min.js');
  const zip = new window.JSZip(); let made = 0;
  for (const w0 of days) {
    const w = S.get('workdays', w0.id); let r = A.lastVersion(w.reports), blob;
    if (!r) {
      const nv = (w.lastV || 0) + 1; blob = await A.buildDayPdf(w, nv); const filename = `Dagrapport_${w.date}_v${nv}.pdf`;
      const localId = await S.putBlob(blob, filename); const nw = clone(w); nw.reports = nw.reports || [];
      nw.reports.push({ id: S.newId('r'), v: nv, createdAt: Date.now(), localId, assetId: null, filename, size: blob.size }); await S.save('workdays', w.id, nw); r = nw.reports[nw.reports.length - 1]; made++;
    } else blob = await S.getBlob(r);
    zip.file(r.filename, blob);
  }
  const out = await zip.generateAsync({ type: 'blob' });
  if (made) toast(`${made === 1 ? '1 ontbrekende PDF' : made + " ontbrekende PDF's"} aangemaakt en bewaard`);
  return saveFile(`Dagrapporten_${L.todayISO()}_${days.length}st.zip`, out);
}
async function periodPdf(kind, key, label, days, extra) {
  const { jsPDF, autoTable } = await pdfLibs();
  const cur = S.get('periods', key) || { kind, key, label, versions: [] };
  const v = (Math.max(0, cur.lastV || 0, ...(cur.versions || []).map((x) => x.v)) || 0) + 1;
  const st = S.settings();
  // Met een account zijn alle eigen werkdagen van die ene persoon: overal dezelfde naam (kop, dagregels en akkoordvak).
  const me = window.CLOUD && window.CLOUD.me && String(window.CLOUD.me.name || '').trim();
  const nameOf = me ? () => me : A.nameOf;
  const doc = await window.PDF.periodReport({ jsPDF, autoTable }, { kind, title: label, ...extra, days, projectName: projName, clientsOf: A.dayClients, rowName: A.rowProjName, nameOf, settings: { ...st, employee: [...new Set(days.map(nameOf).filter(Boolean))].join(', ') || st.employee }, rates: extra.showMoney ? st.rates : null, version: v, generatedAt: Date.now(), logo: await A.logoForPdf() });
  const blob = doc.output('blob');
  const filename = `${label.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_')}_v${v}.pdf`;
  const localId = await S.putBlob(blob, filename);
  const nd = clone(cur); nd.label = label; nd.kind = kind; nd.versions = nd.versions || [];
  nd.versions.push({ id: S.newId('r'), v, createdAt: Date.now(), localId, assetId: null, filename, size: blob.size, days: days.length, project: extra.projectLabel || '' });
  await S.save('periods', key, nd);
  toast(`${label} v${v} bewaard`); saveFile(filename, blob);
}
function versionsHtml(key) {
  const p = S.get('periods', key);
  const vs = (p && p.versions || []).slice().sort((a, b) => b.v - a.v);
  if (!vs.length) return '<div class="empty">Nog geen PDF gemaakt voor deze periode.</div>';
  return vs.map((r, i) => `<div class="ver">${ic('pdf')}<b>v${r.v}</b>${i === 0 ? '<span class="badge acc">nieuwste</span>' : ''}<span class="mut grow">${esc(L.fmtTimestamp(r.createdAt))} · ${L.pl(r.days, 'dag', 'dagen')}${r.project ? ' · ' + esc(r.project) : ''}${r.assetId ? '' : ' · lokaal'}</span>${r.assetId ? `<a class="btn sm" href="${esc(Store.assetUrl(r.assetId))}" target="_blank" rel="noopener">${ic('open')} Openen / printen</a>` : ''}<button class="btn sm" data-pdl="${esc(key)}|${esc(r.id)}">${ic('dl')} Downloaden</button><button class="btn sm ic danger" data-pdel="${esc(key)}|${esc(r.id)}" aria-label="PDF v${r.v} verwijderen" title="Verwijderen">${ic('trash')}</button></div>`).join('');
}
document.addEventListener('click', async (e) => {
  const d = e.target.closest('[data-pdel]');
  if (d) {
    const [key, id] = d.dataset.pdel.split('|'); const p = S.get('periods', key); const r = p && (p.versions || []).find((x) => x.id === id); if (!r) return;
    if (!(await confirmBox(`PDF v${r.v} verwijderen?`, `${r.filename} wordt definitief verwijderd. Dit kan niet ongedaan worden gemaakt. Een nieuwe versie krijgt een nieuw versienummer.`, 'Verwijderen', true))) return;
    const np = clone(p); np.versions = np.versions.filter((x) => x.id !== id); np.lastV = Math.max(np.lastV || 0, r.v);
    await S.save('periods', key, np); if (r.assetId) S.deleteAsset(r.assetId); toast(`PDF v${r.v} verwijderd`); A.rerender('data');
    return;
  }
  const b = e.target.closest('[data-pdl]'); if (!b) return;
  const [key, id] = b.dataset.pdl.split('|'); const p = S.get('periods', key); const r = p && p.versions.find((x) => x.id === id);
  if (r) { try { saveFile(r.filename, await S.getBlob(r)); } catch (err) { toast(err.message, true); } }
});
A.exportExcel = exportExcel;

/* =====================================================================
   WEEKRAPPORT
   ===================================================================== */
const tabs = (on) => `<div class="row" style="margin-bottom:12px"><a class="btn sm${on === 'week' ? ' pri' : ''}" href="#week">${ic('week')} Weekrapport</a><a class="btn sm${on === 'maand' ? ' pri' : ''}" href="#maand">${ic('cal')} Maandrapport</a></div>`;
function dayRows(list) {
  return list.map((w) => {
    const c = L.computeDay(w), t = w.times || {};
    return `<tr class="click" data-id="${esc(w.id)}"><td data-l="Datum"><b>${esc(L.dayName(w.date).slice(0, 2))}</b> ${esc(L.fmtDateShort(w.date).slice(0, 5))}</td><td data-l="Project">${esc(projName(w) || '—')}</td><td class="wide" data-l="DP's">${c.tp.codes.length ? codesHtml(c.tp.codes, 8) : '<span class="mut">—</span>'}</td>
      <td class="num" data-l="Vertrek">${esc(t.departHome || '–')}</td><td class="num" data-l="Aankomst">${esc(t.arriveSite || '–')}</td><td class="num" data-l="Einde">${esc(t.endWork || '–')}</td><td class="num" data-l="Thuis">${esc(t.arriveHome || '–')}</td>
      <td class="n" data-l="Werkuren"><b>${dur(c.netWork)}</b></td><td class="n" data-l="Reisuren">${dur(c.travelTotal, c.travelPartial)}</td><td class="n" data-l="Km">${c.km === null ? '–' : kmS(c.km)}</td><td class="n" data-l="DP's">${c.tp.uniqueCodes}</td><td data-l="Status">${statusBadge(w)}</td></tr>`;
  }).join('');
}
const WTH = '<thead><tr><th>Datum</th><th>Project</th><th>DP-codes</th><th>Vertrek</th><th>Aankomst</th><th>Einde</th><th>Thuis</th><th class="n">Werkuren</th><th class="n">Reisuren</th><th class="n">Km</th><th class="n">Aantal</th><th>Status</th></tr></thead>';
const wfoot = (a, label) => `<tfoot><tr><td colspan="7">${esc(label)}</td><td class="n">${L.fmtDur(a.net)}</td><td class="n">${L.fmtDur(a.travel)}</td><td class="n">${kmS(a.km)}</td><td class="n">${a.uniqueCodes}</td><td></td></tr></tfoot>`;
function specHtml(b) {
  if (!b.lines.length) return `<div class="empty">Stel je tarieven in bij <a href="#instellingen">Instellingen</a> om hier automatisch een factuurspecificatie te zien.</div>`;
  return `<table class="t spec"><thead><tr><th>Omschrijving</th><th class="n">Aantal</th><th class="n">Tarief</th><th class="n">Bedrag</th></tr></thead><tbody>${b.lines.map((l) => `<tr><td>${esc(l.label)}${l.note ? `<div class="tiny missing">${esc(l.note)}</div>` : ''}</td><td>${l.unit === 'uur' ? L.fmtDur(Math.round(l.qty * 60)) + ' u (' + L.fmtNum(l.qty, 2) + ')' : L.fmtNum(l.qty, l.qty % 1 ? 1 : 0) + ' ' + l.unit}</td><td>${L.fmtMoney(l.rate)}</td><td>${L.fmtMoney(l.amount)}</td></tr>`).join('')}
    <tr><td colspan="3">Subtotaal excl. btw</td><td>${L.fmtMoney(b.subtotal)}</td></tr><tr><td colspan="3">Btw ${b.vatPct}%</td><td>${L.fmtMoney(b.vat)}</td></tr><tr class="tot"><td colspan="3">Totaal incl. btw</td><td>${L.fmtMoney(b.total)}</td></tr></tbody></table>`;
}
// DP's per project over een periode
function dpByProject(days) {
  const per = new Map();
  for (const d of days) for (const g of L.dpGroups(d, A.rowProjName(d))) {
    const pn = g.project || 'Zonder project'; if (!per.has(pn)) per.set(pn, new Map());
    const m = per.get(pn);
    for (const r of g.rows) { const e = m.get(r.code) || { code: r.code, dates: [], status: 'geupload' }; e.dates.push(d.date.slice(8) + '-' + d.date.slice(5, 7)); if (r.status === 'geupload') e.status = 'geupload'; m.set(r.code, e); }
  }
  for (const m of per.values()) for (const e of m.values()) { const t = S.get('tpcodes', e.code); if (t && L.dpState(t).key === 'groen') e.status = 'geupload'; }
  return [...per.entries()].map(([project, m]) => ({ project, list: [...m.values()].sort((a, b) => a.code.localeCompare(b.code)) }));
}
function dpTable(days) {
  const groups = dpByProject(days);
  if (!groups.length) return '<div class="empty">Geen DP\'s in deze periode.</div>';
  return `<table class="t"><thead><tr><th>DP-code</th><th>Datum</th></tr></thead><tbody>${groups.map((g) => `<tr><td colspan="2" class="b small" style="background:var(--panel2)">${esc(g.project)} · ${L.pl(g.list.length, 'DP', "DP's")} ingemeten</td></tr>${g.list.map((e) => `<tr><td class="code">${esc(e.code)}</td><td class="small num">${esc(e.dates.join(', '))}</td></tr>`).join('')}`).join('')}</tbody></table>`;
}
VIEWS.week = {
  sel: null, proj: '', money: true,
  mount(el) { this.el = el; if (!this.sel) { const k = L.isoWeek(L.todayISO()); this.sel = { week: k.week, weekYear: k.weekYear }; } this.refresh(); },
  refresh() {
    const el = this.el; if (!el || !el.isConnected) return;
    const { week, weekYear } = this.sel;
    const mon = L.mondayOfIsoWeek(week, weekYear), sun = L.addDays(mon, 6);
    const selIds = PROJPICK.get();
    const allW = PROJPICK.scope(workdays().filter((w) => L.inWeek(w, week, weekYear)), selIds);
    const list = allW.slice().sort((a, b) => a.date.localeCompare(b.date));
    const a = L.aggregate(list), st = S.settings(), b = L.billing(list, st.rates);
    const p = selIds.length === 1 ? S.get('projects', selIds[0]) : null, selLab = selIds.length ? PROJPICK.label(selIds) : '';
    const key = `week-${weekYear}-${String(week).padStart(2, '0')}`;
    const groups = dpByProject(list);
    el.innerHTML = pagehead('Weekrapport', `Overzicht voor de aannemer en bijlage bij je factuur · ${esc(L.fmtDateShort(mon))} t/m ${esc(L.fmtDateShort(sun))}`,
      `<button class="btn sm" id="wk-xls"${list.length ? '' : ' disabled'}>${ic('xls')} Excel</button><button class="btn sm pri" id="wk-pdf"${list.length ? '' : ' disabled'}>${ic('pdf')} Weekrapport PDF</button>`) + tabs('week') +
      `<div class="panel" style="margin-bottom:12px"><div class="pb row"><div class="pager"><button class="btn ic" id="wk-prev" aria-label="Vorige week">${ic('left')}</button><b>Week ${week} · ${weekYear}</b><button class="btn ic" id="wk-next" aria-label="Volgende week">${ic('right')}</button></div><button class="btn sm" id="wk-now">Deze week</button>${PROJPICK.html('wk-pp')}<span class="grow"></span>
        <label class="chk"><input type="checkbox" id="wk-money"${this.money ? ' checked' : ''}> Bedragen op PDF</label></div></div>
      <div class="kpis">${kpi('Werkdagen', String(a.days), '', `${a.completed} afgerond`, true)}${kpi('Werkuren', L.fmtDur(a.net), 'u', 'excl. pauzes')}${kpi('Reisuren', L.fmtDur(a.travel), 'u', '&nbsp;')}${kpi('Totaal uren', L.fmtDur(a.net + a.travel), 'u', 'werk + reizen')}${kpi('Gereden kilometers', kmS(a.km), 'km', '&nbsp;')}${kpi("DP's ingemeten", String(a.uniqueCodes), '', groups.length ? `${L.pl(groups.length, 'project', 'projecten')}` : '&nbsp;')}${b.lines.length ? kpi('Totaal excl. btw', L.fmtMoney(b.subtotal), '', 'eigen tarieven') : ''}</div>
      <div class="panel" style="margin-bottom:12px"><div class="ph"><h2>Dagregistratie${selLab ? ' · ' + esc(selLab) : ''}</h2></div><div class="pb flush scroll"><table class="t stk">${WTH}<tbody>${dayRows(list) || '<tr><td colspan="12"><div class="empty">Geen werkdagen in deze week.</div></td></tr>'}</tbody>${list.length ? wfoot(a, `Totaal week ${week}`) : ''}</table></div></div>
      <div class="cols c2"><div class="panel"><div class="ph"><h2>Ingemeten DP's per project</h2><a class="btn sm" href="#kaart">DP-kaart</a></div><div class="pb flush scroll">${dpTable(list)}</div></div>
      <div class="stack"><div class="panel"><div class="ph"><h2>Factuurspecificatie</h2><a class="btn sm" href="#instellingen">Tarieven</a></div><div class="pb flush">${specHtml(b)}</div></div>
      <div class="panel"><div class="ph"><h2>Gemaakte weekrapporten</h2></div><div class="pb flush">${versionsHtml(key)}</div></div></div></div>`;
    renderSync();
    const go = (n) => { let w = week + n, y = weekYear; if (w < 1) { y--; w = L.weeksInYear(y); } else if (w > L.weeksInYear(y)) { y++; w = 1; } this.sel = { week: w, weekYear: y }; this.refresh(); };
    $('#wk-prev').addEventListener('click', () => go(-1)); $('#wk-next').addEventListener('click', () => go(1));
    $('#wk-now').addEventListener('click', () => { const k = L.isoWeek(L.todayISO()); this.sel = { week: k.week, weekYear: k.weekYear }; this.refresh(); });
    $('#wk-money').addEventListener('change', (e) => { this.money = e.target.checked; });
    PROJPICK.bind(el, 'wk-pp', () => this.refresh());
    $$('tr.click', el).forEach((tr) => tr.addEventListener('click', () => { location.hash = 'dag-' + tr.dataset.id; }));
    $('#wk-pdf').addEventListener('click', async (e) => { const bt = e.currentTarget; bt.disabled = true; try { await periodPdf('week', key, `Weekrapport week ${week} ${weekYear}${p ? ' ' + p.name : ''}`, list, { subtitle: `${L.fmtDateShort(mon)} t/m ${L.fmtDateShort(sun)}`, headerRight: `Weekrapport · week ${week} ${weekYear}`, monday: mon, showMoney: this.money, ...(p ? { project: p } : {}) }); } catch (err) { toast('PDF mislukt: ' + err.message, true); } bt.disabled = false; });
    $('#wk-xls').addEventListener('click', () => exportExcel(list, `Weekrapport_${weekYear}-W${String(week).padStart(2, '0')}${p ? '_' + p.name.replace(/\W+/g, '') : ''}.xlsx`).catch((err) => toast(err.message, true)));
  },
};

/* =====================================================================
   MAAND
   ===================================================================== */
VIEWS.maand = {
  sel: null, money: true,
  mount(el) { this.el = el; if (!this.sel) { const t = L.todayISO(); this.sel = { y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) }; } this.refresh(); },
  refresh() {
    const el = this.el; if (!el || !el.isConnected) return;
    const { y, m } = this.sel;
    const selIds = PROJPICK.get(), p = selIds.length === 1 ? S.get('projects', selIds[0]) : null;
    const list = PROJPICK.scope(workdays().filter((w) => L.inMonth(w, y, m)), selIds).sort((a, b) => a.date.localeCompare(b.date));
    const a = L.aggregate(list);
    const key = `month-${y}-${String(m).padStart(2, '0')}`, label = `Maandrapport ${L.monthName(m)} ${y}`;
    const mFrom = `${y}-${String(m).padStart(2, '0')}-01`, mTo = `${y}-${String(m).padStart(2, '0')}-31`, b = L.billing(list, S.settings().rates);
    const weeks = new Map(); for (const w of list) { const k = L.isoWeek(w.date); const kk = `${k.weekYear}-${k.week}`; if (!weeks.has(kk)) weeks.set(kk, { k, d: [] }); weeks.get(kk).d.push(w); }
    el.innerHTML = pagehead('Maandrapport', 'Automatisch samengesteld uit alle werkdagen van de maand', `<button class="btn sm" id="mo-xls"${list.length ? '' : ' disabled'}>${ic('xls')} Excel</button><button class="btn sm pri" id="mo-pdf"${list.length ? '' : ' disabled'}>${ic('pdf')} Maandrapport PDF</button>`) + tabs('maand') +
      `<div class="panel" style="margin-bottom:12px"><div class="pb row"><div class="pager"><button class="btn ic" id="mo-prev" aria-label="Vorige maand">${ic('left')}</button><b>${esc(L.monthName(m).replace(/^./, (c) => c.toUpperCase()))} ${y}</b><button class="btn ic" id="mo-next" aria-label="Volgende maand">${ic('right')}</button></div>${PROJPICK.html('mo-pp')}<span class="grow"></span><label class="chk"><input type="checkbox" id="mo-money"${this.money ? ' checked' : ''}> Bedragen op PDF</label></div></div>
      <div class="kpis">${kpi('Werkdagen', String(a.days), '', `${a.completed} afgerond`, true)}${kpi('Werkuren', L.fmtDur(a.net), 'u', 'excl. pauzes')}${kpi('Reisuren', L.fmtDur(a.travel), 'u', '&nbsp;')}${kpi('Totaal uren', L.fmtDur(a.net + a.travel), 'u', 'werk + reizen')}${kpi('Gereden kilometers', kmS(a.km), 'km', '&nbsp;')}${kpi("DP's ingemeten", String(a.uniqueCodes), '', '&nbsp;')}${b.lines.length ? kpi('Totaal excl. btw', L.fmtMoney(b.subtotal), '', '&nbsp;') : ''}</div>
      <div class="panel" style="margin-bottom:12px"><div class="ph"><h2>Per week</h2></div><div class="pb flush scroll"><table class="t"><thead><tr><th>Week</th><th class="n">Dagen</th><th class="n">Werkuren</th><th class="n">Reisuren</th><th class="n">Km</th><th class="n">DP's</th><th></th></tr></thead><tbody>${[...weeks.values()].map(({ k, d }) => { const c = L.aggregate(d); return `<tr><td class="b">Week ${k.week}</td><td class="n">${c.days}</td><td class="n">${L.fmtDur(c.net)}</td><td class="n">${L.fmtDur(c.travel)}</td><td class="n">${kmS(c.km)}</td><td class="n">${c.uniqueCodes}</td><td><button class="btn sm" data-wk="${k.week}-${k.weekYear}">Weekrapport</button></td></tr>`; }).join('') || '<tr><td colspan="7"><div class="empty">Geen werkdagen.</div></td></tr>'}</tbody></table></div></div>
      <div class="panel" style="margin-bottom:12px"><div class="ph"><h2>Werkdagen</h2></div><div class="pb flush scroll"><table class="t stk">${WTH}<tbody>${dayRows(list)}</tbody>${list.length ? wfoot(a, 'Totaal maand') : ''}</table></div></div>
      <div class="panel" style="margin-bottom:12px"><div class="ph"><h2>Ingemeten DP's per project</h2></div><div class="pb flush scroll">${dpTable(list)}</div></div>
      <div class="cols c2"><div class="panel"><div class="ph"><h2>Factuurspecificatie</h2></div><div class="pb flush">${specHtml(b)}</div></div><div class="panel"><div class="ph"><h2>Gemaakte maandrapporten</h2></div><div class="pb flush">${versionsHtml(key)}</div></div></div>`;
    renderSync();
    const go = (n) => { let mm = m + n, yy = y; if (mm < 1) { mm = 12; yy--; } if (mm > 12) { mm = 1; yy++; } this.sel = { y: yy, m: mm }; this.refresh(); };
    $('#mo-prev').addEventListener('click', () => go(-1)); $('#mo-next').addEventListener('click', () => go(1));
    $('#mo-money').addEventListener('change', (e) => { this.money = e.target.checked; });
    PROJPICK.bind(el, 'mo-pp', () => this.refresh());
    $$('tr.click', el).forEach((tr) => tr.addEventListener('click', () => { location.hash = 'dag-' + tr.dataset.id; }));
    $$('[data-wk]', el).forEach((bt) => bt.addEventListener('click', () => { const [w, yy] = bt.dataset.wk.split('-').map(Number); VIEWS.week.sel = { week: w, weekYear: yy }; location.hash = 'week'; }));
    $('#mo-pdf').addEventListener('click', async (e) => { const bt = e.currentTarget; bt.disabled = true; try { await periodPdf('month', key, label, list, { subtitle: `${L.pl(list.length, 'werkdag', 'werkdagen')}`, headerRight: label, showMoney: this.money, ...(p ? { project: p } : {}) }); } catch (err) { toast('PDF mislukt: ' + err.message, true); } bt.disabled = false; });
    $('#mo-xls').addEventListener('click', () => exportExcel(list, `Maand_${y}-${String(m).padStart(2, '0')}.xlsx`).catch((err) => toast(err.message, true)));
  },
};

/* =====================================================================
   ARCHIEF
   ===================================================================== */
VIEWS.archief = {
  f: { q: '', year: '', month: '', week: '', date: '', project: '', village: '', code: '', status: '' }, sel: new Set(), trash: false,
  mount(el) {
    this.el = el; const f = this.f; const all = workdays();
    const years = [...new Set(all.map((w) => w.date.slice(0, 4)))].sort().reverse();
    const villages = [...new Set(all.map((w) => w.village).filter(Boolean))].sort();
    el.innerHTML = pagehead('Werkarchief', 'Alle werkdagen, rapporten en foto\'s. Er wordt nooit automatisch iets verwijderd.', `<button class="btn sm" id="ar-trash">${ic('trash')} Prullenbak</button>`) +
      `<div class="panel" style="margin-bottom:12px"><div class="pb"><div class="filters">
        <div style="grid-column:span 2"><label for="fa-q">Zoeken</label><input id="fa-q" type="search" placeholder="DP-code, project, opmerking…" value="${esc(f.q)}"></div>
        <div><label for="fa-year">Jaar</label><select id="fa-year"><option value="">Alle</option>${years.map((y) => `<option${y === f.year ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
        <div><label for="fa-month">Maand</label><select id="fa-month"><option value="">Alle</option>${L.MAANDEN.map((m, i) => `<option value="${i + 1}"${String(i + 1) === f.month ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
        <div><label for="fa-week">Week</label><input id="fa-week" inputmode="numeric" value="${esc(f.week)}"></div>
        <div><label for="fa-date">Datum</label><input id="fa-date" type="date" value="${esc(f.date)}"></div>
        <div><label>Projecten</label>${PROJPICK.html('fa-pp')}</div>

        <div><label for="fa-code">DP-code</label><input id="fa-code" list="fa-codes" value="${esc(f.code)}" autocapitalize="characters"><datalist id="fa-codes">${S.list('tpcodes').map((c) => `<option value="${esc(c.code)}">`).join('')}</datalist></div>
        <div><label for="fa-status">Status</label><select id="fa-status"><option value="">Alle</option><option value="afgerond"${f.status === 'afgerond' ? ' selected' : ''}>Afgerond</option><option value="concept"${f.status === 'concept' ? ' selected' : ''}>Open</option></select></div>
      </div></div></div>
      <div class="panel"><div class="ph" id="bulk"></div><div class="pb flush scroll" id="ar-res"></div></div>`;
    renderSync();
    const map = { 'fa-q': 'q', 'fa-year': 'year', 'fa-month': 'month', 'fa-week': 'week', 'fa-date': 'date', 'fa-code': 'code', 'fa-status': 'status' };
    for (const [id, k] of Object.entries(map)) $('#' + id).addEventListener('input', (e) => { f[k] = e.target.value.trim(); this.refresh(); });
    PROJPICK.bind(el, 'fa-pp', () => this.refresh());
    $('#ar-trash').addEventListener('click', () => { this.trash = !this.trash; this.refresh(); });
    this.refresh();
  },
  filtered() {
    const f = this.f, q = f.q.toLowerCase(), code = L.normCode(f.code);
    const want = new Set(PROJPICK.get());
    return workdays().filter((w) => {
      if (f.year && !w.date.startsWith(f.year)) return false;
      if (f.month && Number(w.date.slice(5, 7)) !== Number(f.month)) return false;
      if (f.week && L.isoWeek(w.date).week !== Number(f.week)) return false;
      if (f.date && w.date !== f.date) return false;
      if (want.size && ![...PROJPICK.dayIds(w)].some((id) => want.has(id))) return false;
      if (f.village && w.village !== f.village) return false;
      if (f.status && (f.status === 'afgerond') !== (w.status === 'afgerond')) return false;
      if (code && !(w.tpRows || []).some((r) => L.normCode(r.code).includes(code))) return false;
      if (q && ![w.regNo, projName(w), w.village, w.remarks, w.endNotes, w.arrivalNotes, ...(w.tpRows || []).flatMap((r) => [r.code, r.area, r.street, r.note, r.workType])].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  },
  refresh() {
    const el = this.el; if (!el || !el.isConnected || !$('#ar-res')) return;
    if (this.trash) return this.renderTrash();
    $('#ar-trash').innerHTML = `${ic('trash')} Prullenbak`;
    const list = this.filtered();
    for (const id of [...this.sel]) if (!list.some((w) => w.id === id)) this.sel.delete(id);
    const a = L.aggregate(list), n = this.sel.size;
    $('#bulk').innerHTML = `<label class="chk"><input type="checkbox" id="sel-all"${n && n === list.length ? ' checked' : ''}> ${n ? n + ' geselecteerd' : 'Alles'}</label><h2>${L.pl(list.length, 'werkdag', 'werkdagen')} · ${L.fmtDur(a.net)} u werkuren · ${kmS(a.km)} km · ${L.pl(a.uniqueCodes, "DP", "DP's")}</h2>
      <button class="btn sm" id="bk-xls"${list.length ? '' : ' disabled'}>${ic('xls')} Excel ${n ? '(selectie)' : ''}</button><button class="btn sm" id="bk-zip"${n ? '' : ' disabled'}>${ic('dl')} PDF's als ZIP</button>`;
    $('#ar-res').innerHTML = list.length ? `<table class="t stk"><thead><tr><th></th><th>Datum</th><th class="n">Wk</th><th>Project</th><th>DP-codes</th><th class="n">Werkuren</th><th class="n">Km</th><th class="n">DP's</th><th class="n">Foto's</th><th>PDF</th><th>Status</th></tr></thead><tbody>
      ${list.map((w) => { const c = L.computeDay(w); const lv = A.lastVersion(w.reports); return `<tr class="click" data-id="${esc(w.id)}"><td><input type="checkbox" data-sel="${esc(w.id)}"${this.sel.has(w.id) ? ' checked' : ''} aria-label="Selecteer"></td><td data-l="Datum"><b>${esc(L.fmtDateShort(w.date))}</b> <span class="mut tiny">${esc(L.dayName(w.date).slice(0, 2))}</span></td><td class="n" data-l="Week">${L.isoWeek(w.date).week}</td><td data-l="Project">${esc(projName(w) || '—')}</td><td class="wide" data-l="DP-codes">${c.tp.codes.length ? codesHtml(c.tp.codes, 5) : '—'}</td><td class="n" data-l="Werkuren"><b>${dur(c.netWork)}</b></td><td class="n" data-l="Km">${c.km === null ? '–' : kmS(c.km)}</td><td class="n" data-l="DP's">${c.tp.uniqueCodes}</td><td class="n" data-l="Foto's">${(w.photos || []).filter((p) => !p.deleted).length}</td><td data-l="PDF">${lv ? `<span class="badge acc">v${lv.v}</span>` : '<span class="mut">—</span>'}</td><td data-l="Status">${statusBadge(w)}</td></tr>`; }).join('')}
      </tbody></table>` : '<div class="empty">Geen werkdagen gevonden met deze filters.</div>';
    $$('tr.click', el).forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('input')) return; location.hash = 'dag-' + tr.dataset.id; }));
    $$('[data-sel]', el).forEach((cb) => cb.addEventListener('change', () => { if (cb.checked) this.sel.add(cb.dataset.sel); else this.sel.delete(cb.dataset.sel); this.refresh(); }));
    $('#sel-all').addEventListener('change', (e) => { if (e.target.checked) list.forEach((w) => this.sel.add(w.id)); else this.sel.clear(); this.refresh(); });
    $('#bk-xls').addEventListener('click', () => exportExcel(n ? list.filter((w) => this.sel.has(w.id)) : list, `InmeterApp_${L.todayISO()}.xlsx`).catch((e) => toast(e.message, true)));
    $('#bk-zip').addEventListener('click', async (e) => { const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spin"></span> bezig…'; try { await zipReports(list.filter((w) => this.sel.has(w.id))); } catch (err) { toast('ZIP mislukt: ' + err.message, true); } this.refresh(); });
  },
  renderTrash() {
    $('#ar-trash').innerHTML = 'Terug naar archief';
    $('#bulk').innerHTML = '<h2>Prullenbak</h2>';
    const del = S.list('workdays').filter((w) => w.deleted).sort((a, b) => b.date.localeCompare(a.date));
    const phs = []; for (const w of S.list('workdays')) for (const p of w.photos || []) if (p.deleted) phs.push({ w, p });
    $('#ar-res').innerHTML = `<div class="li b">Werkdagen (${del.length})</div>${del.map((w) => `<div class="li"><span class="grow">${esc(L.fmtDateShort(w.date))} · ${esc(projName(w) || '—')}</span><button class="btn sm" data-restore="${esc(w.id)}">Terugzetten</button></div>`).join('')}
      <div class="li b">Foto's (${phs.length})</div>${phs.map(({ w, p }) => `<div class="li"><span class="grow">${esc(L.catLabel(p.cat))} · ${esc(p.name || '')} <span class="mut">${esc(L.fmtDateShort(w.date))}</span></span><button class="btn sm" data-prest="${esc(w.id)}|${esc(p.id)}">Herstellen</button><button class="btn sm danger" data-ppurge="${esc(w.id)}|${esc(p.id)}">Definitief verwijderen</button></div>`).join('')}`;
    $$('[data-restore]').forEach((b) => b.addEventListener('click', async () => { const w = clone(S.get('workdays', b.dataset.restore)); delete w.deleted; delete w.deletedAt; await S.save('workdays', w.id, w); toast('Werkdag teruggezet'); }));
    const act = async (val, purge) => {
      const [wid, pid] = val.split('|'); const w = clone(S.get('workdays', wid)); const p = w.photos.find((x) => x.id === pid);
      if (purge) { if (!(await confirmBox('Foto definitief verwijderen?', 'Het origineel wordt permanent verwijderd en kan niet worden hersteld. Eerder gemaakte PDF\'s blijven ongewijzigd.', 'Definitief verwijderen', true))) return; if (p.assetId) await S.deleteAsset(p.assetId); w.photos = w.photos.filter((x) => x.id !== pid); }
      else { delete p.deleted; delete p.deletedAt; }
      await S.save('workdays', wid, w); toast(purge ? 'Definitief verwijderd' : 'Foto hersteld');
    };
    $$('[data-prest]').forEach((b) => b.addEventListener('click', () => act(b.dataset.prest, false)));
    $$('[data-ppurge]').forEach((b) => b.addEventListener('click', () => act(b.dataset.ppurge, true)));
  },
};

/* =====================================================================
   PROJECTEN & DP-BEHEER
   ===================================================================== */
async function editProject(p) {
  const isNew = !p; p = p ? clone(p) : { name: '', village: '', prefixes: '', client: '', workorder: '', notes: '' };
  const r = modal(`<h2>${isNew ? 'Nieuw project' : 'Project bewerken'}</h2>
    <div class="fg"><div><label for="pj-name">Projectnaam *</label><input id="pj-name" value="${esc(p.name)}" placeholder="bijv. Oudega"></div><div><label for="pj-pre">DP-voorvoegsel</label><input id="pj-pre" value="${esc(p.prefixes || '')}" placeholder="bijv. OUD" autocapitalize="characters"></div></div>
    <div class="fg"><div><label for="pj-vil">Dorp / gebied</label><input id="pj-vil" value="${esc(p.village || '')}"></div><div><label for="pj-cl">Aannemer / opdrachtgever</label><input id="pj-cl" value="${esc(p.client || '')}"></div><div><label for="pj-wo">Project- of werkordernummer</label><input id="pj-wo" value="${esc(p.workorder || '')}"></div></div>
    <div><label for="pj-notes">Notities</label><textarea id="pj-notes" rows="2">${esc(p.notes || '')}</textarea></div>
    <div class="tiny mut">DP-codes die met het voorvoegsel beginnen (bijv. OUD-AAB-ODP004) worden automatisch aan dit project gekoppeld.</div><div id="pj-warn"></div>
    <div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="pj-ok">Opslaan</button></div>`);
  let saved = null;
  $('#pj-ok').addEventListener('click', async () => {
    const name = $('#pj-name').value.trim(); if (!name) { $('#pj-warn').innerHTML = '<div class="alert err">Vul een projectnaam in.</div>'; return; }
    const dup = projects().find((x) => x.name.toLowerCase() === name.toLowerCase() && x.id !== p.id);
    if (dup) { $('#pj-warn').innerHTML = `<div class="alert err">Project "${esc(dup.name)}" bestaat al.</div>`; return; }
    const id = p.id || S.newId('p');
    saved = await S.save('projects', id, { ...p, id, name, prefixes: $('#pj-pre').value.trim().toUpperCase(), village: $('#pj-vil').value.trim(), client: $('#pj-cl').value.trim(), workorder: $('#pj-wo').value.trim(), notes: $('#pj-notes').value.trim() });
    for (const c of S.list('tpcodes')) if (!c.projectId) { const pr = A.projectForCode(c.code); if (pr && pr.id === id) await S.save('tpcodes', c.code, { ...c, projectId: id }); }
    closeModal(true); toast('Project opgeslagen');
  });
  await r; return saved;
}
A.editProject = editProject;
function codeHistory(code) { const out = []; for (const w of workdays()) for (const r of w.tpRows || []) if (L.normCode(r.code) === code) out.push({ w, r }); return out.sort((a, b) => b.w.date.localeCompare(a.w.date)); }
async function editCode(code, projectId) {
  const c = code ? clone(S.get('tpcodes', code)) : { code: '', projectId: projectId || '', area: '', street: '', workType: '', notes: '' };
  const hist = code ? codeHistory(code) : [];
  const r = modal(`<h2>${code ? esc(code) : 'DP-code toevoegen'}</h2>
    ${code ? '' : `<div><label for="tc-code">DP-code *</label><input id="tc-code" placeholder="OUD-AAB-ODP004" autocapitalize="characters"></div>`}
    <div class="fg"><div><label for="tc-proj">Project</label><select id="tc-proj"><option value="">Geen</option>${projects().map((p) => `<option value="${esc(p.id)}"${p.id === c.projectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div></div>
    <div><label for="tc-notes">Notities</label><textarea id="tc-notes" rows="2">${esc(c.notes || '')}</textarea></div><div id="tc-warn"></div>
    ${code ? `<div><div class="lbl">Meetgeschiedenis</div>${hist.length ? `<table class="t"><tbody>${hist.map(({ w, r: row }) => `<tr class="click" data-go="${esc(w.id)}"><td class="num">${esc(L.fmtDateShort(w.date))}</td><td>${L.dpRowStatus(row) === 'geupload' ? '<span class="badge ok">geüpload</span>' : '<span class="badge warn">ingescand</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="tiny mut">Nog niet ingemeten.</div>'}</div>` : ''}
    <div class="acts">${code && !hist.length ? '<button class="btn danger" id="tc-del">Verwijderen</button>' : ''}<span class="grow"></span><button class="btn" data-close>Sluiten</button><button class="btn pri" id="tc-ok">Opslaan</button></div>`, { noFocus: !!code });
  $$('[data-go]', $('#modal')).forEach((tr) => tr.addEventListener('click', () => { closeModal(null); location.hash = 'dag-' + tr.dataset.go; }));
  $('#tc-ok').addEventListener('click', async () => {
    let id = code;
    if (!code) { id = L.normCode($('#tc-code').value); if (!id || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(id)) { $('#tc-warn').innerHTML = '<div class="alert err">Vul een geldige DP-code in.</div>'; return; } if (S.get('tpcodes', id)) { $('#tc-warn').innerHTML = `<div class="alert err">${esc(id)} bestaat al.</div>`; return; } }
    await S.save('tpcodes', id, { ...c, code: id, projectId: $('#tc-proj').value || null, notes: $('#tc-notes').value.trim() });
    closeModal(true); toast('DP-code opgeslagen');
  });
  const del = $('#tc-del');
  if (del) del.addEventListener('click', async () => { closeModal(null); if (await confirmBox('DP-code verwijderen?', `${code} wordt uit de lijst verwijderd. De code komt in geen enkele werkdag voor.`, 'Verwijderen', true)) { await S.remove('tpcodes', code); toast('Verwijderd'); } });
  return r;
}
VIEWS.projecten = {
  sel: null, q: '',
  mount(el) {
    this.el = el;
    el.innerHTML = pagehead('Projecten & DP\'s', 'Elk project heeft een eigen DP-voorvoegsel. Bekende DP-codes zijn op de werkdag met één tik te kiezen.', `<button class="btn sm" id="pj-dps">${ic('grid')} DP's toevoegen</button><button class="btn sm pri" id="pj-new">${ic('plus')} Project</button>`) +
      `<div class="cols c21"><div class="stack"><div class="panel"><div class="ph"><h2>Projecten</h2></div><div class="pb flush scroll" id="pj-list"></div></div><div id="pj-detail"></div></div>
      <div class="panel"><div class="ph"><h2>Zoek DP-code</h2></div><div class="pb"><input id="tp-q" type="search" value="${esc(this.q)}" placeholder="bijv. ODP004" autocapitalize="characters"></div><div class="pb flush" id="tp-res"></div></div></div>`;
    renderSync();
    $('#pj-new').addEventListener('click', () => editProject(null));
    $('#pj-dps').addEventListener('click', () => A.addDps(this.sel && this.sel !== '__none' ? this.sel : undefined));
    $('#tp-q').addEventListener('input', (e) => { this.q = e.target.value; this.renderSearch(); });
    this.refresh();
  },
  renderSearch() {
    const q = this.q.trim().toUpperCase(), box = $('#tp-res'), per = A.dpStatus();
    const hits = S.list('tpcodes').filter((c) => !q || [c.code, c.area, c.street, c.notes].join(' ').toUpperCase().includes(q)).sort((a, b) => a.code.localeCompare(b.code)).slice(0, q ? 60 : 12);
    box.innerHTML = hits.length ? hits.map((c) => { const st = per.get(c.code); const p = c.projectId && S.get('projects', c.projectId); return `<button class="li" data-code="${esc(c.code)}"><span class="grow"><span class="code b" style="font-family:ui-monospace,Menlo,monospace">${esc(c.code)}</span><div class="tiny mut">${esc([p && p.name, c.area].filter(Boolean).join(' · ') || '—')}</div></span><span class="tiny num" style="text-align:right">${st ? `${st.days}× · ${esc(L.fmtDateShort(st.last))}` : '<span class="mut">nog niet ingemeten</span>'}</span><span class="dot ${L.dpState(c).key}"></span></button>`; }).join('') : '<div class="empty">Geen DP-codes gevonden.</div>';
    $$('[data-code]', box).forEach((b) => b.addEventListener('click', () => A.dpSheet(b.dataset.code, null)));
  },
  refresh() {
    const el = this.el; if (!el || !el.isConnected || !$('#pj-list')) return;
    const per = A.dpStatus(), codes = S.list('tpcodes'), ps = projects();
    const loose = codes.filter((c) => !c.projectId || !S.get('projects', c.projectId));
    const rowsHtml = ps.map((p) => {
      const pc = codes.filter((c) => c.projectId === p.id); const st = pc.map((c) => per.get(c.code)).filter(Boolean);
      const done = pc.filter((c) => L.dpState(c).key === 'groen').length; const days = workdays().filter((w) => A.dayProjects(w).includes(p.name));
      const last = days[0] ? L.fmtDateShort(days[0].date) : '—';
      return `<tr class="click${this.sel === p.id ? ' today' : ''}" data-p="${esc(p.id)}"><td data-l="Project"><b>${esc(p.name)}</b><div class="tiny mut">${esc([p.village, p.client].filter(Boolean).join(' · '))}</div></td><td class="code" data-l="Voorvoegsel">${esc(p.prefixes || '—')}</td><td class="n" data-l="DP's">${pc.length}</td><td class="n" data-l="Geüpload">${done}/${pc.length}</td><td class="n" data-l="Dagen">${days.length}</td><td data-l="Laatst" class="num">${last}</td></tr>`;
    }).join('') + (loose.length ? `<tr class="click${this.sel === '__none' ? ' today' : ''}" data-p="__none"><td colspan="2"><b>Zonder project</b></td><td class="n">${loose.length}</td><td colspan="3"></td></tr>` : '');
    $('#pj-list').innerHTML = rowsHtml ? `<table class="t stk"><thead><tr><th>Project</th><th>DP-voorvoegsel</th><th class="n">DP's</th><th class="n">Geüpload</th><th class="n">Dagen</th><th>Laatst</th></tr></thead><tbody>${rowsHtml}</tbody></table>` : '<div class="empty">Nog geen projecten. Maak er een aan, bijvoorbeeld Eemsdelta met voorvoegsel GN of Alkmaar met zijn eigen voorvoegsel.</div>';
    $$('[data-p]', el).forEach((tr) => tr.addEventListener('click', () => { this.sel = this.sel === tr.dataset.p ? null : tr.dataset.p; this.refresh(); }));
    this.renderSearch();
    const box = $('#pj-detail');
    if (!this.sel && ps.length === 1) this.sel = ps[0].id;
    const p = this.sel && this.sel !== '__none' ? S.get('projects', this.sel) : null;
    if (!this.sel || (this.sel !== '__none' && !p)) { box.innerHTML = ''; return; }
    const list = (p ? codes.filter((c) => c.projectId === p.id) : loose).sort((a, b) => a.code.localeCompare(b.code));
    box.innerHTML = `<div class="panel"><div class="ph"><h2>DP's · ${esc(p ? p.name : 'zonder project')}${p && p.workorder ? ' · ' + esc(p.workorder) : ''}</h2>${p ? '<button class="btn sm" id="pd-edit">Bewerken</button>' : ''}<button class="btn sm" id="pd-bulk">${ic('plus')} DP's toevoegen</button><button class="btn sm" id="pd-add">Eén DP</button></div>
      <div class="pb flush scroll">${list.length ? `<table class="t stk"><thead><tr><th>DP-code</th><th>Status</th><th class="n">Keer</th><th>Laatst ingemeten</th></tr></thead><tbody>${list.map((c) => { const st = per.get(c.code); const k = L.dpState(c); return `<tr class="click" data-code="${esc(c.code)}"><td class="code" data-l="DP-code"><span class="dot ${k.key}" style="width:8px;height:8px;margin-right:6px"></span>${esc(c.code)}</td><td data-l="Status">${k.key === 'groen' ? '<span class="badge ok">geüpload</span>' : k.key === 'oranje' ? '<span class="badge warn">ingescand</span>' : '<span class="badge err">open</span>'}</td><td class="n" data-l="Keer">${st ? st.days : 0}</td><td class="num" data-l="Laatst">${st ? esc(L.fmtDateShort(st.last)) : '—'}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Nog geen DP-codes. Voeg ze toe of plak een lijst.</div>'}</div></div>`;
    if (p) $('#pd-edit').addEventListener('click', () => editProject(p));
    $('#pd-add').addEventListener('click', () => editCode(null, p && p.id));
    $('#pd-bulk').addEventListener('click', () => A.addDps(p ? p.id : ''));
    $$('tr[data-code]', box).forEach((tr) => tr.addEventListener('click', () => A.dpSheet(tr.dataset.code, null)));
  },
  bulk(p) {
    const r = modal(`<h2>DP-codes plakken${p ? ' · ' + esc(p.name) : ''}</h2><p class="small mut">Eén DP-code per regel, eventueel met gebied en straat gescheiden door een puntkomma. Dubbele codes worden overgeslagen.</p><textarea id="bk-txt" rows="9" autocapitalize="characters" placeholder="OUD-AAB-ODP004; Oudega Noord; Hoofdstraat&#10;OUD-AAB-ODP006"></textarea><div id="bk-res"></div><div class="acts"><button class="btn" data-close>Sluiten</button><button class="btn pri" id="bk-ok">Toevoegen</button></div>`);
    $('#bk-ok').addEventListener('click', async () => {
      let added = 0, dup = 0, bad = 0;
      for (const ln of $('#bk-txt').value.split(/\n/).map((x) => x.trim()).filter(Boolean)) {
        const [code, area, street] = ln.split(/[;\t]/).map((x) => (x || '').trim()); const c = L.normCode(code);
        if (!c || !/^[A-Z0-9][A-Z0-9_.\-]*$/.test(c)) { bad++; continue; } if (S.get('tpcodes', c)) { dup++; continue; }
        await S.save('tpcodes', c, { code: c, projectId: p ? p.id : ((A.projectForCode(c) || {}).id || null), area: area || '', street: street || '', workType: '', notes: '' }); added++;
      }
      $('#bk-res').innerHTML = `<div class="alert ok">${added} toegevoegd${dup ? ` · ${dup} bestonden al` : ''}${bad ? ` · ${bad} ongeldig` : ''}</div>`;
    });
    return r;
  },
};

/* =====================================================================
   INSTELLINGEN
   ===================================================================== */
function accountPanel(s) {
  const C = window.CLOUD;
  if (!C.uid) return `<div class="panel"><div class="pb stack small"><p>Log in om projecten, DP's en het live-overzicht met je team te delen.</p>${C.error ? `<p class="tiny mut">Laatste fout: ${esc(C.error)}</p>` : ''}<div class="row"><button class="btn pri" id="tm-in">Inloggen of account maken</button></div></div></div>`;
  return `<div class="panel"><div class="pb"><div class="prof"><span class="av big">${esc((C.me.name || '?').charAt(0).toUpperCase())}</span><div class="grow"><b>${esc(C.me.name || '')}</b><div class="tiny mut">${esc(C.email || '')}</div><div class="chips" style="margin-top:4px"><span class="badge">${C.viewer ? 'meekijker' : 'inmeter'}</span>${C.me.admin ? '<span class="badge acc">beheerder</span>' : ''}</div></div><button class="btn sm" id="tm-out">Uitloggen</button></div></div></div>
    ${C.me.admin ? `<div class="panel"><div class="pb stack small">${C.roleSwitch()}</div></div>` : ''}
    <div class="panel"><div class="ph"><h2>Live delen</h2></div><div class="pb stack small">
      <label class="chk"><input type="checkbox" id="s-live"${s.liveShare === false ? '' : ' checked'}> Mijn werkdagen live delen met het team</label>
      <p class="tiny mut">Projecten en DP's zijn gedeeld met het hele team. Je werkdagen blijven van jou; in Live ziet het team je incheck, uitcheck, DP's, foto's en locatie van de laatste 7 dagen.</p></div></div>
    <div class="panel"><div class="ph"><h2>Privacy en account</h2></div><div class="pb stack small"><p class="tiny mut" style="margin:0">Lees wat er met je gegevens gebeurt, of verwijder je account met al je eigen gegevens.</p>${accountActions()}</div></div>`;
}
const roleName = (r) => (r === 'kijker' ? 'meekijker' : 'inmeter');
function teamsHtml(ts) {
  const C = window.CLOUD; const anyAdmin = ts.some((t) => t.admin && t.approved);
  const memRow = (t, m) => {
    const me = m.user_id === C.uid; const adm = t.admin && t.approved && !me; const id = esc(m.user_id); const tid = esc(t.id);
    const acts = !adm ? '' : m.approved
      ? `<button class="btn sm" data-m-man="${id}" data-t="${tid}">Beheren</button>`
      : `<button class="btn sm pri" data-m-ok="${id}" data-t="${tid}">Goedkeuren</button><button class="btn sm danger" data-m-no="${id}" data-t="${tid}">Weigeren</button>`;
    return `<div class="tm${m.approved ? '' : ' pend'}"><span class="av">${esc((m.name || '?').charAt(0).toUpperCase())}</span><span class="grow"><b>${esc(m.name || m.email || '')}</b>${me ? ' <span class="badge">jij</span>' : ''}<br><span class="tiny mut">${[m.email, roleName(m.role), m.admin ? 'beheerder' : '', m.approved ? '' : 'wacht op goedkeuring'].filter(Boolean).map(esc).join(' · ')}</span></span>${acts ? `<span class="tm-acts">${acts}</span>` : ''}</div>`;
  };
  const card = (t) => {
    const n = t.members.filter((m) => m.approved).length; const pend = t.members.filter((m) => !m.approved).length; const tid = esc(t.id);
    return `<div class="panel tcard${t.active ? ' on' : ''}"><div class="tc-head"><div class="grow"><div class="tc-title"><b>${esc(t.name)}</b>${t.active ? '<span class="badge ok">actief</span>' : ''}${!t.approved ? '<span class="badge warn">wacht op goedkeuring</span>' : ''}${t.admin && t.approved ? '<span class="badge acc">beheerder</span>' : ''}</div>
        <div class="tiny mut">${t.approved ? `${n} ${n === 1 ? 'lid' : 'leden'} · jij bent ${roleName(t.role)}` : 'De beheerder van dit team moet je nog toelaten.'}${pend && t.admin ? ` · <b class="warn-t">${pend} wacht op goedkeuring</b>` : ''}</div></div>
        ${t.active ? '' : t.approved ? `<button class="btn sm pri" data-t-sw="${tid}">Wissel naar dit team</button>` : `<button class="btn sm" data-t-leave="${tid}">Aanvraag intrekken</button>`}</div>
      ${t.code ? `<div class="tc-code-row"><div><span class="lbl">Teamcode</span><b class="code tc-code">${esc(t.code)}</b></div><div class="row"><button class="btn sm pri" data-t-share="${tid}">Code delen</button><button class="btn sm" data-t-new="${tid}">Nieuwe code</button><button class="btn sm" data-t-name="${tid}">Naam wijzigen</button></div></div>` : ''}
      ${t.approved && t.members.length ? `<div class="tmlist">${t.members.map((m) => memRow(t, m)).join('')}</div>` : ''}
      ${t.approved && !(t.admin && t.members.some((m) => m.user_id !== C.uid)) && ts.length > 1 ? `<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sm ghost danger" data-t-leave="${tid}">Team verlaten</button></div>` : ''}</div>`;
  };
  return `<p class="tiny mut" style="margin:0 0 2px">${ts.length > 1 ? 'Je zit in meerdere teams. Je werkt steeds in één team tegelijk: projecten, DP\'s en Live horen bij het actieve team. Je eigen werkdagen blijven altijd van jou.' : 'Projecten, DP\'s en Live horen bij je team. Je eigen werkdagen blijven altijd van jou.'}</p>
    ${ts.map(card).join('')}
    <div class="panel"><div class="ph"><h2>Team toevoegen</h2></div><div class="pb"><div class="tadd">
      <form id="t-join"><label for="t-code">Aanmelden bij een team</label><div class="row"><input id="t-code" required maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Teamcode, bijv. K7PX2M"><button class="btn" type="submit">Aanmelden</button></div><span class="tiny mut">Je blijft in je huidige team werken tot de beheerder je toelaat.</span></form>
      ${anyAdmin ? '<form id="t-new"><label for="t-name">Nieuw team maken</label><div class="row"><input id="t-name" required maxlength="60" placeholder="Naam, bijv. Team 2 of Noord-Holland"><button class="btn" type="submit">Maken</button></div><span class="tiny mut">Je wordt beheerder en wisselt meteen naar het nieuwe team.</span></form>' : ''}
    </div></div></div>`;
}
function bindTeams(box) {
  const C = window.CLOUD;
  const draw = async () => {
    let ts;
    try { ts = await C.myTeams(); } catch (e) { box.innerHTML = `<span class="mut">Teams laden mislukt: ${esc(e.message || e)}</span>`; return; }
    if (!ts) { box.innerHTML = '<div class="panel"><div class="pb"><div class="teamcard" id="tm-card"><span class="mut">Team laden…</span></div>' + (C.me.admin ? '<div id="tm-list" class="tmlist"><span class="mut">Teamleden laden…</span></div>' : '') + '</div></div>'; legacyTeam(box); return; }
    box.innerHTML = teamsHtml(ts);
    const byId = (id) => ts.find((t) => t.id === id);
    const mem = (b, k) => byId(b.dataset.t).members.find((m) => m.user_id === b.dataset[k]);
    const run = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg); draw(); } catch (e) { toast(e.message || String(e), true); } };
    $$('[data-t-sw]', box).forEach((b) => b.addEventListener('click', async () => { const t = byId(b.dataset.tSw); if (!(await confirmBox(`Wisselen naar ${t.name}?`, 'De app laadt opnieuw met de projecten, DP\'s en Live van dit team. Je eigen werkdagen blijven gewoon staan.', 'Wisselen'))) return; b.disabled = true; b.textContent = 'Wisselen…'; try { await C.switchTeam(t.id); } catch (e) { toast(e.message || String(e), true); draw(); } }));
    $$('[data-t-leave]', box).forEach((b) => b.addEventListener('click', async () => { const t = byId(b.dataset.tLeave); if (!(await confirmBox(t.approved ? `${t.name} verlaten?` : 'Aanvraag intrekken?', t.approved ? 'Je ziet de projecten en DP\'s van dit team daarna niet meer. Je eigen werkdagen blijven staan.' : `Je aanvraag bij ${t.name} wordt ingetrokken.`, t.approved ? 'Verlaten' : 'Intrekken', true))) return; try { await C.removeMember(C.uid, t.id); if (t.active) location.reload(); else draw(); } catch (e) { toast(e.message || String(e), true); } }));
    $$('[data-t-share]', box).forEach((b) => b.addEventListener('click', async () => { const t = byId(b.dataset.tShare); const txt = C.inviteText ? C.inviteText(t.name, t.code) : `Doe mee met ons team "${t.name}" in InmeterApp. Maak een account en kies "Ik heb een teamcode": ${t.code}`; try { if (navigator.share) await navigator.share({ title: 'InmeterApp', text: txt }); else { await navigator.clipboard.writeText(txt); toast('Uitnodiging gekopieerd'); } } catch (e) { /* geannuleerd */ } }));
    $$('[data-t-new]', box).forEach((b) => b.addEventListener('click', async () => { if (await confirmBox('Nieuwe teamcode?', 'De oude code werkt daarna niet meer. Bestaande leden blijven gewoon in het team.', 'Nieuwe code')) run(() => C.newTeamCode(b.dataset.tNew), 'Nieuwe code gemaakt'); }));
    $$('[data-t-name]', box).forEach((b) => b.addEventListener('click', () => { const t = byId(b.dataset.tName);
      modal(`<h2>Teamnaam</h2><div><label for="tn-v">Naam</label><input id="tn-v" maxlength="60" value="${esc(t.name)}"></div><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="tn-ok">Opslaan</button></div>`);
      $('#tn-ok').addEventListener('click', async () => { const v = $('#tn-v').value.trim(); if (!v) return; try { await C.renameTeam(v, t.id); closeModal(null); toast('Naam opgeslagen'); draw(); } catch (e) { toast(e.message || String(e), true); } }); }));
    $$('[data-m-ok]', box).forEach((b) => b.addEventListener('click', () => run(() => C.setMember(b.dataset.mOk, { approved: true }, b.dataset.t), 'Goedgekeurd')));
    $$('[data-m-no]', box).forEach((b) => b.addEventListener('click', async () => { if (await confirmBox('Aanvraag weigeren?', 'De aanvraag wordt verwijderd.', 'Weigeren', true)) run(() => C.removeMember(b.dataset.mNo, b.dataset.t)); }));
    $$('[data-m-man]', box).forEach((b) => b.addEventListener('click', async () => {
      const m = mem(b, 'mMan'); const t = byId(b.dataset.t);
      const act = await modal(`<h2>${esc(m.name || m.email)}</h2><p class="small mut" style="margin-top:-4px">${esc(m.email || '')} · ${esc(t.name)} · ${roleName(m.role)}${m.admin ? ' · beheerder' : ''}</p>
        <div class="man-list"><button class="btn" data-close="role">${m.role === 'kijker' ? 'Maak inmeter' : 'Maak meekijker'}<small>${m.role === 'kijker' ? 'Kan dan werkdagen, DP\'s en foto\'s registreren.' : 'Kan dan alleen meekijken, niets wijzigen.'}</small></button>
        <button class="btn" data-close="adm">${m.admin ? 'Geen beheerder meer' : 'Maak beheerder'}<small>${m.admin ? 'Kan dan geen leden meer goedkeuren of beheren.' : 'Kan dan leden goedkeuren, de teamcode zien en het team beheren.'}</small></button>
        <button class="btn" data-close="pw">Tijdelijk wachtwoord<small>Als ${esc(m.name || 'diegene')} het wachtwoord kwijt is.</small></button>
        <button class="btn danger" data-close="del">Uit team halen<small>Ziet daarna de projecten en DP's van ${esc(t.name)} niet meer.</small></button></div>
        <div class="acts"><button class="btn" data-close>Sluiten</button></div>`, { noFocus: true });
      if (act === 'role') run(() => C.setMember(m.user_id, { role: m.role === 'kijker' ? 'inmeter' : 'kijker' }, t.id), 'Rol aangepast');
      else if (act === 'adm') run(() => C.setMember(m.user_id, { admin: !m.admin }, t.id), m.admin ? 'Geen beheerder meer' : 'Nu beheerder');
      else if (act === 'pw') pwModal(m);
      else if (act === 'del' && await confirmBox(`${m.name || 'Lid'} uit ${t.name} halen?`, "Deze persoon ziet de projecten en DP's van dit team daarna niet meer. Zijn eigen werkdagen blijven bewaard.", 'Uit team halen', true)) run(() => C.removeMember(m.user_id, t.id), 'Uit team gehaald');
    }));
    $$('[data-m-role]', box).forEach((b) => b.addEventListener('click', () => { const m = mem(b, 'mRole'); run(() => C.setMember(m.user_id, { role: m.role === 'kijker' ? 'inmeter' : 'kijker' }, b.dataset.t), 'Rol aangepast'); }));
    $$('[data-m-adm]', box).forEach((b) => b.addEventListener('click', () => { const m = mem(b, 'mAdm'); run(() => C.setMember(m.user_id, { admin: !m.admin }, b.dataset.t), m.admin ? 'Geen beheerder meer' : 'Nu beheerder'); }));
    $$('[data-m-del]', box).forEach((b) => b.addEventListener('click', async () => { const m = mem(b, 'mDel'); const t = byId(b.dataset.t); if (await confirmBox(`${m.name || 'Lid'} uit ${t.name} halen?`, "Deze persoon ziet de projecten en DP's van dit team daarna niet meer. Zijn eigen werkdagen blijven bewaard.", 'Uit team halen', true)) run(() => C.removeMember(m.user_id, t.id), 'Uit team gehaald'); }));
    $$('[data-m-pw]', box).forEach((b) => b.addEventListener('click', () => pwModal(mem(b, 'mPw'))));
    const fj = $('#t-join', box); if (fj) fj.addEventListener('submit', async (e) => { e.preventDefault(); const bt = fj.querySelector('button'); bt.disabled = true; try { const r = await C.joinTeam($('#t-code', box).value.trim().toUpperCase()); if (r && !r.switched) { toast(`Aangemeld bij ${r.name}. De beheerder moet je nog toelaten.`); draw(); } } catch (err) { toast(err.message || String(err), true); bt.disabled = false; } });
    const fn = $('#t-new', box); if (fn) fn.addEventListener('submit', async (e) => { e.preventDefault(); const v = $('#t-name', box).value.trim(); if (!v) return; if (!(await confirmBox(`Team "${v}" maken?`, 'Je wordt beheerder en de app wisselt meteen naar het nieuwe team. Je kunt altijd terugwisselen.', 'Team maken'))) return; const bt = fn.querySelector('button'); bt.disabled = true; bt.textContent = 'Bezig…'; try { await C.createTeam(v); } catch (err) { toast(err.message || String(err), true); bt.disabled = false; bt.textContent = 'Maken'; } });
  };
  draw();
}
function pwModal(m) {
  const C = window.CLOUD;
  modal(`<h2>Tijdelijk wachtwoord</h2><p class="small">Voor <b>${esc(m.name || m.email)}</b>. Geef dit wachtwoord persoonlijk door; ${esc(m.name || 'diegene')} kan daarna inloggen.</p><div><label for="pw-v">Nieuw wachtwoord</label><input id="pw-v" minlength="6" autocomplete="off" placeholder="minstens 6 tekens"></div><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="pw-ok">Instellen</button></div>`);
  $('#pw-ok').addEventListener('click', async () => { const v = $('#pw-v').value; if (v.length < 6) { toast('Minstens 6 tekens', true); return; } try { await C.setPassword(m.user_id, v); closeModal(null); toast('Wachtwoord ingesteld'); } catch (e) { toast(e.message || String(e), true); } });
}
window.APP.teamsHtml = teamsHtml; window.APP.bindTeams = bindTeams;
function accountActions() {
  const C = window.CLOUD; if (!C || !C.uid) return '';
  return `<div class="row acc-acts"><button class="btn sm ghost" data-priv>Privacyverklaring</button>${C.teams ? '<button class="btn sm ghost danger" data-delme>Account verwijderen</button>' : ''}</div>`;
}
function bindAccountActions(el) {
  const C = window.CLOUD;
  $$('[data-priv]', el).forEach((b) => b.addEventListener('click', () => C.showPrivacy()));
  $$('[data-delme]', el).forEach((b) => b.addEventListener('click', async () => {
    if (!navigator.onLine) { toast('Hiervoor is internet nodig', true); return; }
    if (!(await confirmBox('Account verwijderen?', 'Je account, je werkdagen, je foto\'s en je instellingen worden definitief verwijderd. Projecten en DP\'s van het team blijven staan. Maak eerst een back-up of weekrapport als je die wilt bewaren.', 'Verder', true))) return;
    if (!(await confirmBox('Echt verwijderen?', 'Dit kan niet ongedaan worden gemaakt.', 'Definitief verwijderen', true))) return;
    const ids = []; for (const w of S.list('workdays')) for (const f of ['photos', 'reports', 'versions']) for (const it of w[f] || []) { ids.push(it.assetId, it.thumbId); }
    for (const p of S.list('periods')) for (const it of p.versions || []) ids.push(it.assetId);
    try { await C.deleteMe(ids); toast('Account verwijderd'); setTimeout(() => location.reload(), 900); } catch (e) { toast('Verwijderen mislukt: ' + (e.message || e), true); }
  }));
}
window.APP.accountActions = accountActions; window.APP.bindAccountActions = bindAccountActions;
function bindTeam(el) {
  const C = window.CLOUD;
  const bi = $('#tm-in', el); if (bi) bi.addEventListener('click', () => C.signIn());
  C.bindRoleSwitch(el);
  const bo = $('#tm-out', el); if (bo) bo.addEventListener('click', async () => { if (await confirmBox('Uitloggen?', 'Gegevens die nog niet gesynchroniseerd zijn blijven op dit toestel staan.', 'Uitloggen')) C.signOut(); });
  bindAccountActions(el);
  const tb = $('#teams-box', el); if (tb) bindTeams(tb);
  const errs = $('#tm-errs', el);
  if (errs) errs.addEventListener('toggle', async () => {
    if (!errs.open) return; const box2 = errs.querySelector('div');
    try { const list = await C.errors(); box2.innerHTML = list.length ? list.map((x) => `<div class="err-li"><b>${esc(L.fmtTimestamp ? L.fmtTimestamp(new Date(x.created_at).getTime()) : x.created_at)}</b> <span class="mut">v${esc(x.version || '?')} ${esc(x.url || '')}</span><div>${esc(x.msg || '')}</div></div>`).join('') : 'Geen foutmeldingen. Mooi zo.'; } catch (e) { box2.textContent = 'Laden mislukt: ' + (e.message || e); }
  });
}
function legacyTeam(el) {
  const C = window.CLOUD;
  const card = $('#tm-card', el);
  if (card) {
    const drawCard = async () => {
      try {
        const t = await C.teamInfo(); if (!t) { card.remove(); return; }
        card.innerHTML = `<div class="tc-row"><div><span class="lbl">Team</span><b>${esc(t.name)}</b></div><div><span class="lbl">Teamcode</span><b class="code tc-code">${esc(t.code)}</b></div></div>
          <p class="tiny mut">Nieuwe collega's kiezen bij het aanmelden <b>Ik heb een teamcode</b> en vullen deze code in.${C.me.admin ? ' Daarna keur jij ze hieronder goed.' : ''}</p>
          ${C.me.admin ? '<div class="row"><button class="btn sm pri" id="tc-share">Code delen</button><button class="btn sm" id="tc-new">Nieuwe code</button><button class="btn sm" id="tc-name">Naam wijzigen</button></div>' : ''}`;
        const sh = $('#tc-share', card); if (sh) sh.addEventListener('click', async () => {
          const txt = C.inviteText ? C.inviteText(t.name, t.code) : `Doe mee met ons team "${t.name}" in InmeterApp. Maak een account en kies "Ik heb een teamcode": ${t.code}`;
          try { if (navigator.share) await navigator.share({ title: 'InmeterApp', text: txt }); else { await navigator.clipboard.writeText(txt); toast('Uitnodiging gekopieerd'); } } catch (e) { /* geannuleerd */ }
        });
        const nw = $('#tc-new', card); if (nw) nw.addEventListener('click', async () => { if (await confirmBox('Nieuwe teamcode?', 'De oude code werkt daarna niet meer. Bestaande leden blijven gewoon in het team.', 'Nieuwe code')) { try { await C.newTeamCode(); drawCard(); } catch (e) { toast(e.message || String(e), true); } } });
        const nm = $('#tc-name', card); if (nm) nm.addEventListener('click', async () => {
          const r = modal(`<h2>Teamnaam</h2><div><label for="tn-v">Naam</label><input id="tn-v" value="${esc(t.name)}"></div><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="tn-ok">Opslaan</button></div>`);
          $('#tn-ok').addEventListener('click', async () => { const v = $('#tn-v').value.trim(); if (!v) return; try { await C.renameTeam(v); closeModal(null); drawCard(); } catch (e) { toast(e.message || String(e), true); } }); return r;
        });
      } catch (e) { card.innerHTML = `<span class="mut">Team laden mislukt: ${esc(e.message || e)}</span>`; }
    };
    drawCard();
  }
  const box = $('#tm-list', el); if (!box) return;
  const draw = async () => {
    try {
      const ms = await C.members();
      const pend = ms.filter((m) => !m.approved);
      box.innerHTML = `<h3 class="small" style="margin:10px 0 6px">Teamleden${pend.length ? ` <span class="badge warn">${pend.length} wacht op goedkeuring</span>` : ''}</h3>` + ms.map((m) => `<div class="tm"><span class="av">${esc((m.name || '?').charAt(0).toUpperCase())}</span><span class="grow"><b>${esc(m.name || '')}</b><br><span class="tiny mut">${esc(m.email || '')} · ${m.role === 'kijker' ? 'meekijker' : 'inmeter'}${m.admin ? ' · beheerder' : ''}</span></span>${m.user_id === C.uid ? '<span class="tiny mut">jij</span>' : m.approved ? `<button class="btn sm" data-tm-role="${esc(m.user_id)}">${m.role === 'kijker' ? 'Maak inmeter' : 'Maak meekijker'}</button><button class="btn sm" data-tm-adm="${esc(m.user_id)}">${m.admin ? 'Geen beheerder' : 'Beheerder maken'}</button>${C.teams ? `<button class="btn sm" data-tm-pw="${esc(m.user_id)}">Wachtwoord</button>` : ''}<button class="btn sm danger" data-tm-off="${esc(m.user_id)}">Toegang intrekken</button>` : `<button class="btn sm pri" data-tm-ok="${esc(m.user_id)}">Goedkeuren</button><button class="btn sm danger" data-tm-del="${esc(m.user_id)}">Weigeren</button>`}</div>`).join('');
      $$('[data-tm-ok]', box).forEach((b) => b.addEventListener('click', async () => { await C.setMember(b.dataset.tmOk, { approved: true }); toast('Goedgekeurd'); draw(); }));
      $$('[data-tm-off]', box).forEach((b) => b.addEventListener('click', async () => { if (await confirmBox('Toegang intrekken?', "Deze persoon ziet daarna geen projecten en DP's meer. Gegevens blijven bewaard.", 'Intrekken', true)) { await C.setMember(b.dataset.tmOff, { approved: false, admin: false }); draw(); } }));
      $$('[data-tm-role]', box).forEach((b) => b.addEventListener('click', async () => { const m = ms.find((x) => x.user_id === b.dataset.tmRole); await C.setMember(m.user_id, { role: m.role === 'kijker' ? 'inmeter' : 'kijker' }); toast('Rol aangepast'); draw(); }));
      $$('[data-tm-adm]', box).forEach((b) => b.addEventListener('click', async () => { const m = ms.find((x) => x.user_id === b.dataset.tmAdm); await C.setMember(m.user_id, { admin: !m.admin }); draw(); }));
      $$('[data-tm-pw]', box).forEach((b) => b.addEventListener('click', () => pwModal(ms.find((x) => x.user_id === b.dataset.tmPw))));
      $$('[data-tm-del]', box).forEach((b) => b.addEventListener('click', async () => { if (await confirmBox('Aanvraag weigeren?', 'De aanvraag wordt verwijderd.', 'Weigeren', true)) { await C.removeMember(b.dataset.tmDel); draw(); } }));
    } catch (e) { box.innerHTML = `<span class="mut">Teamleden laden mislukt: ${esc(e.message || e)}</span>`; }
  };
  draw();
}
VIEWS.instellingen = {
  mount(el) {
    this.el = el;
    const s = S.settings(), r = s.rates || {}, req = s.requiredPhotos || [], st = s.stamp || {};
    const f = (id, label, v, ph, type) => `<div><label for="${id}">${label}</label><input id="${id}" ${type ? `inputmode="${type}"` : ''} value="${esc(v === undefined || v === null ? '' : v)}" placeholder="${esc(ph || '')}"></div>`;
    const money = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : '');
    const C = window.CLOUD; const cloud = A.STANDALONE && C; const team = cloud && C.uid && C.teams;
    const P = (title, body, sub) => `<div class="panel"><div class="ph"><h2>${title}</h2></div><div class="pb stack">${sub ? `<p class="tiny mut" style="margin:0">${sub}</p>` : ''}${body}</div></div>`;
    const secs = [];
    secs.push(['account', 'Account', cloud ? accountPanel(s) : P('Live meekijken', A.STANDALONE ? '<p class="mut small" style="margin:0">Live delen werkt in de online versie van de app. Deze telefoon-app bewaart alles alleen op dit toestel.</p>' : `<label class="chk"><input type="checkbox" id="s-live"${s.liveShare === false ? '' : ' checked'}> Mijn werkdagen live delen met het team en de aannemer</label>
        <p class="tiny mut">Gedeeld worden: je naam, tijden, km, projecten, DP's met status, je opmerkingen, foto's en de locaties uit foto's van de laatste 7 dagen. Iedereen met toegang tot deze app ziet dat in het scherm Live. Zet dit uit om niets meer te delen.</p>
        <p class="tiny mut">Aannemer laten meekijken: deel deze app via de Delen-knop van claude.ai als Kijker. Een collega-inmeter die zelf registreert, deel je met bewerkrechten.</p>`)]);
    if (team) secs.push(['teams', 'Teams', `<div id="teams-box" class="stack"><span class="mut">Teams laden…</span></div>${C.me.admin ? '<details class="errs panel" id="tm-errs"><summary>Foutmeldingen uit de app</summary><div class="tiny mut">Laden…</div></details>' : ''}`]);
    secs.push(['werkdag', 'Werkdag', P('Nieuwe werkdag', `<div><label for="s-proj">Standaardproject voor nieuwe werkdagen en foto's</label><select id="s-proj"><option value="">Geen (kies per dag)</option>${A.projects().map((p) => `<option value="${esc(p.id)}"${p.id === s.lastProjectId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        <label class="chk"><input type="checkbox" id="s-remind"${s.remindOut === false ? '' : ' checked'}> Waarschuw als ik vergeet uit te checken</label>
        <div class="row" style="padding-left:26px"><label for="s-remind-t" style="margin:0">Vanaf</label><input id="s-remind-t" type="time" value="${esc(s.remindAt || '17:30')}" style="width:130px"></div>`) +
      P("Verplichte foto's per werkdag", `<div class="fg">${L.FOTO_CATS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-req="${k}"${req.includes(k) ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>`, 'De app waarschuwt bij afronden als een van deze foto\'s ontbreekt.')]);
    secs.push(['foto', "Foto's", P('GPS-foto', `<label class="chk"><input type="checkbox" data-stamp="map"${st.map === false ? '' : ' checked'}> Satellietkaartje met pin</label>
        <label class="chk"><input type="checkbox" data-stamp="addr"${st.addr === false ? '' : ' checked'}> Plaats en adres</label>
        <label class="chk"><input type="checkbox" data-stamp="name"${st.name === false ? '' : ' checked'}> Naam van de inmeter en het project</label>
        <label class="chk"><input type="checkbox" data-stamp="hq"${st.hq ? ' checked' : ''}> Hoge kwaliteit (scherper, grotere bestanden)</label>`, 'Wat er onderaan elke foto van de camera komt te staan. Tijd en coördinaten staan er altijd op.')]);
    secs.push(['bedrijf', 'Bedrijf', P('Jouw bedrijf', `<div class="fg">${f('s-comp', 'Bedrijfsnaam', s.company, 'bijv. Lucas Inmeetservice')}<div><label>Namen (inmeters)</label><div class="row"><span class="small"><b>${esc(s.employee || 'geen actieve naam')}</b>${A.names().length > 1 ? ` <span class="mut">· ${A.names().length} namen opgeslagen</span>` : ''}</span><button class="btn sm" id="s-names">${ic('user')} Namen beheren</button></div></div>${f('s-addr', 'Adres', s.address)}${f('s-kvk', 'KvK-nummer', s.kvk)}${f('s-btw', 'Btw-nummer', s.vatNo)}${f('s-cl', 'Standaard aannemer / opdrachtgever', s.client, 'bijv. hoofdaannemer')}
        <div><label>Logo op PDF's</label><div class="row"><span class="tiny mut">${s.logo ? 'Ingesteld' : 'Geen logo'}</span><label class="btn sm upl">Kiezen<input type="file" accept="image/png,image/jpeg" id="s-logo-in"></label>${s.logo ? '<button class="btn sm danger" id="s-logo-del">Verwijderen</button>' : ''}</div></div></div>`) +
      P('Tarieven (excl. btw)', `<div class="fg">${f('r-hour', 'Uurtarief werkuren (€)', money(r.hourRate), '0,00', 'decimal')}${f('r-travel', 'Tarief reisuren (€)', money(r.travelRate), 'leeg = niet factureren', 'decimal')}${f('r-km', 'Kilometertarief (€/km)', money(r.kmRate), '0,23', 'decimal')}${f('r-dp', "Per ingemeten DP (€)", money(r.perDp), 'leeg = niet', 'decimal')}${f('r-vat', 'Btw %', r.vat === undefined ? '21' : money(r.vat), '21', 'decimal')}</div>`, 'Alleen ingevulde tarieven verschijnen in de factuurspecificatie van het weekrapport. Uren worden exact op de minuut berekend.') +
      '<div class="row" style="justify-content:flex-end"><button class="btn pri" id="s-save">Bedrijf en tarieven opslaan</button></div>']);
    secs.push(['weergave', 'Weergave', P('Weergave', `<div><label>Thema</label><div class="seg" id="s-theme">${[['auto', 'Automatisch'], ['light', 'Licht'], ['dark', 'Donker']].map(([k, l]) => `<button data-t="${k}" class="${(localStorage.getItem('gw-theme') || 'auto') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div><label>Tekstgrootte</label><div class="seg" id="s-size"><button data-z="" class="${localStorage.getItem('gw-big') ? '' : 'on'}">Normaal</button><button data-z="1" class="${localStorage.getItem('gw-big') ? 'on' : ''}">Groot (buiten, met handschoenen)</button></div></div>`)]);
    secs.push(['opslag', 'Opslag', P('Synchronisatie', `<div class="small">Status: <b id="s-sync"></b></div><div id="s-usage" class="small mut"></div><div id="s-conf" class="small mut"></div><div class="row"><button class="btn sm" id="s-flush">Nu synchroniseren</button></div>`, 'Alles wordt eerst op dit apparaat bewaard en daarna in je beveiligde database. Zonder internet blijft alles lokaal staan tot er weer verbinding is.') +
      P('Back-up en export', `<div class="row"><button class="btn sm" id="s-bk">${ic('dl')} Back-up (JSON)</button><label class="btn sm upl">Back-up terugzetten<input type="file" accept="application/json,.json" id="s-imp"></label><button class="btn sm" id="s-xls">${ic('xls')} Alles naar Excel</button></div><div id="s-imp-res"></div>`, 'Bij terugzetten blijven nieuwere gegevens behouden; er wordt niets verwijderd.')]);
    let cur = sessionStorage.getItem('gw-set') || 'account'; if (!secs.some(([k]) => k === cur)) cur = 'account';
    el.innerHTML = pagehead('Instellingen', '', `<button class="btn sm" id="s-help">${ic('help')} Uitleg</button>`) +
      `<div class="set"><nav class="set-nav" role="tablist">${secs.map(([k, l]) => `<button role="tab" data-sec="${k}" class="${k === cur ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="set-body">${secs.map(([k, l, h]) => `<section class="set-sec stack" data-sec="${k}"${k === cur ? '' : ' hidden'}><h2 class="set-h">${l}</h2>${h}</section>`).join('')}</div></div><p class="tiny mut" style="text-align:center;margin-top:18px">InmeterApp 1.0 beta</p>`;
    $$('.set-nav [data-sec]', el).forEach((bt) => bt.addEventListener('click', () => {
      sessionStorage.setItem('gw-set', bt.dataset.sec);
      $$('.set-nav [data-sec]', el).forEach((x) => x.classList.toggle('on', x === bt));
      $$('.set-sec', el).forEach((x) => { x.hidden = x.dataset.sec !== bt.dataset.sec; });
      bt.scrollIntoView({ block: 'nearest', inline: 'center' });
    }));
    renderSync(); this.refresh(); this.loadUsage();
    const num = (id) => { let v = $('#' + id).value.trim(); if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); return v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null); };
    $('#s-save').addEventListener('click', async () => {
      const rates = { hourRate: num('r-hour'), travelRate: num('r-travel'), kmRate: num('r-km'), perDp: num('r-dp'), vat: num('r-vat') === null ? 21 : num('r-vat') };
      await S.save('settings', 'main', { ...S.settings(), company: $('#s-comp').value.trim(), address: $('#s-addr').value.trim(), kvk: $('#s-kvk').value.trim(), vatNo: $('#s-btw').value.trim(), client: $('#s-cl').value.trim(), rates });
      toast('Opgeslagen');
    });
    $$('[data-req]', el).forEach((cb) => cb.addEventListener('change', async () => { await S.save('settings', 'main', { ...S.settings(), requiredPhotos: $$('[data-req]', el).filter((x) => x.checked).map((x) => x.dataset.req) }); toast('Opgeslagen'); }));
    $('#s-logo-in').addEventListener('change', async (e) => { const fl = e.target.files[0]; if (!fl) return; const localId = await S.putBlob(fl, fl.name); await S.save('settings', 'main', { ...S.settings(), logo: { localId, assetId: null, name: fl.name } }); toast('Logo opgeslagen'); this.mount(el); });
    const ld = $('#s-logo-del'); if (ld) ld.addEventListener('click', async () => { if (await confirmBox('Logo verwijderen?', 'Nieuwe PDF\'s tonen dan geen logo meer.', 'Verwijderen', true)) { const st = { ...S.settings() }; delete st.logo; await S.save('settings', 'main', st); this.mount(el); } });
    const lv = $('#s-live'); if (lv) lv.addEventListener('change', async () => { await S.save('settings', 'main', { ...S.settings(), liveShare: lv.checked }); toast(lv.checked ? 'Live delen staat aan' : 'Live delen staat uit'); if (A.livePublish) A.livePublish(); });
    $('#s-names').addEventListener('click', async () => { await A.pickName(); this.mount(el); });
    $('#s-help').addEventListener('click', () => { location.hash = 'hulp'; });
    $('#s-proj').addEventListener('change', async (e) => { await S.save('settings', 'main', { ...S.settings(), lastProjectId: e.target.value || null }); toast('Standaardproject opgeslagen'); });
    const saveRemind = async () => { await S.save('settings', 'main', { ...S.settings(), remindOut: $('#s-remind').checked, remindAt: $('#s-remind-t').value || '17:30' }); toast('Opgeslagen'); };
    $('#s-remind').addEventListener('change', saveRemind); $('#s-remind-t').addEventListener('change', saveRemind);
    $$('[data-stamp]', el).forEach((cb) => cb.addEventListener('change', async () => { const stp = { ...(S.settings().stamp || {}) }; stp[cb.dataset.stamp] = cb.checked; await S.save('settings', 'main', { ...S.settings(), stamp: stp }); toast('Opgeslagen'); }));
    $$('#s-theme [data-t]', el).forEach((b) => b.addEventListener('click', () => { A.setTheme(b.dataset.t); $$('#s-theme [data-t]', el).forEach((x) => x.classList.toggle('on', x === b)); }));
    $$('#s-size [data-z]', el).forEach((b) => b.addEventListener('click', () => { A.setBig(!!b.dataset.z); $$('#s-size [data-z]', el).forEach((x) => x.classList.toggle('on', x === b)); }));
    if (window.CLOUD) bindTeam(el);
    $('#s-flush').addEventListener('click', () => { S.flush(); toast('Synchronisatie gestart'); });
    $('#s-bk').addEventListener('click', () => { const data = { app: 'glasvezel-werkregistratie', version: 2, exportedAt: new Date().toISOString(), collections: {} }; for (const c of ['workdays', 'projects', 'tpcodes', 'periods', 'settings']) data.collections[c] = [...S.data[c].entries()].map(([id, d]) => ({ id, ...d })); saveFile(`Backup_werkregistratie_${L.todayISO()}.json`, JSON.stringify(data, null, 1)); });
    $('#s-xls').addEventListener('click', () => exportExcel(workdays(), `InmeterApp_compleet_${L.todayISO()}.xlsx`).catch((e) => toast(e.message, true)));
    $('#s-imp').addEventListener('change', async (e) => {
      const fl = e.target.files[0]; if (!fl) return; e.target.value = '';
      let data; try { data = JSON.parse(await fl.text()); } catch (err) { toast('Geen geldig back-upbestand', true); return; }
      if (!data || data.app !== 'glasvezel-werkregistratie' || !data.collections) { toast('Dit is geen back-up van deze app', true); return; }
      const n = Object.values(data.collections).reduce((s2, a) => s2 + (a || []).length, 0);
      if (!(await confirmBox('Back-up terugzetten?', `${n} items van ${data.exportedAt}. Nieuwere gegevens blijven behouden; er wordt niets verwijderd.`, 'Terugzetten'))) return;
      let added = 0, upd = 0, skip = 0;
      for (const c of ['workdays', 'projects', 'tpcodes', 'periods', 'settings']) for (const d of data.collections[c] || []) {
        if (!d || typeof d.id !== 'string' || !/^[A-Za-z0-9_.\-~:@+]+$/.test(d.id)) { skip++; continue; }
        const { id, ...body } = d; const cur = S.get(c, id);
        if (!cur) { await S.save(c, id, body); added++; } else if ((body.updatedAt || 0) > (cur.updatedAt || 0)) { await S.save(c, id, body); upd++; } else skip++;
      }
      $('#s-imp-res').innerHTML = `<div class="alert ok">${added} toegevoegd · ${upd} bijgewerkt · ${skip} al actueel</div>`;
    });
  },
  refresh() { if (!$('#s-sync')) return; $('#s-sync').textContent = S.statusText + (S.lastSync ? ' · laatst ' + L.fmtTimestamp(S.lastSync) : '') + (S.error ? ' · fout: ' + S.error : ''); },
  async loadUsage() {
    const u = await S.assetUsage(); if ($('#s-usage')) $('#s-usage').textContent = u ? `Bestandsopslag: ${JSON.stringify(u).replace(/[{}"]/g, '').replace(/,/g, ' · ')}` : 'Bestandsopslag: gebruik niet beschikbaar in deze weergave.';
    const cf = await S.listConflicts(); if ($('#s-conf')) $('#s-conf').textContent = cf.length ? `${L.pl(cf.length, 'synchronisatieconflict', 'synchronisatieconflicten')} apart bewaard.` : 'Geen synchronisatieconflicten.';
  },
};
}
