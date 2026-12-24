/* Conoce la academia · página pública (/plataforma/academia).
   Dibuja los bloques y lo que muestran al abrirse a partir de sus datos, que Biaani edita en el panel
   (/plataforma/admin/academia). No hace falta tocar este archivo para cambiar textos, imágenes, colores o la distribución. */
{
const raiz = document.getElementById('conoce-academia');
const $ = s => raiz.querySelector(s);
const plano = $('#ca-plano');
const cont = $('#ca-bloques');
const panel = $('#ca-panel');
const sinMov = matchMedia('(prefers-reduced-motion: reduce)');
const conRaton = matchMedia('(hover: hover) and (pointer: fine)');
const DEF = '-definir-';
const COLORES = ['azul', 'verde', 'naranja'];
let D = null;
let abierto = null;
let ocupado = false;

/* ---------- utilidades ---------- */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = v => esc(v).split(DEF).join(`<mark class="ca-def">${DEF}</mark>`);
const pendiente = v => !String(v ?? '').trim() || String(v).includes(DEF);
const n = v => Number(v) || 0;
const color = c => (COLORES.includes(c) ? c : 'azul');
const bloque = id => (D.bloques || []).find(b => b.id === id);
const boton = id => cont.querySelector(`.ca-bloque[data-id="${CSS.escape(id)}"]`);
const rutaImagen = p => /^(https?:|data:|\/)/.test(p) ? p : (raiz.dataset.imagenes || '') + p;
/* La plataforma no permite estilos escritos dentro del HTML (CSP): las variables de cada pieza
   viajan en data-css y aquí se ponen con JavaScript. */
const aplicarCSS = r => r.querySelectorAll('[data-css]').forEach(el => {
  el.getAttribute('data-css').split(';').forEach(par => {
    const i = par.indexOf(':');
    if (i > 0) el.style.setProperty(par.slice(0, i).trim(), par.slice(i + 1).trim());
  });
});
const imagen = (p, clase) => `<img class="${clase}" src="${esc(rutaImagen(p))}" alt="" loading="lazy">`;

/* ---------- íconos (cuadro de 48) ---------- */
const chispa = (x, y, r) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

const iconos = {
  laser: () => `<rect class="k-tinta" x="5" y="11" width="38" height="28" rx="4"/>
    <rect class="k-at" x="9" y="15" width="24" height="20" rx="2"/>
    <path class="k-corte" d="M13 31 h16"/>
    <rect class="k-papel" x="9" y="19.5" width="24" height="4" rx="2"/>
    <circle class="k-naranja" cx="22" cy="21.5" r="3.6"/>
    <rect class="k-at" x="36" y="15" width="4" height="20" rx="2"/>`,
  cnc: () => `<rect class="k-nt k-l" x="7" y="8" width="34" height="32" rx="4"/>
    <path class="k-tallado" d="M12 33 q4 -5 8 0 t8 0 t8 0"/>
    <rect class="k-tinta" x="4" y="17" width="40" height="8" rx="4"/>
    <circle class="k-naranja k-l" cx="27" cy="21" r="6"/>`,
  impresora3d: () => `<rect class="k-tinta" x="8" y="6" width="32" height="36" rx="4"/>
    <rect class="k-at" x="12" y="14" width="24" height="24" rx="2"/>
    <rect class="k-verde" x="19" y="29" width="10" height="6" rx="1.5"/>
    <rect class="k-papel" x="10" y="18" width="28" height="3.5" rx="1.75"/>
    <rect class="k-papel" x="20" y="15" width="8" height="9" rx="2"/>`,
  cricut: () => `<rect class="k-vt k-l" x="10" y="19" width="28" height="23" rx="3"/>
    <path class="k-corte" d="M24 37 C18 33 17 29 19 27 C21 25 23 26 24 28 C25 26 27 25 29 27 C31 29 30 33 24 37Z"/>
    <rect class="k-papel k-l" x="5" y="8" width="38" height="12" rx="6"/>`,
  sublimacion: () => `<path class="k-azul k-l" d="M17 8 L8 13 L11 21 L15 19 V40 H33 V19 L37 21 L40 13 L31 8 Q24 13 17 8Z"/>
    <path class="k-ondas" d="M19 32 q3 -3 0 -6 t0 -6 M24.5 32 q3 -3 0 -6 t0 -6 M30 32 q3 -3 0 -6 t0 -6"/>`,
  ia: () => `<rect class="k-tinta" x="5" y="8" width="38" height="26" rx="3"/>
    <rect class="k-at" x="8" y="11" width="32" height="20" rx="2"/>
    <path class="k-naranja" d="${chispa(24, 21, 7)}"/>
    <rect class="k-tinta" x="20" y="34" width="8" height="5"/>
    <rect class="k-tinta" x="14" y="38.5" width="20" height="3.5" rx="1.75"/>`,
  robot: () => `<path class="k-trazo" d="M24 14 V8"/>
    <circle class="k-naranja k-l" cx="24" cy="7" r="3"/>
    <rect class="k-tinta" x="6" y="22" width="5" height="9" rx="2.5"/>
    <rect class="k-tinta" x="37" y="22" width="5" height="9" rx="2.5"/>
    <rect class="k-papel k-l" x="10" y="14" width="28" height="25" rx="6"/>
    <circle class="k-azul" cx="19" cy="25" r="3.6"/>
    <circle class="k-azul" cx="29" cy="25" r="3.6"/>
    <path class="k-trazo" d="M19 32.5 h10"/>`,
  pantalla: () => `<rect class="k-tinta" x="4" y="7" width="24" height="17" rx="2"/>
    <rect class="k-azul" x="6.5" y="9.5" width="19" height="12" rx="1"/>
    <rect class="k-papel k-l" x="19" y="21" width="25" height="20" rx="2"/>
    <path class="k-trazo-n" d="M24 28 h14 M24 34 h9"/>`,
  mesa: () => `<circle class="k-at k-l" cx="14" cy="9" r="4.5"/><circle class="k-at k-l" cx="34" cy="9" r="4.5"/>
    <circle class="k-at k-l" cx="14" cy="39" r="4.5"/><circle class="k-at k-l" cx="34" cy="39" r="4.5"/>
    <rect class="k-nt k-l" x="5" y="15" width="38" height="18" rx="7"/>
    <rect class="k-azul" x="12" y="20" width="7" height="6" rx="1.5"/>
    <rect class="k-naranja" x="23" y="21" width="6" height="7" rx="1.5"/>
    <rect class="k-verde" x="32" y="19" width="6" height="6" rx="1.5"/>`,
  libro: () => `<path class="k-papel k-l" d="M24 13 Q16 7 6 9 V37 Q16 35 24 40Z"/>
    <path class="k-papel k-l" d="M24 13 Q32 7 42 9 V37 Q32 35 24 40Z"/>
    <path class="k-trazo-a" d="M11 17 h8 M11 23 h8 M29 17 h8 M29 23 h8"/>`,
  grafica: () => `<rect class="k-papel k-l" x="6" y="6" width="36" height="36" rx="4"/>
    <path class="k-ejes" d="M12 12 V36 H37"/>
    <path class="k-trazo-a" d="M13 33 Q21 13 36 13"/>
    <circle class="k-naranja" cx="24" cy="20" r="2.6"/>`,
  chat: () => `<path class="k-azul k-l" d="M9 8 H39 A4 4 0 0 1 43 12 V29 A4 4 0 0 1 39 33 H22 L13 40 V33 H9 A4 4 0 0 1 5 29 V12 A4 4 0 0 1 9 8Z"/>
    <path class="k-blanco" d="${chispa(24, 20.5, 7)}"/>`,
  control: () => `<path class="k-tinta" d="M15 15 H33 A10 10 0 0 1 43 25 V27 A7 7 0 0 1 31 32 L28 29 H20 L17 32 A7 7 0 0 1 5 27 V25 A10 10 0 0 1 15 15Z"/>
    <path class="k-trazo-p" d="M11 24 h8 M15 20 v8"/>
    <circle class="k-naranja" cx="31" cy="22" r="2.6"/><circle class="k-verde" cx="36" cy="27" r="2.6"/>`,
  estrella: () => `<path class="k-naranja k-l" d="M24 5 L29.6 16.6 L42.4 18.4 L33.1 27.4 L35.3 40.1 L24 34.1 L12.7 40.1 L14.9 27.4 L5.6 18.4 L18.4 16.6Z"/>`,
  dron: () => `<path class="k-trazo" d="M13 13 L35 35 M35 13 L13 35"/>
    <circle class="k-at k-l" cx="12" cy="12" r="6"/><circle class="k-at k-l" cx="36" cy="12" r="6"/>
    <circle class="k-at k-l" cx="12" cy="36" r="6"/><circle class="k-at k-l" cx="36" cy="36" r="6"/>
    <rect class="k-azul k-l" x="17" y="17" width="14" height="14" rx="4"/>`,
  chip: () => `<path class="k-pines" d="M17 5 v7 M24 5 v7 M31 5 v7 M17 36 v7 M24 36 v7 M31 36 v7 M5 17 h7 M5 24 h7 M5 31 h7 M36 17 h7 M36 24 h7 M36 31 h7"/>
    <rect class="k-tinta" x="12" y="12" width="24" height="24" rx="3"/>
    <text class="k-texto-chip" x="24" y="28.5" text-anchor="middle">IA</text>`,
  birrete: () => `<path class="k-tinta" d="M12 23 V32 Q24 39 36 32 V23 L24 28Z"/>
    <path class="k-tinta" d="M24 10 L44 19 L24 28 L4 19Z"/>
    <path class="k-trazo-n" d="M40 21 V31"/><circle class="k-naranja" cx="40" cy="33" r="2.6"/>`,
  telescopio: () => `<path class="k-trazo" d="M22 25 L14 42 M22 25 L30 42 M22 25 V42"/>
    <rect class="k-azul k-l" x="7" y="15" width="30" height="10" rx="3" transform="rotate(-25 22 20)"/>
    <path class="k-naranja" d="${chispa(40, 8, 5)}"/>`,
  calendario: () => `<rect class="k-papel k-l" x="6" y="10" width="36" height="32" rx="4"/>
    <path class="k-naranja k-l" d="M6 19 V14 A4 4 0 0 1 10 10 H38 A4 4 0 0 1 42 14 V19Z"/>
    <path class="k-trazo" d="M15 6 v8 M33 6 v8"/>
    <rect class="k-at" x="12" y="24" width="6" height="5" rx="1"/><rect class="k-at" x="21" y="24" width="6" height="5" rx="1"/>
    <rect class="k-azul" x="30" y="24" width="6" height="5" rx="1"/><rect class="k-at" x="12" y="32" width="6" height="5" rx="1"/>
    <rect class="k-at" x="21" y="32" width="6" height="5" rx="1"/>`,
  rompecabezas: () => `<path class="k-verde k-l" d="M8 14 H18 A5 5 0 1 1 28 14 H38 V24 A5 5 0 1 1 38 34 V42 H8 V34 A5 5 0 1 0 8 24Z"/>`,
  ubicacion: () => `<path class="k-naranja k-l" d="M24 44 C14 32 10 26 10 19 A14 14 0 0 1 38 19 C38 26 34 32 24 44Z"/>
    <circle class="k-papel k-l" cx="24" cy="19" r="5"/>`,
  engrane: () => Array.from({ length: 8 }, (_, i) =>
      `<rect class="k-azul" x="20.5" y="4" width="7" height="10" rx="1.5" transform="rotate(${i * 45} 24 24)"/>`).join('') +
    `<circle class="k-azul k-l" cx="24" cy="24" r="12.5"/><circle class="k-papel k-l" cx="24" cy="24" r="4.5"/>`,
  otro: () => `<rect class="k-papel k-l" x="8" y="8" width="32" height="32" rx="8"/>`
};
iconos.impresora = iconos.impresora3d;
const icono = nombre => (iconos[nombre] || iconos.otro)();
const iconoSVG = (item, clase = 'ca-ico') => item.imagen
  ? imagen(item.imagen, clase)
  : `<svg class="${clase}" viewBox="0 0 48 48" aria-hidden="true">${icono(item.icono)}</svg>`;

/* ---------- dibujos de los bloques (cuadro de 320 × 200) ---------- */
const dibujos = {
  steam() {
    const colores = ['azul', 'verde', 'naranja', 'azul', 'verde'];
    return `<circle class="k-nt" cx="30" cy="30" r="12"/>
      <path class="k-vt" d="M150 14 L166 40 H134Z"/>
      <path class="k-naranja" d="${chispa(292, 30, 12)}"/>
      <path class="k-corte" d="M36 160 Q160 196 284 160"/>` +
      [...'STEAM'].map((ch, i) => {
        const x = 10 + i * 62, y = i % 2 ? 84 : 64;
        return `<g transform="rotate(${i % 2 ? 5 : -5} ${x + 26} ${y + 26})">
          <rect class="k-${colores[i]} k-l" x="${x}" y="${y}" width="52" height="52" rx="12"/>
          <text class="k-letra t-${colores[i]}" x="${x + 26}" y="${y + 39}" text-anchor="middle">${ch}</text></g>`;
      }).join('');
  },

  maker() {
    const R = (cls, x, y, w, h, r = 4) => `<rect class="${cls} k-l2" x="${10 + x}" y="${10 + y}" width="${w}" height="${h}" rx="${r}"/>`;
    return `<rect class="k-papel k-l" x="10" y="10" width="300" height="180" rx="12"/>` +
      R('k-tinta', 12, 136, 64, 32) + R('k-nt', 12, 66, 44, 50) + R('k-tinta', 12, 12, 34, 34) +
      R('k-verde', 56, 12, 48, 24) + R('k-azul', 120, 12, 26, 22) + R('k-azul', 152, 12, 26, 22) +
      R('k-azul', 184, 12, 26, 22) + R('k-naranja', 246, 12, 42, 30) + R('k-at', 272, 64, 16, 62) +
      R('k-vt', 214, 140, 74, 28) + R('k-nt', 140, 70, 104, 50, 16) + R('k-nt', 70, 82, 40, 38, 12) +
      `<path class="k-blanco" d="${chispa(197, 22, 6)}"/><path class="k-blanco" d="${chispa(133, 22, 6)}"/><path class="k-blanco" d="${chispa(165, 22, 6)}"/>`;
  },

  plataforma() {
    return `<rect class="k-tinta" x="60" y="24" width="200" height="128" rx="10"/>
      <rect class="k-at" x="70" y="34" width="180" height="108" rx="4"/>
      <rect class="k-papel k-l2" x="82" y="46" width="72" height="42" rx="6"/>
      <rect class="k-azul" x="82" y="46" width="72" height="13" rx="6"/>
      <rect class="k-papel k-l2" x="166" y="46" width="72" height="42" rx="6"/>
      <rect class="k-naranja" x="166" y="46" width="72" height="13" rx="6"/>
      <rect class="k-papel" x="82" y="100" width="156" height="11" rx="5.5"/>
      <rect class="k-verde" x="82" y="100" width="98" height="11" rx="5.5"/>
      <path class="k-trazo-t2" d="M82 126 h96"/>
      <path class="k-tinta" d="M34 154 H286 L270 174 H50Z"/>
      <path class="k-naranja k-l" d="M238 6 H302 A8 8 0 0 1 310 14 V40 A8 8 0 0 1 302 48 H262 L250 58 V48 H238 A8 8 0 0 1 230 40 V14 A8 8 0 0 1 238 6Z"/>
      <path class="k-blanco" d="${chispa(270, 27, 10)}"/>`;
  },

  talleres() {
    const persona = (x, y, c, arriba) => `<ellipse class="k-at k-l2" cx="${x}" cy="${y + (arriba ? -10 : 10)}" rx="24" ry="12"/>
      <circle class="k-${c} k-l" cx="${x}" cy="${y}" r="14"/>`;
    return persona(110, 40, 'azul', true) + persona(160, 34, 'naranja', true) + persona(210, 40, 'verde', true) +
      persona(120, 166, 'verde', false) + persona(200, 166, 'azul', false) +
      `<rect class="k-nt k-l" x="64" y="58" width="192" height="90" rx="22"/>
      <g transform="translate(88 78) scale(.95)">${icono('robot')}</g>
      <g transform="translate(140 80) scale(.9)">${icono('engrane')}</g>
      <rect class="k-naranja k-l2" x="196" y="96" width="44" height="9" rx="4.5" transform="rotate(-24 218 100)"/>
      <rect class="k-verde k-l2" x="198" y="76" width="16" height="16" rx="3"/>`;
  },

  eventos() {
    const banderas = Array.from({ length: 8 }, (_, i) => {
      const t = (i + 0.5) / 8, x = 10 + 300 * t, y = 22 + 2 * (1 - t) * t * 68;  // sobre la curva M10 22 Q160 90 310 22
      return `<path class="k-${COLORES[i % 3]} k-l2" d="M${x - 13} ${y} H${x + 13} L${x} ${y + 26}Z"/>`;
    }).join('');
    return `<path class="k-trazo" d="M10 22 Q160 90 310 22"/>${banderas}
      <rect class="k-papel k-l" x="104" y="80" width="112" height="104" rx="12"/>
      <path class="k-naranja k-l" d="M104 108 V92 A12 12 0 0 1 116 80 H204 A12 12 0 0 1 216 92 V108Z"/>
      <path class="k-trazo" d="M134 70 v20 M186 70 v20"/>
      <g transform="translate(136 114) scale(1)">${icono('estrella')}</g>
      <g transform="translate(26 104) scale(1.5)">${icono('telescopio')}</g>
      <g transform="translate(232 112) scale(1.4)">${icono('control')}</g>`;
  },

  otro() {
    return `<rect class="k-papel k-l" x="60" y="30" width="200" height="140" rx="20"/>`;
  }
};
const ilustracion = (b, clase = 'ca-ilus-svg') => b.imagen
  ? imagen(b.imagen, clase)
  : `<svg class="${clase}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${(dibujos[b.dibujo] || dibujos.otro)()}</svg>`;

/* ---------- rompecabezas ---------- */
/* Un lado de una pieza de 100 × 100: plano (s = 0), con saliente (1) o con hueco (-1). */
function lado(x0, y0, ux, uy, s) {
  const nx = uy, ny = -ux;
  const P = (a, b) => `${(x0 + ux * a * 100 + nx * b * 100 * s).toFixed(1)} ${(y0 + uy * a * 100 + ny * b * 100 * s).toFixed(1)}`;
  if (!s) return `L${P(1, 0)}`;
  return `L${P(.37, 0)} C${P(.41, 0)} ${P(.43, .03)} ${P(.41, .08)} C${P(.37, .155)} ${P(.43, .2)} ${P(.50, .2)} ` +
    `C${P(.57, .2)} ${P(.63, .155)} ${P(.59, .08)} C${P(.57, .03)} ${P(.59, 0)} ${P(.63, 0)} L${P(1, 0)}`;
}
function formaPieza(r, c, filas, cols, total) {
  const hay = (f, k) => f >= 0 && k >= 0 && f < filas && k < cols && f * cols + k < total;
  const abajo = (f, k) => ((f + k) % 2 ? 1 : -1);     // entre (f,k) y (f+1,k)
  const derecha = (f, k) => ((f + k + 1) % 2 ? 1 : -1); // entre (f,k) y (f,k+1)
  const s = [hay(r - 1, c) ? -abajo(r - 1, c) : 0, hay(r, c + 1) ? derecha(r, c) : 0,
             hay(r + 1, c) ? abajo(r, c) : 0, hay(r, c - 1) ? -derecha(r, c - 1) : 0];
  return `M0 0 ${lado(0, 0, 1, 0, s[0])} ${lado(100, 0, 0, 1, s[1])} ${lado(100, 100, -1, 0, s[2])} ${lado(0, 100, 0, -1, s[3])} Z`;
}

/* ---------- partes del panel ---------- */
function botonAccion(bt) {
  if (!bt || !bt.texto) return '';
  if (pendiente(bt.enlace)) {
    return `<span class="ca-boton ca-boton--apagado" aria-disabled="true">${txt(bt.texto)} <mark class="ca-def">${DEF}</mark></span>`;
  }
  const fuera = /^https?:/.test(bt.enlace);
  return `<a class="ca-boton" href="${esc(bt.enlace)}"${fuera ? ' target="_blank" rel="noopener"' : ''}>${txt(bt.texto)} <span aria-hidden="true">→</span></a>`;
}

function cuerpoSteam(c) {
  const letras = (c.letras || []).map((l, i) => `
    <div class="ca-letra" data-color="${color(l.color)}" data-i="${i}">
      <button type="button" class="ca-letra-cab" aria-expanded="false" aria-controls="ca-letra-${i}">
        <span class="ca-letra-grande" aria-hidden="true">${esc(l.letra)}</span>
        <span class="ca-letra-palabra">${txt(l.palabra)}</span>
        <span class="ca-letra-ingles" lang="en">${txt(l.ingles)}</span>
      </button>
      <div class="ca-letra-mas" id="ca-letra-${i}" hidden>
        <p>${txt(l.significa)}</p>
        <p class="ca-letra-ej"><strong>En Biaani:</strong> ${txt(l.en_biaani)}</p>
      </div>
    </div>`).join('');
  return `<p class="ca-intro">${txt(c.intro)}</p>
    ${c.pista ? `<p class="ca-mini-pista">${txt(c.pista)}</p>` : ''}
    <div class="ca-letras">${letras}</div>
    ${c.cierre ? `<p class="ca-cierre">${txt(c.cierre)}</p>` : ''}`;
}

function cuerpoMaker(c) {
  const piezas = c.piezas || [];
  const cols = Math.min(piezas.length, Math.max(1, Math.round(n(c.columnas)) || Math.ceil(Math.sqrt(piezas.length))));
  const filas = Math.ceil(piezas.length / cols);
  const html = piezas.map((p, i) => {
    const r = Math.floor(i / cols), k = i % cols;
    const col = COLORES[(r + k) % 3];
    const dibujo = p.imagen
      ? `<image href="${esc(rutaImagen(p.imagen))}" x="34" y="25" width="32" height="32"/>`
      : `<g transform="translate(34 25) scale(.667)">${icono(p.icono)}</g>`;
    return `<button type="button" class="ca-pieza" data-i="${i}" data-color="${col}" aria-pressed="false"
        data-css="--d:${i * 45}ms;--tx:${((i * 37) % 7 - 3) * 26}px;--ty:${((i * 53) % 5 - 2) * 30}px;--rot:${((i * 29) % 9 - 4) * 9}deg">
      <svg class="ca-pieza-forma" viewBox="-22 -22 144 144" aria-hidden="true">
        <path class="ca-pieza-fondo" d="${formaPieza(r, k, filas, cols, piezas.length)}"/>
        <circle class="k-papel k-l" cx="50" cy="41" r="20"/>${dibujo}
      </svg>
      <span class="ca-pieza-nombre">${txt(p.nombre)}</span>
    </button>`;
  }).join('');
  return `<p class="ca-intro">${txt(c.intro)}</p>
    <div class="ca-maker">
      <div class="ca-puzzle" data-css="--cols:${cols}" aria-label="Máquinas del maker space">${html}</div>
      <div class="ca-pieza-info" aria-live="polite"><p class="ca-mini-pista">${txt(c.pista || 'Toca una pieza.')}</p></div>
    </div>
    <div class="ca-acciones">${botonAccion(c.boton)}</div>`;
}

function cuerpoLista(c) {
  const puntos = (c.puntos || []).map(p => `
    <li class="ca-tarjeta">${iconoSVG(p, 'ca-tarjeta-ico')}
      <div><h3>${txt(p.titulo)}</h3><p>${txt(p.texto)}</p></div></li>`).join('');
  return `<p class="ca-intro">${txt(c.intro)}</p>
    <ul class="ca-tarjetas">${puntos}</ul>
    ${c.nota ? `<p class="ca-nota">${txt(c.nota)}</p>` : ''}
    <div class="ca-acciones">${botonAccion(c.boton)}</div>`;
}

const cuerpos = { steam: cuerpoSteam, maker: cuerpoMaker, lista: cuerpoLista };

function panelHTML(b) {
  const lista = D.bloques, i = lista.indexOf(b);
  const ant = lista[(i - 1 + lista.length) % lista.length], sig = lista[(i + 1) % lista.length];
  const cuerpo = (cuerpos[b.tipo] || cuerpoLista)(b.contenido || {}, b);
  return `<div class="ca-panel-in">
    <header class="ca-panel-cab">
      <span class="ca-panel-ilus">${ilustracion(b)}</span>
      <div class="ca-panel-tit">
        <p class="ca-etiqueta">${i + 1} de ${lista.length}</p>
        <h2 id="ca-panel-titulo" tabindex="-1">${txt(b.titulo)}</h2>
      </div>
      <nav class="ca-panel-nav" aria-label="Otros bloques">
        ${lista.length > 1 ? `<button type="button" data-ir="${esc(ant.id)}" aria-label="Anterior: ${esc(ant.titulo)}">‹</button>
        <button type="button" data-ir="${esc(sig.id)}" aria-label="Siguiente: ${esc(sig.titulo)}">›</button>` : ''}
        <button type="button" class="ca-cerrar" data-cerrar>Cerrar <span aria-hidden="true">✕</span></button>
      </nav>
    </header>
    <div class="ca-panel-cuerpo">${cuerpo}</div>
  </div>`;
}

/* ---------- interacción dentro del panel ---------- */
function conectarSteam() {
  const letras = [...panel.querySelectorAll('.ca-letra')];
  const abrirLetra = (el, forzar) => {
    const ya = el.classList.contains('abierta');
    const abrir = forzar ?? !ya;
    letras.forEach(o => {
      const si = o === el && abrir;
      o.classList.toggle('abierta', si);
      o.querySelector('.ca-letra-cab').setAttribute('aria-expanded', si);
      o.querySelector('.ca-letra-mas').hidden = !si;
    });
    panel.querySelector('.ca-letras').classList.toggle('hay-abierta', abrir);
  };
  letras.forEach(el => {
    const cab = el.querySelector('.ca-letra-cab');
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && conRaton.matches) abrirLetra(el, true); });
    cab.addEventListener('click', e => {
      // Con ratón la letra ya se abrió al pasar encima; el clic no la cierra.
      if (e.detail && conRaton.matches && el.classList.contains('abierta')) return;
      abrirLetra(el);
    });
  });
}

