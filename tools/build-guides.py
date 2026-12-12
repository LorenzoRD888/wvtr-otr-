#!/usr/bin/env python3
"""Builds guides/*.html from guides/src/*.html (body fragments) + one template.
Run from the site root:  python3 tools/build-guides.py
Each source file starts with a comment holding the metadata:
<!-- title: ... | desc: ... | cta: #/calc | cta_text: ... -->
Ads: one in-article unit after the 2nd <h2> section and one before the CTA,
only on these content pages (AdSense: no ads on tool screens)."""
import glob, os, re, html

AD_CLIENT = 'ca-pub-8643763701588437'
AD_SLOT   = '7492385316'          # display unit; replace with an in-article unit if you create one
DATE      = '2026-12-08'

import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from site_header import header
from guide_art import art
import hashlib
HDR = header('../', 'guides')

HEAD = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — WVTR/OTR Calculator</title>
<meta name="description" content="{desc}">
<meta name="author" content="Lorenzo Venturelli">
<link rel="canonical" href="https://wvtr-otr-calculator.com/guides/{slug}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="WVTR/OTR Calculator">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="https://wvtr-otr-calculator.com/guides/{slug}">
<link rel="icon" href="../favicon.ico">
<link rel="stylesheet" href="guides.css?v={ver}">
<script src="../js/analytics.js"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={client}" crossorigin="anonymous"></script>
<script type="application/ld+json">
{{"@context":"https://schema.org","@type":"{schema}","headline":"{title}","description":"{desc}",
 "author":{{"@type":"Person","name":"Lorenzo Venturelli","url":"https://wvtr-otr-calculator.com/about.html"}},
 "publisher":{{"@type":"Organization","name":"WVTR/OTR Calculator","url":"https://wvtr-otr-calculator.com/"}},
 "datePublished":"{date}","dateModified":"{date}","mainEntityOfPage":"https://wvtr-otr-calculator.com/guides/{slug}"}}
</script>
</head>
<body class="g-body">
{hdr}
'''
FOOT = '''
{related}
<footer class="g-foot">
  <a href="../">Calculator</a><a href="../materials/">Materials</a><a href="./">Guides</a><a href="../about.html">About</a><a href="../privacy.html">Privacy</a><a href="../sources.html">Data sources</a>
  <div>© 2026 WVTR/OTR Calculator · Lorenzo Venturelli · Engineering estimates: validate critical designs with measurements (ASTM F1249, ISO 15106, ASTM D3985, ISO 15105).</div>
