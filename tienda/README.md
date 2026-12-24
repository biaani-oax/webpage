# Tienda demo (Gueelavi)

> Estado: **etapa 1 lista en local** (una sola página: menú por máquina, ventana de producto y carrito lateral). Etapa 2 lista en local: pedidos con folio, archivos y seguimiento. Nada está publicado.

## Abrirla

```bash
tienda-demo-bd.sh subir        # la primera vez; "actualizar" si la base ya existe
systemctl --user start tienda-demo   # en Titán arranca sola; http://127.0.0.1:8200/tienda/
./tienda/desarrollo.sh         # lo mismo a mano, si el servicio está detenido
python3 tienda/pruebas.py      # con la tienda abierta
```

## Decisiones (23 dic 2026)

- Pedidos en Postgres, no en Google Sheets. Sin CNC ni cursos en la tienda.
- El navegador guarda solo SKU, opción y cantidad; los precios los calcula el servidor con la base.
- Cada producto tiene un ícono SVG en la base (`publico.iconos`), que se usa en el carrito y cuando no hay foto. Los de ahora son temporales, del kit de marca.
- «Dar de alta un producto» es un marcador: solo aparece con `TIENDA_DEMO=1`. En la base, `productos.alta_pendiente` marca los que están a medias.

## Compra en una sola página (24 dic 2026)

- Pestañas por máquina con submenú (`app/menu.py` dice qué producto va en cada una). Lo que no esté ahí sale en «Más productos».
- El producto se abre en una ventana. Después de agregar, se minimiza al sacar el ratón; con el dedo, sola a los 2.5 s. Antes de agregar no se cierra, para no perder lo escrito.
- Texto y archivo son opcionales; lo que falte se pide por WhatsApp. El archivo se queda en el navegador (IndexedDB, máximo 15 MB): llega a Biaani al hacer el pedido.
- Renglones del mismo producto con distinto nombre van separados, pero suman piezas para el precio por cantidad.
- Papel picado (se vende por docena): el selector arranca en el mínimo de la base y suma de pliego en pliego o de docena en docena. La API recibe `cantidad` (docenas) y `sueltas` (0 a 11). Mínimo: 1 docena. Los pliegos sueltos se cobran en proporción a la docena, redondeado al peso (13 = $27).

## Colores y letra

La tienda usa el tema **Iris + Lavanda** en su modo **violeta** (azul violáceo de fondo), con los mismos valores que la página web. Vive en `app/estatico/tema-violeta.css`, que se carga al final; las fuentes (Jost y DM Mono) y el logo están en `app/estatico/`. Todos ven violeta: la tienda no sigue el selector de colores de la página.

## Textos editables

`contenido/tienda.md`: WhatsApp, entrega de pedidos de menos de $120, dirección y avisos. Se guarda y se recarga la página. Pendiente: un script que llene la página desde un `.md` central en git.

## Pedidos

- `publico.crear_pedido` pone precios y folio; si el total no coincide con el que vio el cliente, no se crea. Reintentar no duplica.
- El seguimiento usa un enlace secreto, no el folio, y no muestra nombre ni teléfono.
- Los archivos (imagen, PDF o SVG, 15 MB) quedan en `tienda/datos/archivos/`, fuera de git, y no se sirven por la web. `negocio.pedido_archivos` dice de quién es cada uno.
- Pruebas: `python3 tienda/pruebas_pedidos.py` (borra lo que crea).
- Papel picado: sin pedido mínimo, como los llaveros.

## Lanzar la demo en biaanioax.com/tienda

`playbooks/tienda.yml` de biaani-infra (rama local `tienda-demo`). Usa un Postgres aparte en Docker: no toca la base del chatbot ni la de la plataforma.

### -definir-

