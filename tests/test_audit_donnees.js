const assert = require('assert');
const DHA = require('../src/engine.js');
require('../src/audit_elements.js');
require('../src/fiabilite.js');
const A = DHA.aud;

// --- analyses pures ---
const mois = A.mois('202301', '202312');
assert.strictEqual(mois.length, 12);
const mk = (f) => mois.map((pe, i) => f(pe, i));
// statut : série pleine, 90 % attendu
let d = A.statutDisponibilite(mk((pe) => ({ pe, count: 95, expected: 100, value: 10 })));
assert.strictEqual(d.statut, 'ok');
// trou au milieu
d = A.statutDisponibilite(mk((pe, i) => ({ pe, count: i === 5 || i === 6 ? 0 : 95, expected: 100, value: 1 })));
assert.strictEqual(d.statut, 'alerte'); assert.deepStrictEqual(d.gaps, ['202306', '202307']);
// début tardif
d = A.statutDisponibilite(mk((pe, i) => ({ pe, count: i < 4 ? 0 : 95, expected: 100, value: 1 })));
assert.ok(d.constats.some((c) => /Première valeur en 202305/.test(c.txt)));
// aucune valeur
assert.strictEqual(A.statutDisponibilite(mk((pe) => ({ pe, count: 0, expected: 100, value: 0 }))).statut, 'alerte');
// rupture
assert.strictEqual(A.rupture(mk((pe, i) => ({ pe, value: i < 6 ? 10 : 40 }))).pe, '202307');
assert.strictEqual(A.rupture(mk((pe) => ({ pe, value: 10 }))), null);
// succession et parallélisme
const ser = (from, to) => A.mois('202301', '202312').map((pe) => ({ pe, count: pe >= from && pe <= to ? 10 : 0, expected: 10, value: 1 }));
assert.strictEqual(A.compareSeries({ id: 'a', serie: ser('202301', '202306') }, { id: 'b', serie: ser('202307', '202312') }).type, 'succession');
assert.strictEqual(A.compareSeries({ id: 'a', serie: ser('202301', '202312') }, { id: 'b', serie: ser('202303', '202312') }).type, 'parallele');
assert.strictEqual(A.compareSeries({ id: 'a', serie: ser('202301', '202303') }, { id: 'b', serie: ser('202310', '202312') }), null);
// complétude par formation
const att = [{ id: 'F1', name: 'FS1' }, { id: 'F2', name: 'FS2' }, { id: 'F3', name: 'FS3' }];
const m12 = A.mois('202301', '202312');
const rec = []; m12.forEach((pe) => { rec.push({ ou: 'F1', pe, v: 1 }); if (pe < '202303') rec.push({ ou: 'F2', pe, v: 1 }); });
const c = A.completudeFormations(att, rec, m12);
assert.deepStrictEqual(c.silencieuses.map((x) => x.id), ['F3']);
assert.deepStrictEqual(c.irregulieres.map((x) => x.id), ['F2']);
assert.strictEqual(A.statutCompletude(c.taux), 'alerte');

