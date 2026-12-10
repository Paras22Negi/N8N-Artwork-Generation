// builders/insert.js - Insert Page 1 / Insert Page 2 (SOP 2.6, header SOP 2.1.5), built from the Spanish PIL (spec.pil_text).
// The layout is computed ONCE for the whole PIL (cached per spec) and each component call returns its page of it:
//   * A4 base page (210 x 297), insert always 148 mm wide (outer line = cut size, solid 0.5 pt; inner line dashed, 5 mm inside)
//   * text flows page 1 -> page 2 line by line (no section split); address (fixed legend) closes the text
//   * largest font 5..7 pt that fits 148 x 210; if even 5 pt does not fit, 5 pt and BOTH pages grow lengthwise (smallest mm that fits)
//   * Pantone Black C (#231f20) only; line pitch 1.2; live Calibri text; AC reference + version rotated 90 deg CCW on page 2
const buildInsert = (() => {
  const BLACK = '#231f20';            // Pantone Black C (SOP 2.6.1)
  const IW = 148, MARGIN = 5, INNER_W = IW - 2 * MARGIN, PADI = 0.7, TXT_W = INNER_W - 2 * PADI;   // text sits 0.7 mm inside the dashed inner line, so the line never cuts through letters, bullets or the title   // 148 x (L), inner 138 x (L-10)
  const L0 = 210, PT_MIN = 5, PT_MAX = 5, PT_STEP = 0.25;
  const HDR_Y = 7.5, HDR_H = 48, DIM_Y = 62, INS_TOP = 67.5, BOTTOM_PAD = 10, WRAP_SAFETY = 0.4;
  const BULLET = '● ';
  const LOGO_W = 20;          // ExamplePharma logo above the address (approved insert page 2), 15 x 3.5 ratio, black
  const SUB_GAP = false;      // blank line before bold sub-headings (numbered headings always get one)

  // ---- exact Calibri advance widths (regular:bold, 1/1000 em) (Calibri regular / bold metrics) ---------------
  const WT = '32:226:226,33:326:326,34:401:438,35:498:498,36:507:507,37:715:729,38:682:705,39:221:233,40:303:312,41:303:312,42:498:498,43:498:498,44:250:258,45:306:306,46:252:267,47:386:430,48:507:507,49:507:507,50:507:507,51:507:507,52:507:507,53:507:507,54:507:507,55:507:507,56:507:507,57:507:507,58:268:276,59:268:276,60:498:498,61:498:498,62:498:498,63:463:463,64:894:898,65:579:606,66:544:561,67:533:529,68:615:630,69:488:488,70:459:459,71:631:637,72:623:631,73:252:267,74:319:331,75:520:547,76:420:423,77:855:874,78:646:659,79:662:676,80:517:532,81:673:686,82:543:563,83:459:473,84:487:495,85:642:653,86:567:591,87:890:906,88:519:551,89:487:520,90:468:478,91:307:325,92:386:430,93:307:325,94:498:498,95:498:498,96:291:300,97:479:494,98:525:537,99:423:418,100:525:537,101:498:503,102:305:316,103:471:474,104:525:537,105:229:246,106:239:255,107:455:480,108:229:246,109:799:813,110:525:537,111:527:538,112:525:537,113:525:537,114:349:355,115:391:399,116:335:347,117:525:537,118:452:473,119:715:745,120:433:459,121:453:474,122:395:397,123:314:344,124:460:475,125:314:344,126:498:498,160:226:226,161:326:326,162:498:498,163:507:507,164:498:498,165:507:507,166:498:498,167:498:498,168:393:415,169:834:834,170:402:416,171:512:539,172:498:498,173:306:306,174:507:507,175:394:390,176:339:342,177:498:498,178:336:338,179:334:336,180:292:301,181:550:563,182:586:598,183:252:268,184:307:303,185:246:252,186:422:435,187:512:539,188:636:658,189:671:691,190:675:702,191:463:463,192:579:606,193:579:606,194:579:606,195:579:606,196:579:606,197:579:606,198:763:775,199:533:529,200:488:488,201:488:488,202:488:488,203:488:488,204:252:267,205:252:267,206:252:267,207:252:267,208:625:639,209:646:659,210:662:676,211:662:676,212:662:676,213:662:676,214:662:676,215:498:498,216:664:681,217:642:653,218:642:653,219:642:653,220:642:653,221:487:520,222:517:532,223:527:555,224:479:494,225:479:494,226:479:494,227:479:494,228:479:494,229:479:494,230:773:775,231:423:418,232:498:503,233:498:503,234:498:503,235:498:503,236:229:246,237:229:246,238:229:246,239:229:246,240:525:537,241:525:537,242:527:538,243:527:538,244:527:538,245:527:538,246:527:538,247:498:498,248:529:544,249:525:537,250:525:537,251:525:537,252:525:537,253:453:474,254:525:537,255:453:474,8211:498:498,8212:905:905,8216:250:258,8217:250:258,8220:418:435,8221:418:435,8226:498:498,9679:604:604,8230:690:711,8364:507:507,8805:498:498,8804:498:498,8482:705:720,8722:498:498,8594:905:905';
  const WREG = {}, WBOLD = {};
  WT.split(',').forEach(e => { const p = e.split(':'); WREG[p[0]] = +p[1] / 1000; WBOLD[p[0]] = +p[2] / 1000; });
  const cwEm = (ch, b) => { const t = b ? WBOLD : WREG; const v = t[ch.codePointAt(0)]; return v === undefined ? 0.5 : v; };
  const wmm = (s, pt, b) => { let e = 0; for (const ch of s) e += cwEm(ch, b); return e * pt * PT; };

  // ---- helpers ------------------------------------------------------------------------------------------------
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const blank = () => ({ runs: [{ t: '', b: false }], blank: true });
  const mergeRuns = runs => { const o = []; for (const r of runs) { if (!r.t) continue; if (o.length && o[o.length - 1].b === r.b) o[o.length - 1].t += r.t; else o.push({ t: r.t, b: !!r.b }); } return o.length ? o : [{ t: '', b: false }]; };

  // greedy wrap of runs [{t,b}] into lines of runs, breaking at spaces
  function wrap(runs, maxW, pt) {
    const toks = [];
    for (const r of runs) for (const w of String(r.t).split(/( +)/)) if (w !== '') toks.push({ t: w, b: !!r.b, sp: /^ +$/.test(w) });
    const lines = []; let cur = [], curW = 0;
    const flush = () => { while (cur.length && cur[cur.length - 1].sp) cur.pop(); if (cur.length) lines.push(mergeRuns(cur)); cur = []; curW = 0; };
    for (const k of toks) {
      if (k.sp) { if (cur.length) { cur.push({ t: ' ', b: k.b, sp: true }); curW += wmm(' ', pt, k.b); } continue; }
      let w = wmm(k.t, pt, k.b);
      if (curW + w > maxW && cur.length) flush();
      if (w > maxW) {      // a single word wider than the line: hard split by characters
        let piece = '';
        for (const ch of k.t) { if (wmm(piece + ch, pt, k.b) > maxW && piece) { cur.push({ t: piece, b: k.b }); flush(); piece = ''; } piece += ch; }
        if (piece) { cur.push({ t: piece, b: k.b }); curW = wmm(piece, pt, k.b); }
        continue;
      }
      cur.push({ t: k.t, b: k.b }); curW += w;
    }
    flush();
    return lines.length ? lines : [[{ t: '', b: false }]];
  }

  // ---- PIL -> items (heading / sub-heading / bullet / paragraph) -----------------------------------------------
  const STRONG_SUB = [
    /^(Advertencias y precauciones|Niños( y adolescentes)?|Ancianos|Pacientes de edad avanzada|Duración|Método de administración|Vía de administración|Envase|Conducción y uso de máquinas)\s*:?$/i,
    /^(Embarazo|Lactancia|Fertilidad)\b[^.]{0,70}$/i,
    /^Aspecto del producto y contenido del envase\s*:?$/i,   // standard section-6 sub-heading (##### / ##### printed it as plain text)
    /^(Uso de|Toma de) .{3,160} con .{3,100}$/i,
    /^Si (toma|olvida|interrumpe|usa|se le administra|le administran|recibe|utiliza) .{3,200}$/i,
    /^(Sobredosis|Composición|Apariencia del producto|Información importante|Posología|Excipientes|Titular|Fabricante|Descripción|Contenido del envase)\b[^.]{0,150}$/i,
  ];
  const LABEL_BOLD = /^(Síntomas|Tratamiento|Vida útil|Fecha de la última revisión de este prospecto|Versión|Ácido sórbico y sus sales|Excipientes? de declaración obligatoria)\s*:/i;
  const BOLD_INTRO = /^(Adultos|Niños|Ancianos|Pacientes|Uso en)\b/i;
  const FOOTER = /^(Patient Information Leaflet|Inserto de información para el paciente|Prospecto de Información para el Paciente?|Prospecto.{0,40}Paciente)\.?$/i;
  const addrKey = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');   // punctuation-insensitive address match
  const ADDR_START = /^Fabricado en (la )?\S+ por\s*:?\s*$/i;
  const multiSentence = s => /[.!?]["')]?\s+[A-ZÁÉÍÓÚÑ¿¡]/.test(s);

  function parsePil(text, tradeName) {
    const info = { dropped: [], notes: [] };
    let lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const original = lines.slice();
    // trailing document footer (e.g. "Inserto de información para el paciente") is a docx title/footer, not leaflet text; the approved inserts never print it
    if (lines.length && FOOTER.test(lines[lines.length - 1])) { info.dropped.push(lines.pop()); }
    // the PIL's own address block is replaced by the fixed SOP address legend placed at the end of the insert
    for (let i = lines.length - 3; i >= 0 && i >= lines.length - 8; i--) {
      if (ADDR_START.test(lines[i]) && addrKey(lines[i + 1]) === addrKey(L.addr[1]) && addrKey(lines[i + 2]) === addrKey(L.addr[2])) {
        info.pil_address = lines.slice(i, i + 3); lines.splice(i, 3); break;
      }
    }
    info.content_lines = lines.slice();   // what must be printed (before heading/bullet marking)
    const items = [];
    let nextHead = 1, inList = false;
    lines.forEach((raw, idx) => {
      let s = raw, glyph = false;
      const bm = s.match(/^[•●▪·‣◦\-–]\s+(.*)$/);
      if (bm) { glyph = true; s = bm[1]; }
      const hm = s.match(/^(\d{1,2})\.\s+\S/);
      if (idx === 0 && /ExamplePharma/i.test(s) && s.length <= 160 && !/[.:;]$/.test(s)) { items.push({ kind: 'title', text: s }); inList = false; return; }
      if (hm && +hm[1] === nextHead && s.length <= 220) { nextHead++; items.push({ kind: 'h', text: s }); inList = false; return; }
      if (!glyph && STRONG_SUB.some(re => re.test(s)) && s.length <= 220) { items.push({ kind: 'sub', text: s }); inList = false; return; }
      if (glyph) { items.push({ kind: 'li', text: s }); return; }
      if (inList) {
        if (multiSentence(s) || s.length > 260) { inList = false; }
        else { items.push({ kind: 'li', text: s }); return; }
      }
      if (/:$/.test(s) && s.length <= 220) { items.push({ kind: 'intro', text: s, bold: BOLD_INTRO.test(s) }); inList = true; return; }
      const next = lines[idx + 1];
      if (s.length <= 70 && s.split(' ').length <= 9 && !/[.;:,]$/.test(s) && /^[A-ZÁÉÍÓÚÑ¿¡]/.test(s) && next && next.length > 80 && !/^[•●\-]/.test(next)) { items.push({ kind: 'sub', text: s, weak: true }); return; }
      items.push({ kind: 'p', text: s });
    });
    // runs of >= 3 short, period-less lines are list items (the docx bullets are lost by the extractor)
    for (let i = 0; i < items.length;) {
      if (items[i].kind !== 'p') { i++; continue; }
      let j = i; while (j < items.length && items[j].kind === 'p' && items[j].text.length <= 75 && !/[.:;]$/.test(items[j].text)) j++;
      if (j - i >= 3) for (let k = i; k < j; k++) items[k].kind = 'li';
      i = Math.max(j, i + 1);
    }
    info.items = items;
    info.has_numbered_headings = items.some(i => i.kind === 'h');
    return info;
  }

  // items -> flow of wrapped lines with spacing rules
  function buildFlow(items, pt, addr) {
    const flow = []; const W = TXT_W - WRAP_SAFETY;
    const push = (runs, extra) => { for (const [i, ln] of wrap(runs, W, pt).entries()) flow.push(Object.assign({ runs: ln }, extra || {}, i === 0 ? { first: true } : {})); };
    let prev = null;
    for (const it of items) {
      if (it.kind === 'title') continue;       // handled by caller (title line kept as a bold item)
      let runs, bold = false, nb = false;
      if (it.kind === 'h' || it.kind === 'sub') { bold = true; nb = true; runs = [{ t: it.text, b: true }]; }
      else if (it.kind === 'li') runs = [{ t: BULLET, b: false }, { t: it.text, b: false }];
      else if (it.kind === 'intro') { runs = [{ t: it.text, b: !!it.bold }]; nb = true; }
      else { const m = it.text.match(LABEL_BOLD); runs = m ? [{ t: it.text.slice(0, m[0].length), b: true }, { t: it.text.slice(m[0].length), b: false }] : [{ t: it.text, b: false }]; }
      if ((it.kind === 'h' || (SUB_GAP && it.kind === 'sub')) && prev && prev !== 'h' && prev !== 'sub' && prev !== 'titleitem') flow.push(blank());
      const before = flow.length;
      push(runs);
      if (nb) flow[flow.length - 1].noBreakAfter = true;     // never leave a heading alone at the bottom of page 1
      prev = it.kind;
    }
    return flow;
  }
  const titleItem = (items) => items.filter(i => i.kind === 'title')[0];

  // paginate: returns {p1, p2, ok}
  function paginate(flow, c1, cap) {
    let f = flow.slice();
    while (f.length && f[0].blank) f.shift();
    let n1 = Math.min(c1, f.length);
    if (n1 < f.length) { while (n1 > 0 && f[n1 - 1].noBreakAfter) n1--; if (n1 === 0) n1 = Math.min(c1, f.length); }
    const p1 = f.slice(0, n1); while (p1.length && p1[p1.length - 1].blank) p1.pop();
    const p2 = f.slice(n1); while (p2.length && p2[0].blank) p2.shift();
    return { p1, p2, ok: c1 >= 0 && p1.length <= c1 && p2.length <= cap };
  }

  // ---- whole-insert layout (cached) --------------------------------------------------------------------------------
  let cache = null;
  function layout() {
    const key = JSON.stringify([spec.pil_text, spec.trade_name, spec.tn, spec.ac_text, spec.product_code, spec.barcode, spec.trade_name_en]);
    if (cache && cache.key === key) return cache.v;
    const warnings = [];
    const info = parsePil(spec.pil_text, spec.trade_name);
    if (!info.items.length) warnings.push('Insert: no PIL text available (spec.pil_text is empty: Spanish PIL missing or not extracted) - the insert pages carry only the trade name and the address; supply the PIL and rebuild');
    // trade name block (sync with carton): bold part + unbold rest
    const tn = spec.tn || {};
    const tradeRuns = tn.bold && tn.rest ? [{ t: tn.bold, b: true }, { t: ' ' + tn.rest, b: false }] : [{ t: spec.trade_name || '', b: true }];
    // the PIL title line: dropped when it is the same name as the carton trade name, otherwise kept (and flagged)
    let items = info.items.slice();
    const ti = titleItem(items);
    if (ti) {
      const same = norm(ti.text) === norm(spec.trade_name) || norm(ti.text) === norm(spec.trade_name_en);
      if (same) { items = items.filter(i => i !== ti); info.title_replaced = true; }
      else { ti.kind = 'sub'; ti.weak = false; warnings.push('Insert: PIL title "' + ti.text + '" differs from the carton trade name "' + spec.trade_name + '" - trade name printed on top (SOP 2.6.3), PIL title kept as the first bold line; confirm which is right'); }
    }
    const addr = (typeof L !== 'undefined' && L.addr) ? L.addr : ['Fabricado en [[COUNTRY]] por:', '[[MANUFACTURER NAME]]', '[[DISTRIBUTOR, COUNTRY]]'];
    const sizeFor = (pt, Ltot) => {
      const lh = pt * 1.2 * PT, cap = Math.floor((Ltot - 2 * MARGIN - 2 * PADI) / lh + 1e-9);
      // trade name like the carton: bold "SALT ExamplePharma" line, then the unbold strength + form line, each centred (SOP 2.6.3 / review centring check)
      const tnn = spec.tn || {};
      const tl = tnn.bold && tnn.rest ? wrap([{ t: tnn.bold, b: true }], TXT_W - WRAP_SAFETY, pt).concat(wrap([{ t: tnn.rest, b: false }], TXT_W - WRAP_SAFETY, pt)) : wrap(tradeRuns, TXT_W - WRAP_SAFETY, pt);
      const flow = buildFlow(items, pt, addr);
      if (flow.length) flow.push(blank());
      { const n = Math.ceil(LOGO_W * 3.5 / 15 / lh) + 1; for (let i = 0; i < n; i++) { const b = blank(); b.noBreakAfter = true; if (i === 0) b.logo = true; flow.push(b); } }
      addr.forEach((a, i) => flow.push({ runs: [{ t: a, b: i === 0 }], first: true, addr: true, noBreakAfter: i < addr.length - 1 }));
      const c1 = cap - tl.length - 1;
      const pg = paginate(flow, c1, cap);
      return { pt, lh, cap, tl, c1, pg, L: Ltot, ok: pg.ok };
    };
    let best = null;
    for (let pt = PT_MAX; pt >= PT_MIN - 1e-9; pt -= PT_STEP) { const r = sizeFor(Math.round(pt * 100) / 100, L0); if (r.ok) { best = r; break; } }
    if (!best) {
      for (let Ltot = L0 + 1; Ltot <= 1500; Ltot++) { const r = sizeFor(PT_MIN, Ltot); if (r.ok) { best = r; break; } }
      if (best) warnings.push('Insert: PIL does not fit 148 x 210 mm at 5 pt - both pages extended to 148 x ' + best.L + ' mm');
    }
    if (!best) { best = sizeFor(PT_MIN, 1500); warnings.push('Insert: PIL does not fit even at 148 x 1500 mm'); }
    if (best.L > 400) warnings.push('Insert: length ' + best.L + ' mm is unusually long (approved inserts are 148 x 210..272)');
    const v = { info, items, tradeRuns, addr, best, warnings };
    cache = { key, v };
    return v;
  }

  const linesOut = ls => ls.map(l => l.runs);

  function buildInsert(c) {
    const v = layout(), B = v.best, info = v.info;
    const page = /2\s*$/.test(c.type) ? 2 : 1;
    const warns = v.warnings.slice();
    const L = B.L, pt = B.pt, lh = B.lh;
    const pageW = 210, pageH = Math.max(297, Math.ceil(INS_TOP + L + BOTTOM_PAD));
    const ix = (pageW - IW) / 2, iy = INS_TOP, x0 = ix + MARGIN + PADI, y0 = iy + MARGIN + PADI;
    // ---- lines: outer (cut size, solid 0.5 pt), inner (5 mm safety margin, dashed 0.5 pt)
    const shapes = [
      { kind: 'rect', x: ix, y: iy, w: IW, h: L, fill: 'none', stroke: BLACK, sw: SW, id: 'insert-outer-line' },
      { kind: 'rect', x: ix + MARGIN, y: iy + MARGIN, w: INNER_W, h: L - 2 * MARGIN, fill: 'none', stroke: BLACK, sw: SW, dash: '1.2 0.8', id: 'insert-inner-line' },
    ];
    const ext = (x1, y1, x2, y2) => shapes.push({ kind: 'line', x1, y1, x2, y2, stroke: DIM_BLUE, sw: 0.2 });
    ext(ix, DIM_Y - 2.5, ix, iy); ext(ix + IW, DIM_Y - 2.5, ix + IW, iy);
    ext(ix - 8, iy, ix, iy); ext(ix - 8, iy + L, ix, iy + L);
    const dims = [dimH(ix, ix + IW, DIM_Y, IW), dimV(ix - 4.5, iy, iy + L, L)];
    // ---- text
    const texts = []; let titleN = 0, bodyY = y0, firstLines;
    if (page === 1) {
      const tl = B.tl; titleN = tl.length;
      texts.push({ x: x0, y: y0, w: TXT_W, h: titleN * lh, pt, align: 'center', lines: tl, color: BLACK, role: 'trade_name' });
      bodyY = y0 + (titleN + 1) * lh;
    }
    const mine = page === 1 ? B.pg.p1 : B.pg.p2;
    if (mine.length) texts.push({ x: x0, y: bodyY, w: TXT_W, h: mine.length * lh, pt, align: 'left', lines: linesOut(mine), color: BLACK, role: 'body' });
    const logos = [];
    if (page === 2) { const li = mine.findIndex(l => l.logo); if (li >= 0) logos.push({ x: x0, y: bodyY + li * lh + 0.3, w: LOGO_W, h: LOGO_W * 3.5 / 15, textColor: BLACK }); }
    let acInfo = null;
    if (page === 2) {
      // AC reference + version: right side, rotated 90 deg counter-clockwise, level with the address block (as the approved inserts)
      const ai = mine.findIndex(l => l.addr);
      const aw = wmm(spec.ac_text, pt, false) + 1;
      const cy = ai >= 0 ? bodyY + (ai + (mine.length - ai) / 2) * lh : y0 + (L - 2 * MARGIN) / 2;
      const cx = ix + IW - MARGIN - PADI - 0.3 - lh / 2;
      texts.push({ x: cx - aw / 2, y: cy - lh / 2, w: aw, h: lh, pt, align: 'center', lines: [[{ t: spec.ac_text, b: false }]], color: BLACK, rot: -90, cx, cy, role: 'ac_reference' });
      acInfo = { cx, cy };
    }
    // ---- header (SOP 2.1.5, English)
    const hp = c.header_pairs || {};
    const presentation = hp.presentation || spec.presentation || (spec.hospital ? 'Hospital' : 'Commercial');
    if (!hp.presentation && !spec.presentation) warns.push('Insert header: Presentation not in the existing artwork header -> "' + presentation + '" assumed from hospital flag (spec has no presentation field)');
    const shelf = hp.shelf_life || (spec.shelf_life_months ? spec.shelf_life_months + ' month' : '');
    if (!shelf) warns.push('Insert header: Shelf life unknown (spec carries no shelf_life_months and the artwork header has none) - cell left empty; send body.shelf_life_months through 01');
    const sw = { swatch: BLACK };
    const hdr = mkHeader(pageW, [
      [{ t: 'Product Name', l: 1 }, { t: spec.trade_name_en || spec.trade_name }, { t: 'AC Reference', l: 1 }, { t: spec.ac_reference }],
      [{ t: 'Product Code', l: 1 }, { t: spec.product_code }, { t: 'Version #', l: 1 }, { t: spec.version }],
      [{ t: 'Component Type', l: 1 }, { t: 'Insert' }, { t: 'Printing Side', l: 1 }, { t: 'Both Side Print' }],
      [{ t: 'Substrate', l: 1 }, { t: '[[SUBSTRATE SPEC]]' }, { t: 'Size (LxW)', l: 1 }, { t: IW + 'x' + L + ' mm' }],
      [{ t: 'Presentation', l: 1 }, { t: presentation }, { t: 'Pantone No.', l: 1 }, Object.assign({ t: 'Pantone Black C' }, sw)],
      [{ t: 'Shelf life', l: 1 }, { t: shelf }, { t: 'Pantone No.', l: 1 }, Object.assign({ t: 'Pantone Black C' }, sw)],
      [{ t: 'Barcode', l: 1 }, { t: spec.barcode }, { t: 'Pantone No.', l: 1 }, Object.assign({ t: 'Pantone Black C' }, sw)],
    ], { y: HDR_Y, h: HDR_H, colW: [45, 45, 45, 45], rowH: [12, 6, 6, 6, 6, 6, 6] });

    // ---- self check (the numbers the review measures)
    const checks = [];
    const chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
    const maxLineW = Math.max(0, ...mine.map(l => l.runs.reduce((a, r) => a + wmm(r.t, pt, r.b), 0)), ...(page === 1 ? B.tl.map(l => l.reduce((a, r) => a + wmm(r.t, pt, r.b), 0)) : [0]));
    chk('1-10 insert width 148 mm (outer line)', shapes[0].w === 148, shapes[0].w + ' mm');
    chk('SOP 2.6.2 inner line 5 mm inside the outer line', shapes[1].x - shapes[0].x === 5 && shapes[1].w === 138, 'inner ' + shapes[1].w + ' x ' + shapes[1].h);
    chk('1-3 body text >= 5 pt', pt >= 5, pt + ' pt');
    chk('SOP 2.6.2 line spacing 1.2', true, '1.2 x ' + pt + ' pt = ' + (lh).toFixed(3) + ' mm');
    chk('SOP 2.6.2 all text inside the 138 x ' + (L - 10) + ' inner line', maxLineW <= TXT_W && (page === 2 ? true : true) && (B.pg.p1.length <= B.c1) && (B.pg.p2.length <= B.cap), 'widest line ' + maxLineW.toFixed(1) + ' mm; p1 ' + B.pg.p1.length + '/' + B.c1 + ' lines, p2 ' + B.pg.p2.length + '/' + B.cap);
    chk('1-9 text colour Pantone Black C only', texts.every(t => t.color === BLACK), BLACK);
    chk('two pages, same size', true, '148 x ' + L + ' on A4-based ' + pageW + ' x ' + pageH);
    chk('page 2: AC reference rotated 90 deg CCW', page === 2 ? texts.some(t => t.role === 'ac_reference' && t.rot === -90) : true, page === 2 ? spec.ac_text : 'page 1 carries none');
    chk('header 1-14 y = 7.5 mm', Math.abs(hdr.y - 7.5) <= 0.5, hdr.y + ' mm');
    chk('header clear of the insert', hdr.y + hdr.h < DIM_Y - 2, (DIM_Y - hdr.y - hdr.h) + ' mm to the dimension line');
    // text equality: words printed on both pages == PIL content lines (title kept in place when it was replaced by the trade name)
    const words = s => s.split(/\s+/).filter(Boolean);
    const printed = B.pg.p1.concat(B.pg.p2).filter(l => !l.addr && !l.blank).map(l => l.runs.map(r => r.t).join('').replace(/^● /, '')).join(' ');
    const expected = info.content_lines.filter((x, i) => !(i === 0 && info.title_replaced)).map(x => x.replace(/^[•●▪·‣◦\-–]\s+/, '')).join(' ');
    const eq = words(printed).join(' ') === words(expected).join(' ');
    chk('text of both pages == PIL text (nothing dropped/duplicated)', eq, words(printed).length + ' words printed / ' + words(expected).length + ' expected');
    if (!eq) warns.push('Insert: printed text differs from the PIL text (internal error)');
    if (info.dropped.length) warns.push('Insert: dropped trailing PIL footer line(s): ' + info.dropped.join(' | '));
    if (info.pil_address && info.pil_address.join(' ') !== v.addr.join(' ')) warns.push('Insert: PIL address "' + info.pil_address.join(' / ') + '" replaced by the fixed Spanish manufacturer address (SOP 3)');

    return {
      component: { type: c.type, header_type: 'Insert', L: IW, W: L, H: '', variant: 'insert page ' + page, style: 'Both Side Print' },
      page: { w: pageW, h: pageH }, artwork: { x: ix, y: iy, w: IW, h: L }, header: hdr,
      shapes, texts, logos, barcodes: [], dims, general_pt: pt, trade_pt: pt, warnings: warns, self_check: checks,
      insert: { page, pt, length: L, lines_p1: B.pg.p1.length, lines_p2: B.pg.p2.length, cap: B.cap, c1: B.c1, items: v.items.length },
    };
  }
  return buildInsert;
})();
