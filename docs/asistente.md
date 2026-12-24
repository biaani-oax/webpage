# Asistente flotante: el robotsito y cómo cambiarlo

El asistente aparece abajo a la derecha de la página, se puede tocar y cambia lo que dice según la sección. Está hecho en tres piezas para que el diseño se trabaje aparte:

| Pieza | Dónde | Quién la cambia |
|---|---|---|
| **Guion**: frases y botones por sección | Panel → **Asistente** | Tú, sin tocar código |
| **Vestido**: el dibujo y sus animaciones | `plataforma/app/estatico/asistente/vestidos/<nombre>/` | Tu proyecto de diseño |
| **Motor**: clics, estados, chat | `plataforma/app/estatico/asistente/asistente.js` y `plataforma/app/asistente.py` | Casi nunca |

Las preguntas escritas las contesta el bot de siempre (pestaña Chatbot). Los botones no usan el modelo de lenguaje: responden al instante aunque esté apagado.

## Mientras espera la respuesta

El chat avanza solo por cinco etapas: al mandar, a los 3, 6, 20 y 45 segundos. Los textos y el interruptor **Variar los textos** están en Panel → **Asistente** → *Mientras espera la respuesta*. Encendido, elige uno al azar sin repetir el anterior. Si el bot no contesta en 90 segundos, el chat invita a escribir por WhatsApp.

Los tiempos y los textos de fábrica viven en `plataforma/app/espera.py`.

## Carácter: se enoja si le pican mucho

Con 4 clics seguidos avisa y con 7 se enoja. Cada enojo de la misma visita es peor; después del tercero vuelve a empezar, igual que al recargar o cambiar de página.

| Enojo | Qué hace |
|---|---|
| 1 | Se pone verde, crece y persigue el puntero 6 segundos |
| 2 | Verde otra vez: corre de lado a lado y borra la pantalla. Se redibuja al pasar el ratón o el dedo; con el 60 % listo, el resto aparece solo |
| 3 | Se pone rojo, persigue el puntero mientras se infla y explota. Regresa juntando sus piezas |

- En teléfono va hacia el último lugar que se tocó.
- Mientras corre, los clics lo atraviesan: estorba a la vista, pero la página sigue sirviendo.
- La página borrada vuelve sola si nadie dibuja en 8 segundos, y de inmediato con cualquier tecla o al abrir el chat. Un toque sobre algo que aún no se ve solo dibuja, no abre enlaces.
- Se calma antes con Esc, al abrir el chat o al cambiar de pestaña del navegador.
- Con teclado nunca se enoja, y con movimiento reducido solo cambia de color.

Se apaga y se cambian sus frases en Panel → **Asistente** → *Carácter*. Los clics y tiempos están en `PIQUETES` y `FURIA`, al inicio de `asistente.js`; lo que pinta sobre la pantalla, en `travesuras.js`, que solo se descarga con el primer enojo. Su verde sale de `--verde` y su rojo de `--naranja`. Las ideas que siguen se anotan en [`sync/robotsito.md`](../sync/robotsito.md).

## Poner otro diseño

El diseño actual es `robot`, hecho con el kit de marca. `prueba` es una cara sencilla que sirve de plantilla.

1. Copia la carpeta `vestidos/prueba` con otro nombre (minúsculas, números y guiones), por ejemplo `vestidos/robot`.
2. Cambia `vestido.js` y `vestido.css`. Las imágenes van en la misma carpeta.
3. Panel → Asistente → **Abrir banco de pruebas** → elige tu diseño y prueba cada estado y sección.
4. En Asistente elige el diseño, enciende **Mostrarlo en la página** si está apagado, y guarda. No hay que reiniciar.

Mientras esté apagado, o si el diseño falla al cargar, la página muestra la burbuja de chat normal.

### Lo que debe entregar el diseño

Un dibujo por estado. El motor decide cuándo toca cada uno:

| Estado | Cuándo | Cuánto dura |
|---|---|---|
| `reposo` | No pasa nada | Hasta que algo cambie |
| `saludo` | Al llegar a la página | 2.6 s |
| `atento` | Tiene el puntero encima, o su menú o el chat está abierto | Mientras siga así |
| `pensando` | El bot está preparando la respuesta | Hasta que conteste |
| `hablando` | Llegó la respuesta, o dice la frase de una sección nueva | 3.5 s |
| `feliz` | Tocaron uno de sus botones | 1.8 s |
| `dormido` | Un minuto sin actividad | Hasta que lo despierten |
| `error` | El chat falló | 3 s |
| `molesto` | Le picaron 4 veces seguidas | 2.2 s |
| `furioso` | Le picaron 7 veces seguidas. `[data-enojo]` en `.basist` dice cuál enojo es (1, 2 o 3) | Hasta 7 s |
| `explotado` | Final del tercer enojo: el dibujo en pedazos | 1.6 s |
| `apenado` | Ya se calmó y regresa a su lugar | 3.2 s |

Los cuatro últimos son opcionales: sin dibujo propio, el diseño se queda como en `reposo`. Mientras corre, el motor pone `--inclina` (de -14 a 14 grados) para ladear el dibujo hacia donde va.

