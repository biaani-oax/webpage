/* Conoce la academia · editor del panel (/plataforma/admin/academia).
   Arrastra un bloque para moverlo, jala su esquina para cambiar su tamaño y llena su contenido a la derecha.
   Nada se publica hasta que presionas Guardar. */
(function () {
'use strict';
const raiz = document.getElementById('te');
if (!raiz) return;
const $ = s => raiz.querySelector(s);
const URL_BASE = raiz.dataset.url || '';
const CSRF = raiz.dataset.csrf || '';
const DEMO = !!window.TOUR_DEMO;
const CLAVE_DEMO = 'biaani-academia';
const BORRADOR = 'biaani-academia-borrador';
const OP = JSON.parse(raiz.dataset.opciones || '{}');
const ICONOS = Object.fromEntries((OP.ICONOS || []).map(i => [i, i]));
const DEF = '-definir-';
const REJILLA = 5;
const n = v => Number(v) || 0;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const lienzo = $('#te-lienzo');
const estado = $('#te-estado');
const forma = $('#te-forma');
const lista = $('#te-lista');
const listaPend = $('#te-pendientes');

let D = JSON.parse(document.getElementById('academia-datos').textContent);
if (DEMO) { try { D = JSON.parse(localStorage.getItem(CLAVE_DEMO)) || D; } catch (err) { /* nada */ } }
let sel = (D.bloques[0] || {}).id || null;
let pestana = 'bloque';
let sucio = false;
let tBorrador = 0;

const bloque = id => D.bloques.find(b => b.id === id);
const ajustar = v => Math.round(v / REJILLA) * REJILLA;
const slug = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'bloque';
const sinMarcas = d => JSON.stringify(d, (k, v) => (k === '_nuevo' ? undefined : v));
function idLibre(base, actual) {
  let id = base, i = 2;
  while (D.bloques.some(b => b.id === id && b !== actual)) id = `${base}-${i++}`;
  return id;
}
function avisar(texto, tipo = 'info') { estado.textContent = texto; estado.dataset.tipo = tipo; }
function ensuciar() {
  if (!sucio) { sucio = true; raiz.classList.add('te--sucio'); }
  avisar('Cambios sin guardar. Presiona Guardar para publicarlos en la página.', 'pendiente');
  if (!DEMO) { clearTimeout(tBorrador); tBorrador = setTimeout(() => { try { localStorage.setItem(BORRADOR, sinMarcas(D)); } catch (err) { /* sin espacio */ } }, 600); }
}
function limpio(texto) {
  sucio = false; raiz.classList.remove('te--sucio'); clearTimeout(tBorrador);
  try { localStorage.removeItem(BORRADOR); } catch (err) { /* nada */ }
  avisar(texto, 'ok');
}
addEventListener('beforeunload', e => { if (sucio) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- plano ---------- */
const svg = () => lienzo.querySelector('svg');
function bloqueSVG(b) {
  const w = n(b.w), h = n(b.h);
  const img = b.imagen ? `<image href="${esc(b.imagen)}" x="12" y="12" width="${w - 24}" height="${Math.max(10, h - 70)}" preserveAspectRatio="xMidYMid meet"/>` : '';
  return `<g class="zona te-bloque te-bloque--${esc(b.color || 'azul')}" data-id="${esc(b.id)}" tabindex="0" role="button"
      aria-label="${esc(b.titulo)}" transform="translate(${n(b.x)} ${n(b.y)})">
    <rect class="halo" x="-10" y="-10" width="${w + 20}" height="${h + 20}" rx="30"/>
    <rect class="te-b" width="${w}" height="${h}" rx="22"/>
    ${img}
    <text class="te-b-titulo" x="22" y="${h - 46}">${esc(b.titulo)}</text>
    <text class="te-b-tipo" x="22" y="${h - 20}">${esc((OP.TIPOS || {})[b.tipo] || b.tipo)}${b.imagen ? ' · imagen propia' : ''}</text>
  </g>`;
}
function dibujar() {
  const p = D.plano || { ancho: 1200, alto: 760 }, e = D.espacio || { x: 40, y: 40, w: 1120, h: 680 };
  lienzo.innerHTML = `<svg class="tm-svg te-svg" viewBox="0 0 ${n(p.ancho)} ${n(p.alto)}" role="group" aria-label="Rectángulo de la página">
    <rect class="piso" x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}" rx="6"/>
    <rect class="muro te-muro-suave" x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}" rx="6"/>
    ${D.bloques.map(bloqueSVG).join('')}</svg>`;
  marcar();
  lista.innerHTML = D.bloques.map((b, i) =>
    `<button type="button" data-id="${esc(b.id)}" aria-current="${b.id === sel}"><span class="te-num">${i + 1}</span>${esc(b.titulo)}</button>`
  ).join('') + '<button type="button" class="te-mas" data-accion="agregar">+ Agregar bloque</button>';
}
function redibujar(b) {
  const vieja = lienzo.querySelector(`.zona[data-id="${CSS.escape(b.id)}"]`);
  if (!vieja) return dibujar();
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  tmp.innerHTML = bloqueSVG(b);
  vieja.replaceWith(tmp.firstElementChild);
  marcar();
}
function marcar() {
  lienzo.querySelectorAll('.zona').forEach(z => {
    const es = z.dataset.id === sel;
    z.setAttribute('aria-current', es ? 'true' : 'false');
    z.querySelector('.te-asa')?.remove();
    if (es) {
      const b = bloque(sel);
      z.insertAdjacentHTML('beforeend', `<g class="te-asa" data-asa="1"><rect x="${n(b.w) - 14}" y="${n(b.h) - 14}" width="28" height="28" rx="8"/>
        <path d="M${n(b.w) - 6} ${n(b.h) + 6} l12 -12 M${n(b.w) + 1} ${n(b.h) + 6} l5 -5"/></g>`);
    }
  });
  lista.querySelectorAll('[data-id]').forEach(x => x.setAttribute('aria-current', x.dataset.id === sel ? 'true' : 'false'));
}

let arr = null;
function punto(e) {
  const s = svg(), pt = s.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(s.getScreenCTM().inverse());
}
lienzo.addEventListener('pointerdown', e => {
  const z = e.target.closest('.zona');
  if (!z || e.button > 0) return;
  e.preventDefault();
  if (sel !== z.dataset.id) seleccionar(z.dataset.id);
  const b = bloque(sel);
  arr = { b, p: punto(e), x: n(b.x), y: n(b.y), w: n(b.w), h: n(b.h), tam: !!e.target.closest('[data-asa]'), movio: false };
  svg().setPointerCapture(e.pointerId);
});
lienzo.addEventListener('pointermove', e => {
  if (!arr) return;
  const p = punto(e), dx = p.x - arr.p.x, dy = p.y - arr.p.y;
  if (!arr.movio && Math.hypot(dx, dy) < 3) return;
  arr.movio = true;
  if (arr.tam) { arr.b.w = Math.max(60, ajustar(arr.w + dx)); arr.b.h = Math.max(60, ajustar(arr.h + dy)); redibujar(arr.b); }
  else {
    arr.b.x = ajustar(arr.x + dx); arr.b.y = ajustar(arr.y + dy);
    lienzo.querySelector(`.zona[data-id="${CSS.escape(arr.b.id)}"]`).setAttribute('transform', `translate(${arr.b.x} ${arr.b.y})`);
  }
  medidas();
});
const soltar = () => { if (arr && arr.movio) ensuciar(); arr = null; };
lienzo.addEventListener('pointerup', soltar);
lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('keydown', e => {
  const z = e.target.closest('.zona');
  const fl = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!z || !fl) return;
  e.preventDefault();
  if (sel !== z.dataset.id) seleccionar(z.dataset.id);
  const b = bloque(sel), paso = e.shiftKey ? 20 : REJILLA;
  if (e.altKey) { b.w = Math.max(60, n(b.w) + fl[0] * paso); b.h = Math.max(60, n(b.h) + fl[1] * paso); }
  else { b.x = n(b.x) + fl[0] * paso; b.y = n(b.y) + fl[1] * paso; }
  redibujar(b);
  lienzo.querySelector(`.zona[data-id="${CSS.escape(b.id)}"]`)?.focus();
  medidas(); ensuciar();
});

/* ---------- formulario ---------- */
const obtener = (o, r) => r.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
function poner(o, r, v) {
  const ps = r.split('.'), u = ps.pop();
  const dest = ps.reduce((x, k, i) => (x[k] = x[k] ?? (/^\d+$/.test(ps[i + 1] || u) ? [] : {})), o);
  dest[u] = v;
}

function control(c, obj, ruta) {
  const k = ruta ? `${ruta}.${c.k}` : c.k;
  const v = obtener(obj, k);
  const ayuda = c.ayuda ? `<span class="campo__ayuda">${esc(c.ayuda)}</span>` : '';
  if (c.img) {
    const propia = String(v || '').startsWith('data:');
    return `<div class="campo"><span class="campo__etiqueta">${esc(c.e)}</span>
      ${propia ? `<p class="campo__ayuda">Usa tu SVG.</p>` : `<input type="text" data-k="${k}" value="${esc(v || '')}" placeholder="Vacío: el dibujo integrado">`}
      <div class="te-botones"><label class="boton boton--chico">Subir SVG<input type="file" accept=".svg,image/svg+xml" data-img="${k}" hidden></label>
      ${v ? `<button type="button" class="boton boton--chico" data-accion="sin-imagen" data-k-img="${k}">Quitar imagen</button>` : ''}</div>${ayuda}</div>`;
  }
  let ctl;
  if (c.op) ctl = `<select data-k="${k}">${Object.entries(c.op()).map(([val, t]) => `<option value="${esc(val)}"${val === (v || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  else if (c.area) ctl = `<textarea data-k="${k}" rows="${c.area}">${esc(v ?? '')}</textarea>`;
  else if (c.num) ctl = `<input type="number" data-k="${k}" data-num="1" min="${c.num[0]}" max="${c.num[1]}" value="${v ?? ''}">`;
  else ctl = `<input type="text" data-k="${k}" value="${esc(v ?? '')}"${c.max ? ` maxlength="${c.max}"` : ''}>`;
  const marca = String(v ?? '').includes(DEF) ? ' te-def' : '';
  return `<label class="campo${marca}"><span class="campo__etiqueta">${esc(c.e)}</span>${ctl}${ayuda}</label>`;
}

const GRUPOS = {
  steam: { k: 'letras', e: 'Letras', una: 'letra', titulo: x => `${x.letra || '?'} · ${x.palabra || ''}`, nuevo: () => ({ letra: '', palabra: '', ingles: '', color: 'azul', significa: DEF, en_biaani: DEF }),
    campos: [{ k: 'letra', e: 'Letra', max: 2 }, { k: 'palabra', e: 'Palabra' }, { k: 'ingles', e: 'En inglés' }, { k: 'color', e: 'Color', op: () => OP.COLORES },
      { k: 'significa', e: 'Qué significa', area: 3 }, { k: 'en_biaani', e: 'Ejemplo en Biaani', area: 3 }] },
  maker: { k: 'piezas', e: 'Piezas del rompecabezas', una: 'pieza', titulo: x => x.nombre || 'Pieza', nuevo: () => ({ nombre: 'Máquina nueva', icono: 'otro', descripcion: DEF, uso: '' }),
    campos: [{ k: 'nombre', e: 'Nombre' }, { k: 'icono', e: 'Ícono', op: () => ICONOS }, { k: 'imagen', e: 'Ícono propio (opcional)', img: 1 },
      { k: 'descripcion', e: 'Qué hace', area: 3 }, { k: 'uso', e: 'Qué se hace con ella', area: 2 }] },
  lista: { k: 'puntos', e: 'Tarjetas', una: 'tarjeta', titulo: x => x.titulo || 'Tarjeta', nuevo: () => ({ titulo: 'Tarjeta nueva', icono: 'estrella', texto: DEF }),
    campos: [{ k: 'titulo', e: 'Título' }, { k: 'icono', e: 'Ícono', op: () => ICONOS }, { k: 'imagen', e: 'Ícono propio (opcional)', img: 1 }, { k: 'texto', e: 'Texto', area: 3 }] }
};

function formaBloque(b) {
  const i = D.bloques.indexOf(b), g = GRUPOS[b.tipo];
  const elementos = (obtener(b, `contenido.${g.k}`) || []);
  return `
    <div class="te-acciones-ficha">
      <button type="button" class="boton boton--chico" data-accion="subir"${i === 0 ? ' disabled' : ''}>↑ Antes</button>
      <button type="button" class="boton boton--chico" data-accion="bajar"${i === D.bloques.length - 1 ? ' disabled' : ''}>↓ Después</button>
      <button type="button" class="boton boton--chico" data-accion="duplicar">Duplicar</button>
      <button type="button" class="boton boton--chico te-peligro" data-accion="quitar">Quitar</button>
    </div>
    <h3 class="te-grupo">El bloque</h3>
    ${control({ k: 'titulo', e: 'Título' }, b)}
    ${control({ k: 'resumen', e: 'Resumen (una línea)', area: 2 }, b)}
    ${control({ k: 'tipo', e: 'Qué muestra al abrirse', op: () => OP.TIPOS }, b)}
    ${control({ k: 'color', e: 'Color', op: () => OP.COLORES }, b)}
    ${control({ k: 'dibujo', e: 'Dibujo', op: () => OP.DIBUJOS }, b)}
    ${control({ k: 'imagen', e: 'Imagen propia (en lugar del dibujo)', img: 1, ayuda: 'Un SVG tuyo, o un enlace https:// a una imagen.' }, b)}
    <fieldset class="te-medidas"><legend class="campo__etiqueta">Lugar y tamaño</legend>
      ${[['x', 'Izquierda'], ['y', 'Arriba'], ['w', 'Ancho'], ['h', 'Alto']].map(([k, e]) =>
        `<label class="campo"><span class="campo__ayuda">${e}</span><input type="number" step="5" data-k="${k}" data-num="1" value="${n(b[k])}"></label>`).join('')}
      <p class="campo__ayuda te-medidas__ayuda">También puedes arrastrarlo y jalar su esquina. Flechas: mover · Alt + flechas: tamaño.</p>
    </fieldset>
    <h3 class="te-grupo">Al abrirse</h3>
    ${control({ k: 'contenido.intro', e: 'Introducción', area: 4 }, b)}
    ${b.tipo !== 'lista' ? control({ k: 'contenido.pista', e: 'Instrucción', area: 2 }, b) : ''}
    ${b.tipo === 'steam' ? control({ k: 'contenido.cierre', e: 'Cierre', area: 2 }, b) : ''}
    ${b.tipo === 'maker' ? control({ k: 'contenido.columnas', e: 'Columnas del rompecabezas (vacío: automático)', num: [1, 8] }, b) : ''}
    <h3 class="te-grupo">${esc(g.e)}</h3>
    ${elementos.map((x, j) => `
      <details class="te-item"${elementos.length <= 2 ? ' open' : ''}>
        <summary><span class="te-num">${j + 1}</span> ${esc(g.titulo(x))}</summary>
        <div class="te-item__cuerpo">
          ${g.campos.map(c => control(c, b, `contenido.${g.k}.${j}`)).join('')}
          <div class="te-botones">
            <button type="button" class="boton boton--chico" data-accion="el-subir" data-j="${j}"${j === 0 ? ' disabled' : ''}>↑</button>
            <button type="button" class="boton boton--chico" data-accion="el-bajar" data-j="${j}"${j === elementos.length - 1 ? ' disabled' : ''}>↓</button>
            <button type="button" class="boton boton--chico te-peligro" data-accion="el-quitar" data-j="${j}">Quitar ${esc(g.una)}</button>
          </div>
        </div>
      </details>`).join('')}
    <button type="button" class="boton boton--chico" data-accion="el-agregar">+ Agregar ${esc(g.una)}</button>
    ${b.tipo === 'lista' ? control({ k: 'contenido.nota', e: 'Nota al final (opcional)', area: 2 }, b) : ''}
    <h3 class="te-grupo">Botón</h3>
    ${control({ k: 'contenido.boton.texto', e: 'Texto del botón', ayuda: 'Vacío: sin botón.' }, b)}
    ${control({ k: 'contenido.boton.enlace', e: 'A dónde lleva', ayuda: 'https://…, o una ruta de la plataforma como /plataforma/tour/maker.' }, b)}
    <h3 class="te-grupo">Avanzado</h3>
    ${control({ k: 'id', e: 'Identificador', ayuda: 'Para el enlace directo (academia#conoce-id).' }, b)}`;
}

const CAMPOS_SITIO = [
  { k: 'sitio.titulo', e: 'Título' }, { k: 'sitio.subtitulo', e: 'Subtítulo', area: 3 }, { k: 'sitio.pista', e: 'Instrucción para el visitante', area: 2 },
  { k: 'plano.ancho', e: 'Ancho del rectángulo', num: [400, 4000] }, { k: 'plano.alto', e: 'Alto del rectángulo', num: [300, 4000] },
  { k: 'espacio.x', e: 'Pared: margen izquierdo', num: [0, 4000] }, { k: 'espacio.y', e: 'Pared: margen de arriba', num: [0, 4000] },
  { k: 'espacio.w', e: 'Pared: ancho', num: [100, 4000] }, { k: 'espacio.h', e: 'Pared: alto', num: [100, 4000] }
];

function llenar() {
  raiz.querySelectorAll('[data-pestana]').forEach(x => x.setAttribute('aria-selected', x.dataset.pestana === pestana ? 'true' : 'false'));
  const abiertos = [...forma.querySelectorAll('details.te-item')].map(d => d.open);
  if (pestana === 'sitio') { forma.innerHTML = CAMPOS_SITIO.map(c => control(c, D)).join(''); return; }
  const b = bloque(sel);
  forma.innerHTML = b ? formaBloque(b) : '<p class="te-vacio">Elige un bloque en el rectángulo o en la lista, o agrega uno nuevo.</p>';
  forma.querySelectorAll('details.te-item').forEach((d, i) => { if (abiertos[i]) d.open = true; });
}
function medidas() {
  const b = bloque(sel);
  if (!b || pestana !== 'bloque') return;
  forma.querySelectorAll('.te-medidas input').forEach(x => { if (document.activeElement !== x) x.value = n(b[x.dataset.k]); });
}
function seleccionar(id) { sel = id; pestana = 'bloque'; marcar(); llenar(); }

forma.addEventListener('input', e => {
  const el = e.target, k = el.dataset.k;
  if (!k) return;
  let v = el.value;
  if (el.dataset.num) { if (v === '' && !k.startsWith('contenido.')) return; v = v === '' ? '' : Number(v); }
  if (pestana === 'sitio') { poner(D, k, v); if (/^(plano|espacio)\./.test(k)) dibujar(); ensuciar(); return; }
  const b = bloque(sel);
  if (!b) return;
  if (k === 'id') {
    const nuevo = slug(v);
    if (D.bloques.some(o => o !== b && o.id === nuevo)) { avisar(`Ya hay un bloque con el id «${nuevo}».`, 'error'); return; }
    b.id = nuevo; sel = nuevo; dibujar(); ensuciar(); return;
  }
  poner(b, k, v);
  if (k === 'titulo' && b._nuevo) { b.id = idLibre(slug(v), b); sel = b.id; const c = forma.querySelector('[data-k="id"]'); if (c) c.value = b.id; }
  if (['titulo', 'color', 'tipo', 'imagen', 'x', 'y', 'w', 'h'].includes(k) || k === 'id') dibujar();
  const sum = el.closest('details.te-item')?.querySelector('summary');
  if (sum) { const j = Number(k.split('.')[2]), g = GRUPOS[b.tipo]; sum.innerHTML = `<span class="te-num">${j + 1}</span> ${esc(g.titulo(b.contenido[g.k][j]))}`; }
  el.closest('.campo')?.classList.toggle('te-def', String(el.value).includes(DEF));
  ensuciar();
});
forma.addEventListener('change', e => {
  if (e.target.dataset.k === 'tipo') llenar();
  if (e.target.dataset.img) subirSVG(e.target.dataset.img, e.target.files[0]);
});

async function pedir(ruta, cuerpo) {
  const r = await fetch(URL_BASE + ruta, { method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF }, body: JSON.stringify(cuerpo || {}) });
  let j = {};
  try { j = await r.json(); } catch (err) {
    j = { ok: false, mensaje: r.redirected ? 'Tu sesión venció. Descarga una copia (Más → Descargar copia), recarga y vuelve a entrar.'
      : r.status === 403 ? 'La página se quedó vieja. Descarga una copia (Más → Descargar copia) y recarga.'
      : `El servidor contestó ${r.status}.` };
  }
  if (!r.ok || !j.ok) throw new Error(j.mensaje || `Error ${r.status}`);
  return j;
}

async function subirSVG(ruta, archivo) {
  const b = bloque(sel);
  if (!archivo || !b) return;
  if (archivo.size > 200000) { avisar('Ese SVG pesa más de 200 KB. Simplifícalo o expórtalo sin fotos incrustadas.', 'error'); return; }
  try {
    const texto = await archivo.text();
    const limpio = DEMO ? texto : (await pedir('/svg', { svg: texto })).svg;
    poner(b, ruta, 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(limpio))));
    llenar(); dibujar(); ensuciar();
  } catch (err) { avisar(err.message, 'error'); }
}

function nuevoBloque(base) {
  const e = D.espacio || { x: 40, y: 40, w: 1120, h: 680 };
  const b = base ? JSON.parse(JSON.stringify(base)) : { titulo: 'Bloque nuevo', resumen: DEF, tipo: 'lista', dibujo: 'otro', imagen: '', color: 'naranja',
    w: 300, h: 200, contenido: { intro: DEF, puntos: [], boton: { texto: '', enlace: '' } } };
  b.x = ajustar(base ? n(base.x) + 30 : n(e.x) + n(e.w) / 2 - n(b.w) / 2);
  b.y = ajustar(base ? n(base.y) + 30 : n(e.y) + n(e.h) / 2 - n(b.h) / 2);
  if (base) b.titulo = `${base.titulo} (copia)`;
  b.id = idLibre(slug(b.titulo));
  b._nuevo = true;
  return b;
}
function moverEn(arr_, i, d) { const j = i + d; if (j < 0 || j >= arr_.length) return false; arr_.splice(j, 0, arr_.splice(i, 1)[0]); return true; }

const acciones = {
  agregar() { const b = nuevoBloque(); D.bloques.push(b); sel = b.id; pestana = 'bloque'; dibujar(); llenar(); ensuciar(); forma.querySelector('[data-k="titulo"]')?.select(); },
  duplicar() { const base = bloque(sel); if (!base) return; const b = nuevoBloque(base); D.bloques.splice(D.bloques.indexOf(base) + 1, 0, b); sel = b.id; dibujar(); llenar(); ensuciar(); },
  quitar() {
    const b = bloque(sel); if (!b) return;
    if (!confirm(`¿Quitar el bloque «${b.titulo}»? Si te equivocas, no guardes (o usa «Deshacer último guardado»).`)) return;
    const i = D.bloques.indexOf(b); D.bloques.splice(i, 1);
    sel = (D.bloques[i] || D.bloques[i - 1] || {}).id || null; dibujar(); llenar(); ensuciar();
  },
  subir() { const b = bloque(sel); if (b && moverEn(D.bloques, D.bloques.indexOf(b), -1)) { dibujar(); llenar(); ensuciar(); } },
  bajar() { const b = bloque(sel); if (b && moverEn(D.bloques, D.bloques.indexOf(b), 1)) { dibujar(); llenar(); ensuciar(); } },
  'el-agregar'() {
    const b = bloque(sel), g = GRUPOS[b.tipo];
    b.contenido = b.contenido || {}; b.contenido[g.k] = b.contenido[g.k] || [];
    b.contenido[g.k].push(g.nuevo()); llenar();
    const items = forma.querySelectorAll('details.te-item'); if (items.length) items[items.length - 1].open = true;
    ensuciar();
  },
  'el-quitar'(x) {
    const b = bloque(sel), g = GRUPOS[b.tipo], j = Number(x.dataset.j);
    if (!confirm(`¿Quitar esta ${g.una}?`)) return;
    b.contenido[g.k].splice(j, 1); llenar(); ensuciar();
  },
  'el-subir'(x) { const b = bloque(sel), g = GRUPOS[b.tipo]; if (moverEn(b.contenido[g.k], Number(x.dataset.j), -1)) { llenar(); ensuciar(); } },
  'el-bajar'(x) { const b = bloque(sel), g = GRUPOS[b.tipo]; if (moverEn(b.contenido[g.k], Number(x.dataset.j), 1)) { llenar(); ensuciar(); } },
  'sin-imagen'(x) { const b = bloque(sel); poner(b, x.dataset.kImg, ''); llenar(); dibujar(); ensuciar(); },
  async guardar() {
    const datos = JSON.parse(sinMarcas(D));
    if (DEMO) { try { localStorage.setItem(CLAVE_DEMO, JSON.stringify(datos)); } catch (err) { avisar('Este navegador no deja guardar aquí.', 'error'); return; } limpio('Guardado en este navegador (vista previa). En la plataforma se guarda para todos.'); return; }
    avisar('Guardando…');
    try {
      const j = await pedir('/guardar', datos);
      D = j.datos; if (!bloque(sel)) sel = (D.bloques[0] || {}).id || null;
      dibujar(); llenar(); pendientes(j.pendientes); limpio(j.mensaje);
      $('[data-accion="deshacer"]').disabled = false;
    } catch (err) { avisar(err.message, 'error'); }
  },
  async deshacer() {
    if (DEMO) { avisar('En la vista previa no hay guardados anteriores.', 'error'); return; }
    if (!confirm('¿Regresar al guardado anterior? Lo de ahora se recupera con este mismo botón.')) return;
    try { const j = await pedir('/deshacer'); D = j.datos; sel = (D.bloques[0] || {}).id || null; dibujar(); llenar(); pendientes(j.pendientes); limpio(j.mensaje); }
    catch (err) { avisar(err.message, 'error'); }
  },
  async ejemplo() {
    if (!confirm('¿Cargar la página de ejemplo en el editor? No se publica hasta que guardes.')) return;
    try {
      D = DEMO ? JSON.parse(document.getElementById('academia-datos').textContent) : (await pedir('/ejemplo')).datos;
      sel = (D.bloques[0] || {}).id || null; dibujar(); llenar(); ensuciar();
    } catch (err) { avisar(err.message, 'error'); }
  },
  exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(JSON.parse(sinMarcas(D)), null, 2)], { type: 'application/json' }));
    a.download = 'conoce-academia.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  importar() { $('#te-importar').click(); },
  recuperar() { try { D = JSON.parse(localStorage.getItem(BORRADOR)); } catch (err) { return; } sel = (D.bloques[0] || {}).id || null; dibujar(); llenar(); ensuciar(); },
  descartar() { try { localStorage.removeItem(BORRADOR); } catch (err) { /* nada */ } avisar('Borrador descartado.', 'ok'); }
};

