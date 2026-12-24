# Página y plataforma de Biaani · instrucciones para Claude Code

Antes de tocar algo, lee [sync/README.md](sync/README.md): dice quién mueve qué y qué hay abierto.

- **El agente de webpage integra.** Si tu sesión es de otro tema (marca, contenidos, bot, Moodle, servidores), no edites `sitio/` ni `plataforma/`: cambia tu fuente en su repo o deja una petición en `sync/buzon/`.
- **Nada fijo.** Colores y tipografías: variables de `tokens.css` (se genera, no se edita). Precios, horarios y contacto: `biaani-oax/biaani` → `base-conocimiento/`. Direcciones y llaves: `.env` o `config.js`.
- Antes de cada commit: `python3 sync/estilos.py revisar` debe decir «Todo en orden».
- El repo es **público**: sin llaves, correos de admin, IPs ni el nombre real de la red de Tailscale (`*.ts.net`).
- Una rama y un PR por tema, desde la rama principal al día. No publiques en servidores sin permiso de Biaani.
