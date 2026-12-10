"""Fotos de perfil (las que se usarán para la credencial).

Cada foto se vuelve a dibujar: se recorta a 3:4 centrada, se reduce a 600×800 y se
guarda como JPEG nuevo. Así se borra el EXIF (que puede traer la ubicación GPS de
la casa del alumno) y cualquier cosa rara escondida en el archivo original.
"""
import io
import re
import secrets

from PIL import Image, ImageOps

from .config import CONFIG

MAX_BYTES = 6 * 1024 * 1024
ANCHO, ALTO = 600, 800
Image.MAX_IMAGE_PIXELS = 40_000_000     # una foto de teléfono de 48 MP se reduce antes; más es sospechoso


class FotoInvalida(ValueError):
    pass


def procesar(contenido: bytes) -> bytes:
    if len(contenido) > MAX_BYTES:
        raise FotoInvalida("La foto pesa más de 6 MB.")
    try:
        with Image.open(io.BytesIO(contenido)) as im:
            if im.format not in ("JPEG", "PNG", "WEBP", "HEIF", "MPO"):
                raise FotoInvalida("Sube una foto JPG, PNG o WebP.")
            im.draft("RGB", (ANCHO * 2, ALTO * 2))      # JPEG grandes: decodifica ya reducido (rápido)
            im = ImageOps.exif_transpose(im)               # respeta la orientación del teléfono
            im = ImageOps.fit(im.convert("RGB"), (ANCHO, ALTO), Image.Resampling.LANCZOS, centering=(0.5, 0.4))
            salida = io.BytesIO()
            im.save(salida, "JPEG", quality=86, optimize=True, progressive=True)
            return salida.getvalue()
    except FotoInvalida:
        raise
    except (Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise FotoInvalida("No pudimos leer esa imagen. Prueba con otra foto.")


def guardar(uid: int, jpeg: bytes) -> str:
    CONFIG.fotos_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    nombre = f"{uid}-{secrets.token_hex(6)}.jpg"     # nombre nuevo cada vez: el navegador no muestra la vieja
    (CONFIG.fotos_dir / nombre).write_bytes(jpeg)
    return nombre


def _valido(nombre: str | None) -> bool:
    return bool(nombre and re.fullmatch(r"\d+-[0-9a-f]{12}\.jpg", nombre))


def borrar(nombre: str | None) -> None:
    if _valido(nombre):
        (CONFIG.fotos_dir / nombre).unlink(missing_ok=True)


def ruta(nombre: str | None):
    if not _valido(nombre):
        return None
    p = CONFIG.fotos_dir / nombre
    return p if p.is_file() else None
