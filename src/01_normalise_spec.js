// Node 1 — Normalise Spec
// Turns the Zoho Art Creation webhook (same payload the review workflow gets) into one clean
// "product spec". Nothing is invented silently: every default that is NOT in the webhook is
// recorded in spec.assumptions so the report and the designer can see it.
// in n8n this node sits behind the diluent branch, so its $input is not the resolver output: read the resolver directly (local harness passes it as $input)
let raw; try { raw = $('Resolve From Artwork').first().json; } catch (e) { raw = $input.first().json; }
const b = raw.body || raw;
const art = raw.artwork && raw.artwork.components && raw.artwork.components.length ? raw.artwork : null;
let pilFacts = null; try { pilFacts = $('Verify PIL Retry').first().json.facts; } catch (e) {} if (!pilFacts) { try { pilFacts = $('Verify PIL Extract').first().json.facts; } catch (e) {} }
const pilEs = !(raw.pil && raw.pil.pil_language && raw.pil.pil_language !== 'es');   // the artwork is Spanish: an English-only PIL must never feed the insert / route / diluent
const assumptions = [];
const warnings = [];
const eanFix = v => { const d = String(v || '').trim(); if (!/^\d{12}$/.test(d)) return d; const sum = d.split('').reduce((a, x, k) => a + (+x) * (k % 2 ? 3 : 1), 0), full = d + ((10 - sum % 10) % 10); warnings.push('Barcode: the record has 12 digits (' + d + '); the EAN-13 check digit was calculated and the barcode is printed as ' + full + ' - confirm it against the record'); return full; };   // 12 data digits -> EAN-13 (the check digit is the only thing missing)
const s = v => (v === undefined || v === null) ? '' : String(v).trim();

// ---- identity -------------------------------------------------------------------------
const acNum = s(b.ac_reference).replace(/^AC/i, '');
let version = s(b.version ?? b.version_number ?? b.art_version ?? (b.art_creation || {}).version);
if (!version) { version = '1'; assumptions.push('Version # not in webhook -> assumed 1 (AC' + acNum + 'V.1)'); }
version = version.replace(/^V\.?/i, '');

// trade-name hygiene (SOP 1.4.2): no pharmacopoeia reference; strengths as "262 mg/15 ml" (space between number and unit, none around the slash)
const cleanName = n => String(n || '').replace(/\s+(USP|BP|IP|Ph\.?\s?Eur\.?)(?=\s|$)/gi, '')
  .replace(/(\d)\s*(mg|g|mcg|µg|ug|ml|mL|UI|IU)\s*\/\s*(\d+(?:[.,]\d+)?)\s*(ml|mL|g|mg|L)\b/gi, '$1 $2/$3 $4')
  .replace(/(\d)(mg|g|mcg|ml|mL|UI|IU)\b/g, '$1 $2').replace(/\s{2,}/g, ' ').trim();
const tradeEs = cleanName(s(b.spanish) || s(b.product_name));
if (!s(b.spanish)) warnings.push('No Spanish trade name (body.spanish) - English product_name used');

// ---- dosage form / hospital use / Rx -------------------------------------------------
const dosageForm = s(b.dosage_form);
const ad = b.additional_data || {};
// Hospital use: approved hospital artworks follow the product's presentation even when additional_data.hospital_use is false
const hospital = ad.hospital_use === true || /hospital/i.test(s(ad.hospital_use_status)) || /hospital/i.test(s(b.presentation)) || /hospital/i.test(s(b.product_use_type)) || /hospital/i.test(s((b.art_creation || {}).form_presentation));
if (hospital && ad.hospital_use !== true)
  assumptions.push('Hospital use taken from presentation "' + s(b.presentation) + '" (additional_data.hospital_use is ' + s(ad.hospital_use) + ')');
// Ruling 2026-11-20: every product carries the prescription line ("VENTA BAJO PRESCRIPCIÓN MÉDICA") - hard coded, no Rx/OTC input needed.
const isRx = true;

