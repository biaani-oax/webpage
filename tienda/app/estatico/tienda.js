// Carrito: el navegador guarda sku, variante y cantidad; los precios los calcula el servidor.
(() => {
  const BASE = document.body.dataset.base, LLAVE = "biaani-carrito";
  const leer = () => { try { const c = JSON.parse(localStorage.getItem(LLAVE)); return Array.isArray(c) ? c : []; } catch { return []; } };
  const guardar = (c) => { localStorage.setItem(LLAVE, JSON.stringify(c)); contar(); };
  const contar = () => { document.querySelector("[data-cuenta]").textContent = leer().reduce((n, x) => n + x.cantidad, 0); };
  const el = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos); return e; };
  const icono = (sku) => el("img", { src: `${BASE}/icono/${encodeURIComponent(sku)}.svg`, alt: "" });
  const entera = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null; };
  const calcular = async (lineas) => {
    const r = await fetch(`${BASE}/api/carrito`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lineas }) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };

  // ---------- ficha ----------
  const form = document.querySelector("[data-comprar]");
  if (form && form.elements.cantidad) {
    const total = form.querySelector("[data-total]"), { variante, cantidad } = form.elements;
    let turno = 0;
    const linea = () => ({ sku: form.dataset.sku, variante: variante.value, cantidad: entera(cantidad.value) });
    const mostrar = async () => {
      const yo = ++turno, x = linea();
      if (!x.cantidad) { total.textContent = "Escribe una cantidad."; return; }
      try {
        const f = (await calcular([x])).lineas[0];
        if (yo !== turno) return;             // llegó tarde: ya hay otra cantidad
        total.replaceChildren(f.importe ? `Total: ${f.desde ? "desde " : ""}${f.importe}` : "");
        if (f.error) total.append(el("small", { className: "mal", textContent: f.error }));
        if (f.consejo) total.append(el("small", { className: "bien", textContent: f.consejo }));
      } catch { if (yo === turno) total.textContent = "No pudimos calcular el precio."; }
    };
    if (variante.tagName === "SELECT") variante.addEventListener("change", () => { cantidad.value = variante.selectedOptions[0].dataset.min; mostrar(); });
    cantidad.addEventListener("input", mostrar);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const x = linea(), c = leer();
      const ya = c.find((y) => y.sku === x.sku && y.variante === x.variante);
      if (ya) ya.cantidad = Math.min(9999, ya.cantidad + x.cantidad); else c.push(x);
      guardar(c);
      const aviso = document.querySelector("[data-agregado]");
      aviso.replaceChildren(icono(x.sku), el("span", {}, `Agregado: ${x.cantidad} × ${form.dataset.nombre}`));
      aviso.hidden = false;
      clearTimeout(aviso.t); aviso.t = setTimeout(() => { aviso.hidden = true; }, 3500);
    });
    mostrar();
  }

  // ---------- carrito ----------
  const caja = document.querySelector("[data-carrito]");
  const pintar = async () => {
    const c = leer();
    if (!c.length) { caja.replaceChildren(el("p", { textContent: "Tu carrito está vacío." })); return; }
    let r;
    try { r = await calcular(c); }
    catch { caja.replaceChildren(el("p", { className: "aviso aviso--error", textContent: "No pudimos cargar el carrito. Intenta de nuevo." })); return; }
    const mismo = (f) => (y) => y.sku === f.sku && y.variante === f.variante;
    const filas = r.lineas.map((f) => {
      const texto = el("div", {}, el("strong", { textContent: f.nombre || f.sku }));
      if (f.variante) texto.append(el("p", { textContent: f.variante }));
      if (f.unitario) texto.append(el("p", { className: "dato", textContent: `${f.unitario} c/u` }));
      const n = el("input", { type: "number", min: 1, max: 9999, value: f.cantidad });
      n.setAttribute("aria-label", `Cantidad de ${f.nombre || f.sku}`);
      n.addEventListener("change", () => {
        const v = entera(n.value); if (!v) { n.value = f.cantidad; return; }
        const k = leer(); k.find(mismo(f)).cantidad = v; guardar(k); pintar();
      });
      const quitar = el("button", { type: "button", className: "quitar", textContent: "Quitar" });
      quitar.addEventListener("click", () => { const m = mismo(f); guardar(leer().filter((y) => !m(y))); pintar(); });
      const abajo = el("div", { className: "renglon__abajo" }, n, quitar);
      if (f.error) abajo.append(el("span", { className: "mal", textContent: f.error }));
      if (f.consejo) abajo.append(el("span", { className: "bien", textContent: f.consejo }));
      return el("div", { className: "renglon" }, icono(f.sku), texto,
        el("p", { className: "renglon__importe", textContent: f.importe ? (f.desde ? "desde " : "") + f.importe : "—" }), abajo);
    });
    const resumen = el("div", { className: "resumen" }, el("p", { className: "suma", textContent: `Subtotal: ${r.subtotal}` }));
    if (r.aviso) resumen.append(el("p", { className: "mal", textContent: r.aviso }));
    resumen.append(el("button", { className: "boton boton--cta", type: "button", disabled: true, textContent: "Hacer pedido (próximamente)" }));
    caja.replaceChildren(...filas, resumen);
  };
  if (caja) pintar();
  contar();
})();
