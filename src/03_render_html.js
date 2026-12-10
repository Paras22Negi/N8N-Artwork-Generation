// Node 3 — Render HTML
// Draws the layout model. No layout decisions here. One page per component, all units mm.
// Vector shapes live in one inline <svg> (rect outlines, blue portion, barcode bars);
// every piece of text is live HTML text (never outlines) so a PDF keeps it editable.
const d = $input.first().json;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = v => (Math.round(v * 1000) / 1000);
const INK = '#1a1918';
const LOGO = __LOGO_JSON__;   // vector path from an approved PDF, native ratio 15 x 3.5 (injected by the build step)

// EAN-13 -> module string
function ean13(d13) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map(c => c.split('').map(x => x === '1' ? '0' : '1').join(''));
  const G = R.map(c => c.split('').reverse().join(''));
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  if (!/^\d{13}$/.test(d13)) return null;
  const dg = d13.split('').map(Number); const chk = (10 - (dg.slice(0, 12).reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0) % 10)) % 10;
  if (chk !== dg[12]) return { bad: true };
  let s = '101';
  for (let i = 0; i < 6; i++) s += (P[dg[0]][i] === 'L' ? L : G)[dg[i + 1]];
  s += '01010';
  for (let i = 0; i < 6; i++) s += R[dg[i + 7]];
  return { bits: s + '101' };
}

