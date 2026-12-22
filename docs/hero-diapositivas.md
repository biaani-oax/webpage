# Hero por diapositivas

La primera pantalla son 4 diapositivas en ciclo: **Academia → Maker Space → Tienda → Aula en línea (Moodle) → Academia**.

| Gesto | Qué pasa |
|---|---|
| Rueda, trackpad o dedo hacia abajo | Avanza una diapositiva por gesto; después de la cuarta sigue el resto de la página |
| Hacia arriba | Regresa una por una |
| Dedo o trackpad a los lados, flechas del teclado o de pantalla | Avanza o regresa, dando la vuelta sin fin |
| Nombres (PC) o puntos (teléfono) | Salta a esa diapositiva |

## Elegir transiciones

Abre la página con `?probar` al final (`http://localhost:8000/?probar`). Arriba sale un panel con 3 opciones por paso; las visitas normales no lo cargan.

| Paso | A | B | C |
|---|---|---|---|
| Academia → Maker | `laser` | `capas` | `paneles` |
| Maker → Tienda | `papel-picado` | `rompecabezas` | `aparador` |
| Tienda → Aula | `pagina` | `pantalla` | `codigo` |
| Aula → Academia | `luz` | `conector` | `rebobinar` |

Para fijar una: en `sitio/index.html`, cambia `data-transicion="…"` de la diapositiva de **salida**. Al regresar se reproduce la misma, al revés. Cuando estén las cuatro definitivas, borra las demás de `js/hero/transiciones.js` y `css/hero/transiciones.css`, y también `probar.js` y `probar.css`.

## Cambiar una plantilla

1. En `sitio/index.html`, reemplaza lo que está dentro de `<div class="slide__lienzo">`, entre `INICIO plantilla: …` y `FIN plantilla: …`. No quites `<article class="slide" …>` ni el `slide__lienzo`: las transiciones los mueven.
2. En `sitio/css/hero/<nombre>.css`, reemplaza el estilo. Empieza cada regla con la clase de esa plantilla (`.s-maker …`) para no tocar las otras.
3. Deja libre abajo `--espacio-controles` (ya viene como relleno del lienzo) y la esquina inferior derecha, donde va el asistente.
4. Revisa en 360×640, 390×844 y PC. Si no cabe en la pantalla, no se rompe: hacia abajo vuelve al scroll normal y las diapositivas se cambian a los lados.

No uses atributos `style="…"` en el HTML: la política de seguridad (CSP) los bloquea cuando la plataforma sirve la página.

Para agregar una diapositiva, copia un `<article class="slide">` completo con su propio `data-slide`, `data-nombre` y `data-transicion`; el menú se arma solo.

## Enlaces del aula

Por omisión van a `https://aula.biaanioax.com/login/index.php`. Se cambian en `config.js` o con:

```bash
./sitio/configurar.sh https://app.biaanioax.com --moodle https://aula.biaanioax.com --moodle-invitado "https://aula.biaanioax.com/…"
```

## Eventos (asistente flotante)

- El hero emite `biaani:seccion` en `document` con `detail.seccion` (`academia`, `maker`, `tienda`, `moodle`) al cargar y al terminar cada cambio.
- Atiende `biaani:ir` (cancelable) con `detail.seccion`: si la diapositiva existe, llama a `preventDefault()` y se mueve.

## Rendimiento y accesibilidad

- Las transiciones solo animan `transform` y `opacity`, sin librerías; los elementos de efecto se crean al empezar y se borran al terminar.
- Con «reducir movimiento» activado en el aparato, solo hay un fundido corto. Sin JavaScript queda un carrusel nativo.
