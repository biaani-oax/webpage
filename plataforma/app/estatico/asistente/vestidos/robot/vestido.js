// Robotsito de Biaani. Parte del ícono "robot" del kit de marca (cabeza verde, cuerpo naranja) y usa
// solo sus colores. La antena es el "conector" de la N del logo y termina en una luz: biaani' es luz.
BiaaniAsistente.vestir({
  montar(caja) {
    caja.innerHTML = `
      <svg class="rb" viewBox="-6 0 132 120">
        <ellipse class="rb__sombra" cx="60" cy="116" rx="30" ry="3.5"/>
        <g class="rb__todo">
          <g class="rb__piernas"><rect x="42" y="103" width="14" height="12" rx="4"/><rect x="64" y="103" width="14" height="12" rx="4"/></g>
          <g class="rb__brazo"><path d="M41 87 L25 95 L36 103"/><circle cx="37" cy="102" r="5.5"/></g>
          <g class="rb__brazo rb__brazo--cadera"><path d="M79 87 L95 95 L84 103"/><circle cx="83" cy="102" r="5.5"/></g>
          <g class="rb__brazo rb__brazo--arriba"><path d="M79 89 L99 90 L109 77"/><circle cx="111" cy="73" r="6.5"/></g>
          <rect class="rb__torso" x="38" y="74" width="44" height="33" rx="11"/>
          <g class="rb__pecho">
            <circle class="rb__p rb__p--general" cx="60" cy="94" r="6"/>
            <path class="rb__p rb__p--academia" d="M60 87 L67.5 100 H52.5 Z"/>
            <path class="rb__p rb__p--maker" d="M60 87 L66.5 90.5 V97.5 L60 101 L53.5 97.5 V90.5 Z"/>
            <rect class="rb__p rb__p--tienda" x="54" y="88" width="12" height="12" rx="2"/>
            <path class="rb__p rb__p--moodle" d="M60 86.5 L67.5 94 L60 101.5 L52.5 94 Z"/>
          </g>
          <g class="rb__cabeza">
            <path class="rb__antena" d="M56 27 L67 11"/>
            <circle class="rb__halo" cx="68" cy="10" r="10"/>
            <circle class="rb__luz" cx="68" cy="10" r="5.5"/>
            <rect class="rb__oreja" x="13" y="42" width="13" height="20" rx="5"/><rect class="rb__oreja" x="94" y="42" width="13" height="20" rx="5"/>
            <rect class="rb__casco" x="21" y="25" width="78" height="54" rx="21"/>
            <rect class="rb__visor" x="30" y="34" width="60" height="36" rx="14"/>
            <clipPath id="rb-pantalla"><rect x="30" y="34" width="60" height="36" rx="14"/></clipPath>
            <g clip-path="url(#rb-pantalla)"><g class="rb__cara">
              <g class="rb__ojos">
                <rect x="38" y="40.5" width="15" height="19" rx="7"/><rect x="67" y="40.5" width="15" height="19" rx="7"/>
                <g class="rb__parpado rb__parpado--i"><path d="M35 20 H57 V46.8 L35 41.5 Z"/></g>
                <g class="rb__parpado rb__parpado--d"><path d="M63 20 H85 V41.5 L63 46.8 Z"/></g>
              </g>
              <path class="rb__contentos" d="M39 53 Q46 42 53 53 M67 53 Q74 42 81 53"/>
              <path class="rb__cerrados" d="M39 51 Q46 56 53 51 M67 51 Q74 56 81 51"/>
              <g class="rb__chapas"><circle cx="37" cy="62" r="2.8"/><circle cx="83" cy="62" r="2.8"/></g>
              <path class="rb__boca" d="M53 62.5 Q61 68 68 61"/>
              <ellipse class="rb__habla" cx="60" cy="63.5" rx="5.5" ry="3.5"/>
              <path class="rb__triste" d="M54 65.5 Q60 61 66 65.5"/>
            </g></g>
          </g>
        </g>
      </svg>`;
    this.ojos = caja.querySelector(".rb__ojos");
  },
  mirar(x, y) { this.ojos.style.transform = `translate(${(x * 3.5).toFixed(1)}px, ${(y * 2.5).toFixed(1)}px)`; },
});
