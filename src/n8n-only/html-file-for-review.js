// n8n Code node: "HTML File For Review"
// HTML for the Artwork Review mapping workflow (ART_review): the same HTML that is converted to the PDF, as a file - plus the QQ and the PIL it was built from (as text files and text fields).
const j = $input.first().json, body = ($('Webhook').first().json.body) || {};
const file_name = String(j.file_name || 'artwork.pdf').replace(/\.pdf$/i, '') + '.html';
const bin = await this.helpers.prepareBinaryData(Buffer.from(String(j.html || ''), 'utf8'), file_name, 'text/html');
const docs = n => { try { return $(n).first().json.docs || []; } catch (e) { return []; } };
const pick = d => d.find(x => x && x.isPrimary && x.text) || d.find(x => x && x.text) || {};
const qq = pick(docs('Extract QQF Text')), pil = pick(docs('Extract PIL text'));
const stem = (n, f) => String(n || f).replace(/\.(docx|doc|pdf)$/i, '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 90);
const qqName = stem(qq.fileName, 'QQF') + '.txt', pilName = stem(pil.fileName, 'PIL') + '.txt';
const qqText = String(qq.text || ''), pilText = String(pil.text || '');
const binary = { data: bin, qq: await this.helpers.prepareBinaryData(Buffer.from(qqText || '(QQ not available)', 'utf8'), qqName, 'text/plain'), pil: await this.helpers.prepareBinaryData(Buffer.from(pilText || '(PIL not available)', 'utf8'), pilName, 'text/plain') };
return [{ json: { file_name, ac_reference: String(body.ac_reference || '').replace(/^AC/i, ''), record_id: String(body.record_id || ''), product_name: String(body.product_name || ''), product_code: String(body.product_code || ''), components: ((j.report && j.report.built) || []).map(b => b.type).join(', '),
  qq_text: qqText, qq_file_name: qq.fileName || '', pil_text: pilText, pil_file_name: pil.fileName || '', pil_language: body.pil_spanish_data_available ? 'es' : (body.pil_data_available ? 'en' : '') }, binary }];