// Lo único dinámico de la página: a dónde apunta la plataforma y la burbuja de chat.
// La dirección sale de sitio/config.js (no está en el repo). Sin él: la misma dirección que la página.
(function () {
  const cfg = window.BIAANI_CONFIG || {};
  const plataforma = String(cfg.plataforma || "/plataforma").replace(/\/+$/, "");

  // Enlaces «Ingresar / Registrarse»: <a data-plataforma="/entrar">
  document.querySelectorAll("a[data-plataforma]").forEach((a) => {
    a.href = plataforma + (a.dataset.plataforma || "");
  });

  // Burbuja de chat: se carga desde la plataforma; solo aparece si el chat está activo allá.
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = plataforma + "/estatico/chat-flotante.css";
  document.head.append(css);
  const js = document.createElement("script");
  js.src = plataforma + "/estatico/chat-flotante.js";
  js.defer = true;
  document.body.append(js);
})();
