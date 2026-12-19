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
        const proches = [];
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
        });
        proches.sort((a, b) => b.j - a.j || a.name.localeCompare(b.name, 'fr'));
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
          found: true, statut, constats, proches,
          formulaires: dsets.length, cree: d.created || '', modifie: d.lastUpdated || '', par: (d.lastUpdatedBy && (d.lastUpdatedBy.name || d.lastUpdatedBy.username)) || '',
        });
      });
      return out;
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DHA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
