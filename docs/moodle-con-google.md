# Moodle con la misma cuenta de Google

Moodle ya trae "Entrar con Google" (servicio OAuth 2). Así los alumnos usan **la misma cuenta** en la página y en Moodle, sin contraseñas que olvidar. También puedes dejar el usuario y contraseña de Moodle activos a la vez.

Guía oficial: [OAuth 2 Google service](https://docs.moodle.org/en/Google_OAuth_2.0_setup) y [OAuth 2 services](https://docs.moodle.org/en/OAuth_2_services).

## 1. En Google Cloud (el mismo proyecto de la página)

1. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**, nombre "Moodle Biaani".
   (Uno aparte del de la página: si uno se filtra, cambias solo ese.)
2. *URI de redireccionamiento autorizados*: `https://TU-MOODLE/admin/oauth2callback.php`
3. Copia el ID y el secreto.

Moodle también necesita HTTPS: dominio propio o el nombre `*.ts.net` de Tailscale.

## 2. En Moodle (como administrador)

1. *Administración del sitio → Servidor → Servicios OAuth 2 → Crear nuevo servicio personalizado: Google*. Pega el ID y el secreto. Deja marcado "Mostrar en la página de inicio de sesión".
2. *Administración del sitio → Plugins → Autenticación → Gestionar autenticación*: activa **OAuth 2**.
3. Recomendado: en esa misma pantalla, **Impedir la creación de cuentas al autenticar** = Sí. Así solo entra quien tú diste de alta en Moodle (con su mismo correo de Google), igual que el estado "activo" de la página.
4. Prueba en una ventana privada: en el login de Moodle aparece el botón **Google**.

## 3. Cómo se juntan

- Moodle reconoce a la persona por el **correo**. Da de alta en Moodle a cada alumno con el mismo correo de Google que usa en la página.
- En la página, pon en la herramienta **Moodle** (pestaña Herramientas) la dirección `https://TU-MOODLE/login/index.php`. El alumno pulsa "Google" y, como ya entró con Google en ese navegador, pasa sin escribir nada.
- Pausar o bloquear a alguien en la página **no** lo bloquea en Moodle todavía: suspéndelo también ahí. Sincronizarlo es una idea para después (con los web services de Moodle).
