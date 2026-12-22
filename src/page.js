/*
 * Reconnaissance de DHIS2 dans la page ouverte.
 * La réponse de DHIS2 (api/system/info) fait foi, pas l'adresse : celle-ci ne sert qu'à choisir par où commencer.
 * Requêtes GET sur le site de la page, seulement après un clic.
 */
(function (g) {
  'use strict';
  const DELAI = 15000;
  const REPERES = ['/dhis-web-', '/api/', '/apps/'];
  const nettoyer = (b) => b.replace(/\/+$/, '');

  /* Chemins où DHIS2 peut être installé, du plus probable au moins probable. */
  function bases(chemin) {
    const reperes = REPERES.map((r) => chemin.indexOf(r)).filter((i) => i >= 0).sort((a, b) => a - b).map((i) => nettoyer(chemin.slice(0, i)));
    const seg = chemin.split('/').filter(Boolean).slice(0, 5);
    const prefixes = seg.map((_, i) => '/' + seg.slice(0, seg.length - i).join('/')).concat('');
    return { liste: [...new Set(reperes.concat(prefixes))], repere: reperes.length > 0 };
  }

  const estInfoDhis2 = (j) => !!j && typeof j === 'object' && /^\d+(\.\d+)*/.test(String(j.version || ''))
    && ['contextPath', 'revision', 'buildTime', 'serverDate', 'dateFormat', 'calendar'].filter((k) => k in j).length >= 2;

  /* Réponse qui est en fait la page de connexion, après redirection. */
  const versConnexion = (r) => r.redirected && /html/i.test(r.headers.get('content-type') || '');

  /* Interroge un chemin. etat : ok, connexion, refuse, erreur, absent. */
  async function sonder(origine, base) {
    const url = origine + base + '/api/system/info';
    const lire = (redirect) => fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect, headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: AbortSignal.timeout(DELAI) });
    let r;
    try { r = await lire('follow'); } catch (e) {
      if (e && e.name === 'TimeoutError') return { etat: 'erreur', detail: 'délai dépassé' };
      // redirection vers un service de connexion externe : la lecture échoue, mais la redirection est visible
      try { if ((await lire('manual')).type === 'opaqueredirect') return { etat: 'connexion' }; } catch (e2) { /* réseau */ }
      return { etat: 'erreur', detail: 'réseau indisponible' };
    }
    let j = null;
    try { j = await r.json(); } catch (e) { /* pas du JSON */ }
    const dhis2 = !!j && typeof j === 'object' && 'httpStatusCode' in j; // forme des erreurs de DHIS2
    if (r.ok && estInfoDhis2(j)) return { etat: 'ok', base: origine + base, version: String(j.version) };
    if (r.status === 401 || versConnexion(r)) return { etat: 'connexion', dhis2 };
    if (r.status === 403) return { etat: 'refuse', dhis2 };
    if (r.status >= 500) return { etat: 'erreur', detail: 'HTTP ' + r.status, dhis2 };
    return { etat: 'absent' };
  }

  async function detecter(lieu) {
    const { liste, repere } = bases(lieu.pathname);
    const premier = await sonder(lieu.origin, liste[0]);
    // avec un repère dans l'adresse, une demande de connexion ou un refus à cet endroit suffit pour conclure
    if (premier.etat === 'ok' || (repere && /connexion|refuse/.test(premier.etat))) return Object.assign(premier, { dhis2: premier.dhis2 || premier.etat === 'ok' || lieu.pathname.includes('/dhis-web-') });
    const tous = [premier].concat(await Promise.all(liste.slice(1).map((b) => sonder(lieu.origin, b))));
    for (const e of ['ok', 'connexion', 'refuse', 'erreur']) {
      const t = tous.filter((x) => x.etat === e);
      if (t.length) return t.find((x) => x.dhis2) || t[0];
    }
    return { etat: 'absent' };
  }

  const RECLIQUER = " puis cliquez de nouveau sur l'icône de l'extension.";
  function texte(r) {
    const doute = r.dhis2 ? '' : " Si cette page n'est pas un DHIS2, l'outil ne s'y applique pas.";
    if (r.etat === 'connexion') return { titre: 'Connexion à DHIS2 nécessaire', corps: "Vous n'êtes pas connecté à DHIS2, ou votre session a expiré. Connectez-vous à DHIS2 dans cet onglet," + RECLIQUER + doute };
    if (r.etat === 'refuse') return { titre: 'Accès refusé', corps: "Le serveur refuse l'accès avec ce compte (HTTP 403). Vérifiez vos droits auprès de l'administrateur de DHIS2, ou connectez-vous avec un autre compte," + RECLIQUER + doute };
    if (r.etat === 'erreur') return { titre: 'Le serveur ne répond pas correctement', corps: "La vérification de DHIS2 n'a pas abouti (" + r.detail + '). Vérifiez la connexion, actualisez la page,' + RECLIQUER + doute };
    if (r.etat === 'perime') return { titre: 'Page à actualiser', corps: "L'extension a été mise à jour ou rechargée depuis l'ouverture de cette page. Enregistrez votre travail si le panneau est ouvert, actualisez la page," + RECLIQUER };
    return { titre: "DHIS2 n'a pas été reconnu sur cette page", corps: "Ouvrez DHIS2 dans cet onglet et connectez-vous," + RECLIQUER };
  }

  const fermer = () => { const a = document.getElementById('dha-avis'); if (a) a.remove(); };
  function avis(titre, corps) {
    fermer();
    const h = document.createElement('div');
    h.id = 'dha-avis';
    h.style.cssText = 'all:initial;position:fixed;z-index:2147483001;top:14px;right:14px;';
    const s = h.attachShadow({ mode: 'open' });
    s.innerHTML = `
      <style>
        .a{box-sizing:border-box;width:min(380px,calc(100vw - 28px));font:13px/1.45 system-ui,Arial,sans-serif;color:#1c2733;background:#fff;border:1px solid #b8c1cc;border-left:4px solid #1d4f91;border-radius:6px;padding:12px 14px;box-shadow:0 2px 12px rgba(0,0,0,.22)}
        .t{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;font-weight:600}
        .c{margin-top:4px}.c:empty{display:none}
        button{font:inherit;font-weight:400;color:#1d4f91;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
      </style>
      <div class="a" role="alert"><div class="t"><span></span><button type="button">Fermer</button></div><div class="c"></div></div>`;
    s.querySelector('.t span').textContent = titre;
    s.querySelector('.c').textContent = corps || '';
    s.querySelector('button').addEventListener('click', fermer);
    document.documentElement.appendChild(h);
  }

  let connu = null;
  /* Vérifie la page et explique le problème s'il y en a un. */
  async function verifier() {
    if (connu) return connu;
    let r;
    if (document.getElementById('dha-host') && !g.DHA_PANNEAU) r = { etat: 'perime' };
    else {
      const attente = setTimeout(() => avis('Recherche de DHIS2 sur cette page…'), 600);
      try { r = await detecter(g.location); } finally { clearTimeout(attente); }
    }
    if (r.etat === 'ok') { connu = r; fermer(); } else { const t = texte(r); avis(t.titre, t.corps); }
    return r;
  }
  /* Panneau rouvert plus tard : signale une session expirée sans le bloquer. */
  async function verifierSession() {
    const r = await sonder(g.location.origin, connu.base.slice(g.location.origin.length));
    if (r.etat === 'connexion') avis('Session DHIS2 expirée', 'Votre travail reste affiché. Reconnectez-vous à DHIS2 dans un autre onglet avant de relancer une lecture.');
  }

  /* Extension rechargée pendant que le panneau était ouvert. */
  const pagePerimee = () => { const t = texte({ etat: 'perime' }); avis(t.titre, t.corps); };

  g.DHA_PAGE = { bases, estInfoDhis2, versConnexion, detecter, texte, verifier, verifierSession, pagePerimee };
})(window);
