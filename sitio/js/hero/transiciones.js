// Biblioteca de transiciones del hero. Se guardan todas: cada tema usa la que diga su data-transicion.
// Animan transform y opacity (las resuelve la tarjeta gráfica); las que descubren con una orilla irregular
// (quemado, confeti, binario) animan además clip-path, que tampoco recalcula la página.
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
  function alAzar(n) {   // siempre da lo mismo para el mismo número, para poder ir y volver
    let v = Math.imul(n + 7, 0x9E3779B1);
    v = Math.imul(v ^ (v >>> 15), 0x85EBCA6B);
    v = Math.imul(v ^ (v >>> 13), 0xC2B2AE35);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  }

  // Descubre B desde un borde: la caja entra y su lienzo se mueve lo mismo al revés, así el contenido no se desplaza.
  function descubre(ctx, eje, desde, cuadros, op) {
    ctx.anima(ctx.b, cuadros.map((c) => ({ ...eje(desde * (1 - c.v)), offset: c.t, easing: c.e })), op);
    ctx.anima(lienzo(ctx.b), cuadros.map((c) => ({ ...eje(-desde * (1 - c.v)), offset: c.t, easing: c.e })), op);
  }
  const TODO = [{ v: 0 }, { v: 1 }];
  const pct = (v) => Math.round(v * 1000) / 10 + "%";

  // Descubre B de arriba a abajo por columnas, cada una a su ritmo. frente(i, t) da la altura (0 a 1) de la columna i.
  function descubrePorColumnas(ctx, n, frente) {
    const pasos = 36;
    ctx.anima(ctx.b, Array.from({ length: pasos + 1 }, (_, k) => {
      const puntos = ["0% 0%", "100% 0%"];
      for (let i = n - 1; i >= 0; i--) {
        const alto = pct(Math.min(1, Math.max(0, frente(i, k / pasos))));
        puntos.push(`${pct((i + 1) / n)} ${alto}`, `${pct(i / n)} ${alto}`);
      }
      return { clipPath: `polygon(${puntos.join(",")})` };
    }));
  }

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

    quemado: {
      nombre: "Láser que quema", idea: "El cabezal recorre la pantalla en x, y; quema a su paso y descubre la tienda", ms: 2400,
      crear(ctx) {
        const filas = ctx.alto > ctx.ancho ? 8 : 6, alto = 1 / filas;
        const cuadros = [], cabezal = [], puente = [];
        for (let f = 0; f < filas; f++) {
          const ida = f % 2 === 0, t0 = f / filas, t1 = (f + 1) / filas;
          const arriba = pct(f * alto), abajo = pct((f + 1) * alto);
          // lo ya quemado: las filas de arriba completas y la actual hasta donde va el cabezal
          const forma = (x) => (ida
            ? `polygon(0% 0%, 100% 0%, 100% ${arriba}, ${x} ${arriba}, ${x} ${abajo}, 0% ${abajo})`
            : `polygon(0% 0%, 100% 0%, 100% ${abajo}, ${x} ${abajo}, ${x} ${arriba}, 0% ${arriba})`);
          const [de, a] = ida ? [0, 100] : [100, 0];
          cuadros.push({ clipPath: forma(de + "%"), offset: t0 }, { clipPath: forma(a + "%"), offset: t1 });
          cabezal.push({ ...x(de), offset: t0 }, { ...x(a), offset: t1 });
          puente.push({ ...y((f + 1) * alto * 100), offset: t0 }, { ...y((f + 1) * alto * 100), offset: t0 + (t1 - t0) * .8, easing: "ease-in-out" });

          // orilla carbonizada: crece con el cabezal, brilla y se apaga cuando pasa la fila siguiente
          const orilla = ctx.pinta("fx fx-orilla");
          Object.assign(orilla.style, { top: abajo, transformOrigin: ida ? "0 50%" : "100% 50%" });
          ctx.anima(orilla, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { desde: t0, hasta: t1 });
          ctx.anima(orilla, [{ opacity: 1 }, { opacity: 0 }], { desde: Math.min(t1, .93), hasta: Math.min(1, t1 + .14), easing: "ease-in" });

          // frente de fuego que acompaña al cabezal dentro de su fila
          const fila = ctx.pinta("fx fx-fila");
          Object.assign(fila.style, { top: arriba, height: pct(alto) });
          const fuego = ctx.pinta("fx fx-todo fx-fuego" + (ida ? "" : " fx-fuego--vuelta"), fila);
          ctx.anima(fuego, [x(0), x(ida ? 100 : -100)], { desde: t0, hasta: t1 });
          ctx.anima(fila, [{ opacity: 0 }, { opacity: 1, offset: .02 }, { opacity: 1, offset: .98 }, { opacity: 0 }], { desde: t0, hasta: t1 });

          // chispas que saltan y humo que sube
          for (let k = 0; k < 5; k++) {
            const r = alAzar(f * 17 + k), s = alAzar(f * 29 + k * 3), t = t0 + (t1 - t0) * (k + .5) / 5;
            const donde = de + (a - de) * (k + .5) / 5;
            const chispa = ctx.pinta("fx fx-chispa");
            Object.assign(chispa.style, { left: donde + "%", top: abajo });
            ctx.anima(chispa, [{ transform: "translate(0, 0) scale(1)", opacity: 1 }, { transform: `translate(${(r - .5) * 180}px, ${-30 - s * 70}px) scale(.8)`, opacity: 1, offset: .5, easing: "ease-in" }, { transform: `translate(${(r - .5) * 260}px, ${40 + s * 60}px) scale(0)`, opacity: 0 }],
              { desde: t, hasta: Math.min(1, t + .16), easing: "ease-out" });
            ctx.anima(chispa, [{ visibility: "hidden" }, { visibility: "visible" }], { desde: Math.max(0, t - .001), hasta: Math.max(.001, t) });
            if (k % 2) continue;
            const humo = ctx.pinta("fx fx-humo");
            Object.assign(humo.style, { left: donde + "%", top: abajo });
            ctx.anima(humo, [{ transform: "translateY(0) scale(.3)", opacity: 0 }, { opacity: .3, offset: .25 }, { transform: `translate(${(r - .5) * 60}px, -130px) scale(1.5)`, opacity: 0 }], { desde: t, hasta: Math.min(1, t + .3) });
          }
        }
        ctx.anima(ctx.b, cuadros);
        puente.push({ ...y(100), offset: 1 });
        const p = ctx.pinta("fx fx-todo fx-riel");
        ctx.anima(p, puente);
        ctx.anima(p, [{ opacity: 1 }, { opacity: 0 }], { desde: .96 });
        ctx.anima(ctx.pinta("fx fx-cabezal", p), cabezal);
      },
    },
    confeti: {
      nombre: "Papel picado en pedacitos", idea: "Caen pedacitos de papel picado y, por donde pasan, aparece la tienda", ms: 2000,
      crear(ctx) {
        const n = Math.max(9, Math.round(ctx.ancho / 46)), dura = .8;
        const inicio = Array.from({ length: n }, (_, i) =>   // las columnas vecinas caen casi juntas: la orilla ondula
          (1 - dura) * (.4 + .3 * Math.sin(i * .55 + 1) + .3 * alAzar(i * 7 + 2)));
        const cae = (i, t) => ((t - inicio[i]) / dura) * 1.24 - .12;      // de poco arriba a poco abajo de la pantalla
        descubrePorColumnas(ctx, n, cae);
        const lado = ctx.ancho / n;
        for (let i = 0; i < n; i++) {
          // k = 0 a 2 van en la orilla y la tapan; las demás caen sueltas alrededor
          for (let k = 0; k < 5; k++) {
            const a = alAzar(i * 41 + k * 5), b = alAzar(i * 13 + k * 11), orilla = k < 3;
            const p = ctx.pinta("fx fx-papelito");
            const tam = lado * (orilla ? 1.1 + a * .5 : .5 + a * .5);
            Object.assign(p.style, {
              width: tam + "px", height: tam + "px",
              left: (i + .5) * lado - tam / 2 + (orilla ? (k - 1) * lado * .4 : (a - .5) * lado * 3) + "px",
              top: -tam / 2 + (orilla ? (b - .5) * lado * 1.1 : 0) + "px",
              backgroundPosition: `${Math.floor(b * 4) * 100 / 3}% 0`,
            });
            const adelanto = orilla ? 0 : (b - .35) * .3;
            const desde = Math.min(1 - dura, Math.max(0, inicio[i] + adelanto));
            const g0 = a * 360, giro = (b > .5 ? 1 : -1) * (120 + a * 220);
            ctx.anima(p, [0, .25, .5, .75, 1].map((q) => ({
              transform: `translate(${Math.sin(q * 9 + i) * lado * .22}px, ${(q * 1.24 - .12) * ctx.alto}px) rotate(${g0 + giro * q}deg) rotateX(${Math.sin(q * 12 + k) * (orilla ? 35 : 70)}deg)`,
            })), { desde, hasta: desde + dura });
          }
        }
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

    binario: {
      nombre: "Lluvia binaria", idea: "Caen unos y ceros sobre la tienda y los últimos van dejando ver el aula", ms: 2200,
      crear(ctx) {
        const n = Math.max(12, Math.round(ctx.ancho / 34)), dura = .6, largo = .8;   // largo: tira de números, en pantallas
        const inicio = Array.from({ length: n }, (_, i) => alAzar(i * 3 + 1) * (1 - dura));
        const cima = (i, t) => ((t - inicio[i]) / dura) * (1 + largo) - largo;         // borde de arriba de la tira
        descubrePorColumnas(ctx, n, (i, t) => cima(i, t) + largo * .3);                // el último tercio ya cae sobre el aula
        const colores = ["--carbon", "--blanco", "--carbon", "--salvia-noche"];
        const lineas = Math.ceil(ctx.alto * largo / 26);
        for (let i = 0; i < n; i++) {
          const c = ctx.pinta("fx fx-bits");
          c.textContent = Array.from({ length: lineas }, (_, j) => (alAzar(i * 57 + j) > .5 ? 1 : 0)).join("\n");
          Object.assign(c.style, { left: pct(i / n), width: pct(1 / n), height: pct(largo), color: `var(${colores[i % 4]})` });
          ctx.anima(c, [{ transform: `translateY(${-largo * ctx.alto}px)` }, { transform: `translateY(${ctx.alto}px)` }], { desde: inicio[i], hasta: inicio[i] + dura });
        }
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

    /* ---------- para cualquier paso ---------- */
    cubo: {
      nombre: "Cubo", idea: "Los temas son caras de un cubo que gira", ms: 1100,
      crear(ctx) {
        const m = ctx.ancho / 2;
        const cara = (g, z) => ({ transform: `translateZ(${-m - z}px) rotateY(${g}deg) translateZ(${m}px)` });
        const lejos = ctx.ancho * .25;
        [ctx.a, ctx.b].forEach((s) => { s.style.backfaceVisibility = "hidden"; });
        ctx.anima(ctx.a, [{ ...cara(0, 0), easing: "ease-in" }, { ...cara(-45, lejos), easing: "ease-out" }, cara(-90, 0)]);
        ctx.anima(ctx.b, [{ ...cara(90, 0), easing: "ease-in" }, { ...cara(45, lejos), easing: "ease-out" }, cara(0, 0)]);
      },
    },
    atravesar: {
      nombre: "Atravesar", idea: "La cámara cruza un tema y llega al que está detrás", ms: 1000,
      crear(ctx) {
        ctx.encima(ctx.a);
        ctx.anima(ctx.a, [{ transform: "scale(1)", opacity: 1, easing: "cubic-bezier(.5,0,.9,.6)" }, { opacity: 1, offset: .32 }, { transform: "scale(2.6)", opacity: 0, offset: .6 }, { transform: "scale(2.6)", opacity: 0 }]);
        ctx.anima(ctx.b, [{ transform: "scale(.72)" }, { transform: "scale(1)" }], { easing: LLEGA });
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
