// lib/content.js - fixed SOP legends (Spanish), composition parsing, excipient warnings. Needs global `spec`.
// ---------- fixed legends (SOP section 3, Spanish column) -------------------------------------
const L = {
  composicion: 'Composición:', storage: 'Almacenamiento: [[SOP STORAGE LEGEND]]',
  discard: '[[SOP DISCARD LEGEND]]',
  pediatric: '[[SOP KEEP-OUT-OF-REACH LEGEND]]',
  addInfo: 'Información: [[SOP SEE-INSERT LEGEND]]', method: 'Preparación: [[SOP PREPARATION LEGEND]]',
  rx: 'VENTA BAJO PRESCRIPCIÓN MÉDICA', otc: 'PRODUCTO DE VENTA LIBRE', hosp: '[[SOP HOSPITAL-USE LEGEND]]',
  addr: ['Fabricado en [[COUNTRY]] por:', '[[MANUFACTURER NAME]]', '[[DISTRIBUTOR, COUNTRY]]'],
  excHead: '[[SOP MANDATORY-EXCIPIENTS HEADING]]',
};
const BATCH = [['Código', spec.product_code], ['Lote No.', ''], ['Fecha Fab.', ''], ['Vence', '']];
const EXC_WARN = /* [[PLACEHOLDER: excipient warning wordings from the company SOP (section 3.4.1). Production table has 5 entries; shape kept, values removed.]] */ [
  // SOP 3.4.1 (carton + insert); matched on the English composition text
  [/tartrazin/i, "[[PLACEHOLDER]]", "[[PLACEHOLDER]]"],
  // ... 4 more entries in production
];
const FORM_ES = [
  [/sachet/i, 'sobre'],
  [/film[- ]coated (controlled|modified)[- ]release tablet/i, 'tableta recubierta de liberación controlada'], [/film[- ]coated (prolonged|extended|sustained)[- ]release tablet/i, 'tableta recubierta de liberación prolongada'], [/(controlled|modified)[- ]release tablet/i, 'tableta de liberación controlada'],
  [/film[- ]coated tablet/i, 'tableta recubierta'], [/enteric[- ]coated tablet/i, 'tableta recubierta entérica'],
  [/chewable tablet/i, 'tableta masticable'], [/(prolonged|extended|sustained)[- ]release tablet/i, 'tableta de liberación prolongada'],
  [/delayed[- ]release tablet/i, 'tableta de liberación retardada'], [/soft gelatin capsule/i, 'cápsula de gelatina blanda'],
  [/(hard gelatin )?capsule/i, 'capsula'], [/(uncoated |bilayer(ed)? )?tablet/i, 'tableta'],
];

