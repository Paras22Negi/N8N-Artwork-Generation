// Node 11 — Check PDF (gate: only a complete, correctly sized PDF is uploaded): one page per component, every page the size the artwork model asked for, file complete.
const models = ($('Build Layout Model').first().json.models) || [];
const nm = $('Name Artwork File').first().json;
const item = $input.first(), bin = item.binary && item.binary.pdf;
if (bin) bin.fileName = nm.file_name;   // exact, sanitised name so a re-run overwrites the same file
const res = { ok: false, reason: '', pages: 0, file_name: bin ? bin.fileName : '' };
if (!bin) res.reason = 'no PDF came back from the render service';
else {
  const txt = (await this.helpers.getBinaryDataBuffer(0, 'pdf')).toString('latin1');
  const boxes = [...txt.matchAll(/\/MediaBox\s*\[\s*([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)\s*\]/g)].map(m => [(+m[3] - +m[1]) * 0.352778, (+m[4] - +m[2]) * 0.352778]);
  res.pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
  res.sizes_mm = boxes.map(b => Math.round(b[0]) + 'x' + Math.round(b[1]));
  res.fonts = [...new Set([...txt.matchAll(/\/BaseFont\s*\/(?:[A-Z]{6}\+)?([A-Za-z0-9\-]+)/g)].map(m => m[1]))];
  if (!/%%EOF\s*$/.test(txt.slice(-64))) res.reason = 'PDF is truncated (no %%EOF trailer)';
  else if (res.pages !== models.length) res.reason = 'PDF has ' + res.pages + ' page(s), the artwork has ' + models.length + ' component(s)';
  else {
    const bad = []; models.forEach((m, i) => { const b = boxes[i]; if (!b || Math.abs(b[0] - m.page.w) > 1.5 || Math.abs(b[1] - m.page.h) > 1.5) bad.push((m.component && m.component.type || 'page ' + (i + 1)) + ' expected ' + Math.round(m.page.w) + 'x' + Math.round(m.page.h) + ' got ' + (b ? Math.round(b[0]) + 'x' + Math.round(b[1]) : 'none')); });
    if (bad.length) res.reason = 'page sizes differ: ' + bad.join('; '); else res.ok = true;
  }
}
res.folder_id = nm.folder_id; res.skip = nm.skip;
return [{ json: res, binary: item.binary }];
