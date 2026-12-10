// Node 0c — Verify PIL Extract: checks the AI answer against the PIL text, and builds a targeted retry for whatever failed.
// Runs twice (after "PIL Extract AI" and, as the merge step, after "PIL Retry AI"): if the retry node ran, this is the second pass.
const pil = String(($('Resolve From Artwork').first().json.pil || {}).pil_text || '');   // empty / English when there is no Spanish PIL (translate mode)
const prep = $('Prep PIL Extract').first().json;
let ai2 = null; try { ai2 = $('PIL Retry AI').first().json; } catch (e) {}
const pass = ai2 ? 2 : 1;
let prev = { route: null, diluent: null, recon: null, names: null, names_ai: null, rejected: {} };
if (pass === 2) { try { prev = $('Verify PIL Extract').first().json.facts; } catch (e) {} }
const aiJson = j => { try { const c = j && (j.output || (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content)); return c ? JSON.parse(String(c).replace(/^[^{]*|[^}]*$/g, '')) : null; } catch (e) { return null; } };
const ans = aiJson(pass === 2 ? ai2 : $('PIL Extract AI').first().json) || {};
const gotAns = Object.keys(ans).length > 0;   // an EMPTY first answer (the model returned nothing) must not mark names / recon as done: they stay missing and the retry asks for them