function conectarMaker(b) {
  const piezas = [...panel.querySelectorAll('.ca-pieza')];
  const info = panel.querySelector('.ca-pieza-info');
  const datos = b.contenido.piezas || [];
  const elegir = el => {
    const p = datos[n(el.dataset.i)];
    piezas.forEach(o => o.setAttribute('aria-pressed', o === el));
    panel.querySelector('.ca-puzzle').classList.add('hay-elegida');
    info.dataset.color = el.dataset.color;
    info.innerHTML = `${iconoSVG(p, 'ca-info-ico')}
      <h3>${txt(p.nombre)}</h3>
      <p>${txt(p.descripcion)}</p>
      ${p.uso ? `<p><strong>La usamos para:</strong> ${txt(p.uso)}</p>` : ''}`;
  };
  piezas.forEach(el => {
    el.addEventListener('click', () => elegir(el));
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && conRaton.matches) elegir(el); });
    el.addEventListener('focus', () => elegir(el));
  });
  // Las piezas llegan revueltas y se arman solas.
  if (!sinMov.matches) {
    const puzzle = panel.querySelector('.ca-puzzle');
    puzzle.classList.add('revuelto');
    requestAnimationFrame(() => requestAnimationFrame(() => puzzle.classList.remove('revuelto')));
  }
}

