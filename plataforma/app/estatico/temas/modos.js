// COPIA de sitio/js/modos.js para las páginas públicas de la plataforma (tour del maker, Conoce la academia).
// Misma elección que la página de inicio (localStorage biaani_modo, si están en la misma dirección).
// Se carga en <head>, sin defer, para que la página no aparezca primero en claro. Los colores viven en temas/iris.css.
// Única diferencia: el logo cambia según data-logo-claro y data-logo-oscuro de cada <img data-logo>.
(function () {
  const LLAVE = "biaani_modo";
  const FONDO = { claro: "#F4F5F8", violeta: "#252B7A", aurora: "#080A18" };   // barra del navegador · estilo-fijo: --hueso de cada modo
  const MODOS = [
    ["claro", "Claro"],
    ["violeta", "Violeta"],
    ["aurora", "Oscuro"],
    ["auto", "Automático", "Cambia con la hora del día"],
  ];
  const raiz = document.documentElement;
  let elegido = "claro";
  const leer = () => {
    try { const v = localStorage.getItem(LLAVE); return MODOS.some((m) => m[0] === v) ? v : "claro"; } catch (e) { return "claro"; }
  };

  // Automático: de 7 a 17 h claro, de 17 a 20 h violeta y de noche oscuro
  function segunHora() {
    const h = new Date().getHours();
    return h >= 7 && h < 17 ? "claro" : h >= 17 && h < 20 ? "violeta" : "aurora";
  }
  function aplicar() {
    const modo = elegido === "auto" ? segunHora() : elegido;
    if (modo === "claro") delete raiz.dataset.modo; else raiz.dataset.modo = modo;
    const barra = document.querySelector('meta[name="theme-color"]');
    if (barra) barra.content = FONDO[modo];
    document.querySelectorAll("img[data-logo]").forEach((img) => {   // el logo de letras oscuras no se ve sobre fondo oscuro
      const src = modo === "claro" ? img.dataset.logoClaro : img.dataset.logoOscuro;
      if (src && img.getAttribute("src") !== src) img.src = src;
    });
  }
  elegido = leer();
  aplicar();
  setInterval(() => { if (elegido === "auto") aplicar(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) aplicar(); });

  document.addEventListener("DOMContentLoaded", () => {
    aplicar();
    const caja = document.querySelector("[data-modos]");
    if (!caja) return;
    caja.innerHTML = `
      <button type="button" class="modos__boton" aria-expanded="false" aria-controls="modos-menu" aria-label="Cambiar colores" title="Cambiar colores">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>
      </button>
      <div class="modos__menu" id="modos-menu" role="radiogroup" aria-label="Colores de la página" hidden>${MODOS.map(([clave, nombre, nota]) => `
        <label><input type="radio" name="modo" value="${clave}"><i class="modos__muestra modos__muestra--${clave}"></i><span>${nombre}${nota ? `<small>${nota}</small>` : ""}</span></label>`).join("")}
      </div>`;
    const boton = caja.querySelector("button"), menu = caja.querySelector(".modos__menu");
    const marcar = () => { menu.querySelector(`[value="${elegido}"]`).checked = true; };
    const abrir = (si) => { menu.hidden = !si; boton.setAttribute("aria-expanded", String(si)); if (si) menu.querySelector(":checked").focus(); };
    marcar();
    boton.addEventListener("click", () => abrir(menu.hidden));
    menu.addEventListener("change", (e) => {
      elegido = e.target.value;
      try { localStorage.setItem(LLAVE, elegido); } catch (err) { /* sin almacenamiento: dura esta visita */ }
      aplicar();
    });
    caja.addEventListener("keydown", (e) => {   // las flechas mueven la opción, no la página
      if (e.key === "Escape" && !menu.hidden) { abrir(false); boton.focus(); }
      e.stopPropagation();
    });
    document.addEventListener("pointerdown", (e) => { if (!caja.contains(e.target)) abrir(false); });
    caja.addEventListener("focusout", (e) => { if (e.relatedTarget && !caja.contains(e.relatedTarget)) abrir(false); });
    addEventListener("storage", (e) => { if (e.key === LLAVE) { elegido = leer(); marcar(); aplicar(); } });   // otra pestaña
  });
})();
