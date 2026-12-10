// lib/common.js - constants, text metrics (Calibri widths), wrap and positioned text blocks. Shared by every builder.
const PT = 25.4 / 72;                       // 1 pt in mm
const INK = '#1a1918', BLUE = '#008ccc', GREY = '#929497';
const LINE_H = 1.2;                         // line pitch (x font size) for non-insert artwork
const MIN_PT = 3;                           // SOP 1.1.3 cartons
const PAD = 1.5;                            // inner margin of a panel, mm
const SW = 0.5 * PT;                        // 0.5 pt layout border (SOP 1.1.5), mm

// ---------- text metrics (Calibri advance widths, em) -----------------------------------
const W_NARROW = { i: .229, l: .229, j: .239, '.': .252, ',': .250, ':': .267, ';': .267, '!': .326, '|': .46, "'": .221, '"': .401 };
function em(ch) {
  if (ch === ' ') return .226;
  if (W_NARROW[ch] !== undefined) return W_NARROW[ch];
  if (/[0-9]/.test(ch)) return .507;
  if (/[A-ZÁÉÍÓÚÑÜ]/.test(ch)) return ch === 'I' ? .252 : (ch === 'M' ? .855 : (ch === 'W' ? .89 : (/[BEFLPSTZ]/.test(ch) ? .5 : .6)));
  if (ch === 'm') return .799; if (ch === 'w') return .715; if (/[frt]/.test(ch)) return .33;
  if (/[()\[\]]/.test(ch)) return .303; if (ch === '-') return .306; if (ch === '/') return .386;
  if (ch === '%') return .715; if (ch === '+' || ch === '=') return .498; if (ch === '°') return .401;
  return .48;
}
const tw = (str, pt, bold) => { let e = 0; for (const c of str) e += em(c); return e * pt * PT * (bold ? 1.04 : 1); };

// runs = [{t, b}] ; returns {lines:[[{t,b}]], tooWide}
function wrapRuns(runs, maxW, pt) {
  const words = [];
  for (const r of runs) for (const w of String(r.t).split(/(\s+)/)) { if (w === '') continue; words.push({ t: w, b: !!r.b, sp: /^\s+$/.test(w) }); }
  for (let i = words.length - 3; i >= 0; i--) { const a = words[i], s = words[i + 1], u = words[i + 2]; if (!a.sp && s.sp && !u.sp && /^[(]?[0-9]+(?:[.,][0-9]+)?$/.test(a.t) && /^(?:mg|g|mcg|µg|ml|mL|UI|IU|%)[).,;:]*$/.test(u.t)) words.splice(i, 3, { t: a.t + ' ' + u.t, b: a.b, sp: false }); }   // a quantity never breaks between the number and its unit
  const lines = []; let cur = [], curW = 0, tooWide = false;
  const flush = () => { while (cur.length && cur[cur.length - 1].sp) cur.pop(); if (cur.length) lines.push(cur); cur = []; curW = 0; };
  for (const w of words) {
    if (w.sp) { if (cur.length) { cur.push(w); curW += tw(' ', pt, false); } continue; }
    const ww = tw(w.t, pt, w.b);
    if (curW + ww > maxW + 0.01 && cur.length) flush();
    if (ww > maxW + 0.01) tooWide = true;
    cur.push(w); curW += ww;
  }
  flush();
  return { lines: lines.length ? lines : [[{ t: '', b: false }]], tooWide };
}
const lineW = (line, pt) => line.reduce((a, r) => a + tw(r.t, pt, r.b), 0);
const lhOf = pt => pt * LINE_H * PT;

// positioned text block (coordinates relative to its parent; parent offset added later)
function T(x, y, w, runs, pt, align, forcedLines) {
  const r = forcedLines ? { lines: forcedLines.map(t => [{ t, b: false }]), tooWide: forcedLines.some(t => tw(t, pt, false) > w + 0.01) } : wrapRuns(runs, w, pt);
  return { kind: 'text', x, y, w, h: r.lines.length * lhOf(pt), pt, align: align || 'left', lines: r.lines, tooWide: r.tooWide };
}

// ---------- shared helpers for builders ----------------------------------------------------------
const PANTONE = { black: { t: 'Pantone Black C', c: '#231f20' }, red: { t: 'Pantone 185 C', c: '#ea0629' }, blue: { t: 'Pantone Process Blue C', c: '#008ccc' } };
const RED = '#ea0629';     // Pantone 185 C - "USO HOSPITALARIO" / prescription line in approved artworks
const DIM_BLUE = '#1b75bc';
// Header table (SOP 2.1): English only, 180 mm wide, top edge 7.5 mm (may move within 7-8 mm when the artwork needs room).
// rows = [[{t, l:1(label), rs, cs, t2, swatch:'#hex'}]] ; opts {y, h, colW, rowH}
function mkHeader(pageW, rows, opts) {
  const o = opts || {};
  return { x: (pageW - 180) / 2, y: o.y === undefined ? 7.5 : o.y, w: 180, h: o.h || 48, colW: o.colW || [34, 62, 36, 48], rowH: o.rowH, rows };
}
// horizontal / vertical dimension line helpers -> push into model.dims
const dimH = (x1, x2, y, mm) => ({ x1, y1: y, x2, y2: y, label: mm.toFixed(2) + ' mm' });
const dimV = (x, y1, y2, mm) => ({ x1: x, y1, x2: x, y2, label: mm.toFixed(2) + ' mm' });
