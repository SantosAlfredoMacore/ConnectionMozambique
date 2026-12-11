/** Regista visitas na API/MySQL. Não guarda pedidos ou mensagens no navegador. */
(function () {
  'use strict';
  function apiBase() {
    return (window.CM_PUBLIC_API_URL || ((['localhost','127.0.0.1'].includes(location.hostname)) ? 'http://localhost:3001' : 'https://api.connectionmozambique.com')).replace(/\/+$/, '');
  }
  function getSessionId() {
    let id = sessionStorage.getItem('cm_visit_session');
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('s-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10));
      sessionStorage.setItem('cm_visit_session', id);
    }
    return id;
  }
  async function recordVisit() {
    try {
      const page = location.pathname.split('/').pop() || 'index.html';
      if (location.pathname.toLowerCase().includes('/admin/')) return;
      const marker = 'cm_last_visit_' + page;
      const now = Date.now();
      const last = Number(sessionStorage.getItem(marker) || 0);
      if (now - last < 3000) return;
      sessionStorage.setItem(marker, String(now));
      const response = await fetch(apiBase() + '/api/public/visitas', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ session_id: getSessionId(), pagina: location.pathname, referencia: document.referrer || '' })
      });
      if (!response.ok) console.warn('Não foi possível registar a visita no servidor.');
    } catch (error) { console.warn('Falha no registo de visita:', error.message); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', recordVisit);
  else recordVisit();
  window.cmTracker = { recordVisit };
})();