function conectar(b) {
  panel.querySelector('[data-cerrar]').addEventListener('click', cerrar);
  panel.querySelectorAll('[data-ir]').forEach(bt => bt.addEventListener('click', () => cambiar(bt.dataset.ir)));
  if (b.tipo === 'steam') conectarSteam();
  if (b.tipo === 'maker') conectarMaker(b);
}

/* ---------- abrir y cerrar ---------- */
const enPx = r => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
function geometria(id) {
  const fijo = getComputedStyle(panel).position === 'fixed';
  const base = fijo ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : plano.getBoundingClientRect();
  const r = boton(id).getBoundingClientRect();
  return {
    fijo,
    desde: { left: r.left - base.left, top: r.top - base.top, width: r.width, height: r.height },
    hasta: { left: 0, top: 0, width: base.width, height: base.height }
  };
}
const ANIM = { duration: 440, easing: 'cubic-bezier(.2,.8,.2,1)' };

function mostrar(b) {
  abierto = b;
  panel.dataset.color = color(b.color);
  panel.dataset.tipo = b.tipo;
  panel.innerHTML = panelHTML(b);
  aplicarCSS(panel);
  conectar(b);
  cont.querySelectorAll('.ca-bloque').forEach(bt => bt.setAttribute('aria-expanded', bt.dataset.id === b.id));
  history.replaceState(null, '', `#conoce-${b.id}`);
}

