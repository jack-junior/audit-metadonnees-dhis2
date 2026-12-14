const assert = require('assert');
const DHA = require('../src/engine.js');

// ---- jeu synthétique ----
const t100 = { id: 'T100', name: 'Pourcentage', factor: 100 };
const t1 = { id: 'T001', name: 'Nombre', factor: 1 };
const ind = (id, name, num, den, type, groups, code, desc) => ({ id, name, numerator: num, denominator: den, indicatorType: type, indicatorGroups: groups ? [{ id: 'G1', name: 'g' }] : [], code, description: desc });
const data = {
  indicators: [
    ind('I000000001', 'A_Taux cesarienne', '#{DE000000001}', '#{DE000000002}', t100, true, 'C1', 'd'),
    ind('I000000002', 'B_Taux cesarienne', '#{DE000000001}', '#{DE000000002}', t100, true, 'C2', 'd'),          // doublon exact de 1
    ind('I000000003', 'C_Taux cesarienne', '#{DE000000001}', '#{DE000000003}', t100, true, 'C3', 'd'),          // même nom hors préfixe, formule différente
    ind('I000000004', 'Test provisoire 1', '#{DE000000009}', '1', t1, false, '', ''),                           // test + réf cassée + sans groupe
    ind('I000000005', 'Part (%) sans facteur', '#{DE000000001}', '1', t1, true, 'C5', ''),                      // % sans facteur 100
    ind('I000000006', 'Ratio utilisant I1', 'I{I000000001}', '#{DE000000002}', t1, true, 'C6', 'd'),            // utilise I1
    ind('I000000007', 'Sans denominateur', '#{DE000000001}', '', t1, true, 'C7', 'd'),
    ind('I000000008', 'Pct dénominateur 1', '#{DE000000002}', '1', t100, true, 'C8', 'd'),
  ],
  indicatorGroups: [{ id: 'G1', name: 'g', indicators: 7 }, { id: 'G2', name: 'vide', indicators: 0 }],
  indicatorTypes: [t100, t1],
  dataElements: [
    { id: 'DE000000001', name: 'de1', domainType: 'AGGREGATE', dataSetElements: [{ dataSet: { id: 'DS000000001' } }] },
    { id: 'DE000000002', name: 'de2', domainType: 'AGGREGATE', dataSetElements: [{ dataSet: { id: 'DS000000001' } }] },
    { id: 'DE000000003', name: 'de3 sans formulaire', domainType: 'AGGREGATE', dataSetElements: [] },
  ],
  dataSets: [{ id: 'DS000000001', name: 'Formulaire SMI' }],
  visualizations: [{ id: 'V1', name: 'Viz 1', dataDimensionItems: [{ indicator: { id: 'I000000001' } }] }, { id: 'V2', name: 'old viz', dataDimensionItems: [{ dataElementOperand: { dataElement: { id: 'DE000000002' } } }] }],
  maps: [{ id: 'M1', name: 'Carte', mapViews: [{ dataDimensionItems: [{ indicator: { id: 'I000000003' } }] }] }],
  dashboards: [{ id: 'DB1', name: 'Tableau 1', dashboardItems: [{ visualization: { id: 'V1' } }, { map: { id: 'M1' } }] }],
  validationRules: [{ id: 'VR1', name: 'règle', leftSide: { expression: '#{DE000000001}' }, rightSide: { expression: '#{DE000000002}' } }],
  organisationUnitGroups: [
    { id: 'OG1', name: 'Privé', organisationUnits: 451 }, { id: 'OG2', name: 'Privé2', organisationUnits: 520 },
    { id: 'OG3', name: 'Public', organisationUnits: 731 }, { id: 'OG4', name: 'Vide', organisationUnits: 0 },
  ],
  categories: [{ id: 'CA1', name: 'Age a', categoryOptions: [{ id: 'o1' }, { id: 'o2' }] }, { id: 'CA2', name: 'Age b', categoryOptions: [{ id: 'o2' }, { id: 'o1' }] }],
};

let res = DHA.analyze({ data }, { allowedPrefixes: ['A', 'B'] });
const by = (r) => res.findings.filter((f) => f.rule === r);
const ids = (r) => by(r).map((f) => f.id).sort();

