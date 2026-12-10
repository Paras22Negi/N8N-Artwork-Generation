// SOP fixed legends: Spanish printed text -> English wording given by the SOP (tables 2.3 / 2.4 / 3.1 / 3.2 / 3.3). Used by node 14 so these are NEVER free-translated by the AI.
const SOP_LEGENDS = /* [[PLACEHOLDER: fixed SOP legends, Spanish -> English pairs. Production table has 35 entries; shape kept, values removed.]] */ [
  ["[[PLACEHOLDER]]", "[[PLACEHOLDER]]"],
  // ... 34 more entries in production
];
const slNorm = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/¶/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/\s+:/g, ':').replace(/:(?=\S)/g, ': ').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
const SL_MAP = new Map(SOP_LEGENDS.map(([es, en]) => [slNorm(es), en]));
// returns the SOP English for a Spanish unit (keeps <b> wrapping and the number of ¶ breaks) or null when the unit is not a fixed legend
function enLegend(unit) {
  const key = slNorm(unit);
  let en = SL_MAP.get(key);
  if (!en) { const m = /^vencimiento\s+"?\s*(\d+)\s*"?\s+meses a partir de la fecha de fabricacion$/.exec(key); if (m) en = 'Expiry: ' + m[1] + ' months from the date of Mfg.'; }
  if (!en) return null;
  const hard = (String(unit).match(/¶/g) || []).length;
  if (hard) {   // spread the same number of hard breaks over the English words
    const segs = String(unit).replace(/<[^>]*>/g, '').split('¶').map(x => x.trim().length), tot = segs.reduce((x, y) => x + y, 0) || 1;
    let acc = 0, last = 0, outp = '';
    for (let k = 0; k < hard; k++) {
      acc += segs[k]; let cut = Math.round(en.length * acc / tot);
      let l = en.lastIndexOf(' ', cut), r = en.indexOf(' ', cut); if (l <= last) l = -1; if (r < 0) r = -1;
      cut = l < 0 ? r : r < 0 ? l : (cut - l <= r - cut ? l : r); if (cut <= last) continue;
      outp += en.slice(last, cut) + ' ¶'; last = cut;
    }
    en = outp + en.slice(last);
  }
  const b = /^\s*<b>([^<]*)<\/b>\s*(.*)$/.exec(String(unit));
  if (b && b[2].trim() && /:/.test(en)) { const c = en.indexOf(':') + 1; return '<b>' + en.slice(0, c) + '</b>' + en.slice(c); }
  if (/^\s*<b>[^<]*<\/b>\s*$/.test(String(unit))) return '<b>' + en + '</b>';
  return en;
}