function abrir(id) {
  const b = bloque(id);
  if (!b || ocupado) return;
  if (abierto) { cambiar(id); return; }
  ocupado = true;
  const r = plano.getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) plano.scrollIntoView({ block: r.height > innerHeight ? 'start' : 'center' });
  mostrar(b);
  panel.hidden = false;
  plano.classList.add('abierto');
  cont.inert = true;
  const g = geometria(id);
  if (g.fijo) document.documentElement.classList.add('ca-sin-scroll');
  const fin = () => { ocupado = false; panel.querySelector('#ca-panel-titulo').focus({ preventScroll: true }); };
  if (sinMov.matches) return fin();
  panel.animate([enPx(g.desde), enPx(g.hasta)], ANIM).onfinish = fin;
  panel.querySelector('.ca-panel-in').animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 }], ANIM);
}

function cambiar(id) {
  const b = bloque(id);
  if (!b || b === abierto) return;
  mostrar(b);
  panel.scrollTop = 0;
  panel.querySelector('#ca-panel-titulo').focus({ preventScroll: true });
  if (!sinMov.matches) panel.querySelector('.ca-panel-in').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
}

function cerrar() {
  if (!abierto || ocupado) return;
  ocupado = true;
  const id = abierto.id;
  const g = geometria(id);
  const fin = () => {
    panel.hidden = true;
    panel.innerHTML = '';
    plano.classList.remove('abierto');
    cont.inert = false;
    document.documentElement.classList.remove('ca-sin-scroll');
    boton(id).setAttribute('aria-expanded', 'false');
    boton(id).focus({ preventScroll: true });
    abierto = null;
    ocupado = false;
  };
  history.replaceState(null, '', location.pathname + location.search);
  if (sinMov.matches) return fin();
  panel.querySelector('.ca-panel-in').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
  panel.animate([enPx(g.hasta), enPx(g.desde)], { ...ANIM, duration: 340 }).onfinish = fin;
}

