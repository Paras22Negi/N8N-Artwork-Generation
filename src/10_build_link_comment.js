// Node 10 — Build Link Comment: text + link for the record's Comments subform (rows of Comment_Master, lookup Art_Creation_ID).
const body = ($('Webhook').first().json.body) || {};
const up = $('Upload PDF to WorkDrive').first().json || {};   // (the previous node is the token lookup)
const att = ((up.data || [{}])[0] || {}).attributes || {};
if (!att.Permalink) throw new Error('WorkDrive upload returned no link: ' + JSON.stringify(up).slice(0, 300));
const rep = ($('Render HTML').first().json || {}).report || {};
const NL = String.fromCharCode(10);
const built = (rep.built || []).map(b => b.type).join(', ');
const pilErr = (rep.warnings || []).filter(w => /PIL ERROR/.test(w)).map(w => '- ' + w.replace(/^PIL ERROR \(fix the PIL\): /, '').slice(0, 300));
const fails = (rep.built || []).filter(b => (b.self_check || []).some(c => !c.ok)).map(b => b.type);
let en = {}; try { en = ((($('Upload EN PDF to WorkDrive').first().json.data || [{}])[0]) || {}).attributes || {}; } catch (e) {}
let enMsg = ''; try { const ap = $('Apply EN Translation').first().json; const ck = $('Check EN PDF').first().json; if (!en.Permalink) enMsg = 'English version NOT created: ' + String((ck && ck.reason) || (ap && ap.en_error) || 'unknown'); else if (ap && ap.en_missing) enMsg = 'English version: ' + ap.en_missing + ' of ' + ap.en_total + ' text lines were left in Spanish'; } catch (e) {}
const lines = ['ARTWORK CREATED (PDF) - ' + (att.FileName || '')];
if (en.Permalink) lines.push('English version (ENG) PDF is in the AI Creation ENG field: ' + (en.FileName || ''));
try { const ap = $('Apply EN Translation').first().json; if (en.Permalink && ap && ap.en_overflow && ap.en_overflow.length) enMsg = (enMsg ? enMsg + '; ' : 'English version: ') + ap.en_overflow.length + ' text block(s) did not fit the Spanish layout even at a smaller size (check the ENG PDF)'; } catch (e) {}
if (enMsg) lines.push(enMsg);
lines.push('Components: ' + built);
if (fails.length) lines.push('Layout checks failed on: ' + fails.join(', '));
const assumed = (rep.built || []).filter(b => b.size_assumed).map(b => '- ' + b.type + ': ' + String(b.size).replace(/x(null|undefined|)$/, '').replace(/xnull/g, '') + ' mm');
if (assumed.length) lines.push('SIZES ESTIMATED (not in the request - send them in the component row and re-create):', ...assumed);
if (pilErr.length) lines.push('PIL ERRORS (fix the PIL, then re-create):', ...pilErr);
return [{ json: { record_id: String(body.record_id || ''), reference: 'AC' + String(body.ac_reference || '') + 'V.' + String((body.art_creation || {}).version || body.version || ''), comments: lines.join(NL).slice(0, 8000), url: att.Permalink, name: att.FileName || 'Artwork PDF', en_url: en.Permalink || '', en_name: en.FileName || 'Artwork ENG PDF' } }];
