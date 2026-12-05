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
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
