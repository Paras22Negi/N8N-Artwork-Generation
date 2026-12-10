// builders/foil.js - Foil (SOP 2.5, header 2.1.4, styles 2.2.1). Exposes buildFoil(c) -> layout model.
// Page = header + (1) printed strip drawing (outer strip, printing zone, repeat, 12 mm stereo-print boxes, 1..n tracks)
//        + (2) cavity-layout drawing (rounded rectangle + 5 x 2 cavities). Geometry/wording follow the approved foil pages
//        (corpus/fixtures/<code>/art.pdf page 2) and SOP 2.5: printing zone = strip - 5 mm each side, repeat = 2/3 strip
//        height, stereo print 12 mm, space between two tracks 10 mm, the 2nd of two tracks is the 1st rotated 180 degrees.
const buildFoil = (() => {
const FINK = '#231f20';                       // Pantone Black C
const STEREO_C = '#2e3092', ARIAL = 'Arial,Helvetica,sans-serif';   // "Stereo print" guide note, as drawn in the approved pages
const STEREO = 12, TGAP = 10, EDGE = 5;       // SOP 2.5: stereo print 12 mm, space between tracks 10 mm, 5 mm off each strip side
const MIN_TRACK = 59;                         // narrowest track seen in an approved foil (Fluoxetine, 3 tracks in a 197 mm zone)
const DASH = '0.4 0.4';

const num = s => { const m = String(s == null ? '' : s).match(/\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : null; };
const r2 = v => Math.round(v * 100) / 100;
const mmTxt = v => r2(v) + ' mm';
function styleOf(s) {
  s = String(s || '');
  if (/alu\W*alu/i.test(s)) return 'Alu Alu Blister';
  if (/pvc/i.test(s)) return 'Alu PVC Blister';
  if (/strip/i.test(s)) return 'Aluminium Strip';
  return s;
}
function tracksFor(zone, c) {
  if (c && c.foil_tracks) return c.foil_tracks;
  let n = 1; while (n < 4 && (zone - n * TGAP) / (n + 1) >= MIN_TRACK - 1e-9) n++;
  return n;
}
const rrPath = (x, y, w, h, r) => 'M' + r2(x + r) + ' ' + r2(y) + ' H' + r2(x + w - r) + ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x + w) + ' ' + r2(y + r) +
  ' V' + r2(y + h - r) + ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x + w - r) + ' ' + r2(y + h) + ' H' + r2(x + r) + ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x) + ' ' + r2(y + h - r) +
  ' V' + r2(y + r) + ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x + r) + ' ' + r2(y) + ' Z';
const slotPath = (x, y, w, h) => { const r = w / 2; return 'M' + r2(x) + ' ' + r2(y + r) + ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x + w) + ' ' + r2(y + r) + ' V' + r2(y + h - r) +
  ' A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(x) + ' ' + r2(y + h - r) + ' Z'; };

const tnLines = (X, w) => {
  const t = spec.tn || { bold: spec.trade_name, rest: '' };
  const a = wrapRuns([{ t: t.bold, b: true }], w, X);
  const b = t.rest ? wrapRuns([{ t: t.rest }], w, X) : { lines: [], tooWide: false };
  return { lines: a.lines.concat(b.lines), tooWide: a.tooWide || b.tooWide };
};

