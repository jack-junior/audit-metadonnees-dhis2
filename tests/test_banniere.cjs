/* Bannière de nouvelle version. Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_banniere.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const w = new JSDOM('<!doctype html><body><div id="app"></div></body>', { url: 'https://a.org/dhis/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')).content_scripts[0].js.filter((f) => f.startsWith('src/')).forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')));
async function monter(info) {
  const el = w.document.createElement('div'); w.document.body.appendChild(el);
  let clics = 0;
  w.DHA.mountUI(el, { mode: 'dhis', api: async () => ({}), baseUrl: 'https://a.org/dhis', checkUpdate: async () => info, ouvrirMaj: () => { clics++; } });
  await new Promise((r) => setTimeout(r, 50));
  const r = el.shadowRoot || el;
  return { t: r.textContent, b: (a) => r.querySelector(`[data-a="${a}"]`), lien: r.querySelector('a[href^="https://exemple"]'), clics: () => clics };
}
(async () => {
  const info = { version: '99.0.0', download: 'https://exemple.org/', notes: ['<b>x</b>'] };
  let v = await monter({ ...info, paquet: { sha256: 'x', taille: 1 } });
  assert.ok(/nouvelle version/.test(v.t) && /<b>x<\/b>/.test(v.t) && !v.lien);
  v.b('updgo').click(); assert.strictEqual(v.clics(), 1);
  v = await monter(info); assert.ok(v.lien && !v.b('updgo') && /Copier tout son contenu/.test(v.t), 'sans paquet : mise à jour à la main');
  v = await monter({ ...info, version: '0.0.1' }); assert.ok(!/nouvelle version/.test(v.t));
  console.log('Bannière de nouvelle version : ok'); process.exit(0);
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
