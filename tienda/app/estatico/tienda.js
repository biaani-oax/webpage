// Tienda en una sola página: menú por máquina, ventana de producto y carrito lateral.
// El navegador guarda sku, opción, cantidad, texto y archivo; los precios los calcula el servidor.
(() => {
  const BASE = document.body.dataset.base, LLAVE = "biaani-carrito", MAX_MB = 15;
  const $ = (s, d = document) => d.querySelector(s), $$ = (s, d = document) => [...d.querySelectorAll(s)];
  const el = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };
  const quieto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const icono = (sku) => el("img", { src: `${BASE}/icono/${encodeURIComponent(sku)}.svg`, alt: "" });
  const entera = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null; };
  const uuid = () => {                     // crypto.randomUUID no existe en http por Tailscale
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
  };
  const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  let puntero = "";                        // último en usarse: mouse, touch, pen o teclado
  addEventListener("pointerdown", (e) => { puntero = e.pointerType; }, { capture: true, passive: true });
  addEventListener("keydown", () => { puntero = "teclado"; }, true);

  // ---------- datos del carrito ----------
  // Lo que va por docena guarda docenas en «cantidad» y pliegos de más en «sueltas»; en pantalla se ve el total
  const DOCENA = 12;
  const piezas = (x) => x.sueltas === undefined ? x.cantidad : x.cantidad * DOCENA + x.sueltas;
  const enDocenas = (n) => ({ cantidad: Math.floor(n / DOCENA), sueltas: n % DOCENA });
  const leer = () => {
    try { const c = JSON.parse(localStorage.getItem(LLAVE)); return Array.isArray(c) ? c.map((x, i) => ({ id: `viejo-${i}`, texto: "", ...x })) : []; }
    catch { return []; }
  };
  const contar = () => { $("[data-cuenta]").textContent = leer().reduce((n, x) => n + piezas(x), 0); };
  const guardar = (c) => { localStorage.setItem(LLAVE, JSON.stringify(c)); contar(); };
  const calcular = async (lineas) => {
    const r = await fetch(`${BASE}/api/carrito`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lineas: lineas.map(({ sku, variante, cantidad, sueltas }) => ({ sku, variante, cantidad, sueltas })) }) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };

  // Los archivos no caben en localStorage: se quedan en IndexedDB, en este navegador, hasta que haya pedidos
  const archivos = (() => {
    let bd;
    const abrir = () => bd ??= new Promise((si, no) => {
      const r = indexedDB.open("biaani-tienda", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("archivos");
      r.onsuccess = () => si(r.result); r.onerror = () => { bd = null; no(r.error); };
    });
    const hacer = async (modo, f) => {
      const t = (await abrir()).transaction("archivos", modo), r = f(t.objectStore("archivos"));
      return new Promise((si, no) => { t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error); });
    };
    return {
      poner: (id, a) => hacer("readwrite", (s) => s.put(a, id)),
      sacar: (id) => hacer("readonly", (s) => s.get(id)),
      borrar: (id) => hacer("readwrite", (s) => s.delete(id)).catch(() => {}),
    };
  })();

  // ---------- scroll con resorte: rápido al inicio, lento al final ----------
  let viaje = 0;
  const frenar = () => { cancelAnimationFrame(viaje); viaje = 0; };
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, frenar, { passive: true });
  const cabecera = $(".cabecera");
  const irA = (destino) => {
    frenar();
    const titulo = $("h2, h3", destino);
    const meta = () => Math.max(0, Math.min(destino.getBoundingClientRect().top + scrollY - cabecera.offsetHeight - 16,
      document.documentElement.scrollHeight - innerHeight));
    const llegar = () => {
      titulo?.focus({ preventScroll: true });
      destino.classList.remove("llegaste"); void destino.offsetWidth; destino.classList.add("llegaste");
    };
    history.replaceState(history.state, "", `#${destino.id}`);
    if (quieto()) { scrollTo(0, meta()); llegar(); return; }
    const desde = scrollY, hasta = meta(), inicio = performance.now(), DURA = 1100;
    const paso = (t) => {
      const x = Math.min(1, Math.max(0, (t - inicio) / DURA));
      const y = x === 1 ? 1 : (1 - Math.exp(-6.5 * x)) / (1 - Math.exp(-6.5));
      scrollTo(0, desde + (hasta - desde) * y);
      if (x < 1) viaje = requestAnimationFrame(paso); else { viaje = 0; llegar(); }
    };
    viaje = requestAnimationFrame(paso);
  };

  // ---------- menú de máquinas ----------
  const menu = $("[data-menu]");
  if (menu) {
    const pestanas = $$("[data-pestana]", menu);
    let espera, conRaton = false;
    const abrir = (p) => {
      clearTimeout(espera);
      for (const x of pestanas) { x.setAttribute("aria-expanded", x === p); x.parentElement.classList.toggle("es-abierta", x === p); }
    };
    for (const p of pestanas) {
      p.parentElement.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "mouse") return;
        // Ir en diagonal hacia el submenú roza otras pestañas: solo cambia si el ratón se queda en una
        clearTimeout(espera);
        const otra = pestanas.some((x) => x !== p && x.getAttribute("aria-expanded") === "true");
        if (otra) espera = setTimeout(abrir, 180, p); else abrir(p);
      });
      p.addEventListener("pointerdown", (e) => { conRaton = e.pointerType === "mouse"; });
      p.addEventListener("click", (e) => {
        e.preventDefault();
        // Con ratón el submenú ya está abierto: el clic lleva a la máquina. Con dedo o teclado, lo despliega.
        if (conRaton && e.detail) { abrir(null); irA($(p.hash)); }
        else abrir(p.getAttribute("aria-expanded") === "true" ? null : p);
      });
    }
    menu.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") espera = setTimeout(abrir, 220, null); });
    menu.addEventListener("click", (e) => {
      const a = e.target.closest(".submenu a");
      if (a) { e.preventDefault(); abrir(null); irA(document.getElementById(a.hash.slice(1))); }
    });
    document.addEventListener("pointerdown", (e) => { if (!menu.contains(e.target)) abrir(null); });
    menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) abrir(null); });
    document.addEventListener("keydown", (e) => {
      const p = pestanas.find((x) => x.getAttribute("aria-expanded") === "true");
      if (e.key === "Escape" && p) { abrir(null); if (menu.contains(document.activeElement)) p.focus(); }
    });

    // Marca la máquina que se está viendo
    const secciones = $$("[data-maquina]");
    let activa, pendiente = false;
    const marcar = () => {
      pendiente = false;
      const linea = cabecera.offsetHeight + 60;
      const alFinal = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const s = alFinal ? secciones.at(-1) : secciones.findLast((x) => x.getBoundingClientRect().top <= linea);
      if (s === activa) return;
      activa = s;
      for (const p of pestanas) p.classList.toggle("es-activa", !!s && p.hash === `#${s.id}`);
      const p = $(".pestana.es-activa", menu), tira = $(".menu__pestanas", menu);
      if (p) tira.scrollLeft = p.offsetLeft - (tira.clientWidth - p.offsetWidth) / 2;
    };
    addEventListener("scroll", () => { if (!pendiente) { pendiente = true; requestAnimationFrame(marcar); } }, { passive: true });
    marcar();
  }

  // ---------- ventanas: se abren y se minimizan sobre la misma página ----------
  const ventana = $("[data-ventana]"), lateral = $("[data-lateral]");
  let origen = null;                       // la tarjeta de donde salió la ventana
  const animar = (d, abre) => {
    const caja = $("[data-caja]", d);
    if (quieto()) return Promise.resolve();
    let lejos = { transform: "translateX(100%)" };
    if (d === ventana) {
      const c = caja.getBoundingClientRect(), o = origen?.getBoundingClientRect();
      lejos = o ? { opacity: 0, transform: `translate(${o.x + o.width / 2 - c.x - c.width / 2}px, ${o.y + o.height / 2 - c.y - c.height / 2}px) scale(.25)` }
        : { opacity: 0, transform: "scale(.9)" };
    }
    const cerca = { opacity: 1, transform: "none" };
    return caja.animate(abre ? [lejos, cerca] : [cerca, lejos],
      { duration: abre ? 420 : 260, easing: abre ? "cubic-bezier(.16, 1, .3, 1)" : "ease-in", fill: abre ? "none" : "forwards" }).finished.catch(() => {});
  };
  const mostrar = (d) => {
    if (d.open) return;
    d.showModal();
    // El botón «atrás» del teléfono cierra la ventana en vez de salir de la tienda
    if (!history.state?.ventana) history.pushState({ ventana: true }, "");
    animar(d, true);
  };
  const cerrar = async (d, { cambiar = false, atras = false } = {}) => {
    if (!d.open || d.cerrando) return;
    d.cerrando = true;
    await animar(d, false);
    d.close();
    d.cerrando = false;
    for (const a of $("[data-caja]", d).getAnimations()) a.cancel();
    if (d === ventana) { limpiar(); $("[data-contenido]").replaceChildren(); }
    if (!cambiar && !atras && history.state?.ventana) history.back();
  };
  for (const d of [ventana, lateral]) {
    d.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(d); });
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cerrar]")) cerrar(d); });
  }
  addEventListener("popstate", () => { cerrar(ventana, { atras: true }); cerrar(lateral, { atras: true }); });
  const abrirCarrito = async () => { await cerrar(ventana, { cambiar: true }); mostrar(lateral); pintar(); };
  $("[data-abrir-carrito]").addEventListener("click", (e) => { e.preventDefault(); abrirCarrito(); });

  // Botones de pieza en pieza y de docena en docena alrededor del campo de cantidad
  const conBotones = (campo, minimo, alCambiar) => {
    const texto = el("span", { className: "contador__texto" });
    const boton = (paso, letrero, nombre) => {
      const b = el("button", { type: "button", className: "paso", textContent: letrero });
      b.setAttribute("aria-label", nombre); b.dataset.paso = paso;
      b.addEventListener("click", () => {
        campo.value = Math.min(9999, Math.max(minimo, (entera(campo.value) ?? minimo) + paso));
        revisar(); alCambiar();
      });
      return b;
    };
    const uno = el("div", { className: "contador__fila" }), doce = el("div", { className: "contador__fila" });
    const caja = el("div", { className: "contador" }, uno, doce, texto);
    const revisar = () => {
      const n = entera(campo.value), { cantidad: d, sueltas: s } = enDocenas(n ?? 0);
      for (const b of caja.querySelectorAll("[data-paso]")) b.disabled = b.dataset.paso < 0 && (n ?? 0) <= minimo;
      texto.textContent = [d && `${d} docena${d > 1 ? "s" : ""}`, s && `${s} pliego${s > 1 ? "s" : ""}`].filter(Boolean).join(" y ");
    };
    campo.replaceWith(caja);
    uno.append(boton(-1, "−", "Quitar un pliego"), campo, boton(1, "+", "Agregar un pliego"));
    doce.append(boton(-DOCENA, "− docena", "Quitar una docena"), boton(DOCENA, "+ docena", "Agregar una docena"));
    campo.addEventListener("input", revisar);
    revisar();
    return { caja, revisar };
  };

  // ---------- ficha de producto ----------
  let limpiar = () => {};
  const activar = (form) => {
    if (!form?.elements.cantidad) return;
    const total = $("[data-total]", form), listo = $("[data-listo]", form), muestra = $("[data-muestra]", form);
    const { variante, cantidad, texto, archivo } = form.elements;
    const enVentana = ventana.contains(form), caja = $("[data-caja]", ventana);
    let contador, turno = 0, url = null, reloj, agregado = false, guardando = false;
    const { docena, minimo } = cantidad.dataset;
    const linea = () => {
      const n = entera(cantidad.value), x = { sku: form.dataset.sku, variante: variante.value, cantidad: n };
      return docena && n ? { ...x, ...enDocenas(n) } : x;
    };
    const precio = async () => {
      const yo = ++turno, x = linea();
      if (!entera(cantidad.value)) { total.textContent = "Escribe una cantidad."; return; }
      try {
        const f = (await calcular([x])).lineas[0];
        if (yo !== turno) return;             // llegó tarde: ya hay otra cantidad
        total.replaceChildren(f.importe ? `Total: ${f.desde ? "desde " : ""}${f.importe}` : "");
        if (f.error) total.append(el("small", { className: "mal", textContent: f.error }));
        if (f.consejo) total.append(el("small", { className: "bien", textContent: f.consejo }));
      } catch { if (yo === turno) total.textContent = "No pudimos calcular el precio."; }
    };
    const verImagen = () => {
      if (url) URL.revokeObjectURL(url);
      url = null;
      const a = archivo?.files[0], error = $("[data-archivo-error]", form);
      if (!muestra) return;
      muestra.hidden = true; error.textContent = "";
      if (a && a.size > MAX_MB * 1024 * 1024) {
        archivo.value = ""; error.textContent = `Pesa más de ${MAX_MB} MB. Mejor mándalo después por WhatsApp.`;
      } else if (a?.type.startsWith("image/")) {
        url = URL.createObjectURL(a); muestra.src = url;
        muestra.onload = () => { muestra.hidden = false; };   // HEIC y otros que el navegador no abre: sin muestra
      }
    };
    // Si después de agregar sigue editando, la ventana ya no se cierra sola
    const seguir = () => { clearTimeout(reloj); agregado = false; listo.hidden = true; };
    const alSalir = (e) => { if (agregado && e.pointerType === "mouse") cerrar(ventana); };
    if (enVentana) caja.addEventListener("pointerleave", alSalir);
    limpiar = () => { clearTimeout(reloj); caja.removeEventListener("pointerleave", alSalir); if (url) URL.revokeObjectURL(url); limpiar = () => {}; };

    if (variante.tagName === "SELECT") variante.addEventListener("change", () => { cantidad.value = variante.selectedOptions[0].dataset.min; contador?.revisar(); precio(); });
    cantidad.addEventListener("input", precio);
    if (docena) {
      const rotulo = cantidad.closest("label"), id = "cantidad-pliegos";
      contador = conBotones(cantidad, Number(minimo), () => { seguir(); precio(); });
      cantidad.id = id; rotulo.htmlFor = id; rotulo.after(contador.caja);     // los botones, fuera del label
    }
    archivo?.addEventListener("change", verImagen);
    form.addEventListener("input", seguir);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (guardando) return;
      guardando = true;
      const x = { id: nuevoId(), ...linea(), texto: texto?.value.trim() ?? "" }, a = archivo?.files[0];
      let nota = "";
      if (a) {
        try { await archivos.poner(x.id, a); x.archivo = a.name; }
        catch { nota = " No se pudo guardar tu archivo; lo pedimos por WhatsApp."; }
      }
      const c = leer();
      // Se juntan solo los renglones idénticos; con otro nombre o con archivo van aparte
      const ya = !x.archivo && c.find((y) => y.sku === x.sku && y.variante === x.variante && y.texto === x.texto && !y.archivo);
      if (ya && docena) Object.assign(ya, enDocenas(Math.min(9999, piezas({ sueltas: 0, ...ya }) + piezas(x))));
      else if (ya) ya.cantidad = Math.min(9999, ya.cantidad + x.cantidad); else c.push(x);
      guardar(c);
      guardando = false;
      if (texto) texto.value = "";
      if (archivo) { archivo.value = ""; verImagen(); }
      const ver = el("button", { type: "button", className: "boton boton--chico", textContent: "Ver carrito" });
      ver.addEventListener("click", abrirCarrito);
      listo.replaceChildren(icono(x.sku), el("strong", { textContent: `Agregado: ${piezas(x)} × ${form.dataset.nombre}.${nota}` }), ver);
      if (enVentana) listo.append(el("button", { type: "button", className: "boton boton--chico", textContent: "Seguir comprando" }));
      if (enVentana) listo.lastChild.addEventListener("click", () => cerrar(ventana));
      listo.hidden = false;
      listo.scrollIntoView({ block: "nearest", behavior: quieto() ? "auto" : "smooth" });
      agregado = true;
      // Sin ratón no hay «salir de la ventana»: se minimiza sola
      clearTimeout(reloj);
      if (enVentana && !nota && (puntero === "touch" || puntero === "pen")) reloj = setTimeout(() => { if (agregado) cerrar(ventana); }, 2500);
    });
    precio();
  };

  const abrirFicha = async (tarjeta) => {
    if (tarjeta.dataset.cargando) return;
    tarjeta.dataset.cargando = "1";
    try {
      const r = await fetch(`${tarjeta.pathname}?parte=1`);
      if (!r.ok) throw new Error(r.status);
      $("[data-contenido]").innerHTML = await r.text();       // plantilla propia, ya escapada por el servidor
    } catch {
      // Nunca salir de la tienda: el error también se muestra en la ventana
      $("[data-contenido]").replaceChildren(el("p", { id: "ficha-titulo", className: "aviso aviso--error", textContent: "No pudimos abrir el producto. Cierra esta ventana e intenta de nuevo." }));
    }
    finally { delete tarjeta.dataset.cargando; }
    const form = $("[data-comprar]", ventana), { variante, cantidad } = tarjeta.dataset;
    if (form && variante !== undefined && form.elements.variante?.tagName === "SELECT") {
      form.elements.variante.value = variante;
      form.elements.cantidad.value = form.elements.variante.selectedOptions[0].dataset.min;
    }
    if (form && cantidad) form.elements.cantidad.value = cantidad;
    origen = tarjeta;
    mostrar(ventana);
    $("[data-caja]", ventana).scrollTop = 0;
    activar(form);
  };
  document.addEventListener("click", (e) => {
    const t = e.target.closest("a[data-ficha]");
    if (!t || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); abrirFicha(t);
  });

  // ---------- carrito ----------
  const cajaCarrito = $("[data-carrito]");
  const pedir = $("[data-pedir]"), hecho = $("[data-hecho]"), bajoMinimo = $("[data-bajo-minimo]");
  let vuelta = 0, urls = [], totalVisto = "";
  const pintar = async () => {
    const yo = ++vuelta, c = leer();
    if (c.length && hecho) hecho.hidden = true;
    if (!c.length) {
      cajaCarrito.replaceChildren(...(hecho && !hecho.hidden ? [] : [el("p", { textContent: "Tu carrito está vacío." })]));
      if (pedir) pedir.hidden = true;
      bajoMinimo.hidden = true;
      return;
    }
    let r;
    try { r = await calcular(c); }
    catch { if (yo === vuelta) cajaCarrito.replaceChildren(el("p", { className: "aviso aviso--error", textContent: "No pudimos cargar el carrito. Intenta de nuevo." })); return; }
    if (yo !== vuelta) return;
    bajoMinimo.hidden = !r.bajo_minimo;
    if (pedir) { pedir.hidden = !r.completo; totalVisto = r.total; }
    urls.forEach(URL.revokeObjectURL); urls = [];
    const filas = r.lineas.map((f, i) => {
      const x = c[i], nombre = f.nombre || f.sku, img = icono(f.sku);
      const texto = el("div", {}, el("strong", { textContent: nombre }));
      if (f.variante) texto.append(el("p", { textContent: f.variante }));
      if (x.texto) texto.append(el("p", { className: "pedido-texto", textContent: `«${x.texto}»` }));
      if (x.archivo) {
        texto.append(el("p", { className: "dato", textContent: `Archivo: ${x.archivo}` }));
        archivos.sacar(x.id).then((a) => {
          if (yo !== vuelta || !a?.type.startsWith("image/")) return;
          const u = URL.createObjectURL(a); urls.push(u);
          const foto = el("img", { src: u, alt: "Tu imagen", className: "es-foto" });
          foto.onload = () => img.replaceWith(foto);
        }).catch(() => {});
      }
      if (!x.texto && !x.archivo) texto.append(el("p", { className: "dato", textContent: "Lo que falte lo vemos por WhatsApp" }));
      if (f.unitario) texto.append(el("p", { className: "dato", textContent: f.unitario }));
      const n = el("input", { type: "number", min: 1, max: 9999, value: f.cantidad });
      n.inputMode = "numeric";
      n.setAttribute("aria-label", `Cantidad de ${nombre}`);
      n.addEventListener("change", () => {
        const v = entera(n.value); if (!v) { n.value = f.cantidad; return; }
        const k = leer(), y = k.find((z) => z.id === x.id); if (y) Object.assign(y, f.por_docena ? enDocenas(v) : { cantidad: v }); guardar(k); pintar();
      });
      const quitar = el("button", { type: "button", className: "quitar", textContent: "Quitar" });
      quitar.setAttribute("aria-label", `Quitar ${nombre}`);
      quitar.addEventListener("click", () => { guardar(leer().filter((z) => z.id !== x.id)); if (x.archivo) archivos.borrar(x.id); pintar(); });
      const abajo = el("div", { className: "renglon__abajo" }, n, quitar);
      if (f.por_docena) {
        abajo.prepend(conBotones(n, 1, () => n.dispatchEvent(new Event("change"))).caja);
      }
      if (f.error) abajo.append(el("span", { className: "mal", textContent: f.error }));
      if (f.consejo) abajo.append(el("span", { className: "bien", textContent: f.consejo }));
      return el("div", { className: "renglon" }, img, texto,
        el("p", { className: "renglon__importe", textContent: f.importe ? (f.desde ? "desde " : "") + f.importe : "—" }), abajo);
    });
    const resumen = el("div", { className: "resumen" }, el("p", { className: "suma", textContent: `Subtotal: ${r.subtotal}` }));
    if (r.aviso) resumen.append(el("p", { className: "mal", textContent: r.aviso }));
    resumen.append(el("p", { className: "nota-wa", textContent: "El seguimiento es por WhatsApp: ahí completas lo que falte y puedes cambiar tu imagen hasta que la confirmes." }));
    if (!pedir) resumen.append(el("button", { className: "boton boton--cta", type: "button", disabled: true, textContent: "Hacer pedido (próximamente)" }));
    cajaCarrito.replaceChildren(...filas, resumen);
  };

  // ---------- hacer pedido ----------
  const MIOS = "biaani-pedidos", misPedidos = $("[data-mis-pedidos]");
  const leerMios = () => { try { const x = JSON.parse(localStorage.getItem(MIOS)); return Array.isArray(x) ? x : []; } catch { return []; } };
  const listarMios = () => {
    const x = leerMios();
    misPedidos.hidden = !x.length;
    $("ul", misPedidos).replaceChildren(...x.map((p) => el("li", {}, el("a", { href: p.seguimiento, textContent: p.folio }))));
  };
  if (pedir) {
    listarMios();
    let clave = null, firma = "", enviando = false;
    pedir.addEventListener("input", () => { $("[data-pedir-error]", pedir).textContent = ""; });
    pedir.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (enviando) return;
      const error = $("[data-pedir-error]", pedir), boton = $("[type=submit]", pedir), f = pedir.elements;
      const falla = (texto, campo) => { error.textContent = texto; campo?.focus(); };
      error.textContent = "";
      if (f.nombre.value.trim().length < 2) return falla("Escribe tu nombre.", f.nombre);
      if (!/^(52|521)?[1-9]\d{9}$/.test(f.telefono.value.replace(/\D/g, ""))) return falla("Escribe tu WhatsApp a 10 dígitos.", f.telefono);
      enviando = boton.disabled = true; boton.textContent = "Enviando…";
      try {
        const c = leer(), envio = new FormData(), adjuntos = [], perdidos = [];
        for (const x of c) {
          const a = x.archivo ? await archivos.sacar(x.id).catch(() => null) : null;
          if (a) adjuntos.push([x.id, a]); else if (x.archivo) perdidos.push(x.archivo);
        }
        const datos = {
          nombre: f.nombre.value, telefono: f.telefono.value, entrega: f.entrega.value, total: totalVisto,
          notas: [f.notas.value.trim(), perdidos.length && `Archivos que faltaron: ${perdidos.join(", ")}`].filter(Boolean).join(" · ").slice(0, 500),
          lineas: c.map((x) => ({ sku: x.sku, variante: x.variante, cantidad: x.cantidad, sueltas: x.sueltas ?? 0, texto: x.texto,
            archivo: adjuntos.some(([id]) => id === x.id) ? adjuntos.findIndex(([id]) => id === x.id) : null })) };
        // Misma clave si reintenta lo mismo: el servidor no lo duplica
        const nueva = JSON.stringify([datos, c.map((x) => x.id)]);
        if (nueva !== firma) { firma = nueva; clave = uuid(); }
        envio.append("datos", JSON.stringify({ clave, ...datos }));
        envio.append("sitio", f.sitio.value);
        for (const [, a] of adjuntos) envio.append("archivos", a, a.name || "archivo");
        const r = await fetch(`${BASE}/api/pedido`, { method: "POST", body: envio });
        const p = await r.json().catch(() => ({}));
        if (!r.ok) { falla(p.error || "No pudimos enviar tu pedido. Intenta de nuevo."); if (r.status === 409) pintar(); return; }
        for (const x of c) if (x.archivo) archivos.borrar(x.id);
        guardar([]);
        try { localStorage.setItem(MIOS, JSON.stringify([{ folio: p.folio, seguimiento: p.seguimiento }, ...leerMios()].slice(0, 10))); } catch { /* sin espacio: queda en pantalla */ }
        $("[data-folio]", hecho).textContent = p.folio;
        $("[data-wa]", hecho).href = p.whatsapp;
        $("[data-ver-pedido]", hecho).href = p.seguimiento;
        hecho.hidden = false; f.notas.value = "";
        listarMios(); await pintar();
        $("h3", hecho).focus();
      } catch { falla("No hay conexión con la tienda. Tu carrito sigue aquí; intenta de nuevo."); }
      finally { enviando = boton.disabled = false; boton.textContent = "Hacer pedido"; }
    });
  }

  activar($("main [data-comprar]"));       // página directa de un producto
  if (location.hash === "#carrito") { history.replaceState(null, "", location.pathname); abrirCarrito(); }
  addEventListener("storage", contar);
  contar();
})();
