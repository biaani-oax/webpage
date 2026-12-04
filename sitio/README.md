# sitio/

Página de inicio de Biaani en HTML y CSS estático, sin build ni dependencias.
El servidor sirve esta carpeta tal cual (`index.html` en la raíz).

```
index.html        página de inicio (móvil primero, adaptada a PC)
css/tokens.css    copia de biaani-oax/biaani → kit-marca/marca/tokens.css (colores y fuentes de marca)
css/estilos.css   estilos del sitio
img/              logo, isotipo, patrón e íconos copiados del kit de marca
fuentes/          Nunito y Space Mono (woff2, solo latín), alojadas aquí para no depender de Google
```

## Ver en tu computadora
```
cd sitio
python3 -m http.server 8000
```
y abre http://localhost:8000

## Reglas
- Colores: usa las variables de `tokens.css`; si cambian en el kit, vuelve a copiar el archivo.
- Precios, horarios y contacto salen de `biaani-oax/biaani` → `base-conocimiento/01_info_general.md`. No inventes datos.
- Lo que falta va marcado como `[ PENDIENTE: … ]` en la página. Búscalo con `grep -n PENDIENTE index.html`.
