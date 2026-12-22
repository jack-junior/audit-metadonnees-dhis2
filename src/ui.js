/*
 * Audit des métadonnées DHIS2 - interface
 * Partagée entre l'extension (panneau dans DHIS2) et la page hors ligne.
 * Aucune écriture dans DHIS2 : l'interface ne sait que lire.
 */
(function (g) {
  'use strict';
  const DHA = g.DHA;

  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ----------------------------- logo ----------------------------- */
  DHA.logo = function (px) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${px}" height="${px}" aria-hidden="true" style="flex:none"><rect width="128" height="128" rx="26" fill="#1d4f91"/><g stroke="#fff" stroke-width="4.2" stroke-linecap="round"><path d="M64 30L38 64"/><path d="M64 30L90 64"/><path d="M38 64L24 98"/><path d="M38 64L52 98"/><path d="M90 64L76 98"/><path d="M90 64L104 98"/></g><circle cx="64" cy="30" r="11" fill="#fff"/><circle cx="38" cy="64" r="9" fill="#fff"/><circle cx="90" cy="64" r="9" fill="#fff"/><circle cx="24" cy="98" r="7" fill="#fff"/><circle cx="52" cy="98" r="7" fill="#fff"/><circle cx="76" cy="98" r="7" fill="#fff"/><circle cx="104" cy="98" r="8.5" fill="#f2a93b"/></svg>`;
  };

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box}
  .dha{font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2933;background:#fff;height:100%;display:flex;flex-direction:column;min-height:0}
  .hd{display:flex;align-items:center;gap:10px;padding:9px 16px;border-bottom:1px solid #d0d7de;background:#f6f8fa}
  .hd h1{font-size:15px;margin:0;font-weight:600}
  .hd .sub{color:#57606a;font-size:12px}
  .hd .sp{flex:1}
  .tabs{display:flex;gap:2px;padding:0 12px;border-bottom:1px solid #d0d7de;background:#fff}
  .tab{appearance:none;border:0;background:none;padding:9px 13px;font:inherit;color:#57606a;cursor:pointer;border-bottom:2px solid transparent}
  .tab:hover{color:#1f2933}
  .tab.on{color:#1d4f91;border-bottom-color:#1d4f91;font-weight:600}
  .bd{flex:1;overflow:auto;padding:14px 16px;min-height:0}
  .mt{background:none;border:0;color:#0969da;cursor:pointer;padding:0;font-size:12px}.mt:hover{text-decoration:underline}
  .mtp{font-size:12px;background:#f6f8fa;border:1px solid #e5e8eb;border-radius:6px;padding:4px 8px;margin:3px 0;max-width:420px}
  button.b,label.b{appearance:none;border:1px solid #c3ccd5;background:#fff;color:#1f2933;border-radius:6px;padding:5px 11px;font:inherit;cursor:pointer;display:inline-block}
  button.b:hover,label.b:hover{background:#f3f5f7}
  button.p{background:#1d4f91;border-color:#1d4f91;color:#fff}
  button.p:hover{background:#173f74}
  button:disabled{opacity:.5;cursor:not-allowed}
  input[type=text],input[type=search],select,textarea{font:inherit;border:1px solid #c3ccd5;border-radius:6px;padding:5px 8px;background:#fff;color:inherit;max-width:100%}
  input[type=file]{display:none}
  .card{border:1px solid #d0d7de;border-radius:8px;padding:12px 14px;margin-bottom:14px;background:#fff}
  .card h2{font-size:13px;margin:0 0 8px;font-weight:600}
  .muted{color:#57606a}
  .small{font-size:12px}
  .fbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:8px 0}
  .flt{display:flex;flex-direction:column;gap:2px}
  .flt>span{font-size:11px;color:#5b6573}
  .dd{position:relative}
  .dd>summary{list-style:none;cursor:pointer;display:inline-block;background:#1d4f91;color:#fff;border:1px solid #1d4f91;border-radius:6px;padding:6px 12px;font:inherit}
  .dd>summary:hover{background:#173f74}
  .dd>summary::-webkit-details-marker{display:none}
  .dd .menu{position:absolute;right:0;top:calc(100% + 4px);background:#fff;border:1px solid #cfd6de;border-radius:6px;padding:8px;z-index:6;min-width:250px;box-shadow:0 4px 14px rgba(0,0,0,.15);display:flex;flex-direction:column;gap:8px}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}
  .grow{flex:1}
  table{border-collapse:collapse;width:100%}
  th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #e5e8eb;vertical-align:top}
  th{font-weight:600;color:#57606a;font-size:12px;background:#f6f8fa;position:sticky;top:0}
  td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;color:#57606a}
  .badge{display:inline-block;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:600;white-space:nowrap}
  .haute{background:#fde8e6;color:#9d1c12}
  .moyenne{background:#fff1cc;color:#7a4f00}
  .info{background:#eceff3;color:#3d4753}
  .warn{background:#fff8e1;border:1px solid #f0d98a;border-radius:6px;padding:8px 10px;margin:8px 0}
  tr.cdiff th,tr.cdiff td{background:#fff8e1}
  .err{background:#fdecea;border:1px solid #f1b5ae;border-radius:6px;padding:8px 10px;margin:8px 0}
  .ok{background:#eaf5ec;border:1px solid #b6dcbd;border-radius:6px;padding:8px 10px;margin:8px 0}
  .chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .chip{border:1px solid #c3ccd5;border-radius:16px;padding:3px 11px;cursor:pointer;background:#fff;font:inherit;color:inherit}
  .chip.on{background:#1d4f91;color:#fff;border-color:#1d4f91}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
  .kpi{border:1px solid #e1e5e9;border-radius:6px;padding:8px 10px}
  .kpi b{display:block;font-size:18px;font-variant-numeric:tabular-nums}
  .kpi span{color:#57606a;font-size:12px}
  ul.l{margin:4px 0 4px 18px;padding:0}
  pre.f{background:#f6f8fa;border:1px solid #e1e5e9;border-radius:6px;padding:8px;white-space:pre-wrap;word-break:break-word;font-size:12px;margin:4px 0}

  /* constats */
  .split{display:grid;grid-template-columns:290px 1fr;gap:14px;align-items:start}
  .split.nos{grid-template-columns:1fr}
  .split.nos .side{display:none}
  .dot{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none;align-self:center}
  .dot.haute{background:#d92d20}.dot.moyenne{background:#f79009}.dot.info{background:#98a2ae}
  .sh{padding:7px 10px;border-bottom:1px solid #e5e8eb;background:#f6f8fa;font-size:12px}
  @media(max-width:860px){.split{grid-template-columns:1fr}}
  .side{border:1px solid #d0d7de;border-radius:8px;overflow:auto;max-height:calc(100vh - 175px);background:#fff}
  .sg{padding:7px 10px 3px;font-size:11px;font-weight:600;color:#57606a;text-transform:uppercase;letter-spacing:.04em;background:#f6f8fa;border-bottom:1px solid #e5e8eb;border-top:1px solid #e5e8eb}
  .ri{display:flex;gap:8px;width:100%;text-align:left;border:0;border-bottom:1px solid #eef0f2;background:#fff;padding:6px 10px;font:inherit;color:inherit;cursor:pointer;align-items:baseline}
  .ri:hover{background:#f6f8fa}
  .ri.on{background:#e8f0fb}
  .ri .rid{color:#57606a;font-size:11px;width:28px;flex:none}
  .ri .rn{flex:1}
  .ri .rc{font-variant-numeric:tabular-nums;color:#1f2933;font-weight:600}
  .ri.zero .rn,.ri.zero .rc{color:#98a2ae;font-weight:400}

  /* dépendances */
  .dep{display:grid;grid-template-columns:330px 1fr;gap:14px;height:calc(100vh - 150px);min-height:360px}
  .dep.col{grid-template-columns:1fr}
  .dep.col .dlist{display:none}
  .dlist{display:flex;flex-direction:column;min-height:0;border:1px solid #d0d7de;border-radius:8px;padding:10px;background:#fff}
  .dlist .row{margin:4px 0}
  .dlist select{flex:1;min-width:0}
  .listbox{flex:1;overflow:auto;min-height:0;border-top:1px solid #e5e8eb;margin-top:6px}
  .li{display:flex;gap:8px;padding:6px 6px;border-bottom:1px solid #eef0f2;cursor:pointer;align-items:flex-start}
  .li:hover{background:#f6f8fa}
  .li.sel{background:#e8f0fb}
  .li .ln{flex:1;min-width:0;word-break:break-word}
  .li .lm{font-size:11px;color:#57606a}
  .cnt{font-variant-numeric:tabular-nums;font-size:11px;font-weight:600;background:#eceff3;color:#3d4753;border-radius:10px;padding:1px 7px;flex:none}
  .cnt.z{background:#f6f8fa;color:#98a2ae;font-weight:400}
  .cnt.bad{background:#fde8e6;color:#9d1c12}
  .dmain{display:flex;flex-direction:column;min-height:0;min-width:0;border:1px solid #d0d7de;border-radius:8px;background:#fff}
  .dh{padding:10px 14px;border-bottom:1px solid #e5e8eb}
  .dh h2{margin:4px 0 0;font-size:14px;font-weight:600;word-break:break-word}
  .dbody{flex:1;overflow:auto;padding:12px 14px;min-height:0}
  .diag{overflow:auto}
  .diag svg{display:block;margin:0 auto}
  .legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:#57606a}
  .legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
  .empty{color:#57606a;padding:30px;text-align:center}
  `;

  const SEV_LABEL = { haute: 'haute', moyenne: 'moyenne', info: 'info' };
  const PAGE = 100;
  const DPAGE = 80;
  const TABS = [['snap', 'Instantané'], ['rules', 'Règles'], ['find', 'Constats'], ['srch', 'Recherche'], ['dep', 'Dépendances'], ['cmp', 'Comparer'], ['tgt', 'Liste ciblée'], ['fia', 'Audit des éléments'], ['dset', 'Dataset'], ['plan', 'Plan'], ['diff', 'Avant / après'], ['help', 'Aide']];
  const DECISION_TABS = new Set(['plan', 'diff']);
  const KEY = 'dha_settings_v1';
  const NKEY = 'dha_notes_v1';
  const TKEY = 'dha_target_v1';
  const FKEY = 'dha_fiab_v1';
  const DECS = [['garder', 'Garder (doublon de référence)'], ['remplacer', 'Remplacer par celui à garder'], ['supprimer', 'Supprimer'], ['renommer', 'Renommer'], ['manuel', 'Corriger à la main'], ['ignorer', 'Ignorer (accepté tel quel)']];
  const DEC_LABEL = Object.fromEntries(DECS);

  const store = {
    async get(k) {
      try {
        if (g.chrome && g.chrome.storage && g.chrome.storage.local) {
          const r = await g.chrome.storage.local.get(k);
          return r[k];
        }
      } catch (e) { /* repli */ }
      try { return JSON.parse(g.localStorage.getItem(k)); } catch (e) { return undefined; }
    },
    async set(k, v) {
      try {
        if (g.chrome && g.chrome.storage && g.chrome.storage.local) { await g.chrome.storage.local.set({ [k]: v }); return; }
      } catch (e) { /* repli */ }
      try { g.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignoré */ }
    },
  };

  function download(name, text, mime) {
    const b = new Blob(Array.isArray(text) ? text : [text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h');
  const readJson = (file) =>
    new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { try { res(JSON.parse(fr.result)); } catch (e) { rej(new Error("Ce fichier n'est pas un JSON valide.")); } };
      fr.onerror = () => rej(new Error('Lecture du fichier impossible.'));
      fr.readAsText(file);
    });

  const LABELS = {
    indicators: 'Indicateurs', indicatorGroups: "Groupes d'indicateurs", indicatorTypes: "Types d'indicateurs", dataElements: 'Éléments de données', dataElementGroups: "Groupes d'éléments de données", dataSets: 'Formulaires',
    visualizations: 'Visualisations', maps: 'Cartes', eventVisualizations: "Visualisations d'événements", dashboards: 'Tableaux de bord', validationRules: 'Règles de validation', organisationUnitLevels: "Niveaux d'unités d'organisation",
    predictors: 'Prédicteurs', organisationUnitGroups: "Groupes d'unités d'organisation", categories: 'Catégories', programs: 'Programmes', programIndicators: 'Indicateurs de programme', constants: 'Constantes',
    programStages: 'Stages de programme', trackedEntityAttributes: 'Attributs', categoryCombos: 'Combinaisons de catégories', optionSets: "Jeux d'options", organisationUnits: "Unités d'organisation",
  };

  /* ------------------------- schéma de dépendances ------------------------- */

  const TYPE_COLOR = {
    indicateur: '#1d4f91', 'indicateur (formule)': '#1d4f91', 'indicateur de programme': '#1d4f91', 'élément de données': '#2f7d5b', formulaire: '#667085',
    visualisation: '#b54708', "visualisation d'événements": '#b54708', carte: '#7a3fa0', 'règle de validation': '#a32d4d', 'prédicteur': '#0e7490',
    'tableau de bord': '#344054', introuvable: '#b42318', constante: '#667085', programme: '#667085', "groupe d'unités d'organisation": '#667085',
  };
  const CLICKABLE = new Set(['indicateur', 'indicateur (formule)', 'élément de données']);
  const trunc = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

  function diagram(nb, exp, opts) {
    opts = opts || {};
    const NW = 214, NH = 38, GX = 62, GY = 8, LIM = 14, PADX = 14, TOP = 34;
    const cols = [];
    if (nb.up.length) cols.push({ k: 'up', title: 'Dépend de', nodes: nb.up });
    cols.push({ k: 'c', title: 'Sélection', nodes: [nb.center] });
    if (nb.down.length) cols.push({ k: 'down', title: 'Utilisé par', nodes: nb.down });
    if (nb.dashboards.length) cols.push({ k: 'dash', title: 'Tableaux de bord', nodes: nb.dashboards });
    cols.forEach((c) => {
      const tot = c.nodes.length;
      const open = !!exp[c.k];
      c.vis = !opts.all && c.k !== 'c' && tot > LIM && !open ? c.nodes.slice(0, LIM) : c.nodes;
      c.more = !opts.all && c.k !== 'c' && tot > LIM ? (open ? -1 : tot - LIM) : 0; // -1 : bouton « réduire »
      c.rows = c.vis.length + (c.more ? 1 : 0);
    });
    const maxRows = Math.max(...cols.map((c) => c.rows));
    const W = PADX * 2 + cols.length * NW + (cols.length - 1) * GX;
    const H = TOP + maxRows * (NH + GY) + 10;
    const pos = {};
    const keyOf = (c, n) => (c.k === 'down' ? n.t + '|' + n.id : c.k === 'c' ? 'c' : n.id);
    cols.forEach((c, ci) => {
      const x = PADX + ci * (NW + GX);
      const y0 = TOP + ((maxRows - c.rows) * (NH + GY)) / 2;
      c.x = x;
      c.vis.forEach((n, i) => { pos[keyOf(c, n)] = { x, y: y0 + i * (NH + GY) }; });
      c.moreY = y0 + c.vis.length * (NH + GY);
    });
    const out = [];
    // liens
    const edge = (a, b) => {
      if (!a || !b) return;
      const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, xm = (x1 + x2) / 2;
      out.push(`<path d="M${x1} ${y1} C${xm} ${y1} ${xm} ${y2} ${x2} ${y2}" fill="none" stroke="#b8c1cc" stroke-width="1.2"/>`);
    };
    const upCol = cols.find((c) => c.k === 'up');
    const downCol = cols.find((c) => c.k === 'down');
    if (upCol) upCol.vis.forEach((n) => edge(pos[n.id], pos.c));
    if (downCol) downCol.vis.forEach((n) => edge(pos.c, pos[n.t + '|' + n.id]));
    nb.links.forEach(([a, b]) => edge(pos[a], pos[b]));
    // titres de colonnes
    cols.forEach((c) => out.push(`<text x="${c.x}" y="18" font-size="11" font-weight="600" fill="#57606a">${esc(c.title)}${c.k !== 'c' ? ' (' + c.nodes.length + ')' : ''}</text>`));
    // noeuds
    cols.forEach((c) => {
      c.vis.forEach((n) => {
        const p = pos[keyOf(c, n)];
        const col = TYPE_COLOR[n.t] || '#667085';
        const click = CLICKABLE.has(n.t) && n.id !== nb.center.id;
        const center = c.k === 'c';
        out.push(
          `<g ${click ? `data-a="node" data-v="${esc(n.id)}" style="cursor:pointer"` : ''}>` +
            `<title>${esc(n.name)} (${esc(n.t)})${click ? ' - cliquer pour recentrer' : ''}</title>` +
            `<rect x="${p.x}" y="${p.y}" width="${NW}" height="${NH}" rx="5" fill="${n.broken ? '#fdecea' : center ? '#eef3fb' : '#fff'}" stroke="${n.broken ? '#f1b5ae' : center ? col : '#c3ccd5'}" stroke-width="${center ? 2 : 1}"/>` +
            `<rect x="${p.x}" y="${p.y}" width="5" height="${NH}" rx="2" fill="${col}"/>` +
            `<text x="${p.x + 12}" y="${p.y + 16}" font-size="11.5" fill="#1f2933">${esc(trunc(n.name, 31))}</text>` +
            `<text x="${p.x + 12}" y="${p.y + 30}" font-size="10" fill="#57606a">${esc(n.t)}</text>` +
          `</g>`
        );
      });
      if (c.more) {
        const label = c.more > 0 ? `+ ${c.more} autre(s) : afficher` : 'Réduire la liste';
        out.push(
          `<g data-a="exp" data-v="${c.k}" style="cursor:pointer"><rect x="${c.x}" y="${c.moreY}" width="${NW}" height="${NH - 8}" rx="5" fill="#f6f8fa" stroke="#98a2ae" stroke-dasharray="4 3"/>` +
            `<text x="${c.x + NW / 2}" y="${c.moreY + 19}" font-size="11.5" fill="#1d4f91" text-anchor="middle">${esc(label)}</text></g>`
        );
      }
    });
    const types = [...new Set(cols.flatMap((c) => c.vis.map((n) => n.t)))];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui,Segoe UI,Arial,sans-serif" style="max-width:${Math.round(W * 1.25)}px;width:100%;height:auto">${out.join('')}</svg>`;
    return { svg, w: W, h: H, types };
  }

  /* ------------------------------- interface ------------------------------- */

  DHA.mountUI = function (root, opt) {
    opt = opt || {};
    const S = {
      tab: 'snap', snap: null, idx: null, findings: [], stats: [], settings: { disabled: [], allowedPrefixes: [], customRules: [] },
      f: { schemas: true, sev: '', rule: '', type: '', dec: '', form: '', q: '', page: 0, side: false, hideZero: true },
      dep: { kind: 'indicators', q: '', grp: '', use: '', sort: 'nom', page: 0, sel: null, hist: [], collapsed: false, sub: 'schema', exp: {} },
      tgt: { ids: [], rows: null, use: '', q: '', msg: null }, fia: { ids: [], res: null, viol: null, v: '', q: '', msg: null, busy: false, pe: 'LAST_12_MONTHS', ou: 'USER_ORGUNIT_CHILDREN', prog: '', audit: null, debut: '202301', fin: '', nd: '', nf: '', pd: '', pf: '', open: {}, charges: {} }, notes: {}, plan: { sim: null, note: null }, diffNote: null,
      srch: { q: '', type: '', page: 0 }, cmp: { a: '', b: '', res: null, err: null },
      dset: { form: '', debut: '', fin: '', sansNon: true, ds: null, busy: false, stop: false, prog: '', msg: null, ctl: '', el: '', st: 'todo', q: '', page: 0, verif: null },
      prev: null, diff: null, dtype: 'indicators', busy: false, prog: '', msg: null,
    };

    root.innerHTML = '<style>' + CSS + '</style><div class="dha"></div>';
    const box = root.querySelector('.dha');
    const $ = (sel) => box.querySelector(sel);

    /* ------------------------- logique ------------------------- */

    async function saveSettings() { await store.set(KEY, S.settings); }

    S.open = new Set();
    const fmtD = (iso) => { const t = Date.parse(iso || ''); return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('fr-FR'); };
    const ago = (d) => (d === '' ? '' : d < 1 ? "aujourd'hui" : d < 60 ? 'il y a ' + d + ' j' : d < 730 ? 'il y a ' + Math.round(d / 30.4) + ' mois' : 'il y a ' + (Math.round(d / 36.5) / 10).toLocaleString('fr-FR') + ' ans');
    const metaOfId = (id) => { const r = S.idx && S.idx.byId.get(id); const m = r && DHA.metaOf(r.obj); return m && (m.created || m.lastUpdated || m.createdBy || m.lastUpdatedBy) ? m : null; };
    function metaHtml(id) {
      const m = metaOfId(id);
      if (!m) return '';
      const line = (lbl, d, dd, by) => d || by ? `<div><span class="muted">${lbl}</span> ${d ? esc(fmtD(d)) + ' <span class="muted">(' + esc(ago(dd)) + ')</span>' : ''}${by ? ' par <b>' + esc(by) + '</b>' : ''}</div>` : '';
      const acc = (c) => (c === 'r' ? 'lecture' : c === 'w' ? 'écriture' : '');
      const share = (pa) => { if (!/^[rw-]{2}[rw-]{2}/.test(pa || '')) return ''; const md = pa[0] === '-' ? 'aucun accès' : pa[1] === 'w' ? 'lecture et écriture' : 'lecture'; const dd = pa[2] === '-' ? 'aucun accès' : pa[3] === 'w' ? 'lecture et écriture' : 'lecture'; return 'Public : métadonnées ' + md + ', données ' + dd; };
      const noAuthor = (m.created || m.lastUpdated) && !m.createdBy && !m.lastUpdatedBy;
      return `<div class="mtp">${line('Créé le', m.created, m.ageDays, m.createdBy)}${line('Modifié le', m.lastUpdated, m.idleDays, m.lastUpdatedBy)}${m.owner ? `<div><span class="muted">Propriétaire</span> <b>${esc(m.owner)}</b></div>` : ''}${share(m.publicAccess) ? `<div class="muted">${esc(share(m.publicAccess))}</div>` : ''}${noAuthor ? '<div class="muted">Auteurs non lus dans cet instantané : relire DHIS2 pour les obtenir.</div>' : ''}</div>`;
    }
    function metaToggle(key, id) {
      if (!metaOfId(id)) return '';
      const o = S.open.has(key);
      return `<div><button class="mt" data-a="mt" data-v="${esc(key)}" data-id="${esc(id)}">${o ? '▾' : '▸'} Détails</button></div>${o ? metaHtml(id) : ''}`;
    }
    const exMeta = (id) => { const m = metaOfId(id); return m ? { created: fmtD(m.created), updated: fmtD(m.lastUpdated), cby: m.createdBy, uby: m.lastUpdatedBy, owner: m.owner } : { created: '', updated: '', cby: '', uby: '', owner: '' }; };

    function mergeValueFindings() {
      (S.settings.customRules || []).forEach((r) => {
        const res = r.type === 'valeurs' && r.actif !== false && S.valRes[r.id];
        if (!res || res.sig !== valSig(r)) return;
        const fl = DHA.valueFindings(r, res);
        S.findings = S.findings.concat(fl);
        S.stats.push({ id: r.id, nom: r.nom || 'Règle de valeurs', gravite: r.gravite || 'info', n: res.n, custom: true });
      });
      S.findings.sort((a, b) => DHA.SEV_ORDER[a.sev] - DHA.SEV_ORDER[b.sev] || a.rule.localeCompare(b.rule) || String(a.name).localeCompare(String(b.name), 'fr', { numeric: true }));
    }
    const valSig = (r) => [r.gauche, r.op, r.droite, r.periodes, r.ou].join('\u0001');
    async function evalVal(r) {
      const res = await DHA.evalValueRule(opt.api, r);
      res.sig = valSig(r);
      return res;
    }

    function run() {
      if (!S.snap) return;
      const r = DHA.analyze(S.snap, S.settings);
      S.findings = r.findings;
      S.stats = r.stats;
      S.idx = r.idx;
      mergeValueFindings();
      S.f = { sev: '', rule: '', type: '', dec: '', form: '', q: '', page: 0, side: S.f.side, hideZero: S.f.hideZero };
      S.perim = null;
      S.dep.sel = null; S.dep.hist = []; S.dep.exp = {}; S.plan.sim = null; S.diffNote = null; S.tgt.rows = null; S.fia.res = null; S.fia.viol = null; S.fia.audit = null; S.fia.charges = {};
      S.diff = S.prev ? DHA.diff(S.prev, S.snap) : null;
    }

    function setSnapshot(snap, tab) {
      if (!snap || !snap.data || !snap.meta) throw new Error("Ce fichier n'est pas un instantané de cet outil.");
      S.snap = snap;
      run();
      if (tab) S.tab = tab;
      render();
    }

    async function extract() {
      if (!opt.api) return;
      S.busy = true; S.msg = null; S.prog = 'Démarrage'; render();
      try {
        const snap = await DHA.extract(opt.api, opt.baseUrl || '', (k, done, total) => {
          S.prog = `${LABELS[k] || k} : ${done}${total ? ' / ' + total : ''}`;
          const el = $('#prog');
          if (el) el.textContent = S.prog;
        });
        S.busy = false; S.prog = '';
        const bad = Object.keys(snap.meta.failures || {}).length + Object.keys(snap.meta.errors || {}).length;
        S.msg = bad ? { k: 'warn', t: 'Lecture terminée, avec des parties incomplètes (détail ci-dessous).' } : { k: 'ok', t: "Lecture terminée. Aucune modification n'a été apportée à DHIS2." };
        setSnapshot(snap, 'snap');
      } catch (e) {
        S.busy = false; S.prog = '';
        S.msg = { k: 'err', t: 'Lecture interrompue : ' + (e && e.message ? e.message : e) };
        render();
      }
    }

    const nkey = (f) => f.rule + '|' + f.id;
    const decOf = (f) => (S.notes[nkey(f)] || {}).d || '';
    const decOk = (f) => !S.f.dec || (S.f.dec === '_none' ? !decOf(f) : decOf(f) === S.f.dec);

    // constats du formulaire choisi (tous si aucun formulaire)
    function base() {
      if (!S.f.form) return S.findings;
      if (!S.perim || S.perim.id !== S.f.form) S.perim = { id: S.f.form, ids: DHA.perimetreFormulaire(S.snap, S.idx, S.f.form) };
      return S.findings.filter((f) => S.perim.ids.has(f.id));
    }
    const formNom = (id) => ((S.snap.data.dataSets || []).find((d) => d && d.id === id) || {}).name || id;
    const formOptions = (sel) => DHA.listeFormulaires(S.snap).map((d) => `<option value="${esc(d.id)}" ${sel === d.id ? 'selected' : ''}>${esc(d.name)} (${d.n} élément(s))</option>`).join('');
    const formFic = () => (S.f.form ? formNom(S.f.form).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').slice(0, 40) + '_' : '');

    function filtered() {
      const q = S.f.q.trim().toLowerCase();
      return base().filter((f) => (!S.f.sev || f.sev === S.f.sev) && (!S.f.rule || f.rule === S.f.rule) && (!S.f.type || f.type === S.f.type) && decOk(f) && (!q || (f.name + ' ' + f.msg + ' ' + f.id).toLowerCase().includes(q)));
    }

    /* ------------------------- rendu ------------------------- */

    let lastRenderTab = null;
    function render() {
      const oldBd = box.querySelector('.bd');
      const keepTop = oldBd && lastRenderTab === S.tab ? oldBd.scrollTop : 0;
      lastRenderTab = S.tab;
      let body;
      if (S.tab === 'snap') body = vSnap();
      else if (S.tab === 'rules') body = vRules();
      else if (S.tab === 'help') body = vHelp();
      else if (!S.snap) body = vNoSnap();
      else body = S.tab === 'find' ? vFind() : S.tab === 'plan' ? vPlan() : S.tab === 'tgt' ? vTgt() : S.tab === 'fia' ? vFia() : S.tab === 'dset' ? vDset() : S.tab === 'srch' ? vSrch() : S.tab === 'cmp' ? vCmp() : S.tab === 'dep' ? vDep() : vDiff();
      box.innerHTML = `
        <div class="hd">
          ${DHA.logo(26)}
          <h1>Audit des métadonnées DHIS2</h1>
          <span class="sub">Lecture seule</span>
          <span class="sp"></span>
          ${opt.onClose ? '<button class="b" data-a="close">Fermer</button>' : ''}
        </div>
        ${updBanner()}
        <div class="tabs">${TABS.filter(([k]) => S.settings.showDecisions || !DECISION_TABS.has(k)).map(([k, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${l}${k === 'find' && S.snap ? ' (' + S.findings.length.toLocaleString('fr-FR') + ')' : ''}</button>`).join('')}</div>
        <div class="bd" id="bd">${body}</div>`;
      { const nb = box.querySelector('.bd'); if (nb && keepTop) nb.scrollTop = keepTop; }
      if (S.snap && S.tab === 'find') { drawFindSide(); drawFindings(); }
      if (S.snap && S.tab === 'dep') { drawDepRows(); drawDepMain(); }
      if (S.snap && S.tab === 'tgt') drawTgt();
      if (S.snap && S.tab === 'fia') drawFia();
      if (S.snap && S.tab === 'dset') drawDset();
      if (S.snap && S.tab === 'srch') drawSrch();
      if (S.snap && S.tab === 'cmp') drawCmp();
    }

    /* ----- mises à jour de l'extension ----- */
    const verNum = (v) => String(v || '0').split('.').map((x) => parseInt(x, 10) || 0);
    const verGt = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
    function updBanner() {
      const i = S.upd;
      if (!i || S.updHidden) return '';
      const notes = Array.isArray(i.notes) && i.notes.length ? `<ul class="l" style="margin:4px 0 0">${i.notes.slice(0, 6).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
      const auto = i.paquet && opt.ouvrirMaj;
      const link = auto ? '<button class="b p" data-a="updgo">Mettre à jour</button>' : i.download && /^https:\/\//.test(i.download) ? `<a class="b p" href="${esc(i.download)}" target="_blank" rel="noopener">Télécharger la nouvelle version</a>` : '';
      return `<div class="warn" style="margin:8px 12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span><b>Une nouvelle version de l'outil est disponible</b> (${esc(i.version)}, installée : ${esc(DHA.VERSION)}).</span><span class="sp"></span>${link}<button class="b" data-a="updhide">Plus tard</button></div>${notes}${auto ? '<div class="small" style="margin-top:6px">La mise à jour s\'ouvre dans un nouvel onglet : l\'extension remplace elle-même ses fichiers, puis se recharge. Enregistrez votre travail avant de continuer.</div></div>' : `<div class="small" style="margin-top:6px"><b>Pour mettre à jour</b> (compter une minute) :<ol class="l" style="margin:2px 0 0 18px;padding:0"><li>Télécharger le fichier zip de la nouvelle version (bouton ci-dessus) et l'extraire.</li><li>Copier tout son contenu dans le dossier actuel de l'extension, en remplaçant les fichiers existants. Ne pas changer ce dossier de place, sinon vos règles enregistrées ne seront plus retrouvées.</li><li>Ouvrir <span class="mono">chrome://extensions</span> et cliquer sur l'icône d'actualisation de la carte « Audit des métadonnées DHIS2 ».</li><li>Actualiser la page DHIS2.</li></ol></div></div>`}`;
    }
    if (opt.checkUpdate) {
      opt.checkUpdate().then((i) => { if (i && i.version && verGt(i.version, DHA.VERSION)) { S.upd = i; render(); } }).catch(() => {});
    }

    const vNoSnap = () => '<div class="warn">Aucun instantané chargé. Utilisez l\'onglet « Instantané » pour lire DHIS2 ou charger un fichier.</div>';

    function vSnap() {
      const m = S.snap && S.snap.meta;
      const msg = S.msg ? `<div class="${S.msg.k}">${esc(S.msg.t)}</div>` : '';
      let info = '';
      if (m) {
        const fails = Object.entries(m.failures || {}).map(([k, n]) => `<li>${esc(LABELS[k] || k)} : ${n} objet(s) illisible(s) (erreur du serveur)</li>`);
        const errs = Object.entries(m.errors || {}).map(([k, e]) => `<li>${esc(LABELS[k] || k)} : non lu (${esc(e)})</li>`);
        info = `
          <div class="card"><h2>Instantané chargé</h2>
            <table><tbody>
              <tr><th style="width:190px">Date de lecture</th><td>${esc(new Date(m.takenAt).toLocaleString('fr-FR'))}</td></tr>
              <tr><th>Source</th><td>${esc(m.source || 'fichier')}</td></tr>
              <tr><th>Version de DHIS2</th><td>${esc(m.dhis2Version || 'non disponible')}</td></tr>
            </tbody></table>
            <div class="grid" style="margin-top:10px">${Object.entries(m.counts || {}).map(([k, n]) => `<div class="kpi"><b>${n.toLocaleString('fr-FR')}</b><span>${esc(LABELS[k] || k)}</span></div>`).join('')}</div>
            ${fails.length || errs.length ? `<div class="warn"><b>Lecture incomplète</b><ul class="l">${fails.join('')}${errs.join('')}</ul><div class="small">Les constats qui reposent sur ces éléments peuvent être incomplets.</div></div>` : ''}
          </div>`;
      }
      return `
        ${msg}
        <div class="card">
          <h2>Lecture de l'instance</h2>
          ${opt.api
            ? `<p class="muted">Récupère la configuration de DHIS2 : indicateurs, éléments de données, groupes, formulaires, visualisations, cartes et tableaux de bord. Les valeurs de santé ne sont lues que si vous évaluez une règle de valeurs (onglet Règles). L'opération prend quelques minutes.</p>
               <div class="row"><button class="b p" data-a="extract" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Lecture en cours' : 'Lire DHIS2 maintenant'}</button><span id="prog" class="muted">${esc(S.prog)}</span></div>`
            : '<p class="muted">Cette page analyse un fichier d\'instantané enregistré avec l\'extension.</p>'}
        </div>
        <div class="card">
          <h2>Fichier d'instantané</h2>
          <div class="row">
            <button class="b" data-a="save" ${S.snap ? '' : 'disabled'}>Enregistrer l'instantané</button>
            <label class="b">Charger un instantané<input type="file" accept=".json,application/json" data-a="loadfile"></label>
          </div>
          <div class="small muted">Le fichier contient la configuration (noms, formules, relations, dates et auteurs de création et de modification), sans valeurs rapportées.</div>
        </div>
        <div class="card">
          <h2>Affichage et exports</h2>
          <label class="small" style="display:block;margin:4px 0"><input type="checkbox" data-a="pref" data-v="showDecisions" ${S.settings.showDecisions ? 'checked' : ''}> Afficher les outils de décision (colonne Traitement dans Constats, onglets Plan et Avant / après)</label>
          <label class="small" style="display:block;margin:4px 0"><input type="checkbox" data-a="pref" data-v="exportAuthors" ${S.settings.exportAuthors ? 'checked' : ''}> Inclure les noms des auteurs (création, modification) dans les exports CSV et HTML</label>
          <div class="small muted">Les dates sont toujours exportées. Les noms d'utilisateurs sont des données personnelles : ils restent dans l'instantané enregistré, mais ne sortent dans les rapports que si cette case est cochée.</div>
        </div>
        ${info}`;
    }

    /* ----- constats ----- */

    function vFind() {
      const sevN = { haute: 0, moyenne: 0, info: 0 };
      const portee = base();
      portee.forEach((f) => sevN[f.sev]++);
      const types = [...new Set(portee.map((f) => f.type))].sort((a, b) => a.localeCompare(b, 'fr'));
      return `
        <div class="split ${S.f.side ? '' : 'nos'}">
          <aside class="side" id="fside"></aside>
          <section style="min-width:0">
            <div class="fbar">
              <input type="search" id="fq" data-f="q" placeholder="Rechercher un nom, un message ou un identifiant" value="${esc(S.f.q)}" class="grow">
              ${S.settings.showDecisions ? `<button class="b" data-a="propose" title="Renseigne une décision par défaut pour les constats affichés qui n'en ont pas : doublons de formule (garder / remplacer) et indicateurs non utilisés (supprimer)">Proposer des décisions</button>` : ''}
              <details class="dd">
                <summary class="b p">Exporter</summary>
                <div class="menu">
                  <button class="b" data-a="frpt" title="Rapport lisible avec les dépendances des objets concernés">Rapport (HTML)</button>
                  <label class="small"><input type="checkbox" data-a="fschem" ${S.f.schemas === false ? '' : 'checked'}> Inclure les schémas (fichier plus lourd)</label>
                  <button class="b" data-a="csv">Tableau (CSV)</button>
                </div>
              </details>
            </div>
            ${S.plan.note ? `<div class="${S.plan.note.k}">${esc(S.plan.note.t)}</div>` : ''}
            <div class="fbar">
              <label class="flt"><span>Formulaire</span><select data-f="form" style="max-width:300px" title="Le formulaire, ses éléments, les indicateurs et règles de validation qui les citent, et les centres auxquels il est assigné"><option value="">Tous les formulaires</option>${formOptions(S.f.form)}</select></label>
              <label class="flt"><span>Gravité</span><select data-f="sevsel"><option value="">Toutes (${portee.length.toLocaleString('fr-FR')})</option>${['haute', 'moyenne', 'info'].map((s) => `<option value="${s}" ${S.f.sev === s ? 'selected' : ''}>${esc(SEV_LABEL[s])} (${sevN[s].toLocaleString('fr-FR')})</option>`).join('')}</select></label>
              <label class="flt"><span>Règle</span><select data-f="rulesel" id="rulesel" style="max-width:300px"></select></label>
              ${S.settings.showDecisions ? `<label class="flt"><span>Traitement</span><select data-f="dec"><option value="">Tous</option><option value="_none" ${S.f.dec === '_none' ? 'selected' : ''}>Sans décision</option>${DECS.map(([k, l]) => `<option value="${k}" ${S.f.dec === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
              <label class="flt"><span>Type d'objet</span><select data-f="type"><option value="">Tous</option>${types.map((t) => `<option value="${esc(t)}" ${S.f.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
              <button class="b" data-a="fside" style="align-self:flex-end" title="Afficher ou masquer la liste des règles à gauche">${S.f.side ? 'Masquer' : 'Afficher'} la liste des règles</button>
            </div>
            <div id="fres"></div>
          </section>
        </div>`;
    }

    function drawFindSide() {
      const parRegle = new Map();
      if (S.f.form) base().forEach((f) => parRegle.set(f.rule, (parRegle.get(f.rule) || 0) + 1));
      const list = S.stats.filter((s) => !S.f.sev || s.gravite === S.f.sev).map((s) => (S.f.form ? Object.assign({}, s, { n: parRegle.get(s.id) || 0 }) : s));
      const shown = list.filter((s) => !S.f.hideZero || s.n || s.id === S.f.rule);
      const total = list.reduce((a, s) => a + s.n, 0);
      const sel = $('#rulesel');
      if (sel) {
        sel.innerHTML = `<option value="">Toutes les règles (${total.toLocaleString('fr-FR')})</option>` + shown.map((s) => `<option value="${esc(s.id)}" ${S.f.rule === s.id ? 'selected' : ''}>${esc(s.id)} · ${esc(s.nom)} (${s.n.toLocaleString('fr-FR')})</option>`).join('');
      }
      const el = $('#fside');
      if (!el) return;
      el.innerHTML = `<div class="sh"><label><input type="checkbox" data-a="hz" ${S.f.hideZero ? 'checked' : ''}> Masquer les règles sans constat</label></div>` +
        `<button class="ri ${!S.f.rule ? 'on' : ''}" data-a="rule" data-v=""><span class="rid"></span><span class="rn"><b>Toutes les règles</b></span><span class="rc">${total.toLocaleString('fr-FR')}</span></button>` +
        shown.map((s) => `<button class="ri ${S.f.rule === s.id ? 'on' : ''} ${s.n ? '' : 'zero'}" data-a="rule" data-v="${esc(s.id)}" title="${esc(s.nom)}"><span class="dot ${s.gravite}" title="Gravité ${s.gravite}"></span><span class="rid">${esc(s.id)}</span><span class="rn">${esc(s.nom)}</span><span class="rc">${s.n.toLocaleString('fr-FR')}</span></button>`).join('');
    }

    function traitCell(f) {
      const k = nkey(f);
      const n = S.notes[k] || {};
      return `<td><select data-f="dec1" data-k="${esc(k)}"><option value="">À décider</option>${DECS.map(([v, l]) => `<option value="${v}" ${n.d === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><input type="text" data-f="note1" data-k="${esc(k)}" value="${esc(n.t || '')}" placeholder="Comment traiter (facultatif)" style="width:100%;margin-top:4px"></td>`;
    }

    function drawFindings() {
      const el = $('#fres');
      if (!el) return;
      const all = filtered();
      const pages = Math.max(1, Math.ceil(all.length / PAGE));
      if (S.f.page >= pages) S.f.page = pages - 1;
      const rows = all.slice(S.f.page * PAGE, (S.f.page + 1) * PAGE);
      el.innerHTML = `
        <div class="small muted" style="margin:4px 0">${all.length.toLocaleString('fr-FR')} constat(s)${all.length > PAGE ? ` · page ${S.f.page + 1} sur ${pages}` : ''}</div>
        <table><thead><tr><th>Gravité</th><th>Règle</th><th>Objet</th><th>Constat</th><th class="n" title="Objets DHIS2 qui s'appuient sur celui-ci">Dépendants</th><th>Groupe de doublons</th>${S.settings.showDecisions ? '<th style="min-width:250px">Traitement</th>' : ''}</tr></thead><tbody>
        ${rows.map((f) => `<tr><td><span class="badge ${f.sev}">${f.sev}</span></td><td title="${esc(f.ruleName)}">${esc(f.rule)}</td><td>${esc(f.name)}<div class="small muted">${esc(f.type)} · <span class="mono">${esc(f.id)}</span></div>${metaToggle('f:' + f.rule + ':' + f.id, f.id)}</td><td>${esc(f.msg)}${f.hint ? `<div class="small muted">${esc(f.hint)}</div>` : ''}</td><td class="n">${f.used === null || f.used === undefined ? '' : f.used}</td><td>${f.grp ? `${esc(f.grpLabel)}<div class="small muted">${f.grpSize} objets</div>` : ''}</td>${S.settings.showDecisions ? traitCell(f) : ''}</tr>`).join('')}
        </tbody></table>
        ${pages > 1 ? `<div class="row"><button class="b" data-a="pg" data-v="-1" ${S.f.page === 0 ? 'disabled' : ''}>Précédent</button><button class="b" data-a="pg" data-v="1" ${S.f.page >= pages - 1 ? 'disabled' : ''}>Suivant</button></div>` : ''}`;
    }

    /* ----- plan de correction (construit à partir des décisions saisies dans Constats) ----- */

    const nameOf = (id) => { const r = S.idx && S.idx.byId.get(id); return r ? r.obj.name : id; };
    const usedOf = (id) => (S.idx ? S.idx.usageCountNoForm(id) : 0);

    async function saveNotes() { await store.set(NKEY, S.notes); }

    function setNote(k, patch) {
      const n = Object.assign({}, S.notes[k] || {}, patch);
      if (!n.d && !n.t) delete S.notes[k]; else S.notes[k] = n;
      S.plan.sim = null;
      return saveNotes();
    }

    function propose() {
      const fl = filtered();
      let nf = 0, ns = 0;
      const groups = new Map();
      fl.filter((f) => f.rule === 'R01').forEach((f) => (groups.get(f.grp) || groups.set(f.grp, []).get(f.grp)).push(f));
      groups.forEach((mem) => {
        if (mem.some((f) => decOf(f))) return;
        const sorted = mem.slice().sort((a, b) => usedOf(b.id) - usedOf(a.id) || String(a.name).localeCompare(String(b.name), 'fr'));
        sorted.forEach((f, i) => { S.notes[nkey(f)] = { d: i === 0 ? 'garder' : 'remplacer', t: (S.notes[nkey(f)] || {}).t || '' }; });
        nf++;
      });
      fl.filter((f) => f.rule === 'R09' && !decOf(f)).forEach((f) => { S.notes[nkey(f)] = { d: 'supprimer', t: (S.notes[nkey(f)] || {}).t || '' }; ns++; });
      S.plan.sim = null;
      const parts = [];
      if (nf) parts.push(`${nf} groupe(s) de doublons (le plus utilisé est gardé)`);
      if (ns) parts.push(`${ns} indicateur(s) non utilisé(s) à supprimer`);
      S.plan.note = parts.length
        ? { k: 'ok', t: 'Décisions proposées : ' + parts.join(' et ') + '. Elles restent modifiables ligne par ligne.' }
        : { k: 'warn', t: "Aucune proposition possible : elles concernent les doublons de formule (R01) et les indicateurs non utilisés (R09) qui n'ont pas encore de décision. Filtrez par l'une de ces règles." };
      saveNotes();
      render();
    }

    /* actions automatiques et corrections manuelles déduites des décisions */
    function derivePlan() {
      const actions = [];
      const manual = [];
      const ignored = [];
      const byGrp = new Map();
      const supIds = new Set();
      S.findings.forEach((f) => {
        const d = decOf(f);
        if (!d) return;
        const note = (S.notes[nkey(f)] || {}).t || '';
        if (d === 'ignorer') { ignored.push({ rule: f.rule, name: f.name, id: f.id, type: f.type, note }); return; }
        if (d === 'renommer' || d === 'manuel') { manual.push({ rule: f.rule, name: f.name, id: f.id, type: f.type, note, action: d === 'renommer' ? 'Renommer' : 'Corriger' }); return; }
        if (d === 'supprimer') {
          if (f.type === 'indicateur' || f.type === 'élément de données') supIds.add(f.id);
          else manual.push({ rule: f.rule, name: f.name, id: f.id, type: f.type, note, action: 'Supprimer' });
          return;
        }
        if ((d === 'garder' || d === 'remplacer') && f.rule === 'R01') {
          if (!byGrp.has(f.grp)) byGrp.set(f.grp, { keeps: [], rem: [] });
          byGrp.get(f.grp)[d === 'garder' ? 'keeps' : 'rem'].push(f.id);
        } else manual.push({ rule: f.rule, name: f.name, id: f.id, type: f.type, note, action: DEC_LABEL[d] });
      });
      let n = 0;
      byGrp.forEach((g, grp) => {
        if (!g.rem.length) return; // « garder » seul : rien à faire
        const a = { id: 'F' + ++n, type: 'fusion', keep: g.keeps[0], members: g.keeps.slice(0, 1).concat(g.rem) };
        if (g.keeps.length !== 1) a.error = g.keeps.length ? 'Plusieurs objets sont marqués « Garder » dans ce groupe.' : 'Aucun objet n\'est marqué « Garder » dans ce groupe.';
        actions.push(a);
      });
      if (supIds.size) actions.push({ id: 'S1', type: 'suppression', ids: [...supIds] });
      return { actions, manual, ignored };
    }

    function vPlan() {
      const P = S.plan;
      const sim = P.sim;
      const { actions, manual, ignored } = derivePlan();
      const decided = Object.values(S.notes).filter((x) => x.d).length;
      const noted = Object.values(S.notes).filter((x) => x.t).length;
      const stat = (r) => (r ? `<span class="badge ${r.status === 'ok' ? 'info' : r.status === 'attention' ? 'moyenne' : 'haute'}">${r.status === 'ok' ? 'conforme' : r.status}</span>` : '<span class="muted small">non simulé</span>');
      const rowsA = actions.map((a, i) => {
        const r = sim && sim.results[i];
        let detail;
        if (a.type === 'fusion') detail = `<div><b>Garder</b> : ${esc(nameOf(a.keep))} <span class="muted small">(${usedOf(a.keep)} dépendant(s))</span></div><div class="small muted" style="margin-top:3px">Remplacer : ${a.members.filter((m) => m !== a.keep).map((m) => esc(nameOf(m))).join(' ; ')}</div>`;
        else detail = `<details><summary>${a.ids.length} objet(s) à supprimer</summary><ul class="l small">${a.ids.slice(0, 80).map((m) => `<li>${esc(nameOf(m))}</li>`).join('')}${a.ids.length > 80 ? `<li class="muted">et ${a.ids.length - 80} autre(s)</li>` : ''}</ul></details>`;
        const extra = r
          ? `${r.issues.length ? `<ul class="l small">${r.issues.slice(0, 6).map((x) => `<li>${esc(x.text)}</li>`).join('')}${r.issues.length > 6 ? `<li>et ${r.issues.length - 6} autre(s)</li>` : ''}</ul>` : ''}${r.touched.length ? `<details><summary class="small">${r.touched.length} objet(s) à modifier</summary><ul class="l small">${r.touched.slice(0, 60).map((x) => `<li>${esc(x.name)} <span class="muted">${esc(x.t)}</span></li>`).join('')}</ul></details>` : ''}`
          : '';
        return `<tr><td>${a.type === 'fusion' ? 'Fusion de doublons' : 'Suppression'}</td><td>${detail}</td><td>${stat(r)}${extra}</td></tr>`;
      }).join('');
      const sm = sim && sim.summary;
      const kp = (n, l) => `<div class="kpi"><b>${typeof n === 'number' ? n.toLocaleString('fr-FR') : n}</b><span>${l}</span></div>`;
      const byT = sm ? Object.entries(sm.modifiesParType).map(([k, n]) => `${n} ${k}(s)`).join(', ') : '';
      const listM = (arr) => `<tr><td>${esc(arr.action || 'Ignoré')}</td><td>${esc(arr.name)}<div class="small muted">${esc(arr.type)} · <span class="mono">${esc(arr.id)}</span></div></td><td>${esc(arr.rule)}</td><td class="small">${esc(arr.note)}</td></tr>`;
      return `
        <div class="warn">Le plan se construit à partir des décisions saisies dans l'onglet Constats. La simulation s'applique à une copie de l'instantané : rien n'est modifié dans DHIS2.</div>
        ${P.note ? `<div class="${P.note.k}">${esc(P.note.t)}</div>` : ''}
        <div class="row">
          <button class="b p" data-a="psim" ${actions.length ? '' : 'disabled'}>Simuler le plan</button>
          <button class="b" data-a="psteps" ${sim ? '' : 'disabled'}>Exporter les étapes (CSV)</button>
          <button class="b" data-a="psnap" ${sim ? '' : 'disabled'}>Enregistrer l'instantané simulé</button>
          <button class="b" data-a="pdiff" ${sim ? '' : 'disabled'}>Voir les différences</button>
          <span class="grow"></span>
          <button class="b" data-a="pexport" ${decided || noted ? '' : 'disabled'}>Exporter les décisions</button>
          <label class="b">Importer des décisions<input type="file" accept=".json,application/json" data-a="pimport"></label>
          <button class="b" data-a="pclear" ${decided || noted ? '' : 'disabled'}>Effacer les décisions</button>
        </div>
        <div class="grid" style="margin-bottom:12px">${kp(decided, 'décision(s) saisie(s)')}${kp(actions.length, 'action(s) simulable(s)')}${kp(manual.length, 'correction(s) à la main')}${kp(ignored.length, 'constat(s) acceptés')}</div>
        ${sm ? `<div class="card"><h2>Résultat de la simulation</h2>
          <div class="grid">${kp(sm.avant + ' → ' + sm.apres, 'constats avant → après')}${kp(sm.resolus, 'constats résolus')}${kp(sm.nouveaux, 'nouveaux constats')}${kp(sm.supprimes, 'objets supprimés')}${kp(sm.modifies, 'objets à modifier')}${kp(sm.bloques, 'action(s) bloquée(s)')}</div>
          ${byT ? `<div class="small muted" style="margin-top:8px">Objets à modifier : ${esc(byT)}.</div>` : ''}
          ${sm.doublonsRetires ? `<div class="warn small">${sm.doublonsRetires} visualisation(s) ou carte(s) contenaient à la fois le doublon et l'objet conservé : après fusion, l'élément n'apparaît plus qu'une fois.</div>` : ''}
          ${sm.nouvellesRefsCassees ? `<div class="err small">${sm.nouvellesRefsCassees} nouvelle(s) référence(s) introuvable(s) : voir ci-dessous.</div>` : '<div class="ok small">Aucune nouvelle référence introuvable.</div>'}
          ${sm.bloques ? '<div class="err small">Les actions bloquées ne sont pas appliquées dans la simulation : DHIS2 les refuserait aussi.</div>' : ''}
          ${sim.added.length ? `<details style="margin-top:8px"><summary>Nouveaux constats (${sim.added.length})</summary><table><tbody>${sim.added.slice(0, 40).map((f) => `<tr><td><span class="badge ${f.sev}">${f.sev}</span></td><td>${esc(f.rule)}</td><td>${esc(f.name)}</td><td class="small">${esc(f.msg)}</td></tr>`).join('')}</tbody></table></details>` : ''}
        </div>` : ''}
        ${actions.length
          ? `<div class="card" style="padding:0"><table><thead><tr><th style="width:150px">Action simulable</th><th>Détail</th><th style="width:36%">Statut</th></tr></thead><tbody>${rowsA}</tbody></table></div>`
          : `<div class="empty">Aucune action simulable. Dans l'onglet Constats, indiquez une décision pour chaque constat (ou cliquez sur « Proposer des décisions » après avoir filtré par R01 ou R09).</div>`}
        ${manual.length ? `<div class="card" style="padding:0"><div class="sh"><b>Corrections à la main</b> <span class="muted">(reprises dans la liste d'étapes avec votre remarque)</span></div><table><thead><tr><th style="width:130px">Action</th><th>Objet</th><th style="width:60px">Règle</th><th>Remarque</th></tr></thead><tbody>${manual.slice(0, 300).map(listM).join('')}</tbody></table></div>` : ''}
        ${ignored.length ? `<details class="card"><summary>Constats acceptés tels quels (${ignored.length})</summary><table><tbody>${ignored.slice(0, 200).map((x) => `<tr><td>${esc(x.name)}<div class="small muted">${esc(x.type)}</div></td><td>${esc(x.rule)}</td><td class="small">${esc(x.note)}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
    }

    /* ----- rapport HTML autonome (schémas et listes), lisible hors de DHIS2 ----- */

    const REPORT_CSS = `
        body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#1f2933;margin:0;background:#fff}
        .w{max-width:1100px;margin:0 auto;padding:24px 20px}
        h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:0 0 4px}h3{font-size:14px;margin:16px 0 4px}
        .m{color:#57606a;font-size:12px}.mono{font:11px ui-monospace,Menlo,Consolas,monospace;color:#57606a}
        .badge{display:inline-block;border-radius:10px;padding:1px 9px;font-size:11px;font-weight:600;margin-left:6px;vertical-align:2px}
        .haute{background:#fde8e6;color:#9d1c12}.moyenne{background:#fff1cc;color:#7a4f00}.info{background:#eceff3;color:#3d4753}
        table{border-collapse:collapse;width:100%;margin:12px 0 24px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e5e8eb;vertical-align:top}
        th{background:#f6f8fa;font-size:12px;color:#57606a}td.n,th.n{text-align:right}td.s{font-size:12px}
        section{border-top:2px solid #d0d7de;padding-top:16px;margin-top:28px;page-break-inside:avoid}
        .f{background:#f6f8fa;border:1px solid #e1e5e9;border-radius:6px;padding:8px 10px;margin:8px 0;font-size:12px;word-break:break-word}
        .md{font-size:11px;color:#57606a;margin-top:2px}.md summary{cursor:pointer;color:#0969da}.diag{overflow:auto;margin:10px 0}.lg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#57606a}.lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
        ul{margin:4px 0 4px 18px;padding:0}a{color:#1d4f91}
        .k{display:flex;gap:12px;flex-wrap:wrap;margin:14px 0}.k div{border:1px solid #e1e5e9;border-radius:6px;padding:8px 14px}.k b{display:block;font-size:20px}
        @media print{.w{max-width:none;padding:0}section{page-break-before:auto}}
      details{margin:6px 0}summary{cursor:pointer;color:#1d4f91}.rh{margin:26px 0 4px}.fl td{font-size:13px}
      .fb{position:sticky;top:0;z-index:5;background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px 12px;margin:14px 0;display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;box-shadow:0 2px 6px rgba(0,0,0,.06)}
      .fb label{display:flex;flex-direction:column;font-size:11px;color:#57606a;gap:2px}.fb input,.fb select{font:13px system-ui,Arial,sans-serif;padding:4px 6px;border:1px solid #c5cdd5;border-radius:5px}.fb input[type=number]{width:70px}.fb input[type=search]{width:200px}
      .fb button,.sv{font:13px system-ui,Arial,sans-serif;border:1px solid #1d4f91;background:#fff;color:#1d4f91;border-radius:5px;padding:4px 10px;cursor:pointer}.fb button:hover,.sv:hover{background:#eef4fb}
      .fc{font-size:12px;color:#57606a;margin-left:auto}
      .mdl{position:fixed;inset:0;background:rgba(15,23,42,.62);z-index:50;display:flex;align-items:center;justify-content:center}.mdl[hidden]{display:none}
      .mb{background:#fff;border-radius:10px;width:96vw;height:92vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.35)}
      .mh{display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid #e1e5e9}.mh b{flex:1;font-size:15px}
      .mc{flex:1;overflow:auto;padding:12px}.mc svg{height:auto}
      @media print{.fb,.sv,.mdl{display:none!important}}
    `;
    const REPORT_MODAL = '<div class="mdl" id="mdl" hidden><div class="mb"><div class="mh"><b id="mt"></b><button class="sv" id="mz-">Zoom -</button><button class="sv" id="mz+">Zoom +</button><button class="sv" id="mx">Fermer (Échap)</button></div><div class="mc" id="mc"></div></div></div>';
    /* script commun des rapports : fenêtre agrandie pour les schémas */
    const REPORT_JS_MODAL = `
      var mdl=document.getElementById('mdl'),mc=document.getElementById('mc'),zoom=100;
      function setZ(z){zoom=Math.max(50,Math.min(400,z));var s=mc.querySelector('svg');if(s){s.style.width=zoom+'%';s.style.maxWidth='none'}}
      function openS(id,title){var tp=document.getElementById(id);mc.innerHTML='';mc.appendChild(tp.content.cloneNode(true));document.getElementById('mt').textContent=title||'';zoom=100;setZ(100);mdl.hidden=false;mc.scrollTop=0}
      function closeS(){mdl.hidden=true;mc.innerHTML=''}
      document.addEventListener('click',function(e){var b=e.target.closest('.sv[data-s]');if(b){openS(b.dataset.s,b.dataset.t);return}if(e.target===mdl||e.target.id==='mx')closeS();if(e.target.id==='mz+')setZ(zoom+25);if(e.target.id==='mz-')setZ(zoom-25)});
      document.addEventListener('keydown',function(e){if(e.key==='Escape')closeS()});`;


    function buildReport(rows, title) {
      const m = (S.snap && S.snap.meta) || {};
      const when = new Date().toLocaleString('fr-FR');
      const sec = [];
      const sumRows = [];
      rows.forEach((r, i) => {
        const anchor = 'i' + i;
        const st = tgtStatus(r);
        const cls = st === 'Introuvable' ? 'haute' : st === 'À rediriger' ? 'moyenne' : 'info';
        sumRows.push(`<tr class="ir" data-st="${st}" data-dep="${r.direct.length}" data-id="${anchor}"><td><a href="#${anchor}">${esc(r.name || r.id)}</a><div class="mono">${esc(r.id)}</div></td><td><span class="badge ${cls}">${st}</span></td><td class="n">${r.direct.length}</td><td class="n">${r.indirect.length}</td><td class="s">${esc(r.dashboards.join(' ; '))}</td></tr>`);
        if (!r.found) { sec.push(`<section id="${anchor}"><h2>${esc(r.id)} <span class="badge haute">Introuvable</span></h2><p class="m">Cet identifiant n'existe pas dans l'instantané.</p></section>`); return; }
        const nb = DHA.neighbors(S.snap, S.idx, r.id);
        const rec = S.idx.byId.get(r.id);
        const o = rec.obj;
        let svg = '', legend = '';
        if (nb) {
          const d = diagram(nb, {}, { all: true });
          svg = d.svg.replace(/ style="[^"]*"/, ' style="max-width:100%;height:auto"').replace(/ data-a="[^"]*"| data-v="[^"]*"/g, '').replace(/ style="cursor:pointer"/g, '');
          legend = `<div class="lg">${d.types.map((x) => `<span><i style="background:${TYPE_COLOR[x] || '#667085'}"></i>${esc(x)}</span>`).join('')}</div>`;
        }
        const list = (arr, withVia) => (arr.length ? `<ul>${arr.map((u) => `<li>${esc(u.name)} <span class="m">${esc(u.t)}${withVia && u.via ? ' · via ' + esc(u.via) : ''}</span>${u.dashboards.length ? `<div class="m">dans : ${esc(u.dashboards.join(' ; '))}</div>` : ''}</li>`).join('')}</ul>` : '<p class="m">Aucun.</p>');
        sec.push(`<section id="${anchor}" class="is" data-st="${st}" data-dep="${r.direct.length}">
          <h2>${esc(r.name)} <span class="badge ${cls}">${st}</span></h2>
          <div class="mono">${esc(r.type)} · ${esc(r.id)}${o.code ? ' · code ' + esc(o.code) : ''}</div>
          ${r.groups.length ? `<div class="m">Groupes : ${esc(r.groups.join(' ; '))}</div>` : ''}
          ${rec.type === 'indicators' ? `<div class="f"><b>Numérateur</b> ${esc(o.numerator)}<br><b>Dénominateur</b> ${esc(o.denominator)}</div>` : ''}
          ${svg ? (() => { const id = 's' + i; return `<button class="sv" data-s="${id}" data-t="${esc(r.name)}">Voir le schéma en grand</button><template id="${id}">${svg}</template>`; })() : ''}${legend}
          <h3>Dépendants directs (${r.direct.length})</h3>${list(r.direct, false)}
          ${r.indirect.length ? `<h3>Dépendants indirects (${r.indirect.length})</h3>${list(r.indirect, true)}` : ''}
        </section>`);
      });
      const dash = new Set(); rows.forEach((r) => r.dashboards.forEach((x) => dash.add(x)));
      return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${REPORT_CSS}</style></head><body><div class="w">
        <h1>${esc(title)}</h1>
        <div class="m">Rapport établi le ${esc(when)} à partir d'un instantané de la configuration DHIS2 du ${esc(m.takenAt ? new Date(m.takenAt).toLocaleString('fr-FR') : 'date inconnue')}${m.dhis2Version ? ' (DHIS2 ' + esc(m.dhis2Version) + ')' : ''}. Lecture seule : aucune donnée n'a été modifiée.</div>
        <div class="k"><div><b>${rows.length}</b>indicateur(s)</div><div><b>${rows.reduce((a, r) => a + r.direct.length, 0)}</b>dépendants directs</div><div><b>${rows.reduce((a, r) => a + r.indirect.length, 0)}</b>dépendants indirects</div><div><b>${dash.size}</b>tableaux de bord concernés</div></div>
        <div class="fb">
          <label>Statut<select id="fst"><option value="">Tous</option><option>À rediriger</option><option>Sans dépendant</option><option>Introuvable</option></select></label>
          <label>Dépendants directs, min<input type="number" id="fmin" min="0" placeholder="0"></label>
          <label>max<input type="number" id="fmax" min="0" placeholder="illimité"></label>
          <label>Recherche<input type="search" id="ftxt" placeholder="nom ou identifiant"></label>
          <button id="freset">Réinitialiser</button><span class="fc" id="fcount"></span>
        </div>
        <table><thead><tr><th>Indicateur</th><th>Statut</th><th class="n">Directs</th><th class="n">Indirects</th><th>Tableaux de bord</th></tr></thead><tbody>${sumRows.join('')}</tbody></table>
        ${sec.join('')}
        <p class="m" style="margin-top:32px">Les usages hors DHIS2 (Superset, applications tierces, rapports) ne sont pas visibles dans ce rapport.</p>
      </div>${REPORT_MODAL}<script>${REPORT_JS_MODAL}
      (function(){var g=function(i){return document.getElementById(i)},ir=[].slice.call(document.querySelectorAll('tr.ir')),is=[].slice.call(document.querySelectorAll('section.is'));
        function ap(){var st=g('fst').value,mn=g('fmin').value===''?null:+g('fmin').value,mx=g('fmax').value===''?null:+g('fmax').value,q=g('ftxt').value.trim().toLowerCase(),n=0;
          ir.forEach(function(r){var d=+r.dataset.dep,ok=(!st||r.dataset.st===st)&&(mn===null||d>=mn)&&(mx===null||d<=mx)&&(!q||r.textContent.toLowerCase().indexOf(q)>=0);r.style.display=ok?'':'none';if(ok)n++;var s=document.getElementById(r.dataset.id);if(s)s.style.display=ok?'':'none'});
          g('fcount').textContent=n+' indicateur(s) affiché(s) sur '+ir.length}
        ['fst','fmin','fmax','ftxt'].forEach(function(i){g(i).addEventListener('input',ap)});
        g('freset').addEventListener('click',function(){['fst','fmin','fmax','ftxt'].forEach(function(i){g(i).value=''});ap()});ap()})();
      </script></body></html>`;
    }


    /* rapport HTML des constats (une règle, ou tous les constats affichés) avec les dépendances des objets concernés */
    // Détails repliables dans les rapports HTML (balise details, sans script). Auteurs seulement si l'option est cochée.
    function reportMeta(id) {
      const m = metaOfId(id);
      if (!m) return '';
      const au = S.settings.exportAuthors;
      const l = (lbl, d, by) => d || (au && by) ? `<div>${lbl} ${d ? esc(fmtD(d)) : ''}${au && by ? ' par ' + esc(by) : ''}</div>` : '';
      return `<details class="md"><summary>Détails</summary>${l('Créé le', m.created, m.createdBy)}${l('Modifié le', m.lastUpdated, m.lastUpdatedBy)}${au && m.owner ? `<div>Propriétaire ${esc(m.owner)}</div>` : ''}</details>`;
    }
    function buildFindingsReport(fl, title, opts) {
      opts = opts || {};
      const when = new Date().toLocaleString('fr-FR');
      const m = (S.snap && S.snap.meta) || {};
      const byRule = new Map();
      fl.forEach((f) => (byRule.get(f.rule) || byRule.set(f.rule, []).get(f.rule)).push(f));
      const nObj = new Set(fl.filter((f) => f.type === 'indicateur' || f.type === 'élément de données').map((f) => f.id)).size;
      const withSchema = opts.schemas === undefined ? nObj <= 300 : !!opts.schemas;
      let svgN = 0;
      const cache = new Map();
      const depsOf = (id) => { if (!cache.has(id)) cache.set(id, DHA.targetDeps(S.idx, [id])[0]); return cache.get(id); };
      const sevN = { haute: 0, moyenne: 0, info: 0 };
      fl.forEach((f) => sevN[f.sev]++);
      const sections = [...byRule.entries()].map(([rid, arr]) => {
        const r = DHA.RULES.find((x) => x.id === rid) || (S.stats.find((s) => s.id === rid) && { id: rid, nom: S.stats.find((s) => s.id === rid).nom, gravite: S.stats.find((s) => s.id === rid).gravite, description: '' }) || { id: rid, nom: arr[0].ruleName, gravite: arr[0].sev, description: '' };
        const rows = arr.map((f) => {
          const n = S.notes[nkey(f)] || {};
          let dep = '', depN = 0;
          if (f.type === 'indicateur' || f.type === 'élément de données') {
            const d = depsOf(f.id);
            if (d && d.found) {
              const nb = DHA.neighbors(S.snap, S.idx, f.id);
              let svg = '';
              if (withSchema && nb) {
                svg = diagram(nb, {}, { all: true }).svg.replace(/ style="[^"]*"/, ' style="max-width:100%;height:auto"').replace(/ data-a="[^"]*"| data-v="[^"]*"/g, '').replace(/ style="cursor:pointer"/g, '');
              }
              const li = (a, via) => a.map((u) => `<li>${esc(u.name)} <span class="m">${esc(u.t)}${via && u.via ? ' · via ' + esc(u.via) : ''}</span>${u.dashboards.length ? `<div class="m">dans : ${esc(u.dashboards.join(' ; '))}</div>` : ''}</li>`).join('');
              depN = d.direct.length;
              dep = d.direct.length || d.indirect.length
                ? `<details><summary>${d.direct.length} direct(s)${d.indirect.length ? ', ' + d.indirect.length + ' indirect(s)' : ''}</summary>${svg ? (() => { const id = 's' + (++svgN); return `<button class="sv" data-s="${id}" data-t="${esc(f.name)}">Voir le schéma en grand</button><template id="${id}">${svg}</template>`; })() : ''}<ul>${li(d.direct, false)}</ul>${d.indirect.length ? `<div class="m">Indirects</div><ul>${li(d.indirect, true)}</ul>` : ''}</details>`
                : '<span class="m">Aucun dépendant</span>';
            }
          }
          return `<tr class="fr" data-sev="${f.sev}" data-dep="${depN}" data-rule="${esc(rid)}" data-txt="${esc((f.name + ' ' + f.msg + ' ' + f.id).toLowerCase())}"><td>${esc(f.name)}<div class="mono">${esc(f.type)} · ${esc(f.id)}</div>${reportMeta(f.id)}</td><td>${esc(f.msg)}${f.hint ? `<div class="m">${esc(f.hint)}</div>` : ''}</td><td>${f.grp ? esc(f.grpLabel) + `<div class="m">${f.grpSize} objets</div>` : ''}</td><td>${dep}</td><td>${n.d ? `<b>${esc(DEC_LABEL[n.d])}</b>` : ''}${n.t ? `<div class="m">${esc(n.t)}</div>` : ''}</td></tr>`;
        }).join('');
        return `<div class="rs" data-rule="${esc(rid)}"><h2 class="rh" id="r${esc(rid)}">${esc(rid)} · ${esc(r.nom)} <span class="badge ${r.gravite}">${r.gravite}</span></h2>${r.description ? `<p class="m" style="margin:0 0 6px">${esc(r.description)}</p>` : ''}<div class="m cnt">${arr.length} constat(s)</div><table class="fl"><thead><tr><th>Objet</th><th>Constat</th><th>Groupe de doublons</th><th>Dépendances</th><th>Décision</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      }).join('');
      const toc = [...byRule.entries()].map(([rid, arr]) => `<tr class="tr" data-rule="${esc(rid)}"><td><a href="#r${esc(rid)}">${esc(rid)}</a></td><td>${esc(arr[0].ruleName)}</td><td><span class="badge ${arr[0].sev}">${arr[0].sev}</span></td><td class="n">${arr.length}</td></tr>`).join('');
      const ruleOpts = [...byRule.entries()].map(([rid, arr]) => `<option value="${esc(rid)}">${esc(rid)} · ${esc(arr[0].ruleName)}</option>`).join('');
      const filterBar = `<div class="fb" id="fb">
        <label>Gravité<select id="fsev"><option value="">Toutes</option><option value="haute">Haute</option><option value="moyenne">Moyenne</option><option value="info">Info</option></select></label>
        <label>Règle<select id="frule"><option value="">Toutes</option>${ruleOpts}</select></label>
        <label>Dépendants directs, min<input type="number" id="fmin" min="0" placeholder="0"></label>
        <label>max<input type="number" id="fmax" min="0" placeholder="illimité"></label>
        <label>Recherche<input type="search" id="ftxt" placeholder="nom, message, identifiant"></label>
        <button id="freset">Réinitialiser</button>
        <span class="fc" id="fcount"></span>
      </div>`;
      const filterJs = `(function(){
        var rows=[].slice.call(document.querySelectorAll('tr.fr')),secs=[].slice.call(document.querySelectorAll('.rs')),toc=[].slice.call(document.querySelectorAll('tr.tr'));
        var g=function(i){return document.getElementById(i)};
        function ap(){
          var sev=g('fsev').value,rule=g('frule').value,mn=g('fmin').value===''?null:+g('fmin').value,mx=g('fmax').value===''?null:+g('fmax').value,q=g('ftxt').value.trim().toLowerCase(),tot=0,cnt={};
          rows.forEach(function(r){var d=+r.dataset.dep;var ok=(!sev||r.dataset.sev===sev)&&(!rule||r.dataset.rule===rule)&&(mn===null||d>=mn)&&(mx===null||d<=mx)&&(!q||r.dataset.txt.indexOf(q)>=0);r.style.display=ok?'':'none';if(ok){tot++;cnt[r.dataset.rule]=(cnt[r.dataset.rule]||0)+1}});
          secs.forEach(function(s){var n=cnt[s.dataset.rule]||0;s.style.display=n?'':'none';var c=s.querySelector('.cnt');if(c)c.textContent=n+' constat(s) affiché(s)'});
          toc.forEach(function(t){var n=cnt[t.dataset.rule]||0;t.style.display=n?'':'none'});
          g('fcount').textContent=tot+' constat(s) affiché(s) sur '+rows.length}
        ['fsev','frule','fmin','fmax','ftxt'].forEach(function(i){g(i).addEventListener('input',ap)});
        g('freset').addEventListener('click',function(){['fsev','frule','fmin','fmax','ftxt'].forEach(function(i){g(i).value=''});ap()});
        ap();
      })();`;
      return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${REPORT_CSS}</style></head><body><div class="w">
        <h1>${esc(title)}</h1>
        <div class="m">Rapport établi le ${esc(when)} à partir d'un instantané de la configuration DHIS2 du ${esc(m.takenAt ? new Date(m.takenAt).toLocaleString('fr-FR') : 'date inconnue')}${m.dhis2Version ? ' (DHIS2 ' + esc(m.dhis2Version) + ')' : ''}. Lecture seule : aucune donnée n'a été modifiée.</div>
        <div class="k"><div><b>${fl.length}</b>constat(s)</div><div><b>${sevN.haute}</b>gravité haute</div><div><b>${sevN.moyenne}</b>gravité moyenne</div><div><b>${sevN.info}</b>info</div></div>
        ${filterBar}
        <table><thead><tr><th>Règle</th><th>Intitulé</th><th>Gravité</th><th class="n">Constats</th></tr></thead><tbody>${toc}</tbody></table>
        ${sections || '<p class="m">Aucun constat pour ce filtre.</p>'}
        ${withSchema ? '' : '<p class="m">Les schémas ne sont pas inclus dans ce rapport, seules les listes de dépendants le sont.</p>'}
        <p class="m" style="margin-top:32px">Les usages hors DHIS2 (Superset, applications tierces, rapports) ne sont pas visibles dans ce rapport.</p>
      </div>${REPORT_MODAL}<script>${REPORT_JS_MODAL}${filterJs}</script></body></html>`;
    }

    /* ----- liste ciblée : dépendances d'une liste d'indicateurs fournie ----- */

    const TCOLS = [['visualisation', 'Visualisations'], ['carte', 'Cartes'], ['indicateur (formule)', "Formules d'indicateurs"], ['règle de validation', 'Règles de validation']];
    const OTHERS = ["visualisation d'événements", 'prédicteur'];

    function tgtRows() {
      if (!S.tgt.rows) S.tgt.rows = DHA.targetDeps(S.idx, S.tgt.ids);
      return S.tgt.rows;
    }
    const tgtStatus = (r) => (!r.found ? 'Introuvable' : r.direct.length ? 'À rediriger' : 'Sans dépendant');
    const tgtOther = (r) => OTHERS.reduce((a, k) => a + (r.counts[k] || 0), 0);

    function tgtFiltered() {
      const q = S.tgt.q.trim().toLowerCase();
      return tgtRows().filter((r) => {
        if (q && !(r.name + ' ' + r.id).toLowerCase().includes(q)) return false;
        const s = tgtStatus(r);
        if (S.tgt.use === 'dep') return s === 'À rediriger';
        if (S.tgt.use === 'none') return s === 'Sans dépendant';
        if (S.tgt.use === 'nf') return s === 'Introuvable';
        return true;
      });
    }

    async function saveTgt() { await store.set(TKEY, S.tgt.ids); }

    async function setTargets(text, label) {
      const ids = DHA.extractIds(text);
      if (!ids.length) { S.tgt.msg = { k: 'err', t: "Aucun identifiant DHIS2 reconnu. Le fichier doit avoir une colonne « id » (export DHIS2) ou « ID indicateur », ou être une liste d'identifiants." }; render(); return; }
      S.tgt.ids = ids; S.tgt.rows = null; S.tgt.use = ''; S.tgt.q = '';
      S.tgt.msg = { k: 'ok', t: `${ids.length} identifiant(s) lus${label ? ' dans ' + label : ''}.` };
      await saveTgt();
      render();
    }

    function vTgt() {
      const has = S.tgt.ids.length > 0;
      const msg = S.tgt.msg ? `<div class="${S.tgt.msg.k}">${esc(S.tgt.msg.t)}</div>` : '';
      const loader = `
        <div class="card"><h2>${has ? 'Remplacer la liste' : 'Charger une liste d\'indicateurs'}</h2>
          <p class="muted" style="margin-top:0">Donnez les identifiants des indicateurs à examiner : fichier CSV (export DHIS2 avec colonne « id », ou tableau avec colonne « ID indicateur »), ou identifiants collés ci-dessous. Pour un fichier Excel, l'enregistrer d'abord en CSV.</p>
          <div class="row"><label class="b">Choisir un fichier<input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" data-a="tgtfile"></label></div>
          <div class="row"><textarea id="tgtpaste" rows="3" placeholder="Identifiants séparés par des espaces, virgules ou retours à la ligne" style="width:100%"></textarea></div>
          <div class="row"><button class="b p" data-a="tgtpastego">Analyser les identifiants collés</button></div>
        </div>`;
      if (!has) return msg + loader;
      return `${msg}
        <div class="row">
          <button class="b p" data-a="tgtrpt">Exporter le rapport (HTML)</button>
          <button class="b" data-a="tgtcsv">Exporter la synthèse (CSV)</button>
          <button class="b" data-a="tgtdet">Exporter le détail (CSV)</button>
          <span class="grow"></span>
          <button class="b" data-a="tgtclear">Effacer la liste</button>
        </div>
        <div id="tgtkpi"></div>
        <div class="row">
          <select data-f="tgtuse"><option value="">Tous</option><option value="dep" ${S.tgt.use === 'dep' ? 'selected' : ''}>Avec dépendants</option><option value="none" ${S.tgt.use === 'none' ? 'selected' : ''}>Sans dépendant</option><option value="nf" ${S.tgt.use === 'nf' ? 'selected' : ''}>Introuvables</option></select>
          <input type="search" data-f="tgtq" placeholder="Rechercher un nom ou un identifiant" value="${esc(S.tgt.q)}" class="grow" style="min-width:240px">
        </div>
        <div id="tres"></div>
        <details class="card" style="margin-top:12px"><summary>Remplacer la liste</summary>${loader.replace('<h2>Remplacer la liste</h2>', '')}</details>`;
    }


    /* ----- audit d'une liste d'éléments de données ----- */

    function fiaResult() {
      if (!S.fia.res) S.fia.res = DHA.fiab.run(S.snap, S.fia.ids, S.findings, S.fia.viol);
      return S.fia.res;
    }
    function fiaEnv() {
      const nv = (S.fia.audit && S.fia.audit.cfg && S.fia.audit.cfg.niveaux) || {};
      return { snap: S.snap, audit: S.fia.audit, viol: S.fia.viol, res: fiaResult(), niveau: nv.formation && nv.formation === nv.district ? 'formation' : 'district', ids: S.fia.ids };
    }
    function fiaPeriode() {
      const m = S.fia.audit.mois;
      let d = S.fia.pd && m.includes(S.fia.pd) ? S.fia.pd : m[0];
      let f = S.fia.pf && m.includes(S.fia.pf) ? S.fia.pf : m[m.length - 1];
      if (d > f) { const t = d; d = f; f = t; }
      return [d, f];
    }
    async function setFiaForm(dsId) {
      if (!dsId) { S.fia.msg = { k: 'err', t: "Choisir d'abord un formulaire." }; render(); return; }
      const e = DHA.elementsFormulaire(S.snap, dsId), autres = e.tous.length - e.numeriques.length;
      if (!e.numeriques.length) { S.fia.msg = { k: 'err', t: `Le formulaire « ${formNom(dsId)} » ne contient aucun élément numérique agrégé.` }; render(); return; }
      await setFia(e.numeriques, '');
      S.fia.msg = { k: 'ok', t: `${e.numeriques.length} élément(s) numérique(s) du formulaire « ${formNom(dsId)} » chargés.${autres ? ' ' + autres + ' élément(s) non numérique(s) laissés de côté.' : ''}` };
      render();
    }
    async function setFia(text, label) {
      const ids = Array.isArray(text) ? text : DHA.extractIds(text);
      if (!ids.length) { S.fia.msg = { k: 'err', t: "Aucun identifiant DHIS2 reconnu. Le fichier doit avoir une colonne « id » ou « identifiant », ou être une liste d'identifiants." }; render(); return; }
      S.fia.ids = ids; S.fia.res = null; S.fia.viol = null; S.fia.audit = null; S.fia.charges = {}; S.fia.v = ''; S.fia.q = '';
      S.fia.msg = { k: 'ok', t: `${ids.length} identifiant(s) lus${label ? ' dans ' + label : ''}.` };
      await store.set(FKEY, ids);
      render();
    }
    function vFia() {
      const has = S.fia.ids.length > 0;
      const msg = S.fia.msg ? `<div class="${S.fia.msg.k}">${esc(S.fia.msg.t)}</div>` : '';
      const loader = `
        <div class="card"><h2>${has ? 'Remplacer la liste' : "Charger une liste d'éléments de données"}</h2>
          <p class="muted" style="margin-top:0">Tous les éléments d'un formulaire, un fichier CSV (colonne « id » ou « identifiant ») ou des identifiants collés.</p>
          <div class="row"><select data-f="fiaform" style="max-width:420px"><option value="">Choisir un formulaire</option>${formOptions(S.fia.form)}</select><button class="b p" data-a="fiaformgo">Charger ses éléments</button></div>
          <div class="row"><label class="b">Choisir un fichier<input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" data-a="fiafile"></label></div>
          <div class="row"><textarea id="fiapaste" rows="3" placeholder="Identifiants séparés par des espaces, virgules ou retours à la ligne" style="width:100%"></textarea></div>
          <div class="row"><button class="b p" data-a="fiapastego">Analyser les identifiants collés</button></div>
        </div>`;
      if (!has) return msg + loader;
      const au = S.fia.audit;
      const opts = (sel) => au ? au.mois.map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${esc(DHA.synth.libMois(m))}</option>`).join('') : '';
      const [pd, pf] = au ? fiaPeriode() : ['', ''];
      return `${msg}
        <div class="card"><h2>Audit des éléments de données</h2>
          <div class="small" style="margin-bottom:6px"><b>${S.fia.ids.length.toLocaleString('fr-FR')} élément(s) dans la liste.</b> Pour en charger une autre, utiliser « Remplacer la liste » en bas de page.</div>
          <div class="row"><label class="small">Début <input type="text" data-f="fiadeb" value="${esc(S.fia.debut)}" style="width:80px" placeholder="202301"></label>
          <label class="small">Fin <input type="text" data-f="fiafin" value="${esc(S.fia.fin || DHA.aud.moisPrecedent())}" style="width:80px"></label>
          <label class="small">Niveau district <input type="text" data-f="fiand" value="${esc(S.fia.nd || DHA.aud.niveaux(S.snap).district)}" style="width:50px"></label>
          <label class="small">Niveau formation sanitaire <input type="text" data-f="fianf" value="${esc(S.fia.nf || DHA.aud.niveaux(S.snap).formation)}" style="width:50px"></label>
          <label class="small">Source des valeurs <select data-f="fiasrc"><option value="auto" ${(S.fia.source || 'auto') === 'auto' ? 'selected' : ''}>Automatique</option><option value="analytics" ${S.fia.source === 'analytics' ? 'selected' : ''}>Tables analytiques</option><option value="direct" ${S.fia.source === 'direct' ? 'selected' : ''}>Valeurs saisies (lecture directe)</option></select></label>
          <button class="b p" data-a="fialance" ${S.fia.busy ? 'disabled' : ''}>${S.fia.busy ? 'Audit en cours…' : "Lancer l'audit"}</button>${S.fia.busy && S.fia.mode === 'direct' ? '<button class="b" data-a="fiastop">Arrêter et garder le partiel</button>' : ''}</div>
          <div class="small muted" id="fiaprog">${esc(S.fia.prog || (au ? 'Audit terminé.' : 'Les valeurs sont lues par district (niveau ' + (S.fia.nd || DHA.aud.niveaux(S.snap).district) + '). Les listes de centres se font au niveau des formations sanitaires (niveau ' + (S.fia.nf || DHA.aud.niveaux(S.snap).formation) + '). Ces niveaux sont reconnus automatiquement : ne les changer que s\'ils sont faux.'))}</div>
          ${au && au.erreurs.length ? `<div class="warn"><b>Parties non lues :</b><ul class="l">${au.erreurs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        </div>
        ${au ? `<div class="row">
          <label class="small">Période du <select data-f="fiapd">${opts(pd)}</select></label>
          <label class="small">au <select data-f="fiapf">${opts(pf)}</select></label>
          <select data-f="fiav"><option value="">Tous les verdicts</option>${Object.entries(DHA.synth.VERDICTS).map(([k, l]) => `<option value="${k}" ${S.fia.v === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <input type="search" data-f="fiaq" placeholder="Rechercher un nom ou un identifiant" value="${esc(S.fia.q)}" class="grow" style="min-width:220px">
          <button class="b p" data-a="fiarpt">Rapport (HTML)</button>
          <button class="b" data-a="fiacsv">Tableau (CSV)</button>
        </div>` : ''}
        <div id="fiares"></div>
        <details class="card" style="margin-top:12px"><summary>Remplacer la liste</summary>${loader.replace('<h2>Remplacer la liste</h2>', '')}</details>`;
    }
    function fiaTable(cols, rows, max) {
      const part = rows.slice(0, max || 300);
      return `<table class="t"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${part.map((r) => `<tr>${r.map((c) => `<td class="small">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${rows.length > part.length ? `<div class="small muted">${part.length.toLocaleString('fr-FR')} premières lignes affichées sur ${rows.length.toLocaleString('fr-FR')} : le CSV les contient toutes.</div>` : ''}`;
    }
    function fiaDetail(l) {
      const Y = DHA.synth, ch = S.fia.charges[l.id] || {}, lst = l.q[2].listes || {};
      const nbf = (n) => Number(n).toLocaleString('fr-FR');
      const lignes = (q) => q.lignes.map((t) => `<div class="small">${esc(t)}</div>`).join('');
      const mini = (t) => `<div class="small muted" style="margin-bottom:2px"><b>${esc(t)}</b></div>`;
      const q3 = lignes(l.q[2])
        + (lst.silencieuses && lst.silencieuses.length ? `<details><summary class="small">${lst.silencieuses.length} centre(s) sans aucun rapport</summary>${fiaTable(['Centre', 'District'], lst.silencieuses.map((o) => [o.name, o.district]), 500)}</details>` : '')
        + (lst.irregulieres && lst.irregulieres.length ? `<details><summary class="small">${lst.irregulieres.length} centre(s) irréguliers</summary>${fiaTable(['Centre', 'District', 'Mois rapportés'], lst.irregulieres.map((o) => [o.name, o.district, o.n + ' sur ' + lst.mois]), 500)}</details>` : '')
        + (lst.ds ? (ch.centresElement ? `<details open><summary class="small">${nbf(ch.centresElement.length)} centre(s) ont envoyé le rapport sans renseigner cet élément</summary>${fiaTable(['Centre', 'District', 'Mois renseignés'], ch.centresElement.map((o) => [o.centre, o.district, o.renseignes + ' sur ' + o.rapports]), 500)}</details>` : `<div class="row"><button class="b" data-a="fiace" data-v="${esc(l.id)}" ${ch.busy ? 'disabled' : ''}>${ch.busy === 'ce' ? 'Lecture…' : "Voir les centres qui n'ont pas renseigné l'élément"}</button></div>`) : '');
      const aDesRegles = l.q[3].lignes.some((t) => /non respecté/.test(t));
      const q4 = lignes(l.q[3])
        + (ch.centresMois ? `<details open><summary class="small">${nbf(ch.centresMois.length)} centre(s)-mois en écart</summary>${fiaTable(['Contrôle', 'Centre', 'District', 'Mois', 'Valeur', 'Comparée à', 'Écart'], ch.centresMois.map((o) => [o.regle, o.centre, o.district, Y.libMois(o.pe), nbf(o.l), nbf(o.r), '+' + nbf(o.ecart)]), 300)}<div class="row"><button class="b" data-a="fiacmcsv" data-v="${esc(l.id)}">Exporter les centres-mois (CSV)</button></div></details>`
          : aDesRegles ? `<div class="row"><button class="b" data-a="fiacm" data-v="${esc(l.id)}" ${ch.busy ? 'disabled' : ''}>${ch.busy === 'cm' ? 'Lecture…' : 'Identifier les centres-mois'}</button> <span class="small muted">${esc(ch.prog || 'Relit DHIS2 au niveau des formations sanitaires.')}</span></div>` : '');
      return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:10px;padding:8px 12px 12px;background:#fafbfc">`
        + [[0, lignes(l.q[0])], [1, lignes(l.q[1])], [2, q3], [3, q4]].map(([i, h]) => `<div style="border:1px solid #d9dee4;background:#fff;padding:8px 10px">${mini(l.q[i].titre)}${h}</div>`).join('') + '</div>';
    }
    function drawFia() {
      const el = $('#fiares');
      if (!el) return;
      if (!S.fia.audit) { el.innerHTML = '<div class="muted small">Lancer l\'audit pour obtenir, élément par élément, un verdict et les réponses aux quatre questions : doublons, disponibilité, centres qui ne rapportent pas, valeurs cohérentes.</div>'; return; }
      if (S.fia.audit.vide) { el.innerHTML = `<div class="warn"><b>DHIS2 n'a renvoyé aucune valeur pour ces éléments sur cette période.</b> L'audit ne peut donc pas conclure : aucun verdict n'est donné.<ul class="l">${(S.fia.audit.diag || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="small muted">Causes possibles : tables analytiques non générées ou anciennes, période sans données, éléments non agrégés par analytics.</div></div>`; return; }
      const [d, f] = fiaPeriode();
      const toutes = DHA.synth.toutes(fiaEnv(), d, f);
      const q = S.fia.q.trim().toLowerCase();
      const lignes = toutes.filter((l) => (!S.fia.v || l.verdict === S.fia.v) && (!q || (l.name + ' ' + l.id).toLowerCase().includes(q)));
      const n = (v) => toutes.filter((l) => l.verdict === v).length;
      const COL = { utilisable: '#2f6b3f', reserves: '#8a5a00', non: '#a3262a' };
      const ordre = { non: 0, reserves: 1, utilisable: 2 };
      const themes = [...new Set(lignes.map((l) => l.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
      const grid = 'display:grid;grid-template-columns:2.4fr 1fr 1fr 1fr 3fr;gap:12px;padding:8px 10px;align-items:start';
      const kp = (k) => `<div class="kpi"><b style="color:${COL[k]}">${n(k)}</b><span>${esc(DHA.synth.VERDICTS[k])}</span></div>`;
      el.innerHTML = `<div class="grid" style="margin:10px 0">${kp('utilisable')}${kp('reserves')}${kp('non')}</div>
        <div class="small muted" style="margin-bottom:6px">Cliquer sur un élément pour afficher les réponses aux quatre questions. ${lignes.length.toLocaleString('fr-FR')} élément(s) affiché(s).</div>
        <div style="${grid};background:#f5f7fa;font-weight:600;font-size:13px;border-bottom:1px solid #d9dee4"><span>Élément</span><span>Verdict</span><span>Utilisable à partir de</span><span>Districts à exclure</span><span>Raison</span></div>
        ${themes.map((t) => `<div class="small muted" style="padding:5px 10px;background:#f5f7fa;font-weight:600;text-transform:uppercase;border-bottom:1px solid #d9dee4">${esc(t)}</div>` + lignes.filter((l) => l.theme === t).sort((a, b) => ordre[a.verdict] - ordre[b.verdict] || a.name.localeCompare(b.name, 'fr')).map((l) => `<details class="fel" data-id="${esc(l.id)}" ${S.fia.open[l.id] ? 'open' : ''} style="border-bottom:1px solid #d9dee4">
          <summary style="${grid};cursor:pointer;list-style:none;font-size:13px"><span><span class="fia-arrow" style="display:inline-block;width:14px;color:#616e7c">${S.fia.open[l.id] ? '▾' : '▸'}</span>${esc(l.name)}<div class="mono" style="margin-left:14px">${esc(l.id)}</div></span>
          <b style="color:${COL[l.verdict]}">${esc(DHA.synth.VERDICTS[l.verdict])}</b><span>${l.depuis ? esc(DHA.synth.libMois(l.depuis)) : l.verdict === 'non' ? '—' : 'Début de la période'}</span><span class="muted">${esc(l.exclus.slice(0, 3).join(', ') + (l.exclus.length > 3 ? ' +' + (l.exclus.length - 3) : '')) || '—'}</span><span class="muted">${esc(l.raison)}</span></summary>
          ${S.fia.open[l.id] ? fiaDetail(l) : ''}</details>`).join('')).join('')}`;
      el.querySelectorAll('details.fel').forEach((dt) => dt.addEventListener('toggle', () => {
        const id = dt.dataset.id, ouvert = dt.open;
        if (!!S.fia.open[id] === ouvert) return;
        S.fia.open[id] = ouvert;
        drawFia();
      }));
    }
    async function fiaCharge(id, kind) {
      const env = fiaEnv(), [d, f] = fiaPeriode();
      const ch = S.fia.charges[id] = S.fia.charges[id] || {};
      ch.busy = kind; ch.prog = ''; drawFia();
      try {
        const say = (t) => { ch.prog = t; const e = box.querySelector('[data-a="fiacm"][data-v="' + id + '"]'); if (e && e.nextElementSibling) e.nextElementSibling.textContent = t; };
        if (kind === 'cm') ch.centresMois = await DHA.synth.centresMois(S.fia.apiLue || opt.api, env, id, d, f, say);
        else ch.centresElement = await DHA.synth.centresElement(S.fia.apiLue || opt.api, env, id, d, f, say);
      } catch (err) { ch.prog = 'Lecture interrompue : ' + (err && err.message ? err.message : err); }
      ch.busy = false; drawFia();
    }

    /* ----- dataset d'un formulaire : brut, flag, clean ----- */

    const nf = (n) => Number(n).toLocaleString('fr-FR');
    // éléments « Non utilisables » du dernier audit
    function dsetNon() {
      if (!S.fia.audit || S.fia.audit.vide) return new Set();
      const [d, f] = fiaPeriode();
      return new Set(DHA.synth.toutes(fiaEnv(), d, f).filter((l) => l.verdict === 'non').map((l) => l.id));
    }
    function vDset() {
      const T = S.dset, ds = T.ds, fin = T.fin || DHA.aud.moisPrecedent(), debut = T.debut || fin.slice(0, 4) + '01';
      const non = T.form && !T.busy ? dsetNon() : new Set();
      const exclus = T.form ? DHA.elementsFormulaire(S.snap, T.form).numeriques.filter((id) => non.has(id)).length : 0;
      return `${T.msg ? `<div class="${T.msg.k}">${esc(T.msg.t)}</div>` : ''}
        <div class="card"><h2>Construire le dataset d'un formulaire</h2>
          <p class="muted" style="margin-top:0">Une ligne par centre et par période. Pour chaque élément : la valeur brute, jamais modifiée, le signalement, et la valeur clean issue de vos décisions. Rien n'est modifié dans DHIS2.</p>
          <div class="row"><select data-f="dsform" style="max-width:420px" ${T.busy ? 'disabled' : ''}><option value="">Choisir un formulaire</option>${formOptions(T.form)}</select>
          <label class="small">Début <input type="text" data-f="dsdeb" value="${esc(debut)}" style="width:80px"></label>
          <label class="small">Fin <input type="text" data-f="dsfin" value="${esc(fin)}" style="width:80px"></label>
          ${T.busy ? '<button class="b" data-a="dsstop">Arrêter</button>' : `<button class="b p" data-a="dslire">${ds ? 'Relire les valeurs' : 'Lire les valeurs'}</button>`}</div>
          ${exclus ? `<div class="row"><label class="small"><input type="checkbox" data-a="dsnon" ${T.sansNon ? 'checked' : ''}> Laisser de côté les ${exclus} élément(s) « Non utilisables » du dernier audit</label></div>` : ''}
          <div class="small muted" id="dsprog">${esc(T.prog)}</div>
        </div><div id="dsres"></div>`;
    }
    const dsetStatut = (c) => (S.dset.ds.dec.get(c.key) || {}).action || (DHA.dataset.doffice(S.dset.ds, c) ? 'office' : 'todo');
    function dsetResume() {
      const T = S.dset, ds = T.ds, Y = DHA.dataset, l = Y.resume(ds);
      const ligne = (x) => `<tr data-k="${x.k}"><td><label><input type="checkbox" data-a="dsreg" data-v="${esc(x.code)}" ${x.active ? 'checked' : ''}> ${esc(x.nom)}</label>${x.exemple ? `<div class="small muted">Exemple : ${esc(x.exemple)}</div>` : ''}</td>
        <td class="n">${nf(x.nKo)}</td><td class="n">${x.part === null ? '' : Math.round(x.part * 100) + ' %'}</td><td class="n">${x.nNj ? nf(x.nNj) : ''}</td><td class="n">${x.active ? nf(x.aDecider) : ''}</td>
        <td>${x.active && x.aDecider ? `<select class="dsract"><option value="">Choisir</option><option value="garder">Tout garder</option><option value="vider">Tout vider</option><option value="mediane">Remplacer par la médiane</option></select> <input type="text" class="dsrmot" placeholder="Motif" style="width:130px"> <button class="b" data-a="dsrregle">Appliquer</button>` : ''}</td></tr>`;
      const table = (a) => `<table><thead><tr><th>Contrôle (coché : appliqué)</th><th class="n">Écarts</th><th class="n" title="Part des lignes jugées qui ne respectent pas le contrôle">% des lignes</th><th class="n" title="Lignes non jugées : la valeur à laquelle comparer n'est pas renseignée">Non jugées</th><th class="n">Valeurs à décider</th><th style="min-width:260px">Action sur tout le contrôle</th></tr></thead><tbody>${a.map(ligne).join('')}</tbody></table>`;
      const off = l.filter((x) => !x.active), on = l.filter((x) => x.active);
      const opt = (k, t) => `<label class="small"><input type="checkbox" data-a="dsopt" data-v="${k}" ${ds.opt[k] ? 'checked' : ''}> ${t}</label>`;
      return `<div class="card"><h2>Résumé par contrôle</h2>
        <div class="row">${opt('suspect', 'Ne signaler que la valeur la plus probablement fautive, quand un indice existe')}${opt('garderInhabituelles', 'Garder dans clean les valeurs seulement inhabituelles')}${opt('zero', 'Compter une valeur absente comme zéro')}</div>
        ${off.length ? `<details ${T.voirOff ? 'open' : ''}><summary><b>${off.length} contrôle(s) à relire, non appliqués</b> : aucune valeur n'est signalée par eux</summary><p class="small muted">Ils sont non respectés dans au moins 20 % des lignes, ou décochés par vous. Cocher un contrôle qui est juste.</p>${table(off)}</details>` : ''}
        ${on.length ? `<details ${T.voirOn === false ? '' : 'open'}><summary><b>${on.length} contrôle(s) appliqué(s)</b></summary>${table(on)}</details>` : ''}</div>`;
    }

    function dsetFiltre() {
      const T = S.dset, ds = T.ds, q = T.q.trim().toLowerCase();
      return [...ds.cells.values()].filter((c) => (!T.prio || c.p === Number(T.prio)) && (T.ctl === '' || c.ctl.includes(Number(T.ctl))) && (T.el === '' || c.c === Number(T.el)) && (!T.st || dsetStatut(c) === T.st)
        && (!q || (ds.rows[c.r].nom + ' ' + ds.rows[c.r].service + ' ' + ds.rows[c.r].dist + ' ' + ds.rows[c.r].pe).toLowerCase().includes(q))).sort((a, b) => a.p - b.p || a.key - b.key);
    }
    function drawDset() {
      const el = $('#dsres'), T = S.dset, ds = T.ds;
      if (!el) return;
      if (!ds) { el.innerHTML = ''; return; }
      const Y = DHA.dataset, b = Y.bilan(ds), all = dsetFiltre();
      const pages = Math.max(1, Math.ceil(all.length / PAGE));
      T.page = Math.max(0, Math.min(T.page, pages - 1));
      const kp = (n, l) => `<div class="kpi"><b>${nf(n)}</b><span>${l}</span></div>`;
      const resume = dsetResume();
      const nCtl = new Map(), nEl = new Map();
      ds.cells.forEach((c) => { c.ctl.forEach((k) => nCtl.set(k, (nCtl.get(k) || 0) + 1)); nEl.set(c.c, (nEl.get(c.c) || 0) + 1); });
      const acts = (sel, sans) => Object.entries(Y.ACTIONS).filter(([k]) => k !== sans).map(([k, l]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
      const v = (x) => (Number.isNaN(x) ? '<span class="muted">vide</span>' : nf(x));
      const lignes = all.slice(T.page * PAGE, (T.page + 1) * PAGE);
      el.innerHTML = `
        <div class="small muted" style="margin-bottom:6px"><b>${esc(ds.formNom)}</b>, ${esc(ds.periodes[0])} à ${esc(ds.periodes[ds.periodes.length - 1])}, ${ds.ids.length} élément(s).</div>
        ${ds.erreurs.length ? `<div class="err"><b>Dataset incomplet : lectures en échec.</b><ul class="l">${ds.erreurs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${ds.nonNum ? `<div class="warn">${nf(ds.nonNum)} valeur(s) non numérique(s) ignorée(s).</div>` : ''}
        <div class="grid" style="margin:10px 0">${kp(ds.rows.length, 'lignes (centre et période)')}${kp(ds.nVal, 'valeurs saisies lues')}${kp(b.signalees, 'valeurs signalées')}${kp(b.doffice, 'inhabituelles, gardées')}${kp(b.aDecider, 'à décider')}${kp(b.priorite[1], 'dont priorité haute')}${kp(b.decidees, 'décidées')}</div>
        ${ds.echecs.length ? `<div class="row"><button class="b p" data-a="dsrelire" ${T.busy ? 'disabled' : ''}>Relire seulement les ${ds.echecs.length} lecture(s) en échec</button><span class="small muted">Les contrôles qui dépendent de ces valeurs ne sont pas évalués pour ces périodes.</span></div>` : ''}
        <div class="row"><button class="b p" data-a="dsfull">Dataset complet (CSV)</button><button class="b" data-a="dsclean">Dataset clean seul (CSV)</button><button class="b" data-a="dsjour" ${ds.journal.length ? '' : 'disabled'}>Journal des actions (CSV)</button><button class="b" data-a="dsdico">Dictionnaire des colonnes (CSV)</button>
          <button class="b" data-a="dsverif">Vérifier les colonnes clean</button><span class="grow"></span><button class="b" data-a="dssave" ${ds.dec.size ? '' : 'disabled'}>Enregistrer les décisions</button><label class="b">Reprendre des décisions<input type="file" accept=".json,application/json" data-a="dsload"></label></div>
        ${b.aDecider ? `<div class="warn">${nf(b.aDecider)} valeur(s) signalée(s) sans décision : elles restent vides dans les colonnes clean.</div>` : ''}
        ${T.verif ? (T.verif.length ? `<div class="warn"><b>Écarts qui subsistent entre valeurs clean</b> (valeurs gardées, corrigées ou estimées) :<ul class="l">${T.verif.map((x) => `<li>${esc(x.nom)} : ${nf(x.n)} ligne(s)</li>`).join('')}</ul></div>` : '<div class="ok">Aucun écart ne subsiste entre les valeurs clean comparées.</div>') : ''}
        ${resume}
        ${ds.ecartes.length ? `<details class="small"><summary>${ds.ecartes.length} contrôle(s) non évalué(s)</summary><ul class="l">${ds.ecartes.map((x) => `<li>${esc(x.nom)} : ${esc(x.raison)}</li>`).join('')}</ul></details>` : ''}
        <div class="fbar">
          <label class="flt"><span>Priorité</span><select data-f="dsprio"><option value="">Toutes</option>${Object.entries(Y.PRIORITES).map(([k, l]) => `<option value="${k}" ${String(T.prio || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="flt"><span>Contrôle</span><select data-f="dsctl" style="max-width:280px"><option value="">Tous</option>${ds.ctl.map((c, i) => (nCtl.get(i) ? `<option value="${i}" ${String(T.ctl) === String(i) ? 'selected' : ''}>${esc(c.nom)} (${nf(nCtl.get(i))})</option>` : '')).join('')}</select></label>
          <label class="flt"><span>Élément</span><select data-f="dsel" style="max-width:280px"><option value="">Tous</option>${ds.noms.map((n, i) => (nEl.get(i) ? `<option value="${i}" ${String(T.el) === String(i) ? 'selected' : ''}>${esc(n)} (${nf(nEl.get(i))})</option>` : '')).join('')}</select></label>
          <label class="flt"><span>Décision</span><select data-f="dsst"><option value="">Toutes</option><option value="todo" ${T.st === 'todo' ? 'selected' : ''}>À décider</option><option value="office" ${T.st === 'office' ? 'selected' : ''}>Gardée d'office</option>${acts(T.st)}</select></label>
          <label class="flt"><span>Centre, district ou période</span><input type="search" data-f="dsq" value="${esc(T.q)}"></label>
        </div>
        <div class="card"><b class="small">Rapport des valeurs à vérifier dans les registres</b>
          <div class="row"><select id="dsrd"><option value="">Tous les districts</option>${[...new Set(ds.rows.map((w) => w.dist).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr')).map((d) => `<option value="${esc(d)}" ${T.rd === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select><button class="b" data-a="dsrap">Rapport (HTML, imprimable)</button><button class="b" data-a="dsrapcsv">Tableau (CSV)</button></div>
          <div class="small muted">Les filtres Contrôle et Élément ci-dessus s'appliquent. Les valeurs déjà gardées ou corrigées et les contrôles non appliqués n'y figurent pas.</div></div>
        <div class="card"><b class="small">Appliquer une action aux ${nf(all.length)} valeur(s) du filtre</b>
          <div class="row"><select id="dsbact"><option value="">Choisir une action</option>${acts('', 'corriger')}<option value="annuler">Annuler la décision</option></select><input type="text" id="dsbmot" placeholder="Motif (conseillé)" class="grow"><button class="b p" data-a="dsbulk" ${all.length ? '' : 'disabled'}>Appliquer aux ${nf(all.length)}</button></div>
          <div class="small muted">Quand un contrôle compare plusieurs éléments et qu'aucun indice ne désigne une valeur, toutes sont signalées. Choisir un élément pour n'agir que sur lui.</div></div>
        <table id="dsvaleurs"><thead><tr><th>Centre</th><th>Période</th><th>Élément</th><th class="n">Brute</th><th>Signalement</th><th class="n">Clean</th><th style="min-width:300px">Action</th></tr></thead><tbody>
        ${lignes.map((c) => { const w = ds.rows[c.r], d = ds.dec.get(c.key); return `<tr data-k="${c.key}"><td>${esc(w.nom)}<div class="small muted">${esc(w.dist)}${w.service ? ' · service : ' + esc(w.service) : ''}</div></td><td>${esc(w.pe)}</td><td>${esc(ds.noms[c.c])}</td><td class="n">${v(w.v[c.c])}</td><td class="small">${Y.raisons(ds, c).map(esc).join('<br>')}</td><td class="n">${d ? v(d.val) : Y.doffice(ds, c) ? v(w.v[c.c]) + '<div class="small muted">d\'office</div>' : '<span class="badge moyenne">à décider</span>'}</td>
          <td><select class="dsact"><option value="">Choisir</option>${acts(d && d.action)}${d ? '<option value="annuler">Annuler la décision</option>' : ''}</select> <input type="text" class="dsval" placeholder="Valeur" style="width:70px" value="${d && d.action === 'corriger' ? esc(d.val) : ''}"> <input type="text" class="dsmot" placeholder="Motif" style="width:130px" value="${esc(d ? d.motif : '')}"> <button class="b" data-a="dsone">Valider</button></td></tr>`; }).join('')}
        </tbody></table>
        ${pages > 1 ? `<div class="row"><button class="b" data-a="dspg" data-v="-1" ${T.page === 0 ? 'disabled' : ''}>Précédent</button><span class="small muted">page ${T.page + 1} sur ${pages}</span><button class="b" data-a="dspg" data-v="1" ${T.page >= pages - 1 ? 'disabled' : ''}>Suivant</button></div>` : ''}`;
    }
    async function dsetLire() {
      const T = S.dset;
      if (!opt.api) { T.msg = { k: 'err', t: 'La lecture des valeurs demande d\'ouvrir l\'outil dans DHIS2.' }; render(); return; }
      if (!T.form) { T.msg = { k: 'err', t: "Choisir d'abord un formulaire." }; render(); return; }
      const non = T.sansNon ? dsetNon() : new Set();
      const ids = DHA.elementsFormulaire(S.snap, T.form).numeriques.filter((id) => !non.has(id));
      const fin = T.fin || DHA.aud.moisPrecedent(), debut = T.debut || fin.slice(0, 4) + '01', ancien = T.ds;
      T.busy = true; T.stop = false; T.msg = null; T.prog = 'Démarrage'; render();
      try {
        const ds = await DHA.dataset.construire(opt.api, S.snap, { form: T.form, ids, debut, fin, stop: () => T.stop, onProgress: (t) => { T.prog = t; const e = $('#dsprog'); if (e) e.textContent = t; } });
        let suite = '';
        if (ancien && ancien.dec.size) {
          if (ancien.form === ds.form) { const x = DHA.dataset.importeDecisions(ds, DHA.dataset.exporteDecisions(ancien)); suite = ` ${nf(x.repris)} décision(s) reprises${x.ignores ? `, ${nf(x.ignores)} écartées car la valeur a changé ou n'est plus dans le dataset` : ''}.`; }
          else { download(`decisions_dataset_${ancien.form}_${stamp()}.json`, JSON.stringify(DHA.dataset.exporteDecisions(ancien)), 'application/json'); suite = ' Les décisions du formulaire précédent ont été enregistrées dans un fichier.'; }
        }
        Object.assign(T, { ds, ctl: '', el: '', st: 'todo', prio: '', q: '', page: 0, verif: null });
        T.msg = ds.rows.length ? { k: ds.erreurs.length ? 'warn' : 'ok', t: 'Lecture terminée.' + suite } : { k: 'warn', t: 'Aucune valeur saisie trouvée pour ce formulaire sur cette période.' };
      } catch (err) { T.msg = { k: 'err', t: 'Lecture interrompue : ' + (err && err.message ? err.message : err) }; }
      T.busy = false; T.prog = ''; render();
    }
    async function dsetRelire() {
      const T = S.dset;
      T.busy = true; T.stop = false; T.msg = null; T.prog = 'Relecture'; render();
      try {
        const x = await DHA.dataset.relire(opt.api, T.ds, { stop: () => T.stop, onProgress: (t) => { T.prog = t; const e = $('#dsprog'); if (e) e.textContent = t; } });
        T.msg = x.restent ? { k: 'warn', t: `${nf(x.restent)} lecture(s) restent en échec. Réessayer plus tard.` } : { k: 'ok', t: 'Toutes les lectures en échec ont été reprises.' };
        Object.assign(T, { ctl: '', el: '', page: 0, verif: null });
      } catch (err) { T.msg = { k: 'err', t: 'Relecture interrompue : ' + (err && err.message ? err.message : err) }; }
      T.busy = false; T.prog = ''; render();
    }
    function dsetApplique(cells, action, o) {
      const T = S.dset;
      try {
        const x = DHA.dataset.applique(T.ds, cells, action, o);
        T.verif = null;
        T.msg = { k: x.refus ? 'warn' : 'ok', t: `${nf(x.faits)} valeur(s) traitée(s).${x.refus ? ` ${nf(x.refus)} non traitée(s) : moins de 3 valeurs fiables autour pour calculer une médiane.` : ''} Penser à enregistrer les décisions avant de fermer la page.` };
      } catch (err) { T.msg = { k: 'err', t: err.message }; }
      render();
    }

    function drawTgt() {
      const el = $('#tres');
      if (!el) return;
      const all = tgtRows();
      const kp = (n, l) => `<div class="kpi"><b>${n.toLocaleString('fr-FR')}</b><span>${l}</span></div>`;
      const dashAll = new Set();
      all.forEach((r) => r.dashboards.forEach((d) => dashAll.add(d)));
      $('#tgtkpi').innerHTML = `<div class="grid" style="margin-bottom:12px">${kp(all.length, 'identifiants')}${kp(all.filter((r) => !r.found).length, 'introuvables')}${kp(all.filter((r) => r.found && !r.direct.length).length, 'sans dépendant')}${kp(all.filter((r) => r.direct.length).length, 'avec dépendants directs')}${kp(all.reduce((a, r) => a + r.direct.length, 0), 'dépendants directs')}${kp(all.reduce((a, r) => a + r.indirect.length, 0), 'dépendants indirects')}${kp(dashAll.size, 'tableaux de bord concernés')}</div>`;
      const rows = tgtFiltered();
      const badge = (s) => `<span class="badge ${s === 'Introuvable' ? 'haute' : s === 'À rediriger' ? 'moyenne' : 'info'}">${s}</span>`;
      el.innerHTML = `<div class="small muted" style="margin:4px 0">${rows.length.toLocaleString('fr-FR')} indicateur(s) affiché(s)</div>
        <table><thead><tr><th>Indicateur</th><th>Statut</th><th class="n">Directs</th>${TCOLS.map(([, l]) => `<th class="n">${l}</th>`).join('')}<th class="n">Autres</th><th class="n" title="Objets qui dépendent d'un autre indicateur lui-même basé sur celui-ci">Indirects</th><th>Groupes</th><th>Tableaux de bord</th><th></th></tr></thead><tbody>
        ${rows.map((r) => {
          const det = r.found && r.direct.length
            ? `<details><summary>${esc(r.name)}</summary><div class="small" style="margin:6px 0 4px"><b>Dépendants directs</b><ul class="l">${r.direct.map((u) => `<li>${esc(u.name)} <span class="muted">${esc(u.t)}</span>${u.dashboards.length ? `<div class="muted">dans : ${esc(u.dashboards.join(' ; '))}</div>` : ''}</li>`).join('')}</ul>${r.indirect.length ? `<b>Dépendants indirects</b><ul class="l">${r.indirect.map((u) => `<li>${esc(u.name)} <span class="muted">${esc(u.t)} · via ${esc(u.via)}</span></li>`).join('')}</ul>` : ''}</div></details>`
            : esc(r.name || '(introuvable)');
          return `<tr><td>${det}<div class="mono">${esc(r.id)}</div></td><td>${badge(tgtStatus(r))}</td><td class="n">${r.direct.length}</td>${TCOLS.map(([k]) => `<td class="n">${r.counts[k] || ''}</td>`).join('')}<td class="n">${tgtOther(r) || ''}</td><td class="n">${r.indirect.length || ''}</td><td class="small">${esc(r.groups.join(' ; '))}</td><td class="small">${esc(r.dashboards.join(' ; '))}</td><td>${r.found ? `<button class="b" data-a="tgtgo" data-v="${esc(r.id)}">Schéma</button>` : ''}</td></tr>`;
        }).join('')}
        </tbody></table>`;
    }

    /* ----- dépendances ----- */

    function depSource() {
      return S.dep.kind === 'indicators' ? S.snap.data.indicators || [] : S.snap.data.dataElements || [];
    }

    /* ----- recherche globale par nom ----- */
    const SRCH_TYPES = [['indicators', 'Indicateurs'], ['indicatorGroups', "Groupes d'indicateurs"], ['dataElements', 'Éléments de données'], ['dataElementGroups', "Groupes d'éléments"], ['dataSets', 'Formulaires'], ['dashboards', 'Tableaux de bord'], ['visualizations', 'Visualisations'], ['maps', 'Cartes'], ['eventVisualizations', "Visualisations d'événements"], ['categories', 'Catégories'], ['organisationUnitGroups', "Groupes d'unités d'organisation"], ['validationRules', 'Règles de validation'], ['predictors', 'Prédicteurs'], ['programs', 'Programmes'], ['programIndicators', 'Indicateurs de programme'], ['constants', 'Constantes'], ['categoryCombos', 'Combinaisons de catégories'], ['optionSets', "Jeux d'options"], ['programStages', 'Stages de programme'], ['trackedEntityAttributes', 'Attributs'], ['organisationUnits', "Unités d'organisation"]];
    const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    function srchAll() {
      if (S.srchCache && S.srchCache.snap === S.snap) return S.srchCache.rows;
      const D = S.snap.data, rows = [];
      SRCH_TYPES.forEach(([k, label]) => (D[k] || []).forEach((o) => {
        let extra = '';
        if (k === 'indicators') extra = (o.indicatorGroups || []).map((g) => g.name).join(' ; ');
        else if (k === 'dataElements') extra = (o.dataElementGroups || []).map((g) => g.name).join(' ; ');
        else if (k === 'indicatorGroups') extra = o.indicators !== undefined ? o.indicators + ' indicateur(s)' : '';
        else if (k === 'dataElementGroups') extra = o.dataElements !== undefined ? o.dataElements + " élément(s)" : '';
        rows.push({ k, label, id: o.id, name: o.name || '', code: o.code || '', extra, f: fold(`${o.name} ${o.code || ''} ${o.shortName || ''} ${o.id}`) });
      }));
      S.srchCache = { snap: S.snap, rows };
      return rows;
    }
    function srchFiltered() {
      const q = fold(S.srch.q.trim()).split(/\s+/).filter(Boolean);
      return srchAll().filter((r) => (!S.srch.type || r.k === S.srch.type) && q.every((w) => r.f.includes(w)));
    }
    function vSrch() {
      return `
        <div class="card">
          <h2>Recherche par nom</h2>
          <p class="small muted">Recherche dans toutes les collections de l'instantané (nom, code, identifiant), sans tenir compte des accents ni des majuscules. Plusieurs mots : tous doivent apparaître.</p>
          <input type="search" id="sq" data-f="sq" placeholder="Ex. : paludisme, couverture, favoris" value="${esc(S.srch.q)}" style="width:100%">
          <div class="chips" id="schips" style="margin-top:8px"></div>
          <div class="small muted" id="scount" style="margin:8px 0"></div>
          <div id="stable"></div>
          <div class="row" id="spager"></div>
        </div>`;
    }
    function drawSrch() {
      const PS = 100;
      const base = S.srch.type;
      S.srch.type = '';
      const all = srchFiltered();
      S.srch.type = base;
      const counts = {};
      all.forEach((r) => { counts[r.k] = (counts[r.k] || 0) + 1; });
      $('#schips').innerHTML = `<button class="chip ${!base ? 'on' : ''}" data-a="stype" data-v="">Tous (${all.length.toLocaleString('fr-FR')})</button>` + SRCH_TYPES.filter(([k]) => counts[k]).map(([k, l]) => `<button class="chip ${base === k ? 'on' : ''}" data-a="stype" data-v="${k}">${esc(l)} (${counts[k]})</button>`).join('');
      const rows = base ? all.filter((r) => r.k === base) : all;
      const pages = Math.max(1, Math.ceil(rows.length / PS));
      S.srch.page = Math.min(S.srch.page, pages - 1);
      const slice = rows.slice(S.srch.page * PS, (S.srch.page + 1) * PS);
      $('#scount').textContent = S.srch.q.trim() ? `${rows.length.toLocaleString('fr-FR')} résultat(s)` : `${rows.length.toLocaleString('fr-FR')} objet(s) au total. Saisir un mot pour filtrer.`;
      $('#stable').innerHTML = rows.length
        ? `<table class="t"><thead><tr><th>Type</th><th>Nom</th><th>Identifiant</th><th>Code</th><th>Groupes / contenu</th><th></th></tr></thead><tbody>${slice.map((r) => `<tr><td class="small">${esc(r.label)}</td><td>${esc(r.name)}</td><td class="mono">${esc(r.id)}${metaToggle('s:' + r.id, r.id)}</td><td class="small">${esc(r.code)}</td><td class="small">${esc(r.extra)}</td><td style="white-space:nowrap">${r.k === 'indicators' || r.k === 'dataElements' ? `<button class="b" data-a="tgtgo" data-v="${esc(r.id)}">Schéma</button> <button class="b" data-a="cmpset" data-v="a|${esc(r.id)}" title="Utiliser comme objet A dans Comparer">A</button> <button class="b" data-a="cmpset" data-v="b|${esc(r.id)}" title="Utiliser comme objet B dans Comparer">B</button>` : ''}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Aucun résultat.</p>';
      $('#spager').innerHTML = pages > 1 ? `<button class="b" data-a="spg" data-v="-1" ${S.srch.page === 0 ? 'disabled' : ''}>Précédent</button><span class="small muted">Page ${S.srch.page + 1} / ${pages}</span><button class="b" data-a="spg" data-v="1" ${S.srch.page >= pages - 1 ? 'disabled' : ''}>Suivant</button><button class="b" data-a="scsv" style="margin-left:auto">Exporter (CSV)</button>` : `<button class="b" data-a="scsv" style="margin-left:auto">Exporter (CSV)</button>`;
    }

    /* ----- comparaison de deux objets d'un même instantané ----- */
    function cmpResolve(txt) {
      const q = String(txt || '').trim();
      if (!q) return { err: 'Renseignez les deux objets.' };
      const byId = S.idx.byId.get(q);
      if (byId) return { id: q };
      const fq = fold(q);
      const pool = [];
      ['indicators', 'dataElements'].forEach((k) => (S.snap.data[k] || []).forEach((o) => pool.push(o)));
      const exact = pool.filter((o) => fold(o.name) === fq);
      if (exact.length === 1) return { id: exact[0].id };
      const part = exact.length ? exact : pool.filter((o) => fold(o.name).includes(fq));
      if (part.length === 1) return { id: part[0].id };
      return { err: part.length ? `« ${q} » correspond à ${part.length} objets : précisez le nom ou saisissez l'identifiant (voir les suggestions).` : `« ${q} » est introuvable (indicateurs et éléments de données).` };
    }
    function cmpSuggest(which) {
      const el = $('#sug' + which);
      if (!el) return;
      const q = fold(S.cmp[which.toLowerCase()].trim());
      if (q.length < 2 || S.idx.byId.has(S.cmp[which.toLowerCase()].trim())) { el.innerHTML = ''; return; }
      const out = [];
      for (const k of ['indicators', 'dataElements']) {
        for (const o of S.snap.data[k] || []) { if (fold(o.name + ' ' + o.id).includes(q)) { out.push({ o, k }); if (out.length >= 8) break; } }
        if (out.length >= 8) break;
      }
      el.innerHTML = out.map(({ o, k }) => `<button class="b" style="display:block;width:100%;text-align:left;margin:2px 0" data-a="cmppick" data-v="${which}|${esc(o.id)}">${esc(o.name)} <span class="muted small">${k === 'indicators' ? 'indicateur' : 'élément'} · ${esc(o.id)}</span></button>`).join('');
    }
    function vCmp() {
      return `
        <div class="card">
          <h2>Comparer deux objets</h2>
          <p class="small muted">Compare deux indicateurs ou deux éléments de données de l'instantané chargé, champ par champ, avec leurs dépendances. Rien n'est relu dans DHIS2.</p>
          <div class="row" style="align-items:flex-start">
            <div style="flex:1;min-width:280px"><label class="small">Objet A</label><input type="text" id="cmpa" data-f="cmpa" placeholder="Identifiant ou nom" value="${esc(S.cmp.a)}" style="width:100%"><div id="sugA"></div></div>
            <div style="flex:1;min-width:280px"><label class="small">Objet B</label><input type="text" id="cmpb" data-f="cmpb" placeholder="Identifiant ou nom" value="${esc(S.cmp.b)}" style="width:100%"><div id="sugB"></div></div>
            <div style="align-self:flex-end"><button class="b p" data-a="cmprun">Comparer</button></div>
          </div>
          ${S.cmp.err ? `<div class="err">${esc(S.cmp.err)}</div>` : ''}
        </div>
        <div id="cres"></div>`;
    }
    function cmpDepsList(arr) {
      return arr.length ? `<ul class="l">${arr.map((u) => `<li>${esc(u.name)} <span class="muted small">${esc(u.t)}</span></li>`).join('')}</ul>` : '<div class="muted small">Aucun</div>';
    }
    function drawCmp() {
      const el = $('#cres');
      const r = S.cmp.res;
      if (!el || !r) return;
      const rows = r.fields.map((f) => `<tr class="${f.unread ? '' : f.same ? '' : 'cdiff'}"><th style="width:190px">${esc(f.label)}</th><td>${f.unread ? '<span class="muted small">non lu dans cet instantané (relire DHIS2)</span>' : esc(f.a) || '<span class="muted">vide</span>'}</td><td>${f.unread ? '' : esc(f.b) || '<span class="muted">vide</span>'}</td><td style="width:90px">${f.unread ? '' : f.same ? '<span class="badge info">identique</span>' : '<span class="badge moyenne">différent</span>'}</td></tr>`).join('');
      const fx = r.formula ? `<div class="small" style="margin:6px 0">Formule : ${r.formula.exact ? 'identique (hors espaces)' : r.formula.equiv ? "équivalente (l'ordre des termes est ignoré)" : 'différente'} · type d'indicateur ${r.formula.sameType ? 'identique' : 'différent'}</div>` : '';
      el.innerHTML = `
        <div class="card"><div class="${r.nDiff === 0 ? 'ok' : 'warn'}"><b>Conclusion :</b> ${esc(r.verdict)}.<div class="small">${r.nSame} champ(s) identique(s), ${r.nDiff} différent(s).</div></div>
          ${fx}
          <table style="margin-top:8px"><thead><tr><th>Champ</th><th>${esc(r.a.name)}<div class="mono">${esc(r.a.id)}</div></th><th>${esc(r.b.name)}<div class="mono">${esc(r.b.id)}</div></th><th></th></tr></thead><tbody>${rows}</tbody></table>
          <div class="small muted" style="margin-top:6px">Création : A ${esc(String(r.info.aCreated).slice(0, 19).replace('T', ' '))} · B ${esc(String(r.info.bCreated).slice(0, 19).replace('T', ' '))}. Dernière modification : A ${esc(String(r.info.aUpdated).slice(0, 19).replace('T', ' '))} · B ${esc(String(r.info.bUpdated).slice(0, 19).replace('T', ' '))}.</div>
        </div>
        <div class="card"><h2>Dépendances</h2>
          <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:12px;align-items:start">
            <div><b>Seulement A (${r.deps.onlyA.length})</b>${cmpDepsList(r.deps.onlyA)}</div>
            <div><b>En commun (${r.deps.common.length})</b>${cmpDepsList(r.deps.common)}</div>
            <div><b>Seulement B (${r.deps.onlyB.length})</b>${cmpDepsList(r.deps.onlyB)}</div>
          </div>
          <div class="small muted" style="margin-top:8px">Tableaux de bord concernés : A ${esc(r.deps.dashA.join(' ; ') || 'aucun')} · B ${esc(r.deps.dashB.join(' ; ') || 'aucun')}</div>
        </div>
        <div class="row"><button class="b" data-a="cmphtml">Exporter (HTML)</button><button class="b" data-a="cmpcsv">Exporter (CSV)</button></div>`;
    }
    function cmpReport(r) {
      const m = (S.snap && S.snap.meta) || {};
      const rows = r.fields.filter((f) => !f.unread).map((f) => `<tr><th>${esc(f.label)}</th><td>${esc(f.a)}</td><td>${esc(f.b)}</td><td>${f.same ? '<span class="badge info">identique</span>' : '<span class="badge moyenne">différent</span>'}</td></tr>`).join('');
      const ul = (a) => (a.length ? `<ul>${a.map((u) => `<li>${esc(u.name)} <span class="m">${esc(u.t)}</span></li>`).join('')}</ul>` : '<p class="m">Aucun</p>');
      const title = `Comparaison : ${r.a.name} et ${r.b.name}`;
      return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${REPORT_CSS}</style></head><body><div class="w">
        <h1>${esc(title)}</h1>
        <div class="m">Établi le ${esc(new Date().toLocaleString('fr-FR'))} à partir d'un instantané du ${esc(m.takenAt ? new Date(m.takenAt).toLocaleString('fr-FR') : 'date inconnue')}${m.dhis2Version ? ' (DHIS2 ' + esc(m.dhis2Version) + ')' : ''}. Lecture seule.</div>
        <div class="f"><b>Conclusion :</b> ${esc(r.verdict)}. ${r.nSame} champ(s) identique(s), ${r.nDiff} différent(s).</div>
        <table><thead><tr><th>Champ</th><th>${esc(r.a.name)}<div class="mono">${esc(r.a.id)}</div></th><th>${esc(r.b.name)}<div class="mono">${esc(r.b.id)}</div></th><th></th></tr></thead><tbody>${rows}</tbody></table>
        <h2>Dépendances directes</h2>
        <div class="k"><div><b>${r.deps.onlyA.length}</b>seulement A</div><div><b>${r.deps.common.length}</b>en commun</div><div><b>${r.deps.onlyB.length}</b>seulement B</div></div>
        <h3>Seulement A</h3>${ul(r.deps.onlyA)}<h3>En commun</h3>${ul(r.deps.common)}<h3>Seulement B</h3>${ul(r.deps.onlyB)}
        <p class="m" style="margin-top:28px">Les usages hors DHIS2 (Superset, applications tierces, rapports) ne sont pas visibles dans ce rapport.</p>
      </div></body></html>`;
    }

    function vDep() {
      const D = S.snap.data;
      const isInd = S.dep.kind === 'indicators';
      const groups = isInd
        ? (D.indicatorGroups || []).map((x) => ({ id: x.id, name: `${x.name} (${x.indicators})` }))
        : (D.dataSets || []).map((x) => ({ id: x.id, name: x.name }));
      groups.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      const sel = (v, a) => (v === a ? 'selected' : '');
      return `
        <div class="dep ${S.dep.collapsed ? 'col' : ''}">
          <aside class="dlist">
            <div class="chips" style="margin-bottom:8px">
              <button class="chip ${isInd ? 'on' : ''}" data-a="dkind" data-v="indicators">Indicateurs (${(D.indicators || []).length.toLocaleString('fr-FR')})</button>
              <button class="chip ${!isInd ? 'on' : ''}" data-a="dkind" data-v="dataElements">Éléments (${(D.dataElements || []).length.toLocaleString('fr-FR')})</button>
            </div>
            <input type="search" id="dq" data-f="dq" placeholder="Rechercher par nom, code ou identifiant" value="${esc(S.dep.q)}" style="width:100%">
            <div class="row"><select data-f="dgrp"><option value="">${isInd ? 'Tous les groupes' : 'Tous les formulaires'}</option>${groups.map((x) => `<option value="${esc(x.id)}" ${sel(S.dep.grp, x.id)}>${esc(x.name)}</option>`).join('')}</select></div>
            <div class="row">
              <select data-f="duse"><option value="">Tous</option><option value="used" ${sel(S.dep.use, 'used')}>Avec dépendants</option><option value="unused" ${sel(S.dep.use, 'unused')}>Sans dépendant</option>${isInd ? `<option value="broken" ${sel(S.dep.use, 'broken')}>Référence introuvable</option>` : ''}</select>
              <select data-f="dsort"><option value="nom">Tri par nom</option><option value="dep" ${sel(S.dep.sort, 'dep')}>Tri par dépendants</option></select>
            </div>
            <div class="small muted" id="dcount" style="margin-top:4px"></div>
            <div class="listbox" id="drows"></div>
            <div class="row" id="dpager"></div>
          </aside>
          <section class="dmain" id="dmain"></section>
        </div>`;
    }

    function depItems() {
      const q = S.dep.q.trim().toLowerCase();
      const isInd = S.dep.kind === 'indicators';
      const idx = S.idx;
      let arr = depSource().filter((o) => {
        if (q && !((o.name || '').toLowerCase().includes(q) || (o.code || '').toLowerCase().includes(q) || (o.id || '').toLowerCase().includes(q))) return false;
        if (S.dep.grp) {
          if (isInd ? !(o.indicatorGroups || []).some((x) => x.id === S.dep.grp) : !(o.dataSetElements || []).some((x) => x.dataSet && x.dataSet.id === S.dep.grp)) return false;
        }
        if (S.dep.use === 'used' && !idx.usageCountNoForm(o.id)) return false;
        if (S.dep.use === 'unused' && idx.usageCountNoForm(o.id)) return false;
        if (S.dep.use === 'broken' && !idx.brokenRefs.has(o.id)) return false;
        return true;
      });
      if (S.dep.sort === 'dep') arr = arr.map((o) => [o, idx.usageCountNoForm(o.id)]).sort((a, b) => b[1] - a[1] || String(a[0].name).localeCompare(String(b[0].name), 'fr')).map((x) => x[0]);
      else arr = arr.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr'));
      return arr;
    }

    function drawDepRows() {
      const el = $('#drows');
      if (!el) return;
      const all = depItems();
      const pages = Math.max(1, Math.ceil(all.length / DPAGE));
      if (S.dep.page >= pages) S.dep.page = pages - 1;
      const rows = all.slice(S.dep.page * DPAGE, (S.dep.page + 1) * DPAGE);
      const isInd = S.dep.kind === 'indicators';
      $('#dcount').textContent = `${all.length.toLocaleString('fr-FR')} résultat(s)`;
      el.innerHTML = rows.length
        ? rows.map((o) => {
          const n = S.idx.usageCountNoForm(o.id);
          const broken = S.idx.brokenRefs.has(o.id);
          const meta = isInd ? (o.indicatorGroups || []).map((x) => x.name).slice(0, 2).join(', ') : '';
          return `<div class="li ${S.dep.sel === o.id ? 'sel' : ''}" data-a="sel" data-v="${esc(o.id)}"><div class="ln">${esc(o.name)}${meta ? `<div class="lm">${esc(meta)}</div>` : ''}</div>${broken ? '<span class="cnt bad" title="Référence introuvable">!</span>' : ''}<span class="cnt ${n ? '' : 'z'}" title="Dépendants">${n}</span></div>`;
        }).join('')
        : '<div class="empty">Aucun résultat.</div>';
      $('#dpager').innerHTML = pages > 1 ? `<button class="b" data-a="dpg" data-v="-1" ${S.dep.page === 0 ? 'disabled' : ''}>Précédent</button><span class="small muted">${S.dep.page + 1} / ${pages}</span><button class="b" data-a="dpg" data-v="1" ${S.dep.page >= pages - 1 ? 'disabled' : ''}>Suivant</button>` : '';
    }

    function drawDepMain() {
      const el = $('#dmain');
      if (!el) return;
      const toggle = `<button class="b" data-a="dtoggle">${S.dep.collapsed ? 'Afficher la liste' : 'Replier la liste'}</button>`;
      if (!S.dep.sel) {
        el.innerHTML = `<div class="dh"><div class="row" style="margin:0">${toggle}</div></div><div class="empty">Sélectionnez un indicateur ou un élément de données dans la liste pour afficher ses dépendances.</div>`;
        return;
      }
      const nb = DHA.neighbors(S.snap, S.idx, S.dep.sel);
      if (!nb) { el.innerHTML = ''; return; }
      const rec = S.idx.byId.get(S.dep.sel);
      const o = rec.obj;
      const head = `
        <div class="dh">
          <div class="row" style="margin:0">
            ${toggle}
            ${S.dep.hist.length ? '<button class="b" data-a="dback">Retour</button>' : ''}
            <span class="grow"></span>
            <div class="chips"><button class="chip ${S.dep.sub === 'schema' ? 'on' : ''}" data-a="dsub" data-v="schema">Schéma</button><button class="chip ${S.dep.sub === 'detail' ? 'on' : ''}" data-a="dsub" data-v="detail">Détail</button></div>
            ${S.dep.sub === 'schema' ? '<button class="b" data-a="dsvg">Exporter le schéma (SVG)</button>' : ''}
            <button class="b" data-a="dhtml">Exporter la fiche (HTML)</button>
          </div>
          <h2>${esc(o.name)}</h2>
          <div class="mono">${esc(nb.center.t)} · ${esc(o.id)}${o.code ? ' · code ' + esc(o.code) : ''}</div>${metaToggle('d:' + o.id, o.id)}
          <div class="small" style="margin-top:6px">${nb.groups.length ? `<span class="muted">${rec.type === 'indicators' ? "Groupes d'indicateurs" : "Groupes d'éléments"} :</span> ${nb.groups.map((g) => `<span class="badge info" style="margin-right:4px">${esc(g)}</span>`).join('')}` : `<span class="muted">${S.snap.data[rec.type === 'indicators' ? 'indicatorGroups' : 'dataElementGroups'] || rec.type === 'indicators' ? 'Aucun groupe' : "Groupes d'éléments non lus dans cet instantané (relire DHIS2)"}</span>`}</div>
        </div>`;
      let body;
      if (S.dep.sub === 'schema') {
        const d = diagram(nb, S.dep.exp);
        body = `<div class="diag">${d.svg}</div>
          <div class="legend">${d.types.map((t) => `<span><i style="background:${TYPE_COLOR[t] || '#667085'}"></i>${esc(t)}</span>`).join('')}</div>
          <div class="small muted" style="margin-top:8px">Les indicateurs et éléments de données du schéma sont cliquables pour recentrer la vue.</div>`;
      } else {
        const us = (S.idx.usage.get(o.id) || []).filter((u) => u.t !== 'formulaire');
        const byT = {};
        us.forEach((u) => (byT[u.t] = byT[u.t] || []).push(u));
        const summary = us.length
          ? 'Dépendants : ' + Object.entries(byT).map(([t, a]) => `${a.length} ${t}`).join(', ') + '.'
          : 'Aucun dépendant dans DHIS2. Les usages externes (Superset, applications tierces) ne sont pas visibles.';
        body = `
          ${rec.type === 'indicators' ? `<div class="small muted">Numérateur</div><pre class="f">${esc(o.numerator)}</pre><div class="small muted">Dénominateur</div><pre class="f">${esc(o.denominator)}</pre>
            <div class="small">Type : ${esc(o.indicatorType ? o.indicatorType.name : '')} · Groupes : ${esc((o.indicatorGroups || []).map((x) => x.name).join(', ') || 'aucun')}</div>` : ''}
          ${nb.up.length ? `<div style="margin-top:10px"><b>${rec.type === 'indicators' ? 'Dépend de' : 'Formulaires'} (${nb.up.length})</b><ul class="l">${nb.up.map((n) => `<li>${esc(n.name)} <span class="small muted">${esc(n.t)}</span></li>`).join('')}</ul></div>` : ''}
          <div class="${us.length ? 'warn' : 'ok'}" style="margin-top:10px">${esc(summary)}</div>
          ${Object.entries(byT).map(([t, a]) => `<div style="margin-top:8px"><b>${esc(t)} (${a.length})</b><ul class="l">${a.slice(0, 60).map((u) => { const d = S.idx.dashboardsOf.get(u.id); return `<li>${esc(u.name)}${d ? `<div class="small muted">dans : ${esc(d.join(' ; '))}</div>` : ''}</li>`; }).join('')}${a.length > 60 ? `<li class="muted">et ${a.length - 60} autre(s)</li>` : ''}</ul></div>`).join('')}`;
      }
      el.innerHTML = head + `<div class="dbody">${body}</div>`;
    }

    function selectDep(id, push) {
      if (push && S.dep.sel && S.dep.sel !== id) S.dep.hist.push(S.dep.sel);
      S.dep.sel = id;
      S.dep.exp = {};
      const rec = S.idx && S.idx.byId.get(id);
      if (rec && rec.type !== (S.dep.kind)) S.dep.kind = rec.type === 'dataElements' ? 'dataElements' : 'indicators';
      if (S.tab === 'dep') { if (rec && !$('#drows')) render(); else { drawDepRows(); drawDepMain(); } }
    }

    /* ----- règles ----- */

    /* ----- formulaire de règle personnalisée ----- */
    const FIELDS = {
      indicators: ['id', 'name', 'code', 'description', 'numerator', 'denominator', 'indicatorType.name', 'indicatorType.factor', 'indicatorGroups.name', 'created', 'lastUpdated'],
      dataElements: ['id', 'name', 'code', 'description', 'domainType', 'valueType', 'categoryCombo.name', 'dataElementGroups.name', 'created', 'lastUpdated'],
      dataSets: ['id', 'name', 'periodType'], organisationUnitGroups: ['id', 'name', 'code'], indicatorGroups: ['id', 'name'], dataElementGroups: ['id', 'name'],
      visualizations: ['id', 'name'], maps: ['id', 'name'], dashboards: ['id', 'name'], categories: ['id', 'name'], validationRules: ['id', 'name'], predictors: ['id', 'name'],
    };
    const CALC_TYPES = new Set(['indicators', 'dataElements', 'dataSets', 'visualizations', 'maps', 'organisationUnitGroups']);
    const listCount = (s) => String(s || '').split(/[\s,;]+/).filter(Boolean).length;
    const blankRf = () => ({ nom: '', type: 'indicators', combine: 'et', cibles: '', gravite: 'info', message: '', conds: [{ champ: '', op: 'non_vide', valeur: '' }], test: null, gauche: '', droite: '', vop: '<=', periodes: 'LAST_12_MONTHS', ou: 'USER_ORGUNIT_CHILDREN' });
    S.rf = blankRf();
    S.valRes = {};
    function readRf() {
      const g = (id) => { const e = $('#' + id); return e ? e.value : null; };
      const f = S.rf;
      if (g('rn') !== null) { f.nom = g('rn'); f.type = g('rt'); f.combine = g('rcomb') || 'et'; f.cibles = g('rcib') || ''; f.gravite = g('rg'); f.message = g('rm') || ''; if (g('rgau') !== null) { f.gauche = g('rgau'); f.droite = g('rdro'); f.vop = g('rvop'); f.periodes = g('rper'); const o1 = g('rou'); const o2 = g('rou2'); f.ou = o1 === '__autre' ? (o2 || '__autre') : o1; } }
      const rows = box.querySelectorAll('[data-cond]');
      if (rows.length) f.conds = [...rows].map((r) => ({ champ: r.querySelector('[data-k="champ"]').value.trim(), op: r.querySelector('[data-k="op"]').value, valeur: r.querySelector('[data-k="valeur"]').value }));
    }
    const newRuleId = () => 'P' + (1 + Math.max(0, ...(S.settings.customRules || []).map((r) => Number(String(r.id || '').replace(/\D/g, '')) || 0)));
    const rfRule = () => S.rf.type === 'valeurs' ? ({ id: newRuleId(), nom: S.rf.nom.trim(), type: 'valeurs', gauche: S.rf.gauche.trim(), op: S.rf.vop, droite: S.rf.droite.trim(), periodes: S.rf.periodes.trim(), ou: S.rf.ou.trim(), gravite: S.rf.gravite, message: S.rf.message.trim(), actif: true }) : ({ id: newRuleId(), nom: S.rf.nom.trim(), type: S.rf.type, conditions: S.rf.conds.filter((c) => c.champ), combine: S.rf.combine, cibles: S.rf.cibles.trim(), gravite: S.rf.gravite, message: S.rf.message.trim(), actif: true });
    function ruleForm(opts) {
      const f = S.rf;
      const fields = (FIELDS[f.type] || ['id', 'name']).concat(CALC_TYPES.has(f.type) ? Object.keys(DHA.CALC_FIELDS) : []);
      const sel = (v, a) => (v === a ? 'selected' : '');
      const opOpts = (cur) => Object.entries(DHA.CUSTOM_OPS).map(([k, v]) => `<option value="${esc(k)}" ${sel(cur, k)}>${esc(v)}</option>`).join('');
      const test = f.test ? `<div class="${f.test.err ? 'err' : 'ok'}">${esc(f.test.err || (f.test.n === null ? 'Lecture des données…' : f.type === 'valeurs' ? f.test.n + ' violation(s)' : f.test.n + ' objet(s) correspondent'))}${f.test.info ? `<div class="small">${esc(f.test.info)}</div>` : ''}${f.test.ex && f.test.ex.length ? `<ul class="l">${f.test.ex.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
      const typeSel = `<label class="small">Objets à contrôler <select id="rt" data-f="rtype"><option value="valeurs" ${sel(f.type, 'valeurs')}>Valeurs de données (comparaison, comme une règle de validation)</option>${Object.entries(DHA.CUSTOM_TYPES).map(([k, v]) => `<option value="${esc(k)}" ${sel(f.type, k)}>Configuration : ${esc(v)}</option>`).join('')}</select></label>`;
      if (f.type === 'valeurs') {
        const lv = ((S.snap && S.snap.data && S.snap.data.organisationUnitLevels) || []).slice().sort((a, b) => a.level - b.level);
        const std = ['USER_ORGUNIT', 'USER_ORGUNIT_CHILDREN'].concat(lv.map((x) => 'LEVEL-' + x.level));
        const ouCustom = f.ou === '__autre' || !std.includes(f.ou);
        const ouOptions = [['USER_ORGUNIT', 'Mon unité (total)'], ['USER_ORGUNIT_CHILDREN', 'Les unités juste en dessous de la mienne']]
          .concat(lv.map((x) => ['LEVEL-' + x.level, 'Niveau ' + x.level + ' : ' + x.name + ' (toutes les unités de ce niveau)']))
          .concat(lv.length ? [] : [['LEVEL-2', 'Niveau 2'], ['LEVEL-3', 'Niveau 3'], ['LEVEL-4', 'Niveau 4'], ['LEVEL-5', 'Niveau 5']])
          .concat([['__autre', 'Autre (saisir des identifiants)']])
          .map(([k, l]) => `<option value="${esc(k)}" ${(ouCustom ? '__autre' : f.ou) === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
        const vr = ((S.snap && S.snap.data && S.snap.data.validationRules) || []).filter((r) => r.leftSide && r.rightSide);
        return `
        <div class="row">
          <input type="text" id="rn" placeholder="Nom de la règle" value="${esc(f.nom)}" style="min-width:240px">
          ${typeSel}
          <label class="small">Gravité <select id="rg">${['info', 'moyenne', 'haute'].map((g) => `<option value="${g}" ${sel(f.gravite, g)}>${g}</option>`).join('')}</select></label>
        </div>
        ${opt.api ? '' : '<div class="err">Les règles de valeurs lisent DHIS2 : elles ne fonctionnent que depuis l\'extension ouverte dans DHIS2.</div>'}
        ${vr.length ? `<div class="row"><label class="small">Partir d'une règle de validation DHIS2 <select id="rfromvr" data-f="rfromvr"><option value="">(choisir)</option>${vr.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></label></div>` : ''}
        <div class="small" style="margin:6px 0 2px"><b>Ce qui doit être vrai</b> (sinon, c'est une violation) : un seul côté gauche, un opérateur, un côté droit</div>
        <div class="row"><textarea id="rgau" rows="2" placeholder="Côté gauche, ex. #{r9sig4LNsNn}" style="min-width:300px">${esc(f.gauche)}</textarea>
          <select id="rvop">${Object.entries(DHA.VAL_OPS).map(([k, v]) => `<option value="${esc(k)}" ${sel(f.vop, k)}>${esc(k + '  ' + v)}</option>`).join('')}</select>
          <textarea id="rdro" rows="2" placeholder="Côté droit, ex. #{Otwf6t8LriB}" style="min-width:300px">${esc(f.droite)}</textarea></div>
        <datalist id="dlper">${['LAST_12_MONTHS', 'LAST_MONTH', 'LAST_3_MONTHS', 'THIS_YEAR', 'LAST_YEAR', 'LAST_4_QUARTERS', 'LAST_5_YEARS', 'LAST_6_MONTHS', 'LAST_52_WEEKS', 'MONTHS_THIS_YEAR', '202301:202412', '2021:2025'].map((x) => `<option value="${x}">`).join('')}</datalist>
        <div class="row"><label class="small">Périodes <input type="text" id="rper" list="dlper" value="${esc(f.periodes)}" style="min-width:260px"></label>
          <label class="small">Unités d'organisation <select id="rou" data-f="rou">${ouOptions}</select></label>
          ${ouCustom ? `<input type="text" id="rou2" value="${esc(f.ou === '__autre' ? '' : f.ou)}" placeholder="LEVEL-3 ou identifiants séparés par un espace" style="min-width:300px">` : ''}</div>
        <div class="row"><input type="text" id="rm" placeholder="Message affiché (facultatif)" value="${esc(f.message)}" style="min-width:300px"></div>
        <div class="row"><button class="b" data-a="rftest" ${opt.api ? '' : 'disabled'}>Tester la règle</button><button class="b p" data-a="addrule" ${opt.api ? '' : 'disabled'}>Ajouter et évaluer</button></div>
        ${test}
        <div class="small muted">Écriture : <span class="mono">#{idElement}</span>, <span class="mono">#{idElement.idCombinaison}</span>, <span class="mono">I{idIndicateur}</span>, nombres, + - * / et parenthèses, comme dans DHIS2. Une donnée absente compte pour 0 ; si toutes sont absentes pour l'unité et la période, la ligne est ignorée. Périodes : mots-clés DHIS2 (LAST_12_MONTHS…) ou périodes séparées par des espaces (202401 202402)., ou plage de mois (202301:202412, 120 mois au plus) ou d'années (2021:2025) Unités d'organisation : choisissez dans la liste (les niveaux sont lus dans DHIS2 avec l'instantané) ou saisissez des identifiants. Les valeurs viennent des tables analytiques de DHIS2 : elles peuvent être en retard sur la saisie. Lecture seule.</div>`;
      }
      return `
        <div class="row">
          <input type="text" id="rn" placeholder="Nom de la règle" value="${esc(f.nom)}" style="min-width:240px">
          ${typeSel}
          <label class="small">Gravité <select id="rg">${['info', 'moyenne', 'haute'].map((g) => `<option value="${g}" ${sel(f.gravite, g)}>${g}</option>`).join('')}</select></label>
        </div>
        <datalist id="rfields">${fields.map((x) => `<option value="${esc(x)}">${esc(DHA.CALC_FIELDS[x] || '')}</option>`).join('')}</datalist>
        <div class="small" style="margin:6px 0 2px"><b>Signaler un objet quand</b>
          <select id="rcomb"><option value="et" ${sel(f.combine, 'et')}>toutes les conditions sont vraies (ET)</option><option value="ou" ${sel(f.combine, 'ou')}>au moins une condition est vraie (OU)</option></select></div>
        ${f.conds.map((c, i) => `<div class="row" data-cond="${i}">
          <input type="text" data-k="champ" list="rfields" placeholder="Champ (ex. name, valueType, calc.usages)" value="${esc(c.champ)}" style="min-width:260px">
          <select data-k="op">${opOpts(c.op)}</select>
          <input type="text" data-k="valeur" placeholder="Valeur (liste : plusieurs, séparées par espace, virgule ou ;)" value="${esc(c.valeur)}" style="min-width:280px">
          ${f.conds.length > 1 ? `<button class="b" data-a="rfdel" data-v="${i}" title="Retirer cette condition">Retirer</button>` : ''}
        </div>`).join('')}
        <div class="row"><button class="b" data-a="rfadd">Ajouter une condition</button></div>
        <div class="row">
          <textarea id="rcib" rows="2" placeholder="Limiter à ces identifiants (facultatif) : collez-les ici" style="min-width:420px">${esc(f.cibles)}</textarea>
          <input type="text" id="rm" placeholder="Message affiché (facultatif)" value="${esc(f.message)}" style="min-width:240px">
        </div>
        <div class="row"><button class="b" data-a="rftest">Tester la règle</button><button class="b p" data-a="addrule">Ajouter</button></div>
        ${test}
        <div class="small muted">Exemples :<br>
          1. Éléments numériques sans formulaire : objets « élément de données », condition <span class="mono">valueType</span> est égal à <span class="mono">NUMBER</span> ET <span class="mono">calc.formulaires</span> est égal à <span class="mono">0</span>.<br>
          2. Contrôler quelques éléments précis : limiter à leurs identifiants, puis <span class="mono">code</span> est vide.<br>
          3. Indicateurs mal nommés : <span class="mono">name</span> ne correspond pas à l'expression <span class="mono">^(SMI|CPS|PEV)_</span>.</div>`;
    }

    function vRules() {
      const dis = new Set(S.settings.disabled || []);
      const cr = S.settings.customRules || [];
      const opts = (o) => Object.entries(o).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
      return `
        <div class="card" style="padding:0"><table><thead><tr><th style="width:34px"></th><th>Règle</th><th>Intitulé</th><th>Gravité</th><th>Description</th></tr></thead><tbody>
        ${DHA.RULES.map((r) => `<tr><td><input type="checkbox" data-a="toggle" data-v="${r.id}" ${dis.has(r.id) ? '' : 'checked'}></td><td>${r.id}</td><td>${esc(r.nom)}<div class="small muted">${esc(r.objet)}</div></td><td><span class="badge ${r.gravite}">${r.gravite}</span></td><td class="small">${esc(r.description)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="card"><h2>Préfixes autorisés</h2>
          <div class="row"><input type="text" id="pref" value="${esc((S.settings.allowedPrefixes || []).join(', '))}" placeholder="ex. SMI, CPS, PEV" style="min-width:320px"><button class="b" data-a="prefix">Appliquer</button></div>
          <div class="small muted">Séparés par des virgules. Liste vide : la règle R17 est inactive.</div></div>
        <div class="card"><h2>Ajouter une nouvelle règle</h2>
          ${S.msg && S.tab === 'rules' ? `<div class="${S.msg.k}">${esc(S.msg.t)}</div>` : ''}
          ${ruleForm(opts)}
          ${cr.length ? `<table style="margin-top:8px"><thead><tr><th style="width:34px"></th><th>Règle</th><th>Condition</th><th>Gravité</th><th></th></tr></thead><tbody>${cr.map((r, i) => `<tr><td><input type="checkbox" data-a="ctoggle" data-v="${i}" ${r.actif === false ? '' : 'checked'}></td><td>${esc(r.nom)}</td><td class="small">${esc(r.type === 'valeurs' ? 'Valeurs de données' : DHA.CUSTOM_TYPES[r.type] || r.type)} · ${esc(DHA.ruleText(r))}${r.type === 'valeurs' ? ` <span class="muted">${S.valRes[r.id] && S.valRes[r.id].sig === valSig(r) ? '(' + S.valRes[r.id].n + ' violation(s), évaluée à ' + esc(new Date(S.valRes[r.id].at).toLocaleTimeString('fr-FR')) + ')' : '(pas encore évaluée)'}</span>` : ''}${r.cibles ? ` <span class="muted">(limitée à ${listCount(r.cibles)} identifiant(s))</span>` : ''}</td><td><span class="badge ${r.gravite}">${r.gravite}</span></td><td>${r.type === 'valeurs' && opt.api ? `<button class="b" data-a="ceval" data-v="${i}">Évaluer</button> ` : ''}<button class="b" data-a="cdel" data-v="${i}">Supprimer</button></td></tr>`).join('')}</tbody></table>` : ''}
        </div>
        <div class="card"><h2>Partage des règles</h2>
          <div class="row"><button class="b" data-a="rexport">Exporter (JSON)</button><label class="b">Importer<input type="file" accept=".json,application/json" data-a="rimport"></label></div></div>`;
    }

    /* ----- aide ----- */

    function vHelp() {
      const dt = (a) => a.map(([k, v]) => `<tr><th style="width:210px;position:static">${esc(k)}</th><td>${v}</td></tr>`).join('');
      return `
        <div class="card"><h2>Principe</h2>
          <p style="margin:0">L'outil lit la configuration de DHIS2 (jamais les valeurs rapportées), la range dans un instantané, puis applique des règles de cohérence. Il ne modifie rien dans DHIS2 : les corrections se font ensuite dans DHIS2, par l'équipe, objet par objet.</p></div>
        <div class="card" style="padding:0"><table><tbody>${dt([
          ['Instantané', "Copie datée de la configuration de DHIS2 (indicateurs, éléments de données, groupes, formulaires, visualisations, cartes, tableaux de bord). C'est un fichier : on peut l'enregistrer, le recharger et le comparer à un autre."],
          ['Constat', "Un objet signalé par une règle. Un même objet peut faire l'objet de plusieurs constats."],
          ['Règle', "Un contrôle automatique. Les règles de la liste sont fournies avec l'outil ; on peut en ajouter, désactiver ou régler les préfixes autorisés."],
          ['Gravité', "<b>Haute</b> : anomalie qui fausse ou bloque (référence introuvable, par exemple). <b>Moyenne</b> : doublon ou incohérence à traiter. <b>Info</b> : point d'harmonisation ou de ménage, sans urgence."],
          ['Dépendants', "Nombre d'objets de DHIS2 qui s'appuient sur l'indicateur ou l'élément de données : visualisations, cartes, visualisations d'événements, formules d'autres indicateurs, règles de validation, prédicteurs. Les formulaires de saisie ne sont pas comptés. À 0, la suppression n'a aucun effet dans DHIS2."],
          ['Groupe de doublons', "Les objets d'un même groupe sont doublons les uns des autres. Le nom affiché est le libellé commun, sans préfixe. La mention « n objets » donne la taille du groupe."],
          ['Doublon de formule', "Deux indicateurs ou plus ayant exactement le même numérateur et le même dénominateur, quels que soient leurs noms."],
          ['Même libellé hors préfixe', "Libellés identiques une fois le préfixe retiré (par exemple SMI_ et CPS_), avec des formules différentes. Cela relève de l'harmonisation des noms."],
          ['Référence introuvable', "Une formule cite un élément de données, un indicateur ou une constante qui n'existe plus. L'indicateur ne peut pas être calculé correctement."],
          ['Préfixe', "Début du nom qui indique le programme ou le domaine (SMI, CPS, PEV…). La règle sur les préfixes autorisés compare les noms à la liste que vous définissez dans l'onglet Règles."],
          ['Règles personnalisées', "Dans l'onglet Règles, on peut écrire ses propres contrôles : plusieurs conditions reliées par ET ou OU, comparaison à une liste d'identifiants, limitation à quelques identifiants et champs calculés (calc.usages, calc.formulaires, calc.tableaux_de_bord, calc.nb_groupes, calc.groupes, calc.prefixe, calc.longueur_nom). Le bouton « Tester la règle » indique combien d'objets sont concernés avant de l'ajouter."],
          ['Règle de valeurs', "Comme une règle de validation de DHIS2 : on écrit ce qui doit être vrai (par exemple #{A} <= #{B}), pour des périodes et des unités d'organisation choisies. Chaque combinaison unité et période où c'est faux devient un constat. Les agrégats sont lus par une requête analytics en lecture seule, uniquement quand on teste ou évalue la règle. On peut partir d'une règle de validation existante de DHIS2."],
          ['Comparer', "Compare deux indicateurs ou deux éléments de données du même instantané, champ par champ, avec leurs dépendances. Pour deux indicateurs, la formule est testée aussi avec l'ordre des termes ignoré. Les boutons A et B de l'onglet Recherche chargent directement un objet. L'onglet « Avant / après » compare deux instantanés pris à des dates différentes."],
          ['Recherche', "Recherche par nom, code ou identifiant dans toutes les collections de l'instantané, avec filtre par type et export CSV. Les groupes d'éléments de données n'apparaissent qu'après une nouvelle lecture de DHIS2."],
          ['Groupes', "Dans Dépendances et Liste ciblée, les groupes d'indicateurs auxquels appartient l'objet sont indiqués à titre d'information. L'appartenance à un groupe n'est pas une dépendance et ne bloque aucune suppression."],
          ['Liste ciblée', "Dépendances d'une liste d'indicateurs fournie par fichier CSV ou collée. Pour chacun : objets qui en dépendent directement (visualisations, cartes, formules d'autres indicateurs, règles de validation), objets qui en dépendent indirectement par une formule, et tableaux de bord concernés. Export de la synthèse et du détail."],
          ['Traitement', "Pour chaque constat, on choisit une décision et on peut écrire une remarque. <b>Garder</b> et <b>Remplacer</b> s'appliquent aux groupes de doublons de formule : on garde un indicateur et les autres sont remplacés par lui. <b>Supprimer</b> vaut pour un objet non utilisé. <b>Renommer</b> et <b>Corriger à la main</b> sont repris tels quels, avec la remarque, dans la liste d'étapes. <b>Ignorer</b> signifie que le constat est accepté."],
          ['Plan et simulation', "Le plan se construit à partir des décisions saisies. La simulation les applique sur une copie de l'instantané et indique ce qui serait modifié, ce qui serait bloqué (objet encore utilisé) et les constats résolus ou nouveaux. Rien n'est envoyé à DHIS2."],
          ['Étapes (CSV)', "Liste ordonnée destinée à l'équipe : sauvegarde, redirection des objets concernés, mise à l'écart des doublons, contrôle, puis suppression après une période d'observation."],
          ['Lecture incomplète', "Le serveur n'a pas pu fournir certains objets. Les constats qui s'y rapportent peuvent manquer."],
          ['Limite', "Les usages hors DHIS2 (Superset, applications tierces, rapports) ne sont pas visibles. Avant de supprimer un objet, vérifier qu'aucun outil externe ne le lit."],
        ])}</tbody></table></div>
        <div class="card" style="padding:0"><table><thead><tr><th style="width:50px">Règle</th><th>Intitulé</th><th>Gravité</th><th>Ce qu'elle détecte</th></tr></thead><tbody>
          ${DHA.RULES.map((r) => `<tr><td>${r.id}</td><td>${esc(r.nom)}</td><td><span class="badge ${r.gravite}">${r.gravite}</span></td><td class="small">${esc(r.description)}</td></tr>`).join('')}
        </tbody></table></div>`;
    }

    /* ----- comparaison ----- */

    function vDiff() {
      const d = S.diff;
      return `
        ${S.diffNote ? `<div class="warn">${esc(S.diffNote)}</div>` : ''}
        <p class="muted">Compare l'instantané chargé (après) à un instantané plus ancien (avant), par exemple avant et après un nettoyage.</p>
        <div class="row"><label class="b">Charger l'instantané « avant »<input type="file" accept=".json,application/json" data-a="loadprev"></label>${S.prev ? `<span class="muted">Avant : ${esc(new Date(S.prev.meta.takenAt).toLocaleString('fr-FR'))}</span>` : ''}</div>
        ${S.msg && S.tab === 'diff' ? `<div class="${S.msg.k}">${esc(S.msg.t)}</div>` : ''}
        ${d ? `<div class="card" style="padding:0"><table><thead><tr><th>Objets</th><th class="n">Avant</th><th class="n">Après</th><th class="n">Ajoutés</th><th class="n">Supprimés</th><th class="n">Modifiés</th></tr></thead><tbody>
          ${Object.entries(d).map(([k, v]) => `<tr data-a="dtype" data-v="${k}" style="cursor:pointer;${S.dtype === k ? 'background:#e8f0fb' : ''}"><td>${esc(LABELS[k] || k)}</td><td class="n">${v.avant}</td><td class="n">${v.apres}</td><td class="n">${v.added.length}</td><td class="n">${v.removed.length}</td><td class="n">${v.changed.length}</td></tr>`).join('')}</tbody></table></div>
          ${diffDetail()}` : ''}`;
    }

    function diffRows() {
      const v = S.diff && S.diff[S.dtype];
      if (!v) return [];
      return v.added.map((x) => ({ k: 'ajouté', name: x.name, id: x.id, d: '' })).concat(v.removed.map((x) => ({ k: 'supprimé', name: x.name, id: x.id, d: '' })), v.changed.map((x) => ({ k: 'modifié', name: x.name, id: x.id, d: (x.avant !== x.name ? `ancien nom : ${x.avant} · ` : '') + x.champs })));
    }
    function diffDetail() {
      const r = diffRows();
      return `<div class="row"><b>${esc(LABELS[S.dtype] || S.dtype)}</b><span class="muted">${r.length} changement(s)</span><span class="grow"></span><button class="b" data-a="dcsv">Exporter en CSV</button></div>
        <table><tbody>${r.slice(0, 300).map((x) => `<tr><td><span class="badge ${x.k === 'supprimé' ? 'haute' : x.k === 'modifié' ? 'moyenne' : 'info'}">${x.k}</span></td><td>${esc(x.name)}<div class="mono">${esc(x.id)}</div></td><td class="small">${esc(x.d)}</td></tr>`).join('')}</tbody></table>${r.length > 300 ? '<div class="muted small">Les 300 premiers changements sont affichés, le CSV contient la liste complète.</div>' : ''}`;
    }

    /* ------------------------- événements ------------------------- */

    async function applyAndRender() { await saveSettings(); run(); render(); }

    function svgExport() {
      const nb = DHA.neighbors(S.snap, S.idx, S.dep.sel);
      if (!nb) return;
      const d = diagram(nb, S.dep.exp);
      const svg = d.svg.replace(/ style="[^"]*"><(?!\/)/, '><').replace('<svg ', `<svg style="background:#fff" `);
      const name = (nb.center.name || 'schema').replace(/[^\w]+/g, '_').slice(0, 50);
      download(`dependances_${name}.svg`, '<?xml version="1.0" encoding="UTF-8"?>\n' + svg, 'image/svg+xml');
    }

    box.addEventListener('click', async (e) => {
      box.querySelectorAll('details.dd[open]').forEach((d) => { if (!d.contains(e.target) || (e.target.closest('[data-a]') && e.target.closest('[data-a]').dataset.a !== 'fschem' && e.target.closest('[data-a]').tagName === 'BUTTON')) d.removeAttribute('open'); });
      const t = e.target.closest('[data-a]');
      if (!t || t.tagName === 'INPUT') return;
      const a = t.dataset.a;
      const v = t.dataset.v;
      if (a === 'tab') { S.tab = v; S.msg = null; S.plan.note = null; S.tgt.msg = null; render(); }
      else if (a === 'close') opt.onClose && opt.onClose();
      else if (a === 'updgo') opt.ouvrirMaj();
      else if (a === 'updhide') { S.updHidden = true; render(); }
      else if (a === 'extract') extract();
      else if (a === 'save') download(`instantane_dhis2_${stamp()}.json`, JSON.stringify(S.snap), 'application/json');
      else if (a === 'sev') { S.f.sev = v; S.f.page = 0; if (S.f.rule && v && (S.stats.find((s) => s.id === S.f.rule) || {}).gravite !== v) S.f.rule = ''; render(); }
      else if (a === 'rule') { S.f.rule = v; S.f.page = 0; drawFindSide(); drawFindings(); }
      else if (a === 'mt') {
        if (S.open.has(v)) S.open.delete(v); else S.open.add(v);
        if (S.tab === 'find') drawFindings(); else if (S.tab === 'srch') drawSrch(); else render();
      }
      else if (a === 'fside') { S.f.side = !S.f.side; render(); }
      else if (a === 'pg') { S.f.page += Number(v); drawFindings(); }
      else if (a === 'csv') {
        const cols = [
          { label: 'Règle', key: 'rule' }, { label: 'Intitulé de la règle', key: 'ruleName' }, { label: 'Gravité', key: 'sev' }, { label: 'Type', key: 'type' }, { label: 'Objet', key: 'name' },
          { label: 'Identifiant', key: 'id' }, { label: 'Constat', key: 'msg' }, { label: 'Indication', key: 'hint' }, ...(S.settings.showDecisions ? [{ label: 'Décision', get: (f) => DEC_LABEL[decOf(f)] || '' }, { label: 'Remarque', get: (f) => (S.notes[nkey(f)] || {}).t || '' }] : []), { label: 'Groupe de doublons', key: 'grpLabel' }, { label: 'Objets dans le groupe', key: 'grpSize' }, { label: 'Dépendants', get: (f) => (f.used === null || f.used === undefined ? '' : f.used) },
          { label: 'Créé le', get: (f) => exMeta(f.id).created }, { label: 'Modifié le', get: (f) => exMeta(f.id).updated },
        ].concat(S.settings.exportAuthors ? [{ label: 'Créé par', get: (f) => exMeta(f.id).cby }, { label: 'Modifié par', get: (f) => exMeta(f.id).uby }, { label: 'Propriétaire', get: (f) => exMeta(f.id).owner }] : []);
        download(`constats_dhis2_${formFic()}${stamp()}.csv`, DHA.toCsv(filtered(), cols), 'text/csv;charset=utf-8');
      }
      else if (a === 'stype') { S.srch.type = v; S.srch.page = 0; drawSrch(); }
      else if (a === 'spg') { S.srch.page += Number(v); drawSrch(); }
      else if (a === 'scsv') download(`recherche_dhis2_${stamp()}.csv`, DHA.toCsv(srchFiltered(), [{ label: 'Type', key: 'label' }, { label: 'Nom', key: 'name' }, { label: 'Identifiant', key: 'id' }, { label: 'Code', key: 'code' }, { label: 'Groupes / contenu', key: 'extra' }]), 'text/csv;charset=utf-8');
      else if (a === 'cmppick') { const [w, id] = v.split('|'); S.cmp[w.toLowerCase()] = id; const inp = $('#cmp' + w.toLowerCase()); if (inp) inp.value = id; const sg = $('#sug' + w); if (sg) sg.innerHTML = ''; }
      else if (a === 'cmprun') {
        const ra = cmpResolve(S.cmp.a), rb = cmpResolve(S.cmp.b);
        S.cmp.res = null; S.cmp.err = ra.err || rb.err || null;
        if (!S.cmp.err) { const r = DHA.compareObjects(S.snap, S.idx, ra.id, rb.id); if (r.error) S.cmp.err = r.error; else S.cmp.res = r; }
        render();
      }
      else if (a === 'cmphtml' && S.cmp.res) download(`comparaison_${S.cmp.res.a.id}_${S.cmp.res.b.id}_${stamp()}.html`, cmpReport(S.cmp.res), 'text/html;charset=utf-8');
      else if (a === 'cmpcsv' && S.cmp.res) {
        const r = S.cmp.res;
        download(`comparaison_${r.a.id}_${r.b.id}_${stamp()}.csv`, DHA.toCsv(r.fields.filter((f) => !f.unread), [{ label: 'Champ', key: 'label' }, { label: r.a.name + ' (' + r.a.id + ')', key: 'a' }, { label: r.b.name + ' (' + r.b.id + ')', key: 'b' }, { label: 'Identique', get: (f) => (f.same ? 'oui' : 'non') }]), 'text/csv;charset=utf-8');
      }
      else if (a === 'cmpset') { const [w, id] = v.split('|'); S.cmp[w] = id; S.tab = 'cmp'; render(); }
      else if (a === 'dkind') { S.dep.kind = v; S.dep.q = ''; S.dep.grp = ''; S.dep.use = ''; S.dep.page = 0; S.dep.sel = null; S.dep.hist = []; render(); }
      else if (a === 'sel') selectDep(v, false);
      else if (a === 'node') selectDep(v, true);
      else if (a === 'dback') { const p = S.dep.hist.pop(); if (p) selectDep(p, false); }
      else if (a === 'dtoggle') { S.dep.collapsed = !S.dep.collapsed; const d = $('.dep'); if (d) d.classList.toggle('col', S.dep.collapsed); drawDepMain(); }
      else if (a === 'dsub') { S.dep.sub = v; drawDepMain(); }
      else if (a === 'dpg') { S.dep.page += Number(v); drawDepRows(); }
      else if (a === 'exp') { S.dep.exp[v] = !S.dep.exp[v]; drawDepMain(); }
      else if (a === 'dsvg') svgExport();
      else if (a === 'prefix') {
        S.settings.allowedPrefixes = ($('#pref').value || '').split(',').map((s) => s.trim()).filter(Boolean);
        await applyAndRender();
      }
      else if (a === 'rfadd') { readRf(); S.rf.conds.push({ champ: '', op: 'non_vide', valeur: '' }); render(); }
      else if (a === 'rfdel') { readRf(); S.rf.conds.splice(Number(v), 1); render(); }
      else if (a === 'rftest' && S.rf.type === 'valeurs') {
        readRf();
        const r = rfRule();
        if (r.ou === '__autre' || !r.ou) { S.rf.test = { err: "Indiquez les unités d'organisation." }; render(); return; }
        S.rf.test = { err: null, n: null };
        render();
        try {
          const res = await evalVal(r);
          S.rf.test = { n: res.n, ex: res.rows.slice(0, 8).map((x) => `${x.ouName} · ${x.peName} : ${DHA.fmtNum(x.l)} ${r.op} ${DHA.fmtNum(x.r)} est faux`), info: `${res.compared} comparaison(s) effectuée(s), ${res.skipped} ignorée(s) (aucune donnée ou division par zéro).` };
        } catch (err) { S.rf.test = { err: err.message }; }
        render();
      }
      else if (a === 'rftest') {
        readRf();
        const r = rfRule();
        if (!r.conditions.length) S.rf.test = { err: 'Renseignez au moins un champ.' };
        else {
          const D = S.snap ? S.snap.data : null;
          if (!D) S.rf.test = { err: "Chargez d'abord un instantané pour tester la règle." };
          else {
            const only = r.cibles ? new Set(r.cibles.split(/[\s,;]+/).filter(Boolean)) : null;
            const ctx = { D, idx: S.idx, settings: {} };
            const hits = (D[r.type] || []).filter((o) => (!only || only.has(o.id)) && DHA.customMatch(ctx, r, r.type, o));
            S.rf.test = { n: hits.length, ex: hits.slice(0, 8).map((o) => `${o.name} (${o.id})`) };
          }
        }
        render();
      }
      else if (a === 'addrule') {
        readRf();
        const r = rfRule();
        if (r.type === 'valeurs') {
          if (r.ou === '__autre' || !r.ou) { S.msg = { k: 'err', t: "Indiquez les unités d'organisation." }; render(); return; }
          if (!r.nom || !r.gauche || !r.droite) { S.msg = { k: 'err', t: 'Renseignez le nom, le côté gauche et le côté droit.' }; render(); return; }
          try { DHA.compileValueExpr(r.gauche); DHA.compileValueExpr(r.droite); } catch (err) { S.msg = { k: 'err', t: err.message }; render(); return; }
          S.settings.customRules.push(r);
          S.rf = blankRf(); S.msg = { k: 'ok', t: 'Règle ajoutée, lecture des données en cours…' }; await saveSettings(); render();
          try { S.valRes[r.id] = await evalVal(r); S.msg = { k: 'ok', t: `Règle évaluée : ${S.valRes[r.id].n} violation(s).` }; } catch (err) { S.msg = { k: 'err', t: 'Évaluation impossible : ' + err.message }; }
          run(); render(); return;
        }
        if (!r.nom || !r.conditions.length) { S.msg = { k: 'err', t: 'Renseignez le nom et au moins un champ.' }; render(); return; }
        S.settings.customRules.push(r);
        S.rf = blankRf(); S.msg = null;
        await applyAndRender();
      }
      else if (a === 'cdel') { const d = S.settings.customRules.splice(Number(v), 1)[0]; if (d) delete S.valRes[d.id]; await applyAndRender(); }
      else if (a === 'ceval') {
        const r = S.settings.customRules[Number(v)];
        S.msg = { k: 'ok', t: 'Lecture des données en cours…' }; render();
        try { S.valRes[r.id] = await evalVal(r); S.msg = { k: 'ok', t: `« ${r.nom} » : ${S.valRes[r.id].n} violation(s)${S.valRes[r.id].capped ? ' (affichage limité aux 2000 premières)' : ''}.` }; } catch (err) { S.msg = { k: 'err', t: 'Évaluation impossible : ' + err.message }; }
        run(); render();
      }
      else if (a === 'rexport') download('regles_audit_dhis2.json', JSON.stringify({ disabled: S.settings.disabled, allowedPrefixes: S.settings.allowedPrefixes, customRules: S.settings.customRules }, null, 2), 'application/json');
      else if (a === 'tgtpastego') await setTargets($('#tgtpaste').value, '');
      else if (a === 'fiapastego') await setFia($('#fiapaste').value, '');
      else if (a === 'dslire') await dsetLire();
      else if (a === 'dsrelire') await dsetRelire();
      else if (a === 'dsrregle') {
        const tr = t.closest('tr');
        try {
          const x = DHA.dataset.appliqueRegle(S.dset.ds, Number(tr.dataset.k), tr.querySelector('.dsract').value, { motif: tr.querySelector('.dsrmot').value });
          S.dset.verif = null;
          S.dset.msg = { k: x.refus || x.autres ? 'warn' : 'ok', t: `${nf(x.faits)} valeur(s) traitée(s).${x.autres ? ` ${nf(x.autres)} laissées à décider car un autre contrôle les signale aussi.` : ''}${x.refus ? ` ${nf(x.refus)} sans médiane possible.` : ''} Penser à enregistrer les décisions.` };
        } catch (err) { S.dset.msg = { k: 'err', t: err.message }; }
        render();
      }
      else if (a === 'dsstop') { S.dset.stop = true; }
      else if (a === 'dspg') { S.dset.page += Number(v); drawDset(); }
      else if (a === 'dsbulk') dsetApplique(dsetFiltre(), $('#dsbact').value, { motif: $('#dsbmot').value });
      else if (a === 'dsone') { const tr = t.closest('tr'); dsetApplique([S.dset.ds.cells.get(Number(tr.dataset.k))], tr.querySelector('.dsact').value, { valeur: tr.querySelector('.dsval').value, motif: tr.querySelector('.dsmot').value }); }
      else if (a === 'dsrap' || a === 'dsrapcsv') {
        const T = S.dset, d = T.rd = $('#dsrd').value, ote = DHA.dataset.resume(T.ds).filter((x) => !x.active && x.nKo), l = DHA.dataset.aVerifier(T.ds, { district: d, ctl: T.ctl, el: T.el }), nomf = `a_verifier_${d ? d.normalize('NFD').replace(/[^\w]+/g, '_') : 'tous_districts'}_${stamp()}`;
        const note = [T.ctl !== '' ? 'Contrôle : ' + T.ds.ctl[T.ctl].nom + '.' : '', T.el !== '' ? 'Élément : ' + T.ds.noms[T.el] + '.' : '', ote.length ? 'Contrôles non appliqués : ' + ote.map((x) => x.nom).join(' ; ') + '.' : ''].filter(Boolean).join(' ');
        if (a === 'dsrap') download(nomf + '.html', DHA.dataset.rapportHtml(T.ds, l, note), 'text/html;charset=utf-8'); else download(nomf + '.csv', DHA.dataset.rapportCsv(l), 'text/csv;charset=utf-8');
      }
      else if (a === 'dsverif') { S.dset.verif = DHA.dataset.verifie(S.dset.ds); drawDset(); }
      else if (a === 'dsfull' || a === 'dsclean') download(`dataset_${a === 'dsfull' ? 'complet' : 'clean'}_${S.dset.ds.form}_${stamp()}.csv`, DHA.dataset.toCsv(S.dset.ds, a === 'dsfull' ? 'complet' : 'clean'), 'text/csv;charset=utf-8');
      else if (a === 'dsjour') download(`journal_dataset_${S.dset.ds.form}_${stamp()}.csv`, DHA.dataset.journalCsv(S.dset.ds), 'text/csv;charset=utf-8');
      else if (a === 'dsdico') download(`dictionnaire_dataset_${S.dset.ds.form}_${stamp()}.csv`, DHA.dataset.dictionnaireCsv(S.dset.ds), 'text/csv;charset=utf-8');
      else if (a === 'dssave') download(`decisions_dataset_${S.dset.ds.form}_${stamp()}.json`, JSON.stringify(DHA.dataset.exporteDecisions(S.dset.ds)), 'application/json');
      else if (a === 'fiaformgo') await setFiaForm(S.fia.form);
      else if (a === 'fiaclear') { S.fia.ids = []; S.fia.res = null; S.fia.viol = null; await store.set(FKEY, []); render(); }
      else if (a === 'fiarpt' && S.fia.audit) { const m = (S.snap && S.snap.meta) || {}; const [d, f] = fiaPeriode(); const charges = {}; Object.keys(S.fia.charges).forEach((k) => { charges[k] = S.fia.charges[k]; }); download(`audit_elements_${stamp()}.html`, DHA.synth.toHtml(fiaEnv(), d, f, { instance: m.source || '', date: m.takenAt ? new Date(m.takenAt).toLocaleString('fr-FR') : '' }, charges), 'text/html;charset=utf-8'); }
      else if (a === 'fiacsv' && S.fia.audit) { const [d, f] = fiaPeriode(); download(`audit_elements_${stamp()}.csv`, DHA.synth.toCsv(DHA.synth.toutes(fiaEnv(), d, f)), 'text/csv;charset=utf-8'); }
      else if (a === 'fiace') await fiaCharge(v, 'ce');
      else if (a === 'fiacm') await fiaCharge(v, 'cm');
      else if (a === 'fiacmcsv') { const ch = S.fia.charges[v]; if (ch && ch.centresMois) download(`centres_mois_${v}_${stamp()}.csv`, DHA.toCsv(ch.centresMois, [{ label: 'Contrôle', key: 'regle' }, { label: 'Centre', key: 'centre' }, { label: 'District', key: 'district' }, { label: 'Mois', key: 'pe' }, { label: 'Valeur', key: 'l' }, { label: 'Comparée à', key: 'r' }, { label: 'Écart', key: 'ecart' }]), 'text/csv;charset=utf-8'); }
      else if (a === 'fiastop') { S.fia.stop = true; t.disabled = true; t.textContent = 'Arrêt après les lectures en cours…'; }
      else if (a === 'fialance') {
        S.fia.mode = '';
        S.fia.busy = true; S.fia.prog = 'Démarrage'; S.fia.audit = null; S.fia.viol = null; S.fia.res = null; S.fia.charges = {}; S.fia.open = {}; S.fia.pd = ''; S.fia.pf = ''; render();
        const say = (t) => { S.fia.prog = t; const el = box.querySelector('#fiaprog'); if (el) el.textContent = t; };
        try {
          const nv = DHA.aud.niveaux(S.snap);
          S.fia.stop = false;
          const cfg = { stop: () => S.fia.stop, debut: S.fia.debut || '202301', fin: S.fia.fin || DHA.aud.moisPrecedent(), niveaux: { formation: Number(S.fia.nf) || nv.formation, district: Number(S.fia.nd) || nv.district } };
          const an = []; for (let y = +cfg.debut.slice(0, 4); y <= +cfg.fin.slice(0, 4); y++) an.push(y);
          const src = S.fia.source || 'auto';
          let apiL = opt.api, mode = 'analytics';
          if (src === 'direct' || (src === 'auto' && await DHA.direct.analytiqueVide(opt.api, S.fia.ids, an.slice(-3)))) {
            apiL = DHA.direct.creer(opt.api, S.snap, { formation: cfg.niveaux.formation, tous: S.fia.ids, onProgress: say }); mode = 'direct'; S.fia.mode = mode;
            cfg.autres = DHA.fiab.refsAutres(S.snap, S.fia.ids);
            say('Les tables analytiques sont vides : lecture directe des valeurs saisies (plus lente).');
            render();
          }
          S.fia.apiLue = apiL; S.fia.mode = mode;
          S.fia.mode = mode;
          const audit = await DHA.aud.audite(apiL, S.snap, S.fia.ids, cfg, say);
          S.fia.audit = audit;
          cfg.debut = audit.cfg.debut;              // plus tard que demandé si la lecture a été interrompue
          S.fia.audit.mode = mode;
          say('Validité : évaluation des règles');
          S.fia.viol = await DHA.fiab.evalues(S.fia.apiLue, S.fia.ids, cfg.debut + ':' + cfg.fin, 'LEVEL-' + cfg.niveaux.district, (k, n, nom) => say(`Validité : règle ${k + 1} sur ${n} (${nom})`), S.snap, { mois: S.fia.audit.mois, nUnites: [...S.snap.data.organisationUnits].filter((o) => o.level === cfg.niveaux.district).length });
          S.fia.pe = cfg.debut + ':' + cfg.fin; S.fia.ou = 'LEVEL-' + cfg.niveaux.district;
          const p = S.fia.audit.partiel;
          S.fia.prog = 'Audit terminé' + (S.fia.mode === 'direct' ? ' (lecture directe des valeurs saisies)' : '') + (p ? '. Résultat partiel : ' + DHA.synth.libMois(p.debut) + ' à ' + DHA.synth.libMois(cfg.fin) + ' seulement (' + p.raison + ').' : '.');
        } catch (err) { S.fia.prog = 'Audit interrompu : ' + (err && err.message ? err.message : err); }
        S.fia.busy = false; S.fia.res = null; render();
      }
      else if (a === 'tgtclear') { S.tgt.ids = []; S.tgt.rows = null; S.tgt.msg = null; await saveTgt(); render(); }
      else if (a === 'tgtgo') { S.tab = 'dep'; S.dep.sub = 'schema'; render(); selectDep(v, false); }
      else if (a === 'frpt') {
        const tl = (S.f.rule ? `Constats ${S.f.rule} : ${((S.stats.find((s) => s.id === S.f.rule) || {}).nom) || ''}` : 'Constats de l\'audit des métadonnées DHIS2') + (S.f.form ? ' - formulaire ' + formNom(S.f.form) : '');
        download(`constats_${formFic()}${S.f.rule || 'toutes_regles'}_${stamp()}.html`, buildFindingsReport(filtered(), tl, { schemas: S.f.schemas !== false }), 'text/html;charset=utf-8');
      }
      else if (a === 'tgtrpt') {
        download(`dependances_liste_ciblee_${stamp()}.html`, buildReport(tgtFiltered(), 'Dépendances des indicateurs de la liste'), 'text/html;charset=utf-8');
      }
      else if (a === 'dhtml' && S.dep.sel) {
        const r = DHA.targetDeps(S.idx, [S.dep.sel]);
        download(`fiche_dependances_${String(nameOf(S.dep.sel)).replace(/[^\w]+/g, '_').slice(0, 40)}_${stamp()}.html`, buildReport(r, 'Dépendances : ' + nameOf(S.dep.sel)), 'text/html;charset=utf-8');
      }
      else if (a === 'tgtcsv') {
        const cols = [{ label: 'Indicateur', key: 'name' }, { label: 'Identifiant', key: 'id' }, { label: 'Statut', get: tgtStatus }, { label: 'Dépendants directs', get: (r) => r.direct.length }]
          .concat(TCOLS.map(([k, l]) => ({ label: l, get: (r) => r.counts[k] || 0 })), [{ label: 'Autres (événements, prédicteurs)', get: tgtOther }, { label: 'Dépendants indirects', get: (r) => r.indirect.length }, { label: 'Groupes', get: (r) => r.groups.join(' ; ') }, { label: 'Tableaux de bord concernés', get: (r) => r.dashboards.join(' ; ') }]);
        download(`liste_ciblee_synthese_${stamp()}.csv`, DHA.toCsv(tgtFiltered(), cols), 'text/csv;charset=utf-8');
      }
      else if (a === 'tgtdet') {
        const rows = [];
        tgtFiltered().forEach((r) => {
          if (!r.found) rows.push({ ind: r.id, id: r.id, niv: '', t: '', n: '', did: '', via: '', d: '', st: 'Introuvable' });
          else if (!r.direct.length) rows.push({ ind: r.name, id: r.id, niv: '', t: '', n: '', did: '', via: '', d: '', st: 'Sans dépendant' });
          r.direct.forEach((u) => rows.push({ ind: r.name, id: r.id, niv: 'direct', t: u.t, n: u.name, did: u.id, via: '', d: u.dashboards.join(' ; '), st: '' }));
          r.indirect.forEach((u) => rows.push({ ind: r.name, id: r.id, niv: 'indirect', t: u.t, n: u.name, did: u.id, via: u.via, d: u.dashboards.join(' ; '), st: '' }));
        });
        download(`liste_ciblee_detail_${stamp()}.csv`, DHA.toCsv(rows, [{ label: 'Indicateur', key: 'ind' }, { label: 'Identifiant', key: 'id' }, { label: 'Statut', key: 'st' }, { label: 'Niveau', key: 'niv' }, { label: 'Type du dépendant', key: 't' }, { label: 'Dépendant', key: 'n' }, { label: 'Identifiant du dépendant', key: 'did' }, { label: 'Via (indicateur intermédiaire)', key: 'via' }, { label: 'Tableaux de bord', key: 'd' }]), 'text/csv;charset=utf-8');
      }
      else if (a === 'propose') propose();
      else if (a === 'pclear') { S.notes = {}; S.plan.sim = null; S.plan.note = null; await saveNotes(); render(); }
      else if (a === 'psim') {
        S.plan.note = null;
        S.plan.sim = DHA.simulate(S.snap, derivePlan().actions, S.settings);
        render();
      }
      else if (a === 'psteps' && S.plan.sim) {
        download(`plan_correction_etapes_${stamp()}.csv`, DHA.toCsv(DHA.planSteps(S.plan.sim, derivePlan().manual), [{ label: 'Étape', key: 'etape' }, { label: 'Action', key: 'action' }, { label: 'Objet', key: 'objet' }, { label: 'Type', key: 'type' }, { label: 'Identifiant', key: 'id' }, { label: 'Référence', key: 'detail' }]), 'text/csv;charset=utf-8');
      }
      else if (a === 'psnap' && S.plan.sim) download(`instantane_simule_${stamp()}.json`, JSON.stringify(S.plan.sim.snap), 'application/json');
      else if (a === 'pdiff' && S.plan.sim) {
        S.prev = null; S.diff = DHA.diff(S.snap, S.plan.sim.snap);
        S.diffNote = "Simulation du plan : « avant » est l'instantané chargé, « après » est le résultat simulé.";
        S.tab = 'diff'; S.msg = null; render();
      }
      else if (a === 'pexport') download(`decisions_audit_dhis2_${stamp()}.json`, JSON.stringify({ decisions: S.notes }, null, 2), 'application/json');
      else if (a === 'dtype') { S.dtype = v; render(); }
      else if (a === 'dcsv') {
        download(`comparaison_${S.dtype}_${stamp()}.csv`, DHA.toCsv(diffRows(), [{ label: 'Changement', key: 'k' }, { label: 'Objet', key: 'name' }, { label: 'Identifiant', key: 'id' }, { label: 'Détail', key: 'd' }]), 'text/csv;charset=utf-8');
      }
    });

    box.addEventListener('change', async (e) => {
      const t = e.target;
      const a = t.dataset && t.dataset.a;
      const f = t.dataset && t.dataset.f;
      if (a === 'hz') { S.f.hideZero = t.checked; drawFindSide(); return; }
      if (f === 'rou') { readRf(); if (t.value === '__autre') S.rf.ou = '__autre'; render(); return; }
      if (f === 'rfromvr') {
        const v = ((S.snap && S.snap.data.validationRules) || []).find((x) => x.id === t.value);
        if (v) { readRf(); S.rf.gauche = v.leftSide.expression || ''; S.rf.droite = v.rightSide.expression || ''; S.rf.vop = DHA.dhisOp(v.operator); if (!S.rf.nom) S.rf.nom = v.name; S.rf.test = null; render(); }
        return;
      }
      if (f === 'rtype') { readRf(); S.rf.type = t.value; S.rf.test = null; render(); return; }
      if (f === 'sevsel') { S.f.sev = t.value; S.f.page = 0; if (S.f.rule && t.value && (S.stats.find((s) => s.id === S.f.rule) || {}).gravite !== t.value) S.f.rule = ''; render(); return; }
      if (f === 'rulesel') { S.f.rule = t.value; S.f.page = 0; drawFindSide(); drawFindings(); return; }
      if (f === 'tgtuse') { S.tgt.use = t.value; drawTgt(); return; }
      if (f === 'fiasrc') { S.fia.source = t.value; return; }
      if (f === 'fiav') { S.fia.v = t.value; drawFia(); return; }
      if (f === 'fiapd' || f === 'fiapf') { S.fia[f === 'fiapd' ? 'pd' : 'pf'] = t.value; S.fia.charges = {}; drawFia(); return; }
      if (a === 'fiafile' && t.files[0]) {
        const fr = new FileReader();
        fr.onload = () => setFia(String(fr.result), t.files[0].name);
        fr.onerror = () => { S.fia.msg = { k: 'err', t: 'Lecture du fichier impossible.' }; render(); };
        fr.readAsText(t.files[0]);
        return;
      }
      if (a === 'tgtfile' && t.files[0]) {
        const fr = new FileReader();
        fr.onload = () => setTargets(String(fr.result), t.files[0].name);
        fr.onerror = () => { S.tgt.msg = { k: 'err', t: 'Lecture du fichier impossible.' }; render(); };
        fr.readAsText(t.files[0]);
        return;
      }
      if (f === 'dec1') { await setNote(t.dataset.k, { d: t.value }); S.plan.note = null; drawFindings(); return; }
      if (f === 'note1') { await setNote(t.dataset.k, { t: t.value.trim() }); return; }
      if (f === 'dec') { S.f.dec = t.value; S.f.page = 0; drawFindings(); return; }
      if (a === 'pimport' && t.files[0]) {
        try {
          const j = await readJson(t.files[0]);
          if (!j.decisions || typeof j.decisions !== 'object') throw new Error("Ce fichier n'est pas un export de décisions de cet outil.");
          S.notes = Object.assign({}, S.notes, j.decisions);
          S.plan.sim = null; S.plan.note = { k: 'ok', t: 'Décisions importées.' }; await saveNotes(); render();
        } catch (err) { S.plan.note = { k: 'err', t: err.message }; render(); }
        return;
      }
      if (f === 'dsform') { S.dset.form = t.value; render(); return; }
      if (a === 'dsreg') { DHA.dataset.choisitRegle(S.dset.ds, t.dataset.v, t.checked); Object.assign(S.dset, { ctl: '', el: '', page: 0, verif: null }); drawDset(); return; }
      if (a === 'dsopt') { S.dset.ds.opt[t.dataset.v] = t.checked; DHA.dataset.signale(S.dset.ds); Object.assign(S.dset, { ctl: '', el: '', page: 0, verif: null }); drawDset(); return; }
      if (a === 'dsnon') { S.dset.sansNon = t.checked; return; }
      if (f === 'dsctl' || f === 'dsel' || f === 'dsst' || f === 'dsprio') { S.dset[f.slice(2)] = t.value; S.dset.page = 0; drawDset(); return; }
      if (f === 'dsq') { S.dset.q = t.value; S.dset.page = 0; drawDset(); return; }
      if (a === 'dsload' && t.files[0]) {
        try { const x = DHA.dataset.importeDecisions(S.dset.ds, await readJson(t.files[0])); S.dset.verif = null; S.dset.msg = { k: x.ignores ? 'warn' : 'ok', t: `${nf(x.repris)} décision(s) reprises, ${nf(x.ignores)} ignorée(s) (valeur changée, plus signalée ou absente).` }; } catch (err) { S.dset.msg = { k: 'err', t: err.message }; }
        render(); return;
      }
      if (f === 'form') { S.f.form = t.value; S.f.rule = ''; S.f.type = ''; S.f.page = 0; render(); return; }
      if (f === 'fiaform') { S.fia.form = t.value; return; }
      if (f === 'type') { S.f.type = t.value; S.f.page = 0; drawFindings(); return; }
      if (f === 'dgrp') { S.dep.grp = t.value; S.dep.page = 0; drawDepRows(); return; }
      if (f === 'duse') { S.dep.use = t.value; S.dep.page = 0; drawDepRows(); return; }
      if (f === 'dsort') { S.dep.sort = t.value; S.dep.page = 0; drawDepRows(); return; }
      if (a === 'toggle') {
        const s = new Set(S.settings.disabled || []);
        if (t.checked) s.delete(t.dataset.v); else s.add(t.dataset.v);
        S.settings.disabled = [...s];
        await applyAndRender();
      } else if (a === 'pref') {
        S.settings[t.dataset.v] = t.checked;
        if (t.dataset.v === 'showDecisions' && !t.checked && DECISION_TABS.has(S.tab)) S.tab = 'snap';
        await saveSettings(); render();
      } else if (a === 'fschem') {
        S.f.schemas = t.checked;
      } else if (a === 'ctoggle') {
        S.settings.customRules[Number(t.dataset.v)].actif = t.checked;
        await applyAndRender();
      } else if (a === 'loadfile' && t.files[0]) {
        try { S.msg = { k: 'ok', t: 'Instantané chargé.' }; setSnapshot(await readJson(t.files[0]), 'snap'); } catch (err) { S.msg = { k: 'err', t: err.message }; render(); }
      } else if (a === 'loadprev' && t.files[0]) {
        try {
          const p = await readJson(t.files[0]);
          if (!p.data || !p.meta) throw new Error("Ce fichier n'est pas un instantané de cet outil.");
          S.prev = p; S.msg = null; S.diffNote = null; S.diff = S.snap ? DHA.diff(S.prev, S.snap) : null; render();
        } catch (err) { S.msg = { k: 'err', t: err.message }; render(); }
      } else if (a === 'rimport' && t.files[0]) {
        try {
          const j = await readJson(t.files[0]);
          S.settings = { disabled: j.disabled || [], allowedPrefixes: j.allowedPrefixes || [], customRules: j.customRules || [], showDecisions: !!S.settings.showDecisions, exportAuthors: !!S.settings.exportAuthors };
          await applyAndRender();
        } catch (err) { S.msg = { k: 'err', t: err.message }; render(); }
      }
    });

    box.addEventListener('input', (e) => {
      const f = e.target.dataset && e.target.dataset.f;
      if (f === 'q') { S.f.q = e.target.value; S.f.page = 0; drawFindings(); }
      else if (f === 'tgtq') { S.tgt.q = e.target.value; drawTgt(); }
      else if (f === 'fiaq') { S.fia.q = e.target.value; drawFia(); }
      else if (f === 'dsdeb') S.dset.debut = e.target.value.trim();
      else if (f === 'dsfin') S.dset.fin = e.target.value.trim();
      else if (f === 'fiadeb') S.fia.debut = e.target.value.trim();
      else if (f === 'fiafin') S.fia.fin = e.target.value.trim();
      else if (f === 'fiand') S.fia.nd = e.target.value.trim();
      else if (f === 'fianf') S.fia.nf = e.target.value.trim();
      else if (f === 'sq') { S.srch.q = e.target.value; S.srch.page = 0; drawSrch(); }
      else if (f === 'cmpa') { S.cmp.a = e.target.value; cmpSuggest('A'); }
      else if (f === 'cmpb') { S.cmp.b = e.target.value; cmpSuggest('B'); }
      else if (f === 'dq') { S.dep.q = e.target.value; S.dep.page = 0; drawDepRows(); }
    });

    /* ------------------------- démarrage ------------------------- */

    store.get(FKEY).then((a) => { if (Array.isArray(a) && a.length) { S.fia.ids = a; S.fia.res = null; render(); } });
    store.get(TKEY).then((a) => { if (Array.isArray(a)) { S.tgt.ids = a; S.tgt.rows = null; render(); } });
    store.get(NKEY).then((n) => { if (n && typeof n === 'object') { S.notes = n; render(); } });
    store.get(KEY).then((s) => {
      if (s && typeof s === 'object') S.settings = { disabled: s.disabled || [], allowedPrefixes: s.allowedPrefixes || [], customRules: s.customRules || [], showDecisions: !!s.showDecisions, exportAuthors: !!s.exportAuthors };
      if (S.snap) run();
      render();
    });
    render();

    return {
      state: S,
      loadSnapshot: (snap, tab) => setSnapshot(snap, tab),
      selectDep: (id) => selectDep(id, false),
      render,
      go: (tab) => { S.tab = tab; render(); },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
