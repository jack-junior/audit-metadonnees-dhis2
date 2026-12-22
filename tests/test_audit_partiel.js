/* Lecture directe en parallèle, arrêt avec résultat partiel. Exécuter : node tests/test_audit_partiel.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
for (const f of ['engine', 'lecture_directe', 'audit_elements', 'fiabilite', 'audit_synthese']) (0, eval)(fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8'));
const DHA = globalThis.DHA, CPN1 = 'Otwf6t8LriB', CPN4 = 'qHcOJpFYXlI';
const snap = { data: Object.assign(JSON.parse(JSON.stringify(DHA.EMPTY_DATA)), {
  dataSets: [{ id: 'F', name: 'SMI', periodType: 'Monthly' }], dataElements: [CPN1, CPN4].map((id) => ({ id, name: id, valueType: 'INTEGER', dataSetElements: [{ dataSet: { id: 'F' } }] })),
  organisationUnits: [{ id: 'P', level: 1, name: 'P' }, { id: 'D', level: 2, name: 'D', parent: { id: 'P' } }, { id: 'U', level: 3, name: 'U', parent: { id: 'D' }, dataSets: [{ id: 'F' }] }],
}) };
let lus = [], enCours = 0, max = 0, limite = 99, echec = '';
const api = async (p) => {
  const q = new URLSearchParams(p.split('?')[1]), pe = q.get('period');
  if (p.startsWith('completeDataSet')) return { completeDataSetRegistrations: [{ organisationUnit: 'U' }] };
  max = Math.max(max, ++enCours); await new Promise((r) => setTimeout(r, 2)); enCours--;
  if (pe === echec) throw new Error('HTTP 500');
  lus.push(pe);
  return { dataValues: q.getAll('dataElement').map((d) => ({ dataElement: d, orgUnit: 'U', period: pe, value: d === CPN4 ? '9' : '5' })) };
};
const lance = async (textes, avecCPN4) => {
  lus = [];
  const ids = avecCPN4 ? [CPN1, CPN4] : [CPN4], cfg = { debut: '202501', fin: '202512', niveaux: { formation: 3, district: 2 }, stop: () => lus.length >= limite, autres: DHA.fiab.refsAutres(snap, ids) };
  const dir = DHA.direct.creer(api, snap, { tous: ids, formation: 3, onProgress: (t) => textes.push(t) });
  const audit = await DHA.aud.audite(dir, snap, ids, cfg);
  const viol = await DHA.fiab.evalues(dir, ids, audit.cfg.debut + ':' + cfg.fin, 'LEVEL-2', null, snap, { mois: audit.mois, nUnites: 1 });
  return { audit, viol, cfg: audit.cfg };
};
(async () => {
  let textes = [], r = await lance(textes, true);
  assert.strictEqual(r.audit.partiel, null); assert.strictEqual(lus.length, 12); assert.strictEqual(max, 3, 'trois lectures à la fois');
  assert.ok(textes.some((t) => /12 mois sur 12/.test(t)), textes.slice(-1)[0]);
  // un élément cité par une règle mais absent de la liste est lu d'avance, sans lecture supplémentaire
  r = await lance([], false); assert.ok(lus.length === 12 && r.viol.X11 && r.viol.X11.rows.length === 12);
  // arrêt : seuls les mois récents lus en entier sont analysés, sans relecture des autres
  limite = 4; r = await lance([], true);
  const m = r.audit.mois;
  assert.ok(r.audit.partiel && m.length >= 4 && m.length < 12 && m[m.length - 1] === '202512');
  assert.strictEqual(r.cfg.debut, m[0]); assert.ok(lus.every((pe) => m.includes(pe)) && lus.length === m.length);
  assert.ok(r.audit.series.get(CPN4).serie.every((x) => x.count === 1), 'aucun mois à zéro par erreur');
  // échec de lecture : même repli, avec la cause
  limite = 99; echec = '202506'; r = await lance([], true);
  assert.ok(r.audit.mois[0] >= '202507' && /HTTP 500/.test(r.audit.partiel.raison));
  echec = '202512'; await assert.rejects(lance([], true), /lecture impossible/);
  console.log('lecture parallèle et résultat partiel : ok');
})().catch((e) => { console.error(e); process.exit(1); });