assert.deepStrictEqual(ids('R01'), ['I000000001', 'I000000002'], 'R01 doublon exact');
assert.strictEqual(by('R01')[0].grp, by('R01')[1].grp);
assert.ok(ids('R02').includes('I000000003') && ids('R02').includes('I000000001'), 'R02 nom pareil formules différentes');
assert.deepStrictEqual(ids('R03'), ['I000000007'], 'R03 dénominateur vide');
assert.deepStrictEqual(ids('R04'), ['I000000004'], 'R04 référence cassée');
assert.ok(ids('R05').includes('I000000004') && ids('R05').length === 1, 'R05 sans groupe');
assert.ok(by('R06').some((f) => f.id === 'I000000004') && by('R06').some((f) => f.id === 'V2'), 'R06 test/old (indicateur et viz)');
assert.deepStrictEqual(ids('R07'), ['I000000005'], 'R07 % sans facteur 100');
assert.deepStrictEqual(ids('R08'), ['I000000008'], 'R08 pct dénominateur 1');
// usage : I1 (viz + formule de I6), I3 (carte), I2 aucun, I6 aucun
const un = ids('R09');
assert.ok(!un.includes('I000000001') && !un.includes('I000000003'), 'R09 utilisés exclus');
assert.ok(un.includes('I000000002') && un.includes('I000000006'), 'R09 inutilisés');
assert.deepStrictEqual(ids('R12'), ['DE000000003'], 'R12 élément sans formulaire');
assert.deepStrictEqual(ids('R13'), ['OG1', 'OG2'], 'R13 groupes quasi identiques');
assert.deepStrictEqual(ids('R14'), ['OG4'], 'R14 groupe vide');
assert.deepStrictEqual(ids('R15'), ['G2'], 'R15 groupe indicateurs vide');
assert.deepStrictEqual(ids('R16'), ['CA1', 'CA2'], 'R16 catégories mêmes options');
assert.ok(by('R17').length >= 6 && by('R17').every((f) => f.type === 'indicateur'), 'R17 préfixes');
// dépendances
const u1 = res.idx.usage.get('I000000001').map((x) => x.t).sort();
assert.deepStrictEqual(u1, ['indicateur (formule)', 'visualisation'], 'usage I1');
assert.deepStrictEqual(res.idx.dashboardsOf.get('V1'), ['Tableau 1']);
// désactivation
res = DHA.analyze({ data }, { disabled: ['R01'] });
assert.strictEqual(res.findings.filter((f) => f.rule === 'R01').length, 0, 'règle désactivée');
// règle personnalisée
res = DHA.analyze({ data }, { customRules: [{ id: 'P1', nom: 'Pas de code', type: 'indicators', champ: 'code', op: 'vide', gravite: 'haute', message: 'Code manquant' }, { id: 'P2', nom: 'Type', type: 'indicators', champ: 'indicatorType.name', op: 'egal', valeur: 'Nombre', gravite: 'info' }] });
assert.deepStrictEqual(res.findings.filter((f) => f.rule === 'P1').map((f) => f.id), ['I000000004'], 'règle perso vide');
assert.strictEqual(res.findings.filter((f) => f.rule === 'P2').length, 4, 'règle perso égal (champ imbriqué)');
assert.ok(res.stats.some((s) => s.id === 'P1' && s.n === 1));
// règles personnalisées avancées : conditions multiples, liste, cibles, champs calculés
{
  const run = (r) => DHA.analyze({ data }, { customRules: [Object.assign({ id: 'PX', nom: 'x', gravite: 'info', actif: true }, r)] }).findings.filter((f) => f.rule === 'PX').map((f) => f.id).sort();
  assert.deepStrictEqual(run({ type: 'dataElements', conditions: [{ champ: 'calc.formulaires', op: 'egal', valeur: '0' }] }), ['DE000000003'], 'champ calculé : formulaires');
  assert.deepStrictEqual(run({ type: 'dataElements', combine: 'et', conditions: [{ champ: 'name', op: 'contient', valeur: 'de' }, { champ: 'calc.formulaires', op: 'egal', valeur: '0' }] }), ['DE000000003'], 'ET');
  assert.deepStrictEqual(run({ type: 'dataElements', combine: 'ou', conditions: [{ champ: 'id', op: 'dans_liste', valeur: 'DE000000001, DE000000002' }, { champ: 'calc.formulaires', op: 'egal', valeur: '0' }] }), ['DE000000001', 'DE000000002', 'DE000000003'], 'OU et liste');
  assert.deepStrictEqual(run({ type: 'dataElements', cibles: 'DE000000001\nDE000000003', conditions: [{ champ: 'code', op: 'vide' }] }), ['DE000000001', 'DE000000003'], 'limitée à des identifiants');
  assert.deepStrictEqual(run({ type: 'dataElements', conditions: [{ champ: 'id', op: 'pas_dans_liste', valeur: 'DE000000001 DE000000002' }] }), ['DE000000003'], 'pas dans la liste');
  const used = run({ type: 'indicators', conditions: [{ champ: 'calc.usages', op: 'sup', valeur: '0' }] });
  assert.ok(used.includes('I000000001') && !used.includes('I000000004'), 'comparaison numérique sur les usages');
  assert.strictEqual(run({ type: 'indicators', conditions: [{ champ: 'indicatorGroups.name', op: 'egal', valeur: 'g' }] }).length, 7, 'chemin à travers une liste');
  assert.strictEqual(run({ type: 'dataSets', conditions: [{ champ: 'name', op: 'contient', valeur: 'SMI' }] }).length, 1, 'type formulaire');
}
// comparaison de deux objets
{
  const idx = DHA.analyze({ data }, {}).idx;
  const c12 = DHA.compareObjects({ data }, idx, 'I000000001', 'I000000002');
  assert.ok(c12.formula.exact && c12.formula.sameType, 'formules identiques (I1, I2)');
  const c13 = DHA.compareObjects({ data }, idx, 'I000000001', 'I000000003');
  assert.ok(!c13.formula.exact && !c13.formula.equiv, 'formules différentes (I1, I3)');
  assert.ok(DHA.compareObjects({ data }, idx, 'I000000001', 'DE000000001').error, 'types différents refusés');
  assert.ok(DHA.compareObjects({ data }, idx, 'I000000001', 'Inconnu').error, 'identifiant inconnu');
  assert.strictEqual(DHA.formulaKey('#{b} + #{a}'), DHA.formulaKey('#{a}+#{b}'), "ordre des termes ignoré");
  assert.notStrictEqual(DHA.formulaKey('#{a}-#{b}'), DHA.formulaKey('#{b}-#{a}'), 'soustraction non commutative');
}
// CSV
const csv = DHA.toCsv(res.findings.slice(0, 2), [{ label: 'Règle', key: 'rule' }, { label: 'Nom', key: 'name' }]);
assert.ok(csv.startsWith('﻿Règle;Nom'));
// diff
const after = JSON.parse(JSON.stringify({ data }));
after.data.indicators = after.data.indicators.filter((i) => i.id !== 'I000000002');
after.data.indicators[0].name = 'Nouveau nom';
after.data.indicators.push(ind('I000000099', 'Nouveau', '#{DE000000001}', '1', t1, true));
const d = DHA.diff({ data }, after);
assert.strictEqual(d.indicators.added.length, 1); assert.strictEqual(d.indicators.removed.length, 1); assert.strictEqual(d.indicators.changed.length, 1);

