# Generates the pixel-art app icons (site + Android). Run: python3 tools/make_icons.py
from PIL import Image, ImageDraw
import os
ART = [
    "....................",
    "....................",
    "......RRRRRRRR......",
    ".....RRRRRRRRRR.....",
    "....RRRRRRRRRRRR....",
    "...RRRRRRRRRRRRRR...",
    "...RLLLLLLLLLLLLRLL.",
    "...RSSSSSSSSSSSSR.LL",
    "...RSSKKSSSSKKSSR...",
    "...RSSKKSSSSKKSSR...",
    "...RSSSSSSSSSSSSR...",
    "...RRRRRRRRRRRRRR...",
    "...RRRRRRRRRRRRRR...",
    "....RRRRRRRRRRRR....",
    ".....RRRRRRRRRR.....",
    "......DDDDDDDD......",
    "....DDDDDDDDDDDD....",
    "...DDDDDYYYYDDDDD...",
    "....................",
    "....................",
]
PAL = {'R': (232, 72, 79), 'L': (255, 162, 147), 'S': (242, 199, 155), 'K': (20, 18, 28), 'D': (140, 31, 51), 'Y': (245, 195, 59)}
BG = (18, 15, 28)

def icon(size, pad_frac=0.12, rounded=True, bg=True):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if bg:
        r = int(size * 0.2) if rounded else 0
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=BG + (255,))
    inner = size * (1 - 2 * pad_frac)
    px = inner / 20
    ox = size * pad_frac
    for j, row in enumerate(ART):
        for i, ch in enumerate(row):
            if ch == '.': continue
            x0 = ox + i * px; y0 = ox + j * px
            d.rectangle([round(x0), round(y0), round(x0 + px) - 1, round(y0 + px) - 1], fill=PAL[ch] + (255,))
    return im

os.makedirs('site/icons', exist_ok=True)
icon(192).save('site/icons/icon-192.png')
icon(512).save('site/icons/icon-512.png')
m = Image.new('RGBA', (512, 512), BG + (255,)); m.alpha_composite(icon(512, pad_frac=0.22, bg=False)); m.save('site/icons/icon-maskable-512.png')
for name, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    p = f'android/controller/src/main/res/mipmap-{name}'
    os.makedirs(p, exist_ok=True)
    icon(s).save(f'{p}/ic_launcher.png')
print('icons written')
