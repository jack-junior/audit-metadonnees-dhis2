/* Test de l'onglet Fiabilité (jsdom). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_ui_fiabilite.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis-web-x/' });
const w = dom.window;
['engine.js', 'audit_elements.js', 'fiabilite.js', 'ui.js'].forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')));
const DHA = w.DHA;
const de = (id, name, extra) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', aggregationType: 'SUM', zeroIsSignificant: true, dataSetElements: [{ dataSet: { id: 'DS1' } }] }, extra);
const E = DHA.EMPTY_DATA;
const data = Object.assign({}, JSON.parse(JSON.stringify(E)), {
  dataElements: [de('qHcOJpFYXlI', 'CPN4+'), de('Otwf6t8LriB', 'CPN1')],
  validationRules: [{ id: 'VR9', name: 'Règle propre à DHIS2', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{Otwf6t8LriB}' }, rightSide: { expression: '#{qHcOJpFYXlI}+1' } }],
  dataSets: [{ id: 'DS1', name: 'Mensuel', periodType: 'Monthly', organisationUnits: 3, categoryCombo: { id: 'CC0' } }],
});
const snap = { meta: { source: 'https://dhis.test', takenAt: new Date().toISOString() }, data };
// api factice : CPN4+ > CPN1 dans une formation
const api = async () => ({ headers: [{ name: 'dx' }, { name: 'pe' }, { name: 'ou' }, { name: 'value' }], metaData: { items: { OU1: { name: 'FS1' }, '202601': { name: 'janv. 2026' } } }, rows: [['qHcOJpFYXlI', '202601', 'OU1', '9'], ['Otwf6t8LriB', '202601', 'OU1', '5']] });
(async () => {
  const ctl = DHA.mountUI(w.document.getElementById('app'), { api });
  ctl.loadSnapshot(snap, 'snap');
  ctl.state.fia.ids = ['qHcOJpFYXlI', 'Otwf6t8LriB', 'AAAAAAAAAAA'];
  ctl.go('fia');
  const root = w.document.getElementById('app').shadowRoot || w.document.getElementById('app');
  let txt = root.textContent;
  if (!txt.includes('Audit des éléments') || !txt.includes('CPN4+')) throw new Error('Onglet Fiabilité vide');
  if (!txt.includes('Introuvable')) throw new Error('Identifiant introuvable non signalé');
  console.log('avant évaluation :', ctl.state.fia.res.rows.map((r) => r.id + '=' + r.verdict).join(' '));
  ctl.state.fia.viol = await DHA.fiab.evalues(api, ctl.state.fia.ids, 'LAST_12_MONTHS', 'USER_ORGUNIT_CHILDREN', null, snap);
  if (!ctl.state.fia.viol['V:VR9']) throw new Error('Règle DHIS2 non évaluée');
  ctl.state.fia.res = null; ctl.go('fia');
  const r = ctl.state.fia.res.rows.find((x) => x.id === 'qHcOJpFYXlI');
  if (r.verdict !== 'nonfiable') throw new Error('Violation CPN4+ > CPN1 non détectée : ' + r.verdict);
  // bouton « Lancer l'audit » : doit aller au bout sans exception et remplir l'audit
  root.querySelector('button[data-a="fialance"]').click();
  for (let i = 0; i < 50 && !ctl.state.fia.audit; i++) await new Promise((x) => setTimeout(x, 20));
  if (!ctl.state.fia.audit) throw new Error('Audit non terminé : ' + ctl.state.fia.prog);
  await new Promise((x) => setTimeout(x, 100));
  if (!/Audit terminé/.test(ctl.state.fia.prog)) throw new Error('État final inattendu : ' + ctl.state.fia.prog);
  const html = DHA.fiab.toHtml(Object.assign({ audit: ctl.state.fia.audit }, ctl.state.fia.res), { evalue: { periodes: 'x', ou: 'y' } });
  if (!html.includes('1 / 1')) throw new Error('Violation absente du rapport');
  if (!r.dhisRegles.length || r.dhisRegles[0].violations.n !== 1) throw new Error('Violation de la règle DHIS2 non retenue');
  if (html.includes('Méthode et limites')) throw new Error('Section limites encore présente');
  console.log('Onglet Fiabilité : affichage, évaluation et rapport ok.');
})().catch((e) => { console.error(e); process.exit(1); });
