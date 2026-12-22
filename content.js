/*
 * Extension « Audit des métadonnées DHIS2 » : injection dans les pages de DHIS2.
 * Bouton discret en bas à droite ou icône de la barre d'outils ouvrent le panneau.
 * L'outil lit DHIS2 avec la session de la personne connectée (même origine), en GET seulement.
 */
(function () {
  'use strict';
  if (window.top !== window) return; // pas dans les cadres internes
  if (document.getElementById('dha-host')) return;

  // Chemin de contexte de DHIS2, par exemple « /dhis »
  const base = location.pathname.split('/dhis-web-')[0].replace(/\/$/, '');
  const apiBase = location.origin + base;

  // délai maximal de 3 minutes : une réponse bloquée ne doit pas figer l'outil
  const api = (p) =>
    fetch(apiBase + '/api/' + p, { method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(180000) }).then(async (r) => {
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

  function open() {
    if (!mounted) {
      mounted = true;
      const inner = document.createElement('div');
      inner.style.cssText = 'height:100%';
      pan.appendChild(inner);
      const checkUpdate = () => new Promise((res) => {
        try { chrome.runtime.sendMessage({ dha: 'checkUpdate' }, (r) => res(r && r.ok ? r.info : null)); } catch (e) { res(null); }
      });
      window.DHA.mountUI(inner, { mode: 'dhis', api, baseUrl: apiBase, onClose: close, checkUpdate });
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
    chrome.runtime.onMessage.addListener((m) => { if (m && m.dha === 'toggle') (pan.classList.contains('on') ? close : open)(); });
  } catch (e) { /* hors extension */ }
  // éviter que les raccourcis clavier de DHIS2 réagissent quand on tape dans le panneau
  ['keydown', 'keyup', 'keypress'].forEach((ev) => pan.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') close(); }));
  document.documentElement.appendChild(host);
})();
