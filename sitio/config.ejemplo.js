// Configuración de ESTA copia de la página. Cópialo como config.js (no se sube a GitHub)
// o créalo con:  ./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443 --agenda https://servidor.tu-tailnet.ts.net:8444
//   Dominio:      ./sitio/configurar.sh https://app.biaanioax.com
//
// plataforma: dirección completa de la plataforma (Ingresar / Registrarse y burbuja de chat).
//   Sin config.js, o con "/plataforma", se usa la misma dirección que la página
//   (sirve cuando Caddy publica página y plataforma en el mismo dominio).
// agenda: dirección de la agenda de clases muestra (Easy!Appointments, ver agenda/README.md).
//   Vacía: «Agenda tu clase muestra» abre WhatsApp, como antes.
// moodle: dirección del aula, sin ruta. Vacía: https://aula.biaanioax.com (la que trae el HTML).
// moodleInvitado: dirección completa para «Entrar como invitado», cuando exista esa cuenta o curso en Moodle.
//   Vacía: la misma pantalla de entrada del aula.
window.BIAANI_CONFIG = {
  plataforma: "https://servidor.tu-tailnet.ts.net:8443/plataforma",
  agenda: "https://servidor.tu-tailnet.ts.net:8444",
  moodle: "https://aula.biaanioax.com",
  moodleInvitado: ""
};
