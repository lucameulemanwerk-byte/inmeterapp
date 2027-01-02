/* Team-cloud voor de losse app (APK): Supabase als gedeelde opslag.
   - Inloggen per persoon; de beheerder keurt nieuwe teamleden goed.
   - Projecten en DP's zijn gedeeld met het hele team; werkdagen zijn per persoon.
   - Live-overzicht (incheck, uitcheck, foto's, locatie) is voor het hele team zichtbaar.
   Levert dezelfde diensten als claude.ai (db, user, assets), zodat de rest van de app niet verandert. */
// Vul hier de gegevens van het Supabase-project in (Project Settings → API).
// De 'publishable/anon key' is bedoeld om in een app te staan; de toegang wordt in de database afgeschermd.
window.CLOUD_CONFIG = window.CLOUD_CONFIG || { url: 'https://ddwvbmpcaofxqtnxyzfp.supabase.co', key: 'sb_publishable_4PWDzH2rX65I1ztqdI2YGQ_ZGxfwTjX' };
(function () {
  'use strict';
  const C = window.claude;
  const CFG = window.CLOUD_CONFIG || {};
  if (!C || !C.standalone || !CFG.url || !CFG.key) return;
  const SHARED = /^data\/users\/[^/]+\/app\/(projects|tpcodes)$/;
  const SKIP = 'gw-cloud-skip';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Kantoorportaal: de website (GitHub Pages) is om mee te kijken en te chatten. De app op de telefoon is voor de inmeters.
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const PORTAL = !NATIVE && (/\.github\.io$/.test(location.hostname) || /[?&]portal=1\b/.test(location.search));
  const APK_URL = 'https://lucameulemanwerk-byte.github.io/inmeterapp/download/InmeterApp.apk';
  if (PORTAL) { document.documentElement.classList.add('portal'); try { document.title = 'InmeterApp · Kantoor'; } catch (e) { /* */ } }
  const CLOUD = window.CLOUD = { on: true, portal: PORTAL, native: NATIVE, apkUrl: APK_URL, sb: null, uid: null, me: null, ready: null, assetUrl: (id) => `${CFG.url}/storage/v1/object/public/files/${encodeURIComponent(id)}` };

  // Uitnodigingslink (…/inmeterapp/?team=CODE): code onthouden en bij het aanmelden alvast invullen.
  const INV = 'gw-invite';
  try {
    const q = new URLSearchParams(location.search); const c = (q.get('team') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4,8}$/.test(c)) { localStorage.setItem(INV, c); q.delete('team'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  } catch (e) { /* */ }
  const invite = () => { try { return localStorage.getItem(INV) || ''; } catch (e) { return ''; } };
  CLOUD.invite = invite;
  CLOUD.inviteLink = (code) => 'https://lucameulemanwerk-byte.github.io/inmeterapp/?team=' + encodeURIComponent(code);
  CLOUD.inviteText = (name, code) => `Doe mee met ons team "${name}" in InmeterApp.\n\n1. Open deze link: ${CLOUD.inviteLink(code)}\n2. Maak een account (naam, e-mail, wachtwoord).\n3. De teamcode ${code} staat dan al klaar.\n\nGebruik je de Android-app? Kies dan "Ik heb een teamcode" en vul ${code} in.`;

  /* ---------- Uitleg voor nieuwe mensen: korte rondleiding vóór het aanmelden ---------- */
  const INTRO = [
    { ic: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', t: 'Maak een foto op locatie', x: 'Tik op de gele camera. Tijd, GPS, adres en een kaartje komen er vanzelf op.', b: 'Geen gedoe met losse apps meer.' },
    { ic: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', t: 'Kies wat het is', x: '<b>Incheck</b>, <b>DP-foto</b>, <b>Werkfoto</b> of <b>Uitcheck</b>. Je werkdag en je uren vullen zich vanzelf.', b: 'Eén tik per foto.' },
    { ic: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', t: "DP's worden groen", x: 'Op de DP-kaart is <b>rood</b> nog open en <b>groen</b> geüpload. Een DP-foto maakt hem meteen groen.', b: 'Altijd zien wat er nog moet.' },
    { ic: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>', t: 'Weekrapport met één tik', x: 'Werkuren, gereden kilometers en DP\'s per project. Als PDF of Excel, klaar voor de aannemer.', b: 'Nooit meer uren overtikken.' },
    { ic: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', t: 'Live meekijken en chatten', x: 'Aannemer en planner zien live wie waar is, elke DP en elke foto. Even iets vragen? Gebruik de chat.', b: 'Alles bij het werk, zonder WhatsApp.' },
    { ic: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>', t: 'Zo begin je', x: '<ol class="intro-ol"><li><b>Account maken</b> met naam, e-mail en wachtwoord.</li><li><b>Teamcode</b> invullen, of zelf een team starten.</li><li><b>Klaar</b>: de app laat je daarna stap voor stap zien waar alles zit.</li></ol>', b: 'Gratis. Werkt op telefoon, tablet en computer.' },
  ];
  function intro(done) {
    let i = 0;
    const box = document.createElement('div'); box.className = 'intro'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Zo werkt InmeterApp');
    const draw = () => {
      const s = INTRO[i], last = i === INTRO.length - 1;
      box.innerHTML = `<div class="intro-card">
        <div class="intro-top"><span>Zo werkt InmeterApp</span><button class="intro-x" data-i="skip" aria-label="Sluiten">Overslaan</button></div>
        <div class="intro-art"><div class="intro-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.ic}</svg></div><div class="intro-bub">${s.b}</div></div>
        <div class="intro-n">${i + 1} / ${INTRO.length}</div><h2>${s.t}</h2><div class="intro-x2">${s.x}</div>
        <div class="intro-dots">${INTRO.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="intro-acts">${i ? '<button class="btn" data-i="prev">Vorige</button>' : '<span></span>'}<button class="btn pri big" data-i="next">${last ? 'Account maken' : 'Volgende <span aria-hidden="true">→</span>'}</button></div></div>`;
      const nb = box.querySelector('[data-i="next"]'); if (nb) nb.focus({ preventScroll: true });
    };
    const close = (go) => { try { localStorage.setItem('gw-intro-seen', '1'); } catch (e) { /* */ } box.remove(); document.removeEventListener('keydown', key); done && done(go); };
    const key = (e) => { if (e.key === 'Escape') close(false); else if (e.key === 'ArrowRight') { if (i < INTRO.length - 1) { i++; draw(); } } else if (e.key === 'ArrowLeft') { if (i) { i--; draw(); } } };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const a = b.dataset.i; if (a === 'skip') close(false); else if (a === 'prev') { i = Math.max(0, i - 1); draw(); } else if (i === INTRO.length - 1) close(true); else { i++; draw(); } });
    let sx = null; box.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (dx < -50 && i < INTRO.length - 1) { i++; draw(); } else if (dx > 50 && i) { i--; draw(); } });
    document.addEventListener('keydown', key); document.body.appendChild(box); draw();
  }
  CLOUD.intro = intro;

  function loadLib() {
    if (window.supabase) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/supabase.js'; s.onload = res; s.onerror = () => rej(new Error('Supabase-bibliotheek niet gevonden')); document.head.appendChild(s); });
  }

  /* ---------- Database-adapter (Firestore-achtige vorm die store.js en live.js gebruiken) ---------- */
  function makeDb(sb, uid) {
    const scopeOf = (collPath) => { const m = collPath.match(SHARED); if (m) return CLOUD.team ? 't/' + CLOUD.team + '/' + m[1] : 't/' + m[1]; if (collPath === 'live' && CLOUD.team) return 'live/' + CLOUD.team; return collPath; };
    const listeners = new Map(); // scope -> Set(fn)
    let channel = null;
    function ensureChannel() {
      if (channel) return;
      channel = sb.channel('docs-' + uid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (p) => {
          const op = p.old && p.old.path; const sc = (p.new && p.new.scope) || (p.old && p.old.scope) || (op ? op.slice(0, op.lastIndexOf('/')) : ''); const set = sc && listeners.get(sc);
          if (set) for (const fn of set) fn(p);
        })
        .subscribe((st) => { if (st === 'SUBSCRIBED') for (const set of listeners.values()) for (const fn of set) fn(); });
    }
    async function fetchScope(scope) {
      const out = []; let from = 0;
      for (;;) {
        const { data, error } = await sb.from('docs').select('id,data').eq('scope', scope).range(from, from + 999);
        if (error) throw error;
        out.push(...data); if (data.length < 1000) break; from += 1000;
      }
      return out;
    }
    function coll(collPath) {
      const scope = scopeOf(collPath);
      return {
        doc: (id) => docRef(collPath, scope, String(id)),
        onSnapshot(cb, onErr) {
          // Eerst alles ophalen; daarna alleen de gewijzigde regel verwerken (geen volledige download bij elke wijziging van een collega).
          let alive = true, t = null, te = null, busy = false, again = false, cache = null;
          const emitNow = () => { if (alive && cache) cb({ docs: [...cache].map(([id, data]) => ({ id, data: () => data })), metadata: { fromCache: false } }); };
          const run = async () => {
            if (!alive) return; if (busy) { again = true; return; } busy = true;
            try { const rows = await fetchScope(scope); if (alive) { cache = new Map(rows.map((r) => [r.id, r.data])); emitNow(); } }
            catch (e) { if (onErr) onErr(e); }
            finally { busy = false; if (again) { again = false; run(); } }
          };
          const kick = (p) => {
            const ev = p && p.eventType;
            if (cache && !busy && ev && ev !== 'DELETE' && p.new && p.new.id && p.new.data && typeof p.new.data === 'object') { cache.set(String(p.new.id), p.new.data); clearTimeout(te); te = setTimeout(emitNow, 120); return; }
            if (cache && !busy && ev === 'DELETE' && p.old && (p.old.id || p.old.path)) { cache.delete(String(p.old.id || p.old.path.split('/').pop())); clearTimeout(te); te = setTimeout(emitNow, 120); return; }
            clearTimeout(t); t = setTimeout(run, 250);
          };
          if (!listeners.has(scope)) listeners.set(scope, new Set());
          listeners.get(scope).add(kick); ensureChannel(); run();
          const onVis = () => { if (!document.hidden) kick(); }; const onOn = () => kick();
          document.addEventListener('visibilitychange', onVis); window.addEventListener('online', onOn);
          const iv = setInterval(() => kick(), 120000); // vangnet als realtime even wegvalt
          return () => { alive = false; clearInterval(iv); listeners.get(scope).delete(kick); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', onOn); };
        },
      };
    }
    function docRef(collPath, scope, id) {
      const path = scope + '/' + id;
      return {
        collection: (name) => coll(collPath + '/' + id + '/' + name),
        async get() { const { data, error } = await sb.from('docs').select('data').eq('path', path).maybeSingle(); if (error) throw error; return { exists: !!data, data: () => (data ? data.data : undefined) }; },
        async set(d) { const { error } = await sb.from('docs').upsert({ path, scope, id, data: d, updated_by: uid, updated_at: new Date().toISOString() }); if (error) throw error; },
        async delete() { const { error } = await sb.from('docs').delete().eq('path', path); if (error) throw error; },
      };
    }
    function anyPath(path) {
      const parts = path.split('/').filter(Boolean);
      if (parts.length % 2 === 1) return coll(parts.join('/'));
      const id = parts.pop(); const cp = parts.join('/'); return docRef(cp, scopeOf(cp), id);
    }
    return { doc: (p) => anyPath(p), collection: (p) => anyPath(p) };
  }

  function makeAssets(sb) {
    return {
      async upload(blob) {
        const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' })[blob.type] || 'bin';
        const id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)) + '.' + ext;
        const { error } = await sb.storage.from('files').upload(id, blob, { contentType: blob.type || 'application/octet-stream', upsert: false });
        if (error) throw error;
        return { id, sizeBytes: blob.size };
      },
      async delete(id) { await sb.storage.from('files').remove([id]); },
      async list() { return { usage: null }; },
    };
  }

  /* ---------- Inlogscherm ---------- */
  function screen(html) {
    let el = document.getElementById('auth');
    if (!el) { el = document.createElement('div'); el.id = 'auth'; document.body.appendChild(el); }
    el.innerHTML = `<div class="auth-card"><div class="auth-logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg></div><h1>InmeterApp</h1>${html}</div>`;
    return el;
  }
  function privacyOverlay() {
    const o = document.createElement('div'); o.className = 'priv-ov';
    o.innerHTML = `<div class="priv-box"><h2>Privacyverklaring</h2>${window.PRIVACY_HTML || ''}<button class="btn pri big" data-x>Sluiten</button></div>`;
    o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-x]')) o.remove(); }); document.body.appendChild(o);
  }
  CLOUD.showPrivacy = privacyOverlay;
  const webUrl = () => (location.protocol === 'https:' && location.hostname !== 'localhost' ? location.origin + location.pathname : undefined);
  const closeScreen = () => { const el = document.getElementById('auth'); if (el) el.remove(); };

  function loginForm(sb, msg) {
    return new Promise((resolve) => {
      let mode = 'welkom', role = 'inmeter';
      const ROLE = {
        inmeter: { t: 'Ik ben inmeter', s: "Ik meet in, maak foto's en scan DP's", ic: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>' },
        kijker: { t: 'Ik kijk mee', s: "Aannemer of planner: live alle projecten, DP's en foto's", ic: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' },
      };
      const draw = (note, err) => {
        let el;
        if (mode === 'welkom' && PORTAL) {
          const inv = invite();
          el = screen(`<p class="auth-sub">Kantoorportaal: kijk live mee met je inmeters en chat met het team.</p>
            ${inv ? `<div class="auth-inv"><b>Je bent uitgenodigd voor een team.</b> Maak een account; de teamcode <b>${esc(inv)}</b> staat dan al klaar.</div>` : ''}
            <ul class="portal-feat"><li><b>Live overzicht</b> wie waar is, incheck en uitcheck</li><li><b>Projecten en DP's</b> met foto's en locatie</li><li><b>Chat</b> direct met de inmeters</li></ul>
            <button class="btn pri big" id="au-in">Inloggen</button>
            <button class="btn big" id="au-up" style="margin-top:8px">Account maken</button>
            ${note ? `<div class="auth-note">${esc(note)}</div>` : ''}
            <div class="portal-app"><b>Ben je inmeter?</b> Inmeten, foto's en DP's doe je met de app op je telefoon. <a href="${APK_URL}" id="au-apk">Download de Android-app</a></div>`);
          el.querySelector('#au-in').onclick = () => { mode = 'in'; draw(); };
          el.querySelector('#au-up').onclick = () => { role = 'kijker'; mode = 'up'; draw(); };
        } else if (mode === 'welkom') {
          const inv = invite();
          el = screen(`<p class="auth-sub">Werk registreren en live meekijken met het hele team.</p>
            ${inv ? `<div class="auth-inv"><b>Je bent uitgenodigd voor een team.</b> Kies hieronder wie je bent en maak een account. De teamcode <b>${esc(inv)}</b> staat dan al klaar.</div>` : ''}
            <button class="intro-open" id="au-intro"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z"/></svg><span><b>Nieuw hier? Bekijk hoe het werkt</b><small>6 korte stappen, 30 seconden</small></span></button>
            <div class="role-pick">${Object.entries(ROLE).map(([k, r]) => `<button class="role" data-role="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${r.ic}</svg><span><b>${r.t}</b><small>${esc(r.s)}</small></span></button>`).join('')}</div>
            <ol class="how"><li><b>Account maken</b> met je naam en e-mail.</li><li><b>Goedkeuring</b>: de beheerder laat je toe tot het team.</li><li><b>Klaar</b>: inmeters tikken op de camera, meekijkers zien alles live.</li></ol>
            ${note ? `<div class="auth-note">${esc(note)}</div>` : ''}
            <button class="auth-link" id="au-in">Ik heb al een account: inloggen</button>
            <button class="auth-link mut" id="au-skip">Zonder account verder (alleen op dit toestel)</button>`);
          el.querySelectorAll('[data-role]').forEach((b) => { b.onclick = () => { role = b.dataset.role; mode = 'up'; draw(); }; });
          el.querySelector('#au-in').onclick = () => { mode = 'in'; draw(); };
          el.querySelector('#au-intro').onclick = () => intro((go) => { if (go) { const b = document.querySelector('#auth [data-role="inmeter"]'); if (b) { b.classList.add('pulse'); b.focus(); } } });
          let seen = false; try { seen = !!(localStorage.getItem('gw-intro-seen') || localStorage.getItem('gw-tour-done')); } catch (e) { /* */ }
          if (!seen && !note) setTimeout(() => { if (document.getElementById('au-intro')) intro((go) => { if (go) { const b = document.querySelector('#auth [data-role="inmeter"]'); if (b) { b.classList.add('pulse'); b.focus(); } } }); }, 300);
        } else {
          if (mode === 'forgot') {
            el = screen(`<p class="auth-sub">Vul je e-mailadres in. Je krijgt een mail met een link om een nieuw wachtwoord te kiezen.</p>
              <form id="au-ff"><label>E-mail<input id="au-mail" type="email" autocomplete="email" required inputmode="email"></label>
              ${err ? `<div class="auth-err">${esc(err)}</div>` : ''}${note ? `<div class="auth-note">${esc(note)}</div>` : ''}
              <button class="btn pri big" type="submit">Herstelmail sturen</button></form>
              <p class="tiny mut" style="margin-top:10px">Geen mail ontvangen? Kijk in je spam, of vraag de beheerder van je team om een tijdelijk wachtwoord (Instellingen → Teams).</p>
              <button class="auth-link" id="au-back">Terug naar inloggen</button>`);
            el.querySelector('#au-back').onclick = () => { mode = 'in'; draw(); };
            el.querySelector('#au-ff').onsubmit = async (e) => {
              e.preventDefault(); const email = el.querySelector('#au-mail').value.trim(); const b = el.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Bezig…';
              const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: webUrl() });
              if (error && /rate|limit/i.test(error.message || '')) { draw('', 'Er zijn net te veel mails verstuurd. Probeer het over een uur opnieuw, of vraag de beheerder om een tijdelijk wachtwoord.'); return; }
              if (error && /network|fetch/i.test(error.message || '')) { draw('', 'Geen verbinding. Probeer het opnieuw.'); return; }
              mode = 'in'; draw('Als dit e-mailadres een account heeft, is er een herstelmail verstuurd. Open de link in de mail.');
            };
            return;
          }
          el = screen(`<p class="auth-sub">${mode === 'in' ? 'Log in met je e-mail en wachtwoord.' : (PORTAL ? 'Account maken om mee te kijken en te chatten.' : `Account maken als <b>${role === 'kijker' ? 'meekijker' : 'inmeter'}</b>.`)}</p>
          <form id="au-f" autocomplete="on">
            ${mode === 'up' ? '<label>Naam<input id="au-name" autocomplete="name" required placeholder="Voor- en achternaam"></label>' : ''}
            ${mode === 'up' && role === 'kijker' ? '<label>Bedrijf<input id="au-comp" autocomplete="organization" placeholder="bijv. aannemer of opdrachtgever"></label>' : ''}
            <label>E-mail<input id="au-mail" type="email" autocomplete="email" required inputmode="email"></label>
            <label>Wachtwoord<input id="au-pw" type="password" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required minlength="6" placeholder="minstens 6 tekens"></label>
            ${mode === 'up' ? '<label class="chk au-ok"><input type="checkbox" id="au-ok" required> Ik ga akkoord met de <a href="#" id="au-priv">privacyverklaring</a></label>' : ''}
            ${err ? `<div class="auth-err">${esc(err)}</div>` : ''}${note ? `<div class="auth-note">${esc(note)}</div>` : ''}
            <button class="btn pri big" type="submit">${mode === 'in' ? 'Inloggen' : 'Account maken'}</button>
          </form>
          ${mode === 'in' ? '<button class="auth-link" id="au-forgot">Wachtwoord vergeten?</button>' : ''}
          <button class="auth-link" id="au-back">Terug</button>`);
          const fg = el.querySelector('#au-forgot'); if (fg) fg.onclick = () => { mode = 'forgot'; draw(); };
          const pv = el.querySelector('#au-priv'); if (pv) pv.onclick = (e) => { e.preventDefault(); privacyOverlay(); };
          el.querySelector('#au-back').onclick = () => { mode = 'welkom'; draw(); };
          el.querySelector('#au-f').onsubmit = async (e) => {
            e.preventDefault();
            const email = el.querySelector('#au-mail').value.trim(), password = el.querySelector('#au-pw').value;
            const name = mode === 'up' ? el.querySelector('#au-name').value.trim() : '';
            const company = el.querySelector('#au-comp') ? el.querySelector('#au-comp').value.trim() : '';
            const b = el.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Bezig…';
            try {
              if (mode === 'up') {
                const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, role, company, consent: new Date().toISOString() } } });
                if (error) throw error;
                if (data.session) { resolve(data.session); return; }
                const r = await sb.auth.signInWithPassword({ email, password });
                if (r.error) { mode = 'in'; draw('Account gemaakt. Bevestig eerst je e-mail via de link in je mailbox en log daarna in.'); return; }
                resolve(r.data.session);
              } else {
                const { data, error } = await sb.auth.signInWithPassword({ email, password });
                if (error) throw error; resolve(data.session);
              }
            } catch (er) {
              const m = String(er && er.message || er);
              draw('', /invalid login/i.test(m) ? 'E-mail of wachtwoord klopt niet.' : /not confirmed/i.test(m) ? 'Je e-mail is nog niet bevestigd. Kijk in je mailbox.' : /already registered/i.test(m) ? 'Dit e-mailadres heeft al een account. Log in.' : /network|fetch/i.test(m) ? 'Geen verbinding. Probeer het opnieuw.' : m);
            }
          };
        }
        const sk = el.querySelector('#au-skip'); if (sk) sk.onclick = () => { try { localStorage.setItem(SKIP, '1'); } catch (e) { /* */ } closeScreen(); resolve(null); };
      };
      draw(msg);
    });
  }

  const ME_KEY = 'gw-cloud-me';
  async function membership(sb, session) {
    const uid = session.user.id;
    let { data: me, error } = await sb.from('members').select('*').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    if (!me) {
      const md = session.user.user_metadata || {};
      const row = { user_id: uid, name: md.name || (session.user.email || '').split('@')[0], email: session.user.email || '', role: md.role === 'kijker' ? 'kijker' : 'inmeter' };
      let r = await sb.from('members').insert(row).select('*').single();
      if (r.error && /role/.test(r.error.message || '')) { delete row.role; r = await sb.from('members').insert(row).select('*').single(); }
      if (r.error) throw r.error; me = r.data;
    }
    try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* */ }
    return me;
  }
  function teamScreen(sb, session, me) {
    return new Promise((resolve) => {
      const draw = (err) => {
        const el = screen(`<p class="auth-sub">Hoi ${esc(me.name || '')}. Bij welk team hoor je?</p>
          <div class="team-pick">
            <form class="tp-opt" id="au-join"><b>Ik heb een teamcode</b><small>Gekregen van je werkgever of collega.</small><input id="au-code" required maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="bijv. K7PX2M"><button class="btn pri" type="submit">Aanmelden bij team</button></form>
            <form class="tp-opt" id="au-new"><b>Nieuw team starten</b><small>Voor je eigen bedrijf. Jij wordt beheerder en nodigt anderen uit met een code.</small><input id="au-tname" required placeholder="Bedrijfsnaam"><button class="btn" type="submit">Team starten</button></form>
          </div>
          ${err ? `<div class="auth-err">${esc(err)}</div>` : ''}
          <button class="auth-link" id="au-out">Uitloggen</button>`);
        el.querySelector('#au-out').onclick = async () => { await sb.auth.signOut(); location.reload(); };
        const inv = invite();
        if (inv && !err) { const ci = el.querySelector('#au-code'); ci.value = inv; const f = el.querySelector('#au-join'); f.classList.add('pulse'); f.insertAdjacentHTML('afterbegin', '<span class="tp-hint">Je code staat al klaar. Tik op <b>Aanmelden bij team</b>.</span>'); }
        const go = async (fn, args, b) => {
          b.disabled = true; b.textContent = 'Bezig…';
          const { error } = await sb.rpc(fn, args);
          if (error) { draw(/Onbekende/i.test(error.message || '') ? 'Deze teamcode bestaat niet. Controleer de code.' : /network|fetch/i.test(error.message || '') ? 'Geen verbinding. Probeer het opnieuw.' : error.message); return; }
          try { localStorage.removeItem(INV); } catch (e) { /* */ }
          const { data } = await sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle();
          resolve(data || me);
        };
        el.querySelector('#au-join').onsubmit = (e) => { e.preventDefault(); go('join_team', { team_code: el.querySelector('#au-code').value.trim().toUpperCase() }, e.target.querySelector('button')); };
        el.querySelector('#au-new').onsubmit = (e) => { e.preventDefault(); go('create_team', { team_name: el.querySelector('#au-tname').value.trim() }, e.target.querySelector('button')); };
      };
      draw();
    });
  }
  function newPassword(sb) {
    return new Promise((resolve) => {
      const draw = (err) => {
        const el = screen(`<p class="auth-sub">Kies een nieuw wachtwoord.</p><form id="au-np"><label>Nieuw wachtwoord<input id="au-pw" type="password" autocomplete="new-password" required minlength="6" placeholder="minstens 6 tekens"></label><label>Nog een keer<input id="au-pw2" type="password" autocomplete="new-password" required minlength="6"></label>${err ? `<div class="auth-err">${esc(err)}</div>` : ''}<button class="btn pri big" type="submit">Opslaan</button></form>`);
        el.querySelector('#au-np').onsubmit = async (e) => {
          e.preventDefault(); const a = el.querySelector('#au-pw').value, b2 = el.querySelector('#au-pw2').value;
          if (a !== b2) { draw('De twee wachtwoorden zijn niet gelijk.'); return; }
          const { error } = await sb.auth.updateUser({ password: a }); if (error) { draw(error.message); return; }
          resolve(true);
        };
      };
      draw();
    });
  }
  function waitApproval(sb, session, me) {
    return new Promise((resolve) => {
      const el = screen(`<p class="auth-sub">Hoi ${esc(me.name || '')}, je aanvraag is verstuurd<span id="au-tn"></span>.</p><div class="auth-note">De beheerder moet je nog toelaten tot het team (in de app: <b>Instellingen → Teams</b>, op de website: <b>Account</b>). Zodra dat gebeurd is, ga je hier vanzelf verder.</div>
        <button class="btn pri big" id="au-chk">Opnieuw controleren</button><button class="auth-link" id="au-out">Uitloggen</button>`);
      if (me.team_id) sb.from('teams').select('name').eq('id', me.team_id).maybeSingle().then(({ data }) => { const s = el.querySelector('#au-tn'); if (s && data) s.textContent = ' naar ' + data.name; });
      const check = async () => { const { data } = await sb.from('members').select('*').eq('user_id', session.user.id).maybeSingle(); if (!data) { clearInterval(iv); location.reload(); return; } if (data.approved) { clearInterval(iv); resolve(data); } };
      const iv = setInterval(check, 10000);
      el.querySelector('#au-chk').onclick = check;
      el.querySelector('#au-out').onclick = async () => { clearInterval(iv); await sb.auth.signOut(); location.reload(); };
    });
  }

  /* ---------- Opstart ---------- */
  CLOUD.ready = (async () => {
    try {
      await loadLib();
      const sb = CLOUD.sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      const h = new URLSearchParams(location.hash.replace(/^#/, '')); let linkNote = '';
      if (h.get('access_token') && h.get('type') === 'recovery') {
        history.replaceState(null, '', location.pathname + location.search);
        const r = await sb.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') || '' });
        if (!r.error) await newPassword(sb); else linkNote = 'De herstellink werkt niet meer. Vraag een nieuwe aan.';
      } else if (h.get('error_code') || h.get('error_description')) {
        history.replaceState(null, '', location.pathname + location.search);
        linkNote = /expired/i.test(h.get('error_code') + h.get('error_description')) ? 'De herstellink is verlopen. Vraag een nieuwe aan via "Wachtwoord vergeten?".' : 'De link werkt niet. Probeer het opnieuw.';
      }
      let { data: { session } } = await sb.auth.getSession();
      if (!session) {
        if (localStorage.getItem(SKIP) && !linkNote && !PORTAL) return null;
        session = await loginForm(sb, linkNote);
        if (!session) return null;
      }
      let me;
      // Snel opstarten: met een bekend, goedgekeurd lidmaatschap meteen door; de controle loopt op de achtergrond.
      const known = (() => { try { return JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch (e) { return null; } })();
      if (known && known.user_id === session.user.id && known.approved && (!Object.prototype.hasOwnProperty.call(known, 'team_id') || known.team_id)) {
        me = known;
        const sig = (m) => m ? [m.approved, m.role, m.team_id, m.admin, m.is_admin].join('|') : '';
        membership(sb, session).then((fresh) => { if (sig(fresh) !== sig(known)) location.reload(); }).catch(() => {});
      } else try { me = await membership(sb, session); }
      catch (e) {
        // Offline: werk verder met de laatst bekende gegevens; synchroniseren gebeurt zodra er verbinding is.
        const cached = JSON.parse(localStorage.getItem(ME_KEY) || 'null');
        if (cached && cached.user_id === session.user.id && cached.approved) me = cached; else throw e;
      }
      const teams = Object.prototype.hasOwnProperty.call(me, 'team_id');
      if (teams && !me.team_id) me = await teamScreen(sb, session, me);
      if (!me.approved) { me = await waitApproval(sb, session, me); if (!me) return null; }
      CLOUD.team = teams ? me.team_id : null; CLOUD.teams = teams;
      closeScreen();
      CLOUD.uid = session.user.id; CLOUD.me = me; CLOUD.email = session.user.email || '';
      CLOUD.viewer = PORTAL || me.role === 'kijker';
      CLOUD.db = makeDb(sb, CLOUD.uid); CLOUD.assets = makeAssets(sb);
      return CLOUD;
    } catch (e) {
      console.warn('cloud', e); CLOUD.error = String(e && e.message || e); closeScreen(); return null;
    }
  })();

  /* ---------- Hele team: alle werkdagen (voor het overzicht) ---------- */
  CLOUD.teamWorkdays = (cb) => {
    const sb = CLOUD.sb; let alive = true, t = null, te = null, cache = null, busy = false;
    const toW = (scope, id, data) => ({ ...data, id, uid: scope.split('/')[2] });
    const emitNow = () => { if (alive && cache) cb([...cache.values()].filter((w) => !w.deleted)); };
    const run = async () => {
      if (!alive) return; busy = true;
      try {
        const out = new Map(); let from = 0;
        for (;;) {
          const { data, error } = await sb.from('docs').select('scope,id,data').like('scope', 'data/users/%/app/workdays').range(from, from + 999);
          if (error) throw error; for (const r of data) out.set(r.scope + '|' + r.id, toW(r.scope, r.id, r.data)); if (data.length < 1000) break; from += 1000;
        }
        cache = out; emitNow();
      } catch (e) { console.warn('team', e); if (alive) cb(null, e); }
      finally { busy = false; }
    };
    const kick = () => { clearTimeout(t); t = setTimeout(run, 400); };
    const ch = sb.channel('team-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (p) => {
      const sc = (p.new && p.new.scope) || (p.old && p.old.scope) || '';
      if (sc === '*') { kick(); return; }
      if (!/\/app\/workdays$/.test(sc) && !(p.eventType === 'DELETE' && p.old && /\/app\/workdays\//.test(p.old.path || ''))) return;
      if (cache && !busy && p.eventType !== 'DELETE' && p.new && p.new.data && typeof p.new.data === 'object') { cache.set(sc + '|' + p.new.id, toW(sc, String(p.new.id), p.new.data)); clearTimeout(te); te = setTimeout(emitNow, 150); return; }
      kick();
    }).subscribe();
    const iv = setInterval(kick, 120000); const onVis = () => { if (!document.hidden) kick(); };
    document.addEventListener('visibilitychange', onVis);
    run();
    return () => { alive = false; clearInterval(iv); clearTimeout(te); document.removeEventListener('visibilitychange', onVis); try { sb.removeChannel(ch); } catch (e) { /* */ } };
  };

  /* ---------- Meerdere teams (update 4). Zonder update 4 werkt alles zoals voorheen met één team. ---------- */
  CLOUD.multi = null; // null = nog onbekend, true/false na de eerste myTeams()
  const noFn = (e) => /my_teams|function|schema cache|PGRST202|42883/i.test((e && (e.message || e.code)) || '');
  CLOUD.myTeams = async () => {
    if (!CLOUD.teams || CLOUD.multi === false) return null;
    const { data, error } = await CLOUD.sb.rpc('my_teams');
    if (error) { if (noFn(error)) { CLOUD.multi = false; return null; } throw error; }
    CLOUD.multi = true; return data || [];
  };
  CLOUD.members = async () => {
    const ts = await CLOUD.myTeams();
    if (ts) { const t = ts.find((x) => x.id === CLOUD.team); return t ? t.members : []; }
    const { data, error } = await CLOUD.sb.from('members').select('*').order('created_at'); if (error) throw error; return data;
  };
  CLOUD.setMember = async (id, patch, team) => {
    if (CLOUD.multi) {
      const { error } = await CLOUD.sb.rpc('set_member', { team: team || CLOUD.team, member: id, ok: patch.approved === undefined ? null : patch.approved, is_admin: patch.admin === undefined ? null : patch.admin, new_role: patch.role || null });
      if (error) throw error; return;
    }
    const { error } = await CLOUD.sb.from('members').update(patch).eq('user_id', id); if (error) throw error;
  };
  CLOUD.removeMember = async (id, team) => {
    if (CLOUD.multi) { const { error } = await CLOUD.sb.rpc('remove_member', { team: team || CLOUD.team, member: id }); if (error) throw error; return; }
    const { error } = await CLOUD.sb.from('members').delete().eq('user_id', id); if (error) throw error;
  };
  const dropTeamCache = async () => {
    // Projecten en DP's van het vorige team niet laten staan op dit toestel
    try {
      await new Promise((res) => { const r = indexedDB.open('glasvezel-werkregistratie'); r.onsuccess = () => { try { const d = r.result; const t = d.transaction('docs', 'readwrite'); const st = t.objectStore('docs'); const q = st.getAll(); q.onsuccess = () => { for (const x of q.result || []) if (x.coll === 'projects' || x.coll === 'tpcodes') st.delete(x.key); }; t.oncomplete = () => { d.close(); res(); }; t.onerror = () => res(); } catch (e) { res(); } }; r.onerror = () => res(); });
    } catch (e) { /* */ }
    try { localStorage.removeItem(ME_KEY); } catch (e) { /* */ }
  };
  const unsynced = () => { const st = window.Store; return st && st.outbox ? st.outbox.size : 0; };
  CLOUD.switchTeam = async (team) => {
    if (!navigator.onLine) throw new Error('Hiervoor is internet nodig');
    if (unsynced()) { try { await window.Store.flush(); } catch (e) { /* */ } if (unsynced()) throw new Error('Er staan nog wijzigingen klaar om te synchroniseren. Wacht even tot alles gesynchroniseerd is.'); }
    const { error } = await CLOUD.sb.rpc('switch_team', { team }); if (error) throw error;
    screen('<p class="auth-sub">Team wisselen…</p>');
    await dropTeamCache(); location.hash = ''; location.reload();
  };
  CLOUD.createTeam = async (name) => {
    if (unsynced()) { try { await window.Store.flush(); } catch (e) { /* */ } if (unsynced()) throw new Error('Er staan nog wijzigingen klaar om te synchroniseren. Wacht even tot alles gesynchroniseerd is.'); }
    const { error } = await CLOUD.sb.rpc('create_team', { team_name: name }); if (error) throw error;
    screen('<p class="auth-sub">Nieuw team klaarzetten…</p>');
    await dropTeamCache(); location.hash = ''; location.reload();
  };
  CLOUD.joinTeam = async (code) => {
    const { data, error } = await CLOUD.sb.rpc('join_team', { team_code: code });
    if (error) throw new Error(/Onbekende/i.test(error.message || '') ? 'Deze teamcode bestaat niet. Controleer de code.' : error.message);
    if (data && data.switched) { screen('<p class="auth-sub">Team wisselen…</p>'); await dropTeamCache(); location.hash = ''; location.reload(); }
    return data;
  };
  CLOUD.switchRole = async (role) => {
    await CLOUD.setMember(CLOUD.uid, { role });
    const me = { ...CLOUD.me, role }; try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* */ }
    location.hash = ''; location.reload();
  };
  CLOUD.roleSwitch = () => (!PORTAL && CLOUD.me && CLOUD.me.admin ? `<div class="rolesw"><span>Mijn rol</span><div class="seg" id="role-sw"><button data-role="inmeter" class="${CLOUD.viewer ? '' : 'on'}">Inmeter</button><button data-role="kijker" class="${CLOUD.viewer ? 'on' : ''}">Meekijker</button></div></div><p class="tiny mut">Als beheerder wissel je hier tussen de inmeter-app en het meekijk-overzicht.</p>` : '');
  CLOUD.bindRoleSwitch = (root) => { root.querySelectorAll('#role-sw [data-role]').forEach((b) => { b.onclick = () => { if ((b.dataset.role === 'kijker') !== !!CLOUD.viewer) CLOUD.switchRole(b.dataset.role); }; }); };
  CLOUD.teamInfo = async () => { if (!CLOUD.teams) return null; const { data, error } = await CLOUD.sb.from('teams').select('*').eq('id', CLOUD.team).maybeSingle(); if (error) throw error; return data; };
  CLOUD.renameTeam = async (name, team) => { const { error } = await CLOUD.sb.from('teams').update({ name }).eq('id', team || CLOUD.team); if (error) throw error; };
  CLOUD.newTeamCode = async (team) => { const { data, error } = await (CLOUD.multi ? CLOUD.sb.rpc('new_team_code', { team: team || CLOUD.team }) : CLOUD.sb.rpc('new_team_code')); if (error) throw error; return data; };
  CLOUD.setPassword = async (id, pw) => { const { error } = await CLOUD.sb.rpc('admin_set_password', { member: id, new_password: pw }); if (error) throw error; };
  CLOUD.errors = async () => { const { data, error } = await CLOUD.sb.from('app_errors').select('created_at,user_id,version,msg,url').order('created_at', { ascending: false }).limit(30); if (error) throw error; return data; };
  CLOUD.deleteMe = async (fileIds) => {
    const ids = [...new Set((fileIds || []).filter(Boolean))];
    for (let i = 0; i < ids.length; i += 100) { try { await CLOUD.sb.storage.from('files').remove(ids.slice(i, i + 100)); } catch (e) { /* bestanden van anderen blijven staan */ } }
    const { error } = await CLOUD.sb.rpc('delete_me'); if (error) throw error;
    try { await CLOUD.sb.auth.signOut(); } catch (e) { /* */ }
    try { for (const k of [ME_KEY, 'gvwr-uid', SKIP]) localStorage.removeItem(k); indexedDB.deleteDatabase('glasvezel-werkregistratie'); } catch (e) { /* */ }
  };
  // Foutmeldingen automatisch bewaren (max. 10 per sessie, zonder dubbele)
  const sentErr = new Set();
  CLOUD.logError = (msg, stack) => {
    try {
      if (!CLOUD.uid || !CLOUD.teams || sentErr.size >= 10) return; const m = String(msg || '').slice(0, 500);
      if (!m || sentErr.has(m) || /ResizeObserver|Script error|AbortError|NotAllowedError|Failed to fetch|NetworkError|Load failed/i.test(m)) return; sentErr.add(m);
      CLOUD.sb.from('app_errors').insert({ user_id: CLOUD.uid, version: window.APP_VERSION || '', msg: m, stack: String(stack || '').slice(0, 2000), url: location.hash.slice(0, 100), ua: navigator.userAgent.slice(0, 200) }).then(() => {}, () => {});
    } catch (e) { /* */ }
  };
  window.addEventListener('error', (e) => CLOUD.logError(e.message, e.error && e.error.stack));
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; CLOUD.logError(r && r.message || String(r), r && r.stack); });
  CLOUD.signOut = async () => { try { await CLOUD.sb.auth.signOut(); } catch (e) { /* */ } location.reload(); };
  CLOUD.signIn = () => { try { localStorage.removeItem(SKIP); } catch (e) { /* */ } location.reload(); };

  const base = C.use;
  C.use = async (name) => {
    if (name === 'db' || name === 'user' || name === 'assets') {
      const c = await CLOUD.ready; if (!c) return null;
      if (name === 'db') return c.db;
      if (name === 'assets') return c.assets;
      return { id: async () => c.uid, name: async () => c.me.name };
    }
    return base(name);
  };
  C.cloud = true;
})();
