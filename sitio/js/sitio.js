// Lo único dinámico de la página: a dónde apuntan la plataforma y la agenda, y la burbuja de chat.
// La dirección sale de sitio/config.js (no está en el repo). Sin él: la misma dirección que la página.
(function () {
  const cfg = window.BIAANI_CONFIG || {};
  const plataforma = String(cfg.plataforma || "/plataforma").replace(/\/+$/, "");

  // Enlaces «Ingresar / Registrarse»: <a data-plataforma="/entrar">
  document.querySelectorAll("a[data-plataforma]").forEach((a) => {
    a.href = plataforma + (a.dataset.plataforma || "");
  });

  // «Agenda tu clase muestra»: <a data-agenda>. Con agenda configurada abre Easy!Appointments
  // (fechas y horas libres, se llenan solas). Sin ella se queda el enlace de WhatsApp del HTML.
  const agenda = String(cfg.agenda || "").replace(/\/+$/, "");
  if (agenda) {
    document.querySelectorAll("a[data-agenda]").forEach((a) => { a.href = agenda + "/"; });
  }

  // Burbuja de chat: se carga desde la plataforma; solo aparece si el chat está activo allá.
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = plataforma + "/estatico/chat-flotante.css";
  document.head.append(css);
  const js = document.createElement("script");
  js.src = plataforma + "/estatico/chat-flotante.js";
  js.defer = true;
  js.onerror = () => console.warn("[Biaani] La burbuja de chat no aparece: no se pudo descargar " + js.src +
    ". Revisa sitio/config.js (./sitio/configurar.sh) y que la plataforma esté corriendo.");
  document.body.append(js);

  // El hero anuncia su primera diapositiva antes de que el asistente termine de bajar: aquí queda anotada.
  document.addEventListener("biaani:seccion", (e) => { document.documentElement.dataset.seccion = e.detail.seccion; });

  // Asistente flotante: solo aparece si está encendido en el panel; entonces ocupa el lugar de la burbuja.
  const asistente = document.createElement("script");
  asistente.src = plataforma + "/estatico/asistente/asistente.js";
  asistente.defer = true;
  document.body.append(asistente);
})();
