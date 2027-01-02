/* Chat: teamchat en privégesprekken tussen inmeters en meekijkers (zelfde team). Werkt in web en app, live via Supabase. */
{
'use strict';
const A = window.APP;
const { $, $$, esc, ic, toast, modal, closeModal, confirmBox, VIEWS } = A;

const CH = window.CHAT = { ok: false, missing: false, msgs: [], members: [], unread: {}, view: null, pending: [] };
const TEAM = 'team';
const keyRead = () => `chat-read-${window.CLOUD.uid}-${window.CLOUD.team}`;
const readMap = () => { try { return JSON.parse(localStorage.getItem(keyRead()) || '{}'); } catch (e) { return {}; } };
const setRead = (conv, t) => { const m = readMap(); if (!m[conv] || m[conv] < t) { m[conv] = t; try { localStorage.setItem(keyRead(), JSON.stringify(m)); } catch (e) { /* */ } } };
const convOf = (m) => (m.to_user ? (m.user_id === window.CLOUD.uid ? m.to_user : m.user_id) : TEAM);
const ts = (m) => new Date(m.created_at).getTime();
const memberOf = (id) => CH.members.find((x) => x.user_id === id);
const nameOf = (id) => (id === window.CLOUD.uid ? 'Jij' : (memberOf(id) || {}).name || 'Oud teamlid');
const initial = (s) => esc(String(s || '?').trim().charAt(0).toUpperCase() || '?');
const hhmm = (t) => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
const dayKey = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
const dayLabel = (t) => {
  const k = dayKey(t), today = dayKey(Date.now()), y = dayKey(Date.now() - 864e5);
  if (k === today) return 'Vandaag'; if (k === y) return 'Gisteren';
  return new Date(t).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' });
};
const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g, '<br>');
const TEAM_IC = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .6 3.2 2.5 3.5 5.5"/></svg>';
const CHAT_IC = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
CH.icon = CHAT_IC;
CH.send = (conv, body) => send(conv || TEAM, body);

/* ---------- Gegevens ---------- */
async function load() {
  const sb = window.CLOUD.sb;
  const { data, error } = await sb.from('messages').select('id,team_id,user_id,to_user,body,photo,client_id,created_at,deleted').eq('team_id', window.CLOUD.team).order('created_at', { ascending: false }).limit(400);
  if (error) { if (/messages|relation|schema cache|PGRST205|42P01/i.test(error.message || error.code || '')) { CH.missing = true; return; } throw error; }
  const keep = CH.msgs.filter((m) => m._pending);
  CH.msgs = (data || []).slice().sort((a, b) => ts(a) - ts(b));
  for (const p of keep) if (!CH.msgs.some((m) => m.client_id === p.client_id && m.user_id === p.user_id)) CH.msgs.push(p);
}
function upsertMsg(row) {
  if (!row || !row.id || row.team_id !== window.CLOUD.team) return false;
  const i = CH.msgs.findIndex((m) => m.id === row.id || (row.client_id && m.client_id === row.client_id && m.user_id === row.user_id));
  if (i >= 0) CH.msgs[i] = row; else { CH.msgs.push(row); CH.msgs.sort((a, b) => ts(a) - ts(b)); }
  return i < 0;
}
async function loadMembers() { try { CH.members = (await window.CLOUD.members()).filter((m) => m.approved !== false); } catch (e) { /* later opnieuw */ } }

function computeUnread() {
  const r = readMap(); const u = {};
  for (const m of CH.msgs) { if (m.user_id === window.CLOUD.uid || m.deleted) continue; const c = convOf(m); if (ts(m) > (r[c] || 0)) u[c] = (u[c] || 0) + 1; }
  CH.unread = u; const n = Object.values(u).reduce((s, x) => s + x, 0);
  for (const b of $$('.chat-badge')) { b.textContent = n > 99 ? '99+' : String(n); b.hidden = !n; }
  CH.n = n;
  document.title = (n ? `(${n}) ` : '') + 'InmeterApp';
  return n;
}

