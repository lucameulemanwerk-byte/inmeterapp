/* Rondleiding met wolkjes: wijst per stap een knop aan. Overslaan kan altijd; na de laatste stap is hij gehaald. */
(function () {
  'use strict';
  const KEY = 'gw-tour-done';
  const vis = (el) => !!el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
  const pick = (sels) => { for (const s of sels) { const el = [...document.querySelectorAll(s)].find(vis); if (el) return el; } return null; };

  const INMETER = [
    { t: 'Welkom', x: 'Deze korte rondleiding laat in een paar stappen zien hoe je een werkdag vastlegt. Je kunt hem altijd overslaan.' },
    { s: ['#tabbar .plus', '.dash .camb'], t: 'De camera', x: 'Hier begint alles. Maak een foto en kies wat het is: <b>Incheck</b>, <b>DP-foto</b>, <b>Werkfoto</b> of <b>Uitcheck</b>. Tijd en GPS-locatie komen er vanzelf bij.' },
    { s: ['.dash .steps', '.dash .td-empty', '.dash .td-act'], t: 'Je dag in één oogopslag', x: 'Na de incheck zie je hier je tijden: aankomst, einde werk en vertrek. De app laat ook zien wat de volgende stap is.' },
    { s: ['#tabbar a[data-v="kaart"]', '#side a[data-v="kaart"]'], t: 'DP-kaart', x: 'Al je DP\'s per project. <b>Rood</b> is open, <b>groen</b> is geüpload. Een DP-foto maakt een DP meteen groen.' },
    { s: ['#tabbar a[data-v="week"]', '#side a[data-v="week"]'], t: 'Weekrapport', x: 'Aan het eind van de week maak je hier met één tik het weekrapport, als PDF of Excel, voor de aannemer of je factuur.' },
    { s: ['#tabbar a[data-v="live"]', '#side a[data-v="live"]'], t: 'Team', dyn: true, x: 'Hier zie je live wat het team doet, en het team ziet jouw incheck, DP\'s en foto\'s.' },
    { opt: 1, s: ['.chat-hd', '#side .chat-link'], t: 'Chat', x: 'Een vraag aan de planner of een collega? Stuur hier een bericht of foto. Teamchat of privé, zonder WhatsApp.' },
    { s: ['#sync'], t: 'Opgeslagen en verstuurd', x: 'Hier zie je of alles verstuurd is. Zonder bereik bewaart de app alles en stuurt het later vanzelf door.' },
    { s: ['.dh a[href="#instellingen"]', '#side a[data-v="instellingen"]'], t: 'Instellingen en uitleg', x: 'Je naam, standaardproject, herinnering voor uitchecken, licht of donker, en de volledige <b>Uitleg</b>.' },
    { t: 'Klaar!', x: 'Je weet nu hoe het werkt. Ga op locatie naar de gele camera en maak je incheck-foto. Werk je zonder bereik? Alles gaat gewoon door en wordt later verstuurd.' },
  ];
  const KIJKER = [
    { t: 'Welkom', x: 'Als meekijker zie je live alles van het team: wie waar is, elke DP en elke foto. Je kunt niets per ongeluk wijzigen.' },
    { s: ['.figs'], t: 'De cijfers van vandaag', x: 'Hoeveel mensen nu op locatie zijn, hoeveel werkdagen, DP\'s en foto\'s er vandaag zijn.' },
    { s: ['table.reg', '#tm-body'], t: 'Wie is waar', x: 'Per inmeter: hoe laat en waar ingecheckt, wanneer uitgecheckt, op welk project en hoeveel DP\'s.' },
    { s: ['#tm-r'], t: 'Vandaag of 7 dagen', x: 'Wissel tussen vandaag en de afgelopen week.' },
    { s: ['#tabbar a[data-v="tprojs"]', '#side a[data-v="tprojs"]'], t: 'Projecten', x: 'Per project elke DP met status, datum, wie hem deed, de foto\'s en de locatie in Google Maps.' },
    { s: ['#tabbar a[data-v="tfotos"]', '#side a[data-v="tfotos"]'], t: 'Foto\'s', x: 'Alle foto\'s van het team, nieuwste eerst. Filter op persoon, project en soort.' },
    { opt: 1, s: ['#tabbar a[data-v="chat"]', '#side a[data-v="chat"]'], t: 'Chat', x: 'Stuur de inmeters een bericht of foto. Aan het hele team of aan één persoon.' },
    { s: ['#tabbar a[data-v="account"]', '#side a[data-v="account"]'], t: 'Account en uitleg', x: 'Je gegevens, uitloggen en de volledige uitleg.' },
    { t: 'Klaar!', x: 'Alles wat het team vastlegt, verschijnt hier vanzelf. Je hoeft niets te verversen.' },
  ];

  let st = null;
  function end(done) {
    if (!st) return;
    try { if (done) localStorage.setItem(KEY, '1'); } catch (e) { /* */ }
    removeEventListener('resize', place); removeEventListener('scroll', place, true); removeEventListener('hashchange', onHash); document.removeEventListener('keydown', onKey);
    st.root.remove(); st = null;
  }
  function onHash() { end(false); }
  function onKey(e) { if (!st) return; if (e.key === 'Escape') end(true); else if (e.key === 'ArrowRight' || e.key === 'Enter') go(st.i + 1); else if (e.key === 'ArrowLeft') go(st.i - 1); }
  function place() {
    if (!st) return;
    const { root, steps, i } = st; const step = steps[i];
    const hole = root.querySelector('.tour-hole'); const bub = root.querySelector('.tour-bub'); const arr = root.querySelector('.tour-arr');
    const el = step.el && document.contains(step.el) && vis(step.el) ? step.el : null;
    const W = innerWidth, H = innerHeight, m = 12, bw = Math.min(340, W - 2 * m);
    bub.style.width = bw + 'px';
    const pt = root.querySelector('.tour-point'); const dim = root.querySelector('.tour-dim path');
    // Donkere laag met een gat (SVG: werkt ook op telefoons met een hoge pixeldichtheid)
    const hr = el ? (() => { const q = el.getBoundingClientRect(); return { x: q.left - 6, y: q.top - 6, w: q.width + 12, h: q.height + 12 }; })() : null;
    dim.setAttribute('d', `M0 0H${W}V${H}H0Z` + (hr ? `M${hr.x} ${hr.y}h${hr.w}v${hr.h}h${-hr.w}Z` : ''));
    if (!el) { pt.style.display = 'none'; hole.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`; arr.style.display = 'none'; bub.style.left = (W - bw) / 2 + 'px'; bub.style.top = Math.max(m, (H - bub.offsetHeight) / 2) + 'px'; return; }
    const r = el.getBoundingClientRect(); const pad = 6;
    hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${el.closest('#tabbar') && el.classList.contains('plus') ? '50%' : '10px'}`;
    const bh = bub.offsetHeight; const below = r.bottom + pad + 14 + bh < H - m || r.top < H / 2;
    let top = below ? r.bottom + pad + 14 : r.top - pad - 14 - bh; top = Math.max(m, Math.min(top, H - bh - m));
    let left = r.left + r.width / 2 - bw / 2; left = Math.max(m, Math.min(left, W - bw - m));
    bub.style.left = left + 'px'; bub.style.top = top + 'px';
    arr.style.display = 'block'; arr.className = 'tour-arr ' + (below ? 'up' : 'down');
    arr.style.left = Math.max(left + 16, Math.min(r.left + r.width / 2, left + bw - 16)) - 8 + 'px';
    arr.style.top = (below ? top - 8 : top + bh - 8) + 'px';
    // grote pijl die naar de knop wijst (tussen wolkje en knop als er plek is, anders aan de andere kant)
    const cx = r.left + r.width / 2; const room = below ? top - (r.bottom + pad) : (r.top - pad) - (top + bh);
    pt.style.display = 'block'; pt.className = 'tour-point ' + (below ? 'up' : 'down');
    if (room >= 44) { pt.style.left = cx - 20 + 'px'; pt.style.top = (below ? r.bottom + pad + (room - 40) / 2 : top + bh + (room - 40) / 2) + 'px'; }
    else { const up = r.top > 70; pt.className = 'tour-point ' + (up ? 'down' : 'up'); pt.style.left = cx - 20 + 'px'; pt.style.top = (up ? r.top - pad - 46 : r.bottom + pad + 6) + 'px'; if ((up && !below) || (!up && below)) pt.style.display = 'none'; }
  }
  function go(n) {
    if (!st) return;
    if (n < 0) return; if (n >= st.steps.length) { end(true); window.APP && window.APP.toast && window.APP.toast('Rondleiding gehaald'); return; }
    st.i = n; const step = st.steps[n]; const last = n === st.steps.length - 1;
    step.el = step.s ? pick(step.s) : null;
    if (step.el) { const r = step.el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 90) step.el.scrollIntoView({ block: 'center' }); }
    const bub = st.root.querySelector('.tour-bub');
    bub.innerHTML = `<div class="tour-n">${n + 1} / ${st.steps.length}</div><h3>${step.dyn && step.el && step.el.textContent.trim() ? step.el.textContent.trim() : step.t}</h3><p>${step.x}</p>
      <div class="tour-acts">${last ? '' : '<button class="btn ghost" data-t="skip">Overslaan</button>'}<span class="grow"></span>${n > 0 ? '<button class="btn" data-t="prev">Vorige</button>' : ''}<button class="btn pri" data-t="next">${last ? 'Klaar' : n === 0 ? 'Start' : 'Volgende'}</button></div>`;
    place(); requestAnimationFrame(place);
    const nb = bub.querySelector('[data-t="next"]'); if (nb) nb.focus({ preventScroll: true });
  }
  function start(force) {
    try { if (!force && localStorage.getItem(KEY)) return false; } catch (e) { /* */ }
    if (st) end(false);
    const C = window.CLOUD; const viewer = !!(C && C.uid && C.viewer);
    const steps = (viewer ? KIJKER : INMETER).filter((s) => !s.opt || pick(s.s)).map((s) => ({ ...s }));
    const root = document.createElement('div'); root.className = 'tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Rondleiding');
    root.innerHTML = '<svg class="tour-dim" aria-hidden="true"><path fill-rule="evenodd"/></svg><div class="tour-hole"></div><div class="tour-arr"></div><div class="tour-point" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M5 13l7 7 7-7"/></svg></div><div class="tour-bub"></div>';
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const a = b.dataset.t; if (a === 'skip') end(true); else if (a === 'prev') go(st.i - 1); else go(st.i + 1); });
    document.body.appendChild(root);
    st = { root, steps, i: 0 };
    addEventListener('resize', place); addEventListener('scroll', place, true); addEventListener('hashchange', onHash); document.addEventListener('keydown', onKey);
    go(0); return true;
  }
  /* ---------- Wolkjes per scherm: de eerste keer dat je een scherm opent, wijst een wolkje de belangrijkste knop aan ---------- */
  const HINTS = {
    dag: [{ s: ['#gps-T', '[data-snap]'], t: 'Foto met GPS', x: 'Tik hier op locatie. Tijd, adres en een kaartje komen vanzelf op de foto.' }],
    kaart: [{ s: ['#k-bulk'], t: "DP's klaarzetten", x: "Plak of typ hier je DP-codes. Ze staan dan rood klaar en worden groen zodra je een DP-foto maakt." }],
    week: [{ s: ['#wk-pdf'], t: 'Weekrapport maken', x: 'Eén tik: het weekrapport als PDF, klaar voor de aannemer. Met de pijltjes kies je een andere week.' }],
    maand: [{ s: ['#mo-pdf'], t: 'Maandrapport', x: 'Alle werkdagen van de maand in één PDF, met subtotalen per week.' }],
    projecten: [{ s: ['#pj-new'], t: 'Nieuw project', x: 'Maak een project en vul de <b>aannemer / opdrachtgever</b> in. Die komt dan vanzelf in de PDF.' }],
    chat: [{ s: ['#c-convs .cv', '#c-convs'], t: 'Kies een gesprek', x: '<b>Hele team</b> leest iedereen mee. Tik op een naam voor een privégesprek.' }],
    instellingen: [{ s: ['.set-nav'], t: 'Alles op een rij', x: 'Kies bovenaan een onderdeel: account, teams, werkdag, foto, bedrijf en meer.' }],
    tprojs: [{ s: ['#view .click', '#view table'], t: 'Tik op een project', x: "Dan zie je elke DP met status, foto's en de plek op de kaart." }],
    tfotos: [{ s: ['#view select', '#view .seg'], t: "Foto's filteren", x: 'Kies een persoon, project of soort foto. Tik op een foto om hem groot te zien.' }],
  };
  let hint = null;
  function hideHint() { if (!hint) return; hint.root.remove(); removeEventListener('resize', hint.place); removeEventListener('scroll', hint.place, true); hint = null; }
  function showHint(route) {
    const list = HINTS[route]; if (!list || st) return;
    const key = 'gw-hint-' + route; try { if (localStorage.getItem(key) || !localStorage.getItem(KEY) || localStorage.getItem('gw-hints-off')) return; } catch (e) { return; }
    const h = list[0]; const el = pick(h.s); if (!el) return;
    hideHint();
    const root = document.createElement('div'); root.className = 'hint';
    root.innerHTML = `<div class="hint-ring"></div><div class="tour-point"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M5 13l7 7 7-7"/></svg></div><div class="hint-bub" role="status"><b>${h.t}</b><p>${h.x}</p><button class="btn sm pri" data-h="ok">Begrepen</button></div>`;
    document.body.appendChild(root);
    const ring = root.querySelector('.hint-ring'), bub = root.querySelector('.hint-bub'), pt = root.querySelector('.tour-point');
    const place = () => {
      if (!document.contains(el) || !vis(el)) { hideHint(); return; }
      const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, m = 10, bw = Math.min(300, W - 2 * m);
      ring.style.cssText = `left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${Math.min(r.height, 120) + 10}px`;
      bub.style.width = bw + 'px'; const bh = bub.offsetHeight;
      const below = r.top < H / 2; const gap = 52;
      let top = below ? Math.min(r.top + Math.min(r.height, 120), H) + gap : r.top - gap - bh; top = Math.max(m, Math.min(top, H - bh - m));
      let left = r.left + r.width / 2 - bw / 2; left = Math.max(m, Math.min(left, W - bw - m));
      bub.style.left = left + 'px'; bub.style.top = top + 'px';
      pt.className = 'tour-point ' + (below ? 'up' : 'down'); pt.style.left = Math.max(m, Math.min(r.left + r.width / 2, W - m)) - 20 + 'px';
      pt.style.top = (below ? top - 46 : top + bh + 6) + 'px';
    };
    root.querySelector('[data-h="ok"]').addEventListener('click', () => { try { localStorage.setItem(key, '1'); } catch (e) { /* */ } hideHint(); });
    hint = { root, place }; place(); requestAnimationFrame(place);
    addEventListener('resize', place); addEventListener('scroll', place, true);
  }
  addEventListener('hashchange', () => { hideHint(); setTimeout(() => showHint(window.APP && window.APP.current ? window.APP.current() : ''), 700); });
  setTimeout(() => showHint(window.APP && window.APP.current ? window.APP.current() : ''), 1500);

  window.TOUR = { hint: showHint, hideHint, start, end: () => end(false), done: () => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } } };
})();
