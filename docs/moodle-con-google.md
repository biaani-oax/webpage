# Entrar a Moodle con Google y desde la plataforma

Una sola cuenta para todo: la plataforma ya entra con Google, y Moodle le pregunta a la plataforma quién eres.

| Desde dónde | Qué pasa |
|---|---|
| Tarjeta **Moodle** de la plataforma | Entra directo al aula, sin escribir nada |
| Botón **Google** en la entrada del aula | Pasa por la plataforma: si ya entraste ahí, solo confirmas la cuenta; si no, eliges tu cuenta de Google |
| **Usuario y contraseña** de Moodle | Sigue igual |

- **Solo pasan alumnos activos y administración.** A quien está pendiente o en pausa se le explica por qué.
- **Moodle reconoce a la persona por su correo.** Si ya tenía cuenta en Moodle con ese correo, entra a esa misma, con sus cursos. Si no tenía, se crea sola.
- **No hay que tocar Google Cloud:** se usa el acceso de Google que la plataforma ya tiene.

## Ponerlo

Moodle y la plataforma viven en el mismo servidor. La llave que comparten se genera ahí y no se muestra ni se copia.

**Antes:** en Moodle, tu cuenta de administrador debe tener tu correo de Google (tu foto → Perfil → Editar perfil). Si no, el botón te crea una cuenta normal aparte.

En la computadora de control, con `webpage`, `moodle-server` y `biaani-infra` al día, en este orden:

```bash
ansible-playbook playbooks/plataforma.yml       # 1. publica la plataforma (Enter en las tres preguntas = conservar)
ansible-playbook playbooks/entrada-unica.yml    # 2. conecta Moodle; al final se prueba solo
```

El segundo se puede repetir, y sirve antes o después de subir Moodle a 5.3 (si la subida quedó a medias, se detiene sin tocar nada). Sin Ansible, en el servidor: `sudo bash scripts/entrada-unica.sh` del repo `moodle-server`.

| Quiero… | Comando |
|---|---|
| Revisar cómo está | `ansible-playbook playbooks/entrada-unica.yml -e accion=estado` |
| Quitarlo (la tarjeta queda como enlace normal) | `ansible-playbook playbooks/entrada-unica.yml -e accion=quitar` |

## Lo que hay que saber

- Pausar o bloquear a alguien en la plataforma le cierra el botón y la tarjeta. **No** lo saca si ya estaba dentro, ni le quita su contraseña de Moodle si tiene una: para eso, suspéndelo también en Moodle.
- Si la plataforma se cae, el botón no funciona; usuario y contraseña sí. Conserva siempre la contraseña del administrador de Moodle.
- En una compu compartida, salir de la plataforma no sale de Moodle. Si otra persona toca su tarjeta, Moodle saca a la anterior. Desde el botón del aula, primero se pregunta con qué cuenta entrar.
- Si en **Herramientas** le pones a Moodle una dirección de otro sitio, esa gana.
- El juego se puede conectar aparte con LTI 1.3: eso es por actividad, dentro del curso, y no choca con la entrada.

## Por qué así

| Opción | Por qué sí o no |
|---|---|
| **La plataforma le dice a Moodle quién eres** (OAuth 2, que Moodle ya trae) | La elegida. Una sola lista de alumnos, sin plugins de otros y sin datos nuevos en Google |
| Google directo en Moodle | Entraría también quien está en pausa, no aprovecha la sesión de la plataforma y pide otro alta en Google Cloud. Se puede agregar después: *Administración del sitio → Servidor → Servicios OAuth 2* |
| Plugin de liga de acceso (`auth_userkey`) | Depende de un plugin externo y de una llave que puede entrar como cualquiera |
| LTI 1.3 para entrar | Está hecho para abrir actividades, no para iniciar sesión en todo el sitio |

Código: [`plataforma/app/aula.py`](../plataforma/app/aula.py) y, en `moodle-server`, `scripts/entrada-unica.sh` y `local/biaanientrar/`.
