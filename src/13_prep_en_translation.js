//#include lib/common.js
//#include lib/en_blocks.js
// Node 13 — Prep EN Translation: collect every text string of the finished Spanish artwork HTML and build the AI request (Spanish -> English, comprehension copy).
// The layout, diagrams and numbers are never touched: only the visible text is replaced afterwards by node 14.
const it = $('Name Artwork File').first().json;
const body = ($('Webhook').first().json.body) || {};
const html = String(it.html || '');
const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// insert pages stay as they are (any language is fine there); every other section and the title is translated
const noStyle = html.replace(/<style[\s\S]*?<\/style>/g, '').split(/(?=<section )/).filter(s => !/^<section [^>]*data-component="Insert/i.test(s)).join('');
const seen = new Set(), strings = [];
const addStr = t => { if (!t || seen.has(t)) return; seen.add(t); if (!/[A-Za-zÀ-ÿ]{2}/.test(t)) return; strings.push(t); };   // numbers, codes, symbols stay as they are
// positioned text blocks are translated as whole UNITS (a paragraph is one unit, so words cannot move between its lines); everything else line by line
for (const part of noStyle.split(EN_DIV_SPLIT)) {
  const d = EN_DIV_SPLIT.test(part) ? enParseDiv(part) : null;
  if (d) { addStr(d.unit); continue; }
  for (const m of part.matchAll(/>([^<>]+)</g)) addStr(dec(m[1]).trim());
}
// reference material: the QQ (English names are copied from it when it is English) and the record's names
const docs = n => { try { return $(n).first().json.docs || []; } catch (e) { return []; } };
const pick = d => d.find(x => x && x.isPrimary && x.text) || d.find(x => x && x.text) || {};
const qq = pick(docs('Extract QQF Text'));
const qqText = String(qq.text || '').slice(0, 7000);
let spec = {}; try { spec = $('Normalise Spec').first().json.spec || {}; } catch (e) {}
const pairs = [];
if (body.spanish && body.product_name) pairs.push(String(body.spanish) + ' => ' + String(body.product_name));
const PINNED = /* [[PLACEHOLDER: pinned SOP glossary for the English copy (Spanish -> English). Production table has 25 entries; shape kept, values removed.]] */ [
  "[[PLACEHOLDER]]",
  // ... 24 more entries in production
];
const system = 'You are a pharmaceutical artwork translator (Spanish -> English). Translate indexed lines of printed packaging text. Return exactly one line per input: [INDEX] English text. Each input is one complete printed block: translate it as a whole, never move words to another index.\n' +
  'Tags: keep <b>...</b> around the translated words that were bold. The mark ¶ is a hard line break: keep the same NUMBER of ¶. A ¶ can fall inside one phrase (e.g. "Suspensión ¶ oral"): translate the whole phrase into natural English first ("Oral ¶ suspension", never "Suspension ¶ oral") and then place the ¶ where the line break reads best. Keep the English short (printed packaging has little room): no extra words.\n' +
  'RULES (violation = regulatory error): never add, remove, merge, split or reorder lines (same [INDEX] in = same [INDEX] out). Never change numbers, units, strengths, percentages, codes, batch/lot formats, dates, URLs, company names, brand names (e.g. ExamplePharma), pharmacopoeia codes (USP/BP/EP), country names or barcodes. If a line is already English or untranslatable, return it unchanged.\n' +
  'The PINNED GLOSSARY and the PRODUCT NAME PAIRS are binding. Active ingredient and excipient names: use the English names printed in the QQ REFERENCE when it is English; if the QQ is Spanish, translate to the standard English INN / pharmacopoeia name. Keep the same capitalization style as the source line (UPPERCASE stays uppercase). Keep "q.s." instead of "c.s.p.". Use plain, formal regulatory English.\n' +
  'Output only the [INDEX] lines, no commentary.';
const NL = String.fromCharCode(10);
const head = '--- PINNED GLOSSARY (Spanish => English) ---' + NL + PINNED.join(NL) + NL + NL + '--- PRODUCT NAME PAIRS ---' + NL + (pairs.join(NL) || '(none)') + NL + NL + '--- QQ REFERENCE ---' + NL + (qqText || '(not available)') + NL + NL + '--- TRANSLATE ALL LINES BELOW (keep the [INDEX] numbers) ---' + NL;
const CH = 70, items = [];
const mkReq = (from, to) => ({ model: 'deepseek/deepseek-v4-flash-0731', temperature: 0, max_tokens: 40000, messages: [{ role: 'system', content: system }, { role: 'user', content: head + strings.slice(from, to).map((s, i) => '[' + (from + i + 1) + '] ' + s).join(NL) }] });
for (let i = 0; i < strings.length; i += CH) items.push({ json: { req: mkReq(i, Math.min(strings.length, i + CH)), strings: i === 0 ? strings : undefined, n: strings.length } });
if (!items.length) items.push({ json: { req: mkReq(0, 0), strings, n: 0 } });
return items;
