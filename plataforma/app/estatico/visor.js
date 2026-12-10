// Visor de chats: pide novedades cada N segundos (N se cambia en Chatbot → Visor de chats).
// Si nadie escribió nada en toda la base, el servidor contesta 204 tras una sola lectura barata.
// Con la pestaña oculta no consulta nada. El HTML que llega ya viene escapado por el servidor.
(function () {
  const visor = document.getElementById("visor");
  if (!visor) return;
  const lista = document.getElementById("visor-lista");
  const mensajes = document.getElementById("visor-mensajes");
  const segundos = Math.max(3, parseInt(visor.dataset.intervalo, 10) || 5);
  let ocupado = false;

  async function actualizar() {
    if (ocupado || document.hidden) return;
    ocupado = true;
    const p = new URLSearchParams({ ultimo: visor.dataset.ultimo, desde: visor.dataset.desde || 0,
                                    q: visor.dataset.q || "", plat: visor.dataset.plat || "" });
    if (visor.dataset.conv) p.set("conv", visor.dataset.conv);
    try {
      const r = await fetch(visor.dataset.url + "?" + p, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (r.redirected || r.status === 401 || r.status === 403) {
        location.reload();                      // la sesión venció: que pida entrar de nuevo
      } else if (r.status === 200) {
        const d = await r.json();
        visor.dataset.ultimo = d.ultimo;
        visor.dataset.desde = d.desde;
        lista.innerHTML = d.lista;
        if (mensajes && d.mensajes) mensajes.insertAdjacentHTML("afterbegin", d.mensajes);
      }
    } catch (e) { /* sin red: se reintenta en el siguiente ciclo */ }
    ocupado = false;
  }

  setInterval(actualizar, segundos * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) actualizar(); });
})();