- Tono exacto del violeta: se tomó el modo «Violeta» de la página web (fondo `#252B7A`). Los íconos de productos siguen con los colores anteriores de la marca.
- Llaveros en láser: no hay ninguno en la base; los dos que existen son 3D.
- Placas de aluminio: se pusieron en Láser. Credenciales, sublimación, restauración y encuadernado: en Print & Cut.
- Termo: está en Láser, aunque también se hace con vinil.
- Paquetes: solo existe el de 6 adornos (`publico.paquetes` está vacía y el carrito aún no la lee).
- Promoción de fotos restauradas (50 %): se anuncia, pero el carrito no la descuenta.
- Adornos navideños: su texto dice «hasta el 15 de diciembre» y siguen a la venta.
- El asistente de WhatsApp todavía no lee estos pedidos ni sus archivos.
- Entrega de pedidos de $120 o más: se ofrecen las mismas tres opciones.
- Pedidos nuevos: todavía no te llega un aviso; se ven con `tienda-demo-bd.sh ver`.
- Aviso de privacidad formal; hoy solo hay una línea junto al formulario.

Catálogo de productos y servicios, y el recorrido de un pedido: **entra → se atiende → queda listo**.

## Qué ya existe y se reutiliza

| Pieza | Dónde | Qué aporta |
|---|---|---|
| Base de productos y pedidos | repo `biaani` (privado), `base-datos/01` a `08` | Catálogo, precios, clientes, pedidos, pagos, historial, alertas. Folio `P-2026-0001` |
| Ficha Gueelavi | `06_ficha_gueelavi.sql` (PR #6 de `biaani`, sin fusionar) | `publico.productos`: slug, fotos, frase, ocasiones, compra directa o cotizar |
| Archivos para láser, 3D y sublimación | repo `scripts`, `maker/mercaderia` | De nombre + opciones a SVG/STL |
| Colores, fuentes e iconos | `plataforma/app/estatico` | Aspecto de Biaani |
| Fachada «Tienda» en la portada | PR #17 | Entrada a la tienda desde la página |

Este repo es **público**: los SQL (costos y márgenes) se quedan en `biaani`; aquí no se copian.

## Propuesta

- **Código:** carpeta `tienda/` de este repo, como servicio aparte de `plataforma/`. La tienda la abre cualquiera; la plataforma guarda datos de alumnos.
- **Stack:** el mismo de la plataforma: FastAPI + Jinja2 + asyncpg + Postgres. Sin framework de JavaScript.
- **Base:** en la demo, un Postgres desechable en Docker, solo en `127.0.0.1`, con pedidos ficticios.
- **Permisos:** la tienda entra como `biaani_web`, que solo lee `publico.*`. Para crear pedidos se agrega una función `publico.crear_pedido()`; nunca lee clientes ni pedidos de otros.

## Estados

El flujo de la base manda para el cliente. Los pasos de fabricación van en una tabla nueva, `negocio.trabajos` (uno por renglón del pedido), para no mezclar «archivo listo» con «pedido listo».

| Diseño de pedidos-taller | Pedido (ya existe) | Trabajo (nuevo) |
|---|---|---|
| cotizado | `cotizacion`, `vista_previa` | — |
| confirmado | `esperando_anticipo` | — |
| pagado | anticipo en `pagos` → `en_produccion` | `pendiente` |
| generando | `en_produccion` | `generando` |
| listo (archivos) | `en_produccion` | `archivos_listos` |
| fabricado | `listo` | `fabricado` |
| entregado | `entregado` | — |

La correspondencia es una interpretación: los archivos originales de pedidos-taller no se han encontrado.

**Worker:** al crear un trabajo, la base avisa con `NOTIFY`; el worker escucha con `LISTEN`, revisa también los pendientes al arrancar y llama a `mercaderia.main([...])`.

| SKU | Generador |
|---|---|
| 3D-01 llavero | `llaveros` |
| TER-01, TER-02 termo | `termo` |
| SUB-01 sublimación | `sublimacion` |
| NAV-01 adorno | `encaje` |
| Los demás | a mano (sin generador) |

`caja` tiene generador, pero no producto en el catálogo.

## Etapas

1. **Catálogo:** lista por categoría, ficha con variantes, precio por cantidad y carrito. ✔
2. **Entra:** formulario de pedido → folio y página de seguimiento. ✔
3. **Se atiende:** tablero interno por estado, anticipo y alertas.
4. **Queda listo:** `trabajos` + worker con llavero, termo y sublimación.
5. **Revisión** y, solo con visto bueno, despliegue.

Fuera de la demo: cobro en línea, envíos y avisos reales por WhatsApp.