</footer>
</body>
</html>
'''
AD = ('\n<aside class="ad-slot" aria-label="Advertisement"><span>Advertisement</span>'
      '<ins class="adsbygoogle" style="display:block" data-ad-client="{c}" data-ad-slot="{s}" '
      'data-ad-format="auto" data-full-width-responsive="true"></ins>'
      '<script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script></aside>\n').format(c=AD_CLIENT, s=AD_SLOT)

def meta(src):
    m = re.match(r'\s*<!--(.*?)-->', src, re.S)
    d = {}
    for part in m.group(1).split('|'):
        k, v = part.split(':', 1); d[k.strip()] = v.strip()
    return d, src[m.end():].strip()

def with_ads(body):
    # Positions are taken on the original text and filled from the end, so
    # one insertion does not shift the other (it used to split words).
    h2 = [m.start() for m in re.finditer(r'<h2[ >]', body)]
    cta = body.rfind('<div class="cta-row"')
    if cta < 0: cta = body.rfind('<a class="cta"')
    pos = set()
    if cta > 0 and (not h2 or cta > h2[0]): pos.add(cta)
    if len(h2) >= 2: pos.add(h2[1])
    out = body
    for i in sorted(pos, reverse=True):
        out = out[:i] + AD + out[i:]
    return out

os.chdir(os.path.join(os.path.dirname(__file__), '..'))
pages = []
for f in sorted(glob.glob('guides/src/*.html')):
    d, body = meta(open(f, encoding='utf-8').read())
    d['slug'] = os.path.basename(f); d['body'] = body; d['order'] = int(d.get('order', 99))
    pages.append(d)
pages.sort(key=lambda p: p['order'])

CATS = {  # slug -> category shown on cards and in the hero
    'wvtr-multilayer-calculation.html': 'Fundamentals', 'wvtr-otr-units-conversion.html': 'Fundamentals',
    'barrier-glossary.html': 'Fundamentals', 'barrier-test-methods.html': 'Testing',
    'convert-wvtr-otr-between-test-standards.html': 'Testing', 'arrhenius-barrier-temperature.html': 'Temperature & humidity',
    'evoh-humidity-barrier.html': 'Temperature & humidity', 'metallised-and-oxide-coated-films.html': 'Materials',
    'barrier-films-perovskite-solar-cells.html': 'Materials', 'pharmaceutical-blister-mvtr.html': 'Applications',
    'shelf-life-from-barrier.html': 'Applications', 'ppwr-labelling.html': 'Regulation',
    '3d-printing-filament-moisture.html': '3D printing', 'drying-3d-printing-filament.html': '3D printing',
    'desiccant-for-filament-storage.html': '3D printing', 'filament-storage-bags-wvtr.html': '3D printing'}
CAT_ORDER = ['Fundamentals', 'Testing', 'Temperature & humidity', 'Materials', 'Applications', 'Regulation', '3D printing']

def words(h): return len(re.sub(r'<[^>]+>', ' ', h).split())
def minutes(p): return max(2, round(words(p['body']) / 220))
def cat(p): return CATS.get(p['slug'], 'Guides')
def slug_id(t):
    t = re.sub(r'<[^>]+>', '', t); t = html.unescape(t).lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')[:60]

def card(p):
    return (f'<a class="card g-card" href="{p["slug"]}" data-cat="{html.escape(cat(p))}">'
            f'<div class="g-art">{art(p["slug"])}</div><div class="g-card-body">'
            f'<span class="g-tag">{html.escape(cat(p))}</span><h2>{p["title"]}</h2><p>{p["desc"]}</p>'
            f'<span class="g-more">{minutes(p)} min read <b>→</b></span></div></a>\n')

def split_body(body):
    """Pull h1, meta and lead out of the source so they go in the hero."""
    out = {}
    for key, rx in (('h1', r'<h1[^>]*>(.*?)</h1>'), ('meta', r'<p class="meta">(.*?)</p>'), ('lead', r'<p class="lead">(.*?)</p>')):
        m = re.search(rx, body, re.S)
        out[key] = m.group(1).strip() if m else ''
        if m: body = body[:m.start()] + body[m.end():]
    toc, seen = [], set()
    def add_id(m):
        attrs, text = m.group(1), m.group(2)
        if 'id=' in attrs: return m.group(0)
        i = slug_id(text) or 'section'
        while i in seen: i += '-2'
        seen.add(i); toc.append((i, re.sub(r'<[^>]+>', '', text)))
        return f'<h2{attrs} id="{i}">{text}</h2>'
    body = re.sub(r'<h2([^>]*)>(.*?)</h2>', add_id, body, flags=re.S)
    m = re.search(r'<a class="cta"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', body, re.S) or re.search(r'<a[^>]*class="cta"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', body, re.S)
    out['cta'] = (m.group(1), re.sub(r'<[^>]+>', '', m.group(2))) if m else None
    out['body'] = body.strip(); out['toc'] = toc
    return out

VER = hashlib.md5(open('guides/guides.css','rb').read() + open('guides/guides.js','rb').read()).hexdigest()[:8]
for p in pages:
    parts = split_body(p['body'])
    related = [q for q in pages if q is not p and cat(q) == cat(p)] + [q for q in pages if q is not p and cat(q) != cat(p)]
    rel = ('<section class="g-wrap g-related"><h2>Related guides</h2>\n<div class="cards">\n' +
           ''.join(card(q) for q in related[:3]) + '</div></section>')
    page = HEAD.format(hdr=HDR, title=p['title'], desc=html.escape(p['desc'], quote=True), slug=p['slug'], client=AD_CLIENT,
                       schema='TechArticle', date=DATE, ver=VER)
    toc = ''.join(f'<li><a href="#{i}">{t}</a></li>' for i, t in parts['toc'])
    cta = (f'<div class="g-box g-try"><h3>Try it</h3><p>Run the numbers for your own case.</p>'
           f'<a class="cta" href="{parts["cta"][0]}">{parts["cta"][1]}</a></div>') if parts['cta'] else ''
    page += (f'<header class="g-hero"><div class="g-wrap g-hero-grid"><div>'
             f'<a class="g-back" href="./">← All guides</a>'
             f'<span class="g-tag">{html.escape(cat(p))}</span><h1>{parts["h1"] or p["title"]}</h1>'
             f'<p class="lead">{parts["lead"]}</p><p class="meta">{parts["meta"]}</p></div>'
             f'<div class="g-hero-art">{art(p["slug"])}</div></div></header>\n'
             f'<div class="g-wrap g-layout"><article class="g-article">\n{with_ads(parts["body"])}\n</article>\n'
             f'<aside class="g-side"><div class="g-sticky"><nav class="g-box g-toc" aria-label="On this page"><h3>On this page</h3><ol>{toc}</ol></nav>{cta}</div></aside></div>\n')
    page += FOOT.format(related=rel)
    if 'g-anim' in p['body']:
        page = page.replace('</body>', '<script src="anim.js" defer></script>\n</body>', 1)
    page = page.replace('</body>', '<script src="guides.js?v=' + VER + '" defer></script>\n</body>', 1)
    open('guides/' + p['slug'], 'w', encoding='utf-8').write(page)

idx = HEAD.format(hdr=HDR, title='Guides: barrier packaging calculations',
                  desc='Practical guides for packaging engineers: multilayer WVTR/OTR calculation, units, test methods, temperature and humidity effects, coated films, blisters, shelf life and PPWR labelling.',
                  slug='', client=AD_CLIENT, schema='CollectionPage', date=DATE, ver=VER)
cats = [c for c in CAT_ORDER if any(cat(p) == c for p in pages)]
chips = '<button class="g-chip active" data-cat="">All guides</button>' + ''.join(f'<button class="g-chip" data-cat="{html.escape(c)}">{html.escape(c)}</button>' for c in cats)
idx += ('<header class="g-hero g-hero-index"><div class="g-wrap g-index-bar"><h1>Guides</h1>'
        f'<div class="g-chips" role="group" aria-label="Filter by topic">{chips}</div></div></header>\n'
        '<div class="g-wrap"><div class="cards g-grid">\n' + ''.join(card(p) for p in pages) + '</div>\n' + AD + '</div>\n')
idx += FOOT.format(related='')
idx = idx.replace('</body>', '<script src="guides.js?v=' + VER + '" defer></script>\n</body>', 1)
open('guides/index.html', 'w', encoding='utf-8').write(idx)
print('built', len(pages), 'guides')
