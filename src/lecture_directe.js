/*
 * Audit des métadonnées DHIS2 - lecture directe des valeurs saisies.
 * Quand les tables analytiques de DHIS2 sont vides ou en échec, cette couche répond aux mêmes
 * requêtes « analytics.json » à partir des valeurs saisies (dataValueSets) et des rapports reçus
 * (completeDataSetRegistrations). Lecture seule : uniquement des requêtes GET.
 * Choix de calcul : somme des valeurs de toutes les combinaisons ; « COUNT » = nombre d'unités
 * d'organisation qui ont une valeur.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA || (g.DHA = {});

  const LOT = 40;   // éléments par requête

  DHA.direct = {};

  // Découpe un CSV (guillemets, virgules et retours à la ligne dans les commentaires compris).
  DHA.direct.csv = (t) => {
    t = t.replace(/^\ufeff/, '');
    if (!t.includes('"')) return t.split(/\r?\n/).filter(Boolean).map((l) => l.split(','));
    const out = []; let row = [], c = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const x = t[i];
      if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"') q = true;
      else if (x === ',') { row.push(c); c = ''; }
      else if (x === '\n') { row.push(c.replace(/\r$/, '')); out.push(row); row = []; c = ''; }
      else c += x;
    }
    if (c || row.length) { row.push(c); out.push(row); }
    return out;
  };
  const DELAIS = [8000, 20000, 45000, 90000];
  // Valeurs saisies d'un lot d'éléments pour une période. CSV si possible (réponses environ 3 fois plus légères que le JSON), avec reprises.
  DHA.direct.lireLot = async (api, ids, pe, racine) => {
    const qs = '?' + ids.map((x) => 'dataElement=' + x).join('&') + '&orgUnit=' + racine + '&children=true&period=' + pe;
    if (!api.texte) return (await api('dataValueSets.json' + qs)).dataValues || [];
    for (let k = 0; ; k++) {
      try {
        const l = DHA.direct.csv(await api.texte('dataValueSets.csv' + qs, DELAIS[k])), H = (l.shift() || []).map((x) => x.toLowerCase());
        const ix = ['dataelement', 'period', 'orgunit', 'categoryoptioncombo', 'value', 'deleted'].map((x) => H.indexOf(x));
        if (ix.slice(0, 5).some((i) => i < 0)) throw new Error('réponse inattendue de DHIS2 (session expirée ?)');
        return l.filter((v) => v[ix[5]] !== 'true').map((v) => ({ dataElement: v[ix[0]], period: v[ix[1]], orgUnit: v[ix[2]], categoryOptionCombo: v[ix[3]], value: v[ix[4]] }));
      } catch (e) { if (k >= DELAIS.length - 1 || /inattendue|HTTP 4/.test(e.message)) throw e; }
    }
  };

  // snap : instantané ; opts : { tous: identifiants à lire en priorité, onProgress(texte) }
  DHA.direct.creer = (api, snap, opts) => {
    opts = opts || {};
    const prog = opts.onProgress || (() => {});
    const ous = (snap.data && snap.data.organisationUnits) || [];
    const ou = new Map(ous.map((o) => [o.id, { id: o.id, name: o.name || o.id, level: o.level, parent: o.parent && o.parent.id }]));
    const racine = ous.filter((o) => o.level === 1)[0] || ous[0];
    if (!racine) throw new Error('Aucune unité d’organisation dans l’instantané');
    const tous = (opts.tous || []).slice();
    const valeurs = new Map();      // "élément|période" -> Map(unité -> somme)
    const rapports = new Map();     // "formulaire|période" -> Set(unités)
    const ancetre = new Map();
    const auNiveau = (id, n) => {
      const k = id + '|' + n;
      if (ancetre.has(k)) return ancetre.get(k);
      let o = ou.get(id), r = null;
      for (let i = 0; o && i < 20; i++) { if (o.level === n) { r = o.id; break; } if (o.level < n) break; o = ou.get(o.parent); }
      ancetre.set(k, r);
      return r;
    };
    let nLus = 0;
    let prechargee = false;

    const charge = async (id, pe) => {
      if (valeurs.has(id + '|' + pe)) return;
      const lot = [id];
      tous.forEach((x) => { if (lot.length < LOT && x !== id && !valeurs.has(x + '|' + pe)) lot.push(x); });
      if (!prechargee) prog('Lecture directe des valeurs saisies : ' + pe + ' (' + nLus + ' valeurs lues)');
      range(lot, pe, await DHA.direct.lireLot(api, lot, pe, racine.id));
    };
    const range = (lot, pe, lues) => {
      const par = new Map(lot.map((x) => [x, new Map()]));
      lues.forEach((v) => {
        const m = par.get(v.dataElement); if (!m) return;
        const n = Number(v.value);
        m.set(v.orgUnit, (m.get(v.orgUnit) || 0) + (Number.isFinite(n) ? n : 0));
        nLus++;
      });
      par.forEach((m, x) => valeurs.set(x + '|' + pe, m));
    };
    const chargeRapports = async (ds, pe) => {
      const k = ds + '|' + pe;
      if (rapports.has(k)) return;
      let r;
      for (let e = 0; ; e++) {
        try { r = await api('completeDataSetRegistrations.json?dataSet=' + ds + '&period=' + pe + '&orgUnit=' + racine.id + '&children=true'); break; }
        catch (x) { if (e >= 2 || /HTTP 4/.test(x.message)) throw x; }
      }
      rapports.set(k, new Set((r.completeDataSetRegistrations || []).map((x) => x.organisationUnit)));
    };

    // regroupe des valeurs d'unités vers les cibles demandées
    const cibles = (m, ouSpec, compte) => {
      const out = new Map();
      const ajoute = (cle, v) => { const o = out.get(cle) || { n: 0, s: 0 }; o.n++; o.s += v; out.set(cle, o); };
      // présence (valeurs renseignées, rapports) : une formation compte une fois, même si plusieurs de ses services saisissent
      if (compte && opts.formation) { const f = new Map(); m.forEach((v, id) => f.set(auNiveau(id, opts.formation) || id, 1)); m = f; }
      const niv = /^LEVEL-(\d+)$/.exec(ouSpec);
      m.forEach((v, id) => {
        if (niv) { const a = auNiveau(id, +niv[1]); if (a) ajoute(a, v); }
        else {
          // un identifiant d'unité : somme de ses descendants (ou de lui-même)
          const t = ouSpec === 'USER_ORGUNIT' || ouSpec === 'USER_ORGUNIT_CHILDREN' ? racine.id : ouSpec;
          const lv = (ou.get(t) || {}).level;
          if (lv && auNiveau(id, lv) === t) ajoute(t, v);
        }
      });
      return out;
    };

    const fn = async (path) => {
      const [chemin, qs] = path.split('?');
      if (!/^analytics\.json$/.test(chemin)) return api(path);
      const q = new URLSearchParams(qs || '');
      const dim = {};
      q.getAll('dimension').forEach((d) => { const i = d.indexOf(':'); dim[d.slice(0, i)] = d.slice(i + 1).split(';'); });
      const compte = q.get('aggregationType') === 'COUNT';
      const rows = [];
      const items = {};
      const specs = dim.ou || ['LEVEL-1'];
      const pes = (dim.pe || []).filter((p) => /^\d{6}$/.test(p));
      if (!pes.length) throw new Error('Période non prise en charge en lecture directe');
      for (const dx of dim.dx || []) {
        const rap = /^(.+)\.ACTUAL_REPORTS$/.exec(dx);
        if (!rap && dx.includes('.')) throw new Error('Combinaison de catégories non prise en charge en lecture directe : ' + dx);
        for (const pe of pes) {
          let m;
          if (rap) { await chargeRapports(rap[1], pe); m = new Map([...rapports.get(rap[1] + '|' + pe)].map((u) => [u, 1])); }
          else { await charge(dx, pe); m = valeurs.get(dx + '|' + pe) || new Map(); }
          for (const spec of specs) {
            cibles(m, spec, rap || compte).forEach((o, cle) => {
              if (!o.n) return;
              items[cle] = { name: (ou.get(cle) || {}).name || cle };
              rows.push([dx, pe, cle, String(rap || compte ? o.n : Math.round(o.s * 1e6) / 1e6)]);
            });
          }
        }
      }
      return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows, metaData: { items } };
    };
    // Lit d'avance tous les éléments sur tous les mois, du plus récent au plus ancien, trois requêtes à la fois.
    // Si la lecture est arrêtée (o.stop) ou échoue, renvoie seulement les mois récents lus en entier.
    fn.precharge = async (ids, mois, o) => {
      o = o || {};
      const lots = [];
      for (let i = 0; i < ids.length; i += LOT) lots.push(ids.slice(i, i + LOT));
      const file = mois.slice().reverse().flatMap((pe) => lots.map((lot) => [pe, lot]));
      const total = file.length, reste = new Map(mois.map((pe) => [pe, lots.length])), t0 = Date.now();
      let fait = 0, erreur = null;
      const dit = () => {
        const nm = mois.filter((pe) => !reste.get(pe)).length;
        const s = fait >= 3 ? Math.round((Date.now() - t0) / fait * (total - fait) / 1000) : 0;
        prog('Lecture des valeurs saisies : ' + nm + ' mois sur ' + mois.length + ' lus (requête ' + fait + ' sur ' + total + ', ' + nLus.toLocaleString('fr-FR') + ' valeurs' + (s ? ', encore ' + (s < 60 ? s + ' s' : Math.ceil(s / 60) + ' min') + ' environ' : '') + ')');
      };
      prechargee = true;
      dit();
      const lecteur = async () => {
        while (file.length && !erreur && !(o.stop && o.stop())) {
          const [pe, lot] = file.shift();
          try { range(lot, pe, await DHA.direct.lireLot(api, lot, pe, racine.id)); reste.set(pe, reste.get(pe) - 1); }
          catch (e) { erreur = pe + ' : ' + ((e && e.message) || e); }
          fait++; dit();
        }
      };
      await Promise.all(Array.from({ length: 3 }, lecteur));
      let i = mois.length;
      while (i > 0 && !reste.get(mois[i - 1])) i--;
      return { mois: mois.slice(i), erreur, arrete: !!(o.stop && o.stop()) };
    };
    fn.directe = true;
    fn.lus = () => nLus;
    return fn;
  };

  // vrai si l'analytics ne renvoie rien (essai élément par élément : un élément refusé n'empêche pas le test)
  DHA.direct.analytiqueVide = async (api, ids, annees) => {
    let lus = 0;
    for (const id of ids.slice(0, 8)) {
      try {
        const r = await api('analytics.json?dimension=dx:' + id + '&dimension=pe:' + annees.join(';') + '&dimension=ou:LEVEL-1&skipMeta=true');
        lus++;
        if (r.rows && r.rows.length) return false;
      } catch (e) { /* élément refusé : on passe au suivant */ }
    }
    return lus > 0;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
