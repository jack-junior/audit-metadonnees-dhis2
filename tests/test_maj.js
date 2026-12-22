/* Mise à jour dans le dossier de l'extension (disque et réseau simulés). Exécuter : node tests/test_maj.js */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert');
require('../src/maj.js');
const M = globalThis.DHA_MAJ, oct = (s) => new Uint8Array(Buffer.from(s)), txt = (o) => Buffer.from(o).toString();
const err = (name) => Object.assign(new Error(name), { name });
const refus = (code, motif) => (e) => { assert.strictEqual(e.name, 'Refus', e.stack); assert.strictEqual(e.code, code, e.message); if (motif) assert.ok(motif.test(e.message), e.message); return true; };

/* Disque simulé : contenu = { chemin: octets } ; panne(etape, chemin) peut lever une erreur. */
function disque(contenu, panne = () => {}) {
  const f = new Map(Object.entries(contenu).map(([k, v]) => [k, oct(v)])), ordre = [];
  const dir = (pre) => ({
    async getDirectoryHandle(n, o) { if (!o.create && ![...f.keys()].some((k) => k.startsWith(pre + n + '/'))) throw err('NotFoundError'); return dir(pre + n + '/'); },
    async getFileHandle(n, o) {
      const c = pre + n;
      if (!f.has(c)) { if (!o.create) throw err('NotFoundError'); f.set(c, new Uint8Array()); }
      return {
        async getFile() { panne('lire', c); return { arrayBuffer: async () => f.get(c).slice().buffer }; },
        async createWritable() { panne('ouvrir', c); let t; return { async write(x) { panne('ecrire', c); t = x; }, async close() { panne('fermer', c); f.set(c, t.slice()); ordre.push(c); }, async abort() {} }; },
      };
    },
    async removeEntry(n) { if (!f.delete(pre + n)) throw err('NotFoundError'); },
  });
  return { d: dir(''), f, ordre, etat: () => Object.fromEntries([...f].map(([k, v]) => [k, txt(v)]).sort()) };
}
/* Zip minimal ; modif permet d'abîmer une entrée. */
function zip(fichiers, modif = {}) {
  const loc = [], cen = []; let pos = 0;
  for (const [nom, c] of fichiers) {
    const o = Buffer.from(c), z = modif.stocke ? o : zlib.deflateRawSync(o), n = Buffer.from(nom), crc = modif.crc ? 1 : zlib.crc32(o), t = modif.taille || o.length;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(n.length, 26);
    const k = Buffer.alloc(46); k.writeUInt32LE(0x02014b50); k.writeUInt16LE(modif.stocke ? 0 : 8, 10); k.writeUInt32LE(crc, 16); k.writeUInt32LE(z.length, 20); k.writeUInt32LE(t, 24); k.writeUInt16LE(n.length, 28); k.writeUInt32LE(pos, 42);
    loc.push(h, n, z); cen.push(k, n); pos += 30 + n.length + z.length;
  }
  const c = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(fichiers.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(pos, 16);
  return new Uint8Array(Buffer.concat([...loc, c, e]));
}
const journal = () => { const j = { v: null, vu: null, ecrire: async (v) => { j.v = j.vu = v; }, effacer: async () => { j.v = null; } }; return j; };

(async () => {
  // annonce
  const h = 'a'.repeat(64), an = (o) => Object.assign({ version: '0.9.0', paquet: { sha256: h, taille: 10 } }, o);
  assert.strictEqual(M.controlerAnnonce(an(), '0.9.0'), null);
  assert.strictEqual(M.controlerAnnonce(an(), '0.10.0'), null, 'jamais de retour à une version plus ancienne');
  assert.deepStrictEqual([M.controlerAnnonce(an(), '0.8.0')].map((a) => [a.auto, a.fichier])[0], [true, 'paquets/audit-metadonnees-dhis2-v0.9.0.zip']);
  for (const o of [{ paquet: undefined }, { paquet: { sha256: 'x', taille: 10 } }, { paquet: { sha256: h, taille: 1e9 } }, { depuis: '0.8.5' }]) { const a = M.controlerAnnonce(an(o), '0.8.0'); assert.ok(!a.auto && /main/.test(a.motif)); }
  for (const v of ['../x', '1.0', undefined, '1.0.0/../..']) assert.throws(() => M.controlerAnnonce(an({ version: v }), '0.8.0'), refus('annonce'));

  // téléchargement et empreinte
  const corps = oct('contenu'), a = { fichier: 'p.zip', taille: corps.length, sha256: await M.sha256(corps) };
  let rep = async (u, o) => { assert.strictEqual(u, 'https://s/p.zip'); assert.strictEqual(o.redirect, 'error'); return { ok: true, arrayBuffer: async () => corps.slice().buffer }; };
  globalThis.fetch = (...x) => rep(...x);
  assert.strictEqual(txt(await M.telecharger('https://s/', a)), 'contenu');
  await assert.rejects(M.telecharger('https://s/', { ...a, sha256: h }), refus('empreinte'));
  await assert.rejects(M.telecharger('https://s/', { ...a, taille: 3 }), refus('empreinte'));
  rep = async () => ({ ok: false, status: 404 }); await assert.rejects(M.telecharger('https://s/', a), refus('reseau', /404/));
  rep = async () => { throw new TypeError(); }; await assert.rejects(M.telecharger('https://s/', a), refus('reseau', /connexion/));

  // zip
  const z = await M.lireZip(zip([['manifest.json', '{}'], ['src/', ''], ['src/a.js', 'é'.repeat(9000)]]));
  assert.deepStrictEqual([...z.keys()], ['manifest.json', 'src/a.js']); assert.strictEqual(txt(z.get('src/a.js')), 'é'.repeat(9000));
  assert.strictEqual((await M.lireZip(zip([['a.js', 'x']], { stocke: true }))).size, 1);
  for (const n of ['../a.js', '/a.js', 'C:/a.js', 'src\\a.js', 'src/../../a.js', '.cache/a.js', 'a.exe', 'a.js.bat', 'temoin-maj.txt', 'a/./b.js']) await assert.rejects(M.lireZip(zip([[n, 'x']])), refus('contenu'), n);
  await assert.rejects(M.lireZip(zip([['a.js', 'x'], ['A.js', 'y']])), refus('contenu', /double/));
  await assert.rejects(M.lireZip(zip([['a.js', 'xx']], { crc: 1 })), refus('contenu', /abîmé/));
  await assert.rejects(M.lireZip(zip([['a.js', 'x'.repeat(5000)]], { taille: 10 })), refus('contenu'), 'taille mensongère');
  await assert.rejects(M.lireZip(zip([['a.js', 'x']], { taille: 5e7 })), refus('contenu', /volumineux/));
  await assert.rejects(M.lireZip(oct('pas un zip, mais assez long pour essayer')), refus('contenu'));
  await assert.rejects(M.lireZip(zip([['a.js', 'x'.repeat(500)]]).subarray(20)), refus('contenu'));

  // contenu
  const racine = path.join(__dirname, '..'), actuel = JSON.parse(fs.readFileSync(path.join(racine, 'manifest.json'), 'utf8'));
  const paquet = (o, retirer) => { const m = { ...actuel, version: '0.9.0', ...o }, l = new Map([['manifest.json', oct(JSON.stringify(m))]]); [...actuel.content_scripts[0].js, 'background.js', 'maj.html', ...Object.values(actuel.icons)].forEach((f) => l.set(f, oct('x'))); l.delete(retirer); return l; };
  const ctl = (l, c = '150.0.1') => M.controlerContenu(l, '0.9.0', actuel, c);
  ctl(paquet());
  ctl(paquet({ permissions: ['storage'] }));
  assert.throws(() => ctl(paquet({ name: 'Autre' })), refus('contenu'));
  assert.throws(() => ctl(paquet({ version: '0.9.1' })), refus('contenu'));
  assert.throws(() => ctl(paquet({}, 'src/ui.js')), refus('contenu', /src\/ui\.js/));
  assert.throws(() => ctl(paquet({}, 'manifest.json')), refus('contenu'));
  assert.throws(() => ctl(paquet({ minimum_chrome_version: '160' })), refus('chrome', /160/));
  for (const o of [{ permissions: [...actuel.permissions, 'cookies'] }, { host_permissions: ['<all_urls>'] }, { optional_host_permissions: ['https://*/*'] }, { key: 'x' }, { externally_connectable: {} }, { content_scripts: [{ matches: ['https://*/*'], js: ['src/ui.js'] }] }]) assert.throws(() => ctl(paquet(o)), refus('autorisations'));

  // reconnaissance du dossier
  const man = JSON.stringify({ name: 'X', version: '0.8.0' });
  { const k = disque({ 'manifest.json': man }), interne = async (f) => txt(k.f.get(f));
    assert.strictEqual(await M.reconnaitre(k.d, 'X', interne), '0.8.0');
    assert.deepStrictEqual([...k.f.keys()], ['manifest.json'], 'fichier témoin retiré');
    await assert.rejects(M.reconnaitre(k.d, 'X', async () => { throw new Error('absent'); }), refus('dossier', /copie/));
    assert.deepStrictEqual([...k.f.keys()], ['manifest.json']);
    await assert.rejects(M.reconnaitre(k.d, 'Autre', interne), refus('dossier', /manifest\.json/));
    await assert.rejects(M.reconnaitre(disque({}).d, 'X', interne), refus('dossier'));
    await assert.rejects(M.reconnaitre(disque({ 'manifest.json': man }, (e) => { if (e === 'ouvrir') throw err('NotAllowedError'); }).d, 'X', interne), refus('ecriture', /autorisation/)); }

  // installation
  const avant = { 'manifest.json': 'm1', 'src/a.js': 'a1', 'src/b.js': 'b', 'notes.txt': 'à moi' };
  const neuf = new Map([['manifest.json', oct('m2')], ['src/a.js', oct('a2')], ['src/b.js', oct('b')], ['aide/n.js', oct('n')]]);
  { const k = disque(avant), j = journal();
    assert.strictEqual(await M.installer(k.d, neuf, { de: '1', vers: '2', journal: j }), 3);
    assert.deepStrictEqual(k.etat(), { 'aide/n.js': 'n', 'manifest.json': 'm2', 'notes.txt': 'à moi', 'src/a.js': 'a2', 'src/b.js': 'b' });
    assert.deepStrictEqual(k.ordre, ['src/a.js', 'aide/n.js', 'manifest.json'], 'manifeste en dernier, fichier identique non réécrit');
    assert.strictEqual(j.v.vers, '2', 'sauvegarde gardée jusqu’au rechargement');
    // interruption après écriture : la sauvegarde permet de revenir en arrière
    assert.deepStrictEqual(await M.restaurer(k.d, j.v.anciens), []); assert.deepStrictEqual(k.etat(), Object.fromEntries(Object.entries(avant).sort())); }
  // panne à chaque étape et pour chaque fichier : l'ancienne version est toujours remise
  for (const etape of ['ouvrir', 'ecrire', 'fermer']) for (const c of ['src/a.js', 'aide/n.js', 'manifest.json']) for (const [nom, motif] of [['AbortError', /bloqué/], ['QuotaExceededError', /place/], ['NoModificationAllowedError', /protégé/], ['NotAllowedError', /autorisation/]]) {
    let fois = 0;
    const k = disque(avant, (e, x) => { if (e === etape && x === c && !fois++) throw err(nom); }), j = journal();
    await assert.rejects(M.installer(k.d, neuf, { de: '1', vers: '2', journal: j }), refus('ecriture', motif));
    assert.deepStrictEqual(k.etat(), Object.fromEntries(Object.entries(avant).sort()), etape + ' ' + c); assert.ok(j.vu && !j.v);
  }
  { // relecture différente de ce qui a été écrit
    const k = disque(avant), j = journal(), get = k.f.set.bind(k.f); let une = true;
    k.f.set = (c, v) => get(c, c === 'src/a.js' && une && v.length ? (une = false, oct('abîmé')) : v);
    await assert.rejects(M.installer(k.d, neuf, { de: '1', vers: '2', journal: j }), refus('ecriture', /différent/));
    assert.strictEqual(k.etat()['src/a.js'], 'a1'); }
  { // dossier devenu inaccessible en cours de route : la sauvegarde est gardée, et une reprise ultérieure réussit
    let coupe = false;
    const k = disque(avant, (e, c) => { if (e === 'fermer' && c === 'manifest.json') coupe = true; if (coupe) throw err('NotAllowedError'); }), j = journal();
    await assert.rejects(M.installer(k.d, neuf, { de: '1', vers: '2', journal: j }), refus('restauration', /Ne rechargez pas/));
    assert.ok(j.v); coupe = false;
    const k2 = disque(k.etat()); assert.deepStrictEqual(await M.restaurer(k2.d, j.v.anciens), []); assert.deepStrictEqual(k2.etat(), Object.fromEntries(Object.entries(avant).sort())); }
  { // lecture impossible au départ : rien n'est touché
    const k = disque(avant, (e, c) => { if (e === 'lire' && c === 'src/b.js') throw err('NotAllowedError'); }), j = journal();
    await assert.rejects(M.installer(k.d, neuf, { de: '1', vers: '2', journal: j }), refus('ecriture', /Rien n'a été modifié/)); assert.ok(!j.vu && !k.ordre.length); }

  // une seule adresse, partagée par la bannière et la page
  const lireF = (f) => fs.readFileSync(path.join(racine, f), 'utf8');
  assert.ok(/^https:\/\/raw\.githubusercontent\.com\/[^*]+\/main\/$/.test(/'(.*?)'/.exec(lireF('src/source.js').split('DHA_SOURCE')[1])[1]));
  assert.ok(!/https?:\/\//.test(lireF('src/maj.js') + lireF('src/maj_page.js') + lireF('background.js')));
  console.log('Mise à jour dans le dossier : ok');
})().catch((e) => { console.error('ÉCHEC', e); process.exit(1); });