// ---- extraction avec faux serveur : pages en erreur et reprise ----
(async () => {
  const big = Array.from({ length: 123 }, (_, i) => ({ id: 'X' + String(i).padStart(10, '0'), name: 'obj' + i }));
  const calls = [];
  const bad = new Set([55]); // l'élément n°55 provoque une erreur 500 dès qu'il est dans la requête
  const api = async (p) => {
    calls.push(p);
    const m = p.match(/^(\w+)\.json\?(.*)$/);
    if (!m) { if (p.startsWith('system/info')) return { version: '2.39.8' }; throw new Error('404'); }
    const q = new URLSearchParams(m[2]);
    const name = m[1];
    const arr = name === 'indicators' ? big : [];
    const ps = Number(q.get('pageSize')), pg = Number(q.get('page') || 1);
    if (!q.get('page')) return { pager: { total: arr.length }, [name]: arr.slice(0, ps) };
    const slice = arr.slice((pg - 1) * ps, pg * ps);
    if (slice.some((_, i) => bad.has((pg - 1) * ps + i))) throw new Error('500');
    return { pager: { total: arr.length }, [name]: slice };
  };
  const snap = await DHA.extract(api, 'test');
  assert.strictEqual(snap.data.indicators.length, 122, 'un élément illisible sur 123 : 122 récupérés');
  assert.strictEqual(snap.meta.failures.indicators, 1, 'échec compté');
  assert.strictEqual(snap.meta.dhis2Version, '2.39.8');
  // lecture seule : uniquement des chemins GET relatifs, aucune écriture
  assert.ok(calls.every((c) => /^[\w/]+\.json\?/.test(c)), 'chemins attendus');
  console.log('OK : %d contrôles, %d requêtes simulées', 37, calls.length);
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });

