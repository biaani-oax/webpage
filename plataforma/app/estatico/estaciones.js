// Estaciones de trabajo: pide el estado a la plataforma (que lo pide a la rpi3b) cada pocos segundos
// y dibuja una tarjeta por equipo. Todo el texto que llega se pone con textContent: nada de innerHTML.
// Con la pestaña oculta no consulta nada.
(function () {
  const raiz = document.getElementById("estaciones");
  if (!raiz) return;
  const lista = document.getElementById("estaciones-lista");
  const linea = document.getElementById("estaciones-estado");
  const URL_BASE = raiz.dataset.url;
  const ESTADOS = { encendida: "Encendida", apagada: "Apagada", encendiendo: "Encendiendo…", apagando: "Apagándose…" };
  let ocupado = false, rapido = 0, ciclo = 0, mensajeHasta = 0;

  function el(etiqueta, clase, texto) {
    const n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto !== undefined && texto !== null) n.textContent = texto;
    return n;
  }

  function hace(seg) {
    if (seg < 90) return "hace un momento";
    if (seg < 5400) return "hace " + Math.round(seg / 60) + " min";
    if (seg < 172800) return "hace " + Math.round(seg / 3600) + " h";
    return "hace " + Math.round(seg / 86400) + " días";
  }

  function barra(etiqueta, uso, detalle) {
    const fila = el("div", "medidor");
    fila.append(el("span", "medidor__etiqueta", etiqueta));
    const pista = el("span", "medidor__pista");
    const relleno = el("span", "medidor__relleno" + (uso >= 90 ? " es-alto" : uso >= 70 ? " es-medio" : ""));
    relleno.style.width = Math.max(0, Math.min(100, uso)) + "%";
    pista.append(relleno);
    fila.append(pista, el("span", "medidor__valor", detalle));
    return fila;
  }

  function tarjeta(e, inf, actualizando) {
    const t = el("article", "tarjeta-panel estacion estacion--" + e.estado);
    const cab = el("header", "estacion__cabeza");
    const titulo = el("div");
    titulo.append(el("h2", null, e.nombre));
    if (e.descripcion) titulo.append(el("p", "estacion__desc", e.descripcion));
    cab.append(titulo, el("span", "chip chip--estado estacion__chip", ESTADOS[e.estado] || e.estado));
    t.append(cab);

    const datos = [hace(e.hace_seg).replace("hace ", "desde hace ")];
    if (e.ms !== null && e.ms !== undefined) datos.unshift(e.ms + " ms");
    if (e.tipo === "portero") datos.push("la que manda las órdenes");
    t.append(el("p", "estacion__datos", datos.join(" · ")));

    const din = inf && inf.dinamico;
    const fic = inf && inf.estatico;
    if (e.estado === "encendida" && din) {
      const m = el("div", "estacion__medidores");
      if (typeof din.cpu === "number") m.append(barra("CPU", din.cpu, Math.round(din.cpu) + " %"));
      if (din.ram_total_mb) {
        const usada = din.ram_total_mb - (din.ram_libre_mb || 0);
        m.append(barra("RAM", 100 * usada / din.ram_total_mb, (usada / 1024).toFixed(1) + " / " + (din.ram_total_mb / 1024).toFixed(1) + " GB"));
      }
      (din.discos || []).slice(0, 2).forEach((d) => m.append(barra("Disco " + d.punto, d.uso, d.libre_gb + " GB libres")));
      t.append(m);
      const extra = [];
      if (typeof din.temperatura === "number") extra.push(Math.round(din.temperatura) + " °C");
      if (din.encendida_seg) extra.push("encendida " + hace(din.encendida_seg).replace("hace ", "desde hace "));
      const act = Object.entries(din.actividad || {}).map(([k, n]) => (n > 1 ? n + "× " : "") + k);
      if (act.length) extra.push("ocupada: " + act.join(", "));
      if ((din.claude || []).length) extra.push(din.claude.length + " sesión(es) de Claude");
      if (extra.length) t.append(el("p", "estacion__datos", extra.join(" · ")));
      const caidos = (din.servicios || []).filter((s) => s.estado !== "activo");
      if ((din.servicios || []).length) {
        const sv = el("p", "estacion__servicios");
        din.servicios.forEach((s) => sv.append(el("span", "chip chip--estado" + (s.estado === "activo" ? "" : " es-caido"), s.nombre)));
        t.append(sv);
      }
      if (caidos.length) t.classList.add("estacion--alerta");
    } else if (inf && inf.error && e.estado === "encendida") {
      t.append(el("p", "estacion__datos", "Sin informe: " + inf.error));
    }
    if (fic) {
      const partes = [fic.modelo, fic.cpu, fic.ram_mb ? Math.round(fic.ram_mb / 1024) + " GB RAM" : null, fic.gpu, fic.sistema].filter(Boolean);
      if (partes.length) t.append(el("p", "estacion__ficha", partes.join(" · ")));
    }
    if (actualizando) t.append(el("p", "estacion__ficha", "Actualizando informe…"));

    const acciones = el("div", "estacion__acciones");
    if (e.puede_encender && e.estado === "apagada") acciones.append(boton("Encender", "encender", e, false));
    if (e.puede_apagar && e.estado === "encendida") {
      const texto = e.apagar_es === "suspender" ? "Suspender" : "Apagar";
      acciones.append(boton(texto, "apagar", e, true));
    }
    if (acciones.childNodes.length) t.append(acciones);
    return t;
  }

  function boton(texto, accion, e, peligro) {
    const b = el("button", "boton boton--chico" + (peligro ? " boton--peligro" : " boton--cta"), texto);
    b.type = "button";
    b.addEventListener("click", async () => {
      if (peligro) {
        let aviso = "¿" + texto + " " + e.nombre + "?";
        if (e.nombre === "bln50") aviso += "\n\nbln50 es el servidor de la página, Moodle y esta plataforma: todo quedará fuera de línea hasta que la enciendas.";
        if (!confirm(aviso)) return;
      }
      b.disabled = true;
      try {
        const r = await fetch(URL_BASE + "/" + accion + "/" + encodeURIComponent(e.nombre), {
          method: "POST", credentials: "same-origin",
          headers: { "X-CSRF": raiz.dataset.csrf, Accept: "application/json" },
        });
        const d = await r.json().catch(() => ({ mensaje: "Respuesta inesperada (HTTP " + r.status + ")." }));
        linea.textContent = d.mensaje || (d.ok ? "Listo." : "No se pudo.");
        mensajeHasta = Date.now() + 20000;   // que el mensaje se lea antes de volver al resumen
      } catch (err) {
        linea.textContent = "Sin conexión con la plataforma.";
      }
      rapido = 12;            // durante ~1 min revisa más seguido para ver el cambio
      actualizar(true);
    });
    return b;
  }

  async function actualizar(forzar) {
    if (ocupado || (document.hidden && !forzar)) return;
    ocupado = true;
    try {
      const r = await fetch(URL_BASE + "/estado", { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (r.redirected || r.status === 401 || r.status === 403) { location.reload(); return; }
      const d = await r.json();
      if (!d.ok) {
        linea.textContent = d.error || "La rpi3b no contestó.";
      } else {
        const act = new Set(d.actualizando || []);
        lista.replaceChildren(...d.equipos.map((e) => tarjeta(e, (d.informes || {})[e.nombre], act.has(e.nombre))));
        const n = d.equipos.filter((e) => e.estado === "encendida").length;
        if (Date.now() > mensajeHasta) linea.textContent = n + " de " + d.equipos.length + " encendidas · " + new Date().toLocaleTimeString("es-MX");
      }
    } catch (err) {
      linea.textContent = "Sin conexión con la plataforma; se reintenta sola.";
    } finally {
      ocupado = false;
    }
  }

  actualizar(true);
  setInterval(() => {
    if (rapido > 0) { rapido--; actualizar(); return; }
    if (++ciclo % 3 === 0) actualizar();               // normal: cada 15 s
  }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) actualizar(true); });
})();
