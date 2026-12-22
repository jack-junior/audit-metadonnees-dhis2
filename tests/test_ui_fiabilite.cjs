/* Test de l'onglet Fiabilité (jsdom). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_ui_fiabilite.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis-web-x/' });
const w = dom.window;
['engine.js', 'lecture_directe.js', 'audit_elements.js', 'fiabilite.js', 'audit_synthese.js', 'ui.js'].forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')));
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
  if (!txt.includes('Audit des éléments') || !txt.includes('Lancer l\'audit')) throw new Error('Onglet Audit des éléments vide');
  // bouton « Lancer l'audit » : doit aller au bout sans exception
  root.querySelector('button[data-a="fialance"]').click();
  for (let i = 0; i < 80 && !ctl.state.fia.audit; i++) await new Promise((x) => setTimeout(x, 20));
  if (!ctl.state.fia.audit) throw new Error('Audit non terminé : ' + ctl.state.fia.prog);
  await new Promise((x) => setTimeout(x, 200));
  if (!/Audit terminé/.test(ctl.state.fia.prog)) throw new Error('État final inattendu : ' + ctl.state.fia.prog);
  txt = root.textContent;
  if (!txt.includes('CPN4+') || !txt.includes('Cliquer sur un élément')) throw new Error('Liste des éléments absente : ' + txt.slice(0, 300));
  if (!root.querySelector('[data-f="fiapd"]')) throw new Error('Choix de période absent');
  // dérouler un élément : les quatre questions apparaissent
  const dt = root.querySelector('details.fel');
  dt.open = true; dt.dispatchEvent(new w.Event('toggle'));
  await new Promise((x) => setTimeout(x, 50));
  const t2 = root.textContent;
  if (!/Cet élément existe-t-il en double/.test(t2) || !/respecté|non respecté|Aucun contrôle/.test(t2)) throw new Error('Questions absentes après déroulement');
  // changement de période : recalcul sans erreur
  const sel = root.querySelector('[data-f="fiapd"]');
  const derniere = sel.options[sel.options.length - 1].value;
  sel.value = derniere; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
  await new Promise((x) => setTimeout(x, 50));
  if (!root.querySelector('details.fel')) throw new Error('Liste vide après changement de période');
  // exports
  const env = { snap, audit: ctl.state.fia.audit, viol: ctl.state.fia.viol, res: ctl.state.fia.res || DHA.fiab.run(snap, ctl.state.fia.ids, [], ctl.state.fia.viol), niveau: 'district', ids: ctl.state.fia.ids };
  const html = DHA.synth.toHtml(env, ctl.state.fia.audit.mois[0], ctl.state.fia.audit.mois.slice(-1)[0], {}, {});
  if (!html.includes('Cliquer sur un élément') || html.includes('Méthode et limites')) throw new Error('Rapport inattendu');
  console.log('Onglet Audit des éléments : affichage, audit, déroulement, période et rapport ok.');
})().catch((e) => { console.error(e); process.exit(1); });
