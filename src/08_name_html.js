// Node 8 — Name Artwork File: <Product name>_AC<ref>_<Spanish|English>_<Product code>.html (no version, so a re-run overwrites the same file in that record's own folder).
const r = $('Resolve Folder').first().json;
const body = ($('Webhook').first().json.body) || {};
let folder_id = r.folder_id || ''; try { const f = $('Folder From Record').first().json.folder_id; if (!folder_id && f) folder_id = f; } catch (e) {}
const langs = String(body.art_languages || (body.art_creation || {}).art_languages || '');
const lang = /english/i.test(langs) && !/spanish/i.test(langs) ? 'English' : 'Spanish';
const clean = s => String(s || '').replace(/[\/:*?"<>|%#&]+/g, '-').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^[_\-.]+|[_\-.]+$/g, '').slice(0, 110);
const file_name = clean(body.product_name || r.spec && r.spec.trade_name_en || 'artwork') + '_AC' + String(body.ac_reference || '').replace(/^AC/i, '') + '_' + lang + '_' + clean(body.product_code || '') + '.pdf';
return [{ json: Object.assign({}, r, { file_name, folder_id, skip: body.skip_upload === true }) }];
