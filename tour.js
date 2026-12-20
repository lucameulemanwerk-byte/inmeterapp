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
    { s: ['#tabbar a[data-v="week"]', '#side a[data-v="week"]'], t: 'Weekstaat', x: 'Aan het eind van de week maak je hier met één tik de weekstaat, als PDF of Excel, voor de aannemer of je factuur.' },
    { s: ['#tabbar a[data-v="live"]', '#side a[data-v="live"]'], t: 'Team', dyn: true, x: 'Hier zie je live wat het team doet, en het team ziet jouw incheck, DP\'s en foto\'s.' },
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
    if (!el) { hole.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`; arr.style.display = 'none'; bub.style.left = (W - bw) / 2 + 'px'; bub.style.top = Math.max(m, (H - bub.offsetHeight) / 2) + 'px'; return; }
    const r = el.getBoundingClientRect(); const pad = 6;
    hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${el.closest('#tabbar') && el.classList.contains('plus') ? '50%' : '10px'}`;
    const bh = bub.offsetHeight; const below = r.bottom + pad + 14 + bh < H - m || r.top < H / 2;
    let top = below ? r.bottom + pad + 14 : r.top - pad - 14 - bh; top = Math.max(m, Math.min(top, H - bh - m));
    let left = r.left + r.width / 2 - bw / 2; left = Math.max(m, Math.min(left, W - bw - m));
    bub.style.left = left + 'px'; bub.style.top = top + 'px';
    arr.style.display = 'block'; arr.className = 'tour-arr ' + (below ? 'up' : 'down');
    arr.style.left = Math.max(left + 16, Math.min(r.left + r.width / 2, left + bw - 16)) - 8 + 'px';
    arr.style.top = (below ? top - 8 : top + bh - 8) + 'px';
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
    const steps = (viewer ? KIJKER : INMETER).map((s) => ({ ...s }));
    const root = document.createElement('div'); root.className = 'tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Rondleiding');
    root.innerHTML = '<div class="tour-hole"></div><div class="tour-arr"></div><div class="tour-bub"></div>';
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const a = b.dataset.t; if (a === 'skip') end(true); else if (a === 'prev') go(st.i - 1); else go(st.i + 1); });
    document.body.appendChild(root);
    st = { root, steps, i: 0 };
    addEventListener('resize', place); addEventListener('scroll', place, true); addEventListener('hashchange', onHash); document.addEventListener('keydown', onKey);
    go(0); return true;
  }
  window.TOUR = { start, end: () => end(false), done: () => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } } };
})();
