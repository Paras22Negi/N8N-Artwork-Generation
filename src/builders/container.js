// builders/container.js - CONTAINER DRAWING end page (vial products): ONE extra last page holding the vector CAD drawing of the container, titled by volume.
// Source of truth: the approved artworks ##### v3 + ##### v8 (30 ml glass vial, identical vector, title "30ml") and ##### v5 (10 ml glass vial, title "10 ml Vial"), page 5.
// Method as the logo: PyMuPDF get_drawings() -> SVG path 'd' in page mm (full library + extractor: corpus/container_drawings/library.json, out/cd/*.py), inlined below as LIB.
// Page = US Letter 215.9 x 279.4 mm (216 x 279 in the approved files), NO header table (approved page has none), drawing at its original page position,
// title = live Times New Roman Bold 24 pt (the approved page uses Times, not Calibri), stroke widths/colours exactly as the approved page (30 ml: 0.72 pt black; 10 ml: 1.5/1.0 pt #231f20).
// The drawing is NOT scalable: every volume is its own supplier CAD drawing (30 ml vs 10 ml differ in views, dimensions, title wording) -> keyed by container kind + volume.
// Unknown kind/volume: NO invented drawing - a clearly flagged placeholder page + warning + note.
// Request it from 01 with a Container component: { type:'Container Drawing', volume_ml:<number>, container_kind:'vial' } (see report for the expression).
const buildContainer = (() => {
  const r2 = v => Math.round(v * 100) / 100;
  const LIB =  {}; /* [[PLACEHOLDER: traced container CAD drawings copied from approved artworks (production: 2 entries, vial-30 / vial-10). The supplier charts below are placeholders too, so the public build prints a 'drawing missing' page.]] */

  const volOf = c => {
    if (c.volume_ml) return +c.volume_ml;
    for (const s of [c.size_text, spec.container_volume, spec.container_size]) { const m = /(\d+(?:[.,]\d+)?)\s*ml/i.exec(String(s || '')); if (m) return +m[1].replace(',', '.'); }
    return 0;
  };
  const kindOf = c => c.container_kind || (/glass|vial/i.test(spec.pack_type || '') ? 'vial' : (spec.pack_type || '').toLowerCase());
  // times-bold text box: line-height 1.2 in the renderer -> baseline sits 0.9375 em below the box top
  const titleBox = (t) => {
    const lh = t.pt * 0.3528 * 1.2, ba = 0.9375 * t.pt * 0.3528, w = 80;
    const x = t.align === 'center' ? t.cx - w / 2 : t.x;
    return { x: r2(x), y: r2(t.baseline - ba), w, h: r2(lh), pt: t.pt, align: t.align, lines: [[{ t: t.text, b: !!t.bold }]], color: t.color };   // no font property = the page default, Calibri (user, 2026-11-28: Calibri for now; the approved page itself uses Times New Roman Bold)
  };


  // ---- chart-driven drawings (user, 2026-12-02): ampoules = FORM-B chart, vials = vial chart. The approved CAD vectors (LIB: vial 10 ml / 30 ml) win when they exist.
  // ampoule FORM-B: [D1, D2, D3, D4, H1, H2, H5, S1, S2] with tolerances, per volume
  const AMP = {}; /* [[PLACEHOLDER: supplier ampoule dimension chart (volume -> dimensions). Production table has 8 entries; removed, so every volume gets the 'drawing missing' page.]] */
  // vial chart: [h1, h2, h3, h4, S1, S2, a, axis deviation]; the chart gives NO diameters
  const VIAL = {}; /* [[PLACEHOLDER: supplier vial dimension chart (volume -> dimensions). Production table has 10 entries; removed, so every volume gets the 'drawing missing' page.]] */
  const PG = { w: 215.9, h: 279.4 }, INKC = '#231f20', SWL = 0.18, SWD = 0.5;
  const val = x => { const [v, t] = String(x).split('|'); return { v: +v, t: t ? +t : null }; };
  const fmt = (x, pre) => { const o = val(x); return (pre || '') + o.v + (o.t != null ? ' \u00b1' + o.t : ''); };
  // dimension helpers on the page (mm): arrow head polygon, line, label
  function drawer(shapes, texts) {
    const line = (x1, y1, x2, y2, o) => shapes.push(Object.assign({ kind: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: INKC, sw: SWL }, o || {}));
    const arrow = (x, y, dx, dy) => { const L = 2.2, W = 0.7, vx = -dy, vy = dx; shapes.push({ kind: 'path', d: 'M' + r2(x) + ' ' + r2(y) + 'L' + r2(x + dx * L + vx * W) + ' ' + r2(y + dy * L + vy * W) + 'L' + r2(x + dx * L - vx * W) + ' ' + r2(y + dy * L - vy * W) + 'Z', fill: INKC, stroke: 'none' }); };
    const text = (x, y, w, s, o) => texts.push(Object.assign({ x: r2(x), y: r2(y), w, h: 4, pt: 9, align: 'left', lines: [[{ t: s }]], color: INKC }, o || {}));
    // horizontal leader to a diameter: extension line from the outline out to the left, arrow on the outline, label at the far end
    const dia = (xEdge, y, len, label) => { line(xEdge - len, y, xEdge, y); arrow(xEdge, y, -1, 0); text(xEdge - len - 0.5 - 38, y - 2, 38, label, { align: 'right' }); };
    // vertical dimension between two heights at x with extension lines back to xFrom1/xFrom2; label above the top arrow
    const vdim = (x, yTop, yBot, xFromTop, xFromBot, label) => { line(xFromTop, yTop, x + 1.5, yTop); line(xFromBot, yBot, x + 1.5, yBot); line(x, yTop, x, yBot); arrow(x, yTop, 0, 1); arrow(x, yBot, 0, -1); text(x - 14, yTop - 6.5, 28, label, { align: 'center' }); };
    return { line, arrow, text, dia, vdim };
  }
  function ampoule(vol) {
    const t = AMP[vol]; if (!t) return null;
    const [D1, D2, D3, D4, H1, H2, H5, S1, S2] = t.map(val), shapes = [], texts = [], d = drawer(shapes, texts);
    const k = Math.min(2.2, 135 / H1.v), cx = 100, by = 205, X = x => cx + k * x, Y = h => by - k * h;
    const r1 = D1.v / 2, r2_ = D2.v / 2, r3 = D3.v / 2, r4 = D4.v / 2, hb = 0.55 * H2.v, hs = H2.v, h3 = (H2.v + H5.v) / 2, rt = (r3 + r4) / 2, c = Math.min(1.2, r1 * 0.2);
    const f = (x, h) => r2(X(x)) + ' ' + r2(Y(h));
    const right = 'M' + f(0, 0) + 'L' + f(r1 - c, 0) + 'Q' + f(r1, 0) + ' ' + f(r1, c) + 'L' + f(r1, hb) + 'C' + f(r1, hb + (hs - hb) * 0.7) + ' ' + f(r2_, hs - (hs - hb) * 0.45) + ' ' + f(r2_, hs) +
      'C' + f(r2_, hs + (h3 - hs) * 0.5) + ' ' + f(r3, h3 - (h3 - hs) * 0.5) + ' ' + f(r3, h3) + 'C' + f(r3, h3 + (H5.v - h3) * 0.5) + ' ' + f(r4, H5.v - (H5.v - h3) * 0.5) + ' ' + f(r4, H5.v) + 'L' + f(rt, H1.v);
    const left = 'L' + f(-rt, H1.v) + 'L' + f(-r4, H5.v) + 'C' + f(-r4, H5.v - (H5.v - h3) * 0.5) + ' ' + f(-r3, h3 + (H5.v - h3) * 0.5) + ' ' + f(-r3, h3) + 'C' + f(-r3, h3 - (h3 - hs) * 0.5) + ' ' + f(-r2_, hs + (h3 - hs) * 0.5) + ' ' + f(-r2_, hs) +
      'C' + f(-r2_, hs - (hs - hb) * 0.45) + ' ' + f(-r1, hb + (hs - hb) * 0.7) + ' ' + f(-r1, hb) + 'L' + f(-r1, c) + 'Q' + f(-r1, 0) + ' ' + f(-r1 + c, 0) + 'Z';
    shapes.push({ kind: 'path', d: right + left, fill: 'none', stroke: INKC, sw: SWD, id: 'amp-outline', face: 'Ampoule FORM-B outline' });
    d.line(cx, Y(-6), cx, Y(H1.v + 6), { dash: '6 1.2 1 1.2', sw: 0.18 });   // centre line
    // diameters (left): D4 at H5, D3 at the neck swelling, D2 at H2, D1 under the base
    const LD = 22;
    d.dia(X(-r4), Y(H5.v), LD, 'D4  \u00d8' + fmt(t[3])); d.dia(X(-r3), Y(h3), LD + 6, 'D3  \u00d8' + fmt(t[2])); d.dia(X(-r2_), Y(hs), LD + 12, 'D2  \u00d8' + fmt(t[1]));
    const yD1 = Y(-5); d.line(X(-r1), Y(0), X(-r1), yD1 + 1.5); d.line(X(r1), Y(0), X(r1), yD1 + 1.5); d.line(X(-r1) - 6, yD1, X(r1) + 6, yD1); d.arrow(X(-r1), yD1, 1, 0); d.arrow(X(r1), yD1, -1, 0);
    d.text(cx - 30, yD1 + 1.5, 60, 'D1  \u00d8' + fmt(t[0]), { align: 'center' });
    // heights (right): H2, H5, H1 staggered, labels above the top arrows
    const xr = X(Math.max(r1, rt)) + 6;
    d.vdim(xr + 4, Y(hs), Y(0), X(r2_), X(r1), 'H2  ' + fmt(t[5])); d.vdim(xr + 24, Y(H5.v), Y(0), X(r4), X(r1), 'H5  ' + fmt(t[6])); d.vdim(xr + 44, Y(H1.v), Y(0), X(rt), X(r1), 'H1  ' + fmt(t[4]));
    d.text(30, 232, 156, 'S1 (body wall) = ' + fmt(t[7]) + '   |   S2 (neck wall) = ' + fmt(t[8]) + '   |   all dimensions in mm', { align: 'center', pt: 10 });
    return { shapes, texts, page: PG, title: { text: vol + ' ml Ampoule (FORM-B)', pt: 24, bold: true, color: INKC, cx: PG.w / 2, align: 'center', baseline: 30 }, label: vol + ' ml ampoule, FORM-B chart',
      source: 'user-supplied FORM-B ampoule chart (2026-12-02)', note: 'Ampoule outline drawn from the FORM-B chart (D1-D4, H1, H2, H5, S1, S2): the neck/shoulder curves are a simplified schematic, the dimensions are the chart values' };
  }
  function vial(vol) {
    const t = VIAL[vol]; if (!t) return null;
    const [h1, h2, h3, h4] = t.map(val), shapes = [], texts = [], d = drawer(shapes, texts);
    const k = Math.min(2.2, 135 / h1.v), cx = 100, by = 205, X = x => cx + k * x, Y = h => by - k * h;
    const r = 0.245 * h1.v, rn = 0.55 * r, rl = 0.7 * r, c = Math.min(1.5, r * 0.15), neckTop = h1.v - h4.v, sh = Math.min(0.2 * h2.v, 8);
    const f = (x, h) => r2(X(x)) + ' ' + r2(Y(h));
    const right = 'M' + f(0, 0) + 'L' + f(r - c, 0) + 'Q' + f(r, 0) + ' ' + f(r, c) + 'L' + f(r, h2.v - sh) + 'Q' + f(r, h2.v - sh * 0.1) + ' ' + f(rn, h2.v) + 'L' + f(rn, neckTop) + 'L' + f(rl, neckTop) + 'L' + f(rl, h1.v);
    const left = 'L' + f(-rl, h1.v) + 'L' + f(-rl, neckTop) + 'L' + f(-rn, neckTop) + 'L' + f(-rn, h2.v) + 'Q' + f(-r, h2.v - sh * 0.1) + ' ' + f(-r, h2.v - sh) + 'L' + f(-r, c) + 'Q' + f(-r, 0) + ' ' + f(-r + c, 0) + 'Z';
    shapes.push({ kind: 'path', d: right + left, fill: 'none', stroke: INKC, sw: SWD, id: 'vial-outline', face: 'Vial outline' });
    d.line(cx, Y(-6), cx, Y(h1.v + 6), { dash: '6 1.2 1 1.2', sw: 0.18 });
    const xr = X(r) + 8;
    d.vdim(xr + 4, Y(h2.v), Y(0), X(rn), X(r), 'h2  ' + fmt(t[1])); d.vdim(xr + 26, Y(h1.v), Y(0), X(rl), X(r), 'h1  ' + fmt(t[0]));
    // h3 (neck) and h4 (lip) on the left
    const xl = X(-r) - 12; d.vdim(xl, Y(h2.v + h3.v), Y(h2.v), X(-rn), X(-rn), 'h3  \u2248' + h3.v); d.vdim(xl - 24, Y(h1.v), Y(neckTop), X(-rl), X(-rl), 'h4  ' + fmt(t[3]));
    d.text(20, 232, 176, 'S1 (wall) ≥ ' + val(t[4]).v + '   |   S2 (base) ≈ ' + val(t[5]).v + '   |   a = ' + fmt(t[6], '') + '°   |   vertical axis deviation max ' + val(t[7]).v + '   |   mm', { align: 'center', pt: 10 });
    d.text(20, 240, 176, 'Schematic outline from the vial chart (h1-h4, S1, S2, a). The chart gives no diameters, so none are dimensioned.', { align: 'center', pt: 8 });
    return { shapes, texts, page: PG, title: { text: vol + ' ml Vial', pt: 24, bold: true, color: INKC, cx: PG.w / 2, align: 'center', baseline: 30 }, label: vol + ' ml vial, vial chart',
      source: 'user-supplied vial chart (2026-12-02)', note: 'Vial outline drawn from the vial chart (h1-h4, S1, S2, a); the chart has no diameters, so the body/neck/lip widths are proportional (about 0.49 x h1, as on the approved 10 ml and 30 ml vials) and NOT dimensioned - confirm against the supplier drawing' };
  }
  const GEN = (kind, vol) => (kind === 'ampoule' ? ampoule(vol) : kind === 'vial' ? vial(vol) : null);

  function buildContainer(c) {
    const warns = [], kind = kindOf(c), vol = volOf(c), key = kind + '-' + vol, lib = LIB[key];
    const shapes = [], texts = [], checks = [], chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
    let page = { w: 215.9, h: 279.4 }, variant, label;
    const gen = !lib && GEN(kind, vol);
    if (gen) {
      page = gen.page; shapes.push(...gen.shapes.map((x, i) => Object.assign({ id: 'cd-' + (i + 1), face: 'Container drawing ' + key }, x))); gen.texts.forEach(x => texts.push(x)); texts.push(titleBox(gen.title));
      variant = 'container drawing ' + key + ' (chart)'; label = gen.label; warns.push(gen.note);
      chk('container drawing from the supplied chart', true, gen.source); chk('page 216 x 279', Math.abs(page.w - 216) < 0.5 && Math.abs(page.h - 279) < 0.5, page.w + ' x ' + page.h);
    } else if (lib) {
      page = lib.page;
      lib.shapes.forEach((s, i) => shapes.push({ kind: 'path', d: s.d, fill: s.fill || 'none', stroke: s.stroke || 'none', sw: s.sw || undefined, dash: s.dash || undefined, id: 'cd-' + (i + 1), face: 'Container drawing ' + key }));
      texts.push(titleBox(lib.title));
      variant = 'container drawing ' + key; label = lib.label;
      chk('container drawing from an approved artwork', true, lib.source);
      chk('vector paths only (no raster)', shapes.every(s => s.kind === 'path'), shapes.length + ' paths');
      chk('page 216 x 279 (approved)', Math.abs(page.w - 216) < 0.5 && Math.abs(page.h - 279) < 0.5, page.w + ' x ' + page.h);
    } else {
      variant = 'container drawing PLACEHOLDER'; label = 'no approved drawing';
      const why = 'No approved container drawing in the library for "' + (kind || '?') + '" ' + (vol ? vol + ' ml' : '(volume unknown)') + ' (have: ' + Object.keys(LIB).join(', ') + ') - supplier CAD drawing required';
      warns.push(why);
      shapes.push({ kind: 'rect', x: 40, y: 80, w: page.w - 80, h: 120, fill: 'none', stroke: '#ea0629', sw: 0.3528, dash: '3 2', id: 'placeholder', face: 'PLACEHOLDER - container drawing missing' });
      const T0 = (y, pt, s, b) => texts.push({ x: 40, y, w: page.w - 80, h: r2(pt * 0.3528 * 1.2), pt, align: 'center', lines: [[{ t: s, b: !!b }]], color: '#ea0629' });
      T0(125, 14, 'CONTAINER DRAWING MISSING', true);
      T0(135, 10, (kind || 'container') + (vol ? ' ' + vol + ' ml' : ''));
      T0(143, 8, 'No approved CAD drawing for this container in the library - insert the supplier drawing');
      chk('container drawing from an approved artwork', false, why);
    }
    chk('no header table on the drawing page (as approved)', true, 'header omitted');
    notes.push('Container drawing: ' + (gen ? gen.note : lib ? 'vector copied from the approved artwork ' + lib.source + ' (' + label + ')' : warns[0]) + '; the title is set in Calibri Bold (the approved page uses Times New Roman Bold; Calibri chosen for now) - the dimension numbers are outlined CAD shapes, not text');
    return {
      component: { type: c.type || 'Container Drawing', header_type: 'Container Drawing', L: null, W: null, H: null, style: kind, variant, volume_ml: vol, placeholder: !lib && !gen },
      page, artwork: { x: 0, y: 0, w: page.w, h: page.h },
      header: { x: 0, y: 0, w: 0, h: 0, colW: [], rows: [] },     // zero-size header: nothing drawn (approved page has no header table)
      shapes, texts, logos: [], barcodes: [], dims: [], general_pt: 24, trade_pt: 24, warnings: warns, self_check: checks,
    };
  }
  return buildContainer;
})();
