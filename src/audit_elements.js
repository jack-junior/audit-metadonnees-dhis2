/*
 * Audit des métadonnées DHIS2 - audit d'une liste d'éléments de données.
 * Volet 1 : identité et doublons (sans charger de données de santé).
 * Lecture seule.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA || (g.DHA = {});

  const STOP = new Set(['de', 'des', 'du', 'la', 'le', 'les', 'd', 'l', 'en', 'a', 'au', 'aux', 'et', 'ou', 'par', 'sur', 'dans', 'pour', 'un', 'une', 'ayant', 'nombre', 'total']);
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const stem = (t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);
  // Mots du libellé, sans accents, ponctuation, articles ni pluriel.
  const tokens = (s) => fold(s).replace(/[^a-z0-9<>]+/g, ' ').split(' ').filter((t) => t && !STOP.has(t)).map(stem);
  // Préfixe de programme : « SMI - », « ASC - », « KC : », « RMA SMI - » ...
  const stripPrefix = (s) => String(s || '').replace(/^\s*[A-Za-z]{2,5}(?:\s+[A-Za-z]{2,5})?\s*[-:–]\s+/, '');
  const prefixOf = (s) => { const m = /^\s*([A-Za-z]{2,5}(?:\s+[A-Za-z]{2,5})?)\s*[-:–]\s+/.exec(String(s || '')); return m ? fold(m[1]).trim() : ''; };
  const jaccard = (a, b) => {
    const A = new Set(a), B = new Set(b);
    let i = 0;
    A.forEach((x) => { if (B.has(x)) i++; });
    const u = A.size + B.size - i;
    return u ? i / u : 0;
  };

  DHA.aud = {
    tokens, stripPrefix, jaccard, prefixOf,

    // snap : instantané ; ids : identifiants à auditer.
    identite(snap, ids) {
      const D = (snap && snap.data) || {};
      const des = (D.dataElements || []).filter((d) => !d.domainType || d.domainType === 'AGGREGATE');
      const byId = new Map((D.dataElements || []).map((d) => [d.id, d]));
      const info = des.map((d) => ({ d, tk: tokens(stripPrefix(d.name)), full: tokens(d.name) }));
      const inv = new Map();
      info.forEach((x, k) => new Set(x.tk).forEach((t) => { if (!inv.has(t)) inv.set(t, []); inv.get(t).push(k); }));
      const byCode = new Map();
      des.forEach((d) => { if (d.code) { if (!byCode.has(d.code)) byCode.set(d.code, []); byCode.get(d.code).push(d); } });
      const dsOf = (d) => [...new Set((d.dataSetElements || []).map((x) => x && x.dataSet && x.dataSet.id).filter(Boolean))];
      const out = new Map();
      ids.forEach((id) => {
        const d = byId.get(id);
        if (!d) { out.set(id, { found: false, statut: 'introuvable', constats: [], proches: [] }); return; }
        const me = { tk: tokens(stripPrefix(d.name)), full: tokens(d.name) };
        const cand = new Map();
        me.tk.forEach((t) => (inv.get(t) || []).forEach((k) => cand.set(k, (cand.get(k) || 0) + 1)));
        const proches = [], faibles = [];
        cand.forEach((n, k) => {
          const o = info[k].d;
          if (o.id === id) return;
          const j = jaccard(me.tk, info[k].tk);
          const sameFull = me.full.join(' ') === info[k].full.join(' ');
          const diff = [...new Set(me.tk.filter((t) => !info[k].tk.includes(t)).map((t) => '-' + t).concat(info[k].tk.filter((t) => !me.tk.includes(t)).map((t) => '+' + t)))];
          if (sameFull) proches.push({ id: o.id, name: o.name, why: 'même libellé', niveau: 'fort', j: 1 });
          else if (me.tk.length && me.tk.join(' ') === info[k].tk.join(' ')) {
            const pa = prefixOf(d.name), pb = prefixOf(o.name);
            if (pa === pb) proches.push({ id: o.id, name: o.name, why: 'même libellé hors préfixe', niveau: 'fort', j: 1 });
            else proches.push({ id: o.id, name: o.name, why: 'même libellé, préfixe différent (« ' + (pa || 'aucun') + ' » / « ' + (pb || 'aucun') + ' ») : source distincte ou élément recréé ?', niveau: 'moyen', j: 0.99 });
          } else if (j >= 0.8 && Math.min(me.tk.length, info[k].tk.length) >= 3) proches.push({ id: o.id, name: o.name, why: 'libellé proche (' + Math.round(j * 100) + ' %), mots qui diffèrent : ' + diff.join(' '), niveau: 'moyen', j });
          else if (j >= 0.5 && n >= 2) faibles.push({ id: o.id, name: o.name, j });
        });
        proches.sort((a, b) => b.j - a.j || a.name.localeCompare(b.name, 'fr'));
        faibles.sort((a, b) => b.j - a.j);
        const constats = [];
        const fort = proches.filter((p) => p.niveau === 'fort');
        const moyen = proches.filter((p) => p.niveau === 'moyen');
        if (fort.length) constats.push({ k: 'doublon', sev: 'haute', txt: 'Autre(s) élément(s) au même libellé : ' + fort.slice(0, 3).map((p) => p.name + ' [' + p.id + ']').join(' ; ') });
        if (moyen.length) constats.push({ k: 'proche', sev: 'moyenne', txt: 'Libellé très proche de : ' + moyen.slice(0, 3).map((p) => p.name + ' [' + p.id + ']').join(' ; ') });
        if (d.code && (byCode.get(d.code) || []).length > 1) constats.push({ k: 'code', sev: 'haute', txt: 'Code « ' + d.code + ' » partagé avec : ' + byCode.get(d.code).filter((x) => x.id !== id).map((x) => x.name).join(' ; ') });
        const dsets = dsOf(d);
        if (!dsets.length) constats.push({ k: 'orphelin', sev: 'moyenne', txt: 'Absent de tout formulaire : aucune saisie possible.' });
        if (dsets.length > 1) {
          const pt = new Map((D.dataSets || []).map((s) => [s.id, s.periodType]));
          const per = [...new Set(dsets.map((s) => pt.get(s)).filter(Boolean))];
          if (per.length > 1) constats.push({ k: 'periodes', sev: 'moyenne', txt: 'Présent dans des formulaires de périodicités différentes (' + per.join(', ') + ') : risque de double comptage.' });
          else constats.push({ k: 'multi', sev: 'info', txt: 'Présent dans ' + dsets.length + ' formulaires : vérifier qu\u2019une même valeur n\u2019est pas saisie deux fois.' });
        }
        const statut = constats.some((c) => c.sev === 'haute') ? 'alerte' : constats.some((c) => c.sev === 'moyenne') ? 'attention' : 'ok';
        out.set(id, {
          found: true, statut, constats, proches, candidats: faibles.slice(0, 5),
          formulaires: dsets.length, cree: d.created || '', modifie: d.lastUpdated || '', par: (d.lastUpdatedBy && (d.lastUpdatedBy.name || d.lastUpdatedBy.username)) || '',
        });
      });
      return out;
    },
  };

  /* ====================================================================== */
  /* Volets 2, 3 et 4 : données (analytics, lecture seule)                   */
  /* ====================================================================== */
  const A = DHA.aud;
  const BUDGET = 40000;                      // lignes par requête analytics, sous la limite par défaut de DHIS2
  const pad = (n) => String(n).padStart(2, '0');
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const rowsOf = (res) => {
    const H = (res.headers || []).map((h) => h.name);
    const ix = { dx: H.indexOf('dx'), pe: H.indexOf('pe'), ou: H.indexOf('ou'), v: H.indexOf('value') };
    if (ix.dx < 0 || ix.pe < 0 || ix.ou < 0 || ix.v < 0) throw new Error('Réponse analytics inattendue');
    const items = (res.metaData && res.metaData.items) || {};
    return { rows: (res.rows || []).map((r) => ({ dx: r[ix.dx], pe: r[ix.pe], ou: r[ix.ou], v: Number(r[ix.v]) })), name: (id) => (items[id] && items[id].name) || id };
  };
  // Lit un lot ; si DHIS2 refuse (409), coupe le lot en deux jusqu'à isoler l'élément fautif.
  const litLot = async (api, ids, url, fn, erreurs, label, nomDe) => {
    try { fn(rowsOf(await api(url(ids)))); }
    catch (e) {
      const m = String(e && e.message || e);
      if (ids.length > 1 && /HTTP 409/.test(m)) {
        const h = Math.ceil(ids.length / 2);
        await litLot(api, ids.slice(0, h), url, fn, erreurs, label, nomDe);
        await litLot(api, ids.slice(h), url, fn, erreurs, label, nomDe);
      } else erreurs.push(label + ' : ' + (ids.length === 1 ? (nomDe(ids[0]) + ' (' + ids[0] + ') ') : '') + m);
    }
  };
  const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += Math.max(1, n)) out.push(arr.slice(i, i + Math.max(1, n))); return out; };

  // Liste de mois « YYYYMM » de debut à fin inclus.
  A.mois = (debut, fin) => {
    let y = +String(debut).slice(0, 4), m = +String(debut).slice(4, 6);
    const ey = +String(fin).slice(0, 4), em = +String(fin).slice(4, 6);
    const out = [];
    while (y < ey || (y === ey && m <= em)) { out.push(y + pad(m)); if (++m > 12) { m = 1; y++; } }
    return out;
  };
  A.moisPrecedent = (d) => { d = d || new Date(); let y = d.getFullYear(), m = d.getMonth(); if (m === 0) { y--; m = 12; } return y + pad(m); };
  const idxMois = (pe) => +pe.slice(0, 4) * 12 + (+pe.slice(4, 6) - 1);

  // Niveaux par défaut : formation = le plus profond parmi les unités qui ont un formulaire ; district = niveau nommé « district » sinon celui au-dessus.
  A.niveaux = (snap) => {
    const D = (snap && snap.data) || {};
    const OU = D.organisationUnits || [], L = D.organisationUnitLevels || [];
    let fac = 0;
    OU.forEach((o) => { if ((o.dataSets || []).length && o.level > fac) fac = o.level; });
    if (!fac) OU.forEach((o) => { if (o.level > fac) fac = o.level; });
    // La formation sanitaire est le niveau qui porte ce nom ; en dessous, les services (maternité, pédiatrie…) lui sont rattachés.
    const fs = L.find((l) => /formation/i.test(l.name || ''));
    if (fs && fs.level < fac) fac = fs.level;
    const named = L.find((l) => /district/i.test(l.name || ''));
    const dis = named ? named.level : Math.max(1, (fac || 2) - 1);
    return { formation: fac || 0, district: dis };
  };
  // Formulaires de chaque élément et formations attendues par formulaire (d'après les métadonnées).
  A.contexte = (snap, cfg) => {
    const D = (snap && snap.data) || {};
    const ou = new Map((D.organisationUnits || []).map((o) => [o.id, o]));
    const dsets = new Map((D.dataSets || []).map((d) => [d.id, d]));
    const debutMois = idxMois(cfg.debut);
    const attendues = new Map(); // ds -> [formation], une fois même si plusieurs de ses services saisissent
    const vues = new Set();
    const fermee = (o) => { if (!o.closedDate) return false; const c = new Date(o.closedDate); return !isNaN(c) && c.getFullYear() * 12 + c.getMonth() < debutMois; };
    (D.organisationUnits || []).forEach((o) => {
      if (o.level < cfg.niveaux.formation || !(o.dataSets || []).length || fermee(o)) return;
      let f = o, n = 0;
      while (f && f.level > cfg.niveaux.formation && n++ < 12) f = ou.get(f.parent && f.parent.id);
      if (!f || f.level !== cfg.niveaux.formation || fermee(f)) return;
      o.dataSets.forEach((d) => { const k = d.id + '|' + f.id; if (vues.has(k)) return; vues.add(k); if (!attendues.has(d.id)) attendues.set(d.id, []); attendues.get(d.id).push(f); });
    });
    const district = (o) => { let x = o, n = 0; while (x && x.level > cfg.niveaux.district && n++ < 12) x = ou.get(x.parent && x.parent.id); return x && x.level === cfg.niveaux.district ? x : null; };
    return { ou, dsets, attendues, district };
  };
  // Formulaire principal d'un élément : mensuel, avec le plus de formations attendues.
  A.formulairePrincipal = (de, ctx) => {
    const ids = [...new Set((de.dataSetElements || []).map((x) => x && x.dataSet && x.dataSet.id).filter(Boolean))];
    const mens = ids.filter((i) => (ctx.dsets.get(i) || {}).periodType === 'Monthly');
    const pool = mens.length ? mens : ids;
    pool.sort((a, b) => (ctx.attendues.get(b) || []).length - (ctx.attendues.get(a) || []).length);
    return { principal: pool[0] || null, tous: ids, mensuel: !!mens.length };
  };

  /* ----- analyses pures (testées sans réseau) ----- */

  // Rupture : moyenne des 3 mois suivants / 3 mois précédents > 2 ou < 0,5, maintenue (règle G4 de l'Excel).
  A.rupture = (serie) => {
    const v = serie.map((x) => x.value);
    const ratio = (i) => { if (i < 3 || i + 3 > v.length) return null; const av = mean(v.slice(i - 3, i)), ap = mean(v.slice(i, i + 3)); return av > 0 && ap > 0 ? ap / av : null; };
    for (let i = 3; i + 3 <= v.length; i++) {
      const r = ratio(i);
      if (r !== null && (r > 2 || r < 0.5)) {
        // le point de rupture est celui où l'écart est le plus net, dans les 3 mois qui suivent le premier signal
        let best = i, br = r;
        for (let j = i + 1; j <= i + 2; j++) { const rj = ratio(j); if (rj !== null && Math.abs(Math.log(rj)) > Math.abs(Math.log(br))) { best = j; br = rj; } }
        return { pe: serie[best].pe, ratio: br };
      }
    }
    return null;
  };
  // Statut de disponibilité d'une série [{pe, count, expected, value}] sur la fenêtre auditée.
  A.statutDisponibilite = (serie, seuils) => {
    seuils = seuils || { ok: 0.9, attention: 0.8 };
    const constats = [];
    const avec = serie.filter((x) => x.count > 0);
    const first = avec.length ? avec[0].pe : '', last = avec.length ? avec[avec.length - 1].pe : '';
    if (!avec.length) return { statut: 'alerte', first, last, gaps: [], fillRecent: 0, fillAll: 0, constats: [{ sev: 'haute', txt: 'Aucune valeur sur toute la période auditée.' }] };
    const gaps = serie.filter((x) => x.count === 0 && x.pe > first && x.pe < last).map((x) => x.pe);
    const exp = (a) => a.reduce((s, x) => s + x.expected, 0), cnt = (a) => a.reduce((s, x) => s + x.count, 0);
    const rec = serie.slice(-12), recExp = exp(rec);
    const fillRecent = recExp ? cnt(rec) / recExp : null;
    const fillAll = exp(serie) ? cnt(serie) / exp(serie) : null;
    if (first > serie[0].pe) constats.push({ sev: 'moyenne', txt: 'Première valeur en ' + first + ' : série incomplète avant (début de l\u2019audit ' + serie[0].pe + ').' });
    if (last < serie[serie.length - 1].pe) constats.push({ sev: 'haute', txt: 'Plus de valeur depuis ' + last + '.' });
    if (gaps.length) constats.push({ sev: 'haute', txt: gaps.length + ' mois sans aucune valeur au milieu de la série : ' + gaps.slice(0, 6).join(', ') + (gaps.length > 6 ? '…' : '') + '.' });
    if (fillRecent !== null) {
      if (fillRecent < seuils.attention) constats.push({ sev: 'haute', txt: 'Renseigné par ' + Math.round(fillRecent * 100) + ' % des formations attendues sur les 12 derniers mois (seuil ' + Math.round(seuils.attention * 100) + ' %).' });
      else if (fillRecent < seuils.ok) constats.push({ sev: 'moyenne', txt: 'Renseigné par ' + Math.round(fillRecent * 100) + ' % des formations attendues sur les 12 derniers mois (cible ' + Math.round(seuils.ok * 100) + ' %).' });
    }
    const statut = constats.some((c) => c.sev === 'haute') ? 'alerte' : constats.length ? 'attention' : 'ok';
    return { statut, first, last, gaps, fillRecent, fillAll, constats };
  };
  // Succession ou chevauchement entre deux séries d'éléments (A, B : {id,name,serie}).
  A.compareSeries = (a, b) => {
    const da = a.serie.filter((x) => x.count > 0).map((x) => x.pe), db = b.serie.filter((x) => x.count > 0).map((x) => x.pe);
    if (da.length < 3 || db.length < 3) return null;
    const sb = new Set(db), chev = da.filter((p) => sb.has(p)).length;
    const [x, y] = da[0] <= db[0] ? [{ e: a, d: da }, { e: b, d: db }] : [{ e: b, d: db }, { e: a, d: da }];
    const trou = idxMois(y.d[0]) - idxMois(x.d[x.d.length - 1]);
    if (chev >= 3) return { type: 'parallele', chev, avant: x.e, apres: y.e };
    if (chev <= 1 && trou <= 2 && trou >= -1) return { type: 'succession', chev, avant: x.e, apres: y.e, debut: y.d[0], fin: x.d[x.d.length - 1] };
    return null;
  };
  // Complétude par formation à partir de {ou, pe, v} des rapports reçus.
  A.completudeFormations = (attendues, recus, mois) => {
    const par = new Map();
    recus.forEach((r) => { if (r.v > 0) { if (!par.has(r.ou)) par.set(r.ou, new Set()); par.get(r.ou).add(r.pe); } });
    const silencieuses = [], irregulieres = [];
    let rec = 0;
    attendues.forEach((o) => {
      const n = (par.get(o.id) || new Set()).size;
      rec += n;
      if (n === 0) silencieuses.push(o);
      else if (n / mois.length < 0.5) irregulieres.push(Object.assign({ n }, o));
    });
    const att = attendues.length * mois.length;
    return { attendues: attendues.length, mois: mois.length, taux: att ? rec / att : null, silencieuses, irregulieres };
  };
  A.statutCompletude = (taux, seuils) => {
    seuils = seuils || { ok: 0.9, attention: 0.8 };
    if (taux === null || taux === undefined) return 'nm';
    return taux >= seuils.ok ? 'ok' : taux >= seuils.attention ? 'attention' : 'alerte';
  };

  /* ----- extraction (GET analytics) ----- */

  const FENETRE_COMPLETUDE = 12;
  // cfg : { debut:'202301', fin:'202611', niveaux:{formation, district}, seuils }
  A.audite = async function (api, snap, ids, cfg, onProgress) {
    const D = (snap && snap.data) || {};
    const prog = (t) => { if (onProgress) onProgress(t); };
    cfg = Object.assign({ debut: '202301', fin: A.moisPrecedent(), niveaux: A.niveaux(snap), seuils: { ok: 0.9, attention: 0.8 } }, cfg || {});
    const ctx = A.contexte(snap, cfg);
    const des = new Map((D.dataElements || []).map((d) => [d.id, d]));
    const ident = A.identite(snap, ids);
    // éléments à mesurer : la liste + les candidats (noms proches) pour la succession
    const cand = new Set();
    ident.forEach((v) => (v.proches || []).slice(0, 3).concat(v.candidats || []).forEach((p) => cand.add(p.id)));
    const tous = [...new Set(ids.concat([...cand]))].filter((i) => des.has(i));
    let mois = A.mois(cfg.debut, cfg.fin);
    const erreurs = [];
    // lecture directe : tout lire d'avance ; si elle est interrompue, l'audit porte sur les mois récents lus en entier
    let partiel = null;
    if (api.precharge) {
      const r = await api.precharge([...new Set(tous.concat(cfg.autres || []))], mois, { stop: cfg.stop });
      if (r.mois.length < mois.length) {
        if (!r.mois.length) throw new Error(r.erreur ? 'lecture impossible (' + r.erreur + ')' : 'arrêté avant qu’un mois complet soit lu');
        partiel = { demande: cfg.debut, debut: r.mois[0], raison: r.erreur ? 'lecture en échec (' + r.erreur + ')' : 'lecture arrêtée' };
        mois = r.mois; cfg.debut = r.mois[0];
        erreurs.push('Audit partiel : ' + partiel.raison + '. Seuls les mois ' + r.mois[0] + ' à ' + r.mois[r.mois.length - 1] + ' sont analysés.');
      }
    }
    const comptes = new Map(); // id -> pe -> {count}
    const valeurs = new Map(); // id -> pe -> valeur nationale
    const noms = new Map();
    const nDistricts = [...ctx.ou.values()].filter((o) => o.level === cfg.niveaux.district).length || 50;
    const parLot = Math.max(1, Math.floor(BUDGET / (mois.length * nDistricts)));
    // 3. nombre de valeurs par élément, mois et district
    const lots = chunk(tous, parLot);
    for (let k = 0; k < lots.length; k++) {
      prog('Disponibilité : lot ' + (k + 1) + ' sur ' + lots.length);
      await litLot(api, lots[k], (ii) => 'analytics.json?dimension=dx:' + ii.join(';') + '&dimension=pe:' + mois.join(';') + '&dimension=ou:LEVEL-' + cfg.niveaux.district + '&aggregationType=COUNT&skipMeta=false&displayProperty=NAME&skipRounding=true', (r) => {
        r.rows.forEach((x) => {
          if (!comptes.has(x.dx)) comptes.set(x.dx, new Map());
          const m = comptes.get(x.dx);
          if (!m.has(x.pe)) m.set(x.pe, new Map());
          m.get(x.pe).set(x.ou, x.v);
          noms.set(x.ou, r.name(x.ou));
        });
      }, erreurs, 'Disponibilité', (i) => (des.get(i) || {}).name || i);
    }
    // valeurs nationales (pour les ruptures)
    const lotsN = chunk(tous, Math.max(1, Math.floor(BUDGET / mois.length)));
    for (let k = 0; k < lotsN.length; k++) {
      prog('Séries nationales : lot ' + (k + 1) + ' sur ' + lotsN.length);
      await litLot(api, lotsN[k], (ii) => 'analytics.json?dimension=dx:' + ii.join(';') + '&dimension=pe:' + mois.join(';') + '&dimension=ou:LEVEL-1&skipMeta=false&displayProperty=NAME&skipRounding=true', (r) => {
        r.rows.forEach((x) => { if (!valeurs.has(x.dx)) valeurs.set(x.dx, new Map()); valeurs.get(x.dx).set(x.pe, x.v); });
      }, erreurs, 'Séries nationales', (i) => (des.get(i) || {}).name || i);
    }
    // si rien n'a été lu, chercher pourquoi (années disponibles, requête réduite à un élément)
    const diag = [];
    if (!comptes.size && tous.length) {
      prog('Aucune valeur lue : recherche de la cause');
      const an = []; for (let y = +cfg.debut.slice(0, 4) - 3; y <= +cfg.fin.slice(0, 4); y++) an.push(y);
      try {
        const r = rowsOf(await api('analytics.json?dimension=dx:' + tous.slice(0, 20).join(';') + '&dimension=pe:' + an.join(';') + '&dimension=ou:LEVEL-1&skipMeta=true'));
        const ys = [...new Set(r.rows.map((x) => x.pe))].sort();
        diag.push(ys.length ? 'Valeurs trouvées pour les années : ' + ys.join(', ') + '.' : 'Aucune valeur annuelle trouvée pour ' + an[0] + ' à ' + an[an.length - 1] + ' (20 premiers éléments).');
      } catch (e) { diag.push('Lecture annuelle impossible : ' + (e && e.message || e)); }
      try {
        const r = rowsOf(await api('analytics.json?dimension=dx:' + tous[0] + '&dimension=pe:' + mois.slice(-12).join(';') + '&dimension=ou:LEVEL-' + cfg.niveaux.district + '&aggregationType=COUNT&skipMeta=true'));
        diag.push('Lecture mensuelle d\u2019un seul élément (12 derniers mois) : ' + r.rows.length + ' ligne(s).');
      } catch (e) { diag.push('Lecture mensuelle d\u2019un seul élément impossible : ' + (e && e.message || e)); }
    }
    if (!comptes.size && tous.length) {
      try { const si = await api('system/info.json'); diag.push('Dernière génération des tables analytiques : ' + (si.lastAnalyticsTableSuccess || 'aucune trouvée') + '.'); } catch (e) { diag.push('Date des tables analytiques illisible : ' + (e && e.message || e)); }
      try {
        const racine = [...ctx.ou.values()].find((o) => o.level === 1);
        if (racine) {
          const an = +cfg.fin.slice(0, 4), avec = [];
          for (let y = an - 6; y <= an; y++) {
            const r = await api('dataValueSets.json?dataElement=' + tous.slice(0, 10).join('&dataElement=') + '&orgUnit=' + racine.id + '&children=true&startDate=' + y + '-01-01&endDate=' + y + '-12-31&limit=1');
            if ((r.dataValues || []).length) avec.push(y);
          }
          diag.push('Valeurs saisies (hors analytics, 10 premiers éléments) pour les années : ' + (avec.length ? avec.join(', ') : 'aucune') + '.');
        }
      } catch (e) { diag.push('Lecture des valeurs saisies impossible : ' + (e && e.message || e)); }
    }
    if (!comptes.size && tous.length) {
      const essai = async (nom, f) => { try { diag.push(nom + ' : ' + await f()); } catch (e) { diag.push(nom + ' : impossible (' + (e && e.message || e) + ')'); } };
      await essai('Dernières exécutions de la génération des tables analytiques', async () => { const r = await api('jobConfigurations.json?filter=jobType:eq:ANALYTICS_TABLE&fields=name,lastExecuted,lastExecutedStatus&paging=false'); return (r.jobConfigurations || []).map((j) => (j.lastExecuted || '?') + ' : ' + (j.lastExecutedStatus || '?')).join(' ; ') || 'aucune tâche trouvée'; });
      await essai('Unités d\u2019organisation de l\u2019utilisateur', async () => { const m = await api('me.json?fields=organisationUnits[name,level],dataViewOrganisationUnits[name,level]'); const f = (l) => (l || []).map((o) => o.name + ' (niveau ' + o.level + ')').join(', ') || 'aucune'; return 'saisie : ' + f(m.organisationUnits) + ' ; consultation : ' + f(m.dataViewOrganisationUnits); });
      await essai('Données non approuvées masquées dans analytics', async () => { const r = await api('systemSettings/keyHideUnapprovedDataInAnalytics'); return String(typeof r === 'object' ? JSON.stringify(r) : r); });
      for (const ou of ['USER_ORGUNIT', 'USER_ORGUNIT_CHILDREN', 'LEVEL-' + cfg.niveaux.district]) {
        await essai('Un élément, 5 dernières années, ' + ou, async () => { const r = await api('analytics.json?dimension=dx:' + tous[0] + '&dimension=pe:LAST_5_YEARS&dimension=ou:' + ou + '&skipMeta=true'); return (r.rows || []).length + ' ligne(s)'; });
      }
      await essai('Un élément, tous les centres, 5 dernières années', async () => { const r = await api('analytics.json?dimension=dx:' + tous[0] + '&dimension=pe:LAST_5_YEARS&dimension=ou:LEVEL-' + cfg.niveaux.formation + '&skipMeta=true'); return (r.rows || []).length + ' ligne(s)'; });
    }
    // formations attendues par district et formulaire
    const attDistrict = (ds) => { const m = new Map(); (ctx.attendues.get(ds) || []).forEach((o) => { const d = ctx.district(o); if (d) m.set(d.id, (m.get(d.id) || 0) + 1); }); return m; };
    const attCache = new Map();
    const series = new Map();
    tous.forEach((id) => {
      const fp = A.formulairePrincipal(des.get(id), ctx);
      if (fp.principal && !attCache.has(fp.principal)) attCache.set(fp.principal, attDistrict(fp.principal));
      const att = fp.principal ? attCache.get(fp.principal) : new Map();
      const totalAtt = [...att.values()].reduce((s, n) => s + n, 0);
      const parPe = comptes.get(id) || new Map();
      const serie = mois.map((pe) => {
        const dm = parPe.get(pe) || new Map();
        let count = 0; dm.forEach((v) => { count += v; });
        return { pe, count, expected: totalAtt, value: (valeurs.get(id) || new Map()).get(pe) || 0, districts: dm.size };
      });
      series.set(id, { serie, formulaire: fp, att });
    });
    // 4. complétude par formation, par formulaire (fenêtre : derniers mois)
    const fen = mois;                         // rapports reçus sur toute la période lue, pour pouvoir recalculer sur une sous-période
    const rapports = new Map();
    const dsUtiles = new Set();
    ids.forEach((id) => { const s = series.get(id); if (s && s.formulaire.principal) dsUtiles.add(s.formulaire.principal); });
    const completude = new Map();
    let kd = 0;
    for (const ds of dsUtiles) {
      kd++;
      const att = ctx.attendues.get(ds) || [];
      prog('Complétude : formulaire ' + kd + ' sur ' + dsUtiles.size);
      if (!att.length || (ctx.dsets.get(ds) || {}).periodType !== 'Monthly') { completude.set(ds, { nm: true, attendues: att.length }); continue; }
      const recus = [];
      const parPe = Math.max(1, Math.floor(BUDGET / Math.max(1, att.length)));
      try {
        for (const pes of chunk(fen, parPe)) {
          const r = rowsOf(await api('analytics.json?dimension=dx:' + ds + '.ACTUAL_REPORTS&dimension=pe:' + pes.join(';') + '&dimension=ou:LEVEL-' + cfg.niveaux.formation + '&skipMeta=true&skipRounding=true'));
          r.rows.forEach((x) => recus.push(x));
        }
        const c = A.completudeFormations(att, recus, fen);
        c.statut = A.statutCompletude(c.taux, cfg.seuils);
        c.nom = (ctx.dsets.get(ds) || {}).name || ds;
        c.fenetre = fen[0] + ' à ' + fen[fen.length - 1];
        rapports.set(ds, recus);
        c.silencieuses = c.silencieuses.map((o) => ({ id: o.id, name: o.name, district: (ctx.district(o) || {}).name || '' }));
        c.irregulieres = c.irregulieres.map((o) => ({ id: o.id, name: o.name, n: o.n, district: (ctx.district(o) || {}).name || '' }));
        completude.set(ds, c);
      } catch (e) { erreurs.push('Complétude (' + ((ctx.dsets.get(ds) || {}).name || ds) + ') : ' + (e && e.message || e)); completude.set(ds, { nm: true, erreur: String(e && e.message || e) }); }
    }
    // assemblage par élément
    const out = new Map();
    const dispo = new Map();
    series.forEach((s, id) => dispo.set(id, A.statutDisponibilite(s.serie, cfg.seuils)));
    ids.forEach((id) => {
      const s = series.get(id);
      if (!s) { out.set(id, { dispo: null, succession: null, completude: null }); return; }
      const d = dispo.get(id);
      const sd = { serie: s.serie, formulaire: s.formulaire, attendues: [...s.att.values()].reduce((a, b) => a + b, 0), districtsSansDonnees: [] };
      const vus = new Set(); const pe = comptes.get(id) || new Map(); pe.forEach((dm) => dm.forEach((v, did) => { if (v > 0) vus.add(did); }));
      sd.districtsSansDonnees = [...s.att.keys()].filter((did) => !vus.has(did)).map((did) => noms.get(did) || (ctx.ou.get(did) || {}).name || did);
      if (sd.districtsSansDonnees.length) d.constats.push({ sev: sd.districtsSansDonnees.length / Math.max(1, s.att.size) > 0.2 ? 'haute' : 'moyenne', txt: sd.districtsSansDonnees.length + ' district(s) sans aucune valeur : ' + sd.districtsSansDonnees.slice(0, 5).join(', ') + (sd.districtsSansDonnees.length > 5 ? '…' : '') });
      if (d.constats.some((c) => c.sev === 'haute')) d.statut = 'alerte'; else if (d.constats.length && d.statut === 'ok') d.statut = 'attention';
      const rup = A.rupture(s.serie);
      // 2. succession / parallélisme / rupture
      const sc = []; let stat2 = 'ok';
      if (rup) { sc.push({ sev: 'moyenne', txt: 'Rupture de série en ' + rup.pe + ' (moyenne × ' + (Math.round(rup.ratio * 100) / 100) + ' sur 3 mois) : changement de formulaire, de mapping ou de définition ?' }); stat2 = 'attention'; }
      const me = { id, name: (des.get(id) || {}).name, serie: s.serie };
      (((ident.get(id) || {}).proches || []).slice(0, 3).concat((ident.get(id) || {}).candidats || [])).forEach((p) => {
        const so = series.get(p.id); if (!so) return;
        const c = A.compareSeries(me, { id: p.id, name: p.name, serie: so.serie });
        if (!c) return;
        if (c.type === 'parallele') { sc.push({ sev: 'haute', txt: 'Saisi en parallèle avec « ' + p.name + ' » sur ' + c.chev + ' mois : risque de double comptage.' }); stat2 = 'alerte'; }
        else { const apres = c.apres.id === id; sc.push({ sev: 'moyenne', txt: apres ? 'Reprend la suite de « ' + p.name + ' » depuis ' + c.debut + ' : à raccorder pour une série continue.' : 'Remplacé par « ' + p.name + ' » après ' + c.fin + ' : la série s\u2019arrête ici.' }); if (stat2 === 'ok') stat2 = 'attention'; }
      });
      const comp = s.formulaire.principal ? completude.get(s.formulaire.principal) : null;
      out.set(id, { dispo: Object.assign({}, d, sd), succession: { statut: stat2, constats: sc }, completude: comp ? Object.assign({ ds: s.formulaire.principal }, comp) : null });
    });
    return { partiel, elements: out, completude, erreurs, vide: !comptes.size && tous.length > 0, diag, cfg, mois, nTous: tous.length, series, comptes, rapports, ctx, ident, noms, des };
  };


  /* ----- fiche d'un élément : les cinq volets avec leur statut ----- */
  const V5 = { nonfiable: 'alerte', averifier: 'attention', incomplet: 'nm', aucun: 'ok', introuvable: 'introuvable' };
  // La complétude (v4) est une propriété du formulaire, pas de l'élément : elle a sa propre section, hors de cette liste.
  A.VOLETS = [['v1', '1 Identité'], ['v2', '2 Succession'], ['v3', '3 Disponibilité'], ['v5', '4 Validité']];
  A.STATUT = { ok: 'OK', attention: 'Attention', alerte: 'Alerte', nm: 'Non mesuré', introuvable: 'Introuvable' };
  // row : ligne de DHA.fiab.run ; res : résultat de DHA.fiab.run ; audit : résultat de A.audite (ou null)
  A.fiche = (row, res, audit) => {
    const id = row.id, ident = res.aud && res.aud.get(id), a = audit && audit.elements.get(id);
    const f = {};
    f.v1 = ident ? { statut: ident.statut === 'introuvable' ? 'introuvable' : ident.statut, constats: ident.constats.map((c) => c.txt) } : { statut: 'nm', constats: [] };
    f.v2 = a && a.succession ? { statut: a.succession.statut, constats: a.succession.constats.map((c) => c.txt) } : { statut: 'nm', constats: [] };
    f.v3 = a && a.dispo ? { statut: a.dispo.statut, constats: a.dispo.constats.map((c) => c.txt), first: a.dispo.first, last: a.dispo.last, fill: a.dispo.fillRecent } : { statut: 'nm', constats: [] };
    f.v4 = a && a.completude && !a.completude.nm ? { statut: a.completude.statut, constats: [a.completude.nom + ' : ' + Math.round((a.completude.taux || 0) * 100) + ' % des rapports attendus reçus (' + a.completude.fenetre + ') ; ' + a.completude.silencieuses.length + ' formation(s) sans aucun rapport, ' + a.completude.irregulieres.length + ' irrégulière(s)'], ds: a.ds } : { statut: 'nm', constats: a && a.completude && a.completude.erreur ? ['Erreur : ' + a.completude.erreur] : [] };
    const v5 = [];
    row.constats.forEach((c) => v5.push(c.nom + ' (' + c.sev + ')'));
    row.regles.concat(row.dhisRegles).forEach((x) => { if (x.violations && x.violations.n > 0) v5.push(x.nom + (x.dhis === true ? ' [règle DHIS2]' : '') + ' : ' + x.violations.n + ' violation(s) sur ' + x.violations.compared); if (x.erreur) v5.push(x.nom + ' : non évaluable (' + x.erreur + ')'); });
    f.v5 = { statut: V5[row.verdict] || 'nm', constats: v5, manuelles: row.manuelles };
    return f;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