raiz.addEventListener('click', e => {
  const x = e.target.closest('[data-accion]');
  if (x && acciones[x.dataset.accion]) { acciones[x.dataset.accion](x); return; }
  const p = e.target.closest('[data-pestana]');
  if (p) { pestana = p.dataset.pestana === 'maquina' ? 'bloque' : p.dataset.pestana; llenar(); return; }
  const it = e.target.closest('#te-lista [data-id]');
  if (it) seleccionar(it.dataset.id);
});
$('#te-importar').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const nuevo = JSON.parse(await f.text());
    if (!Array.isArray(nuevo.bloques)) throw new Error('Ese archivo no trae «bloques».');
    D = nuevo; sel = (D.bloques[0] || {}).id || null; dibujar(); llenar(); ensuciar();
  } catch (err) { avisar(`No pude leer el archivo: ${err.message}`, 'error'); }
});
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); acciones.guardar(); } });

function pendientes(l) {
  if (!listaPend || !l) return;
  const d = listaPend.closest('details');
  d.hidden = !l.length; d.querySelector('summary span').textContent = l.length;
  listaPend.innerHTML = l.map(t => `<li>${esc(t)}</li>`).join('');
}

dibujar();
llenar();
avisar(DEMO ? 'Vista previa del editor: lo que guardes se queda solo en este navegador.' : 'Todo guardado.', 'ok');
let borrador = null;
try { borrador = !DEMO && localStorage.getItem(BORRADOR); } catch (err) { /* nada */ }
if (borrador && borrador !== sinMarcas(D)) {
  estado.dataset.tipo = 'pendiente';
  estado.innerHTML = 'Hay cambios sin guardar de la última vez. <button type="button" class="boton boton--chico" data-accion="recuperar">Recuperar</button> <button type="button" class="boton boton--chico" data-accion="descartar">Descartar</button>';
}
})();
