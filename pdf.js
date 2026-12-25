/* PDF-generatie: dagrapport, weekrapport, maandrapport (jsPDF + AutoTable) */
(function (root) {
  'use strict';
  const L = root.L || (typeof require !== 'undefined' ? require('./logic.js') : null);
  const NAVY = [11, 37, 69], ACC = [10, 126, 164], GREY = [90, 103, 121], LINE = [221, 227, 235], LIGHT = [243, 246, 250], WARN = [138, 90, 0];
  const M = 18; let W = 210, H = 297;

  // Tekens buiten de standaard PDF-codering vervangen
  function clean(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
      .replace(/[→⇒]/g, '->').replace(/ /g, ' ').replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ€]/g, '');
  }
  const ontbr = '-';
  const dur = (m) => (m === null || m === undefined ? ontbr : L.fmtDur(m) + ' u');
  const dec = (m) => (m === null || m === undefined ? '-' : L.fmtHoursDec(m));

  function make(jsPDF, autoTable, meta) {
    const land = meta.orientation === 'landscape';
    W = land ? 297 : 210; H = land ? 210 : 297;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait', compress: true });
    doc.setProperties({ title: clean(meta.title), subject: clean(meta.subject || ''), author: clean(meta.employee || ''), creator: 'InmeterApp' });
    doc.setFont('helvetica', 'normal');
    const ctx = { doc, autoTable, meta, y: 30, W, H };
    return ctx;
  }

  function decorate(ctx) {
    const { doc, meta } = ctx; W = ctx.W; H = ctx.H;
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setFillColor(...NAVY); doc.rect(0, 0, W, 16, 'F');
      doc.setFillColor(...ACC); doc.rect(0, 16, W, 1.2, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      let x = M;
      if (meta.logo) { try { const h = 9, w = Math.min(40, h * meta.logo.w / meta.logo.h); doc.addImage(meta.logo.data, 'JPEG', M, 3.5, w, h); x = M + w + 4; } catch (e) { /* logo overslaan */ } }
      doc.text(clean(meta.company || 'Glasvezeltechniek'), x, 10);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      doc.text(clean(meta.headerRight || ''), W - M, 10, { align: 'right' });
      doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, H - 15, W - M, H - 15);
      doc.setTextColor(...GREY); doc.setFontSize(8);
      doc.text(clean(meta.footerLeft || ''), M, H - 10);
      doc.text(`Pagina ${i} van ${n}`, W - M, H - 10, { align: 'right' });
    }
  }

  function title(ctx, t, sub) {
    const { doc } = ctx;
    const big = !ctx.compact;
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(big ? 21 : 16);
    doc.text(clean(t), M, ctx.y + (big ? 4 : 2)); ctx.y += big ? 11 : 8;
    if (sub) { doc.setFont('helvetica', 'normal'); doc.setFontSize(big ? 11.5 : 10); doc.setTextColor(...GREY); doc.text(clean(sub), M, ctx.y); ctx.y += big ? 9 : 6; }
  }
  function heading(ctx, t) {
    const { doc } = ctx;
    ensure(ctx, 16);
    const sm = ctx.compact;
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(sm ? 11.5 : 13);
    doc.text(clean(t), M, ctx.y + 4);
    doc.setDrawColor(...ACC); doc.setLineWidth(0.6); doc.line(M, ctx.y + 6.5, M + 14, ctx.y + 6.5);
    ctx.y += sm ? 11 : 12;
  }
  function ensure(ctx, h) { if (ctx.y + h > H - 22) { ctx.doc.addPage(); ctx.y = 28; } }
  function paragraph(ctx, text, opts) {
    const { doc } = ctx; opts = opts || {};
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal'); doc.setFontSize(opts.size || 10.5); doc.setTextColor(...(opts.color || [20, 28, 40]));
    const lh = (opts.size || 10.5) * 0.5;
    for (const para of clean(text).split(/\n/)) {
      if (!para.trim()) { ctx.y += lh * 0.6; continue; }
      const lines = doc.splitTextToSize(para, W - 2 * M - (opts.indent || 0));
      for (const ln of lines) { ensure(ctx, lh + 1); doc.text(ln, M + (opts.indent || 0), ctx.y); ctx.y += lh; }
      ctx.y += lh * 0.35;
    }
  }
  const tableBase = {
    theme: 'grid', margin: { left: M, right: M, top: 26, bottom: 22 },
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.4, lineColor: LINE, lineWidth: 0.2, textColor: [20, 28, 40], overflow: 'linebreak' },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT },
    footStyles: { fillColor: [227, 243, 249], textColor: NAVY, fontStyle: 'bold' },
  };
  function table(ctx, opts) {
    const o = Object.assign({}, tableBase, opts, { startY: ctx.y, styles: Object.assign({}, tableBase.styles, opts.styles || {}) });
    const cleanRows = (rows) => (rows || []).map((r) => r.map((c) => (c && typeof c === 'object' ? Object.assign({}, c, { content: clean(c.content) }) : clean(c))));
    o.head = cleanRows(o.head); o.body = cleanRows(o.body); if (o.foot) o.foot = cleanRows(o.foot);
    o.didParseCell = (d) => { if (opts.didParseCell) opts.didParseCell(d); };
    ctx.autoTable(ctx.doc, o);
    ctx.y = ctx.doc.lastAutoTable.finalY + (ctx.compact ? 5 : 8);
  }
  function tiles(ctx, items) {
    const { doc } = ctx;
    const cols = Math.min(items.length, ctx.cols || 3), gap = 4, w = (W - 2 * M - gap * (cols - 1)) / cols, h = ctx.compact ? 15 : 20;
    ensure(ctx, Math.ceil(items.length / cols) * (h + gap));
    items.forEach((it, i) => {
      const x = M + (i % cols) * (w + gap), y = ctx.y + Math.floor(i / cols) * (h + gap);
      doc.setFillColor(...LIGHT); doc.setDrawColor(...LINE); doc.roundedRect(x, y, w, h, 2, 2, 'FD');
      doc.setTextColor(...GREY); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(clean(it[0]), x + 4, y + (h < 20 ? 5.5 : 6.5));
      doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(h < 20 ? 13 : 15); doc.text(clean(it[1]), x + 4, y + (h < 20 ? 12 : 15));
    });
    ctx.y += Math.ceil(items.length / cols) * (h + gap) + (ctx.compact ? 1 : 4);
  }

  /* ---------- Dagrapport ---------- */
  async function dayReport(deps, w, opt) {
    const { jsPDF, autoTable, loadImage } = deps;
    const s = opt.settings || {}, project = opt.project;
    const c = L.computeDay(w), t = w.times || {}, k = L.isoWeek(w.date);
    const projList = (opt.projects && opt.projects.length) ? opt.projects : (project ? [project.name] : (w.projectName ? [w.projectName] : []));
    const projName = projList.join(', ') || ontbr;
    const ctx = make(jsPDF, autoTable, {
      title: `Werkrapport ${L.fmtDateShort(w.date)}`, subject: `Werkrapport ${L.fmtDateShort(w.date)}`, employee: s.employee, company: s.company, logo: opt.logo,
      headerRight: `Werkrapport · ${L.fmtDateShort(w.date)}`,
      footerLeft: `${s.company || s.employee || ''}${s.company || s.employee ? ' · ' : ''}Werkrapport ${L.fmtDateShort(w.date)}`,
    });
    ctx.compact = true; ctx.y = 27;
    title(ctx, 'Werkrapport', `${projName !== ontbr ? projName + ' · ' : ''}${L.fmtDateLong(w.date)} · week ${k.week}`);
    const meta = [['Project' + (projList.length > 1 ? 'en' : ''), projName], ['Datum', `${L.dayName(w.date)} ${L.fmtDateShort(w.date)} · week ${k.week}`]];
    if (s.employee) meta.push(['Inmeter', s.employee]);
    const cls = (opt.clients && opt.clients.length) ? opt.clients : [(project && project.client) || s.client].filter(Boolean);
    if (cls.length) meta.push([cls.length > 1 ? 'Aannemers / opdrachtgevers' : 'Aannemer / opdrachtgever', cls.join(', ')]);
    table(ctx, { theme: 'plain', styles: { fontSize: 10, cellPadding: 1.4 }, columnStyles: { 0: { textColor: GREY, cellWidth: 38 }, 1: { fontStyle: 'bold' } }, body: meta });

    // Tijden en kilometers: één blok
    const left = L.TIJDVELDEN.filter(([key]) => t[key]).map(([key, l]) => [l, t[key]]);
    const right = [];
    if (c.netWork !== null) right.push(['Werkuren', L.fmtDur(c.netWork) + ' u']);
    if (c.pausesRegistered) right.push(['Pauze', L.fmtDur(c.pauses) + ' u']);
    if (c.travelTotal !== null && !c.travelPartial) right.push(['Reistijd', L.fmtDur(c.travelTotal) + ' u']);
    if (c.presence !== null) right.push(['Totaal incl. reizen', L.fmtDur(c.presence) + ' u']);
    if (c.km !== null) right.push(['Gereden kilometers', String(c.km).replace('.', ',') + ' km']);
    if (left.length || right.length) {
      heading(ctx, 'Tijden en kilometers');
      const n = Math.max(left.length, right.length), body = [];
      for (let i = 0; i < n; i++) body.push([...(left[i] || ['', '']), ...(right[i] || ['', ''])]);
      table(ctx, { theme: 'grid', styles: { fontSize: 10, cellPadding: 2.2 }, alternateRowStyles: {}, columnStyles: { 0: { textColor: GREY, cellWidth: 48 }, 1: { fontStyle: 'bold', halign: 'right', cellWidth: 33 }, 2: { textColor: GREY, cellWidth: 52 }, 3: { fontStyle: 'bold', halign: 'right' } }, body,
        didParseCell: (d) => { if (d.column.index >= 2 && /^Werkuren/.test(String(d.row.raw[2]))) d.cell.styles.fillColor = [227, 243, 249]; } });
    }

    // DP's per project
    heading(ctx, "Ingemeten DP's");
    const groups = L.dpGroups(w, opt.nameOf);
    if (groups.length) {
      const body = [];
      for (const g of groups) {
        body.push([{ content: (g.project ? 'Project ' + g.project : 'Zonder project') + ` · ${L.pl(g.rows.length, 'DP', "DP's")}`, colSpan: 4, styles: { fontStyle: 'bold', fillColor: [227, 233, 241], textColor: NAVY } }]);
        g.rows.forEach((r, i) => body.push([String(i + 1), r.code, L.DP_STATUS_TXT[r.status], r.note || '']));
      }
      const n = groups.reduce((a, g) => a + g.rows.length, 0), up = groups.reduce((a, g) => a + g.rows.filter((r) => r.status === 'geupload').length, 0);
      table(ctx, { head: [['#', 'DP-code', 'Status', 'Opmerking']], styles: { fontSize: 9.5 }, alternateRowStyles: {}, columnStyles: { 0: { cellWidth: 9 }, 1: { fontStyle: 'bold', cellWidth: 55 }, 2: { cellWidth: 32 } }, body,
        didParseCell: (d) => { if (d.section === 'body' && d.column.index === 2) { if (d.cell.raw === 'Geüpload') d.cell.styles.textColor = [24, 121, 78]; else if (d.cell.raw === 'Ingescand') d.cell.styles.textColor = [154, 91, 0]; } },
        foot: [[{ content: `Totaal ${L.pl(n, 'DP', "DP's")} · ${up} geüpload`, colSpan: 4 }]] });
    } else paragraph(ctx, "Geen DP's geregistreerd.");

    // Werkverslag (kort)
    const rep = ((w.report && w.report.text) || L.templateReport(w, opt.nameOf)).trim();
    if (rep) { heading(ctx, 'Werkverslag'); paragraph(ctx, rep); }
    if (c.order.length || c.overnight) paragraph(ctx, 'Let op: ' + [...c.order, c.overnight ? 'een tijdsverschil loopt over middernacht' : ''].filter(Boolean).join('; ') + '.', { size: 9, color: WARN });

    // Pagina 4+ – foto's
    const photos = (w.photos || []).filter((p) => !p.deleted && (opt.photoIds ? opt.photoIds.includes(p.id) : true));
    if (photos.length) {
      ctx.doc.addPage(); ctx.y = 28;
      title(ctx, 'Fotobijlage', `${L.pl(photos.length, 'foto', "foto's")} · ${L.fmtDateShort(w.date)}`);
      const order = L.FOTO_CATS.map((x) => x[0]);
      photos.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat) || (a.takenAt || 0) - (b.takenAt || 0));
      await photoGrid(ctx, photos, loadImage, w);
    }
    decorate(ctx);
    return ctx.doc;
  }

  async function photoGrid(ctx, photos, loadImage, w) {
    const { doc } = ctx;
    const gap = 6, cw = (W - 2 * M - gap) / 2, ih = 68, capH = 14, cellH = ih + capH + 4;
    let col = 0;
    for (const p of photos) {
      if (col === 0) ensure(ctx, cellH);
      const x = M + col * (cw + gap), y = ctx.y;
      doc.setFillColor(...LIGHT); doc.rect(x, y, cw, ih, 'F');
      try {
        const img = await loadImage(p);
        const r = Math.min(cw / img.w, ih / img.h), iw = img.w * r, hh = img.h * r;
        doc.addImage(img.data, 'JPEG', x + (cw - iw) / 2, y + (ih - hh) / 2, iw, hh, undefined, 'FAST');
      } catch (e) {
        doc.setTextColor(...WARN); doc.setFontSize(9); doc.text('Foto kon niet worden geladen', x + cw / 2, y + ih / 2, { align: 'center' });
      }
      doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text(clean(L.catLabel(p.cat) + (p.tpCode ? ' · ' + p.tpCode : '')), x, y + ih + 5);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREY); doc.setFontSize(8.2);
      const when = p.takenAt ? L.fmtTimestamp(p.takenAt) : '';
      const cap = doc.splitTextToSize(clean(`${L.fmtDateShort(w.date)} · week ${L.isoWeek(w.date).week}${p.takenAt ? ' · ' + when : ''}${p.caption ? ' · ' + p.caption : ''}`), cw);
      doc.text(cap.slice(0, 2), x, y + ih + 9.5);
      col++;
      if (col === 2) { col = 0; ctx.y += cellH; }
    }
    if (col) ctx.y += cellH;
  }

  /* ---------- Weekstaat / maandrapport (liggend, bruikbaar als factuurbijlage) ---------- */
  async function periodReport(deps, opt) {
    const { jsPDF, autoTable } = deps;
    const s = opt.settings || {}, pr = opt.project || null;
    const ctx = make(jsPDF, autoTable, {
      orientation: 'landscape', title: opt.title, employee: s.employee, company: s.company, logo: opt.logo, headerRight: opt.headerRight,
      footerLeft: `${s.company || s.employee || ''}${s.company || s.employee ? ' · ' : ''}${opt.title} · gegenereerd ${L.fmtTimestamp(opt.generatedAt || Date.now())}`,
    });
    ctx.cols = 6; ctx.compact = true; ctx.y = 25;
    const days = opt.days.filter((d) => !d.deleted).sort((a, b) => a.date.localeCompare(b.date));
    const scanned = opt.scanned || [];
    const agg = L.aggregate(days);
    const km = (v) => L.fmtNum(v, v % 1 ? 1 : 0);
    title(ctx, opt.title, opt.subtitle);
    // Partijen
    const sub = [s.company, s.employee && s.employee !== s.company ? s.employee : '', s.address, s.kvk ? 'KvK ' + s.kvk : '', s.vatNo ? 'Btw ' + s.vatNo : ''].filter(Boolean).join('\n') || 'niet ingevuld (Instellingen)';
    const projs = pr ? [pr] : [...new Map(days.map((d) => [d.projectId || opt.projectName(d), d])).values()].map((d) => opt.projectName(d)).filter(Boolean);
    const clientList = [...new Set([...(pr && pr.client ? [pr.client.trim()] : []), ...(pr || !opt.clientsOf ? [] : days.flatMap((d) => opt.clientsOf(d)))])].filter(Boolean);
    if (!clientList.length && s.client) clientList.push(s.client);
    const client = clientList.join('\n') || 'niet ingevuld';
    const nProj = pr ? 1 : projs.length;
    const projTxt = pr ? [pr.name, pr.workorder ? 'Werkorder ' + pr.workorder : '', pr.village, pr.prefixes ? 'DP-voorvoegsel ' + pr.prefixes : ''].filter(Boolean).join('\n') : (projs.length ? projs.join('\n') : '-');
    table(ctx, {
      head: [['Inmeters', clientList.length > 1 ? 'Aannemers / opdrachtgevers' : 'Aannemer / opdrachtgever', nProj > 1 ? 'Projecten' : 'Project', 'Periode']],
      styles: { fontSize: 8.4, cellPadding: 1.8, valign: 'top' }, headStyles: { fillColor: [227, 233, 241], textColor: NAVY, fontStyle: 'bold', fontSize: 8 }, alternateRowStyles: {},
      body: [[sub, client, projTxt, `${opt.subtitle || ''}\n${L.pl(days.length, 'werkdag', 'werkdagen')}`]],
    });
    const rowName = opt.rowName || (() => () => '');
    // DP's per project over de hele periode
    const per = new Map();
    for (const d of days) for (const g of L.dpGroups(d, rowName(d))) {
      const pn = g.project || 'Zonder project';
      if (!per.has(pn)) per.set(pn, new Map());
      const m = per.get(pn);
      for (const r of g.rows) { const e = m.get(r.code) || { code: r.code, dates: [], status: 'geupload' }; e.dates.push(d.date.slice(8) + '-' + d.date.slice(5, 7)); if (r.status === 'geupload') e.status = 'geupload'; m.set(r.code, e); }
    }
    if (opt.isUploaded) for (const m of per.values()) for (const e of m.values()) if (opt.isUploaded(e.code)) e.status = 'geupload';
    const nDp = [...per.values()].reduce((a, m) => a + m.size, 0);
    // Uren: werkuren (excl. pauzes) + reisuren = totaal uren
    const travelOf = (c) => c.travelTotal;
    const totalOf = (c) => (c.netWork === null && travelOf(c) === null ? null : (c.netWork || 0) + (travelOf(c) || 0));
    const sumTotal = (ds) => ds.reduce((a, d) => a + (totalOf(L.computeDay(d)) || 0), 0);
    const allTotal = sumTotal(days);
    // Statusbadge rechtsboven: Definitief als alle werkdagen zijn afgerond, anders Concept
    const final = days.length > 0 && days.every((d) => d.status === 'afgerond');
    {
      const { doc } = ctx, bt = final ? 'DEFINITIEF' : 'CONCEPT';
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      const bw = doc.getTextWidth(bt) + 10, bx = W - M - bw, by = 22;
      if (final) { doc.setFillColor(22, 128, 61); doc.setDrawColor(22, 128, 61); } else { doc.setFillColor(255, 244, 214); doc.setDrawColor(...WARN); }
      doc.setLineWidth(0.4); doc.roundedRect(bx, by, bw, 8, 1.6, 1.6, 'FD');
      doc.setTextColor(...(final ? [255, 255, 255] : WARN)); doc.text(bt, bx + bw / 2, by + 5.4, { align: 'center' });
    }
    tiles(ctx, [
      ['Werkdagen', String(agg.days)],
      ['Werkuren', L.fmtDur(agg.net) + ' u'],
      ['Reisuren', L.fmtDur(agg.travel) + ' u'],
      ['Totaal uren', L.fmtDur(allTotal) + ' u'],
      ['Gereden kilometers', km(agg.km) + ' km'],
      ["DP's ingemeten", String(nDp)],
    ]);

    heading(ctx, 'Werkuren per dag');
    { const { doc } = ctx; doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY); doc.text('Werkuren zijn exclusief pauzes. Totaal uren = werkuren + reisuren.', M, ctx.y + 0.5); ctx.y += 3.5; }
    const T = (d, k) => (d.times && d.times[k]) || '-';
    const hasP = days.some((d) => L.computeDay(d).pausesRegistered);
    const multiName = !!opt.nameOf && new Set(days.map((d) => opt.nameOf(d)).filter(Boolean)).size > 1;
    const rowFor = (d) => {
      const c = L.computeDay(d);
      const n = L.dpGroups(d, rowName(d)).reduce((a, g) => a + g.rows.length, 0);
      const who = multiName && opt.nameOf(d) ? '\n' + opt.nameOf(d) : '';
      return [L.fmtDateShort(d.date) + '\n' + L.dayName(d.date).slice(0, 2), (opt.projectName(d) || '-') + who, n ? L.pl(n, 'DP', "DP's") : '-', T(d, 'departHome'), T(d, 'arriveSite'), T(d, 'endWork'), T(d, 'arriveHome'),
        ...(hasP ? [c.pausesRegistered ? dur(c.pauses) : '-'] : []), c.netWork === null ? '-' : dur(c.netWork), travelOf(c) === null ? '-' : dur(travelOf(c)), totalOf(c) === null ? '-' : dur(totalOf(c)), c.km === null ? '-' : km(c.km)];
    };
    const nCols = hasP ? 12 : 11;
    const body = [];
    if (opt.kind === 'week') {
      for (let i = 0; i < 7; i++) {
        const iso = L.addDays(opt.monday, i);
        const ds = days.filter((d) => d.date === iso);
        if (!ds.length) { if (i < 5) body.push([L.fmtDateShort(iso) + '\n' + L.dayName(iso).slice(0, 2), { content: 'geen werkdag', colSpan: nCols - 1, styles: { textColor: GREY, fontStyle: 'italic' } }]); continue; }
        ds.forEach((d) => body.push(rowFor(d)));
      }
    } else days.forEach((d) => body.push(rowFor(d)));
    const R = { halign: 'right' }, RB = { halign: 'right', fontStyle: 'bold' };
    const iNet = hasP ? 8 : 7;
    table(ctx, {
      head: [['Datum', (nProj > 1 ? 'Projecten' : 'Project') + (multiName ? ' / inmeter' : ''), "DP's", 'Vertrek', 'Aankomst', 'Einde', 'Thuis', ...(hasP ? ['Pauze'] : []), 'Werkuren', 'Reisuren', 'Totaal uren', 'Gereden km']],
      styles: { fontSize: 8.2, cellPadding: 1.7 }, rowPageBreak: 'avoid', showHead: 'everyPage', showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 19 }, 2: { cellWidth: 18 }, 3: R, 4: R, 5: R, 6: R, 7: R, 8: R, 9: R, 10: R, 11: R, [iNet]: RB, [iNet + 2]: RB },
      body,
      foot: [[{ content: 'Totaal', colSpan: 2 }, { content: L.pl(nDp, 'DP', "DP's") }, { content: '', colSpan: 4 }, ...(hasP ? [{ content: dur(agg.pauses), styles: R }] : []), { content: dur(agg.net), styles: R }, { content: dur(agg.travel), styles: R }, { content: dur(allTotal), styles: R }, { content: km(agg.km) + ' km', styles: R }]],
    });
    if (opt.kind === 'month') {
      const weeks = new Map();
      for (const d of days) { const k = L.isoWeek(d.date); const key = k.weekYear + '-' + String(k.week).padStart(2, '0'); if (!weeks.has(key)) weeks.set(key, { k, days: [] }); weeks.get(key).days.push(d); }
      const wb = [...weeks.values()];
      ensure(ctx, 26 + wb.length * 6.5);
      heading(ctx, 'Subtotalen per week');
      table(ctx, {
        head: [['Week', 'Werkdagen', 'Werkuren', 'Reisuren', 'Totaal uren', 'Gereden km', "DP's ingemeten"]],
        rowPageBreak: 'avoid', showFoot: 'lastPage', styles: { fontSize: 8.6, cellPadding: 1.7 },
        columnStyles: { 1: R, 2: R, 3: R, 4: RB, 5: R, 6: R },
        body: wb.map(({ k, days: ds }) => { const a = L.aggregate(ds); return [`Week ${k.week} (${k.weekYear})`, String(a.days), dur(a.net), dur(a.travel), dur(sumTotal(ds)), km(a.km) + ' km', String(a.uniqueCodes)]; }),
      });
    }
    if (per.size) {
      // Compact: vier DP's naast elkaar. Elk projectblok blijft heel; past het niet meer, dan begint het op een nieuwe pagina.
      const COLS = 4, rowH = 5.2, headH = 7, usable = H - 22 - 28;
      const blocks = [...per].map(([pn, m]) => { const list = [...m.values()].sort((a, b) => a.code.localeCompare(b.code)); return { pn, list, h: headH + Math.ceil(list.length / COLS) * rowH + 2 }; });
      ensure(ctx, 12 + Math.min(blocks[0].h, usable - 12));
      heading(ctx, "Ingemeten DP's per project");
      for (const bl of blocks) {
        if (ctx.y + bl.h > H - 22 && bl.h <= usable) { ctx.doc.addPage(); ctx.y = 28; }
        const rows = [];
        for (let i = 0; i < bl.list.length; i += COLS) {
          const r = [];
          for (let j = 0; j < COLS; j++) { const e = bl.list[i + j]; r.push(e ? e.code : '', e ? e.dates.join(', ') : ''); }
          rows.push(r);
        }
        const cs = {}; for (let j = 0; j < COLS; j++) { cs[j * 2] = { fontStyle: 'bold', cellWidth: 42 }; cs[j * 2 + 1] = { textColor: GREY, cellWidth: (W - 2 * M) / COLS - 42 }; }
        table(ctx, {
          head: [[{ content: `${bl.pn} · ${L.pl(bl.list.length, 'DP', "DP's")} ingemeten`, colSpan: COLS * 2, styles: { halign: 'left', fillColor: [227, 233, 241], textColor: NAVY, fontStyle: 'bold', fontSize: 8.8 } }]],
          theme: 'plain', styles: { fontSize: 7.8, cellPadding: { top: 1.1, bottom: 1.1, left: 1.6, right: 1.2 }, lineColor: LINE, lineWidth: { bottom: 0.15 } },
          alternateRowStyles: {}, rowPageBreak: 'avoid', showHead: 'everyPage', columnStyles: cs, body: rows,
        });
        ctx.y -= 2;
      }
      ctx.y += 2;
      ensure(ctx, 9);
      { const { doc } = ctx; doc.setFillColor(227, 243, 249); doc.rect(M, ctx.y, W - 2 * M, 8, 'F'); doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
        doc.text(clean(`Totaal: ${L.pl(nDp, 'DP', "DP's")} ingemeten${per.size > 1 ? ' in ' + per.size + ' projecten' : ''}`), M + 2.5, ctx.y + 5.4); ctx.y += 11; }
    }
    // Factuurspecificatie
    if (opt.rates) {
      const b = L.billing(days, opt.rates);
      if (b.lines.length) {
        ensure(ctx, 30 + b.lines.length * 7);
        heading(ctx, 'Specificatie (bijlage bij factuur)');
        const qty = (l) => (l.unit === 'uur' ? `${L.fmtDur(Math.round(l.qty * 60))} u (${L.fmtNum(l.qty, 2)})` : `${L.fmtNum(l.qty, l.qty % 1 ? 2 : 0)} ${l.unit}`);
        table(ctx, {
          head: [['Omschrijving', 'Aantal', 'Tarief', 'Bedrag']],
          styles: { fontSize: 9 }, columnStyles: { 1: R, 2: R, 3: { halign: 'right', fontStyle: 'bold', cellWidth: 34 } },
          body: b.lines.map((l) => [l.label + (l.note ? `\n(${l.note})` : ''), qty(l), L.fmtMoney(l.rate), L.fmtMoney(l.amount)]),
          foot: [['Subtotaal excl. btw', '', '', { content: L.fmtMoney(b.subtotal), styles: R }], [`Btw ${String(b.vatPct).replace('.', ',')}%`, '', '', { content: L.fmtMoney(b.vat), styles: R }], ['Totaal incl. btw', '', '', { content: L.fmtMoney(b.total), styles: R }]],
        });
      }
    }
    // Akkoord
    {
      const { doc } = ctx, bh = 25, gap = 8, bw = (W - 2 * M - gap) / 2;
      ensure(ctx, bh + 12);
      heading(ctx, 'Akkoord');
      const box = (x, t, name) => {
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.roundedRect(x, ctx.y, bw, bh, 1.6, 1.6, 'S');
        doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(clean(t), x + 4, ctx.y + 6);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY);
        const lx = x + 4, half = (bw - 12) / 2;
        doc.text('Naam', lx, ctx.y + 13); doc.setTextColor(20, 28, 40); if (name) doc.text(clean(name), lx + 14, ctx.y + 13); doc.setTextColor(...GREY);
        doc.line(lx + 13, ctx.y + 14, x + bw - 4, ctx.y + 14);
        doc.text('Handtekening', lx, ctx.y + 21); doc.line(lx + 21, ctx.y + 22, lx + half + 6, ctx.y + 22);
        doc.text('Datum', lx + half + 10, ctx.y + 21); doc.line(lx + half + 20, ctx.y + 22, x + bw - 4, ctx.y + 22);
      };
      box(M, 'Inmeter', s.employee || '');
      box(M + bw + gap, 'Aannemer / opdrachtgever', '');
      ctx.y += bh + 6;
    }
    decorate(ctx);
    return ctx.doc;
  }

  const api = { dayReport, periodReport, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PDF = api;
})(typeof window !== 'undefined' ? window : globalThis);
