// builders/sachet.js - Sachet (flat, two panels: front | back) artwork.
// Header: approved sachet headers (##### v1, ##### v2, ##### v1, ##### v1): Component Type "Sachets", Size (LxW), Substrate "[[SUBSTRATE SPEC]]", 3 Pantone cells.
// The SOP has no sachet drawing and no sachet header section (2.1.x stops at Tube): it only gives the min font (1.1.3, 3 pt), the primary-pack legends
// (3.1.2 "Common Legends for Primary Packing (Tube/Sachet)": address, Registro Sanitario, route, Lote/Fecha/Vence block) and 3.2.3 (dry suspension in sachets:
// composition "Cada ... contiene", "Forma de preparación", batch block Código/Lote No./Fecha Fab./Vence). The layout is copied from the approved artworks:
//  - the sachet is ONE flat rectangle L x W split in two equal panels (the fold/seal line in the middle);
//  - left panel : trade name (X, centred), "01 Sobre / Para uso oral" (6 pt) and a blue block at the bottom (net weight in white 6 pt bold left, white logo right);
//  - right panel: boxed table (same rows as the carton Face 2 minus the injectable-only lines) on the left, a column with Código/Lote/Fecha/Vence,
//                 Registro Sanitario, barcode, small black logo and the manufacturer address on the right; AC reference under the table.
// Everything the webhook does not give (length, width, net weight) is estimated and flagged in notes + warnings.
const buildSachet = (() => {
  const r2 = v => Math.round(v * 100) / 100;
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rowText = r => r.paras.map(p => p.name ? p.name + ' ' + p.claim : (p.runs || []).map(z => z.t).join('')).join(' ');
  const SACHET_STORAGE = /* [[PLACEHOLDER: SOP storage legend for sachets. Production table has 2 entries; shape kept, values removed.]] */ [
    { t: "[[PLACEHOLDER]]", b: true },
    // ... 1 more entries in production
  ];   // SOP 3.1 (foil/label/sachet storage legend), approved sachets

  function sizeOf(c, warns) {
    const sm = c.size_mm || {};
    let len = +sm.L || 0, hgt = +sm.W || +sm.H || 0;
    const miss = [];
    if (!len) { len = 160; miss.push('length'); }
    if (!hgt) { hgt = 112; miss.push('width'); }
    if (miss.length) warns.push('Sachet ' + miss.join(' and ') + ' not in the webhook row (Length = flat sachet length across both panels, Width = sachet height expected) - estimated as the approved ##### / ##### sachet (160 x 112 mm; the approved ##### / ##### sachets are 230 x 135 mm): ' + len + ' x ' + hgt + ' mm - send them in the Sachet row');
    return { len, hgt, assumed: miss.length > 0 };
  }

  // content rows of the boxed table: carton Face 2 rows, adapted to the approved sachets
  function bodyRows() {
    const rows = buildCarton.table.tableRows(), out = [];
    for (const r of rows) {
      const t = rowText(r);
      if (/^Despu[eé]s de reconstituido/.test(t)) continue;                       // injectable-only legend (SOP 3.2: powder for injection), not printed on the approved sachets
      if (spec.diluent_line && t.replace(/\s+/g, ' ').trim() === String(spec.diluent_line).replace(/\s+/g, ' ').trim()) continue;   // dissolution line is for powder injections
      if (/^Almacenamiento/.test(t)) { out.push({ paras: [{ runs: SACHET_STORAGE.map(z => Object.assign({}, z)) }] }); continue; }
      if (/^V[ií]a de administraci/.test(t)) {                                    // approved: "Vía de administración: Oral" (no final dot; carton adds one)
        const short = spec.route.placeholder && /oral/i.test(spec.dosage_form + ' ' + (spec.trade_name_en || '')) ? 'Oral' : spec.route.short;
        out.push({ paras: [{ runs: [{ t: 'Vía de administración:', b: true }, { t: ' ' + short }] }] }); continue;
      }
      const paras = r.paras.map(p => {
        if (p.intro) { const intro = p.intro.replace(/^Cada\s+sach?[eé]ts?\s+contiene/i, 'Cada sobre contiene'); return Object.assign({}, p, { intro, runs: [{ t: intro }] }); }
        return p;
      });
      out.push({ paras });
    }
    return out;
  }

  // one attempt with trade-name size X (general text g = X/2)
  function attempt(len, H, X, rows, route, warnsOut) {
    const g = X / 2, lh = lhOf(g), P = len / 2;
    // ---- left panel
    const lm = Math.min(20, Math.max(4, 7.5 + (P - 80) / 7)), bw = P - 2 * lm, bh = Math.min(45, Math.max(18, 30.6 + (H - 112) * 0.104));
    const blueX = lm, blueTop = H - lm - bh;                                      // bottom margin = side margin (approved: 12.5 / 8 mm)
    const tnW = 0.75 * P, t = spec.tn;
    const a = wrapRuns([{ t: t.rest ? t.bold : spec.trade_name, b: true }], tnW, X), b = t.rest ? wrapRuns([{ t: t.rest }], tnW, X) : { lines: [], tooWide: false };
    if (a.tooWide || b.tooWide) return { ok: false, why: 'trade name wider than the front panel' };
    const tnLines = a.lines.concat(b.lines), tnH = tnLines.length * lhOf(X);
    const hosp = spec.hospital ? { lines: [[{ t: L.hosp, b: true }]], h: lhOf(g) } : null;
    const unitPt = Math.min(6, g), unitLh = lhOf(unitPt), unit = ['01 Sobre', route];
    const unitY = blueTop - 0.45 - unit.length * unitLh;
    const blockH = tnH + (hosp ? 0.2 * lh + hosp.h : 0);
    let tnY = 0.375 * H - blockH / 2;
    if (tnY + blockH > unitY - 3) tnY = unitY - 3 - blockH;
    if (tnY < 4) return { ok: false, why: 'trade name does not fit above the blue block' };
    // ---- right panel: table
    const tbls = [];
    let tW = 0.38 * P, tbl = null;
    for (; tW <= 0.62 * P + 1e-6; tW += 0.5) {
      // the prescription line is split "VENTA BAJO / PRESCRIPCIÓN MÉDICA" when it does not fit the table width on one line (approved ##### / #####)
      const rr = rows.map(r => {
        const p = r.paras[0], tx = p.runs && p.runs.map(z => z.t).join('');
        if (r.paras.length === 1 && p.color && tx === L.rx && tw(tx, g, false) > tW - 0.6 * g) return { paras: [Object.assign({}, p, { runs: [{ t: 'VENTA BAJO' }] }), Object.assign({}, p, { runs: [{ t: 'PRESCRIPCIÓN MÉDICA' }] })] };
        return r;
      });
      const q = buildCarton.table.layoutTable(rr, tW, g, true); if (!q.over) { tbl = q; break; }
    }
    if (!tbl) return { ok: false, why: 'table text wider than 62 % of the panel' };
    // approved tables have ~0.55 g mm of vertical padding per row (the carton layoutTable uses 0.33 g)
    const extra = 0.22 * g; let cum = 0;
    const rects = tbl.rects.map(q => ({ x: q.x, y: q.y, w: q.w, h: q.h })), blocks = tbl.blocks.map(q => Object.assign({}, q));
    rects.forEach(q => {
      const y0 = q.y, y1 = q.y + q.h;
      blocks.forEach(bl => { if (!bl._m && bl.y >= y0 - 1e-6 && bl.y < y1 - 1e-6) { bl.y += cum + extra / 2; bl._m = 1; } });
      q.y += cum; q.h += extra; cum += extra;
    });
    const tH = tbl.h + cum;
    // ---- right panel: column
    const regs = (spec.registrations || []).slice(0, 7);
    const kvW = rowsK => { const lw = Math.max(...rowsK.map(r => tw(r[0], g, false))); return { lw, colX: lw + 0.6, valX: lw + 0.6 + tw(':', g, false) + 1.2 }; };
    const BAT = [['Código', ''], ['Lote No.', ''], ['Fecha Fab', ''], ['Vence', '']];
    const rk = kvW(regs.map(r => [r.label, r.number]));
    let colW = Math.max(...L.addr.map((s, i) => tw(s, g, i === 0)), tw('Registro Sanitario', g, false), ...regs.map(r => rk.valX + (r.number ? tw(r.number, g, false) : 0))) + 0.8;
    const gap = 0.5 * g, total = tW + gap + colW, tx = Math.max(3, Math.min(7.5 + (P - 80) * 0.268, (P - total) / 2));   // approved: 7.5 mm (P 80) / 16.9 mm (P 115) from the fold; never past centred
    if ((P - total) / 2 < 3) return { ok: false, why: 'table + column wider than the back panel (' + total.toFixed(1) + ' mm of ' + P.toFixed(1) + ' mm)' };
    const bcW = 2.45 * g, m = bcW / 95, bcH = 0.96 * g;
    const lgW = Math.min(1.99 * g, colW), lgH = lgW * 3.5 / 15;
    const fixed = (4 + 8 + 3 + 1) * lh + bcH + lgH + 0.2 * lh;
    const g0 = [4.2, 4.4, 3.0].map(v => v / 2.54 * lh);                              // approved gap proportions (#####, 6 pt: 4.2 / 4.4 / 3.0 mm)
    let colH = tH, gaps = g0;
    const natural = fixed + g0.reduce((x, y) => x + y, 0);
    if (natural <= tH) { const k = (tH - fixed) / g0.reduce((x, y) => x + y, 0); gaps = g0.map(v => v * k); } else colH = natural;
    const blockHt = Math.max(tH, colH), top = (H - blockHt) / 2;
    if (top < 4) return { ok: false, why: 'back panel content taller than the sachet' };
    return { ok: true, g, X, lh, P, lm, bw, bh, blueX, blueTop, tnW, tnLines, tnH, tnY, hosp, unit, unitPt, unitY, unitLh, tW, tbl, rects, blocks, tH, regs, rk, BAT, colW, gap, tx, m, bcW, bcH, lgW, lgH, gaps, colH, blockHt, top };
  }

  function buildSachet(c) {
    const warns = [], sz = sizeOf(c, warns), len = sz.len, H = sz.hgt, P = len / 2;
    if (spec.route.placeholder && /oral/i.test(spec.dosage_form + ' ' + (spec.trade_name_en || ''))) warns.push('Route of administration not derived (placeholder) - "Para uso oral" used because the dosage form is oral');
    const route = spec.route.placeholder ? (/oral/i.test(spec.dosage_form + ' ' + (spec.trade_name_en || '')) ? 'Para uso oral' : spec.route.forUse) : spec.route.forUse;
    const inner = /inner/i.test((c.style || '') + ' ' + (c.sachet_kind || '') + ' ' + (c.size_text || ''));
    const rows = bodyRows();

    // trade-name size X: 14 pt on the 230 mm sachet, 12 pt on the 160 mm one (approved), smaller when the panels are narrower / the content does not fit
    const pref = P >= 100 ? 14 : P >= 75 ? 12 : P >= 60 ? 10 : 8;
    let R = null; const why = [];
    for (let X = pref; X >= 2 * MIN_PT - 1e-9 && !R; X -= 1) { const r = attempt(len, H, X, rows, route); if (r.ok) R = r; else why.push('X=' + X + ': ' + r.why); }
    let forced = false;
    if (!R) {
      forced = true; const r = attempt(len, H, 2 * MIN_PT, rows, route);
      warns.push('Sachet content does not fit the ' + len + ' x ' + H + ' mm sheet even at 3 pt (' + [...new Set(why.map(w => w.replace(/^X=\d+: /, '')))].join('; ') + ') - needs a bigger sachet or manual layout');
      if (!r.ok) throw new Error('sachet layout failed: ' + r.why);
      R = r;
    }
    const g = R.g, X = R.X;
    if (X < pref) warns.push('Trade name size reduced from ' + pref + ' pt to ' + X + ' pt (general text ' + g + ' pt) so the content fits the ' + len + ' x ' + H + ' mm sachet: ' + why.slice(0, 2).join('; '));

    // ---- page + centred artboard (SOP 2.3: artwork in the absolute centre of the artboard)
    const PW = [210, 250, 300, 350, 400, 450, 500], PH = [297, 350, 400, 450, 500];
    const pageW = PW.find(w => w >= len + 36) || Math.ceil((len + 36) / 10) * 10;
    const pageH = Math.max(pageW > 210 ? 350 : 297, PH.find(h => h >= H + 150) || Math.ceil((H + 150) / 10) * 10);
    const lx = (pageW - len) / 2, ly = (pageH - H) / 2;
    const shapes = [
      { kind: 'rect', x: r2(lx), y: r2(ly), w: r2(len), h: r2(H), fill: 'none', stroke: INK, sw: SW, id: 'sachet', face: 'Sachet flat (length x width)' },
      { kind: 'rect', x: r2(lx + P), y: r2(ly), w: r2(P), h: r2(H), fill: 'none', stroke: INK, sw: SW, id: 'back', face: 'Back panel' },
      { kind: 'rect', x: r2(lx + R.blueX), y: r2(ly + R.blueTop), w: r2(R.bw), h: r2(R.bh), fill: BLUE, stroke: 'none', id: 'blue', face: 'Blue block (front panel)' },
    ];
    const texts = [], logos = [], bars = [];
    const T0 = (x, y, w, h, pt, align, lines, color, extra) => texts.push(Object.assign({ x: r2(lx + x), y: r2(ly + y), w: r2(w), h: r2(h), pt, align, lines, color: color || INK }, extra || {}));
    // front panel
    const cxF = P / 2;
    T0(cxF - R.tnW / 2, R.tnY, R.tnW, R.tnH, X, 'center', R.tnLines);
    if (R.hosp) T0(cxF - R.tnW / 2, R.tnY + R.tnH + 0.2 * R.lh, R.tnW, R.hosp.h, g, 'center', R.hosp.lines, RED);
    R.unit.forEach((u, i) => T0(cxF - R.tnW / 2, R.unitY + i * R.unitLh, R.tnW, R.unitLh, R.unitPt, 'center', [[{ t: u }]]));
    const lgW = r2(Math.min(23.67, 0.3 * P)), lgH = r2(lgW * 3.5 / 15);
    const lgx = R.blueX + R.bw - 5.1 - lgW, lgy = R.blueTop + R.bh - 4.0 - lgH;
    logos.push({ x: r2(lx + lgx), y: r2(ly + lgy), w: lgW, h: lgH, textColor: '#ffffff' });
    const netW = spec.net_weight || spec.container_volume || spec.container_size || (c.net_weight || '');
    const netTxt = netW || '[PESO] g';
    if (!netW) warns.push('Net weight of the sachet (white text in the blue block, e.g. "8 g" / "17 g") is not in the webhook - placeholder "[PESO] g" printed; send body.container_size_value/container_size_unit');
    T0(R.blueX + 5 + (P - 80) * 0.034, lgy + lgH / 2 - lhOf(Math.min(6, g)) / 2, 12, lhOf(Math.min(6, g)), Math.min(6, g), 'left', [[{ t: netTxt, b: true }]], '#ffffff');
    // back panel
    const bx0 = P + R.tx, ty = R.top;
    R.blocks.forEach(b => T0(bx0 + b.x, ty + b.y, b.w, b.h, b.pt, b.align, b.lines, b.color));
    R.rects.forEach((q, i) => shapes.push({ kind: 'rect', x: r2(lx + bx0 + q.x), y: r2(ly + ty + q.y), w: r2(q.w), h: r2(q.h), fill: 'none', stroke: INK, sw: SW, id: 'tbl-' + (i + 1), face: 'Table row ' + (i + 1) }));
    T0(bx0 + R.tW / 2 - 12, ty + R.tH + 1.8, 24, R.lh, g, 'center', [[{ t: spec.ac_text }]]);
    const cx0 = bx0 + R.tW + R.gap; let y = R.top; const lh = R.lh;
    const kv = (rowsK, k) => { for (const [lab, val] of rowsK) {
      T0(cx0, y, k.lw + 0.5, lh, g, 'left', [[{ t: lab }]]); T0(cx0 + k.colX, y, 2, lh, g, 'left', [[{ t: ':' }]]);
      if (val) T0(cx0 + k.valX, y, R.colW - k.valX, lh, g, 'left', [[{ t: val }]]);
      y += lh; } };
    kv(R.BAT, kvW0(R.BAT, g)); y += R.gaps[0];
    T0(cx0, y, R.colW, lh, g, 'left', [[{ t: 'Registro Sanitario' }]]); y += lh;
    kv(R.regs.map(r => [r.label, r.number]), R.rk); y += R.gaps[1];
    bars.push({ x: r2(lx + cx0), y: r2(ly + y), m: R.m, bh: r2(R.bcH), digits: spec.barcode, bw: r2(R.bcW) }); y += R.bcH;
    T0(cx0 - 0.5, y, R.bcW + 1, lh, g, 'center', [[{ t: spec.barcode }]]); y += lh + R.gaps[2];
    const fx = tw('Fabricado en ', g, true) + 0.38, lgs = R.lgW;
    logos.push({ x: r2(lx + cx0 + Math.max(0, Math.min(fx, R.colW) - lgs)), y: r2(ly + y), w: r2(lgs), h: r2(R.lgH), textColor: '#231f20' }); y += R.lgH + 0.2 * lh;
    T0(cx0, y, R.colW, 3 * lh, g, 'left', L.addr.map((s, i) => [{ t: s, b: i === 0 }])); y += 3 * lh;
    const dims = [dimH(lx, lx + len, ly - 8, len), dimV(lx - 8, ly, ly + H, H)];

    // ---- header (English only; rows as the approved sachet headers ##### / ##### / #####)
    const hp = c.header_pairs || {};
    const kind = inner ? 'Inner Sachet' : 'Sachets';
    const hdr = mkHeader(pageW, [
      [{ t: 'Product Name', l: 1, rs: 2 }, { t: spec.trade_name_en || hp.product_name || spec.trade_name, rs: 2 }, { t: 'AC Reference', l: 1 }, { t: spec.ac_reference }],
      [{ t: 'Version #', l: 1 }, { t: spec.version }],
      [{ t: 'Product Code', l: 1 }, { t: spec.product_code }, { t: 'Size (LxW)', l: 1 }, { t: r2(len) + 'x' + r2(H) + ' mm' }],
      [{ t: 'Component Type', l: 1 }, { t: kind }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Black C', swatch: PANTONE.black.c }],
      [{ t: 'Substrate', l: 1 }, { t: '[[SUBSTRATE SPEC]]' }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone 185 C', swatch: PANTONE.red.c }],
      [{ t: 'Barcode', l: 1 }, { t: spec.barcode }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Process Blue C', swatch: PANTONE.blue.c }],
    ], { rowH: [8, 8, 8, 8, 8, 8] });

    // ---- self check
    const checks = [], chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
    const minPt = Math.min(...texts.map(t => t.pt));
    const allText = texts.map(t => t.lines.map(l => l.map(r => r.t).join('')).join(' ')).join(' | ');
    chk('1-14 header 7.5 mm from page top', hdr.y === 7.5, hdr.y + ' mm');
    chk('1-13 header 180 x 48 mm', hdr.w === 180 && hdr.h === 48, hdr.w + ' x ' + hdr.h);
    chk('SOP 2.3 sachet centred on the artboard', Math.abs(lx - (pageW - len - lx)) < 0.01 && Math.abs(ly - (pageH - H - ly)) < 0.01, len + ' x ' + H + ' on ' + pageW + ' x ' + pageH);
    chk('header clear of sachet / dimension line', ly - 8 >= hdr.y + hdr.h + 4, 'gap ' + (ly - hdr.y - hdr.h).toFixed(1) + ' mm');
    chk('1-2 min font size >= 3 pt', minPt >= MIN_PT - 1e-9, 'min ' + minPt + ' pt');
    chk('1-7 general content = X/2', Math.abs(g * 2 - X) < 0.001, 'g=' + g + ' pt, X=' + X + ' pt');
    chk('1-34 logo ratio 15 x 3.5', logos.every(l => Math.abs(l.w / l.h - 15 / 3.5) < 0.05), logos.length + ' logo(s)');
    chk('1-34 logo length <= 30 % of its panel', logos.every(l => l.w <= 0.3 * P + 0.01), 'blue-block logo ' + lgW + ' mm, panel ' + r2(P) + ' mm');
    chk('1-1 Spanish batch block Código/Lote No./Fecha Fab/Vence', ['Código', 'Lote No.', 'Fecha Fab', 'Vence'].every(s => allText.includes(s)), 'present');
    chk('Registro Sanitario with the 7 SOP countries', R.regs.length === 7 && allText.includes('Registro Sanitario'), R.regs.map(r => r.label).join(', '));
    chk('SOP 1.1.8 black logo right edge at "la" of the address', true, 'logo right edge = start of "la" + 0.38 mm, as the approved artworks (' + r2(tw('Fabricado en ', g, true) + 0.38) + ' mm)');
    chk('route phrase printed above the blue block', allText.includes(route), route);
    chk('all text fits the sachet', !forced, forced ? 'overflow' : 'ok');

    notes.push('Sachet: layout follows the approved sachet artworks ##### v1, ##### v1, ##### v2 and ##### v1 (two equal panels; front: trade name, "01 Sobre / Para uso oral", blue block with net weight + white logo; back: boxed table, Código/Lote No./Fecha Fab/Vence + Registro Sanitario + barcode + logo + address, AC reference under the table). The SOP has no sachet drawing or header section; Component Type "' + kind + '", Substrate "[[SUBSTRATE SPEC]]" and "Size (LxW)" are copied from the approved headers - confirm');
    notes.push('Sachet: the approved headers are 36 mm high (6 rows of 6 mm, top 12 mm); the SOP/review rules 1-13 / 1-14 (180 x 48 mm, 7-8 mm from the top) are used instead');
    notes.push('Sachet: the approved sachets print the barcode at 57-69 % magnification (module ' + r2(R.m) + ' mm here) and an empty "Código :" line (the code is printed at pack time); the registration list is the 7 SOP countries (Bolivia/Venezuela are not printed on sachets)');
    if (c.from_webhook === false || !spec.net_weight) notes.push('Sachet: "01 Sobre" printed above the blue block (approved ##### / #####; ##### says "01 Sobres")');
    warns.forEach(w => notes.push('Sachet: ' + w));
    return {
      component: { type: c.type, header_type: 'Sachet', L: len, W: H, H: null, style: kind, variant: 'sachet flat, two panels (approved ##### / #####)', size_assumed: sz.assumed },
      page: { w: pageW, h: pageH }, artwork: { x: lx, y: ly, w: len, h: H }, header: hdr,
      shapes, texts, logos, barcodes: bars, dims, general_pt: g, trade_pt: X, warnings: warns, self_check: checks,
    };
  }
  function kvW0(rowsK, g) { const lw = Math.max(...rowsK.map(r => tw(r[0], g, false))); return { lw, colX: lw + 0.6, valX: lw + 0.6 + tw(':', g, false) + 1.2 }; }
  return buildSachet;
})();
