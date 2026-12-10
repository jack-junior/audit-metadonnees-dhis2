const assert = require('assert');
const DHA = require('../src/engine.js');
const t = { id: 'T1', name: 'P', factor: 100 };
const ind = (id, name, n, d, g) => ({ id, name, numerator: n, denominator: d, indicatorType: t, indicatorGroups: g ? [{ id: 'G', name: 'g' }] : [], code: 'c', description: 'd' });
const mk = () => ({ meta: { takenAt: 'x', counts: {} }, data: {
  indicators: [
    ind('I0000000001', 'A_Taux', '#{DE000000001}', '#{DE000000002}', true),
    ind('I0000000002', 'B_Taux', '#{DE000000001}', '#{DE000000002}', true),
    ind('I0000000003', 'Ratio', 'I{I0000000002}', '#{DE000000002}', true),
    ind('I0000000004', 'Inutilisé', '#{DE000000001}', '1', true),
    ind('I0000000005', 'Autre formule', '#{DE000000002}', '#{DE000000001}', true),
  ],
  dataElements: [{ id: 'DE000000001', name: 'de1', dataSetElements: [] }, { id: 'DE000000002', name: 'de2', dataSetElements: [] }],
  visualizations: [
    { id: 'V1', name: 'Viz 1', dataDimensionItems: [{ indicator: { id: 'I0000000002' } }] },
    { id: 'V2', name: 'Viz 2', dataDimensionItems: [{ indicator: { id: 'I0000000001' } }, { indicator: { id: 'I0000000002' } }] },
    { id: 'V3', name: 'Viz 3', dataDimensionItems: [{ indicator: { id: 'I0000000003' } }] },
  ],
  dashboards: [{ id: 'DB1', name: 'Tableau', dashboardItems: [{ visualization: { id: 'V1' } }] }],
} });
const snap = mk();
const copy = JSON.stringify(snap);

// fusion : I2 remplacé par I1
let s = DHA.simulate(snap, [{ id: 'F1', type: 'fusion', keep: 'I0000000001', members: ['I0000000001', 'I0000000002'] }]);
assert.strictEqual(JSON.stringify(snap), copy, "l'instantané d'origine n'est pas modifié");
assert.strictEqual(s.results[0].status, 'ok', 'fusion sans alerte (formules identiques)');
assert.ok(!s.snap.data.indicators.some((i) => i.id === 'I0000000002'), 'doublon supprimé de la copie');
assert.strictEqual(s.snap.data.indicators.find((i) => i.id === 'I0000000003').numerator, 'I{I0000000001}', 'formule redirigée');
assert.deepStrictEqual(s.snap.data.visualizations[0].dataDimensionItems, [{ indicator: { id: 'I0000000001' } }], 'viz redirigée');
assert.strictEqual(s.snap.data.visualizations[1].dataDimensionItems.length, 1, 'doublon dans la viz retiré');
assert.strictEqual(s.summary.doublonsRetires, 1);
assert.strictEqual(s.summary.nouvellesRefsCassees, 0, 'aucune référence cassée');
assert.ok(s.summary.resolus >= 2, 'constats R01 résolus : ' + s.summary.resolus);
assert.deepStrictEqual(s.results[0].touched.map((x) => x.id).sort(), ['I0000000003', 'V1', 'V2']);
assert.strictEqual(DHA.analyze(s.snap).findings.filter((f) => f.rule === 'R01').length, 0);

// fusion avec formules différentes : alerte
s = DHA.simulate(mk(), [{ id: 'F1', type: 'fusion', keep: 'I0000000001', members: ['I0000000001', 'I0000000005'] }]);
assert.strictEqual(s.results[0].status, 'attention');

// suppression d'un objet utilisé : bloquée ; non utilisé : acceptée
s = DHA.simulate(mk(), [{ id: 'S1', type: 'suppression', ids: ['I0000000001', 'I0000000004'] }]);
assert.strictEqual(s.results[0].status, 'bloqué');
assert.deepStrictEqual(s.results[0].removed.map((x) => x.id), ['I0000000004'], 'seul le non utilisé est retiré');
assert.ok(s.snap.data.indicators.some((i) => i.id === 'I0000000001'), "l'objet utilisé est conservé");

// suppression d'un objet utilisé par un doublon remplacé : autorisée une fois le doublon supprimé par le plan
s = DHA.simulate(mk(), [
  { id: 'F1', type: 'fusion', keep: 'I0000000001', members: ['I0000000001', 'I0000000002'] },
  { id: 'S1', type: 'suppression', ids: ['I0000000004'] },
]);
assert.strictEqual(s.summary.bloques, 0);
assert.strictEqual(s.summary.supprimes, 2);

// conflit : le même objet dans deux actions
s = DHA.simulate(mk(), [
  { id: 'F1', type: 'fusion', keep: 'I0000000001', members: ['I0000000001', 'I0000000002'] },
  { id: 'F2', type: 'fusion', keep: 'I0000000005', members: ['I0000000005', 'I0000000002'] },
]);
assert.strictEqual(s.results[1].status, 'bloqué');

// groupe sans objet à garder : bloqué
s = DHA.simulate(mk(), [{ id: 'F1', type: 'fusion', keep: undefined, members: ['I0000000002'], error: 'Aucun objet à garder' }]);
assert.strictEqual(s.results[0].status, 'bloqué');

// étapes de mise en œuvre
const steps = DHA.planSteps(DHA.simulate(mk(), [{ id: 'F1', type: 'fusion', keep: 'I0000000001', members: ['I0000000001', 'I0000000002'] }]));
assert.ok(steps[0].etape.startsWith('0.') && steps.some((x) => x.etape.startsWith('1.') && x.action.includes('A_Taux')) && steps.some((x) => x.etape.startsWith('4.')));
console.log('OK plan : simulation vérifiée');
