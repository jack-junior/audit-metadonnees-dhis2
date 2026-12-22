/* Reconnaissance de DHIS2, messages et clic sur l'icône (réponses simulées). Exécuter : NODE_PATH=<dossier de jsdom> node tests/test_page.cjs */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const INFO = { version: '2.40.4', revision: 'abc', contextPath: 'x', serverDate: '2026-01-01' };
const rep = (status, corps, o) => Object.assign({ ok: status < 300, status, redirected: false, type: 'basic', headers: { get: () => (typeof corps === 'string' ? 'text/html' : 'application/json') }, json: async () => { if (typeof corps === 'string') throw new SyntaxError('html'); return corps; } }, o);

/* serveur : { chemin de base: réponse ou fonction } ; le reste répond 404 */
function page(url, serveur) {
  const w = new JSDOM('<!doctype html><body></body>', { url, runScripts: 'outside-only' }).window;
  const appels = [];
  w.AbortSignal.timeout = () => undefined;
  w.fetch = async (u, o) => {
    assert.strictEqual(o.method, 'GET');
    assert.strictEqual(new URL(u).origin, w.location.origin, 'même site uniquement');
    const base = new URL(u).pathname.replace(/\/api\/.*$/, '');
    appels.push(base);
    const r = serveur[base];
    return typeof r === 'function' ? r(o) : r || rep(404, 'introuvable');
  };
  w.eval(lire('src/page.js'));
  return { w, appels, avis: () => { const a = w.document.getElementById('dha-avis'); return a ? a.shadowRoot.querySelector('.a').textContent : ''; } };
}

