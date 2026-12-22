// Clic sur l'icône : ouvre ou ferme le panneau s'il est déjà dans la page. Sinon, vérifie que la page est
// un DHIS2, puis charge l'outil. L'accès à l'onglet est donné par ce clic, pour cet onglet seulement.
const enCours = new Set();

chrome.action.onClicked.addListener(async (tab) => {
  if (enCours.has(tab.id)) return;
  enCours.add(tab.id);
  try {
    const present = await chrome.tabs.sendMessage(tab.id, { dha: 'toggle' }).catch(() => null);
    if (present && present.ok) return;
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ['src/page.js'] });
    const [r] = await chrome.scripting.executeScript({ target, func: () => window.DHA_PAGE.verifier() });
    if (!r || !r.result || r.result.etat !== 'ok') return; // le message est affiché dans la page
    const files = chrome.runtime.getManifest().content_scripts[0].js.filter((f) => f !== 'src/page.js');
    await chrome.scripting.executeScript({ target, files });
    await chrome.tabs.sendMessage(tab.id, { dha: 'ouvrir' });
  } catch (e) {
    // page interne du navigateur, boutique d'extensions, onglet fermé : aucun message possible dans la page
    signaler(tab.id);
  } finally { enCours.delete(tab.id); }
});

function signaler(tabId) {
  chrome.action.setBadgeText({ tabId, text: '!' }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#b3261e' }).catch(() => {});
  chrome.action.setTitle({ tabId, title: "L'outil ne peut pas s'ouvrir sur cette page. Ouvrez DHIS2, connectez-vous, puis cliquez de nouveau." }).catch(() => {});
}

// Vérification des mises à jour : lit un petit fichier version.json publié avec l'outil.
// Seul ce fichier est lu (GET). Aucune donnée de DHIS2 n'est envoyée. L'installation se fait dans maj.html, après un clic.
importScripts('src/source.js');
const ouvrirMaj = () => chrome.tabs.create({ url: chrome.runtime.getURL('maj.html') });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.dha === 'ouvrirMaj') { ouvrirMaj(); return; }
  if (!msg || msg.dha !== 'checkUpdate') return;
  fetch(self.DHA_SOURCE + 'version.json', { method: 'GET', cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((j) => reply({ ok: true, info: j }))
    .catch((e) => reply({ ok: false, error: String((e && e.message) || e) }));
  return true; // réponse asynchrone
});

// La page de mise à jour s'ouvre d'elle-même une seule fois (pour indiquer le dossier), puis après chaque mise à jour,
// réussie ou interrompue, pour en donner le résultat.
async function accueil() {
  const { maj, majVue } = await chrome.storage.local.get(['maj', 'majVue']);
  if (majVue && !maj) return;
  await chrome.storage.local.set({ majVue: true });
  await ouvrirMaj();
}
chrome.runtime.onInstalled.addListener((d) => { if (d.reason === 'install' || d.reason === 'update') return accueil(); });
chrome.runtime.onStartup.addListener(async () => { if ((await chrome.storage.local.get('maj')).maj) await ouvrirMaj(); });
