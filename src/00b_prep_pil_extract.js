// Node 0b — Prep PIL Extract: builds the AI request that reads the facts the artwork needs from the FULL Spanish PIL.
// Fields asked for (only when the product needs them and the webhook does not carry them):
//   route    - injections: I.V. / I.M. / I.M./I.V. (SOP 3.3 "Para uso ...")
//   diluent  - dry-powder injections: molecule, vial strength, diluent volume (ml), diluent name, concentration (%)  (review query 5-4)
// Every answer must quote the PIL sentence(s) it came from; the verify node rejects anything that is not a verbatim quote.
const r = $input.first().json, b = r.body || {};
const pil = String((r.pil && r.pil.pil_text) || '');
const df = String(b.dosage_form || '');
const needRoute = !String(b.route || '').trim() && /inject|powder|polvo|parenter/i.test(df);
const nmAll = String(b.product_name || '') + ' ' + String(b.spanish || '');
const needDiluent = /powder|polvo/i.test(df) || (/powder|polvo/i.test(nmAll) && /inject|inyect|parenter/i.test(df + ' ' + nmAll));   // #####: the dosage form only says "Injection", the powder is in the product name
// ingredient / colour names of the English record composition: the Spanish artwork needs the Spanish names the PIL itself uses
const namesList = (() => {
  const out = [];
  for (let ln of String(b.composition || b.composition1 || '').split(/\r?\n/)) {
    ln = ln.replace(/\s+(USP|BP|IP|Ph\.?\s?Eur\.?)\b\.?/gi, '').trim(); if (!ln || /^(each|cada)\b/i.test(ln)) continue;
    const cm = ln.match(/^(?:colou?rs?)\s*:\s*(.*)$/i);
    if (cm) { cm[1].split(/\s*(?:&|,|\band\b)\s*/i).forEach(x => { if (x.trim()) out.push(x.trim()); }); continue; }
    const m = ln.match(/^(.*?)\s*\.{2,}\s*(.+)$/) || ln.match(/^(.*?\S)\s+((?:[\d.,]+\s*(?:mg|g|mcg|µg|ug|ml|mL|IU|UI|%)\b|q\.?s\.?).*)$/i);
    const left = (m ? m[1] : ln).trim().replace(/^Eq\.?\s*to\b\s*/i, '');
    if (!left || /^excipients?$/i.test(left) || /^in an? /i.test(left) || /^approved/i.test(left) || left.length > 60) continue;
    out.push(left);
  }
  return [...new Set(out)];
})();
// excipient names of an ENGLISH QQ (no Spanish QQ linked in Zoho): they must be put in Spanish to check the SOP 3.4 declaration list and to print the declaration
const cleanN = x => String(x || '').replace(/[@#*]+/g, '').replace(/\s+(USP|BP|IP|IHS|Ph\.?\s?Eur\.?)\b\.?/gi, '').replace(/\s+/g, ' ').trim();
const qqDocs = (r.qqf && r.qqf.docs) || [];
const qqEn = qqDocs.length > 0 && qqDocs.every(d => /\b(Active|Excipients?)\b/.test(d.text || '') && !/\b(Activo|Excipientes?)\b/.test(d.text || ''));
if (qqEn) for (const d of qqDocs) for (const ln of String(d.text || '').split(/\r?\n/)) {
  let m = ln.match(/TABLE_ROW:\s*(\d+)\s*\.\s*=\s*(.+)$/);
  if (m) { const cells = m[2].split(/\s+\|\s+/).map(x => x.trim()); if (!/activ[oe]|active/i.test(cells[cells.length - 1] || '')) { const n = cleanN(cells[0]); if (n && n.length <= 60 && !/[+()]/.test(n)) namesList.push(n); } continue; }
  m = ln.match(/TABLE_ROW:\s*(?!\d+\s*\.)([^=|\[]+?)\s*(?:\|[^=]*)?=\s*[\d.,]+/);
  if (m) { const n = cleanN(m[1].replace(/\s*\([^)]*\)\s*/g, ' ')); if (n && n.length <= 60 && !/peso|weight|average|promedio|particular|nombre|firma|departamento|color de|compos|total|%|\b(content|pure|dye|supra|colour|color|lake)\b/i.test(n)) namesList.push(n); }
}
const namesAll = [...new Set(namesList)].filter(x => !/^[(]/.test(x)).slice(0, 60); namesList.length = 0; namesAll.forEach(x => namesList.push(x));
const needNames = namesList.length > 0;
const pilEs = pil.length > 0 && String((r.pil || {}).pil_language || 'es') === 'es';
const mode = pilEs ? 'pil' : 'translate';   // translate: no Spanish PIL to quote - the AI gives the standard Spanish pharmaceutical names, flagged as unverified
const need = pilEs ? (needRoute || needDiluent || needNames) : needNames;

const FIELD_DOC = {
  route: '"route": { "value": "I.V." | "I.M." | "I.M./I.V." | null, "evidence": ["verbatim PIL sentence(s) that say how the product is administered (intravenous / in a vein / intramuscular / in a muscle)"] }',
  names: '"names": { "items": [ { "english": "one of the English names listed under NAMES", "spanish": "if the leaflet writes the substance in Spanish copy that name exactly (spelling, accents, word order); otherwise the standard Spanish pharmaceutical name as used in Spanish SmPCs / the Spanish pharmacopoeia, keeping every salt / hydrate word", "evidence": ["ONE verbatim leaflet sentence that contains that Spanish name; an EMPTY list when the leaflet does not write it"] } ] }',
  recon: '"recon": { "items": [ { "route": "inyeccion" | "infusion", "molecule": "active substance as written in the leaflet", "amount": number (strength of ONE vial of the powder), "unit": "mg" | "g" | "UI", "volume_ml": number | null (ml of diluent added to ONE vial for THIS route, only when the leaflet states ONE number), "diluents": [ { "name": "diluent as written in the leaflet (agua para preparaciones inyectables, cloruro de sodio, dextrosa, ...)", "pct": number | null (strength in % only when the leaflet states it for that diluent) } ], "final_conc": "the final concentration the leaflet states for this route copied exactly (e.g. 100 mg/ml, 5 %, 0,1 a 2 %) or null when not stated", "evidence": ["verbatim leaflet sentence(s) - copy EVERY sentence needed: the one with the amount, the volume and the diluent, the one that lists the compatible infusion fluids WITH their strength (e.g. dextrosa al 5 %), and the one that states the concentration"] } ] }  (RULES: one item for the intravenous INJECTION (bolus) - its diluent is the water / solvent the vial is first dissolved in, with the volume the leaflet gives - and, ONLY when the leaflet also describes an intravenous INFUSION, a second item for it. For the INFUSION item the diluents are the compatible INFUSION FLUIDS the leaflet lists (dextrosa / glucosa, cloruro de sodio ...) each with the strength % the leaflet writes next to it (e.g. dextrosa al 5 % or 10 % = two entries, dextrosa 5 % and dextrosa 10 %), at most two entries, never water, and volume_ml null unless the leaflet gives ONE volume for the infusion. final_conc = the concentration the leaflet states FOR THAT ROUTE ("Concentraciones para infusión intravenosa: 50 mg/ml"). An INTRAMUSCULAR reconstitution is asked ONLY when the leaflet gives it its own diluent or volume (e.g. ceftriaxone: lidocaína 1 % for intramuscular, water for intravenous): then add one more item with route "inyeccion" for it, with the volume and diluent the leaflet states for the intramuscular route, the diluent strength in pct (lidocaína pct 1) and its own evidence. Add the intramuscular item whenever the leaflet gives a SEPARATE intramuscular reconstitution (its own volume OR its own diluent, e.g. cefotaxima: 4 ml of water for intramuscular, at least 4 ml for intravenous); when the leaflet states volume_ml only as a minimum or a range ("at least 4 ml", "6 to 10 ml") set volume_ml null. Do NOT add an intramuscular item when the leaflet gives no separate intramuscular instruction. Never invent or calculate a number)',
  diluent: '(if the leaflet names several diluents, e.g. one for intramuscular and one for intravenous use, give the INTRAVENOUS one; if none is intravenous give the first one) "diluent": { "molecule": "active substance name as written in the PIL", "drug_amount": number (strength of ONE vial of the powder), "drug_unit": "mg" | "g", "diluent_volume_ml": number (ml of diluent added to ONE vial for the initial reconstitution), "diluent_name": "diluent name without the percentage, e.g. cloruro de sodio", "concentration_pct": number (percentage of the diluent, e.g. 0.9; null if the diluent has no percentage), "evidence": ["verbatim PIL sentence(s) containing these values"] }',
};
const wanted = mode === 'pil' ? [needRoute ? 'route' : null, needDiluent ? 'diluent' : null, needDiluent ? 'recon' : null, needNames ? 'names' : null].filter(Boolean) : (needNames ? ['names'] : []);
const system = 'You extract facts from a Spanish patient leaflet (PIL) for a pharmaceutical packaging artwork. Answer with ONE JSON object and nothing else. ' +
  'Never invent or calculate values: copy numbers and words exactly as written in the leaflet. If the leaflet does not state something, use null and add "absent_reason". ' +
  'Every "evidence" entry must be copied word for word from the leaflet (one sentence each).';
const user = 'Product: ' + String(b.product_name || '') + ' (' + df + ')\n\nReturn JSON with exactly these keys: {\n  ' + wanted.map(k => FIELD_DOC[k]).join(',\n  ') +
  '\n}\nFor each key add "absent_reason" (string) when its values are null.' + (needNames ? '\n\nNAMES (English, from the record composition): ' + namesList.join(' | ') + '\nFor "names" return an item ONLY for a name the leaflet really writes in Spanish; skip the others, never translate from memory.' : '') + '\n\nFULL PIL:\n' + pil;
if (mode === 'translate') {
  const sysT = 'You translate pharmaceutical ingredient / excipient names into the standard Spanish pharmaceutical name, as written in Spanish-language SmPCs and the Spanish pharmacopoeia (e.g. "Sodium Benzoate" = "Benzoato de sodio", "Anhydrous Lactose" = "Lactosa anhidra"). Answer with ONE JSON object and nothing else. Keep every salt / hydrate / grade word. Do not translate trade names.';
  const userT = 'Return JSON with exactly this key: {\n  ' + FIELD_DOC.names + '\n}\nThere is no leaflet: always return an EMPTY evidence list.\n\nNAMES: ' + namesList.join(' | ');
  return [{ json: { need, mode, wanted, names_list: namesList, prompt: userT, docs: FIELD_DOC, system: sysT, product_line: String(b.product_name || "") + " (" + df + ")" } }];
}
return [{ json: { need, mode, wanted, names_list: namesList, prompt: user, docs: FIELD_DOC, system, product_line: String(b.product_name || "") + " (" + df + ")" } }];
