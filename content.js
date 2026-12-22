/*
 * Extension « Audit des métadonnées DHIS2 » : panneau dans la page de DHIS2.
 * Chargé au clic sur l'icône de la barre d'outils, sur tout DHIS2 quelle que soit son adresse.
 * Sur les adresses habituelles de DHIS2, un bouton discret est aussi proposé en bas à droite.
 * L'outil lit DHIS2 avec la session de la personne connectée (même origine), en GET seulement.
 */
(function () {
  'use strict';
  if (window.top !== window) return; // pas dans les cadres internes
  if (document.getElementById('dha-host')) return;

  // Adresse de DHIS2, par exemple « https://exemple.org/dhis » : confirmée par DHIS2 avant l'ouverture du panneau
  let apiBase = '';
  const EXPIREE = 'HTTP 401 : session DHIS2 expirée. Reconnectez-vous à DHIS2 dans un autre onglet, puis relancez la lecture.';

  // délai maximal de 3 minutes : une réponse bloquée ne doit pas figer l'outil
  const api = (p) =>
    fetch(apiBase + '/api/' + p, { method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(180000) }).then(async (r) => {
      if (r.status === 401 || window.DHA_PAGE.versConnexion(r)) throw new Error(EXPIREE);
      if (!r.ok) {
        let m = '';
        try { const j = await r.json(); m = j.message || j.httpStatus || ''; } catch (e) { /* corps illisible */ }
        throw new Error('HTTP ' + r.status + (m ? ' : ' + String(m).slice(0, 220) : ''));
      }
      return r.json();
    });

  // Lecture en texte (CSV), avec délai maximal : certaines réponses de DHIS2 restent bloquées en cours de transfert.
  api.texte = async (p, delai) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), delai || 30000);
    try {
      const r = await fetch(apiBase + '/api/' + p, { method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/csv' }, signal: c.signal });
      if (r.status === 401 || window.DHA_PAGE.versConnexion(r)) throw new Error(EXPIREE);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) { throw c.signal.aborted ? new Error('réponse trop lente') : e; } finally { clearTimeout(t); }
  };

  const host = document.createElement('div');
  host.id = 'dha-host';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;top:0;left:0;width:0;height:0;';
  const sr = host.attachShadow({ mode: 'open' });
  sr.innerHTML = `
    <style>
      .btn{display:flex;align-items:center;gap:8px;position:fixed;right:14px;bottom:14px;font:12px system-ui,Arial,sans-serif;background:#1d4f91;color:#fff;border:0;border-radius:6px;padding:8px 12px;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.3)}
      .btn:hover{background:#173f74}
      .pan{position:fixed;top:0;right:0;width:min(1120px,97vw);height:100vh;background:#fff;border-left:1px solid #b8c1cc;box-shadow:-4px 0 18px rgba(0,0,0,.18);display:none}
      .pan.on{display:block}
    </style>
    <button class="btn" title="Audit des métadonnées (lecture seule)"><span class="lg"></span>Audit métadonnées</button>
    <div class="pan"></div>`;
  sr.querySelector('.lg').innerHTML = window.DHA.logo(18);
  const btn = sr.querySelector('.btn');
  const pan = sr.querySelector('.pan');
  let mounted = false;

  async function open() {
    if (mounted) window.DHA_PAGE.verifierSession().catch(() => {});
    else {
      if (btn.disabled) return;
      btn.disabled = true;
      let r;
      try { r = await window.DHA_PAGE.verifier(); } finally { btn.disabled = false; }
      if (r.etat !== 'ok') return; // le message est affiché dans la page
      apiBase = r.base;
      mounted = true;
      const inner = document.createElement('div');
      inner.style.cssText = 'height:100%';
      pan.appendChild(inner);
      const checkUpdate = () => new Promise((res) => {
        try { chrome.runtime.sendMessage({ dha: 'checkUpdate' }, (r) => res(r && r.ok ? r.info : null)); } catch (e) { res(null); }
      });
      const ouvrirMaj = () => { try { chrome.runtime.sendMessage({ dha: 'ouvrirMaj' }); } catch (e) { window.DHA_PAGE.pagePerimee(); } };
      window.DHA.mountUI(inner, { mode: 'dhis', api, baseUrl: apiBase, onClose: close, checkUpdate, ouvrirMaj });
    }
    pan.classList.add('on');
    btn.style.display = 'none';
  }
  function close() {
    pan.classList.remove('on');
    btn.style.display = 'flex';
  }
  btn.addEventListener('click', open);
  try {
    chrome.runtime.onMessage.addListener((m, _, reply) => {
      if (!m || (m.dha !== 'toggle' && m.dha !== 'ouvrir')) return;
      if (m.dha === 'toggle' && pan.classList.contains('on')) close(); else open();
      reply({ ok: true });
    });
  } catch (e) { /* hors extension */ }
  // éviter que les raccourcis clavier de DHIS2 réagissent quand on tape dans le panneau
  ['keydown', 'keyup', 'keypress'].forEach((ev) => pan.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') close(); }));
  document.documentElement.appendChild(host);
  window.DHA_PANNEAU = true;
})();
