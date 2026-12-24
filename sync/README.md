# sync/ · quién mueve qué

Varias sesiones trabajan a la vez en Biaani. Esta carpeta evita que se pisen: cada cosa tiene **una fuente y un dueño**, y el agente de webpage junta todo en la página.

| Documento | Para qué |
|---|---|
| [estilos.md](estilos.md) | Paleta y tipografías sin valores fijos |
| [fase-2.md](fase-2.md) | Bot + WhatsApp Business: pasos y entregables |
| [equipo-de-bots.md](equipo-de-bots.md) | Futuro: varios bots con personalidad, repartidos entre máquinas |
| [robotsito.md](robotsito.md) | Carácter del robot de la página: qué hace y qué ideas siguen |
| [unir.md](unir.md) | Página, plataforma y Moodle como un solo sistema |
| [buzon/](buzon/) | Peticiones de otras sesiones al agente de webpage |

## Dueños

| Qué | Fuente (el único lugar donde se edita) | Quién lo cambia | Cómo llega a la página |
|---|---|---|---|
| Paleta, tipografías, logo, íconos | `biaani` → `kit-marca/` | Sesión de marca | `python3 sync/estilos.py traer` |
| Tonos derivados para la web | `sync/web.css` | Agente de webpage | Igual |
| Precios, horarios, contacto, talleres | `biaani` → `base-conocimiento/` | Sesión de contenidos | Hoy a mano; ver «Lo que falta» en [estilos.md](estilos.md) |
| `sitio/`, `plataforma/`, `agenda/`, `sync/` | este repo | **Agente de webpage** | Es la página |
| Bot (WhatsApp, Telegram, web) | `chatbot` | Sesión del bot | API `/web/mensaje` y tabla `bot_ajustes` |
| Aula y su tema | `moodle-server` | Sesión de Moodle | Enlace en `config.js` |
| Cursos y guías | `moodle` | Sesión de cursos | Dentro del aula |
| Servidores, DNS, publicación | `biaani-infra` | Sesión de infraestructura | Playbooks `sitio.yml` y `plataforma.yml` |
| Redes, flyers, videos | `marketing` | Sesión de marketing | Usa el mismo kit |

## Reglas

1. **Si no eres el agente de webpage, no edites `sitio/` ni `plataforma/`.** Cambia tu fuente en su repo. Si la página necesita algo más, deja una petición en `buzon/`.
2. **Excepción:** Biaani te lo pide directamente. Haz un PR pequeño, de un solo tema, y dilo en su descripción.
3. El agente de webpage revisa buzón y PRs abiertos **al empezar** cada sesión, integra, y actualiza la tabla de abajo.
4. Los PRs salen de la rama principal al día y se unen en días, no en semanas. Evita los PRs apilados: si el primero se atora, se atoran todos.
5. **Se publica solo lo que ya está en la rama principal.** Los playbooks copian la carpeta que haya en la computadora de control, con la rama que tenga puesta.
6. Un cambio en lo que otros usan (eventos `biaani:*`, `config.js`, `bot_ajustes`, `/web/mensaje`) se avisa en el buzón del otro repo antes de unirlo.

### Dejar una petición
Un archivo por petición, `buzon/AAAA-MM-DD-tema.md`, en un PR que solo agregue ese archivo:

```markdown
# Qué necesito
De: sesión o repo · Urge: sí/no
Qué debe cambiar en la página y dónde está la fuente (archivo y repo).
```

El agente de webpage lo borra en el mismo PR que lo resuelve.

## PRs abiertos (24 dic 2026)

Ya se unieron #10, #12, #15, #16, #18, #20 y #21.

| PR | Qué hace | Antes de unir |
|---|---|---|
| [#23](https://github.com/biaani-oax/webpage/pull/23) | Lo publicado se ve al momento, sin esperar la caché | Nada |
| [#13](https://github.com/biaani-oax/webpage/pull/13) | Etiqueta de rol junto a Mi perfil | Un blanco fijo en `plataforma.css` |
| [#14](https://github.com/biaani-oax/webpage/pull/14) | Panel de estaciones | Trae escrito el nombre real de la red de Tailscale (debe quedar solo en `.env`) y un blanco fijo |
| [#11](https://github.com/biaani-oax/webpage/pull/11) | Guía: Moodle en `aula.biaanioax.com` | Nada |
| [#17](https://github.com/biaani-oax/webpage/pull/17) | Inicio por temas | Revisión final de Biaani |
| [#22](https://github.com/biaani-oax/webpage/pull/22) | Selector de colores | Va después del #17 |

Al #13 y al #14 hay que cambiarles la base a la rama principal. Los valores fijos los corrige el agente de webpage al integrar.
