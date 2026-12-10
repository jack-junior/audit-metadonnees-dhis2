/*
 * Audit des métadonnées DHIS2 - moteur
 * Lecture seule : ce fichier ne contient AUCUNE requête d'écriture (pas de POST, PUT, PATCH, DELETE).
 * Il fonctionne dans le navigateur (extension) et sous Node (tests).
 */
(function (g) {
  'use strict';
  const DHA = (g.DHA = g.DHA || {});
  DHA.VERSION = '0.3.1';

  /* ------------------------------------------------------------------ */
  /* 1. Extraction de l'instantané (GET seulement)                       */
  /* ------------------------------------------------------------------ */

  const VIZ_ITEMS =
    'dataDimensionItems[indicator[id],dataElement[id],dataElementOperand[dataElement[id]],programIndicator[id],reportingRate[dataSet[id]]]';

  const SPECS = [
    { key: 'indicators', fields: 'id,name,code,description,numerator,denominator,indicatorType[id,name,factor],indicatorGroups[id,name],created,lastUpdated' },
    { key: 'indicatorGroups', fields: 'id,name,indicators~size' },
    { key: 'indicatorTypes', fields: 'id,name,factor' },
    { key: 'dataElements', fields: 'id,name,code,description,domainType,valueType,categoryCombo[id,name],dataSetElements[dataSet[id]],dataElementGroups[id,name],created,lastUpdated' },
    { key: 'dataElementGroups', fields: 'id,name,dataElements~size', pageSize: 100 },
    { key: 'dataSets', fields: 'id,name,periodType,dataSetElements~size', pageSize: 200 },
    { key: 'visualizations', fields: 'id,name,' + VIZ_ITEMS },
    { key: 'maps', fields: 'id,name,mapViews[' + VIZ_ITEMS + ']' },
    { key: 'eventVisualizations', fields: 'id,name,' + VIZ_ITEMS },
    { key: 'dashboards', fields: 'id,name,dashboardItems[id,type,visualization[id],map[id],eventVisualization[id]]', pageSize: 100 },
    { key: 'validationRules', fields: 'id,name,leftSide[expression],rightSide[expression]', pageSize: 100 },
    { key: 'predictors', fields: 'id,name,generator[expression],sampleSkipTest[expression]', pageSize: 100 },
    { key: 'organisationUnitGroups', fields: 'id,name,code,organisationUnits~size', pageSize: 100 },
    { key: 'categories', fields: 'id,name,categoryOptions[id]', pageSize: 100 },
    { key: 'programs', fields: 'id,name', pageSize: 200 },
    { key: 'programIndicators', fields: 'id,name', pageSize: 200 },
    { key: 'constants', fields: 'id,name', pageSize: 200 },
  ];
  DHA.SPECS = SPECS;

  async function fetchCollection(api, spec, onProgress) {
    const path = spec.path || spec.key;
    const size = spec.pageSize || 50;
    let total;
    try {
      const c = await api(`${path}.json?pageSize=1&fields=id`);
      total = c.pager ? c.pager.total : (c[path] || []).length;
    } catch (e) {
      return { items: [], failed: -1, error: String((e && e.message) || e) };
    }
    const pages = Math.ceil(total / size);
    const out = new Array(pages);
    let failed = 0;
    let done = 0;
    const get = (page, sz) =>
      api(`${path}.json?page=${page}&pageSize=${sz}&fields=${encodeURIComponent(spec.fields)}`).then((j) => j[path] || []);

    // En cas d'erreur serveur sur une page, on la relit par morceaux de 10 puis un par un.
    async function robust(p) {
      try {
        return await get(p, size);
      } catch (e) { /* on retente par morceaux */ }
      const res = [];
      const k = size / 10;
      for (let i = 0; i < k; i++) {
        const p10 = (p - 1) * k + i + 1;
        if ((p10 - 1) * 10 >= total) break;
        try {
          res.push(...(await get(p10, 10)));
          continue;
        } catch (e) { /* un par un */ }
        for (let j = 0; j < 10; j++) {
          const p1 = (p10 - 1) * 10 + j + 1;
          if (p1 > total) break;
          try {
            res.push(...(await get(p1, 1)));
          } catch (e) {
            failed++;
          }
        }
      }
      return res;
    }

    let next = 1;
    async function worker() {
      for (;;) {
        const p = next++;
        if (p > pages) return;
        out[p - 1] = await robust(p);
        done++;
        if (onProgress) onProgress(spec.key, Math.min(done * size, total), total);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return { items: [].concat(...out), failed };
  }

  /* api(path) -> Promise<json>, path relatif à /api/ ; doit n'utiliser que GET. */
  DHA.extract = async function (api, source, onProgress) {
    const data = {};
    const failures = {};
    const errors = {};
    for (const spec of SPECS) {
      if (onProgress) onProgress(spec.key, 0, 0);
      const r = await fetchCollection(api, spec, onProgress);
      data[spec.key] = r.items;
      if (r.failed > 0) failures[spec.key] = r.failed;
      if (r.error) errors[spec.key] = r.error;
    }
    let version = null;
    try {
      version = (await api('system/info.json?fields=version')).version;
    } catch (e) { /* facultatif */ }
    const counts = {};
    Object.keys(data).forEach((k) => (counts[k] = data[k].length));
    return {
      meta: { tool: 'dhis2-audit-unis', toolVersion: DHA.VERSION, takenAt: new Date().toISOString(), source: source || '', dhis2Version: version, counts, failures, errors },
      data,
    };
  };

  /* ------------------------------------------------------------------ */
  /* 2. Index et dépendances                                             */
  /* ------------------------------------------------------------------ */

  const REF_TYPES = { '#': 'dataElement', I: 'indicator', N: 'indicator', D: 'dataSet', R: 'dataSet', C: 'constant', OUG: 'organisationUnitGroup' };

  function refs(expr) {
    const out = [];
    if (!expr) return out;
    const re = /(OUG|[#IDNCR])\{([^}]+)\}/g;
    let m;
    while ((m = re.exec(expr))) out.push({ k: m[1], parts: m[2].split('.') });
    return out;
  }
  DHA.refs = refs;

  function vizItemIds(o) {
    const ids = [];
    const eat = (items) =>
      (items || []).forEach((d) => {
        if (!d) return;
        if (d.indicator) ids.push(d.indicator.id);
        if (d.dataElement) ids.push(d.dataElement.id);
        if (d.dataElementOperand && d.dataElementOperand.dataElement) ids.push(d.dataElementOperand.dataElement.id);
        if (d.programIndicator) ids.push(d.programIndicator.id);
        if (d.reportingRate && d.reportingRate.dataSet) ids.push(d.reportingRate.dataSet.id);
      });
    eat(o.dataDimensionItems);
    (o.mapViews || []).forEach((mv) => mv && eat(mv.dataDimensionItems));
    return ids;
  }

  DHA.buildIndex = function (snap) {
    const D = snap.data;
    const L = (k) => (D[k] || []).filter(Boolean);
    const sets = {};
    ['indicators', 'dataElements', 'dataSets', 'programs', 'programIndicators', 'constants', 'organisationUnitGroups'].forEach((k) => {
      sets[k] = new Set(L(k).map((x) => x.id));
    });
    const byId = new Map();
    ['indicators', 'dataElements', 'dataSets', 'organisationUnitGroups', 'visualizations', 'maps', 'eventVisualizations'].forEach((k) =>
      L(k).forEach((x) => byId.set(x.id, { type: k, obj: x }))
    );

    const usage = new Map();
    const add = (targetId, consumer) => {
      if (!targetId) return;
      let a = usage.get(targetId);
      if (!a) usage.set(targetId, (a = []));
      a.push(consumer);
    };

    L('visualizations').forEach((v) => vizItemIds(v).forEach((id) => add(id, { t: 'visualisation', id: v.id, name: v.name })));
    L('maps').forEach((v) => vizItemIds(v).forEach((id) => add(id, { t: 'carte', id: v.id, name: v.name })));
    L('eventVisualizations').forEach((v) => vizItemIds(v).forEach((id) => add(id, { t: "visualisation d'événements", id: v.id, name: v.name })));

    const brokenRefs = new Map(); // indicator id -> [textes]
    const checkRef = (r) => {
      const a = r.parts[0];
      switch (r.k) {
        case '#': return sets.dataElements.has(a) || sets.programs.has(a);
        case 'I': return sets.indicators.has(a) || sets.programIndicators.has(a);
        case 'N': return sets.indicators.has(a);
        case 'D':
        case 'R': return sets.dataSets.has(a);
        case 'C': return sets.constants.has(a);
        case 'OUG': return sets.organisationUnitGroups.has(a);
        default: return true;
      }
    };

    L('indicators').forEach((ind) => {
      const consumer = { t: 'indicateur (formule)', id: ind.id, name: ind.name };
      [ind.numerator, ind.denominator].forEach((expr) =>
        refs(expr).forEach((r) => {
          const a = r.parts[0];
          if (a !== ind.id) add(a, consumer);
          if (r.k === '#' && r.parts[1] && sets.dataElements.has(r.parts[1])) add(r.parts[1], consumer);
          if (!checkRef(r)) {
            let b = brokenRefs.get(ind.id);
            if (!b) brokenRefs.set(ind.id, (b = []));
            b.push(`${r.k}{${r.parts.join('.')}}`);
          }
        })
      );
    });
    L('validationRules').forEach((v) =>
      [v.leftSide && v.leftSide.expression, v.rightSide && v.rightSide.expression].forEach((expr) =>
        refs(expr).forEach((r) => add(r.parts[0], { t: 'règle de validation', id: v.id, name: v.name }))
      )
    );
    L('predictors').forEach((p) =>
      [p.generator && p.generator.expression, p.sampleSkipTest && p.sampleSkipTest.expression].forEach((expr) =>
        refs(expr).forEach((r) => add(r.parts[0], { t: 'prédicteur', id: p.id, name: p.name }))
      )
    );
    const dsName = new Map(L('dataSets').map((d) => [d.id, d.name]));
    L('dataElements').forEach((de) =>
      (de.dataSetElements || []).forEach((dse) => {
        if (dse.dataSet) add(de.id, { t: 'formulaire', id: dse.dataSet.id, name: dsName.get(dse.dataSet.id) || dse.dataSet.id });
      })
    );

    const dashboardsOf = new Map();
    const dashAdd = (id, d) => {
      if (!id) return;
      let a = dashboardsOf.get(id);
      if (!a) dashboardsOf.set(id, (a = []));
      if (!a.includes(d.name)) a.push(d.name);
    };
    L('dashboards').forEach((d) =>
      (d.dashboardItems || []).forEach((it) => {
        if (!it) return;
        if (it.visualization) dashAdd(it.visualization.id, d);
        if (it.map) dashAdd(it.map.id, d);
        if (it.eventVisualization) dashAdd(it.eventVisualization.id, d);
      })
    );

    return {
      sets,
      byId,
      usage,
      brokenRefs,
      dashboardsOf,
      usageCount: (id) => (usage.get(id) || []).length,
      // usages "fonctionnels" : tout sauf l'appartenance à un formulaire
      usageCountNoForm: (id) => (usage.get(id) || []).filter((u) => u.t !== 'formulaire').length,
    };
  };

  /* ------------------------------------------------------------------ */
  /* 3. Règles                                                           */
  /* ------------------------------------------------------------------ */

  const stripAcc = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const normName = (s) =>
    stripAcc(String(s || '').trim().toLowerCase())
      .replace(/^[[(]?[a-z0-9_]{1,12}[\])]?\s*[-:_|]\s*/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const normFormula = (s) => String(s || '').replace(/\s+/g, '');
  const prefixOf = (s) => {
    const m = String(s || '').trim().match(/^([A-Za-z0-9_]{1,14}?)\s*[-:|]\s|^([A-Za-z0-9]{1,10})_/);
    return m ? m[1] || m[2] : '';
  };
  DHA.util = { normName, normFormula, prefixOf, stripAcc };

  const TEST_RE = /(^|[^a-z0-9])(test|essai|copie|copy|old|ancien|obsol[eè]te|temp|tmp)([^a-z0-9]|$)/i;
  const names = (arr, n) => arr.slice(0, n).map((x) => x.name).join(' ; ') + (arr.length > n ? ` (+${arr.length - n})` : '');

  function groupBy(arr, keyFn) {
    const m = new Map();
    arr.forEach((x) => {
      const k = keyFn(x);
      if (k === null || k === undefined || k === '') return;
      let a = m.get(k);
      if (!a) m.set(k, (a = []));
      a.push(x);
    });
    return m;
  }

  const RULES = [
    {
      id: 'R01', nom: "Indicateurs en doublon (formule identique)", objet: "indicateur", gravite: 'moyenne',
      description: "Numérateur et dénominateur identiques à ceux d'un ou plusieurs autres indicateurs.",
      run(c) {
        const out = [];
        let n = 0;
        groupBy(c.D.indicators.filter((i) => normFormula(i.numerator)), (i) => normFormula(i.numerator) + '||' + normFormula(i.denominator)).forEach((grp) => {
          if (grp.length < 2) return;
          n++;
          const used = grp.filter((i) => c.idx.usageCount(i.id) > 0);
          grp.forEach((i) =>
            out.push({
              type: 'indicateur', id: i.id, name: i.name, grp: 'D' + n,
              msg: `Formule identique à : ${names(grp.filter((x) => x !== i), 4)}`,
              hint: used.length ? `Utilisés : ${names(used, 3)}` : 'Aucun des doublons n\'est utilisé',
            })
          );
        });
        return out;
      },
    },
    {
      id: 'R02', nom: "Même libellé hors préfixe, formules différentes", objet: "indicateur", gravite: 'info',
      description: "Libellés identiques à un préfixe près, mais formules différentes. Relève de l'harmonisation des noms, non du doublon.",
      run(c) {
        const out = [];
        let n = 0;
        groupBy(c.D.indicators, (i) => normName(i.name)).forEach((grp) => {
          if (grp.length < 2) return;
          const forms = new Set(grp.map((i) => normFormula(i.numerator) + '||' + normFormula(i.denominator)));
          if (forms.size < 2) return;
          n++;
          grp.forEach((i) =>
            out.push({ type: 'indicateur', id: i.id, name: i.name, grp: 'N' + n, msg: `Même libellé hors préfixe que : ${names(grp.filter((x) => x !== i), 4)}`, hint: 'Formules différentes' })
          );
        });
        return out;
      },
    },
    {
      id: 'R03', nom: "Formule incomplète", objet: "indicateur", gravite: 'haute',
      description: "Numérateur ou dénominateur vide.",
      run(c) {
        return c.D.indicators
          .filter((i) => !String(i.numerator || '').trim() || !String(i.denominator || '').trim())
          .map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: !String(i.numerator || '').trim() ? 'Numérateur vide' : 'Dénominateur vide' }));
      },
    },
    {
      id: 'R04', nom: "Référence introuvable dans une formule", objet: "indicateur", gravite: 'haute',
      description: "La formule cite un objet (élément, indicateur, formulaire, constante) absent de l'instance.",
      run(c) {
        const out = [];
        c.idx.brokenRefs.forEach((list, id) => {
          const o = c.idx.byId.get(id);
          if (o) out.push({ type: 'indicateur', id, name: o.obj.name, msg: `Référence introuvable : ${[...new Set(list)].slice(0, 4).join(' ')}` });
        });
        return out;
      },
    },
    {
      id: 'R05', nom: "Indicateur sans groupe", objet: "indicateur", gravite: 'moyenne',
      description: "Aucun groupe d'indicateurs associé.",
      run: (c) => c.D.indicators.filter((i) => !(i.indicatorGroups || []).length).map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: 'Aucun groupe' })),
    },
    {
      id: 'R06', nom: "Libellé de test ou d'ancienne version", objet: "indicateur, élément, visualisation, carte, tableau de bord", gravite: 'moyenne',
      description: "Le nom contient test, essai, copie, old, ancien, obsolète ou temp.",
      run(c) {
        const out = [];
        [['indicators', 'indicateur'], ['dataElements', 'élément de données'], ['visualizations', 'visualisation'], ['maps', 'carte'], ['dashboards', 'tableau de bord']].forEach(([k, t]) =>
          c.D[k].filter((x) => TEST_RE.test(x.name || '')).forEach((x) => out.push({ type: t, id: x.id, name: x.name, msg: 'Libellé de test ou ancien' }))
        );
        return out;
      },
    },
    {
      id: 'R07', nom: "Libellé en pourcentage, facteur différent de 100", objet: "indicateur", gravite: 'moyenne',
      description: "Le nom comporte « % » ou « pourcent » alors que le type d'indicateur n'a pas de facteur 100.",
      run: (c) =>
        c.D.indicators
          .filter((i) => /%|pourcent/i.test(i.name || '') && i.indicatorType && Number(i.indicatorType.factor) !== 100)
          .map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: `Type « ${i.indicatorType.name} » (facteur ${i.indicatorType.factor})` })),
    },
    {
      id: 'R08', nom: "Facteur 100 avec dénominateur égal à 1", objet: "indicateur", gravite: 'info',
      description: "Le type applique un facteur 100 à une formule dont le dénominateur est 1.",
      run: (c) =>
        c.D.indicators
          .filter((i) => i.indicatorType && Number(i.indicatorType.factor) === 100 && String(i.denominator || '').trim() === '1')
          .map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: 'Facteur 100 et dénominateur 1' })),
    },
    {
      id: 'R09', nom: "Indicateur non utilisé", objet: "indicateur", gravite: 'info',
      description: "Absent des visualisations, cartes, formules d'autres indicateurs, règles de validation et prédicteurs. Les usages externes à DHIS2 ne sont pas visibles.",
      run: (c) => c.D.indicators.filter((i) => c.idx.usageCount(i.id) === 0).map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: 'Non utilisé dans DHIS2' })),
    },
    {
      id: 'R10', nom: "Indicateur sans code", objet: "indicateur", gravite: 'info',
      description: "Aucun code renseigné.",
      run: (c) => c.D.indicators.filter((i) => !String(i.code || '').trim()).map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: 'Pas de code' })),
    },
    {
      id: 'R11', nom: "Indicateur sans description", objet: "indicateur", gravite: 'info',
      description: "Aucune description renseignée.",
      run: (c) => c.D.indicators.filter((i) => !String(i.description || '').trim()).map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: 'Pas de description' })),
    },
    {
      id: 'R12', nom: "Élément de données absent des formulaires", objet: "élément de données", gravite: 'moyenne',
      description: "Élément agrégé qui n'appartient à aucun formulaire de saisie.",
      run: (c) =>
        c.D.dataElements
          .filter((d) => (!d.domainType || d.domainType === 'AGGREGATE') && !(d.dataSetElements || []).length)
          .map((d) => ({ type: 'élément de données', id: d.id, name: d.name, msg: 'Absent des formulaires', hint: c.idx.usageCountNoForm(d.id) ? `Utilisé par ${c.idx.usageCountNoForm(d.id)} objet(s)` : 'Utilisé nulle part' })),
    },
    {
      id: 'R13', nom: "Groupes d'unités d'organisation en double", objet: "groupe d'unités d'organisation", gravite: 'moyenne',
      description: "Noms identiques à la casse, aux accents ou à un chiffre final près.",
      run(c) {
        const out = [];
        let n = 0;
        groupBy(c.D.organisationUnitGroups, (x) => stripAcc(String(x.name || '').toLowerCase()).replace(/[\s_-]*\d+$/, '').replace(/[^a-z0-9]+/g, ' ').trim()).forEach((grp) => {
          if (grp.length < 2) return;
          n++;
          grp.forEach((x) =>
            out.push({ type: "groupe d'unités d'organisation", id: x.id, name: x.name, grp: 'G' + n, msg: `Proche de : ${grp.filter((y) => y !== x).map((y) => `${y.name} (${y.organisationUnits})`).join(' ; ')}`, hint: `${x.organisationUnits} unité(s)` })
          );
        });
        return out;
      },
    },
    {
      id: 'R14', nom: "Groupe d'unités d'organisation vide", objet: "groupe d'unités d'organisation", gravite: 'info',
      description: "Aucune unité d'organisation dans le groupe.",
      run: (c) => c.D.organisationUnitGroups.filter((x) => Number(x.organisationUnits) === 0).map((x) => ({ type: "groupe d'unités d'organisation", id: x.id, name: x.name, msg: 'Groupe vide' })),
    },
    {
      id: 'R15', nom: "Groupe d'indicateurs vide", objet: "groupe d'indicateurs", gravite: 'info',
      description: "Aucun indicateur dans le groupe.",
      run: (c) => c.D.indicatorGroups.filter((x) => Number(x.indicators) === 0).map((x) => ({ type: "groupe d'indicateurs", id: x.id, name: x.name, msg: 'Groupe vide' })),
    },
    {
      id: 'R16', nom: "Catégories aux options identiques", objet: "catégorie", gravite: 'moyenne',
      description: "Deux catégories ou plus portent le même ensemble d'options.",
      run(c) {
        const out = [];
        let n = 0;
        groupBy(c.D.categories.filter((x) => (x.categoryOptions || []).length), (x) => (x.categoryOptions || []).map((o) => o.id).sort().join(',')).forEach((grp) => {
          if (grp.length < 2) return;
          n++;
          grp.forEach((x) => out.push({ type: 'catégorie', id: x.id, name: x.name, grp: 'C' + n, msg: `Mêmes options que : ${names(grp.filter((y) => y !== x), 4)}` }));
        });
        return out;
      },
    },
    {
      id: 'R17', nom: "Préfixe hors liste autorisée", objet: "indicateur", gravite: 'info',
      description: "Évaluée uniquement si une liste de préfixes autorisés est définie.",
      needsSettings: true,
      run(c) {
        const allowed = (c.settings.allowedPrefixes || []).map((s) => s.trim().toLowerCase()).filter(Boolean);
        if (!allowed.length) return [];
        return c.D.indicators
          .filter((i) => !allowed.includes(prefixOf(i.name).toLowerCase()))
          .map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: prefixOf(i.name) ? `Préfixe « ${prefixOf(i.name)} » non autorisé` : 'Pas de préfixe' }));
      },
    },
  ];
  DHA.RULES = RULES;


  /* ------------------------------------------------------------------ */
  /* Voisinage d'un objet (pour le schéma de dépendances)                */
  /* ------------------------------------------------------------------ */

  const DOWN_ORDER = ['visualisation', 'carte', "visualisation d'événements", 'indicateur (formule)', 'règle de validation', 'prédicteur'];

  DHA.neighbors = function (snap, idx, id) {
    const D = snap.data;
    if (!idx.lookup) {
      const m = new Map();
      [['indicators', 'indicateur'], ['dataElements', 'élément de données'], ['dataSets', 'formulaire'], ['constants', 'constante'], ['programs', 'programme'], ['programIndicators', 'indicateur de programme'], ['organisationUnitGroups', "groupe d'unités d'organisation"]].forEach(([k, t]) =>
        (D[k] || []).forEach((x) => m.set(x.id, { t, id: x.id, name: x.name }))
      );
      idx.lookup = m;
    }
    const me = idx.byId.get(id);
    if (!me || (me.type !== 'indicators' && me.type !== 'dataElements')) return null;
    const center = { t: me.type === 'indicators' ? 'indicateur' : 'élément de données', id, name: me.obj.name };
    const up = new Map();
    if (me.type === 'indicators') {
      [me.obj.numerator, me.obj.denominator].forEach((expr) =>
        refs(expr).forEach((r) => {
          let hit = idx.lookup.get(r.parts[0]);
          if (r.k === '#' && r.parts[1] && hit && hit.t === 'programme') hit = idx.lookup.get(r.parts[1]) || hit;
          const node = hit || { t: 'introuvable', id: r.parts[0], name: `${r.k}{${r.parts.join('.')}}`, broken: true };
          if (node.id !== id && !up.has(node.id)) up.set(node.id, node);
        })
      );
    } else {
      (me.obj.dataSetElements || []).forEach((dse) => {
        if (dse.dataSet && !up.has(dse.dataSet.id)) up.set(dse.dataSet.id, idx.lookup.get(dse.dataSet.id) || { t: 'formulaire', id: dse.dataSet.id, name: dse.dataSet.id });
      });
    }
    const down = [];
    const seen = new Set();
    const dash = new Map();
    const links = [];
    (idx.usage.get(id) || [])
      .filter((u) => u.t !== 'formulaire')
      .forEach((u) => {
        const key = u.t + '|' + u.id;
        if (seen.has(key)) return;
        seen.add(key);
        down.push({ t: u.t, id: u.id, name: u.name });
        (idx.dashboardsOf.get(u.id) || []).forEach((n) => {
          dash.set(n, { t: 'tableau de bord', id: 'dash:' + n, name: n });
          links.push([u.t + '|' + u.id, 'dash:' + n]);
        });
      });
    down.sort((a, b) => DOWN_ORDER.indexOf(a.t) - DOWN_ORDER.indexOf(b.t) || String(a.name).localeCompare(String(b.name), 'fr'));
    const groups = (me.type === 'indicators' ? me.obj.indicatorGroups : me.obj.dataElementGroups) || [];
    return { groups: groups.map((g) => g.name).sort((a, b) => String(a).localeCompare(String(b), 'fr')), center, up: [...up.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr')), down, dashboards: [...dash.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')), links };
  };

  /* ---------------- règles personnalisées (déclaratives) ---------------- */

  const CUSTOM_TYPES = {
    indicators: 'indicateur', dataElements: 'élément de données', organisationUnitGroups: "groupe d'unités d'organisation",
    indicatorGroups: "groupe d'indicateurs", visualizations: 'visualisation', maps: 'carte', dashboards: 'tableau de bord', categories: 'catégorie',
  };
  DHA.CUSTOM_TYPES = CUSTOM_TYPES;
  DHA.CUSTOM_OPS = {
    vide: 'est vide', non_vide: "n'est pas vide", contient: 'contient', ne_contient_pas: 'ne contient pas',
    egal: 'est égal à', different: 'est différent de', regex: 'correspond à l\'expression', ne_correspond_pas: "ne correspond pas à l'expression",
  };

  function getPath(o, path) {
    return String(path || '').split('.').reduce((v, k) => (v === null || v === undefined ? v : v[k]), o);
  }
  function testOp(val, op, arg) {
    const s = val === null || val === undefined ? '' : String(val);
    switch (op) {
      case 'vide': return s.trim() === '';
      case 'non_vide': return s.trim() !== '';
      case 'contient': return s.toLowerCase().includes(String(arg || '').toLowerCase());
      case 'ne_contient_pas': return !s.toLowerCase().includes(String(arg || '').toLowerCase());
      case 'egal': return s === String(arg);
      case 'different': return s !== String(arg);
      case 'regex': try { return new RegExp(arg, 'i').test(s); } catch (e) { return false; }
      case 'ne_correspond_pas': try { return !new RegExp(arg, 'i').test(s); } catch (e) { return false; }
      default: return false;
    }
  }
  DHA.testOp = testOp;

  function runCustom(c) {
    const out = [];
    (c.settings.customRules || []).forEach((r, k) => {
      if (r.actif === false) return;
      const items = c.D[r.type] || [];
      items.forEach((o) => {
        if (testOp(getPath(o, r.champ), r.op, r.valeur)) {
          out.push({ rule: r.id || 'P' + (k + 1), ruleName: r.nom || 'Règle personnalisée', sev: r.gravite || 'info', type: CUSTOM_TYPES[r.type] || r.type, id: o.id, name: o.name, msg: r.message || `${r.champ} ${DHA.CUSTOM_OPS[r.op] || r.op} ${r.valeur || ''}`.trim(), custom: true });
        }
      });
    });
    return out;
  }

  /* ---------------- exécution ---------------- */

  const SEV_ORDER = { haute: 0, moyenne: 1, info: 2 };
  DHA.SEV_ORDER = SEV_ORDER;

  DHA.analyze = function (snap, settings) {
    settings = settings || {};
    const D = {};
    Object.keys(DHA.EMPTY_DATA).forEach((k) => (D[k] = ((snap.data && snap.data[k]) || []).filter(Boolean)));
    const idx = DHA.buildIndex({ data: D });
    const ctx = { D, idx, settings };
    const disabled = new Set(settings.disabled || []);
    let findings = [];
    const stats = [];
    RULES.forEach((r) => {
      if (disabled.has(r.id)) return;
      const f = r.run(ctx).map((x) => Object.assign({ rule: r.id, ruleName: r.nom, sev: r.gravite }, x));
      findings = findings.concat(f);
      stats.push({ id: r.id, nom: r.nom, gravite: r.gravite, n: f.length });
    });
    const custom = runCustom(ctx);
    findings = findings.concat(custom);
    const cg = groupBy(custom, (x) => x.rule);
    cg.forEach((arr, id) => stats.push({ id, nom: arr[0].ruleName, gravite: arr[0].sev, n: arr.length, custom: true }));
    const gsize = new Map();
    findings.forEach((f) => { if (f.grp) gsize.set(f.rule + '|' + f.grp, (gsize.get(f.rule + '|' + f.grp) || 0) + 1); });
    const glabel = new Map();
    findings.forEach((f) => {
      if (!f.grp) return;
      const k = f.rule + '|' + f.grp;
      f.grpSize = gsize.get(k);
      if (!glabel.has(k)) glabel.set(k, String(f.name || '').trim().replace(/^[[(]?[A-Za-z0-9_]{1,12}[\])]?\s*[-:_|]\s*/, '').replace(/[\s_-]*\d+$/, '') || f.name);
      f.grpLabel = glabel.get(k);
    });
    findings.forEach((f) => {
      f.used = f.type === 'indicateur' || f.type === 'élément de données' ? idx.usageCountNoForm(f.id) : null;
    });
    findings.sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || a.rule.localeCompare(b.rule) || String(a.grp || '').localeCompare(String(b.grp || ''), 'fr', { numeric: true }) || String(a.name).localeCompare(String(b.name), 'fr'));
    return { findings, stats, idx };
  };

  DHA.EMPTY_DATA = SPECS.reduce((o, s) => ((o[s.key] = []), o), {});

  /* ------------------------------------------------------------------ */
  /* 4. Export CSV et comparaison d'instantanés                          */
  /* ------------------------------------------------------------------ */


  /* ------------------------------------------------------------------ */
  /* 5. Simulation d'un plan de correction (sur une copie, jamais dans DHIS2) */
  /* ------------------------------------------------------------------ */

  const REF_COLLECTIONS = ['indicators', 'dataElements', 'visualizations', 'maps', 'eventVisualizations', 'dashboards', 'validationRules', 'predictors'];
  const COLL_LABEL = { indicators: 'indicateur', dataElements: 'élément de données', visualizations: 'visualisation', maps: 'carte', eventVisualizations: "visualisation d'événements", dashboards: 'tableau de bord', validationRules: 'règle de validation', predictors: 'prédicteur' };
  DHA.COLL_LABEL = COLL_LABEL;

  /*
   * actions : [{ id, type:'fusion', keep, members:[ids] } | { id, type:'suppression', ids:[ids] }]
   * Retourne { snap, results, summary, added }. L'instantané d'origine n'est pas modifié.
   */
  DHA.simulate = function (snap, actions, settings) {
    const before = DHA.analyze(snap, settings);
    const idx0 = before.idx;
    const clone = JSON.parse(JSON.stringify(snap));
    const CD = clone.data;
    const results = actions.map((a) => ({ action: a, status: 'ok', issues: [], touched: [], removed: [] }));
    const redirect = new Map(); // ancien id -> id conservé
    const toDelete = new Set();
    const lookup = (id) => idx0.byId.get(id);
    const addIssue = (r, level, text) => {
      r.issues.push({ level, text });
      if (level === 'bloqué') r.status = 'bloqué';
      else if (r.status === 'ok') r.status = 'attention';
    };

    // 1. validation des fusions
    results.forEach((r) => {
      const a = r.action;
      if (a.type !== 'fusion') return;
      if (a.error) return addIssue(r, 'bloqué', a.error);
      const keep = lookup(a.keep);
      if (keep) r.keepName = keep.obj.name;
      if (!keep) return addIssue(r, 'bloqué', "L'objet à conserver est introuvable dans l'instantané.");
      if (keep.type !== 'indicators' && keep.type !== 'dataElements') return addIssue(r, 'bloqué', 'Type non pris en charge pour la fusion.');
      const rem = a.members.filter((m) => m !== a.keep);
      if (!rem.length) return addIssue(r, 'bloqué', 'Aucun objet à remplacer.');
      const okRem = [];
      rem.forEach((m) => {
        const o = lookup(m);
        if (!o) addIssue(r, 'bloqué', `Objet introuvable : ${m}`);
        else if (o.type !== keep.type) addIssue(r, 'bloqué', `Type différent de l'objet conservé : ${o.obj.name}`);
        else if (toDelete.has(m) || redirect.has(m)) addIssue(r, 'bloqué', `Déjà traité par une autre action : ${o.obj.name}`);
        else okRem.push(m);
      });
      if (r.status === 'bloqué') return;
      if (toDelete.has(a.keep) || redirect.has(a.keep)) return addIssue(r, 'bloqué', "L'objet à conserver est supprimé ou remplacé par une autre action.");
      if (keep.type === 'indicators') {
        const fk = normFormula(keep.obj.numerator) + '||' + normFormula(keep.obj.denominator);
        const diff = okRem.filter((m) => normFormula(lookup(m).obj.numerator) + '||' + normFormula(lookup(m).obj.denominator) !== fk);
        if (diff.length) addIssue(r, 'attention', `Formule différente de l'indicateur conservé (${diff.length} objet(s)) : les résultats des objets qui s'y réfèrent changeront.`);
      }
      okRem.forEach((m) => { redirect.set(m, a.keep); toDelete.add(m); r.removed.push({ id: m, name: lookup(m).obj.name }); });
    });

    // 2. validation des suppressions (contre l'état d'origine, en tenant compte des objets supprimés par le plan)
    const planKillsConsumer = (cid) => toDelete.has(cid);
    results.forEach((r) => {
      const a = r.action;
      if (a.type !== 'suppression') return;
      const okIds = [];
      a.ids.forEach((id) => {
        const o = lookup(id);
        if (!o) return addIssue(r, 'attention', `Objet introuvable, ignoré : ${id}`);
        if (o.type !== 'indicators' && o.type !== 'dataElements') return addIssue(r, 'bloqué', `Type non pris en charge pour la suppression : ${o.obj.name}`);
        if (toDelete.has(id)) return addIssue(r, 'attention', `Déjà supprimé par une autre action : ${o.obj.name}`);
        const users = (idx0.usage.get(id) || []).filter((u) => !planKillsConsumer(u.id));
        const forms = users.filter((u) => u.t === 'formulaire');
        const others = users.filter((u) => u.t !== 'formulaire');
        if (others.length) {
          addIssue(r, 'bloqué', `${o.obj.name} : encore utilisé par ${others.length} objet(s) (${others.slice(0, 3).map((u) => u.name).join(' ; ')}${others.length > 3 ? '…' : ''}). DHIS2 refuserait la suppression.`);
          return;
        }
        if (forms.length) { addIssue(r, 'bloqué', `${o.obj.name} : présent dans ${forms.length} formulaire(s) de saisie.`); return; }
        okIds.push(id);
      });
      okIds.forEach((id) => { toDelete.add(id); r.removed.push({ id, name: lookup(id).obj.name }); });
    });

    // 3. application sur la copie : redirection des références, puis suppression
    const mod = new Map(); // "coll|id" -> {t,id,name, from:Set}
    if (redirect.size) {
      const re = new RegExp('\\b(' + [...redirect.keys()].join('|') + ')\\b', 'g');
      let dedup = 0;
      REF_COLLECTIONS.forEach((k) => {
        (CD[k] || []).forEach((obj) => {
          if (toDelete.has(obj.id)) return;
          const s = JSON.stringify(obj);
          if (!s.match(re)) return;
          const found = new Set();
          const s2 = s.replace(re, (m) => { found.add(m); return redirect.get(m); });
          const o2 = JSON.parse(s2);
          const dedupItems = (arr) => {
            const seen = new Set();
            return arr.filter((x) => { const key = JSON.stringify(x); if (seen.has(key)) { dedup++; return false; } seen.add(key); return true; });
          };
          if (o2.dataDimensionItems) o2.dataDimensionItems = dedupItems(o2.dataDimensionItems);
          if (o2.mapViews) o2.mapViews.forEach((mv) => { if (mv.dataDimensionItems) mv.dataDimensionItems = dedupItems(mv.dataDimensionItems); });
          Object.keys(obj).forEach((f) => delete obj[f]);
          Object.assign(obj, o2);
          mod.set(k + '|' + obj.id, { t: COLL_LABEL[k], id: obj.id, name: obj.name, from: found });
        });
      });
      results.forEach((r) => {
        if (r.action.type !== 'fusion' || r.status === 'bloqué') return;
        const mine = new Set(r.removed.map((x) => x.id));
        mod.forEach((v) => { if ([...v.from].some((f) => mine.has(f))) r.touched.push({ t: v.t, id: v.id, name: v.name }); });
        if (dedup) { /* information globale, voir summary */ }
      });
      mod.dedup = dedup;
    }
    ['indicators', 'dataElements'].forEach((k) => { CD[k] = (CD[k] || []).filter((o) => !toDelete.has(o.id)); });

    // 4. comparaison des constats avant / après
    const after = DHA.analyze(clone, settings);
    const key = (f) => f.rule + '|' + f.id;
    const kb = new Set(before.findings.map(key));
    const ka = new Set(after.findings.map(key));
    const added = after.findings.filter((f) => !kb.has(key(f)));
    const resolved = before.findings.filter((f) => !ka.has(key(f)));
    const modified = [...mod.values()];
    const summary = {
      avant: before.findings.length,
      apres: after.findings.length,
      resolus: resolved.length,
      nouveaux: added.length,
      supprimes: toDelete.size,
      modifies: modified.length,
      modifiesParType: modified.reduce((a, m) => { a[m.t] = (a[m.t] || 0) + 1; return a; }, {}),
      doublonsRetires: mod.dedup || 0,
      ok: results.filter((r) => r.status === 'ok').length,
      attention: results.filter((r) => r.status === 'attention').length,
      bloques: results.filter((r) => r.status === 'bloqué').length,
      nouvellesRefsCassees: added.filter((f) => f.rule === 'R04').length,
    };
    clone.meta = Object.assign({}, snap.meta, { source: 'simulation', takenAt: new Date().toISOString() });
    return { snap: clone, results, summary, added, resolved, modified };
  };

  /* Étapes de mise en œuvre dans DHIS2, à partir d'une simulation */
  DHA.planSteps = function (sim, manual) {
    const rows = [];
    rows.push({ etape: '0. Préparation', action: 'Exporter une sauvegarde des métadonnées DHIS2 (application Importer/Exporter, métadonnées complètes) et conserver le fichier.', objet: '', type: '', id: '', detail: '' });
    sim.results.forEach((r) => {
      if (r.status === 'bloqué' && !r.removed.length) return;
      const a = r.action;
      if (a.type === 'fusion') {
        const keep = a.keep;
        const keepName = r.keepName || keep;
        r.touched.forEach((o) => rows.push({ etape: '1. Redirection', action: `Remplacer ${r.removed.map((x) => x.name).join(' ; ')} par ${keepName}`, objet: o.name, type: o.t, id: o.id, detail: `Action ${a.id}` }));
      }
    });
    (manual || []).forEach((m) => rows.push({ etape: '1. Corrections à la main', action: m.action + (m.note ? ' : ' + m.note : ''), objet: m.name, type: m.type, id: m.id, detail: m.rule }));
    sim.results.forEach((r) => r.removed.forEach((o) => rows.push({ etape: '2. Mise à l\'écart', action: 'Renommer en ajoutant le préfixe « ZZ_A_SUPPRIMER_ » et sortir des groupes ; vérifier les tableaux de bord pendant la période d\'observation (deux semaines suggérées).', objet: o.name, type: r.action.type === 'fusion' ? 'doublon remplacé' : 'non utilisé', id: o.id, detail: `Action ${r.action.id}` })));
    rows.push({ etape: '3. Contrôle', action: "Relancer l'audit sur un nouvel instantané et le comparer à celui d'avant (onglet Comparer).", objet: '', type: '', id: '', detail: '' });
    sim.results.forEach((r) => r.removed.forEach((o) => rows.push({ etape: '4. Suppression', action: 'Supprimer l\'objet après la période d\'observation ; DHIS2 refuse la suppression s\'il reste une référence.', objet: o.name, type: r.action.type === 'fusion' ? 'doublon remplacé' : 'non utilisé', id: o.id, detail: `Action ${r.action.id}` })));
    return rows;
  };


  /* ------------------------------------------------------------------ */
  /* 6. Liste ciblée : lecture d'un fichier d'identifiants et dépendances   */
  /* ------------------------------------------------------------------ */

  DHA.parseCsv = function (text) {
    const s = String(text || '').replace(/^﻿/, '');
    const first = s.split(/\r?\n/, 1)[0] || '';
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : first.includes('\t') && !first.includes(',') ? '\t' : ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((x) => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows;
  };

  const UID = /^[A-Za-z][A-Za-z0-9]{10}$/;
  /* Identifiants d'un fichier (colonne « id » d'un export DHIS2, colonne « ID indicateur » d'un tableau, ou simple liste) */
  DHA.extractIds = function (text) {
    const out = [];
    const add = (v) => { v = String(v || '').trim(); if (UID.test(v) && !out.includes(v)) out.push(v); };
    const rows = DHA.parseCsv(text);
    if (rows.length) {
      const head = rows[0].map((h) => String(h).trim().toLowerCase());
      const col = head.findIndex((h) => ['id', 'uid', 'identifiant', 'id indicateur', 'id de l\'indicateur'].includes(h));
      if (col >= 0) rows.slice(1).forEach((r) => add(r[col]));
      else {
        const tokens = String(text || '').split(/[\s,;]+/).filter(Boolean);
        if (tokens.length && tokens.every((x) => UID.test(x))) tokens.forEach(add);
        else rows.forEach((r) => add(r[0]));
      }
    }
    return out;
  };

  /* Dépendants directs et indirects (à travers les formules d'autres indicateurs) d'une liste d'identifiants */
  DHA.targetDeps = function (idx, ids) {
    const ORDER = ['visualisation', 'carte', "visualisation d'événements", 'indicateur (formule)', 'règle de validation', 'prédicteur'];
    return ids.map((id) => {
      const rec = idx.byId.get(id);
      const row = { id, found: !!rec, name: rec ? rec.obj.name : '', type: rec ? (rec.type === 'indicators' ? 'indicateur' : rec.type === 'dataElements' ? 'élément de données' : rec.type) : '', direct: [], indirect: [], dashboards: [], counts: {}, groups: rec ? ((rec.type === 'indicators' ? rec.obj.indicatorGroups : rec.obj.dataElementGroups) || []).map((g) => g.name).sort((a, b) => String(a).localeCompare(String(b), 'fr')) : [] };
      if (!rec) return row;
      const seen = new Set([id]);
      const dash = new Set();
      const take = (u, via, level) => {
        const key = u.t + '|' + u.id;
        if (seen.has(key) || u.id === id) return false;
        seen.add(key);
        const d = idx.dashboardsOf.get(u.id) || [];
        d.forEach((n) => dash.add(n));
        (level === 1 ? row.direct : row.indirect).push({ t: u.t, id: u.id, name: u.name, via: via || '', dashboards: d.slice() });
        return true;
      };
      let frontier = [];
      (idx.usage.get(id) || []).filter((u) => u.t !== 'formulaire').forEach((u) => { if (take(u, '', 1) && u.t === 'indicateur (formule)') frontier.push(u); });
      for (let depth = 2; depth <= 4 && frontier.length; depth++) {
        const next = [];
        frontier.forEach((via) => (idx.usage.get(via.id) || []).filter((u) => u.t !== 'formulaire').forEach((u) => { if (take(u, via.name, depth) && u.t === 'indicateur (formule)') next.push(u); }));
        frontier = next;
      }
      const sort = (a, b) => ORDER.indexOf(a.t) - ORDER.indexOf(b.t) || String(a.name).localeCompare(String(b.name), 'fr');
      row.direct.sort(sort); row.indirect.sort(sort);
      row.dashboards = [...dash].sort((a, b) => a.localeCompare(b, 'fr'));
      row.direct.forEach((u) => (row.counts[u.t] = (row.counts[u.t] || 0) + 1));
      return row;
    });
  };

  DHA.toCsv = function (rows, cols) {
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [cols.map((c) => esc(c.label)).join(';')].concat(rows.map((r) => cols.map((c) => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(';'))).join('\r\n');
  };

  const DIFF_TYPES = ['indicators', 'dataElements', 'indicatorGroups', 'organisationUnitGroups', 'visualizations', 'maps', 'dashboards', 'validationRules', 'categories'];
  const DIFF_FIELDS = {
    indicators: (o) => ({ nom: o.name, code: o.code, numérateur: o.numerator, dénominateur: o.denominator, type: o.indicatorType && o.indicatorType.id, groupes: (o.indicatorGroups || []).map((x) => x.id).sort().join(',') }),
    dataElements: (o) => ({ nom: o.name, code: o.code, formulaires: (o.dataSetElements || []).map((x) => x.dataSet && x.dataSet.id).sort().join(',') }),
    organisationUnitGroups: (o) => ({ nom: o.name, effectif: o.organisationUnits }),
    indicatorGroups: (o) => ({ nom: o.name, effectif: o.indicators }),
  };
  DHA.diff = function (before, after) {
    const res = {};
    DIFF_TYPES.forEach((k) => {
      const A = new Map(((before.data && before.data[k]) || []).map((o) => [o.id, o]));
      const B = new Map(((after.data && after.data[k]) || []).map((o) => [o.id, o]));
      const added = [];
      const removed = [];
      const changed = [];
      B.forEach((o, id) => {
        if (!A.has(id)) added.push({ id, name: o.name });
      });
      A.forEach((o, id) => {
        if (!B.has(id)) removed.push({ id, name: o.name });
        else {
          const b = B.get(id);
          const fa = (DIFF_FIELDS[k] || ((x) => ({ nom: x.name })))(o);
          const fb = (DIFF_FIELDS[k] || ((x) => ({ nom: x.name })))(b);
          const diffs = Object.keys(fb).filter((f) => String(fa[f] ?? '') !== String(fb[f] ?? ''));
          if (diffs.length) changed.push({ id, name: b.name, avant: o.name, champs: diffs.join(', ') });
        }
      });
      res[k] = { avant: A.size, apres: B.size, added, removed, changed };
    });
    return res;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof window !== 'undefined' ? window : globalThis);
