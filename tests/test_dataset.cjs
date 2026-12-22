/* Dataset brut / flag / clean (données fictives). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_dataset.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis-web-x/' });
const w = dom.window;
['engine.js', 'lecture_directe.js', 'audit_elements.js', 'fiabilite.js', 'audit_synthese.js', 'dataset.js', 'ui.js'].forEach((f) => w.eval(fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')));
const DHA = w.DHA, Y = DHA.dataset, noms = [];
// ces contrôles portent sur le signalement complet ; les réductions de bruit sont testées dans test_dataset_bruit.js
Object.assign(Y.OPTIONS, { zero: true, suspect: false, garderInhabituelles: false });
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { noms.push(this.download); };
const CPN4 = 'qHcOJpFYXlI', CPN1 = 'Otwf6t8LriB', AUT = 'DEautre0001';
const de = (id, name, x) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER_ZERO_OR_POSITIVE', aggregationType: 'SUM', dataSetElements: [{ dataSet: { id: 'DSsmi000001' } }] }, x);
const snap = { meta: { source: 't', takenAt: new Date().toISOString() }, data: Object.assign({}, JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), {
  dataSets: [{ id: 'DSsmi000001', name: 'SMI mensuel', periodType: 'Monthly' }, { id: 'DSheb000001', name: 'Hebdo', periodType: 'Weekly' }],
  dataElements: [de(CPN4, 'CPN4+'), de(CPN1, 'CPN1'), de(AUT, 'Autre ; élément'), de('DEtexte0001', 'Texte', { valueType: 'TEXT' })],
  validationRules: [
    { id: 'VRdoublon001', name: 'Même règle que X11', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{' + CPN1 + '}' }, rightSide: { expression: '#{' + CPN4 + '}' } },
    { id: 'VRpaire00001', name: 'Paire', operator: 'compulsory_pair', leftSide: { expression: '#{' + CPN1 + '}' }, rightSide: { expression: '#{' + AUT + '}' } },
    { id: 'VRhors000001', name: 'Hors formulaire', operator: 'less_than', leftSide: { expression: '#{' + CPN1 + '}' }, rightSide: { expression: '#{DEhors00001}' } }],
  organisationUnitLevels: [{ id: 'L1', name: 'Pays', level: 1 }, { id: 'L2', name: 'District', level: 2 }, { id: 'L3', name: 'FS', level: 3 }],
  organisationUnits: [{ id: 'OUracine001', name: 'Pays', level: 1 }, { id: 'OUdist00001', name: 'District A', level: 2, parent: { id: 'OUracine001' } }, { id: 'OUfs0000001', name: 'FS <b>1</b>', level: 3, parent: { id: 'OUdist00001' }, dataSets: [{ id: 'DSsmi000001' }] }, { id: 'OUfs0000002', name: 'FS 2', level: 3, parent: { id: 'OUdist00001' }, dataSets: [{ id: 'DSsmi000001' }] }],
}) };
const mois = DHA.aud.mois('202501', '202512');
let base = {}; // "ou|pe|de" -> valeurs par combinaison
mois.forEach((pe, i) => { base['OUfs0000001|' + pe + '|' + CPN1] = [20 + (i % 3), 10]; base['OUfs0000001|' + pe + '|' + CPN4] = [10 + (i % 2)]; base['OUfs0000001|' + pe + '|' + AUT] = [5]; });
base['OUfs0000001|202506|' + CPN4] = [40];          // CPN4 > CPN1, et extrême
base['OUfs0000001|202508|' + CPN1] = [900, 10];     // extrême seul
base['OUfs0000002|202503|' + CPN1] = [7];           // paire obligatoire non respectée
base['OUfs0000002|202504|' + AUT] = [-1]; base['OUfs0000002|202504|' + CPN1] = [3];
const chemins = [];
const api = async (p) => {
  chemins.push(p);
  if (p.startsWith('me.json')) return { name: 'Agent Test' };
  const q = new URLSearchParams(p.split('?')[1]), els = q.getAll('dataElement'), pe = q.get('period');
  return { dataValues: Object.entries(base).flatMap(([k, l]) => { const [ou, per, d] = k.split('|'); return per === pe && els.includes(d) ? l.map((v, i) => ({ orgUnit: ou, period: per, dataElement: d, categoryOptionCombo: 'COC' + i, value: String(v) })) : []; }) };
};
(async () => {
  const ids = [CPN4, CPN1, AUT], opts = { form: 'DSsmi000001', ids, debut: '202501', fin: '202512' };
  const ds = await Y.construire(api, snap, opts);
  assert.strictEqual(ds.rows.length, 14);
  assert.ok(chemins.every((p) => /^(me|dataValueSets)\.json/.test(p)));
  const cell = (ou, pe, d) => { const r = ds.rows.findIndex((x) => x.ou === ou && x.pe === pe); return ds.cells.get(r * 3 + ids.indexOf(d)); };
  const codes = (c) => (c ? [...c.ctl].map((k) => ds.ctl[k].code) : []);
  const c4 = cell('OUfs0000001', '202506', CPN4), c1 = cell('OUfs0000001', '202506', CPN1);
  assert.deepStrictEqual(codes(c4), ['X11', 'EXTREME']); assert.deepStrictEqual(codes(c1), ['X11']);
  assert.deepStrictEqual(codes(cell('OUfs0000001', '202508', CPN1)), ['EXTREME']);
  assert.deepStrictEqual(codes(cell('OUfs0000002', '202503', CPN1)), ['V_VRpaire00001']);
  assert.deepStrictEqual(codes(cell('OUfs0000002', '202504', AUT)), ['NEGATIF']);
  assert.strictEqual(ds.cells.size, 5, 'aucun autre signalement');
  assert.ok(!ds.ctl.some((c) => c.code === 'V_VRdoublon001'), 'règle en double écartée');
  assert.ok(ds.ecartes.some((x) => x.nom === 'Hors formulaire'), 'règle non évaluée signalée');
  assert.strictEqual(Y.brut(ds, c1), 32, 'somme des combinaisons'); // 22 + 10
  // sans décision : clean vide ; non signalée : clean = brute
  assert.ok(Number.isNaN(Y.clean(ds, c4.r, c4.c)));
  assert.strictEqual(Y.clean(ds, 0, 1), ds.rows[0].v[1]);
  // actions
  Y.applique(ds, [c1], 'garder', { motif: 'registre' }); assert.strictEqual(Y.clean(ds, c1.r, c1.c), 32);
  Y.applique(ds, [c4], 'mediane', {}); assert.ok(Y.clean(ds, c4.r, c4.c) <= 11 && Y.clean(ds, c4.r, c4.c) >= 10);
  assert.throws(() => Y.applique(ds, [c4], 'corriger', { valeur: '12' }), /motif/); assert.throws(() => Y.applique(ds, [c4], 'corriger', { valeur: '', motif: 'x' }), /valeur/);
  Y.applique(ds, [c4], 'corriger', { valeur: '50', motif: 'essai' });
  assert.deepStrictEqual([...Y.verifie(ds)].map((x) => x.n), [1], 'écart détecté entre valeurs clean');
  Y.applique(ds, [c4], 'corriger', { valeur: '12', motif: 'vérifié au registre' });
  assert.strictEqual(Y.verifie(ds).length, 0);
  assert.strictEqual(Y.brut(ds, c4), 40, 'brute intacte');
  assert.strictEqual(Y.applique(ds, [cell('OUfs0000002', '202504', AUT)], 'mediane', {}).refus, 1, 'médiane refusée faute de valeurs');
  Y.applique(ds, [cell('OUfs0000001', '202508', CPN1)], 'vider', {});
  const j = ds.journal[ds.journal.length - 2];
  assert.deepStrictEqual([j.qui, j.brut, j.avant, j.apres, j.motif], ['Agent Test', 40, '50', '12', 'vérifié au registre']);
  // exports
  const lit = (m) => Y.toCsv(ds, m).join('').replace('\ufeff', '').trim().split('\r\n').map((l) => l.split(';'));
  const full = lit('complet'), cl = lit('clean');
  assert.strictEqual(full.length, 15); assert.ok(full.every((l) => l.length === 6 + 9 + 1)); assert.ok(cl.every((l) => l.length === 6 + 3 + 1));
  const l6 = full.find((l) => l[4] === 'OUfs0000001' && l[5] === '202506');
  assert.deepStrictEqual(l6.slice(6, 12), ['40', 'X11|EXTREME', '12', '32', 'X11', '32']);
  assert.strictEqual(full.find((l) => l[4] === 'OUfs0000002' && l[5] === '202504').pop(), '1');
  assert.ok(/Même règle/.test(Y.dictionnaireCsv(ds)) === false && /code de flag;X11/.test(Y.dictionnaireCsv(ds)));
  // reprise des décisions après relecture : valeur brute modifiée => décision écartée
  const sauv = JSON.parse(JSON.stringify(Y.exporteDecisions(ds)));
  base['OUfs0000001|202506|' + CPN4] = [41];
  const ds2 = await Y.construire(api, snap, opts), x = Y.importeDecisions(ds2, sauv);
  assert.deepStrictEqual([x.repris, x.ignores], [2, 1]); assert.strictEqual(ds2.journal.length, ds.journal.length);
  // rapport par district : une ligne par écart, sans les valeurs vérifiées
  const av = Y.aVerifier(ds, {});
  assert.deepStrictEqual([...av].map((x) => x.controle).sort(), ['Paire', 'Valeur extrême pour ce centre', 'Valeur négative']);
  assert.strictEqual(Y.aVerifier(ds2, {}).length, 5);
  const rh = Y.rapportHtml(ds2, Y.aVerifier(ds2, {}), '').join('');
  assert.ok(rh.includes('District A') && rh.includes('FS &lt;b&gt;1') && !rh.includes('FS <b>'));
  // lecture CSV, réponse bloquée puis reprise, commentaire avec virgule et retour à la ligne, valeur supprimée ignorée
  let essais = 0;
  const apiT = async (p) => api(p);
  apiT.texte = async (p) => {
    if (/period=202501/.test(p) && essais++ === 0) throw new Error('réponse trop lente');
    const { dataValues } = await api(p);
    return 'dataelement,period,orgunit,categoryoptioncombo,attributeoptioncombo,value,storedby,lastupdated,comment,followup,deleted\n' + dataValues.map((v) => [v.dataElement, v.period, v.orgUnit, v.categoryOptionCombo, 'x', v.value, 'u', 'd', '"a, ""b""\nc"', 'false', 'null'].join(',')).join('\n') + '\n' + [CPN1, '202501', 'OUfs0000001', 'COC0', 'x', '999', 'u', 'd', '', 'false', 'true'].join(',');
  };
  const dsT = await Y.construire(apiT, snap, opts);
  assert.ok(essais > 1); assert.deepStrictEqual([dsT.nVal, dsT.erreurs.length, dsT.rows[0].v[1]], [ds2.nVal, 0, ds2.rows[0].v[1]]);
  // périodicités
  assert.deepStrictEqual([...Y.periodes('Quarterly', '202501', '202506')], ['2025Q1', '2025Q2']);
  await assert.rejects(Y.construire(api, snap, Object.assign({}, opts, { form: 'DSheb000001' })), /non pris en charge/);
  // échec de lecture : signalé
  const ko = await Y.construire(async (p) => { if (/period=202502/.test(p)) throw new Error('HTTP 500'); return api(p); }, snap, opts);
  assert.strictEqual(ko.erreurs.length, 1);

  // interface
  const root = w.document.getElementById('app'), ctl = DHA.mountUI(root, { api });
  await new Promise((r) => setTimeout(r, 30));
  ctl.loadSnapshot(snap, 'dset');
  const box = root.querySelector('.dha'), $ = (s) => box.querySelector(s);
  const ch = (s, v, t) => { const e = $(s); e.value = v; e.dispatchEvent(new w.Event(t || 'change', { bubbles: true })); };
  ch('[data-f="dsform"]', 'DSsmi000001'); ch('[data-f="dsdeb"]', '202501', 'input'); ch('[data-f="dsfin"]', '202512', 'input');
  const lire = async () => { $('[data-a="dslire"]').click(); for (let i = 0; i < 100 && (ctl.state.dset.busy || !ctl.state.dset.ds); i++) await new Promise((r) => setTimeout(r, 10)); };
  await lire();
  assert.strictEqual(box.querySelectorAll('#dsvaleurs tbody tr').length, 5); assert.ok(!$('#dsres b b'), 'nom de centre échappé');
  assert.strictEqual(ctl.state.dset.ds.ids.length, 3, 'élément texte écarté');
  // action groupée limitée à un élément
  ch('[data-f="dsel"]', '1'); $('#dsbact').value = 'garder'; $('#dsbmot').value = 'revue'; $('[data-a="dsbulk"]').click();
  assert.strictEqual(ctl.state.dset.ds.dec.size, 3);
  ch('[data-f="dsel"]', '');
  // action sur une ligne
  { const tr = $('#dsvaleurs tbody tr'); tr.querySelector('.dsact').value = 'corriger'; tr.querySelector('.dsval').value = '12,0'; tr.querySelector('[data-a="dsone"]').click(); }
  assert.ok(/motif/.test(box.textContent) && ctl.state.dset.ds.dec.size === 3, 'motif exigé');
  { const tr = $('#dsvaleurs tbody tr'); tr.querySelector('.dsact').value = 'corriger'; tr.querySelector('.dsval').value = '12,0'; tr.querySelector('.dsmot').value = 'registre'; tr.querySelector('[data-a="dsone"]').click(); }
  assert.strictEqual(ctl.state.dset.ds.dec.size, 4);
  ['dsfull', 'dsclean', 'dsjour', 'dsdico', 'dssave', 'dsverif', 'dsrap', 'dsrapcsv'].forEach((a) => $('[data-a="' + a + '"]').click());
  ['dataset_complet_', 'dataset_clean_', 'journal_', 'dictionnaire_', 'decisions_'].forEach((n) => assert.ok(noms.some((y) => y.startsWith(n)), n));
  await lire();
  assert.strictEqual(ctl.state.dset.ds.dec.size, 4, 'décisions conservées après relecture');
  // résumé par contrôle : options, contrôle décoché puis recoché, action sur tout un contrôle
  const ev = (e) => e.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.ok(/Résumé par contrôle/.test(box.textContent));
  const nb = () => ctl.state.dset.ds.cells.size, avant = nb();
  let cb = box.querySelector('[data-a="dsreg"][data-v="X11"]'); cb.checked = false; ev(cb);
  assert.ok(nb() < avant && /à relire, non appliqués/.test(box.textContent));
  cb = box.querySelector('[data-a="dsreg"][data-v="X11"]'); cb.checked = true; ev(cb); assert.strictEqual(nb(), avant);
  const tr = [...box.querySelectorAll('.dsract')][0].closest('tr'), nd = ctl.state.dset.ds.dec.size;
  tr.querySelector('.dsract').value = 'garder'; tr.querySelector('[data-a="dsrregle"]').click();
  assert.ok(ctl.state.dset.ds.dec.size >= nd && /traitée/.test(box.textContent));
  const o = box.querySelector('[data-a="dsopt"][data-v="garderInhabituelles"]'); o.checked = true; ev(o);
  assert.ok(ctl.state.dset.ds.opt.garderInhabituelles);
  console.log('Dataset brut, flag, clean et journal : ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
