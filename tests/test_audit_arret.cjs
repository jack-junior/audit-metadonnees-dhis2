/* Bouton « Arrêter et garder le partiel » (jsdom). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_audit_arret.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis-web-x/' });
const w = dom.window;
['engine.js', 'lecture_directe.js', 'audit_elements.js', 'fiabilite.js', 'audit_synthese.js', 'dataset.js', 'ui.js'].forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')));
const DHA = w.DHA, id = 'qHcOJpFYXlI';
const data = Object.assign(JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), { dataSets: [{ id: 'F', name: 'SMI', periodType: 'Monthly' }], dataElements: [{ id, name: 'CPN4', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'F' } }] }],
  organisationUnits: [{ id: 'P', level: 1, name: 'P' }, { id: 'D', level: 2, name: 'D', parent: { id: 'P' } }, { id: 'U', level: 3, name: 'U', parent: { id: 'D' }, dataSets: [{ id: 'F' }] }] });
const api = async (p) => {
  if (p.startsWith('completeDataSet')) return {};
  const q = new URLSearchParams(p.split('?')[1]); await new Promise((r) => setTimeout(r, 15));
  return { dataValues: q.getAll('dataElement').map((d) => ({ dataElement: d, orgUnit: 'U', period: q.get('period'), value: '3' })) };
};
(async () => {
  const root = w.document.getElementById('app'), ctl = DHA.mountUI(root, { api });
  await new Promise((r) => setTimeout(r, 30));
  ctl.loadSnapshot({ meta: {}, data }, 'snap');
  Object.assign(ctl.state.fia, { ids: [id], source: 'direct', debut: '202301', fin: '202512', nd: 2, nf: 3 });
  ctl.go('fia');
  const box = root.querySelector('.dha');
  box.querySelector('[data-a="fialance"]').click();
  for (let i = 0; i < 100 && !/requête [1-9]/.test(box.textContent); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(/mois sur 36 lus/.test(box.querySelector('#fiaprog').textContent), box.querySelector('#fiaprog').textContent);
  box.querySelector('[data-a="fiastop"]').click();
  for (let i = 0; i < 200 && ctl.state.fia.busy; i++) await new Promise((r) => setTimeout(r, 10));
  const a = ctl.state.fia.audit;
  assert.ok(a && a.partiel && a.mois.length < 36 && a.mois.slice(-1)[0] === '202512', ctl.state.fia.prog);
  assert.ok(/Résultat partiel/.test(box.textContent) && box.querySelector('details.fel'), 'résultat affiché');
  assert.ok(!box.querySelector('[data-a="fiastop"]'));
  console.log('Arrêt avec résultat partiel : ok (' + a.mois.length + ' mois)');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