// ---- règles de valeurs ----
(async () => {
  const E = DHA.compileValueExpr('#{A} + #{B.c1} * 2');
  assert.deepStrictEqual(E.refs, ['A', 'B.c1']);
  assert.strictEqual(E.fn({ A: 1, 'B.c1': 3 }), 7);
  assert.strictEqual(E.fn({ 'B.c1': 3 }), 6);
  assert.ok(isNaN(DHA.compileValueExpr('#{A}/#{B}').fn({ A: 1, B: 0 })));
  assert.throws(() => DHA.compileValueExpr('#{A} +'));
  assert.throws(() => DHA.compileValueExpr('3 + 4'));
  assert.strictEqual(DHA.valueCompare(1, '<=', 1.0000000001), true);
  assert.strictEqual(DHA.valueCompare(2, '<=', 1), false);
  assert.strictEqual(DHA.valueCompare(NaN, '<=', 1), null);
  assert.strictEqual(DHA.dhisOp('less_than_or_equal_to'), '<=');
  let called = '';
  const api = async (q) => {
    called = q;
    return {
      headers: [{ name: 'dx' }, { name: 'pe' }, { name: 'ou' }, { name: 'value' }],
      metaData: { items: { O1: { name: 'Formation 1' }, O2: { name: 'Formation 2' }, '202401': { name: 'Janvier 2024' } } },
      rows: [['A', '202401', 'O1', '10'], ['B', '202401', 'O1', '8'], ['A', '202401', 'O2', '5'], ['B', '202401', 'O2', '9'], ['A', '202402', 'O2', '0']],
    };
  };
  const rule = { id: 'P1', nom: 't', type: 'valeurs', gauche: '#{A}', op: '<=', droite: '#{B}', periodes: 'LAST_12_MONTHS', ou: 'LEVEL-3', gravite: 'haute' };
  const res = await DHA.evalValueRule(api, rule);
  assert.ok(/analytics\.json\?dimension=dx:A;B&dimension=pe:LAST_12_MONTHS&dimension=ou:LEVEL-3/.test(called));
  assert.strictEqual(res.n, 1); assert.strictEqual(res.rows[0].ouName, 'Formation 1'); assert.strictEqual(res.compared, 3);
  const fl = DHA.valueFindings(rule, res);
  assert.strictEqual(fl[0].type, 'valeur'); assert.ok(/10 <= 8 est faux/.test(fl[0].msg));
  console.log('règles de valeurs : ok');
})().catch((e) => { console.error(e); process.exit(1); });

// ---- dates, auteurs et ancienneté ----
{
  const old = new Date(Date.now() - 800 * 86400000).toISOString(), recent = new Date(Date.now() - 5 * 86400000).toISOString();
  const m = DHA.metaOf({ created: old, lastUpdated: recent, createdBy: { name: 'Awa', username: 'aw' }, lastUpdatedBy: { username: 'kt' } });
  assert.strictEqual(m.createdBy, 'Awa (aw)'); assert.strictEqual(m.lastUpdatedBy, 'kt');
  assert.ok(m.ageDays >= 799 && m.ageDays <= 801 && m.idleDays === 5);
  assert.deepStrictEqual(DHA.metaOf({}), { created: '', lastUpdated: '', createdBy: '', lastUpdatedBy: '', owner: '', publicAccess: '', ageDays: '', idleDays: '' });
  assert.strictEqual(DHA.metaOf({ user: { name: 'Awa', username: 'aw' }, publicAccess: 'rw------' }).owner, 'Awa (aw)');
  const snap = { meta: {}, data: Object.assign({}, DHA.EMPTY_DATA || {}, { indicators: [
    { id: 'IND00000001', name: 'ancien', created: old, lastUpdated: old },
    { id: 'IND00000002', name: 'récent', created: recent, lastUpdated: recent },
    { id: 'IND00000003', name: 'sans date' },
  ] }) };
  const r = DHA.analyze(snap, { customRules: [{ id: 'P1', nom: 'vieux', type: 'indicators', conditions: [{ champ: 'calc.age_jours', op: 'sup', valeur: '365' }], combine: 'et', gravite: 'info', actif: true }] });
  const hit = r.findings.filter((f) => f.rule === 'P1').map((f) => f.id);
  assert.deepStrictEqual(hit, ['IND00000001'], 'règle sur l’ancienneté');
  assert.ok(DHA.CALC_FIELDS['calc.age_jours'] && DHA.CALC_FIELDS['calc.inactif_jours']);
  assert.ok(/createdBy\[name,username\]/.test(DHA.SPECS.find((x) => x.key === 'indicators').fields));
  console.log('dates et ancienneté : ok');
}
