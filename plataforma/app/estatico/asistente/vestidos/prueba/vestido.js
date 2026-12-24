// Vestido de PRUEBA: una cara sencilla para probar los estados mientras llega el diseño de verdad.
// Para hacer el tuyo copia esta carpeta con otro nombre (ver docs/asistente.md).
BiaaniAsistente.vestir({
  // Se llama una vez. caja: el elemento donde va tu dibujo. ctx.recurso("bot.webp") da la dirección
  // completa de un archivo de esta carpeta; ctx.sinMovimiento es true si la persona pidió menos animación.
  montar(caja, ctx) {
    caja.innerHTML = `
      <svg class="vp" viewBox="0 0 100 100">
        <g class="vp__cuerpo">
          <circle class="vp__cara" cx="50" cy="52" r="40"/>
          <g class="vp__ojos"><ellipse cx="37" cy="48" rx="5" ry="7"/><ellipse cx="63" cy="48" rx="5" ry="7"/></g>
          <path class="vp__boca" d="M38 66 Q50 76 62 66"/>
          <g class="vp__puntos"><circle cx="38" cy="68" r="3.5"/><circle cx="50" cy="68" r="3.5"/><circle cx="62" cy="68" r="3.5"/></g>
        </g>
      </svg>`;
    this.ojos = caja.querySelector(".vp__ojos");
  },

  // Opcional. El estado también está en caja[data-estado], así que muchas veces basta con CSS.
  // Sirve para lanzar animaciones de una librería. estado(nuevo, anterior) {}

  // Opcional: hacia dónde está el puntero, de -1 a 1 en cada eje.
  mirar(x, y) { this.ojos.style.transform = `translate(${x * 6}px, ${y * 5}px)`; },
});
