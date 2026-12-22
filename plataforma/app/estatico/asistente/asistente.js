// Motor del asistente flotante de Biaani. No dibuja al personaje: eso lo hace el "vestido"
// (vestidos/<nombre>/vestido.js + vestido.css). Contrato completo: docs/asistente.md
//
// La página le avisa en qué sección está:   document → "biaani:seccion" {seccion}
// Él le pide a la página que se mueva:      document → "biaani:ir" {seccion} (cancelable)
// Avisa cada cambio de estado:              document → "biaani:asistente" {estado}
//
// Todo el texto se pone con textContent (nunca innerHTML): el guion no puede inyectar código.
(function () {
  const yo = document.currentScript;
  if (!yo || !yo.src || window.BiaaniAsistente) return;
  const ESTATICO = new URL("../", yo.src).href;                 // …/plataforma/estatico/
  const PLATAFORMA = new URL("../", ESTATICO).href;             // …/plataforma/
  const API = PLATAFORMA + "asistente";
  const PRUEBA = yo.dataset.config ? JSON.parse(yo.dataset.config) : null;    // banco de pruebas del panel

  const ESTADOS = ["reposo", "saludo", "atento", "pensando", "hablando", "feliz", "dormido", "error"];
  const PASAJEROS = { saludo: 2600, hablando: 3500, feliz: 1800, error: 3000 };   // ms; luego vuelve solo
  const SIESTA = 60000;                                         // sin actividad → dormido
  const FRASE_VISIBLE = 7000;                                   // la frase que sale sola al cambiar de sección
  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const intentar = (f) => { try { return f(); } catch (e) { console.error("[asistente] error en el vestido:", e); } };

  let cfg = null, vestido = null, seccion = "general", estado = "", abierto = false;
  let chatAbierto = false, pensando = false, tEstado = 0, tSiesta = 0, tFrase = 0;

  // ---------- Piezas en pantalla ----------
  const raiz = el("div", "basist");
  const globo = el("div", "basist__globo");
  globo.id = "basist-globo";
  globo.hidden = true;
  const frase = el("p", "basist__frase");
  frase.setAttribute("aria-live", "polite");
  const acciones = el("div", "basist__acciones");
  const cerrar = el("button", "basist__cerrar", "×");
  cerrar.type = "button";
  cerrar.setAttribute("aria-label", "Cerrar mensaje del asistente");
  globo.append(cerrar, frase, acciones);
  const cuerpo = el("button", "basist__cuerpo");
  cuerpo.type = "button";
  cuerpo.setAttribute("aria-expanded", "false");
  cuerpo.setAttribute("aria-controls", globo.id);
  const caja = el("span", "basist__vestido");
  caja.setAttribute("aria-hidden", "true");
  cuerpo.append(caja);
  raiz.append(globo, cuerpo);

  // ---------- Estados ----------
  const base = () => pensando ? "pensando" : (abierto || chatAbierto) ? "atento" : "reposo";

  function ponerEstado(nuevo) {
    if (ESTADOS.indexOf(nuevo) < 0) return;
    clearTimeout(tEstado);
    if (PASAJEROS[nuevo]) tEstado = setTimeout(() => ponerEstado(base()), PASAJEROS[nuevo]);
    if (nuevo === estado) return;
    const anterior = estado;
    estado = nuevo;
    caja.dataset.estado = nuevo;
    if (vestido && vestido.estado) intentar(() => vestido.estado(nuevo, anterior));
    document.dispatchEvent(new CustomEvent("biaani:asistente", { detail: { estado: nuevo, anterior } }));
  }

  function despertar() {
    clearTimeout(tSiesta);
    if (estado === "dormido") ponerEstado(base());
    tSiesta = setTimeout(() => { if (estado === "reposo") ponerEstado("dormido"); }, SIESTA);
  }

  // ---------- Guion ----------
  function guionActual() {
    const s = cfg.secciones[seccion];
    return s && s.texto ? s : cfg.secciones.general;            // sección sin frase → la general
  }

  function contar(tipo, accion) {
    if (PRUEBA) return;
    fetch(API + "/evento", {
      method: "POST", keepalive: true, credentials: "omit",
      headers: { "Content-Type": "application/json", "X-Biaani-Chat": "1" },
      body: JSON.stringify({ tipo, seccion, accion: accion || "" }),
    }).catch(() => {});
  }

  function pintar(texto) {
    const g = guionActual();
    frase.textContent = texto || g.texto;
    acciones.textContent = "";
    g.acciones.forEach((a) => {
      if (a.tipo === "chat" && !window.BiaaniChat) return;      // chat apagado: ese botón no se ofrece
      const destino = enlaceDe(a);
      if ((a.tipo === "enlace" || a.tipo === "agenda" || a.tipo === "entrar") && !destino) return;
      const b = el(destino ? "a" : "button", "basist__accion", a.texto);
      if (destino) {
        b.href = destino;
        if (a.tipo !== "entrar") { b.target = "_blank"; b.rel = "noopener noreferrer"; }
      } else b.type = "button";
      b.addEventListener("click", () => ejecutar(a));
      acciones.append(b);
    });
  }

  function enlaceDe(a) {
    if (a.tipo === "entrar") return PLATAFORMA + "entrar";
    if (a.tipo === "enlace") return /^https?:\/\//.test(a.valor) ? a.valor : null;
    if (a.tipo === "agenda") {                                   // el mismo destino que el botón de la página
      const enlace = document.querySelector("a[data-agenda]");
      return enlace ? enlace.href : null;
    }
    return null;
  }

  function ejecutar(a) {
    contar("accion", a.texto);
    alternar(false);
    ponerEstado("feliz");
    if (a.tipo === "chat") a.valor ? window.BiaaniChat.preguntar(a.valor) : window.BiaaniChat.abrir();
    if (a.tipo === "ir") ir(a.valor);
  }

  function ir(destino) {
    const e = new CustomEvent("biaani:ir", { cancelable: true, detail: { seccion: destino } });
    if (!document.dispatchEvent(e)) return;                     // la página (el hero) ya se encargó
    const lugar = document.getElementById(destino);
    if (lugar) lugar.scrollIntoView({ behavior: sinMovimiento ? "auto" : "smooth" });
  }

  // ---------- Globo: abierto con un clic, o solo la frase cuando cambia la sección ----------
  function alternar(abrir) {
    clearTimeout(tFrase);
    abierto = abrir;
    globo.hidden = !abrir;
    acciones.hidden = false;
    cuerpo.setAttribute("aria-expanded", String(abrir));
    if (abrir) pintar();
    ponerEstado(base());
  }

  function decir(texto) {
    if (abierto) return pintar(texto);
    if (chatAbierto) return;
    pintar(texto);
    acciones.hidden = true;
    globo.hidden = false;
    clearTimeout(tFrase);
    tFrase = setTimeout(() => { if (!abierto) globo.hidden = true; }, FRASE_VISIBLE);
  }

  // Si la persona cerró un mensaje con la ×, deja de hablar solo (se recuerda en su navegador)
  // hasta que lo vuelva a tocar. En el banco de pruebas siempre habla.
  const CALLADO = "biaani_asistente_callado";
  const callado = () => { try { return !PRUEBA && localStorage.getItem(CALLADO) === "1"; } catch (e) { return false; } };
  const callar = (si) => { try { si ? localStorage.setItem(CALLADO, "1") : localStorage.removeItem(CALLADO); } catch (e) {} };

  // Cada frase sale sola una vez por visita; después, solo si lo tocan.
  function presentar(alLlegar) {
    if (callado()) return;
    const llave = "biaani_asistente_" + (cfg.secciones[seccion] && cfg.secciones[seccion].texto ? seccion : "general");
    try {
      if (!PRUEBA && sessionStorage.getItem(llave)) return;
      sessionStorage.setItem(llave, "1");
    } catch (e) {}
    if (!alLlegar) ponerEstado("hablando");                     // al llegar ya está saludando
    decir();
  }

  function cambiarSeccion(nueva) {
    if (typeof nueva !== "string" || !nueva || nueva === seccion) return;
    seccion = Object.prototype.hasOwnProperty.call(cfg.secciones, nueva) ? nueva : "general";
    raiz.dataset.seccion = seccion;                             // el vestido puede cambiar de color con esto
    despertar();
    if (abierto) pintar(); else { globo.hidden = true; presentar(); }
  }

  // ---------- Chat ----------
  function alCambiarChat(e) {
    const c = e.detail && e.detail.estado;
    if (c === "listo") { if (abierto) pintar(); return; }
    if (c === "abierto" || c === "cerrado") {
      chatAbierto = c === "abierto";
      raiz.classList.toggle("basist--con-chat", chatAbierto);
      if (chatAbierto && (abierto || !globo.hidden)) alternar(false);
      if (!PASAJEROS[estado]) ponerEstado(base());
      if (c === "cerrado") cuerpo.focus({ preventScroll: true });
    }
    if (c === "enviando") { pensando = true; ponerEstado("pensando"); }
    if (c === "respuesta" || c === "error") { pensando = false; ponerEstado(c === "error" ? "error" : "hablando"); }
    despertar();
  }

  // ---------- Arranque ----------
  function escuchar() {
    cuerpo.addEventListener("click", () => {
      despertar();
      if (chatAbierto && window.BiaaniChat) return window.BiaaniChat.cerrar();
      callar(false);
      if (!abierto) contar("clic");
      alternar(!abierto);
    });
    cuerpo.addEventListener("pointerenter", () => { despertar(); if (estado === "reposo") ponerEstado("atento"); });
    cuerpo.addEventListener("pointerleave", () => { if (estado === "atento") ponerEstado(base()); });
    cerrar.addEventListener("click", () => { callar(true); alternar(false); cuerpo.focus(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && abierto) { alternar(false); cuerpo.focus(); } });
    document.addEventListener("biaani:chat", alCambiarChat);

    // Seguir el puntero con la mirada: solo si el vestido lo usa, y como mucho una vez por cuadro.
    if (vestido.mirar && !sinMovimiento && matchMedia("(pointer: fine)").matches) {
      let pendiente = false, x = 0, y = 0;
      document.addEventListener("pointermove", (e) => {
        x = e.clientX; y = e.clientY;
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => {
          pendiente = false;
          const r = caja.getBoundingClientRect();
          const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
          const d = Math.hypot(dx, dy) || 1, fuerza = Math.min(1, d / 300);
          intentar(() => vestido.mirar(dx / d * fuerza, dy / d * fuerza));      // de -1 a 1 en cada eje
        });
      }, { passive: true });
    }
  }

  const cargar = (tag, attrs) => new Promise((si, no) => {
    const e = Object.assign(document.createElement(tag), attrs);
    e.onload = si; e.onerror = () => no(new Error("no se pudo cargar " + (attrs.src || attrs.href)));
    document.head.append(e);
  });

  window.BiaaniAsistente = {
    version: 1,
    vestir: (v) => { if (!vestido) vestido = v; },              // lo llama vestido.js
    estado: ponerEstado,
    decir: (texto) => { if (cfg) decir(String(texto)); },
    seccion: (s) => { if (cfg) cambiarSeccion(s); },
  };

  // La página puede anunciar su sección antes de que esto cargue: sitio.js la deja en <html data-seccion>.
  let primera = document.documentElement.dataset.seccion || null;
  document.addEventListener("biaani:seccion", (e) => {
    const s = e.detail && e.detail.seccion;
    if (raiz.isConnected) cambiarSeccion(s); else primera = s;
  });

  (async () => {
    const datos = PRUEBA || await fetch(API + "/config", { credentials: "omit" }).then((r) => r.json());
    if (!datos.activo) return;
    const ruta = ESTATICO + datos.vestido.ruta;
    await Promise.all([
      cargar("link", { rel: "stylesheet", href: ESTATICO + "asistente/asistente.css" }),
      cargar("link", { rel: "stylesheet", href: ruta + "vestido.css" }),
      cargar("script", { src: ruta + "vestido.js" }),
    ]);
    if (!vestido || !vestido.montar) throw new Error("vestido.js no llamó a BiaaniAsistente.vestir({ montar })");
    await vestido.montar(caja, { recurso: (archivo) => new URL(archivo, ruta).href, sinMovimiento });

    cfg = datos;
    cuerpo.setAttribute("aria-label", cfg.nombre);
    raiz.dataset.seccion = seccion;
    escuchar();
    document.body.append(raiz);
    document.documentElement.classList.add("con-asistente");    // ahora sí: oculta el botón de la burbuja
    contar("aparece");
    ponerEstado("saludo");
    despertar();
    if (typeof primera === "string" && Object.prototype.hasOwnProperty.call(cfg.secciones, primera)) {
      seccion = primera;
      raiz.dataset.seccion = seccion;
    }
    presentar(true);
  })().catch((e) => console.error("[asistente]", e.message));   // si algo falla queda la burbuja de siempre
})();
