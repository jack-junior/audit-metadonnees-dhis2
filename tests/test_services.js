/* Les services sont rattachés à leur formation sanitaire. Exécuter : node tests/test_services.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
for (const f of ['engine', 'lecture_directe', 'audit_elements', 'fiabilite', 'audit_synthese', 'dataset']) (0, eval)(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'));
const DHA = globalThis.DHA, dsx = [{ id: 'F' }];
const snap = { data: Object.assign(JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), {
  dataSets: [{ id: 'F', name: 'SMI', periodType: 'Monthly' }], dataElements: [{ id: 'Otwf6t8LriB', name: 'CPN1', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'F' } }] }, { id: 'qHcOJpFYXlI', name: 'CPN4', valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'F' } }] }],
  organisationUnitLevels: ['National', 'Regional', 'District', 'Commune', 'Formation sanitaire', 'Service'].map((name, i) => ({ name, level: i + 1 })),
  organisationUnits: [['P', 1, null, 'Togo'], ['R', 2, 'P', 'Région'], ['D', 3, 'R', 'District X'], ['C', 4, 'D', 'Commune'], ['U', 5, 'C', 'USP A', dsx], ['H', 5, 'C', 'CHP B'], ['M', 6, 'H', 'Maternite', dsx], ['G', 6, 'H', 'Pediatrie', dsx], ['S', 5, 'C', 'USP Silence', dsx]].map(([id, level, p, name, dataSets]) => ({ id, level, name, parent: p && { id: p }, dataSets: dataSets || [] })),
}) };
const api = async (p) => {
  const q = new URLSearchParams(p.split('?')[1]), pe = q.get('period');
  if (p.startsWith('completeDataSet')) return { completeDataSetRegistrations: ['U', 'M', 'G'].map((organisationUnit) => ({ organisationUnit })) };
  if (p.startsWith('dataValueSets')) return { dataValues: q.getAll('dataElement').flatMap((d) => ['U', 'M', 'G'].filter((o) => o !== 'G' || d === 'qHcOJpFYXlI').map((o) => ({ dataElement: d, orgUnit: o, period: pe, categoryOptionCombo: 'c', value: d === 'qHcOJpFYXlI' ? '9' : '5' }))) };
  return {};
};
(async () => {
  const niv = DHA.aud.niveaux(snap);
  assert.deepStrictEqual([niv.formation, niv.district], [5, 3]);
  const ids = ['Otwf6t8LriB', 'qHcOJpFYXlI'], dir = DHA.direct.creer(api, snap, { tous: ids, formation: niv.formation });
  const audit = await DHA.aud.audite(dir, snap, ids, { debut: '202601', fin: '202603', niveaux: niv });
  assert.deepStrictEqual(audit.ctx.attendues.get('F').map((o) => o.name).sort(), ['CHP B', 'USP A', 'USP Silence']);
  assert.ok(audit.series.get(ids[1]).serie.every((x) => x.count === 2 && x.expected === 3), 'une formation compte une fois');
  assert.deepStrictEqual(audit.completude.get('F').silencieuses.map((o) => o.name), ['USP Silence']);
  const env = { snap, audit, viol: {}, niveau: 'district', ids };
  const cm = await DHA.synth.centresMois(dir, env, ids[1], '202601', '202603');
  assert.deepStrictEqual([...new Set(cm.map((x) => x.centre))].sort(), ['CHP B', 'USP A']);
  assert.ok(cm.every((x) => x.district === 'District X'));
  const ce = await DHA.synth.centresElement(dir, env, ids[0], '202601', '202603');
  assert.ok(!ce.some((x) => /Maternite|Pediatrie/.test(x.centre)));
  const ds = await DHA.dataset.construire(api, snap, { form: 'F', ids, debut: '202601', fin: '202601' });
  assert.deepStrictEqual(ds.rows.map((w) => [w.nom, w.service, w.fs, w.ou]), [['CHP B', 'Maternite', 'H', 'M'], ['CHP B', 'Pediatrie', 'H', 'G'], ['USP A', '', 'U', 'U']]);
  console.log('services rattachés à la formation : ok');
})().catch((e) => { console.error(e); process.exit(1); });
