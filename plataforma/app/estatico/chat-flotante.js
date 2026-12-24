// Burbuja de chat de Biaani.
// En la misma dirección que la plataforma:
//   <link rel="stylesheet" href="/plataforma/estatico/chat-flotante.css">
//   <script src="/plataforma/estatico/chat-flotante.js" defer></script>
// En otra dirección (la página en :3000 o en otro dominio) se carga con la dirección completa de la
// plataforma (sitio/js/sitio.js lo hace) y esa dirección debe estar en SITIO_ORIGENES del .env.
// Todo el texto se pone con textContent (nunca innerHTML): un mensaje no puede inyectar código.
(function () {
  // La API vive junto a este archivo: …/plataforma/estatico/chat-flotante.js → …/plataforma/chat-web
  const yo = document.currentScript && document.currentScript.src;
  const BASE = yo ? new URL("../chat-web", yo).href : "/plataforma/chat-web";
  const EXTERNO = new URL(BASE, location.href).origin !== location.origin;
  // En otra dirección no hay cookie de la plataforma: el identificador se guarda aquí y va en un encabezado.
  const LLAVE = "biaani_visitante";
  const guardado = () => { try { return localStorage.getItem(LLAVE) || ""; } catch (e) { return ""; } };
  const guardar = (v) => { try { localStorage.setItem(LLAVE, v); } catch (e) {} };
  const opciones = (extra) => {
    const h = Object.assign({}, extra || {});
    if (EXTERNO && guardado()) h["X-Biaani-Visitante"] = guardado();
    return { credentials: EXTERNO ? "omit" : "same-origin", headers: h };
  };
  // Para el asistente flotante (asistente.js): avisa en qué va el chat. Ver docs/asistente.md
  const anunciar = (estado) => document.dispatchEvent(new CustomEvent("biaani:chat", { detail: { estado } }));
  let abierto = false, enviando = false, cargado = false;

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  const raiz = el("div", "bchat");
  const boton = el("button", "bchat__boton");
  boton.type = "button";
  boton.setAttribute("aria-label", "Abrir chat con Biaani");
  boton.setAttribute("aria-expanded", "false");
  boton.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 6.5a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01zm5 0a1.5 1.5 0 1 0 0 .01z"/></svg>';

  const panel = el("section", "bchat__panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Chat con Biaani");
  panel.hidden = true;
  const cab = el("header", "bchat__cab");
  const titulo = el("div", "bchat__titulo");
  titulo.append(el("strong", null, "Biaani"), el("span", null, "Asistente · responde al momento"));
  const cerrar = el("button", "bchat__cerrar", "×");
  cerrar.type = "button";
  cerrar.setAttribute("aria-label", "Cerrar chat");
  cab.append(titulo, cerrar);
  const lista = el("div", "bchat__mensajes");
  lista.setAttribute("aria-live", "polite");
  const form = el("form", "bchat__form");
  const entrada = el("textarea", "bchat__entrada");
  entrada.rows = 1; entrada.maxLength = 1000; entrada.placeholder = "Escribe un mensaje";
  entrada.setAttribute("aria-label", "Mensaje");
  const enviar = el("button", "bchat__enviar", "➤");
  enviar.type = "submit"; enviar.setAttribute("aria-label", "Enviar");
  form.append(entrada, enviar);
  const aviso = el("p", "bchat__aviso", "Guardamos esta conversación para atenderte mejor. No compartas datos sensibles.");
  panel.append(cab, lista, aviso, form);
  raiz.append(panel, boton);

  function burbuja(rol, texto) {
    const b = el("div", "bchat__burbuja bchat__burbuja--" + (rol === "user" ? "yo" : rol === "assistant" ? "bot" : "sistema"), texto);
    lista.append(b);
    lista.scrollTop = lista.scrollHeight;
    return b;
  }

  // Pedidos: el bot no los toma aquí; manda botones a WhatsApp/Telegram con una referencia
  // (WEB-XXXXXX) para que el equipo vea esta conversación. Solo enlaces a wa.me y t.me.
  const DESTINOS = { whatsapp: ["https://wa.me/", "WhatsApp"], telegram: ["https://t.me/", "Telegram"] };
  function botones(c) {
    if (!c) return;
    const fila = el("div", "bchat__continuar");
    Object.keys(DESTINOS).forEach((canal) => {
      const url = c[canal], d = DESTINOS[canal];
      if (typeof url !== "string" || url.indexOf(d[0]) !== 0) return;
      const a = el("a", "bchat__ir bchat__ir--" + canal, "Seguir por " + d[1]);
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
      fila.append(a);
    });
    if (!fila.childElementCount) return;
    lista.append(fila);
    lista.scrollTop = lista.scrollHeight;
  }

  function alternar(abrir) {
    abierto = abrir;
    panel.hidden = !abrir;
    boton.setAttribute("aria-expanded", String(abrir));
    raiz.classList.toggle("bchat--abierto", abrir);
    anunciar(abrir ? "abierto" : "cerrado");
    if (abrir) {
      if (!lista.childElementCount) burbuja("assistant", "¡Hola! Soy el asistente de Biaani. ¿En qué te ayudo? 💡");
      entrada.focus();
    }
  }

  // Mientras el bot piensa: etapas que avanzan solas, con textos cálidos que se editan en el panel
  // (Asistente → Mientras espera). Al azar, sin repetir el último de cada etapa ni al recargar.
  let etapas = [{ seg: 0, textos: ["Escribiendo…"] }];
  const ULTIMOS = "biaani_espera";
  function elegir(i, textos) {
    let vistos = {};
    try { vistos = JSON.parse(localStorage.getItem(ULTIMOS)) || {}; } catch (e) {}
    const otros = textos.filter((t) => t !== vistos[i]);
    const t = otros.length ? otros[Math.floor(Math.random() * otros.length)] : textos[0];
    vistos[i] = t;
    try { localStorage.setItem(ULTIMOS, JSON.stringify(vistos)); } catch (e) {}
    return t;
  }
  function esperar() {
    const b = burbuja("sistema", "");
    const suave = b.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const relojes = etapas.map((et, i) => setTimeout(() => {
      b.textContent = elegir(i, et.textos);
      if (suave) b.animate([{ opacity: 0 }, { opacity: 1 }], 250);
      lista.scrollTop = lista.scrollHeight;
    }, et.seg * 1000));
    return () => { relojes.forEach(clearTimeout); b.remove(); };
  }

  async function mandar(texto) {
    enviando = true; enviar.disabled = true;
    anunciar("enviando");
    let bien = false;
    burbuja("user", texto);
    const terminar = esperar();
    try {
      const r = await fetch(BASE + "/enviar", Object.assign(
        opciones({ "Content-Type": "application/json", "X-Biaani-Chat": "1" }),
        { method: "POST", body: JSON.stringify({ texto }) }));
      const d = await r.json().catch(() => ({}));
      terminar();
      bien = r.ok;
      if (r.status === 429) burbuja("sistema", "Vas muy rápido 🙂 espera un momento y vuelve a intentar.");
      else if (d.respuesta) { burbuja("assistant", d.respuesta); botones(d.continuar); }
      else if (d.error) burbuja("sistema", d.error);
      else if (r.ok) burbuja("sistema", "Recibimos tu mensaje. Una persona del equipo te contestará aquí pronto.");
      else burbuja("sistema", "No se pudo enviar. Inténtalo de nuevo.");
    } catch (e) {
      terminar();
      burbuja("sistema", "Sin conexión. Inténtalo de nuevo.");
    }
    enviando = false; enviar.disabled = false; entrada.focus();
    anunciar(bien ? "respuesta" : "error");
  }

  boton.addEventListener("click", () => alternar(!abierto));
  cerrar.addEventListener("click", () => { alternar(false); boton.focus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && abierto) { alternar(false); boton.focus(); } });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const t = entrada.value.trim();
    if (!t || enviando) return;
    entrada.value = "";
    mandar(t);
  });
  entrada.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  // Si no aparece, la consola del navegador (F12) dice por qué. Revisión completa: plataforma/revisar-burbuja.sh
  const avisar = (motivo) => console.warn("[Biaani] La burbuja de chat no aparece: " + motivo);

  // Solo se muestra si el chat está activo en el servidor; trae la conversación anterior.
  fetch(BASE + "/estado", opciones({ "X-Biaani-Chat": "1" }))
    .then((r) => r.ok ? r.json() : { activo: false, motivo: "la plataforma respondió " + r.status })
    .then((d) => {
      if (!d.activo) { avisar(d.motivo || "el chat está apagado en la plataforma"); return; }
      if (EXTERNO && d.visitante) guardar(d.visitante);
      if (Array.isArray(d.espera) && d.espera.length) etapas = d.espera;
      (d.historial || []).forEach((m) => { burbuja(m.rol, m.texto); botones(m.continuar); });
      document.body.append(raiz);
      window.BiaaniChat = {
        abrir: () => alternar(true),
        cerrar: () => alternar(false),
        preguntar: (texto) => { alternar(true); if (texto && !enviando) mandar(String(texto).slice(0, 1000)); },
      };
      anunciar("listo");
    })
    .catch(() => avisar(EXTERNO
      ? "no hubo respuesta de " + BASE + ", o falta " + location.origin + " en SITIO_ORIGENES (plataforma/.env)"
      : "no hubo respuesta de " + BASE));
})();
