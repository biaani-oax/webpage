// Banco de pruebas (panel → Asistente): hace el papel de la página y muestra los eventos que pasan.
(function () {
  const lista = document.getElementById("eventos"), actual = document.getElementById("estado-actual");
  ["biaani:seccion", "biaani:ir", "biaani:chat", "biaani:asistente"].forEach((tipo) =>
    document.addEventListener(tipo, (e) => {
      if (tipo === "biaani:asistente") actual.textContent = e.detail.estado;
      if (tipo === "biaani:ir") { e.preventDefault(); anunciar(e.detail.seccion); }     // como lo haría el hero
      const li = document.createElement("li");
      li.textContent = tipo + " " + JSON.stringify(e.detail);
      lista.prepend(li);
      while (lista.childElementCount > 12) lista.lastChild.remove();
    }));
  const anunciar = (seccion) => document.dispatchEvent(new CustomEvent("biaani:seccion", { detail: { seccion } }));
  document.querySelectorAll("[data-prueba-seccion]").forEach((b) => b.addEventListener("click", () => anunciar(b.dataset.pruebaSeccion)));
  document.querySelectorAll("[data-prueba-estado]").forEach((b) => b.addEventListener("click", () => window.BiaaniAsistente.estado(b.dataset.pruebaEstado)));
  document.querySelectorAll("[data-prueba-enojo]").forEach((b) => b.addEventListener("click", () => window.BiaaniAsistente.enojar(Number(b.dataset.pruebaEnojo))));
})();
