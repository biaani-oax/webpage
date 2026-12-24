/* Tour del maker space · editor del panel (/plataforma/admin/tour).
   Arrastra una máquina para moverla, jala la esquina para cambiar su tamaño y llena su ficha a la derecha.
   Nada se publica hasta que presionas Guardar. Usa plano.js para dibujar igual que el tour público. */
(function () {
'use strict';
const P = window.TourPlano;
const { esc, n } = P;
const raiz = document.getElementById('te');
if (!raiz) return;
const $ = s => raiz.querySelector(s);
const URL_BASE = raiz.dataset.url || '';
const CSRF = raiz.dataset.csrf || '';
const DEMO = !!window.TOUR_DEMO;              // vista previa sin servidor: guarda en este navegador
const CLAVE_DEMO = 'biaani-tour-maker';
const TIPOS = JSON.parse(raiz.dataset.tipos || '{}');
const REJILLA = 5;

const lienzo = $('#te-lienzo');
const estado = $('#te-estado');
const forma = $('#te-forma');
const lista = $('#te-lista');
const listaPend = $('#te-pendientes');

let D = JSON.parse(document.getElementById('tour-datos').textContent);
if (DEMO) { try { D = JSON.parse(localStorage.getItem(CLAVE_DEMO)) || D; } catch (err) { /* nada guardado */ } }
let sel = (D.maquinas[0] || {}).id || null;
let pestana = 'maquina';
let sucio = false;

/* ---------- utilidades ---------- */
const maquina = id => D.maquinas.find(m => m.id === id);
const ajustar = v => Math.round(v / REJILLA) * REJILLA;
const slug = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'maquina';
function idLibre(base) {
  let id = base, i = 2;
  while (D.maquinas.some(m => m.id === id && m.id !== sel)) id = `${base}-${i++}`;
  return id;
}
function avisar(texto, tipo = 'info') {
  estado.textContent = texto;
  estado.dataset.tipo = tipo;
}
const BORRADOR = 'biaani-tour-borrador';
const sinMarcas = d => JSON.stringify(d, (k, v) => (k === '_nuevo' ? undefined : v));
let tGuardaBorrador = 0;
function ensuciar() {
  if (!sucio) { sucio = true; raiz.classList.add('te--sucio'); }
  avisar('Cambios sin guardar. Presiona Guardar para publicarlos en el tour.', 'pendiente');
  // Copia en este navegador por si se va la luz o vence la sesión antes de guardar.
  if (!DEMO) { clearTimeout(tGuardaBorrador); tGuardaBorrador = setTimeout(() => { try { localStorage.setItem(BORRADOR, sinMarcas(D)); } catch (err) { /* sin espacio */ } }, 600); }
}
function limpio(texto) {
  sucio = false;
  raiz.classList.remove('te--sucio');
  clearTimeout(tGuardaBorrador);
  try { localStorage.removeItem(BORRADOR); } catch (err) { /* nada */ }
  avisar(texto, 'ok');
}
addEventListener('beforeunload', e => { if (sucio) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- plano ---------- */
const svg = () => lienzo.querySelector('svg');

function dibujar() {
  lienzo.innerHTML = P.svgPlano(D, 'tm-svg te-svg');
  P.ajustarEtiquetas(lienzo, D);
  marcarSeleccion();
  dibujarLista();
}

function redibujarZona(m) {
  const vieja = lienzo.querySelector(`.zona[data-id="${CSS.escape(m.id)}"]`);
  if (!vieja) return dibujar();
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  tmp.innerHTML = P.zona(m);
  const nueva = tmp.firstElementChild;
  vieja.replaceWith(nueva);
  P.ajustarEtiqueta(nueva, m);
  marcarSeleccion();
}

function marcarSeleccion() {
  lienzo.querySelectorAll('.zona').forEach(z => {
    const es = z.dataset.id === sel;
    z.setAttribute('aria-current', es ? 'true' : 'false');
    z.querySelector('.te-asa')?.remove();
    if (es) {
      const m = maquina(sel);
      z.insertAdjacentHTML('beforeend',
        `<g class="te-asa" data-asa="1"><rect x="${n(m.w) - 14}" y="${n(m.h) - 14}" width="28" height="28" rx="8"/>
         <path d="M${n(m.w) - 6} ${n(m.h) + 6} l12 -12 M${n(m.w) + 1} ${n(m.h) + 6} l5 -5"/></g>`);
    }
  });
  lista.querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-current', b.dataset.id === sel ? 'true' : 'false'));
}

function dibujarLista() {
  lista.innerHTML = D.maquinas.map((m, i) =>
    `<button type="button" data-id="${esc(m.id)}" aria-current="${m.id === sel}"><span class="te-num">${i + 1}</span>${esc(m.nombre)}</button>`
  ).join('') + '<button type="button" class="te-mas" data-accion="agregar">+ Agregar máquina</button>';
}

/* Arrastrar: mover desde cualquier parte; cambiar tamaño desde la esquina (asa). */
let arrastre = null;
function punto(e) {
  const s = svg(), pt = s.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(s.getScreenCTM().inverse());
}
lienzo.addEventListener('pointerdown', e => {
  const z = e.target.closest('.zona');
  if (!z || e.button > 0) return;
  e.preventDefault();
  if (sel !== z.dataset.id) seleccionar(z.dataset.id, false);
  const m = maquina(sel), p = punto(e);
  arrastre = { m, p, x: n(m.x), y: n(m.y), w: n(m.w), h: n(m.h), tam: !!e.target.closest('[data-asa]'), movio: false };
  svg().setPointerCapture(e.pointerId);
  z.classList.add('te-arrastrando');
});
lienzo.addEventListener('pointermove', e => {
  if (!arrastre) return;
  const p = punto(e), a = arrastre, dx = p.x - a.p.x, dy = p.y - a.p.y;
  if (!a.movio && Math.hypot(dx, dy) < 3) return;
  a.movio = true;
  if (a.tam) {
    a.m.w = Math.max(20, ajustar(a.w + dx));
    a.m.h = Math.max(20, ajustar(a.h + dy));
    redibujarZona(a.m);
  } else {
    a.m.x = ajustar(a.x + dx);
    a.m.y = ajustar(a.y + dy);
    const z = lienzo.querySelector(`.zona[data-id="${CSS.escape(a.m.id)}"]`);
    z.setAttribute('transform', `translate(${a.m.x} ${a.m.y})`);
  }
  llenarMedidas();
});
function soltar() {
  if (!arrastre) return;
  lienzo.querySelector('.te-arrastrando')?.classList.remove('te-arrastrando');
  if (arrastre.movio) ensuciar();
  arrastre = null;
}
lienzo.addEventListener('pointerup', soltar);
lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('keydown', e => {
  const z = e.target.closest('.zona');
  if (!z) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionar(z.dataset.id); forma.querySelector('input, textarea')?.focus(); return; }
  const flechas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!flechas[e.key]) return;
  e.preventDefault();
  if (sel !== z.dataset.id) seleccionar(z.dataset.id, false);
  const m = maquina(sel), paso = e.shiftKey ? 20 : REJILLA, [dx, dy] = flechas[e.key];
  if (e.altKey) { m.w = Math.max(20, n(m.w) + dx * paso); m.h = Math.max(20, n(m.h) + dy * paso); }
  else { m.x = n(m.x) + dx * paso; m.y = n(m.y) + dy * paso; }
  redibujarZona(m);
  lienzo.querySelector(`.zona[data-id="${CSS.escape(m.id)}"]`)?.focus();
  llenarMedidas();
  ensuciar();
});

/* ---------- formulario ---------- */
const lineas = v => (Array.isArray(v) ? v : []).join('\n');
const deLineas = t => t.split('\n').map(x => x.trim()).filter(Boolean);

const CAMPOS_MAQUINA = [
  { t: 'grupo', titulo: 'Lo básico' },
  { k: 'nombre', e: 'Nombre', ayuda: 'Sale en el plano y como título de la ficha.' },
  { k: 'resumen', e: 'Resumen (una línea)', ayuda: 'Sale en el globo al pasar el cursor.', area: 2 },
  { k: 'tipo', e: 'Dibujo', select: () => TIPOS },
  { t: 'svg' },
  { t: 'medidas' },
  { k: 'etiqueta', e: 'Dónde va el nombre', select: () => ({ abajo: 'Abajo', arriba: 'Arriba', izq: 'Izquierda', der: 'Derecha', 'abajo-der': 'Abajo a la derecha', 'abajo-izq': 'Abajo a la izquierda' }) },
  { k: 'cantidad', e: 'Cuántas se dibujan', num: [1, 8], si: m => ['impresora3d', 'ia'].includes(m.tipo) && !m.svg },
  { k: 'rotulos', e: 'Rótulo de cada una (uno por renglón)', lista: 3, ayuda: 'Si un rótulo dice «mini», esa impresora se dibuja más chica.', si: m => ['impresora3d', 'ia'].includes(m.tipo) && !m.svg },
  { k: 'sillas', e: 'Sillas', num: [0, 20], si: m => m.tipo === 'mesa' && !m.svg },
  { t: 'grupo', titulo: 'La ficha' },
  { k: 'que_hace', e: '¿Qué hace?', area: 4 },
  { k: 'como_funciona', e: '¿Cómo funciona? (un paso por renglón)', lista: 4 },
  { k: 'productos', e: 'Lo que puedes encontrar (uno por renglón)', lista: 4 },
  { k: 'materiales', e: 'Materiales (uno por renglón)', lista: 3 },
  { k: 'herramientas', e: 'Herramientas (una por renglón)', lista: 3 },
  { k: 'modelo', e: 'Equipo / modelo' },
  { k: 'video', e: 'Video', ayuda: 'Enlace de YouTube, o la ruta de un mp4 del sitio (/videos/laser.mp4). Vacío: sin video.' },
  { k: 'poster', e: 'Portada del video mp4 (opcional)', ayuda: 'Ruta de una imagen del sitio.' },
  { t: 'grupo', titulo: 'Avanzado' },
  { k: 'id', e: 'Identificador', ayuda: 'Para el enlace directo (tour#id). Minúsculas, números y guiones.' }
];

const CAMPOS_SITIO = [
  { t: 'grupo', titulo: 'Textos del tour' },
  { k: 'sitio.titulo', e: 'Título' },
  { k: 'sitio.subtitulo', e: 'Subtítulo', area: 3 },
  { k: 'sitio.pista', e: 'Instrucción para el visitante', area: 2 },
  { k: 'sitio.tienda', e: 'Enlace de la tienda', ayuda: 'Botón «Ver productos en la tienda» de cada ficha. Mientras diga -definir- sale desactivado.' },
  { t: 'grupo', titulo: 'Tamaño del dibujo y del salón' },
  { k: 'plano.ancho', e: 'Ancho del dibujo', num: [400, 4000] },
  { k: 'plano.alto', e: 'Alto del dibujo', num: [300, 4000] },
  { k: 'espacio.x', e: 'Salón: margen izquierdo', num: [0, 4000] },
  { k: 'espacio.y', e: 'Salón: margen de arriba', num: [0, 4000] },
  { k: 'espacio.w', e: 'Salón: ancho', num: [100, 4000] },
  { k: 'espacio.h', e: 'Salón: alto', num: [100, 4000] }
];

function obtener(obj, ruta) { return ruta.split('.').reduce((o, k) => (o || {})[k], obj); }
function poner(obj, ruta, v) {
  const partes = ruta.split('.'), ult = partes.pop();
  const dest = partes.reduce((o, k) => (o[k] = o[k] || {}), obj);
  dest[ult] = v;
}

function campoHTML(c, obj) {
  if (c.t === 'grupo') return `<h3 class="te-grupo">${esc(c.titulo)}</h3>`;
  if (c.t === 'svg') {
    return `<div class="te-svg-campo">
      <span class="campo__etiqueta">Dibujo propio (SVG)</span>
      ${obj.svg ? '<p class="campo__ayuda">Esta máquina usa tu dibujo. «Dibujo» queda de respaldo.</p>' : '<p class="campo__ayuda">Opcional. Diséñalo vista desde arriba; se estira al tamaño de la máquina sin deformarse.</p>'}
      <div class="te-botones">
        <label class="boton boton--chico">Subir SVG<input type="file" accept=".svg,image/svg+xml" data-accion="svg" hidden></label>
        ${obj.svg ? '<button type="button" class="boton boton--chico" data-accion="quitar-svg">Quitar mi dibujo</button>' : ''}
      </div></div>`;
  }
  if (c.t === 'medidas') {
    return `<fieldset class="te-medidas"><legend class="campo__etiqueta">Lugar y tamaño</legend>
      ${[['x', 'Izquierda'], ['y', 'Arriba'], ['w', 'Ancho'], ['h', 'Alto']].map(([k, e]) =>
        `<label class="campo"><span class="campo__ayuda">${e}</span><input type="number" step="5" data-k="${k}" data-num="1" value="${n(obj[k])}"></label>`).join('')}
      <p class="campo__ayuda te-medidas__ayuda">También puedes arrastrarla en el plano y jalar su esquina. Flechas: mover · Alt + flechas: tamaño · Shift: pasos grandes.</p>
    </fieldset>`;
  }
  if (c.si && !c.si(obj)) return '';
  const v = obtener(obj, c.k);
  const ayuda = c.ayuda ? `<span class="campo__ayuda">${esc(c.ayuda)}</span>` : '';
  let control;
  if (c.select) {
    const ops = c.select();
    control = `<select data-k="${c.k}">${Object.entries(ops).map(([val, t]) => `<option value="${esc(val)}"${val === (v || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  } else if (c.lista) {
    control = `<textarea data-k="${c.k}" data-lista="1" rows="${c.lista}">${esc(lineas(v))}</textarea>`;
  } else if (c.area) {
    control = `<textarea data-k="${c.k}" rows="${c.area}">${esc(v ?? '')}</textarea>`;
  } else if (c.num) {
    control = `<input type="number" data-k="${c.k}" data-num="1" min="${c.num[0]}" max="${c.num[1]}" value="${v ?? ''}">`;
  } else {
    control = `<input type="text" data-k="${c.k}" value="${esc(v ?? '')}">`;
  }
  const marcado = String(v ?? '').includes(P.DEF) || (Array.isArray(v) && v.some(x => String(x).includes(P.DEF)));
  return `<label class="campo${marcado ? ' te-def' : ''}"><span class="campo__etiqueta">${esc(c.e)}</span>${control}${ayuda}</label>`;
}

function llenarForma() {
  raiz.querySelectorAll('[data-pestana]').forEach(b => b.setAttribute('aria-selected', b.dataset.pestana === pestana ? 'true' : 'false'));
  if (pestana === 'sitio') {
    forma.innerHTML = CAMPOS_SITIO.map(c => campoHTML(c, D)).join('');
    return;
  }
  const m = maquina(sel);
  if (!m) {
    forma.innerHTML = '<p class="te-vacio">Elige una máquina en el plano o en la lista, o agrega una nueva.</p>';
    return;
  }
  const i = D.maquinas.indexOf(m);
  forma.innerHTML = `
    <div class="te-acciones-ficha">
      <button type="button" class="boton boton--chico" data-accion="subir"${i === 0 ? ' disabled' : ''}>↑ Antes en el recorrido</button>
      <button type="button" class="boton boton--chico" data-accion="bajar"${i === D.maquinas.length - 1 ? ' disabled' : ''}>↓ Después</button>
      <button type="button" class="boton boton--chico" data-accion="duplicar">Duplicar</button>
      <button type="button" class="boton boton--chico te-peligro" data-accion="quitar">Quitar</button>
    </div>` + CAMPOS_MAQUINA.map(c => campoHTML(c, m)).join('');
}

function llenarMedidas() {
  const m = maquina(sel);
  if (!m || pestana !== 'maquina') return;
  forma.querySelectorAll('.te-medidas input').forEach(inp => {
    if (document.activeElement !== inp) inp.value = n(m[inp.dataset.k]);
  });
}

function seleccionar(id, conForma = true) {
  sel = id;
  pestana = 'maquina';
  marcarSeleccion();
  if (conForma) llenarForma(); else { llenarForma(); }
}

forma.addEventListener('input', e => {
  const el = e.target, k = el.dataset.k;
  if (!k) return;
  let v = el.value;
  if (el.dataset.num) { if (v === '') return; v = Number(v); }
  if (el.dataset.lista) v = deLineas(v);
  if (pestana === 'sitio') {
    poner(D, k, v);
    if (/^(plano|espacio)\./.test(k)) dibujar();
    ensuciar();
    return;
  }
  const m = maquina(sel);
  if (!m) return;
  if (k === 'id') {
    const nuevo = slug(v);
    if (D.maquinas.some(o => o !== m && o.id === nuevo)) { avisar(`Ya hay una máquina con el id «${nuevo}».`, 'error'); return; }
    m.id = nuevo; sel = nuevo;
    dibujar();
  } else {
    m[k] = v;
    if (k === 'nombre' && m._nuevo) { m.id = idLibre(slug(v)); sel = m.id; const campoId = forma.querySelector('[data-k="id"]'); if (campoId) campoId.value = m.id; dibujar(); }
    else redibujarZona(m);
    if (k === 'nombre') dibujarLista(), marcarSeleccion();
  }
  ensuciar();
});
forma.addEventListener('change', e => {
  const k = e.target.dataset.k;
  if (k === 'tipo') llenarForma();                // muestra u oculta cantidad, sillas, rótulos
  if (e.target.dataset.accion === 'svg') subirSVG(e.target.files[0]);
  e.target.closest('.campo')?.classList.toggle('te-def', String(e.target.value).includes(P.DEF));
});

/* ---------- acciones ---------- */
async function pedir(ruta, cuerpo) {
  const r = await fetch(URL_BASE + ruta, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF },
    body: JSON.stringify(cuerpo || {})
  });
  let j = {};
  try { j = await r.json(); } catch (err) {
    const porQue = r.redirected ? 'Tu sesión venció. Descarga una copia (Más → Descargar copia), recarga y vuelve a entrar.'
      : r.status === 403 ? 'La página se quedó vieja. Descarga una copia (Más → Descargar copia) y recarga.'
      : r.status === 503 ? 'La base de datos no contesta. Tus cambios siguen aquí; intenta de nuevo en un momento.'
      : `El servidor contestó ${r.status}.`;
    j = { ok: false, mensaje: porQue };
  }
  if (!r.ok || !j.ok) throw new Error(j.mensaje || `Error ${r.status}`);
  return j;
}

async function subirSVG(archivo) {
  const m = maquina(sel);
  if (!archivo || !m) return;
  if (archivo.size > 200000) { avisar('Ese SVG pesa más de 200 KB. Simplifícalo o expórtalo sin fotos incrustadas.', 'error'); return; }
  const texto = await archivo.text();
  try {
    m.svg = DEMO ? texto : (await pedir('/svg', { svg: texto })).svg;
    llenarForma();
    redibujarZona(m);
    ensuciar();
  } catch (err) { avisar(err.message, 'error'); }
}

function nuevaMaquina(base) {
  const e = D.espacio || { x: 40, y: 40, w: 1120, h: 680 };
  const m = Object.assign({
    nombre: 'Máquina nueva', tipo: 'otro', w: 160, h: 110, etiqueta: 'abajo',
    resumen: P.DEF, que_hace: P.DEF, como_funciona: [], productos: [], video: ''
  }, base ? JSON.parse(JSON.stringify(base)) : {});
  m.x = ajustar(base ? n(base.x) + 30 : n(e.x) + n(e.w) / 2 - n(m.w) / 2);
  m.y = ajustar(base ? n(base.y) + 30 : n(e.y) + n(e.h) / 2 - n(m.h) / 2);
  if (base) m.nombre = `${base.nombre} (copia)`;
  m.id = idLibre(slug(m.nombre));
  m._nuevo = true;
  return m;
}

const acciones = {
  agregar() {
    const m = nuevaMaquina();
    D.maquinas.push(m);
    sel = m.id; pestana = 'maquina';
    dibujar(); llenarForma(); ensuciar();
    forma.querySelector('[data-k="nombre"]')?.select();
  },
  duplicar() {
    const base = maquina(sel); if (!base) return;
    const m = nuevaMaquina(base);
    D.maquinas.splice(D.maquinas.indexOf(base) + 1, 0, m);
    sel = m.id; dibujar(); llenarForma(); ensuciar();
  },
  quitar() {
    const m = maquina(sel); if (!m) return;
    if (!confirm(`¿Quitar «${m.nombre}» del tour? Si te equivocas, no guardes (o usa «Deshacer último guardado»).`)) return;
    const i = D.maquinas.indexOf(m);
    D.maquinas.splice(i, 1);
    sel = (D.maquinas[i] || D.maquinas[i - 1] || {}).id || null;
    dibujar(); llenarForma(); ensuciar();
  },
  subir() { mover(-1); },
  bajar() { mover(1); },
  recuperar() {
    try { D = JSON.parse(localStorage.getItem(BORRADOR)); } catch (err) { return; }
    sel = (D.maquinas[0] || {}).id || null;
    dibujar(); llenarForma(); ensuciar();
    avisar('Recuperé tu borrador. Revisa y presiona Guardar para publicarlo.', 'pendiente');
  },
  descartar() { try { localStorage.removeItem(BORRADOR); } catch (err) { /* nada */ } avisar('Borrador descartado.', 'ok'); },
  'quitar-svg'() { const m = maquina(sel); if (!m) return; delete m.svg; llenarForma(); redibujarZona(m); ensuciar(); },
  async guardar() {
    const datos = JSON.parse(JSON.stringify(D, (k, v) => (k === '_nuevo' ? undefined : v)));
    if (DEMO) {
      try { localStorage.setItem(CLAVE_DEMO, JSON.stringify(datos)); } catch (err) { avisar('Este navegador no deja guardar aquí.', 'error'); return; }
      limpio('Guardado en este navegador (vista previa). En la plataforma se guarda para todos.');
      return;
    }
    avisar('Guardando…');
    try {
      const j = await pedir('/guardar', datos);
      D = j.datos;
      if (!maquina(sel)) sel = (D.maquinas[0] || {}).id || null;
      dibujar(); llenarForma(); pendientes(j.pendientes);
      limpio(j.mensaje);
      $('[data-accion="deshacer"]').disabled = false;
    } catch (err) { avisar(err.message, 'error'); }
  },
  async deshacer() {
    if (DEMO) { avisar('En la vista previa no hay guardados anteriores.', 'error'); return; }
    if (!confirm('¿Regresar al guardado anterior? Lo que tienes ahora se puede recuperar con este mismo botón.')) return;
    try {
      const j = await pedir('/deshacer');
      D = j.datos; sel = (D.maquinas[0] || {}).id || null;
      dibujar(); llenarForma(); pendientes(j.pendientes);
      limpio(j.mensaje);
    } catch (err) { avisar(err.message, 'error'); }
  },
  async ejemplo() {
    if (!confirm('¿Cargar el tour de ejemplo en el editor? No se publica hasta que guardes.')) return;
    try {
      D = DEMO ? JSON.parse(document.getElementById('tour-datos').textContent) : (await pedir('/ejemplo')).datos;
      sel = (D.maquinas[0] || {}).id || null;
      dibujar(); llenarForma(); ensuciar();
    } catch (err) { avisar(err.message, 'error'); }
  },
  exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(D, (k, v) => (k === '_nuevo' ? undefined : v), 2)], { type: 'application/json' }));
    a.download = 'tour-maker.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  importar() { $('#te-importar').click(); }
};

