const assert = require('assert');
const DHA = require('../src/engine.js');
require('../src/lecture_directe.js');
require('../src/audit_elements.js');
require('../src/fiabilite.js');
require('../src/audit_synthese.js');
const A = DHA.aud;

const de = (id, name) => ({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'DS1' } }] });
const ou = [
  { id: 'P', name: 'Pays', level: 1 }, { id: 'R1', name: 'Région 1', level: 2, parent: { id: 'P' } },
  { id: 'D1', name: 'District 1', level: 3, parent: { id: 'R1' } }, { id: 'D2', name: 'District 2', level: 3, parent: { id: 'R1' } },
  { id: 'F1', name: 'FS1', level: 4, parent: { id: 'D1' }, dataSets: [{ id: 'DS1' }] }, { id: 'F2', name: 'FS2', level: 4, parent: { id: 'D1' }, dataSets: [{ id: 'DS1' }] },
  { id: 'F3', name: 'FS3', level: 4, parent: { id: 'D2' }, dataSets: [{ id: 'DS1' }] }, { id: 'F4', name: 'FS4', level: 4, parent: { id: 'D2' }, dataSets: [{ id: 'DS1' }] },
];
const E1 = 'Eabcdef0001', E2 = 'Eabcdef0002';
const snap = { data: { organisationUnitLevels: [{ id: 'L3', name: 'District', level: 3 }], organisationUnits: ou, dataSets: [{ id: 'DS1', name: 'RMA mensuel', periodType: 'Monthly' }],
  dataElements: [de(E1, 'SMI - Consultations'), de(E2, 'SMI - Vaccins')],
  validationRules: [{ id: 'VR1', name: 'Consultations >= vaccins', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{' + E1 + '}' }, rightSide: { expression: '#{' + E2 + '}' } }] } };
let appels = [];
// API brute : analytics vide ; valeurs saisies pour F1 et F3 (E1 : 10 sur 2 combinaisons), E2 = 12 chez F3 en mars
const brute = async (path) => {
  appels.push(path);
  if (path.startsWith('analytics.json')) return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows: [] };
  const q = new URLSearchParams(path.split('?')[1]);
  if (path.startsWith('completeDataSetRegistrations')) return { completeDataSetRegistrations: ['F1', 'F2', 'F3'].map((o) => ({ period: q.get('period'), organisationUnit: o })) };
  const pe = q.get('period'), des = q.getAll('dataElement'), dv = [];
  des.forEach((d) => {
    if (d === E1) { ['F1', 'F3'].forEach((o) => { dv.push({ dataElement: d, period: pe, orgUnit: o, categoryOptionCombo: 'a', value: '4' }); dv.push({ dataElement: d, period: pe, orgUnit: o, categoryOptionCombo: 'b', value: '6' }); }); }
    if (d === E2 && pe === '202303') dv.push({ dataElement: d, period: pe, orgUnit: 'F3', categoryOptionCombo: 'a', value: '12' });
  });
  return { dataValues: dv };
};
(async () => {
  assert.strictEqual(await DHA.direct.analytiqueVide(brute, [E1, E2], ['2023']), true);
  const api = DHA.direct.creer(brute, snap, { tous: [E1, E2] });
  // comptage par district : F1 (D1) et F3 (D2) ont une valeur
  const r = await api('analytics.json?dimension=dx:' + E1 + '&dimension=pe:202301&dimension=ou:LEVEL-3&aggregationType=COUNT&skipMeta=false');
  assert.deepStrictEqual(r.rows.map((x) => x.join('/')).sort(), [E1 + '/202301/D1/1', E1 + '/202301/D2/1']);
  // somme nationale
  const n = await api('analytics.json?dimension=dx:' + E1 + '&dimension=pe:202301&dimension=ou:LEVEL-1');
  assert.strictEqual(n.rows[0][3], '20');
  // rapports reçus par formation
  const rr = await api('analytics.json?dimension=dx:DS1.ACTUAL_REPORTS&dimension=pe:202301&dimension=ou:LEVEL-4');
  assert.strictEqual(rr.rows.length, 3);
  // le cache évite de relire le même mois
  const avant = appels.length; await api('analytics.json?dimension=dx:' + E1 + '&dimension=pe:202301&dimension=ou:LEVEL-3&aggregationType=COUNT'); assert.strictEqual(appels.length, avant);
  // règle de valeurs évaluée sur les valeurs saisies : E1 < E2 chez F3 en mars
  const ev = await DHA.evalValueRule(api, { gauche: '#{' + E2 + '}', op: '<=', droite: '#{' + E1 + '}', periodes: '202303', ou: 'LEVEL-4' });
  assert.strictEqual(ev.n, 1); assert.strictEqual(ev.rows[0].ouName, 'FS3');
  // audit complet à travers la couche
  const audit = await A.audite(api, snap, [E1, E2], { debut: '202301', fin: '202304' });
  assert.deepStrictEqual(audit.erreurs, []);
  assert.strictEqual(audit.vide, false);
  assert.strictEqual(audit.series.get(E1).serie[0].count, 2);
  assert.ok(audit.rapports.get('DS1').length > 0);
  const env = { snap, audit, viol: null, res: DHA.fiab.run(snap, [E1, E2], [], null), niveau: 'district', ids: [E1, E2] };
  const e1 = DHA.synth.evalue(E1, env, '202301', '202304');
  assert.ok(['utilisable', 'reserves'].includes(e1.verdict), e1.verdict + ' ' + e1.raison);
  const ce = await DHA.synth.centresElement(api, env, E1, '202301', '202302');
  assert.ok(ce.find((o) => o.centre === 'FS2' && o.manque === 2), JSON.stringify(ce));
  // combinaison précise : refusée avec un message clair
  await assert.rejects(() => api('analytics.json?dimension=dx:' + E1 + '.abc&dimension=pe:202301&dimension=ou:LEVEL-3'), /non prise en charge/);
  console.log('tests lecture_directe : ok');
})().catch((x) => { console.error(x); process.exit(1); });
