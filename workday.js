/* Werkdag: alles op één scherm – tijden, DP-registratie, berekening, foto's, verslag, PDF */
{
'use strict';
const A = window.APP;
const { $, $$, esc, ic, dur, kmTxt, toast, modal, closeModal, confirmBox, saveFile, projects, projName, ensureTpCode, projectForCode, VIEWS, pagehead, renderSync, duplicateWorkday, pdfLibs, CAP, statusBadge } = A;
const S = window.Store;
const clone = (o) => JSON.parse(JSON.stringify(o));

let W = null, saveT = null, dirty = false, gpsWarm = null;
function scheduleSave(ms) { dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, ms === undefined ? 600 : ms); }
async function saveNow() { clearTimeout(saveT); if (!W || !dirty) return; dirty = false; const d = await S.save('workdays', W.id, W); W.updatedAt = d.updatedAt; W.createdAt = d.createdAt; }
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

const tf = (key, label) => `<div class="tf${(W.times || {})[key] ? ' done' : ''}" id="tfw-${key}"><label for="t-${key}">${esc(label)}</label><div class="in"><input type="time" id="t-${key}" data-time="${key}" value="${esc((W.times || {})[key] || '')}"><button class="btn" data-now="${key}" title="Huidige tijd">Nu</button></div></div>`;
const projOpts = () => `<option value="">Kies project</option>${projects().map((p) => `<option value="${esc(p.id)}"${p.id === W.projectId ? ' selected' : ''}>${esc(p.name)}${p.prefixes ? ' (' + esc(p.prefixes) + ')' : ''}</option>`).join('')}<option value="__new">+ Nieuw project…</option>`;
const panel = (id, k, title, body, actions, cls) => `<section class="panel" id="sec-${id}"><div class="ph">${k ? `<span class="k" id="k-${id}">${k}</span>` : ''}<h2>${title}</h2>${actions || ''}</div><div class="pb${cls ? ' ' + cls : ''}">${body}</div></section>`;

