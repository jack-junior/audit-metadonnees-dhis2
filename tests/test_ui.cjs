const { JSDOM } = require('/tmp/jt/node_modules/jsdom');
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const dom = new JSDOM('<!doctype html><div id="app"></div>', { runScripts: 'outside-only', url: 'https://dhis.test/dhis/dhis-web-x/', pretendToBeVisual: true });
const w = dom.window;
let downloads = [];
w.URL.createObjectURL = (b) => { downloads.push(b); return 'blob:x'; };
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download }); };
w.eval(fs.readFileSync(path.join(root, 'src/engine.js'), 'utf8'));
w.eval(fs.readFileSync(path.join(root, 'src/ui.js'), 'utf8'));

const t100 = { id: 'T100', name: 'Pourcentage', factor: 100 };
const ind = (id, name, num, den, groups) => ({ id, name, numerator: num, denominator: den, indicatorType: t100, indicatorGroups: groups ? [{ id: 'G', name: 'g' }] : [], code: 'c', description: 'd' });
const snap = { meta: { tool: 'x', toolVersion: '0.1.0', takenAt: new Date().toISOString(), source: 'test', dhis2Version: '2.39.8', counts: { indicators: 3 }, failures: { visualizations: 2 }, errors: {} }, data: {
  indicators: [ind('I000000001', 'A_Taux', '#{DE000000001}', '#{DE000000002}', true), ind('I000000002', 'B_Taux', '#{DE000000001}', '#{DE000000002}', true), ind('I000000003', '<img src=x onerror=alert(1)> test', '#{DE000000001}', '#{DE000000009}', false)],
  dataElements: [{ id: 'DE000000001', name: 'de1', domainType: 'AGGREGATE', dataSetElements: [{ dataSet: { id: 'DS1' } }] }, { id: 'DE000000002', name: 'de2', domainType: 'AGGREGATE', dataSetElements: [] }],
  dataSets: [{ id: 'DS1', name: 'Formulaire' }], visualizations: [{ id: 'V1', name: 'Viz 1', dataDimensionItems: [{ indicator: { id: 'I000000001' } }] }],
  dashboards: [{ id: 'D1', name: 'Tableau 1', dashboardItems: [{ visualization: { id: 'V1' } }] }], organisationUnitGroups: [{ id: 'O1', name: 'Privé', organisationUnits: 4 }, { id: 'O2', name: 'Privé2', organisationUnits: 5 }],
} };

