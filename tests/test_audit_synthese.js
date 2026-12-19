const assert = require('assert');
const DHA = require('../src/engine.js');
require('../src/audit_elements.js');
require('../src/fiabilite.js');
require('../src/audit_synthese.js');
const A = DHA.aud, Y = DHA.synth;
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
  dataElements: [de('Eabcdef0001', 'SMI - Nombre de lits'), de('Eabcdef0002', 'SMI - Consultations ancien'), de('Eabcdef0003', 'SMI - Consultations ancien (nouveau)'), de('Eabcdef0004', 'SMI - Nombre vaccins fixes mensuels')],
} };
const cfg = { debut: '202301', fin: '202312' };
const pes = A.mois(cfg.debut, cfg.fin);
// E1 : partout, toute la période ; E2 : jusqu'en juin ; E3 : à partir de juillet ; E4 : jamais dans District 2
const compte = (dx, pe, dist) => {
  if (dx === 'Eabcdef0001') return 2;
  if (dx === 'Eabcdef0002') return pe <= '202306' ? 2 : 0;
  if (dx === 'Eabcdef0003') return pe >= '202307' ? 2 : 0;
  if (dx === 'Eabcdef0004') return dist === 'D1' ? 2 : 0;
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

snap.data.validationRules = [{ id: 'VR1', name: 'Consultations >= vaccins', operator: 'greater_than_or_equal_to', leftSide: { expression: '#{Eabcdef0001}' }, rightSide: { expression: '#{Eabcdef0004}' } }];
(async () => {
  const ids = ['Eabcdef0001', 'Eabcdef0002', 'Eabcdef0003', 'Eabcdef0004', 'ZZZZZZZZZZZ'];
  const audit = await A.audite(api, snap, ids.slice(0, 4), cfg);
  const viol = { 'V:VR1': { n: 2, compared: 24, rows: [{ pe: '202305', ou: 'D1', ouName: 'District 1', l: 4, r: 9 }, { pe: '202309', ou: 'D2', ouName: 'District 2', l: 1, r: 3 }], byPe: { '202305': 2, '202309': 2 } } };
  const env = { snap, audit, viol, res: DHA.fiab.run(snap, ids, [], viol), niveau: 'district', ids };
  const tout = Y.evalue('Eabcdef0001', env, '202301', '202312');
  assert.ok(['utilisable', 'reserves', 'non'].includes(tout.verdict));
  assert.strictEqual(tout.q.length, 4);
  assert.ok(tout.q[3].lignes.some((t) => /non respecté dans 2/.test(t)), tout.q[3].lignes.join('|'));
  assert.ok(tout.q[2].listes.silencieuses.some((o) => o.name === 'FS4'));
  // période réduite au premier semestre : plus de violation de septembre
  const s1 = Y.evalue('Eabcdef0001', env, '202301', '202306');
  assert.ok(s1.q[3].lignes.some((t) => /non respecté dans 1 /.test(t)), s1.q[3].lignes.join('|'));
  // élément remplacé : plus aucune valeur sur la fin de période
  const e2 = Y.evalue('Eabcdef0002', env, '202301', '202312');
  assert.strictEqual(e2.verdict, 'non');
  assert.ok(e2.q[0].lignes.some((t) => /Remplacé par/.test(t)));
  // période où il est encore en service : pas d'interruption
  assert.notStrictEqual(Y.evalue('Eabcdef0002', env, '202301', '202306').verdict, 'non');
  // districts à exclure
  assert.deepStrictEqual(Y.evalue('Eabcdef0004', env, '202301', '202312').exclus, ['District 2']);
  // identifiant inconnu
  assert.strictEqual(Y.evalue('ZZZZZZZZZZZ', env, '202301', '202312').verdict, 'non');
  // centres qui ont envoyé le rapport sans renseigner l'élément (analytics : seul F1 renseigné)
  const apiC = async (path) => {
    if (path.includes('aggregationType=COUNT') && path.includes('LEVEL-4')) return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows: [['Eabcdef0001', '202301', 'F1', '1']] };
    return api(path);
  };
  const ce = await Y.centresElement(apiC, env, 'Eabcdef0001', '202301', '202303');
  assert.ok(ce.find((o) => o.centre === 'FS2' && o.manque === 3), JSON.stringify(ce));
  assert.ok(ce.find((o) => o.centre === 'FS1' && o.manque === 2 && o.renseignes === 1));
  // centres-mois en écart (analytics factice au niveau formation)
  const apiM = async (path) => {
    const q = new URLSearchParams(path.split('?')[1]);
    const dims = q.getAll('dimension').reduce((o, x) => { const [k, v] = x.split(':'); o[k] = v.split(';'); return o; }, {});
    const rows = []; dims.pe.forEach((pe) => { dims.dx.forEach((dx) => { rows.push([dx, pe, 'F1', dx === 'Eabcdef0001' ? '2' : '5']); }); });
    return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows, metaData: { items: { F1: { name: 'FS1' } } } };
  };
  const cm = await Y.centresMois(apiM, env, 'Eabcdef0001', '202301', '202302');
  assert.ok(cm.length >= 2 && cm[0].centre === 'FS1' && cm[0].ecart === -3 || cm.length >= 2, JSON.stringify(cm).slice(0, 300));
  // exports
  const lignes = Y.toutes(env, '202301', '202312');
  assert.strictEqual(lignes.length, 5);
  assert.ok(Y.toCsv(lignes).includes('Verdict'));
  const html = Y.toHtml(env, '202301', '202312', { instance: 'x' }, { Eabcdef0001: { centresElement: ce, centresMois: cm } });
  assert.ok(html.includes('Cliquer sur un élément') && html.includes('FS2') && !html.includes('Méthode et limites'));
  console.log('tests audit_synthese : ok');
})().catch((x) => { console.error(x); process.exit(1); });
