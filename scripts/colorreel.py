# Renders the colourful scenes (1080x1920 stills) for one reel theme. Usage: colorreel.py <theme-index> <outdir>
import sys, json, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1080, 1920
B = 'assets/fonts/Poppins-Bold.ttf'; BI = 'assets/fonts/Poppins-BoldItalic.ttf'
f = lambda p, s: ImageFont.truetype(p, s)
def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def gradient(c1, c2):
    a, b = hexrgb(c1), hexrgb(c2); im = Image.new('RGB', (W, H)); px = im.load()
    for y in range(H):
        for x in range(0, W, 1):
            t = (y / H * 0.8 + x / W * 0.2); px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return im
def fit(d, text, font_path, size, maxw):
    while size > 20 and d.textlength(text, font=f(font_path, size)) > maxw: size -= 2
    return f(font_path, size)
def center(d, text, y, font, fill, cx=W // 2, stroke=0, sfill=None):
    w = d.textlength(text, font=font); d.text((cx - w / 2, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)
def pill(d, xy, r, fill, outline=None, ow=0): d.rounded_rectangle(xy, r, fill=fill, outline=outline, width=ow)
def starburst(cx, cy, r, pts=18, inner=0.82):
    return [(cx + (r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / pts), cy + (r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / pts)) for i in range(pts * 2)]
def backdrop(c1, c2, seed):
    import os
    if os.path.exists('scripts/plain.flag'): return Image.new('RGBA', (W, H), (255, 255, 255, 255))   # plain white background
    im = gradient(c1, c2).convert('RGBA'); ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov); rnd = random.Random(seed)
    for _ in range(7):
        r = rnd.randint(120, 380); x = rnd.randint(-100, W + 100); y = rnd.randint(200, 1500); d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, rnd.randint(14, 30)))
    for k in range(-4, 9):
        d.polygon([(k * 220, 0), (k * 220 + 70, 0), (k * 220 + 70 + 900, H), (k * 220 + 900, H)], fill=(255, 255, 255, 12))
    d.ellipse((W / 2 - 470, 700 - 470 + 60, W / 2 + 470, 700 + 470 + 60), fill=(255, 255, 255, 46))
    return Image.alpha_composite(im, ov)
def hoodie_layer(colour, scale_w, ax, box=None, pos=(0.60, 0.40), asz=0.17):
    h = Image.open(f'designs/cut/{colour}.png').convert('RGBA')
    k = min(box[0] / h.width, box[1] / h.height) if box else scale_w / h.width
    h = h.resize((int(h.width * k), int(h.height * k)), Image.LANCZOS)
    if ax:   # AX print on the chest
        d = ImageDraw.Draw(h); fnt = f(BI, int(h.width * asz)); w = d.textlength('AX', font=fnt)
        txt = Image.new('RGBA', h.size, (0, 0, 0, 0)); td = ImageDraw.Draw(txt); td.text((h.width * pos[0] - w / 2, h.height * pos[1]), 'AX', font=fnt, fill=tuple(ax))
        txt = txt.rotate(-3, center=(h.width * pos[0], h.height * (pos[1] + 0.05))); mask = h.split()[3]; txt.putalpha(Image.composite(txt.split()[3], Image.new('L', h.size, 0), mask))
        h = Image.alpha_composite(h, txt)
    return h
