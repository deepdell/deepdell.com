#!/usr/bin/env python3
"""Per-page share images (Open Graph / X cards).

  python3 tools/gen_og.py               # after gen_pages, gen_tools, gen_services, gen_blog; before i18n_build
  python3 tools/gen_og.py --translated  # after i18n_build: images with each language's own headline

Draws each English page's H1 on the brand artwork (assets/og-image.jpg) into assets/og/<name>.jpg
and points that page's og:image, twitter:image and og:image:alt at it. Translated pages copy the
English head; the --translated pass then draws each language's headline into assets/og/<lang>/.\nThe English pass also copies each page's meta description into og:description and twitter:description. An image is redrawn only when its text changes.
Fonts (SIL Open Font License) in tools/fonts: Manrope 800, DM Mono 500, Noto Sans Arabic 800 with its Latin set.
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


def wrap(draw, words, font, width, opts=None):
    lines, cur = [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=font, **(opts or {})) <= width or not cur:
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


def render(path, kick, headline, lang='en'):
    base = clean_base().copy()
    d = ImageDraw.Draw(base)
    mono = ImageFont.truetype(os.path.join(FONTS, 'dmmono500.ttf'), 22)
    if lang == 'ar':
        d.text((882, 206), kick, font=ImageFont.truetype(os.path.join(FONTS, 'notoarabic800.ttf'), 24), fill=(36, 228, 242), anchor='ra', direction='rtl', language='ar')
    else:
        spaced(d, (84, 214), kick, mono, (36, 228, 242))  # letter-spaced like the site labels
    rtl = lang == 'ar'
    face = os.path.join(FONTS, 'notoarabic800.ttf' if rtl else 'manrope800.ttf')
    opts = dict(direction='rtl', language='ar') if rtl else {}
    words = headline.split()
    for size in (76, 68, 60, 54, 48, 42, 38):
        font = ImageFont.truetype(face, size - (6 if rtl else 0))
        lines = wrap(d, words, font, 800, opts)
        if len(lines) <= 3:
            break
    lines = lines[:3]
    y, lh = 262 if not rtl else 250, int(size * (1.12 if not rtl else 1.28))
    for i, line in enumerate(lines):
        colour = (255, 255, 255) if i < len(lines) - 1 or len(lines) == 1 else (124, 240, 248)
        if rtl:
            d.text((882, y + i * lh), line, font=font, fill=colour, anchor='ra', **opts)
        else:
            d.text((82, y + i * lh), line, font=font, fill=colour)
    spaced(d, (84, 560), 'deepdell.com', mono, (158, 176, 197), 2)
    base.save(path, 'JPEG', quality=86, progressive=True)


def sync_description(p):
    s = open(p, encoding='utf-8').read()
    desc = re.search(r'<meta name="description" content="([^"]*)"', s)
    if not desc:
        return
    s2 = s
    for prop in (r'(<meta property="og:description" content=")[^"]*(")', r'(<meta name="twitter:description" content=")[^"]*(")'):
        s2 = re.sub(prop, lambda m: m.group(1) + desc.group(1) + m.group(2), s2)
    if s2 != s:
        open(p, 'w', encoding='utf-8').write(s2)


def main():
    os.makedirs(OUT, exist_ok=True)
    state_path = os.path.join(OUT, 'state.json')
    state = json.load(open(state_path)) if os.path.exists(state_path) else {}
    pages = sorted(glob.glob(os.path.join(ROOT, '*.html')) + glob.glob(os.path.join(ROOT, 'blog', '*.html')))
    made = 0
    for p in pages:
        rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
        if rel in SKIP:
            sync_description(p)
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
        desc = re.search(r'<meta name="description" content="([^"]*)"', s2)
        if desc:  # share text matches the search snippet
            for prop in (r'(<meta property="og:description" content=")[^"]*(")', r'(<meta name="twitter:description" content=")[^"]*(")'):
                s2 = re.sub(prop, lambda m: m.group(1) + desc.group(1) + m.group(2), s2)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2)
    json.dump(state, open(state_path, 'w'), indent=1, sort_keys=True)
    print('share images: %d pages, %d redrawn' % (len(state), made))


LANGS = ['fr', 'de', 'es', 'it', 'ar', 'ms', 'id']
KICK = {
    'fr': {'SERVICES': 'SERVICES', 'FREE TOOL': 'OUTIL GRATUIT', 'PRICING': 'TARIFS', 'CONTACT': 'CONTACT', 'PRIVACY': 'CONFIDENTIALITÉ', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · AGENTS IA · DONNÉES'},
    'de': {'SERVICES': 'LEISTUNGEN', 'FREE TOOL': 'KOSTENLOSES TOOL', 'PRICING': 'PREISE', 'CONTACT': 'KONTAKT', 'PRIVACY': 'DATENSCHUTZ', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · KI-AGENTEN · DATEN'},
    'es': {'SERVICES': 'SERVICIOS', 'FREE TOOL': 'HERRAMIENTA GRATIS', 'PRICING': 'PRECIOS', 'CONTACT': 'CONTACTO', 'PRIVACY': 'PRIVACIDAD', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · AGENTES DE IA · DATOS'},
    'it': {'SERVICES': 'SERVIZI', 'FREE TOOL': 'STRUMENTO GRATUITO', 'PRICING': 'PREZZI', 'CONTACT': 'CONTATTI', 'PRIVACY': 'PRIVACY', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · AGENTI IA · DATI'},
    'ar': {'SERVICES': 'الخدمات', 'FREE TOOL': 'أداة مجانية', 'PRICING': 'الأسعار', 'CONTACT': 'تواصل معنا', 'PRIVACY': 'الخصوصية', 'SHOPIFY PLUS · AI AGENTS · DATA': 'Shopify Plus · وكلاء الذكاء الاصطناعي · البيانات', 'DEEPDELL': 'DEEPDELL'},
    'ms': {'SERVICES': 'PERKHIDMATAN', 'FREE TOOL': 'ALAT PERCUMA', 'PRICING': 'HARGA', 'CONTACT': 'HUBUNGI', 'PRIVACY': 'PRIVASI', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · EJEN AI · DATA'},
    'id': {'SERVICES': 'LAYANAN', 'FREE TOOL': 'ALAT GRATIS', 'PRICING': 'HARGA', 'CONTACT': 'KONTAK', 'PRIVACY': 'PRIVASI', 'SHOPIFY PLUS · AI AGENTS · DATA': 'SHOPIFY PLUS · AGEN AI · DATA'},
}


def covered(text, lang):
    """True when every character can be drawn with the font for this language."""
    from fontTools.ttLib import TTFont
    key = 'notoarabic800.ttf' if lang == 'ar' else 'manrope800.ttf'
    if key not in _CMAPS:
        _CMAPS[key] = TTFont(os.path.join(FONTS, key)).getBestCmap()
    return all(ord(c) in _CMAPS[key] or c.isspace() for c in text)


_CMAPS = {}


def translated():
    state_path = os.path.join(OUT, 'state.json')
    state = json.load(open(state_path))
    made = done = 0
    for lang in LANGS:
        os.makedirs(os.path.join(OUT, lang), exist_ok=True)
        for p in sorted(glob.glob(os.path.join(ROOT, lang, '*.html'))):
            page = os.path.basename(p)
            if page in SKIP or page[:-5] not in state:
                continue
            s = open(p, encoding='utf-8').read()
            h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
            en = open(os.path.join(ROOT, page), encoding='utf-8').read()
            kick = KICK[lang].get(kicker(page, en), kicker(page, en))
            headline = text_of(h1.group(1)) if h1 else ''
            if not headline or not covered(headline + kick, lang):
                continue  # keeps the English image
            name = '%s/%s' % (lang, page[:-5])
            img = os.path.join(OUT, name + '.jpg')
            key = hashlib.sha256((kick + '|' + headline).encode()).hexdigest()[:12]
            if state.get(name) != key or not os.path.exists(img):
                render(img, kick, headline, lang); state[name] = key; made += 1
            url = '%s/assets/og/%s.jpg?v=%s' % (SITE, name, key[:6])
            s2 = re.sub(r'(<meta property="og:image" content=")[^"]*(")', r'\g<1>%s\2' % url, s)
            s2 = re.sub(r'(<meta name="twitter:image" content=")[^"]*(")', r'\g<1>%s\2' % url, s2)
            if s2 != s:
                open(p, 'w', encoding='utf-8').write(s2)
            done += 1
    json.dump(state, open(state_path, 'w'), indent=1, sort_keys=True)
    print('translated share images: %d pages, %d redrawn' % (done, made))


if __name__ == '__main__':
    import sys
    translated() if '--translated' in sys.argv else main()
