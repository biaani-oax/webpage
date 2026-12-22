// Transiciones del hero. Solo animan transform y opacity (las resuelve la tarjeta gráfica, no recalculan la página).
//
// Cada transición es { nombre, idea, ms, crear(ctx) } y describe el camino de la diapositiva A a la B.
// hero.js la reproduce al revés para volver de B a A, así que se escribe una sola vez.
//   ctx.a, ctx.b          diapositivas que salen y entran (B queda encima de A)
//   ctx.orden             diapositivas de B a A, en orden (para recorrerlas todas)
//   ctx.pinta(clase, …)   crea un elemento de efecto; se borra solo al terminar
//   ctx.anima(el, cuadros, {desde, hasta, easing})   desde y hasta en fracción (0 a 1) de la duración
//   ctx.cambio(t)         en t deja de verse A y se ve B de golpe (cuando algo tapa la pantalla)
window.BIAANI_TRANSICIONES = (function () {
  const SUAVE = "cubic-bezier(.65,0,.25,1)";
  const LLEGA = "cubic-bezier(.22,1,.36,1)";
  const lienzo = (s) => s.querySelector(".slide__lienzo");
  const x = (v) => ({ transform: `translateX(${v}%)` });
  const y = (v) => ({ transform: `translateY(${v}%)` });
  const alAzar = (n) => (Math.imul(n + 7, 2654435761) >>> 0) / 4294967296;   // siempre igual, para poder ir y volver

  // Descubre B desde un borde: la caja entra y su lienzo se mueve lo mismo al revés, así el contenido no se desplaza.
  function descubre(ctx, eje, desde, cuadros, op) {
    ctx.anima(ctx.b, cuadros.map((c) => ({ ...eje(desde * (1 - c.v)), offset: c.t, easing: c.e })), op);
    ctx.anima(lienzo(ctx.b), cuadros.map((c) => ({ ...eje(-desde * (1 - c.v)), offset: c.t, easing: c.e })), op);
  }
  const TODO = [{ v: 0 }, { v: 1 }];

  return {
    /* ---------- 1 → 2 · Academia a Maker Space ---------- */
    laser: {
      nombre: "Corte láser", idea: "Un haz recorre la pantalla y corta el paso al taller", ms: 1100,
      crear(ctx) {
        const op = { easing: SUAVE };
        descubre(ctx, x, -100, TODO, op);
        ctx.anima(ctx.pinta("fx fx-todo fx-laser"), [x(0), x(100)], op);
      },
    },
    capas: {
      nombre: "Impresión 3D", idea: "El taller se imprime capa por capa, de abajo hacia arriba", ms: 1500,
      crear(ctx) {
        const capas = 7, cuadros = [];
        for (let i = 0; i < capas; i++) {
          cuadros.push({ t: i / capas, v: i / capas, e: "linear" }, { t: (i + .45) / capas, v: i / capas, e: SUAVE });
        }
        cuadros.push({ t: 1, v: 1 });
        descubre(ctx, y, 100, cuadros);
        const puente = ctx.pinta("fx fx-todo fx-puente");
        ctx.anima(puente, cuadros.map((c) => ({ ...y(100 - 100 * c.v), offset: c.t, easing: c.e })));
        ctx.anima(puente, [{ opacity: 1 }, { opacity: 0 }], { desde: .9 });
        const boquilla = ctx.pinta("fx fx-boquilla", puente);
        ctx.anima(boquilla, Array.from({ length: capas + 1 }, (_, i) => ({ ...x(i % 2 ? 92 : 8), easing: "ease-in-out" })));
      },
    },
    paneles: {
      nombre: "Paneles de color", idea: "Tres láminas de color cruzan y dejan armado el taller", ms: 1200,
      crear(ctx) {
        ["--verde", "--naranja", "--azul"].forEach((color, i) => {
          const p = ctx.pinta("fx fx-panel");
          p.style.background = `var(${color})`;
          const t = (v) => ({ transform: `translateX(${v}%) skewX(-10deg)` });
          ctx.anima(p, [{ ...t(115), easing: SUAVE }, { ...t(0), offset: .5, easing: SUAVE }, t(-115)], { desde: i * .1, hasta: .8 + i * .1 });
        });
        ctx.cambio(.55);
      },
    },

    /* ---------- 2 → 3 · Maker Space a Tienda ---------- */
    "papel-picado": {
      nombre: "Papel picado", idea: "La tienda baja como un telón con su tira de papel picado", ms: 1300,
      crear(ctx) {
        const op = { easing: SUAVE };
        descubre(ctx, y, -100, TODO, op);
        // la tira cuelga 120 px bajo el borde: empieza escondida arriba y al final sale por abajo
        ctx.anima(ctx.pinta("fx fx-todo fx-picado"), [{ transform: "translateY(calc(-100% - 120px))" }, y(0)], op);
      },
    },
    rompecabezas: {
      nombre: "Rompecabezas", idea: "Las piezas se arman sobre el taller y se abren hacia la tienda", ms: 1400,
      crear(ctx) {
        const { ancho, alto } = ctx;
        const cols = ancho > alto ? 7 : 4, filas = Math.max(3, Math.round(cols * alto / ancho));
        const mesa = ctx.pinta("fx fx-mesa");
        mesa.style.gridTemplate = `repeat(${filas}, 1fr) / repeat(${cols}, 1fr)`;
        const colores = ["--verde", "--hueso", "--azul", "--carbon"];
        for (let i = 0; i < cols * filas; i++) {
          const c = i % cols, f = Math.floor(i / cols);
          const p = ctx.pinta("fx-pieza", mesa);
          p.style.background = `var(${colores[(c + f * 3) % 4]})`;
          p.style.zIndex = cols - c;
          const d = (c / cols + f / filas) / 2 * .2;
          const giro = alAzar(i) * 120 - 60;
          const t = (e, g) => ({ transform: `rotate(${g}deg) scale(${e})` });
          ctx.anima(p, [{ ...t(0, giro), easing: LLEGA }, { ...t(1, 0), offset: .37 }, { ...t(1, 0), offset: .64, easing: "cubic-bezier(.64,0,.78,0)" }, t(0, -giro)],
            { desde: d, hasta: .8 + d });
        }
        ctx.cambio(.5);
      },
    },
    aparador: {
      nombre: "Aparador", idea: "La pantalla se vuelve tarjeta y pasa al siguiente producto del estante", ms: 1200,
      crear(ctx) {
        ctx.marco();
        const t = (v, e) => `translateX(${v}%) scale(${e})`;
        ctx.anima(ctx.a, [{ transform: t(0, 1), easing: SUAVE }, { transform: t(0, .82), offset: .28, easing: SUAVE }, { transform: t(-92, .82), offset: .74 }, { transform: t(-108, 1) }]);
        ctx.anima(ctx.b, [{ transform: t(108, 1), easing: SUAVE }, { transform: t(92, .82), offset: .28, easing: SUAVE }, { transform: t(0, .82), offset: .74, easing: SUAVE }, { transform: t(0, 1) }]);
      },
    },

    /* ---------- 3 → 4 · Tienda a Aula en línea ---------- */
    pagina: {
      nombre: "Hoja de cuaderno", idea: "La tienda se pasa como hoja y debajo está el aula", ms: 1200,
      crear(ctx) {
        ctx.encima(ctx.a);
        ctx.a.style.transformOrigin = "0 50%";
        ctx.a.style.backfaceVisibility = "hidden";
        ctx.anima(ctx.a, [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-92deg)" }], { easing: "cubic-bezier(.6,0,.4,1)" });
        const sombra = ctx.pinta("fx fx-sombra", ctx.b);
        ctx.anima(sombra, [{ opacity: .55 }, { opacity: 0 }], { easing: "ease-out" });
      },
    },
    pantalla: {
      nombre: "Encender pantalla", idea: "La tienda se apaga en una línea y se enciende el aula", ms: 1000,
      crear(ctx) {
        const t = (a, b) => ({ transform: `scale(${a}, ${b})` });
        ctx.anima(ctx.a, [{ ...t(1, 1), easing: "cubic-bezier(.7,0,.84,0)" }, { ...t(1, .008), offset: .7 }, t(0, .008)], { hasta: .45 });
        ctx.anima(ctx.b, [{ ...t(0, .008) }, { ...t(1, .008), offset: .35, easing: LLEGA }, t(1, 1)], { desde: .45 });
      },
    },
    codigo: {
      nombre: "Lluvia de código", idea: "Columnas de código caen, cubren la tienda y cargan el aula", ms: 1400,
      crear(ctx) {
        const n = ctx.ancho > 700 ? 10 : 5, lineas = Math.ceil(ctx.alto / 26);
        const signos = ["01", "{ }", "</>", "x²", "if", "π", "10", "( )", "∫", "=>", "∑", "led"];
        const caja = ctx.pinta("fx fx-columnas");
        for (let i = 0; i < n; i++) {
          const c = ctx.pinta("fx-columna", caja);
          c.textContent = Array.from({ length: lineas }, (_, j) => signos[Math.floor(alAzar(i * 31 + j) * signos.length)]).join("\n");
          const d = alAzar(i * 5) * .2;
          ctx.anima(c, [{ ...y(-101), easing: SUAVE }, { ...y(0), offset: .37 }, { ...y(0), offset: .64, easing: SUAVE }, y(101)], { desde: d, hasta: .8 + d });
        }
        ctx.cambio(.5);
      },
    },

    /* ---------- 4 → 1 · Aula en línea de regreso a la bienvenida ---------- */
    luz: {
      nombre: "Biaani’, la luz", idea: "Se enciende una luz que crece hasta llenar la bienvenida", ms: 1300,
      crear(ctx) {
        ["--naranja", "--verde", "--hueso"].forEach((color, i) => {
          const c = ctx.pinta("fx fx-luz");
          c.style.background = `var(${color})`;
          ctx.anima(c, [{ transform: "scale(0)" }, { transform: "scale(1)" }], { desde: i * .13, hasta: .52 + i * .13, easing: "cubic-bezier(.6,0,.6,1)" });
          // al llenarse, los discos de color se quitan y solo se desvanece el hueso
          ctx.anima(c, [{ opacity: 1 }, { opacity: 0 }], i === 2 ? { desde: .8 } : { desde: .79, hasta: .8 });
        });
        ctx.cambio(.79);
      },
    },
    conector: {
      nombre: "El conector de la N", idea: "Dos nodos se unen con una línea, como en el logo, y la línea se abre", ms: 1400,
      crear(ctx) {
        const { ancho, alto } = ctx;
        const ang = Math.atan2(alto * .56, ancho * .56) * 180 / Math.PI;
        const largo = Math.hypot(ancho, alto) * .56 / (2 * Math.max(innerWidth, innerHeight));   // de nodo a nodo
        const linea = ctx.pinta("fx fx-linea");
        const t = (a, b) => ({ transform: `rotate(${ang}deg) scale(${a}, ${b})` });
        ctx.anima(linea, [t(0, .006), { ...t(0, .006), offset: .15, easing: SUAVE }, { ...t(largo, .006), offset: .42, easing: "ease-in" }, { ...t(1, .006), offset: .5, easing: "cubic-bezier(.7,0,.3,1)" }, t(1, 1)], { hasta: .82 });
        ctx.anima(linea, [{ opacity: 1 }, { opacity: 0 }], { desde: .84 });
        [["--verde", 22, -1], ["--azul", 78, 1]].forEach(([color, pos, s]) => {
          const nodo = ctx.pinta("fx fx-nodo");
          Object.assign(nodo.style, { background: `var(${color})`, left: pos + "%", top: pos + "%" });
          const n = (e, k) => ({ transform: `translate(${s * k * ancho * .4}px, ${s * k * alto * .4}px) scale(${e})` });
          ctx.anima(nodo, [{ ...n(0, 0), easing: "cubic-bezier(.34,1.56,.64,1)" }, { ...n(1, 0), offset: .25 }, { ...n(1, 0), offset: .5, easing: "ease-in" }, n(1.6, 1)], { hasta: .82 });
        });
        ctx.cambio(.83);
      },
    },
    rebobinar: {
      nombre: "Rebobinar", idea: "Se aleja, regresa por todas las diapositivas y aterriza en la bienvenida", ms: 1500,
      crear(ctx) {
        ctx.marco();
        const n = ctx.orden.length - 1;
        ctx.orden.forEach((s, i) => {
          const t = (de, paso, e) => ({ transform: `translateX(${(i - de) * paso}%) scale(${e})` });
          ctx.anima(s, [{ ...t(n, 104, 1), easing: SUAVE }, { ...t(n, 76, .72), offset: .22, easing: SUAVE }, { ...t(0, 76, .72), offset: .78, easing: SUAVE }, t(0, 104, 1)]);
        });
      },
    },

    /* ---------- de uso general: saltos entre diapositivas que no son vecinas ---------- */
    deslizar: {
      nombre: "Deslizar", idea: "Paso lateral simple", ms: 600,
      crear(ctx) {
        ctx.anima(ctx.a, [x(0), x(-100)], { easing: SUAVE });
        ctx.anima(ctx.b, [x(100), x(0)], { easing: SUAVE });
      },
    },
  };
})();
