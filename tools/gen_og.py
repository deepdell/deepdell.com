#!/usr/bin/env python3
"""Per-page share images (Open Graph / X cards).

  python3 tools/gen_og.py     # run after gen_pages, gen_tools, gen_services, gen_blog and before i18n_build

Draws each English page's H1 on the brand artwork (assets/og-image.jpg) into assets/og/<name>.jpg
and points that page's og:image, twitter:image and og:image:alt at it. Translated pages copy the
English head, so they share the English image. An image is redrawn only when its text changes.
Fonts: Manrope 800 and DM Mono 500 (SIL Open Font License) in tools/fonts.
"""
import os, re, glob, html, json, hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://deepdell.com'
FONTS = os.path.join(ROOT, 'tools', 'fonts')
OUT = os.path.join(ROOT, 'assets', 'og')
BG = (2, 18, 46)
SKIP = {'404.html', 'contact-card.html'}  # not shared as pages
TOOLS = {'utm-builder', 'ad-calculator', 'profit-calculator', 'seo-preview', 'discount-calculator', 'ai-files-generator',
         'schema-generator', 'qr-generator', 'arcade', 'html-publisher', 'agentic-check', 'commerce-calculator', 'game', 'tools'}
SERVICES = {'services', 'shopify-plus', 'ai', 'automation', 'data', 'support', 'virtual-stores', 'industries',
            'magento-to-shopify-migration', 'shopify-b2b-wholesale', 'payment-gateway-integration', 'erp-integration'}


def text_of(fragment):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', fragment))).strip()


def kicker(rel, s):
    name = os.path.basename(rel)[:-5]
    if rel.startswith('blog/'):
        if name == 'index':
            return 'BLOG & GUIDES'
        cat = re.search(r'"articleSection":\s*"([^"]+)"', s)
        return 'GUIDE · ' + (cat.group(1).upper() if cat else 'E-COMMERCE')
    if name in TOOLS:
        return 'FREE TOOL'
    if name in SERVICES:
        return 'SERVICES'
    return {'index': 'SHOPIFY PLUS · AI AGENTS · DATA', 'pricing': 'PRICING', 'contact': 'CONTACT', 'privacy': 'PRIVACY'}.get(name, 'DEEPDELL')


def wrap(draw, words, font, width):
    lines, cur = [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=font) <= width or not cur:
            cur = t
        else:
            lines.append(cur); cur = w
    return lines + [cur]


_BASE = None


def clean_base():
    """The brand artwork with its slogan, label and tagline removed (inpainted), then darkened behind the new text."""
    global _BASE
    if _BASE is None:
        import cv2
        img = cv2.imread(os.path.join(ROOT, 'assets', 'og-image.jpg'))
        mask = np.zeros(img.shape[:2], np.uint8)
        y0, y1, x0, x1 = 275, 570, 70, 920
        roi = img[y0:y1, x0:x1].max(axis=2)
        mask[y0:y1, x0:x1] = (roi > 120).astype(np.uint8) * 255
        mask = cv2.dilate(mask, np.ones((7, 7), np.uint8))
        img = cv2.inpaint(img, mask, 9, cv2.INPAINT_TELEA)
        base = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        shade = Image.new('L', base.size, 0)
        sd = ImageDraw.Draw(shade)
        for x in range(0, 960):
            sd.line([(x, 150), (x, 630)], fill=200 if x < 600 else int(200 * (960 - x) / 360))
        fade = Image.new('L', base.size, 255)
        fd = ImageDraw.Draw(fade)
        for y in range(150, 240):
            fd.line([(0, y), (1200, y)], fill=int(255 * (y - 150) / 90))
        fd.rectangle([0, 0, 1200, 150], fill=0)
        shade = Image.fromarray(np.minimum(np.array(shade), np.array(fade)))
        base.paste(Image.new('RGB', base.size, BG), (0, 0), shade)
        _BASE = base
    return _BASE


def spaced(draw, xy, text, font, fill, gap=4):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + gap


def render(path, kick, headline):
    base = clean_base().copy()
    d = ImageDraw.Draw(base)
    mono = ImageFont.truetype(os.path.join(FONTS, 'dmmono500.ttf'), 22)
    spaced(d, (84, 214), kick, mono, (36, 228, 242))  # letter-spaced like the site labels
    words = headline.split()
    for size in (76, 68, 60, 54, 48, 42):
        font = ImageFont.truetype(os.path.join(FONTS, 'manrope800.ttf'), size)
        lines = wrap(d, words, font, 800)
        if len(lines) <= 3:
            break
    lines = lines[:3]
    y, lh = 262, int(size * 1.12)
    for i, line in enumerate(lines):
        d.text((82, y + i * lh), line, font=font, fill=(255, 255, 255) if i < len(lines) - 1 or len(lines) == 1 else (124, 240, 248))
    spaced(d, (84, 560), 'deepdell.com', mono, (158, 176, 197), 2)
    base.save(path, 'JPEG', quality=86, progressive=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    state_path = os.path.join(OUT, 'state.json')
    state = json.load(open(state_path)) if os.path.exists(state_path) else {}
    pages = sorted(glob.glob(os.path.join(ROOT, '*.html')) + glob.glob(os.path.join(ROOT, 'blog', '*.html')))
    made = 0
    for p in pages:
        rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rel in SKIP:
            continue
        s = open(p, encoding='utf-8').read()
        h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
        title = text_of(re.search(r'<title>(.*?)</title>', s, re.S).group(1)).replace(' | DEEPDELL', '')
        headline = text_of(h1.group(1)) if h1 else title
        kick = kicker(rel, s)
        name = rel[:-5].replace('/', '-').replace('blog-index', 'blog')
        img = os.path.join(OUT, name + '.jpg')
        key = hashlib.sha256((kick + '|' + headline).encode()).hexdigest()[:12]
        if state.get(name) != key or not os.path.exists(img):
            render(img, kick, headline); state[name] = key; made += 1
        url = '%s/assets/og/%s.jpg?v=%s' % (SITE, name, key[:6])
        alt = html.escape(text_of(re.search(r'<title>(.*?)</title>', s, re.S).group(1)), quote=True)  # full title: already translated
        s2 = re.sub(r'(<meta property="og:image" content=")[^"]*(")', r'\g<1>%s\2' % url, s)
        s2 = re.sub(r'(<meta name="twitter:image" content=")[^"]*(")', r'\g<1>%s\2' % url, s2)
        s2 = re.sub(r'(<meta property="og:image:alt" content=")[^"]*(")', lambda m: m.group(1) + alt + m.group(2), s2)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
    json.dump(state, open(state_path, 'w'), indent=1, sort_keys=True)
    print('share images: %d pages, %d redrawn' % (len(state), made))


if __name__ == '__main__':
    main()
