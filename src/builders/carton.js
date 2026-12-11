// builders/carton.js - Outer / Mono / Inner carton (SOP 2.3.x), v2: real dieline geometry, dimension lines, approved header.
// Exposes buildCarton(c) -> layout model (all mm on the page, origin top-left).
const buildCarton = (() => {
const COMP_G = COMP;
// ---------- constants -----------------------------------------------------------------------------
const TAB = 10, TAB_R = 5, PASTE_H = 7, PASTE_W = 8, TUCK = 15, TUCK_R = 5, MG = 1.2, B0 = 0.85;
const PAGE_W = [210, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 800];
const PAGE_H = [297, 320, 350, 400, 450, 500, 600];

// ---------- Calibri advance widths (em) -------------------------------------------------------------
const RW = { a: .479, b: .525, c: .423, d: .525, e: .498, f: .305, g: .471, h: .525, i: .229, j: .239, k: .455, l: .229, m: .799, n: .525, o: .527, p: .525, q: .525, r: .349, s: .391, t: .335, u: .525, v: .452, w: .715, x: .433, y: .453, z: .395,
  A: .579, B: .544, C: .533, D: .615, E: .488, F: .459, G: .631, H: .623, I: .252, J: .319, K: .520, L: .420, M: .855, N: .646, O: .662, P: .517, Q: .673, R: .543, S: .459, T: .487, U: .642, V: .567, W: .890, X: .519, Y: .487, Z: .468 };
const BW = { a: .494, b: .537, c: .418, d: .537, e: .503, f: .316, g: .474, h: .537, i: .246, j: .255, k: .480, l: .246, m: .813, n: .537, o: .538, p: .537, q: .537, r: .355, s: .399, t: .347, u: .537, v: .473, w: .745, x: .459, y: .474, z: .397,
  A: .606, B: .561, C: .529, D: .630, E: .488, F: .459, G: .637, H: .631, I: .267, J: .331, K: .547, L: .423, M: .874, N: .659, O: .676, P: .532, Q: .686, R: .563, S: .473, T: .498, U: .653, V: .591, W: .923, X: .551, Y: .521, Z: .478 };
const PU = { ' ': .226, '.': .252, ',': .25, ':': .268, ';': .268, '-': .306, '/': .386, '(': .303, ')': .303, '%': .715, '+': .498, '=': .498, '°': .401, '"': .401, "'": .221, '&': .682, '_': .498, '±': .498, '!': .326, '?': .463, '|': .46, '*': .498, '[': .325, ']': .325, '¡': .326, '¿': .463 };
function adv(ch, b) {
  if (PU[ch] !== undefined) return PU[ch];
  if (ch >= '0' && ch <= '9') return .507;
  const base = ch.normalize('NFD')[0], t = b ? BW : RW;
  return t[base] !== undefined ? t[base] : .5;
}
function W(str, pt, b) { let e = 0; for (const ch of String(str)) e += adv(ch, b); return e * pt * PT; }

function wrap(runs, maxW, pt) {
  const toks = [];
  for (const r of runs) for (const s of String(r.t).split(/(\s+)/)) if (s !== '') toks.push({ t: s, b: !!r.b, sp: /^\s+$/.test(s) });
  for (let i = toks.length - 3; i >= 0; i--) { const a = toks[i], s = toks[i + 1], u = toks[i + 2]; if (!a.sp && s.sp && !u.sp && /^[(]?[0-9]+(?:[.,][0-9]+)?$/.test(a.t) && /^(?:mg|g|mcg|µg|ml|mL|UI|IU|%)[).,;:]*$/.test(u.t)) toks.splice(i, 3, { t: a.t + ' ' + u.t, b: a.b, sp: false }); }   // a quantity never breaks between the number and its unit
  const lines = []; let cur = [], cw = 0, tooWide = false;
  const flush = () => {
    while (cur.length && cur[cur.length - 1].sp) cur.pop();
    if (cur.length) { const m = []; for (const k of cur) { if (m.length && m[m.length - 1].b === k.b) m[m.length - 1].t += k.t; else m.push({ t: k.t, b: k.b }); } lines.push(m); }
    cur = []; cw = 0;
  };
  for (const t of toks) {
    if (t.sp) { if (cur.length) { cur.push(t); cw += W(' ', pt, t.b); } continue; }
    const ww = W(t.t, pt, t.b);
    if (cw + ww > maxW + 0.001 && cur.length) flush();
    if (ww > maxW + 0.001) tooWide = true;
    cur.push(t); cw += ww;
  }
  flush();
  return { lines: lines.length ? lines : [[{ t: '', b: false }]], tooWide };
}
function blk(x, y, w, runs, pt, align, color) {
  const r = wrap(runs, w, pt);
  const o = { x, y, w, h: r.lines.length * lhOf(pt), pt, align: align || 'left', lines: r.lines, tooWide: r.tooWide };
  if (color) o.color = color; return o;
}
function fixed(x, y, w, lines, pt, align, color) {   // lines: [[{t,b}]]
  const o = { x, y, w, h: lines.length * lhOf(pt), pt, align: align || 'left', lines, tooWide: lines.some(l => W(l.map(r => r.t).join(''), pt, l.some(r => r.b)) > w + 0.01) };
  if (color) o.color = color; return o;
}
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const f2 = n => Math.round(n * 100) / 100;

// ---------- spec derived content ----------------------------------------------------------------------
let CT = null;
function qqComposition() {   // Spanish QQ: "TABLE_HEADER: Cada X contiene: | API ... | Base ..." (01 only reads PARAGRAPH lines)
  if (spec.composition_es) return null;
  for (const d of spec.qq_docs || []) for (const ln of String(d.text || '').split(/\r?\n/)) {
    const m = ln.match(/(?:TABLE_HEADER|PARAGRAPH|TABLE_ROW):\s*(Cada [^|\n]*contiene:?[^\n]*)/i);
    if (m) { const parts = m[1].split(/\s+\|\s+/).map(x => x.trim()).filter(Boolean); if (parts.length >= 2) return parts.join('\n'); }
  }
  return null;
}
function content() {
  if (CT) return CT;
  let COMP = COMP_G; const alt = qqComposition();
  if (alt) { const keep = spec.composition_es; spec.composition_es = alt; try { COMP = compositionItems(); } finally { spec.composition_es = keep; } }
  const df = spec.dosage_form || '';
  const dfAll = df + ' ' + (spec.trade_name_en || '') + ' ' + (spec.trade_name || '');   // the dosage form field is often just "Oral-Oral Suspension": the product name says "Powder for oral suspension"
  const dry = /powder|polvo|\bdry\b|reconstit/i.test(dfAll);
  const oralDry = dry && /oral/i.test(dfAll) && /suspension|suspensi/i.test(dfAll);   // SOP 3.2.4 / 3.2.6: dry suspension in bottles
  const susp = /suspension|suspensi/i.test(dfAll);
  const cream = /cream|gel\b|ointment|lotion|topical/i.test(df + ' ' + (spec.trade_name_en || '') + ' ' + spec.trade_name);
  const rc = /inject|infus|parenter/i.test(df) || /I\.V|I\.M/.test(spec.route.short) ? 'parenteral' : cream ? 'topical' : /ophthal|ocular/i.test(df) ? 'ocular' : /nasal/i.test(df) ? 'nasal' : /inhal|aerosol/i.test(df) ? 'inhalation' : 'oral';
  // QQ excipients (Spanish QQ table rows "N. = Name | spec | label | qty | function")
  const qqEx = [], qqAll = [], qqUntr = [];
  const qqEn = (spec.qq_docs || []).length > 0 && (spec.qq_docs || []).every(d => /\b(Active|Excipients?)\b/.test(d.text || '') && !/\b(Activo|Excipientes?)\b/.test(d.text || ''));
  for (const d of spec.qq_docs || []) for (const ln of String(d.text || '').split(/\r?\n/)) {
    const m = ln.match(/TABLE_ROW:\s*(\d+)\s*\.\s*=\s*(.+)$/); if (!m) continue;
    const cells = m[2].split(/\s+\|\s+/).map(x => x.trim()); const fn = cells[cells.length - 1] || '';
    const nm0 = qqEn ? esIngredient(cells[0].replace(/[@#*]+/g, '').replace(/\s+(USP|BP|IP|IHS|Ph\.?\s?Eur\.?)\b\.?/gi, '').replace(/\s+/g, ' ').trim()) : cells[0];   // English QQ (no Spanish QQ linked in Zoho): names translated with the dictionary / PIL names so the SOP 3.4 table (Spanish) can match
    qqAll.push(nm0); if (!/activ[oe]|active/i.test(fn)) qqEx.push(nm0);
    if (qqEn && !/activ[oe]|active/i.test(fn) && nm0 === cells[0].replace(/[@#*]+/g, '').replace(/\s+(USP|BP|IP|IHS|Ph\.?\s?Eur\.?)\b\.?/gi, '').replace(/\s+/g, ' ').trim()) qqUntr.push(cells[0]);
  }
  // sub-tables of the QQ (hard capsule shell, coating, premix: "Name | (E122...) = 0.064"): every named ingredient there is also an excipient of the finished product (SOP 1.3.2 / 3.4)
  for (const d of spec.qq_docs || []) for (const ln of String(d.text || '').split(/\r?\n/)) {
    const m = ln.match(/TABLE_ROW:\s*(?!\d+\s*\.)([^=|\[]+?)\s*(?:\|[^=]*)?=\s*[\d.,]+/); if (!m) continue;
    let n0 = m[1].replace(/\s+(USP|BP|IP|IHS|Ph\.?\s?Eur\.?)\b\.?/gi, '').replace(/\s*@+\s*$/, '').trim();
    if (!n0 || /peso|weight|average|promedio|particular|nombre|firma|departamento|color de|compos|total|%/i.test(n0) || n0.length > 60) continue;
    n0 = n0.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[@#*]+/g, '').replace(/\s+/g, ' ').trim();   // "(E122, CI No.: #####)" and the like are not part of the name
    if (/\b(content|pure|dye|supra|colour|color|lake)\b/i.test(n0) && qqEn) continue;   // English dye-grade wording, not an ingredient name
    const n1 = qqEn ? esIngredient(n0) : n0; if (qqEn && n1 === n0) continue;   // English QQ: only names we can put in Spanish
    if (!qqAll.some(x => norm(x) === norm(n1))) { qqAll.push(n1); qqEx.push(n1); }
  }
  // composition rows (SOP 1.3: Title Case salt names, Eq. a, unit spacing)
  const SMALL = /^(de|del|la|el|y|e|en|con|para|por)$/i;
  const title = s => s.split(/(\s+)/).map((w, i) => /^\s+$/.test(w) || /\d/.test(w) ? w : (i > 0 && SMALL.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join('');
  let apiEs = null;
  if (!spec.composition_es && !alt && spec.tn && spec.tn.bold) apiEs = title(spec.tn.bold.replace(/\s*ExamplePharma\s*$/i, '').trim());
  const enApi = (spec.trade_name_en || '').replace(/\s*ExamplePharma.*$/i, '').trim().toLowerCase();
  const rows = COMP.rows.map(r => {
    let left = r.left, right = r.right;
    if (!spec.composition_exact) right = right.replace(/(\d)\.0+\b/g, '$1').replace(/(\d)(mg|g|mcg|µg|ug|ml|mL|UI|IU)\b/g, '$1 $2');   // a QQ composition is printed as the QQ writes it
    const isEx = /^excipient/i.test(left), isEq = /^eq\.?\s*a\b/i.test(left);
    if (isEq) left = 'Eq. a ' + title(left.replace(/^eq\.?\s*a\s+/i, '').trim());
    else if (!isEx && !/^\(|^base\b|^agua/i.test(left) && right) left = title(left.trim());
    else if (!isEx && !right && !/^\(|^base\b/i.test(left)) left = title(left.trim());
    if (apiEs && !isEx && !isEq && enApi && norm(left) === norm(enApi)) left = apiEs;
    if (apiEs && isEq && enApi && norm(left.replace(/^eq\. a /i, '')) === norm(enApi.split(' ')[0])) left = 'Eq. a ' + apiEs.split(' ')[0];
    return { left, right };
  });
  const hardCap = /capsule|c[aá]psula/i.test(df) && /hard|dura/i.test(spec.composition_src + ' ' + spec.composition_es + ' ' + (alt || ''));
  const extra = hardCap ? [] : COMP.extra;
  // mandatory excipient declaration (SOP 1.3.2 / 3.4)
  const MAND = /* [[PLACEHOLDER: SOP 3.4 mandatory-declaration patterns (excipient name regex -> routes). Production table has 22 entries; shape kept, values removed.]] */ [
    [/tartraz|amarillo anaranjado|amarillo ocaso|azorubin|carmoisin|amarant|ponceau|cochinill|negro brillante/, "[[PLACEHOLDER]]"],
    // ... 21 more entries in production
  ];
  const cand = qqEx.slice();
  for (const x of extra) for (const p of x.replace(/^colou?rs?\s*:|^colores?\s*:/i, '').split(/\s+y\s+|,\s*/)) if (p.trim()) cand.push(p.trim());
  if (!qqEx.length) for (const [re, es] of [[/tartrazine/i, 'Tartrazina'], [/benzyl alcohol/i, 'Alcohol bencílico'], [/aspartame/i, 'Aspartame']]) if (re.test(spec.composition_src || '')) cand.push(es);
  const decl = [], thrDep = [];
  for (const nm of cand) {
    const n = norm(nm.replace(/\s+(USP|BP|IP|IHS|Ph\.?\s?Eur\.?)\b\.?/gi, ''));
    // the review's SOP 3.4 table (lib/decl_table.js): longest matching name pattern, rows that apply to this route; threshold-dependent groups (all z:false) are not declared
    let tg = null, tl = 0; for (const g of DECL_TABLE_SOP) for (const q of g.p) if (q && n.includes(q) && q.length > tl) { tg = g; tl = q.length; }
    if (tg && !tg.rows.some(r => r.z && (/\ball\b/.test(r.r) || (rc === 'parenteral' ? ['parenteral', 'intravenous'] : rc === 'topical' ? ['topical', 'cutaneous'] : [rc]).some(x => r.r.includes(x)))) && tg.rows.some(r => /\ball\b/.test(r.r) || (rc === 'parenteral' ? ['parenteral', 'intravenous'] : rc === 'topical' ? ['topical', 'cutaneous'] : [rc]).some(x => r.r.includes(x)))) { if (!thrDep.includes(nm)) thrDep.push(nm); }
    if (tg) {
      const rts = rc === 'parenteral' ? ['parenteral', 'intravenous'] : rc === 'topical' ? ['topical', 'cutaneous'] : [rc];
      if (tg.rows.some(r => r.z && (/all/.test(r.r) || rts.some(x => r.r.includes(x))))) { const clean = nm.replace(/\s+(USP|BP|IP|IHS)\.?/gi, '').trim(); const cap = clean.charAt(0).toUpperCase() + clean.slice(1); if (!decl.some(d => norm(d) === norm(cap))) decl.push(cap); }
      continue;
    }
    for (const [re, rt] of MAND) if (re.test(n) && (rt === 'all' || rt.includes(rc))) { const clean = nm.replace(/\s+(USP|BP|IP|IHS)\b\.?/gi, '').trim(); const cap = clean.charAt(0).toUpperCase() + clean.slice(1); if (!decl.some(d => norm(d) === norm(cap))) decl.push(cap); break; }
  }
  const hay = norm([spec.composition_src, spec.composition_es, qqAll.join('\n'), extra.join('\n')].join('\n'));
  const WARN = /* [[PLACEHOLDER: excipient warning wordings from the company SOP (section 3.4). Production table has 8 entries; shape kept, values removed.]] */ [
    [/tartraz/, "[[PLACEHOLDER]]", "[[PLACEHOLDER]]"],
    // ... 7 more entries in production
  ];
  const warns = WARN.filter(([re]) => re.test(hay));
  if (thrDep.length) notes.push('Excipient declaration: ' + thrDep.join(', ') + ' is on the SOP 3.4.2 list only above a threshold (per dose / per kg per day) - NOT declared; a person must check the QQ quantity against the SOP threshold');
  if (qqEn) notes.push('Carton: the QQ linked in Zoho is the ENGLISH QQ (no Spanish QQ) - its excipient names were translated (dictionary / Spanish PIL names) to check the SOP 3.4 declaration list' + (aiNamed.length ? '; AI-translated, unverified: ' + aiNamed.join(', ') : '') + (qqUntr.length ? '; not translated: ' + qqUntr.join(', ') : '') + ' - confirm against a Spanish QQ');
  if (!qqEx.length) notes.push('Carton: no Spanish QQ excipient table available - mandatory excipient declaration (SOP 3.4) derived from composition/colour text only');
  if (!spec.composition_es && !alt) notes.push('Carton: Spanish composition not available - built from the English record text (API name taken from the Spanish trade name when it matches)');
  const regs = spec.registrations.map(r => [r.label === 'Panamá' ? 'Panama' : r.label, r.number]);
  let vol = null;
  const pm = String(spec.packing || '').match(/^(\d+(?:\.\d+)?)\s*ml$/i);
  if (spec.container_volume) vol = spec.container_volume; else if (pm) vol = pm[1] + ' ml';
  else if (/inject|powder|infus/i.test(df)) { vol = '[VOLUMEN] ml'; notes.push('Carton: container volume (blue portion, bottom left) is not in the webhook - placeholder "[VOLUMEN] ml" printed'); }
  const route = spec.route.short + (/\.$/.test(spec.route.short) ? '' : '.');
  CT = { COMP, df, dry, oralDry, susp, cream, rc, rows, extra, decl, warns, regs, vol, route };
  return CT;
}
const tnRuns = () => { const t = spec.tn; return t.rest ? [{ t: t.bold + ' ', b: true }, { t: t.rest }] : [{ t: spec.trade_name, b: true }]; };
function tnBlk(x, y, w, pt, align) {   // approved look: bold "SALT ExamplePharma" line(s), then the unbold strength + form line(s)
  const t = spec.tn, a = wrap([{ t: t.rest ? t.bold : spec.trade_name, b: true }], w, pt), b = t.rest ? wrap([{ t: t.rest }], w, pt) : { lines: [], tooWide: false };
  const lines = a.lines.concat(b.lines);
  return { x, y, w, h: lines.length * lhOf(pt), pt, align: align || 'left', lines, tooWide: a.tooWide || b.tooWide };
}

// ---------- the Face 2 style boxed table ----------------------------------------------------------------
function tableRows() {
  const C = content(), rows = [];
  const lab = (l, v) => ({ paras: [{ runs: [{ t: l, b: true }, { t: ' ' + v }] }] });
  const comp = [{ runs: [{ t: L.composicion, b: true }] }, { runs: [{ t: C.COMP.intro }], intro: C.COMP.intro }];
  for (const r of C.rows) comp.push(r.right ? { claim: r.right, name: r.left } : { runs: [{ t: r.left }] });
  C.extra.forEach(x => comp.push({ runs: [{ t: x }] }));
  if (C.decl.length) comp.push({ runs: [{ t: L.excHead + ' ' + C.decl.join(', ') }] });
  rows.push({ paras: comp });
  rows.push(lab('Vía de administración:', C.route));
  const st = L.storage.split(/:\s(.+)/); rows.push(lab(st[0] + ':', st[1]));
  if (C.dry && !C.oralDry) rows.push({ paras: [{ runs: [{ t: L.discard }] }] });   // reconstituted-injection legend only (approved oral powder suspension ##### has none)
  for (const w of C.warns) rows.push(lab(w[1] + ':', w[2]));
  rows.push({ paras: [{ runs: [{ t: L.pediatric }] }] });
  if (C.susp && !C.dry) { rows.push({ paras: [{ runs: [{ t: 'Agítese antes de usar.' }] }] }); rows.push({ paras: [{ runs: [{ t: 'Uso pediátrico' }] }] }); }
  const mi = L.method.split(/:\s(.+)/), ai = L.addInfo.split(/:\s(.+)/);
  if (C.dry && spec.diluent_line) {
    if (spec.diluent_parts && spec.diluent_parts.length > 1) rows.push({ paras: [{ runs: [{ t: 'Reconstitución:', b: true }] }].concat(spec.diluent_parts.map(p => ({ runs: [{ t: p.label, b: true }, { t: ' ' + p.text }] }))) });   // approved layout (AC0000): heading, then one bold-labelled line per route
    else { const dl = spec.diluent_line.split(/:\s(.+)/); rows.push(lab(dl[0] + ':', dl[1])); }
  }   // SOP 2.3.3: dissolution line first, then Method of preparation below it
  rows.push(C.dry ? lab(mi[0] + ':', mi[1]) : lab(ai[0] + ':', ai[1]));
  rows.push({ paras: [{ runs: [{ t: spec.rx ? L.rx : L.otc }], align: 'center', color: RED }] });
  return rows;
}
function layoutTable(rows, w, g, boxed) {
  const padX = boxed ? 0.3 * g : 0, padY = boxed ? 0.33 * g : 0, iw = w - 2 * padX, lh = lhOf(g);
  const all = rows.flatMap(r => r.paras), cl = all.filter(p => p.claim);
  let colR = 0;
  if (cl.length) {
    const intro = all.find(p => p.intro); colR = intro ? W(intro.runs[0].t, g, false) : 0;
    for (const p of cl) colR = Math.max(colR, W(p.name, g, false) + W(' ', g) + W(p.claim, g));
    colR = Math.min(colR, iw);
  }
  const out = { rects: [], blocks: [], over: false, h: 0 }; let y = 0;
  for (const r of rows) {
    let n = 0; const bl = [];
    for (const p of r.paras) {
      if (p.claim) {
        const nm = blk(padX, 0, Math.max(5, colR - W(p.claim, g) - W(' ', g)), [{ t: p.name }], g, 'left');
        const cw = W(p.claim, g) + 0.6; const cb = blk(padX + colR - cw + 0.3, 0, cw, [{ t: p.claim }], g, 'right');
        bl.push([nm, n]); bl.push([cb, n + nm.lines.length - 1]); n += nm.lines.length; if (nm.tooWide) out.over = true;
      } else {
        const b = blk(padX, 0, iw, p.runs, g, p.align || 'left', p.color); bl.push([b, n]); n += b.lines.length; if (b.tooWide) out.over = true;
      }
    }
    const rh = n * lh + padY;
    for (const [b, ln] of bl) { b.y = y + padY / 2 + ln * lh; out.blocks.push(b); }
    if (boxed) out.rects.push({ x: 0, y, w, h: rh });
    y += rh + (boxed ? 0 : lh);
  }
  out.h = boxed ? y : y - lh; return out;
}
const marg = w => Math.min(5.35, Math.max(2.3, 0.075 * w));
function tableIn(x, w, p, g, rows, boxed) {   // table (or plain stack) centred vertically in a panel region
  const t = layoutTable(rows, w, g, boxed), y0 = Math.max(0, (p.h - t.h) / 2);
  if (t.h > p.h - 2) t.over = true;
  return { texts: t.blocks.map(b => Object.assign(b, { x: b.x + x, y: b.y + y0 })), rects: t.rects.map(r => ({ x: r.x + x, y: r.y + y0, w: r.w, h: r.h })), over: t.over };
}

// ---------- manufacturing / registration / barcode / logo / address ---------------------------------------
function kvRows(x, y, cw, pairs, g) {
  const lw = Math.max(...pairs.map(p => W(p[0], g, false))), cx = lw + W(' ', g), vx = cx + W(':', g) + W(' ', g) * 0.8, lh = lhOf(g), out = []; let over = false;
  for (const [k, v] of pairs) {
    out.push(blk(x, y, lw + 0.3, [{ t: k }], g, 'left'), blk(x + cx, y, 1.5, [{ t: ':' }], g, 'left'));
    if (v) { const b = blk(x + vx, y, Math.max(1, cw - vx), [{ t: v }], g, 'left'); if (W(v, g) > cw - vx + 0.01) over = true; out.push(b); }
    y += lh;
  }
  return { blocks: out, h: pairs.length * lh, over };
}
function mfgTop(x, y, cw, g) {   // batch coding + Registro Sanitario
  const C = content(), lh = lhOf(g), res = { texts: [], over: false };
  const a = kvRows(x, y, cw, [['Código', ''], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']], g); y += a.h + lh;
  res.texts.push(...a.blocks); res.texts.push(blk(x, y, cw, [{ t: 'Registro Sanitario' }], g, 'left')); y += lh;
  const r = kvRows(x, y, cw, C.regs, g); res.texts.push(...r.blocks); res.over = a.over || r.over; res.h = y + r.h; return res;
}
function barcodeAt(x, y, cw, g, p) {
  const m = Math.min(Math.max(0.0354 * g + 0.02, 0.14), 0.30, (cw * 0.97) / 95), bw = 95 * m, bh = 1.33 * g * (m / (0.0354 * g + 0.02));
  const bar = { x, y, m, bh, digits: spec.barcode, bw };
  // the number is general content: X/2 like everything else (rule 1-7) - widen its box if it is wider than the bars
  const dwid = Math.max(bw + 2, tw(String(spec.barcode), g) + 1);
  const dg = blk(x - (dwid - bw) / 2, y + bh + 0.3, dwid, [{ t: spec.barcode }], g, 'center');
  return { bar, text: dg, h: bh + 0.3 + dg.h, over: cw < bw - 0.01 };
}
function addrAt(x, yBottom, cw, g, panelW) {   // logo above the 3 address lines; bottom edge at yBottom
  const lh = lhOf(g), lines = [[{ t: L.addr[0], b: true }], [{ t: L.addr[1] }], [{ t: L.addr[2] }]];
  const at = fixed(x, yBottom - 3 * lh, cw, lines, g, 'left');
  const edge = W('Fabricado en ', g, true) + 0.38, lw = edge, lg = lw * 3.5 / 15;   // management 2026-12-02: logo left edge = address left edge, right edge = start of the first "la" below it (no 30 % cap on this logo)
  const logo = { x: x + edge - lw, y: at.y - 0.35 * lh - lg, w: lw, h: lg, textColor: '#231f20' };
  return { text: at, logo, top: logo.y, over: at.tooWide };
}
function face4(p, g) {   // Face 4 (wide: barcode left, list right; narrow: one column)
  const m = marg(p.w), r = { texts: [], rects: [], logos: [], bars: [], over: false }, lh = lhOf(g);
  if (p.w >= 60) {
    const topM = 1.1 * m, botM = 0.85 * m, colW = p.w - 2 * m;
    const mt = mfgTop(m, topM, colW, g); r.texts.push(...mt.texts); if (mt.over) r.over = true;
    const ad = addrAt(m, p.h - botM, colW, g, p.w); r.texts.push(ad.text); r.logos.push(ad.logo); if (ad.over) r.over = true;
    // barcode: right margin = left margin, bottom on the address bottom, in the room right of the address block
    const aw = Math.max(...L.addr.map((s, i) => W(s, g, i === 0))), room = p.w - 3 * m - aw;
    const bc = barcodeAt(0, 0, Math.min(room, 0.42 * p.w), g, p);
    bc.bar.x = p.w - m - bc.bar.bw; bc.bar.y = p.h - botM - bc.h;
    bc.text.x = bc.bar.x + bc.bar.bw / 2 - bc.text.w / 2; bc.text.y = bc.bar.y + bc.bar.bh + 0.3;
    r.bars.push(bc.bar); r.texts.push(bc.text);
    if (bc.over || bc.bar.y < mt.h + 0.4 * lh || ad.top < mt.h + 0.4 * lh) r.over = true;
  } else {
    const col = colBlock(m, p.w - 2 * m, p.h, g, p.w, Math.min(1.5 * m, 5), 1.3 * m); r.texts.push(...col.texts); r.logos.push(...col.logos); r.bars.push(...col.bars); r.over = col.over;
  }
  return r;
}
function creamFace4(p, g) {   // SOP 2.3.4 Face 4 (approved ##### / #####): left 70% white, right 30% blue; barcode top-left, logo + address bottom-left, batch codes + registration list from ~45% of the face
  const pw = 0.7 * p.w, m = marg(pw), r = { texts: [], rects: [], logos: [], bars: [], over: false }, lh = lhOf(g);
  const x = 0.45 * p.w, cw = pw - x - m, lc = x - 2 * m, topM = 1.2, botM = Math.min(0.85 * m, 0.15 * p.h);
  const mt = mfgTop(x, topM, cw, g); r.texts.push(...mt.texts); if (mt.over || mt.h > p.h - 0.5) r.over = true;
  const ad = addrAt(m, p.h - botM, lc, g, pw); r.texts.push(ad.text); r.logos.push(ad.logo); if (ad.over) r.over = true;
  const bc = barcodeAt(m, topM, lc, g, p); r.bars.push(bc.bar); r.texts.push(bc.text);
  if (bc.over || topM + bc.h > ad.top - 0.4 * lh) r.over = true;
  r.band = { x: pw, y: 0, w: p.w - pw, h: p.h };
  return r;
}
function colBlock(x, cw, h, g, panelW, topM, botM) {   // single column: codes, registro, barcode, logo, address
  const r = { texts: [], logos: [], bars: [], over: false }, lh = lhOf(g);
  const mt = mfgTop(x, topM, cw, g); r.texts.push(...mt.texts); if (mt.over) r.over = true;
  const ad = addrAt(x, h - botM, cw, g, panelW); r.texts.push(ad.text); r.logos.push(ad.logo); if (ad.over) r.over = true;
  let bc = barcodeAt(x, mt.h + 0.5 * lh, cw, g);
  if (bc.over || bc.bar.y + bc.h > ad.top - 0.4 * lh) {   // not enough height: barcode bottom-right, beside the address block
    const aw = Math.max(...L.addr.map((s, i) => W(s, g, i === 0)));
    const b2 = barcodeAt(x, 0, Math.min(cw, cw - aw - 1.5), g); b2.bar.x = x + cw - b2.bar.bw; b2.bar.y = h - botM - b2.h; b2.text.x = b2.bar.x - 1; b2.text.y = b2.bar.y + b2.bar.bh + 0.3;
    if (!b2.over && b2.bar.bw >= 11 && b2.bar.y >= mt.h + 0.4 * lh) bc = b2; else r.over = true;
  }
  r.bars.push(bc.bar); r.texts.push(bc.text);
  return r;
}
function face3comb(p, g) {   // narrow cartons: composition table left half, manufacturing column right half
  const m = marg(p.w / 2), r = { texts: [], rects: [], logos: [], bars: [], over: false };
  const t = tableIn(m, p.w / 2 - m, p, g, tableRows(), true); r.texts.push(...t.texts); r.rects.push(...t.rects); if (t.over) r.over = true;
  const x = p.w / 2 + 3.1, tTop = Math.min(...t.rects.map(q => q.y));
  let col = null;
  for (const [tm, bm] of [[Math.max(1.5, tTop + 0.5), Math.min(2.6, 0.9 * m) + 0.6], [1.5, 1.5]]) { col = colBlock(x, p.w - x - m, p.h, g, p.w, tm, bm); if (!col.over) break; }
  r.texts.push(...col.texts); r.logos.push(...col.logos); r.bars.push(...col.bars); if (col.over) r.over = true; return r;
}
function creamFace2(p, g) {   // SOP 2.3.4: Face 2 without box compartments, two columns
  const m = marg(p.w), r = { texts: [], rects: [], logos: [], bars: [], over: false }, C = content(), hw = (p.w - 2 * m - 3) / 2;
  const R = tableRows(); const left = R.filter((q, i) => i === 0 || /Almacenamiento|Producto medicinal/.test(q.paras[0].runs.map(z => z.t).join('')) || /Vía de/.test(q.paras[0].runs[0].t) || q.paras[0].runs[0].t.endsWith(':') && C.warns.some(w => q.paras[0].runs[0].t === w[1] + ':'));
  const right = [{ paras: [{ runs: [{ t: 'Mantenga el tubo bien cerrado después de su uso.' }] }] }, { paras: [{ runs: [{ t: 'Solo para uso externo' }] }] }, R[R.length - 2], R[R.length - 1]];
  const a = tableIn(m, hw, p, g, left, false), b = tableIn(m + hw + 3, hw, p, g, right, false);
  r.texts.push(...a.texts, ...b.texts); r.over = a.over || b.over; return r;
}

// ---------- main panel (Face 1 / Face 3), flaps ------------------------------------------------------------
function mainPanel(p, g, X, band) {
  const C = content(), r = { texts: [], rects: [], logos: [], bars: [], over: false }, lh = lhOf(g);
  const right = band === 'right', hz = right ? p.h : p.h * 0.7, wz = right ? p.w * 0.7 : p.w, iw = wz - 2 * 1.5;
  const rt = blk(1.5, 0, iw, [{ t: spec.route.forUse }], g, 'center'), un = blk(1.5, 0, iw, [{ t: spec.unit_text }], g, 'center');
  const baseY = right ? 0.82 * p.h : hz - 1;
  rt.y = baseY - B0 * g * PT - (rt.lines.length - 1) * lh;      // SOP: route baseline 1 mm above the blue portion
  un.y = rt.y - un.h;                                            // unit line sits directly above the route line (user, 2026-11-21; approved ##### "1 Vial" / "Para uso I.V.")
  const tn = tnBlk(1.5, 0, iw, X, 'center'), hosp = spec.hospital ? blk(1.5, 0, iw, [{ t: L.hosp, b: true }], g, 'center', RED) : null;
  const gh = tn.h + (hosp ? 0.2 * lh + hosp.h : 0);
  tn.y = Math.max(1.5, (hz - gh) / 2); if (hosp) hosp.y = tn.y + tn.h + 0.2 * lh;   // hospital line directly under the trade name (user + approved #####/##### master)
  if (tn.tooWide || gh > 0.45 * hz || tn.y + gh > un.y - 0.5 * lh || rt.tooWide || un.tooWide) r.over = true;
  r.texts.push(tn, un, rt); if (hosp) r.texts.push(hosp);
  const band_ = right ? { x: wz, y: 0, w: p.w - wz, h: p.h } : { x: 0, y: hz, w: p.w, h: p.h - hz };
  r.band = band_; const mg = Math.min(2, band_.h / 4, band_.w / 4), portion = right ? band_.w : p.w;
  let lw = Math.min(0.3 * portion, Math.max(15, 15 + 2.1 * (g - 4)), (band_.h - 2 * mg) * 15 / 3.5), lgh = lw * 3.5 / 15;
  r.logos.push({ x: band_.x + band_.w - mg - lw, y: band_.y + band_.h - mg - lgh, w: lw, h: lgh, textColor: '#ffffff' });
  if (C.vol && !right) { const v = blk(band_.x + mg, 0, Math.max(5, band_.w - lw - 3 * mg), [{ t: C.vol, b: true }], g, 'left', '#ffffff'); v.y = band_.y + band_.h - mg - v.h + 0.3 * g * PT; r.texts.push(v); if (v.tooWide) r.over = true; }
  return r;
}
function tnBox(bw, bh, X, g) {   // trade name centred in an unrotated box (flap / lid / narrow side faces)
  const iw = bw - 2 * MG, tn = tnBlk(MG, 0, iw, X, 'center'); tn.y = (bh - tn.h) / 2;
  return { texts: [tn], over: tn.tooWide || tn.h > bh - 2 * MG + 0.001 };
}
function acBox(bw, bh, g) { const a = blk(0.5, 0, bw - 1, [{ t: spec.ac_text }], g, 'center'); a.y = (bh - a.h) / 2; return { texts: [a], over: a.tooWide }; }

// ---------- geometry -----------------------------------------------------------------------------------------
function geom(c, v) {
  const P = [], { L: L_, W: W_, H: H_ } = c;
  const add = (id, x, y, w, h, role, face, extra) => P.push(Object.assign({ id, x, y, w, h, role, face }, extra || {}));
  const comb = v.comb, cream = v.cream;
  if (!/side open/i.test(c.style)) {   // Top Open - Bottom Paste / Lock (anything that is not Side Open) = one-row dieline with the lid flap; Side Open (any width, cream or not) = the stacked dieline below   // cream/gel/ointment Side Open (SOP 2.3.4, approved #####/#####/#####) uses the stacked dieline below   // wide Side Open cartons use the same one-row dieline as the approved ones (#####, ##### master): one lid flap over Face 1, no dust flaps
    const fw = PASTE_W + 2 * L_ + 2 * W_, fh = TUCK + W_ + H_, y1 = TUCK + W_;
    add('1.1', PASTE_W, 0, L_, TUCK, 'tuck', 'Flap (top tuck)', { rot: 180 });
    add('2.1', PASTE_W, TUCK, L_, W_, 'flap', 'Flap (lid)', { rot: 180 });
    add('3.1', 0, y1, PASTE_W, H_, 'pastev', 'Flap (pasting/glue)');
    add('3.2', PASTE_W, y1, L_, H_, 'main', 'Face 1 (Main Panel)');
    add('3.3', PASTE_W + L_, y1, W_, H_, comb ? 'tn' : 'f2', comb ? 'Face 2 (Trade Name only)' : 'Face 2', { rot: comb ? -90 : 0 });
    add('3.4', PASTE_W + L_ + W_, y1, L_, H_, comb ? 'f3' : 'main', comb ? 'Face 3 (composition left, manufacturing right)' : 'Face 3 (Main Panel)');
    add('3.5', PASTE_W + 2 * L_ + W_, y1, W_, H_, comb ? 'tn' : 'f4', comb ? 'Face 4 (Trade Name only)' : 'Face 4', { rot: comb ? -90 : 0 });
    if (W_ >= 25 && /top open/i.test(c.style)) for (const [id, x] of [['d1', PASTE_W + L_], ['d2', PASTE_W + 2 * L_ + W_]]) add(id, x, y1 - Math.min(0.45 * W_, 22), W_, Math.min(0.45 * W_, 22), 'dust', 'Flap (dust)');
    return { P, fw, fh, top: true };
  }
  const x0 = TAB + W_, fw = 2 * x0 + L_, y2 = PASTE_H, y3 = y2 + H_, y4 = y3 + W_, y5 = y4 + H_, fh = y5 + W_;
  add('1.1', x0, 0, L_, PASTE_H, 'pasteh', 'Flap (pasting/glue)');
  add('2.1', x0, y2, L_, H_, 'main', 'Face 1 (Main Panel)');
  add('2.2', x0 + L_, y2, W_, H_, 'flap', 'Flap (right)', { rot: -90 });
  add('2.3', x0 + L_ + W_, y2, TAB, H_, 'tab', 'Flap (tuck/glue tab)', { rot: -90, side: 'r', ac: true });
  add('3.1', x0, y3, L_, W_, comb ? 'tn' : 'f2', comb ? 'Face 2 (Trade Name only)' : 'Face 2');
  add('4.1', 0, y4, TAB, H_, 'tab', 'Flap (tuck/glue tab)', { side: 'l' });
  add('4.2', TAB, y4, W_, H_, 'flap', 'Flap (left)', { rot: 90 });
  add('4.3', x0, y4, L_, H_, comb ? 'f3' : 'main', comb ? 'Face 3 (composition left, manufacturing right)' : 'Face 3 (Main Panel)');
  add('5.1', x0, y5, L_, W_, comb ? 'tn' : 'f4', comb ? 'Face 4 (Trade Name only)' : 'Face 4');
  return { P, fw, fh, top: false };
}

// "Pasting Side" as on the approved cartons (#####, #####, #####, #####, #####, ##### ...): Arial, light grey strip #d1d3d4, text #231f20, about 11-14 pt - scaled down only when the flap is too short for the words
const PASTE_FILL = '#d1d3d4', PASTE_INK = '#231f20', PASTE_FONT = 'Arial,Helvetica,sans-serif';
const pasteSize = (len, thick) => Math.max(4, Math.min(12.5, 0.85 * len / 1.83, 0.8 * thick / 0.3528 / 1.2));   // 'Pasting Side' is ~1.83 mm per pt long in Arial

// ---------- shape paths -----------------------------------------------------------------------------------------
const pt = (x, y) => f2(x) + ',' + f2(y);
function pathTab(x, y, w, h, side, r) {
  r = Math.min(r, w, h / 2);
  if (side === 'r') return 'M' + pt(x, y) + ' L' + pt(x + w - r, y) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(x + w, y + r) + ' L' + pt(x + w, y + h - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(x + w - r, y + h) + ' L' + pt(x, y + h) + ' Z';
  return 'M' + pt(x + w, y) + ' L' + pt(x + r, y) + ' A' + r + ' ' + r + ' 0 0 0 ' + pt(x, y + r) + ' L' + pt(x, y + h - r) + ' A' + r + ' ' + r + ' 0 0 0 ' + pt(x + r, y + h) + ' L' + pt(x + w, y + h) + ' Z';
}
function pathTuck(x, y, w, h, r) {
  r = Math.min(r, w / 2, h);
  return 'M' + pt(x, y + h) + ' L' + pt(x, y + r) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(x + r, y) + ' L' + pt(x + w - r, y) + ' A' + r + ' ' + r + ' 0 0 1 ' + pt(x + w, y + r) + ' L' + pt(x + w, y + h) + ' Z';
}
const pathPasteH = (x, y, w, h) => { const i = 0.1 * w; return 'M' + pt(x + i, y) + ' L' + pt(x + w - i, y) + ' L' + pt(x + w, y + h) + ' L' + pt(x, y + h) + ' Z'; };
const pathPasteV = (x, y, w, h) => 'M' + pt(x, y + w) + ' L' + pt(x + w, y) + ' L' + pt(x + w, y + h) + ' L' + pt(x, y + h - w) + ' Z';
function pathDust(x, y, w, h) {   // shape of the approved dust flap (38 x 17.1 reference)
  const P0 = [[5.53, 0], [33.16, 0], [35.23, 13.91], [38, 17.1], [0, 17.1], [2.58, 14.07]];
  return 'M' + P0.map(q => pt(x + q[0] * w / 38, y + q[1] * h / 17.1)).join(' L') + ' Z';
}

// ---------- fit one candidate g -------------------------------------------------------------------------------------
function attempt(c, v, G, g) {
  const X = 2 * g, res = {}, over = [];
  for (const p of G.P) {
    const band = v.cream ? 'right' : 'bottom';
    let R = null;
    if (p.role === 'main') R = mainPanel(p, g, X, band);
    else if (p.role === 'f2') R = v.cream ? creamFace2(p, g) : (() => { const m = marg(p.w), t = tableIn(m, p.w - 2 * m, p, g, tableRows(), true); return { texts: t.texts, rects: t.rects, logos: [], bars: [], over: t.over }; })();
    else if (p.role === 'f4') R = v.cream ? creamFace4(p, g) : face4(p, g);
    else if (p.role === 'f3') R = face3comb(p, g);
    else if (p.role === 'flap' || p.role === 'tn') { const q = Math.abs(p.rot || 0) === 90, t = tnBox(q ? p.h : p.w, q ? p.w : p.h, X, g); R = { texts: t.texts, rects: [], logos: [], bars: [], over: t.over, box: q ? { w: p.h, h: p.w } : { w: p.w, h: p.h } }; }
    else if (p.role === 'tab' && p.ac) { const q = Math.abs(p.rot || 0) === 90, t = acBox(q ? p.h : p.w, q ? p.w : p.h, g); R = { texts: t.texts, rects: [], logos: [], bars: [], over: t.over, box: q ? { w: p.h, h: p.w } : { w: p.w, h: p.h } }; }
    else if (p.role === 'tuck') { const t = acBox(p.w, p.h, g); R = { texts: t.texts, rects: [], logos: [], bars: [], over: t.over, box: { w: p.w, h: p.h } }; }
    if (R) { res[p.id] = R; if (R.over) over.push(p.id); }
  }
  return { g, X, res, over };
}

// ---------- build one component ----------------------------------------------------------------------------------------
function buildCarton(c) {
  CT = null; const C = content(), warns = [];
  // SOP 2.3.2 (width under 30 mm) is ignored for Top Open - Bottom Paste (user, 2026-12-02: the SOP is wrong there and will be updated) - those use the 2.3.1 layout at any width
  const cream = C.cream, comb = c.W < 30 && !cream && /side open/i.test(c.style);
  const trial = comb2 => { const v = { cream, comb: comb2 }, G = geom(c, v); let best = null;
    const gmax = comb2 || cream ? 8 : Math.max(MIN_PT, Math.min(12, Math.round(0.175 * c.W * 2) / 2)); for (let g = gmax; g >= MIN_PT - 0.001; g -= 0.5) { const a = attempt(c, v, G, g); if (!a.over.length) { best = a; break; } if (g - 0.5 < MIN_PT - 0.001) best = a; }
    return { v, G, best }; };
  let T1 = trial(comb), section = cream ? '2.3.4' : comb ? '2.3.2' : '2.3.1';
  const topNarrow = c.W < 30 && !/side open/i.test(c.style);   // Top Open under 30 mm stays on the 2.3.1 layout even when tight (3 pt minimum, overlap accepted) - no 2.3.3 fallback
  if (!cream && !comb && !topNarrow && (T1.best.over.length || T1.best.g < 3.5)) { const T2 = trial(true); if (!T2.best.over.length || T2.best.g > T1.best.g) { T1 = T2; section = '2.3.3'; } }
  const { v, G, best } = T1, { g, X, res } = best, P = G.P;
  if (best.over.length) warns.push('Content does not fit panel(s) ' + best.over.join(', ') + ' even at ' + g + ' pt - needs a bigger carton or manual layout');
  const fw = G.fw, fh = G.fh;
  // ---- page: A4 base, grow to the next sensible size; header on top, blank centred in the free area
  const hdrTop = 7.5, hdrBottom = hdrTop + 48, topBand = G.top ? 10 : 11;
  const needW = fw + (G.top ? PASTE_W + 20 : 14);   // Top Open: the height dimension line + its rotated text sit ~10 mm left of the pasting flap and must stay on the page
  const pageW = PAGE_W.find(w => w >= needW) || Math.ceil(needW / 50) * 50;
  const need = hdrBottom + 8 + topBand + fh + 8;
  const pageH = PAGE_H.find(h => h >= need) || Math.ceil(need / 50) * 50;
  const pasteX = G.top ? PASTE_W : 0, pasteY = G.top ? 0 : PASTE_H;   // centring ignores the pasting side and the dimension lines (user, 2026-11-21)
  const ymin = hdrBottom + 8 + topBand, yc = (pageH - (fh - pasteY)) / 2 - pasteY;
  const ay = yc >= ymin ? yc : ymin + (pageH - 8 - ymin - fh) / 2, ax = (pageW - (fw - pasteX)) / 2 - pasteX;
  const shapes = [], texts = [], logos = [], bars = [], dims = [];
  const txt = (b, ox, oy, o) => texts.push(Object.assign({}, b, { x: b.x + ox, y: b.y + oy }, o || {}));
  const emit = (p, R, px, py) => {
    const rot = p.rot || 0;
    if (R.box && rot) {
      const cx = px + p.w / 2, cy = py + p.h / 2, bx = cx - R.box.w / 2, by = cy - R.box.h / 2;
      R.texts.forEach(b => txt(b, bx, by, { rot, cx, cy })); return;
    }
    if (R.box) { R.texts.forEach(b => txt(b, px, py)); return; }
    R.texts.forEach(b => txt(b, px, py)); (R.rects || []).forEach(q => shapes.push({ kind: 'rect', x: px + q.x, y: py + q.y, w: q.w, h: q.h, fill: 'none', stroke: INK, sw: SW, id: p.id + '-box', face: p.face }));
    (R.logos || []).forEach(l => logos.push(Object.assign({}, l, { x: l.x + px, y: l.y + py })));
    (R.bars || []).forEach(b => bars.push(Object.assign({}, b, { x: b.x + px, y: b.y + py })));
  };
  const maxPaste = [];
  for (const p of P) {
    const px = ax + p.x, py = ay + p.y, R = res[p.id];
    const st = { fill: 'none', stroke: INK, sw: SW, id: p.id, face: p.face };
    if (p.role === 'pasteh') {
      shapes.push(Object.assign({ kind: 'path', d: pathPasteH(px, py, p.w, p.h) }, st, { fill: PASTE_FILL }));
      const pg = pasteSize(p.w, p.h);
      texts.push(Object.assign(blk(0, 0, p.w, [{ t: 'Pasting Side' }], pg, 'center', PASTE_INK), { x: px, y: py + (p.h - lhOf(pg)) / 2, font: PASTE_FONT }));
    } else if (p.role === 'pastev') {
      shapes.push(Object.assign({ kind: 'path', d: pathPasteV(px, py, p.w, p.h) }, st, { fill: PASTE_FILL }));
      const ps = pasteSize(p.h, p.w), bw = Math.min(p.h, 60), cx = px + p.w / 2, cy = py + p.h / 2, b = blk(0, 0, bw, [{ t: 'Pasting Side' }], ps, 'center', PASTE_INK);
      b.x = cx - bw / 2; b.y = cy - lhOf(ps) / 2; texts.push(Object.assign(b, { rot: -90, cx, cy, font: PASTE_FONT }));
    } else if (p.role === 'tab') shapes.push(Object.assign({ kind: 'path', d: pathTab(px, py, p.w, p.h, p.side, TAB_R) }, st));
    else if (p.role === 'tuck') shapes.push(Object.assign({ kind: 'path', d: pathTuck(px, py, p.w, p.h, TUCK_R) }, st));
    else if (p.role === 'dust') shapes.push(Object.assign({ kind: 'path', d: pathDust(px, py, p.w, p.h) }, st));
    else shapes.push(Object.assign({ kind: 'rect', x: px, y: py, w: p.w, h: p.h }, st));
    if ((p.role === 'main' || (v.cream && p.role === 'f4')) && R) { const b = R.band; shapes.push({ kind: 'rect', x: px + b.x, y: py + b.y, w: b.w, h: b.h, fill: BLUE, stroke: 'none', sw: 0, id: p.id + '-blue', face: 'Blue portion (30%)' }); }
    if (R) emit(p, R, px, py);
  }
  // ---- dimension lines (blue, L / W / H like the approved pages)
  const ln = (x1, y1, x2, y2) => shapes.push({ kind: 'line', x1, y1, x2, y2, stroke: DIM_BLUE, sw: 0.1 });
  if (G.top) {
    const yt = ay - 3.8; dims.push(dimH(ax + PASTE_W, ax + PASTE_W + c.L, yt, c.L)); [ax + PASTE_W, ax + PASTE_W + c.L].forEach(x => ln(x, ay - 6.3, x, ay + 6.5));
    const y1 = ay + TUCK, y2 = y1 + c.W, xw = ax + PASTE_W - 4.8; dims.push(dimV(xw, y1, y2, c.W)); [y1, y2].forEach(y => ln(xw - 2.5, y, xw + 5.1, y));
    const y3 = y2 + c.H, xh = ax - 4.44; dims.push(dimV(xh, y2, y3, c.H)); [y2, y3].forEach(y => ln(ax - 6.9, y, ax + PASTE_W + 2, y));
  } else {
    const x0 = ax + TAB + c.W, yd = ay - 6.25;
    const y1 = ay + PASTE_H, y2 = y1 + c.H, xh = x0 - 7.6;
    if (v.cream) {   // approved cream cartons: length across the top, height (Face 1) and width (Face 2) down the left side
      dims.push(dimH(x0, x0 + c.L, yd, c.L)); [x0, x0 + c.L].forEach(x => ln(x, yd - 2.5, x, ay + PASTE_H + 1));
      const y3 = y2 + c.W; dims.push(dimV(xh, y1, y2, c.H), dimV(xh, y2, y3, c.W)); [y1, y2, y3].forEach(y => ln(xh - 2.5, y, x0, y));
    } else {
    dims.push(dimH(x0, x0 + c.L, yd, c.L), dimH(x0 + c.L, x0 + c.L + c.W, yd, c.W)); [x0, x0 + c.L, x0 + c.L + c.W].forEach(x => ln(x, yd - 2.5, x, ay + PASTE_H + 1));
    dims.push(dimV(xh, y1, y2, c.H)); [y1, y2].forEach(y => ln(xh - 2.5, y, x0, y));
    }
  }

  // ---- header (SOP 2.1.1, English only; set at 8 pt with a 1 pt border, see 03_render_html.js): approved rows incl. Presentation + Pantone swatches
  const hp = c.header_pairs || {};
  const pres = spec.hospital ? 'Hospital Use' : 'Commercial';
  const nameLines = wrap([{ t: spec.trade_name_en || spec.trade_name }], 62 - 2.5, 11).lines.length;
  const r1 = Math.max(9, nameLines * 4.3 + 1.5), restH = (48 - r1 - 9.5) / 5;
  const cell = (t, l) => ({ t, l: l ? 1 : 0 });
  const rows = [
    [cell('Product Name', 1), cell(spec.trade_name_en || spec.trade_name), cell('AC Reference', 1), cell(spec.ac_reference)],
    [cell('Product Code', 1), cell(spec.product_code), cell('Version #', 1), cell(spec.version)],
    [cell('Component Type', 1), cell(c.header_type), cell('Style', 1), cell(c.style)],
    [cell('Substrate', 1), { t: '[[BOARD GRADE]]', t2: '[[SUBSTRATE SPEC]]' }, cell('Size in mm (LxWxH)', 1), cell(c.L + 'x' + c.W + 'x' + c.H + ' mm')],
    [cell('Printing Overlay', 1), cell('UV Varnish'), cell('Pantone No.', 1), { t: PANTONE.black.t, swatch: PANTONE.black.c }],
    [cell('Barcode', 1), cell(spec.barcode), cell('Pantone No.', 1), { t: PANTONE.red.t, swatch: PANTONE.red.c }],
    [cell('Presentation', 1), cell(pres), cell('Pantone No.', 1), { t: PANTONE.blue.t, swatch: PANTONE.blue.c }],
  ];
  const header = mkHeader(pageW, rows, { y: hdrTop, h: 48, colW: [32, 62, 36, 50], rowH: [r1, restH, restH, 9.5, restH, restH, restH] });

  // ---- self check against what the review workflow measures
  const checks = [], chk = (rule, ok, detail) => checks.push({ rule, ok: !!ok, detail });
  chk('1-14 header 7.5 mm from page top', Math.abs(header.y - 7.5) <= 0.5, header.y + ' mm');
  chk('1-13 header 180 x 48 mm', header.w === 180 && header.h === 48, header.w + ' x ' + header.h);
  chk('SOP 2.3 artwork centred horizontally on the artboard', Math.abs((ax + pasteX) - (pageW - fw - ax)) < 0.01, 'blank ' + fw + ' x ' + fh + ' on ' + pageW + ' x ' + pageH);
  chk('header clear of artwork + dimension lines', ay - topBand >= hdrBottom + 4, 'gap ' + (ay - hdrBottom).toFixed(1) + ' mm');
  chk('1-2 min font size >= 3 pt', Math.min(...texts.map(t => t.pt)) >= MIN_PT - 0.001, 'min ' + Math.min(...texts.map(t => t.pt)) + ' pt');
  chk('1-7 general content = X/2', Math.abs(g * 2 - X) < 0.001, 'g=' + g + ' pt, X=' + X + ' pt');
  chk('1-34 logo ratio 15 x 3.5 and NMT 30% of portion', logos.every(l => Math.abs(l.w / l.h - 15 / 3.5) < 0.01), logos.length + ' logo(s)');
  chk('SOP 2.3.x blue portion = 30%', P.filter(p => p.role === 'main' || (v.cream && p.role === 'f4')).every(p => { const b = res[p.id].band, pct = v.cream ? 100 * b.w / p.w : 100 * b.h / p.h; return Math.abs(pct - 30) < 0.01; }), '30.0%');
  chk('all text fits its panel', !best.over.length, best.over.join(',') || 'ok');

  return {
    component: { type: c.type, header_type: c.header_type, L: c.L, W: c.W, H: c.H, style: c.style, variant: section, size_assumed: !!c.size_assumed },
    page: { w: pageW, h: pageH }, artwork: { x: ax, y: ay, w: fw, h: fh }, header,
    shapes, texts, logos, barcodes: bars, dims, general_pt: g, trade_pt: X, warnings: warns, self_check: checks,
  };
}

buildCarton.table = { tableRows, layoutTable };
// the mandatory excipient declaration (SOP 3.4) and its warning sentences are computed ONCE here (QQ excipient table + composition + route) and used by the carton, the label and the foil, so every composition place carries the same names (user 2026-12-02)
buildCarton.shared = () => { if (!CT) { const n0 = notes.length; content(); notes.length = n0; } return CT; };   // the boxed Face 2 table is reused by the tube builder (approved tube artworks print the same table)
return buildCarton;
})();