- **Tamaño:** 104 × 104 px en PC y 88 × 88 px en teléfono (el robotsito usa 128 × 116 y 104 × 95). Se cambia con `--ancho` y `--alto` en `.basist` dentro de tu `vestido.css`.
- **Formato recomendado:** un SVG con animaciones CSS de `transform` y `opacity`. Es lo más ligero y se ve nítido en cualquier pantalla. También sirven imágenes WebP (una por estado, o una tira de cuadros).
- **Si usas una librería** (Lottie, por ejemplo), copia su archivo a tu carpeta. El banco de pruebas bloquea lo que venga de otros sitios, los `<script>` y `style="…"` escritos dentro del HTML, y WebAssembly (lo usa Rive).
- **Movimiento reducido:** respeta `prefers-reduced-motion`, como en el ejemplo.

### `vestido.js`

```js
BiaaniAsistente.vestir({
  montar(caja, ctx) { },         // obligatorio: pon tu dibujo dentro de caja (puede ser async)
  estado(nuevo, anterior) { },   // opcional: para lanzar animaciones desde JavaScript
  mirar(x, y) { },               // opcional: dirección del puntero, de -1 a 1 en cada eje
});
```

`ctx.recurso("bot.webp")` da la dirección completa de un archivo de tu carpeta (úsala siempre: la página y la plataforma pueden vivir en direcciones distintas). `ctx.sinMovimiento` es `true` si la persona pidió menos animación.

Muchas veces basta con CSS, porque el estado y la sección están en el HTML:

```css
[data-estado="pensando"] .mi-antena { animation: parpadea 1s infinite; }
.basist[data-seccion="maker"] .mi-cuerpo { fill: var(--naranja); }
```

## Qué recuerda

- **Tus ajustes** (diseño, nombre, frases y botones) se guardan en la base de la plataforma.
- **Lo que prefiere cada visitante:** si cierra un mensaje con la ×, el asistente deja de hablar solo hasta que lo vuelva a tocar. Se guarda en su navegador.

## Conectar la página (hero, diapositivas)

Todo va por eventos de `document`; ningún archivo depende del otro.

```js
// La página avisa que cambió de diapositiva: academia, maker, tienda o moodle
document.dispatchEvent(new CustomEvent("biaani:seccion", { detail: { seccion: "maker" } }));

// El asistente pide ir a una sección. Si la página sabe hacerlo, cancela el evento y se mueve;
// si nadie lo cancela, el asistente se desplaza al elemento con ese id.
document.addEventListener("biaani:ir", (e) => { e.preventDefault(); irA(e.detail.seccion); });
```

| Evento | Quién lo manda | `detail` |
|---|---|---|
| `biaani:seccion` | La página | `seccion` |
| `biaani:ir` | El asistente | `seccion` |
| `biaani:asistente` | El asistente | `estado`, `anterior` |
| `biaani:chat` | El chat | `estado`: `listo`, `abierto`, `cerrado`, `enviando`, `respuesta`, `error` |

Desde cualquier script: `BiaaniAsistente.decir("texto")`, `BiaaniAsistente.estado("feliz")`, `BiaaniAsistente.enojar(2)` (1, 2 o 3) y `BiaaniAsistente.seccion("tienda")`.

**Sección nueva:** agrégala a `SECCIONES` en `plataforma/app/asistente.py`, reinicia la plataforma y aparece en el panel.

## API

| Ruta | Qué hace |
|---|---|
| `GET /plataforma/asistente/config` | Guion y diseño. Apagado: `{"activo": false, "version": 1}` |
| `POST /plataforma/asistente/evento` | Suma 1 al contador del día. Cuerpo: `{"tipo": "aparece" \| "clic" \| "accion", "seccion": "maker", "accion": "texto del botón"}`. Encabezado `X-Biaani-Chat: 1`. Responde 204 |

```json
{
  "activo": true, "version": 1, "nombre": "Asistente de Biaani",
  "vestido": {"nombre": "prueba", "ruta": "asistente/vestidos/prueba/"},
  "caracter": {"molesto": ["…"], "furioso": ["…"], "borra": ["…"], "dibuja": ["…"], "explota": ["…"], "calmado": ["…"]},
  "secciones": {
    "maker": {"texto": "¿Tienes una idea? En el Maker Space la fabricamos.",
              "acciones": [{"texto": "¿Qué pueden fabricar?", "tipo": "chat", "valor": "¿Qué pueden fabricar en el Maker Space?"}]}
  }
}
```

`caracter` es `null` cuando está apagado.

Tipos de botón: `chat` (manda `valor` como pregunta), `ir` (sección), `agenda`, `entrar` y `enlace` (solo `http` o `https`).

**Privacidad y seguridad.** Los contadores son sumas por día, sin cookie, IP ni identificador. Solo se cuentan secciones y botones que existen en el guion. Únicamente la plataforma y las páginas de `SITIO_ORIGENES` pueden usar la API, con un límite de 120 peticiones por minuto por IP, aparte del límite de la plataforma.
