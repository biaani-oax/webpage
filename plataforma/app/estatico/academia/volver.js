/* «Volver a la página»: regresa a la página de donde llegaste (la de inicio). */
(function () {
  const a = document.querySelector('[data-volver]');
  try {
    const ref = document.referrer && new URL(document.referrer);
    if (a && ref && /^https?:$/.test(ref.protocol) && !/\/(academia|tour)\b/.test(ref.pathname)) a.href = ref.href;
  } catch (err) { /* sin página anterior */ }
})();
