# Biaani · página web

Página de Biaani (Academia STEAM y Maker Space en Oaxaca), servida desde el servidor propio de Biaani.

| Carpeta | Qué es |
|---|---|
| `sitio/` | Página de inicio pública, HTML y CSS sin build |
| `plataforma/` | Parte con cuenta: entrar con Google, panel de admin (usuarios, herramientas, chats, ajustes del bot, tour del maker, Conoce la academia), perfil de alumno y chat flotante (Python) |
| `agenda/` | Agenda de clases muestra: [Easy!Appointments](agenda/README.md) en Docker (libre, horarios con cupo que se llenan solos) |
| `sync/` | Coordinación: dueños, estilos compartidos, fase 2 (bot + WhatsApp Business) y unión con Moodle |
| `docs/` | Guías: [accesos y puertos](docs/accesos.md), Moodle con Google, desarrollo en el servidor, [tour del maker y Conoce la academia](docs/tour-maker.md) |

## 👀 Cómo ver la página

**En tu computadora (lo más rápido):**

```bash
git clone https://github.com/biaani-oax/webpage.git && cd webpage
cd plataforma && ./instalar.sh --admin tu-correo@gmail.com   # Postgres, claves, .env y servicio solos
```

El instalador deja la plataforma corriendo como servicio (`biaani-plataforma`). Para editar con recarga automática: `./desarrollo.sh`.

- http://localhost:8100/ → página de inicio
- http://localhost:8100/plataforma → entrar (en desarrollo hay botones "Probar como admin/alumno")

Solo la página de inicio, sin Python: `cd sitio && python3 -m http.server 8000` → http://localhost:8000

**Desde tu teléfono u otra PC por Tailscale:** ver [plataforma/README.md](plataforma/README.md#4-en-tu-servidor-visible-solo-por-tailscale) (túnel SSH o HTTPS en `*.ts.net`). Nada queda público en internet en esta fase.

## Reglas

- El repo es **público**: secretos, correos de admin, URLs de base de datos e IPs van solo en `.env` del servidor (ignorado por git). Usa `.env.example` como plantilla.
- Colores y fuentes salen del kit de marca (`biaani-oax/biaani` → `kit-marca/marca/tokens.css`); `tokens.css` se genera, no se edita ([cómo](sync/estilos.md)).
- ¿Otra sesión o persona va a cambiar algo? Primero [sync/](sync/README.md): quién mueve qué, fase 2 y PRs abiertos.
