# sitio/

Página de inicio de Biaani en HTML y CSS estático, sin build ni dependencias.
El servidor sirve esta carpeta tal cual (`index.html` en la raíz).

```
index.html        página de inicio (móvil primero, adaptada a PC)
js/hero/          hero por diapositivas: navegación, transiciones y laboratorio (?probar)
css/hero/         estilo del hero, un archivo por plantilla (guía: ../docs/hero-diapositivas.md)
js/sitio.js       enlaces a la plataforma y burbuja de chat (lee config.js)
config.ejemplo.js copia como config.js (o usa ./configurar.sh) con la dirección de la plataforma
css/tokens.css    copia de biaani-oax/biaani → kit-marca/marca/tokens.css (colores y fuentes de marca)
css/estilos.css   estilos del sitio
img/              logo, isotipo, patrón e íconos copiados del kit de marca
fuentes/          Nunito y Space Mono (woff2, solo latín), alojadas aquí para no depender de Google
```

## Ver en tu computadora (localhost)
Solo necesitas Git y Python 3 (ya viene en Linux y macOS).
```
git clone https://github.com/biaani-oax/webpage.git
cd webpage
git checkout claude/project-thread-coq5ml   # mientras no esté en main
cd sitio
python3 -m http.server 8000
```
Abre http://localhost:8000 en el navegador. Para detenerlo: `Ctrl+C`.

## Verla desde otro aparato con Tailscale
1. En la computadora que sirve la página, corre `python3 -m http.server 8000 --bind 0.0.0.0` dentro de `sitio/`.
2. Activa Tailscale en esa computadora y en el teléfono o la otra PC (misma cuenta).
3. En el otro aparato abre `http://<nombre-de-la-computadora>:8000` (MagicDNS) o `http://100.x.y.z:8000` con la IP que muestra `tailscale ip -4`.
Solo lo ven los aparatos de tu red Tailscale; no queda público en internet.

## Reglas
- Colores: usa las variables de `tokens.css`; si cambian en el kit, vuelve a copiar el archivo.
- Precios, horarios y contacto salen de `biaani-oax/biaani` → `base-conocimiento/01_info_general.md`. No inventes datos.
- Si falta un dato, no lo inventes: deja `[ PENDIENTE: … ]` o quita el enlace.
- La dirección de la plataforma va en `config.js` (fuera del repo): `./configurar.sh https://servidor.tu-tailnet.ts.net:8443`. Ver `docs/arquitectura.md`.
- Zapoteco: *biaani’* = luz; *guenda biaani’* = inteligencia (Vocabulario zapoteco del Istmo, zapotecojuchitan.org).
