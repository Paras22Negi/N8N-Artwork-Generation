// Local harness: runs the workflow's code nodes exactly as n8n does (same scripts, same order), no n8n needed.
// usage: node tools/run_local.js [webhook.json] [pil.json] [out-name]
//   default: the synthetic sample in config/ -> out/sample.html (+ .model.json, report printed)
// Covers: Resolve From Artwork -> Normalise Spec -> Build Layout Model -> Render HTML.
// Not covered here (they call external services): document download / extraction, the PIL AI steps,
// HTML -> PDF conversion, WorkDrive upload and the Zoho comment.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const build = require(path.join(ROOT, 'src', 'build_node.js'));
const WH = process.argv[2] || path.join(ROOT, 'config', 'sample-webhook.json');
const PJ = process.argv[3] || path.join(ROOT, 'config', 'sample-pil.json');
const NAME = process.argv[4] || 'sample';

let wh = JSON.parse(fs.readFileSync(WH, 'utf8'));
if (Array.isArray(wh)) wh = wh[0];
const P = fs.existsSync(PJ) ? JSON.parse(fs.readFileSync(PJ, 'utf8')) : {};

// upstream node outputs the scripts read through $('<node name>')
const nodes = { 'Webhook': [wh], 'Extract PDF Metadata': [{}], 'Extract PIL text': P.extract_pil || [], 'Extract QQF Text': P.extract_qqf || [] };
const $ = n => ({ first: () => ({ json: (nodes[n] || [])[0] }), all: () => (nodes[n] || []).map(j => ({ json: j })) });
const run = (file, input) => new Function('$input', '$', build(file))({ first: () => ({ json: input }), all: () => [{ json: input }] }, $)[0].json;

const pre = run('00_resolve_from_artwork.js', {});
nodes['Resolve From Artwork'] = [pre];
const spec = run('01_normalise_spec.js', pre);
const model = run('02_layout_model.js', spec);
const out = run('03_render_html.js', model);

const dir = path.join(ROOT, 'out');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, NAME + '.html'), out.html);
fs.writeFileSync(path.join(dir, NAME + '.model.json'), JSON.stringify(model.models, null, 1));
console.log(JSON.stringify(out.report, null, 1));
console.log('wrote out/' + NAME + '.html', out.html.length, 'bytes');