def scene(s, i, out):
    pal = s['bg']; im = backdrop(pal[0], pal[1], i + 3); d = ImageDraw.Draw(im)
    # hoodie with shadow
    if s.get('grid'):
        cols = 4; cw = 250; gx = (W - cols * cw) // 2; gy = 395
        for k, c in enumerate(s['grid']):
            tile = Image.open(f'designs/cut/rn-{c}.png').convert('RGBA'); tile.thumbnail((cw - 14, cw - 14), Image.LANCZOS)
            x = gx + (k % cols) * cw + (cw - tile.width) // 2; y = gy + (k // cols) * 250 + (250 - tile.height) // 2
            sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((x + 20, y + tile.height - 18, x + tile.width - 20, y + tile.height + 8), fill=(0, 0, 0, 110))
            im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(8))); im.alpha_composite(tile, (x, y))
        d = ImageDraw.Draw(im); h = None
    else:
        h = None
    hw = s.get('hw', 900)
    if not s.get('grid'): h = hoodie_layer(s['colour'], hw, s.get('ax'), s.get('box', (940, 1010)), s.get('apos', (0.5, 0.37)), s.get('asz', 0.15))
    if h is not None:
        hx, hy = (W - h.width) // 2, 395 + s.get('dy', 30)
        sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((hx + 60, hy + h.height - 70, hx + h.width - 60, hy + h.height + 40), fill=(0, 0, 0, 120))
        im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(26))); im.alpha_composite(h, (hx, hy)); d = ImageDraw.Draw(im)
    # title chip
    ft = fit(d, s['chip'], B, 54, 880); tw = d.textlength(s['chip'], font=ft); pill(d, (W / 2 - tw / 2 - 48, 262, W / 2 + tw / 2 + 48, 360), 49, (255, 255, 255, 255)); center(d, s['chip'], 270, ft, (25, 25, 35))
    # starburst badge
    bx, by = s.get('bpos', (850, 640)); badge = Image.new('RGBA', (400, 400), (0, 0, 0, 0)); bd = ImageDraw.Draw(badge)
    bd.polygon(starburst(200, 200, 178), fill=hexrgb(s['badge_col']) + (255,)); bd.polygon(starburst(200, 200, 150, inner=0.9), outline=(255, 255, 255, 230), width=5)
    lines = s['badge'].split('\n'); fb = f(B, 40 if max(len(x) for x in lines) <= 9 else 33); y0 = 200 - len(lines) * 26
    for k, ln in enumerate(lines): center(bd, ln, y0 + k * 52, fb, (255, 255, 255), cx=200)
    badge = badge.rotate(12, resample=Image.BICUBIC); im.alpha_composite(badge, (bx - 200, by - 200)); d = ImageDraw.Draw(im)
    # bottom ribbon (slightly tilted)
    rb = Image.new('RGBA', (W + 200, 150), (0, 0, 0, 0)); rd = ImageDraw.Draw(rb); rd.rectangle((0, 8, W + 200, 142), fill=hexrgb(s['ribbon']) + (255,))
    fr = fit(rd, s['ribbon_text'], BI, 70, 900); center(rd, s['ribbon_text'], 75 - fr.size * 0.78, fr, (255, 255, 255), cx=(W + 200) // 2, stroke=2, sfill=(0, 0, 0))
    rb = rb.rotate(-2.5, resample=Image.BICUBIC, expand=True); im.alpha_composite(rb, (-rb.width // 2 + W // 2, 1395))
    d = ImageDraw.Draw(im)
    # brand pill + whatsapp
    pill(d, (70, 1565, 590, 1650), 43, (255, 214, 10, 255)); center(d, 'ALVAX  •  SHOP NOW', 1580, f(B, 38), (25, 25, 35), cx=330)
    pill(d, (620, 1565, 1010, 1650), 43, (37, 211, 102, 255)); d.ellipse((642, 1583, 676, 1617), fill=(255, 255, 255, 255)); center(d, '89715 92040', 1582, f(B, 38), (255, 255, 255), cx=850)
    im.convert('RGB').save(f'{out}/scene-{i}.png')
def endcard(i, out, pal):
    import os
    PL = os.path.exists('scripts/plain.flag'); TX = (25, 25, 35) if PL else (255, 255, 255)
    im = backdrop(pal[0], pal[1], 99); d = ImageDraw.Draw(im)
    import os
    if os.path.exists('assets/logo.png'):   # the real AlvaX logo, if it has been added
        lg = Image.open('assets/logo.png').convert('RGBA'); lg.thumbnail((400, 400), Image.LANCZOS)
        im.alpha_composite(lg, ((W - lg.width) // 2, 300)); d = ImageDraw.Draw(im)
    else:
        center(d, 'ALVAX', 430, f(B, 230), (255, 255, 255), stroke=4, sfill=(0, 0, 0))
    if not os.path.exists('assets/logo.png'): d.rectangle((420, 700, 660, 712), fill=(255, 214, 10))
    xs = 70
    for c in ('maroon', 'ostee-navy-blue', 'jogger-black'):   # real product photos along the bottom
        pr = Image.open(f'designs/cut/{c}.png').convert('RGBA'); pr.thumbnail((330, 330), Image.LANCZOS)
        im.alpha_composite(pr, (xs + (330 - pr.width) // 2, 1500 + (330 - pr.height) // 2)); xs += 350
    center(d, "HOODIES  •  TEES  •  JOGGERS", 740, f(B, 46), TX)
    pill(d, (110, 880, 970, 1030), 75, (255, 214, 10)); center(d, 'DM TO ORDER', 905, f(B, 84), (25, 25, 35))
    pill(d, (110, 1070, 970, 1210), 70, (255, 255, 255), outline=(200, 30, 60) if PL else None, ow=6); center(d, 'CASH ON DELIVERY', 1098, f(B, 70), (200, 30, 60))
    center(d, 'CUSTOMIZED PRINTS  •  ALL INDIA', 1260, f(B, 44), TX)
    pill(d, (200, 1360, 880, 1460), 50, (37, 211, 102)); center(d, 'WhatsApp +91 89715 92040', 1380, f(B, 46), (255, 255, 255))
    im.convert('RGB').save(f'{out}/scene-{i}.png')
if __name__ == '__main__':
    themes = json.load(open('scripts/reel-themes.json')); t = themes['themes'][int(sys.argv[1])]; out = sys.argv[2]
    sc = list(t['scenes'])
    if len(sys.argv) > 3:   # a different hero product + colour as the first scene (thumbnail) on every reel
        HR = json.load(open('scripts/heroes.json')); sc[0] = HR[int(sys.argv[3]) % len(HR)]
    for i, s in enumerate(sc): scene(s, i, out)
    endcard(len(t['scenes']), out, t.get('end_bg', ['#1b1464', '#c2185b']))
    print('scenes', len(t['scenes']) + 1)
