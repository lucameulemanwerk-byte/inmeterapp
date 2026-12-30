/* Projectkeuze: één, meerdere of alle projecten tegelijk.
   - Eén keuze geldt voor Weekrapport, Maandrapport en Archief (bewaard op dit toestel).
   - Leeg = alle projecten.
   - Werkdagen met meerdere projecten tellen mee als er minstens één gekozen project op staat;
     de DP's van niet-gekozen projecten vallen dan weg, zodat totalen en lijsten kloppen en niets dubbel telt. */
{
'use strict';
const A = window.APP, S = window.Store;
const KEY = 'gw-proj-sel';
let openId = null, unhook = null; // blijft open als het scherm opnieuw wordt opgebouwd
const esc = (s) => A.esc(s);

function get() {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { ids = []; }
  return Array.isArray(ids) ? ids.filter((id) => S.get('projects', id)) : [];
}
function set(ids) { try { localStorage.setItem(KEY, JSON.stringify([...new Set(ids)])); } catch (e) { /* vol of geblokkeerd */ } }

// Project-id's van een werkdag: uit de DP-regels, anders het project van de dag.
function dayIds(w) {
  const out = new Set();
  for (const r of w.tpRows || []) { if (!L.normCode(r.code)) continue; const p = A.rowProject(r, w); if (p) out.add(p.id); }
  for (const id of w.projectIds || []) out.add(id);
  if (!out.size && w.projectId) out.add(w.projectId);
  return out;
}
function scope(days, ids) {
  ids = ids || get();
  if (!ids.length) return days;
  const want = new Set(ids), out = [];
  for (const w of days) {
    const has = dayIds(w);
    if (![...has].some((id) => want.has(id))) continue;
    const rows = (w.tpRows || []).filter((r) => { if (!L.normCode(r.code)) return true; const p = A.rowProject(r, w); return p ? want.has(p.id) : false; });
    out.push(rows.length === (w.tpRows || []).length ? w : { ...w, tpRows: rows });
  }
  return out;
}
const names = (ids) => ids.map((id) => (S.get('projects', id) || {}).name).filter(Boolean);
function label(ids) {
  const n = names(ids);
  if (!n.length) return 'Alle projecten';
  if (n.length <= 2) return n.join(', ');
  return `${n.length} projecten`;
}

function html(id) {
  const ids = get(), list = A.projects();
  const sel = new Set(ids);
  return `<div class="pp" id="${id}">
    <button type="button" class="pp-btn" aria-haspopup="listbox" aria-expanded="${openId === id}"><span class="pp-lab">${esc(label(ids))}</span>${ids.length ? `<span class="pp-n">${ids.length}</span>` : ''}<svg class="pp-car" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button>
    <div class="pp-pop" role="listbox" aria-multiselectable="true"${openId === id ? '' : ' hidden'}>
      ${list.length ? `<label class="pp-row pp-all"><input type="checkbox" data-all${ids.length ? '' : ' checked'}><span>Alle projecten</span></label>
      <div class="pp-list">${list.map((p) => `<label class="pp-row"><input type="checkbox" data-id="${esc(p.id)}"${sel.has(p.id) ? ' checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div>
      <div class="pp-ft"><button type="button" class="btn sm" data-clear${ids.length ? '' : ' disabled'}>Wissen</button><button type="button" class="btn sm pri" data-ok>Klaar</button></div>`
      : '<div class="pp-empty">Nog geen projecten. Maak ze aan bij Projecten.</div>'}
    </div></div>`;
}

function bind(root, id, onChange) {
  const el = root.querySelector('#' + id); if (!el) return;
  const btn = el.querySelector('.pp-btn'), pop = el.querySelector('.pp-pop');
  const outside = (e) => { if (!el.contains(e.target)) close(); };
  const esc_ = (e) => { if (e.key === 'Escape') { close(); btn.focus(); } };
  const hook = () => { if (unhook) unhook(); document.addEventListener('click', outside, true); document.addEventListener('keydown', esc_); unhook = () => { document.removeEventListener('click', outside, true); document.removeEventListener('keydown', esc_); unhook = null; }; };
  const place = () => {
    const vw = document.documentElement.clientWidth || window.innerWidth;
    if (vw <= 560) { const br = btn.getBoundingClientRect(); Object.assign(pop.style, { position: 'fixed', left: '8px', right: '8px', top: Math.round(br.bottom + 6) + 'px', maxWidth: 'none', minWidth: '0' }); return; }
    Object.assign(pop.style, { position: '', left: '0px', right: '', top: '', maxWidth: '', minWidth: '' });
    const r = pop.getBoundingClientRect(), over = r.right - (vw - 8); if (over > 0) pop.style.left = Math.max(-r.left + 8, -over) + 'px';
  };
  const onScroll = () => { if (!pop.hidden) place(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); openId = null; if (unhook) unhook(); };
  btn.addEventListener('click', () => {
    if (!pop.hidden) { close(); return; }
    pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); openId = id; place(); hook();
  });
  if (openId === id) { place(); hook(); }
  const sync = () => {
    const ids = [...el.querySelectorAll('[data-id]:checked')].map((c) => c.dataset.id);
    const all = el.querySelector('[data-all]'); if (all) all.checked = !ids.length;
    const cl = el.querySelector('[data-clear]'); if (cl) cl.disabled = !ids.length;
    el.querySelector('.pp-lab').textContent = label(ids);
    const n = el.querySelector('.pp-n');
    if (ids.length) { if (n) n.textContent = ids.length; else btn.querySelector('.pp-car').insertAdjacentHTML('beforebegin', `<span class="pp-n">${ids.length}</span>`); } else if (n) n.remove();
    set(ids); onChange(ids);
  };
  el.querySelectorAll('[data-id]').forEach((c) => c.addEventListener('change', sync));
  const all = el.querySelector('[data-all]');
  if (all) all.addEventListener('change', () => { el.querySelectorAll('[data-id]').forEach((c) => { c.checked = false; }); sync(); });
  const cl = el.querySelector('[data-clear]');
  if (cl) cl.addEventListener('click', () => { el.querySelectorAll('[data-id]').forEach((c) => { c.checked = false; }); sync(); });
  const ok = el.querySelector('[data-ok]'); if (ok) ok.addEventListener('click', close);
}

window.PROJPICK = { get, set, scope, dayIds, names, label, html, bind };
}
