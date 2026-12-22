/* Page « Mise à jour » : choix du dossier de l'extension, puis mise à jour d'un clic. */
(function () {
  'use strict';
  const M = window.DHA_MAJ, SOURCE = window.DHA_SOURCE;
  const $ = (id) => document.getElementById(id);
  const manifeste = chrome.runtime.getManifest(), installee = manifeste.version;
  const chromeVersion = (/Chrom(?:e|ium)\/([\d.]+)/.exec(navigator.userAgent) || [])[1] || '0';
  let dossier = null, annonce = null, journal = null, occupe = false;

  /* ---------- mémoire locale : dossier choisi et sauvegarde en cours ---------- */
  const base = new Promise((ok, ko) => {
    const r = indexedDB.open('dha-maj', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  const kv = async (mode, f) => {
    const t = (await base).transaction('kv', mode), q = f(t.objectStore('kv'));
    return new Promise((ok, ko) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); });
  };
  const garder = (k, v) => kv('readwrite', (s) => s.put(v, k));
  const relire = (k) => kv('readonly', (s) => s.get(k));
  const oublier = (k) => kv('readwrite', (s) => s.delete(k));
  // « maj » dans le stockage local prévient le service de fond qu'il faut rouvrir cette page
  const registre = {
    ecrire: async (v) => { await garder('journal', v); journal = v; await chrome.storage.local.set({ maj: { de: v.de, vers: v.vers } }); },
    effacer: async () => { await oublier('journal'); journal = null; await chrome.storage.local.remove('maj'); },
  };

  /* ---------- affichage ---------- */
  function dire(message, genre, action) {
    $('etat').hidden = !message; $('etat').className = genre || '';
    $('message').textContent = message || '';
    $('restaurer').hidden = action !== 'restaurer'; $('recharger').hidden = action !== 'recharger';
  }
  function afficher() {
    $('installee').textContent = installee;
    $('sansDossier').hidden = !!dossier; $('avecDossier').hidden = !dossier;
    $('nomDossier').textContent = dossier ? dossier.name : '';
    $('choisir').textContent = dossier ? 'Changer de dossier' : 'Indiquer le dossier';
    $('choisir').className = dossier ? '' : 'p';
    const auto = !!annonce && annonce.auto;
    $('installer').hidden = $('avant').hidden = !auto || !!journal;
    $('notes').replaceChildren(...(annonce ? annonce.notes : []).map((n) => { const li = document.createElement('li'); li.textContent = n; return li; }));
    $('avant').textContent = dossier ? 'Enregistrez votre travail dans DHIS2 avant de continuer : les pages DHIS2 ouvertes seront à actualiser après la mise à jour.' : "Indiquez d'abord le dossier de l'extension, ci-dessus.";
    for (const b of document.querySelectorAll('button')) b.disabled = occupe;
    if (!dossier) $('installer').disabled = true;
  }
  /* Une seule action à la fois, y compris si la page est ouverte deux fois. */
  const action = (f) => async () => {
    if (occupe) return;
    occupe = true; afficher();
    try {
      await navigator.locks.request('dha-maj', { ifAvailable: true }, async (l) => {
        if (!l) throw new M.Refus('occupe', 'Une mise à jour est déjà en cours dans un autre onglet.');
        await f();
      });
    } catch (e) {
      dire(e instanceof M.Refus ? e.message : "L'opération a échoué : " + ((e && e.message) || e), 'ko', journal ? 'restaurer' : '');
    } finally { occupe = false; afficher(); }
  };

  /* ---------- actions ---------- */
  // L'autorisation se demande juste après le clic : Chrome la refuse sinon.
  async function autoriser(d) {
    if (await d.queryPermission({ mode: 'readwrite' }) === 'granted') return;
    if (await d.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new M.Refus('ecriture', "Chrome n'a pas reçu l'autorisation de modifier le dossier. Rien n'a été modifié. Recommencez et acceptez la demande.");
  }
  const reconnaitre = (d) => M.reconnaitre(d, manifeste.name, async (f) => (await fetch(chrome.runtime.getURL(f), { cache: 'no-store' })).text());

  async function choisir() {
    if (!window.showDirectoryPicker) throw new M.Refus('chrome', "Ce navigateur ne permet pas de choisir un dossier. Mettez l'extension à jour à la main.");
    let d;
    try { d = await window.showDirectoryPicker({ id: 'dha-extension', mode: 'readwrite' }); } catch (e) {
      if (e.name !== 'AbortError') throw e;
      throw new M.Refus('dossier', "Aucun dossier n'a été enregistré. Si Chrome a refusé ce dossier, c'est qu'il est protégé (le Bureau, Documents ou Téléchargements eux-mêmes, par exemple) : l'extension doit se trouver dans un sous-dossier.");
    }
    dire('Vérification du dossier…');
    await autoriser(d);
    await reconnaitre(d);
    await garder('dossier', d); dossier = d;
    dire('Dossier reconnu. Les prochaines mises à jour se feront depuis cette page, sans copier de fichiers.', 'ok');
  }

  async function verifier() {
    annonce = null; $('version').textContent = 'Recherche en cours…';
    try {
      annonce = await M.lireAnnonce(SOURCE, installee);
      $('version').textContent = !annonce ? "L'extension est à jour." : `La version ${annonce.version} est disponible. ${annonce.motif}`;
    } catch (e) { $('version').textContent = e.message; }
  }

  async function installer() {
    await autoriser(dossier);
    dire('Vérification du dossier…');
    const surDisque = await reconnaitre(dossier);
    if (surDisque !== installee) { dire(`La version ${surDisque} est déjà dans le dossier. Il reste à recharger l'extension.`, '', 'recharger'); return; }
    dire('Téléchargement de la version ' + annonce.version + '…');
    // l'annonce est relue : elle peut avoir changé depuis l'ouverture de la page
    const a = await M.lireAnnonce(SOURCE, installee);
    if (!a || !a.auto) throw new M.Refus('annonce', "Cette mise à jour n'est plus proposée. Cliquez sur « Vérifier de nouveau ».");
    const zip = await M.telecharger(SOURCE, a);
    dire('Vérification du contenu…');
    const fichiers = await M.lireZip(zip);
    M.controlerContenu(fichiers, a.version, manifeste, chromeVersion);
    dire('Installation. Ne fermez pas cette page…');
    await M.installer(dossier, fichiers, { de: installee, vers: a.version, journal: registre });
    dire("Fichiers installés. L'extension se recharge…", 'ok', 'recharger');
    chrome.runtime.reload();
  }

  async function restaurer() {
    if (!dossier) throw new M.Refus('dossier', "Indiquez d'abord le dossier de l'extension.");
    await autoriser(dossier);
    const rates = await M.restaurer(dossier, journal.anciens);
    if (rates.length) throw new M.Refus('restauration', `Ces fichiers n'ont pas pu être remis : ${rates.join(', ')}. Fermez les programmes qui les utilisent et réessayez, ou réinstallez l'extension à la main dans le même dossier.`);
    await registre.effacer();
    await chrome.storage.local.set({ maj: { remise: true } }); // la page se rouvre après le rechargement
    dire("L'ancienne version a été remise. L'extension se recharge…", 'ok', 'recharger');
    chrome.runtime.reload();
  }

  $('choisir').addEventListener('click', action(choisir));
  $('installer').addEventListener('click', action(installer));
  $('restaurer').addEventListener('click', action(restaurer));
  $('verifier').addEventListener('click', action(verifier));
  $('recharger').addEventListener('click', () => chrome.runtime.reload());
  $('emplacement').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id }));

  action(async () => {
    dossier = (await relire('dossier')) || null;
    journal = (await relire('journal')) || null;
    if (!journal && ((await chrome.storage.local.get('maj')).maj || {}).remise) {
      await chrome.storage.local.remove('maj');
      dire(`La version ${installee} a été remise en place. Vous pouvez relancer la mise à jour.`, 'ok');
    }
    if (journal && journal.vers === installee) {
      const { de, vers } = journal;
      await registre.effacer();
      dire(`Mise à jour réussie : version ${de} remplacée par la version ${vers}. Actualisez les pages DHIS2 ouvertes.`, 'ok');
    } else if (journal && journal.de !== installee) await registre.effacer(); // réinstallée à la main entre-temps
    else if (journal) dire(`La mise à jour vers la version ${journal.vers} a été interrompue. Remettez l'ancienne version, puis recommencez.`, 'ko', 'restaurer');
    afficher();
    await verifier();
  })();
})();