(async () => {
  // adresses variées, avec ou sans « dhis-web- »
  for (const [url, base] of [
    ['https://a.org/dhis/dhis-web-dashboard/#/', '/dhis'], ['https://a.org/dhis-web-dashboard/', ''],
    ['https://a.org/apps/dashboard', ''], ['https://a.org/sante/apps/dashboard#/x', '/sante'],
    ['https://a.org/dhis/api/apps/line-listing/index.html', '/dhis'], ['https://a.org/', ''],
    ['http://localhost:8080/pays/snis/accueil/page', '/pays/snis'], ['https://a.org/apps/snis/dhis-web-x/', '/apps/snis'],
  ]) {
    const p = page(url, { [base]: rep(200, INFO) });
    const r = await p.w.DHA_PAGE.verifier();
    assert.strictEqual(r.etat, 'ok', url);
    assert.strictEqual(r.base, new URL(url).origin + base, url);
    assert.strictEqual(p.avis(), '', 'aucun message');
  }
  { // un seul appel quand l'adresse donne un repère ; le résultat est gardé
    const p = page('https://a.org/dhis/dhis-web-x/', { '/dhis': rep(200, INFO) });
    await p.w.DHA_PAGE.verifier(); await p.w.DHA_PAGE.verifier();
    assert.deepStrictEqual(p.appels, ['/dhis']);
  }
  // situations d'échec, avec le bon message
  const redirige = rep(200, '<html>connexion', { redirected: true });
  const externe = (o) => { if (o.redirect === 'manual') return rep(0, '', { type: 'opaqueredirect' }); throw new TypeError('Failed to fetch'); };
  const lent = () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); };
  for (const [nom, url, serveur, etat, motif] of [
    ['non connecté', 'https://a.org/dhis/dhis-web-x/', { '/dhis': rep(401, { httpStatusCode: 401 }) }, 'connexion', /Connectez-vous à DHIS2.*cliquez de nouveau sur l'icône de l'extension\.$/],
    ['page de connexion sans repère', 'https://a.org/dhis/login/', { '/dhis': rep(401, { httpStatusCode: 401 }) }, 'connexion', /session a expiré/],
    ['redirigé vers la connexion', 'https://a.org/apps/x', { '': redirige }, 'connexion', /Connexion à DHIS2 nécessaire/],
    ['connexion externe', 'https://a.org/dhis/dhis-web-x/', { '/dhis': externe }, 'connexion', /Connexion à DHIS2 nécessaire/],
    ['connexion demandée, DHIS2 incertain', 'https://a.org/', { '': rep(401, 'non') }, 'connexion', /Si cette page n'est pas un DHIS2/],
    ['accès refusé', 'https://a.org/dhis/dhis-web-x/', { '/dhis': rep(403, { httpStatusCode: 403 }) }, 'refuse', /Accès refusé.*403/],
    ['panne', 'https://a.org/dhis/dhis-web-x/', { '/dhis': rep(502, 'x') }, 'erreur', /HTTP 502/],
    ['délai', 'https://a.org/dhis/dhis-web-x/', { '/dhis': lent }, 'erreur', /délai dépassé/],
    ['autre site', 'https://a.org/blog/article', {}, 'absent', /n'a pas été reconnu/],
    ['site qui répond toujours une page', 'https://a.org/x', { '': rep(200, '<html>'), '/x': rep(200, '<html>') }, 'absent', /n'a pas été reconnu/],
    ['autre service avec une version', 'https://a.org/', { '': rep(200, { version: '1.2' }) }, 'absent', /n'a pas été reconnu/],
  ]) {
    const p = page(url, serveur);
    assert.strictEqual((await p.w.DHA_PAGE.verifier()).etat, etat, nom);
    assert.ok(motif.test(p.avis()), nom + ' : ' + p.avis());
  }
  { // connexion faite ensuite : le clic suivant réussit et retire le message
    const s = { '/dhis': rep(401, {}) }, p = page('https://a.org/dhis/dhis-web-x/', s);
    await p.w.DHA_PAGE.verifier(); assert.ok(p.avis());
    s['/dhis'] = rep(200, INFO);
    assert.strictEqual((await p.w.DHA_PAGE.verifier()).etat, 'ok'); assert.strictEqual(p.avis(), '');
  }
  { // panneau laissé par une version précédente : pas de second panneau, rien n'est effacé
    const p = page('https://a.org/dhis/', { '/dhis': rep(200, INFO) });
    const h = p.w.document.createElement('div'); h.id = 'dha-host'; p.w.document.body.appendChild(h);
    assert.strictEqual((await p.w.DHA_PAGE.verifier()).etat, 'perime');
    assert.ok(/actualisez la page/.test(p.avis()) && p.w.document.getElementById('dha-host') && !p.appels.length);
  }
  { // content.js : ouverture, fermeture, session expirée pendant l'utilisation
    const s = { '/snis': rep(200, INFO) }, p = page('https://a.org/snis/accueil', s), w = p.w;
    let ecoute, opt, montages = 0;
    w.chrome = { runtime: { onMessage: { addListener: (f) => { ecoute = f; } } } };
    w.DHA = { logo: () => '', mountUI: (el, o) => { montages++; opt = o; } };
    w.eval(lire('content.js'));
    const envoyer = async (dha) => { let r; ecoute({ dha }, null, (x) => { r = x; }); await new Promise((z) => setTimeout(z, 20)); return r; };
    const ouvert = () => w.document.getElementById('dha-host').shadowRoot.querySelector('.pan').classList.contains('on');
    assert.strictEqual((await envoyer('ouvrir')).ok, true);
    assert.ok(ouvert() && opt.baseUrl === 'https://a.org/snis');
    await envoyer('toggle'); assert.ok(!ouvert(), 'refermé');
    s['/snis'] = rep(401, { httpStatusCode: 401 });
    await envoyer('toggle'); assert.ok(ouvert() && montages === 1 && /Session DHIS2 expirée/.test(p.avis()), 'rouvert avec avertissement');
    await assert.rejects(opt.api('me.json'), /HTTP 401 : session DHIS2 expirée/);
    s['/snis'] = redirige;
    await assert.rejects(opt.api.texte('x.csv'), /session DHIS2 expirée/);
  }

  // icône de la barre d'outils (service de fond simulé)
  async function clic({ present, etat, interdit, fois = 1 }) {
    const j = []; let f;
    const ctx = { Set, setTimeout, self: {}, importScripts: () => {}, fetch: () => {}, chrome: {
      action: { onClicked: { addListener: (x) => { f = x; } }, setBadgeText: async (x) => j.push('badge' + x.text), setBadgeBackgroundColor: async () => {}, setTitle: async (x) => j.push(x.title) },
      runtime: { onMessage: { addListener: () => {} }, onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, getManifest: () => JSON.parse(lire('manifest.json')) },
      tabs: { sendMessage: async (id, m) => { if (m.dha === 'toggle' && !present) throw new Error('absent'); j.push(m.dha); return { ok: true }; } },
      scripting: { executeScript: async (o) => { assert.deepStrictEqual({ ...o.target }, { tabId: 7 }); if (interdit) throw new Error('interdit'); if (o.files) { j.push([...o.files]); return []; } return [{ result: { etat } }]; } },
    } };
    vm.runInNewContext(lire('background.js'), ctx);
    await Promise.all(Array.from({ length: fois }, () => f({ id: 7 })));
    return j;
  }
  const m = JSON.parse(lire('manifest.json'));
  assert.deepStrictEqual(await clic({ present: true }), ['toggle'], 'panneau présent : bascule seulement');
  assert.deepStrictEqual(await clic({ etat: 'ok', fois: 2 }), [['src/page.js'], m.content_scripts[0].js.slice(1), 'ouvrir'], 'chargé une seule fois malgré un double clic');
  assert.deepStrictEqual(await clic({ etat: 'connexion' }), [['src/page.js']], "l'outil n'est pas chargé si DHIS2 n'est pas confirmé");
  { const j = await clic({ interdit: true }); assert.ok(j[0] === 'badge!' && /Ouvrez DHIS2/.test(j[1]), 'page interne du navigateur'); }

  // autorisations limitées et version cohérente
  assert.deepStrictEqual(m.permissions, ['storage', 'activeTab', 'scripting']);
  assert.deepStrictEqual(m.host_permissions, ['https://raw.githubusercontent.com/*']);
  assert.ok(!m.optional_host_permissions && m.content_scripts[0].js[0] === 'src/page.js');
  assert.ok(lire('src/engine.js').includes("DHA.VERSION = '" + m.version + "'"), 'même version partout');
  m.content_scripts[0].js.forEach((x) => assert.ok(fs.existsSync(path.join(__dirname, '..', x)), x));
  console.log("Reconnaissance de DHIS2, messages et clic sur l'icône : ok");
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
