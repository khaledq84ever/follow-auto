"""Draw the icons and make follow-auto.zip."""
import pathlib
import zipfile
from PIL import Image, ImageDraw

root = pathlib.Path(__file__).resolve().parent.parent
ext = root / "extension"

S = 512
img = Image.new("RGBA", (S, S))
d = ImageDraw.Draw(img)
d.rounded_rectangle((0, 0, S - 1, S - 1), 112, fill="#15202b")
d.ellipse((130, 90, 290, 250), fill="#f7f9f9")
d.pieslice((70, 280, 350, 560), 180, 360, fill="#f7f9f9")
d.rounded_rectangle((325, 235, 465, 271), 18, fill="#6cc4ff")
d.rounded_rectangle((377, 183, 413, 323), 18, fill="#6cc4ff")
for size in (16, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(ext / "icons" / f"{size}.png")

with zipfile.ZipFile(root / "follow-auto.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(ext.rglob("*")):
        if f.is_file():
            z.write(f, pathlib.Path("follow-auto") / f.relative_to(ext))
    z.write(root / "LICENSE", "follow-auto/LICENSE")
print("Built follow-auto.zip")