// route of administration (SOP 3.3, Spanish column)
const ROUTES = [
  [/oral/i, 'Para uso oral', 'Oral'], [/i\.?m\.?\s*\/\s*i\.?v\.?|im\/iv/i, 'Para uso I.M./I.V.', 'I.M./I.V.'],
  [/\bi\.?v\.?\b|intraven/i, 'Para uso I.V.', 'I.V.'], [/\bi\.?m\.?\b|intramus/i, 'Para uso I.M.', 'I.M.'],
  [/topic|cream|gel|ointment|lotion/i, 'Para uso tópico', 'Tópica'], [/ophthalm/i, 'Para uso oftálmico', 'Oftálmica'],
  [/otic|ear/i, 'Para uso ótico', 'Ótica'], [/nasal/i, 'Para uso nasal', 'Nasal'],
  [/inhal|aerosol/i, 'Para uso por inhalación', 'Inhalación'], [/transderm/i, 'Para uso transdérmico', 'Transdérmica'],
  [/vagin/i, 'Para uso vaginal', 'Vaginal'], [/rectal|supposit/i, 'Para uso rectal', 'Rectal'],
];
let route = null;
const routeSrc = s(b.route) || dosageForm;
for (const [re, es, short] of ROUTES) if (re.test(routeSrc)) { route = { forUse: es, short }; break; }
if (!s(b.route) && pilFacts && pilFacts.route) {
  route = { forUse: 'Para uso ' + pilFacts.route.value, short: pilFacts.route.value, derived: 'PIL (AI, quote verified)' };
  assumptions.push('Route "' + pilFacts.route.value + '" read from the Spanish PIL by the AI extractor; quote verified: "' + String(pilFacts.route.evidence[0]).slice(0, 120) + '"');
} else if (!s(b.route) && (/inject|parenter/i.test(dosageForm) || (/powder/i.test(dosageForm) && !/oral/i.test(dosageForm)))) {   // oral powders (sachets) are not injections: their route comes from the dosage-form table
  // injections: the SOP table has the phrases but not which one a product uses -> read it from the Spanish PIL text
  const pil = (pilEs ? s((raw.pil || {}).pil_text) : '');
  const iv = /intraven/i.test(pil), im = /intramuscul/i.test(pil);
  if (iv || im) {
    const it = /intratec/i.test(pil);   // approved #####: "I.M./I.V./Intratecal"
    const key = (iv && im ? 'I.M./I.V.' : (iv ? 'I.V.' : 'I.M.')) + (it ? '/Intratecal' : '');
    route = { forUse: 'Para uso ' + key, short: key, derived: 'PIL' };
    assumptions.push('Route "' + key + '" derived from the Spanish PIL text (no body.route)');
  } else route = null;
}
if (!route && art && art.route) {   // last resort: the route the existing artwork already prints
  const hit = ROUTES.find(([re, es]) => es.toLowerCase() === art.route.toLowerCase());
  route = { forUse: art.route, short: hit ? hit[2] : art.route.replace(/^Para uso (por )?/i, ''), derived: 'existing artwork' };
  assumptions.push('Route "' + art.route + '" taken from the existing artwork (no body.route, no PIL match)');
}
if (!route) {
  warnings.push((pilFacts && pilFacts.rejected && pilFacts.rejected.route ? 'PIL ERROR (fix the PIL): route of administration not stated in the Spanish PIL - ' + pilFacts.rejected.route + '. ' : '') + 'Route of administration cannot be derived from dosage form "' + dosageForm + '" - send body.route (e.g. "IV"); left as the [VÍA] placeholder on the carton');
  route = { forUse: 'Para uso [VÍA]', short: '[VÍA]', placeholder: true };
}

// ---- registrations (SOP 3.1.1 order, Spanish labels) -----------------------------------
const COUNTRIES = [['Guatemala', 'Guatemala'], ['Honduras', 'Honduras'], ['El Salvador', 'El Salvador'],
  ['Nicaragua', 'Nicaragua'], ['Dominican Republic', 'Rep. Dom.'], ['Panama', 'Panama'], ['Costa Rica', 'Costa Rica']];
// Registration list: the SOP 3.1.1 seven + Bolivia and Venezuela, as review rule 1-46 and the approved artworks print them (decision 2026-11-20).
// Send body.extra_countries = false to go back to the SOP's seven.
const EXTRA_COUNTRIES = b.extra_countries !== false;
if (EXTRA_COUNTRIES) COUNTRIES.push(['Bolivia', 'Bolivia'], ['Venezuela', 'Venezuela']);
const regByCountry = {};
for (const d of (b.drc_registrations || []))
  for (const r of (d.registration_records || []))
    if (r.registration_number) regByCountry[s(r.registration_country || d.drc_country)] = s(r.registration_number);
const registrations = COUNTRIES.map(([en, es]) => ({ country_en: en, label: es, number: regByCountry[en] || '' }));
if (!Object.keys(regByCountry).length)
  warnings.push('No approved registration numbers in webhook - registration lines left blank (1-27: pass if artwork prints none)');

