// Node 0 — Resolve From Artwork
// Until the full webhook exists, anything the webhook/records do not carry (carton size, style, component set,
// foil repeat/zone, insert size) is read from the EXISTING artwork: the review workflow's extractor output for
// body.art_pdf_download_url. If there is no artwork (or the extractor failed) this passes the body through and
// records why, so the next node falls back to flagged placeholders.
const getAll = name => { try { return $(name).all().map(i => i.json || {}); } catch (e) { return []; } };
const ex = (getAll('Extract PDF Metadata')[0]) || ($input.first().json || {});
let body = {};
try { body = $('Webhook').first().json.body || {}; } catch (e) { body = ($input.first().json || {}).body || {}; }
const notes = [];
const nums = t => (String(t || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);

const pageKeys = Object.keys(ex).filter(k => /^page\d+$/.test(k)).sort((a, b) => +a.slice(4) - +b.slice(4));
// ---- PIL (Spanish insert source) and QQ docs, extracted by the same docx extractor the review uses
const docsOf = name => [].concat(...getAll(name).map(i => (i && i.docs) || []));
const pilDocs = docsOf('Extract PIL text'), qqDocs = docsOf('Extract QQF Text');
const pilLines = (pilDocs[0] && pilDocs[0].text ? String(pilDocs[0].text).split('\n') : [])
  .flatMap(l => {
    const isRow = /^\[\d+\]\s+TABLE_ROW:/.test(l);
    let t = l.replace(/^\[\d+\]\s+(?:PARAGRAPH|TABLE_ROW|TABLE_HEADER):\s*/, '').replace(/\[\u00d7\d+\]/g, '').trim();
    if (!isRow) return [t];
    t = t.replace(/^[|\s]+/, '').replace(/\s*\|\s*$/, '');   // Word list / table rows of the PIL: no "=" or "|" artefacts in the insert
    let c0 = '', rest = t;
    if (t.startsWith('= ')) rest = t.slice(2); else { const i = t.indexOf(' = '); if (i < 0) return [t]; c0 = t.slice(0, i).trim(); rest = t.slice(i + 3); }
    const cells = rest.split(/\s+\|\s+/).map(x => x.replace(/^[-\u2013]\s*$/, '').trim()).filter(Boolean);
    if (!c0 || /^[-\u2013\u2022\u25cf]$/.test(c0)) return cells;                       // list rows: every cell is its own line
    return [c0 + (cells.length ? ' \u2013 ' + cells.join(' \u2013 ') : '')];            // data rows: cells joined with a dash
  }).map(l => l.trim()).filter(l => l && !/^\[IMAGE:/.test(l));
const pil = { pil_text: pilLines.join('\n'), pil_language: body.pil_spanish_data_available ? 'es' : (body.pil_data_available ? 'en' : ''), file: pilDocs[0] ? pilDocs[0].fileName : '' };
const qqf = { docs: qqDocs };
if (!pil.pil_text) notes.push('No PIL text extracted (pil_spanish_download_url missing or download/extract failed)');
if (!qqDocs.length) notes.push('No QQ text extracted');
if (!pageKeys.length) {
  notes.push('No usable extractor output (' + (ex.error ? String(ex.error.message || ex.error).slice(0, 120) : 'no artwork PDF in the webhook or extractor unavailable') + ') - falling back to placeholders');
  return [{ json: { body, artwork: null, pil, qqf, resolve_notes: notes } }];
}

const STYLE = [[/side\s*open.*side\s*open/i, 'Side Open - Side Open'], [/top\s*open.*bottom\s*lock/i, 'Top Open - Bottom Lock'],
  [/top\s*open.*bottom\s*paste/i, 'Top Open - Bottom Paste'], [/side\s*open.*bottom\s*paste/i, 'Side Open - Bottom Paste'],
  [/side\s*open.*bottom\s*lock/i, 'Side Open - Bottom Lock']];
const normStyle = s => { for (const [re, v] of STYLE) if (re.test(s || '')) return v; return ''; };

// route already printed on the existing artwork (SOP 3.3 phrase) - last-resort source for the route
let artRoute = '';
for (const k of pageKeys) {
  const t = String(ex[k].body_text_all || ex[k].body_text || '');
  const m = t.match(/Para uso (I\.M\.\/I\.V\.|I\.V\.|I\.M\.|oral|t[óo]pico|oft[áa]lmico|[óo]tico|nasal|por inhalaci[óo]n|transd[ée]rmico|vaginal|rectal)/i);
  if (m) { artRoute = 'Para uso ' + m[1]; break; }
}
// container volume already printed on the existing artwork (a line that is just "<number> ml") - fallback when the trade code has no ml package
let artVol = '';
for (const k of pageKeys) {
  // the extractor joins the page text with spaces: the volume is the "<n> ml" printed right after the route phrase ("... Para uso I.V. 10 ml")
  const t = String(ex[k].body_text_all || ex[k].body_text || '');
  const m = t.match(/Para uso\s+\S+(?:\s+\S+)?\s+(\d+(?:[.,]\d+)?)\s*ml\b/i);
  if (m) { artVol = m[1].replace(',', '.') + ' ml'; break; }
}
const comps = []; let insertNo = 0;
for (const k of pageKeys) {
  const p = ex[k], rp = (ex.reconstructed || {})[k] || {}, h = rp.header || {};
  if (p.page_kind !== 'component') continue;
  const pairs = {}; (h.pairs || []).forEach(q => {
    const v = q.value && q.value.text ? String(q.value.text).trim() : '', lab = q.label && q.label.text ? String(q.label.text) : '';
    pairs[q.canonical] = v;
    if (/\(W\)/i.test(lab)) pairs.size_w = v;          // labels carry two "dimension" cells: Size (W) and Size (H)
    if (/\(H\)/i.test(lab)) pairs.size_h = v;
  });
  let type = (pairs.component_type || '').replace(/\s+/g, ' ').trim();
  if (/^insert$/i.test(type)) type = 'Insert Page ' + (++insertNo);
  else if (/sticker label|^label$/i.test(type)) type = 'Label';
  const n = nums(pairs.dimension);
  const c = { page: k, type, style: normStyle(pairs.style) || pairs.style || '', size_text: pairs.dimension || '', substrate: pairs.substrate || '',
    page_mm: p.page_dimensions ? { w: p.page_dimensions.width_mm, h: p.page_dimensions.height_mm } : null, pairs };
  if (/Carton/.test(type) && n.length >= 3) c.size_mm = { L: n[0], W: n[1], H: n[2] };
  else if (/^Insert/.test(type) && n.length >= 2) c.size_mm = { L: n[0], W: n[1] };
  else if (type === 'Label' && (pairs.size_w || pairs.size_h)) c.size_mm = { W: nums(pairs.size_w)[0] || null, H: nums(pairs.size_h)[0] || null };
  else if (n.length) c.size_mm = { L: n[0], W: n[1] || null };
  comps.push(c);
}
if (!comps.length) notes.push('Extractor returned pages but no component page (all technical drawing/unclassified)');
notes.push('Existing artwork "' + ((ex.document_meta || {}).filename || 'unknown file') + '" read: ' + comps.map(c => c.type + (c.size_text ? ' ' + c.size_text : '')).join(', '));
return [{ json: { body, artwork: { filename: (ex.document_meta || {}).filename || '', components: comps, route: artRoute, container_volume: artVol }, pil, qqf, resolve_notes: notes } }];
