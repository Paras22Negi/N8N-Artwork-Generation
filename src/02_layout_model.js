// Node 2 — Build Layout Model (carton, SOP 2.3.x)
// spec -> one layout model per component, all coordinates in mm on the page.
// The HTML renderer (node 3) only draws this model, it makes no layout decisions.
const input = $input.first().json;
const spec = input.spec;
//#include lib/common.js
//#include lib/content.js
//#include lib/stack.js
//#include lib/decl_table.js
//#include builders/carton.js
//#include builders/foil.js
//#include builders/label.js
//#include builders/insert.js
//#include builders/tube.js
//#include builders/sachet.js
//#include builders/container.js

// component type -> builder. A builder takes the component (type, L/W/H or W/H, style, ...) and returns a layout model.
const BUILDERS = [
  [/Carton/, typeof buildCarton === 'function' ? buildCarton : null],
  [/^Foil/, typeof buildFoil === 'function' ? buildFoil : null],
  [/^Label|Sticker/, typeof buildLabel === 'function' ? buildLabel : null],
  [/^Insert/, typeof buildInsert === 'function' ? buildInsert : null],
  [/^Tube/, typeof buildTube === 'function' ? buildTube : null],
  [/^Sachet/, typeof buildSachet === 'function' ? buildSachet : null],
  [/^Container/, typeof buildContainer === 'function' ? buildContainer : null],
];
const models = [], skipped = [];
for (const c of spec.components) {
  const hit = BUILDERS.find(([re, fn]) => re.test(c.type) && fn);
  if (hit && (c.supported !== false || !/Carton/.test(c.type))) { try { models.push(hit[1](c)); } catch (e) { skipped.push({ type: c.type, reason: 'builder error: ' + e.message }); } }
  else skipped.push({ type: c.type, reason: 'component type not built yet' });
}
return [{ json: { spec, models, skipped, assumptions: input.assumptions, warnings: input.warnings, notes } }];
