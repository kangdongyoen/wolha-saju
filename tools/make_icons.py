#!/usr/bin/env python3
"""Generate PWA icons + favicon for 월하사주 (moonlit indigo + gold)."""
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = os.path.join(ROOT, "icons")
os.makedirs(ICONS, exist_ok=True)

BG1 = (11, 16, 38)
BG2 = (26, 24, 64)
GOLD = (231, 195, 106)
IVORY = (246, 239, 224)
SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.ttf"


def make_icon(size, maskable=False):
    S = 1024
    img = Image.new("RGB", (S, S), BG1)
    d = ImageDraw.Draw(img)
    # vertical gradient
    for y in range(S):
        t = y / S
        c = tuple(int(BG1[i] * (1 - t) + BG2[i] * t) for i in range(3))
        d.line([(0, y), (S, y)], fill=c)

    # soft stars
    import random
    rnd = random.Random(7)
    for _ in range(70):
        x, y = rnd.randint(0, S), rnd.randint(0, S)
        r = rnd.choice([1, 1, 2, 2, 3])
        a = rnd.randint(70, 190)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(246, 239, 224, a))

    # glow
    glow = Image.new("RGB", (S, S), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([S * 0.22, S * 0.16, S * 0.78, S * 0.72], fill=(80, 70, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.blend(img, glow, 0.28)
    d = ImageDraw.Draw(img)

    # crescent moon: gold disc minus offset disc filled with bg
    cx, cy, r = S * 0.5, S * 0.42, S * 0.215
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GOLD)
    off = r * 0.42
    # use a sampled background patch (gradient) to carve the crescent
    patch = Image.new("RGB", (S, S), (0, 0, 0))
    pd = ImageDraw.Draw(patch)
    # approximate background at this region by sampling gradient
    bg_here = (20, 20, 54)
    pd.ellipse([cx - r + off, cy - r - off * 0.35, cx + r + off, cy + r - off * 0.35], fill=bg_here)
    # blend patch only inside glow area using mask
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([cx - r + off, cy - r - off * 0.35, cx + r + off, cy + r - off * 0.35], fill=255)
    img.paste(patch, (0, 0), mask)
    d = ImageDraw.Draw(img)

    # four pillars motif: 4 small gold dots/lines beneath
    for i in range(4):
        x = S * (0.30 + i * 0.1333)
        d.rounded_rectangle([x - 14, S * 0.72, x + 14, S * 0.80], radius=8, fill=(GOLD if i == 2 else (120, 110, 170)))

    # 月 character bottom (subtle)
    try:
        font = ImageFont.truetype(SERIF, int(S * 0.11))
        txt = "月下四柱"
        tw = d.textlength(txt, font=font)
        d.text(((S - tw) / 2, S * 0.845), txt, font=font, fill=IVORY)
    except Exception as e:
        print("font skip", e)

    if maskable:
        # safe zone: scale content to 80%
        small = img.resize((int(S * 0.8), int(S * 0.8)), Image.LANCZOS)
        canvas = Image.new("RGB", (S, S), BG1)
        canvas.paste(small, ((S - small.width) // 2, (S - small.height) // 2))
        img = canvas

    return img.resize((size, size), Image.LANCZOS)


for sz in (192, 512):
    make_icon(sz).save(os.path.join(ICONS, f"icon-{sz}.png"))
make_icon(512, maskable=True).save(os.path.join(ICONS, "icon-maskable-512.png"))
make_icon(180).save(os.path.join(ICONS, "apple-touch-icon.png"))
print("icons written")

# favicon.svg
svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><radialGradient id="g" cx="50%" cy="35%" r="80%"><stop offset="0" stop-color="#1a1a46"/><stop offset="1" stop-color="#0b1026"/></radialGradient></defs>
<rect width="64" height="64" rx="14" fill="url(#g)"/>
<circle cx="32" cy="29" r="15" fill="#E7C36A"/>
<circle cx="39" cy="23" r="13" fill="#141a3a"/>
<circle cx="20" cy="18" r="1.6" fill="#F6EFE0"/><circle cx="47" cy="42" r="1.3" fill="#F6EFE0"/><circle cx="16" cy="40" r="1.1" fill="#F6EFE0"/>
<rect x="18" y="49" width="5" height="6" rx="1.5" fill="#E7C36A"/><rect x="26" y="49" width="5" height="6" rx="1.5" fill="#7a70b0"/><rect x="34" y="49" width="5" height="6" rx="1.5" fill="#E7C36A"/><rect x="42" y="49" width="5" height="6" rx="1.5" fill="#7a70b0"/>
</svg>'''
with open(os.path.join(ICONS, "favicon.svg"), "w", encoding="utf-8") as f:
    f.write(svg)
print("favicon.svg written")
