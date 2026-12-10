// Node 15 — Check EN PDF: the English copy is uploaded only when it is complete and has the same page count as the Spanish artwork.
const models = ($('Build Layout Model').first().json.models) || [];
const nm = $('Apply EN Translation').first().json;
const item = $input.first(), bin = item.binary && item.binary.pdf;
const res = { ok: false, reason: '', file_name: nm.file_name, folder_id: nm.folder_id, skip: nm.skip };
if (!nm.en_ok) res.reason = 'English translation not available: ' + nm.en_error;
else if (!bin) res.reason = 'no PDF came back from the render service';
else {
  bin.fileName = nm.file_name;
  const txt = (await this.helpers.getBinaryDataBuffer(0, 'pdf')).toString('latin1');
  const pages = (txt.match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (!/%%EOF\s*$/.test(txt.slice(-64))) res.reason = 'English PDF is truncated';
  else if (pages !== models.length) res.reason = 'English PDF has ' + pages + ' page(s), expected ' + models.length;
  else res.ok = true;
}
return [{ json: res, binary: res.ok ? { pdf: bin } : undefined }];
