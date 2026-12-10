// Node 9 — Folder From Record: the webhook carried no folder id, so read it from the Art Creation record (Art Folder ID / Art Folder URL).
const j = $input.first().json || {};
const rec = Array.isArray(j.data) ? j.data[0] : j.data || {};
const text = JSON.stringify(rec || {});
const id = String(rec.Art_Folder_ID || '').trim() || ((text.match(/workdrive\.zoho\.[a-z.]+\/folder\/([A-Za-z0-9]+)/) || [])[1] || '');
return [{ json: { folder_id: id } }];
