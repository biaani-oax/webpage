// Hero por temas. Hacia los lados se cambia de tema (rueda lateral, dedo, flechas, menú) y el recorrido da la vuelta.
// Hacia abajo cada tema tiene sus páginas: eso lo hace el navegador con scroll-snap (css/hero/paginas.css).
// Eventos en document, para el asistente:
//   emite    biaani:seccion {seccion}   al cargar y al terminar cada cambio de tema
//   atiende  biaani:ir {seccion}        cancelable; acepta un tema o el id de una página y hace preventDefault si existe
// Hacia los lados el recorrido da la vuelta sin fin. Hacia abajo avanza una por gesto y después de la última
// sigue la página, para que nadie se quede atrapado. Contrato con el asistente (eventos en document):
//   emite    biaani:seccion {seccion}   al cargar y al terminar cada cambio
//   atiende  biaani:ir {seccion}        cancelable; hace preventDefault si esa diapositiva existe
(function () {
  const hero = document.querySelector(".hero");
  const T = window.BIAANI_TRANSICIONES;
  if (!hero || !T || !Element.prototype.animate) return;   // sin soporte: queda el carrusel nativo del CSS
  const pista = hero.querySelector(".hero__pista");
  const slides = [...hero.querySelectorAll(".slide")];
  const total = slides.length;
  const lienzos = slides.map((s) => s.querySelector(".slide__lienzo"));
  const cierre = document.querySelector("[data-cierre]");   // última página, compartida por todos los temas
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  let actual = 0;
  let enCurso = null;      // { animaciones, terminar }

  /* ---------- controles ---------- */
  const crea = (tag, clase, padre, attrs = {}) => {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (padre) padre.append(el);
    return el;
  };
  const controles = crea("div", "hero__controles", hero, { role: "group", "aria-label": "Diapositivas" });
  const flecha = (d, texto, accion) => {
    const b = crea("button", "hero__flecha", controles, { type: "button", "aria-label": texto });
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    b.addEventListener("click", accion);
  };
  flecha("M15 5l-7 7 7 7", "Anterior", () => mover(-1));
  const puntos = slides.map((s, i) => {
    const b = crea("button", "hero__punto", controles, { type: "button" });
    crea("span", "", b).textContent = s.dataset.nombre;
    b.addEventListener("click", () => ir(i));
    s.setAttribute("role", "group");
    s.setAttribute("aria-roledescription", "diapositiva");
    s.setAttribute("aria-label", `${s.dataset.nombre}, ${i + 1} de ${total}`);
    return b;
  });
  flecha("M9 5l7 7-7 7", "Siguiente", () => mover(1));
  flecha("M12 4v15M5 12l7 7 7-7", "Página siguiente de este tema", () => pasar(1));
  const logo = crea("a", "hero__logo es-oculto", hero, { href: "#inicio", "aria-label": "Biaani, inicio" });
  crea("img", "", logo, { src: "img/iris/biaani-logo-claro-sin-descriptor-iris.svg", alt: "", width: 160, height: 47, "data-logo": "" });
  logo.addEventListener("click", (e) => { e.preventDefault(); irAPagina(slides[0].querySelector(".pagina")); });
  const niveles = crea("div", "hero__niveles", hero, { role: "group", "aria-label": "Páginas de este tema" });
  const aviso = crea("p", "hero__aviso", hero, { "aria-live": "polite" });

  function asienta(i, callado) {
    actual = i;
    if (cierre && cierre.parentNode !== lienzos[i]) lienzos[i].append(cierre);
    lienzos.forEach((l, k) => { if (k !== i) l.scrollTop = 0; });   // cada tema empieza en su portada
    slides.forEach((s, k) => { s.classList.toggle("es-activa", k === i); s.inert = k !== i; });
    puntos.forEach((p, k) => (k === i ? p.setAttribute("aria-current", "true") : p.removeAttribute("aria-current")));
    if (!callado) aviso.textContent = slides[i].getAttribute("aria-label");
    pintaNiveles();
    document.dispatchEvent(new CustomEvent("biaani:seccion", { detail: { seccion: slides[i].dataset.slide } }));
  }

  /* ---------- páginas del tema (hacia abajo) ---------- */
  const paginas = () => [...lienzos[actual].querySelectorAll(":scope > .pagina")];
  const suave = () => (quieto.matches ? "instant" : "smooth");
  function nivel() {   // la página que ocupa la mitad de la pantalla
    const medio = lienzos[actual].scrollTop + lienzos[actual].clientHeight / 2;
    return Math.max(0, paginas().findLastIndex((p) => p.offsetTop <= medio));
  }
  function porRecorrer(d) {   // px que faltan para llegar a la orilla de la página actual
    const l = lienzos[actual], p = paginas()[nivel()];
    return d > 0 ? p.offsetTop + p.offsetHeight - l.scrollTop - l.clientHeight : l.scrollTop - p.offsetTop;
  }
  function pasar(d) {
    const l = lienzos[actual], ps = paginas(), n = nivel(), p = ps[n];
    const resta = porRecorrer(d);   // si la página es más alta que la pantalla, primero se recorre
    if (resta > 8) l.scrollBy({ top: d * Math.min(resta, l.clientHeight * .85), behavior: suave() });
    else if (ps[n + d]) l.scrollTo({ top: d > 0 ? ps[n + 1].offsetTop : p.offsetTop - l.clientHeight, behavior: suave() });
  }
  function pintaNiveles() {
    niveles.replaceChildren(...paginas().map((p) => {
      const b = crea("button", "", null, { type: "button", "aria-label": p.dataset.titulo, title: p.dataset.titulo });
      b.addEventListener("click", () => lienzos[actual].scrollTo({ top: p.offsetTop, behavior: suave() }));
      return b;
    }));
    marcaNivel();
  }
  function marcaNivel() {
    const n = nivel();
    [...niveles.children].forEach((b, k) => (k === n ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    logo.classList.toggle("es-oculto", actual === 0 && n === 0);
  }
  lienzos.forEach((l, i) => l.addEventListener("scroll", () => { if (i === actual && !enCurso) marcaNivel(); }, { passive: true }));

  // Va a cualquier página del sitio, aunque esté en otro tema
  function irAPagina(p) {
    if (enCurso) enCurso.terminar();
    const i = p === cierre ? actual : slides.findIndex((s) => s.contains(p));
    if (i < 0) return false;
    if (i === actual) lienzos[i].scrollTo({ top: p.offsetTop, behavior: suave() });
    else {
      lienzos[i].scrollTop = p.offsetTop;
      ir(i);
    }
    return true;
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    const p = a && a.hash.length > 1 && document.getElementById(a.hash.slice(1));
    if (p && p.matches(".pagina") && irAPagina(p)) e.preventDefault();
  });

  /* ---------- transiciones ---------- */
  const mover = (d) => {
    if (enCurso) enCurso.terminar();
    ir((actual + d + total) % total, d);
  };

  // d: sentido del recorrido (1 adelante, -1 atrás). Sin d, se deduce de la posición.
  function ir(destino, d) {
    if (enCurso) enCurso.terminar();
    if (destino === actual) return;
    const sentido = d || (destino > actual ? 1 : -1);
    const vecina = (actual + sentido + total) % total === destino;
    // La transición siempre se define de A a B hacia adelante; hacia atrás se reproduce al revés.
    const a = sentido > 0 ? actual : destino;
    const b = sentido > 0 ? destino : actual;
    const t = (vecina && T[slides[a].dataset.transicion]) || T.deslizar;
    if (quieto.matches) {   // sin movimiento: solo un fundido corto
      asienta(destino);
      slides[destino].animate([{ opacity: 0 }, { opacity: 1 }], 200);
      return;
    }
    reproduce(t, a, b, sentido, destino);
  }

  function reproduce(t, a, b, sentido, destino) {
    const animaciones = [], tocados = new Set(), piezas = [];
    const capa = crea("div", "hero__efectos", hero, { "aria-hidden": "true" });
    const A = slides[a], B = slides[b];
    const orden = [];
    for (let i = b; ; i = (i + 1) % total) { orden.push(slides[i]); if (i === a) break; }
    const toca = (el) => { tocados.add(el); return el; };
    const ctx = {
      a: A, b: B, orden, ancho: hero.clientWidth, alto: hero.clientHeight,
      pinta(clase, padre) { const el = crea("div", clase, padre || capa); piezas.push(el); return el; },
      anima(el, cuadros, { desde = 0, hasta = 1, easing = "linear" } = {}) {
        if (el.classList.contains("slide")) toca(el).classList.add("en-escena");
        // endDelay iguala el final de todas: así al revés arrancan juntas
        const an = el.animate(cuadros, {
          delay: desde * t.ms, duration: (hasta - desde) * t.ms, endDelay: (1 - hasta) * t.ms, easing, fill: "both",
        });
        animaciones.push(an);
        return an;
      },
      cambio(p) {
        ctx.anima(B, [{ opacity: 0 }, { opacity: 0, offset: p }, { opacity: 1, offset: p }, { opacity: 1 }]);
      },
      encima(s) { toca(s).style.zIndex = 3; },
      marco() { hero.classList.add("con-marco"); },
    };
    [A, B].forEach((s) => toca(s).classList.add("en-escena"));
    B.style.zIndex = 2;
    slides.forEach((s) => { s.inert = true; });
    t.crear(ctx);

    let cerrado = false;
    const terminar = () => {
      if (cerrado) return;
      cerrado = true;
      enCurso = null;
      asienta(destino);
      animaciones.forEach((an) => an.cancel());
      capa.remove();
      piezas.forEach((p) => p.remove());
      hero.classList.remove("con-marco");
      tocados.forEach((s) => {
        s.classList.remove("en-escena");
        s.style.zIndex = s.style.transformOrigin = s.style.backfaceVisibility = "";
      });
    };
    enCurso = { animaciones, terminar };
    if (sentido < 0) animaciones.forEach((an) => an.reverse());
    Promise.all(animaciones.map((an) => an.finished)).then(terminar, () => {});
  }

  /* ---------- rueda y trackpad: un gesto, una página (abajo) o un tema (a los lados) ---------- */
  let ultimo = 0, fuerza = 0, libre = 0;
  hero.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    const lateral = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const delta = (lateral ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    const m = Math.abs(delta), d = delta > 0 ? 1 : -1, ahora = performance.now();
    // La inercia del trackpad manda eventos seguidos y cada vez más débiles: eso no es un gesto nuevo.
    const nuevo = ahora - ultimo > 140 || (m >= 60 && m > fuerza * 1.15) || (m >= 100 && m === fuerza);
    ultimo = ahora; fuerza = m;
    const ocupado = enCurso || ahora < libre;
    if (!lateral && !ocupado && porRecorrer(d) > 8) { libre = 0; return; }   // página más alta que la pantalla: scroll normal
    e.preventDefault();
    if (!nuevo || ocupado || m < 4) return;
    if (lateral) mover(d);
    else { pasar(d); libre = ahora + 650; }
  }, { passive: false });

  /* ---------- dedo a los lados (hacia abajo lo atiende el navegador: touch-action en paginas.css) ---------- */
  let toque = null;
  hero.addEventListener("touchstart", (e) => {
    toque = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  hero.addEventListener("touchend", (e) => {
    if (!toque || enCurso) return;
    const dx = toque.x - e.changedTouches[0].clientX, dy = toque.y - e.changedTouches[0].clientY;
    toque = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) mover(dx > 0 ? 1 : -1);
  }, { passive: true });
  hero.addEventListener("touchcancel", () => { toque = null; }, { passive: true });

  /* ---------- teclado ---------- */
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.target !== document.body && !hero.contains(e.target)) return;   // el chat y el asistente tienen sus teclas
    const espacio = e.key === " " && !e.target.closest("a, button");
    if (e.key === "ArrowRight") mover(1);
    else if (e.key === "ArrowLeft") mover(-1);
    else if (e.key === "ArrowDown" || e.key === "PageDown" || (espacio && !e.shiftKey)) pasar(1);
    else if (e.key === "ArrowUp" || e.key === "PageUp" || espacio) pasar(-1);
    else return;
    e.preventDefault();
  });

  /* ---------- asistente ---------- */
  document.addEventListener("biaani:ir", (e) => {
    const clave = e.detail && e.detail.seccion;
    const tema = slides.find((s) => s.dataset.slide === clave);
    const p = tema ? tema.querySelector(".pagina") : document.getElementById(clave);
    if (p && p.matches(".pagina") && irAPagina(p)) e.preventDefault();
  });

  hero.classList.add("hero--js");
  asienta(0, true);
  window.BIAANI_HERO = {
    ir, mover, pasar, slides,
    colocar(i) { if (enCurso) enCurso.terminar(); if (i !== actual) asienta(i); lienzos[i].scrollTop = 0; },   // sin animar
    get actual() { return actual; },
  };
})();
