/* Dataset : réduction du bruit, contrôles à relire, action par contrôle, reprise des lectures (données fictives). Exécuter : node tests/test_dataset_bruit.js */
const assert = require('assert');
['engine', 'lecture_directe', 'audit_elements', 'fiabilite', 'audit_synthese', 'dataset'].forEach((f) => require('../src/' + f + '.js'));
const DHA = globalThis.DHA, Y = DHA.dataset;
const CPN4 = 'qHcOJpFYXlI', CPN1 = 'Otwf6t8LriB', TPI3 = 'sCfqObokCeB', TPIP = 'QI6YOuTrKnr', PFA = 'Y94N7qluxnR', COMPL = 'aGD4DzW3k21';
const ids = [CPN4, CPN1, TPI3, TPIP, PFA, COMPL];
const ous = [{ id: 'R', level: 1, name: 'Pays' }, { id: 'D', level: 3, name: 'District', parent: { id: 'R' } }];
for (let i = 0; i < 40; i++) ous.push({ id: 'F' + i, level: 5, name: 'FS ' + String(i).padStart(2, '0'), parent: { id: 'D' } });
const snap = { data: Object.assign(JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), { dataSets: [{ id: 'S', name: 'SMI', periodType: 'Monthly' }], dataElements: ids.map((id) => ({ id, name: id, valueType: 'INTEGER' })), organisationUnits: ous }) };
const base = {};
const met = (ou, d, v) => { base[ou + '|' + d] = v; };
for (let i = 0; i < 40; i++) { met('F' + i, CPN1, 20); met('F' + i, CPN4, 5); met('F' + i, TPIP, 15); met('F' + i, TPI3, 15); } // TPI : la somme dépasse toujours CPN1
met('F0', CPN4, 30);                    // CPN4 > CPN1 : deux valeurs en cause, aucune extrême (pas d'historique)
met('F1', PFA, 2);                      // PF post-abortum sans complications saisies : borne absente
met('F2', CPN4, -1);                    // négatif
let panne = true;
const api = async (p) => {
  if (p.startsWith('me.json')) return { name: 'Agent' };
  const q = new URLSearchParams(p.split('?')[1]), els = q.getAll('dataElement'), pe = q.get('period');
  if (panne && pe === '202502' && els.includes(COMPL)) throw new Error('réponse trop lente');
  return { dataValues: Object.entries(base).map(([k, v]) => { const [ou, d] = k.split('|'); return { orgUnit: ou, period: pe, dataElement: d, categoryOptionCombo: 'c', value: String(v) }; }).filter((v) => els.includes(v.dataElement)) };
};
(async () => {
  const ds = await Y.construire(api, snap, { form: 'S', ids, debut: '202501', fin: '202502' });
  assert.strictEqual(ds.echecs.length, 1); assert.ok(ds.erreurs[0].startsWith('202502'));
  const cle = (c) => ds.rows[c.r].nom + ' ' + ds.rows[c.r].pe + ' ' + ds.ids[c.c];
  const k = (code) => ds.ctl.findIndex((c) => c.code === code), R = (code) => Y.resume(ds).find((x) => x.code === code);
  assert.deepStrictEqual([R('X12').active, R('X12').douteux, R('X12').part], [false, true, 1], 'règle douteuse non appliquée');
  assert.deepStrictEqual([R('X19').nKo, R('X19').nNj], [0, 1], 'borne absente : non jugée (et période non lue : non évaluée)');
  assert.ok(![...ds.cells.values()].some((c) => c.ctl.includes(k('X12'))));
  const l = [...ds.cells.values()].map(cle).sort();
  assert.ok(l.includes('FS 00 202501 ' + CPN4) && l.includes('FS 00 202501 ' + CPN1), 'sans indice : les deux valeurs');
  assert.ok(l.includes('FS 02 202501 ' + CPN4) && !l.includes('FS 02 202501 ' + CPN1));
  assert.strictEqual([...ds.cells.values()].find((c) => cle(c) === 'FS 02 202501 ' + CPN4).p, 1);
  // décision, puis inclusion de la règle douteuse : CPN1 de FS 00 est alors en cause dans deux contrôles
  Y.applique(ds, [[...ds.cells.values()].find((c) => cle(c) === 'FS 00 202501 ' + CPN4)], 'garder', { motif: 'registre' });
  Y.choisitRegle(ds, 'X12', true);
  const c1 = [...ds.cells.values()].find((c) => cle(c) === 'FS 00 202501 ' + CPN1);
  assert.ok(c1.suspect && /2 contrôles/.test(Y.raisons(ds, c1).join(' ')));
  assert.strictEqual(Y.bilan(ds).decidees, 1);
  // action par contrôle : les valeurs signalées ailleurs restent à décider
  const x = Y.appliqueRegle(ds, k('X12'), 'garder', { motif: 'définition' });
  assert.ok(x.faits > 100 && x.autres >= 1, JSON.stringify(x));
  Y.choisitRegle(ds, 'X12', false);
  assert.strictEqual(Y.bilan(ds).decidees, x.faits + 1, 'les décisions restent quand un contrôle est retiré');
  const sauve = JSON.parse(JSON.stringify(Y.exporteDecisions(ds)));
  assert.strictEqual(sauve.decisions.length, ds.dec.size);
  // option : absent compté zéro
  ds.opt.zero = true; Y.signale(ds); assert.strictEqual(R('X19').nKo, 1); ds.opt.zero = false; Y.signale(ds);
  // reprise des seules lectures en échec, sans perdre les décisions
  panne = false;
  const n = ds.nVal, y = await Y.relire(api, ds);
  assert.deepStrictEqual([y.restent, ds.erreurs.length, ds.manque.size], [0, 0, 0]);
  assert.ok(ds.nVal >= n && ds.rows.length === 80);
  assert.strictEqual(Y.bilan(ds).decidees, x.faits + 1);
  const r0 = ds.rows.findIndex((w) => w.nom === 'FS 00' && w.pe === '202501');
  assert.deepStrictEqual([ds.dec.get(r0 * ids.length).motif, Y.clean(ds, r0, 0)], ['registre', 30], 'la décision suit sa ligne');
  console.log('Dataset : bruit réduit, actions par contrôle et reprise des lectures : ok');
})().catch((e) => { console.error(e); process.exit(1); });
