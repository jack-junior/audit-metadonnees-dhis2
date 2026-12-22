/*
 * Audit des métadonnées DHIS2 - dataset d'un formulaire avec colonnes « clean ».
 * Une ligne par centre et par période. Pour chaque élément : la valeur brute (jamais modifiée),
 * les contrôles qui la signalent, et la valeur clean issue des décisions de la personne.
 * Règle de prudence : une valeur signalée sans décision reste vide dans la colonne clean, sauf, par défaut,
 * une valeur seulement inhabituelle (extrême, sans incohérence), gardée et signalée.
 * Un contrôle non respecté dans une grande part des lignes n'est pas appliqué tant que la personne ne l'a pas choisi.
 * Lecture seule : uniquement des requêtes GET. Rien n'est corrigé dans DHIS2.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA || (g.DHA = {});
  const LOT = 40;            // éléments par requête
  const PARALLELE = 3;       // requêtes simultanées (au-delà, le serveur ralentit)
  const EXT = { z: 3.5, min: 8, ecart: 10 };   // valeur extrême : z modifié, nombre minimal de valeurs, écart minimal à la médiane
  const ACTIONS = { garder: 'Garder la valeur', vider: 'Vider', mediane: 'Remplacer par la médiane du centre', corriger: 'Saisir une valeur corrigée' };
  const ANNULER = 'annuler';
  const D = DHA.dataset = { ACTIONS, EXT };
  // options de signalement, modifiables après lecture
  D.OPTIONS = { zero: false, suspect: true, garderInhabituelles: true };
  D.PRIORITES = { 1: 'Haute', 2: 'Moyenne', 3: 'Basse (inhabituelle)' };

  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  const nette = (s) => String(s).replace(/\s+/g, '');
  const INV = { '<=': '>=', '>=': '<=', '<': '>', '>': '<', '==': '==', '!=': '!=' };

  D.periodes = (type, debut, fin) => {
    if (!/^\d{4}(0[1-9]|1[0-2])$/.test(debut) || !/^\d{4}(0[1-9]|1[0-2])$/.test(fin) || debut > fin) throw new Error('Période invalide : écrire le début et la fin sous la forme 202501.');
    const mois = DHA.aud.mois(debut, fin);
    if (type === 'Monthly') return mois;
    if (type === 'Quarterly') return [...new Set(mois.map((m) => m.slice(0, 4) + 'Q' + Math.ceil(+m.slice(4) / 3)))];
    if (type === 'Yearly') return [...new Set(mois.map((m) => m.slice(0, 4)))];
    throw new Error('Formulaire de périodicité « ' + (type || 'inconnue') + ' » non pris en charge (mensuel, trimestriel ou annuel seulement).');
  };

  // Contrôles applicables : règles du dictionnaire et règles de validation de DHIS2 dont tous les éléments sont lus.
  D.controles = (snap, ids) => {
    const lus = new Set(ids), out = [], ecartes = [], vus = new Set();
    const ajoute = (c) => {
      const s1 = nette(c.g) + '|' + c.op + '|' + nette(c.d), s2 = nette(c.d) + '|' + (INV[c.op] || c.op) + '|' + nette(c.g);
      if (vus.has(s1) || vus.has(s2)) return;
      let L, R;
      try { L = DHA.compileValueExpr(c.g); R = DHA.compileValueExpr(c.d); } catch (e) {
        if ([...DHA.fiab.refsOf(c.g + ' ' + c.d)].some((x) => lus.has(x))) ecartes.push({ nom: c.nom, raison: 'expression non prise en charge' });
        return;
      }
      const refs = [...new Set([...L.refs, ...R.refs])], des = [...new Set(refs.map((r) => r.split('.')[0]))];
      if (!des.some((x) => lus.has(x))) return;
      if (!des.every((x) => lus.has(x))) { ecartes.push({ nom: c.nom, raison: 'cite un élément absent du dataset' }); return; }
      vus.add(s1);
      out.push(Object.assign(c, { L, R, refs, des }));
    };
    DHA.fiab.CROSS.forEach((r) => ajoute({ code: r.id, nom: r.nom, g: r.g, op: r.op, d: r.d }));
    ((snap.data && snap.data.validationRules) || []).forEach((v) => {
      if (!v || !v.leftSide || !v.rightSide) return;
      const paire = v.operator === 'compulsory_pair' || v.operator === 'exclusive_pair';
      ajoute({ code: 'V_' + v.id, nom: v.name || v.id, g: v.leftSide.expression, op: paire ? v.operator : DHA.dhisOp(v.operator), d: v.rightSide.expression });
    });
    out.push({ code: 'NEGATIF', nom: 'Valeur négative', simple: true });
    out.push({ code: 'EXTREME', nom: 'Valeur extrême pour ce centre', simple: true });
    return { liste: out, ecartes };
  };

  // o : { form, ids, debut, fin, onProgress(texte), stop() }
  D.construire = async (api, snap, o) => {
    const S = (snap && snap.data) || {};
    const f = (S.dataSets || []).find((x) => x && x.id === o.form);
    if (!f) throw new Error('Formulaire introuvable dans l’instantané.');
    const ids = o.ids.slice(), N = ids.length;
    if (!N) throw new Error('Aucun élément à lire.');
    const pes = D.periodes(f.periodType, o.debut, o.fin);
    const ouM = new Map((S.organisationUnits || []).filter(Boolean).map((x) => [x.id, x]));
    const racine = [...ouM.values()].find((x) => x.level === 1);
    if (!racine) throw new Error('Aucune unité d’organisation de niveau 1 dans l’instantané.');
    const des = new Map((S.dataElements || []).filter(Boolean).map((x) => [x.id, x]));
    const ctl = D.controles(snap, ids);
    const col = new Map(ids.map((x, i) => [x, i]));
    const ops = [...new Set(ctl.liste.flatMap((c) => (c.refs || []).filter((r) => r.includes('.'))))];
    const opi = new Map(ops.map((x, i) => [x, i]));
    const niv = DHA.aud.niveaux(snap), nd = niv.district;
    const vide = (n) => new Float64Array(n).fill(NaN);
    const rows = [], par = new Map(), erreurs = [];
    let nVal = 0, nonNum = 0, qui = '';
    try { const me = await api('me.json?fields=name,username'); qui = me.name || me.username || ''; } catch (e) { /* facultatif */ }
    const lots = pes.flatMap((pe) => Array.from({ length: Math.ceil(N / LOT) }, (_, k) => ({ pe, ids: ids.slice(k * LOT, (k + 1) * LOT) })));
    const ds = {
      form: f.id, formNom: f.name || f.id, debut: o.debut, fin: o.fin, periodes: pes, ids, qui, rows: [], erreurs: [], echecs: [], nVal: 0, nonNum: 0, opi: new Map(ops.map((x, i) => [x, i])),
      noms: ids.map((x) => (des.get(x) || {}).name || x), entier: ids.map((x) => /^INTEGER/.test((des.get(x) || {}).valueType || '')),
      ctl: ctl.liste, ecartes: ctl.ecartes, col: new Map(ids.map((x, i) => [x, i])), cells: new Map(), dec: new Map(), journal: [], parOu: new Map(), lu: new Date().toISOString(),
      opt: Object.assign({}, D.OPTIONS), choix: new Map(), manque: new Set(),
      _par: new Map(), _ou: ouM, _niv: DHA.aud.niveaux(snap), _racine: racine.id, _nOps: ops.length,
    };
    await lireLots(api, ds, lots, o);
    finalise(ds);
    return ds;
  };

  // ajoute les valeurs d'un lot aux lignes du dataset
  function range(ds, l, pe) {
    const N = ds.ids.length, vide = (n) => new Float64Array(n).fill(NaN);
    l.forEach((v) => {
      const c = ds.col.get(v.dataElement);
      if (c === undefined || v.period !== pe) return;
      const n = v.value === '' || v.value === null || v.value === undefined ? NaN : Number(v.value);
      if (!Number.isFinite(n)) { ds.nonNum++; return; }
      const k = v.orgUnit + '|' + pe;
      let w = ds._par.get(k);
      if (!w) { w = { ou: v.orgUnit, pe, v: vide(N), o: vide(ds._nOps) }; ds._par.set(k, w); ds.rows.push(w); }
      w.v[c] = (Number.isNaN(w.v[c]) ? 0 : w.v[c]) + n;
      const j = ds.opi.get(v.dataElement + '.' + v.categoryOptionCombo);
      if (j !== undefined) w.o[j] = (Number.isNaN(w.o[j]) ? 0 : w.o[j]) + n;
      ds.nVal++;
    });
  }

  // Lit des lots, 3 à la fois ; les lots en échec sont relus un par un, par petits paquets.
  async function lireLots(api, ds, lots, o) {
    const total = lots.length, t0 = Date.now();
    let fait = 0, reussis = 0, arret = null, echecs = [];
    const lis = async (lot) => range(ds, await DHA.direct.lireLot(api, lot.ids, lot.pe, ds._racine), lot.pe);
    const dit = (t) => {
      if (!o.onProgress) return;
      if (t) { o.onProgress(t); return; }
      const s = fait >= 3 ? Math.round((Date.now() - t0) / fait * (total - fait) / 1000) : 0;
      o.onProgress('Lecture des valeurs saisies : ' + fait + ' sur ' + total + ' (' + ds.nVal.toLocaleString('fr-FR') + ' valeurs lues' + (s ? ', encore ' + (s < 60 ? s + ' s' : Math.ceil(s / 60) + ' min') + ' environ' : '') + ')');
    };
    const stoppe = () => { if (o.stop && o.stop()) arret = arret || new Error('Lecture arrêtée.'); return !!arret; };
    dit();
    const file = lots.slice();
    await Promise.all(Array.from({ length: PARALLELE }, async () => {
      while (file.length && !stoppe()) {
        const lot = file.shift();
        try { await lis(lot); reussis++; }
        catch (e) {
          echecs.push(Object.assign({ message: (e && e.message) || String(e) }, lot));
          if (/HTTP 4|inattendue/.test(echecs[echecs.length - 1].message) || (echecs.length >= 8 && echecs.length > reussis)) arret = new Error('Trop d’erreurs de lecture. ' + lot.pe + ' : ' + echecs[echecs.length - 1].message);
        }
        fait++; dit();
      }
    }));
    if (arret) throw arret;
    const reste = [];
    let k = 0;
    for (const lot of echecs) {
      k++;
      for (let i = 0; i < lot.ids.length; i += 10) {
        const part = { pe: lot.pe, ids: lot.ids.slice(i, i + 10) };
        if (o.stop && o.stop()) { reste.push(Object.assign(part, { message: 'relecture arrêtée' })); continue; }
        dit('Relecture des lectures en échec : ' + k + ' sur ' + echecs.length + ' (' + lot.pe + ')');
        try { await lis(part); } catch (e) { reste.push(Object.assign(part, { message: (e && e.message) || String(e) })); }
      }
    }
    ds.echecs = reste;
    ds.erreurs = reste.map((x) => x.pe + ', éléments ' + (ds.col.get(x.ids[0]) + 1) + ' à ' + (ds.col.get(x.ids[x.ids.length - 1]) + 1) + ' : ' + x.message);
    ds.manque = new Set(reste.flatMap((x) => x.ids.map((id) => x.pe + '|' + ds.col.get(id))));
  }

  // noms, ordre des lignes, puis signalement ; les décisions suivent leur ligne
  function finalise(ds) {
    const N = ds.ids.length, ouM = ds._ou, niv = ds._niv, nd = niv.district;
    const gardees = [...ds.dec].map(([k, d]) => ({ w: ds.rows[Math.floor(k / N)], c: k % N, d }));
    ds.rows.forEach((w) => {
      for (let c = 0; c < N; c++) if (!Number.isNaN(w.v[c])) w.v[c] = Math.round(w.v[c] * 1e6) / 1e6;
      if (w.nom !== undefined) return;
      const u = ouM.get(w.ou);
      let x = u, n = 0;
      while (x && x.level > niv.formation && n++ < 12) x = ouM.get(x.parent && x.parent.id);
      const f = x || u;                       // la formation sanitaire ; le service éventuel est à part
      w.nom = (f && f.name) || w.ou; w.fs = (f && f.id) || w.ou; w.service = f && u && f.id !== u.id ? u.name : '';
      x = u; n = 0;
      while (x && x.level > nd && n++ < 12) x = ouM.get(x.parent && x.parent.id);
      w.dist = x && x.level === nd ? x.name : '';
    });
    ds.rows.sort((a, b) => a.dist.localeCompare(b.dist, 'fr') || a.nom.localeCompare(b.nom, 'fr') || a.service.localeCompare(b.service, 'fr') || a.ou.localeCompare(b.ou) || a.pe.localeCompare(b.pe));
    ds.parOu = new Map();
    const pos = new Map();
    ds.rows.forEach((w, i) => { pos.set(w, i); if (!ds.parOu.has(w.ou)) ds.parOu.set(w.ou, []); ds.parOu.get(w.ou).push(i); });
    ds.dec = new Map(gardees.map((x) => [pos.get(x.w) * N + x.c, x.d]));
    D.signale(ds);
  }

  // Relit seulement les lots en échec ; valeurs et décisions déjà là sont conservées.
  D.relire = async (api, ds, o) => {
    const avant = ds.echecs.length;
    if (!avant) return { relus: 0, restent: 0 };
    await lireLots(api, ds, ds.echecs.slice(), o || {});
    finalise(ds);
    return { relus: avant, restent: ds.echecs.length };
  };

  // lit une référence dans une ligne ; NaN si absente
  const lit = (ds, w, ref) => (ref.includes('.') ? w.o[ds.opi.get(ref)] : w.v[ds.col.get(ref)]);
  // null : non évaluable ; { nj: true } : borne ou côté non renseigné, rien à conclure ; sinon { ok, l, r, manque }
  function evalue(ds, c, valeur) {
    const v = {};
    let n = 0;
    c.refs.forEach((ref) => { const x = valeur(ref); if (!Number.isNaN(x)) { v[ref] = x; n++; } });
    if (!n) return null;
    const pres = (E) => E.refs.some((x) => v[x] !== undefined);
    if (!ds.opt.zero && !/_pair$/.test(c.op)) {
      const absentL = c.L.refs.length && !pres(c.L), absentR = c.R.refs.length && !pres(c.R);
      if (absentL || absentR) {
        const borne = c.op === '<=' || c.op === '<' ? absentR : c.op === '>=' || c.op === '>' ? absentL : true;
        return borne ? { nj: true } : null;
      }
    }
    const l = c.L.fn(v), r = c.R.fn(v);
    let ok;
    if (c.op === 'compulsory_pair') ok = pres(c.L) === pres(c.R);
    else if (c.op === 'exclusive_pair') ok = !(pres(c.L) && pres(c.R));
    else ok = DHA.valueCompare(l, c.op, r);
    return ok === null ? null : { ok, l, r, manque: n < c.refs.length };
  }
  // un élément non lu (lecture en échec) rend le contrôle non évaluable pour la période
  const illisible = (ds, c, w) => ds.manque.size > 0 && c.des.some((d) => ds.manque.has(w.pe + '|' + ds.col.get(d)));

  D.douteuse = (c) => !c.simple && c.nEval >= 30 && c.nKo / c.nEval >= 0.2;
  D.active = (ds, c) => (ds.choix.has(c.code) ? ds.choix.get(c.code) : !D.douteuse(c));

  // (Re)calcule les signalements selon les options et les contrôles retenus.
  D.signale = (ds) => {
    const N = ds.ids.length;
    ds.cells = new Map();
    const marque = (r, c, k, pourquoi) => {
      const key = r * N + c; let x = ds.cells.get(key);
      if (!x) ds.cells.set(key, (x = { key, r, c, ctl: [] }));
      if (!x.ctl.includes(k)) x.ctl.push(k);
      if (pourquoi) (x.suspect || (x.suspect = {}))[k] = pourquoi;
    };
    const ecarts = new Map();                   // ligne -> contrôles non respectés
    ds.ctl.forEach((c, k) => {
      if (c.simple) return;
      c.nEval = 0; c.nKo = 0; c.nNj = 0; c.ex = -1;
      const ko = [];
      ds.rows.forEach((w, r) => {
        if (illisible(ds, c, w)) return;
        const e = evalue(ds, c, (ref) => lit(ds, w, ref));
        if (!e) return;
        if (e.nj) { c.nNj++; return; }
        c.nEval++;
        if (!e.ok) { c.nKo++; ko.push(r); if (c.ex < 0) c.ex = r; }
      });
      if (D.active(ds, c)) ko.forEach((r) => { if (!ecarts.has(r)) ecarts.set(r, []); ecarts.get(r).push(k); });
    });
    const kn = ds.ctl.findIndex((c) => c.code === 'NEGATIF'), kx = ds.ctl.findIndex((c) => c.code === 'EXTREME');
    ds.ctl[kn].nKo = 0; ds.ctl[kx].nKo = 0;
    if (D.active(ds, ds.ctl[kn])) ds.rows.forEach((w, r) => { for (let c = 0; c < N; c++) if (w.v[c] < 0) { marque(r, c, kn); ds.ctl[kn].nKo++; } });
    if (D.active(ds, ds.ctl[kx])) ds.parOu.forEach((li) => {
      if (li.length < EXT.min) return;
      for (let c = 0; c < N; c++) {
        const xs = li.map((i) => ds.rows[i].v[c]).filter((x) => !Number.isNaN(x));
        if (xs.length < EXT.min) continue;
        const m = median(xs), mad = median(xs.map((x) => Math.abs(x - m)));
        if (!mad) continue;
        li.forEach((i) => { const e = Math.abs(ds.rows[i].v[c] - m); if (e >= EXT.ecart && 0.6745 * e / mad > EXT.z) { marque(i, c, kx); ds.ctl[kx].nKo++; } });
      }
    });
    ecarts.forEach((ks, r) => {
      const w = ds.rows[r];
      const cols = ks.map((k) => ds.ctl[k].des.map((d) => ds.col.get(d)).filter((i) => !Number.isNaN(w.v[i])));
      const n = new Map();
      cols.forEach((l) => l.forEach((i) => n.set(i, (n.get(i) || 0) + 1)));
      ks.forEach((k, j) => {
        let vise = cols[j], pourquoi = '';
        if (ds.opt.suspect && vise.length > 1) {
          const bizarres = vise.filter((i) => { const x = ds.cells.get(r * N + i); return x && (x.ctl.includes(kx) || x.ctl.includes(kn)); });
          const communs = vise.filter((i) => n.get(i) > 1);
          if (bizarres.length === 1) { vise = bizarres; pourquoi = 'seule valeur inhabituelle du contrôle'; }
          else if (communs.length === 1) { vise = communs; pourquoi = 'en cause dans ' + n.get(communs[0]) + ' contrôles de cette ligne'; }
        }
        vise.forEach((i) => marque(r, i, k, pourquoi));
      });
    });
    ds.cells.forEach((x) => { x.ctl.sort((a, b) => a - b); x.p = x.ctl.includes(kn) || (x.ctl.includes(kx) && x.ctl.length > 1) ? 1 : x.ctl.some((k) => !ds.ctl[k].simple) ? 2 : 3; });
  };

  // valeur seulement inhabituelle, gardée d'office dans la colonne clean
  D.doffice = (ds, cell) => ds.opt.garderInhabituelles && cell.p === 3;

  // Médiane des valeurs non signalées du même centre, 6 périodes avant et après ; null si moins de 3 valeurs.
  D.medianeCentre = (ds, cell) => {
    const w = ds.rows[cell.r], N = ds.ids.length, p = ds.periodes.indexOf(w.pe);
    const xs = ds.parOu.get(w.ou).filter((i) => i !== cell.r && Math.abs(ds.periodes.indexOf(ds.rows[i].pe) - p) <= 6 && !ds.cells.has(i * N + cell.c)).map((i) => ds.rows[i].v[cell.c]).filter((x) => !Number.isNaN(x));
    if (xs.length < 3) return null;
    const m = median(xs);
    return ds.entier[cell.c] ? Math.round(m) : m;
  };

  D.brut = (ds, cell) => ds.rows[cell.r].v[cell.c];
  // Valeur clean : selon la décision s'il y en a une (même si le contrôle n'est plus appliqué) ; sinon brute si non signalée ou gardée d'office ; sinon vide (NaN).
  D.clean = (ds, r, c) => {
    const k = r * ds.ids.length + c;
    const d = ds.dec.get(k), x = ds.cells.get(k);
    return d ? d.val : !x || D.doffice(ds, x) ? ds.rows[r].v[c] : NaN;
  };
  D.raisons = (ds, cell) => cell.ctl.map((k) => {
    const c = ds.ctl[k], w = ds.rows[cell.r];
    if (c.simple) {
      if (c.code !== 'EXTREME') return c.nom;
      const xs = ds.parOu.get(w.ou).map((i) => ds.rows[i].v[cell.c]).filter((x) => !Number.isNaN(x));
      return c.nom + ' (médiane du centre : ' + DHA.fmtNum(median(xs)) + ')';
    }
    const e = evalue(ds, c, (ref) => lit(ds, w, ref));
    return c.nom + (/_pair$/.test(c.op) ? '' : ' : ' + DHA.fmtNum(e.l) + ' contre ' + DHA.fmtNum(e.r)) + (e.manque ? ' (une valeur absente est comptée zéro)' : '') + (cell.suspect && cell.suspect[k] ? ' [valeur visée : ' + cell.suspect[k] + ']' : '');
  });

  // Contrôles non respectés dans une grande part des lignes : la règle elle-même est peut-être fausse.
  D.douteux = (ds) => ds.ctl.filter(D.douteuse).map((c) => ({ code: c.code, nom: c.nom, part: c.nKo / c.nEval }));

  // Une ligne par contrôle qui a au moins un écart ou un cas non jugeable.
  D.resume = (ds) => {
    const par = new Map();
    ds.cells.forEach((x) => x.ctl.forEach((k) => { if (!par.has(k)) par.set(k, []); par.get(k).push(x); }));
    return ds.ctl.map((c, k) => {
      const l = par.get(k) || [];
      let ex = '';
      const r = c.simple ? (l.length ? l[0].r : -1) : c.ex;
      if (r >= 0) {
        const w = ds.rows[r], cols = c.simple ? [l[0].c] : c.des.map((d) => ds.col.get(d));
        ex = w.nom + ', ' + w.pe + ' : ' + cols.map((i) => ds.noms[i] + ' = ' + (Number.isNaN(w.v[i]) ? 'non renseigné' : DHA.fmtNum(w.v[i]))).join(' ; ');
      }
      return { k, code: c.code, nom: c.nom, simple: !!c.simple, active: D.active(ds, c), douteux: D.douteuse(c), nKo: c.nKo || 0, nEval: c.nEval || 0, nNj: c.nNj || 0,
        part: !c.simple && c.nEval ? c.nKo / c.nEval : null, valeurs: l.length, aDecider: l.filter((x) => !ds.dec.has(x.key) && !D.doffice(ds, x)).length, exemple: ex };
    }).filter((x) => x.nKo || x.nNj).sort((a, b) => b.nKo - a.nKo || a.nom.localeCompare(b.nom, 'fr'));
  };
  // Action sur les valeurs sans décision d'un contrôle. Celles qu'un autre contrôle signale aussi restent à décider.
  D.appliqueRegle = (ds, k, action, o) => {
    const l = [...ds.cells.values()].filter((x) => x.ctl.includes(k) && !ds.dec.has(x.key));
    const seules = l.filter((x) => x.ctl.length === 1);
    return Object.assign(D.applique(ds, seules, action, o), { autres: l.length - seules.length });
  };
  D.choisitRegle = (ds, code, applique) => { ds.choix.set(code, !!applique); D.signale(ds); };

  /* ----- valeurs à vérifier dans les registres, par district ----- */
  // Une ligne par écart. Les valeurs déjà gardées ou corrigées (donc vérifiées) n'y figurent plus. o : { district, ctl, el, sans: codes de contrôles à ignorer }
  D.aVerifier = (ds, o) => {
    o = o || {};
    const N = ds.ids.length, vus = new Set(), out = [];
    const regle = (x) => { const d = ds.dec.get(x); return !!d && (d.action === 'garder' || d.action === 'corriger'); };
    ds.cells.forEach((cell) => {
      const w = ds.rows[cell.r];
      if (o.district && w.dist !== o.district) return;
      if (o.el !== undefined && o.el !== '' && cell.c !== Number(o.el)) return;
      cell.ctl.forEach((k) => {
        if (o.ctl !== undefined && o.ctl !== '' && k !== Number(o.ctl)) return;
        if (o.sans && o.sans.includes(ds.ctl[k].code)) return;
        const c = ds.ctl[k], cle = cell.r + '|' + k + (c.simple ? '|' + cell.c : '');
        if (vus.has(cle)) return;
        vus.add(cle);
        const cols = c.simple ? [cell.c] : c.des.map((d) => ds.col.get(d));
        const visees = cols.filter((i) => { const x = ds.cells.get(cell.r * N + i); return x && x.ctl.includes(k); });
        if (visees.every((i) => regle(cell.r * N + i))) return;
        out.push({ district: w.dist || 'Hors district', centre: w.nom, service: w.service, pe: w.pe, k, controle: c.nom, type: c.code === 'EXTREME' ? 'À confirmer' : 'Incohérence',
          valeurs: cols.map((i) => ds.noms[i] + ' = ' + (Number.isNaN(w.v[i]) ? 'non renseigné' : DHA.fmtNum(w.v[i]))), detail: c.code === 'EXTREME' ? D.raisons(ds, { r: cell.r, c: cell.c, ctl: [k] })[0].replace(/^.*\((.*)\)$/, '$1') : '' });
      });
    });
    return out.sort((a, b) => a.district.localeCompare(b.district, 'fr') || a.centre.localeCompare(b.centre, 'fr') || a.service.localeCompare(b.service, 'fr') || b.pe.localeCompare(a.pe) || (a.type === b.type ? 0 : a.type === 'Incohérence' ? -1 : 1));
  };
  D.rapportCsv = (l) => DHA.toCsv(l, [{ label: 'District', key: 'district' }, { label: 'Centre', key: 'centre' }, { label: 'Service', key: 'service' }, { label: 'Période', key: 'pe' }, { label: 'Type', key: 'type' }, { label: 'Contrôle', key: 'controle' }, { label: 'Valeurs saisies', get: (x) => x.valeurs.join(' ; ') }, { label: 'Repère', key: 'detail' }, { label: 'Valeur du registre', get: () => '' }, { label: 'Observation', get: () => '' }]);
  D.rapportHtml = (ds, l, note) => {
    const e = DHA.synth.esc, nb = (n) => Number(n).toLocaleString('fr-FR'), par = new Map();
    l.forEach((x) => { if (!par.has(x.district)) par.set(x.district, []); par.get(x.district).push(x); });
    const freq = (a) => { const m = new Map(); a.forEach((x) => m.set(x.controle, (m.get(x.controle) || 0) + 1)); return [...m].sort((x, y) => y[1] - x[1])[0]; };
    const liste = [...par].sort((a, b) => b[1].length - a[1].length);
    return ['<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Valeurs à vérifier par district</title><style>body{font:13px/1.45 "Segoe UI",Arial,sans-serif;color:#1f2933;max-width:1150px;margin:0 auto;padding:24px}h1{font-size:21px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 6px}p{margin:4px 0}.m{color:#5b6573}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #d9dee4;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f5f7fa}td.n{text-align:right}td.v{min-width:90px}thead{display:table-header-group}tr{break-inside:avoid}@media print{body{padding:0;max-width:none}section{break-before:page}}</style></head><body>',
      `<h1>Valeurs à vérifier par district</h1><p class="m">${e(ds.formNom)}, ${e(ds.periodes[0])} à ${e(ds.periodes[ds.periodes.length - 1])}. Valeurs lues dans DHIS2 le ${e(new Date(ds.lu).toLocaleDateString('fr-FR'))}.${note ? ' ' + e(note) : ''}</p>`,
      `<p>${nb(l.length)} écart(s) dans ${par.size} district(s). Comparer chaque valeur au registre, corriger dans DHIS2 si besoin, puis noter la valeur du registre. « Incohérence » : deux valeurs se contredisent ou une valeur est impossible. « À confirmer » : valeur inhabituelle pour ce centre, qui peut être exacte.</p>`,
      ds.erreurs.length ? `<p><b>Rapport incomplet :</b> ${ds.erreurs.length} lecture(s) en échec.</p>` : '',
      `<table><thead><tr><th>District</th><th>Écarts</th><th>Dont incohérences</th><th>Centres concernés</th><th>Contrôle le plus fréquent</th></tr></thead><tbody>${liste.map(([d, a]) => { const f = freq(a); return `<tr><td>${e(d)}</td><td class="n">${nb(a.length)}</td><td class="n">${nb(a.filter((x) => x.type === 'Incohérence').length)}</td><td class="n">${nb(new Set(a.map((x) => x.centre)).size)}</td><td>${e(f[0])} (${nb(f[1])})</td></tr>`; }).join('')}</tbody></table>`]
      .concat([...par].map(([d, a]) => `<section><h2>${e(d)} : ${nb(a.length)} écart(s)</h2><table><thead><tr><th>Centre</th><th>Période</th><th>Type</th><th>Contrôle</th><th>Valeurs saisies</th><th>Valeur du registre</th><th>Observation</th></tr></thead><tbody>${a.map((x) => `<tr><td>${e(x.centre)}${x.service ? `<br><span class="m">${e(x.service)}</span>` : ''}</td><td>${e(x.pe)}</td><td>${e(x.type)}</td><td>${e(x.controle)}</td><td>${x.valeurs.map(e).join('<br>')}${x.detail ? `<br><span class="m">${e(x.detail)}</span>` : ''}</td><td class="v"></td><td class="v"></td></tr>`).join('')}</tbody></table></section>`), '</body></html>');
  };

  // Applique une action à des cellules signalées. Renvoie { faits, refus }.
  D.applique = (ds, cells, action, o) => {
    o = o || {};
    const motif = String(o.motif || '').trim(), quand = new Date().toISOString();
    if (action !== ANNULER && !ACTIONS[action]) throw new Error('Choisir une action.');
    let val = NaN;
    if (action === 'corriger') {
      const t = String(o.valeur === undefined || o.valeur === null ? '' : o.valeur).trim().replace(',', '.');
      val = t === '' ? NaN : Number(t);
      if (!Number.isFinite(val)) throw new Error('Saisir la valeur corrigée.');
      if (!motif) throw new Error('Indiquer le motif de la correction (par exemple : vérifié dans le registre).');
    }
    let faits = 0, refus = 0;
    cells.forEach((cell) => {
      const avant = ds.dec.get(cell.key), brut = D.brut(ds, cell);
      if (action === ANNULER) { if (!avant) return; ds.dec.delete(cell.key); }
      else {
        const v = action === 'garder' ? brut : action === 'vider' ? NaN : action === 'corriger' ? val : D.medianeCentre(ds, cell);
        if (v === null) { refus++; return; }
        ds.dec.set(cell.key, { action, val: v, motif, qui: ds.qui, quand });
      }
      const w = ds.rows[cell.r];
      ds.journal.push({ quand, qui: ds.qui, district: w.dist, centre: w.nom, service: w.service, ou: w.ou, pe: w.pe, element: ds.noms[cell.c], de: ds.ids[cell.c], regles: cell.ctl.map((k) => ds.ctl[k].code + ' ' + ds.ctl[k].nom).join(' | '), brut,
        avant: avant ? txt(avant.val) : 'à décider', action: action === ANNULER ? 'Décision annulée' : ACTIONS[action], apres: action === ANNULER ? 'à décider' : txt(ds.dec.get(cell.key).val), motif });
      faits++;
    });
    return { faits, refus };
  };
  const txt = (v) => (Number.isNaN(v) ? 'vide' : String(v));

  D.bilan = (ds) => {
    const b = { signalees: ds.cells.size, garder: 0, vider: 0, mediane: 0, corriger: 0, doffice: 0, decidees: 0, aDecider: 0, priorite: { 1: 0, 2: 0, 3: 0 } };
    ds.dec.forEach((d) => { b[d.action]++; b.decidees++; });
    ds.cells.forEach((x) => { if (ds.dec.has(x.key)) return; if (D.doffice(ds, x)) b.doffice++; else { b.aDecider++; b.priorite[x.p]++; } });
    return b;
  };
  // Écarts qui subsistent entre valeurs clean (valeurs gardées, corrigées ou estimées). Une valeur vidée n'est pas comparée.
  D.verifie = (ds) => {
    const out = [];
    ds.ctl.forEach((c) => {
      if (c.simple || !D.active(ds, c)) return;
      let n = 0;
      ds.rows.forEach((w, r) => {
        if (illisible(ds, c, w)) return;
        let saute = false;
        c.des.forEach((d) => { const i = ds.col.get(d); if (!Number.isNaN(w.v[i])) { const x = D.clean(ds, r, i); if (Number.isNaN(x) || (x !== w.v[i] && c.refs.some((y) => y.startsWith(d + '.')))) saute = true; } });
        if (saute) return;
        const e = evalue(ds, c, (ref) => (ref.includes('.') ? lit(ds, w, ref) : D.clean(ds, r, ds.col.get(ref))));
        if (e && !e.nj && !e.ok) n++;
      });
      if (n) out.push({ nom: c.nom, n });
    });
    return out;
  };

  /* ----- exports ----- */
  D.colonnes = (ds) => ds.ids.map((id, c) => (slug(ds.noms[c]) || 'element') + '_' + id);
  const q = (v) => { const s = v === null || v === undefined || Number.isNaN(v) ? '' : String(v); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  // mode : 'complet' (brut, flag, clean) ou 'clean'. Renvoie des morceaux de texte, à assembler dans un Blob.
  D.toCsv = (ds, mode) => {
    const N = ds.ids.length, noms = D.colonnes(ds), complet = mode === 'complet';
    const tete = ['district', 'centre', 'centre_id', 'service', 'unite_id', 'periode'].concat(complet ? noms.flatMap((n) => [n + '__brut', n + '__flag', n + '__clean']) : noms, ['valeurs_a_decider']);
    const parts = ['\ufeff' + tete.join(';') + '\r\n'];
    let buf = [];
    ds.rows.forEach((w, r) => {
      const l = [q(w.dist), q(w.nom), w.fs, q(w.service), w.ou, w.pe];
      let ad = 0;
      for (let c = 0; c < N; c++) {
        const k = r * N + c, cell = ds.cells.get(k);
        if (cell && !ds.dec.has(k) && !D.doffice(ds, cell)) ad++;
        if (complet) l.push(q(w.v[c]), cell ? cell.ctl.map((i) => ds.ctl[i].code).join('|') : '');
        l.push(q(D.clean(ds, r, c)));
      }
      l.push(ad);
      buf.push(l.join(';') + '\r\n');
      if (buf.length >= 2000) { parts.push(buf.join('')); buf = []; }
    });
    parts.push(buf.join(''));
    return parts;
  };
  D.journalCsv = (ds) => DHA.toCsv(ds.journal, [
    { label: 'Date et heure', key: 'quand' }, { label: 'Par', key: 'qui' }, { label: 'District', key: 'district' }, { label: 'Centre', key: 'centre' }, { label: 'Service', key: 'service' }, { label: "Identifiant de l'unité de saisie", key: 'ou' }, { label: 'Période', key: 'pe' },
    { label: 'Élément', key: 'element' }, { label: "Identifiant de l'élément", key: 'de' }, { label: 'Contrôles', key: 'regles' }, { label: 'Valeur brute', key: 'brut' }, { label: 'Clean avant', key: 'avant' }, { label: 'Action', key: 'action' }, { label: 'Clean après', key: 'apres' }, { label: 'Motif', key: 'motif' },
  ]);
  D.dictionnaireCsv = (ds) => {
    const cn = D.colonnes(ds), nb = new Array(ds.ids.length).fill(0), sg = nb.slice();
    ds.rows.forEach((w) => w.v.forEach((x, c) => { if (!Number.isNaN(x)) nb[c]++; }));
    ds.cells.forEach((x) => sg[x.c]++);
    return DHA.toCsv(ds.ids.map((id, c) => ({ t: 'colonne', k: cn[c], n: ds.noms[c], id, nb: nb[c], sg: sg[c] })).concat(ds.ctl.map((c, i) => ({ t: 'code de flag', k: c.code, n: c.nom, id: '', nb: '', sg: [...ds.cells.values()].filter((x) => x.ctl.includes(i)).length }))),
      [{ label: 'Type', key: 't' }, { label: 'Colonne ou code', key: 'k' }, { label: 'Nom', key: 'n' }, { label: 'Identifiant DHIS2', key: 'id' }, { label: 'Valeurs lues', key: 'nb' }, { label: 'Valeurs signalées', key: 'sg' }]);
  };

  // Décisions : sauvegarde et reprise. Une décision n'est reprise que si la valeur brute n'a pas changé et reste signalée.
  D.exporteDecisions = (ds) => ({ type: 'dataset-decisions', form: ds.form, formNom: ds.formNom, options: Object.assign({}, ds.opt), regles: [...ds.choix], decisions: [...ds.dec].map(([k, d]) => { const N = ds.ids.length, c = k % N, w = ds.rows[Math.floor(k / N)]; return { ou: w.ou, pe: w.pe, de: ds.ids[c], brut: Number.isNaN(w.v[c]) ? null : w.v[c], action: d.action, val: Number.isNaN(d.val) ? null : d.val, motif: d.motif, qui: d.qui, quand: d.quand }; }), journal: ds.journal });
  D.importeDecisions = (ds, j) => {
    if (!j || j.type !== 'dataset-decisions' || !Array.isArray(j.decisions)) throw new Error("Ce fichier n'est pas un export de décisions de dataset.");
    if (j.form !== ds.form) throw new Error('Ces décisions portent sur un autre formulaire : ' + (j.formNom || j.form) + '.');
    const li = new Map(ds.rows.map((w, i) => [w.ou + '|' + w.pe, i]));
    let repris = 0, ignores = 0;
    Object.keys(D.OPTIONS).forEach((x) => { if (j.options && typeof j.options[x] === 'boolean') ds.opt[x] = j.options[x]; });
    (Array.isArray(j.regles) ? j.regles : []).forEach((x) => { if (Array.isArray(x) && typeof x[0] === 'string') ds.choix.set(x[0], !!x[1]); });
    D.signale(ds);
    j.decisions.forEach((d) => {
      const r = d && li.get(d.ou + '|' + d.pe), c = d && ds.col.get(d.de);
      const k = r === undefined || c === undefined ? -1 : r * ds.ids.length + c;
      const valOk = d && ACTIONS[d.action] && (d.action === 'vider' ? d.val === null : d.action === 'garder' ? d.val === d.brut : typeof d.val === 'number' && Number.isFinite(d.val));
      if (!valOk || k < 0 || ds.rows[r].v[c] !== d.brut) { ignores++; return; }
      ds.dec.set(k, { action: d.action, val: d.val === null ? NaN : d.val, motif: String(d.motif || ''), qui: String(d.qui || ''), quand: String(d.quand || '') });
      repris++;
    });
    const cle = (x) => [x.quand, x.ou, x.pe, x.de, x.action].join('|'), vus = new Set(ds.journal.map(cle));
    ds.journal = (Array.isArray(j.journal) ? j.journal : []).filter((x) => x && !vus.has(cle(x))).concat(ds.journal).sort((a, b) => String(a.quand).localeCompare(String(b.quand)));
    return { repris, ignores };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
