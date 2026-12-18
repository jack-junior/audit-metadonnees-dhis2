const assert = require('assert');
const DHA = require('../src/engine.js');

const t100 = { id: 'T100', name: 'Pourcentage', factor: 100 };
const ind = (id, name, num, den, type) => ({ id, name, numerator: num, denominator: den, indicatorType: type, indicatorGroups: [{ id: 'G1' }], code: 'c' + id, description: 'd' });
const de = (id, name, extra) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', aggregationType: 'SUM', dataSetElements: [{ dataSet: { id: 'DS1' } }] }, extra);
const data = {
  indicators: [
    ind('I1', 'Taux A', '#{DE1}*100', '#{DE2}', t100),          // R31
    ind('I2', 'Utilise texte', '#{DE3}', '#{DE2}', { id: 'T1', name: 'Nombre', factor: 1 }), // R29
    ind('I3', 'taux a ', '#{DE2}', '#{DE1}', t100),             // R27 avec I1
  ],
  dataElements: [
    de('DE1', 'de1', { categoryCombo: { id: 'CC1' }, optionSet: { id: 'OS1' } }),
    de('DE2', 'De2', { dataSetElements: [{ dataSet: { id: 'DS1' } }, { dataSet: { id: 'DS2' } }] }), // R32
    de('DE3', 'Commentaire', { valueType: 'TEXT', aggregationType: 'SUM' }),                         // R28
    de('DE4', 'de2'),                                                                                // R26
  ],
  dataElementGroups: [{ id: 'DG1', name: 'vide', dataElements: 0 }],
  dataSets: [
    { id: 'DS1', name: 'Mensuel', periodType: 'Monthly', organisationUnits: 3, categoryCombo: { id: 'CC0' } },
    { id: 'DS2', name: 'Trimestriel', periodType: 'Quarterly', organisationUnits: 0, categoryCombo: { id: 'CC0' } }, // R24
  ],
  programs: [{ id: 'P1', name: 'Prog', organisationUnits: 0 }],   // R25
  programStages: [{ id: 'PS1', name: 'Stage' }],
  trackedEntityAttributes: [{ id: 'A1', name: 'attr' }],
  programIndicators: [{ id: 'PI1', name: 'PI ok', expression: '#{PS1.DE1}' }, { id: 'PI2', name: 'PI cassé', expression: '#{PSX.DE1} + #{PS1.DEZ}' }],
  validationRules: [{ id: 'VR1', name: 'vr', leftSide: { expression: '#{DE1}' }, rightSide: { expression: '#{DEXX}' } }],
  categoryCombos: [
    { id: 'CC0', name: 'default', categories: [{ id: 'CAd' }], categoryOptionCombos: 1 },
    { id: 'CC1', name: 'Age', categories: [{ id: 'CA1' }], categoryOptionCombos: 60 },   // R30
    { id: 'CC2', name: 'Orphelin', categories: [{ id: 'CA1' }], categoryOptionCombos: 4 }, // R20
  ],
  categories: [{ id: 'CAd', name: 'default', categoryOptions: [] }, { id: 'CA1', name: 'Age', categoryOptions: [{ id: 'o1' }] }, { id: 'CA2', name: 'Seule', categoryOptions: [{ id: 'o9' }] }], // R21
  optionSets: [{ id: 'OS1', name: 'utilisé' }, { id: 'OS2', name: 'orphelin' }],           // R23
  organisationUnits: [
    { id: 'OU1', name: 'Pays', level: 1 },
    { id: 'OU2', name: 'CSU A', level: 2, parent: { id: 'OU1' }, organisationUnitGroups: [], dataSets: [] },                       // R33, R34
    { id: 'OU3', name: 'csu a', level: 2, parent: { id: 'OU1' }, organisationUnitGroups: [{ id: 'G' }], dataSets: [{ id: 'DS1' }] }, // R35 avec OU2
    { id: 'OU4', name: 'CSU fermé', level: 2, parent: { id: 'OU9' }, closedDate: '2020-01-01T00:00:00.000', organisationUnitGroups: [{ id: 'G' }], dataSets: [{ id: 'DS1' }] }, // R36
  ],
};
const res = DHA.analyze({ data }, {});
const ids = (r) => res.findings.filter((f) => f.rule === r).map((f) => f.id).sort();
const eq = (r, v) => assert.deepStrictEqual(ids(r), v, r);
eq('R18', ['PI2']); eq('R19', ['VR1']); eq('R20', ['CC2']); eq('R21', ['CA2']); eq('R22', ['DG1']);
eq('R23', ['OS2']); eq('R24', ['DS2']); eq('R25', ['P1']); eq('R26', ['DE2', 'DE4']); eq('R27', ['I1', 'I3']);
eq('R28', ['DE3']); eq('R29', ['I2']); eq('R30', ['CC1']); eq('R31', ['I1']); eq('R32', ['DE2']);
eq('R33', ['OU2']); eq('R34', ['OU2']); eq('R35', ['OU2', 'OU3']); eq('R36', ['OU4']);
// ancien instantané sans les nouvelles collections : aucun constat des nouvelles règles
const old = DHA.analyze({ data: { indicators: data.indicators, dataElements: data.dataElements.map((d) => Object.assign({}, d, { valueType: undefined })) } }, {});
assert.ok(!old.findings.some((f) => ['R18', 'R20', 'R21', 'R23', 'R24', 'R25', 'R30', 'R33', 'R34', 'R35', 'R36'].includes(f.rule)), 'ancien instantané');
console.log('ok test_regles_v2');
assert.deepStrictEqual(DHA.expandPeriods(['202311:202402', 'LAST_MONTH', '2024:2025']), ['202311', '202312', '202401', '202402', 'LAST_MONTH', '2024', '2025']);
assert.throws(() => DHA.expandPeriods(['202401:202301']));
console.log('ok plages');
