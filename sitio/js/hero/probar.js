// Laboratorio de transiciones: prueba cualquiera de la biblioteca en cada paso y copia la elección.
// Se abre con ?probar al final de la dirección; las visitas nunca lo cargan.
(function () {
  const H = window.BIAANI_HERO, T = window.BIAANI_TRANSICIONES;
  if (!H) return;
  // Primero las pensadas para ese paso; después, todas las demás
  const PENSADAS = [
    ["capas", "laser", "paneles"],
    ["quemado", "confeti", "papel-picado", "rompecabezas", "aparador"],
    ["binario", "codigo", "pagina", "pantalla"],
    ["rebobinar", "luz", "conector"],
  ];
  const OPCIONES = PENSADAS.map((p) => [...p, ...Object.keys(T).filter((t) => !p.includes(t))]);
  const LLAVE = "biaani-transiciones-2";
  const total = H.slides.length;
  const nombre = (i) => H.slides[i % total].dataset.nombre;
  try {
    (JSON.parse(localStorage.getItem(LLAVE)) || []).forEach((t, i) => { if ((OPCIONES[i] || []).includes(t)) H.slides[i].dataset.transicion = t; });
  } catch { /* sin memoria: se usan las del HTML */ }

  const css = document.createElement("link");
  css.rel = "stylesheet"; css.href = "css/hero/probar.css";
  css.onload = () => medir();
  document.head.append(css);

  const crea = (tag, clase, padre, texto) => {
    const el = document.createElement(tag);
    el.className = clase;
    if (tag === "button") el.type = "button";
    if (texto) el.textContent = texto;
    padre.append(el);
    return el;
  };
  const lab = document.createElement("section");
  lab.className = "lab";
  lab.setAttribute("aria-label", "Probar transiciones");
  const filaPasos = crea("div", "lab__fila lab__pasos", lab);
  const filaOpciones = crea("div", "lab__fila lab__opciones", lab);
  const filaPie = crea("div", "lab__fila", lab);
  const idea = crea("p", "lab__idea", filaPie);
  const repetir = crea("button", "", filaPie, "Repetir");
  const copiar = crea("button", "lab__copiar", filaPie, "Copiar elección");
  document.body.prepend(lab);
  document.body.classList.add("con-lab");

  let paso = 0, probando = false;
  const pasos = H.slides.map((_, i) => {
    const b = crea("button", "", filaPasos);
    crea("span", "lab__largo", b, `${nombre(i)} → ${nombre(i + 1)}`);
    crea("span", "lab__corto", b, `${i + 1} → ${(i + 1) % total + 1}`);
    b.setAttribute("aria-label", `De ${nombre(i)} a ${nombre(i + 1)}`);
    b.addEventListener("click", () => { paso = i; probar(); });
    return b;
  });
  const opciones = OPCIONES[0].map((_, k) => {
    const b = crea("button", "", filaOpciones);
    b.addEventListener("click", () => {
      H.slides[paso].dataset.transicion = OPCIONES[paso][k];
      try { localStorage.setItem(LLAVE, JSON.stringify(H.slides.map((s) => s.dataset.transicion))); } catch { /* sin memoria */ }
      probar();
    });
    return b;
  });

  function pinta() {
    const elegida = H.slides[paso].dataset.transicion;
    pasos.forEach((b, i) => b.setAttribute("aria-pressed", i === paso));
    opciones.forEach((b, k) => {
      b.textContent = T[OPCIONES[paso][k]].nombre;
      b.setAttribute("aria-pressed", OPCIONES[paso][k] === elegida);
    });
    idea.textContent = T[elegida].idea;
    const b = opciones[OPCIONES[paso].indexOf(elegida)];
    filaOpciones.scrollTo({ left: b.offsetLeft - filaOpciones.offsetLeft - 40, behavior: "instant" });
  }
  // Coloca la diapositiva de salida sin animar y reproduce el paso
  let espera;
  function probar() {
    clearTimeout(espera);
    probando = true;
    scrollTo({ top: 0, behavior: "instant" });
    H.colocar(paso);
    pinta();
    espera = setTimeout(() => H.mover(1), 350);
  }
  repetir.addEventListener("click", probar);

  // Si navegas por tu cuenta, el panel sigue a la diapositiva en la que estás
  document.addEventListener("biaani:seccion", () => {
    if (probando) { if (H.actual !== paso) probando = false; return; }
    paso = H.actual; pinta();
  });

  copiar.addEventListener("click", async () => {
    const texto = "Transiciones elegidas:\n" + H.slides.map((s, i) =>
      `${nombre(i)} → ${nombre(i + 1)}: ${T[s.dataset.transicion].nombre}`).join("\n");
    try { await navigator.clipboard.writeText(texto); copiar.textContent = "Copiado"; }
    catch { idea.textContent = texto; }
    setTimeout(() => { copiar.textContent = "Copiar elección"; }, 1800);
  });

  const medir = () => document.documentElement.style.setProperty("--alto-lab", lab.offsetHeight + "px");
  new ResizeObserver(medir).observe(lab);
  pinta(); medir();
})();
