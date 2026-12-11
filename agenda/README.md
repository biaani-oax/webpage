# Agenda de clases muestra (Easy!Appointments)

La gente ve en un calendario **qué días y horas quedan libres**, escoge uno y deja su nombre y teléfono. Cada horario acepta el cupo que tú digas (p. ej. 4 niños por clase muestra) y **se cierra solo** cuando se llena. Tú lo ves todo en un panel y puedes mover, cancelar o agregar citas a mano.

No lo programamos desde cero: es [Easy!Appointments](https://easyappointments.org), libre (GPL-3), con más de 10 años, en español, y corre en tu servidor en dos contenedores Docker.

## 1. Por qué Easy!Appointments

| Opción | Libre | Encaja con «horarios que se llenan» | Peso en el servidor | Veredicto |
|---|---|---|---|---|
| **Easy!Appointments 1.6** | GPL-3 | Sí: servicio con *cupo por horario* (Attendants number), horario de trabajo, días festivos | Ligero (PHP + MariaDB, ~200 MB de imagen) | **Elegido** |
| Cal.diy (edición libre de Cal.com) | MIT | Sí | Pesado (Node/Next.js, compila al instalar) | Su propio README lo recomienda «solo para uso personal, no producción» |
| Moodle + plugin *Scheduler* | GPL-3 | Sí | Ya lo tienes | Pide cuenta de Moodle: quien viene a una clase muestra aún no la tiene |
| LibreBooking | GPL-3 | Más para reservar salones/equipos | Ligero | Pensado para recursos, no para clientes |

Lo único que no cumple tu preferencia: **usa MariaDB, no PostgreSQL** (Easy!Appointments no soporta Postgres). Va en su propio contenedor, sin puerto hacia afuera, así que no se mezcla con el Postgres de la plataforma ni del bot.

## 2. Instalar (una vez, en el servidor)

Necesitas Docker (`sudo apt install -y docker.io docker-compose-v2`, luego `sudo usermod -aG docker $USER` y vuelve a entrar). Desde la carpeta del repo, en la rama principal al día:

```bash
git pull
./agenda/instalar.sh --base-url https://servidor.tu-tailnet.ts.net:8444
```

Eso:
1. Crea `agenda/.env` con contraseñas al azar (no se sube a GitHub; si lo corres otra vez, las conserva).
2. Levanta Easy!Appointments en `127.0.0.1:8200` y MariaDB (sin puerto expuesto). Se reinician solos con el servidor.
3. La publica en tu tailnet con `tailscale serve` en el puerto **8444** (443 es el bot y 8443 la plataforma).

Abre `https://servidor.tu-tailnet.ts.net:8444`: la primera vez sale el **asistente de instalación**. Crea ahí tu usuario administrador y los datos de Biaani (nombre, correo, teléfono).

## 3. Configurar la clase muestra (en el panel de la agenda)

| Dónde | Qué poner |
|---|---|
| **Servicios** | El asistente deja uno llamado «Service»: renómbralo. Nombre «Clase muestra Primaria» (y otra para Secundaria y Bachillerato si cambian precio u horario). Duración 60 min. Precio $200 / $250 / $300. Moneda MXN. **Número de asistentes (Attendants number): el cupo**, p. ej. 4. |
| **Usuarios → Proveedores** | El asistente deja uno de ejemplo («Jane Doe»): cámbiale el nombre por quien da la clase (puedes ser tú) y su **zona horaria** a *America/Mexico_City* (si no, la página de reserva muestra UTC). Asígnale los servicios. En su **horario de trabajo** marca solo los días y horas en que hay clase muestra (p. ej. sábado 10:00 a 13:00). |
| **Ajustes → General** | Zona horaria *America/Mexico_City* (también en tu propio usuario), formato de fecha día/mes/año, hora 24 h o 12 h. |
| **Ajustes → Reglas de reserva** | Con cuánta anticipación mínima se puede agendar (p. ej. 24 h) y hasta cuántos días adelante (p. ej. 30). |
| **Ajustes → Página de reserva** | Pide nombre, apellido y **teléfono** (WhatsApp) como obligatorios; correo opcional. Activa el **CAPTCHA** para que no llenen cupos con robots. |
| **Ajustes → Legal** | Aviso de privacidad (datos de menores: pide los del papá/mamá, no del niño). |

Prueba: agenda tú mismo desde una ventana privada. Cuando un horario llega al cupo, deja de aparecer.

> Enlace directo a un servicio: `https://TU-AGENDA/?service=1` (el número lo ves en la lista de servicios). Útil para mandar por WhatsApp «agenda aquí la clase muestra de primaria».

## 4. Conectar con la página y la plataforma

```bash
# Página: el botón «Agenda tu clase muestra» abre la agenda (sin --agenda sigue abriendo WhatsApp)
./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443 --agenda https://servidor.tu-tailnet.ts.net:8444
```

En la plataforma, pestaña **Herramientas → «Agenda · clases muestra»**, pon la URL `https://servidor.tu-tailnet.ts.net:8444/index.php/calendar`. Aparece como tarjeta en tu Inicio de administrador (solo la ve administración).

## 5. Correos de confirmación (opcional)

Sin esto la agenda funciona igual; solo no manda correo al que agendó ni a ti. Con Gmail, crea una *contraseña de aplicación* (Cuenta de Google → Seguridad → Verificación en 2 pasos → Contraseñas de aplicaciones) y llena en `agenda/.env`:

```
CORREO_SERVIDOR=smtp.gmail.com
CORREO_PUERTO=587
CORREO_AUTH=1
CORREO_USUARIO=tu-correo@gmail.com
CORREO_CLAVE=la-contraseña-de-aplicación
CORREO_DE=tu-correo@gmail.com
```

Luego `./agenda/instalar.sh` (sin argumentos: reutiliza lo demás).

Opcional también: **sincronizar con tu Google Calendar** (Ajustes → Integraciones). Pide una credencial de Google Cloud aparte; lo vemos cuando lo quieras.

## 6. Hoy solo la ve tu tailnet

Igual que la página y la plataforma, la agenda es solo para aparatos de tu Tailscale. Para que cualquiera agende:

- **Con tu dominio (lo recomendado, fase 3):** en Caddy, `agenda.tu-dominio.mx { reverse_proxy 127.0.0.1:8200 }`, y corre `./agenda/instalar.sh --base-url https://agenda.tu-dominio.mx --sin-serve`.
- **Antes del dominio, para probar con gente de fuera:** `sudo tailscale funnel --bg --https=10000 http://127.0.0.1:8200` y `--base-url https://servidor.tu-tailnet.ts.net:10000` (Funnel solo permite 443, 8443 y 10000).

`BASE_URL` tiene que coincidir con la dirección que se escribe en el navegador, o los estilos y botones no cargan.

## 7. Mantenimiento

```bash
cd agenda
docker compose ps                         # ¿corriendo?
docker compose logs -f agenda             # ver errores
# Respaldo de la base (guárdalo fuera del servidor)
docker compose exec bd sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" agenda' > ~/respaldo-agenda-$(date +%F).sql
# Actualizar: cambia la etiqueta de la imagen en docker-compose.yml y luego
docker compose pull && docker compose up -d
```

Los datos viven en volúmenes de Docker (`biaani-agenda_bd` y `biaani-agenda_archivos`), no en la carpeta del repo: `git pull` nunca los toca.
