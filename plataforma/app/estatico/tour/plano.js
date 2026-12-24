/* Tour del maker space · dibujo del plano (lo usan el tour público y el editor del panel).
   Todo sale de los datos del tour; aquí no hay textos ni medidas fijas de la academia.
   Expone window.TourPlano. */
(function () {
'use strict';
const DEF = '-definir-';
const n = v => Number(v) || 0;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = v => esc(v).split(DEF).join(`<mark class="tm-def">${DEF}</mark>`);
const pendiente = v => String(v ?? '').trim() === DEF;

/* ---------- ilustraciones planas, vistas desde arriba ---------- */
const sombra = (w, h, r = 12) => `<rect class="d-sombra" x="6" y="8" width="${w}" height="${h}" rx="${r}"/>`;

const corazon = (x, y, k) =>
  `M${x} ${y + k * 0.35} C${x - k * 0.1} ${y - k * 0.05} ${x - k * 0.55} ${y - k * 0.05} ${x - k * 0.5} ${y - k * 0.3} ` +
  `C${x - k * 0.45} ${y - k * 0.55} ${x - k * 0.1} ${y - k * 0.55} ${x} ${y - k * 0.3} ` +
  `C${x + k * 0.1} ${y - k * 0.55} ${x + k * 0.45} ${y - k * 0.55} ${x + k * 0.5} ${y - k * 0.3} ` +
  `C${x + k * 0.55} ${y - k * 0.05} ${x + k * 0.1} ${y - k * 0.05} ${x} ${y + k * 0.35}Z`;

const camisa = (x, y, s) =>
  `M${x + s * 0.3} ${y} L${x} ${y + s * 0.15} L${x + s * 0.12} ${y + s * 0.38} L${x + s * 0.22} ${y + s * 0.32} ` +
  `L${x + s * 0.22} ${y + s} L${x + s * 0.78} ${y + s} L${x + s * 0.78} ${y + s * 0.32} L${x + s * 0.88} ${y + s * 0.38} ` +
  `L${x + s} ${y + s * 0.15} L${x + s * 0.7} ${y} Q${x + s * 0.5} ${y + s * 0.16} ${x + s * 0.3} ${y}Z`;

const chispa = (x, y, r) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

const rotulo = (x, y, t, s = 15) => t ? `<text class="d-rotulo" x="${x}" y="${y}" font-size="${s}">${esc(t)}</text>` : '';

const dibujos = {
  laser(w, h) {
    const t = w - 62, cx = 16 + t * 0.62, cy = h * 0.55, r = Math.min(t, h) * 0.22;
    return sombra(w, h) + `
      <rect class="d-oscuro" width="${w}" height="${h}" rx="14"/>
      <rect class="d-cama" x="16" y="14" width="${t}" height="${h - 28}" rx="6"/>
      <path class="d-pieza" d="${corazon(16 + t * 0.24, h * 0.53, h * 0.48)}"/>
      <path class="d-corte" d="M${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx} ${cy - r}"/>
      <rect class="d-metal" x="16" y="${cy - r - 4}" width="${t}" height="8" rx="4"/>
      <circle class="d-acento" cx="${cx}" cy="${cy - r}" r="7"/>
      <rect class="d-cama" x="${w - 38}" y="14" width="22" height="${h - 28}" rx="6"/>
      <circle class="d-acento" cx="${w - 27}" cy="${h - 26}" r="6"/>
      <circle class="d-pantalla" cx="${w - 27}" cy="26" r="6"/>`;
  },

  cnc(w, h) {
    const gy = h * 0.32, sx = w * 0.55;
    return sombra(w, h) + `
      <rect class="d-madera" width="${w}" height="${h}" rx="12"/>
      <rect class="d-metal" x="8" y="10" width="10" height="${h - 20}" rx="5"/>
      <rect class="d-metal" x="${w - 18}" y="10" width="10" height="${h - 20}" rx="5"/>
      <rect class="d-pieza" x="${w * 0.2}" y="${h * 0.52}" width="${w * 0.6}" height="${h * 0.34}" rx="6"/>
      <path class="d-tallado" d="M${w * 0.27} ${h * 0.69} q${w * 0.08} ${-h * 0.1} ${w * 0.15} 0 t${w * 0.15} 0 t${w * 0.15} 0"/>
      <rect class="d-oscuro" x="2" y="${gy}" width="${w - 4}" height="26" rx="13"/>
      <circle class="d-acento" cx="${sx}" cy="${gy + 13}" r="20"/>
      <circle class="d-oscuro" cx="${sx}" cy="${gy + 13}" r="7"/>`;
  },

  /* Una o varias impresoras juntas. Un rótulo que diga «mini» dibuja esa impresora más chica. */
  impresora3d(w, h, m) {
    const rot = m.rotulos || [];
    const k = Math.max(1, Math.round(n(m.cantidad) || rot.length || 1)), gap = 10;
    const conRot = rot.some(Boolean), alto = h - (conRot ? 22 : 0);
    const esc_ = Array.from({ length: k }, (_, i) => /mini/i.test(rot[i] || '') ? 0.78 : 1);
    const suma = esc_.reduce((a, b) => a + b, 0);
    const base = Math.min((w - gap * (k + 1)) / suma, alto - 2 * gap);
    const piezas = ['d-acento', 'd-acento2', 'd-claro'];
    let out = '', x = gap + (w - gap * (k + 1) - base * suma) / 2;
    for (let i = 0; i < k; i++) {
      const s = base * esc_[i], y = (alto - s) / 2 + (base - s) / 2, b = s * 0.14;
      out += `<rect class="d-sombra" x="${x + 6}" y="${y + 8}" width="${s}" height="${s}" rx="10"/>
        <rect class="d-oscuro" x="${x}" y="${y}" width="${s}" height="${s}" rx="10"/>
        <rect class="d-cama" x="${x + b}" y="${y + b * 1.6}" width="${s - 2 * b}" height="${s - 2.6 * b}" rx="5"/>
        <path class="d-capas" d="M${x + s * 0.34} ${y + s * 0.6} h${s * 0.32} M${x + s * 0.34} ${y + s * 0.68} h${s * 0.32}"/>
        <rect class="${piezas[i % 3]}" x="${x + s * 0.34}" y="${y + s * 0.7}" width="${s * 0.32}" height="${s * 0.12}" rx="3"/>
        <rect class="d-metal" x="${x + 4}" y="${y + s * 0.34}" width="${s - 8}" height="${s * 0.07}" rx="4"/>
        <rect class="d-claro" x="${x + s * 0.42}" y="${y + s * 0.29}" width="${s * 0.18}" height="${s * 0.17}" rx="4"/>
        <circle class="d-acento2" cx="${x + s * 0.84}" cy="${y + s * 0.15}" r="${s * 0.09}"/>
        ${rotulo(x + s / 2, h - 4, rot[i])}`;
      x += s + gap;
    }
    return out;
  },

  cricut(w, h) {
    const mw = w * 0.68, bh = h * 0.34;
    return `
      <rect class="d-sombra" x="22" y="${8 + bh}" width="${mw - 12}" height="${h - bh - 6}" rx="6"/>
      <rect class="d-tapete" x="16" y="${bh}" width="${mw - 12}" height="${h - bh - 6}" rx="6"/>
      <path class="d-lineas" d="M30 ${bh + 18} h${mw - 40} M30 ${h - 18} h${mw - 40}"/>
      <path class="d-corte" d="${corazon(10 + mw / 2, bh + (h - bh) / 2, (h - bh) * 0.6)}"/>
      ${sombra(mw, bh, bh / 2)}
      <rect class="d-claro" width="${mw}" height="${bh}" rx="${bh / 2}"/>
      <rect class="d-acento2" x="${bh / 2}" y="${bh - 10}" width="${mw - bh}" height="6" rx="3"/>
      <rect class="d-acento" x="${w * 0.78}" y="6" width="16" height="${h - 12}" rx="8"/>
      <rect class="d-acento2" x="${w * 0.78 + 24}" y="6" width="16" height="${h - 12}" rx="8"/>`;
  },

  ia(w, h, m) {
    const rot = m.rotulos || [];
    const k = Math.max(1, Math.round(n(m.cantidad) || 3)), gap = 14;
    const dw = (w - gap * (k - 1)) / k;
    let out = '';
    for (let i = 0; i < k; i++) {
      const x = i * (dw + gap), mw = dw * 0.72, mx = x + (dw - mw) / 2;
      out += `<rect class="d-sombra" x="${x + 6}" y="8" width="${dw}" height="${h * 0.7}" rx="10"/>
        <rect class="d-madera" x="${x}" y="0" width="${dw}" height="${h * 0.7}" rx="10"/>
        <rect class="d-oscuro" x="${mx}" y="8" width="${mw}" height="${h * 0.3}" rx="6"/>
        <rect class="d-pantalla" x="${mx + 5}" y="13" width="${mw - 10}" height="${h * 0.3 - 10}" rx="3"/>
        <path class="d-chispa" d="${chispa(x + dw / 2, 8 + h * 0.15, h * 0.1)}"/>
        <rect class="d-claro" x="${x + dw * 0.22}" y="${h * 0.47}" width="${dw * 0.56}" height="${h * 0.1}" rx="4"/>
        ${rot[i] ? rotulo(x + dw / 2, h - 2, rot[i], 14) : `<circle class="d-acento2" cx="${x + dw / 2}" cy="${h * 0.86}" r="${h * 0.12}"/>`}`;
    }
    return out;
  },

  sublimacion(w, h) {
    const s = h * 0.66, px = w * 0.42;
    return sombra(w, h) + `
      <rect class="d-madera" width="${w}" height="${h}" rx="12"/>
      <rect class="d-oscuro" x="12" y="12" width="${s}" height="${s}" rx="12"/>
      <rect class="d-acento" x="22" y="22" width="${s - 20}" height="${s - 20}" rx="6"/>
      <rect class="d-oscuro" x="${12 + s * 0.38}" y="${12 + s - 4}" width="${s * 0.24}" height="${h - s - 18}" rx="6"/>
      <rect class="d-claro" x="${px}" y="12" width="${w * 0.3}" height="${h * 0.38}" rx="8"/>
      <rect class="d-papel" x="${px + w * 0.06}" y="${h * 0.32}" width="${w * 0.18}" height="${h * 0.16}" rx="2"/>
      <path class="d-acento2" d="${camisa(px + w * 0.06, h * 0.58, h * 0.32)}"/>
      <circle class="d-claro" cx="${w * 0.87}" cy="${h * 0.28}" r="${h * 0.13}"/>
      <circle class="d-acento" cx="${w * 0.87}" cy="${h * 0.28}" r="${h * 0.06}"/>
      <circle class="d-claro" cx="${w * 0.87}" cy="${h * 0.7}" r="${h * 0.13}"/>
      <circle class="d-acento2" cx="${w * 0.87}" cy="${h * 0.7}" r="${h * 0.06}"/>`;
  },

  pantalla(w, h) {
    const vert = h >= w, a = vert ? h * 0.48 : w * 0.48;
    const pant = vert ? `x="0" y="0" width="${w}" height="${a}"` : `x="0" y="0" width="${a}" height="${h}"`;
    const pint = vert ? `x="0" y="${a + 8}" width="${w}" height="${h - a - 8}"` : `x="${a + 8}" y="0" width="${w - a - 8}" height="${h}"`;
    const trazos = vert
      ? `M${w * 0.25} ${a + 30} h${w * 0.5} M${w * 0.25} ${a + 52} h${w * 0.35} M${w * 0.25} ${a + 74} h${w * 0.45}`
      : `M${a + 30} ${h * 0.3} v${h * 0.4} M${a + 52} ${h * 0.3} v${h * 0.3}`;
    return `<rect class="d-sombra" ${pant} transform="translate(-6 8)" rx="8"/>
      <rect class="d-oscuro" ${pant} rx="8"/>
      <rect class="d-pantalla" ${vert ? `x="6" y="6" width="${w - 12}" height="${a - 12}"` : `x="6" y="6" width="${a - 12}" height="${h - 12}"`} rx="4"/>
      <rect class="d-sombra" ${pint} transform="translate(-6 8)" rx="8"/>
      <rect class="d-claro" ${pint} rx="8"/>
      <path class="d-trazo" d="${trazos}"/>`;
  },

  /* Mesa de robótica: un carrito, un brazo, la laptop que lo programa y una placa. */
  robotica(w, h) {
    const u = Math.min(h, w / 2.6), pad = Math.max(8, u * 0.1);
    const cw = u * 0.62, ch = u * 0.5, cx = pad + u * 0.08, cy = (h - ch) / 2;
    const lx = w * 0.4, lw = Math.min(w * 0.26, u * 0.95), lh = h - pad * 2;
    const ax = w * 0.86, ay = h * 0.42, ar = u * 0.16;
    return sombra(w, h) + `
      <rect class="d-madera" width="${w}" height="${h}" rx="12"/>
      <path class="d-pista" d="M${pad + 4} ${h - pad - 2} H${lx - 10}"/>
      <rect class="d-oscuro" x="${cx - 5}" y="${cy - 3}" width="9" height="${ch * 0.36}" rx="3"/>
      <rect class="d-oscuro" x="${cx - 5}" y="${cy + ch * 0.67}" width="9" height="${ch * 0.36}" rx="3"/>
      <rect class="d-oscuro" x="${cx + cw - 4}" y="${cy - 3}" width="9" height="${ch * 0.36}" rx="3"/>
      <rect class="d-oscuro" x="${cx + cw - 4}" y="${cy + ch * 0.67}" width="9" height="${ch * 0.36}" rx="3"/>
      <rect class="d-acento" x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${ch * 0.28}"/>
      <rect class="d-placa" x="${cx + cw * 0.18}" y="${cy + ch * 0.22}" width="${cw * 0.46}" height="${ch * 0.56}" rx="3"/>
      <circle class="d-claro" cx="${cx + cw * 0.86}" cy="${cy + ch * 0.3}" r="${ch * 0.11}"/>
      <circle class="d-claro" cx="${cx + cw * 0.86}" cy="${cy + ch * 0.7}" r="${ch * 0.11}"/>
      <rect class="d-oscuro" x="${lx}" y="${pad}" width="${lw}" height="${lh}" rx="6"/>
      <rect class="d-pantalla" x="${lx + 5}" y="${pad + 5}" width="${lw - 10}" height="${lh * 0.52}" rx="3"/>
      <path class="d-codigo" d="M${lx + 12} ${pad + 14} h${lw * 0.4} M${lx + 18} ${pad + 23} h${lw * 0.3} M${lx + 12} ${pad + 32} h${lw * 0.36}"/>
      <rect class="d-metal" x="${lx + 6}" y="${pad + lh * 0.62}" width="${lw - 12}" height="${lh * 0.3}" rx="3"/>
      <rect class="d-placa" x="${lx + lw + 10}" y="${h * 0.56}" width="${w * 0.14}" height="${h * 0.3}" rx="3"/>
      <path class="d-pines" d="M${lx + lw + 16} ${h * 0.64} h${w * 0.14 - 12} M${lx + lw + 16} ${h * 0.78} h${w * 0.14 - 12}"/>
      <path class="d-cable" d="M${lx + lw} ${pad + lh * 0.3} C${lx + lw + 18} ${pad + lh * 0.3} ${lx + lw + 10} ${h * 0.56} ${lx + lw + 22} ${h * 0.56}"/>
      <circle class="d-metal" cx="${ax}" cy="${ay}" r="${ar * 1.25}"/>
      <path class="d-brazo" d="M${ax} ${ay} L${ax - u * 0.32} ${ay + u * 0.24} L${ax - u * 0.5} ${ay - u * 0.04}"/>
      <circle class="d-acento2" cx="${ax}" cy="${ay}" r="${ar * 0.6}"/>
      <circle class="d-acento" cx="${ax - u * 0.32}" cy="${ay + u * 0.24}" r="${ar * 0.45}"/>
      <path class="d-pinza" d="M${ax - u * 0.5} ${ay - u * 0.04} l-7 -7 M${ax - u * 0.5} ${ay - u * 0.04} l-8 4"/>`;
  },

  electronica(w, h) {
    return sombra(w, h) + `
      <rect class="d-madera" width="${w}" height="${h}" rx="12"/>
      <rect class="d-claro" x="14" y="14" width="${w * 0.42}" height="${h * 0.44}" rx="6"/>
      <path class="d-pines" d="M24 ${14 + h * 0.13} h${w * 0.42 - 20} M24 ${14 + h * 0.31} h${w * 0.42 - 20}"/>
      <rect class="d-acento" x="${w * 0.58}" y="14" width="${w * 0.17}" height="${h * 0.56}" rx="8"/>
      <rect class="d-pantalla" x="${w * 0.6}" y="22" width="${w * 0.13}" height="${h * 0.14}" rx="3"/>
      <circle class="d-oscuro" cx="${w * 0.665}" cy="${14 + h * 0.38}" r="${h * 0.09}"/>
      <circle class="d-metal" cx="${w * 0.88}" cy="${h * 0.3}" r="${h * 0.14}"/>
      <path class="d-cautin" d="M${w * 0.88} ${h * 0.3} L${w * 0.7} ${h * 0.86}"/>
      <circle class="d-acento" cx="${w * 0.7}" cy="${h * 0.86}" r="4"/>
      <rect class="d-placa" x="14" y="${h * 0.64}" width="${w * 0.36}" height="${h * 0.26}" rx="4"/>
      <rect class="d-oscuro" x="${14 + w * 0.12}" y="${h * 0.69}" width="${w * 0.1}" height="${h * 0.16}" rx="2"/>
      <path class="d-cable" d="M${14 + w * 0.36} ${h * 0.77} C${w * 0.5} ${h * 0.77} ${w * 0.5} ${h * 0.5} ${w * 0.58} ${h * 0.5}"/>`;
  },

  mesa(w, h, m) {
    const k = Math.max(0, Math.round(n(m.sillas))), porLado = Math.ceil(k / 2);
    const silla = 26, my = k ? silla * 0.9 : 0;
    let out = '';
    for (let i = 0; i < k; i++) {
      const lado = i < porLado ? 0 : 1, j = lado ? i - porLado : i, cuantos = lado ? k - porLado : porLado;
      const cx = (w / (cuantos + 1)) * (j + 1);
      out += `<circle class="d-silla" cx="${cx}" cy="${lado ? h - silla / 2 : silla / 2}" r="${silla / 2}"/>`;
    }
    const th = Math.max(10, h - 2 * my);
    const piezas = [['d-acento', 0.18, 0.35], ['d-acento2', 0.42, 0.6], ['d-claro', 0.66, 0.32], ['d-pieza', 0.8, 0.62]];
    return out + `
      <rect class="d-sombra" x="6" y="${my + 8}" width="${w}" height="${th}" rx="${Math.min(th / 2, 40)}"/>
      <rect class="d-madera" x="0" y="${my}" width="${w}" height="${th}" rx="${Math.min(th / 2, 40)}"/>
      ${piezas.map(([c, px, py]) => `<rect class="${c}" x="${w * px - 12}" y="${my + th * py - 9}" width="24" height="18" rx="4"/>`).join('')}`;
  },

  otro(w, h) {
    return sombra(w, h) + `<rect class="d-claro" width="${w}" height="${h}" rx="12"/>`;
  }
};

/* El SVG propio (ya limpio en el servidor) se muestra como imagen: así nunca corre código. */
function dibujo(m) {
  const w = n(m.w), h = n(m.h);
  if (m.svg) {
    const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(m.svg);
    return `<image class="d-propio" href="${esc(src)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return (dibujos[m.tipo] || dibujos.otro)(w, h, m);
}

/* ---------- plano ---------- */
function zona(m) {
  const w = n(m.w), h = n(m.h);
  return `<g class="zona" data-id="${esc(m.id)}" data-lado="${esc(m.etiqueta || 'abajo')}" tabindex="0" role="button"
      aria-label="${esc(m.nombre)}. Abrir ficha" aria-haspopup="dialog" transform="translate(${n(m.x)} ${n(m.y)})">
    <rect class="halo" x="-12" y="-12" width="${w + 24}" height="${h + 24}" rx="20"/>
    <g class="dib">${dibujo(m)}</g>
    <g class="etiqueta" transform="translate(${w / 2} ${h + 24})">
      <rect class="pill" x="-60" y="-17" width="120" height="34" rx="17"/>
      <text>${esc(m.nombre)}</text>
    </g>
  </g>`;
}

function svgPlano(D, clase = 'tm-svg') {
  const p = D.plano || { ancho: 1200, alto: 760 };
  const e = D.espacio || { x: 40, y: 40, w: p.ancho - 80, h: p.alto - 80 };
  return `<svg class="${clase}" viewBox="0 0 ${n(p.ancho)} ${n(p.alto)}" role="group" aria-label="Plano del maker space visto desde arriba">
    <rect class="piso" x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}" rx="6"/>
    <rect class="muro" x="${n(e.x)}" y="${n(e.y)}" width="${n(e.w)}" height="${n(e.h)}" rx="6"/>
    <g class="zonas">${(D.maquinas || []).map(zona).join('')}</g>
  </svg>`;
}

/* La etiqueta de cada máquina se mide ya dibujada y se coloca del lado que diga «etiqueta». */
function ajustarEtiqueta(z, m) {
  const g = z.querySelector('.etiqueta');
  if (!g || !m) return;
  const t = g.querySelector('text'), r = g.querySelector('rect');
  let largo = 120;
  try { largo = t.getComputedTextLength() + 32; } catch (err) { /* sin medir */ }
  r.setAttribute('x', -largo / 2);
  r.setAttribute('width', largo);
  const w = n(m.w), h = n(m.h);
  const pos = {
    abajo: [w / 2, h + 24],
    arriba: [w / 2, -26],
    izq: [-largo / 2 - 18, h / 2],
    der: [w + largo / 2 + 18, h / 2],
    'abajo-der': [w - largo / 2, h + 24],
    'abajo-izq': [largo / 2, h + 24]
  }[m.etiqueta || 'abajo'] || [w / 2, h + 24];
  g.setAttribute('transform', `translate(${pos[0]} ${pos[1]})`);
}

function ajustarEtiquetas(contenedor, D) {
  contenedor.querySelectorAll('.zona').forEach(z => {
    ajustarEtiqueta(z, (D.maquinas || []).find(m => m.id === z.dataset.id));
  });
}

window.TourPlano = { DEF, n, esc, txt, pendiente, dibujo, zona, svgPlano, ajustarEtiqueta, ajustarEtiquetas, tipos: Object.keys(dibujos) };
})();
