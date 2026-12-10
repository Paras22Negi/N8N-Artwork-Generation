//#include lib/common.js
//#include lib/en_blocks.js
//#include lib/sop_legends.js
// Node 14 — Apply EN Translation: put the English text back into the same HTML (layout unchanged). Insert pages stay as they are. A line the AI did not return stays Spanish and is counted.
const prep = $('Prep EN Translation').first().json;   // the first chunk item carries the full string list
const it = $('Name Artwork File').first().json;
const strings = prep.strings || [];
const all = $input.all().map(x => x.json || {});
const ai = all.find(x => x.error) || all[0] || {};
const content = all.map(x => String((((x.choices || [])[0] || {}).message || {}).content || '')).join('\n');
const map = new Map();
for (const ln of content.split(/\r?\n/)) { const m = ln.match(/^\s*\[(\d+)\]\s*(.*)$/); if (m && m[2].trim()) map.set(+m[1], m[2].trim()); }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tr = new Map(); let missing = 0;
let en_legend = 0;
strings.forEach((s, i) => { const lg = enLegend(s); if (lg) en_legend++; const e = lg || map.get(i + 1); if (e) tr.set(s, e); else missing++; });
const ok = tr.size > 0 && missing <= Math.ceil(strings.length * 0.1);
let html = String(it.html || '');
let en_shrunk = 0, en_overflow = [];
const fragRepl = part => part.replace(/>([^<>]+)</g, (whole, txt) => {
  const lead = txt.match(/^\s*/)[0], trail = txt.match(/\s*$/)[0], core = dec(txt.trim());
  return tr.has(core) ? '>' + lead + esc(tr.get(core)) + trail + '<' : whole;
});
if (ok) {
  const parts = html.split(/(<style[\s\S]*?<\/style>)/).flatMap(p => /^<style/.test(p) ? [p] : p.split(/(?=<section )/));
  html = parts.map(p => {
    if (/^<style/.test(p) || /^<section [^>]*data-component="Insert/i.test(p)) return p;
    return p.split(EN_DIV_SPLIT).map(seg => {
      const d = EN_DIV_SPLIT.test(seg) ? enParseDiv(seg) : null;
      if (!d) return fragRepl(seg);
      if (!tr.has(d.unit)) return seg;
      const f = enFit(d, tr.get(d.unit));
      if (f.shrunk) en_shrunk++;
      if (f.overflow) en_overflow.push(String(tr.get(d.unit)).replace(/<[^>]*>/g, '').slice(0, 40));
      const style = f.shrunk ? d.style.replace(/font-size:[0-9.]+pt/, 'font-size:' + f.pt + 'pt') : d.style;
      return '<div class="t" style="' + style + '">' + f.body + '</div>';
    }).join('');
  }).join('').replace(/<html lang="es"/i, '<html lang="en"');
}
const file_name = /_Spanish_/i.test(it.file_name || '') ? String(it.file_name).replace(/_Spanish_/i, '_ENG_') : String(it.file_name || 'artwork.pdf').replace(/\.pdf$/i, '_ENG.pdf');
return [{ json: Object.assign({}, it, { html, file_name, en_ok: ok, en_total: strings.length, en_missing: missing, en_shrunk, en_overflow, en_legend, en_error: ok ? '' : (ai.error ? String(ai.error.message || ai.error).slice(0, 200) : 'AI returned ' + tr.size + ' of ' + strings.length + ' lines') }) }];