function mover(d) {
  const m = maquina(sel), i = D.maquinas.indexOf(m), j = i + d;
  if (!m || j < 0 || j >= D.maquinas.length) return;
  D.maquinas.splice(i, 1);
  D.maquinas.splice(j, 0, m);
  dibujarLista(); marcarSeleccion(); llenarForma(); ensuciar();
}

raiz.addEventListener('click', e => {
  const b = e.target.closest('[data-accion]');
  if (b && acciones[b.dataset.accion] && b.tagName !== 'INPUT') { acciones[b.dataset.accion](); return; }
  const p = e.target.closest('[data-pestana]');
  if (p) { pestana = p.dataset.pestana; llenarForma(); return; }
  const item = e.target.closest('#te-lista [data-id]');
  if (item) seleccionar(item.dataset.id);
});

$('#te-importar').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const nuevo = JSON.parse(await f.text());
    if (!Array.isArray(nuevo.maquinas)) throw new Error('Ese archivo no parece un tour (no trae «maquinas»).');
    D = nuevo; sel = (D.maquinas[0] || {}).id || null;
    dibujar(); llenarForma(); ensuciar();
    avisar('Archivo cargado. Revisa el plano y presiona Guardar para publicarlo.', 'pendiente');
  } catch (err) { avisar(`No pude leer el archivo: ${err.message}`, 'error'); }
});

addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); acciones.guardar(); }
});

function pendientes(lista_) {
  if (!listaPend || !lista_) return;
  listaPend.closest('details').hidden = !lista_.length;
  listaPend.closest('details').querySelector('summary span').textContent = lista_.length;
  listaPend.innerHTML = lista_.map(t => `<li>${esc(t)}</li>`).join('');
}

/* ---------- arranque ---------- */
dibujar();
llenarForma();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => P.ajustarEtiquetas(lienzo, D));
avisar(DEMO ? 'Vista previa del editor: lo que guardes se queda solo en este navegador.' : 'Todo guardado.', 'ok');
let borrador = null;
try { borrador = !DEMO && localStorage.getItem(BORRADOR); } catch (err) { /* sin acceso */ }
if (borrador && borrador !== sinMarcas(D)) {
  estado.dataset.tipo = 'pendiente';
  estado.innerHTML = 'Hay cambios sin guardar de la última vez. <button type="button" class="boton boton--chico" data-accion="recuperar">Recuperar</button> <button type="button" class="boton boton--chico" data-accion="descartar">Descartar</button>';
}
})();
