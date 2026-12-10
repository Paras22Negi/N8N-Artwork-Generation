// Reads a node script, resolves //#include directives (recursively) and injects shared assets (logo vector).
const fs = require('fs'), path = require('path');
const inc = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^\/\/#include (.+)$/gm, (_, p) => inc(p.trim()));
module.exports = f => inc(f).replace('__LOGO_JSON__', () => fs.readFileSync(path.join(__dirname, 'assets', 'logo.json'), 'utf8'));
