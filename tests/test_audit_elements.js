const assert = require('assert');
const DHA = require('../src/engine.js');
require('../src/audit_elements.js');
const de = (id, name, extra) => Object.assign({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'DS1' } }] }, extra);
const snap = { data: {
  dataSets: [{ id: 'DS1', periodType: 'Monthly' }, { id: 'DS2', periodType: 'Yearly' }],
  dataElements: [
    de('A0000000001', "SMI - Nombre d'enfants mort-nés frais", { code: 'C1' }),
    de('A0000000002', "SMI - Nombre d'enfants mort-nes frais"),                 // même libellé, sans accents
    de('A0000000003', "SMI - Nombre d'enfants mort-nés macérés", { code: 'C1' }), // même code
    de('A0000000004', 'SMI - Femmes vues en CPN 1 au premier trimestre'),
    de('A0000000005', 'Femmes vues en CPN1 au premier trimestres', { dataSetElements: [{ dataSet: { id: 'DS1' } }, { dataSet: { id: 'DS2' } }] }), // proche + périodicités
    de('A0000000006', 'Lits de maternité', { dataSetElements: [] }),                 // orphelin
  ] } };
const r = DHA.aud.identite(snap, ['A0000000001', 'A0000000003', 'A0000000006', 'A0000000005', 'ZZZZZZZZZZZ']);
assert.strictEqual(r.get('A0000000001').statut, 'alerte');
assert.ok(r.get('A0000000001').proches.some((p) => p.id === 'A0000000002' && p.niveau === 'fort'));
assert.ok(r.get('A0000000003').constats.some((c) => c.k === 'code'));
assert.ok(r.get('A0000000006').constats.some((c) => c.k === 'orphelin'));
assert.ok(r.get('A0000000005').constats.some((c) => c.k === 'periodes'));
assert.strictEqual(r.get('ZZZZZZZZZZZ').statut, 'introuvable');
// un élément sans homonyme ni code partagé, avec formulaire : ok
const ok = DHA.aud.identite({ data: { dataSets: [{ id: 'DS1', periodType: 'Monthly' }], dataElements: [de('B0000000001', 'Nombre de lits')] } }, ['B0000000001']);
assert.strictEqual(ok.get('B0000000001').statut, 'ok');
// préfixes différents : jamais une alerte haute (source distincte possible)
const s2 = { data: { dataSets: [{ id: 'DS1', periodType: 'Monthly' }], dataElements: [de('C0000000001', 'ASC : condoms masculins distribués'), de('C0000000002', 'Condom masculin distribué')] } };
const r2 = DHA.aud.identite(s2, ['C0000000001']).get('C0000000001');
assert.strictEqual(r2.proches[0].niveau, 'moyen');
assert.strictEqual(r2.statut, 'attention');
console.log('tests audit_elements : ok');
