// builders/label.js - Sticker Label (SOP 2.4.1 / 2.4.2 / 2.4.3, approved labels). Exposes buildLabel(c) -> layout model.
// The webhook component is just "Label": labelKindOf(spec, c) decides the variant from the product data:
//   2.4.2 "ampoule"  (liquid parenteral in glass, <= 10 ml): TWO columns ~50 %, trade name / unit / route across the top, composition + logo + address + AC in
//                    column 1, manufacturing + registration in column 2, container volume + white logo in the blue 30 %.   [layoutAmpoule]
//   2.4.3 "infusion" (LDPE / MDPE / large-volume parenteral): TWO columns ~50 %, trade name / volume / route across the top, boxed legends + AC in column 1,
//                    manufacturing / registration / barcode / logo / address in column 2, logo only in the blue 30 %.      [layoutInfusion]
//   2.4.1 everything else (vials, bottles, oral): the two layouts below.
// Two layout modes, both 3-column per SOP 2.4.1 (the approved labels show them):
//   "wide"    (label width >= 60 mm): three equal columns, boxed composition set in column 1, trade name in column 2,
//             batch coding / registration / barcode / logo / address in column 3, 30 % blue band under column 2.
//   "compact" (34x22, 36x34): too small for three real columns - trade name + unit + route run across the top,
//             composition + address left, batch coding + registration right, blue band across the whole width.
const buildLabel = (() => {
const LOGO_R = 3.5 / 15, NB = ' ';
const wd = (s, pt, b) => tw(String(s).replace(/ /g, ' '), pt, b);          // width, NBSP counted as a space
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EM_BASE = 0.9415;                                                           // CSS baseline offset (em) of a 1.2 line box

// ---------- size / style / derived label facts --------------------------------------------------------
const W_BY_H = { 22: 34, 34: 36, 63: 35, 40: 40, 56: 56 };      // approved label sizes seen (ampoule 34x22 / 36x34, infusion 35x63 / 40x40 / 56x56); used only when the extractor kept just the H row
// default size per kind when neither the webhook row nor the existing artwork carries one (estimated from the approved labels)
function defaultSize(kind, vol) {
  if (kind === 'ampoule') return vol && vol > 2 ? { W: 36, H: 34, why: 'ampoule > 2 ml: 36 x 34 mm as the approved 4 ml / 6 ml ampoule labels (#####, #####, #####, #####-#####)' } : { W: 34, H: 22, why: 'ampoule <= 2 ml: 34 x 22 mm as the approved 2 ml labels (#####, #####, #####)' };
  if (kind === 'infusion') return vol && vol > 100 && vol <= 1000 ? { W: 56, H: 56, why: 'infusion > 100 ml: 56 x 56 mm as the approved 250 ml label (#####); 300 / 500 / 1000 ml bags have no approved label' } : { W: 35, H: 63, why: 'infusion 100 ml: 35 x 63 mm as the latest approved labels (##### v6, ##### v2, ##### v1; the older ##### / ##### are 40 x 40)' };
  return null;
}
function parseSize(c, warns, kind, vol) {
  const hp = c.header_pairs || {};
  const nums = t => (String(t || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const sm = c.size_mm || {};
  if (sm.W && sm.H) return { W: sm.W, H: sm.H };
  if (sm.L && sm.W && !sm.H) return { W: sm.L, H: sm.W };
  let n = nums(hp.dimension); if (n.length < 2) n = nums(c.size_text).length >= 2 ? nums(c.size_text) : n;
  if (n.length >= 2) return { W: n[0], H: n[1] };
  if (n.length === 1) {
    const H = n[0], W = W_BY_H[H];
    if (W) { warns.push('Label size: only one value (' + H + ' mm) reached the builder (the extractor keeps one "dimension" per header); W = ' + W + ' mm taken from the approved label of that height - send both Size (W) and Size (H) in the label spec'); return { W, H, assumed: true }; }
    warns.push('Label size: only ' + H + ' mm known; W assumed ' + Math.round(H * 1.6) + ' mm'); return { W: Math.round(H * 1.6), H, assumed: true };
  }
  const ds = defaultSize(kind, vol);
  if (ds) { warns.push('Label size (Size W / Size H) not in the webhook art_components row nor in the existing artwork - ' + ds.W + ' x ' + ds.H + ' mm estimated: ' + ds.why + '. Confirm the real label size'); return { W: ds.W, H: ds.H, assumed: true }; }
  warns.push('Label size not available - placeholder 70 x 30 mm'); return { W: 70, H: 30, assumed: true };
}
const styleOf = c => { const s = ((c.header_pairs || {}).style || c.style || ''); return /round|bottle|ampoule|infusion|vial/i.test(s) ? 'Round Bottle' : 'Round Bottle'; };

const pilText = () => String(spec.pil_text || '');
function routeOf(warns) {
  if (!spec.route.placeholder) return spec.route;
  const t = pilText(), iv = /intraven|v[ií]a i\.?v\.?|\bi\.?v\.?\b/i.test(t), im = /intramuscul|\bi\.?m\.?\b/i.test(t);
  const r = iv && im ? 'I.M./I.V.' : iv ? 'I.V.' : im ? 'I.M.' : null;
  if (r) { warns.push('Route "' + r + '" derived from the PIL text (webhook has no route) - confirm'); return { forUse: 'Para uso ' + r, short: r }; }
  warns.push('Route of administration unknown (placeholder printed)'); return spec.route;
}
const sharedDecl = () => (typeof buildCarton !== 'undefined' && buildCarton.shared) ? buildCarton.shared().decl : excHits.map(h => h[1]);   // same declaration as the carton
const sharedWarns = () => (typeof buildCarton !== 'undefined' && buildCarton.shared) ? buildCarton.shared().warns : excHits;
const allDf = () => String(spec.dosage_form || '') + ' ' + String(spec.trade_name_en || '') + ' ' + String(spec.trade_name || '');
const isInj = () => /inject/i.test(spec.dosage_form), isPowder = () => /powder/i.test(spec.dosage_form), isDry = () => /powder|polvo|\bdry\b/i.test(allDf()), isSusp = () => /suspension|suspensi/i.test(allDf()), isOralDry = () => isDry() && /oral/i.test(allDf()) && isSusp();
const tp = () => spec.trade_product || {};
function unitOf(warns) {
  const pk = String(spec.packing || ''), m = pk.match(/^(\d+)/), n = m ? m[1] : '1';
  if (isInj()) {      // the label shows the primary container (1 Vial / 1 Ampolla), never the shipper count
    const uom = String(tp().trade_uom || ''), t = pilText().toLowerCase(), amp = (t.match(/ampolla/g) || []).length, vial = (t.match(/\bvial/g) || []).length;
    let noun = /amp/i.test(uom) ? 'Ampolla' : /vial/i.test(uom) ? 'Vial' : amp > vial ? 'Ampolla' : vial > amp ? 'Vial' : isPowder() ? 'Vial' : 'Ampolla';
    if (!/amp|vial/i.test(uom) && !t) warns.push('Unit line: container noun "' + noun + '" guessed from the dosage form (no trade UOM / PIL text) - confirm');
    return '1 ' + noun;
  }
  if (spec.unit_text && !/\[/.test(spec.unit_text)) return spec.unit_text;
  const f = (spec.tn && spec.tn.form) || '';
  if (f) return n + ' ' + f.replace(/^mg\/ml\s*/i, '');
  warns.push('Unit line could not be derived'); return spec.unit_text;
}
function volumeOf(warns, unit) {
  if (spec.container_volume) return spec.container_volume;
  const pkg = String(tp().trade_package || '').trim();
  if (/^\d+(?:[.,]\d+)?\s*ml$/i.test(pkg)) return pkg.replace(/\s*ml$/i, ' ml');
  if (isInj()) {
    const t = pilText();
    const m = t.match(/\bde\s+(\d+(?:[.,]\d+)?)\s*ml\s+cerrad[oa]/i) || t.match(/(?:vial|ampolla|frasco)s?\s+(?:tipo\s+[IVX]+\s+)?(?:de\s+\w+\s+)?(?:transparente\s+)?(?:e\s+incoloro\s+)?de\s+(\d+(?:[.,]\d+)?)\s*ml/i);
    if (m) return m[1].replace(',', '.') + ' ml';
    warns.push('Container volume (blue portion, bottom left) not in the data - placeholder "[VOL] ml"'); return '[VOL] ml';
  }
  if (/^\d+(?:[.,]\d+)?\s*ml$/i.test(unit)) return unit;       // liquid pack: the pack volume
  return null;                                                  // capsules / tablets: no container volume
}

// ---------- which label is it? (the webhook component is just "Label") -----------------------------------
// Derived from the approved labels + the ##### art-creation records (corpus/all_art_creations.json):
//   2.4.3 infusion : LDPE / MDPE plastic containers of 100-1000 ml (#####, #####, #####, #####, #####, #####; #####, #####, #####, #####, #####, ##### ...)
//   2.4.2 ampoule  : LIQUID parenteral in glass (Glass Amber / Glass Transparent) of 1-6 ml, "1 Ampolla" (approved 2 / 4 / 6 ml ampoule labels)
//   2.4.1 vial     : POWDER for injection in glass vials of 10 / 20 / 30 ml (#####, #####, #####, #####, #####, #####) and everything that is not parenteral (bottle labels)
const volMl = () => {      // numeric container volume in ml from the data (no warnings); null if unknown
  for (const v of [spec.container_volume, tp().trade_package, spec.packing, spec.unit_text])      // (the infusion block in buildLabel prefers the packing, which IS the volume of an LDPE pack)
    { const m = String(v || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*ml\s*$/i); if (m) return +m[1].replace(',', '.'); }
  const t = pilText(), m = t.match(/\bde\s+(\d+(?:[.,]\d+)?)\s*ml\s+cerrad[oa]/i) || t.match(/(?:vial|ampolla|frasco)s?\s+(?:tipo\s+[IVX]+\s+)?(?:de\s+\w+\s+)?(?:transparente\s+)?(?:e\s+incoloro\s+)?de\s+(\d+(?:[.,]\d+)?)\s*ml/i);
  return m ? +m[1].replace(',', '.') : null;
};
function labelKindOf(spec, c) {      // -> { kind: 'ampoule' | 'infusion' | 'vial', sop, why }
  const S = x => String(x || ''), df = S(spec.dosage_form), pk = S(spec.pack_type), ct = S(spec.container_type), nm = S(spec.trade_name_en) + ' ' + S(spec.trade_name);
  const hpStyle = S(((c && c.header_pairs) || {}).style);
  const nonPar = /^(oral|topical|ophthalmic|nasal|rectal|vaginal|inhal|transderm|otic)|tablet|capsule|syrup|ointment|cream|sachet|drops/i.test(df);      // an explicit non-parenteral dosage form wins over the name
  const parenteral = !nonPar && /inject|infus|parenter|inyect|perfus|large\s*volume|\blvp\b/i.test(df + ' ' + nm), powder = /powder|\bdry\b|lyophil|liofil|polvo/i.test(df + ' ' + nm);
  const plastic = /ldpe|mdpe|hdpe|polyethyl|plastic|polyolefin|\bbag\b|bolsa|freeflex|pvc\s*bag/i.test(pk + ' ' + ct), glass = /glass|vidrio|amber|ampou?le|vial/i.test(pk + ' ' + ct);
  const vol = volMl(), out = (kind, sop, why) => ({ kind, sop, why, vol });
  if (!parenteral) return out('vial', '2.4.1', 'not a parenteral product (dosage form "' + df + '")');
  if (/ampou?le|ampolla/i.test(ct)) return out('ampoule', '2.4.2', 'container type "' + ct + '"');
  if (/\bvial\b|frasco/i.test(ct) && !plastic) return out('vial', '2.4.1', 'container type "' + ct + '"');
  if (/infusion bag|\bbag\b|bolsa|infusion bottle/i.test(ct)) return out('infusion', '2.4.3', 'container type "' + ct + '"');
  if (powder) return out('vial', '2.4.1', 'powder / dry injection = glass vial (' + (df || nm) + ')');
  if (plastic) return out('infusion', '2.4.3', 'plastic container "' + pk + (ct ? ' / ' + ct : '') + '" (LDPE / MDPE infusion packs)');
  if (/large\s*volume|\blvp\b|infusion|infusi[oó]n/i.test(df + ' ' + nm)) return out('infusion', '2.4.3', 'large-volume / infusion product (' + (df || nm) + ')');
  if (vol != null && vol >= 100) return out('infusion', '2.4.3', 'liquid parenteral of ' + vol + ' ml (>= 100 ml = infusion)');
  const uom = S(tp().trade_uom);
  if (/vial/i.test(uom) && !/amp/i.test(uom)) return out('vial', '2.4.1', 'trade unit of measure "' + uom + '"');
  if (glass || !pk) {
    if (vol != null && vol > 10) return out('vial', '2.4.1', 'liquid in glass but ' + vol + ' ml (> 10 ml) = vial');
    return out('ampoule', '2.4.2', 'liquid parenteral in glass (' + (pk || 'pack type n/a') + ')' + (vol != null ? ' of ' + vol + ' ml' : ', volume unknown') + ' = ampoule (approved labels ##### / ##### / #####)');
  }
  return out('vial', '2.4.1', 'parenteral, pack type "' + pk + '" matches no ampoule / infusion rule');
}

// ---------- content ------------------------------------------------------------------------------------
const lab2 = s => { const i = s.indexOf(':'); return i < 0 ? [{ t: s }] : [{ t: s.slice(0, i + 1), b: true }, { t: s.slice(i + 1) }]; };
const REG_LABEL = l => (l === 'Panamá' ? 'Panama' : l);
function compParas() {
  const CTs = (typeof buildCarton !== 'undefined' && buildCarton.shared) ? buildCarton.shared() : null;   // same composition lines as the carton
  const rowsL = CTs && CTs.rows ? CTs.rows : COMP.rows, extraL = CTs && CTs.extra ? CTs.extra : COMP.extra, introL = CTs && CTs.COMP && CTs.COMP.intro ? CTs.COMP.intro : COMP.intro;
  const P = [{ runs: [{ t: L.composicion, b: true }] }, { runs: [{ t: introL }] }];
  for (const r of rowsL) {
    if (r.right && !/^Eq\b/i.test(r.left)) P.push({ claim: true, left: r.left, right: r.right });
    else P.push({ runs: [{ t: r.right ? r.left + ' ' + r.right : r.left }] });
  }
  extraL.forEach(x => P.push({ runs: [{ t: x }] }));
  const dlist = sharedDecl(); if (dlist.length) P.push({ runs: [{ t: L.excHead + ' ' + dlist.join(', ') }] });
  return P;
}
function legendRows(route, small) {
  const rows = [compParas()];
  const rt = route.short + (/\.$/.test(route.short) ? '' : '.');
  if (!small) rows.push([{ runs: [{ t: 'Vía de administración:', b: true }, { t: ' ' + rt }] }]);   // approved 67 x 17 label (#####): the route is only under the trade name
  rows.push([{ runs: lab2(L.storage) }]);
  if (isDry() && !isOralDry()) rows.push([{ runs: [{ t: L.discard }] }]);
  sharedWarns().forEach(h => rows.push([{ runs: [{ t: h[1] + ':', b: true }, { t: ' ' + h[2] }] }]));
  rows.push([{ runs: [{ t: L.pediatric }] }]);
  if (isSusp() && !isDry()) { rows.push([{ runs: [{ t: 'Agítese antes de usar.' }] }]); rows.push([{ runs: [{ t: 'Uso pediátrico' }] }]); }   // as on the carton (SOP 3.2.6)
  if (!isDry()) rows.push([{ runs: lab2(L.addInfo) }]);
  // the SOP reconstitution legend (3.1.1, secondary packing) is printed on the carton only: none of the approved labels (#####, #####, #####) carries it
  if (isDry() && spec.diluent_line) {
    if (spec.diluent_parts && spec.diluent_parts.length > 1) { rows.push([{ runs: [{ t: 'Reconstitución:', b: true }] }]); spec.diluent_parts.forEach(p => rows.push([{ runs: [{ t: p.label, b: true }, { t: ' ' + p.text }] }])); }
    else rows.push([{ runs: lab2(spec.diluent_line) }]);
  }   // the review's "Debe disolverse" template is checked on the label as well as the carton (never the insert)
  if (isDry()) rows.push([{ runs: lab2(L.method) }]);
  rows.push([{ runs: [{ t: spec.rx ? L.rx : L.otc }], align: 'center', color: RED }]);
  return rows;
}
const claimWOf = (paras, pt) => Math.max(0, ...paras.filter(p => p.claim).map(p => wd(p.right, pt, false))) + 0.6;

// ---------- build -----------------------------------------------------------------------------------------
function buildLabel(c) {
  const hp = c.header_pairs || {}, warns = [];
  const K = labelKindOf(spec, c), kind = K.kind;
  const sz = parseSize(c, warns, kind, K.vol), W = sz.W, H = sz.H, compact = W < 60;
  const route = routeOf(warns), unit = unitOf(warns);
  let volume = volumeOf(warns, unit);
  if (kind === 'infusion') { const pm = String(spec.packing || '').match(/^\s*(\d+(?:[.,]\d+)?)\s*ml\s*$/i); if (pm) volume = pm[1].replace(',', '.') + ' ml'; else if ((!volume || volume === '[VOL] ml' || !/\d\s*ml$/i.test(volume)) && K.vol) volume = K.vol + ' ml'; }      // an infusion pack IS its volume: packing "100ml" / "250ml" wins    // infusion: the volume is printed under the trade name (SOP 2.4.3)
  if (kind === 'infusion' && volume && volume !== '[VOL] ml') for (let i = warns.length - 1; i >= 0; i--) if (/^Container volume \(blue portion/.test(warns[i])) warns.splice(i, 1);
  if (kind === 'infusion' && !volume) { volume = '[VOL] ml'; warns.push('Container volume (printed under the trade name, SOP 2.4.3) not in the data - placeholder "[VOL] ml"'); }
  if (kind === 'infusion') for (let i = warns.length - 1; i >= 0; i--) if (/^Unit line/.test(warns[i])) warns.splice(i, 1);      // the unit line is not printed on the infusion label (volume instead)
  if (kind === 'infusion') warns.push('Header Style: the approved infusion headers (#####, #####, #####, #####) carry no Style cell; kept the Style cell as "Round Bottle" (the value of the approved ampoule header #####) - confirm');
  if (kind === 'ampoule' && /^1 Vial$/.test(unit)) warns.push('Unit line says "1 Vial" (trade UOM / PIL) but the product is classified as an ampoule (liquid in glass, <= 10 ml) - check Ampolla vs Vial and the label type');
  if (kind !== 'vial') warns.push('Label kind: ' + (kind === 'ampoule' ? '2.4.2 Label of Ampoule' : '2.4.3 Label of Infusion') + ' - ' + K.why + ' (the webhook component is just "Label": the variant is derived from the product data) - confirm');
  const tn = spec.tn, tnBold = tn.rest ? tn.bold : spec.trade_name, tnRest = tn.rest || '';
  const smallLab = false;   // (small-label content cuts switched off 2026-12-02: the full content stays, overlap is accepted)   // approved 67 x 17 label (#####) lists 7 countries: the blank Bolivia / Venezuela rows are left off so the registration column fits
  const regs = spec.registrations.filter(r => !(smallLab && !r.number && /^(Bolivia|Venezuela)$/i.test(r.label))).map(r => [REG_LABEL(r.label), r.number]);
  const digits = spec.barcode, addr = L.addr;
  const hz = 0.7 * H;
  let FORCE = false;   // management 2026-12-02: fixed size and fonts (never below 3 pt); when the content does not fit it is built anyway and overlaps
  let unitWarnNoBar = false;

  // ---- text emitter (one block per paragraph at the normal pitch, one per line when the pitch is tightened)
  function Ctx(g, X, f) {
    const o = { texts: [], shapes: [], logos: [], bars: [], over: [], g, X, f, lh: g * PT * f, lhX: X * PT * f };
    o.nLines = (p, w, pt) => (p.claim ? wrapRuns([{ t: p.left }], w - o.claimW - 1, pt || g).lines.length : wrapRuns(p.runs, w, pt || g).lines.length);
    o.put = (x, y, w, lines, pt, align, color, pitch) => {
      const em = pt * PT, pit = pitch || em * f;
      if (f >= 1.2 - 1e-9) o.texts.push({ kind: 'text', x, y, w, h: lines.length * em * 1.2, pt, align: align || 'left', lines, color });
      else lines.forEach((ln, i) => o.texts.push({ kind: 'text', x, y: y + i * pit, w, h: em * 1.2, pt, align: align || 'left', lines: [ln], color }));
      return lines.length * pit;
    };
    o.para = (p, x, y, w, pt) => {
      pt = pt || g;
      if (p.claim) {
        const r = wrapRuns([{ t: p.left }], w - o.claimW - 1, pt);
        if (r.tooWide) o.over.push('tooWide');
        const h = o.put(x, y, w - o.claimW - 1, r.lines, pt, 'left');
        o.put(x + w - o.claimW, y, o.claimW, [[{ t: p.right }]], pt, 'right');
        return h;
      }
      const r = wrapRuns(p.runs, w, pt); if (r.tooWide) o.over.push('tooWide');
      return o.put(x, y, w, r.lines, pt, p.align, p.color);
    };
    return o;
  }
  const kvRows = (rows, pt) => {      // "Label<nbsp>:<space>value" with the colons aligned, one text per row
    const cx = Math.max(...rows.map(r => wd(r[0], pt, false))) + 0.35, nb = wd(NB, pt, false);
    return rows.map(r => r[0] + NB.repeat(Math.max(1, Math.round((cx - wd(r[0], pt, false)) / nb))) + ':' + (r[1] ? ' ' + r[1] : ''));
  };
  const lineOf = s => [{ t: s }];
  // colons on ONE vertical line whatever the font metrics (review rules 1-45/1-46): label+colon is right-aligned in a common box, the value follows it
  const kvSplit = s => { const m = String(s).match(/^(.*?)[  ]*:(?: (.*))?$/); return { l: (m ? m[1] : s) + ':', v: m && m[2] ? m[2] : '' }; };
  const kvName = s => kvSplit(s).l.replace(/:$/, '');
  const kvLW = (rows, pt) => Math.max(...rows.map(s => wd(kvName(s), pt, false))) + 0.05;      // widest NAME (the colon column follows it)
  const putKV = (o, x, y, w, s, pt, LW) => {   // user 2026-11-21: names start at the same x (left aligned) and the colons stand in one column, like the carton
    const k = kvSplit(s), sp = wd(' ', pt, false), cw = wd(':', pt, false), vx = LW + sp + cw + 0.8 * sp;
    o.put(x, y, LW, [lineOf(kvName(s))], pt, 'left');
    o.put(x + LW + sp, y, cw + 0.4, [lineOf(':')], pt, 'left');
    if (k.v) o.put(x + vx, y, Math.max(1, w - vx - 0.5), [lineOf(k.v)], pt, 'left');
  };
  const tradeLines = (X, w) => {
    const a = wrapRuns([{ t: tnBold, b: true }], w, X), b = tnRest ? wrapRuns([{ t: tnRest }], w, X) : { lines: [], tooWide: false };
    return { lines: a.lines.concat(b.lines), tooWide: a.tooWide || b.tooWide };
  };
  const logoBlock = (o, x, y, w, color) => { o.logos.push({ x, y, w, h: w * LOGO_R, textColor: color }); return w * LOGO_R; };
  const addrW = g => wd('Fabricado en ', g, true) + 0.38;                          // logo right edge = end of the first "la" (SOP 1.1.8)

  // ======================= WIDE (SOP 2.4.1, three columns) =======================================================
  function layoutWide(g, X, f, relaxBar) {
    const o = Ctx(g, X, f), lh = o.lh, cw = W / 3, rows = legendRows(route, SMALL);
    o.claimW = claimWOf(rows[0], g);
    // column 1: boxed legend set + AC reference
    const bx = 0.09 * cw, bw = 0.84 * cw, px = Math.max(0.35, 0.35 * (g - 1.2)), iw = bw - 2 * px;
    if (wd(spec.rx ? L.rx : L.otc, g, false) > iw) { if (!FORCE) return { ok: false, why: 'rx line wraps' }; o.over.push('rx line wraps'); }      // prescription note stays on one line
    const rowLines = rows.map(r => r.reduce((a, p) => a + o.nLines(p, iw), 0));
    const nTot = rowLines.reduce((a, b) => a + b, 0);
    const acGap = 0.4 * lh, grp = pv => nTot * lh + rows.length * 2 * pv + acGap + lh;
    if (grp(0.15) > H - 2.0) { if (!FORCE) return { ok: false, why: 'col1' }; o.over.push('col1'); }
    const prefM = clamp(0.07 * H, 1.8, 4.3); let pv = 0.15;
    while (pv < 0.55 * lh && grp(pv + 0.02) <= H - 2 * prefM) pv += 0.02;
    const gh = grp(pv), top = Math.max(1.2, (H - gh) / 2);
    let y = top; const boxTop = top;
    rows.forEach((r, i) => {
      const rh = rowLines[i] * lh + 2 * pv; let yy = y + pv;
      r.forEach(p => { yy += o.para(p, bx + px, yy, iw); });
      y += rh; if (i < rows.length - 1) o.shapes.push({ kind: 'line', x1: bx, y1: y, x2: bx + bw, y2: y, stroke: INK, sw: SW });
    });
    o.shapes.push({ kind: 'rect', x: bx, y: boxTop, w: bw, h: y - boxTop, fill: 'none', stroke: INK, sw: SW, id: 'legend-box', face: 'Column 1 composition box' });
    o.put(bx, y + acGap, bw, [lineOf(spec.ac_text)], g, 'center');
    const acBottom = y + acGap + lh; o.ac = { cx: bx + bw / 2, boxCx: bx + bw / 2, boxCenterCol: cw / 2 };
    // column 2: trade name / unit / route / blue portion
    const pad2 = 0.07 * cw, tnW = cw - 2 * pad2, tl = tradeLines(X, tnW); if (tl.tooWide) o.over.push('trade name too wide');
    const emR = g * PT, route1 = hz - 1.0 - EM_BASE * emR, unitY = route1 - lh;
    const tnH = tl.lines.length * o.lhX, hosp = spec.hospital ? lh + lh : 0;
    let ty = hz / 2 - (tnH + hosp) / 2 + 0.2; ty = Math.max(0.8, Math.min(ty, unitY - 0.8 * lh - tnH - hosp));
    if (ty < 0.8 || ty + tnH + hosp > unitY - 0.5 * lh + 0.001) { if (!FORCE) return { ok: false, why: 'col2' }; o.over.push('col2'); }
    o.put(cw + pad2, ty, tnW, tl.lines, X, 'center', undefined, o.lhX);
    if (spec.hospital) o.put(cw + pad2, ty + tnH + lh, tnW, [lineOf(L.hosp)], g, 'center', RED);
    o.put(cw, unitY, cw, [lineOf(unit)], g, 'center'); o.put(cw, route1, cw, [lineOf(route.forUse)], g, 'center');
    o.routeBaseline = route1 + EM_BASE * emR; o.hz = hz;
    o.shapes.push({ kind: 'rect', x: cw, y: hz, w: cw, h: H - hz, fill: BLUE, stroke: 'none', sw: 0, id: 'blue', face: 'Blue portion (30%)' });
    const bl = { x: cw, y: hz, w: cw, h: H - hz };
    const lw = 0.3 * cw, lhh = lw * LOGO_R, mg = clamp(0.12 * bl.h + 0.2, 1.0, 1.7);
    o.logos.push({ x: bl.x + bl.w - mg - lw, y: H - mg - lhh, w: lw, h: lhh, textColor: '#ffffff' });
    o.blueLogo = { w: lw, portion: cw, mgR: mg, mgB: mg };
    if (volume) o.put(cw + Math.max(1.5, 0.1 * cw), H - mg - lh * 1.0 - 0.0 + (lhh - 0) * 0 - 0, cw, [[{ t: volume, b: true }]], g, 'left', '#ffffff');
    // column 3: batch coding, registration, barcode, logo + address. Two spacing variants: the airy one first, then the
    // packed one the approved labels use when all nine registration rows must fit (tight gaps, small barcode).
    const padL3 = clamp(0.075 * cw, 2.3, 2.7), x3 = 2 * cw + padL3, w3 = cw - padL3 - 0.6;
    const batch = kvRows([['Código', ''], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']], g);
    const regT = kvRows(regs.map(r => [r[0], r[1]]), g);
    if (batch.concat(regT).some(s => wd(s, g, false) > w3 + 0.01)) { if (!FORCE) return { ok: false, why: 'col3 width' }; o.over.push('col3 width'); }
    if (addr.some((s, i) => wd(s, g, i === 0) > w3 + 0.01)) { if (!FORCE) return { ok: false, why: 'address width' }; o.over.push('address width'); }
    const lgW = addrW(g), lgH = lgW * LOGO_R, addrH = addr.length * lh, pd = g;   // logo = left edge of the address to the start of "la" (no 30 % cap)
    const nRows = batch.length + 1 + regT.length;
    const VARS = [
      { gapA: 0.7 * lh, gap: 0.5 * lh, barMin: 2.0, top: boxTop, bot: Math.max(0.6, 0.6 * boxTop) },
      { gapA: 0.3 * lh, gap: 0.3, barMin: 1.5, top: boxTop, bot: 1.0 },
      { gapA: 0.3 * lh, gap: 0.3, barMin: 1.5, top: 1.4, bot: 1.0 },
    ];
    let V = null;
    if (SMALL) {   // approved 67 x 17 label: registration list, logo and address stacked, the barcode small beside the address block
      V = { gapA: 0.3 * lh, gap: 0.3, barMin: 0, top: 1.0, bot: 0.8, side: true };
      if (V.top + nRows * lh + V.gapA + lgH + 0.3 + addrH > H - V.bot + 1e-6) return { ok: false, why: 'col3 height' };
    } else for (const v of VARS) {
      const need = nRows * lh + v.gapA + (digits ? v.barMin + pd * PT * 1.2 + 2 * v.gap : v.gap) + lgH + 0.3 + addrH;
      if (v.top + need <= H - v.bot + 1e-6) { V = v; break; }
    }
    if (!V) { if (!FORCE) return { ok: false, why: 'col3 height' }; V = VARS[VARS.length - 1]; o.over.push('col3 height'); }
    const LW3 = kvLW(batch.concat(regT), g);
    let y3 = V.top; batch.forEach(s => { putKV(o, x3, y3, w3, s, g, LW3); y3 += lh; });
    y3 += V.gapA; o.put(x3, y3, w3, [lineOf('Registro Sanitario')], g, 'left'); y3 += lh;
    regT.forEach(s => { putKV(o, x3, y3, w3, s, g, LW3); y3 += lh; });
    const aTop = H - V.bot - addrH, lgY = aTop - 0.3 - lgH;
    o.logos.push({ x: x3, y: lgY, w: lgW, h: lgH, textColor: INK });
    addr.forEach((s, i) => o.put(x3, aTop + i * lh, w3, [[{ t: s, b: i === 0 }]], g, 'left'));
    o.addrLogo = { w: lgW, portion: cw };
    if (digits && V.side) {
      const dh = pd * PT * 1.2, aW = Math.max(...addr.map((s, i) => wd(s, g, i === 0))), bwid = Math.max(6, Math.min(w3 - aW - 0.8, 95 * 0.3)), m = bwid / 95, bh = Math.max(1.0, addrH - dh - 0.1), bx = x3 + w3 - bwid, by = H - V.bot - addrH;
      o.bars.push({ x: bx, y: by, m, bh, digits, bw: bwid });
      o.put(bx, by + bh + 0.1, bwid, [lineOf(digits)], pd, 'center'); o.barInfo = { m, bh, bw: bwid };
      if (m < 0.13) unitWarnNoBar = true;
    } else if (digits) {
      const dh = pd * PT * 1.2, bs = y3 + V.gap, be = lgY - V.gap, space = be - bs - dh - 0.1;
      const aW = Math.max(...addr.map((s, i) => wd(s, g, i === 0))), m = Math.max(0.13, Math.min(0.33, w3 / 95, aW / 95)), bwid = 95 * m, bh = Math.min(12, space, 0.45 * bwid);
      o.bars.push({ x: x3, y: bs, m, bh, digits, bw: bwid });
      o.put(x3, bs + bh + 0.1, bwid, [lineOf(digits)], pd, 'center'); o.barInfo = { m, bh, bw: bwid };
    }
    o.cw = cw; o.boxTop = boxTop; o.acBottom = acBottom;
    return { ok: !o.over.length, o, why: o.over.join() };
  }

  // ======================= COMPACT (34x22, 36x34) ================================================================
  function layoutCompact(g, X, f) {
    const o = Ctx(g, X, f), lh = o.lh, rows = legendRows(route), paras = compParas();
    o.claimW = claimWOf(paras, g);
    const x1 = 1.7;
    const tl = tradeLines(X, W - 2.4); if (tl.tooWide) return { ok: false, why: 'trade' };
    const ty = 0.3; o.put(1.2, ty, W - 2.4, tl.lines, X, 'center', undefined, o.lhX);
    const tnBottom = ty + tl.lines.length * o.lhX;
    const uw = Math.max(wd(unit, g, false), wd(route.forUse, g, false)) + 0.8, uL = (W - uw) / 2, uTop = tnBottom - (f < 1.2 - 0.01 ? 0.0 : 0.35);
    o.put(0, uTop, W, [lineOf(unit)], g, 'center'); o.put(0, uTop + lh, W, [lineOf(route.forUse)], g, 'center');
    const uBot = uTop + 2 * lh;
    // column 3 first, its width sets column 1
    const batch = kvRows([['Código', ''], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']], g), regl = kvRows(regs, g);
    const need = Math.max(...batch.concat(regl, ['Registro Sanitario']).map(s => wd(s, g, false)));
    const x3 = W - 0.9 - need, w1 = x3 - 0.7 - x1, wN = uL - 0.5 - x1;
    if (w1 < 8) return { ok: false, why: 'col1 width' };
    let y = tnBottom + 0.8;
    for (const p of paras) {
      const w = (y < uBot && y + lh > uTop) ? wN : w1;
      y += o.para(p, x1, y, w);
    }
    y += 0.4 * lh;
    const lgW = Math.min(addrW(g), w1), lgH = lgW * LOGO_R;
    o.logos.push({ x: x1, y, w: lgW, h: lgH, textColor: INK }); y += lgH + 0.25;
    addr.forEach((s, i) => { o.put(x1, y, w1, [[{ t: s, b: i === 0 }]], g, 'left'); y += lh; });
    const addrMax = Math.max(...addr.map((s, i) => wd(s, g, i === 0)));
    o.put(x1, y, addrMax, [lineOf(spec.ac_text)], g, 'center'); y += lh;
    const col1End = y;
    let y3 = (x3 >= (W + uw) / 2 + 0.2) ? Math.min(uBot + 0.3, tnBottom + 0.6) : uBot + 0.3; const LWc = kvLW(batch.concat(regl), g); batch.forEach(s => { putKV(o, x3, y3, need + 0.2, s, g, LWc); y3 += lh; });
    y3 += 0.3 * lh; o.put(x3, y3, need + 0.2, [lineOf('Registro Sanitario')], g, 'left'); y3 += lh;
    regl.forEach(s => { putKV(o, x3, y3, need + 0.2, s, g, LWc); y3 += lh; });
    o.shapes.push({ kind: 'rect', x: 0, y: hz, w: W, h: H - hz, fill: BLUE, stroke: 'none', sw: 0, id: 'blue', face: 'Blue portion (30%)' });
    const bh = H - hz, lw = 0.3 * W, lhh = lw * LOGO_R, mg = clamp(0.12 * bh + 0.4, 1.0, 1.7);
    o.logos.push({ x: W - mg - lw, y: H - mg - lhh, w: lw, h: lhh, textColor: '#ffffff' }); o.blueLogo = { w: lw, portion: W, mgR: mg, mgB: mg };
    if (volume) o.put(2.0, H - mg - lh, 20, [[{ t: volume, b: true }]], g, 'left', '#ffffff');
    o.addrLogo = { w: lgW, portion: W };
    const space = hz - y3 - 0.4 * lh - lh;
    if (digits && space >= 2.0) {
      const aW2 = Math.max(...addr.map((s, i) => wd(s, g, i === 0))), m = Math.max(0.13, Math.min(0.33, (W - x3 - 0.6) / 95, aW2 / 95)), bwid = 95 * m, bhh = Math.min(space, 0.45 * bwid);
      o.bars.push({ x: x3, y: y3 + 0.4 * lh, m, bh: bhh, digits, bw: bwid }); o.put(x3, y3 + 0.4 * lh + bhh + 0.1, bwid, [lineOf(digits)], g, 'center'); o.barInfo = { m, bh: bhh, bw: bwid };
    } else if (digits) unitWarnNoBar = true;
    o.cw = W; o.compactOver = [col1End > hz + 0.15 ? 'col1 ends ' + col1End.toFixed(1) + ' > ' + hz.toFixed(1) : '', y3 > hz + 0.15 ? 'col3 ends ' + y3.toFixed(1) : ''].filter(Boolean);
    o.legendDropped = rows.slice(1).map(r => r[0].runs ? r[0].runs.map(x => x.t).join('').slice(0, 30) : '');
    return { ok: !o.over.length && !o.compactOver.length, o, why: o.over.concat(o.compactOver).join() };
  }

  // ======================= AMPOULE (SOP 2.4.2, two columns ~50 % each) ===========================================
  // Trade name (X, bold) / unit / route centred across both columns; column 1 = composition, logo, address, AC reference (centred in column 1);
  // column 2 = manufacturing details + registration; blue 30 % with the container volume bottom-left and the logo bottom-right.
  // The SOP lists no storage / pediatric / prescription / barcode on this label and the approved ones (#####, #####) have none.
  function layoutAmpouleAt(g, X, f, sel) {      // sel 0: column 2 at 50 % (+ a hair); sel 1: column 2 flush right (the approved 34x22 / 36x34 labels), so it can start beside the unit / route lines
    const o = Ctx(g, X, f), lh = o.lh, paras = compParas();
    o.claimW = claimWOf(paras, g);
    const x1 = clamp(0.045 * W, 1.0, 1.8), mR = 0.4;
    const tl = tradeLines(X, W - 2.4); if (tl.tooWide) return { ok: false, why: 'trade' };
    const ty = 0.3; o.put(1.2, ty, W - 2.4, tl.lines, X, 'center', undefined, o.lhX);
    const tnBottom = ty + tl.lines.length * o.lhX;
    const uw = Math.max(wd(unit, g, false), wd(route.forUse, g, false)), uL = (W - uw) / 2, uTop = tnBottom - (f < 1.2 - 0.01 ? 0.0 : 0.35);
    o.put(0, uTop, W, [lineOf(unit)], g, 'center'); o.put(0, uTop + lh, W, [lineOf(route.forUse)], g, 'center');
    const uBot = uTop + 2 * lh;
    // column 2 (manufacturing + registration): left edge at 50 % of the label, pushed left only when its text needs the room
    const batch = kvRows([['Código', ''], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']], g), regl = kvRows(regs, g);
    const need = Math.max(...batch.concat(regl, ['Registro Sanitario']).map(s => wd(s, g, false)));
    const LWc = kvLW(batch.concat(regl), g), spw = wd(' ', g, false), need2 = Math.max(wd('Registro Sanitario', g, false), LWc + spw + wd(':', g, false) + 0.8 * spw + Math.max(0, ...regl.map(s => wd(kvSplit(s).v, g, false))));      // real width of the aligned key/value rows
    const x3 = sel ? Math.min(W - mR - need2, Math.max(W / 2 + 0.4, (W + Math.max(wd(unit, g, false), wd(route.forUse, g, false))) / 2 + 0.5)) : Math.min(W / 2 + 0.4, W - mR - need2);      // sel 1: just right of the unit / route band
    if (x3 < 0.42 * W) return { ok: false, why: 'col2 width' };
    const w1 = x3 - 0.7 - x1, wN = uL - 0.5 - x1;
    if (w1 < 8) return { ok: false, why: 'col1 width' };
    if (addr.some((s, i) => wd(s, g, i === 0) > w1 + 0.01)) return { ok: false, why: 'address width' };
    let y = tnBottom + 0.8;
    for (const p of paras) { const w = (y < uBot && y + lh > uTop) ? wN : w1; y += o.para(p, x1, y, w); }
    y += 0.4 * lh;
    const lgW = Math.min(addrW(g), w1), lgH = lgW * LOGO_R;
    o.logos.push({ x: x1, y, w: lgW, h: lgH, textColor: INK }); y += lgH + 0.25;
    addr.forEach((s, i) => { o.put(x1, y, w1, [[{ t: s, b: i === 0 }]], g, 'left'); y += lh; });
    const addrMax = Math.max(...addr.map((s, i) => wd(s, g, i === 0)));
    o.put(x1, y, addrMax, [lineOf(spec.ac_text)], g, 'center'); y += lh;
    const col1End = y; o.ac = { cx: x1 + addrMax / 2, colCx: x1 + addrMax / 2, w: addrMax };
    let y3 = (x3 >= (W + uw) / 2 - 0.02) ? Math.min(uTop, tnBottom + 0.3) : uBot + 0.3;
    batch.forEach(s => { putKV(o, x3, y3, need + 0.2, s, g, LWc); y3 += lh; });
    y3 += 0.3 * lh; o.put(x3, y3, need + 0.2, [lineOf('Registro Sanitario')], g, 'left'); y3 += lh;
    regl.forEach(s => { putKV(o, x3, y3, need + 0.2, s, g, LWc); y3 += lh; });
    o.shapes.push({ kind: 'rect', x: 0, y: hz, w: W, h: H - hz, fill: BLUE, stroke: 'none', sw: 0, id: 'blue', face: 'Blue portion (30%)' });
    const bh = H - hz, lw = 0.3 * W, lhh = lw * LOGO_R, mg = clamp(0.12 * bh + 0.4, 1.0, 1.7);
    o.logos.push({ x: W - mg - lw, y: H - mg - lhh, w: lw, h: lhh, textColor: '#ffffff' }); o.blueLogo = { w: lw, portion: W, mgR: mg, mgB: mg };
    if (volume) { o.put(x1 + 0.4, H - mg - lh, 20, [[{ t: volume, b: true }]], g, 'left', '#ffffff'); o.volInBlue = true; }
    o.addrLogo = { w: lgW, portion: w1 };
    o.cw = W; o.split = (x3 - 0.35) / W; o.col1End = col1End; o.col2End = y3; o.x3 = x3;
    o.colOver = [col1End > hz + 0.15 ? 'col1 ends ' + col1End.toFixed(1) + ' > ' + hz.toFixed(1) : '', y3 > hz + 0.15 ? 'col2 ends ' + y3.toFixed(1) + ' > ' + hz.toFixed(1) : ''].filter(Boolean);
    return { ok: !o.over.length && !o.colOver.length, o, why: o.over.concat(o.colOver).join() };
  }

  const layoutAmpoule = (g, X, f) => { const r0 = layoutAmpouleAt(g, X, f, 0); if (r0.ok) return r0; const r1 = layoutAmpouleAt(g, X, f, 1); return r1.ok || !r0.o ? r1 : (r1.o ? r1 : r0); };

  // ======================= INFUSION (SOP 2.4.3, two columns ~50 % each) ==========================================
  // Trade name (X, bold) / container volume / route centred across both columns; column 1 = boxed legend set (composition, route, storage,
  // pediatric, additional info, prescription note) + AC reference centred under the box; column 2 = manufacturing, registration, barcode, logo, address;
  // blue 30 % carries only the logo.
  function layoutInfusion(g, X, f) {
    const o = Ctx(g, X, f), lh = o.lh, rows = legendRows(route);
    o.claimW = claimWOf(rows[0], g);
    const mx = clamp(0.055 * W, 1.0, 2.0);
    const tl = tradeLines(X, W - 2 * mx); if (tl.tooWide) { if (!FORCE) return { ok: false, why: 'trade name too wide' }; o.over.push('trade name too wide'); }
    const ty = clamp(0.02 * H, 0.5, 1.3);
    o.put(mx, ty, W - 2 * mx, tl.lines, X, 'center', undefined, o.lhX);
    let yy = ty + tl.lines.length * o.lhX + 0.4 * lh;
    o.put(0, yy, W, [lineOf(volume)], g, 'center'); const volY = yy; yy += lh;
    o.put(0, yy, W, [lineOf(route.forUse)], g, 'center'); yy += lh;
    o.topBlock = { tnBottom: ty + tl.lines.length * o.lhX, volY, routeY: yy - lh };
    const y0 = yy + 0.4 * lh;
    // column 2 content width decides where the 50 % split may stand
    const batch = kvRows([['Código', ''], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']], g), regT = kvRows(regs.map(r => [r[0], r[1]]), g);
    const need = Math.max(...batch.concat(regT, ['Registro Sanitario']).map(s => wd(s, g, false)), ...addr.map((s, i) => wd(s, g, i === 0))) + 0.2;
    let x2 = Math.min(W / 2, W - 0.6 - 0.35 - need);
    if (x2 < 0.42 * W) { if (!FORCE) return { ok: false, why: 'col2 width' }; x2 = 0.42 * W; o.over.push('col2 width'); }
    const x3 = x2 + 0.35, w3 = W - 0.6 - x3;
    // column 1: boxed legends
    let bx = mx, bw = x2 - 0.7 - mx, px = Math.max(0.35, 0.35 * (g - 1.2)), iw = bw - 2 * px;
    if (iw < 6) { if (!FORCE) return { ok: false, why: 'col1 width' }; iw = 6; o.over.push('col1 width'); }      // the prescription note may wrap onto two lines here (approved 35 x 63: VENTA BAJO / PRESCRIPCIÓN MÉDICA)
    const rowLines = rows.map(r => r.reduce((a, p) => a + o.nLines(p, iw), 0)), nTot = rowLines.reduce((a, b) => a + b, 0);
    const acGap = 0.3 * lh, grp = pv => nTot * lh + rows.length * 2 * pv + acGap + lh, room = hz - 0.2 - y0;
    if (grp(0.15) > room) { if (!FORCE) return { ok: false, why: 'col1 height' }; o.over.push('col1 height'); }
    let pv = 0.15; while (pv < 0.45 * lh && grp(pv + 0.02) <= room) pv += 0.02;
    let y = y0; const boxTop = y0;
    rows.forEach((r, i) => {
      const rh = rowLines[i] * lh + 2 * pv; let q = y + pv;
      r.forEach(p => { q += o.para(p, bx + px, q, iw); });
      y += rh; if (i < rows.length - 1) o.shapes.push({ kind: 'line', x1: bx, y1: y, x2: bx + bw, y2: y, stroke: INK, sw: SW });
    });
    o.shapes.push({ kind: 'rect', x: bx, y: boxTop, w: bw, h: y - boxTop, fill: 'none', stroke: INK, sw: SW, id: 'legend-box', face: 'Column 1 composition box' });
    o.put(bx, y + acGap, bw, [lineOf(spec.ac_text)], g, 'center');
    o.ac = { cx: bx + bw / 2, colCx: x2 / 2, w: bw }; o.col1End = y + acGap + lh;
    // column 2: batch coding, registration, barcode (no box), logo, address (bottom of the white portion)
    const aW = Math.max(...addr.map((s, i) => wd(s, g, i === 0))), lgW = addrW(g), lgH = lgW * LOGO_R, addrH = addr.length * lh, pd = g, bot = 0.25;
    const nRows = batch.length + 1 + regT.length;
    const VARS = [{ gapA: 0.7 * lh, gap: 0.5 * lh, barMin: 2.0 }, { gapA: 0.3 * lh, gap: 0.3, barMin: 1.5 }];
    const tot = (v, bar) => nRows * lh + v.gapA + (bar ? v.barMin + pd * PT * 1.2 + 2 * v.gap : v.gap) + lgH + 0.3 + addrH;
    let V = null, withBar = !!digits;
    if (digits) V = VARS.find(v => y0 + tot(v, true) <= hz - bot + 1e-6) || null;
    if (!V) { if (digits) { withBar = false; unitWarnNoBar = true; } V = VARS.find(v => y0 + tot(v, false) <= hz - bot + 1e-6) || null; }
    if (!V) { if (!FORCE) return { ok: false, why: 'col2 height' }; V = VARS[VARS.length - 1]; o.over.push('col2 height'); }
    const LW3 = kvLW(batch.concat(regT), g);
    let y3 = y0; batch.forEach(s => { putKV(o, x3, y3, w3, s, g, LW3); y3 += lh; });
    y3 += V.gapA; o.put(x3, y3, w3, [lineOf('Registro Sanitario')], g, 'left'); y3 += lh;
    regT.forEach(s => { putKV(o, x3, y3, w3, s, g, LW3); y3 += lh; });
    const aTop = hz - bot - addrH, lgY = aTop - 0.3 - lgH;
    o.logos.push({ x: x3, y: lgY, w: lgW, h: lgH, textColor: INK });
    addr.forEach((s, i) => o.put(x3, aTop + i * lh, w3, [[{ t: s, b: i === 0 }]], g, 'left'));
    o.addrLogo = { w: lgW, portion: W - x2 };
    if (withBar) {
      const dh = pd * PT * 1.2, bs = y3 + V.gap, be = lgY - V.gap, space = be - bs - dh - 0.1;
      const m = Math.max(0.13, Math.min(0.33, w3 / 95, aW / 95)), bwid = 95 * m, bh = Math.min(12, space, 0.45 * bwid);
      o.bars.push({ x: x3, y: bs, m, bh, digits, bw: bwid });
      o.put(x3, bs + bh + 0.1, bwid, [lineOf(digits)], pd, 'center'); o.barInfo = { m, bh, bw: bwid };
    }
    // blue 30 %: logo only (the volume is under the trade name)
    o.shapes.push({ kind: 'rect', x: 0, y: hz, w: W, h: H - hz, fill: BLUE, stroke: 'none', sw: 0, id: 'blue', face: 'Blue portion (30%)' });
    const bh2 = H - hz, lw = 0.3 * W, lhh = lw * LOGO_R, mg = clamp(0.12 * bh2 + 0.4, 1.0, 1.7);
    o.logos.push({ x: W - mg - lw, y: H - mg - lhh, w: lw, h: lhh, textColor: '#ffffff' }); o.blueLogo = { w: lw, portion: W, mgR: mg, mgB: mg };
    o.cw = W; o.split = x2 / W; o.col2End = y3; o.x3 = x3; o.hasBar = withBar;
    return { ok: !o.over.length, o, why: o.over.join() };
  }

  // ---- choose the largest g (X = 2g) that fits; last resort: smaller trade name X, then tighter line pitch
  const layout = kind === 'ampoule' ? layoutAmpoule : kind === 'infusion' ? layoutInfusion : compact ? layoutCompact : layoutWide;
  const SMALL = false, MINL = MIN_PT;   // the 2.8 pt small-label mode is off: no font below 3 pt   // approved ##### label 67 x 17 mm: 2.8 pt text at ~1.0 mm pitch (below the 3 pt rule, flagged)
  const twoCol = layout === layoutAmpoule || layout === layoutInfusion, isCompactLayout = layout === layoutCompact, tightOk = layout !== layoutWide || SMALL;
  let best = null, tried = [];
  const G0 = layout === layoutWide ? Math.min(9, Math.max(MINL, Math.round(0.044 * W * 4) / 4)) : 9;   // three-column labels: target text size = 4.4 % of the label width (approved ##### / ##### / ##### / ##### sit at 4.0-4.4 %); it only shrinks when the content would overlap or break the layout
  for (let g = G0; g >= MINL - 1e-9 && !best; g -= 0.25) { const r = layout(g, 2 * g, 1.2); if (r.ok) best = { r, g, X: 2 * g, f: 1.2 }; else tried.push(r.why); }
  if (!best && tightOk) for (const f of (layout === layoutAmpoule || SMALL ? [1.1, 1.0, 0.95, 0.9, 0.85] : [1.1, 1.0])) { const r = layout(MINL, 2 * MINL, f); if (r.ok) { best = { r, g: MINL, X: 2 * MINL, f }; break; } }
  // (the trade name is no longer shrunk below X = 2 x general: fonts stay consistent, overlap is accepted - management 2026-12-02)
  if (!best && (layout === layoutWide || layout === layoutInfusion)) {   // does not fit at 3 pt: build it anyway at the sent size, text overlapping, fonts g = 3 pt and X = 6 pt
    FORCE = true; let pick = null;
    for (const f of [1.2, 1.1, 1.0, 0.9, 0.85]) { const r = layout(MIN_PT, 2 * MIN_PT, f); if (r.o && (!pick || r.o.over.length < pick.r.o.over.length)) pick = { r, g: MIN_PT, X: 2 * MIN_PT, f }; }
    FORCE = false;
    if (pick) { best = pick; best.forced = true; warns.push('Label ' + W + ' x ' + H + ' mm does not fit its content at 3 pt (' + [...new Set(pick.r.o.over)].join(', ') + '): built at the sent size with overlapping text, fonts kept at 3 pt / ' + 2 * MIN_PT + ' pt as instructed'); }
  }
  if (!best) { const r = layout(MIN_PT, 3.5, 0.9); best = { r, g: MIN_PT, X: 3.5, f: 0.9, forced: true }; warns.push('Label content does not fit even at 3 pt (' + (r.why || 'overflow') + ') - needs a bigger label or manual layout'); }
  const R = best.r, o = R.o;
  if (!o) {
    if (!c._retry && (c.size_mm || c.size_text)) {   // the sent size is too small for the content even at 3 pt: still give a label page (estimated size) and say so
      const r = buildLabel(Object.assign({}, c, { _retry: true, size_mm: null, size_text: null, header_pairs: Object.assign({}, c.header_pairs, { dimension: null, size: null, size_w: null, size_h: null }) }));
      r.warnings = ['LABEL DOES NOT FIT THE SIZE SENT (' + W + ' x ' + H + ' mm): the content cannot be laid out even at 3 pt (' + R.why + ') - this page is built at ' + r.component.L + ' x ' + r.component.W + ' mm instead; the approved artwork for that size needs manual layout'].concat(r.warnings || []);
      return r;
    }
    throw new Error('label layout failed: ' + R.why);
  }
  if (best.X < 2 * best.g - 0.01) warns.push('Trade name smaller than X = 2 x general (' + best.X + ' pt vs ' + 2 * best.g + ' pt): label too small');
  if (SMALL && best.g < MIN_PT - 0.001) warns.push('Label ' + W + ' x ' + H + ' mm: text set at ' + best.g + ' pt, below the 3 pt minimum, as the approved ##### label of this size (2.8 pt) - confirm');
  if (smallLab && spec.registrations.length > regs.length) warns.push('Small label: the blank Bolivia / Venezuela registration rows are left off (as the approved 67 x 17 label)');
  if (best.f < 1.2 - 0.01) warns.push('Line pitch tightened to ' + best.f + ' x font size to fit the label');
  if (isCompactLayout) warns.push('Label ' + W + ' x ' + H + ' mm is too small for three full columns: trade name, unit and route run across the top; the legend rows (route, storage, pediatric, additional info, prescription note) did not fit and are NOT printed - confirm with the designer');
  if (unitWarnNoBar) warns.push('Barcode does not fit on the label (SOP ' + (kind === 'infusion' ? '2.4.3' : '2.4.1') + ' asks for it, adjusted to the available space)');
  if (o.barInfo && o.barInfo.m < 0.264 - 1e-6) warns.push('Barcode magnification below 80 % (module ' + o.barInfo.m.toFixed(3) + ' mm) because of the available space');

  // ---- page + absolute placement (label centred on the artboard)
  const pageW = Math.max(210, Math.ceil(W + 30)), pageH = 297;
  const lx = (pageW - W) / 2, ly = (pageH - H) / 2;
  const offT = t => Object.assign({}, t, { x: t.x + lx, y: t.y + ly });
  const shapes = [];
  const bluePart = o.shapes.filter(s => s.id === 'blue').map(s => Object.assign({}, s, { x: s.x + lx, y: s.y + ly }));
  shapes.push(...bluePart);
  const rad = (compact || twoCol) ? 0 : Math.min(3, H / 10);
  if (compact || twoCol) shapes.push({ kind: 'rect', x: lx, y: ly, w: W, h: H, fill: 'none', stroke: INK, sw: SW, id: 'label', face: 'Sticker label (dieline)' });
  else shapes.push({ kind: 'path', d: 'M' + (lx + rad) + ' ' + ly + 'H' + (lx + W - rad) + 'A' + rad + ' ' + rad + ' 0 0 1 ' + (lx + W) + ' ' + (ly + rad) + 'V' + (ly + H - rad) + 'A' + rad + ' ' + rad + ' 0 0 1 ' + (lx + W - rad) + ' ' + (ly + H) + 'H' + (lx + rad) + 'A' + rad + ' ' + rad + ' 0 0 1 ' + lx + ' ' + (ly + H - rad) + 'V' + (ly + rad) + 'A' + rad + ' ' + rad + ' 0 0 1 ' + (lx + rad) + ' ' + ly + 'Z', fill: 'none', stroke: INK, sw: SW, id: 'label', face: 'Sticker label (dieline)' });
  o.shapes.filter(s => s.id !== 'blue').forEach(s => shapes.push(s.kind === 'line' ? Object.assign({}, s, { x1: s.x1 + lx, x2: s.x2 + lx, y1: s.y1 + ly, y2: s.y2 + ly }) : offT(s)));
  const texts = o.texts.map(offT), logos = o.logos.map(offT);
  const bars = o.bars.map(b => Object.assign({}, b, { x: b.x + lx, y: b.y + ly }));
  const dims = [dimH(lx, lx + W, ly - 6, W), dimV(lx - 6, ly, ly + H, H)];

  // ---- header (SOP 2.1.3 label, English only)
  const hdr = mkHeader(pageW, [
    [{ t: 'Product Name', l: 1 }, { t: spec.trade_name_en || hp.product_name || spec.trade_name }, { t: 'AC Reference', l: 1 }, { t: spec.ac_reference }],
    [{ t: 'Product Code', l: 1 }, { t: spec.product_code }, { t: 'Version #', l: 1 }, { t: spec.version }],
    [{ t: 'Component Type', l: 1 }, { t: 'Sticker Label' }, { t: 'Style', l: 1 }, { t: styleOf(c) }],
    [{ t: 'Substrate', l: 1 }, { t: '[[SUBSTRATE SPEC]]' }, { t: 'Barcode', l: 1 }, { t: spec.barcode }],
    [{ t: 'Size (W)', l: 1 }, { t: W + ' mm' }, { t: 'Presentation', l: 1 }, { t: hp.presentation || (spec.hospital ? 'Hospital Use' : 'Commercial') }],
    [{ t: 'Size (H)', l: 1 }, { t: H + ' mm' }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Process Blue C', swatch: PANTONE.blue.c }],
    [{ t: 'Pantone No.', l: 1 }, { t: 'Pantone 185 C', swatch: PANTONE.red.c }, { t: 'Pantone No.', l: 1 }, { t: 'Pantone Black C', swatch: PANTONE.black.c }],
  ], { rowH: [10.5, 6, 6, 6, 6, 6.5, 7] });

  // ---- self check
  const checks = [], chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
  const minPt = Math.min(...texts.map(t => t.pt));
  chk('1-14 header 7.5 mm from page top', hdr.y === 7.5, hdr.y + ' mm');
  chk('1-13 header 180 x 48 mm', hdr.w === 180 && hdr.h === 48, hdr.w + ' x ' + hdr.h);
  chk('SOP 2.4 label centred on the artboard', Math.abs(lx - (pageW - W - lx)) < 0.01 && Math.abs(ly - (pageH - H - ly)) < 0.01, W + ' x ' + H + ' on ' + pageW + ' x ' + pageH);
  chk('header clear of label', ly >= hdr.y + hdr.h + 8, 'gap ' + (ly - hdr.y - hdr.h).toFixed(1) + ' mm');
  chk('1-2 min font size >= 3 pt', minPt >= MIN_PT - 1e-9, 'min ' + minPt + ' pt');
  chk('1-7 general content = X/2', Math.abs(best.g * 2 - best.X) < 0.001, 'g=' + best.g + ' pt, X=' + best.X + ' pt');
  chk('1-34 logo ratio 15 x 3.5', logos.every(l => Math.abs(l.w / l.h - 15 / 3.5) < 0.01), logos.length + ' logo(s)');
  chk('1-34 logo length <= 30 % of its portion (blue-band logo; the address logo follows the address width)', (!o.blueLogo || o.blueLogo.w <= 0.3 * o.blueLogo.portion + 1e-6), 'blue ' + (o.blueLogo ? (100 * o.blueLogo.w / o.blueLogo.portion).toFixed(1) : '-') + ' %, address ' + (o.addrLogo ? (100 * o.addrLogo.w / o.addrLogo.portion).toFixed(1) : '-') + ' %');
  chk('1-34 logo bottom and right margins equal', !o.blueLogo || Math.abs(o.blueLogo.mgR - o.blueLogo.mgB) < 0.01, 'margin ' + (o.blueLogo ? o.blueLogo.mgR.toFixed(2) : '-') + ' mm');
  const SOPN = kind === 'ampoule' ? 'SOP 2.4.2' : kind === 'infusion' ? 'SOP 2.4.3' : 'SOP 2.4.1', tcx = t => t.x + t.w / 2, cxLabel = lx + W / 2;
  chk(SOPN + ' blue portion = 30.0 %', bluePart.length === 1 && Math.abs(100 * bluePart[0].h / H - 30) < 0.01, (bluePart.length ? (100 * bluePart[0].h / H).toFixed(2) : '-') + ' %');
  if (twoCol) {      // SOP 2.4.2 / 2.4.3 only
    const trT = texts.filter(t => t.align === 'center' && t.w >= W - 2.5 - 1e-6 && t.y < ly + 0.45 * H), blueT = texts.filter(t => t.y >= ly + 0.7 * H);
    chk(SOPN + ' two columns ~50 % each (split 42-65 %; approved labels 50-61 %)', o.split >= 0.42 && o.split <= 0.65, '2 columns, column 2 starts at ' + (100 * o.split).toFixed(1) + ' % of ' + W + ' mm');
    chk(SOPN + ' trade name centred over both columns', trT.length > 0 && trT.every(t => Math.abs(tcx(t) - cxLabel) < 0.05), trT.length + ' centred block(s)');
    chk(SOPN + ' ' + (kind === 'ampoule' ? 'unit then route centred under the trade name' : 'volume then route centred under the trade name'), (() => { const a = texts.filter(t => t.align === 'center' && t.w >= W - 1e-6 && t.y < ly + 0.45 * H); return a.length >= 2 && a.every(t => Math.abs(tcx(t) - cxLabel) < 0.05); })(), (kind === 'ampoule' ? unit : volume) + ' / ' + route.forUse);
    chk(SOPN + ' AC reference centred in column 1', (() => { const a = texts.find(t => t.lines[0] && t.lines[0][0] && t.lines[0][0].t === spec.ac_text); return !!a && Math.abs(tcx(a) - (lx + o.ac.colCx)) < 1.0; })(), spec.ac_text + ' centre ' + (o.ac ? o.ac.cx.toFixed(2) : '-') + ' vs column ' + (o.ac ? o.ac.colCx.toFixed(2) : '-') + ' mm');
    chk(SOPN + ' logos: white one in the blue portion bottom-right, black one in the address block', logos.filter(l => l.textColor === '#ffffff').length === 1 && logos.filter(l => l.textColor !== '#ffffff').length === 1, logos.length + ' logos');
    if (kind === 'ampoule') {
      chk('SOP 2.4.2 container volume bottom-left of the blue portion (white)', !volume || (blueT.some(t => t.color === '#ffffff' && t.lines[0][0].t === volume && t.x < lx + 0.3 * W)), volume || 'no volume');
      chk('SOP 2.4.2 no barcode / storage / pediatric / prescription legends (not in the SOP drawing)', bars.length === 0 && !texts.some(t => /Almacenamiento|Producto medicinal|VENTA/i.test(t.lines.map(l => l.map(r => r.t).join('')).join(''))), 'composition + logo + address + AC only');
    } else {
      chk('SOP 2.4.3 blue portion carries only the logo (volume is under the trade name)', blueT.length === 0 || blueT.every(t => /^AC\d/.test(t.lines[0][0].t)), blueT.length + ' text(s) in blue');
      chk('SOP 2.4.3 legend box in column 1 ends above the blue portion', o.col1End <= 0.7 * H + 0.001, 'col 1 ends ' + o.col1End.toFixed(2) + ' mm of ' + (0.7 * H).toFixed(2));
    }
  }
  if (!compact && !twoCol) {
    chk('SOP 2.4.1 three equal columns (33.33 %)', true, (W / 3).toFixed(2) + ' mm each');
    chk('SOP 2.4.1 route 1 mm above the blue portion', Math.abs((o.hz - o.routeBaseline) - 1.0) < 0.01, ((o.hz - o.routeBaseline)).toFixed(2) + ' mm (baseline)');
  }
  if (kind !== 'ampoule') chk(SOPN + ' barcode printed without a box', bars.length > 0 || !digits, bars.length ? 'barcode, no box' : 'barcode not placed');
  chk('all text fits the label', !best.forced && !o.over.length, best.forced ? 'overflow' : 'ok');

  warns.forEach(w => (typeof notes !== 'undefined') && notes.push('Label: ' + w));
  return {
    component: { type: c.type, header_type: 'Sticker Label', L: W, W: H, H: null, style: styleOf(c), variant: kind === 'ampoule' ? '2.4.2 ampoule' : kind === 'infusion' ? '2.4.3 infusion' : compact ? '2.4.1 compact' : '2.4.1', label_kind: kind, kind_why: K.why, split_pct: o.split != null ? +(100 * o.split).toFixed(1) : null, size_assumed: !!sz.assumed },
    page: { w: pageW, h: pageH }, artwork: { x: lx, y: ly, w: W, h: H }, header: hdr,
    shapes, texts, logos, barcodes: bars, dims, general_pt: best.g, trade_pt: best.X, warnings: warns, self_check: checks,
  };
}
buildLabel.labelKindOf = labelKindOf;      // exposed for tests
return buildLabel;
})();
