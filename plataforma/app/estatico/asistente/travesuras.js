// Travesuras del asistente que pintan sobre toda la pantalla. El motor (asistente.js) lo carga con el
// primer enojo, así quien nunca lo molesta no lo descarga. Los lienzos no reciben clics.
(function () {
  const BROCHA = 85;             // px del trazo con el que se redibuja la página
  const CELDA = 32;              // px de la cuadrícula que lleva la cuenta de lo tapado
  const BASTA = .6;              // con esta parte redibujada, el resto aparece solo
  const PACIENCIA = 8000;        // ms sin que nadie dibuje → la página vuelve sola

  function lienzo(capa) {
    const c = document.createElement("canvas");
    c.width = innerWidth; c.height = innerHeight;
    c.setAttribute("aria-hidden", "true");
    c.className = "basist-lienzo";
    c.style.zIndex = capa;
    document.body.append(c);
    const g = c.getContext("2d");
    g.lineCap = g.lineJoin = "round";
    return { c, g };
  }

  // Tapa la página con su propio color de fondo y deja que la persona la redibuje con el puntero.
  function borrar(alTerminar) {
    const { c, g } = lienzo(998);                               // justo debajo del asistente
    const columnas = Math.ceil(c.width / CELDA), filas = Math.ceil(c.height / CELDA), total = columnas * filas;
    const tapado = new Uint8Array(total);
    let previo = null, listo = false, fin = false, vistas = 0, ultimo = null, tFin = 0, tragar = false;
    g.strokeStyle = g.fillStyle = getComputedStyle(document.body).backgroundColor;

    // El asistente pasa por (x, y) borrando una franja de este ancho
    function pasar(x, y, ancho) {
      g.lineWidth = ancho;
      g.beginPath();
      g.moveTo(previo ? previo.x : x, previo ? previo.y : y);
      g.lineTo(x, y);
      g.stroke();
      previo = { x, y };
    }
    function completar() {                                      // ya borró todo: ahora se puede dibujar
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = "destination-out";
      tapado.fill(1);
      listo = true;
      tFin = setTimeout(terminar, PACIENCIA);
    }

    function dibujar(x, y) {
      if (!listo || fin) return;
      const de = ultimo || { x, y }, d = Math.hypot(x - de.x, y - de.y);
      for (let i = 0; i < 3; i++) {                             // tres trazos chuecos: se ve hecho a mano
        const j = () => (Math.random() - .5) * BROCHA * .5;
        g.lineWidth = BROCHA * (1 + Math.random() * .6);
        g.beginPath(); g.moveTo(de.x + j(), de.y + j()); g.lineTo(x + j(), y + j()); g.stroke();
      }
      for (let k = 0, n = Math.ceil(d / CELDA) || 1; k <= n; k++) destapar(de.x + (x - de.x) * k / n, de.y + (y - de.y) * k / n);
      ultimo = { x, y };
      clearTimeout(tFin);
      if (vistas / total >= BASTA) terminar(); else tFin = setTimeout(terminar, PACIENCIA);
    }
    function destapar(x, y) {
      const r = BROCHA * .6;
      for (let f = Math.max(0, Math.floor((y - r) / CELDA)); f <= Math.min(filas - 1, Math.floor((y + r) / CELDA)); f++)
        for (let k = Math.max(0, Math.floor((x - r) / CELDA)); k <= Math.min(columnas - 1, Math.floor((x + r) / CELDA)); k++)
          if (tapado[f * columnas + k]) { tapado[f * columnas + k] = 0; vistas++; }
    }

    const mover = (e) => dibujar(e.clientX, e.clientY);
    // Con el dedo, un trazo que empieza sobre lo tapado dibuja y no desplaza ni cambia de tema
    const tocar = (e) => {
      const t = e.touches[0];
      if (tragar) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }
      dibujar(t.clientX, t.clientY);
    };
    const bajar = (e) => {
      const i = Math.floor(e.clientY / CELDA) * columnas + Math.floor(e.clientX / CELDA);
      tragar = !e.target.closest(".basist, .bchat") && (!listo || !!tapado[i]);
      if (e.pointerType !== "mouse") ultimo = null;
      mover(e);
    };
    const apartar = (e) => { if (tragar) e.stopPropagation(); };   // el gesto no le llega a la página
    // Un toque sobre algo que todavía no se ve solo dibuja: nadie abre un enlace a ciegas
    const clic = (e) => { if (e.detail && tragar) { e.preventDefault(); e.stopPropagation(); } };
    const tecla = () => terminar();
    const OIDOS = [["pointermove", mover], ["touchmove", tocar], ["pointerdown", bajar],
      ["touchstart", apartar], ["touchend", apartar], ["keydown", tecla]];
    OIDOS.forEach(([t, f]) => document.addEventListener(t, f, { capture: true, passive: t !== "touchmove" }));
    document.addEventListener("click", clic, true);
    addEventListener("resize", tecla);

    function terminar() {
      if (fin) return;
      fin = true;
      clearTimeout(tFin);
      OIDOS.forEach(([t, f]) => document.removeEventListener(t, f, { capture: true }));
      document.removeEventListener("click", clic, true);
      removeEventListener("resize", tecla);
      c.classList.add("basist-lienzo--fuera");
      setTimeout(() => c.remove(), 600);
      alTerminar();
    }
    return { pasar, completar, terminar };
  }

  // Figuras de la marca que salen volando desde (x, y). Sin destellos de pantalla completa.
  function explotar(x, y, colores, trazo) {
    const { c, g } = lienzo(998);
    const piezas = Array.from({ length: 70 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, v = 250 + Math.random() * 750;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250, giro: a, vg: (Math.random() - .5) * 14,
        t: 6 + Math.random() * 13, forma: i % 3, color: colores[i % colores.length] };
    });
    const DURA = 1900;
    let inicio = 0, antes = 0;
    g.strokeStyle = trazo;
    requestAnimationFrame(function paso(ahora) {
      if (!inicio) inicio = antes = ahora;
      const t = ahora - inicio, dt = Math.min(.04, (ahora - antes) / 1000);
      antes = ahora;
      if (t > DURA) return c.remove();
      g.clearRect(0, 0, c.width, c.height);
      if (t < 450) {                                            // la onda
        g.globalAlpha = 1 - t / 450; g.lineWidth = 10 * (1 - t / 450) + 1;
        g.beginPath(); g.arc(x, y, 30 + t * .5, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = Math.min(1, (DURA - t) / 500); g.lineWidth = 2.5;
      piezas.forEach((p) => {
        p.vy += 1100 * dt; p.vx *= 1 - .9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.giro += p.vg * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.giro); g.fillStyle = p.color; g.beginPath();
        if (p.forma === 0) g.arc(0, 0, p.t * .6, 0, Math.PI * 2);
        else if (p.forma === 1) g.rect(-p.t / 2, -p.t / 2, p.t, p.t);
        else { g.moveTo(0, -p.t * .7); g.lineTo(p.t * .7, p.t * .5); g.lineTo(-p.t * .7, p.t * .5); g.closePath(); }
        g.fill(); g.stroke(); g.restore();
      });
      requestAnimationFrame(paso);
    });
  }

  window.BiaaniAsistente.travesuras = { borrar, explotar };
})();
