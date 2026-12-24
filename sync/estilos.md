# Estilos: una sola fuente

```
biaani/kit-marca/marca/tokens.css ─┐
                                   ├─ sync/estilos.py traer ─► sitio/css/tokens.css
webpage/sync/web.css ──────────────┘                       └─► plataforma/app/estatico/tokens.css
```

`tokens.css` es el «style» de todo: paleta, tintes, tipografías, trazo y radio. Las dos copias se generan, porque la página y la plataforma se publican por separado.

## Cambiar la paleta o una tipografía
1. Edita `kit-marca/marca/tokens.css` en `biaani` y une ese PR.
2. Aquí, con `biaani` clonado al lado y al día: `python3 sync/estilos.py traer`. También refresca logos e íconos.
3. Revisa la página y abre el PR. `sync/kit.json` guarda qué versión del kit se usó.

Una **tipografía nueva** necesita además su archivo `.woff2` en `sitio/fuentes/` y `plataforma/app/estatico/fuentes/`, con su `@font-face`.

## Reglas para el código
- Color: `var(--azul)`, `var(--papel)`, `var(--linea)`… Para un tono intermedio, `color-mix(in srgb, var(--carbon) 20%, transparent)`.
- Tipografía: `var(--fuente-titulos)`, `var(--fuente-texto)`, `var(--fuente-datos)`.
- Excepción real (como el logo de Google): `estilo-fijo: razón` en un comentario de la misma línea.
- `python3 sync/estilos.py revisar` lo comprueba. GitHub lo corre en cada PR (`.github/workflows/estilos.yml`).

## Estado (24 dic 2026)
| Dónde | Estado |
|---|---|
| Página, plataforma, burbuja y robotsito | Sin colores ni tipografías fijas |
| Logos, íconos y patrón | Idénticos al kit |
| Tema de Moodle (`moodle-server`) | Los 5 colores están copiados en `theme/biaani/lib.php`; coinciden con el kit |
| Asistente de Moodle (`local/biaanichat`) | Usa los colores del tema; los de respaldo son los de Moodle |

## Lo que falta: contenidos
Los **precios, horarios y el WhatsApp siguen escritos a mano** en `sitio/index.html`. Se corrige después de unir el #17, que rehace ese archivo:

1. `sync/contenido.py` lee `base-conocimiento/` con las mismas claves que ya usa `marketing/herramientas/datos.py` (`{{whatsapp}}`, `{{completa.primaria}}`).
2. En el HTML, cada dato lleva su clave: `<p data-dato="completa.primaria">$1,000</p>`. El script reescribe el valor. No agrega JavaScript y Google sigue leyendo el precio.
3. El revisor falla si un precio de la página no coincide con el de la base.
