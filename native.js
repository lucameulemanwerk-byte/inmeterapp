/* Losse app (Android via Capacitor of gewone browser): vervangt de claude.ai-diensten.
   - Gegevens blijven lokaal op het toestel (IndexedDB); geen cloud-sync.
   - Bestanden (PDF, Excel, ZIP, back-up) gaan via het deelmenu van Android, of als download in een browser.
   - AI-verslag is alleen beschikbaar in de online versie op claude.ai; het standaardverslag werkt overal. */
(function () {
  'use strict';
  if (window.claude) return; // binnen claude.ai: echte diensten gebruiken
  const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip', json: 'application/json', csv: 'text/csv', txt: 'text/plain' };
  const mime = (name) => MIME[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';
  const toBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const safeName = (n) => String(n || 'bestand').replace(/[\\/:*?"<>|]+/g, '_');

  const downloads = {
    async save({ filename, data }) {
      const name = safeName(filename);
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime(name) });
      const C = window.Capacitor, P = C && C.Plugins;
      if (C && C.isNativePlatform && C.isNativePlatform() && P && P.Filesystem && P.Share) {
        const r = await P.Filesystem.writeFile({ path: name, data: await toBase64(blob), directory: 'CACHE' });
        try { await P.Share.share({ title: name, dialogTitle: 'Bestand opslaan of delen', files: [r.uri] }); }
        catch (e) { const err = new Error('Geannuleerd'); err.code = 'declined'; if (/cancel/i.test(String(e && e.message))) throw err; throw e; }
        return;
      }
      const file = new File([blob], name, { type: blob.type || mime(name) });
      if (navigator.canShare && /Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: name }); return; }
        catch (e) { if (e && e.name === 'AbortError') { const err = new Error('Geannuleerd'); err.code = 'declined'; throw err; } }
      }
      const u = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 30000);
    },
  };
  window.claude = { use: async (name) => (name === 'downloads' ? downloads : null), standalone: true };
})();
