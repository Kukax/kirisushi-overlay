"""
Genera los assets de caritas para el overlay a partir de la hoja de referencia.

Uso:
    python overlay/tools/make-faces.py "ruta/a/la-hoja.jpg"

Salida:
    overlay/assets/faces/{cheer,smug,bored,nervous,wink,angry}.png  (520x650)
    overlay/assets/avatar.png                                       (256x256)
"""

import os
import sys

from PIL import Image, ImageFilter

# Recuadros (x1, y1, x2, y2) sobre la hoja original de 1254x1254.
# Ya vienen con un margen hacia adentro para no comer el borde del panel.
FACES = {
    "cheer": (574, 16, 842, 326),
    "smug": (936, 22, 1250, 344),
    "bored": (588, 462, 842, 756),
    "nervous": (968, 460, 1250, 794),
    "wink": (588, 894, 846, 1200),
    "angry": (964, 894, 1250, 1224),
}

AVATAR_BOX = (160, 15, 430, 285)

FACE_SIZE = (520, 650)
AVATAR_SIZE = (256, 256)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "assets"))


def cover(img: Image.Image, size: tuple[int, int], bias_y: float = 0.42) -> Image.Image:
    """Recorta tipo object-fit: cover, con sesgo vertical hacia la cara."""
    tw, th = size
    scale = max(tw / img.width, th / img.height)
    resized = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left = (resized.width - tw) // 2
    top = round((resized.height - th) * bias_y)
    return resized.crop((left, top, left + tw, top + th))


def polish(img: Image.Image) -> Image.Image:
    return img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    sheet = Image.open(sys.argv[1]).convert("RGB")
    faces_dir = os.path.join(OUT, "faces")
    os.makedirs(faces_dir, exist_ok=True)

    for name, box in FACES.items():
        face = cover(polish(sheet.crop(box)), FACE_SIZE)
        path = os.path.join(faces_dir, f"{name}.png")
        face.save(path, optimize=True)
        print(f"ok  {path}  {face.size[0]}x{face.size[1]}")

    avatar = cover(polish(sheet.crop(AVATAR_BOX)), AVATAR_SIZE, bias_y=0.38)
    avatar_path = os.path.join(OUT, "avatar.png")
    avatar.save(avatar_path, optimize=True)
    print(f"ok  {avatar_path}  {avatar.size[0]}x{avatar.size[1]}")


if __name__ == "__main__":
    main()
