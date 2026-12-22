/* Filtre par formulaire (jsdom, données fictives). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_filtre_formulaire.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis-web-x/' });
const w = dom.window;
['engine.js', 'lecture_directe.js', 'audit_elements.js', 'fiabilite.js', 'audit_synthese.js', 'ui.js'].forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')));
const DHA = w.DHA;
const noms = [];
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { noms.push(this.download); };
const de = (id, name, ds, x) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', aggregationType: 'SUM', dataSetElements: ds.map((i) => ({ dataSet: { id: i } })) }, x);
const ind = (id, name, n, d) => ({ id, name, numerator: n, denominator: d, indicatorType: { id: 'T', name: 'P', factor: 100 }, indicatorGroups: [] });
const data = Object.assign({}, JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), {
  dataSets: [{ id: 'DSsmi000001', name: 'SMI mensuel', periodType: 'Monthly', organisationUnits: 1 }, { id: 'DSpal000001', name: 'Paludisme', periodType: 'Monthly', organisationUnits: 0 }],
  dataElements: [de('DEsmi000001', 'CPN1', ['DSsmi000001']), de('DEsmi000002', 'CPN4', ['DSsmi000001']), de('DEsmi000003', 'Observations', ['DSsmi000001'], { valueType: 'LONG_TEXT' }), de('DEpal000001', 'TDR', ['DSpal000001']), de('DEpal000002', 'TDR+', ['DSpal000001'])],
  indicators: [ind('INsmi000001', 'Taux CPN4', '#{DEsmi000002}', '#{DEsmi000001}'), ind('INsmi000002', 'Taux CPN4 bis', '#{DEsmi000002}', '#{DEsmi000001}'), ind('INpal000001', 'Positivité', '#{DEpal000002}', '#{DEpal000001}'), ind('INpal000002', 'Positivité bis', '#{DEpal000002}', '#{DEpal000001}')],
});
(async () => {
  const root = w.document.getElementById('app');
  const ctl = DHA.mountUI(root, { api: async () => ({ headers: [], rows: [] }) });
  await new Promise((r) => setTimeout(r, 30));
  ctl.loadSnapshot({ meta: { source: 't', takenAt: new Date().toISOString() }, data }, 'find');
  const box = root.querySelector('.dha');
  const choisir = (f, v) => { const s = box.querySelector(`select[data-f="${f}"]`); s.value = v; s.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const fres = () => box.querySelector('#fres').textContent;
  const total = ctl.state.findings.length;
  assert.ok(/INpal000001/.test(fres()) && /INsmi000001/.test(fres()), 'sans filtre : tout');
  choisir('form', 'DSsmi000001');
  assert.ok(/INsmi000001/.test(fres()) && !/pal00000/.test(fres()), 'SMI seulement');
  const nb = Number(/^\s*([\d\s\u202f]+) constat/.exec(fres())[1].replace(/\D/g, ''));
  assert.ok(nb > 0 && nb < total);
  // compteurs de gravité et de règles recalculés sur le formulaire
  assert.ok(box.querySelector('select[data-f="sevsel"] option').textContent.includes('(' + nb + ')'), 'compteur gravité');
  assert.ok(box.querySelector('#rulesel option').textContent.includes('(' + nb + ')'), 'compteur règles');
  assert.ok(box.querySelector('#rulesel option[value="R01"]').textContent.includes('(2)'), 'R01 : 2 au lieu de 4');
  choisir('rulesel', 'R01');
  assert.strictEqual(box.querySelectorAll('#fres tbody tr').length, 2);
  box.querySelector('button[data-a="csv"]').click();
  assert.ok(noms.some((n) => /^constats_dhis2_SMI_mensuel_/.test(n)), 'nom du fichier : ' + noms);
  box.querySelector('button[data-a="frpt"]').click();
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(noms.some((n) => /^constats_SMI_mensuel_R01_/.test(n)), 'rapport : ' + noms);
  choisir('form', '');
  assert.ok(box.querySelector('select[data-f="sevsel"] option').textContent.includes('(' + total + ')'), 'retour à tout');
  // audit des éléments : liste tirée du formulaire, sans l'élément texte
  ctl.go('fia');
  choisir('fiaform', 'DSsmi000001');
  box.querySelector('button[data-a="fiaformgo"]').click();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepStrictEqual([...ctl.state.fia.ids], ['DEsmi000001', 'DEsmi000002']);
  assert.ok(/1 élément\(s\) non numérique/.test(box.textContent), 'éléments non numériques signalés');
  assert.ok(box.querySelector('button[data-a="fialance"]'), 'audit prêt');
  console.log('Filtre par formulaire : ok (' + nb + ' constats sur ' + total + ')');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