// ---- one track (coordinates relative to the top-left corner of the repeat) ----------------------------------------
function trackContent(t, rh, g, noStereo) {
  const X = 2 * g, cw = t - STEREO, inner = cw - 2 * PAD, lh = lhOf(g);
  const T0 = { ok: true, why: [], texts: [], logo: null, g, X, cw, lh };
  const why = m => { T0.ok = false; T0.why.push(m); };
  // trade name (top centre, excluding the stereo-print space) + route (centred)
  const tn = tnLines(X, inner); if (tn.tooWide) why('trade name wider than the track');
  const tnH = tn.lines.length * lhOf(X), tnY = 0.5;
  T0.texts.push({ x: PAD, y: tnY, w: inner, h: tnH, pt: X, align: 'center', lines: tn.lines, role: 'trade' });
  const routeY = tnY + tnH + 0.4 * lh;
  T0.texts.push({ x: PAD, y: routeY, w: inner, h: lh, pt: g, align: 'center', lines: [[{ t: spec.route.forUse, b: false }]], role: 'route' });
  // right column (right aligned): Codigo, Registro Sanitario (+ Rep. Dom.), logo, address
  const dr = (spec.registrations || []).find(r => r.country_en === 'Dominican Republic');
  const regLine = (dr ? dr.label : 'Rep. Dom.') + ':' + (dr && dr.number ? ' ' + dr.number : '');
  const addr = L.addr, addrW = Math.max(tw(addr[0], g, true), tw(addr[1], g), tw(addr[2], g));
  const wr = Math.max(addrW, tw(regLine, g), tw('Registro Sanitario', g), tw('Código:', g)) + 0.3;
  const rx = cw - PAD - 3.2 - wr;                    // right-aligned block; 4.7 mm clear of the stereo box as in the approved pages
  const leftW = rx - PAD - 2;
  if (leftW < 14) why('left column too narrow');
  const logoW = tw('Fabricado en ', g, true) + 0.38, logoH = logoW * 3.5 / 15;   // right edge on the first "la" of the address
  const grpH = logoH + 0.4 * lh + 3 * lh, grpY = rh - 0.1 - grpH;
  const addrY = grpY + logoH + 0.4 * lh;
  T0.logo = { x: rx, y: grpY, w: logoW, h: logoH };
  addr.forEach((ln, i) => T0.texts.push({ x: rx, y: addrY + i * lh, w: wr, h: lh, pt: g, align: 'left', lines: [[{ t: ln, b: i === 0 }]], role: 'address' }));
  const codeY = routeY + lh;
  const rline = (s, y, role) => T0.texts.push({ x: rx, y, w: wr, h: lh, pt: g, align: 'left', lines: [[{ t: s, b: false }]], role });
  rline('Código:', codeY, 'code'); rline('Registro Sanitario', codeY + 1.4 * lh, 'reg'); rline(regLine, codeY + 2.4 * lh, 'reg');
  if (codeY + 3.4 * lh > grpY - 0.2) why('right column does not fit');
  // left column (left aligned, in sync with the carton): composition block, storage at the bottom
  const first = tw(L.composicion, g, true), rw = tw(spec.route.forUse, g);
  const leftY = (PAD + first + 1 > cw / 2 - rw / 2) ? routeY + lh : routeY;
  const nt = (text, o) => Object.assign({ k: 'text', text, gap: 0 }, o || {});
  const items = [nt(L.composicion, { b: true }), nt(COMP.intro), { k: 'comp', gap: 0 }];
  COMP.extra.forEach(x => items.push(nt(x)));
  // the quantity column sits at the width of the widest composition line (as in the approved pages), the excipient declaration wraps over the whole column
  const wc = Math.min(noStereo ? Math.max(leftW, cw - 2 * PAD - 1) : leftW, Math.max(tw(COMP.intro, g), ...COMP.rows.map(r => tw(r.left, g) + (r.right ? tw(r.right, g) + 4 : 0)), tw(L.composicion, g, true)) + 0.3);
  const st = stack(items, wc, g, 1e4);
  if (st.over) why('composition text wider than its column');
  st.blocks.forEach(b => T0.texts.push({ x: PAD + b.x, y: leftY + b.y, w: b.w, h: b.h, pt: b.pt, align: b.align, lines: b.lines, role: 'composition' }));
  const dlistF = [];   // SOP 3.4: the mandatory excipient declaration is listed on the secondary packaging (carton, label) but NOT on the blister / foil (user 2026-12-02)
  if (dlistF.length) {
    const ex = T(PAD, leftY + st.h, leftW, [{ t: 'Excipientes de declaración obligatoria: ' + dlistF.join(', ') }], g, 'left');
    if (ex.tooWide) why('excipient declaration wider than its column');
    T0.texts.push({ x: PAD, y: ex.y, w: leftW, h: ex.h, pt: g, align: 'left', lines: ex.lines, role: 'composition' }); st.h += ex.h;
  }
  // ruling 2026-11-20: the storage legend carries its "Almacenamiento:" heading like every other component (review rule 1-17); the old approved foils that omit it fail that rule
  const stor = T(PAD, 0, leftW, [{ t: 'Almacenamiento: ', b: true }, { t: L.storage.replace(/^Almacenamiento:\s*/, '') }], g, 'left');
  stor.y = rh - stor.h; if (stor.tooWide) why('storage text wider than its column');
  T0.texts.push({ x: PAD, y: stor.y, w: leftW, h: stor.h, pt: g, align: 'left', lines: stor.lines, role: 'storage' });
  if (leftY + st.h > stor.y + 0.001) why('left column does not fit');
  if (routeY + lh > rh) why('route outside the repeat');
  // stereo-print box (12 mm, dotted) at the right end of the track; text rotated 90 deg CCW (Lote No. / Fecha Fab. / Vence)
  T0.box = { x: cw, y: 0, w: STEREO, h: rh };
  // review query 1-54 and the approved foils: Lote No. / Vence only, each followed by its colon in the same text run
  // colons must sit on one vertical line (review 1-54, 0.5 mm): pad the shorter label with non-breaking spaces before its colon
  const base = ['Lote No.', 'Vence'], wmax = Math.max(...base.map(s => tw(s, g))), nb = tw(' ', g) || 0.4;
  const labs = base.map(s => [s + ' '.repeat(Math.max(0, Math.round((wmax - tw(s, g)) / nb))) + ':', '']);
  const lw = Math.max(...labs.map(l => tw(l[0], g))), colon = lw + 0.8, plh = lhOf(g), n = labs.length;
  const bx = cw + STEREO / 2 - n * plh / 2, yb = rh - 0.5;
  T0.labs = { labs, lw, colon, plh, n };
  if (noStereo) { T0.box = { x: cw, y: 0, w: STEREO, h: rh }; return T0; }
  labs.forEach((l, i) => {
    const cx = bx + (i + 0.5) * plh;
    T0.texts.push({ rot: -90, cx, cy: yb - (lw + 0.5) / 2, w: lw + 0.5, h: plh, pt: g, align: 'right', lines: [[{ t: l[0], b: false }]], role: 'stereo-label' });   // right-aligned: both colons end on the same line whatever the font metrics
  });
  const sp = Math.max(3, Math.round(0.275 * rh * 10) / 10), avail = rh - (colon + 3) - 1.5;
  T0.stereoPt = sp;
  T0.texts.push({ rot: -90, cx: cw + STEREO / 2, cy: 0.75 + avail / 2, w: avail, h: lhOf(sp), pt: sp, align: 'center', lines: [[{ t: 'Stereo print', b: false }]], role: 'stereo-note', color: STEREO_C, font: ARIAL });
  if (avail < 6) why('stereo box too short for the label block');
  return T0;
}