// ---------- Spanish ingredient names (management 2026-12-02: excipient / ingredient names in a Spanish artwork are Spanish) -----------------
// Used only when the record has no Spanish composition (spec.composition_es empty). Names that are not in these tables are kept in English and listed in `notes`.
const ING_ES = {
  'titanium dioxide': 'Dióxido de titanio', 'sunset yellow': 'Amarillo anaranjado S', 'sunset yellow fcf': 'Amarillo anaranjado S', 'tartrazine': 'Tartrazina', 'erythrosine': 'Eritrosina', 'ponceau 4r': 'Ponceau 4R',
  'quinoline yellow': 'Amarillo de quinoleína', 'brilliant blue': 'Azul brillante', 'brilliant blue fcf': 'Azul brillante FCF', 'indigo carmine': 'Carmín de índigo', 'carmoisine': 'Carmoisina', 'allura red': 'Rojo allura',
  'iron oxide red': 'Óxido de hierro rojo', 'iron oxide yellow': 'Óxido de hierro amarillo', 'iron oxide black': 'Óxido de hierro negro', 'amaranth': 'Amaranto', 'patent blue': 'Azul patente', 'caramel': 'Caramelo',
  'sucrose': 'Sacarosa', 'sorbitol solution': 'Solución de sorbitol', 'sorbitol': 'Sorbitol', 'glycerol': 'Glicerol', 'glycerin': 'Glicerina', 'glycerine': 'Glicerina', 'propylene glycol': 'Propilenglicol', 'polysorbate 80': 'Polisorbato 80', 'polysorbate 20': 'Polisorbato 20',
  'methyl hydroxybenzoate': 'Metilhidroxibenzoato', 'propyl hydroxybenzoate': 'Propilhidroxibenzoato', 'methyl paraben': 'Metilparabeno', 'methylparaben': 'Metilparabeno', 'propyl paraben': 'Propilparabeno', 'propylparaben': 'Propilparabeno',
  'sodium benzoate': 'Benzoato de sodio', 'benzoic acid': 'Ácido benzoico', 'sorbic acid': 'Ácido sórbico', 'potassium sorbate': 'Sorbato de potasio', 'aspartame': 'Aspartame', 'saccharin sodium': 'Sacarina sódica', 'sodium saccharin': 'Sacarina sódica',
  'citric acid': 'Ácido cítrico', 'citric acid monohydrate': 'Ácido cítrico monohidrato', 'sodium citrate': 'Citrato de sodio', 'sodium chloride': 'Cloruro de sodio', 'water for injection': 'Agua para inyección', 'water for injections': 'Agua para inyección', 'purified water': 'Agua purificada',
  'magnesium stearate': 'Estearato de magnesio', 'stearic acid': 'Ácido esteárico', 'microcrystalline cellulose': 'Celulosa microcristalina', 'lactose': 'Lactosa', 'lactose monohydrate': 'Lactosa monohidrato', 'anhydrous lactose': 'Lactosa anhidra',
  'starch': 'Almidón', 'maize starch': 'Almidón de maíz', 'corn starch': 'Almidón de maíz', 'pregelatinised starch': 'Almidón pregelatinizado', 'pregelatinized starch': 'Almidón pregelatinizado', 'povidone': 'Povidona', 'talc': 'Talco', 'colloidal silicon dioxide': 'Dióxido de silicio coloidal',
  'croscarmellose sodium': 'Croscarmelosa sódica', 'sodium starch glycolate': 'Glicolato sódico de almidón', 'hydroxypropyl methylcellulose': 'Hidroxipropilmetilcelulosa', 'hypromellose': 'Hipromelosa', 'polyethylene glycol': 'Polietilenglicol', 'mannitol': 'Manitol',
  'xanthan gum': 'Goma xantana', 'sodium hydroxide': 'Hidróxido de sodio', 'hydrochloric acid': 'Ácido clorhídrico', 'benzyl alcohol': 'Alcohol bencílico', 'cetostearyl alcohol': 'Alcohol cetoestearílico', 'liquid paraffin': 'Parafina líquida', 'white soft paraffin': 'Parafina blanda blanca',
  'chlorocresol': 'Clorocresol', 'disodium edetate': 'Edetato disódico', 'sodium metabisulphite': 'Metabisulfito de sodio', 'sodium metabisulfite': 'Metabisulfito de sodio', 'sodium acetate': 'Acetato de sodio', 'dibasic sodium phosphate': 'Fosfato disódico', 'monobasic sodium phosphate': 'Fosfato monosódico',
  'ferric hydroxide in complex with': 'Hidróxido férrico en complejo con', 'elemental iron': 'hierro elemental',
  'approved colours used in empty capsule shells': 'Colorantes aprobados utilizados en la cápsula vacía', 'approved colors used in empty capsule shells': 'Colorantes aprobados utilizados en la cápsula vacía',
  '(as enteric coated pellets)': '(como pellets con recubrimiento entérico)',
  '(both together correspond to sodium valproate': '(Ambos juntos corresponden a valproato de sodio',
  'sterile polymyxin b sulfate': 'Sulfato de Polimixina B (Estéril)', 'polymyxin b sulfate': 'Sulfato de Polimixina B', 'sodium valproate': 'Valproato de sodio', 'valproic acid': 'Ácido valproico',
};
const API_ES = {   // active ingredients (bases): salts are composed below (Spanish puts the salt first: "Trihidrato de Amoxicilina")
  'amoxicillin': 'Amoxicilina', 'atorvastatin': 'Atorvastatina', 'ceftriaxone': 'Ceftriaxona', 'cetirizine': 'Cetirizina', 'dexamethasone': 'Dexametasona', 'metronidazole': 'Metronidazol', 'omeprazole': 'Omeprazol', 'esomeprazole': 'Esomeprazol',
  'amitriptyline': 'Amitriptilina', 'polymyxin b': 'Polimixina B', 'bismuth subsalicylate': 'Subsalicilato de bismuto', 'paracetamol': 'Paracetamol', 'ibuprofen': 'Ibuprofeno', 'diclofenac': 'Diclofenaco', 'ciprofloxacin': 'Ciprofloxacino',
  'azithromycin': 'Azitromicina', 'clarithromycin': 'Claritromicina', 'ranitidine': 'Ranitidina', 'ondansetron': 'Ondansetrón', 'clindamycin': 'Clindamicina', 'gentamicin': 'Gentamicina', 'cefuroxime': 'Cefuroxima', 'cefixime': 'Cefixima',
  'ketoconazole': 'Ketoconazol', 'clobetasol propionate': 'Propionato de clobetasol', 'betamethasone': 'Betametasona', 'silver sulfadiazine': 'Sulfadiazina de plata', 'metformin': 'Metformina', 'losartan': 'Losartán', 'amlodipine': 'Amlodipino',
  'empagliflozin': 'Empagliflozina', 'triamcinolone acetonide': 'Acetónido de triamcinolona', 'levofloxacin': 'Levofloxacino', 'fluconazole': 'Fluconazol', 'pantoprazole': 'Pantoprazol', 'prednisolone': 'Prednisolona',
};
const SALT_FIRST = { hydrochloride: 'Clorhidrato de', dihydrochloride: 'Diclorhidrato de', trihydrate: 'Trihidrato de', monohydrate: 'Monohidrato de', dihydrate: 'Dihidrato de', sulfate: 'Sulfato de', sulphate: 'Sulfato de', phosphate: 'Fosfato de', maleate: 'Maleato de', benzoate: 'Benzoato de', acetate: 'Acetato de', citrate: 'Citrato de', tartrate: 'Tartrato de', succinate: 'Succinato de', besylate: 'Besilato de', fumarate: 'Fumarato de', mesylate: 'Mesilato de' };
const SALT_ADJ = { sodium: ['sódica', 'sódico'], calcium: ['cálcica', 'cálcico'], potassium: ['potásica', 'potásico'], magnesium: ['magnésica', 'magnésico'] };
const untranslated = [], pilNamed = [], aiNamed = [];
// a PIL name replaces the dictionary only when it keeps the salt / hydrate words of the English name (the PIL often names just the active moiety: "metronidazol" for "Metronidazole Benzoate")
const SALT_RX = { hydrochloride: /clorhidrato/, dihydrochloride: /diclorhidrato|dihidrocloruro/, trihydrate: /trihidrato/, monohydrate: /monohidrato/, dihydrate: /dihidrato/, sulfate: /sulfato/, sulphate: /sulfato/, phosphate: /fosfato/, maleate: /maleato/, benzoate: /benzoato/, acetate: /acetato/, citrate: /citrato/, tartrate: /tartrato/, succinate: /succinato/, besylate: /besilato/, fumarate: /fumarato/, mesylate: /mesilato/, sodium: /s[oó]dic|sodio/, calcium: /c[aá]lcic|calcio/, potassium: /pot[aá]sic|potasio/, magnesium: /magn[eé]sic|magnesio/ };
const pilKeepsSalt = (en, es) => Object.keys(SALT_RX).every(tok => !new RegExp('\\b' + tok + '\\b', 'i').test(en) || SALT_RX[tok].test(String(es).toLowerCase()));
// Title Case of a composition name (SOP 1.3 / review 1-37): every word capitalised, connectors lower case, 'Eq. a' kept, words with digits untouched
function titleEs(s) { const m = String(s).match(/^(Eq\.?\s*a\s+)(.*)$/i), body = m ? m[2] : String(s); const t = body.split(/(\s+)/).map((w, k) => /^\s+$/.test(w) || /\d/.test(w) ? w : (k > 0 && /^(de|del|la|el|y|e|en|con|para|por)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(''); return m ? 'Eq. a ' + t : t; }
function esIngredient(raw) {
  const t = String(raw || '').trim(); if (!t) return raw;
  const eq = t.match(/^(Eq\.?\s*a)\s+(.+)$/i); if (eq) return 'Eq. a ' + esIngredient(eq[2]);
  const k = t.toLowerCase().replace(/\s+/g, ' ');
  const fromPil = spec.names_es && spec.names_es[k] && pilKeepsSalt(t, spec.names_es[k]) && spec.names_es[k]; if (fromPil) { if (!pilNamed.includes(t)) pilNamed.push(t); return fromPil.charAt(0).toUpperCase() + fromPil.slice(1); }   // the Spanish PIL's own name (verified quote)
  if (ING_ES[k]) return ING_ES[k];
  let sterile = '', kk = k; if (/^sterile\s+/.test(kk)) { sterile = ' (Estéril)'; kk = kk.replace(/^sterile\s+/, ''); }
  if (API_ES[kk]) return API_ES[kk] + sterile;
  const m = kk.match(/^(.+?)\s+(hydrochloride|dihydrochloride|trihydrate|monohydrate|dihydrate|sulfate|sulphate|phosphate|maleate|benzoate|acetate|citrate|tartrate|succinate|besylate|fumarate|mesylate)$/);
  if (m && API_ES[m[1]]) return SALT_FIRST[m[2]] + ' ' + API_ES[m[1]] + sterile;
  const a = kk.match(/^(.+?)\s+(sodium|calcium|potassium|magnesium)$/);
  if (a && API_ES[a[1]]) { const b = API_ES[a[1]], fem = /a$/i.test(b); return b + ' ' + SALT_ADJ[a[2]][fem ? 0 : 1] + sterile; }
  const fromAi = spec.names_ai && spec.names_ai[k] && pilKeepsSalt(t, spec.names_ai[k]) && spec.names_ai[k];   // AI translation, NOT checked against a Spanish source (user accepted 2026-12-02)
  if (fromAi) { if (!aiNamed.includes(t)) aiNamed.push(t); return fromAi.charAt(0).toUpperCase() + fromAi.slice(1); }
  if (!untranslated.includes(t)) untranslated.push(t);
  return t;
}

// ---------- composition (Spanish) ---------------------------------------------------------------
const notes = [];   // things a human must still confirm
function compositionItems() {
  const src = spec.composition_es || spec.composition_src || '';
  const isEs = !!spec.composition_es;
  const lines = src.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  let intro = null; const rows = []; let extra = [];
  for (let ln of lines) {
    ln = ln.replace(/\s+(USP|BP|IP|Ph\.?\s?Eur\.?)\b\.?/gi, '');                       // SOP 1.3.3 pharmacopoeia ban
    const mi = ln.match(/^(?:Each|Cada)\s+(.+?)\s+(?:contains?|contienen?)\s*:?\s*$/i);   // the record sometimes has "Each 100 ml contain" (no s, no colon)
    if (mi && !intro) {
      if (isEs) intro = (ln.replace(/\s*:\s*$/, '') + ':').replace(/(\d)\s*mL\b/g, '$1 ml');   // review 4-1 / 4-2: the unit is written lowercase "ml"
      else {
        const qty = mi[1].match(/^(\d+(?:[.,]\d+)?\s*(?:ml|mL|g|mg))\b/);   // "Each 5ml reconstituted suspension contains:" -> SOP 3.2.4 "Cada 5ml contiene:"
        let es = null; if (qty) es = qty[1].replace(/\s+/g, ''); else for (const [re, t] of FORM_ES) if (re.test(mi[1])) { es = t; break; }
        if (!es) { es = mi[1].toLowerCase(); notes.push('Composition intro: dosage form "' + mi[1] + '" has no Spanish mapping'); }
        intro = 'Cada ' + es + ' contiene:';
      }
      continue;
    }
    if (/^(colou?rs?|colorantes?)\s*:/i.test(ln)) {
      // SOP 1.3.2 + review rule 1-32: capitalise the first letter of every word of each colour name (conjunction stays lower case)
      const rawVal = ln.replace(/^(colou?rs?|colorantes?)\s*:\s*/i, '').trim(), val = (isEs && !/^colou?rs?\s*:/i.test(ln) ? rawVal : rawVal.split(/\s*(?:&|,|\band\b)\s*/i).map(x => esIngredient(x)).join(' y ')).replace(/[A-Za-zÁÉÍÓÚÑÜáéíóúñü][\wÁÉÍÓÚÑÜáéíóúñü]*/g, w => /^(y|and|e|o|de|del)$/i.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1));
      const plural = / and | y /i.test(val);   // SOP 1.3.2 + review 1-44: "Color" for one colour, "Colores" for several - the QQ word "Colorante" is not used
      extra.push((plural ? 'Colores: ' : 'Color: ') + val);
      continue;
    }
    let m = ln.match(/^(.*?)\s*\.{2,}\s*(.+)$/) || ln.match(/^(.*?\S)\s+((?:[\d.,]+\s*(?:mg|g|mcg|µg|ug|ml|mL|IU|UI|%)\b|q\.?s\.?|c\.?s\.?p\.?).*)$/i);
    if (/^\(/.test(ln)) m = null;   // keep the whole parenthetical line together (its quantity must not be split into the quantity column)
    let left = m ? m[1].trim() : ln, right = m ? m[2].trim() : '';
    if (!isEs) {
      left = left.replace(/^Eq\.?\s*to\b/i, 'Eq. a').replace(/^Excipients?$/i, 'Excipientes');
      right = right.replace(/^q\.?\s?s\.?$/i, 'c.s.p.');
      if (left.charAt(0) === '(') { const lk = left.toLowerCase(), key = Object.keys(ING_ES).find(k => k.charAt(0) === '(' && lk.startsWith(k)); if (key) left = ING_ES[key] + left.slice(key.length); }   // parenthetical line: the dictionary phrase is translated, the rest of the line (the quantity) stays on the same line
      else if (!/^Excipientes?$/i.test(left)) { left = esIngredient(left); left = titleEs(left); }   // translated from an English QQ: salt names in Title Case (SOP 1.3), also on the foil
    }
    if (isEs && !/^Excipientes?$/i.test(left) && left.charAt(0) !== '(' && !/^(base|agua)\b/i.test(left)) left = titleEs(left);   // Spanish QQ: names in Title Case (the QQ match is case-insensitive)
    // SOP "Base Replacement Rule" (review 6-2): "In a flavour / cream base" (or a bare "Base") q.s. is written "Excipientes c.s.p."
    if (!spec.composition_qq && /^(?:in\s+an?\s+|en\s+una\s+)?(?:[a-záéíóúñ-]+\s+){0,3}base(?:\s+(?:saborizada|de\s+\w+))?$/i.test(left) && /^(q\.?\s?s\.?|c\.?\s?s\.?\s?p\.?)$/i.test(right)) { left = 'Excipientes'; right = 'c.s.p.'; }
    rows.push({ left, right });
  }
  if (!isEs && aiNamed.length) notes.push('Composition names translated by AI (NOT checked against a Spanish PIL / QQ - confirm): ' + aiNamed.join('; '));
  if (!isEs && pilNamed.length) notes.push('Composition names taken from the Spanish PIL (verified quotes): ' + pilNamed.join('; '));
  if (!isEs && src) notes.push(untranslated.length ? 'Composition (Spanish) built from the English record text: these names are not in the Spanish dictionary and stay in English: ' + untranslated.join('; ') + ' - send body.composition_es or add them' : 'Composition (Spanish): ingredient names translated with the built-in dictionary - confirm against the Spanish QQF');
  return { intro: intro || 'Cada [forma farmacéutica] contiene:', rows, extra };
}
const COMP = compositionItems();
const excHits = EXC_WARN.filter(([re]) => re.test(spec.composition_src || ''));
notes.push('Excipient warnings (SOP 3.4.1) were checked against the composition text only; the QQF excipient list is not parsed yet');