/* ---------- Versturen (met wachtrij als er geen internet is) ---------- */
const PKEY = () => `chat-pending-${window.CLOUD.uid}`;
const savePending = () => { try { localStorage.setItem(PKEY(), JSON.stringify(CH.msgs.filter((m) => m._pending && !m._photoBlob).map(({ _pending, _failed, ...r }) => r))); } catch (e) { /* */ } };
function newClientId() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
async function send(conv, body, photoBlob) {
  const C = window.CLOUD; body = String(body || '').trim().slice(0, 4000);
  if (!body && !photoBlob) return;
  const m = { id: 'tmp-' + newClientId(), client_id: newClientId(), team_id: C.team, user_id: C.uid, to_user: conv === TEAM ? null : conv, body, photo: null, created_at: new Date().toISOString(), deleted: false, _pending: true, _photoBlob: photoBlob || null, _photoUrl: photoBlob ? URL.createObjectURL(photoBlob) : null };
  CH.msgs.push(m); setRead(conv, Date.now()); savePending(); redraw(true);
  await push(m);
}
async function push(m) {
  const sb = window.CLOUD.sb;
  try {
    if (!navigator.onLine) throw new Error('offline');
    if (m._photoBlob && !m.photo) { const r = await window.CLOUD.assets.upload(m._photoBlob); m.photo = r.id; }
    const row = { team_id: m.team_id, user_id: m.user_id, to_user: m.to_user, body: m.body, photo: m.photo, client_id: m.client_id };
    const { data, error } = await sb.from('messages').insert(row).select('id,team_id,user_id,to_user,body,photo,client_id,created_at,deleted').single();
    if (error && !/duplicate|unique/i.test(error.message || '')) throw error;
    const i = CH.msgs.indexOf(m);
    if (data) { if (i >= 0) CH.msgs.splice(i, 1); upsertMsg(data); } else if (i >= 0) { m._pending = false; m._failed = false; }
    if (m._photoUrl) setTimeout(() => URL.revokeObjectURL(m._photoUrl), 60000);
  } catch (e) {
    m._failed = true; if (!/offline/.test(e.message || '')) console.warn('chat', e);
  }
  savePending(); redraw();
}
async function retryAll() { for (const m of CH.msgs.filter((x) => x._pending && x._failed)) { m._failed = false; await push(m); } }
window.addEventListener('online', () => { if (CH.ok) retryAll(); });

async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.82));
  } catch (e) { return file; }
}

