# Tour del maker space

Plano del maker space visto desde arriba. Al pasar el cursor sobre una máquina sale su nombre; al hacer clic, el plano se acerca y la ficha sale de la máquina al centro: qué hace, cómo funciona, qué productos salen de ella y un video.

| Dónde | Qué es |
|---|---|
| `/plataforma/tour/maker` | El tour público. Lo abre el botón «Conoce el Maker Space» de la página de inicio. Cada máquina tiene enlace directo: `…/tour/maker#laser` |
| `/plataforma/admin/tour` | El editor, solo para los correos de `ADMIN_EMAILS` (entra con Google). |
| `/plataforma/tour/maker/datos` | El mismo tour en JSON, por si otra parte de la página lo quiere usar. |

## Editar desde el panel

1. Entra a la plataforma → pestaña **Tour del maker**.
2. **Mover**: arrastra la máquina en el plano. **Tamaño**: jala el cuadrito azul de su esquina. Con teclado: flechas mueven, Alt + flechas cambian el tamaño, Shift da pasos grandes.
3. **Ficha**: a la derecha, con la máquina elegida. Las listas van una cosa por renglón.
4. **Dibujo**: elige uno de los que trae el tour o sube el tuyo (**Subir SVG**). El tuyo se acomoda al tamaño de la máquina sin deformarse.
5. **Guardar** (o Ctrl+S). Se ve al momento en el tour público. Si te equivocas, **Deshacer último guardado** regresa el anterior (y otra vez lo vuelve a traer).

Más cosas:
- **+ Agregar máquina** y **Duplicar**: la nueva aparece en medio del salón. El orden de la lista es el orden del recorrido (botones ↑ y ↓).
- **Datos del tour** (pestaña de la derecha): título, instrucciones, enlace de la tienda y el tamaño del salón.
- **Más → Descargar copia / Cargar copia**: respaldo del tour en un archivo JSON.
- **Más → Volver al tour de ejemplo**: carga el de ejemplo en el editor; no se publica hasta que guardes.
- Lo que dice `-definir-` sale marcado en el tour, en el editor y en la lista **Por completar**.
- Si cierras sin guardar, el navegador guarda un borrador; al volver te ofrece **Recuperar**.

### Tu propio dibujo SVG
- Dibújalo visto desde arriba, en un lienzo con la misma forma que la máquina en el plano (si la máquina es larga y angosta, el lienzo también).
- Exporta como «SVG simple» o «SVG optimizado», sin fotos incrustadas. Máximo 200 KB.
- La plataforma le quita todo lo que no sea dibujo (scripts, enlaces, archivos externos) y lo muestra como imagen.
- Usa colores de la marca por nombre: carbón, hueso, azul, verde y naranja (sus valores están en el kit de marca).

### Videos
- Pega un enlace de YouTube (`youtube.com/watch?v=…`, `youtu.be/…` o `shorts/…`). Se ve sin cookies.
- O un mp4 que ya esté en el sitio, con su ruta (`/videos/laser.mp4`): se reproduce solo, sin sonido y en bucle. Recomendado: 10 a 20 s, 720p, menos de 5 MB.
- Vacío: la ficha no muestra recuadro de video.

## Probar sin servidor

```bash
cd plataforma
python3 tour.py revisar                 # revisa el tour de ejemplo y lista lo que falta
python3 tour.py revisar tour-maker.json # revisa una copia descargada del panel
python3 tour.py abrir                   # tour y editor de prueba en http://localhost:8765
python3 tour.py vista-previa /tmp/tour  # los mismos dos archivos, para abrirlos con doble clic
```

En la vista previa el editor guarda solo en tu navegador y el tour de esa carpeta lo lee de ahí.

## Archivos

| Archivo | Para qué |
|---|---|
| `plataforma/app/tour/maker.json` | Tour de ejemplo: lo que se ve mientras no guardes uno en el panel |
| `plataforma/app/tour_datos.py` | Revisa el tour y limpia los SVG (lo usan la plataforma y `tour.py`) |
| `plataforma/app/tour_maker.py` | Rutas: tour público, datos y editor |
| `plataforma/app/estatico/tour/plano.js` | Dibujos de cada tipo de máquina y el plano (los comparten tour y editor) |
| `plataforma/app/estatico/tour/tour.js` · `editor.js` · `tour.css` | Tour público, editor y estilos (colores de `tokens.css`) |
| `plataforma/app/plantillas/tour_maker.html` · `admin/tour.html` | Páginas |

El tour guardado vive en la tabla `ajustes` de la base de la plataforma (`tour_maker`, y el anterior en `tour_maker_previo`). Cada guardado queda en la bitácora. Si la base no contesta, el tour público muestra el de ejemplo.

### Agregar un dibujo nuevo al código
En `plano.js`, agrega una función a `dibujos` (recibe ancho, alto y la máquina) y su nombre a `TIPOS` en `tour_datos.py`. Las clases `d-…` toman sus colores de `tour.css`.
