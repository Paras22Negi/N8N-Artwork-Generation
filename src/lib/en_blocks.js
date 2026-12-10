// lib/en_blocks.js - positioned text blocks (<div class="t">) of the finished artwork HTML, as translation UNITS, and the English re-fit.
// Needs lib/common.js (tw, wrapRuns, lineW). Used by node 13 (Prep EN Translation) and node 14 (Apply EN Translation).
// Why: the Spanish line breaks are computed for the Spanish words. Translating line by line lets the AI move words between lines,
// and a longer English phrase overflows its box. So every block is translated as ONE unit, then wrapped again for the same box;
// if it does not fit, the font is made smaller (never below 75 % of the Spanish size) before the block is allowed to overflow.
const EN_DIV_SPLIT = /(<div class="t" style="[^"]*">[\s\S]*?<\/div>)/;
const enDec = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const enEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const HARD = ' ¶ ';                       // marks a hard line break inside a unit
function enParseDiv(html) {
  const m = html.match(/^<div class="t" style="([^"]*)">([\s\S]*)<\/div>$/);
  if (!m) return null;
  const style = m[1], inner = m[2];
  if (/<(?!\/?b>|br\s*\/?>)/i.test(inner)) return null;   // anything but bold and line breaks: leave to the plain text pass
  const num = k => { const x = style.match(new RegExp('(?:^|;)' + k + ':(-?[0-9.]+)')); return x ? +x[1] : null; };
  const w = num('width'), pt = num('font-size');
  if (!w || !pt) return null;
  const lines = inner.split(/<br\s*\/?>/i).map(l => { const runs = []; l.replace(/<b>([\s\S]*?)<\/b>|([^<]+)/g, (a, b, p) => { if (b !== undefined) runs.push({ t: enDec(b), b: true }); else if (p) runs.push({ t: enDec(p), b: false }); return a; }); return runs; });
  const plain = r => r.map(x => x.t).join('');
  // a break is a WRAP when the first word of the next line would not have fitted on this line; otherwise it is a deliberate (hard) break
  let wrapLike = lines.length > 1;
  for (let i = 0; i < lines.length - 1 && wrapLike; i++) { const nw = (plain(lines[i + 1]).trim().split(/\s+/)[0]) || ''; if (lineW(lines[i], pt) + tw(' ' + nw, pt, false) <= w + 0.01) wrapLike = false; }
  const kind = lines.length === 1 ? 'one' : (wrapLike ? 'para' : 'hard');
  const unitLine = l => l.map(r => r.b ? '<b>' + r.t + '</b>' : r.t).join('');
  const unit = (kind === 'hard' ? lines.map(unitLine).join(HARD) : lines.map(unitLine).join(' ')).replace(/<\/b>(\s*)<b>/g, '$1').replace(/\s+/g, ' ').trim();
  return { style, w, pt, lines, kind, unit };
}
// English text (with <b> markup) -> runs
function enRuns(s) { const runs = []; String(s).replace(/<b>([\s\S]*?)<\/b>|([^<]+)/g, (a, b, p) => { if (b !== undefined) runs.push({ t: b, b: true }); else if (p) runs.push({ t: p, b: false }); return a; }); return runs; }
// re-fit: returns {html, shrunk, overflow}
function enFit(d, en) {
  const floor = Math.max(4, d.pt * 0.75), STEP = 0.1;
  let segs = null;
  if (d.kind === 'hard') { segs = String(en).split(/\s*¶\s*/); if (segs.length !== d.lines.length) segs = null; }
  let pt = d.pt, lines, overflow = false;
  const maxLines = d.kind === 'para' || d.kind === 'one' || !segs ? d.lines.length : 1;
  for (; ; pt = Math.round((pt - STEP) * 100) / 100) {
    if (segs) { lines = segs.map(t => enRuns(t)); if (lines.every(l => lineW(l, pt) <= d.w + 0.01)) break; }
    else if (d.kind === 'one') { lines = [enRuns(en)]; if (lineW(lines[0], pt) <= d.w + 0.01) break; }
    else { const r = wrapRuns(enRuns(en), d.w, pt); lines = r.lines; if (lines.length <= maxLines && !r.tooWide) break; }
    if (pt - STEP < floor - 1e-9) { pt = floor; if (segs) lines = segs.map(t => enRuns(t)); else if (d.kind === 'one') lines = [enRuns(en)]; else lines = wrapRuns(enRuns(en), d.w, pt).lines; overflow = true; break; }
  }
  const merge = l => l.reduce((o, r) => { const z = o[o.length - 1]; if (z && z.b === !!r.b) z.t += r.t; else o.push({ t: r.t, b: !!r.b }); return o; }, []);
  const body = lines.map(l => merge(l).map(r => r.b ? '<b>' + enEsc(r.t) + '</b>' : enEsc(r.t)).join('').replace(/\s+$/, '')).join('<br>');
  return { body, pt, shrunk: pt < d.pt - 1e-9, overflow };
}
