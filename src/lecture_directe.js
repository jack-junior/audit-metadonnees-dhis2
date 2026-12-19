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

  // snap : instantané ; opts : { tous: identifiants à lire en priorité, onProgress(texte) }
  DHA.direct = {};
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

    const charge = async (id, pe) => {
      if (valeurs.has(id + '|' + pe)) return;
      const lot = [id];
      tous.forEach((x) => { if (lot.length < LOT && x !== id && !valeurs.has(x + '|' + pe)) lot.push(x); });
      prog('Lecture directe des valeurs saisies : ' + pe + ' (' + nLus + ' valeurs lues)');
      const r = await api('dataValueSets.json?' + lot.map((x) => 'dataElement=' + x).join('&') + '&orgUnit=' + racine.id + '&children=true&period=' + pe);
      const par = new Map(lot.map((x) => [x, new Map()]));
      (r.dataValues || []).forEach((v) => {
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
      const r = await api('completeDataSetRegistrations.json?dataSet=' + ds + '&period=' + pe + '&orgUnit=' + racine.id + '&children=true');
      rapports.set(k, new Set((r.completeDataSetRegistrations || []).map((x) => x.organisationUnit)));
    };

    // regroupe des valeurs d'unités vers les cibles demandées
    const cibles = (m, ouSpec, compte) => {
      const out = new Map();
      const ajoute = (cle, v) => { const o = out.get(cle) || { n: 0, s: 0 }; o.n++; o.s += v; out.set(cle, o); };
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
            cibles(m, spec).forEach((o, cle) => {
              if (!o.n) return;
              items[cle] = { name: (ou.get(cle) || {}).name || cle };
              rows.push([dx, pe, cle, String(rap || compte ? o.n : Math.round(o.s * 1e6) / 1e6)]);
            });
          }
        }
      }
      return { headers: ['dx', 'pe', 'ou', 'value'].map((name) => ({ name })), rows, metaData: { items } };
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
