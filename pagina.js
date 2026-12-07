// Completează datele din config.js în pagini.
//   <span data-cfg="idno"></span>         -> valoarea; dacă e goală: „de completat” (pe paginile legale)
//   <span data-cfg="idno" data-opt></span> -> dacă e goală, elementul dispare
//   <p data-if="email">…</p>               -> apare doar dacă valoarea există
(function () {
  const C = window.ARTNODE || {};
  const val = (k) => String(C[k] ?? '').trim();
  document.querySelectorAll('[data-cfg]').forEach((el) => {
    const v = val(el.dataset.cfg);
    if (v) { el.textContent = v; return; }
    if (el.hasAttribute('data-opt')) el.remove();
    else { el.textContent = 'de completat: ' + (el.dataset.label || el.dataset.cfg); el.className = 'todo'; }
  });
  document.querySelectorAll('[data-if]').forEach((el) => { if (!el.dataset.if.split(',').every((k) => val(k))) el.remove(); });
  document.querySelectorAll('[data-href-mail]').forEach((el) => { const v = val('email'); if (v) el.href = 'mailto:' + v; });
  document.querySelectorAll('[data-href-tel]').forEach((el) => { const v = val('telefon'); if (v) el.href = 'tel:' + v.replace(/\s/g, ''); });
  // rețele sociale (pagina Contact)
  const out = { target: '_blank', rel: 'noopener' };
  const soc = [['whatsapp', 'WhatsApp', (v) => 'https://wa.me/' + v.replace(/\D/g, '')], ['viber', 'Viber', (v) => 'viber://chat?number=%2B' + v.replace(/\D/g, '')],
    ['telegram', 'Telegram', (v) => 'https://t.me/' + v], ['instagram', 'Instagram', (v) => 'https://instagram.com/' + v],
    ['tiktok', 'TikTok', (v) => 'https://tiktok.com/@' + v], ['facebook', 'Facebook', (v) => 'https://facebook.com/' + v]];
  document.querySelectorAll('[data-social]').forEach((box) => soc.forEach(([k, name, url]) => {
    const v = val(k); if (!v) return; const a = document.createElement('a'); a.textContent = name; a.href = url(v); Object.assign(a, out); box.append(a);
  }));
  // numărul de portrete din coș (coșul e pe pagina principală)
  let n = 0; try { const c = JSON.parse(localStorage.getItem('artnode-cos')); if (Array.isArray(c)) n = c.reduce((s, i) => s + (+i?.qty || 1), 0); } catch (e) {}
  document.querySelectorAll('[data-cart]').forEach((el) => { el.textContent = n; });
  // modul așteptare (config.js: modAsteptare: "da"): fără coș, linkurile spre pagina principală duc la /asteptare
  if (val('modAsteptare') === 'da') {
    document.querySelectorAll('a.cart').forEach((a) => a.remove());
    document.querySelectorAll('a[href="/"], a[href^="/#"]').forEach((a) => { a.href = '/asteptare' + a.getAttribute('href').slice(1); });
  }
  // pagina curentă în meniu
  const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '');
  document.querySelectorAll('nav.site a').forEach((a) => { if (a.getAttribute('href').replace(/\.html$/, '') === here) a.setAttribute('aria-current', 'page'); });
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
