// Hero por diapositivas: navegación (rueda, dedo, teclado, flechas, puntos) y reproducción de transiciones.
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
  flecha("M12 4v15M5 12l7 7 7-7", "Bajar al resto de la página", () =>
    scrollTo({ top: hero.offsetHeight, behavior: quieto.matches ? "auto" : "smooth" }));
  const aviso = crea("p", "hero__aviso", hero, { "aria-live": "polite" });

  function asienta(i, callado) {
    actual = i;
    slides.forEach((s, k) => { s.classList.toggle("es-activa", k === i); s.inert = k !== i; });
    puntos.forEach((p, k) => (k === i ? p.setAttribute("aria-current", "true") : p.removeAttribute("aria-current")));
    if (!callado) aviso.textContent = slides[i].getAttribute("aria-label");
    document.dispatchEvent(new CustomEvent("biaani:seccion", { detail: { seccion: slides[i].dataset.slide } }));
  }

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

  /* ---------- rueda y trackpad: un gesto, una diapositiva ---------- */
  const cabe = () => hero.offsetHeight <= innerHeight + 4;   // si no cabe entera, hacia abajo manda el scroll normal
  const arriba = () => scrollY <= 2;
  const puedeVertical = (d) => cabe() && arriba() && (d > 0 ? actual < total - 1 : actual > 0);
  let ultimo = 0, fuerza = 0, libre = 0, tragando = false;

  // Fuera del hero solo se toma nota (sin frenar el scroll), para reconocer la inercia al volver arriba.
  addEventListener("wheel", (e) => {
    if (!hero.contains(e.target)) { ultimo = performance.now(); fuerza = Math.abs(e.deltaY); }
  }, { passive: true });

  hero.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    const lateral = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const escala = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
    const delta = (lateral ? e.deltaX : e.deltaY) * escala;
    const m = Math.abs(delta), ahora = performance.now();
    // La inercia del trackpad manda eventos seguidos y cada vez más débiles: eso no es un gesto nuevo.
    const nuevo = ahora - ultimo > 140 || (m >= 60 && m > fuerza * 1.15) || (m >= 100 && m === fuerza);   // lo último: rueda de ratón
    ultimo = ahora; fuerza = m;
    if (!delta) return;
    const d = delta > 0 ? 1 : -1;
    if (enCurso || ahora < libre || (tragando && !nuevo)) {
      if (lateral || arriba()) e.preventDefault();
      return;
    }
    tragando = false;
    if (!lateral && !puedeVertical(d)) return;
    e.preventDefault();
    if (!nuevo && m < 4) return;
    tragando = true;
    mover(d);
    libre = ahora + (quieto.matches ? 500 : 250);
  }, { passive: false });

  /* ---------- dedo ---------- */
  let toque = null;
  hero.addEventListener("touchstart", (e) => {
    toque = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, eje: "" } : null;
  }, { passive: true });
  hero.addEventListener("touchmove", (e) => {
    if (!toque) return;
    if (e.touches.length > 1) { toque = null; return; }
    toque.dx = toque.x - e.touches[0].clientX;
    toque.dy = toque.y - e.touches[0].clientY;
    if (!toque.eje) {
      if (Math.hypot(toque.dx, toque.dy) < 4) return;
      if (Math.abs(toque.dx) > Math.abs(toque.dy)) toque.eje = "x";
      else if (enCurso ? arriba() && cabe() : puedeVertical(toque.dy > 0 ? 1 : -1)) toque.eje = "y";
      else { toque = null; return; }                       // scroll normal de la página
    }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  hero.addEventListener("touchend", () => {
    if (toque && toque.eje && !enCurso) {
      const v = toque.eje === "x" ? toque.dx : toque.dy;
      if (Math.abs(v) > 36) mover(v > 0 ? 1 : -1);
    }
    toque = null;
  });
  hero.addEventListener("touchcancel", () => { toque = null; });

  /* ---------- teclado ---------- */
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || scrollY > hero.offsetHeight / 2) return;
    if (e.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
    if (e.key === "ArrowRight") mover(1);
    else if (e.key === "ArrowLeft") mover(-1);
  });

  /* ---------- asistente ---------- */
  document.addEventListener("biaani:ir", (e) => {
    const i = slides.findIndex((s) => s.dataset.slide === (e.detail && e.detail.seccion));
    if (i < 0) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: quieto.matches ? "auto" : "smooth" });
    ir(i);
  });

  hero.classList.add("hero--js");
  asienta(0, true);
  window.BIAANI_HERO = {
    ir, mover, slides,
    colocar(i) { if (enCurso) enCurso.terminar(); if (i !== actual) asienta(i); },   // sin animar
    get actual() { return actual; },
  };
})();
