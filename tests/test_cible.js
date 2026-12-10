const assert = require('assert');
const DHA = require('../src/engine.js');
// export DHIS2 : champs entre guillemets avec retours à la ligne, virgules et guillemets doublés
const csv = 'id,name,shortName,code,description,numerator\neqvcliFvSpt,"CPS_Cas, confirmés","Palu ""x""","#{A} + #{B}","d",1\nvK4qNvAtZsG,"PALU_% MID",s,MAL,"d","#{QIaIjNS0PQV}\n"\n"","vide",,,,\n';
assert.deepStrictEqual(DHA.extractIds(csv), ['eqvcliFvSpt', 'vK4qNvAtZsG'], 'colonne id');
assert.deepStrictEqual(DHA.extractIds('N° groupe;ID indicateur;Nom\nG03;blS3OjRXn0c;x\nG04;XL5fAqN3IPB;y\n'), ['blS3OjRXn0c', 'XL5fAqN3IPB'], 'colonne ID indicateur, séparateur ;');
assert.deepStrictEqual(DHA.extractIds('blS3OjRXn0c\nXL5fAqN3IPB\nblS3OjRXn0c'), ['blS3OjRXn0c', 'XL5fAqN3IPB'], 'liste simple sans doublon');
assert.deepStrictEqual(DHA.extractIds('blS3OjRXn0c, XL5fAqN3IPB ; Gg9a3pwhsm9'), ['blS3OjRXn0c', 'XL5fAqN3IPB', 'Gg9a3pwhsm9'], 'texte collé');

const t = { id: 'T1', name: 'P', factor: 100 };
const ind = (id, name, n, d) => ({ id, name, numerator: n, denominator: d, indicatorType: t, indicatorGroups: [] });
const snap = { data: {
  indicators: [ind('Ind00000001', 'A', '#{DE000000001}', '#{DE000000002}'), ind('Ind00000002', 'B (formule sur A)', 'I{Ind00000001}', '1'), ind('Ind00000003', 'Libre', '#{DE000000001}', '1')],
  dataElements: [{ id: 'DE000000001', name: 'de1' }, { id: 'DE000000002', name: 'de2' }],
  visualizations: [{ id: 'V1', name: 'Viz A', dataDimensionItems: [{ indicator: { id: 'Ind00000001' } }] }, { id: 'V2', name: 'Viz B', dataDimensionItems: [{ indicator: { id: 'Ind00000002' } }] }],
  dashboards: [{ id: 'DB1', name: 'Tableau 1', dashboardItems: [{ visualization: { id: 'V1' } }] }, { id: 'DB2', name: 'Tableau 2', dashboardItems: [{ visualization: { id: 'V2' } }] }],
} };
snap.data.indicators[0].indicatorGroups = [{ id: 'GA', name: 'Paludisme' }, { id: 'GB', name: 'Annuaire' }];
const idx = DHA.analyze(snap, {}).idx;
const r = DHA.targetDeps(idx, ['Ind00000001', 'Ind00000003', 'Inconnu0001']);
assert.strictEqual(r[0].direct.length, 2, 'A : viz A et formule B');
assert.deepStrictEqual(r[0].direct.map((x) => x.name).sort(), ['B (formule sur A)', 'Viz A']);
assert.deepStrictEqual(r[0].indirect.map((x) => x.name), ['Viz B'], 'dépendant indirect via B');
assert.strictEqual(r[0].indirect[0].via, 'B (formule sur A)');
assert.deepStrictEqual(r[0].dashboards, ['Tableau 1', 'Tableau 2'], 'tableaux de bord directs et indirects');
assert.strictEqual(r[1].direct.length, 0, 'indicateur libre');
assert.strictEqual(r[2].found, false, 'introuvable');
assert.deepStrictEqual(r[0].groups, ['Annuaire', 'Paludisme'], 'groupes de l\'indicateur');
assert.deepStrictEqual(DHA.neighbors(snap, idx, 'Ind00000001').groups, ['Annuaire', 'Paludisme'], 'groupes dans le voisinage');
console.log('OK liste ciblée');
