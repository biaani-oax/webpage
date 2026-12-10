# Biaani · página web

Página de Biaani (Academia STEAM y Maker Space en Oaxaca), servida desde el servidor propio de Biaani.

| Carpeta | Qué es |
|---|---|
| `sitio/` | Página de inicio pública, HTML y CSS sin build |
| `plataforma/` | Parte con cuenta: entrar con Google, panel de admin (usuarios, herramientas, chats, ajustes del bot), perfil de alumno y chat flotante (Python) |
| `docs/` | Guías: Moodle con Google, desarrollo en el servidor |

## 👀 Cómo ver la página

**En tu computadora (lo más rápido):**

```bash
git clone https://github.com/biaani-oax/webpage.git && cd webpage
git checkout claude/project-thread-d4p077
cd plataforma && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && cp .env.example .env
# en .env: ENTORNO=desarrollo, SESSION_SECRET, ADMIN_EMAILS=tu correo
# y PLATAFORMA_DATABASE_URL (Postgres; ver plataforma/README.md, paso 2)
uvicorn app.main:app --port 8100 --reload
```

- http://localhost:8100/ → página de inicio
- http://localhost:8100/plataforma → entrar (en desarrollo hay botones "Probar como admin/alumno")

Solo la página de inicio, sin Python: `cd sitio && python3 -m http.server 8000` → http://localhost:8000

**Desde tu teléfono u otra PC por Tailscale:** ver [plataforma/README.md](plataforma/README.md#4-en-tu-servidor-visible-solo-por-tailscale) (túnel SSH o HTTPS en `*.ts.net`). Nada queda público en internet en esta fase.

## Reglas

- El repo es **público**: secretos, correos de admin, URLs de base de datos e IPs van solo en `.env` del servidor (ignorado por git). Usa `.env.example` como plantilla.
- Colores y fuentes salen del kit de marca (`biaani-oax/biaani` → `kit-marca/marca/tokens.css`).