/* ---------- bloques en el rectángulo ---------- */
function render() {
  const s = D.sitio || {};
  if (s.titulo) $('#ca-titulo').innerHTML = txt(s.titulo);
  if (s.subtitulo) $('#ca-sub').innerHTML = txt(s.subtitulo);
  if (s.pista) $('#ca-pista').innerHTML = txt(s.pista);

  const P = { ancho: 1200, alto: 760, ...(D.plano || {}) };
  const E = { x: 40, y: 40, w: P.ancho - 80, h: P.alto - 80, ...(D.espacio || {}) };
  const pct = (v, t) => `${(n(v) / t * 100).toFixed(3)}%`;
  plano.style.setProperty('--proporcion', `${P.ancho} / ${P.alto}`);
  plano.style.setProperty('--sala-x', pct(E.x, P.ancho));
  plano.style.setProperty('--sala-y', pct(E.y, P.alto));
  plano.style.setProperty('--sala-w', pct(E.w, P.ancho));
  plano.style.setProperty('--sala-h', pct(E.h, P.alto));

  cont.innerHTML = `<div class="ca-sala" aria-hidden="true"></div>` + (D.bloques || []).map((b, i) => `
    <button type="button" class="ca-bloque" data-id="${esc(b.id)}" data-color="${color(b.color)}"
        aria-expanded="false" aria-controls="ca-panel"
        data-css="--x:${pct(b.x, P.ancho)};--y:${pct(b.y, P.alto)};--w:${pct(b.w, P.ancho)};--h:${pct(b.h, P.alto)};--orden:${i}">
      <span class="ca-ilus">${ilustracion(b)}</span>
      <span class="ca-texto">
        <span class="ca-titulo">${txt(b.titulo)}</span>
        <span class="ca-resumen">${txt(b.resumen)}</span>
      </span>
      <span class="ca-mas" aria-hidden="true">+</span>
    </button>`).join('');
  aplicarCSS(cont);
  cont.querySelectorAll('.ca-bloque').forEach(bt => bt.addEventListener('click', () => abrir(bt.dataset.id)));
}

function desdeEnlace() {
  const m = location.hash.match(/^#conoce-([a-z0-9-]+)$/);
  if (m && bloque(m[1])) abrir(m[1]);
}

raiz.addEventListener('keydown', e => {
  if (e.key === 'Escape' && abierto) { e.preventDefault(); cerrar(); }
});
addEventListener('hashchange', () => {
  const m = location.hash.match(/^#conoce-([a-z0-9-]+)$/);
  if (m && bloque(m[1]) && (!abierto || abierto.id !== m[1])) abrir(m[1]);
});

async function iniciar() {
  try {
    const incrustado = document.getElementById('academia-datos');
    D = window.ACADEMIA_DATOS || (incrustado ? JSON.parse(incrustado.textContent) : await (await fetch(raiz.dataset.datos)).json());
    render();
    desdeEnlace();
  } catch (err) {
    cont.innerHTML = `<p class="ca-error">No pude leer la página (${esc(err.message)}). Intenta de nuevo en un momento.</p>`;
  }
}
iniciar();
}