(async () => {
  const root = w.document.getElementById('app');
  const ctl = w.DHA.mountUI(root, { mode: 'offline' });
  await new Promise((r) => setTimeout(r, 30));
  const box = root.querySelector('.dha');
  assert.ok(box.textContent.includes('Aucune') === false && box.textContent.includes('Instantané'), 'onglet instantané');
  assert.ok(!box.textContent.includes('Lire DHIS2 maintenant'), 'pas de bouton de lecture hors ligne');

  ctl.loadSnapshot(snap, 'snap');
  assert.ok(box.textContent.includes('2.39.8') && box.textContent.includes('Lecture incomplète') && box.textContent.includes('2 objet(s) illisible'), 'méta + lecture incomplète');

  ctl.go('find');
  let txt = box.textContent;
  assert.ok(txt.includes('R01') && txt.includes('R04'), 'constats affichés');
  assert.ok(!box.querySelector('img'), 'XSS : le nom piégé est échappé');
  assert.ok(txt.includes('<img src=x'), 'le nom s\'affiche en texte');
  // filtre par règle
  assert.ok(box.querySelector('.split').classList.contains('nos'), 'panneau replié par défaut');
  assert.ok(box.querySelector('#rulesel option[value="R01"]'), 'sélecteur de règle');
  assert.ok(!box.querySelector('#fside').textContent.includes('Gravité haute'), 'plus de titres de gravité');
  box.querySelector('[data-a="fside"]').click();
  assert.ok(!box.querySelector('.split').classList.contains('nos'), 'panneau ouvert');
  assert.ok(box.querySelector('#fside .dot'), 'point de gravité');
  box.querySelector('#fside button[data-a="rule"][data-v="R01"]').click();
  assert.ok(box.querySelectorAll('#fres tbody tr').length === 2, 'filtre R01: 2 lignes');
  // recherche
  ctl.state.f.rule = ''; ctl.render();
  const q = box.querySelector('#fq'); q.value = 'img'; q.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(box.querySelector('#fres').textContent.includes('constat(s)') && box.querySelectorAll('#fres tbody tr').length >= 1, 'recherche');
  // gravité
  { const s = box.querySelector('select[data-f="sevsel"]'); s.value = 'haute'; s.dispatchEvent(new w.Event('change', { bubbles: true })); }
  assert.ok(ctl.state.f.sev === 'haute');
  // CSV
  box.querySelector('button[data-a="csv"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('constats_dhis2_')), 'export CSV déclenché');

  // liste des règles : afficher puis masquer
  { const b1 = () => box.querySelector('button[data-a="fside"]');
    const s0 = ctl.state.f.side;
    b1().click(); assert.strictEqual(ctl.state.f.side, !s0, 'liste des règles bascule (1)');
    b1().click(); assert.strictEqual(ctl.state.f.side, s0, 'liste des règles bascule (2)');
    b1().click(); b1().click(); }
  // comparaison de deux objets
  ctl.go('cmp');
  { const ids = ctl.state.snap.data.indicators.map((x) => x.id);
    box.querySelector('#cmpa').value = ids[0]; box.querySelector('#cmpa').dispatchEvent(new w.Event('input', { bubbles: true }));
    box.querySelector('#cmpb').value = ids[1]; box.querySelector('#cmpb').dispatchEvent(new w.Event('input', { bubbles: true }));
    box.querySelector('button[data-a="cmprun"]').click();
    assert.ok(box.querySelector('#cres').textContent.includes('Conclusion'), 'conclusion de comparaison');
    assert.ok(box.querySelectorAll('#cres tbody tr').length >= 5, 'tableau de champs');
    box.querySelector('button[data-a="cmphtml"]').click();
    assert.ok(downloads.some((d) => d.name && d.name.startsWith('comparaison_')), 'export comparaison');
    box.querySelector('#cmpb').value = 'IdentifiantInconnu'; box.querySelector('#cmpb').dispatchEvent(new w.Event('input', { bubbles: true }));
    box.querySelector('button[data-a="cmprun"]').click();
    assert.ok(box.textContent.includes('introuvable'), 'message si objet introuvable');
  }
  ctl.go('find');
  // export HTML des constats
  const nDl = downloads.length;
  box.querySelector('button[data-a="frpt"]').click();
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(downloads.length > nDl, 'rapport HTML déclenché');
  // ordre des onglets
  const tabs = [...box.querySelectorAll('.tab')].map((x) => x.textContent.replace(/\s*\(.*/, ''));
  assert.deepStrictEqual(tabs, ['Instantané', 'Règles', 'Constats', 'Recherche', 'Dépendances', 'Comparer', 'Liste ciblée', 'Audit des éléments', 'Dataset', 'Aide'], 'outils de décision masqués par défaut');
  assert.ok(!box.querySelector('select[data-f="dec1"]') && !box.querySelector('[data-a="propose"]') && !box.querySelector('select[data-f="dec"]'), 'colonne Traitement masquée');
  // dates et auteurs : accordéon sous l'identifiant (données fictives ajoutées à l'objet en mémoire)
  {
    const ind = ctl.state.snap.data.indicators[0];
    ind.created = '2019-03-04T10:00:00.000'; ind.lastUpdated = '2024-06-01T10:00:00.000';
    ind.createdBy = { name: 'Awa Test', username: 'awat' }; ind.lastUpdatedBy = { name: 'Koffi Test', username: 'kt' };
    const row = ctl.state.findings.find((f) => f.id === ind.id);
    assert.ok(row, 'un constat sur cet indicateur');
    ctl.go('find');
    Object.assign(ctl.state.f, { rule: '', sev: '', type: '', dec: '', page: 0 });
    ctl.state.f.q = ind.id;
    box.querySelector('#fq').value = ind.id; box.querySelector('#fq').dispatchEvent(new w.Event('input', { bubbles: true }));
    const bt = box.querySelector('#fres .mt');
    assert.ok(bt, 'bouton Détails sous l\'identifiant');
    assert.ok(!box.querySelector('#fres').textContent.includes('Awa Test'), 'replié par défaut');
    bt.click();
    const tx = box.querySelector('#fres').textContent;
    assert.ok(tx.includes('Awa Test') && tx.includes('Koffi Test') && /04\/03\/2019/.test(tx), 'détail déplié : dates et auteurs');
    box.querySelector('#fres .mt').click();
    assert.ok(!box.querySelector('#fres').textContent.includes('Awa Test'), 'se referme');
    ctl.state.f.q = '';
    // les auteurs ne sortent dans le rapport que si la case est cochée
    box.querySelector('#fq').value = ''; box.querySelector('#fq').dispatchEvent(new w.Event('input', { bubbles: true }));
    const n0 = downloads.length;
    box.querySelector('button[data-a="frpt"]').click();
    await new Promise((r) => setTimeout(r, 200));
    const blob = downloads.slice(n0).find((d) => d && typeof d.size === 'number');
    const m = await new Promise((res) => { const fr = new w.FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsText(blob); });
    assert.ok(!m.includes('Awa Test') && /04\/03\/2019/.test(m), 'rapport : dates sans auteurs par défaut');
  }
  // activer les outils de décision depuis Instantané
  ctl.go('snap');
  { const cb = box.querySelector('input[data-a="pref"][data-v="showDecisions"]'); cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 30)); }
  assert.deepStrictEqual([...box.querySelectorAll('.tab')].map((x) => x.textContent.replace(/\s*\(.*/, '')), ['Instantané', 'Règles', 'Constats', 'Recherche', 'Dépendances', 'Comparer', 'Liste ciblée', 'Audit des éléments', 'Dataset', 'Plan', 'Avant / après', 'Aide'], 'onglets de décision affichés sur demande');
  ctl.go('find');
  assert.ok(!/UNIS|interne/i.test(box.textContent), 'aucune mention superflue');
  // recherche globale
  ctl.go('srch');
  const sq = box.querySelector('#sq');
  assert.ok(sq, 'champ de recherche');
  assert.ok(box.querySelectorAll('#stable tbody tr').length >= 1, 'liste initiale');
  sq.value = 'ZZZ_inexistant'; sq.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(box.querySelector('#stable').textContent.includes('Aucun résultat'), 'aucun résultat');
  sq.value = 'g'; sq.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(box.querySelector('#schips').textContent.includes('Tous'), 'puces de type');
  box.querySelector('button[data-a="scsv"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('recherche_dhis2_')), 'export recherche');
  ctl.go('find');

  const f1 = ctl.state.findings.find((f) => f.rule === 'R01');
  assert.ok(f1 && f1.grpSize === 2 && f1.grpLabel, 'groupe de doublons : taille et libellé');
  ctl.go('help'); assert.ok(box.textContent.includes('Groupe de doublons') && box.textContent.includes('Dépendants') && box.textContent.includes('R04'), 'aide'); ctl.go('find');
  // rapport HTML des constats d'une règle
  ctl.go('find'); ctl.state.f = Object.assign(ctl.state.f, { sev: '', q: '', type: '', dec: '', rule: 'R01' }); ctl.render();
  box.querySelector('[data-a="frpt"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('constats_R01_')), 'rapport des constats déclenché');
  const fb = downloads.filter((d) => d.size && d.type && d.type.startsWith('text/html')).pop();
  const fhtml = await new Promise((res) => { const fr = new w.FileReader(); fr.onload = () => res(fr.result); fr.readAsText(fb); });
  assert.ok(fhtml.includes('R01') && fhtml.includes('Dépendances') && fhtml.includes('<svg') && fhtml.includes('Rapport établi le'), 'contenu du rapport des constats');
  ctl.state.f.rule = ''; ctl.render();
  // liste ciblée
  ctl.go('tgt');
  assert.ok(box.querySelector('#tgtpaste'), 'zone de chargement');
  box.querySelector('#tgtpaste').value = 'DE000000001 DE000000002 Inconnu0001';
  box.querySelector('[data-a="tgtpastego"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(ctl.state.tgt.ids.length, 3, 'identifiants lus');
  assert.ok(box.querySelectorAll('#tres tbody tr').length === 3, 'une ligne par identifiant');
  assert.ok(box.querySelector('#tres').textContent.includes('Introuvable'), 'identifiant introuvable signalé');
  const fu = box.querySelector('select[data-f="tgtuse"]'); fu.value = 'nf'; fu.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(box.querySelectorAll('#tres tbody tr').length, 1, 'filtre introuvables');
  fu.value = ''; fu.dispatchEvent(new w.Event('change', { bubbles: true }));
  box.querySelector('[data-a="tgtrpt"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('dependances_liste_ciblee_')), 'rapport HTML déclenché');
  const blob = downloads.filter((d) => d.size && d.type && d.type.startsWith('text/html')).pop();
  assert.ok(blob, 'contenu HTML créé');
  const html = await new Promise((res) => { const fr = new w.FileReader(); fr.onload = () => res(fr.result); fr.readAsText(blob); });
  assert.ok(html.includes('<svg') && html.includes('Introuvable') && html.includes('Rapport établi le') && !html.includes('data-a='), 'rapport : schéma, statuts, sans attributs interactifs');
  box.querySelector('[data-a="tgtcsv"]').click();
  box.querySelector('[data-a="tgtdet"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('liste_ciblee_synthese_')) && downloads.some((d) => d.name && d.name.startsWith('liste_ciblee_detail_')), 'exports');
  box.querySelector('[data-a="tgtgo"]').click();
  assert.strictEqual(ctl.state.tab, 'dep', 'ouverture du schéma');
  assert.strictEqual(ctl.state.dep.sel, 'DE000000001');
  ctl.go('tgt'); box.querySelector('[data-a="tgtclear"]').click();
  assert.strictEqual(ctl.state.tgt.ids.length, 0, 'liste effacée');
  ctl.go('find');

  // décisions et plan de correction
  ctl.go('find'); ctl.state.f.sev = ''; ctl.state.f.q = ''; ctl.state.f.type = ''; ctl.state.f.rule = 'R01'; ctl.render();
  assert.ok(box.querySelector('select[data-f="dec1"]') && box.querySelector('input[data-f="note1"]'), 'colonne Traitement');
  // décision manuelle sur une ligne
  const s1 = box.querySelector('select[data-f="dec1"]'); s1.value = 'ignorer'; s1.dispatchEvent(new w.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  const n1 = box.querySelector('input[data-f="note1"]'); n1.value = 'Accepté, usage historique'; n1.dispatchEvent(new w.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(Object.values(ctl.state.notes).some((x) => x.d === 'ignorer' && x.t === 'Accepté, usage historique'), 'décision et remarque enregistrées');
  assert.ok(JSON.parse(w.localStorage.getItem('dha_notes_v1')) && Object.keys(JSON.parse(w.localStorage.getItem('dha_notes_v1'))).length === 1, 'décisions persistées');
  // filtre par décision
  const fd = box.querySelector('select[data-f="dec"]'); fd.value = '_none'; fd.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(box.querySelectorAll('#fres tbody tr').length, 1, 'filtre sans décision');
  fd.value = ''; fd.dispatchEvent(new w.Event('change', { bubbles: true }));
  // la proposition ne touche pas aux groupes déjà décidés
  box.querySelector('[data-a="propose"]').click();
  assert.ok(box.textContent.includes('Aucune proposition possible'), 'groupe déjà décidé non écrasé');
  // on remet à zéro puis on propose
  ctl.state.notes = {}; ctl.render();
  box.querySelector('[data-a="propose"]').click();
  assert.deepStrictEqual(Object.values(ctl.state.notes).map((x) => x.d).sort(), ['garder', 'remplacer'], 'décisions proposées');
  ctl.go('plan');
  assert.ok(box.textContent.includes('rien n\'est modifié dans DHIS2') && box.textContent.includes('Fusion de doublons'), 'plan dérivé des décisions');
  assert.ok(box.querySelector('[data-a="psteps"]').disabled, 'étapes indisponibles avant simulation');
  box.querySelector('[data-a="psim"]').click();
  assert.ok(ctl.state.plan.sim && box.textContent.includes('Résultat de la simulation') && box.textContent.includes('Aucune nouvelle référence introuvable'), 'simulation');
  box.querySelector('[data-a="psteps"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('plan_correction_etapes_')), 'export des étapes');
  box.querySelector('[data-a="pdiff"]').click();
  assert.ok(box.textContent.includes('Simulation du plan') && ctl.state.tab === 'diff', 'différences de la simulation');
  assert.strictEqual(ctl.state.diff.indicators.removed.length, 1, 'un doublon supprimé dans la simulation');
  // décision à la main : apparaît dans le plan avec sa remarque
  ctl.state.notes = {}; const k = Object.keys(ctl.state.findings).length && ('R04|' + ctl.state.findings.find((f) => f.rule === 'R04').id);
  ctl.state.notes[k] = { d: 'manuel', t: 'Recréer l\'élément manquant' }; ctl.go('plan');
  assert.ok(box.textContent.includes('Corrections à la main') && box.textContent.includes('Recréer l'), 'correction manuelle listée');
  box.querySelector('[data-a="pclear"]').click();
  assert.strictEqual(Object.keys(ctl.state.notes).length, 0, 'décisions effacées');
  ctl.go('find'); ctl.state.f.rule = ''; ctl.render();
  ctl.state.dep.kind = 'indicators'; ctl.state.dep.sel = null; ctl.state.dep.hist = []; ctl.state.dep.q = '';
  // dépendances : liste, sélection, schéma, repli
  ctl.go('dep');
  assert.ok(box.querySelectorAll('#drows .li').length === 3, 'liste des indicateurs');
  const dq = box.querySelector('#dq'); dq.value = 'A_Taux'; dq.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(box.querySelectorAll('#drows .li').length === 1, 'recherche dans la liste');
  box.querySelector('#drows .li').click();
  let svg = box.querySelector('#dmain svg');
  assert.ok(svg, 'schéma affiché');
  assert.ok(svg.textContent.includes('Viz 1') && svg.textContent.includes('Tableau 1') && svg.textContent.includes('de1'), 'schéma : amont, aval, tableau de bord');
  assert.ok(svg.querySelector('[data-a="node"]'), 'noeuds cliquables');
  // recentrage sur un élément de données
  svg.querySelector('[data-a="node"][data-v="DE000000001"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.strictEqual(ctl.state.dep.sel, 'DE000000001', 'recentrage sur DE000000001');
  assert.ok(box.querySelector('[data-a="dback"]'), 'bouton retour');
  box.querySelector('[data-a="dback"]').click();
  assert.strictEqual(ctl.state.dep.sel, 'I000000001', 'retour');
  // repli de la liste
  box.querySelector('[data-a="dtoggle"]').click();
  assert.ok(box.querySelector('.dep').classList.contains('col'), 'liste repliée');
  box.querySelector('[data-a="dtoggle"]').click();
  assert.ok(!box.querySelector('.dep').classList.contains('col'), 'liste rétablie');
  // détail
  box.querySelector('[data-a="dsub"][data-v="detail"]').click();
  assert.ok(box.querySelector('#dmain').textContent.includes('Viz 1') && box.querySelector('#dmain').textContent.includes('Tableau 1'), 'détail');
  // export SVG
  box.querySelector('[data-a="dsub"][data-v="schema"]').click();
  box.querySelector('[data-a="dsvg"]').click();
  assert.ok(downloads.some((d) => d.name && d.name.startsWith('dependances_')), 'export SVG');
  // éléments de données
  box.querySelector('[data-a="dkind"][data-v="dataElements"]').click();
  assert.ok(box.querySelectorAll('#drows .li').length === 2, 'liste des éléments: ' + box.querySelectorAll('#drows .li').length + ' q=' + ctl.state.dep.q + ' ' + box.querySelector('#dcount').textContent);
  // filtre sans dépendant
  box.querySelector('[data-a="dkind"][data-v="indicators"]').click();
  const us = box.querySelector('select[data-f="duse"]'); us.value = 'broken'; us.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(box.querySelectorAll('#drows .li').length, 1, 'filtre références introuvables');

  // règles : désactiver R01, ajouter une règle perso
  ctl.go('rules');
  box.querySelector('input[data-a="toggle"][data-v="R01"]').checked = false;
  box.querySelector('input[data-a="toggle"][data-v="R01"]').dispatchEvent(new w.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(!ctl.state.stats.some((s) => s.id === 'R01'), 'R01 désactivée');
  box.querySelector('#rn').value = 'Nom sans underscore'; box.querySelector('#rg').value = 'haute';
  { const row = box.querySelector('[data-cond]'); row.querySelector('[data-k="champ"]').value = 'name'; row.querySelector('[data-k="op"]').value = 'ne_correspond_pas'; row.querySelector('[data-k="valeur"]').value = '^[A-Z]_'; }
  box.querySelector('button[data-a="rftest"]').click();
  assert.ok(/objet\(s\) correspondent/.test(box.textContent), 'test de la règle');
  box.querySelector('#rn').value = 'Nom sans underscore'; box.querySelector('#rg').value = 'haute';
  box.querySelector('button[data-a="addrule"]').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(ctl.state.stats.some((s) => s.id === 'P1' && s.n === 1), 'règle perso appliquée: ' + JSON.stringify(ctl.state.stats.filter(s => s.custom)));
  // persistance
  assert.ok(JSON.parse(w.localStorage.getItem('dha_settings_v1')).customRules.length === 1, 'réglages sauvegardés');

  // comparer
  ctl.go('diff');
  assert.ok(box.textContent.includes('Charger l'));
  const before = JSON.parse(JSON.stringify(snap)); before.meta.takenAt = '2026-12-01T10:00:00Z'; before.data.indicators.pop();
  ctl.state.prev = before; ctl.state.diff = w.DHA.diff(before, snap); ctl.render();
  assert.ok(box.textContent.includes('Ajoutés') && ctl.state.diff.indicators.added.length === 1, 'comparaison');

  // mode DHIS2 : lecture via une API simulée
  const root2 = w.document.createElement('div'); w.document.body.appendChild(root2);
  const calls = [];
  const api = async (p) => { calls.push(p); const m = p.match(/^(\w+)\.json\?(.*)$/); if (!m) return { version: '2.39.8' }; const q = new URLSearchParams(m[2]); const arr = m[1] === 'indicators' ? snap.data.indicators : []; return q.get('page') ? { pager: { total: arr.length }, [m[1]]: arr.slice((q.get('page') - 1) * q.get('pageSize'), q.get('page') * q.get('pageSize')) } : { pager: { total: arr.length }, [m[1]]: arr.slice(0, 1) }; };
  {
    const r3 = w.document.createElement('div'); w.document.body.appendChild(r3);
    w.DHA.mountUI(r3, { mode: 'offline', checkUpdate: async () => ({ version: '99.0.0', notes: ['Essai'], download: 'https://github.com/x/y/releases/latest' }) });
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(r3.textContent.includes('nouvelle version') && r3.textContent.includes('99.0.0'), 'bandeau de mise à jour');
    const r4 = w.document.createElement('div'); w.document.body.appendChild(r4);
    w.DHA.mountUI(r4, { mode: 'offline', checkUpdate: async () => ({ version: w.DHA.VERSION }) });
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(!r4.textContent.includes('nouvelle version'), 'pas de bandeau si à jour');
  }
  const c2 = w.DHA.mountUI(root2, { mode: 'dhis', api, baseUrl: 'https://x/dhis', onClose: () => {} });
  await new Promise((r) => setTimeout(r, 30));
  const b = root2.querySelector('button[data-a="extract"]'); assert.ok(b, 'bouton de lecture présent');
  b.click();
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(c2.state.snap && c2.state.snap.data.indicators.length, 3, 'extraction via api simulée');
  assert.ok(calls.every((c) => /^[\w/]+\.json\?/.test(c)), 'GET uniquement');
  assert.ok(root2.textContent.includes("Aucune modification n'a été apportée"), 'message de fin');
  // règle de valeurs (mode DHIS2, api simulée analytics)
  {
    const calls2 = [];
    const api2 = async (p) => {
      calls2.push(p);
      if (/^analytics\.json/.test(p)) return { headers: [{ name: 'dx' }, { name: 'pe' }, { name: 'ou' }, { name: 'value' }], metaData: { items: { O1: { name: 'Formation 1' } } }, rows: [['AAA', '202401', 'O1', '10'], ['BBB', '202401', 'O1', '8']] };
      return api(p);
    };
    const r5 = w.document.createElement('div'); w.document.body.appendChild(r5);
    const c5 = w.DHA.mountUI(r5, { mode: 'dhis', api: api2, baseUrl: 'https://x/dhis', onClose: () => {} });
    c5.state.snap = null;
    r5.querySelector('button[data-a="extract"]').click();
    await new Promise((r) => setTimeout(r, 400));
    r5.querySelector('button[data-a="tab"][data-v="rules"]').click();
    const sel = r5.querySelector('#rt'); sel.value = 'valeurs'; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.ok(r5.querySelector('#rgau'), 'formulaire de valeurs affiché');
    r5.querySelector('#rn').value = 'A <= B';
    r5.querySelector('#rgau').value = '#{AAA}'; r5.querySelector('#rdro').value = '#{BBB}';
    r5.querySelector('button[data-a="rftest"]').click();
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(r5.textContent.includes('1 violation(s)'), 'test de la règle de valeurs');
    r5.querySelector('button[data-a="addrule"]').click();
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(c5.state.findings.some((f) => f.valeurs && f.name.includes('Formation 1')), 'constat de valeurs fusionné');
    assert.ok(c5.state.stats.some((s2) => s2.custom && s2.n === 1), 'statistique de règle');
    assert.ok(calls2.every((c) => /^[\w/]+\.json\?/.test(c)), 'GET uniquement');
  }
  console.log('OK UI : tous les contrôles passent');
})().catch((e) => { console.error('ÉCHEC UI', e.stack || e); process.exit(1); });
