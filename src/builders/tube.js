// builders/tube.js - Tube (laminated / aluminium) flat print area.
// Header: SOP 2.1.6 + 2.2.2 (Component Type = Laminated Tube / Aluminium Tube). Legends: SOP 3.1.2 + 3.2.1 (topical primary packing).
// Layout copied from the approved tube artworks in the corpus (##### v8, #####, ##### ...): the flat sheet is LANDSCAPE, width = tube length, height = pi x diameter;
// left zone = trade name (X = 2g, centred), unit lines, boxed composition/legend table (same rows as the carton Face 2 + "Mantenga el tubo..." + "Solo para uso externo"),
// registration / barcode / logo / address column, rotated expiry + batch lines next to a blue panel (30 % of the length) that carries the white logo.
// Everything the webhook does not give (length, diameter) is estimated and flagged in notes + warnings.
const buildTube = (() => {
  const r2 = v => Math.round(v * 100) / 100;
  const RED_ = '#ea0629';

  function sizeOf(c, warns) {
    const car = (spec.components || []).find(x => /Carton/.test(x.type) && x.L && x.W && x.H && !x.size_assumed);
    const sm = c.size_mm || {};
    let len = +sm.L || 0, dia = +sm.W || +sm.H || 0;
    const missing = [];
    if (!len) { len = car ? Math.max(60, car.L - 20) : 120; missing.push('length'); }
    if (!dia) { dia = car ? Math.max(10, Math.min(car.W, car.H) - 2) : 25; missing.push('diameter'); }
    if (missing.length) warns.push('Tube ' + missing.join(' and ') + ' not in the webhook row (Length = tube length, Width = tube diameter expected) - estimated ' + (car ? 'from the carton ' + car.L + ' x ' + car.W + ' x ' + car.H + ' mm (length = carton L - 20, diameter = smaller carton side - 2)' : 'as 120 mm / 25 mm') + ': ' + len + ' mm long, dia ' + dia + ' mm - send them in the Tube row');
    return { len, dia, assumed: missing.length > 0 };
  }
  const kindOf = c => { const t = (c.tube_kind || '') + ' ' + (spec.pack_type || ''); return /alu/i.test(t) && !/lami/i.test(t) ? 'Aluminium Tube' : 'Laminated Tube'; };

  const bodyRows = (external) => {
    const rows = buildCarton.table.tableRows();
    const i = rows.findIndex(r => r.paras[0].runs && /^Producto medicinal/.test(r.paras[0].runs.map(z => z.t).join('')));
    const add = [{ paras: [{ runs: [{ t: 'Mantenga el tubo bien cerrado después de su uso.' }] }] }];
    if (external) add.push({ paras: [{ runs: [{ t: 'Solo para uso externo' }] }] });
    rows.splice(i < 0 ? rows.length - 1 : i + 1, 0, ...add);
    return rows;
  };

  // one attempt: sheet L x H, blue panel at bx, general size g (trade name X = 2g)
  function attempt(L, H, bx, g, external) {
    const X = 2 * g, lh = lhOf(g), Pw = 0.3 * L, tx = Math.max(3, 0.037 * L), tW = 24.51 * g / 3.5;
    const lineA = bx - 3.4, lineB = bx - 1.9;                       // rotated lines (expiry, batch) next to the blue panel
    const colX = tx + tW + 3.4, colW = (lineA - 1.6) - colX, cx = (bx - 3) / 2;
    if (colW < 12) return { ok: false, why: 'registration column too narrow' };
    const t = spec.tn, a = wrapRuns([{ t: t.rest ? t.bold : spec.trade_name, b: true }], bx - 8, X), b = t.rest ? wrapRuns([{ t: t.rest }], bx - 8, X) : { lines: [], tooWide: false };
    if (a.tooWide || b.tooWide) return { ok: false, why: 'trade name wider than the left zone' };
    const tnLines = a.lines.concat(b.lines), tnH = tnLines.length * lhOf(X), tnY = Math.min(8, 0.115 * H);
    const unit = [spec.container_volume || spec.container_size || '', spec.route.forUse].filter(Boolean), unitY = tnY + tnH + 4, topLimit = unitY + unit.length * lh + 2;
    const tbl = buildCarton.table.layoutTable(bodyRows(external), tW, g, true);
    if (tbl.over) return { ok: false, why: 'table text wider than the table' };
    const tblTop = H - 5.5 - tbl.h;
    if (tblTop < topLimit) return { ok: false, why: 'table does not fit under the trade name' };
    const items = [{ k: 'kv', rows: [['Código', spec.product_code]] }, { k: 'text', text: 'Registro Sanitario', gap: 0.7 }, { k: 'kv', rows: spec.registrations.map(r => [r.label, r.number]), gap: 0.1 }, { k: 'barcode', gap: 0.9 }, { k: 'addr', lines: L2.addr, gap: 0.8 }];
    const st = stack(items, colW, g, H - 4.9 - topLimit);
    if (st.blocks.some(q => q.tooWide)) return { ok: false, why: 'registration column text too wide' };
    if (st.h > H - 4.9 - topLimit + 0.001) return { ok: false, why: 'registration column too tall (' + st.h.toFixed(1) + ' mm > ' + (H - 4.9 - topLimit).toFixed(1) + ' mm)' };
    const rotLen = [tw('Vencimiento ' + (spec.shelf_life_months || '"  "') + ' meses a partir de la fecha de fabricación.', g, false), tw('El número de lote y la fecha de fabricación se encuentran en el engarce del tubo.', g, false)];
    if (Math.max(...rotLen) > H - 4) return { ok: false, why: 'rotated expiry / batch lines longer than the tube circumference' };
    return { ok: true, g, X, bx, Pw, tx, tW, colX, colW, cx, lineA, lineB, tnLines, tnH, tnY, unit, unitY, tbl, tblTop, st, rotLen };
  }
  const L2 = { addr: L.addr };

  function buildTube(c) {
    const warns = [], sz = sizeOf(c, warns), kind = kindOf(c);
    const len = sz.len, H = r2(3.14 * sz.dia), external = /topical|cream|ointment|gel|tópic/i.test(spec.dosage_form + ' ' + spec.route.short);
    let best = null; const why = [];
    for (const f of [0.5, 0.55, 0.6, 0.65]) {
      const bx = r2(Math.min(f * len, len - 0.3 * len - 5));
      for (let g = 3.5; g >= MIN_PT - 1e-9 && !best; g -= 0.25) { const r = attempt(len, H, bx, g, external); if (r.ok) best = r; else why.push(r.why); }
      if (best) break;
    }
    let forced = false;
    if (!best) {
      forced = true; const bx = r2(0.65 * len), r = attempt(len, H, bx, MIN_PT, external);
      warns.push('Tube content does not fit the ' + len + ' x ' + H + ' mm sheet even at 3 pt (' + [...new Set(why)].join('; ') + ') - needs a longer tube or manual layout');
      if (!r.ok) throw new Error('tube layout failed: ' + r.why);
      best = r;
    }
    const R = best, g = R.g, X = R.X, Pw = R.Pw;
    if (g < 3.5 - 1e-9) warns.push('General size reduced to ' + g + ' pt (approved tubes use 3.5 pt) because: ' + [...new Set(why)].slice(0, 3).join('; '));

    // ---- page + absolute placement (sheet centred on the artboard)
    const pageW = Math.max(210, Math.ceil(len + 30)), pageH = 297, lx = (pageW - len) / 2, ly = (pageH - H) / 2;
    const shapes = [{ kind: 'rect', x: r2(lx), y: r2(ly), w: len, h: H, fill: 'none', stroke: INK, sw: SW, id: 'tube', face: 'Tube flat print area (length x pi x diameter)' }];
    shapes.push({ kind: 'rect', x: r2(lx + R.bx), y: r2(ly + 1), w: r2(Pw), h: r2(H - 2), fill: BLUE, stroke: 'none', id: 'blue', face: 'Blue panel (30 % of the tube length)' });
    const texts = [], logos = [], bars = [];
    const T0 = (x, y, w, h, pt, align, lines, color, extra) => texts.push(Object.assign({ x: r2(lx + x), y: r2(ly + y), w: r2(w), h: r2(h), pt, align, lines, color: color || INK }, extra || {}));
    T0(R.cx - (R.bx - 8) / 2, R.tnY, R.bx - 8, R.tnH, X, 'center', R.tnLines);
    R.unit.forEach((u, i) => T0(R.cx - (R.bx - 8) / 2, R.unitY + i * lhOf(g), R.bx - 8, lhOf(g), g, 'center', [[{ t: u }]]));
    R.tbl.blocks.forEach(b => T0(R.tx + b.x, R.tblTop + b.y, b.w, b.h, b.pt, b.align, b.lines, b.color));
    R.tbl.rects.forEach((q, i) => shapes.push({ kind: 'rect', x: r2(lx + R.tx + q.x), y: r2(ly + R.tblTop + q.y), w: r2(q.w), h: r2(q.h), fill: 'none', stroke: INK, sw: SW, id: 'tbl-' + (i + 1), face: 'Table row ' + (i + 1) }));
    T0(R.tx + R.tW / 2 - 12, R.tblTop + R.tbl.h + 1.4, 24, lhOf(g), g, 'center', [[{ t: spec.ac_text }]]);     // AC reference centred under the table (approved tubes)
    const colTop = H - 4.9 - R.st.h;
    R.st.blocks.forEach(b => T0(R.colX + b.x, colTop + b.y, b.w, b.h, b.pt, b.align, b.lines));
    R.st.extras.forEach(e => {
      if (e.kind === 'logo') logos.push({ x: r2(lx + R.colX + e.x), y: r2(ly + colTop + e.y), w: r2(e.w), h: r2(e.h), textColor: e.textColor || '#231f20' });
      else if (e.kind === 'barcode') bars.push({ x: r2(lx + R.colX + e.x), y: r2(ly + colTop + e.y), m: e.m, bh: e.bh, digits: e.digits, bw: e.bw });
    });
    // expiry + batch lines, turned 90 deg counter-clockwise, centred on the circumference, next to the blue panel
    const rot = (cxx, s, w) => texts.push({ x: r2(lx + cxx - w / 2), y: r2(ly + H / 2 - lhOf(g) / 2), w: r2(w + 1), h: r2(lhOf(g)), pt: g, align: 'center', lines: [[{ t: s }]], color: INK, rot: -90, cx: r2(lx + cxx), cy: r2(ly + H / 2) });
    rot(R.lineA, 'Vencimiento ' + (spec.shelf_life_months || '"  "') + ' meses a partir de la fecha de fabricación.', R.rotLen[0]);
    rot(R.lineB, 'El número de lote y la fecha de fabricación se encuentran en el engarce del tubo.', R.rotLen[1]);
    // white logo in the blue panel (length NMT 30 % of the panel width, SOP 1.3.4), right margin 5 mm
    const lgw = r2(Math.min(13.24, 0.3 * Pw)), lgh = r2(lgw * 3.5 / 15);
    logos.push({ x: r2(lx + R.bx + Pw - 5 - lgw), y: r2(ly + 0.26 * H), w: lgw, h: lgh, textColor: '#ffffff' });
    const bm = R.st.extras.find(e => e.kind === 'barcode');
    if (bm && bm.m < 0.264 - 1e-6) warns.push('Barcode magnification below 80 % (module ' + bm.m.toFixed(3) + ' mm) because of the narrow registration column (the approved tubes are even smaller)');
    const dims = [dimH(lx, lx + len, ly - 6, len), dimV(lx - 6, ly, ly + H, H)];

    // ---- header (SOP 2.1.6 tube, English only; row order as the approved ##### v8)
    const hp = c.header_pairs || {};
    const hdr = mkHeader(pageW, [
      [{ t: 'Product Name', l: 1 }, { t: spec.trade_name_en || spec.trade_name }, { t: 'AC Reference', l: 1 }, { t: spec.ac_reference }],
      [{ t: 'Product Code', l: 1 }, { t: spec.product_code }, { t: 'Version #', l: 1 }, { t: spec.version }],
      [{ t: 'Component Type', l: 1 }, { t: kind }, { t: 'Size(LxH)', l: 1 }, { t: len + 'mm x ' + H + ' mm' }],
      [{ t: 'Substrate', l: 1 }, { t: kind === 'Aluminium Tube' ? 'Aluminium' : 'Lami' }, { t: 'Dia of Tube', l: 1 }, { t: r2(sz.dia) + ' mm' }],
      [{ t: 'Printing Overlay', l: 1 }, { t: 'UV Varnish' }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Black C', swatch: PANTONE.black.c }],
      [{ t: 'Barcode', l: 1 }, { t: spec.barcode }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone 185 C', swatch: PANTONE.red.c }],
      [{ t: 'Presentation', l: 1 }, { t: hp.presentation || spec.presentation || (spec.hospital ? 'Hospital Use' : 'Commercial') }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Process Blue C', swatch: PANTONE.blue.c }],
    ], { rowH: [10.5, 6, 6, 6, 6, 6.5, 7] });

    const checks = [], chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
    const minPt = Math.min(...texts.map(t => t.pt));
    chk('1-14 header 7.5 mm from page top', hdr.y === 7.5, hdr.y + ' mm');
    chk('1-13 header 180 x 48 mm', hdr.w === 180 && hdr.h === 48, hdr.w + ' x ' + hdr.h);
    chk('SOP 2.3 tube sheet centred on the artboard', Math.abs(lx - (pageW - len - lx)) < 0.01 && Math.abs(ly - (pageH - H - ly)) < 0.01, len + ' x ' + H + ' on ' + pageW + ' x ' + pageH);
    chk('header clear of tube sheet', ly >= hdr.y + hdr.h + 8, 'gap ' + (ly - hdr.y - hdr.h).toFixed(1) + ' mm');
    chk('1-2 min font size >= 3 pt', minPt >= MIN_PT - 1e-9, 'min ' + minPt + ' pt');
    chk('1-7 general content = X/2', Math.abs(g * 2 - X) < 0.001, 'g=' + g + ' pt, X=' + X + ' pt');
    chk('tube width = 3.14 x diameter (as the approved tubes)', Math.abs(H - 3.14 * sz.dia) < 0.01, H + ' mm for dia ' + r2(sz.dia));
    chk('blue panel = 30 % of the tube length', Math.abs(Pw / len - 0.3) < 1e-6, (100 * Pw / len).toFixed(1) + ' %');
    chk('1-34 logo ratio 15 x 3.5', logos.every(l => Math.abs(l.w / l.h - 15 / 3.5) < 0.05), logos.length + ' logo(s)');
    chk('1-34 logo length <= 30 % of its portion', logos.every(l => l.textColor !== '#ffffff' || l.w <= 0.3 * Pw + 0.01), 'white logo ' + lgw + ' mm in a ' + r2(Pw) + ' mm panel');
    chk('7-3 "Mantenga el tubo bien cerrado después de su uso" printed', texts.some(t => t.lines.map(l => l.map(r => r.t).join('')).join(' ').includes('Mantenga el tubo bien cerrado después de su uso')), 'present');
    chk('all text fits the tube sheet', !forced, forced ? 'overflow' : 'ok');

    notes.push('Tube: layout follows the approved tube artworks (landscape sheet, blue panel 30 % of the length at ~50 % from the left, boxed table, rotated expiry/batch lines); the SOP has no tube layout drawing. Component Type follows SOP 2.2.2 ("' + kind + '"), the approved ##### v8 header says "Tube" with Substrate "Lami" - confirm');
    warns.forEach(w => notes.push('Tube: ' + w));
    return {
      component: { type: c.type, header_type: 'Tube', L: len, W: H, H: null, style: kind, variant: 'tube flat (SOP 2.1.6 / 3.1.2 / 3.2.1, approved tubes)', size_assumed: sz.assumed },
      page: { w: pageW, h: pageH }, artwork: { x: lx, y: ly, w: len, h: H }, header: hdr,
      shapes, texts, logos, barcodes: bars, dims, general_pt: g, trade_pt: X, warnings: warns, self_check: checks,
    };
  }
  return buildTube;
})();
