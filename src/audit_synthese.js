/*
 * Audit des métadonnées DHIS2 - synthèse par élément de données.
 * Calcule, pour une période choisie et sans relire DHIS2, le verdict de chaque élément,
 * la date à partir de laquelle il est utilisable, les districts à exclure et les réponses
 * aux quatre questions. Lecture seule.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA || (g.DHA = {});

  // Seuils du verdict (modifiables).
  const SEUILS = { couvertureOk: 0.9, couvertureMin: 0.5, interrompuMois: 2, violNonUtilisable: 0.1 };
  const THEME = {"LDU7i6hx3rq":"Mortinaissances","Rllv6FgjjQS":"Mortinaissances","vibKxuLKDHM":"Mortalité maternelle","lYTVXhlDfJe":"Aperçu","ZsSk8iBxTNA":"Mortalité maternelle","CuxjtgqZYFI":"Mortalité maternelle","zgIJ7OqzZQ0":"Mortalité maternelle","WJSp9eiJsDE":"Mortalité maternelle","jJGACeLMbGd":"Mortalité maternelle","KQo5nKMh4vs":"Mortalité maternelle","bwmLtGYa9SK":"Mortalité maternelle","Fr4FemhAYpd":"Mortalité maternelle","MEG37j6VL4z":"Accouchement","h51x8VPzLAU":"Accouchement","SQRfN78X0pd":"Accouchement","z7SxG1ZcwHh":"Accouchement","Lm3EzUC0zMm":"Accouchement","sWvc3f030Kn":"Mortalité maternelle","Otwf6t8LriB":"Soins prénatals","HHFGTxlf7kP":"Soins prénatals","wKM1OEHJbtV":"Mortalité néonatale","Z7JUg72gVk3":"Mortalité néonatale","K0Mf1f2y3pE":"Mortalité néonatale","ztd948XeLCg":"Mortalité néonatale","TbeZQ38mTe9":"Mortalité néonatale","hlAp89h75ac":"Mortalité néonatale","Fblkucw2Mq6":"Mortalité néonatale","BHYf78Qiy2k":"Mortalité maternelle","YcBA4RoXef7":"Mortalité maternelle","J3bbj8G4zc1":"Mortalité maternelle","fVBxTu5Dbiz":"Mortalité maternelle","iaCerr904uQ":"Mortalité maternelle","aGD4DzW3k21":"Mortalité maternelle","Xvj8e3Z08bA":"Mortalité néonatale","Pqm3lN6ZzaA":"Mortinaissances","IQj7HxUDcBf":"Mortinaissances","nxpVsaLbnfr":"Planification familiale","jAYzwdW328F":"Planification familiale","aIBevVa75FD":"Planification familiale","bxVOpIRfPp7":"Planification familiale","Byi984dbjO0":"Planification familiale","c1R7RMwf50a":"Planification familiale","D05khEg6MTS":"Planification familiale","EUbpZHFzxIB":"Planification familiale","GiMcj6sbIof":"Planification familiale","gKf5ZQ6lTze":"Planification familiale","hg0SJtijLC5":"Planification familiale","K3AqRq9XCYR":"Planification familiale","lvhGpQpGiYA":"Planification familiale","NMmMnWo3Da9":"Planification familiale","QWQPYK05Qbr":"Planification familiale","RkiWRRJmza3":"Planification familiale","SJYYzbnm07D":"Planification familiale","tFqmdv8phsm":"Planification familiale","VNFBYtpCTV5":"Planification familiale","x1HtNFaUtfg":"Planification familiale","X5H3Gl2g3hf":"Planification familiale","y5gmeIoWYGw":"Planification familiale","y9lmIRfYq4h":"Planification familiale","alQKBXq2qZ2":"Planification familiale","bNQfbqxBn2S":"Planification familiale","Br6ovdx7zp6":"Planification familiale","ca259i38L7P":"Planification familiale","DSNcqHLRbYm":"Planification familiale","fBepaTK5rpN":"Planification familiale","FXngj33WMsQ":"Planification familiale","i6YSEx3GXBb":"Planification familiale","kZBWZ8FD8HY":"Planification familiale","MSEdVih93QV":"Planification familiale","OVTOtDEFJGP":"Planification familiale","p5E0I8unzlb":"Planification familiale","pKeig5HToFg":"Planification familiale","QACZTqmeNkn":"Planification familiale","s9vg92RVGeU":"Planification familiale","v1HLb3cfx3M":"Planification familiale","abItoattF9a":"Planification familiale","DmRjXqDWaIL":"Planification familiale","DoAOZTWbbRm":"Planification familiale","DqtqJ0nIHOA":"Planification familiale","IBTETrqj33V":"Planification familiale","NQBfS1RfLhz":"Planification familiale","oK4H8Ln58mE":"Planification familiale","u3U8nwEgLdJ":"Planification familiale","UXW2htwsZe7":"Planification familiale","vZG69JCgh3v":"Planification familiale","b3VmsML6MLr":"Soins prénatals","x0nuUMoP3YW":"Soins prénatals","yp0MG3LK7Wk":"Soins prénatals","qHcOJpFYXlI":"Soins prénatals","SuAHtB8cwqk":"Soins prénatals","QI6YOuTrKnr":"Soins prénatals","sCfqObokCeB":"Soins prénatals","tUPcOweyw9Z":"Accouchement","cye6MgltaWk":"Accouchement","S5ziJV4JGrd":"Accouchement","pOR1FRjOCqw":"Soins postnatals","uQlwFZdVtZf":"Soins postnatals","bGFivBlBx1U":"Avortement","jIfa0SItnuH":"Avortement","Y94N7qluxnR":"Avortement","nodoR8dofFd":"Nutrition (MAS)","zZxKYztPSv6":"Nutrition (MAS)","Pf7dwTHzxNf":"Nutrition (MAS)","TGLDjs75zsC":"Nutrition (MAS)","r8Tu76io8Kv":"Nutrition (MAS)","LRL072bgGvK":"Nutrition (MAS)","XfbZBSgC2f6":"Nutrition (MAS)","pKKMbySjWEf":"Nutrition (MAS)","UfejlkbTDnc":"Nutrition (MAS)","UsYbGsGigVv":"Nutrition (MAS)","TPH8oPnKy0X":"Nutrition (MAS)","wZ5kc4iwPkg":"Nutrition (MAS)","jYoMk2Br9zX":"Nutrition (MAS)","q320pggTgOz":"Capacités","RvkTsTb83ck":"Capacités","tdVlBrdoUj8":"Capacités","IqVbo2AD1Kd":"Capacités","f4PYAlVHHRI":"Capacités","DhNMBdyxLkz":"Capacités","JYnNnTqjNQJ":"Mortalité néonatale","eu0nsTFGkAz":"Capacités","ruDxkZwmoGe":"Capacités","YxgVTQXIRqB":"Capacités","eZJFKqUw3Kp":"Capacités","wGJCMzajcSi":"Capacités","Oz28iu7c59a":"Capacités","LCGPVTMaZiF":"Capacités","ggvRunNLWL5":"Capacités","DHOrcHnGxWZ":"Soins prénatals","hOMwTFKmYji":"Soins prénatals","EVLP94fQyY6":"Soins prénatals","LySRMjCuU4v":"Soins prénatals","qwyLsmq2JZh":"Soins prénatals","LxVtb7qWoTy":"Soins prénatals"};
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const libMois = (pe) => (pe ? MOIS[+pe.slice(4, 6) - 1] + ' ' + pe.slice(0, 4) : '');
  const idx = (pe) => +pe.slice(0, 4) * 12 + (+pe.slice(4, 6) - 1);
  const apres = (pe) => { let y = +pe.slice(0, 4), m = +pe.slice(4, 6) + 1; if (m > 12) { m = 1; y++; } return y + String(m).padStart(2, '0'); };
  const pct = (x) => Math.round(x * 100) + ' %';
  const nb = (n) => Number(n).toLocaleString('fr-FR');
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERDICTS = { utilisable: 'Utilisable', reserves: 'Avec réserves', non: 'Non utilisable' };

  const S = DHA.synth = { SEUILS, THEME, VERDICTS, libMois, esc };

  // env : { snap, audit (résultat de DHA.aud.audite), viol (DHA.fiab.evalues), res (DHA.fiab.run), niveau ('district' | 'formation') }
  S.theme = (id) => THEME[id] || 'Autres éléments';

  // Contrôles qui portent sur l'élément : règles du dictionnaire et règles de validation de DHIS2.
  S.reglesDe = (id, snap) => {
    const F = DHA.fiab, out = [];
    const codes = (F.EXCEL.elements[id] || []);
    F.CROSS.forEach((r) => { if (r.refs.has(id) || codes.includes(r.id)) out.push({ key: r.id, nom: r.nom, gravite: r.gravite, refs: [...r.refs], dhis: false }); });
    ((snap && snap.data && snap.data.validationRules) || []).forEach((v) => {
      if (!(v.leftSide && v.rightSide)) return;
      const rs = new Set([...F.refsOf(v.leftSide.expression), ...F.refsOf(v.rightSide.expression)]);
      if (rs.has(id)) out.push({ key: 'V:' + v.id, nom: v.name || v.id, gravite: 'nonfiable', refs: [...rs], dhis: true });
    });
    return out;
  };

  const fenetre = (serie, debut, fin) => serie.filter((x) => x.pe >= debut && x.pe <= fin);
  const memo = (env, k, f) => { env._m = env._m || new Map(); if (!env._m.has(k)) env._m.set(k, f()); return env._m.get(k); };

  S.evalue = (id, env, debut, fin) => {
    const A = DHA.aud, audit = env.audit;
    const des = audit.des.get(id);
    const prob = [];
    const q = [{ titre: 'Cet élément existe-t-il en double ?', lignes: [], statut: 'ok' }, { titre: 'Les données arrivent-elles chaque mois, dans tous les districts ?', lignes: [], statut: 'ok' }, { titre: 'Quels centres ne rapportent pas ?', lignes: [], statut: 'ok', listes: {} }, { titre: 'Les valeurs sont-elles logiques ?', lignes: [], statut: 'ok' }];
    const nomDe = (i) => (audit.des.get(i) || {}).name || i;
    if (!des) return { verdict: 'non', depuis: '', exclus: [], raison: 'Identifiant introuvable dans l\u2019instance.', q, theme: S.theme(id) };
    const sr = audit.series.get(id);
    const s = fenetre(sr.serie, debut, fin);
    const moisFen = s.map((x) => x.pe);
    // 1. identité et succession
    const idn = audit.ident.get(id) || { constats: [], proches: [], candidats: [] };
    idn.constats.forEach((c) => {
      if (c.k === 'proche') { q[0].lignes.push(c.txt); return; }
      q[0].lignes.push(c.txt);
      prob.push({ n: c.k === 'orphelin' ? 'non' : 'reserve', txt: c.k === 'orphelin' ? 'Absent de tout formulaire, aucune saisie possible.' : c.k === 'doublon' ? 'Existe en double dans DHIS2.' : c.k === 'code' ? 'Code partagé avec un autre élément.' : c.txt });
    });
    ((idn.proches || []).slice(0, 3).concat(idn.candidats || [])).forEach((p) => {
      const o = audit.series.get(p.id); if (!o) return;
      const c = A.compareSeries({ id, serie: s }, { id: p.id, name: p.name, serie: fenetre(o.serie, debut, fin) });
      if (!c) return;
      if (c.type === 'parallele') { q[0].lignes.push('Saisi en parallèle avec « ' + p.name + ' » pendant ' + c.chev + ' mois : risque de double comptage.'); prob.push({ n: 'reserve', txt: 'Saisi en parallèle avec « ' + p.name + ' » (' + c.chev + ' mois).' }); }
      else if (c.apres.id === id) { q[0].lignes.push('Reprend la suite de « ' + p.name + ' », arrêté en ' + libMois(c.fin) + '. Les deux séries se raccordent.'); prob.push({ n: 'reserve', txt: 'Série à raccorder avec « ' + p.name + ' ».' }); }
      else { q[0].lignes.push('Remplacé par « ' + p.name + ' » à partir de ' + libMois(c.debut) + '.'); prob.push({ n: 'reserve', txt: 'Remplacé par « ' + p.name + ' » en ' + libMois(c.debut) + '.' }); }
    });
    if (!q[0].lignes.length) q[0].lignes.push('Aucun doublon trouvé.');
    q[0].statut = prob.some((p) => p.n === 'non') ? 'alerte' : prob.length ? 'attention' : 'ok';
    // 2. disponibilité
    const avec = s.filter((x) => x.count > 0);
    let depuis = '', exclus = [];
    const p2 = prob.length;
    if (!avec.length) { q[1].lignes.push('Aucune valeur sur la période.'); prob.push({ n: 'non', txt: 'Aucune valeur sur la période.' }); }
    else {
      const first = avec[0].pe, last = avec[avec.length - 1].pe;
      q[1].lignes.push('Première valeur : ' + libMois(first) + ' ; dernière : ' + libMois(last) + '.');
      if (idx(fin) - idx(last) >= SEUILS.interrompuMois) { const t = 'Plus aucune valeur depuis ' + libMois(apres(last)) + '.'; q[1].lignes.push(t); prob.push({ n: 'non', txt: t }); }
      const trous = s.filter((x) => x.count === 0 && x.pe > first && x.pe < last).map((x) => libMois(x.pe));
      if (trous.length) { const t = trous.length + ' mois sans aucune valeur : ' + trous.slice(0, 6).join(', ') + (trous.length > 6 ? '…' : '') + '.'; q[1].lignes.push(t); prob.push({ n: 'reserve', txt: t }); }
      const rec = s.slice(-12), att = rec.reduce((a, x) => a + x.expected, 0), cnt = rec.reduce((a, x) => a + x.count, 0);
      if (att) {
        const f = cnt / att;
        q[1].lignes.push(pct(f) + ' des centres attendus renseignent cet élément (12 derniers mois de la période).');
        if (f < SEUILS.couvertureMin) prob.push({ n: 'non', txt: 'Renseigné par ' + pct(f) + ' des centres attendus.' });
        else if (f < SEUILS.couvertureOk) prob.push({ n: 'reserve', txt: 'Renseigné par ' + pct(f) + ' des centres attendus.' });
      }
      let i = s.length - 1;
      while (i >= 0 && s[i].count > 0 && (!s[i].expected || s[i].count / s[i].expected >= SEUILS.couvertureMin)) i--;
      depuis = i < s.length - 1 ? s[i + 1].pe : '';
      if (depuis && depuis > debut) { q[1].lignes.push('Utilisable à partir de ' + libMois(depuis) + '.'); prob.push({ n: 'reserve', txt: 'Utilisable à partir de ' + libMois(depuis) + '.' }); }
      const rup = A.rupture(s);
      if (rup) { const t = 'Rupture de la série en ' + libMois(rup.pe) + ' (valeurs × ' + (Math.round(rup.ratio * 100) / 100).toLocaleString('fr-FR') + ') : changement de formulaire ou de définition ?'; q[1].lignes.push(t); prob.push({ n: 'reserve', txt: 'Rupture de la série en ' + libMois(rup.pe) + '.' }); }
    }
    // districts sans aucune valeur sur la période
    const parPe = audit.comptes.get(id) || new Map();
    const vus = new Set();
    moisFen.forEach((pe) => { (parPe.get(pe) || new Map()).forEach((v, d) => { if (v > 0) vus.add(d); }); });
    exclus = [...sr.att.keys()].filter((d) => !vus.has(d)).map((d) => audit.noms.get(d) || (audit.ctx.ou.get(d) || {}).name || d).sort((a, b) => a.localeCompare(b, 'fr'));
    if (avec.length && exclus.length) { q[1].lignes.push('Aucune valeur dans ' + exclus.length + ' district(s) : ' + exclus.slice(0, 8).join(', ') + (exclus.length > 8 ? '…' : '') + '.'); prob.push({ n: exclus.length / Math.max(1, sr.att.size) > 0.5 ? 'non' : 'reserve', txt: 'Aucune valeur dans ' + exclus.slice(0, 3).join(', ') + (exclus.length > 3 ? ' et ' + (exclus.length - 3) + ' autre(s)' : '') + '.' }); }
    q[1].statut = prob.slice(p2).some((p) => p.n === 'non') ? 'alerte' : prob.length > p2 ? 'attention' : 'ok';
    if (!q[1].lignes.length) q[1].lignes.push('Aucune donnée lue.');
    // 3. centres
    const ds = sr.formulaire.principal;
    const attendues = ds ? (audit.ctx.attendues.get(ds) || []) : [];
    const recus = ds ? audit.rapports.get(ds) : null;
    if (!ds) { q[2].lignes.push('Élément absent de tout formulaire.'); q[2].statut = 'nm'; }
    else if (!recus) { q[2].lignes.push('Complétude du formulaire non mesurée' + ((audit.completude.get(ds) || {}).erreur ? ' : ' + audit.completude.get(ds).erreur : '.')); q[2].statut = 'nm'; }
    else {
      const c = memo(env, 'c|' + ds + '|' + debut + '|' + fin, () => A.completudeFormations(attendues, recus.filter((x) => x.pe >= debut && x.pe <= fin), moisFen));
      const nomDs = (audit.ctx.dsets.get(ds) || {}).name || ds;
      const dist = (o) => (audit.ctx.district(audit.ctx.ou.get(o.id)) || {}).name || '';
      q[2].lignes.push(nomDs + ' : ' + nb(c.attendues) + ' centres attendus, ' + pct(c.taux || 0) + ' des rapports reçus.');
      q[2].statut = A.statutCompletude(c.taux, { ok: SEUILS.couvertureOk, attention: 0.8 }) === 'ok' ? 'ok' : A.statutCompletude(c.taux, { ok: SEUILS.couvertureOk, attention: 0.8 });
      q[2].listes = { formulaire: nomDs, ds, silencieuses: c.silencieuses.map((o) => ({ id: o.id, name: o.name, district: dist(o) })), irregulieres: c.irregulieres.map((o) => ({ id: o.id, name: o.name, district: dist(o), n: o.n })), mois: moisFen.length };
    }
    // 4. valeurs logiques
    const regles = S.reglesDe(id, env.snap);
    const unite = env.niveau === 'formation' ? 'centres-mois' : 'districts-mois';
    const p4 = prob.length;
    if (!env.viol) { q[3].lignes.push('Contrôles non évalués.'); q[3].statut = 'nm'; }
    else {
      let evalues = 0;
      regles.forEach((r) => {
        const v = env.viol[r.key];
        if (!v) return;
        if (v.erreur) { q[3].lignes.push(r.nom + ' : contrôle impossible (' + v.erreur + ').'); return; }
        evalues++;
        const rows = v.rows.filter((x) => x.pe >= debut && x.pe <= fin);
        const comp = Object.keys(v.byPe || {}).filter((k) => k >= debut && k <= fin).reduce((a, k) => a + v.byPe[k], 0);
        const autres = r.refs.filter((x) => x !== id).map(nomDe);
        const comparé = autres.length ? ' (comparé à : ' + autres.slice(0, 3).join(' ; ') + (autres.length > 3 ? '…' : '') + ')' : '';
        if (!rows.length) { q[3].lignes.push(r.nom + ' : respecté' + (comp ? ' sur ' + nb(comp) + ' ' + unite : '') + '.'); return; }
        const pire = rows.slice().sort((a, b) => (b.l - b.r) - (a.l - a.r))[0];
        const rap = comp ? rows.length / comp : 1;
        q[3].lignes.push(r.nom + ' : non respecté dans ' + nb(rows.length) + ' ' + unite + (comp ? ' sur ' + nb(comp) : '') + comparé + '. Écart le plus grand : ' + nb(Math.round(pire.l * 100) / 100) + ' contre ' + nb(Math.round(pire.r * 100) / 100) + ' (' + pire.ouName + ', ' + libMois(pire.pe) + ').');
        prob.push({ n: r.gravite === 'nonfiable' && rap >= SEUILS.violNonUtilisable ? 'non' : 'reserve', txt: r.nom + ' non respecté dans ' + pct(rap) + ' des ' + unite + '.' });
      });
      if (!regles.length) q[3].lignes.push('Aucun contrôle de cohérence ne porte sur cet élément.');
      else if (!evalues && !q[3].lignes.length) q[3].lignes.push('Contrôles non évalués.');
      q[3].statut = prob.slice(p4).some((p) => p.n === 'non') ? 'alerte' : prob.length > p4 ? 'attention' : 'ok';
    }
    const ligne = env.res && env.res.rows.find((r) => r.id === id);
    if (ligne && ligne.manuelles.length) q[3].lignes.push('À vérifier à la main : ' + ligne.manuelles.join(' ; ') + '.');
    // verdict
    const tri = prob.slice().sort((a, b) => (a.n === 'non' ? 0 : 1) - (b.n === 'non' ? 0 : 1));
    const verdict = prob.some((p) => p.n === 'non') ? 'non' : prob.length ? 'reserves' : 'utilisable';
    let raison = tri.slice(0, 2).map((p) => p.txt).join(' ');
    if (!raison) raison = 'Aucun problème relevé.';
    return { verdict, depuis, exclus, raison, q, theme: S.theme(id), nProblemes: prob.length };
  };

  /* ----- à la demande, au niveau des centres (lecture seule) ----- */

  // Centres-mois qui violent les contrôles qui portent sur l'élément.
  S.centresMois = async (api, env, id, debut, fin, onProgress) => {
    const A = DHA.aud, F = DHA.fiab, audit = env.audit, cfg = audit.cfg;
    const regles = S.reglesDe(id, env.snap);
    const defs = [];
    regles.forEach((r) => {
      if (!r.dhis) { const c = F.CROSS.find((x) => x.id === r.key); if (c) defs.push({ nom: r.nom, g: c.g, op: c.op, d: c.d, nrefs: c.refs.size }); }
      else { const v = ((env.snap.data.validationRules) || []).find((x) => 'V:' + x.id === r.key); if (v) defs.push({ nom: r.nom, g: v.leftSide.expression, op: DHA.dhisOp(v.operator), d: v.rightSide.expression, nrefs: r.refs.length }); }
    });
    const mois = A.mois(debut, fin);
    const nU = [...audit.ctx.ou.values()].filter((o) => o.level === cfg.niveaux.formation).length || 2000;
    const out = [];
    for (let k = 0; k < defs.length; k++) {
      const d = defs[k];
      if (onProgress) onProgress('Contrôle ' + (k + 1) + ' sur ' + defs.length + ' : ' + d.nom);
      const par = Math.max(1, Math.floor(40000 / (nU * Math.max(1, d.nrefs))));
      for (let i = 0; i < mois.length; i += par) {
        const x = await DHA.evalValueRule(api, { gauche: d.g, op: d.op, droite: d.d, periodes: mois.slice(i, i + par).join(' '), ou: 'LEVEL-' + cfg.niveaux.formation }, { cap: 1000000 });
        x.rows.forEach((r) => { const o = audit.ctx.ou.get(r.ou); out.push({ regle: d.nom, centre: r.ouName, district: (o && (audit.ctx.district(o) || {}).name) || '', pe: r.pe, l: r.l, r: r.r, ecart: r.l - r.r }); });
      }
    }
    return out.sort((a, b) => b.ecart - a.ecart);
  };

  // Centres qui ont envoyé le rapport du formulaire sans renseigner l'élément.
  S.centresElement = async (api, env, id, debut, fin, onProgress) => {
    const A = DHA.aud, audit = env.audit, cfg = audit.cfg;
    const sr = audit.series.get(id); const ds = sr && sr.formulaire.principal;
    if (!ds || !audit.rapports.get(ds)) return [];
    const mois = A.mois(debut, fin);
    const att = audit.ctx.attendues.get(ds) || [];
    const rap = new Map();
    audit.rapports.get(ds).forEach((x) => { if (x.v > 0 && x.pe >= debut && x.pe <= fin) { if (!rap.has(x.ou)) rap.set(x.ou, new Set()); rap.get(x.ou).add(x.pe); } });
    const ren = new Map();
    const par = Math.max(1, Math.floor(40000 / Math.max(1, att.length)));
    for (let i = 0; i < mois.length; i += par) {
      if (onProgress) onProgress('Lecture par centre : mois ' + (i + 1) + ' à ' + Math.min(mois.length, i + par));
      const res = await api('analytics.json?dimension=dx:' + id + '&dimension=pe:' + mois.slice(i, i + par).join(';') + '&dimension=ou:LEVEL-' + cfg.niveaux.formation + '&aggregationType=COUNT&skipMeta=true&skipRounding=true');
      const H = (res.headers || []).map((h) => h.name), ix = { pe: H.indexOf('pe'), ou: H.indexOf('ou'), v: H.indexOf('value') };
      (res.rows || []).forEach((r) => { if (Number(r[ix.v]) > 0) { if (!ren.has(r[ix.ou])) ren.set(r[ix.ou], new Set()); ren.get(r[ix.ou]).add(r[ix.pe]); } });
    }
    const out = [];
    att.forEach((o) => {
      const r = rap.get(o.id) || new Set(), e = ren.get(o.id) || new Set();
      if (!r.size) return;
      const manque = [...r].filter((p) => !e.has(p)).length;
      if (manque) out.push({ centre: o.name, district: (audit.ctx.district(o) || {}).name || '', rapports: r.size, renseignes: r.size - manque, manque });
    });
    return out.sort((a, b) => b.manque - a.manque || a.centre.localeCompare(b.centre, 'fr'));
  };

  /* ----- exports ----- */

  S.toutes = (env, debut, fin) => env.ids.map((id) => Object.assign({ id, name: (env.audit.des.get(id) || {}).name || (DHA.fiab.EXCEL.noms[id] || id) }, S.evalue(id, env, debut, fin)));

  S.toCsv = (lignes) => DHA.toCsv(lignes, [
    { label: 'Thème', key: 'theme' }, { label: 'Élément', key: 'name' }, { label: 'Identifiant', key: 'id' },
    { label: 'Verdict', get: (r) => VERDICTS[r.verdict] }, { label: 'Utilisable à partir de', get: (r) => (r.depuis ? libMois(r.depuis) : '') },
    { label: 'Districts à exclure', get: (r) => r.exclus.join(' ; ') }, { label: 'Raison', key: 'raison' },
    { label: 'Doublon', get: (r) => r.q[0].lignes.join(' | ') }, { label: 'Disponibilité', get: (r) => r.q[1].lignes.join(' | ') },
    { label: 'Centres', get: (r) => r.q[2].lignes.join(' | ') }, { label: 'Valeurs', get: (r) => r.q[3].lignes.join(' | ') },
  ]);

  S.toHtml = (env, debut, fin, ctx, charges) => {
    if (env.audit.vide) return '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Audit des éléments</title></head><body style="font:14px Segoe UI,Arial,sans-serif;max-width:800px;margin:30px auto"><h1>Audit des éléments de données</h1><p>DHIS2 n\u2019a renvoyé aucune valeur pour ces éléments sur la période : aucun verdict n\u2019est donné.</p><ul>' + (env.audit.diag || []).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></body></html>';
    const lignes = S.toutes(env, debut, fin);
    charges = charges || {};
    const n = (v) => lignes.filter((l) => l.verdict === v).length;
    const tot = lignes.length || 1;
    const themes = [...new Set(lignes.map((l) => l.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
    const tab = (cols, rows) => `<table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    const detail = (l) => {
      const ch = charges[l.id] || {};
      const lst = l.q[2].listes || {};
      const q3 = l.q[2].lignes.map((t) => `<p>${esc(t)}</p>`).join('')
        + (lst.silencieuses && lst.silencieuses.length ? `<details><summary>${lst.silencieuses.length} centre(s) sans aucun rapport</summary>${tab(['Centre', 'District'], lst.silencieuses.map((o) => [o.name, o.district]))}</details>` : '')
        + (lst.irregulieres && lst.irregulieres.length ? `<details><summary>${lst.irregulieres.length} centre(s) irréguliers</summary>${tab(['Centre', 'District', 'Mois rapportés'], lst.irregulieres.map((o) => [o.name, o.district, o.n + ' sur ' + lst.mois]))}</details>` : '')
        + (ch.centresElement ? `<details><summary>${ch.centresElement.length} centre(s) ont envoyé le rapport sans renseigner cet élément</summary>${tab(['Centre', 'District', 'Mois renseignés'], ch.centresElement.map((o) => [o.centre, o.district, o.renseignes + ' sur ' + o.rapports]))}</details>` : '');
      const q4 = l.q[3].lignes.map((t) => `<p>${esc(t)}</p>`).join('')
        + (ch.centresMois ? `<details><summary>${nb(ch.centresMois.length)} centres-mois en écart</summary>${tab(['Contrôle', 'Centre', 'District', 'Mois', 'Valeur', 'Comparée à', 'Écart'], ch.centresMois.map((o) => [o.regle, o.centre, o.district, libMois(o.pe), nb(o.l), nb(o.r), '+' + nb(o.ecart)]))}</details>` : '');
      return `<details class="el"><summary><span class="nom">${esc(l.name)}<span class="id">${esc(l.id)}</span></span><span class="v ${l.verdict}">${VERDICTS[l.verdict]}</span><span>${l.depuis ? esc(libMois(l.depuis)) : (l.verdict === 'non' ? '—' : 'Début de la période')}</span><span class="m">${esc(l.exclus.slice(0, 3).join(', ') + (l.exclus.length > 3 ? ' +' + (l.exclus.length - 3) : '') || 'aucun')}</span><span>${esc(l.raison)}</span></summary>
<div class="qa"><div><h4>${esc(l.q[0].titre)}</h4>${l.q[0].lignes.map((t) => `<p>${esc(t)}</p>`).join('')}</div><div><h4>${esc(l.q[1].titre)}</h4>${l.q[1].lignes.map((t) => `<p>${esc(t)}</p>`).join('')}</div><div><h4>${esc(l.q[2].titre)}</h4>${q3}</div><div><h4>${esc(l.q[3].titre)}</h4>${q4}</div></div></details>`;
    };
    const communs = env.res && env.res.communs && env.res.communs.length ? env.res.communs[0] : null;
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiabilité des éléments de données</title><style>
:root{--t:#1f2933;--m:#616e7c;--l:#d9dee4;--bg:#f5f7fa;--ok:#2f6b3f;--re:#8a5a00;--no:#a3262a}*{box-sizing:border-box}body{font:14px/1.5 "Segoe UI",system-ui,Arial,sans-serif;color:var(--t);margin:0}
.page{max-width:1150px;margin:0 auto;padding:28px 32px 60px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:30px 0 4px;padding-bottom:5px;border-bottom:1px solid var(--l)}.meta,.sous,.aide{color:var(--m);font-size:13px}.aide{font-size:12px;margin:0 0 6px}
.synth{display:flex;border:1px solid var(--l);margin:16px 0 6px}.synth div{flex:1;padding:12px 16px;border-right:1px solid var(--l)}.synth div:last-child{border:0}.synth b{display:block;font-size:26px;font-weight:600}.synth span{color:var(--m);font-size:13px}
.barre{display:flex;height:8px;margin-bottom:6px}.barre i{display:block}
.entete,details.el>summary{display:grid;grid-template-columns:2.4fr 1.1fr 1.1fr .9fr 3fr;gap:12px;padding:8px 10px;align-items:start}.entete{background:var(--bg);font-weight:600;font-size:13px;border-bottom:1px solid var(--l)}
.groupe{background:var(--bg);color:var(--m);font-size:12px;text-transform:uppercase;letter-spacing:.03em;font-weight:600;padding:5px 10px;border-bottom:1px solid var(--l)}
details.el{border-bottom:1px solid var(--l)}details.el>summary{cursor:pointer;list-style:none;font-size:13px}details.el>summary::-webkit-details-marker{display:none}details.el>summary .nom::before{content:'\\25B8';display:inline-block;width:14px;color:var(--m)}details.el[open]>summary .nom::before{content:'\\25BE'}details.el>summary:hover,details.el[open]>summary{background:#fafbfc}
.nom{display:block}.id{display:block;font:11px Consolas,monospace;color:var(--m)}.m{color:var(--m)}.v{font-weight:600}.v.utilisable{color:var(--ok)}.v.reserves{color:var(--re)}.v.non{color:var(--no)}
.qa{display:grid;grid-template-columns:1fr 1fr;padding:0 10px 14px;background:#fafbfc}.qa>div{padding:10px 14px;border:1px solid var(--l);margin:-1px 0 0 -1px;background:#fff}.qa h4{margin:0 0 3px;font-size:12px;color:var(--m);font-weight:600}.qa p{margin:0 0 3px;font-size:13px}
table{border-collapse:collapse;width:100%;font-size:12px;margin:4px 0}th{background:var(--bg);text-align:left}th,td{border-bottom:1px solid var(--l);padding:5px 8px}details:not(.el){margin:4px 0}details:not(.el)>summary{cursor:pointer}</style></head><body><div class="page">
<h1>Fiabilité des éléments de données</h1>
<div class="meta">${esc(ctx && ctx.instance || '')} · Période : ${esc(libMois(debut))} à ${esc(libMois(fin))} · ${lignes.length} éléments · ${esc(ctx && ctx.date || '')}${env.audit.mode === 'direct' ? ' · Source : valeurs saisies (lecture directe)' : ''}</div>
<div class="synth"><div><b style="color:var(--ok)">${n('utilisable')}</b><span>utilisables</span></div><div><b style="color:var(--re)">${n('reserves')}</b><span>utilisables avec réserves</span></div><div><b style="color:var(--no)">${n('non')}</b><span>non utilisables sur cette période</span></div></div>
<div class="barre"><i style="width:${n('utilisable') / tot * 100}%;background:var(--ok)"></i><i style="width:${n('reserves') / tot * 100}%;background:#d9a441"></i><i style="width:${n('non') / tot * 100}%;background:var(--no)"></i></div>
${env.audit.erreurs.length ? `<p class="aide">Parties non lues : ${esc(env.audit.erreurs.join(' ; '))}</p>` : ''}
<h2>Éléments de données</h2><p class="aide">Cliquer sur un élément pour afficher les réponses aux quatre questions.</p>
<div class="entete"><span>Élément</span><span>Verdict</span><span>Utilisable à partir de</span><span>Districts à exclure</span><span>Raison</span></div>
${themes.map((t) => `<div class="groupe">${esc(t)}</div>${lignes.filter((l) => l.theme === t).sort((a, b) => (a.verdict === 'non' ? 0 : a.verdict === 'reserves' ? 1 : 2) - (b.verdict === 'non' ? 0 : b.verdict === 'reserves' ? 1 : 2) || a.name.localeCompare(b.name, 'fr')).map(detail).join('')}`).join('')}
${communs ? `<h2>Pour l'équipe DHIS2</h2><p>${esc(communs.titre)} : ${communs.n} élément(s). ${esc(communs.texte)}</p>` : ''}
</div></body></html>`;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
