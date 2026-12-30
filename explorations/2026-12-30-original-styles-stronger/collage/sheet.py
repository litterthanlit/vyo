"""Original beside new, and the grit dial side by side. python3 sheet.py"""
from pathlib import Path
from PIL import Image
here = Path(__file__).resolve().parent
out = here / "../out"
load = lambda p: Image.open(p).convert("RGB").resize((840, 1190), Image.LANCZOS)
old = load(here / "../../../site/assets/img/hypher-collage.webp")
new = lambda name: load(out / f"collage-{name}.png")


def row(prints, name):
    sheet = Image.new("RGB", (864 * len(prints) - 24, 1190), "#1a1a1a")
    for i, p in enumerate(prints):
        sheet.paste(p, (864 * i, 0))
    sheet.save(out / name, optimize=True)


row([old, new("hypher")], "collage-before-after.png")
row([old, new("hypher"), new("hypher-mid"), new("hypher-raw"), new("redis"), new("redis-mid"), new("redis-raw")], "collage-grit.png")
