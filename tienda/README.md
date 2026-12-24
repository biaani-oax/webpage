# Tienda demo (Gueelavi)

> Estado: **etapa 1 lista en local** (catálogo, ficha y carrito). Todavía no crea pedidos. Nada está publicado.

## Abrirla

```bash
tienda-demo-bd.sh subir        # la primera vez; "actualizar" si la base ya existe
./tienda/desarrollo.sh         # http://127.0.0.1:8200/tienda/
python3 tienda/pruebas.py      # con la tienda abierta
```

## Decisiones (23 dic 2026)

- Pedidos en Postgres, no en Google Sheets. Sin CNC ni cursos en la tienda.
- El navegador guarda solo SKU, opción y cantidad; los precios los calcula el servidor con la base.
- Cada producto tiene un ícono SVG en la base (`publico.iconos`), que se usa en el carrito y cuando no hay foto. Los de ahora son temporales, del kit de marca.
- «Dar de alta un producto» es un marcador: solo aparece con `TIENDA_DEMO=1`. En la base, `productos.alta_pendiente` marca los que están a medias.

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
2. **Entra:** formulario de pedido → folio y página de seguimiento.
3. **Se atiende:** tablero interno por estado, anticipo y alertas.
4. **Queda listo:** `trabajos` + worker con llavero, termo y sublimación.
5. **Revisión** y, solo con visto bueno, despliegue.

Fuera de la demo: cobro en línea, envíos y avisos reales por WhatsApp.
