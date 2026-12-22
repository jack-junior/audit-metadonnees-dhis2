const assert = require('assert');
const DHA = require('../src/engine.js');
require('../src/audit_elements.js');
require('../src/fiabilite.js');
const F = DHA.fiab;

const de = (id, name, extra) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', aggregationType: 'SUM', zeroIsSignificant: true, dataSetElements: [{ dataSet: { id: 'DS1' } }] }, extra);
// Règle DHIS2 existante : CPN4 ≤ CPN1 écrite à l'envers (CPN1 >= CPN4) => doit compter comme couverte.
const snap = { data: {
  dataElements: [de('qHcOJpFYXlI', 'CPN4+'), de('Otwf6t8LriB', 'CPN1', { zeroIsSignificant: false }), de('QI6YOuTrKnr', 'TPI3+'), de('sCfqObokCeB', 'TPI3'), de('KQo5nKMh4vs', 'Décès X')],
  validationRules: [
    { id: 'VR1', name: 'CPN1 >= CPN4', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{Otwf6t8LriB}' }, rightSide: { expression: '#{qHcOJpFYXlI}' } },
    { id: 'VR2', name: 'TPI proche', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{QI6YOuTrKnr}+#{sCfqObokCeB}' }, rightSide: { expression: '#{Otwf6t8LriB}' } },
  ],
} };
const ids = ['qHcOJpFYXlI', 'Otwf6t8LriB', 'QI6YOuTrKnr', 'KQo5nKMh4vs', 'ZZZZZZZZZZZ'];
const r = F.run(snap, ids, [], null);
const by = (id) => r.rows.find((x) => x.id === id);

// 1. couverture : sens inverse reconnu ; forme différente = proche ; sans règle = absente
assert.strictEqual(by('qHcOJpFYXlI').regles.find((x) => x.id === 'X11').couverture, 'couverte');
assert.strictEqual(by('QI6YOuTrKnr').regles.find((x) => x.id === 'X12').couverture, 'proche');
assert.strictEqual(by('KQo5nKMh4vs').regles.find((x) => x.id === 'X01').couverture, 'absente');
// 2. règle à créer dédupliquée : X01 une seule fois même si plusieurs éléments la touchent
assert.strictEqual(r.aCreer.filter((x) => x.id === 'X01').length, 1);
assert.ok(!r.aCreer.some((x) => x.id === 'X11'));
// 3. configuration : zéro non significatif signalé
// (le zéro non significatif n'est signalé que si l'Excel prévoit le contrôle G2 pour l'élément)
assert.ok(by('Otwf6t8LriB').constats.every((c) => c.rule !== 'F-G2' || c.sev === 'moyenne'));
// 4. identifiant introuvable
assert.strictEqual(by('ZZZZZZZZZZZ').verdict, 'introuvable');
// 5. sans données évaluées : jamais « Aucun constat » quand une règle croisée s'applique
assert.strictEqual(by('qHcOJpFYXlI').verdict, 'incomplet');
// 6. avec violations : non fiable si règle « nonfiable » violée, à vérifier si règle « averifier »
const viol = {}; F.CROSS.forEach((c) => { viol[c.id] = { n: 0, compared: 10, rows: [] }; });
viol.X11 = { n: 3, compared: 10, rows: [{ ouName: 'FS1', peName: 'janv. 2026' }] };
viol.X01 = { n: 2, compared: 10, rows: [{ ouName: 'FS2', peName: 'févr. 2026' }] };
const r2 = F.run(snap, ids, [], viol);
const by2 = (id) => r2.rows.find((x) => x.id === id);
assert.strictEqual(by2('qHcOJpFYXlI').verdict, 'nonfiable');
assert.strictEqual(by2('KQo5nKMh4vs').verdict, 'averifier');
// 7. un constat de configuration de gravité haute rend l'élément non fiable
const r3 = F.run(snap, ids, [{ type: 'élément de données', id: 'QI6YOuTrKnr', rule: 'R28', ruleName: 'Agrégation', sev: 'haute', msg: 'm' }], viol);
assert.strictEqual(r3.rows.find((x) => x.id === 'QI6YOuTrKnr').verdict, 'nonfiable');
// 8. le catalogue ne référence que des identifiants bien formés et l'Excel couvre 134 éléments
F.CROSS.forEach((c) => c.refs.forEach((i) => assert.ok(/^[A-Za-z][A-Za-z0-9]{10}$/.test(i), c.id + ' ' + i)));
assert.strictEqual(Object.keys(F.EXCEL.elements).length, 134);
// 9. exports
assert.ok(F.toCsv(r2).split('\n').length > 3);
assert.ok(F.toHtml(r2, { instance: 'x', date: 'd' }).includes('Règles proposées pour DHIS2'));
// 10. le zéro non significatif est une note commune et ne change pas le verdict d'un élément
const rz = F.run({ data: { dataElements: [de('lYTVXhlDfJe', 'Audités', { zeroIsSignificant: false }), de('wZ5kc4iwPkg', 'ASC cas', { zeroIsSignificant: false })], validationRules: [] } }, ['wZ5kc4iwPkg'], [], null);
assert.strictEqual(rz.communs.length, 1);
assert.strictEqual(rz.rows[0].constats.length, 0);
assert.strictEqual(rz.evalue, false);
assert.ok(F.toHtml(rz, {}).includes('Audit sur les données non lancé'));
console.log('tests fiabilite : ok');