/* ---------- Scherm ---------- */
function convList() {
  const C = window.CLOUD; const last = {};
  for (const m of CH.msgs) last[convOf(m)] = m;
  const people = CH.members.filter((m) => m.user_id !== C.uid);
  const rows = [{ id: TEAM, name: 'Hele team', sub: `${CH.members.length} ${CH.members.length === 1 ? 'persoon' : 'personen'}`, team: true }]
    .concat(people.map((p) => ({ id: p.user_id, name: p.name || p.email || 'Teamlid', sub: p.role === 'kijker' ? 'meekijker' : 'inmeter' })));
  rows.sort((a, b) => (a.team ? -1 : b.team ? 1 : 0) || ((last[b.id] ? ts(last[b.id]) : 0) - (last[a.id] ? ts(last[a.id]) : 0)) || a.name.localeCompare(b.name));
  return rows.map((r) => {
    const l = last[r.id]; const n = CH.unread[r.id] || 0;
    const prev = l ? (l.deleted ? 'Bericht ingetrokken' : (l.user_id === C.uid ? 'Jij: ' : r.team ? nameOf(l.user_id).split(' ')[0] + ': ' : '') + (l.photo || l._photoBlob ? '📷 Foto ' : '') + l.body) : r.sub;
    return `<a class="cv${CH.view === r.id ? ' on' : ''}${n ? ' new' : ''}" href="#chat-${esc(r.id)}"><span class="cav${r.team ? ' t' : ''}">${r.team ? TEAM_IC : initial(r.name)}</span><span class="cvt"><b>${esc(r.name)}</b><span>${esc(prev.slice(0, 90))}</span></span><span class="cvm">${l ? `<small>${dayKey(ts(l)) === dayKey(Date.now()) ? hhmm(ts(l)) : new Date(ts(l)).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' })}</small>` : ''}${n ? `<i>${n}</i>` : ''}</span></a>`;
  }).join('');
}
function threadHtml(conv) {
  const C = window.CLOUD; const list = CH.msgs.filter((m) => convOf(m) === conv);
  if (!list.length) return `<div class="c-empty">${conv === TEAM ? 'Nog geen berichten in de teamchat. Zeg hallo tegen je team.' : `Nog geen berichten met ${esc(nameOf(conv))}.`}</div>`;
  let out = '', day = '', prev = null;
  for (const m of list) {
    const t = ts(m); const d = dayKey(t);
    if (d !== day) { out += `<div class="c-day"><span>${esc(dayLabel(t))}</span></div>`; day = d; prev = null; }
    const mine = m.user_id === C.uid; const grouped = prev && prev.user_id === m.user_id && t - ts(prev) < 5 * 60e3;
    const photo = m._photoUrl || (m.photo ? window.CLOUD.assetUrl(m.photo) : '');
    out += `<div class="msg${mine ? ' me' : ''}${grouped ? ' grp' : ''}${m.deleted ? ' del' : ''}" data-mid="${esc(m.id)}">
      ${!mine && conv === TEAM && !grouped ? `<span class="mn">${esc(nameOf(m.user_id))}</span>` : ''}
      <div class="bub">${m.deleted ? '<i>Bericht ingetrokken</i>' : `${photo ? `<button class="mph" data-ph="${esc(photo)}" aria-label="Foto bekijken"><img src="${esc(photo)}" alt="" loading="lazy" decoding="async"></button>` : ''}${m.body ? `<span class="mt">${linkify(m.body)}</span>` : ''}`}
      <span class="mtm">${hhmm(t)}${mine ? (m._failed ? ' <b class="mfail">niet verstuurd · tik</b>' : m._pending ? ' · …' : ' · ✓') : ''}</span></div></div>`;
    prev = m;
  }
  return out;
}

let draft = {};
VIEWS.chat = {
  key: 'chat',
  mount(el, arg) {
    this.el = el; const C = window.CLOUD;
    if (!C || !C.uid || !C.teams) { el.innerHTML = A.pagehead('Chat') + '<div class="panel"><div class="pb">Log in om met je team te chatten.</div></div>'; return; }
    if (CH.missing) { el.innerHTML = A.pagehead('Chat') + '<div class="panel"><div class="pb stack small"><b>De chat staat nog niet aan in de database.</b><p class="mut">De beheerder voert eenmalig <b>supabase-update-5.sql</b> uit in Supabase (SQL Editor). Daarna werkt de chat meteen.</p></div></div>'; return; }
    const conv = arg && (arg === TEAM || memberOf(arg) || CH.msgs.some((m) => convOf(m) === arg)) ? arg : null;
    CH.view = conv;
    if (CH.ok && !arg && CH.refetch) CH.refetch();
    document.body.classList.toggle('in-chat', !!conv);
    el.innerHTML = `<div class="chat${conv ? ' open' : ''}">
      <aside class="c-list"><div class="c-lh"><h1>Chat</h1></div><nav id="c-convs">${CH.ok ? convList() : '<div class="c-empty">Laden…</div>'}</nav></aside>
      <section class="c-main">${conv ? `<header class="c-h"><a class="btn sm ic c-back" href="#chat" aria-label="Terug">${ic('left')}</a><span class="cav${conv === TEAM ? ' t' : ''}">${conv === TEAM ? TEAM_IC : initial(nameOf(conv))}</span><div class="grow"><b>${esc(conv === TEAM ? 'Hele team' : nameOf(conv))}</b><small>${conv === TEAM ? esc(CH.members.map((m) => m.name.split(' ')[0]).join(', ')) : esc(((memberOf(conv) || {}).role === 'kijker') ? 'meekijker' : 'inmeter')}</small></div></header>
        <div class="c-thread" id="c-thread">${threadHtml(conv)}</div>
        <form class="c-comp" id="c-form"><label class="btn ic c-att" aria-label="Foto sturen" title="Foto sturen">${ic('img')}<input type="file" accept="image/*" id="c-file" hidden></label><textarea id="c-in" rows="1" maxlength="4000" placeholder="Bericht" enterkeyhint="send">${esc(draft[conv] || '')}</textarea><button class="btn pri ic c-send" type="submit" aria-label="Versturen"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button></form>`
      : '<div class="c-none">Kies een gesprek.</div>'}</section></div>`;
    if (!conv) return;
    const th = $('#c-thread', el), inp = $('#c-in', el), f = $('#c-form', el);
    const fit = () => { inp.style.height = 'auto'; inp.style.height = Math.min(140, inp.scrollHeight) + 'px'; };
    fit(); th.scrollTop = th.scrollHeight; setRead(conv, Date.now()); computeUnread();
    inp.addEventListener('input', () => { draft[conv] = inp.value; fit(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value; if (!v.trim()) return; inp.value = ''; draft[conv] = ''; fit(); inp.focus(); send(conv, v); });
    $('#c-file', el).addEventListener('change', async (e) => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; if (!/^image\//.test(fl.type)) { toast('Kies een foto', true); return; } send(conv, inp.value, await shrink(fl)); inp.value = ''; draft[conv] = ''; fit(); });
    th.addEventListener('click', async (e) => {
      const ph = e.target.closest('[data-ph]'); if (ph) { modal(`<div class="viewer"><img src="${esc(ph.dataset.ph)}" alt="Foto"></div><div class="acts"><button class="btn" data-close>Sluiten</button></div>`, { wide: true }); return; }
      const fail = e.target.closest('.mfail'); if (fail) { retryAll(); return; }
      const bub = e.target.closest('.msg.me:not(.del) .bub'); if (!bub || e.target.closest('a')) return;
      const m = CH.msgs.find((x) => x.id === bub.parentElement.dataset.mid); if (!m || m._pending) return;
      if (await confirmBox('Bericht intrekken?', 'Iedereen ziet daarna "Bericht ingetrokken".', 'Intrekken', true)) {
        const { error } = await window.CLOUD.sb.from('messages').update({ deleted: true, body: '', photo: null }).eq('id', m.id);
        if (error) toast(error.message, true); else { Object.assign(m, { deleted: true, body: '', photo: null }); redraw(); }
      }
    });
    if (matchMedia('(pointer:fine)').matches) inp.focus();
  },
  unmount() { CH.view = null; document.body.classList.remove('in-chat'); },
};
function redraw(stick) {
  if (A.current && A.current() !== 'chat') { computeUnread(); return; }
  const el = VIEWS.chat.el; if (!el || !el.isConnected) { computeUnread(); return; }
  if (CH.view) setRead(CH.view, Date.now());
  computeUnread();
  const cv = $('#c-convs', el); if (cv) cv.innerHTML = convList();
  const th = $('#c-thread', el);
  if (th && CH.view) { const atEnd = stick || th.scrollHeight - th.scrollTop - th.clientHeight < 80; th.innerHTML = threadHtml(CH.view); if (atEnd) th.scrollTop = th.scrollHeight; }
}

/* ---------- Opstarten en live bijwerken ---------- */
CH.badges = () => { if (CH.ok) computeUnread(); };
CH.start = async () => {
  const C = window.CLOUD; if (!C || !C.uid || !C.teams || !C.team || CH.started) return; CH.started = true;
  await loadMembers();
  try { await load(); } catch (e) { console.warn('chat', e); }
  if (CH.missing) { redraw(); return; }
  for (const b of $$('.chat-link')) b.hidden = false;
  const tb = $('#tabbar'); if (tb && C.viewer) tb.style.gridTemplateColumns = 'repeat(5,1fr)';
  for (const g of $$('#view a.mob[href="#instellingen"]')) if (!g.parentElement.querySelector('.chat-hd')) g.insertAdjacentHTML('beforebegin', `<a class="btn sm ic chat-hd mob" href="#chat" aria-label="Chat">${CHAT_IC}<i class="chat-badge" hidden></i></a>`);
  try { for (const p of JSON.parse(localStorage.getItem(PKEY()) || '[]')) if (p.team_id === C.team && !CH.msgs.some((m) => m.client_id === p.client_id)) CH.msgs.push({ ...p, _pending: true, _failed: true }); } catch (e) { /* */ }
  CH.ok = true;
  // eerste keer: alles van vóór nu als gelezen tellen, zodat je niet met 400 ongelezen begint
  if (!localStorage.getItem(keyRead())) { const now = Date.now(); setRead(TEAM, now); for (const m of CH.members) setRead(m.user_id, now); }
  redraw(); retryAll();
  let t = null; const refetch = () => { clearTimeout(t); t = setTimeout(async () => { try { await Promise.all([load(), loadMembers()]); redraw(); } catch (e) { /* */ } }, 300); };
  CH.refetch = refetch;
  C.sb.channel('chat-' + C.team + '-' + Math.random().toString(36).slice(2, 6)).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'team_id=eq.' + C.team }, (p) => {
    const row = p.new || {}; if (row.scope !== undefined) { refetch(); return; } if (!row.id || row.body === undefined) return;
    const isNew = upsertMsg(row);
    if (isNew && row.user_id !== C.uid && !row.deleted && !(CH.view === convOf(row) && A.current && A.current() === 'chat' && !document.hidden)) {
      const who = nameOf(row.user_id); const where = row.to_user ? '' : ' in teamchat';
      notify(`${who}${where}: ${row.photo ? '📷 ' : ''}${row.body}`.slice(0, 120), convOf(row));
    }
    redraw();
  }).subscribe();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refetch(); });
  setInterval(() => { if (!document.hidden) refetch(); }, 60000);
};
function notify(text, conv) {
  const t = $('#toast'); t.innerHTML = `<button class="c-toast">${CHAT_IC}<span>${esc(text)}</span></button>`; t.className = 'on';
  t.querySelector('button').onclick = () => { t.className = ''; location.hash = 'chat-' + conv; };
  clearTimeout(notify.t); notify.t = setTimeout(() => { t.className = ''; }, 5000);
  try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { /* */ }
}
}
