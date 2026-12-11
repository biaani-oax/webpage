# Pedidos desde Google Sheets

La pestaña **Pedidos** del panel de administración no tiene base de datos propia: es una ventana a una
hoja de Google Sheets. Ves la lista, registras pedidos nuevos, los editas y los eliminas desde la
plataforma, y todo se guarda en la hoja. Lo que cambies directo en la hoja aparece en la plataforma al
recargar.

Mientras no esté conectada, la pestaña funciona en **modo ejemplo** (tres pedidos de muestra en
memoria que se borran al reiniciar), para que puedas probar la pantalla.

## Dónde se conecta (lo que tienes que cambiar)

| Qué | Dónde | Valor |
|---|---|---|
| Enlace de la hoja | `plataforma/.env` → `PEDIDOS_HOJA` | `https://docs.google.com/spreadsheets/d/ID_DE_TU_HOJA_AQUI/edit` (el de muestra **no funciona**) |
| Pestaña de la hoja | `plataforma/.env` → `PEDIDOS_PESTANA` | `Pedidos` (por defecto) |
| Llave de Google | `plataforma/.env` → `GOOGLE_CUENTA_SERVICIO` | ruta al `.json`; por defecto `plataforma/datos/cuenta-servicio.json` |

En el código, todo eso se lee en un solo lugar: `plataforma/app/pedidos.py`, función `_leer_ajustes()`
(marcado con `↓↓↓ AQUÍ entra…`). El resto de la plataforma no sabe que existe Google.

Nada de esto va al repo: `.env` y `plataforma/datos/` están en `.gitignore`.

## Paso a paso (una sola vez, ~10 minutos)

### 1. La hoja

1. Crea una hoja en Google Sheets (o usa la que ya tienes).
2. Ponle a la pestaña el nombre **Pedidos** (o el que quieras y lo pones en `PEDIDOS_PESTANA`).
3. Fila 1 = encabezados. Sugeridos:
   `Folio | Fecha | Cliente | Teléfono | Producto | Cantidad | Total | Estado | Notas`
   Si la pestaña está vacía, la plataforma escribe estos encabezados sola la primera vez.

Reglas:

- **La primera columna es el Folio** (identificador único). La plataforma lo pone sola al registrar
  (`P-251211-3F9A`) y con él encuentra la fila correcta para editar o borrar, aunque alguien haya
  ordenado o borrado filas en la hoja. Las filas sin folio se ven, pero no se pueden editar desde la
  plataforma (ponles uno en la hoja).
- Puedes **agregar, quitar o renombrar columnas** en la hoja: el formulario de la plataforma se arma
  solo con los encabezados. Según el nombre, el campo se adapta: `Fecha…` muestra calendario,
  `Teléfono`/`WhatsApp` teclado de teléfono, `Total`/`Precio`/`Cantidad` teclado numérico,
  `Notas`/`Descripción` un cuadro grande, `Estado` sugiere Nuevo, Confirmado, En producción, Listo,
  Entregado, Cancelado (y los que ya uses).
- Las **fórmulas se respetan**: al editar, la plataforma solo escribe las celdas que cambiaste. Si
  `Total` es `=Cantidad*Precio`, no la toques en el formulario y se queda como fórmula.
- Máximo 26 columnas (A–Z).

### 2. La cuenta de servicio (la "llave" de la plataforma)

Es una cuenta robot de Google que solo puede abrir las hojas que tú le compartas.

1. Entra a <https://console.cloud.google.com/> con tu cuenta de Biaani y elige el mismo proyecto
   donde creaste el acceso con Google (o uno nuevo).
2. **APIs y servicios → Biblioteca** → busca **Google Sheets API** → **Habilitar**.
3. **IAM y administración → Cuentas de servicio → Crear cuenta de servicio**.
   Nombre: `biaani-pedidos`. No necesita roles: **Listo**.
4. Abre la cuenta → pestaña **Claves → Agregar clave → Crear clave nueva → JSON**. Se descarga un
   archivo `.json`. **Es secreto**: no lo subas a GitHub ni lo mandes por chat.
5. Copia el correo de la cuenta (algo como `biaani-pedidos@tu-proyecto.iam.gserviceaccount.com`).
6. En tu hoja de Google Sheets: **Compartir** → pega ese correo → **Editor** → desmarca "Notificar" →
   **Compartir**.

> Si tu organización de Google bloquea crear llaves ("iam.disableServiceAccountKeyCreation"),
> desactiva esa política para el proyecto en **IAM → Políticas de la organización**.

### 3. Conectarla en el servidor

Sube el `.json` al servidor (por ejemplo con `scp` a tu carpeta personal) y corre:

```bash
cd ~/projects/webpage/plataforma
./instalar.sh --pedidos-hoja "https://docs.google.com/spreadsheets/d/EL_ID_DE_TU_HOJA/edit" \
              --cuenta-servicio ~/cuenta-servicio.json
rm ~/cuenta-servicio.json        # ya quedó copiada en plataforma/datos/ con permisos 600
```

El instalador guarda la configuración, reinicia la plataforma y al final te recuerda con qué correo
compartir la hoja. Abre **Panel → Pedidos**: el aviso de "Modo ejemplo" desaparece y ves tus filas.

Para cambiar solo la pestaña: `./instalar.sh --pedidos-pestana "Pedidos 2027"`.

## Si algo falla

La pestaña muestra el problema en un aviso rojo:

| Aviso | Qué hacer |
|---|---|
| "La hoja no está compartida con …" | Comparte la hoja con ese correo como **Editor** (paso 2.6), o habilita la Google Sheets API (2.2). |
| "Google no encuentra la hoja" | Revisa `PEDIDOS_HOJA`: copia el enlace de la barra del navegador. |
| "La hoja no tiene una pestaña llamada…" | El nombre de abajo de la hoja debe ser igual a `PEDIDOS_PESTANA` (mayúsculas y acentos incluidos). |
| "Google no aceptó la cuenta de servicio" | La llave se borró o venció: crea otra (2.4) y vuelve a correr el paso 3. |
| "No encontré el pedido …" | Alguien lo borró o le cambió el folio en la hoja. Recarga. |

Cada registro, cambio y borrado queda en la bitácora del panel (Inicio) con tu correo y el folio.
Si borras algo por error, la hoja lo guarda en **Archivo → Historial de versiones**.

## Por qué así

- **Sin base de pedidos propia** (decisión de Biaani, dic 2026): la hoja ya es cómoda para compartir,
  imprimir, filtrar y hacer cuentas; la plataforma solo agrega una pantalla bonita y segura para el
  celular y el registro en la bitácora.
- **Cuenta de servicio** en lugar de tu cuenta de Google: no hace falta que inicies sesión, solo ve las
  hojas que le compartes y la puedes revocar en cualquier momento borrando la clave.
- **Sin librerías extra de Google**: la plataforma habla con la API de Sheets v4 directamente (unas
  100 líneas en `pedidos.py`), con lo que ya tenía instalado.
- Si algún día los pedidos crecen (miles por mes, varios usuarios a la vez, pagos en línea), conviene
  pasarlos a Postgres; esta pestaña es el punto de partida para esa migración.
