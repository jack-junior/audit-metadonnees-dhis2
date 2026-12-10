// Ouvre ou ferme le panneau depuis l'icône de la barre d'outils.
chrome.action.onClicked.addListener((tab) => {
  chrome.tabs.sendMessage(tab.id, { dha: 'toggle' }).catch(() => {});
});

// Vérification des mises à jour : lit un petit fichier version.json publié dans le dépôt GitHub.
// Seul ce fichier est lu (GET). Aucune donnée de DHIS2 n'est envoyée.
const UPDATE_URL = 'https://raw.githubusercontent.com/jack-junior/audit-metadonnees-dhis2/main/version.json';

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.dha !== 'checkUpdate') return;
  if (UPDATE_URL.includes('OWNER')) { reply({ ok: false, error: 'non configuré' }); return; }
  fetch(UPDATE_URL, { method: 'GET', cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((j) => reply({ ok: true, info: j }))
    .catch((e) => reply({ ok: false, error: String((e && e.message) || e) }));
  return true; // réponse asynchrone
});