// --- extraction avec une API factice ---
const de = (id, name) => ({ id, name, domainType: 'AGGREGATE', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'DS1' } }] });
const ou = [
  { id: 'P', name: 'Pays', level: 1 }, { id: 'R1', name: 'Région 1', level: 2, parent: { id: 'P' } },
  { id: 'D1', name: 'District 1', level: 3, parent: { id: 'R1' } }, { id: 'D2', name: 'District 2', level: 3, parent: { id: 'R1' } },
  { id: 'F1', name: 'FS1', level: 4, parent: { id: 'D1' }, dataSets: [{ id: 'DS1' }] }, { id: 'F2', name: 'FS2', level: 4, parent: { id: 'D1' }, dataSets: [{ id: 'DS1' }] },
  { id: 'F3', name: 'FS3', level: 4, parent: { id: 'D2' }, dataSets: [{ id: 'DS1' }] }, { id: 'F4', name: 'FS4', level: 4, parent: { id: 'D2' }, dataSets: [{ id: 'DS1' }] },
];
const snap = { data: {
  organisationUnitLevels: [{ id: 'L3', name: 'District', level: 3 }],
  organisationUnits: ou, dataSets: [{ id: 'DS1', name: 'RMA mensuel', periodType: 'Monthly' }],
  dataElements: [de('E00000001', 'SMI - Nombre de lits'), de('E00000002', 'SMI - Consultations ancien'), de('E00000003', 'SMI - Consultations ancien (nouveau)'), de('E00000004', 'SMI - Nombre vaccins fixes mensuels')],
} };
const cfg = { debut: '202301', fin: '202312' };
const pes = A.mois(cfg.debut, cfg.fin);
// E1 : partout, toute la période ; E2 : jusqu'en juin ; E3 : à partir de juillet ; E4 : jamais dans District 2
const compte = (dx, pe, dist) => {
  if (dx === 'E00000001') return 2;
  if (dx === 'E00000002') return pe <= '202306' ? 2 : 0;
  if (dx === 'E00000003') return pe >= '202307' ? 2 : 0;
  if (dx === 'E00000004') return dist === 'D1' ? 2 : 0;
  return 0;
};
const api = async (path) => {
  const q = new URLSearchParams(path.split('?')[1]);
  const dims = q.getAll('dimension').reduce((o, x) => { const [k, v] = x.split(':'); o[k] = v.split(';'); return o; }, {});
  const headers = ['dx', 'pe', 'ou', 'value'].map((name) => ({ name }));
  const rows = [];
  if (dims.dx[0].endsWith('.ACTUAL_REPORTS')) {
    dims.pe.forEach((pe) => ['F1', 'F2', 'F3'].forEach((f) => rows.push([dims.dx[0], pe, f, '1'])));   // F4 ne rapporte jamais
  } else if (q.get('aggregationType') === 'COUNT') {
    dims.dx.forEach((dx) => dims.pe.forEach((pe) => ['D1', 'D2'].forEach((d) => { const v = compte(dx, pe, d); if (v) rows.push([dx, pe, d, String(v)]); })));
  } else {
    dims.dx.forEach((dx) => dims.pe.forEach((pe) => { const v = compte(dx, pe, 'D1') * 5 + compte(dx, pe, 'D2') * 5; if (v) rows.push([dx, pe, 'P', String(v)]); }));
  }
  return { headers, rows, metaData: { items: { D1: { name: 'District 1' }, D2: { name: 'District 2' } } } };
};
(async () => {
  assert.deepStrictEqual(A.niveaux(snap), { formation: 4, district: 3 });
  const r = await A.audite(api, snap, ['E00000001', 'E00000002', 'E00000003', 'E00000004'], cfg);
  assert.deepStrictEqual(r.erreurs, []);
  const e = (id) => r.elements.get(id);
  assert.strictEqual(e('E00000001').dispo.statut, 'ok');
  assert.strictEqual(e('E00000001').completude.statut, 'alerte');             // F4 silencieuse : 75 % < 80 %
  assert.deepStrictEqual(e('E00000001').completude.silencieuses.map((x) => x.name), ['FS4']);
  assert.strictEqual(e('E00000002').dispo.statut, 'alerte');                  // plus de valeur depuis juin
  assert.ok(e('E00000002').succession.constats.some((c) => /Remplacé par/.test(c.txt)));
  assert.ok(e('E00000003').succession.constats.some((c) => /Reprend la suite/.test(c.txt)));
  assert.ok(e('E00000004').dispo.districtsSansDonnees.includes('District 2'));
  // erreur réseau : consignée, sans exception
  const bad = await A.audite(async () => { throw new Error('HTTP 409'); }, snap, ['E00000001'], cfg);
  assert.ok(bad.erreurs.length >= 1);
  // règles évaluées au niveau formation : découpage par périodes pour rester sous la limite de lignes
  let appels = 0;
  const apiX = async (path) => { appels++; const q = new URLSearchParams(path.split('?')[1]); const dims = q.getAll('dimension').reduce((o, x) => { const [k, v] = x.split(':'); o[k] = v.split(';'); return o; }, {}); const rows = []; dims.pe.forEach((pe) => { rows.push(['E00000001', pe, 'F1', '5']); rows.push(['Otwf6t8LriB', pe, 'F1', '3']); }); return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows, metaData: { items: {} } }; };
  const ev = await DHA.fiab.evalues(apiX, ['Otwf6t8LriB'], '202301:202312', 'LEVEL-4', null, { data: {} }, { mois: A.mois('202301', '202312'), nUnites: 3000 });
  assert.ok(appels > 1, 'périodes découpées : ' + appels);
  assert.strictEqual(ev.X11.compared, 12);   // 12 mois comparés, quel que soit le découpage
  console.log('tests audit_donnees : ok');
})().catch((x) => { console.error(x); process.exit(1); });
// lot refusé (409) : l'élément fautif est isolé, les autres sont lus
(async () => {
  const apiB = async (path) => { if (path.includes('Eabcdef0003') || path.includes('E00000003')) throw new Error('HTTP 409 : skip total'); return api(path); };
  const rb = await A.audite(apiB, snap, ['E00000001', 'E00000002', 'E00000003', 'E00000004'], cfg);
  assert.ok(rb.erreurs.some((e) => /E00000003/.test(e) && /skip total/.test(e)), rb.erreurs.join('|'));
  assert.ok(rb.comptes.has('E00000001') && rb.comptes.has('E00000004'));
  console.log('tests lot refusé : ok');
})().catch((x) => { console.error(x); process.exit(1); });
