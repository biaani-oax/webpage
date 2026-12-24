# Página de inicio por temas

La página es una cuadrícula: **a los lados se cambia de tema, hacia abajo se recorren las páginas completas de ese tema.**

| Tema (`data-slide`) | Páginas, de arriba a abajo |
|---|---|
| Academia | Bienvenida · El nombre · Un sábado · Membresías · Qué incluye · Eventos y talleres |
| Maker Space | Portada · Lo fabricamos para ti |
| Tienda | Portada · Más del catálogo · Cómo pedir |
| Aula en línea (`moodle`) | Portada · Regularización en línea |

Todos terminan en **Visítanos** (con el pie). Está escrita una sola vez en el HTML, con `data-cierre`; `hero.js` la mueve al tema que se está viendo.

| Gesto | Qué pasa |
|---|---|
| Rueda, trackpad, dedo, ↓ ↑, espacio, puntos de la derecha | Página siguiente o anterior del tema. Si una página es más alta que la pantalla, primero se recorre |
| Dedo o trackpad a los lados, ← →, nombres del menú | Otro tema, dando la vuelta sin fin; siempre empieza en su portada |

La transición hacia abajo es del navegador (`scroll-snap` y animaciones ligadas al scroll, en `css/hero/paginas.css`): la página que sale se queda al fondo, se encoge y se oscurece mientras la nueva la cubre. En navegadores sin esa función, la página cambia igual, sin el efecto de fondo.

## Agregar o cambiar una página

Dentro del tema, copia un bloque así. Los puntos de la derecha se arman solos con `data-titulo`; el `id` sirve para enlazarla (`<a href="#mi-pagina">`).

```html
<section class="pagina" id="mi-pagina" data-titulo="Mi página" aria-labelledby="t-mi-pagina">
  <div class="pagina__hoja seccion seccion--tinte-azul">
    <div class="contenedor"><h2 id="t-mi-pagina">Título</h2></div>
  </div>
</section>
```

## Transiciones entre temas

Elegidas por Biaani (24 de diciembre de 2026):

| Paso | Transición | `data-transicion` |
|---|---|---|
| Academia → Maker | Impresión 3D | `capas` |
| Maker → Tienda | Láser que quema | `quemado` |
| Tienda → Aula | Lluvia de 1 y 0 | `binario` |
| Aula → Academia | Rebobinar | `rebobinar` |

Las demás **se conservan** en `js/hero/transiciones.js` como biblioteca, y cualquiera sirve en cualquier paso: `confeti` (papel picado en pedacitos), `papel-picado`, `laser`, `paneles`, `rompecabezas`, `aparador`, `pagina`, `pantalla`, `codigo`, `luz`, `conector`, `cubo`, `atravesar` y `deslizar`.

Para verlas, abre la página con `?probar` al final (`http://localhost:8000/?probar`): el panel de arriba las reproduce en cada paso. Las visitas normales no lo cargan. Para fijar una, cambia `data-transicion="…"` en la diapositiva de **salida**, en `sitio/index.html`. Al regresar se reproduce la misma, al revés.

## Cambiar la portada de un tema

1. En `sitio/index.html`, entre `INICIO plantilla: …` y `FIN plantilla: …`, reemplaza lo que está dentro de `<div class="pagina__hoja portada">`. No quites las etiquetas que lo envuelven: las transiciones las mueven.
2. En `sitio/css/hero/<nombre>.css`, reemplaza el estilo. Empieza cada regla con `.s-maker .portada …` (la clase de ese tema) para no tocar las otras páginas.
3. Deja libre abajo `--espacio-controles` (ya viene como relleno del lienzo) y la esquina inferior derecha, donde va el asistente.
4. Revisa en 360×640, 390×844 y PC. Si no cabe en la pantalla, no se rompe: primero se recorre y luego pasa a la siguiente.

No uses atributos `style="…"` en el HTML: la política de seguridad (CSP) los bloquea cuando la plataforma sirve la página.

Para agregar una diapositiva, copia un `<article class="slide">` completo con su propio `data-slide`, `data-nombre` y `data-transicion`; el menú se arma solo.

## Enlaces del aula

Por omisión van a `https://aula.biaanioax.com/login/index.php`. Se cambian en `config.js` o con:

```bash
./sitio/configurar.sh https://app.biaanioax.com --moodle https://aula.biaanioax.com --moodle-invitado "https://aula.biaanioax.com/…"
```

## Eventos (asistente flotante)

- El hero emite `biaani:seccion` en `document` con `detail.seccion` (`academia`, `maker`, `tienda`, `moodle`) al cargar y al terminar cada cambio de tema.
- Atiende `biaani:ir` (cancelable) con `detail.seccion`, que puede ser un tema o el `id` de una página (`membresias`, `eventos`, `visitanos`…): si existe, llama a `preventDefault()` y se mueve.

## Rendimiento y accesibilidad

- Las transiciones animan `transform` y `opacity`, sin librerías; `quemado`, `confeti` y `binario` también recortan la página nueva con `clip-path`; los elementos de efecto se crean al empezar y se borran al terminar.
- Con «reducir movimiento» activado en el aparato, solo hay un fundido corto. Sin JavaScript queda una página larga normal.
