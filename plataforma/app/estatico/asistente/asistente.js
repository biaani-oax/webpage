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

  const ESTADOS = ["reposo", "saludo", "atento", "pensando", "hablando", "feliz", "dormido", "error", "molesto", "furioso", "explotado", "apenado"];
  const PASAJEROS = { saludo: 2600, hablando: 3500, feliz: 1800, error: 3000, molesto: 2200, explotado: 1600, apenado: 3200 };   // ms; luego vuelve solo
  const SIESTA = 60000;                                         // sin actividad → dormido
  const FRASE_VISIBLE = 7000;                                   // la frase que sale sola al cambiar de sección
  // Carácter (se apaga en el panel): si le pican mucho avisa y luego se enoja. Cada enojo de la visita es
  // peor: 1 persigue el puntero, 2 borra la pantalla, 3 se pone rojo y explota. Después vuelve a empezar.
  const PIQUETES = { pausa: 900, avisa: 4, estalla: 7 };        // ms máximos entre clics, y cuántos seguidos
  const FURIA = { carga: 900, persigue: 6000, velocidad: 750, // ms, ms y px por segundo
    borra: 3600, hincha: 3200, explota: 1600 };                 // ms: borrar todo, inflarse antes de explotar, y en pedazos
  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const intentar = (f) => { try { return f(); } catch (e) { console.error("[asistente] error en el vestido:", e); } };

  let cfg = null, vestido = null, seccion = "general", estado = "", abierto = false;
  let chatAbierto = false, pensando = false, tEstado = 0, tSiesta = 0, tFrase = 0;
  let furia = false, racha = 0, ultimoClic = 0, tFuria = 0, cuadro = 0, enojos = 0, hoja = null;
  const puntero = { x: 0, y: 0 };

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
    if (ESTADOS.indexOf(nuevo) < 0 || (furia && nuevo !== "furioso" && nuevo !== "explotado")) return;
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
    if (furia) return;
    if (abierto) return pintar(texto);
    if (chatAbierto) return;
    mostrar(texto);
  }

  function mostrar(texto) {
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
    if (callado() || furia) return;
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

  // ---------- Carácter ----------
  const dicho = {};
  function exclamar(cual) {                                     // al azar, sin repetir la anterior
    const todas = cfg.caracter[cual] || [], otras = todas.filter((t) => t !== dicho[cual]);
    const t = (otras.length ? otras : todas)[Math.floor(Math.random() * (otras.length || todas.length))];
    if (t) mostrar(dicho[cual] = t);
  }

  // Cuenta clics seguidos de ratón o dedo. Devuelve true si el clic fue un piquete y no debe abrir el menú.
  function piquete(e) {
    if (furia) { if (!e.detail) calmar(); return true; }         // Enter o espacio lo calman
    if (!cfg.caracter || !e.detail || hoja) return false;        // con teclado nunca se enoja
    racha = e.timeStamp - ultimoClic < PIQUETES.pausa ? racha + 1 : 1;
    ultimoClic = e.timeStamp;
    if (racha < PIQUETES.avisa) return false;
    if (racha === PIQUETES.avisa) { alternar(false); ponerEstado("molesto"); exclamar("molesto"); }
    if (racha >= PIQUETES.estalla) { seguir(e); enfurecer(); }
    return true;
  }

  const seguir = (e) => { puntero.x = e.clientX; puntero.y = e.clientY; };

  function enfurecer(cual) {
    if (furia || hoja || !cfg.caracter || chatAbierto) return;
    const nivel = cual || enojos % 3 + 1;
    enojos = nivel;
    if (!sinMovimiento) traerTravesuras();
    alternar(false);
    raiz.dataset.enojo = nivel;                                 // el vestido cambia de color con esto
    ponerEstado("furioso");
    furia = true;
    exclamar(["furioso", "borra", "explota"][nivel - 1]);
    document.addEventListener("pointermove", seguir, { passive: true });
    document.addEventListener("pointerdown", seguir, { passive: true });
    if (sinMovimiento) { tFuria = setTimeout(calmar, 3000); return; }
    tFuria = setTimeout(() => {
      const listas = window.BiaaniAsistente.travesuras;          // si no cargaron, solo persigue
      if (nivel === 2 && listas) borrarPantalla();
      else if (nivel === 3 && listas) perseguir(FURIA.hincha, explotar);
      else perseguir(FURIA.persigue, calmar);
    }, FURIA.carga);
  }

  let travesuras = null;
  const traerTravesuras = () => travesuras = travesuras ||
    cargar("script", { src: ESTATICO + "asistente/travesuras.js" }).catch(() => { travesuras = null; });

  // Corre de lado a lado, de abajo hacia arriba, borrando lo que pisa. Al volver a su lugar pide que lo redibujen.
  function borrarPantalla() {
    globo.hidden = true;
    raiz.classList.add("basist--suelto");
    const r = cuerpo.getBoundingClientRect(), casaX = r.left + r.width / 2, casaY = r.top + r.height / 2;
    const vueltas = Math.max(3, Math.ceil(innerHeight / (r.height * 1.4))), alto = innerHeight / vueltas;
    const inicio = performance.now();
    hoja = window.BiaaniAsistente.travesuras.borrar(() => {      // la página ya está completa
      hoja = null;
      if (furia) return calmar();
      ponerEstado("feliz");
      if (!abierto && !chatAbierto) exclamar("calmado");
    });
    const paso = (ahora) => {
      const t = Math.min(1, Math.max(0, ahora - inicio) / FURIA.borra) * vueltas, v = Math.min(vueltas - 1, Math.floor(t));
      const avance = t - v, haciaIzquierda = v % 2 === 0;
      const x = innerWidth * (haciaIzquierda ? 1 - avance : avance), y = innerHeight - alto * (v + .5);
      hoja.pasar(x, y, alto * 1.35);
      mover(x - casaX, y - casaY, haciaIzquierda ? -14 : 14);
      if (t < vueltas) { cuadro = requestAnimationFrame(paso); return; }
      hoja.completar();
      calmar("dibuja");
    };
    cuadro = requestAnimationFrame(paso);
  }

  function explotar() {
    const r = cuerpo.getBoundingClientRect(), color = getComputedStyle(raiz);
    ponerEstado("explotado");
    window.BiaaniAsistente.travesuras.explotar(r.left + r.width / 2, r.top + r.height / 2,
      ["--rb-furia", "--naranja", "--verde", "--azul"].map((v) => color.getPropertyValue(v)).filter(Boolean), color.color);
    tFuria = setTimeout(calmar, FURIA.explota);                 // y regresa juntando sus piezas
  }

  const mover = (x, y, grados) => {
    raiz.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    raiz.style.setProperty("--inclina", grados.toFixed(1) + "deg");
  };

  // Va hacia el puntero con impulso (se pasa un poco y corrige). Mientras tanto los clics lo atraviesan:
  // estorba a la vista, pero nunca impide usar la página.
  function perseguir(cuanto, alFinal) {
    globo.hidden = true;
    raiz.classList.add("basist--suelto");
    const inicio = performance.now();
    let antes = inicio, x = 0, y = 0, vx = 0, vy = 0;
    const paso = (ahora) => {
      if (ahora - inicio > cuanto) return alFinal();
      const dt = Math.min(.04, Math.max(0, ahora - antes) / 1000);
      antes = ahora;
      const r = cuerpo.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2;
      const casaX = r.left + mx - x, casaY = r.top + my - y;
      const metaX = Math.min(innerWidth - mx, Math.max(mx, puntero.x)) - casaX;
      const metaY = Math.min(innerHeight - my, Math.max(my, puntero.y)) - casaY;
      vx += ((metaX - x) * 22 - vx * 5) * dt;
      vy += ((metaY - y) * 22 - vy * 5) * dt;
      const v = Math.hypot(vx, vy), freno = v > FURIA.velocidad ? FURIA.velocidad / v : 1;
      vx *= freno; vy *= freno;
      x += vx * dt; y += vy * dt;
      mover(x, y, Math.max(-14, Math.min(14, vx / 40)));
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
  }

  // Regresa a su lugar. Si lo calman a medio borrar, la página también vuelve.
  function calmar(alVolver) {
    if (!furia) return;
    furia = false; racha = 0;
    clearTimeout(tFuria); cancelAnimationFrame(cuadro);
    document.removeEventListener("pointermove", seguir);
    document.removeEventListener("pointerdown", seguir);
    raiz.classList.remove("basist--suelto");                    // regresa caminando: transición en asistente.css
    mover(0, 0, 0);
    if (hoja && alVolver !== "dibuja") hoja.terminar();
    globo.hidden = true;
    ponerEstado(chatAbierto ? base() : "apenado");
    tFuria = setTimeout(() => { if (!abierto && !chatAbierto && !furia) exclamar(hoja ? "dibuja" : "calmado"); }, 700);
    despertar();
  }

  const recoger = () => { calmar(); if (hoja) hoja.terminar(); };

  // ---------- Chat ----------
  function alCambiarChat(e) {
    const c = e.detail && e.detail.estado;
    if (c === "listo") { if (abierto) pintar(); return; }
    if (c === "abierto" || c === "cerrado") {
      chatAbierto = c === "abierto";
      if (chatAbierto) recoger();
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
    cuerpo.addEventListener("click", (e) => {
      despertar();
      if (chatAbierto && window.BiaaniChat) return window.BiaaniChat.cerrar();
      if (piquete(e)) return;
      callar(false);
      if (!abierto) contar("clic");
      alternar(!abierto);
    });
    cuerpo.addEventListener("pointerenter", () => { despertar(); if (estado === "reposo") ponerEstado("atento"); });
    cuerpo.addEventListener("pointerleave", () => { if (estado === "atento") ponerEstado(base()); });
    cerrar.addEventListener("click", () => { callar(true); alternar(false); cuerpo.focus(); });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (furia) calmar(); else if (abierto) { alternar(false); cuerpo.focus(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) recoger(); });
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
    enojar: (nivel) => { if (cfg) enfurecer(nivel); },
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
