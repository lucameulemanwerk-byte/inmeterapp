/* Glasvezel Werkregistratie – rekenlogica (puur, zonder DOM; getest in Node) */
(function (root) {
  'use strict';
  const TZ = 'Europe/Amsterdam';
  const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

  /* ---------- Datum & tijd (altijd Europe/Amsterdam) ---------- */
  function nowParts(d) {
    d = d || new Date();
    const f = new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const p = {};
    for (const x of f.formatToParts(d)) p[x.type] = x.value;
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  }
  const todayISO = (d) => nowParts(d).date;
  const nowHHMM = (d) => nowParts(d).time;

  // Een datum 'YYYY-MM-DD' als kalenderdag (UTC-middag, geen tijdzone-verschuiving)
  function parseISODate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    if (dt.getUTCMonth() !== m - 1) return null;
    return dt;
  }
  function toISODate(dt) {
    return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
  }
  function addDays(iso, n) { const d = parseISODate(iso); d.setUTCDate(d.getUTCDate() + n); return toISODate(d); }

  // ISO 8601-weeknummer (Nederlandse weeknummering): week met de eerste donderdag
  function isoWeek(iso) {
    const d = parseISODate(iso);
    if (!d) return null;
    const day = (d.getUTCDay() + 6) % 7; // ma=0
    d.setUTCDate(d.getUTCDate() - day + 3); // donderdag van deze week
    const weekYear = d.getUTCFullYear();
    const firstThu = new Date(Date.UTC(weekYear, 0, 4, 12));
    const fDay = (firstThu.getUTCDay() + 6) % 7;
    firstThu.setUTCDate(firstThu.getUTCDate() - fDay + 3);
    const week = 1 + Math.round((d - firstThu) / (7 * 864e5));
    return { week, weekYear };
  }
  // Maandag van ISO-week
  function mondayOfIsoWeek(week, weekYear) {
    const jan4 = new Date(Date.UTC(weekYear, 0, 4, 12));
    const day = (jan4.getUTCDay() + 6) % 7;
    jan4.setUTCDate(jan4.getUTCDate() - day + (week - 1) * 7);
    return toISODate(jan4);
  }
  function weeksInYear(weekYear) { return isoWeek(weekYear + '-12-28').week; }
  function dayName(iso) { const d = parseISODate(iso); return d ? DAGEN[d.getUTCDay()] : ''; }
  function fmtDateLong(iso) { const d = parseISODate(iso); if (!d) return ''; return `${DAGEN[d.getUTCDay()]} ${d.getUTCDate()} ${MAANDEN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
  function fmtDateShort(iso) { const d = parseISODate(iso); if (!d) return ''; return String(d.getUTCDate()).padStart(2, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + d.getUTCFullYear(); }
  function monthName(m) { return MAANDEN[m - 1]; }
  function fmtTimestamp(ms) {
    if (!ms) return '';
    return new Intl.DateTimeFormat('nl-NL', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  }

  /* ---------- Tijdrekenen (minuten, nooit afronden) ---------- */
  function hhmmToMin(t) {
    if (typeof t !== 'string' || !/^\d{1,2}:\d{2}$/.test(t)) return null;
    const [h, m] = t.split(':').map(Number);
    if (h > 23 || m > 59) return null;
    return h * 60 + m;
  }
  // Verschil b - a in minuten. Ontbreekt een tijd: null. Over middernacht: +24u en vlag.
  function diff(a, b) {
    const x = hhmmToMin(a), y = hhmmToMin(b);
    if (x === null || y === null) return { min: null, overnight: false };
    if (y < x) return { min: y + 1440 - x, overnight: true };
    return { min: y - x, overnight: false };
  }
  function fmtDur(min) {
    if (min === null || min === undefined || Number.isNaN(min)) return null;
    const sign = min < 0 ? '-' : '';
    const a = Math.abs(min);
    return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
  }
  // Decimale uren, exact (geen afronding van de onderliggende minuten; alleen weergave op 2 decimalen)
  function fmtHoursDec(min) { return min === null || min === undefined ? null : (min / 60).toFixed(2).replace('.', ','); }

  /* ---------- Werkdagberekening ---------- */
  const TIJDVELDEN = [
    ['departHome', 'Vertrek thuis'],
    ['arriveSite', 'Aankomst locatie'],
    ['endWork', 'Einde werkzaamheden'],
    ['departSite', 'Vertrek locatie'],
    ['arriveHome', 'Aankomst thuis'],
  ];

  function pauseTotal(pauses) {
    let total = 0, count = 0, incomplete = 0;
    for (const p of pauses || []) {
      if (p && p.start && p.end) {
        const d = diff(p.start, p.end);
        if (d.min !== null) { total += d.min; count++; } else incomplete++;
      } else if (p && typeof p.minutes === 'number' && p.minutes >= 0) { total += p.minutes; count++; }
      else incomplete++;
    }
    return { total, count, incomplete };
  }

  function computeDay(w) {
    const t = w.times || {};
    const travelOut = diff(t.departHome, t.arriveSite);
    const workGross = diff(t.arriveSite, t.endWork);
    const onSite = diff(t.arriveSite, t.departSite);
    const afterWork = diff(t.endWork, t.departSite);
    const travelBack = diff(t.departSite || t.endWork, t.arriveHome);
    const presence = diff(t.departHome, t.arriveHome);
    const p = pauseTotal(w.pauses);
    const pausesRegistered = p.count > 0;
    const netWork = workGross.min === null ? null : workGross.min - p.total;
    let travelTotal = null, travelPartial = false;
    if (travelOut.min !== null && travelBack.min !== null) travelTotal = travelOut.min + travelBack.min;
    else if (travelOut.min !== null || travelBack.min !== null) { travelTotal = (travelOut.min || 0) + (travelBack.min || 0); travelPartial = true; }
    const km = (typeof w.km === 'number' && !Number.isNaN(w.km)) ? w.km : null;
    const missing = TIJDVELDEN.filter(([k]) => hhmmToMin(t[k]) === null).map(([, l]) => l);
    if (km === null) missing.push('Gereden kilometers');
    const overnight = [travelOut, workGross, onSite, travelBack, presence].some((x) => x.overnight);
    // volgorde-controle
    const order = [];
    const seq = TIJDVELDEN.map(([k, l]) => [hhmmToMin(t[k]), l]).filter(([v]) => v !== null);
    for (let i = 1; i < seq.length; i++) if (seq[i][0] < seq[i - 1][0]) order.push(`${seq[i][1]} ligt vóór ${seq[i - 1][1]}`);

    const tp = tpTotals(w.tpRows);
    return {
      travelOut: travelOut.min, workGross: workGross.min, onSite: onSite.min, afterWork: afterWork.min,
      travelBack: travelBack.min, presence: presence.min, pauses: p.total, pauseCount: p.count, pausesIncomplete: p.incomplete,
      pausesRegistered, netWork, travelTotal, travelPartial, km, missing, overnight, order, tp,
    };
  }

  // TP-gebieden (regels), unieke TP-codes, en aantal ingemeten aansluitingen strikt gescheiden
  function normCode(c) { return String(c || '').trim().toUpperCase().replace(/\s+/g, ''); }
  function tpTotals(rows) {
    rows = (rows || []).filter((r) => r && (normCode(r.code) || r.area || r.count !== null && r.count !== undefined && r.count !== ''));
    const codes = new Set();
    let connections = 0, countMissing = 0, done = 0, meters = 0;
    const types = {};
    for (const r of rows) {
      const c = normCode(r.code); if (c) codes.add(c);
      if (typeof r.meters === 'number' && !Number.isNaN(r.meters)) meters += r.meters;
      if (r.workType) types[r.workType] = (types[r.workType] || 0) + 1;
      if (typeof r.count === 'number' && !Number.isNaN(r.count)) connections += r.count; else countMissing++;
      if (r.status === 'afgerond') done++;
    }
    const dupCodes = [];
    const seen = {};
    for (const r of rows) { const c = normCode(r.code); if (!c) continue; seen[c] = (seen[c] || 0) + 1; if (seen[c] === 2) dupCodes.push(c); }
    return { areas: rows.length, uniqueCodes: codes.size, codes: [...codes], connections, countMissing, done, dupCodes, meters, types };
  }

  // TP-code ontleden: OUD-AAB-ODP004 -> { prefix: 'OUD', cluster: 'AAB', point: 'ODP004' }
  function parseCode(code) {
    const c = normCode(code);
    const m = c.match(/^([A-Z0-9]+)-([A-Z0-9]+)-([A-Z]+\d+)$/);
    if (!m) return { valid: false, code: c };
    return { valid: true, code: c, prefix: m[1], cluster: m[2], point: m[3] };
  }

  /* ---------- Werkdag-meta ---------- */
  function regNumber(iso, rand) {
    const r = (rand || Math.random().toString(36).slice(2, 6)).toUpperCase().padEnd(4, '0').slice(0, 4);
    return `WR-${iso.replace(/-/g, '')}-${r}`;
  }
  function dayMeta(iso) {
    const wk = isoWeek(iso);
    const d = parseISODate(iso);
    return { date: iso, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, week: wk.week, weekYear: wk.weekYear, dayName: dayName(iso) };
  }

  /* ---------- Waarschuwingen ---------- */
  function warnings(w, all, settings) {
    const c = computeDay(w);
    const out = [];
    const t = w.times || {};
    const today = todayISO();
    if (t.arriveSite && !t.endWork && w.date < today) out.push({ level: 'err', text: 'Eindtijd werkzaamheden ontbreekt.' });
    else if (t.arriveSite && !t.endWork) out.push({ level: 'warn', text: 'Eindtijd werkzaamheden nog niet ingevuld.' });
    if (w.status !== 'afgerond' && w.date < today) out.push({ level: 'warn', text: 'Werkdag is nog niet afgerond.' });
    if (c.missing.length && w.status === 'afgerond') out.push({ level: 'warn', text: 'Ontbrekende gegevens: ' + c.missing.join(', ') + '.' });
    for (const o of c.order) out.push({ level: 'err', text: 'Tijdvolgorde klopt niet: ' + o + '.' });
    if (c.overnight) out.push({ level: 'warn', text: 'Een tijdsverschil loopt over middernacht. Controleer de tijden.' });
    if (c.pausesIncomplete) out.push({ level: 'warn', text: `${c.pausesIncomplete} pauze(s) zonder volledige begin- en eindtijd tellen niet mee.` });
    if (c.netWork !== null && c.netWork < 0) out.push({ level: 'err', text: 'Pauzes zijn langer dan de werktijd.' });
    if (c.tp.dupCodes.length) out.push({ level: 'warn', text: 'DP-code dubbel op deze dag: ' + c.tp.dupCodes.join(', ') + '.' });
    if (all) {
      const same = all.filter((o) => o.id !== w.id && o.date === w.date && !o.deleted);
      if (same.length) out.push({ level: 'warn', text: `Er bestaat al een andere registratie op ${fmtDateShort(w.date)} .` });
    }
    const req = (settings && settings.requiredPhotos) || [];
    const photos = (w.photos || []).filter((p) => !p.deleted);
    const miss = req.filter((cat) => !photos.some((p) => p.cat === cat));
    if (miss.length) out.push({ level: 'info', text: 'Ontbrekende foto\'s: ' + miss.map(catLabel).join(', ') + '.', photos: miss });
    return out;
  }

  const FOTO_CATS = [
    ['vertrek', 'Vertrek'], ['aankomst', 'Aankomst op locatie'], ['werk', 'Werkzaamheden'], ['tp', "DP's"],
    ['einde', 'Einde werkzaamheden'], ['thuis', 'Terugkomst thuis'], ['overig', 'Overige bewijsstukken'],
  ];
  function catLabel(k) { const f = FOTO_CATS.find((x) => x[0] === k); return f ? f[1] : k; }

  /* ---------- Aggregatie (week/maand/dashboard) ---------- */
  function aggregate(days) {
    const r = { days: 0, completed: 0, net: 0, netMissing: 0, presence: 0, travel: 0, km: 0, kmMissing: 0, pauses: 0, areas: 0, connections: 0, countMissing: 0, meters: 0, codes: new Set() };
    for (const w of days) {
      if (w.deleted) continue;
      const c = computeDay(w);
      r.days++;
      if (w.status === 'afgerond') r.completed++;
      if (c.netWork !== null) r.net += c.netWork; else r.netMissing++;
      if (c.presence !== null) r.presence += c.presence;
      if (c.travelTotal !== null) r.travel += c.travelTotal;
      if (c.km !== null) r.km += c.km; else r.kmMissing++;
      r.pauses += c.pauses;
      r.areas += c.tp.areas; r.connections += c.tp.connections; r.countMissing += c.tp.countMissing; r.meters += c.tp.meters;
      c.tp.codes.forEach((x) => r.codes.add(x));
    }
    r.uniqueCodes = r.codes.size;
    return r;
  }
  function inWeek(w, week, weekYear) { const k = isoWeek(w.date); return k && k.week === week && k.weekYear === weekYear; }
  function inMonth(w, y, m) { return w.date && w.date.startsWith(`${y}-${String(m).padStart(2, '0')}`); }

  /* ---------- Standaardverslag (zonder AI; alleen ingevulde gegevens) ---------- */
  // DP-status op een werkdag: altijd geüpload (oude status 'ingescand' telt als geüpload)
  function dpRowStatus() { return 'geupload'; }
  const DP_STATUS_TXT = { gescand: 'Geüpload', geupload: 'Geüpload', afgerond: 'Geüpload' };
  // DP's van een werkdag gegroepeerd per project; nameOf(row) geeft de projectnaam
  function dpGroups(w, nameOf) {
    const out = [], idx = {};
    for (const r of (w.tpRows || [])) {
      const code = normCode(r.code); if (!code) continue;
      const pn = (nameOf && nameOf(r)) || '';
      if (!(pn in idx)) { idx[pn] = out.length; out.push({ project: pn, rows: [] }); }
      out[idx[pn]].rows.push({ code, status: dpRowStatus(r), note: (r.note || '').trim() });
    }
    return out;
  }
  // Kort verslag: alleen een samenvatting en de eigen opmerkingen. Tijden, km en de DP-lijst staan apart in het rapport.
  function templateReport(w, nameOf) {
    const groups = dpGroups(w, typeof nameOf === 'function' ? nameOf : () => (nameOf && nameOf.name) || w.projectName || '');
    const s = [];
    const n = groups.reduce((a, g) => a + g.rows.length, 0);
    if (n) {
      const up = groups.reduce((a, g) => a + g.rows.filter((r) => r.status === 'geupload').length, 0);
      const named = groups.filter((g) => g.project);
      const where = named.length ? ' voor ' + (named.length === 1 ? named[0].project : named.slice(0, -1).map((g) => `${g.project} (${g.rows.length})`).join(', ') + ` en ${named[named.length - 1].project} (${named[named.length - 1].rows.length})`) : '';
      let t = `Op ${fmtDateLong(w.date)} ${n === 1 ? 'is 1 DP' : `zijn ${n} DP's`} ingemeten${where}.`;
      if (up === n) t += n === 1 ? ' De DP is geüpload.' : " Alle DP's zijn geüpload.";
      else if (up === 0) t += n === 1 ? ' De DP is ingescand; uploaden volgt.' : " De DP's zijn ingescand; uploaden volgt.";
      else t += ` Hiervan ${up === 1 ? 'is 1 DP' : `zijn ${up} DP's`} geüpload; ${n - up === 1 ? '1 DP is' : `${n - up} DP's zijn`} ingescand en wordt nog geüpload.`.replace("zijn ingescand en wordt", 'zijn ingescand en worden');
      s.push(t);
    }
    for (const v of [w.arrivalNotes, w.remarks, w.endNotes]) if (v && v.trim()) s.push(v.trim());
    return s.join('\n\n');
  }


  // Gegevenspakket voor de AI: uitsluitend ingevulde velden
  function reportFacts(w, nameOf) {
    const c = computeDay(w), t = w.times || {};
    const f = { datum: fmtDateLong(w.date), weeknummer: isoWeek(w.date).week, tijden: {}, berekend: {}, dpsPerProject: [], opmerkingen: [] };
    for (const [k, l] of TIJDVELDEN) if (t[k]) f.tijden[l] = t[k];
    if (c.netWork !== null) f.berekend['Werkuren'] = fmtDur(c.netWork);
    if (c.pausesRegistered) f.berekend['Pauze'] = fmtDur(c.pauses);
    if (c.travelTotal !== null && !c.travelPartial) f.berekend['Reistijd'] = fmtDur(c.travelTotal);
    if (c.km !== null) f.berekend['Gereden kilometers'] = c.km;
    for (const g of dpGroups(w, nameOf)) f.dpsPerProject.push({ project: g.project || null, dps: g.rows.map((r) => ({ dp: r.code, status: DP_STATUS_TXT[r.status], opmerking: r.note || undefined })) });
    for (const v of [w.arrivalNotes, w.remarks, w.endNotes]) if (v && v.trim()) f.opmerkingen.push(v.trim());
    return f;
  }

  const WERKSOORTEN = ['Open geul', 'Gestuurde boring', 'Huisaansluiting (HA)', 'Revisie / as-built', 'Controle / schouw', 'Overig'];

  // Factuurspecificatie op basis van eigen tarieven (excl. btw). Alleen geregistreerde waarden; minuten exact.
  function billing(days, rates) {
    rates = rates || {};
    const a = aggregate(days);
    const num = (v) => (typeof v === 'number' && !Number.isNaN(v) && v > 0 ? v : 0);
    const cents = (v) => Math.round(v * 100) / 100;
    const lines = [];
    if (num(rates.hourRate)) lines.push({ key: 'uren', label: 'Werkuren', qty: a.net / 60, unit: 'uur', rate: rates.hourRate, amount: cents(a.net / 60 * rates.hourRate), note: '' });
    if (num(rates.travelRate)) lines.push({ key: 'reis', label: 'Reisuren', qty: a.travel / 60, unit: 'uur', rate: rates.travelRate, amount: cents(a.travel / 60 * rates.travelRate), note: '' });
    if (num(rates.kmRate)) lines.push({ key: 'km', label: 'Gereden kilometers', qty: a.km, unit: 'km', rate: rates.kmRate, amount: cents(a.km * rates.kmRate), note: '' });
    if (num(rates.perDp)) { const dps = new Set(); for (const d of days) for (const r of d.tpRows || []) { const c2 = normCode(r.code); if (c2) dps.add(c2); } lines.push({ key: 'dp', label: "Ingemeten DP's", qty: dps.size, unit: 'DP', rate: rates.perDp, amount: cents(dps.size * rates.perDp), note: '' }); }
    const subtotal = cents(lines.reduce((s, l) => s + l.amount, 0));
    const vatPct = typeof rates.vat === 'number' ? rates.vat : 21;
    const vat = cents(subtotal * vatPct / 100);
    return { lines, subtotal, vatPct, vat, total: cents(subtotal + vat), agg: a };
  }
  function fmtMoney(v) { return '€ ' + (v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtNum(v, d) { const [i, f] = (Math.round(v * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toFixed(d || 0).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : ''); }

  /* ---------- DP-status (kaart): rood open, groen geüpload ---------- */
  // Lengte zoals TPG die toont ("1,209.14") of Nederlands ("1.209,14" / "1209,14"). Leeg of onleesbaar → null.
  function parseLength(v) {
    if (typeof v === 'number') return isFinite(v) && v >= 0 ? v : null;
    let s = String(v == null ? '' : v).trim().replace(/\s|m$/gi, '');
    if (!s) return null;
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
  }
  function dpState(c) {
    const scans = ((c && c.scans) || []).filter((x) => !x.deleted && x.kind !== 'foto');
    if ((c && (c.uploaded || c.scanned)) || scans.length) return { key: 'groen', label: 'Geüpload', scans: scans.length };
    return { key: 'rood', label: 'Open', scans: 0 };
  }
  function dpProgress(codes) {
    const o = { total: 0, groen: 0, oranje: 0, rood: 0, len: 0, lenGroen: 0, lenMissing: 0 };
    for (const c of codes) { const st = dpState(c).key; o.total++; o[st]++; if (typeof c.lengte === 'number') { o.len += c.lengte; if (st === 'groen') o.lenGroen += c.lengte; } else o.lenMissing++; }
    o.len = Math.round(o.len * 100) / 100; o.lenGroen = Math.round(o.lenGroen * 100) / 100;
    return o;
  }

  /* ---------- Locatie (Google Maps) ---------- */
  // GPS uit de EXIF van een JPEG (ArrayBuffer). Geeft {lat,lng} of null.
  function exifGps(buf) {
    try {
      const v = new DataView(buf); if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
      let o = 2;
      while (o + 4 < v.byteLength) {
        if (v.getUint8(o) !== 0xFF) return null;
        const mk = v.getUint8(o + 1), len = v.getUint16(o + 2);
        if (mk === 0xDA) return null;
        if (mk === 0xE1 && v.getUint32(o + 4) === 0x45786966) return tiffGps(v, o + 10);
        o += 2 + len;
      }
    } catch (e) { /* geen of kapotte EXIF */ }
    return null;
  }
  function tiffGps(v, t) {
    const le = v.getUint16(t) === 0x4949;
    const u16 = (x) => v.getUint16(x, le), u32 = (x) => v.getUint32(x, le);
    const ifd = (off) => { const n = u16(t + off), out = {}; for (let i = 0; i < n; i++) { const e = t + off + 2 + i * 12; out[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; } return out; };
    const ifd0 = ifd(u32(t + 4)); const gp = ifd0[0x8825]; if (!gp) return null;
    const g = ifd(u32(gp.at));
    const rat3 = (en) => { if (!en || en.count < 3) return null; const b = t + u32(en.at); const r = (i) => { const d = u32(b + i * 8 + 4); return d ? u32(b + i * 8) / d : 0; }; return r(0) + r(1) / 60 + r(2) / 3600; };
    const ref = (en) => (en ? String.fromCharCode(v.getUint8(en.at)) : '');
    let lat = rat3(g[2]), lng = rat3(g[4]); if (lat === null || lng === null || (!lat && !lng)) return null;
    if (ref(g[1]) === 'S') lat = -lat; if (ref(g[3]) === 'W') lng = -lng;
    return validGeo(lat, lng);
  }
  function validGeo(lat, lng) { lat = Number(lat); lng = Number(lng); if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (!lat && !lng)) return null; return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }; }
  // Coördinaten uit tekst of een Google Maps-link: "53.21, 6.56", ".../@53.21,6.56,17z", "?q=53.21,6.56", "!3d53.21!4d6.56"
  function parseLatLng(txt) {
    const s = String(txt || '').trim(); if (!s) return null;
    let m = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || s.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/) || s.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i) || s.match(/(-?\d{1,2}\.\d{3,})\s*[,; ]\s*(-?\d{1,3}\.\d{3,})/);
    if (!m) { m = s.match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/); if (m) m = [m[0], m[1].replace(',', '.'), m[2].replace(',', '.')]; }
    return m ? validGeo(m[1], m[2]) : null;
  }
  const mapsUrl = (g) => `https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lng}`;
  const mapsEmbed = (g, z) => `https://maps.google.com/maps?q=${g.lat},${g.lng}&z=${z || 17}&output=embed`;
  const fmtGeo = (g) => `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}`;

  const pl = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const api = { pl, exifGps, parseLatLng, validGeo, mapsUrl, mapsEmbed, fmtGeo, dpGroups, dpRowStatus, DP_STATUS_TXT, WERKSOORTEN, billing, fmtMoney, fmtNum, parseLength, dpState, dpProgress,
    TZ, DAGEN, MAANDEN, TIJDVELDEN, FOTO_CATS, nowParts, todayISO, nowHHMM, parseISODate, toISODate, addDays, isoWeek, mondayOfIsoWeek,
    weeksInYear, dayName, fmtDateLong, fmtDateShort, monthName, fmtTimestamp, hhmmToMin, diff, fmtDur, fmtHoursDec, pauseTotal,
    computeDay, tpTotals, normCode, parseCode, regNumber, dayMeta, warnings, catLabel, aggregate, inWeek, inMonth, templateReport, reportFacts,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.L = api;
})(typeof window !== 'undefined' ? window : globalThis);
