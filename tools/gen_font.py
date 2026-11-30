#!/usr/bin/env python3
"""Gera runtime/font.h: atlas de fonte (DejaVu Sans, licenca livre) com ASCII + Latin-1."""
import sys
from PIL import Image, ImageFont, ImageDraw
FONT = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "runtime/font.h"
SIZE = 24
f = ImageFont.truetype(FONT, SIZE)
asc, desc = f.getmetrics()
codes = list(range(32, 127)) + list(range(160, 256)) + [ord(c) for c in "\u2665\u2605\u2606\u25cf\u25cb\u25b2\u25bc\u25c0\u25b6\u25a0\u25a1\u2190\u2191\u2192\u2193\u2713\u2717\u2022\u2026\u2014\u2013\u201c\u201d\u2018\u2019\u20ac\u266a\u2660\u2663\u2666\u00d7\u221e"]
codes = sorted(set(codes))
W = 512; pad = 2
x = pad; y = pad; rowh = 0; glyphs = []
for c in codes:
    ch = chr(c)
    l, t, r, b = f.getbbox(ch)
    w, h = max(r - l, 1), max(b - t, 1)
    adv = f.getlength(ch)
    if x + w + pad > W: x = pad; y += rowh + pad; rowh = 0
    glyphs.append((c, x, y, w, h, l, t, adv))
    x += w + pad; rowh = max(rowh, h)
H = 1
while H < y + rowh + pad: H *= 2
img = Image.new("L", (W, H), 0); d = ImageDraw.Draw(img)
for (c, gx, gy, w, h, l, t, adv) in glyphs:
    d.text((gx - l, gy - t), chr(c), font=f, fill=255)
px = img.tobytes()
with open(OUT, "w") as o:
    o.write("/* gerado por tools/gen_font.py - DejaVu Sans (Bitstream Vera / DejaVu license) */\n")
    o.write(f"#define FONT_SIZE {SIZE}\n#define FONT_ASCENT {asc}\n#define FONT_DESCENT {desc}\n")
    o.write(f"#define FONT_TEX_W {W}\n#define FONT_TEX_H {H}\n#define FONT_NGLYPHS {len(glyphs)}\n")
    o.write("/* codepoint, x, y, w, h, xoff, yoff(desde o topo da linha), advance*64 */\n")
    o.write("static const short font_glyphs[FONT_NGLYPHS][8] = {\n")
    for (c, gx, gy, w, h, l, t, adv) in glyphs:
        o.write(f" {{{c},{gx},{gy},{w},{h},{l},{t},{int(round(adv*64))}}},\n")
    o.write("};\nstatic const unsigned char font_alpha[FONT_TEX_W*FONT_TEX_H] = {\n")
    for i in range(0, len(px), 32):
        o.write(",".join(str(b) for b in px[i:i+32]) + ",\n")
    o.write("};\n")
print("font.h:", W, "x", H, len(glyphs), "glifos, ascent", asc, "descent", desc)
