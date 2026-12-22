/*
 * Mise à jour de l'extension dans son propre dossier.
 * Ordre : contrôler l'annonce, télécharger, vérifier l'empreinte et le contenu, sauvegarder, écrire, relire.
 * Rien n'est écrit avant la fin des vérifications. En cas d'échec, les anciens fichiers sont remis.
 */
(function (g) {
  'use strict';
  const MO = 1048576;
  const LIMITES = { zip: 10 * MO, total: 40 * MO, fichiers: 200 };
  const CHEMIN = /^(?:[A-Za-z0-9][A-Za-z0-9_-]*\/){0,4}[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:js|json|html|css|png|svg|md|txt)$/;
  const TEMOIN = 'temoin-maj.txt';

  /* Refus prévu, avec un message destiné à la personne. */
  class Refus extends Error {
    constructor(code, message) { super(message); this.name = 'Refus'; this.code = code; }
  }
  const refuser = (code, message) => { throw new Refus(code, message); };

  const num = (v) => String(v || '0').split('.').map((x) => parseInt(x, 10) || 0);
  function plusRecent(a, b) {
    const x = num(a), y = num(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  const egal = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
  const texte = (o) => new TextDecoder('utf-8', { fatal: true }).decode(o);
  const sha256 = async (o) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', o))].map((x) => x.toString(16).padStart(2, '0')).join('');

  /* ---------- annonce (version.json) ---------- */
  /* Renvoie null si la version installée est à jour. */
  function controlerAnnonce(j, installee) {
    if (!j || typeof j !== 'object' || !/^\d+\.\d+\.\d+$/.test(j.version || '')) refuser('annonce', "L'annonce de mise à jour est illisible.");
    if (!plusRecent(j.version, installee)) return null;
    const a = { version: j.version, notes: (Array.isArray(j.notes) ? j.notes : []).map(String).slice(0, 8), auto: false, motif: '' };
    const p = j.paquet;
    if (!p || !/^[0-9a-f]{64}$/.test(p.sha256 || '') || !Number.isInteger(p.taille) || p.taille <= 0 || p.taille > LIMITES.zip) a.motif = "Cette version est publiée sans empreinte valide : elle s'installe à la main.";
    else if (j.depuis && plusRecent(j.depuis, installee)) a.motif = `La mise à jour automatique vers cette version demande au moins la version ${j.depuis} : installez-la à la main.`;
    else Object.assign(a, { auto: true, sha256: p.sha256, taille: p.taille, fichier: `paquets/audit-metadonnees-dhis2-v${j.version}.zip` });
    return a;
  }

  /* ---------- téléchargement ---------- */
  async function lireAdresse(url, delai) {
    let r;
    try {
      r = await fetch(url, { method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(delai) });
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
    } catch (e) { refuser('reseau', "Le téléchargement n'a pas abouti. Vérifiez la connexion internet, puis réessayez."); }
    return refuser('reseau', `Le fichier de mise à jour est indisponible (HTTP ${r.status}). Réessayez plus tard.`);
  }
  async function lireAnnonce(source, installee) {
    let j;
    const o = await lireAdresse(source + 'version.json', 20000);
    try { j = JSON.parse(texte(o)); } catch (e) { /* traité comme illisible */ }
    return controlerAnnonce(j, installee);
  }
  async function telecharger(source, a) {
    const o = await lireAdresse(source + a.fichier, 180000);
    if (o.length !== a.taille || await sha256(o) !== a.sha256) refuser('empreinte', "Le fichier téléchargé ne correspond pas à l'empreinte publiée. Il a été rejeté. Réessayez dans quelques minutes ; si cela persiste, prévenez le responsable de l'outil.");
    return o;
  }

  /* ---------- lecture du zip ---------- */
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
  const crc32 = (o) => { let c = 0xffffffff; for (let i = 0; i < o.length; i++) c = CRC[(c ^ o[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function decompresser(o, taille) {
    const lecteur = new Blob([o]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const s = new Uint8Array(taille);
    let n = 0;
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      if (n + value.length > taille) { lecteur.cancel().catch(() => {}); throw new Error('taille'); }
      s.set(value, n); n += value.length;
    }
    if (n !== taille) throw new Error('taille');
    return s;
  }
  /* Renvoie une Map chemin -> octets. */
  async function lireZip(z) {
    const mauvais = (d) => refuser('contenu', `Le contenu de la mise à jour n'est pas conforme (${d}). Rien n'a été modifié.`);
    const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
    const fichiers = new Map(), vus = new Set();
    try {
      let f = z.length - 22;
      while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
      if (f < 0) mauvais('archive illisible');
      const nb = v.getUint16(f + 10, true);
      if (nb > LIMITES.fichiers) mauvais('trop de fichiers');
      let p = v.getUint32(f + 16, true), total = 0;
      for (let i = 0; i < nb; i++) {
        if (v.getUint32(p, true) !== 0x02014b50) mauvais('archive illisible');
        const drapeaux = v.getUint16(p + 8, true), methode = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
        const compresse = v.getUint32(p + 20, true), taille = v.getUint32(p + 24, true);
        const ln = v.getUint16(p + 28, true), debut = v.getUint32(p + 42, true);
        const nom = texte(z.subarray(p + 46, p + 46 + ln));
        p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
        if (nom.endsWith('/') && taille === 0) continue;
        if (!CHEMIN.test(nom) || nom === TEMOIN) mauvais('nom de fichier inattendu');
        if (vus.has(nom.toLowerCase())) mauvais('fichier en double');
        vus.add(nom.toLowerCase());
        total += taille;
        if (total > LIMITES.total) mauvais('trop volumineux');
        if ((drapeaux & 1) || (methode !== 0 && methode !== 8) || v.getUint32(debut, true) !== 0x04034b50) mauvais('archive non prise en charge');
        const d = debut + 30 + v.getUint16(debut + 26, true) + v.getUint16(debut + 28, true);
        if (d + compresse > z.length) mauvais('archive tronquée');
        const brut = z.subarray(d, d + compresse);
        const o = methode ? await decompresser(brut, taille) : brut.slice();
        if (o.length !== taille || crc32(o) !== crc) mauvais('fichier abîmé');
        fichiers.set(nom, o);
      }
    } catch (e) { if (e instanceof Refus) throw e; mauvais('archive illisible'); }
    return fichiers;
  }

  /* ---------- contrôle du contenu ---------- */
  const acces = (m) => [].concat(m.permissions || [], m.optional_permissions || [], m.host_permissions || [], m.optional_host_permissions || [], ...(m.content_scripts || []).map((c) => c.matches || []));
  const SENSIBLES = ['key', 'update_url', 'externally_connectable', 'web_accessible_resources', 'content_security_policy', 'chrome_url_overrides', 'devtools_page'];
  function controlerContenu(fichiers, version, actuel, chromeVersion) {
    const mauvais = (d) => refuser('contenu', `Le contenu de la mise à jour n'est pas conforme (${d}). Rien n'a été modifié.`);
    let m;
    try { m = JSON.parse(texte(fichiers.get('manifest.json'))); } catch (e) { mauvais('manifeste absent ou illisible'); }
    if (m.manifest_version !== 3 || m.name !== actuel.name) mauvais("ce n'est pas cette extension");
    if (m.version !== version) mauvais('la version ne correspond pas à celle annoncée');
    if (m.minimum_chrome_version && plusRecent(m.minimum_chrome_version, chromeVersion)) refuser('chrome', `Cette version demande Chrome ${m.minimum_chrome_version} ou plus récent (installé : ${chromeVersion}). Mettez Chrome à jour, puis recommencez.`);
    const connus = new Set(acces(actuel));
    const nouveaux = acces(m).filter((x) => !connus.has(x));
    const change = SENSIBLES.filter((k) => JSON.stringify(m[k]) !== JSON.stringify(actuel[k]));
    if (nouveaux.length || change.length) refuser('autorisations', `Cette version demande de nouvelles autorisations (${nouveaux.concat(change).join(', ')}). Par prudence, elle doit être installée à la main.`);
    const cites = [m.background && m.background.service_worker, m.options_ui && m.options_ui.page]
      .concat(...(m.content_scripts || []).map((c) => [].concat(c.js || [], c.css || [])), Object.values(m.icons || {}), Object.values((m.action || {}).default_icon || {})).filter(Boolean);
    const manque = cites.find((c) => !fichiers.has(c));
    if (manque) mauvais('fichier manquant : ' + manque);
  }

  /* ---------- dossier ---------- */
  async function ouvrir(dossier, chemin, creer) {
    const parts = chemin.split('/'), nom = parts.pop();
    let d = dossier;
    for (const p of parts) d = await d.getDirectoryHandle(p, { create: !!creer });
    return { d, nom, f: await d.getFileHandle(nom, { create: !!creer }) };
  }
  async function lire(dossier, chemin) {
    try { return new Uint8Array(await (await (await ouvrir(dossier, chemin)).f.getFile()).arrayBuffer()); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  }
  async function supprimer(dossier, chemin) {
    try { const { d, nom } = await ouvrir(dossier, chemin); await d.removeEntry(nom); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
  }
  /* Fichier temporaire laissé par Chrome s'il a été fermé pendant une écriture. */
  async function nettoyer(dossier, chemin) {
    try { const { d, nom } = await ouvrir(dossier, chemin); await d.removeEntry(nom + '.crswap'); } catch (e) { /* absent, le plus souvent */ }
  }
  async function ecrire(dossier, chemin, contenu) {
    const w = await (await ouvrir(dossier, chemin, true)).f.createWritable();
    try { await w.write(contenu); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
  }

  function expliquer(e, chemin) {
    const f = chemin ? ` (${chemin})` : '';
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return `Chrome n'a pas l'autorisation d'écrire dans le dossier${f}.`;
    if (e.name === 'AbortError') return `Chrome a bloqué l'écriture d'un fichier par sécurité${f}.`;
    if (e.name === 'QuotaExceededError') return "Il n'y a plus assez de place sur le disque.";
    if (e.name === 'NoModificationAllowedError' || e.name === 'InvalidStateError') return `Un fichier est protégé ou utilisé par un autre programme${f}.`;
    if (e.name === 'NotFoundError') return "Le dossier de l'extension est introuvable : il a été déplacé, renommé ou supprimé.";
    return `Erreur d'écriture${f} : ${e.message || e.name}.`;
  }

  /*
   * Prouve que le dossier choisi est celui de l'extension en cours : un fichier témoin y est écrit,
   * puis relu par l'adresse interne de l'extension. Une simple copie du dossier échoue à ce test.
   * Renvoie la version présente sur le disque.
   */
  async function reconnaitre(dossier, nomExtension, lireInterne) {
    let m = null;
    try { m = JSON.parse(texte(await lire(dossier, 'manifest.json'))); } catch (e) { if (e.name === 'NotAllowedError') refuser('ecriture', expliquer(e)); }
    if (!m || m.name !== nomExtension) refuser('dossier', "Ce dossier n'est pas celui de l'extension. Choisissez le dossier qui contient directement le fichier manifest.json.");
    const jeton = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16)).join('-');
    let lu = null;
    try {
      await ecrire(dossier, TEMOIN, new TextEncoder().encode(jeton));
      lu = await lireInterne(TEMOIN).catch(() => null);
    } catch (e) { refuser('ecriture', expliquer(e)); } finally { await supprimer(dossier, TEMOIN).catch(() => {}); }
    if (lu !== jeton) refuser('dossier', "Ce dossier est une copie de l'extension, pas celui que Chrome utilise. L'emplacement exact est indiqué dans les détails de l'extension.");
    return String(m.version);
  }

  /* ---------- installation ---------- */
  const dernier = (l) => l.sort((a, b) => (a.chemin === 'manifest.json') - (b.chemin === 'manifest.json'));

  /* Remet les anciens fichiers. Renvoie les chemins qui n'ont pas pu être remis. */
  async function restaurer(dossier, anciens) {
    const rates = [];
    for (const { chemin, contenu } of dernier(anciens.slice())) {
      try { if (contenu) { if (!egal(await lire(dossier, chemin), contenu)) await ecrire(dossier, chemin, contenu); } else await supprimer(dossier, chemin); await nettoyer(dossier, chemin); } catch (e) { rates.push(chemin); }
    }
    return rates;
  }

  /*
   * journal : { ecrire(valeur), effacer() }, conservé même si Chrome se ferme pendant l'écriture.
   * Tous les fichiers sont d'abord préparés à côté des anciens ; le remplacement vient ensuite, manifeste en dernier.
   */
  async function installer(dossier, fichiers, { de, vers, journal }) {
    const travail = [];
    let courant = '';
    try {
      for (const [chemin, contenu] of fichiers) { courant = chemin; const ancien = await lire(dossier, chemin); if (!egal(ancien, contenu)) travail.push({ chemin, contenu, ancien }); }
    } catch (e) { refuser('ecriture', expliquer(e, courant) + " Rien n'a été modifié."); }
    dernier(travail);
    const anciens = travail.map((t) => ({ chemin: t.chemin, contenu: t.ancien }));
    await journal.ecrire({ de, vers, anciens });
    try {
      for (const t of travail) {
        courant = t.chemin;
        t.w = await (await ouvrir(dossier, t.chemin, true)).f.createWritable();
        await t.w.write(t.contenu);
      }
      for (const t of travail) { courant = t.chemin; await t.w.close(); t.w = null; }
      for (const t of travail) { courant = t.chemin; if (!egal(await lire(dossier, t.chemin), t.contenu)) throw new Error('le fichier relu est différent'); }
    } catch (e) {
      await Promise.all(travail.filter((t) => t.w).map((t) => t.w.abort().catch(() => {})));
      const rates = await restaurer(dossier, anciens);
      if (rates.length) refuser('restauration', `${expliquer(e, courant)} L'ancienne version n'a pas pu être entièrement remise (${rates.join(', ')}). Ne rechargez pas l'extension : utilisez le bouton « Remettre l'ancienne version ».`);
      await journal.effacer();
      refuser('ecriture', expliquer(e, courant) + " L'ancienne version a été remise : l'outil continue de fonctionner.");
    }
    return travail.length;
  }

  g.DHA_MAJ = { Refus, plusRecent, sha256, controlerAnnonce, lireAnnonce, telecharger, lireZip, controlerContenu, reconnaitre, installer, restaurer, TEMOIN };
})(typeof window === 'undefined' ? globalThis : window);