function pageHtml(m, idx) {
  const { page, header: h } = m;
  const out = [];
  out.push('<section class="pg" data-component="' + esc(m.component.type) + '" data-variant="' + esc(m.component.variant) + '" style="width:' + page.w + 'mm;height:' + page.h + 'mm">');
  // ---- vector layer
  out.push('<svg class="vec" xmlns="http://www.w3.org/2000/svg" width="' + page.w + 'mm" height="' + page.h + 'mm" viewBox="0 0 ' + page.w + ' ' + page.h + '">');
  const strokeAttr = s => (s.stroke && s.stroke !== 'none' ? ' stroke="' + s.stroke + '" stroke-width="' + n(s.sw || 0.1764) + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + ' stroke-linejoin="round"' : '');
  const meta = s => (s.id ? ' data-panel="' + esc(s.id) + '"' : '') + (s.face ? ' data-face="' + esc(s.face) + '"' : '');
  for (const s of m.shapes) {
    const k = s.kind || 'rect';
    if (k === 'path') out.push('<path' + meta(s) + ' d="' + s.d + '" fill="' + (s.fill || 'none') + '"' + strokeAttr(s) + '/>');
    else if (k === 'circle') out.push('<circle' + meta(s) + ' cx="' + n(s.cx) + '" cy="' + n(s.cy) + '" r="' + n(s.r) + '" fill="' + (s.fill || 'none') + '"' + strokeAttr(s) + '/>');
    else if (k === 'line') out.push('<line' + meta(s) + ' x1="' + n(s.x1) + '" y1="' + n(s.y1) + '" x2="' + n(s.x2) + '" y2="' + n(s.y2) + '"' + strokeAttr(Object.assign({ stroke: INK }, s)) + '/>');
    else out.push('<rect' + meta(s) + ' x="' + n(s.x) + '" y="' + n(s.y) + '" width="' + n(s.w) + '" height="' + n(s.h) + '" fill="' + (s.fill || 'none') + '"' + strokeAttr(s) + '/>');
  }
  // dimension lines (blue, arrow heads, label in a gap) - SOP reference drawings and every approved artwork have them
  const DIMC = '#1b75bc', dimTexts = [];
  for (const d of (m.dims || [])) {
    const dx = d.x2 - d.x1, dy = d.y2 - d.y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, vx = -uy, vy = ux;
    const A = Math.min(2.2, 0.1 * len), Wd = A * 0.41, labW = String(d.label).length * 1.9 + 3, gap = Math.min(len - 2 * A - 0.6, len * 0.6 < labW ? Math.max(len * 0.6, len - 2 * A - 0.6) : labW);   // short spans: smaller arrow heads, and the label (below) shrinks to the gap so it never touches an arrow
    const fs = Math.max(5, Math.min(9, (gap - 0.8) / (String(d.label).length * 0.3528 * 0.54)));
    const mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
    const seg = (ax, ay, bx, by) => '<line x1="' + n(ax) + '" y1="' + n(ay) + '" x2="' + n(bx) + '" y2="' + n(by) + '" stroke="' + DIMC + '" stroke-width="0.18"/>';
    out.push(seg(d.x1 + ux * A, d.y1 + uy * A, mx - ux * gap / 2, my - uy * gap / 2) + seg(mx + ux * gap / 2, my + uy * gap / 2, d.x2 - ux * A, d.y2 - uy * A));
    const arrow = (px, py, sx) => '<polygon points="' + [[px, py], [px + sx * ux * A + vx * Wd, py + sx * uy * A + vy * Wd], [px + sx * ux * A - vx * Wd, py + sx * uy * A - vy * Wd]].map(q => n(q[0]) + ',' + n(q[1])).join(' ') + '" fill="' + DIMC + '"/>';
    out.push(arrow(d.x1, d.y1, 1) + arrow(d.x2, d.y2, -1));
    dimTexts.push({ x: mx, y: my, label: d.label, fs, vertical: Math.abs(dy) > Math.abs(dx) });
  }
  const barNotes = [];
  for (const b of m.barcodes) {
    const e = ean13(b.digits);
    if (!e || e.bad) { barNotes.push(e && e.bad ? 'check digit of ' + b.digits + ' is wrong' : 'barcode "' + b.digits + '" is not 13 digits'); continue; }
    let i = 0; const g = [];
    while (i < e.bits.length) { if (e.bits[i] === '1') { let j = i; while (e.bits[j] === '1') j++; g.push('<rect x="' + n(b.ox + i * b.m) + '" y="' + n(b.oy) + '" width="' + n((j - i) * b.m) + '" height="' + n(b.bh) + '" fill="' + INK + '"/>'); i = j; } else i++; }
    out.push('<g data-barcode="' + esc(b.digits) + '">' + g.join('') + '</g>');
  }
  for (const l of m.logos) {
    const k = l.w / LOGO.w_mm;                       // one uniform factor: width drives height
    out.push('<path data-logo="ExamplePharma" transform="' + (l.rot ? 'rotate(' + n(l.rot) + ' ' + n(l.cx) + ' ' + n(l.cy) + ') ' : '') + 'translate(' + n(l.x) + ' ' + n(l.y) + ') scale(' + n(k) + ')" fill="' + (l.textColor || INK) + '" d="' + LOGO.path + '"/>');
  }
  // ---- header: one STROKED rectangle per cell (how the approved artworks draw it and what the review extractor needs) + live text on top
  const hdrTexts = [];
  {
    const cw = h.colW, nr = h.rows.length, rh = h.rowH && h.rowH.length === nr ? h.rowH : Array(nr).fill(h.h / nr);
    const xs = [h.x]; cw.forEach(w => xs.push(xs[xs.length - 1] + w));
    const ys = [h.y]; rh.forEach(v => ys.push(ys[ys.length - 1] + v));
    const used = rh.map(() => cw.map(() => false));
    // header weights: review queries 1-8 / 1-13 (and every approved artwork) use 8 pt text and a 1 pt border; a builder may override with header.pt / header.sw
    const HS = ' fill="none" stroke="' + INK + '" stroke-width="' + n(h.sw || 0.3528) + '"';
    out.push('<rect data-header="table" x="' + n(h.x) + '" y="' + n(h.y) + '" width="' + n(h.w) + '" height="' + n(h.h) + '"' + HS + '/>');
    h.rows.forEach((row, ri) => {
      let ci = 0;
      for (const c of row) {
        while (used[ri][ci]) ci++;
        const cs = c.cs || 1, rs = c.rs || 1;
        for (let a = 0; a < rs; a++) for (let b2 = 0; b2 < cs; b2++) if (used[ri + a]) used[ri + a][ci + b2] = true;
        const x = xs[ci], y = ys[ri], w = xs[ci + cs] - x, hh = ys[ri + rs] - y;
        out.push('<rect data-header="cell" x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(hh) + '"' + HS + '/>');
        if (c.swatch) out.push('<rect data-swatch="1" x="' + n(x + 1.2) + '" y="' + n(y + (hh - 4.2) / 2) + '" width="4.2" height="4.2" fill="' + c.swatch + '" stroke="' + INK + '" stroke-width="0.1764"/>');
        hdrTexts.push({ x, y, w, h: hh, c });
        ci += cs;
      }
    });
  }
  out.push('</svg>');
  for (const t of hdrTexts) {
    const c = t.c;
    out.push('<div class="hc" style="left:' + n(t.x) + 'mm;top:' + n(t.y) + 'mm;width:' + n(t.w) + 'mm;height:' + n(t.h) + 'mm;font-size:' + (h.pt || 8) + 'pt;padding-left:' + (c.swatch ? 6.4 : 1.2) + 'mm">' + '<span>' + esc(c.t) + (c.t2 ? '<br>' + esc(c.t2) : '') + '</span></div>');
  }
  for (const t of dimTexts) out.push('<div class="dim" style="left:' + n(t.x - 15) + 'mm;top:' + n(t.y - 2.2) + 'mm;width:30mm;height:4.4mm' + (t.fs < 9 ? ';font-size:' + n(t.fs) + 'pt' : '') + (t.vertical ? ';transform:rotate(-90deg)' : '') + '">' + esc(t.label) + '</div>');
  // ---- text
  for (const t of m.texts) {
    let st = 'left:' + n(t.x) + 'mm;top:' + n(t.y) + 'mm;width:' + n(t.w) + 'mm;height:' + n(t.h) + 'mm;font-size:' + t.pt + 'pt;text-align:' + t.align + (t.color ? ';color:' + t.color : '') + (t.font ? ';font-family:' + t.font : '');
    if (t.rot) st += ';transform-origin:' + n(t.cx - t.x) + 'mm ' + n(t.cy - t.y) + 'mm;transform:rotate(' + t.rot + 'deg)';
    out.push('<div class="t" style="' + st + '">' + t.lines.map(l => l.map(r => r.b ? '<b>' + esc(r.t) + '</b>' : esc(r.t)).join('')).join('<br>') + '</div>');
  }
  out.push('</section>');
  return { html: out.join('\n'), barNotes };
}

// barcode origin fix: barcodes carry panel-relative x/y -> already offset by place(); alias for renderer
for (const m of d.models) for (const b of m.barcodes) { b.ox = b.x; b.oy = b.y; }

const pages = d.models.map(pageHtml);
const sizes = d.models.map((m, i) => '@page p' + i + '{size:' + m.page.w + 'mm ' + m.page.h + 'mm;margin:0}.p' + i + '{page:p' + i + '}');
const css = `*{box-sizing:border-box;margin:0;padding:0}html,body{background:transparent}
body{font-family:Calibri,Arial,sans-serif;color:${INK}}   /* SOP 1.1.1 / review 1-1: Calibri only (Arial where the approved pages use it); no Carlito / Segoe UI stand-ins */
${sizes.join('\n')}
.pg{position:relative;overflow:hidden;page-break-after:always;break-after:page}
.pg:last-child{page-break-after:auto;break-after:auto}
.vec{position:absolute;left:0;top:0}
.t{position:absolute;white-space:nowrap;line-height:1.2;font-weight:400}.t b{font-weight:700}
.logo{position:absolute;display:flex;align-items:center;justify-content:center;font-weight:700;white-space:nowrap;line-height:1}
.hc{position:absolute;display:flex;align-items:center;padding-right:1mm;font-size:11pt;line-height:1.05;overflow:hidden}
.hdr{position:absolute;border-collapse:collapse;table-layout:fixed;font-size:11pt;line-height:1.05}
.hdr td{border:0.5pt solid ${INK};padding:0 1mm;vertical-align:middle;overflow:hidden}
.hdr td.lab{font-weight:400}
.hdr .sw{display:inline-block;width:4.2mm;height:4.2mm;margin-right:2mm;vertical-align:middle}
.dim{position:absolute;display:flex;align-items:center;justify-content:center;font-family:Arial,Helvetica,sans-serif;font-size:9pt;color:#1b75bc;white-space:nowrap;line-height:1}`;
const pagesWithClass = pages.map((p, i) => p.html.replace('<section class="pg"', '<section class="pg p' + i + '"'));
const html = '<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8"><title>' + esc(d.spec.trade_name + ' - ' + d.spec.ac_text) + '</title><style>' + css + '</style></head><body>\n' + pagesWithClass.join('\n') + '\n</body></html>';

const issues = [...d.warnings, ...pages.flatMap(p => p.barNotes)];
return [{
  json: {
    ac_text: d.spec.ac_text, trade_name: d.spec.trade_name, pages: d.models.length, html,
    file_name: d.spec.ac_text + '_' + d.spec.trade_name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').slice(0, 40) + '_cartons.html',
    report: {
      built: d.models.map(m => ({ type: m.component.type, variant: m.component.variant, size: m.component.L + 'x' + m.component.W + 'x' + m.component.H, style: m.component.style, size_assumed: !!m.component.size_assumed, general_pt: m.general_pt, trade_pt: m.trade_pt, self_check: m.self_check, warnings: m.warnings })),
      skipped: d.skipped, assumptions: d.assumptions, warnings: issues, notes: d.notes,
    },
  },
}];
