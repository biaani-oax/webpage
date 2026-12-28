# Unir página, plataforma y Moodle

| Pieza | Dirección | Quién entra |
|---|---|---|
| Página | `biaanioax.com` | Cualquiera |
| Plataforma | `app.biaanioax.com` | Alumnos y admin, con Google |
| Aula (Moodle) | `aula.biaanioax.com` | Alumnos, con su cuenta |
| Bot | `bot.biaanioax.com` (falta crear el DNS) | Solo Meta |

Cada una sigue siendo un programa aparte: si una se cae, las demás no. Lo que se une es **la cuenta, el aspecto y los enlaces**.

## Etapas

**A · Todo en la rama principal.** Unir los PRs de [README.md](README.md) y publicar siempre desde ahí. Hoy lo publicado y la rama principal no coinciden.
*Entregable:* lo que ves en `biaanioax.com` es lo que dice GitHub.

**B · Enlaces.** La tarjeta Moodle de la plataforma toma su dirección de `AULA_URL` (la pone la etapa D). El playbook `sitio.yml` debe escribir también `moodle` y `moodleInvitado` en `config.js`; hoy solo escribe `plataforma` y `agenda`.
*Entregable:* se llega al aula desde la página y desde la plataforma.

**C · Mismo aspecto.** El tema de Moodle toma sus colores del kit con un script igual a `sync/estilos.py`, en lugar de tenerlos copiados.
*Entregable:* cambias un color en el kit y cambia en los tres lugares.

**D · Misma cuenta.** La plataforma le dice a Moodle quién eres: [moodle-con-google.md](../docs/moodle-con-google.md). Moodle reconoce a la persona por su correo.
*Entregable:* un alumno entra al aula desde su tarjeta, sin escribir nada, o con el botón de Google.

**E · Altas automáticas.** Con la etapa D la cuenta de Moodle ya se crea sola la primera vez que un alumno activo entra. Falta inscribirlo a su curso y suspenderlo al pausarlo. Usa los *web services* de Moodle, con una llave que solo permita eso.
*Entregable:* das de alta una vez, no dos.

**F · Un solo asistente a la vista.** Moodle ya tiene su propio asistente (`local/biaanichat`), que consulta calificaciones y tareas con los permisos de cada quien. Se queda como cerebro del aula, pero con la cara del robotsito.
*Entregable:* el alumno ve al mismo personaje en todos lados.

## Pendientes detectados
- `docs/accesos.md` describe Caddy y Tailscale; lo publicado usa nginx y Cloudflare. Se actualiza en la etapa A.
- El repo `moodle` sigue la rama `main` de `biaani`, que tiene contenidos atrasados frente a la principal (`claude/modest-hypatia-g699m3`). El kit de marca es igual en ambas.
- `biaani-infra` #2 (los playbooks que publican) y `moodle-server` #1 (el dominio del aula) siguen sin unirse.