VIEWS.dag = {
  async flush() { await saveNow(); },
  mount(el, id) {
    this.el = el; this.id = id;
    const w = S.get('workdays', id);
    if (!w) { el.innerHTML = pagehead('Werkdag', '') + `<div class="panel"><div class="empty">${S.remoteReady === true || S.remoteReady === 'none' ? 'Deze werkdag bestaat niet (meer). <a href="#archief">Naar het archief</a>' : '<span class="spin"></span> Laden…'}</div></div>`; renderSync(); this.missing = true; return; }
    this.missing = false; W = clone(w); dirty = false;
    W.times = W.times || {}; W.pauses = W.pauses || []; W.tpRows = W.tpRows || []; W.photos = W.photos || []; W.reports = W.reports || [];
    this.render();
  },
  render() {
    const el = this.el, k = L.isoWeek(W.date);
    const codes = S.list('tpcodes').map((c) => c.code).sort();
    el.innerHTML = pagehead(esc(L.fmtDateLong(W.date).replace(/^./, (c) => c.toUpperCase())), `Week ${k.week} · <span id="st-badge"></span>`,
      `<button class="btn sm" id="b-dup">${ic('copy')} Dupliceren</button><button class="btn sm" id="b-date">${ic('cal')} Datum</button><button class="btn sm ic danger" id="b-del" aria-label="Naar prullenbak">${ic('trash')}</button><button class="btn sm pri" id="b-pdf2">${ic('pdf')} PDF</button>`) +
      `<datalist id="dl-codes">${codes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="cols c21"><div class="stack">
      ${panel('T', '1', 'Tijdregistratie', `<div class="tgrid">${tf('departHome', 'Vertrek thuis')}${tf('arriveSite', 'Aankomst locatie')}${tf('endWork', 'Einde werk')}${tf('departSite', 'Vertrek locatie')}${tf('arriveHome', 'Aankomst thuis')}</div>
        <label class="gpscam" id="gps-T">${ic('cam')}<span><b>GPS-camera</b><small>Incheck, DP-foto of uitcheck met locatie en tijd</small></span><input type="file" accept="image/*" capture="environment" data-snap="dag"></label>
        <div class="fg" style="margin-top:10px">
          <div><label for="f-emp">Inmeter</label><select id="f-emp">${A.nameOpts(W.employee === undefined ? A.activeName() : W.employee)}</select></div>
          <div><label for="f-km">Gereden km (handmatig)</label><input id="f-km" inputmode="decimal" data-num="km" value="${W.km === null || W.km === undefined ? '' : esc(String(W.km).replace('.', ','))}" placeholder="bijv. 84,5"></div>
        </div>
        <div style="margin-top:10px"><div class="row" style="margin-bottom:6px"><span class="lbl grow" style="margin:0">Pauzes (alleen geregistreerde pauzes worden afgetrokken)</span><button class="btn sm" id="pz-add">${ic('plus')} Pauze</button></div><div id="pz"></div></div>`)}
      ${panel('C', '2', "DP's ingemeten", `<div class="row" style="padding:10px 12px 0"><label for="f-proj" style="margin:0">Project</label><select id="f-proj" style="width:auto;flex:1;min-width:160px">${projOpts()}</select></div><div id="tp-quick" style="padding:8px 12px 0"></div><div class="scroll dpwrap" style="padding:6px 0 0"><table class="dpt"><thead><tr><th></th><th>DP-code</th><th>Project</th><th>Status</th><th>Opmerking</th><th></th></tr></thead><tbody id="tp-rows"></tbody></table></div>
        <div class="row" style="padding:10px 12px;border-top:1px solid var(--line2)"><button class="btn pri" id="tp-add">${ic('plus')} DP toevoegen</button><span class="grow"></span><div class="tots" id="tp-tot"></div></div>`, '', 'flush')}
      ${panel('F', '3', "Foto's", `<div class="row" style="margin-bottom:8px"><select id="ph-cat" style="width:auto;flex:1;min-width:150px">${L.FOTO_CATS.map(([kk, l]) => `<option value="${kk}">${esc(l)}</option>`).join('')}</select><select id="ph-dp" style="width:auto;flex:1;min-width:130px"></select>
        <label class="btn upl acc">${ic('pin')} GPS-camera<input type="file" accept="image/*" capture="environment" data-gps="F"></label><label class="btn upl">${ic('cam')} Camera<input type="file" accept="image/*" capture="environment" multiple data-upl></label><label class="btn upl">${ic('img')} Bibliotheek<input type="file" accept="image/*" multiple data-upl></label></div><div class="gal" id="gal"></div>`, '<span class="badge" id="ph-count"></span>')}
      ${panel('O', '4', 'Opmerkingen', `<div class="fg"><div><label for="f-an">Bij aankomst</label><textarea id="f-an" data-f="arrivalNotes" rows="2">${esc(W.arrivalNotes || '')}</textarea></div><div><label for="f-rem">Bijzonderheden tijdens het werk</label><textarea id="f-rem" data-f="remarks" rows="2">${esc(W.remarks || '')}</textarea></div><div><label for="f-end">Laatste opmerkingen</label><textarea id="f-end" data-f="endNotes" rows="2">${esc(W.endNotes || '')}</textarea></div></div>`)}
      ${panel('G', '5', 'Werkverslag', `<textarea id="f-report" rows="9" style="min-height:180px" placeholder="Laat de AI het verslag schrijven of vul het standaardverslag in. Je kunt het daarna aanpassen.">${esc((W.report && W.report.text) || '')}</textarea><div id="ai-check" class="alerts" style="margin-top:6px"></div><div class="tiny mut" id="rep-meta" style="margin-top:4px"></div>`,
        `<span class="tiny mut" id="ai-st">${CAP.sample ? '' : (window.claude && window.claude.standalone ? 'AI alleen in de online versie' : 'AI niet beschikbaar in deze weergave')}</span><button class="btn sm acc" id="ai-go"${CAP.sample ? '' : ' disabled'}>${ic('ai')} AI-verslag</button><button class="btn sm" id="tpl-go">Standaardverslag</button>`)}
      ${panel('H', '6', 'PDF-dagrapport', `<div id="vers"></div>`, `<button class="btn sm pri" id="pdf-go">${ic('pdf')} Nieuwe versie genereren</button>`, 'flush')}
      </div>
      <aside class="stack" style="position:sticky;top:64px">
        <div class="panel"><div class="ph"><h2>Berekening</h2></div><div class="pb" id="calc"></div></div>
        <div class="panel"><div class="ph"><h2>Controle</h2></div><div class="pb"><div class="alerts" id="warns"></div><button class="btn pri" id="b-done" style="width:100%;margin-top:10px"></button></div></div>
      </aside></div>`;
    renderSync(); this.bind();
    this.renderTp(); this.renderPauses(); this.renderPhotos(); this.renderVersions(); this.refreshDerived(); this.checkReport();
  },
  refresh(what) {
    if (this.missing) { if (S.get('workdays', this.id)) this.mount(this.el, this.id); return; }
    if (what && !String(what).startsWith('data:workdays') && what !== 'data') { if (what === 'data:projects' || what === 'data:tpcodes') this.renderQuick(); return; }
    const remote = S.get('workdays', this.id); if (!remote) return;
    if (remote.updatedAt && W.updatedAt && remote.updatedAt > W.updatedAt && remote.device !== S.DEVICE && !dirty) {
      const a = document.activeElement;
      if (!(a && this.el.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { W = clone(remote); this.render(); toast('Bijgewerkt vanaf ander apparaat'); return; }
    }
    let merged = false;
    for (const f of ['photos', 'reports']) {
      const m = new Map((remote[f] || []).filter((x) => x.assetId).map((x) => [x.id, x]));
      for (const it of W[f] || []) { const r = m.get(it.id); if (r && !it.assetId) { it.assetId = r.assetId; it.size = r.size; merged = true; } }
    }
    this.renderVersions(); if (merged) this.renderPhotos();
  },
  bind() {
    const el = this.el;
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.time) { if (t.value) W.times[t.dataset.time] = t.value; else delete W.times[t.dataset.time]; $('#tfw-' + t.dataset.time).classList.toggle('done', !!t.value); this.refreshDerived(); scheduleSave(); }
      else if (t.dataset.f) { W[t.dataset.f] = t.value; scheduleSave(); }
      else if (t.dataset.num === 'km') { const v = t.value.trim().replace(',', '.'); if (v === '') W.km = null; else if (/^\d+(\.\d+)?$/.test(v)) W.km = Number(v); else return; this.refreshDerived(); scheduleSave(); }
      else if (t.id === 'f-report') { W.report = { ...(W.report || {}), text: t.value, source: W.report && W.report.source === 'ai' ? 'ai (aangepast)' : (W.report && W.report.source) || 'handmatig', editedAt: Date.now() }; this.checkReport(); scheduleSave(900); }
    });
    el.addEventListener('change', async (e) => {
      const t = e.target;
      if (t.id === 'f-proj') {
        if (t.value === '__new') { t.value = W.projectId || ''; const p = await A.editProject(null); if (p) { W.projectId = p.id; W.projectName = p.name; dirty = true; await saveNow(); $('#f-proj').innerHTML = projOpts(); this.renderQuick(); } return; }
        const p = t.value ? S.get('projects', t.value) : null;
        W.projectId = p ? p.id : null; W.projectName = p ? p.name : '';
        scheduleSave(0); this.renderQuick(); if (p) S.save('settings', 'main', { ...S.settings(), lastProjectId: p.id });
      } else if (t.id === 'f-emp') {
        if (t.value === '__new') { const n = await A.askNewName(); if (n) W.employee = n; $('#f-emp').innerHTML = A.nameOpts(W.employee || ''); if (!n) return; }
        else W.employee = t.value;
        scheduleSave(0); toast(W.employee ? `Inmeter: ${W.employee}` : 'Geen naam op deze werkdag');
      } else if (t.dataset.gps !== undefined) { const f = t.files && t.files[0]; t.value = ''; if (f) await this.gpsPhoto(f, t.dataset.gps); }
      else if (t.dataset.upl !== undefined) { await this.addPhotos([...t.files], $('#ph-cat').value, $('#ph-dp').value); t.value = ''; }
      else if (t.id === 'ph-dp' && t.value) $('#ph-cat').value = 'tp';
    });
    el.addEventListener('click', (e) => {
      if (e.target.matches && e.target.matches('input[data-gps]')) { gpsWarm = A.deviceGeo(); return; }
      const b = e.target.closest('button');
      if (b && b.dataset.now) { W.times[b.dataset.now] = L.nowHHMM(); $('#t-' + b.dataset.now).value = W.times[b.dataset.now]; $('#tfw-' + b.dataset.now).classList.add('done'); this.refreshDerived(); scheduleSave(0); toast('Tijd ingevuld: ' + W.times[b.dataset.now]); return; }
      const ph = e.target.closest('.pht'); if (ph && ph.dataset.id) this.viewPhoto(ph.dataset.id);
    });
    $('#tp-add').addEventListener('click', () => { W.tpRows.push({ id: S.newId('t'), code: '', projectId: W.projectId || null, status: 'geupload', note: '' }); this.renderTp(); scheduleSave(); const ins = $$('#tp-rows [data-tf=code]'); if (ins.length) ins[ins.length - 1].focus(); });
    $('#pz-add').addEventListener('click', () => { W.pauses.push({ id: S.newId('p'), start: '', end: '' }); this.renderPauses(); scheduleSave(); });
    $('#b-done').addEventListener('click', () => this.toggleDone());
    $('#b-dup').addEventListener('click', async () => { await saveNow(); duplicateWorkday(W); });
    $('#b-del').addEventListener('click', async () => { if (await confirmBox('Werkdag naar prullenbak?', `Deze werkdag gaat naar de prullenbak in het archief. Foto's en rapporten blijven bewaard en je kunt de werkdag terugzetten.`, 'Naar prullenbak', true)) { W.deleted = true; W.deletedAt = Date.now(); dirty = true; await saveNow(); location.hash = 'archief'; toast('In prullenbak geplaatst'); } });
    $('#b-date').addEventListener('click', () => this.changeDate());
    $('#ai-go').addEventListener('click', () => this.writeAI());
    $('#tpl-go').addEventListener('click', async () => { if ($('#f-report').value.trim() && !(await confirmBox('Verslag vervangen?', 'Het huidige verslag wordt vervangen. Eerder gemaakte PDF\'s blijven ongewijzigd.', 'Vervangen'))) return; const txt = L.templateReport(W, A.rowProjName(W)); $('#f-report').value = txt; W.report = { text: txt, source: 'standaard', at: Date.now() }; this.checkReport(); scheduleSave(0); });
    $('#pdf-go').addEventListener('click', () => this.makePdf());
    $('#b-pdf2').addEventListener('click', () => this.makePdf());
  },

  /* ----- DP's ----- */
  renderQuick() {
    const box = $('#tp-quick'); if (!box) return;
    const used = new Set(W.tpRows.map((r) => L.normCode(r.code)));
    const list = W.projectId ? S.list('tpcodes').filter((c) => c.projectId === W.projectId && !used.has(c.code) && L.dpState(c).key !== 'groen').sort((a, b) => a.code.localeCompare(b.code)) : [];
    box.innerHTML = list.length ? `<div class="chips">${list.slice(0, 40).map((c) => `<button class="chip" data-code="${esc(c.code)}">+ ${esc(c.code)}</button>`).join('')}</div>` : `<div class="tiny mut">${W.projectId ? "Typ de DP-code hieronder; nieuwe DP's worden automatisch aan het project toegevoegd." : 'Kies het project, of typ direct een DP-code: het project wordt herkend aan het voorvoegsel.'}</div>`;
    $$('.chip', box).forEach((b) => b.addEventListener('click', () => {
      const c = S.get('tpcodes', b.dataset.code);
      W.tpRows.push({ id: S.newId('t'), code: c.code, projectId: c.projectId || W.projectId || null, status: 'geupload', note: '' });
      if (!W.firstTp) W.firstTp = c.code;
      A.markDp(c.code, c.projectId || W.projectId, 'geupload', W.date);
      this.renderTp(); scheduleSave(0);
    }));
  },
  renderTp() {
    const box = $('#tp-rows');
    box.innerHTML = W.tpRows.length ? W.tpRows.map((r, i) => { const p = A.rowProject(r, W); const st = L.dpRowStatus(r); return `<tr data-i="${i}">
      <td class="idx"><span class="badge acc">${i + 1}</span></td>
      <td class="code" data-l="DP-code"><input data-tf="code" list="dl-codes" value="${esc(r.code || '')}" placeholder="GN-AZJ-ODP101" autocomplete="off" autocapitalize="characters" aria-label="DP-code"></td>
      <td class="wt small" data-l="Project">${p ? esc(p.name) : '<span class="mut">—</span>'}</td>
      <td class="st" data-l="Status"><span class="badge ok" data-st="${st}">Geüpload</span></td>
      <td class="note" data-l="Opmerking"><input data-tf="note" value="${esc(r.note || '')}" placeholder="optioneel" aria-label="Opmerking"></td>
      <td class="del"><button class="btn sm ic ghost danger" data-del aria-label="DP verwijderen">${ic('trash')}</button></td></tr>`; }).join('') : '<tr><td colspan="6"><div class="empty">Nog geen DP\'s. Kies hierboven een DP of voeg er een toe.</div></td></tr>';
    $$('tr[data-i]', box).forEach((row) => {
      const i = Number(row.dataset.i);
      row.addEventListener('input', (e) => {
        const f = e.target.dataset.tf; if (!f) return; const r = W.tpRows[i];
        r[f] = e.target.value;
        this.refreshDerived(); scheduleSave();
      });
      row.addEventListener('change', (e) => {
        const f = e.target.dataset.tf; const r = W.tpRows[i];
        if (f !== 'code') return;
        const c = L.normCode(e.target.value); e.target.value = c; r.code = c;
        const known = c && S.get('tpcodes', c);
        const p = (known && known.projectId && S.get('projects', known.projectId)) || (c && projectForCode(c)) || (W.projectId && S.get('projects', W.projectId)) || null;
        r.projectId = p ? p.id : null;
        if (p && !W.projectId) { W.projectId = p.id; W.projectName = p.name; $('#f-proj').value = p.id; this.renderQuick(); }
        row.querySelector('td.wt').innerHTML = p ? esc(p.name) : '<span class="mut">—</span>';
        if (c) A.markDp(c, r.projectId, L.dpRowStatus(r), W.date);
        if (c && !W.firstTp) W.firstTp = c;
        this.refreshDerived(); this.renderDpSelect(); scheduleSave(0);
      });
      row.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return; const r = W.tpRows[i];
        if (b.dataset.v) { r.status = b.dataset.v; $$('.seg button', row).forEach((x) => x.classList.toggle('on', x === b)); if (L.normCode(r.code)) A.markDp(r.code, r.projectId || (A.rowProject(r, W) || {}).id, r.status, W.date); this.refreshDerived(); scheduleSave(0); }
        else if (b.dataset.del !== undefined && await confirmBox('DP verwijderen?', `${r.code || 'Deze regel'} wordt van deze werkdag verwijderd. Gekoppelde foto's blijven bewaard.`, 'Verwijderen', true)) {
          W.photos.forEach((p) => { if (p.tpRow === r.id) { p.tpRow = null; p.tpCode = p.tpCode || r.code; } });
          W.tpRows.splice(i, 1); this.renderTp(); this.renderPhotos(); scheduleSave(0);
        }
      });
    });
    this.renderQuick(); this.renderDpSelect(); this.refreshDerived();
  },
  renderDpSelect() {
    const s = $('#ph-dp'); if (!s) return; const v = s.value;
    s.innerHTML = '<option value="">Geen DP</option>' + W.tpRows.filter((r) => L.normCode(r.code)).map((r) => `<option value="${esc(r.id)}">${esc(L.normCode(r.code))}</option>`).join('');
    s.value = W.tpRows.some((r) => r.id === v) ? v : '';
  },
  renderPauses() {
    const box = $('#pz');
    box.innerHTML = W.pauses.length ? W.pauses.map((p, i) => `<div class="row" data-i="${i}" style="margin-bottom:6px"><span class="tiny mut" style="width:52px">Pauze ${i + 1}</span><input type="time" data-pz="start" value="${esc(p.start || '')}" style="width:auto;flex:1" aria-label="Begin"><button class="btn sm" data-pnow="start">Nu</button><span class="mut">–</span><input type="time" data-pz="end" value="${esc(p.end || '')}" style="width:auto;flex:1" aria-label="Einde"><button class="btn sm" data-pnow="end">Nu</button><span class="num b" style="width:44px;text-align:right">${p.start && p.end ? L.fmtDur(L.diff(p.start, p.end).min) : ''}</span><button class="btn sm ic ghost danger" data-pdel aria-label="Pauze verwijderen">${ic('trash')}</button></div>`).join('') : '<div class="tiny mut">Geen pauzes geregistreerd.</div>';
    $$('[data-i]', box).forEach((row) => {
      const i = Number(row.dataset.i);
      row.addEventListener('input', (e) => { const f = e.target.dataset.pz; if (f) { W.pauses[i][f] = e.target.value; this.refreshDerived(); scheduleSave(); } });
      row.addEventListener('change', () => this.renderPauses());
      row.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.pnow) { W.pauses[i][b.dataset.pnow] = L.nowHHMM(); this.renderPauses(); this.refreshDerived(); scheduleSave(0); }
        else if (b.dataset.pdel !== undefined && await confirmBox('Pauze verwijderen?', 'Deze pauze wordt niet meer afgetrokken van de werktijd.', 'Verwijderen', true)) { W.pauses.splice(i, 1); this.renderPauses(); this.refreshDerived(); scheduleSave(0); }
      });
    });
  },
  refreshDerived() {
    const c = L.computeDay(W), t = W.times;
    const upl = new Set(W.tpRows.filter((r) => L.normCode(r.code) && L.dpRowStatus(r) === 'geupload').map((r) => L.normCode(r.code))).size;
    const rng = (a, b) => (t[a] && t[b] ? `${t[a]}–${t[b]}` : '');
    const row = (l, f, v, hl) => `<tr${hl ? ' class="hl"' : ''}><td>${l}${f ? `<span class="f">${f}</span>` : ''}</td><td>${v}</td></tr>`;
    $('#calc').innerHTML = `<table class="calc">
      ${row('Reistijd heen', rng('departHome', 'arriveSite'), dur(c.travelOut))}
      ${row('Werktijd bruto', rng('arriveSite', 'endWork'), dur(c.workGross))}
      ${c.pausesRegistered ? row('Pauze', c.pauseCount + '×', dur(c.pauses)) : ''}
      ${row('Werkuren', 'op locatie − pauzes', dur(c.netWork), true)}
      ${row('Tijd op locatie', rng('arriveSite', 'departSite'), dur(c.onSite))}
      ${row('Reistijd terug', rng('departSite', 'arriveHome'), dur(c.travelBack))}
      ${row('Reistijd totaal', 'heen + terug', dur(c.travelTotal, c.travelPartial))}
      ${row('Aanwezig incl. reizen', rng('departHome', 'arriveHome'), dur(c.presence), true)}
      ${row('Gereden kilometers', '', kmTxt(c.km))}
      ${row("DP's ingemeten", A.dayProjects(W).join(', '), String(c.tp.uniqueCodes), true)}
      ${row('Waarvan geüpload', '', String(upl))}</table>`;
    $('#tp-tot').innerHTML = `<div><b>${c.tp.uniqueCodes}</b>DP's</div><div><b>${upl}</b>geüpload</div>`;
    const ws = L.warnings(W, S.list('workdays'), S.settings());
    $('#warns').innerHTML = ws.length ? ws.map((a) => `<div class="alert ${a.level}">${esc(a.text)}</div>`).join('') : `<div class="alert ok">${ic('check')}<div>Werkdag is compleet.</div></div>`;
    $('#st-badge').innerHTML = statusBadge(W);
    const done = W.status === 'afgerond';
    $('#b-done').innerHTML = done ? 'Werkdag heropenen' : `${ic('check')} Werkdag afronden`; $('#b-done').className = done ? 'btn' : 'btn pri'; $('#b-done').style.width = '100%';
    const set = (k, v) => { const s = $('#k-' + k); if (s) s.classList.toggle('done', !!v); };
    set('T', t.departHome && t.arriveSite && t.endWork && t.departSite && t.arriveHome && c.km !== null); set('C', c.tp.uniqueCodes);
    set('F', W.photos.some((p) => !p.deleted)); set('O', W.remarks || W.endNotes || W.arrivalNotes); set('G', W.report && W.report.text); set('H', W.reports.length);
  },
  async toggleDone() {
    if (W.status === 'afgerond') { W.status = 'concept'; W.completedAt = null; this.refreshDerived(); scheduleSave(0); return; }
    const ws = L.warnings({ ...W, status: 'afgerond' }, S.list('workdays'), S.settings()).filter((a) => a.level !== 'info');
    if (ws.length && !(await modal(`<h2>Werkdag afronden?</h2><div class="alerts">${ws.map((a) => `<div class="alert ${a.level}">${esc(a.text)}</div>`).join('')}</div><p class="tiny mut">Ontbrekende gegevens blijven als "ontbreekt" zichtbaar. Je kunt alles later aanpassen.</p><div class="acts"><button class="btn" data-close>Terug</button><button class="btn pri" data-close="ok">Toch afronden</button></div>`))) return;
    W.status = 'afgerond'; W.completedAt = Date.now();
    for (const r of W.tpRows) if (L.normCode(r.code)) await A.markDp(r.code, (A.rowProject(r, W) || {}).id, L.dpRowStatus(r), W.date);
    this.refreshDerived(); scheduleSave(0); toast('Werkdag afgerond');
  },
  changeDate() {
    modal(`<h2>Datum wijzigen</h2><p class="small mut">Week, jaar en dag worden opnieuw berekend; het registratienummer blijft gelijk.</p><div><label for="cd">Datum</label><input type="date" id="cd" value="${esc(W.date)}"></div><div class="acts"><button class="btn" data-close>Annuleren</button><button class="btn pri" id="cd-ok">Opslaan</button></div>`);
    $('#cd-ok').addEventListener('click', async () => { const d = $('#cd').value; if (!L.parseISODate(d)) { toast('Ongeldige datum', true); return; } Object.assign(W, L.dayMeta(d)); closeModal(true); dirty = true; await saveNow(); this.render(); toast('Datum gewijzigd'); });
  },

  /* ----- Foto's ----- */
  async addPhotos(files, cat, rowId) {
    if (!files.length) return;
    const row = rowId ? W.tpRows.find((r) => r.id === rowId) : null;
    if (row) cat = 'tp';
    let n = 0, geoN = 0; const dpGeo = [];
    for (const f of files) {
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name)) { toast(`${f.name} is geen foto`, true); continue; }
      const localId = await S.putBlob(f, f.name); if (!localId) { toast('Foto kon niet worden opgeslagen', true); continue; }
      const thumbLocalId = await S.putThumb(f, f.name);
      const geo = (await A.fileGeo(f)) || (n === 0 && files.indexOf(f) === 0 ? await A.deviceGeo() : null);
      if (geo) geoN++;
      W.photos.push({ id: S.newId('f'), localId, thumbLocalId, assetId: null, cat, tpRow: row ? row.id : null, tpCode: row ? L.normCode(row.code) : '', caption: '', takenAt: f.lastModified || Date.now(), addedAt: Date.now(), name: f.name, type: f.type, size: f.size, inPdf: true, geo: geo || null });
      if (geo && row) dpGeo.push(geo);
      n++;
    }
    dirty = true; await saveNow(); this.renderPhotos(); this.refreshDerived();
    let dpSet = false; if (row && dpGeo.length) dpSet = await A.setDpGeo(row.code, dpGeo[0]);
    toast(`${L.pl(n, 'foto', "foto's")} opgeslagen${geoN ? ` · locatie gevonden${dpSet ? ' en op ' + L.normCode(row.code) + ' gezet' : ''}` : ''}${navigator.onLine ? '' : ' (offline, upload volgt)'}`);
  },
  // GPS-camera: foto maken, locatie + adres + tijd erop zetten en GPS in de EXIF schrijven.
  async gpsPhoto(f, from) {
    const row = $('#ph-dp') && $('#ph-dp').value ? W.tpRows.find((r) => r.id === $('#ph-dp').value) : null;
    const t = W.times || {};
    const cat = row ? 'tp' : from === 'F' ? $('#ph-cat').value : !t.arriveSite ? 'aankomst' : !t.endWork ? 'werk' : !t.arriveHome ? 'einde' : 'overig';
    const busy = $('#gps-' + from) || null; if (busy) busy.classList.add('busy');
    toast('Locatie en tijd worden op de foto gezet…');
    try {
      const warm = gpsWarm; gpsWarm = null;
      const live = (async () => (warm ? await warm : null) || (await A.deviceGeo()))();
      let g = (await Promise.race([live, new Promise((r) => setTimeout(() => r(null), 3000))])) || (await A.fileGeo(f)) || (A.lastGeo ? A.lastGeo(120000) : null) || (await Promise.race([live, new Promise((r) => setTimeout(() => r(null), 5000))]));
      const at = Date.now();
      const code = row ? L.normCode(row.code) : '';
      const hideName = (S.settings().stamp || {}).name === false;
      const note = [code && 'DP ' + code, hideName ? '' : W.projectName, hideName ? '' : A.nameOf(W)].filter(Boolean).join(' · ');
      const { blob, addr } = await window.GPSCAM.stamp(f, { geo: g, at, note, label: W.projectName || '' });
      const hm = L.nowHHMM().replace(':', '');
      const name = `GPS_${W.date}_${hm}${code ? '_' + code : ''}.jpg`;
      const localId = await S.putBlob(new File([blob], name, { type: 'image/jpeg', lastModified: at }), name);
      if (!localId) { toast('Foto kon niet worden opgeslagen', true); return; }
      const thumbLocalId = await S.putThumb(blob, name);
      const id = S.newId('f');
      W.photos.push({ id, localId, thumbLocalId, assetId: null, cat, tpRow: row ? row.id : null, tpCode: code, caption: '', takenAt: at, addedAt: Date.now(), name, type: 'image/jpeg', size: blob.size, inPdf: true, geo: g || null, stamped: true, addr: addr ? [addr.head, addr.addr].filter(Boolean).join(' · ') : '' });
      dirty = true; await saveNow(); this.renderPhotos(); this.refreshDerived();
      if (g && row) await A.setDpGeo(row.code, g);
      toast(g ? `GPS-foto opgeslagen${addr && addr.head ? ' · ' + addr.head : ''}` : 'Foto opgeslagen met tijd, zonder locatie. Zet locatie aan op je telefoon.', !g);
      this.viewPhoto(id);
    } catch (e) { toast('GPS-foto mislukt: ' + (e && e.message || e), true); }
    finally { if (busy) busy.classList.remove('busy'); }
  },
  async renderPhotos() {
    const g = $('#gal'); if (!g) return;
    const ph = W.photos.filter((p) => !p.deleted);
    $('#ph-count').textContent = ph.length;
    const rowCode = (p) => { const r = p.tpRow && W.tpRows.find((x) => x.id === p.tpRow); return r ? L.normCode(r.code) : p.tpCode; };
    g.innerHTML = ph.length ? L.FOTO_CATS.map(([k, l]) => { const list = ph.filter((p) => p.cat === k); return list.length ? `<h4>${esc(l)} (${list.length})</h4>` + list.map((p) => `<button class="pht" data-id="${esc(p.id)}" aria-label="Foto bekijken"><img alt="" loading="lazy">${p.assetId ? '' : '<span class="pend">lokaal</span>'}${p.geo ? `<span class="gpin" title="Locatie bekend">${ic('pin')}</span>` : ''}${rowCode(p) || p.caption ? `<span class="cap">${esc(rowCode(p) ? rowCode(p) + ' ' : '')}${esc(p.caption || '')}</span>` : ''}</button>`).join('') : ''; }).join('') : '<div class="tiny mut" style="grid-column:1/-1">Kies het type foto (en eventueel de DP) en maak of kies foto\'s. Originelen worden bewaard.</div>';
    for (const p of ph) { const u = p.thumbId ? S.assetUrl(p.thumbId) : await S.blobUrl(p); const img = $(`.pht[data-id="${CSS.escape(p.id)}"] img`, g); if (img && u) img.src = u; }
  },
  async viewPhoto(id) {
    const p = W.photos.find((x) => x.id === id); if (!p) return;
    const u = await S.blobUrl(p);
    const rows = W.tpRows.filter((r) => L.normCode(r.code));
    modal(`<h2>${esc(L.catLabel(p.cat))}</h2><div class="viewer"><img src="${esc(u || '')}" alt="Foto"></div>
      <div class="tiny mut">${esc(p.name || '')} · ${esc(L.fmtDateShort(W.date))} · week ${L.isoWeek(W.date).week}${p.takenAt ? ' · ' + esc(L.fmtTimestamp(p.takenAt)) : ''} · ${p.assetId ? 'veilig opgeslagen' : 'lokaal, upload volgt'}</div>
      ${p.geo ? `<div class="row geo">${ic('pin')}<span class="small">${p.addr ? esc(p.addr) + '<br>' : ''}${esc(L.fmtGeo(p.geo))} <span class="mut">· ${esc(A.GEO_SRC[p.geo.src] || '')}</span></span><span class="grow"></span>${A.geoLink(p.geo, 'Open in Google Maps')}</div>` : '<div class="tiny mut">Geen locatie in deze foto.</div>'}
      <div class="fg"><div><label for="pv-cat">Type</label><select id="pv-cat">${L.FOTO_CATS.map(([k, l]) => `<option value="${k}"${k === p.cat ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div><label for="pv-tp">DP</label><select id="pv-tp"><option value="">Geen</option>${rows.map((r) => `<option value="${esc(r.id)}"${r.id === p.tpRow ? ' selected' : ''}>${esc(L.normCode(r.code))}</option>`).join('')}</select></div>
      <div><label for="pv-cap">Bijschrift</label><input id="pv-cap" value="${esc(p.caption || '')}"></div></div>
      <label class="chk"><input type="checkbox" id="pv-pdf"${p.inPdf !== false ? ' checked' : ''}> Opnemen in PDF-rapport</label>
      <div class="acts"><button class="btn danger" id="pv-del">${ic('trash')} Verwijderen</button><span class="grow"></span>${p.assetId ? `<a class="btn" href="${esc(Store.assetUrl(p.assetId))}" target="_blank" rel="noopener">${ic('open')} Origineel</a>` : ''}<button class="btn" data-close>Sluiten</button><button class="btn pri" id="pv-save">Opslaan</button></div>`, { wide: true, noFocus: true });
    $('#pv-save').addEventListener('click', () => {
      p.cat = $('#pv-cat').value; const r = W.tpRows.find((x) => x.id === $('#pv-tp').value);
      p.tpRow = r ? r.id : null; p.tpCode = r ? L.normCode(r.code) : ''; if (p.cat === 'tp' && !r) p.cat = 'werk';
      p.caption = $('#pv-cap').value.trim(); p.inPdf = $('#pv-pdf').checked;
      closeModal(true); this.renderPhotos(); scheduleSave(0); toast('Foto bijgewerkt');
    });
    $('#pv-del').addEventListener('click', async () => { closeModal(null); if (await confirmBox('Foto verwijderen?', 'De foto gaat naar de prullenbak in het archief en blijft herstelbaar tot je hem daar definitief verwijdert.', 'Verwijderen', true)) { p.deleted = true; p.deletedAt = Date.now(); this.renderPhotos(); this.refreshDerived(); scheduleSave(0); toast('Foto verwijderd (herstelbaar)'); } });
  },

  /* ----- Verslag ----- */
  checkReport() {
    const ta = $('#f-report'); if (!ta) return; const txt = ta.value;
    const c = L.computeDay(W);
    const durs = [c.travelOut, c.workGross, c.onSite, c.travelBack, c.presence, c.pauses, c.netWork, c.travelTotal].filter((x) => x !== null && x !== undefined).map((x) => L.fmtDur(x));
    const known = new Set(Object.values(W.times).filter(Boolean).concat(W.pauses.flatMap((p) => [p.start, p.end]).filter(Boolean), durs).map((x) => x.padStart(5, '0')));
    const unknown = [...new Set((txt.match(/\b\d{1,2}[:.]\d{2}\b/g) || []).map((x) => x.replace('.', ':').padStart(5, '0')))].filter((x) => !known.has(x));
    const codes = new Set(W.tpRows.map((r) => L.normCode(r.code)).filter(Boolean));
    const unk = [...new Set(txt.toUpperCase().match(/\b[A-Z0-9]{2,6}-[A-Z0-9]{2,4}-[A-Z]{2,4}\d{1,4}\b/g) || [])].filter((x) => !codes.has(x));
    const msgs = [];
    if (unknown.length) msgs.push(`Tijden in het verslag die niet geregistreerd zijn: ${unknown.join(', ')}.`);
    if (unk.length) msgs.push(`DP-codes in het verslag die niet bij deze dag horen: ${unk.join(', ')}.`);
    $('#ai-check').innerHTML = msgs.map((m) => `<div class="alert warn">${esc(m)}</div>`).join('');
    const r = W.report || {};
    $('#rep-meta').textContent = r.text ? `Bron: ${r.source || 'handmatig'}${r.at ? ' · ' + L.fmtTimestamp(r.at) : ''}${r.editedAt ? ' · aangepast ' + L.fmtTimestamp(r.editedAt) : ''}` : '';
  },
  async writeAI() {
    if (!CAP.sample) return;
    if ($('#f-report').value.trim() && !(await confirmBox('Verslag opnieuw schrijven?', 'Het huidige verslag wordt vervangen. Eerder gemaakte PDF\'s blijven ongewijzigd.', 'Opnieuw schrijven'))) return;
    await saveNow();
    const facts = L.reportFacts(W, A.rowProjName(W));
    const prompt = `Schrijf een kort, zakelijk dagverslag in professioneel Nederlands voor een inmeter in de glasvezelaanleg (onderaannemer). De inmeter loopt DP-gebieden af, scant ze in en uploadt de scan. Het verslag gaat naar de aannemer.

Regels:
- Gebruik UITSLUITEND de gegevens in het JSON-blok. Verzin niets.
- Wat niet in de gegevens staat, noem je niet. Schrijf nooit dat iets ontbreekt of niet is geregistreerd.
- Geen aansluitingen, meters, afmetingen, weer of toelichting.
- Tijden, kilometers en de lijst met DP-codes staan al apart in het rapport: herhaal die NIET.
- Schrijf 1 tot 3 zinnen: op welke datum hoeveel DP's zijn ingemeten en voor welke projecten, en dat ze geüpload zijn. Voeg daarna eventuele opmerkingen toe, kort.
- Geen markdown, geen kopjes, geen opsomming, geen groet of handtekening. Maximaal 70 woorden.

Gegevens:
${JSON.stringify(facts, null, 1)}

Geef alleen de tekst van het verslag.`;
    const st = $('#ai-st'), btn = $('#ai-go'), ta = $('#f-report');
    btn.disabled = true; st.innerHTML = '<span class="spin"></span> schrijven…';
    try {
      const r = await CAP.sample(prompt, { modelTier: 'default', cache: false, onText: ({ text }) => { ta.value = text; } });
      const txt = (r.text || '').trim(); ta.value = txt;
      W.report = { text: txt, source: 'ai', at: Date.now() }; this.checkReport(); scheduleSave(0);
      st.textContent = 'Concept klaar, controleer de tekst';
    } catch (e) {
      st.textContent = '';
      toast(e && e.code === 'not_granted' ? 'Geen toestemming voor AI. Gebruik het standaardverslag.' : e && e.code === 'rate_limited' ? 'AI is even druk. Probeer het zo opnieuw.' : 'AI-verslag mislukt: ' + (e && (e.message || e.code)), true);
      if (W.report && W.report.text) ta.value = W.report.text;
    } finally { btn.disabled = false; }
  },

  /* ----- PDF ----- */
  async makePdf() {
    await saveNow();
    const btn = $('#pdf-go'); btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = '<span class="spin"></span> bezig…';
    try {
      const v = (Math.max(0, W.lastV || 0, ...W.reports.map((r) => r.v)) || 0) + 1;
      const blob = await A.buildDayPdf(W, v);
      const filename = `Dagrapport_${W.date}_v${v}.pdf`;
      const localId = await S.putBlob(blob, filename);
      W.reports.push({ id: S.newId('r'), v, createdAt: Date.now(), localId, assetId: null, filename, size: blob.size });
      dirty = true; await saveNow(); this.renderVersions(); this.refreshDerived();
      toast(`PDF versie ${v} bewaard`); saveFile(filename, blob);
    } catch (e) { console.error(e); toast('PDF maken mislukt: ' + (e && e.message), true); }
    finally { btn.disabled = false; btn.innerHTML = old; }
  },
  renderVersions() {
    const box = $('#vers'); if (!box) return;
    const vs = W.reports.slice().sort((a, b) => b.v - a.v);
    box.innerHTML = vs.length ? vs.map((r, i) => `<div class="ver">${ic('pdf')}<b>v${r.v}</b>${i === 0 ? '<span class="badge acc">nieuwste</span>' : ''}<span class="mut grow">${esc(L.fmtTimestamp(r.createdAt))}${r.size ? ' · ' + Math.round(r.size / 1024) + ' kB' : ''}${r.assetId ? '' : ' · lokaal'}</span>${r.assetId ? `<a class="btn sm" href="${esc(Store.assetUrl(r.assetId))}" target="_blank" rel="noopener">${ic('open')} Openen / printen</a>` : ''}<button class="btn sm" data-dl="${esc(r.id)}">${ic('dl')} Downloaden / delen</button><button class="btn sm ic danger" data-rdel="${esc(r.id)}" aria-label="PDF v${r.v} verwijderen" title="Verwijderen">${ic('trash')}</button></div>`).join('') : '<div class="empty">Nog geen PDF gemaakt. Elke nieuwe versie wordt apart bewaard.</div>';
    $$('[data-dl]', box).forEach((b) => b.addEventListener('click', async () => { const r = W.reports.find((x) => x.id === b.dataset.dl); try { saveFile(r.filename, await S.getBlob(r)); } catch (e) { toast(e.message, true); } }));
    $$('[data-rdel]', box).forEach((b) => b.addEventListener('click', async () => {
      const r = W.reports.find((x) => x.id === b.dataset.rdel); if (!r) return;
      if (!(await confirmBox(`PDF v${r.v} verwijderen?`, `${r.filename} wordt definitief verwijderd. Dit kan niet ongedaan worden gemaakt. Je kunt altijd een nieuwe versie maken; die krijgt een nieuw versienummer.`, 'Verwijderen', true))) return;
      W.reports = W.reports.filter((x) => x.id !== r.id); W.lastV = Math.max(W.lastV || 0, r.v);
      dirty = true; await saveNow(); if (r.assetId) S.deleteAsset(r.assetId);
      this.renderVersions(); this.refreshDerived(); toast(`PDF v${r.v} verwijderd`);
    }));
  },
};

async function loadImageForPdf(p) {
  const blob = await S.getBlob(p);
  let src;
  try { src = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch (e) { src = await new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('Foto niet leesbaar')); img.src = URL.createObjectURL(blob); }); }
  const sc = Math.min(1, 1600 / Math.max(src.width, src.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(src.width * sc); cv.height = Math.round(src.height * sc);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(src, 0, 0, cv.width, cv.height);
  return { data: cv.toDataURL('image/jpeg', 0.82), w: cv.width, h: cv.height };
}
async function logoForPdf() { const s = S.settings(); if (!s.logo) return null; try { return await loadImageForPdf(s.logo); } catch (e) { return null; } }
A.loadImageForPdf = loadImageForPdf; A.logoForPdf = logoForPdf;
A.buildDayPdf = async function (w, v) {
  const { jsPDF, autoTable } = await pdfLibs();
  const rowCode = (id) => { const r = (w.tpRows || []).find((x) => x.id === id); return r ? L.normCode(r.code) : ''; };
  const w2 = { ...w, photos: (w.photos || []).filter((p) => !p.deleted && p.inPdf !== false).map((p) => (p.tpRow ? { ...p, tpCode: rowCode(p.tpRow) || p.tpCode } : p)) };
  const doc = await window.PDF.dayReport({ jsPDF, autoTable, loadImage: loadImageForPdf }, w2, { settings: { ...S.settings(), employee: A.nameOf(w) }, project: A.projOf(w), nameOf: A.rowProjName(w), projects: A.dayProjects(w), clients: A.dayClients(w), version: v, generatedAt: Date.now(), logo: await logoForPdf() });
  return doc.output('blob');
};
}
