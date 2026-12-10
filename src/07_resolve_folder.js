// Node 7 — Resolve Folder: the WorkDrive folder the artwork file goes to = the id in the record's art folder URL (sent in the webhook as art_folder_id / art_creation.art_folder_url).
const r = $input.first().json;
const body = ($('Webhook').first().json.body) || {};
const fromUrl = s => (String(s || '').match(/folder\/([A-Za-z0-9]+)/) || [])[1] || '';
const folder_id = String(body.art_folder_id || '').trim() || fromUrl((body.art_creation || {}).art_folder_url) || fromUrl(body.art_folder_url);
return [{ json: Object.assign({}, r, { folder_id }) }];
