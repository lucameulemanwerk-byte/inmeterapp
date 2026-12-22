/* Eigen camera in de app (telefoon en tablet).
   Waarom: de gewone camera-app van Android opent traag, en terwijl die open staat sluit Android
   vaak InmeterApp af om geheugen vrij te maken. Dan lijkt de app uit te vallen en is de foto weg.
   Deze camera draait binnen de app: hij opent direct, GPS zoekt al terwijl je richt, en de app
   blijft gewoon open. Lukt de eigen camera niet (geen toestemming, oud toestel), dan opent
   automatisch de gewone camera zoals voorheen. */
{
'use strict';
const A = window.APP;
const touch = () => window.matchMedia && matchMedia('(pointer:coarse)').matches;
const can = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.DataTransfer) && touch() && !sessionStorage.getItem('gw-syscam');

let stream = null, stopT = null, ov = null, active = null;

function stopStream() { clearTimeout(stopT); stopT = null; if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }
async function getStream() {
  clearTimeout(stopT); stopT = null;
  if (stream && stream.getVideoTracks().some((t) => t.readyState === 'live')) return stream;
  stopStream();
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
  return stream;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (active) close(); stopStream(); } });

function native(inp) { inp.dataset.syscam = '1'; try { inp.click(); } finally { setTimeout(() => { delete inp.dataset.syscam; }, 0); } }

function deliver(inp, files) {
  if (!files.length) return;
  const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
  inp.files = dt.files;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}

function close() {
  if (!active) return;
  const { inp, files } = active; active = null;
  if (ov) { ov.remove(); ov = null; }
  document.documentElement.classList.remove('incam-on');
  window.removeEventListener('hashchange', close);
  stopT = setTimeout(stopStream, 15000); // snel opnieuw openen zonder opnieuw te starten
  deliver(inp, files);
}

async function open(inp) {
  const multi = inp.multiple;
  active = { inp, files: [] };
  ov = document.createElement('div');
  ov.className = 'incam';
  ov.innerHTML = `<video playsinline muted autoplay></video>
    <div class="ic-top"><span class="ic-gps" data-st="zoek">GPS zoeken…</span><button class="ic-torch" hidden aria-label="Lamp">Lamp</button></div>
    <div class="ic-msg">Camera starten…</div>
    <div class="ic-bar"><button class="ic-x" aria-label="Sluiten">Sluiten</button><button class="ic-shot" aria-label="Foto maken" disabled></button><button class="ic-done" ${multi ? '' : 'hidden'}>Klaar</button></div>`;
  document.body.appendChild(ov);
  document.documentElement.classList.add('incam-on');
  window.addEventListener('hashchange', close);
  const v = ov.querySelector('video'), shot = ov.querySelector('.ic-shot'), msg = ov.querySelector('.ic-msg'), gps = ov.querySelector('.ic-gps'), done = ov.querySelector('.ic-done');
  ov.querySelector('.ic-x').onclick = () => { if (active) active.files = multi ? active.files : []; close(); };
  done.onclick = close;
  // GPS alvast zoeken terwijl je richt
  A.deviceGeo().then((g) => {
    if (!gps.isConnected) return;
    if (g) { gps.dataset.st = 'ok'; gps.textContent = 'GPS ' + (g.acc ? '±' + Math.round(g.acc) + ' m' : 'gevonden'); if (window.GPSCAM && window.GPSCAM.prep) window.GPSCAM.prep(g); }
    else { gps.dataset.st = 'uit'; gps.textContent = 'Geen GPS · zet locatie aan'; }
  }).catch(() => {});
  let s;
  try { s = await getStream(); }
  catch (e) {
    const me = active && active.inp === inp;
    if (ov && me) { ov.remove(); ov = null; document.documentElement.classList.remove('incam-on'); window.removeEventListener('hashchange', close); active = null; }
    sessionStorage.setItem('gw-syscam', '1');
    if (e && e.name === 'NotAllowedError') A.toast('Camera geweigerd. De gewone camera wordt gebruikt.', true);
    native(inp);
    return;
  }
  if (!active || active.inp !== inp) return;
  v.srcObject = s;
  try { await v.play(); } catch (e) { /* autoplay staat aan; play() kan dubbel zijn */ }
  const ready = () => { msg.hidden = true; shot.disabled = false; };
  if (v.readyState >= 2) ready(); else v.addEventListener('loadeddata', ready, { once: true });
  const track = s.getVideoTracks()[0];
  try {
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.torch) {
      const tb = ov.querySelector('.ic-torch'); let on = false; tb.hidden = false;
      tb.onclick = async () => { on = !on; try { await track.applyConstraints({ advanced: [{ torch: on }] }); tb.classList.toggle('on', on); } catch (e) { on = false; } };
    }
  } catch (e) { /* geen lamp */ }
  shot.onclick = async () => {
    if (shot.disabled || !v.videoWidth) return;
    shot.disabled = true;
    ov.classList.add('flash'); setTimeout(() => ov && ov.classList.remove('flash'), 180);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    c.width = c.height = 0;
    if (!active) return;
    if (!blob) { A.toast('Foto maken mislukt, probeer opnieuw', true); shot.disabled = false; return; }
    const at = Date.now();
    active.files.push(new File([blob], `IMG_${at}.jpg`, { type: 'image/jpeg', lastModified: at }));
    if (!multi) { close(); return; }
    done.textContent = `Klaar (${active.files.length})`;
    shot.disabled = false;
  };
}

document.addEventListener('click', (e) => {
  const inp = e.target;
  if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file' || !inp.hasAttribute('capture')) return;
  if (inp.dataset.syscam || !can() || active) return;
  e.preventDefault();
  open(inp);
}, true);

window.INCAM = { open, close, can };
}