// ---- composition -------------------------------------------------------------------------
let compSrc = s(b.composition || b.composition1);
let compEs = s(b.composition_es);
// Spanish QQ docx (qualitative-quantitative formula): its composition paragraph is already in Spanish, in print order
const qqDocs = ((raw.qqf && raw.qqf.docs) || []).filter(d => d && d.text);
// The QQ opens with its composition block ("Cada X contiene: ..." / "Each X contains: ..."). User 2026-12-03: the composition is taken from the QQ exactly. A Spanish QQ gives the Spanish composition as it is;
// an English QQ gives the English block, which is then translated with the same pattern as the Spanish QQs. The record's own composition is only the fallback when the QQ has no block.
const qqBlockOf = d => {
  for (const ln of String(d.text || '').split(/\r?\n/).slice(0, 40)) {
    const m = ln.match(/(?:PARAGRAPH|TABLE_HEADER|TABLE_ROW):\s*((?:Cada|Each)\s[^|\n]*?\b(?:contiene|contienen|contains?)\s*:?[^\n]*)/i);
    if (!m) continue;
    const txt = m[1].trim(), en = /^Each\b/i.test(txt);
    let parts = txt.split(/\s+\|\s+/).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) {   // the whole block sits on one line: break it where a new row starts (Eq., Excipientes, colours, a new name after a quantity)
      const intro = txt.match(/^((?:Cada|Each)\s.*?\b(?:contiene|contienen|contains?)\s*:)\s*(.*)$/i);
      if (!intro) continue;
      const NL = String.fromCharCode(10);
      let rest = intro[2];
      rest = rest.replace(/\s+(?=Eq\.?\s*(?:a|to)\b)/g, NL).replace(/\s+(?=Excipient(?:e)?s?\b)/g, NL).replace(/\s+(?=(?:Colou?rs?|Colores?|Colorantes?)\s*:)/g, NL).replace(/\s+(?=\((?:Both|Ambos)\b)/g, NL);
      rest = rest.replace(/(\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|\u00b5g|UI|IU|ml|mL))\b\s+(?=[A-Z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1(])/g, '$1' + NL);
      parts = [intro[1]].concat(rest.split(NL).map(x => x.trim()).filter(Boolean));
    }
    const mi0 = parts[0].match(/^((?:Cada|Each)\s.*?\b(?:contiene|contienen|contains?)\s*:)\s*(\S.*)$/i);   // intro and first ingredient in one cell (#####): two lines
    if (mi0) parts = [mi0[1], mi0[2]].concat(parts.slice(1));
    return { lang: en ? 'en' : 'es', lines: parts, file: d.fileName || '' };
  }
  return null;
};
let qqBlock = null; for (const d of qqDocs) { qqBlock = qqBlockOf(d); if (qqBlock) break; }
if (qqBlock && qqBlock.lang === 'es') {
  if (compEs && compEs !== qqBlock.lines.join('\n')) assumptions.push('Composition taken from the Spanish QQ block (exact), not from the record composition_es');
  compEs = qqBlock.lines.join('\n'); assumptions.push('Composition block taken from the Spanish QQ "' + String(qqBlock.file).slice(0, 60) + '"');
} else if (qqBlock && qqBlock.lang === 'en' && !compEs) {
  const q = qqBlock.lines.join('\n'); if (compSrc && compSrc.replace(/\s+/g, ' ').trim() !== q.replace(/\s+/g, ' ').trim()) assumptions.push('Composition taken from the ENGLISH QQ block (translated), not from the record composition (they differ)');
  else assumptions.push('Composition block taken from the English QQ "' + String(qqBlock.file).slice(0, 60) + '" and translated (no Spanish QQ)');
  compSrc = q;
}
// the QQ composition block may not carry the colour line that the record composition has (#####): keep it - nothing from the composition is dropped
{ const recColour = (s(b.composition) + String.fromCharCode(10) + s(b.composition1)).split(/\r?\n/).map(x => x.trim()).filter(x => /^colou?rs?\s*:/i.test(x)), hasColour = t => /(^|\n)\s*(Colou?rs?|Colores?|Colorantes?)\s*:/i.test(t);
  const addColour = () => assumptions.push('Colour line taken from the record composition (the QQ block has none): "' + recColour[0] + '"');
  const qqCol = (qqBlock && qqBlock.lang === 'es') ? qqDocs.flatMap(d => String(d.text || '').split(/\r?\n/)).map(l => l.match(/TABLE_ROW:\s*\d+\s*\.\s*=\s*([^|]+?)\s*\|[^\n]*\|\s*Colorantes?\s*$/i)).filter(Boolean).map(m => m[1].replace(/^Color(?:ante)?\s+/i, '').replace(/\s+(USP|BP|IP|IHS)\b/ig, '').replace(/[@#*]+/g, '').trim()).filter(Boolean) : [];
  if (qqCol.length && recColour.length) { recColour[0] = (qqCol.length > 1 ? 'Colores: ' : 'Color: ') + qqCol.join(' y '); }   // the Spanish QQ names the colourant(s) itself
  if (qqBlock && recColour.length) {
    if (qqBlock.lang === 'es' && compEs && !hasColour(compEs)) { compEs += String.fromCharCode(10) + recColour[0]; addColour(); }
    else if (qqBlock.lang === 'en' && !s(b.composition_es) && !hasColour(compSrc)) { compSrc += String.fromCharCode(10) + recColour[0]; addColour(); } } }
if (!compSrc && !compEs) warnings.push('No composition in webhook');

// ---- the product's own trade-code row in the webhook (pack, package/volume, uom, Spanish name)
let tradeProduct = null;
for (const d of (b.drc_trade_code_data || [])) for (const t of (d.trade_products || [])) if (!tradeProduct && s(t.trade_code) === s(b.product_code)) tradeProduct = t;

// ---- trade name split (SOP 1.4: [API] [ExamplePharma] bold, strength + form unbold) ------------
const UNIT = /^(mg|g|mcg|µg|ug|ml|mL|l|UI|IU|%|w\/v|w\/w|mEq|meq|\+|\/)$|^\d|\d$/;
function splitTradeName(name) {
  const m = name.match(/^(.*?\bExamplePharma)\s+(.*)$/i);
  if (!m) return { bold: name, rest: '', form: '' };
  const toks = m[2].split(/\s+/);
  let i = toks.length;
  while (i > 0 && !UNIT.test(toks[i - 1]) && !/\d/.test(toks[i - 1])) i--;
  return { bold: m[1], rest: m[2], strength: toks.slice(0, i).join(' '), form: toks.slice(i).join(' ') };
}
const tn = splitTradeName(tradeEs);

// ---- container volume (injections / liquids): the trade code's own package, e.g. "2ml"
const pkgVol = s(tradeProduct && tradeProduct.trade_package).match(/^(\d+(?:[.,]\d+)?)\s*ml$/i);
const cs = s(b.container_size_value) ? s(b.container_size_value) + ' ' + (s(b.container_size_unit) || 'ml').toLowerCase() : '';
const container_volume = cs ? cs : pkgVol ? pkgVol[1].replace(',', '.') + ' ml' : ((art && art.container_volume) || '');
if (!pkgVol && art && art.container_volume) assumptions.push('Container volume "' + art.container_volume + '" taken from the existing artwork (trade code package has no ml)');

// ---- unit of dosage form (SOP 3.1.1: (Units)( )(DosageForm)) --------------------------------
const packing = s(b.packing || (Array.isArray(b.stacking) ? b.stacking[0] : b.stacking));
let unitText = s(b.unit_text);
if (!unitText) {
  const pm = packing.match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  const vm = packing.match(/^(\d+(?:\.\d+)?)\s*(ml|g|l)\b/i);
  // injections print the container count ("50 Ampollas", "1 Vial"), not the dosage form
  const uom = s(tradeProduct && tradeProduct.trade_uom).toLowerCase();
  const CONT = [[/ampou?le/, 'Ampolla', 'Ampollas'], [/vial/, 'Vial', 'Viales'], [/syringe|jeringa/, 'Jeringa', 'Jeringas'], [/bottle|frasco/, 'Frasco', 'Frascos'], [/bag|bolsa/, 'Bolsa', 'Bolsas'], [/sachet|sobre/, 'Sobre', 'Sobres']];
  let cont = CONT.find(([re]) => re.test(uom) || re.test(s(b.pack_type).toLowerCase()));
  if (!cont && (/inject|parenter/i.test(dosageForm) || (/powder/i.test(dosageForm) && !/oral/i.test(dosageForm)))) { cont = /powder/i.test(dosageForm) ? CONT[1] : CONT[0]; assumptions.push('Container noun "' + cont[1] + '" guessed from the dosage form (no trade UOM)'); }
  if (pm && cont && /inject|powder|parenter/i.test(dosageForm)) { const q = +pm[1] * +pm[2]; unitText = q + ' ' + (q === 1 ? cont[1] : cont[2]); }
  else if (pm) unitText = (+pm[1] * +pm[2]) + ' ' + tn.form;
  else if (vm) unitText = vm[1] + ' ' + vm[2].toLowerCase();
  else if (/^\d+$/.test(packing)) unitText = packing + ' ' + tn.form;
  if (unitText) assumptions.push('Unit line "' + unitText + '" derived from packing "' + packing + '" (multi-pack = total units) - confirm or send body.unit_text');
  else { unitText = '[UNIDADES] ' + tn.form; warnings.push('Cannot derive unit line from packing "' + packing + '"'); }
}

// ---- components ---------------------------------------------------------------------------
const CARTON_TYPES = ['Outer Carton', 'Mono Carton', 'Inner Carton'];
const fromQueries = [...new Set((b.art_queries || []).map(q => s(q.component)).filter(Boolean))];
let requested = Array.isArray(b.components) && b.components.length ? b.components : fromQueries.map(t => ({ type: t }));
const wc = Array.isArray(b.art_components) ? b.art_components.filter(c => c && s(c.component)) : [];
if (wc.length) {   // production webhook: one row per component with its own style / tracks / size (length, width, height)
  const foilStyle = /alu\W*alu/i.test(s(b.pack_type)) ? 'Alu Alu Blister' : /pvc/i.test(s(b.pack_type)) ? 'Alu PVC Blister' : /strip/i.test(s(b.pack_type)) ? 'Aluminium Strip' : s(b.pack_type);
  const n = v => +v || null; requested = []; const foilRows = [];
  for (const c of wc) {
    const nm = s(c.component), d = { L: n(c.length), W: n(c.width), H: n(c.height) };
    if (/foil/i.test(nm)) {   // user-confirmed 2026-12-01: foil base = Width (Size W), side = Length (Repeat Outer), also with a rotated foil (approved #####: length 73, width 123 -> 123 x 73); zone = strip - 10, repeat = 2/3 of repeat outer
      const N = n(c.tracks) || 0;
      // print_action carries the foil orientation, e.g. "Foil + 0", "Foil +90", "Foil -90", "Foil +180" (positive = counter-clockwise, like the master ##### layout)
      const pa = (Array.isArray(c.print_action) ? c.print_action : [c.print_action]).map(s).join(' '), fm = pa.match(/foil\s*([+\-−]?)\s*(\d{1,3})/i);
      const rotation = fm ? ((fm[1] === '-' || fm[1] === '−' ? -1 : 1) * (+fm[2])) : null;
      const tm = (Array.isArray(c.attributes) ? c.attributes : [c.attributes]).map(s).join(' ').match(/track\s*(\d+)/i);
      foilRows.push({ L: d.W, H: d.L, rotation, track: tm ? +tm[1] : null, N, nm });
      if (foilRows.length === 1) requested.push({ type: 'Foil', style: foilStyle, size_mm: d, foil_tracks: N, foil_rotation: rotation, from_webhook: true,
        pairs: { dimension: d.W ? d.W + ' mm' : '', repeat_outer: d.L ? d.L + ' mm' : '', style: foilStyle } });
      if (foilRows.length === 1) assumptions.push('Foil "' + nm + '": width ' + d.W + ' = base = strip size (W), length ' + d.L + ' = side = repeat outer (also with a ±90 orientation), tracks ' + (N || 'derived from the zone') + ' (as the approved master artwork)');
    } else if (/carton/i.test(nm)) requested.push({ type: /mono/i.test(nm) ? 'Mono Carton' : /inner/i.test(nm) ? 'Inner Carton' : 'Outer Carton', style: s(c.style), size_mm: d, from_webhook: true });
    else if (/label/i.test(nm)) requested.push({ type: 'Label', size_mm: d.H ? { W: d.W, H: d.H } : { W: d.L, H: d.W }, from_webhook: true });   // label rows: length empty -> width x height (approved ##### 90x38, ##### 90x45, ##### 125x50, ##### 140x53, ##### 67x17, #####/##### 36x34); old order length x width kept when length is sent
    else if (/sachet/i.test(nm)) requested.push({ type: 'Sachet', size_mm: d, style: s(c.style) || (Array.isArray(c.attributes) ? c.attributes : [c.attributes]).map(s).join(' '), from_webhook: true });   // style/attributes containing "inner" = the Inner Sachet page
    else if (/tube/i.test(nm)) {   // SOP 2.1.6: Length = tube length, Width = tube diameter (Dia of tube); print_action "Laminated" / "Aluminium" gives the tube type
      const pa = (Array.isArray(c.print_action) ? c.print_action : [c.print_action]).map(s).join(' ');
      requested.push({ type: 'Tube', size_mm: d, tube_kind: pa, from_webhook: true });
    }
    else if (/insert/i.test(nm)) { requested.push({ type: 'Insert Page 1', from_webhook: true }, { type: 'Insert Page 2', from_webhook: true }); }
    else warnings.push('Webhook component "' + nm + '" is not a known component type - skipped');
  }
  if (foilRows.length > 1) {   // several foil rows = one track each (own strip width + orientation), attached side by side in ONE foil artwork
    const rows = foilRows.map((r, i) => Object.assign({ i }, r)).sort((a, z) => ((a.track || 99) - (z.track || 99)) || (a.i - z.i));
    const tn = rows.map(r => r.track).filter(Boolean); if (new Set(tn).size !== tn.length) warnings.push('Foil rows repeat a track number (' + tn.join(', ') + ') - they are drawn one after the other in that order');
    const fr = requested.find(r => r.type === 'Foil'), tot = rows.reduce((a, r) => a + (r.L || 0), 0), hmax = Math.max(...rows.map(r => r.H || 0));
    Object.assign(fr, { foil_list: rows.map(r => ({ L: r.L, H: r.H, rotation: r.rotation, track: r.track })), foil_tracks: rows.length, foil_rotation: null,
      size_mm: { L: tot, W: hmax, H: null }, pairs: { dimension: tot + ' mm', repeat_outer: hmax + ' mm', style: foilStyle } });
    assumptions.pop(); assumptions.push(foilRows.length + ' foil rows -> ONE foil with ' + rows.length + ' tracks side by side: ' + rows.map(r => 'track ' + (r.track || '?') + ' ' + r.L + ' mm ' + (r.rotation == null ? 'auto' : 'Foil ' + (r.rotation > 0 ? '+' : '') + r.rotation)).join(', ') + '; repeat outer ' + hmax + ' mm');
  }
  if (/pack insert/i.test((Array.isArray(b.packing_inclusions) ? b.packing_inclusions : [b.packing_inclusions]).join(' ')) && !requested.some(r => /^Insert/.test(r.type)))
    requested.push({ type: 'Insert Page 1', from_webhook: true }, { type: 'Insert Page 2', from_webhook: true });
  assumptions.push('Component set and sizes from the webhook art_components (' + requested.map(r => r.type).join(', ') + ')');
} else if (art) {   // the existing artwork says which components this product really has, and their size/style
  requested = art.components.map(c => ({ type: c.type, style: c.style, size_mm: c.size_mm, from_artwork: true, page_mm: c.page_mm, pairs: c.pairs }));
  assumptions.push('Component set, carton size and style read from the existing artwork "' + art.filename + '" (' + art.components.map(c => c.type).join(', ') + ')');
} else if (raw.resolve_notes && raw.resolve_notes.length) raw.resolve_notes.forEach(x => warnings.push(x));
// rule: whenever a Spanish PIL arrives the 2-page insert is always created, even if the webhook has no Insert row
if (!requested.some(r => /^insert/i.test(s(r.type || r.component))) && raw.pil && s(raw.pil.pil_text) && pilEs) {
  requested.push({ type: 'Insert Page 1', from_webhook: true }, { type: 'Insert Page 2', from_webhook: true });
  assumptions.push('Insert (2 pages) added because the Spanish PIL was received (no Insert row in the webhook)');
}
// container drawing end page (vial CAD). Automatic rule (user, 2026-11-28): glass vial + powder for injection + a volume we hold an approved drawing for (10 ml, 30 ml).
// No product field separates the 3 approved cases (#####, #####, #####) from other glass powder vials (e.g. #####), so this rule also adds the page to those - body.container_drawing true/false overrides it.
{
  const pt = s(b.pack_type), cdFlag = s(b.container_drawing).toLowerCase();
  const vol = parseFloat(String(container_volume || (s(b.container_size_value) + ' ' + s(b.container_size_unit)) || '').replace(',', '.'));
  // user 2026-12-02: ampoules (FORM-B chart) and vials (vial chart) all carry the drawing page. Kind from the container noun: ampoule unless the trade UOM / powder form says vial.
  const txtAll = dosageForm + ' ' + s(b.product_name) + ' ' + s(b.spanish), uomS = s(tradeProduct && tradeProduct.trade_uom).toLowerCase();
  const isPowderInj = /powder|polvo/i.test(txtAll) && !/oral/i.test(dosageForm), isInj = /inject|inyect|parenter/i.test(txtAll) && /glass/i.test(pt);
  const ampKind = isInj && !isPowderInj && !/vial/.test(uomS) || /ampou?le/.test(uomS);
  const cdKind = /ampou?le/.test(uomS) || ampKind ? 'ampoule' : 'vial';
  const CD_AMP = [1, 2, 3, 5, 10, 20, 25, 30], CD_VIAL = [2, 3, 5, 7, 8, 10, 15, 20, 25, 30];
  const auto = isInj && (cdKind === 'ampoule' ? CD_AMP : CD_VIAL).includes(vol);
  const forced = b.container_drawing === true || /^(true|yes|1)$/.test(cdFlag), off = b.container_drawing === false || /^(false|no|0)$/.test(cdFlag);
  if ((auto || forced) && !off) {
    requested.push({ type: 'Container Drawing', container_kind: /glass|vial/i.test(pt) ? cdKind : pt.toLowerCase(), volume_ml: isFinite(vol) ? vol : null, from_webhook: true });
    assumptions.push('Container drawing end page added ' + (forced ? 'because the webhook asked for it (container_drawing = true)' : 'by the automatic rule: glass ' + cdKind + ' + injection + ' + vol + ' ml (' + (cdKind === 'ampoule' ? 'FORM-B chart' : 'approved drawing or vial chart') + ')'));
  }
}
const normType = t => { t = s(t); return /^insert\s*page\s*1$/i.test(t) ? 'Insert Page 1' : /^insert\s*page\s*2$/i.test(t) ? 'Insert Page 2' : t; };
const sizeIn = b.sizes || {};
const components = requested.map(c => {
  const type = normType(c.type || c.component);
  const sz = c.size_mm || c.size || sizeIn[type] || b.size_mm || {};
  const out = { type, supported: CARTON_TYPES.includes(type), style: s(c.style || b.carton_style), from_artwork: !!c.from_artwork, artwork_page_mm: c.page_mm || null, header_pairs: c.pairs || null, size_text: c.size_mm && c.size_mm.L ? [c.size_mm.L, c.size_mm.W, c.size_mm.H].filter(Boolean).join('x') : '' };
  if (out.supported) {
    out.L = +(sz.L ?? c.L ?? 0) || null; out.W = +(sz.W ?? c.W ?? 0) || null; out.H = +(sz.H ?? c.H ?? 0) || null;
    if (!out.L || !out.W || !out.H) {
      out.L = out.L || 72; out.W = out.W || 35; out.H = out.H || 48; out.size_assumed = true;
      assumptions.push(type + ': size L x W x H not in webhook -> placeholder ' + out.L + 'x' + out.W + 'x' + out.H + ' mm (send body.sizes["' + type + '"] = {L,W,H})');
    }
    if (!/^(top open - bottom paste|top open - bottom lock|side open - side open)$/i.test(out.style)) {
      if (out.style) warnings.push(type + ': style "' + out.style + '" is not one of the SOP 2.2.1 styles');
      out.style = 'Top Open - Bottom Paste'; out.style_assumed = true;
      assumptions.push(type + ': carton style not in webhook -> "Top Open - Bottom Paste"');
    }
    out.style = out.style.replace(/^top open - bottom paste$/i, 'Top Open - Bottom Paste').replace(/^top open - bottom lock$/i, 'Top Open - Bottom Lock').replace(/^side open - side open$/i, 'Side Open - Side Open');
    out.header_type = type;   // the approved Mono Carton headers say "Mono Carton"; the review keys its rule set on this text (Mono = Outer Carton layout/spec)
  }
  if (c.foil_tracks) out.foil_tracks = c.foil_tracks;
  if (c.foil_rotation != null) out.foil_rotation = c.foil_rotation;
  if (c.foil_list) out.foil_list = c.foil_list;
  if (c.tube_kind) out.tube_kind = c.tube_kind;
  if (c.container_kind) { out.container_kind = c.container_kind; out.volume_ml = c.volume_ml; }
  if (c.size_mm && /^(Label|Tube|Sachet)$/.test(type)) out.size_mm = c.size_mm;   // label size from the webhook row
  return out;
});

if (!pilEs && s((raw.pil || {}).pil_text)) warnings.push('PIL ERROR (fix the PIL): the record has no Spanish PIL (only the English one) - insert pages carry only the trade name and address' + (/powder|polvo|inject|inyect/i.test(dosageForm) ? '; route and diluent could not be read' : ''));
// ---- diluent line for dry-powder injections (query 5-4): AI reads the Spanish PIL, code verifies, regex is the fallback ----
let diluentLine = '', diluent = null, diluentParts = null;
const dryInjection = /powder|polvo/i.test(dosageForm) || (/powder|polvo/i.test(s(b.product_name) + ' ' + s(b.spanish)) && /inject|inyect|parenter/i.test(dosageForm + ' ' + s(b.product_name) + ' ' + s(b.spanish)));   // #####: the dosage form only says "Injection", the powder is in the product name
if (dryInjection) {
  const pilTxt = (pilEs ? s((raw.pil || {}).pil_text) : ''), norm = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; };
  const fmt = n => String(Math.round(n * 1e6) / 1e6).replace('.', ',');
  const cands = [];
  if (pilFacts && pilFacts.diluent) cands.push(Object.assign({}, pilFacts.diluent));   // verified quote + numbers by node "Verify PIL Extract"
  { // regex fallback on the PIL wording: "añadiendo 5 ml de cloruro de sodio al 0,9% ... al vial de 40 mg de esomeprazol"
    const m1 = pilTxt.match(/(\d+(?:[.,]\d+)?)\s*ml\s+de\s+([a-záéíóúñ ]+?)\s+al\s+(\d+(?:[.,]\d+)?)\s*%[^\n]*?(?:vial|frasco)\s+de\s+(\d+(?:[.,]\d+)?)\s*(mg|g)\s+de\s+([a-záéíóúñ]+)/i);
    if (m1) cands.push({ via: 'regex', diluent_volume_ml: m1[1], diluent_name: m1[2], concentration_pct: m1[3], drug_amount: m1[4], drug_unit: m1[5], molecule: m1[6], source_sentence: m1[0] });
  }
  for (const c of cands) {
    const sent = norm(c.source_sentence), vol = num(c.diluent_volume_ml), pct = num(c.concentration_pct);
    let amt = num(c.drug_amount); const unit = String(c.drug_unit || 'mg').toLowerCase();
    if (unit === 'mg') amt = amt / 1000; else if (unit === 'mcg' || unit === 'µg') amt = amt / 1e6;
    const inSent = v => !sent || new RegExp('(^|[^\\d])' + String(v).replace(/[.,]/, '@').replace('@', '[.,]') + '([^\\d]|$)').test(sent);
    if (!(vol > 0 && amt > 0 && (pct > 0 || /agua/i.test(s(c.diluent_name))) && s(c.molecule) && s(c.diluent_name))) continue;
    if (!sent || (c.via !== 'AI' && pilTxt && !norm(pilTxt).includes(sent))) continue;                      // sentence must be a real quote from the PIL
    if (!inSent(c.diluent_volume_ml) || (pct > 0 && !inSent(c.concentration_pct))) continue;
    diluent = { via: c.via, x_g: fmt(amt), molecule: s(c.molecule).toLowerCase(), volume_ml: fmt(vol), diluent_name: s(c.diluent_name).toLowerCase(), pct: pct > 0 ? fmt(pct) : '', source: s(c.source_sentence) };
    break;
  }
  // ---- the review's reconstitution template (rule 5-4, label + carton only, never the insert / foil):
  //   Debe disolverse "x" g de "molecule" en ["volume" ml de] "diluent name" ["d" %] [o "diluent name" "d" %] para (inyección | infusión) al "y" %.
  // user 2026-12-03: this template is the one used on the artwork. inyección <-> a diluent without strength (water); infusión <-> diluents with a strength; "y" = the final concentration the PIL states, else amount / volume.
  const fmtC = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const NUMR = '\\d+(?:[.,]\\d+)?', WORDS = '[A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff ]*?';
  const reTpl = new RegExp('^Debe\\s+disolverse\\s+' + NUMR + '\\s+g\\s+de\\s+' + WORDS + '\\s+en(?:\\s+' + NUMR + '\\s+ml\\s+de)?\\s+' + WORDS + '(?:\\s+' + NUMR + '\\s+%)?(?:\\s+o\\s+' + WORDS + '\\s+' + NUMR + '\\s+%)?\\s+para\\s+(inyecci\u00f3n|infusi\u00f3n)\\s+al\\s+' + NUMR + '(?:\\s+a\\s+' + NUMR + ')?\\s+%\\.$', 'i');
  const dName = n => { let t = s(n).toLowerCase().replace(/^(soluci[o\u00f3]n( inyectable)? de|inyecci[o\u00f3]n de)\s+/, '').replace(/\s+(bp|usp)\b\.?/g, '').replace(/\s+(al|a)\s+\d.*$/, '').trim();
    if (/agua/.test(t)) return 'agua'; if (/clor\w*\s+(de\s+)?s[o\u00f3]dic/.test(t) || /^nacl$/.test(t)) return 'cloruro de sodio'; if (/dextrosa|glucosa/.test(t)) return 'dextrosa'; return t.replace(/\s+para\s+(inyecci[o\u00f3]n(es)?|preparaciones\s+inyectables|infusi[o\u00f3]n)\s*$/, ''); };
  const items = [];
  for (const it of ((pilFacts && pilFacts.recon) || [])) items.push({ route: it.route, mol: s(it.molecule).toLowerCase(), unit: it.unit, amount: it.amount, vol: it.volume_ml, dil: it.diluents.map(d => ({ n: dName(d.name), p: d.pct })), y: it.y, via: 'AI', src: (it.evidence || []).join(' ') });
  if (!items.length && diluent) items.push({ route: diluent.pct ? 'infusion' : 'inyeccion', mol: diluent.molecule, unit: 'g', amount: num(diluent.x_g), vol: num(diluent.volume_ml), dil: [{ n: dName(diluent.diluent_name), p: diluent.pct ? num(diluent.pct) : null }], y: null, via: diluent.via, src: diluent.source });
  const sentences = [], kinds = [], rwarn = [];
  for (const it of items) {
    const g = /^g$/i.test(it.unit) ? it.amount : /^mg$/i.test(it.unit) ? it.amount / 1000 : NaN;
    if (!(g > 0)) { rwarn.push(it.route + ': the PIL strength is in ' + it.unit + ' - the template needs grams, so no sentence could be built'); continue; }
    let dils = it.dil.slice(); if (it.route === 'infusion') dils = dils.filter(d => d.p > 0); else dils = dils.slice(0, 2);   // injection: the bolus solvent(s) as the leaflet gives them (water, or e.g. lidocaína 1 % for the intramuscular item)
    if (!dils.length) { rwarn.push(it.route + ': no diluent that fits this route (infusión needs a diluent with a stated strength, inyección one without)'); continue; }
    let y = it.y; if (!y && it.vol > 0) y = fmtC(g / it.vol * 100);
    if (!y) {
      rwarn.push(it.route + ': neither a final concentration nor a single diluent volume is stated (e.g. "at least 4 ml" / a range), so "al y %" cannot be filled');
      if (it.route !== 'infusion') {   // owner 2026-12-09: a route the leaflet describes but that cannot be filled is printed as the template with its blanks
        const ph = 'Debe disolverse ' + fmtC(g) + ' g de ' + it.mol + ' en volumen ml de ' + dils.slice(0, 2).map((d, i) => (i ? 'o ' : '') + d.n + (d.p > 0 ? ' ' + fmtC(d.p) + ' %' : '')).join(' ') + ' para inyección al y %.';
        if (!sentences.includes(ph)) { sentences.push(ph); kinds.push((/lidoca/i.test(it.dil.map(d => d.n).join(' ')) || (/intramuscular/i.test(it.src) && !/intraven/i.test(it.src))) ? 0 : 1); }
      }
      continue;
    }
    const dl = dils.slice(0, 2).map((d, i) => (i ? 'o ' : '') + d.n + (d.p > 0 ? ' ' + fmtC(d.p) + ' %' : '')).join(' ');
    const sent = 'Debe disolverse ' + fmtC(g) + ' g de ' + it.mol + ' en ' + (it.vol > 0 ? fmtC(it.vol) + ' ml de ' : '') + dl + ' para ' + (it.route === 'infusion' ? 'infusión' : 'inyección') + ' al ' + y + ' %.';
    if (!reTpl.test(sent)) rwarn.push('built sentence does not match the review template: ' + sent);
    if (!sentences.includes(sent)) { sentences.push(sent); kinds.push(it.route === 'infusion' ? 2 : (/lidoca/i.test(it.dil.map(d => d.n).join(' ')) || (/intramuscular/i.test(it.src) && !/intraven/i.test(it.src))) ? 0 : 1); assumptions.push('Reconstitution sentence (' + it.route + ', via ' + it.via + (it.y ? ', final concentration from the PIL' : ', final concentration computed from strength / volume') + '): "' + s(it.src).slice(0, 140) + '"'); }
  }
  if (sentences.length) {
    // approved layout (AC0000): heading line, then one line per route with a bold sub-heading; intramuscular first, intravenous injection, then infusion
    const all = sentences.map((t, i) => ({ t, k: kinds[i] })).sort((p, q) => p.k - q.k), ord = all.some(p => p.k < 2) ? all.filter(p => p.k < 2) : all, LBL = ['Para inyección intramuscular:', 'Para inyección intravenosa:', 'Para infusión intravenosa:'];   // owner 2026-12-09: no infusion line when the injection line(s) are there (approved AC0000 has none)
    diluentLine = 'Reconstitución: ' + ord.map(p => p.t).join(' ');
    if (ord.length > 1) diluentParts = ord.map(p => ({ label: LBL[p.k], text: p.t }));
  }
  else {
    if (pilFacts && pilFacts.rejected && (pilFacts.rejected.recon || pilFacts.rejected.diluent)) warnings.push('PIL ERROR (fix the PIL): reconstitution data not usable - ' + s(pilFacts.rejected.recon || pilFacts.rejected.diluent).slice(0, 300));
    diluentLine = 'Reconstitución: Debe disolverse x g de molécula en volumen ml de diluyente para inyección al y %.';
    warnings.push('PIL ERROR (fix the PIL): dry-powder product but no sentence for the review template could be built' + (rwarn.length ? ' (' + rwarn.join('; ') + ')' : '') + ' - the carton and label carry the template with its blanks so the gap is visible');
  }
  rwarn.forEach(w => warnings.push('Reconstitution: ' + w));
}

return [{
  json: {
    spec: {
      diluent_line: diluentLine, diluent_parts: diluentParts, diluent, pvc_tint: s(b.pvc_tint), presentation: s(b.presentation) || s((b.art_creation || {}).form_presentation), shelf_life_months: s(b.shelf_life_months), container_type: s(b.container_type), container_size: cs, units_per_carton: s(b.units_per_carton),
      record_id: s(b.record_id), ac_reference: acNum, version, ac_text: 'AC' + acNum + 'V.' + version,
      product_code: s(b.product_code), barcode: eanFix(s(b.d_code)), country: s(b.country),
      trade_name: tradeEs, trade_name_en: cleanName(b.product_name), container_volume, tn, dosage_form: dosageForm, layout_rows: parseInt(b.layout_row_count, 10) || 0, layout_cols: parseInt(b.layout_column_count, 10) || 0,
      hospital, rx: isRx, names_es: (pilFacts && pilFacts.names) || {}, names_ai: (pilFacts && pilFacts.names_ai) || {}, route, registrations, composition_src: compSrc, composition_es: compEs, composition_qq: !!qqBlock, composition_exact: !!(qqBlock && qqBlock.lang === 'es'), trade_product: tradeProduct, qq_docs: qqDocs.map(d => ({ fileName: d.fileName, text: d.text })), pil_text: (pilEs ? s((raw.pil || {}).pil_text) : ''), pil_language: s((raw.pil || {}).pil_language),
      unit_text: unitText, packing, pack_type: s(b.pack_type), components,
      qqf_spanish_url: s(ad.qqf_spanish_docx_download_url), pil_url: s(b.pil_download_url),
    },
    assumptions, warnings,
  },
}];
