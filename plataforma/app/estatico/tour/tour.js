/* Tour del maker space · página pública.
   Lee los datos del tour (los edita Biaani en el panel: /plataforma/admin/tour) y usa plano.js para el dibujo. */
{
const P = window.TourPlano;
const raiz = document.getElementById('tour-maker');
const $ = s => raiz.querySelector(s);
const plano = $('#tm-plano');
const lienzo = $('#tm-lienzo');
const tip = $('#tm-tip');
const lista = $('#tm-lista');
const dlg = $('#tm-dialogo');
const tarjeta = $('#tm-tarjeta');
const sinMov = matchMedia('(prefers-reduced-motion: reduce)');
const tactil = matchMedia('(hover: none)');
const { DEF, esc, txt, pendiente, n, dibujo } = P;
let D = null;
let actual = null;
let cerrando = false;
const maquina = id => (D.maquinas || []).find(m => m.id === id);
const zonaDe = id => raiz.querySelector(`.zona[data-id="${CSS.escape(id)}"]`);

/* ---------- plano ---------- */
function dibujarPlano() {
  lienzo.innerHTML = P.svgPlano(D);
  P.ajustarEtiquetas(lienzo, D);
}

/* ---------- globo al pasar el cursor ---------- */
function mostrarTip(z) {
  const m = maquina(z.dataset.id);
  if (!m) return;
  tip.innerHTML = `<strong>${esc(m.nombre)}</strong><span>${esc(m.resumen)}</span><small>${tactil.matches ? 'Toca' : 'Haz clic'} para ver la ficha</small>`;
  tip.hidden = false;
  const pr = plano.getBoundingClientRect(), zr = z.querySelector('.dib').getBoundingClientRect();
  const x = zr.left - pr.left + plano.scrollLeft + zr.width / 2;
  const abajo = zr.top - pr.top < tip.offsetHeight + 24;
  const y = abajo ? zr.bottom - pr.top + 14 : zr.top - pr.top - 14;
  const mitad = tip.offsetWidth / 2;
  tip.style.left = Math.max(mitad + 8, Math.min(x, plano.scrollWidth - mitad - 8)) + 'px';
  tip.style.top = y + 'px';
  tip.classList.toggle('abajo', abajo);
}
const ocultarTip = () => { tip.hidden = true; };

/* ---------- ficha emergente ---------- */
function idYoutube(url) {
  const r = String(url).match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
  return r ? r[1] : null;
}

function video(m) {
  const v = String(m.video ?? '').trim();
  if (!v) return '';
  if (pendiente(v)) {
    return `<div class="f-video"><div class="f-hueco tema-claro">
      <svg viewBox="-16 -16 ${n(m.w) + 40} ${n(m.h) + 40}" aria-hidden="true">${dibujo(m)}</svg>
      <p>Video <mark class="tm-def">${DEF}</mark></p></div></div>`;
  }
  const yt = idYoutube(v);
  if (yt) {
    return `<div class="f-video"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0" title="Video: ${esc(m.nombre)}"
      loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
  }
  const auto = sinMov.matches ? '' : ' autoplay';
  const poster = m.poster && !pendiente(m.poster) ? ` poster="${esc(m.poster)}"` : '';
  return `<div class="f-video"><video src="${esc(v)}"${poster} muted loop playsinline controls preload="metadata"${auto} aria-label="Video: ${esc(m.nombre)}"></video></div>`;
}

function enlaceTienda() {
  const t = D.sitio && D.sitio.tienda;
  if (!t || pendiente(t)) return `<span class="f-tienda pendiente" aria-disabled="true">Ver productos en la tienda <mark class="tm-def">${DEF}</mark></span>`;
  return `<a class="f-tienda" href="${esc(t)}">Ver productos en la tienda</a>`;
}

const dato = (titulo, valores) => {
  const v = [].concat(valores || []).filter(x => x !== '' && x != null);
  return v.length ? `<p class="f-dato"><strong>${titulo}:</strong> ${v.map(txt).join(', ')}</p>` : '';
};

function fichaHTML(m) {
  const todas = D.maquinas || [];
  const i = todas.indexOf(m);
  const ant = todas[(i - 1 + todas.length) % todas.length], sig = todas[(i + 1) % todas.length];
  return `
    <header class="f-cab">
      <svg class="f-icono tema-claro" viewBox="-10 -10 ${n(m.w) + 26} ${n(m.h) + 26}" aria-hidden="true">${dibujo(m)}</svg>
      <div>
        <h2 id="tm-ficha-nombre" tabindex="-1">${txt(m.nombre)}</h2>
        <p class="f-resumen">${txt(m.resumen)}</p>
      </div>
      <button type="button" class="f-cerrar" data-cerrar>Cerrar</button>
    </header>
    <div class="f-cols">
      <div class="f-col">
        ${video(m)}
        <h3>Lo que puedes encontrar</h3>
        <ul class="f-chips">${(m.productos || []).map(p => `<li>${txt(p)}</li>`).join('')}</ul>
        <div class="f-acc">${enlaceTienda()}</div>
      </div>
      <div class="f-col">
        <h3>¿Qué hace?</h3>
        <p>${txt(m.que_hace)}</p>
        <h3>¿Cómo funciona?</h3>
        <ol class="f-pasos">${(m.como_funciona || []).map(p => `<li>${txt(p)}</li>`).join('')}</ol>
        ${dato('Materiales', m.materiales)}
        ${dato('Herramientas', m.herramientas)}
        ${m.modelo ? dato('Equipo', m.modelo) : ''}
      </div>
    </div>
    <nav class="f-nav" aria-label="Recorrido">
      <button type="button" data-ir="${esc(ant.id)}" data-dir="ant">← ${esc(ant.nombre)}</button>
      <button type="button" data-ir="${esc(sig.id)}" data-dir="sig">${esc(sig.nombre)} →</button>
    </nav>`;
}

function marcar(id) {
  raiz.querySelectorAll('.zona, .tm-lista [data-ir]').forEach(el => {
    el.setAttribute('aria-current', (el.dataset.id || el.dataset.ir) === id ? 'true' : 'false');
  });
}

function acercarPlano(id) {
  const m = maquina(id), p = D.plano || { ancho: 1200, alto: 760 };
  if (!m) return;
  const ox = ((n(m.x) + n(m.w) / 2) / n(p.ancho)) * 100, oy = ((n(m.y) + n(m.h) / 2) / n(p.alto)) * 100;
  lienzo.style.transformOrigin = `${ox}% ${oy}%`;
  plano.classList.add('zoom');
}

/* Animación: la tarjeta sale de la máquina y crece hasta el centro (y regresa al cerrar). */
function vuelo(z, inverso) {
  if (sinMov.matches || !z || !tarjeta.animate) return Promise.resolve();
  const a = z.querySelector('.dib').getBoundingClientRect(), b = tarjeta.getBoundingClientRect();
  if (!a.width || !b.width) return Promise.resolve();
  const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
  const desde = { transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: 0.2 };
  const hasta = { transform: 'none', opacity: 1 };
  const anim = tarjeta.animate(inverso ? [hasta, desde] : [desde, hasta],
    { duration: inverso ? 260 : 420, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
  return anim.finished.then(() => anim.cancel()).catch(() => {});
}

function abrir(id, opciones = {}) {
  const m = maquina(id);
  if (!m) return;
  ocultarTip();
  const yaAbierta = dlg.open || dlg.hasAttribute('open');
  actual = id;
  tarjeta.innerHTML = fichaHTML(m);
  tarjeta.scrollTop = 0;
  marcar(id);
  acercarPlano(id);
  try { history.replaceState(null, '', '#' + id); } catch (err) { /* algunos visores no lo permiten */ }
  if (!yaAbierta) {
    try { dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); }
    if (opciones.animar !== false) vuelo(zonaDe(id), false);
    const t = tarjeta.querySelector('.f-cerrar');
    if (t) t.focus({ preventScroll: true });
  } else if (!sinMov.matches && tarjeta.animate) {
    tarjeta.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 200 });
  }
}

function cerrar() {
  if (!(dlg.open || dlg.hasAttribute('open')) || cerrando) return;
  cerrando = true;
  const z = zonaDe(actual);
  plano.classList.remove('zoom');
  vuelo(z, true).then(() => {
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
    cerrando = false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* nada */ }
    if (z) z.focus({ preventScroll: true });
  });
}

/* ---------- eventos ---------- */
function eventos() {
  lienzo.addEventListener('pointerover', e => {
    const z = e.target.closest('.zona');
    if (z && e.pointerType === 'mouse') mostrarTip(z);
  });
  lienzo.addEventListener('pointerleave', ocultarTip);
  lienzo.addEventListener('pointerout', e => {
    const z = e.target.closest('.zona');
    if (z && !z.contains(e.relatedTarget)) ocultarTip();
  });
  lienzo.addEventListener('click', e => {
    const z = e.target.closest('.zona');
    if (z) abrir(z.dataset.id);
  });
  lienzo.addEventListener('focusin', e => {
    const z = e.target.closest('.zona');
    if (z && !dlg.open && z.matches(':focus-visible')) mostrarTip(z);
  });
  lienzo.addEventListener('focusout', ocultarTip);
  lienzo.addEventListener('keydown', e => {
    const z = e.target.closest('.zona');
    if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir(z.dataset.id); }
  });

  lista.addEventListener('click', e => {
    const b = e.target.closest('[data-ir]');
    if (b) abrir(b.dataset.ir);
  });

  tarjeta.addEventListener('click', e => {
    if (e.target.closest('[data-cerrar]')) { cerrar(); return; }
    const b = e.target.closest('[data-ir]');
    if (!b) return;
    const dir = b.dataset.dir;
    abrir(b.dataset.ir);
    const otro = tarjeta.querySelector(`[data-dir="${dir}"]`);
    if (otro) otro.focus({ preventScroll: true });
  });

  dlg.addEventListener('cancel', e => { e.preventDefault(); cerrar(); });
  dlg.addEventListener('click', e => { if (e.target === dlg) cerrar(); });
  addEventListener('hashchange', desdeHash);
  addEventListener('resize', ocultarTip);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => P.ajustarEtiquetas(lienzo, D));
}

function desdeHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && maquina(id) && id !== actual) abrir(id, { animar: false });
}

/* ---------- arranque ---------- */
function iniciar(datos) {
  D = datos;
  const s = D.sitio || {};
  if (s.titulo) $('#tm-titulo').textContent = s.titulo;
  if (s.subtitulo) $('#tm-sub').textContent = s.subtitulo;
  if (s.pista) $('#tm-pista').textContent = s.pista;
  dibujarPlano();
  // «Volver»: a la página de donde llegaste (la de inicio, con el maker a la vista).
  const volver = $('#tm-volver');
  try {
    const ref = document.referrer && new URL(document.referrer);
    if (volver && ref && /^https?:$/.test(ref.protocol) && !ref.pathname.includes('/tour/')) volver.href = ref.href;
  } catch (err) { /* sin página anterior */ }
  lista.innerHTML = (D.maquinas || []).map(m =>
    `<button type="button" data-ir="${esc(m.id)}" aria-current="false">${esc(m.nombre)}</button>`).join('');
  eventos();
  desdeHash();
}

function cargar() {
  if (window.TOUR_DATOS) return Promise.resolve(window.TOUR_DATOS);
  const incrustado = document.getElementById('tour-datos');
  if (incrustado) return Promise.resolve(JSON.parse(incrustado.textContent));
  return fetch(raiz.dataset.fichas).then(r => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  });
}

cargar().then(iniciar).catch(err => {
  lienzo.innerHTML = `<p class="tm-error">No pude leer el tour (${esc(err.message)}). Intenta de nuevo en un momento.</p>`;
});
}
