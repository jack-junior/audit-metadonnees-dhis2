/*
 * Audit des métadonnées DHIS2 - moteur
 * Lecture seule : ce fichier ne contient AUCUNE requête d'écriture (pas de POST, PUT, PATCH, DELETE).
 * Il fonctionne dans le navigateur (extension) et sous Node (tests).
 */
(function (g) {
  'use strict';
  const DHA = (g.DHA = g.DHA || {});
  DHA.VERSION = '0.8.0';

  /* ------------------------------------------------------------------ */
  /* 1. Extraction de l'instantané (GET seulement)                       */
  /* ------------------------------------------------------------------ */

  const VIZ_ITEMS =
    'dataDimensionItems[indicator[id],dataElement[id],dataElementOperand[dataElement[id]],programIndicator[id],reportingRate[dataSet[id]]]';

  const SPECS = [
    { key: 'indicators', fields: 'id,name,shortName,decimals,annualized,code,description,numerator,denominator,indicatorType[id,name,factor],indicatorGroups[id,name],created,lastUpdated,createdBy[name,username],lastUpdatedBy[name,username],user[name,username],publicAccess' },
    { key: 'indicatorGroups', fields: 'id,name,indicators~size' },
    { key: 'indicatorTypes', fields: 'id,name,factor' },
    { key: 'dataElements', fields: 'id,name,shortName,code,description,domainType,valueType,aggregationType,zeroIsSignificant,optionSet[id,name],categoryCombo[id,name],dataSetElements[dataSet[id],categoryCombo[id]],dataElementGroups[id,name],created,lastUpdated,createdBy[name,username],lastUpdatedBy[name,username],user[name,username],publicAccess' },
    { key: 'dataElementGroups', fields: 'id,name,dataElements~size', pageSize: 100 },
    { key: 'dataSets', fields: 'id,name,periodType,dataSetElements~size,organisationUnits~size,categoryCombo[id]', pageSize: 200 },
    { key: 'visualizations', fields: 'id,name,' + VIZ_ITEMS },
    { key: 'maps', fields: 'id,name,mapViews[' + VIZ_ITEMS + ']' },
    { key: 'eventVisualizations', fields: 'id,name,' + VIZ_ITEMS },
    { key: 'dashboards', fields: 'id,name,dashboardItems[id,type,visualization[id],map[id],eventVisualization[id]]', pageSize: 100 },
    { key: 'validationRules', fields: 'id,name,operator,leftSide[expression],rightSide[expression]', pageSize: 100 },
    { key: 'predictors', fields: 'id,name,generator[expression],sampleSkipTest[expression]', pageSize: 100 },
    { key: 'organisationUnitLevels', fields: 'id,name,level', pageSize: 100 },
    { key: 'organisationUnitGroups', fields: 'id,name,code,organisationUnits~size', pageSize: 100 },
    { key: 'categories', fields: 'id,name,categoryOptions[id]', pageSize: 100 },
    { key: 'programs', fields: 'id,name,programType,organisationUnits~size,categoryCombo[id]', pageSize: 200 },
    { key: 'programStages', fields: 'id,name,program[id]', pageSize: 200 },
    { key: 'programIndicators', fields: 'id,name,expression,filter,program[id]', pageSize: 200 },
    { key: 'trackedEntityAttributes', fields: 'id,name,optionSet[id]', pageSize: 200 },
    { key: 'categoryCombos', fields: 'id,name,categories[id],categoryOptionCombos~size', pageSize: 100 },
    { key: 'optionSets', fields: 'id,name', pageSize: 200 },
    { key: 'organisationUnits', fields: 'id,name,level,closedDate,parent[id],organisationUnitGroups[id],dataSets[id]', pageSize: 200 },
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

  /* Périmètre d'un formulaire : le formulaire, ses éléments, les indicateurs, règles de validation et
     prédicteurs dont la formule les cite directement, et les unités d'organisation qui lui sont assignées. */
  const PERIM = new Set(['indicateur (formule)', 'règle de validation', 'prédicteur']);
  const SAISIE_NUM = new Set(['NUMBER', 'INTEGER', 'INTEGER_POSITIVE', 'INTEGER_NEGATIVE', 'INTEGER_ZERO_OR_POSITIVE', 'PERCENTAGE', 'UNIT_INTERVAL']);
  DHA.elementsFormulaire = (snap, dsId) => {
    const tous = ((snap.data && snap.data.dataElements) || []).filter((d) => d && (d.dataSetElements || []).some((x) => x && x.dataSet && x.dataSet.id === dsId));
    const ids = tous.filter((d) => (!d.domainType || d.domainType === 'AGGREGATE') && (!d.valueType || SAISIE_NUM.has(d.valueType))).map((d) => d.id);
    return { tous: tous.map((d) => d.id), numeriques: ids };
  };
  DHA.perimetreFormulaire = (snap, idx, dsId) => {
    const out = new Set([dsId, ...DHA.elementsFormulaire(snap, dsId).tous]);
    [...out].forEach((id) => (idx.usage.get(id) || []).forEach((u) => { if (PERIM.has(u.t)) out.add(u.id); }));
    ((snap.data && snap.data.organisationUnits) || []).forEach((o) => { if (o && (o.dataSets || []).some((d) => d && d.id === dsId)) out.add(o.id); });
    return out;
  };
  // Formulaires triés par nom, avec leur nombre d'éléments.
  DHA.listeFormulaires = (snap) => {
    const n = new Map();
    ((snap.data && snap.data.dataElements) || []).forEach((d) => d && new Set((d.dataSetElements || []).map((x) => x && x.dataSet && x.dataSet.id).filter(Boolean)).forEach((id) => n.set(id, (n.get(id) || 0) + 1)));
    return ((snap.data && snap.data.dataSets) || []).filter(Boolean).map((d) => ({ id: d.id, name: d.name || d.id, n: n.get(d.id) || 0 })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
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


  const NON_NUM = new Set(['TEXT', 'LONG_TEXT', 'LETTER', 'PHONE_NUMBER', 'EMAIL', 'URL', 'DATE', 'DATETIME', 'TIME', 'COORDINATE', 'ORGANISATION_UNIT', 'FILE_RESOURCE', 'IMAGE', 'AGE', 'USERNAME', 'TRACKER_ASSOCIATE', 'REFERENCE', 'MULTI_TEXT', 'GEOJSON']);
  const isClosed = (u) => !!u.closedDate && Date.parse(u.closedDate) <= Date.now();
  function fosaList(c) {
    const us = c.D.organisationUnits;
    if (!us.length) return [];
    const lvl = Number(c.settings.fosaLevel) || Math.max(...us.map((u) => Number(u.level) || 0));
    return us.filter((u) => Number(u.level) === lvl);
  }
  function strictDup(arr, type, tag) {
    const out = [];
    let n = 0;
    groupBy(arr, (x) => String(x.name || '').trim().replace(/\s+/g, ' ').toLowerCase()).forEach((grp) => {
      if (grp.length < 2) return;
      n++;
      grp.forEach((x) => out.push({ type, id: x.id, name: x.name, grp: tag + n, msg: `Même libellé que : ${names(grp.filter((y) => y !== x), 4)}` }));
    });
    return out;
  }
  function refOk(sets, r) {
    const a = r.parts[0];
    switch (r.k) {
      case '#': return sets.dataElements.has(a) || sets.programs.has(a);
      case 'I': case 'N': return sets.indicators.has(a) || sets.programIndicators.has(a);
      case 'D': case 'R': return sets.dataSets.has(a);
      case 'C': return sets.constants.has(a);
      case 'OUG': return sets.organisationUnitGroups.has(a);
      default: return true;
    }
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
    /* ---- Règles ajoutées le 18 déc. 2026 (pyramide, tracker, orphelins, typologie) ---- */
    {
      id: 'R18', nom: "Indicateur de programme : référence à un stage, élément ou attribut introuvable", objet: "indicateur de programme", gravite: 'haute',
      description: "L'expression ou le filtre cite un stage de programme, un élément de données, un attribut, une constante ou un indicateur de programme absent de l'instance (supprimé). Évaluée seulement si les stages et attributs figurent dans l'instantané.",
      run(c) {
        if (!c.D.programStages.length) return [];
        const stages = new Set(c.D.programStages.map((x) => x.id));
        const des = c.idx.sets.dataElements;
        const tea = new Set(c.D.trackedEntityAttributes.map((x) => x.id));
        const pis = c.idx.sets.programIndicators;
        const out = [];
        c.D.programIndicators.forEach((pi) => {
          const bad = [];
          [pi.expression, pi.filter].forEach((e) => {
            const re = /([#ACI])\{([^}]+)\}/g;
            let m;
            while ((m = re.exec(e || ''))) {
              const parts = m[2].split('.');
              let ok = true;
              if (m[1] === '#') ok = stages.has(parts[0]) && (!parts[1] || des.has(parts[1]));
              else if (m[1] === 'A') ok = !tea.size || tea.has(parts[0]);
              else if (m[1] === 'C') ok = c.idx.sets.constants.has(parts[0]);
              else if (m[1] === 'I') ok = pis.has(parts[0]);
              if (!ok) bad.push(`${m[1]}{${m[2]}}`);
            }
          });
          if (bad.length) out.push({ type: 'indicateur de programme', id: pi.id, name: pi.name, msg: `Référence introuvable : ${[...new Set(bad)].slice(0, 4).join(' ')}` });
        });
        return out;
      },
    },
    {
      id: 'R19', nom: "Règle de validation : référence introuvable", objet: "règle de validation", gravite: 'haute',
      description: "L'expression de gauche ou de droite cite un élément de données, un indicateur, un formulaire ou une constante absent de l'instance.",
      run(c) {
        const out = [];
        c.D.validationRules.forEach((v) => {
          const bad = [];
          [v.leftSide && v.leftSide.expression, v.rightSide && v.rightSide.expression].forEach((e) =>
            refs(e).forEach((r) => { if (!refOk(c.idx.sets, r)) bad.push(`${r.k}{${r.parts.join('.')}}`); })
          );
          if (bad.length) out.push({ type: 'règle de validation', id: v.id, name: v.name, msg: `Référence introuvable : ${[...new Set(bad)].slice(0, 4).join(' ')}` });
        });
        return out;
      },
    },
    {
      id: 'R20', nom: "Combinaison de catégories orpheline", objet: "combinaison de catégories", gravite: 'info',
      description: "Aucun élément de données, formulaire (ni élément de formulaire) ni programme n'utilise la combinaison. La combinaison « default » est ignorée.",
      run(c) {
        const used = new Set();
        c.D.dataElements.forEach((d) => {
          if (d.categoryCombo) used.add(d.categoryCombo.id);
          (d.dataSetElements || []).forEach((x) => x && x.categoryCombo && used.add(x.categoryCombo.id));
        });
        [...c.D.dataSets, ...c.D.programs].forEach((x) => x.categoryCombo && used.add(x.categoryCombo.id));
        return c.D.categoryCombos.filter((x) => String(x.name).toLowerCase() !== 'default' && !used.has(x.id)).map((x) => ({ type: 'combinaison de catégories', id: x.id, name: x.name, msg: 'Utilisée nulle part' }));
      },
    },
    {
      id: 'R21', nom: "Catégorie de désagrégation orpheline", objet: "catégorie", gravite: 'info',
      description: "La catégorie ne figure dans aucune combinaison de catégories. La catégorie « default » est ignorée.",
      run(c) {
        if (!c.D.categoryCombos.length) return [];
        const used = new Set();
        c.D.categoryCombos.forEach((cc) => (cc.categories || []).forEach((x) => used.add(x.id)));
        return c.D.categories.filter((x) => String(x.name).toLowerCase() !== 'default' && !used.has(x.id)).map((x) => ({ type: 'catégorie', id: x.id, name: x.name, msg: 'Dans aucune combinaison' }));
      },
    },
    {
      id: 'R22', nom: "Groupe d'éléments de données vide", objet: "groupe d'éléments de données", gravite: 'info',
      description: "Aucun élément de données dans le groupe.",
      run: (c) => c.D.dataElementGroups.filter((x) => Number(x.dataElements) === 0).map((x) => ({ type: "groupe d'éléments de données", id: x.id, name: x.name, msg: 'Groupe vide' })),
    },
    {
      id: 'R23', nom: "Jeu d'options orphelin", objet: "jeu d'options", gravite: 'info',
      description: "Aucun élément de données ni attribut n'utilise le jeu d'options. Les variables de règles de programme ne sont pas lues.",
      run(c) {
        const used = new Set();
        [...c.D.dataElements, ...c.D.trackedEntityAttributes].forEach((x) => x.optionSet && used.add(x.optionSet.id));
        return c.D.optionSets.filter((x) => !used.has(x.id)).map((x) => ({ type: "jeu d'options", id: x.id, name: x.name, msg: 'Utilisé nulle part' }));
      },
    },
    {
      id: 'R24', nom: "Formulaire de collecte sans unité d'organisation", objet: "formulaire", gravite: 'moyenne',
      description: "Aucune unité d'organisation n'est assignée au formulaire : il ne peut être saisi nulle part.",
      run: (c) => c.D.dataSets.filter((x) => x.organisationUnits !== undefined && Number(x.organisationUnits) === 0).map((x) => ({ type: 'formulaire', id: x.id, name: x.name, msg: "Aucune unité d'organisation" })),
    },
    {
      id: 'R25', nom: "Programme assigné à aucune unité d'organisation", objet: "programme", gravite: 'moyenne',
      description: "Programme Tracker ou Événement sans unité d'organisation : il ne peut être utilisé.",
      run: (c) => c.D.programs.filter((x) => x.organisationUnits !== undefined && Number(x.organisationUnits) === 0).map((x) => ({ type: 'programme', id: x.id, name: x.name, msg: "Aucune unité d'organisation" })),
    },
    {
      id: 'R26', nom: "Élément de données en doublon strict de libellé", objet: "élément de données", gravite: 'moyenne',
      description: "Même libellé exact (à la casse et aux espaces près) pour plusieurs éléments de données.",
      run: (c) => strictDup(c.D.dataElements, 'élément de données', 'E'),
    },
    {
      id: 'R27', nom: "Indicateur en doublon strict de libellé", objet: "indicateur", gravite: 'moyenne',
      description: "Même libellé exact (à la casse et aux espaces près) pour plusieurs indicateurs, que les formules soient identiques (voir R01) ou non (voir R02).",
      run: (c) => strictDup(c.D.indicators, 'indicateur', 'L'),
    },
    {
      id: 'R28', nom: "Élément non numérique agrégé en somme ou moyenne", objet: "élément de données", gravite: 'moyenne',
      description: "Élément de type texte, date ou autre type non numérique dont l'agrégation est SUM ou AVERAGE : l'agrégation n'a pas de sens.",
      run: (c) => c.D.dataElements.filter((d) => NON_NUM.has(d.valueType) && /^(SUM|AVERAGE)/.test(d.aggregationType || '')).map((d) => ({ type: 'élément de données', id: d.id, name: d.name, msg: `${d.valueType} agrégé en ${d.aggregationType}` })),
    },
    {
      id: 'R29', nom: "Formule mathématique sur un élément non numérique", objet: "indicateur", gravite: 'haute',
      description: "Le numérateur ou le dénominateur utilise un élément de données de type texte, date ou autre type non numérique.",
      run(c) {
        const bad = new Map(c.D.dataElements.filter((d) => NON_NUM.has(d.valueType)).map((d) => [d.id, d]));
        if (!bad.size) return [];
        const out = [];
        c.D.indicators.forEach((i) => {
          const hit = new Set();
          [i.numerator, i.denominator].forEach((e) => refs(e).forEach((r) => { if (r.k === '#' && bad.has(r.parts[0])) hit.add(bad.get(r.parts[0])); }));
          if (hit.size) out.push({ type: 'indicateur', id: i.id, name: i.name, msg: `Utilise : ${names([...hit], 3)}` });
        });
        return out;
      },
    },
    {
      id: 'R30', nom: "Combinaison de catégories hypertrophiée", objet: "combinaison de catégories", gravite: 'moyenne',
      description: "Plus de 50 combinaisons d'options (COC) : saisie lourde et analyses lentes.",
      run: (c) => c.D.categoryCombos.filter((x) => Number(x.categoryOptionCombos) > 50).map((x) => ({ type: 'combinaison de catégories', id: x.id, name: x.name, msg: `${x.categoryOptionCombos} combinaisons d'options` })),
    },
    {
      id: 'R31', nom: "Double multiplication par 100", objet: "indicateur", gravite: 'haute',
      description: "Le type d'indicateur applique déjà le facteur 100 (pourcentage) et la formule contient aussi « * 100 ».",
      run: (c) =>
        c.D.indicators
          .filter((i) => i.indicatorType && Number(i.indicatorType.factor) === 100 && [i.numerator, i.denominator].some((e) => /\*\s*100(?![\d.])|(?<![\d.])100\s*\*/.test(String(e || ''))))
          .map((i) => ({ type: 'indicateur', id: i.id, name: i.name, msg: `Type « ${i.indicatorType.name} » (facteur 100) et « * 100 » dans la formule` })),
    },
    {
      id: 'R32', nom: "Élément collecté dans des formulaires de périodicités contradictoires", objet: "élément de données", gravite: 'moyenne',
      description: "L'élément appartient à des formulaires de périodicités différentes (par exemple mensuel et trimestriel).",
      run(c) {
        const pt = new Map(c.D.dataSets.map((d) => [d.id, d.periodType]));
        const out = [];
        c.D.dataElements.forEach((d) => {
          const per = [...new Set((d.dataSetElements || []).map((x) => x && x.dataSet && pt.get(x.dataSet.id)).filter(Boolean))];
          if (per.length > 1) out.push({ type: 'élément de données', id: d.id, name: d.name, msg: `Périodicités : ${per.join(', ')}` });
        });
        return out;
      },
    },
    {
      id: 'R33', nom: "Formation sanitaire absente de tout groupe d'unités", objet: "unité d'organisation", gravite: 'moyenne',
      description: "Unité du niveau des formations sanitaires (dernier niveau de la pyramide, ou réglage fosaLevel) qui n'appartient à aucun groupe d'unités.",
      run: (c) => fosaList(c).filter((u) => !(u.organisationUnitGroups || []).length).map((u) => ({ type: "unité d'organisation", id: u.id, name: u.name, msg: 'Aucun groupe' })),
    },
    {
      id: 'R34', nom: "Formation sanitaire active sans formulaire assigné", objet: "unité d'organisation", gravite: 'moyenne',
      description: "Formation sanitaire non fermée sans aucun formulaire de collecte assigné.",
      run: (c) => fosaList(c).filter((u) => !isClosed(u) && !(u.dataSets || []).length).map((u) => ({ type: "unité d'organisation", id: u.id, name: u.name, msg: 'Aucun formulaire assigné' })),
    },
    {
      id: 'R35', nom: "Doublon de formation sanitaire (même nom, même parent)", objet: "unité d'organisation", gravite: 'haute',
      description: "Plusieurs formations sanitaires de même nom (à la casse, aux accents et aux espaces près) sous le même parent.",
      run(c) {
        const out = [];
        let n = 0;
        groupBy(fosaList(c).filter((u) => u.parent), (u) => u.parent.id + '|' + stripAcc(String(u.name || '').toLowerCase()).replace(/\s+/g, ' ').trim()).forEach((grp) => {
          if (grp.length < 2) return;
          n++;
          grp.forEach((u) => out.push({ type: "unité d'organisation", id: u.id, name: u.name, grp: 'F' + n, msg: `Même nom et même parent que ${grp.length - 1} autre(s) unité(s)` }));
        });
        return out;
      },
    },
    {
      id: 'R36', nom: "Formation sanitaire fermée toujours assignée à un formulaire", objet: "unité d'organisation", gravite: 'moyenne',
      description: "Unité dont la date de fermeture est passée mais qui reste assignée à un ou plusieurs formulaires : elle continue d'être attendue dans la complétude. L'état « actif » du formulaire n'est pas lu.",
      run: (c) => fosaList(c).filter((u) => isClosed(u) && (u.dataSets || []).length).map((u) => ({ type: "unité d'organisation", id: u.id, name: u.name, msg: `Fermée le ${String(u.closedDate).slice(0, 10)}, ${u.dataSets.length} formulaire(s)` })),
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
    dataElementGroups: "groupe d'éléments de données", dataSets: 'formulaire', validationRules: 'règle de validation', predictors: 'prédicteur',
  };
  DHA.CUSTOM_TYPES = CUSTOM_TYPES;
  DHA.CUSTOM_OPS = {
    vide: 'est vide', non_vide: "n'est pas vide", contient: 'contient', ne_contient_pas: 'ne contient pas',
    egal: 'est égal à', different: 'est différent de', regex: 'correspond à l\'expression', ne_correspond_pas: "ne correspond pas à l'expression",
    dans_liste: 'est dans la liste', pas_dans_liste: "n'est pas dans la liste",
    sup: 'est supérieur à', sup_egal: 'est supérieur ou égal à', inf: 'est inférieur à', inf_egal: 'est inférieur ou égal à',
  };
  /* champs calculés par l'outil, utilisables comme champ « calc.… » */
  DHA.CALC_FIELDS = {
    'calc.usages': "Nombre d'objets qui l'utilisent (hors formulaires)",
    'calc.usages_total': "Nombre d'usages, formulaires compris",
    'calc.formulaires': 'Nombre de formulaires qui le contiennent',
    'calc.tableaux_de_bord': 'Nombre de tableaux de bord concernés',
    'calc.nb_groupes': 'Nombre de groupes auxquels il appartient',
    'calc.groupes': 'Noms des groupes (séparés par « ; »)',
    'calc.prefixe': 'Préfixe du nom (avant le premier « _ »)',
    'calc.longueur_nom': 'Longueur du nom',
    'calc.age_jours': 'Âge en jours (depuis la création)',
    'calc.inactif_jours': 'Jours depuis la dernière modification',
  };

  function getPath(o, path) {
    const walk = (v, keys) => {
      if (v === null || v === undefined) return v;
      if (!keys.length) return v;
      if (Array.isArray(v)) return v.map((x) => walk(x, keys)).filter((x) => x !== undefined && x !== null && x !== '').join('; ');
      return walk(v[keys[0]], keys.slice(1));
    };
    return walk(o, String(path || '').split('.').filter(Boolean));
  }
  const DAY = 86400000;
  const daysSince = (iso) => { const t = Date.parse(iso || ''); return Number.isNaN(t) ? '' : Math.max(0, Math.floor((Date.now() - t) / DAY)); };
  const who = (u) => (u && (u.name || u.username)) ? (u.name || '') + (u.username && u.name ? ' (' + u.username + ')' : (u.username || '')) : '';
  // Dates et auteurs d'un objet, tels que lus dans DHIS2 (vide si absents)
  DHA.metaOf = (o) => ({
    created: (o && o.created) || '', lastUpdated: (o && o.lastUpdated) || '',
    createdBy: who(o && o.createdBy), lastUpdatedBy: who(o && o.lastUpdatedBy),
    owner: who(o && o.user), publicAccess: (o && o.publicAccess) || '',
    ageDays: daysSince(o && o.created), idleDays: daysSince(o && o.lastUpdated),
  });
  function calcOf(c, type, o) {
    const idx = c.idx;
    const groups = (type === 'indicators' ? o.indicatorGroups : type === 'dataElements' ? o.dataElementGroups : null) || [];
    const name = String(o.name || '');
    return {
      usages: idx.usageCountNoForm(o.id),
      usages_total: idx.usageCount(o.id),
      formulaires: (idx.usage.get(o.id) || []).filter((u) => u.t === 'formulaire').length,
      tableaux_de_bord: (idx.dashboardsOf.get(o.id) || []).length,
      nb_groupes: groups.length,
      groupes: groups.map((g) => g.name).join('; '),
      prefixe: name.indexOf('_') > 0 ? name.slice(0, name.indexOf('_')) : '',
      longueur_nom: name.length,
      age_jours: daysSince(o.created),
      inactif_jours: daysSince(o.lastUpdated),
    };
  }
  const listOf = (arg) => String(arg || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const num = (s) => { const n = Number(String(s).replace(',', '.')); return s === '' || Number.isNaN(n) ? null : n; };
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
      case 'dans_liste': return listOf(arg).includes(s.trim());
      case 'pas_dans_liste': return !listOf(arg).includes(s.trim());
      case 'sup': { const a = num(s), b = num(arg); return a !== null && b !== null && a > b; }
      case 'sup_egal': { const a = num(s), b = num(arg); return a !== null && b !== null && a >= b; }
      case 'inf': { const a = num(s), b = num(arg); return a !== null && b !== null && a < b; }
      case 'inf_egal': { const a = num(s), b = num(arg); return a !== null && b !== null && a <= b; }
      default: return false;
    }
  }
  DHA.testOp = testOp;

  /* Une règle personnalisée : une ou plusieurs conditions reliées par ET / OU, éventuellement limitée à une liste d'identifiants.
     Ancien format (champ, op, valeur) toujours accepté. */
  const ruleConds = (r) => (Array.isArray(r.conditions) && r.conditions.length ? r.conditions : [{ champ: r.champ, op: r.op, valeur: r.valeur }]);
  const condText = (cd) => `${cd.champ} ${DHA.CUSTOM_OPS[cd.op] || cd.op} ${cd.valeur || ''}`.trim();
  DHA.ruleText = (r) => r.type === 'valeurs' ? r.gauche + ' ' + r.op + ' ' + r.droite + ' (' + (r.periodes || '') + ', ' + (r.ou || '') + ')' : ruleConds(r).map(condText).join(r.combine === 'ou' ? ' OU ' : ' ET ');
  function customMatch(c, r, type, o, calc) {
    const get = (champ) => (String(champ).indexOf('calc.') === 0 ? (calc || (calc = calcOf(c, type, o)))[String(champ).slice(5)] : getPath(o, champ));
    const conds = ruleConds(r);
    return r.combine === 'ou' ? conds.some((cd) => testOp(get(cd.champ), cd.op, cd.valeur)) : conds.every((cd) => testOp(get(cd.champ), cd.op, cd.valeur));
  }
  DHA.customMatch = (c, r, type, o) => customMatch(c, r, type, o);
  function runCustom(c) {
    const out = [];
    (c.settings.customRules || []).forEach((r, k) => {
      if (r.actif === false) return;
      const only = r.cibles ? new Set(listOf(r.cibles)) : null;
      (c.D[r.type] || []).forEach((o) => {
        if (only && !only.has(o.id)) return;
        if (customMatch(c, r, r.type, o)) {
          out.push({ rule: r.id || 'P' + (k + 1), ruleName: r.nom || 'Règle personnalisée', sev: r.gravite || 'info', type: CUSTOM_TYPES[r.type] || r.type, id: o.id, name: o.name, msg: r.message || DHA.ruleText(r), custom: true });
        }
      });
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Règles de valeurs (comparaison de données agrégées, comme les règles */
  /* de validation de DHIS2). Lecture seule : un GET analytics.          */
  /* ------------------------------------------------------------------ */

  const VAL_OPS = { '<=': 'inférieur ou égal à', '>=': 'supérieur ou égal à', '<': 'inférieur à', '>': 'supérieur à', '==': 'égal à', '!=': 'différent de' };
  DHA.VAL_OPS = VAL_OPS;
  const DHIS_OPS = { equal_to: '==', not_equal_to: '!=', greater_than: '>', greater_than_or_equal_to: '>=', less_than: '<', less_than_or_equal_to: '<=', exclusive_pair: '!=', compulsory_pair: '==' };
  DHA.dhisOp = (o) => DHIS_OPS[o] || '==';

  function tokenizeExpr(s) {
    const re = /\s*(?:(#\{([A-Za-z0-9]+)(?:\.([A-Za-z0-9]+))?(?:\.[A-Za-z0-9]+)?\})|(I\{([A-Za-z0-9]+)\})|(\d+(?:\.\d+)?)|([-+*/()]))/y;
    const out = [];
    let pos = 0;
    s = String(s || '');
    while (pos < s.length) {
      re.lastIndex = pos;
      const m = re.exec(s);
      if (!m) { if (/^\s*$/.test(s.slice(pos))) break; throw new Error('Expression non comprise près de « ' + s.slice(pos, pos + 12).trim() + ' »'); }
      pos = re.lastIndex;
      if (m[1]) out.push({ t: 'ref', key: m[3] ? m[2] + '.' + m[3] : m[2] });
      else if (m[4]) out.push({ t: 'ref', key: m[5] });
      else if (m[6] !== undefined) out.push({ t: 'num', v: Number(m[6]) });
      else out.push({ t: 'op', v: m[7] });
    }
    return out;
  }

  // Compile « #{A} + #{B} * 2 » en { refs, fn(valeurs) }. Pas d'eval.
  DHA.compileValueExpr = (str) => {
    const toks = tokenizeExpr(str);
    if (!toks.length) throw new Error('Expression vide');
    let p = 0;
    const refs = [];
    const peek = () => toks[p];
    function prim() {
      const t = toks[p++];
      if (!t) throw new Error('Expression incomplète');
      if (t.t === 'num') return () => t.v;
      if (t.t === 'ref') { if (refs.indexOf(t.key) < 0) refs.push(t.key); return (v) => { const x = v[t.key]; return x === undefined ? 0 : x; }; }
      if (t.v === '(') { const e = add(); const c = toks[p++]; if (!c || c.v !== ')') throw new Error('Parenthèse non fermée'); return e; }
      if (t.v === '-') { const e = prim(); return (v) => -e(v); }
      if (t.v === '+') return prim();
      throw new Error('Symbole inattendu « ' + t.v + ' »');
    }
    function mul() {
      let l = prim();
      while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
        const o = toks[p++].v; const r = prim(); const a = l;
        l = o === '*' ? (v) => a(v) * r(v) : (v) => { const d = r(v); return d === 0 ? NaN : a(v) / d; };
      }
      return l;
    }
    function add() {
      let l = mul();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
        const o = toks[p++].v; const r = mul(); const a = l;
        l = o === '+' ? (v) => a(v) + r(v) : (v) => a(v) - r(v);
      }
      return l;
    }
    const fn = add();
    if (p < toks.length) throw new Error('Expression non comprise près de « ' + (toks[p].v !== undefined ? toks[p].v : '…') + ' »');
    if (!refs.length) throw new Error('Aucune donnée référencée (utilisez #{identifiant} ou I{identifiant})');
    return { refs, fn };
  };

  DHA.valueCompare = (l, op, r) => {
    if (!isFinite(l) || !isFinite(r)) return null;
    const eps = 1e-9 * Math.max(1, Math.abs(l), Math.abs(r));
    switch (op) {
      case '<=': return l <= r + eps;
      case '>=': return l >= r - eps;
      case '<': return l < r;
      case '>': return l > r;
      case '==': return Math.abs(l - r) <= eps;
      case '!=': return Math.abs(l - r) > eps;
      default: throw new Error('Opérateur inconnu');
    }
  };

  const splitList = (s) => String(s || '').split(/[\s,;]+/).filter(Boolean);
  // Étend les plages « 202301:202412 » (mois) ou « 2021:2025 » (années) en listes de périodes.
  const expandPeriods = (list) => {
    const out = [];
    list.forEach((t) => {
      let m = /^(\d{4})(0[1-9]|1[0-2]):(\d{4})(0[1-9]|1[0-2])$/.exec(t);
      if (m) {
        let y = +m[1], mo = +m[2];
        const ey = +m[3], em = +m[4];
        if (y * 12 + mo > ey * 12 + em) throw new Error('Plage de périodes inversée : ' + t);
        if ((ey * 12 + em) - (y * 12 + mo) > 119) throw new Error('Plage trop longue (120 mois au plus) : ' + t);
        while (y < ey || (y === ey && mo <= em)) { out.push(y + String(mo).padStart(2, '0')); if (++mo > 12) { mo = 1; y++; } }
        return;
      }
      m = /^(\d{4}):(\d{4})$/.exec(t);
      if (m) {
        if (+m[1] > +m[2] || +m[2] - +m[1] > 30) throw new Error('Plage d’années invalide : ' + t);
        for (let y = +m[1]; y <= +m[2]; y++) out.push(String(y));
        return;
      }
      out.push(t);
    });
    return out;
  };
  DHA.expandPeriods = expandPeriods;

  // Évalue une règle de valeurs. api(path) renvoie le JSON (GET uniquement).
  DHA.evalValueRule = async (api, rule, opts) => {
    opts = opts || {};
    const L = DHA.compileValueExpr(rule.gauche), R = DHA.compileValueExpr(rule.droite);
    const op = rule.op || '<=';
    if (!VAL_OPS[op]) throw new Error('Opérateur inconnu');
    const refs = Array.from(new Set(L.refs.concat(R.refs)));
    const pe = expandPeriods(splitList(rule.periodes || 'LAST_12_MONTHS')), ou = splitList(rule.ou || 'USER_ORGUNIT_CHILDREN');
    if (!pe.length || !ou.length) throw new Error('Période et unités d’organisation requises');
    const q = 'analytics.json?dimension=dx:' + refs.join(';') + '&dimension=pe:' + pe.join(';') + '&dimension=ou:' + ou.join(';') + '&skipMeta=false&displayProperty=NAME&skipRounding=true';
    const res = await api(q);
    const H = (res.headers || []).map((h) => h.name);
    const ix = { dx: H.indexOf('dx'), pe: H.indexOf('pe'), ou: H.indexOf('ou'), v: H.indexOf('value') };
    if (ix.dx < 0 || ix.pe < 0 || ix.ou < 0 || ix.v < 0) throw new Error('Réponse analytics inattendue');
    const items = (res.metaData && res.metaData.items) || {};
    const nm = (id) => (items[id] && items[id].name) || id;
    const cells = new Map();
    (res.rows || []).forEach((r) => {
      const k = r[ix.ou] + '|' + r[ix.pe];
      let o = cells.get(k);
      if (!o) cells.set(k, (o = { ou: r[ix.ou], pe: r[ix.pe], v: {} }));
      o.v[r[ix.dx]] = Number(r[ix.v]);
    });
    const viol = [];
    const byPe = {};
    let compared = 0, skipped = 0;
    cells.forEach((c) => {
      const l = L.fn(c.v), r = R.fn(c.v);
      const ok = DHA.valueCompare(l, op, r);
      if (ok === null) { skipped++; return; }
      compared++;
      byPe[c.pe] = (byPe[c.pe] || 0) + 1;
      if (!ok) viol.push({ ou: c.ou, ouName: nm(c.ou), pe: c.pe, peName: nm(c.pe), l, r });
    });
    viol.sort((a, b) => a.ouName.localeCompare(b.ouName, 'fr') || a.pe.localeCompare(b.pe));
    const cap = opts.cap || 2000;
    return { n: viol.length, compared, skipped, byPe, capped: viol.length > cap, rows: viol.slice(0, cap), at: new Date().toISOString() };
  };

  DHA.fmtNum = (v) => (Math.round(v * 100) / 100).toLocaleString('fr-FR');
  // Constats d'une règle de valeurs déjà évaluée.
  DHA.valueFindings = (rule, res) => res.rows.map((x) => ({
    rule: rule.id, ruleName: rule.nom || 'Règle de valeurs', sev: rule.gravite || 'info', type: 'valeur', id: x.ou + '|' + x.pe,
    name: x.ouName + ' · ' + x.peName, msg: (rule.message ? rule.message + ' : ' : '') + DHA.fmtNum(x.l) + ' ' + rule.op + ' ' + DHA.fmtNum(x.r) + ' est faux', custom: true, valeurs: true,
  }));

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

  /* ------------------------------------------------------------------ */
  /* Comparaison de deux objets d'un même instantané                    */
  /* ------------------------------------------------------------------ */

  // Clé d'une formule : espaces retirés et termes additifs de premier niveau triés (l'ordre des termes est ignoré).
  function formulaKey(expr) {
    const s = normFormula(expr);
    const terms = [];
    let depth = 0, cur = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (depth === 0 && (ch === '+' || ch === '-') && cur) { terms.push(cur); cur = ch === '-' ? '-' : ''; continue; }
      cur += ch;
    }
    if (cur) terms.push(cur);
    return terms.sort().join('|');
  }
  DHA.formulaKey = formulaKey;

  const CMP_FIELDS = {
    indicators: [['name', 'Nom'], ['shortName', 'Nom court'], ['code', 'Code'], ['description', 'Description'], ['indicatorType.name', "Type d'indicateur"], ['decimals', 'Décimales'], ['annualized', 'Annualisé'], ['numerator', 'Numérateur'], ['denominator', 'Dénominateur'], ['indicatorGroups.name', "Groupes d'indicateurs"]],
    dataElements: [['name', 'Nom'], ['shortName', 'Nom court'], ['code', 'Code'], ['description', 'Description'], ['domainType', 'Domaine'], ['valueType', 'Type de valeur'], ['aggregationType', "Type d'agrégation"], ['categoryCombo.name', 'Ventilation (catégories)'], ['zeroIsSignificant', 'Zéro significatif'], ['optionSet.name', "Jeu d'options"], ['dataElementGroups.name', "Groupes d'éléments"]],
  };
  const SOFT = new Set(['created', 'lastUpdated']);

  DHA.compareObjects = function (snap, idx, idA, idB) {
    const ra = idx.byId.get(idA), rb = idx.byId.get(idB);
    if (!ra || !rb) return { error: !ra && !rb ? 'Aucun des deux identifiants ne figure dans l\'instantané.' : `L'identifiant ${!ra ? idA : idB} ne figure pas dans l'instantané.` };
    if (ra.type !== rb.type) return { error: 'Les deux objets ne sont pas du même type : une comparaison champ par champ ne serait pas pertinente.' };
    const defs = CMP_FIELDS[ra.type];
    if (!defs) return { error: 'Seuls les indicateurs et les éléments de données peuvent être comparés pour le moment.' };
    const dsName = new Map((snap.data.dataSets || []).map((d) => [d.id, d.name]));
    const forms = (o) => (o.dataSetElements || []).map((x) => dsName.get(x.dataSet && x.dataSet.id) || (x.dataSet && x.dataSet.id)).filter(Boolean).sort().join('; ');
    const val = (o, k) => { const v = getPath(o, k); return v === undefined || v === null ? '' : String(v); };
    const fields = defs.map(([k, label]) => {
      const a = val(ra.obj, k), b = val(rb.obj, k);
      const unread = ra.obj[k.split('.')[0]] === undefined && rb.obj[k.split('.')[0]] === undefined;
      return { key: k, label, a, b, same: a === b, unread };
    });
    if (ra.type === 'dataElements') {
      const a = forms(ra.obj), b = forms(rb.obj);
      fields.push({ key: 'forms', label: 'Formulaires', a, b, same: a === b, unread: false });
    }
    let formula = null;
    if (ra.type === 'indicators') {
      const na = ra.obj.numerator, nb = rb.obj.numerator, da = ra.obj.denominator, db = rb.obj.denominator;
      const exact = normFormula(na) === normFormula(nb) && normFormula(da) === normFormula(db);
      const equiv = formulaKey(na) === formulaKey(nb) && formulaKey(da) === formulaKey(db);
      const sameType = val(ra.obj, 'indicatorType.id') === val(rb.obj, 'indicatorType.id') && val(ra.obj, 'indicatorType.name') === val(rb.obj, 'indicatorType.name');
      formula = { exact, equiv, sameType };
    }
    const dA = DHA.targetDeps(idx, [idA])[0], dB = DHA.targetDeps(idx, [idB])[0];
    const key = (u) => u.t + '|' + u.id;
    const mapB = new Map(dB.direct.map((u) => [key(u), u]));
    const mapA = new Map(dA.direct.map((u) => [key(u), u]));
    const deps = {
      onlyA: dA.direct.filter((u) => !mapB.has(key(u))),
      onlyB: dB.direct.filter((u) => !mapA.has(key(u))),
      common: dA.direct.filter((u) => mapB.has(key(u))),
      dashA: dA.dashboards, dashB: dB.dashboards,
    };
    const hard = fields.filter((f) => !f.unread);
    const nSame = hard.filter((f) => f.same).length, nDiff = hard.length - nSame;
    let verdict;
    if (ra.type === 'indicators') {
      if (formula.exact && formula.sameType) verdict = nDiff === 0 ? 'identiques sur tous les champs lus' : 'même formule et même type, mais ' + nDiff + ' champ(s) différent(s) (nom, groupes, etc.)';
      else if (formula.equiv && formula.sameType) verdict = "formules équivalentes (l'ordre des termes est ignoré), mais écrites différemment";
      else verdict = 'formules différentes : ce ne sont pas des doublons';
    } else {
      const core = ['domainType', 'valueType', 'aggregationType', 'categoryCombo.name'].every((k) => (fields.find((f) => f.key === k) || { same: true }).same);
      const nameSame = (fields.find((f) => f.key === 'name') || {}).same;
      verdict = nDiff === 0 ? 'identiques sur tous les champs lus' : nameSame ? 'même nom, autres champs différents' : core ? 'même configuration technique, mais noms différents : ce sont deux éléments distincts' : 'éléments différents (nom et configuration)';
    }
    return {
      type: ra.type, a: { id: idA, name: ra.obj.name }, b: { id: idB, name: rb.obj.name },
      fields, formula, deps, nSame, nDiff, verdict,
      info: { aCreated: ra.obj.created || '', bCreated: rb.obj.created || '', aUpdated: ra.obj.lastUpdated || '', bUpdated: rb.obj.lastUpdated || '' },
      usesA: dA.direct.length, usesB: dB.direct.length,
    };
  };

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