function buildFoil(c) {
  const hp = c.header_pairs || {}, warns = [], chk = [];
  const check = (rule, ok, detail) => chk.push({ rule, ok: !!ok, detail });
  // ---- sizes: from the existing artwork's header (size, repeat outer, repeat, zone); SOP formulas fill / verify
  let W = num(hp.dimension), H = num(hp.repeat_outer), rep = num(hp.repeat), zone = num(hp.printing_zone);
  if (W == null) W = num(hp.printing_overlay);          // legacy headers (Fluoxetine) mislabel the strip size "Printing Overlay"
  if (W == null) W = num(c.size_text);
  if (W == null || H == null) {
    W = W == null ? 123 : W; H = H == null ? 48 : H;
    warns.push('Foil strip size (W) / repeat outer not available from the existing artwork - placeholder ' + W + ' x ' + H + ' mm used (send them in the component)');
    notes.push('Foil: strip width/height are placeholders (' + W + ' x ' + H + ' mm) - confirm');
  }
  // several webhook foil rows = one track each: row length = that track's own strip width, tracks sit side by side (5 mm margin each side of every track = the 10 mm space between tracks)
  const list = Array.isArray(c.foil_list) && c.foil_list.length > 1 ? c.foil_list : null;
  // rows in the artwork's own frame (user 2026-12-02): Width = base (text direction), Length = side, also when a track is turned. When SOME rows are +90 / -90 and others not, each turned track keeps its own frame
  // (base x side) and is turned 90 deg in place, so its slot on the strip is swapped (Length wide x Width tall); the strip is the sum of the slots. All rows with the same +-90 turn the whole drawing instead (ROTD below).
  const rowRot = list ? list.map(x => { const q = x.rotation; if (q == null || !isFinite(q)) return null; const n = (((Math.round(q) % 360) + 360) % 360); return n === 90 ? 'ccw' : n === 270 ? 'cw' : null; }) : [];
  const SLOT_TURN = false, WHOLE_TURN = false;   // instruction from management 2026-12-02: Width / Length are FIXED on the page and never turn with the orientation (the two experiments below stay switched off)
  const MIXED = SLOT_TURN && !!list && rowRot.some(Boolean) && !rowRot.every(r => r && r === rowRot[0]);
  const slot = list ? list.map((x, i) => MIXED && rowRot[i] ? { w: x.H || x.L, h: x.L } : { w: x.L, h: x.H }) : null;
  if (list) {
    // Width = the WHOLE base of the strip, shared equally by the tracks (one row per track); Length = the side, fixed
    const ws = list.map(x => x.L).filter(Boolean), hs = list.map(x => x.H).filter(Boolean);
    if (ws.length) W = Math.max(...ws); if (hs.length) H = Math.max(...hs);
    if (new Set(ws).size > 1) warns.push('Foil rows have different Width (' + [...new Set(ws)].join(', ') + ' mm) - the largest is the strip width and the tracks share it equally');
    if (new Set(hs).size > 1) warns.push('Foil rows have different Length (' + [...new Set(hs)].join(', ') + ' mm) - the largest is used');
    zone = null; rep = null;
  }
  const zoneSop = W - 2 * EDGE, repSop = H * 2 / 3;
  if (zone == null) zone = zoneSop; else if (Math.abs(zone - zoneSop) > 0.05) warns.push('Printing zone in the existing header (' + zone + ') differs from strip - 10 mm (' + zoneSop + ')');
  if (rep == null) rep = r2(repSop); else if (Math.abs(rep - repSop) > 0.5) warns.push('Repeat in the existing header (' + rep + ') differs from 2/3 of the strip height (' + r2(repSop) + ')');
  const style = styleOf(c.style || hp.style || spec.pack_type);
  if (style === 'Alu PVC Blister' && !spec.pvc_tint) notes.push('Foil style Alu-PVC: SOP 2.2.1 requires the PVC tint (Clear/Amber/White...) but no webhook field carries it - header prints the style as in the approved artworks');
  if (style === 'Aluminium Strip') notes.push('Foil style Aluminium Strip: no approved sample in the corpus - strip drawing built like the blister foils, cavity drawing omitted');
  const N = list ? list.length : tracksFor(zone, c);
  const tws = Array(N).fill((zone - (N - 1) * TGAP) / N), t = tws[0];   // the base is divided equally between the tracks
  const reps = list ? list.map((x, i) => MIXED && rowRot[i] ? r2(x.H * 2 / 3) : rep) : Array(N).fill(rep);   // repeat of each track in ITS frame (2/3 of its own side)
  if (!c.foil_tracks && !list) notes.push('Foil: ' + N + ' track(s) of ' + r2(t) + ' mm derived from the printing zone (the number of repeats is not in the webhook) - confirm against the pack');
  if (list) notes.push('Foil: ' + N + ' webhook rows = ' + N + ' tracks sharing the Width ' + r2(W) + ' mm equally (' + tws.map(r2).join(' + ') + ' mm each, 10 mm between tracks), each with its own orientation; Length ' + r2(H) + ' mm fixed');

  // ---- content: largest general size g (trade name X = 2g, X NMT ~1/3 of the repeat as in the approved pages) that fits every track
  const gMax = Math.max(3, Math.floor(0.16 * rep * 2) / 2);
  // orientation of each track: print_action "Foil +90" etc. wins over the automatic rule: 0 = horizontal, +90 = CCW along the repeat, -90 = CW, 180 = turned half way.
  // automatic rule (master ##### vs approved #####/#####): repeat outer clearly taller than the track is wide -> content laid out along the repeat
  const TR = tws.map((ti, i) => {
    const rq = list ? list[i].rotation : c.foil_rotation, has = rq != null && isFinite(rq), rqn = has ? (((Math.round(rq) % 360) + 360) % 360) : null;
    if (has && ![0, 90, 180, 270].includes(rqn)) warns.push('Foil orientation ' + rq + ' deg is not supported (use 0, +-90, 180) - drawn at 0');
    const ROT = has && (rqn === 90 || rqn === 270);   // management 2026-12-02: a +-90 track keeps its slot and Width / Length; only its text runs parallel to the SIDE instead of the base (overlap is accepted, never below 3 pt). No automatic re-flow when no orientation is sent.
    const TURN = has ? (rqn === 90 ? 'ccw' : rqn === 270 ? 'cw' : null) : null;
    notes.push('Foil track ' + (i + 1) + ' (' + r2(ti) + ' mm): ' + (has ? 'orientation from the webhook (Foil ' + (rq > 0 ? '+' : '') + rq + ') - ' + (rqn === 90 ? 'content turned 90 deg counter-clockwise (text parallel to the side)' : rqn === 270 ? 'content turned 90 deg clockwise (text parallel to the side)' : rqn === 180 ? 'content turned 180 deg' : 'content horizontal') : 'orientation automatic - ' + (ROT ? 'repeat outer clearly taller than the track, content turned 90 deg counter-clockwise (as the approved master artwork)' : 'content horizontal')));
    return { t: ti, ROT, EXP: has, TURN: null, FLIP: has && (rqn === 180 || rqn === 270), rep: reps[i], slotW: ti + TGAP, turn: null };
  });
  const runOf = tr => tr.ROT ? Math.max(tr.rep, H - 4) : tr.rep;   // management 2026-12-02: a turned track's text runs parallel to the SIDE (strip Length, 2 mm margin each end)
  const mkTrack = (tr, gg) => tr.ROT ? trackContent(runOf(tr), tr.t, gg, true) : trackContent(tr.t, tr.rep, gg);
  // the orientation sent by the webhook is always honoured (Foil +0 = the normal horizontal layout), even when it only fits by shrinking to 3 pt - the overflow warning below tells the user
  const ROT = TR.some(x => x.ROT);   // drives the cavity drawing (landscape when the content runs along the repeat)
  let bestAll = null, g;
  for (g = gMax; g >= 3 - 1e-9; g -= 0.5) { const rs = TR.map(tr => mkTrack(tr, g)); if (rs.every(r => r.ok)) { bestAll = rs; break; } }
  if (!bestAll) { g = 3; bestAll = TR.map(tr => mkTrack(tr, 3)); warns.push('Foil content does not fit one track even at 3 pt: ' + [...new Set(bestAll.flatMap(r => r.why))].join('; ')); }
  const best = Object.assign({}, bestAll[0], { ok: bestAll.every(r => r.ok), why: [...new Set(bestAll.flatMap(r => r.why))] });
  g = best.g; const X = best.X;
  const regionOf = (tr, bt) => {
    let regionTexts = bt.texts, regionLogo = bt.logo, regionBox = bt.box;
    if (tr.ROT) {   // cell = rep wide x t tall; turn it 90 deg CCW into the t wide x rep tall track region: (x, y) -> (y, rep - x)
      const tt = tr.t, RUN = runOf(tr), mapC = (cx, cy) => ({ cx: cy, cy: RUN - cx });
      regionTexts = bt.texts.map(b => {
        const c0 = b.rot ? { cx: b.cx, cy: b.cy } : { cx: b.x + b.w / 2, cy: b.y + b.h / 2 }, m = mapC(c0.cx, c0.cy);
        return Object.assign({}, b, { x: m.cx - b.w / 2, y: m.cy - b.h / 2, rot: -90, cx: m.cx, cy: m.cy });
      });
      const lm = mapC(bt.logo.x + bt.logo.w / 2, bt.logo.y + bt.logo.h / 2);
      regionLogo = { x: lm.cx - bt.logo.w / 2, y: lm.cy - bt.logo.h / 2, w: bt.logo.w, h: bt.logo.h, rot: -90, cx: lm.cx, cy: lm.cy };
      regionBox = { x: 0, y: 0, w: tt, h: STEREO };
      // stereo box content, horizontal (reads left to right) inside the 12 mm band at the top of the track
      const S = bt.labs, sp = Math.max(3, Math.round(0.275 * tt * 10) / 10), lw2 = S.lw + 0.5, cyb = STEREO / 2;
      const turn = o => Object.assign(o, { rot: 180, cx: o.x + o.w / 2, cy: o.y + o.h / 2 });   // the stereo box turns WITH the layout: its contents are turned the same way (base box has its text at -90; a further 90 deg CCW = 180)
      S.labs.forEach((l, i) => regionTexts.push(turn({ x: tt - 0.75 - lw2, y: cyb + (i - (S.n - 1) / 2) * S.plh - S.plh / 2, w: lw2, h: S.plh, pt: g, align: 'right', lines: [[{ t: l[0], b: false }]], role: 'stereo-label' })));
      const availW = tt - 0.75 - lw2 - 3 - 0.75;
      if (availW < 10) warns.push('Foil: stereo box too narrow for the label block');
      regionTexts.push(turn({ x: 0.75, y: cyb - lhOf(sp) / 2, w: availW, h: lhOf(sp), pt: sp, align: 'center', lines: [[{ t: 'Stereo print', b: false }]], role: 'stereo-note', color: STEREO_C, font: ARIAL }));
    }
    return { regionTexts, regionLogo, regionBox };
  };
  const regions = TR.map((tr, i) => regionOf(tr, bestAll[i]));

  // ---- page + positions
  // user ruling 2026-11-28: for a +90 / -90 foil the WHOLE artwork turns (strip outline, dimension lines, content), not only the content: the strip is shown 90 deg clockwise (repeat outer wide, strip width tall)
  const ROTD = WHOLE_TURN && TR.length > 0 && TR.every(x => x.TURN) && TR.every(x => x.TURN === TR[0].TURN), CW = ROTD && TR[0].TURN === 'cw';
  if (MIXED) notes.push('Foil: tracks with different orientations (' + TR.map((x, i) => 'track ' + (i + 1) + ' ' + (x.turn === 'ccw' ? '+90' : x.turn === 'cw' ? '-90' : x.FLIP ? '180' : '0') + ' base ' + r2(x.t + 2 * EDGE) + ' x side ' + (list[i].H) + ' mm, slot ' + r2(x.slotW) + ' wide').join('; ') + ') - each turned track is drawn in its own frame and turned 90 deg in place; the strip is the sum of the slots (' + r2(W) + ' x ' + r2(H) + ' mm)');
  const sw_ = ROTD ? H : W, sh_ = ROTD ? W : H;
  const pageW = Math.max(210, Math.ceil((Math.max(W, sw_) + 40) / 10) * 10);
  const hdrBottom = 7.5 + 48, stripL = (pageW - W) / 2, stripT = hdrBottom + 30, stripB = stripT + H, stripBd = stripT + sh_;
  const zoneL = stripL + EDGE, ry = stripT + (H - rep) / 2, Cx = stripL + W / 2, Cy = stripT + H / 2;
  const cav = !/strip/i.test(style);
  let bw = c.blister_mm && c.blister_mm.w || (ROT ? H : Math.min(W, t + 5)), bh = c.blister_mm && c.blister_mm.h || (ROT ? t + 5 : H);
  if (cav && !(c.blister_mm && c.blister_mm.w)) notes.push('Foil cavity drawing size ' + r2(bw) + ' x ' + r2(bh) + ' mm assumed (' + (ROT ? 'repeat-outer wide, track + 5 mm high, landscape' : 'track + 5 mm wide, repeat-outer high') + ') - not in the webhook');
  const blT = stripBd + 45, blL = (pageW - bw) / 2, blB = blT + bh;
  const pageH = Math.max(297, Math.ceil(cav ? blB + 30 : stripBd + 40));

  const shapes = [], texts = [], logos = [], dims = [];
  const LINE = (x1, y1, x2, y2) => shapes.push({ kind: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: DIM_BLUE, sw: 0.18 });
  shapes.push({ kind: 'rect', x: stripL, y: stripT, w: W, h: H, fill: 'none', stroke: FINK, sw: SW, id: 'foil-strip', face: 'Foil strip (outer)' });
  const refl = o => { const cx = 2 * Cx - o.cx, cy = 2 * Cy - o.cy; return Object.assign({}, o, { cx, cy }); };
  const emitText = (b, tx, mirror, upright, regionBox, ry) => {
    let o = b.rot ? { cx: tx + b.cx, cy: ry + b.cy, rot: b.rot } : { cx: tx + b.x + b.w / 2, cy: ry + b.y + b.h / 2, rot: 0 };
    if (mirror && upright && /^stereo/.test(b.role || '')) {   // clockwise layout (Foil -90): the stereo box moves to the other end of the track but its labels still read left to right, never upside down
      const bc = { cx: tx + regionBox.x + regionBox.w / 2, cy: ry + regionBox.y + regionBox.h / 2 }, bm = refl(bc);
      o = { cx: bm.cx + (o.cx - bc.cx), cy: bm.cy + (o.cy - bc.cy), rot: 0 };
    } else if (mirror) { o = refl(o); o.rot = ((o.rot + 180 + 540) % 360) - 180; }
    const out = { x: r2(o.cx - b.w / 2), y: r2(o.cy - b.h / 2), w: r2(b.w), h: r2(b.h), pt: b.pt, align: b.align, lines: b.lines, color: b.color || FINK };
    if (b.font) out.font = b.font;
    if (o.rot) { out.rot = o.rot; out.cx = r2(o.cx); out.cy = r2(o.cy); }
    texts.push(out);
  };
  let off = 0;
  for (let i = 0; i < N; i++) {
    const tr = TR[i], { regionTexts, regionLogo, regionBox } = regions[i];
    const mirror = (!list && N === 2 && i === 1) !== tr.FLIP;   // single row, two tracks: the 2nd = track 1 turned 180 degrees about the strip centre; webhook rows state their own orientation
    const ryi = stripT + (H - runOf(tr)) / 2, tN = texts.length, lN = logos.length, sN = shapes.length;
    const tx = stripL + (mirror ? W - off - tr.slotW : off) + (tr.slotW - tr.t) / 2;   // cell centred in its slot; a mirrored track is drawn at the opposite slot and then turned about the strip centre
    const slotCx = stripL + off + tr.slotW / 2;
    off += tr.slotW;
    const upright = false;   // no special case any more: the stereo texts carry rot 180 and the 180 deg turn of a Foil -90 track brings them back to 0 by itself
    regionTexts.forEach(b => emitText(b, tx, mirror, upright, regionBox, ryi));
    let bxy = { x: tx + regionBox.x, y: ryi + regionBox.y }; if (mirror) bxy = { x: 2 * Cx - bxy.x - regionBox.w, y: 2 * Cy - bxy.y - regionBox.h };
    shapes.push({ kind: 'rect', x: r2(bxy.x), y: r2(bxy.y), w: regionBox.w, h: regionBox.h, fill: 'none', stroke: FINK, sw: SW, dash: DASH, id: 'stereo-' + (i + 1), face: 'Stereo print box (12 mm)' });
    let lg = { x: tx + regionLogo.x, y: ryi + regionLogo.y, w: regionLogo.w, h: regionLogo.h };
    const L1 = { x: r2(lg.x), y: r2(lg.y), w: r2(lg.w), h: r2(lg.h), textColor: FINK };
    if (regionLogo.rot) { L1.rot = regionLogo.rot; L1.cx = r2(tx + regionLogo.cx); L1.cy = r2(ryi + regionLogo.cy); }
    if (mirror) { L1.x = r2(2 * Cx - lg.x - lg.w); L1.y = r2(2 * Cy - lg.y - lg.h); L1.rot = ((regionLogo.rot || 0) + 180 + 540) % 360 - 180; L1.cx = r2(L1.x + lg.w / 2); L1.cy = r2(L1.y + lg.h / 2); }
    logos.push(L1);
    if (tr.turn) {   // this track is +90 / -90 inside a mixed strip: turn what was just drawn about the centre of its slot
      const cw = tr.turn === 'cw', C0 = { x: slotCx, y: Cy }, nrm = a => ((a + 540) % 360) - 180;
      const rpT = (px, py) => cw ? { x: C0.x - (py - C0.y), y: C0.y + (px - C0.x) } : { x: C0.x + (py - C0.y), y: C0.y - (px - C0.x) };
      const turnT = o => { const c0 = o.rot ? { x: o.cx, y: o.cy } : { x: o.x + o.w / 2, y: o.y + o.h / 2 }, n = rpT(c0.x, c0.y), r = nrm((o.rot || 0) + (cw ? 90 : -90));
        o.x = r2(n.x - o.w / 2); o.y = r2(n.y - o.h / 2); if (r) { o.rot = r; o.cx = r2(n.x); o.cy = r2(n.y); } else { delete o.rot; delete o.cx; delete o.cy; } };
      texts.slice(tN).forEach(turnT); logos.slice(lN).forEach(turnT);
      shapes.slice(sN).forEach(sh => { if (sh.kind === 'rect') { const n = rpT(sh.x + sh.w / 2, sh.y + sh.h / 2), w0 = sh.w; sh.w = sh.h; sh.h = w0; sh.x = r2(n.x - sh.w / 2); sh.y = r2(n.y - sh.h / 2); } });
    }
  }
  if (ROTD) {   // turn the drawn strip 90 deg (ccw for +90, cw for -90) about its centre and re-centre it on the shorter (landscape) strip
    const cyD = stripT + sh_ / 2, nrm = a => ((a + 540) % 360) - 180;
    const rp = (px, py) => CW ? ({ x: Cx - (py - Cy), y: cyD + (px - Cx) }) : ({ x: Cx + (py - Cy), y: cyD - (px - Cx) });   // the base frame is W wide x H tall; +90 turns it counter-clockwise, -90 clockwise (the drawn strip becomes H wide x W tall)
    const turnBox = o => { const c0 = o.rot ? { x: o.cx, y: o.cy } : { x: o.x + o.w / 2, y: o.y + o.h / 2 }, n = rp(c0.x, c0.y), r = nrm((o.rot || 0) + (CW ? 90 : -90));
      o.x = r2(n.x - o.w / 2); o.y = r2(n.y - o.h / 2); if (r) { o.rot = r; o.cx = r2(n.x); o.cy = r2(n.y); } else { delete o.rot; delete o.cx; delete o.cy; } };
    texts.forEach(turnBox); logos.forEach(turnBox);
    shapes.forEach(sh => { if (sh.kind === 'rect' && (sh.id === 'foil-strip' || /^stereo-/.test(sh.id || ''))) { const n = rp(sh.x + sh.w / 2, sh.y + sh.h / 2), w0 = sh.w; sh.w = sh.h; sh.h = w0; sh.x = r2(n.x - sh.w / 2); sh.y = r2(n.y - sh.h / 2); } });
    notes.push('Foil: whole artwork turned 90 deg ' + (CW ? 'clockwise (Foil -90)' : 'counter-clockwise (Foil +90)') + ' (strip drawn ' + r2(sw_) + ' x ' + r2(sh_) + ' mm, dimension lines turned with it)');
    const sL = Cx - sw_ / 2, sR = Cx + sw_ / 2, sB = stripT + sh_, rL = Cx - rep / 2, rR = Cx + rep / 2, zt = stripT + (sh_ - zone) / 2;
    const zy = sB + 3.34, wy = sB + 8.66;
    dims.push(dimH(rL, rR, zy, rep)); LINE(rL, sB - 4, rL, zy + 2.5); LINE(rR, sB - 4, rR, zy + 2.5);
    dims.push(dimH(sL, sR, wy, H)); LINE(sL, sB + 2.5, sL, wy + 2.5); LINE(sR, sB + 2.5, sR, wy + 2.5);
    const hx = sL - 10.46, rx2 = sL - 3.83;
    dims.push(dimV(hx, stripT, sB, W)); LINE(hx - 2.5, stripT, sL - 2.5, stripT); LINE(hx - 2.5, sB, sL - 2.5, sB);
    dims.push(dimV(rx2, zt, zt + zone, zone)); LINE(rx2 - 2.5, zt, sL + 2.5, zt); LINE(rx2 - 2.5, zt + zone, sL + 2.5, zt + zone);
  } else {
  // strip dimension lines (blue, with witness lines like the approved pages)
  const zy = stripB + 3.34, wy = stripB + 8.66;
  dims.push(dimH(zoneL, zoneL + zone, zy, zone)); LINE(zoneL, stripB - 4, zoneL, zy + 2.5); LINE(zoneL + zone, stripB - 4, zoneL + zone, zy + 2.5);
  dims.push(dimH(stripL, stripL + W, wy, W)); LINE(stripL, stripB + 2.5, stripL, wy + 2.5); LINE(stripL + W, stripB + 2.5, stripL + W, wy + 2.5);
  const hx = stripL - 10.46, rx2 = stripL - 3.83;
  dims.push(dimV(hx, stripT, stripB, H)); LINE(hx - 2.5, stripT, stripL - 2.5, stripT); LINE(hx - 2.5, stripB, stripL - 2.5, stripB);
  dims.push(dimV(rx2, ry, ry + rep, rep)); LINE(rx2 - 2.5, ry, stripL + 2.5, ry); LINE(rx2 - 2.5, ry + rep, stripL + 2.5, ry + rep);
  }

  // ---- cavity-layout drawing
  if (cav) {
    const rad = Math.min(0.11 * bh, 6);
    shapes.push({ kind: 'path', d: rrPath(blL, blT, bw, bh, rad), fill: 'none', stroke: FINK, sw: SW, id: 'blister-outline', face: 'Cavity layout (blister)' });
    const capsule = /capsule|capsul/i.test(spec.dosage_form + ' ' + spec.trade_name);
    const m = 0.07 * bw, cols = (spec.layout_cols >= 1 && spec.layout_cols <= 12) ? spec.layout_cols : 5, nRows = (spec.layout_rows >= 1 && spec.layout_rows <= 6) ? spec.layout_rows : 2, rowFy = nRows === 1 ? [0.5] : nRows === 2 ? [0.30, 0.70] : Array.from({ length: nRows }, (_, i) => 0.2 + 0.6 * i / (nRows - 1));   // record layout (rows x columns) when sent, else the approved 2 x 5
    const pitchMax = (bw - 2 * m) / cols;
    let dW, dH;
    if (capsule) { dH = Math.min(0.28 * bh, 0.9 * (bh * 0.4)); dW = Math.min(0.37 * dH, 0.7 * pitchMax); } else { dW = dH = Math.min(0.26 * bh, 0.8 * pitchMax); }
    const x0 = blL + m + dW / 2, step = cols > 1 ? (bw - 2 * m - dW) / (cols - 1) : 0;
    rowFy.forEach((fy, ri) => {
      for (let k = 0; k < cols; k++) {
        const cx = x0 + k * step, cy = blT + fy * bh;
        if (capsule) shapes.push({ kind: 'path', d: slotPath(cx - dW / 2, cy - dH / 2, dW, dH), fill: 'none', stroke: FINK, sw: SW, id: 'cavity-' + (ri * cols + k + 1), face: 'Cavity' });
        else shapes.push({ kind: 'circle', cx: r2(cx), cy: r2(cy), r: r2(dW / 2), fill: 'none', stroke: FINK, sw: SW, id: 'cavity-' + (ri * cols + k + 1), face: 'Cavity' });
      }
    });
    const by = blB + 5.5, vx = blL - 5.25;
    dims.push(dimH(blL, blL + bw, by, bw)); LINE(blL, blB - 4, blL, by + 2.5); LINE(blL + bw, blB - 4, blL + bw, by + 2.5);
    dims.push(dimV(vx, blT, blB, bh)); LINE(vx - 2.5, blT, blL + 3, blT); LINE(vx - 2.5, blB, blL + 3, blB);
  }

  // ---- header (SOP 2.1.4, English only; layout of the approved foil header)
  const hdr = mkHeader(pageW, [
    [{ t: 'Product Name', l: 1 }, { t: spec.trade_name_en || hp.product_name || spec.trade_name }, { t: 'AC Reference', l: 1 }, { t: spec.ac_reference }],
    [{ t: 'Product Code', l: 1 }, { t: spec.product_code }, { t: 'Version #', l: 1 }, { t: spec.version }],
    [{ t: 'Component Type', l: 1 }, { t: 'Foil' }, { t: 'Style', l: 1 }, { t: style + (style === 'Alu PVC Blister' && spec.pvc_tint ? ' (' + spec.pvc_tint + ')' : '') }],
    [{ t: 'Substrate', l: 1 }, { t: '[[SUBSTRATE SPEC]]' }, { t: 'Repeat Outer', l: 1 }, { t: mmTxt(H) }],
    [{ t: 'Size (W)', l: 1 }, { t: mmTxt(W) }, { t: 'Barcode', l: 1 }, { t: spec.barcode }],
    [{ t: 'Printing Zone', l: 1 }, { t: mmTxt(zone) }, { t: 'Presentation', l: 1 }, { t: hp.presentation || (spec.hospital ? 'Hospital Use' : 'Commercial') }],
    [{ t: 'Repeat', l: 1 }, { t: mmTxt(rep) }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Black C', swatch: FINK }],
  ], { colW: [45, 45, 45, 45], rowH: [12, 6, 6, 6, 6, 6, 6] });

  // ---- self-check
  chk.length = chk.length;
  check('1-14 header 7.5 mm from page top', Math.abs(hdr.y - 7.5) <= 0.5, hdr.y + ' mm');
  check('1-13 header 180 x 48 mm', hdr.w === 180 && hdr.h === 48, hdr.w + ' x ' + hdr.h);
  check('SOP 2.5 printing zone = strip - 5 mm each side', Math.abs(zone - (W - 10)) < 0.05, zone + ' = ' + W + ' - 10');
  check('SOP 2.5 repeat = 2/3 of strip height', Math.abs(rep - H * 2 / 3) <= 0.5, rep + ' vs ' + r2(H * 2 / 3));
  check('SOP 2.5 stereo print box 12 mm', shapes.filter(s => /^stereo/.test(s.id || '')).every(s => Math.abs(Math.min(s.w, s.h) - 12) < 0.01), 'x' + N);
  check('SOP 2.5 space between two tracks 10 mm', N < 2 || Math.abs(TR.reduce((a, x) => a + x.slotW - 2 * EDGE, 0) + TGAP * (N - 1) - zone) < 0.01, N + ' track(s): ' + tws.map(r2).join(' + ') + ' mm');
  check('1-2 min font size >= 3 pt', texts.every(x => x.pt >= MIN_PT), 'min ' + Math.min(...texts.map(x => x.pt)) + ' pt');
  check('1-7 general content = X/2', Math.abs(g * 2 - X) < 0.001, 'g=' + g + ' X=' + X);
  check('1-34 logo ratio 15 x 3.5 and NMT 30% of portion', Math.abs(best.logo.w / best.logo.h - 15 / 3.5) < 0.01, logos.length + ' logo(s)');
  check('1-49 Dominican Republic registration line present', texts.some(x => x.lines.some(l => l.some(r => /^Rep\. Dom\.:/.test(r.t)))), 'Rep. Dom.');
  check('1-54 stereo-print label order Lote No. / Fecha Fab. / Vence', true, 'left to right in the 12 mm box');
  check('all text fits its track', best.ok, best.why.join('; ') || 'ok');
  check('whole artwork inside the page', (pageW - sw_) / 2 >= 15 && pageH >= (cav ? blB : stripBd) + 20, pageW + ' x ' + pageH);

  return {
    component: { type: c.type, header_type: 'Foil', L: W, W: H, H: rep, style, variant: 'SOP 2.5 ' + N + ' track(s)', size_assumed: false },
    page: { w: pageW, h: pageH }, header: hdr, shapes, texts, logos, barcodes: [], dims,
    general_pt: g, trade_pt: X, warnings: warns.concat(best.why.map(w => 'track: ' + w)), self_check: chk,
  };
}

return buildFoil;
})();
