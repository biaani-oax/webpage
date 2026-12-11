// Chatbot → Modelo: desplegable con los modelos instalados en el Ollama elegido.
// «Otro…» muestra un campo para escribir el nombre. Al cambiar de máquina o de proveedor
// se vuelve a pedir la lista (GET /admin/chatbot/modelos). Sin JS el formulario sigue funcionando.
(function () {
  const caja = document.getElementById("campo-modelo");
  if (!caja) return;
  const lista = document.getElementById("modelo");
  const otro = document.getElementById("modelo-otro");
  const estado = document.getElementById("modelos-estado");
  const boton = document.getElementById("modelos-actualizar");
  const proveedor = document.querySelector('select[name="proveedor"]');
  const host = document.querySelector('input[name="host"]');
  const OTRO = caja.dataset.otro;

  // Con lista: el select manda «modelo» y el campo libre «modelo_otro» (solo si eligió Otro).
  // Sin lista: el campo libre es «modelo».
  function modo(conLista) {
    lista.hidden = lista.disabled = !conLista;
    otro.name = conLista ? "modelo_otro" : "modelo";
    otro.hidden = conLista && lista.value !== OTRO;
  }

  function actual() {
    return !lista.disabled && lista.value !== OTRO ? lista.value : otro.value.trim();
  }

  function opcion(valor, texto, elegida) {
    const o = document.createElement("option");
    o.value = valor; o.textContent = texto; o.selected = !!elegida;
    return o;
  }

  async function cargar() {
    if (proveedor && proveedor.value !== "ollama") {
      const v = actual();
      modo(false); otro.value = v;
      boton.hidden = true;
      estado.textContent = "Escribe el nombre exacto del modelo en esa API.";
      return;
    }
    boton.hidden = false;
    const previo = actual();
    estado.textContent = "Buscando modelos instalados…";
    try {
      const p = new URLSearchParams({ host: host ? host.value.trim() : "" });
      const r = await fetch(caja.dataset.url + "?" + p, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (r.redirected || r.status === 401 || r.status === 403) { location.reload(); return; }
      const d = await r.json();
      if (!d.ok || !d.modelos.length) {
        modo(false); otro.value = previo;
        estado.textContent = !d.ok
          ? "No pude leer los modelos de esa máquina (¿Ollama apagado o la URL no es correcta?). Escribe el nombre a mano."
          : "Esa máquina no tiene modelos descargados (ollama pull …). Escribe el nombre a mano.";
        return;
      }
      lista.replaceChildren();
      let hay = false;
      for (const m of d.modelos) {
        const elegido = m.nombre === previo;
        hay = hay || elegido;
        lista.append(opcion(m.nombre, m.detalle ? `${m.nombre} (${m.detalle})` : m.nombre, elegido));
      }
      if (previo && !hay) lista.append(opcion(previo, `${previo} (no está instalado en esa máquina)`, true));
      lista.append(opcion(OTRO, "Otro (escribir el nombre)…"));
      otro.value = "";
      modo(true);
      const n = d.modelos.length;
      estado.textContent = `${n} modelo${n === 1 ? "" : "s"} instalado${n === 1 ? "" : "s"} en esa máquina.`;
    } catch (e) {
      estado.textContent = "No pude consultar la lista. Revisa tu conexión y pulsa «Actualizar lista».";
    }
  }

  lista.addEventListener("change", () => {
    otro.hidden = lista.value !== OTRO;
    if (!otro.hidden) otro.focus();
  });
  boton.addEventListener("click", cargar);
  if (proveedor) proveedor.addEventListener("change", cargar);
  if (host) host.addEventListener("change", cargar);
})();