const norm = t => String(t || '').toLowerCase().replace(/[“”"«»]/g, '"').replace(/\s+/g, ' ').trim();
const pilN = norm(pil);
const rsn = (...xs) => { for (const x of xs) if (x) return typeof x === 'object' ? JSON.stringify(x) : String(x); return ''; };
const arr = e => (Array.isArray(e) ? e : e ? [e] : []).map(String).filter(Boolean);
const quoted = ev => ev.length > 0 && ev.every(s => pilN.includes(norm(s)));
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; };
const numIn = (v, text) => new RegExp('(^|[^\\d])' + String(v).replace(/[.,]/, '@').replace('@', '[.,]') + '([^\\d]|$)').test(text);

const facts = { route: prev.route || null, diluent: prev.diluent || null, recon: prev.recon || null, names: prev.names || null, names_ai: prev.names_ai || null, rejected: Object.assign({}, prev.rejected), pass };
// ---- route
if (prep.wanted.includes('route') && !facts.route) {
  const a = ans.route || {}, ev = arr(a.evidence), ALLOWED = ['I.V.', 'I.M.', 'I.M./I.V.'], txt = norm(ev.join(' '));
  if (!a.value) facts.rejected.route = rsn(a.absent_reason, ans.absent_reason) || 'no route stated';
  else if (!ALLOWED.includes(a.value)) facts.rejected.route = 'value "' + a.value + '" is not one of ' + ALLOWED.join(', ');
  else if (!quoted(ev)) facts.rejected.route = 'evidence is not a verbatim quote of the PIL';
  else if (/I\.V/.test(a.value) && !/intraven|vena/.test(txt)) facts.rejected.route = 'evidence does not mention intravenous / vein';
  else if (/I\.M/.test(a.value) && !/intramuscul|músculo|musculo/.test(txt)) facts.rejected.route = 'evidence does not mention intramuscular / muscle';
  else { facts.route = { value: a.value, evidence: ev }; delete facts.rejected.route; }
}
// ---- diluent (dry powder)
if (prep.wanted.includes('diluent') && !facts.diluent) {
  const a = ans.diluent || {}, ev = arr(a.evidence), txt = ev.join(' ');
  const vol = num(a.diluent_volume_ml), amt = num(a.drug_amount), pct = num(a.concentration_pct);
  const why = [];
  if (!(vol > 0)) why.push('diluent volume (ml) missing');
  if (!(amt > 0)) why.push('vial strength missing');
  const water = /agua/i.test(String(a.diluent_name || ''));   // water for injection has no percentage
  if (!(pct > 0) && !water) why.push('diluent percentage missing');
  if (!String(a.molecule || '').trim()) why.push('molecule missing');
  if (!String(a.diluent_name || '').trim()) why.push('diluent name missing');
  if (!why.length) {
    if (!quoted(ev)) why.push('evidence is not a verbatim quote of the PIL');
    else {
      if (!numIn(a.diluent_volume_ml, txt)) why.push('volume not in the quoted evidence');
      if (pct > 0 && !numIn(a.concentration_pct, txt)) why.push('percentage not in the quoted evidence');
      if (!numIn(a.drug_amount, txt)) why.push('vial strength not in the quoted evidence');
    }
  }
  if (why.length) facts.rejected.diluent = (rsn(a.absent_reason, ans.absent_reason) ? rsn(a.absent_reason, ans.absent_reason) + ' | ' : '') + why.join('; ');
  else { facts.diluent = { via: 'AI', molecule: String(a.molecule).trim(), drug_amount: a.drug_amount, drug_unit: a.drug_unit || 'mg', diluent_volume_ml: a.diluent_volume_ml, diluent_name: String(a.diluent_name).trim(), concentration_pct: pct > 0 ? a.concentration_pct : null, source_sentence: ev.join(' ') }; delete facts.rejected.diluent; }
}
// ---- reconstitution record per route (injection / infusion) for the review's "Debe disolverse ..." template: quote must be verbatim, every number must be in the quote, strengths only when stated
if (prep.wanted.includes('recon') && !facts.recon && (gotAns || pass === 2)) {
  const a = ans.recon || {}, items = Array.isArray(a.items) ? a.items : [], ok = [], rej = [];
  const amtInPil = (v, u) => new RegExp('(^|[^\\d])' + String(v).replace(/[.,]/, '@').replace('@', '[.,]') + '\\s*' + String(u).replace('UI', '(UI|IU)') + '(\\b|$)', 'i').test(pil);
  for (const it of items) {
    const route = String((it && it.route) || '').toLowerCase().replace(/[\u00f3]/g, 'o'); if (!['inyeccion', 'infusion'].includes(route)) continue;
    const ev = arr(it.evidence), txt = ev.join(' '), unit = String(it.unit || '').trim(), amt = num(it.amount), mol = String(it.molecule || '').trim();
    if (!quoted(ev)) { rej.push(route + ': evidence is not a verbatim quote of the PIL'); continue; }
    if (!(amt > 0) || !/^(mg|g|UI|IU)$/i.test(unit) || !(numIn(it.amount, txt) || amtInPil(it.amount, unit)) || !mol) { rej.push(route + ': strength / unit / molecule not stated in the quote'); continue; }
    let vol = it.volume_ml == null || it.volume_ml === '' ? null : num(it.volume_ml); if (vol != null && (!(vol > 0) || !numIn(it.volume_ml, txt))) vol = null;
    const dil = []; for (const d of (Array.isArray(it.diluents) ? it.diluents : [])) { const nm = String((d && d.name) || '').trim(); if (!nm) continue; let pct = d.pct == null || d.pct === '' ? null : num(d.pct); if (pct != null && (!(pct > 0) || !numIn(d.pct, txt))) pct = null; dil.push({ name: nm, pct }); }
    if (!dil.length) { rej.push(route + ': no diluent named'); continue; }
    let y = null; const m = String(it.final_conc || '').match(/(\d+(?:[.,]\d+)?)(?:\s*a\s*(\d+(?:[.,]\d+)?))?\s*(mg\s*\/\s*ml|%)/i);
    if (m && pilN.includes(norm(m[1])) && (!m[2] || pilN.includes(norm(m[2])))) { const k = /mg/i.test(m[3]) ? 0.1 : 1, f = v => String(Math.round(num(v) * k * 1e4) / 1e4).replace('.', ','); y = m[2] ? f(m[1]) + ' a ' + f(m[2]) : f(m[1]); }
    ok.push({ route, molecule: mol, amount: amt, unit: unit.toUpperCase() === 'IU' ? 'UI' : unit, volume_ml: vol, diluents: dil, y, evidence: ev });
  }
  facts.recon = ok; if (!ok.length && rej.length) facts.rejected.recon = rej.join('; ');
}
// ---- ingredient names in Spanish: kept only when the quoted sentence is a verbatim PIL sentence AND contains the Spanish name (partial answers are fine, names never trigger a retry)
if (prep.wanted.includes('names') && !facts.names && (gotAns || pass === 2)) {
  const a = ans.names || {}, items = Array.isArray(a.items) ? a.items : [], asked = new Set((prep.names_list || []).map(x => String(x).toLowerCase())), ok = {}, ai = {};
  for (const it of items) {
    const en = String((it && it.english) || '').trim(), es = String((it && it.spanish) || '').trim(), ev = arr(it && it.evidence);
    if (!en || !es || !asked.has(en.toLowerCase()) || /\d/.test(es) || es.length > 70) continue;
    if (prep.mode !== 'translate' && quoted(ev) && norm(ev.join(' ')).includes(norm(es))) { ok[en.toLowerCase()] = es; continue; }   // a verbatim PIL sentence contains the name: verified
    if (norm(es) !== norm(en)) ai[en.toLowerCase()] = es;   // no Spanish source to quote: the AI's own translation, kept apart and flagged on the artwork notes
  }
  facts.names = ok; facts.names_ai = ai;
}
const missing = prep.wanted.filter(k => !facts[k]);
const unresolved = pass === 1 && missing.length > 0;
let retry_prompt = null;
if (unresolved) {   // second look, only for what failed, told why the first answer was rejected
  const NL = String.fromCharCode(10);
  const notes = missing.map(k => "- " + k + ": first answer rejected because " + facts.rejected[k]).join(NL);
  retry_prompt = [
    "Product: " + prep.product_line, "",
    "Only these keys are still missing: " + missing.join(", ") + ". A previous attempt was rejected:", notes,
    "Return JSON with exactly these keys: {", "  " + missing.map(k => prep.docs[k]).join("," + NL + "  "), "}",
    "For each key add absent_reason (string) when its values are null.",
    "Re-read the WHOLE leaflet below, including the last sections (instructions for healthcare professionals, instructions for use, reconstitution tables). Quote the sentence(s) word for word. If the leaflet really does not state it, return null for that key with absent_reason.", "",
    "FULL PIL:", pil].join(NL);
}
return [{ json: { facts, missing, unresolved, retry_prompt, pass } }];
