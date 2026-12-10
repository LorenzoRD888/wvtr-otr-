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
<link rel="stylesheet" href="guides.css">
<script src="../js/analytics.js"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={client}" crossorigin="anonymous"></script>
<script type="application/ld+json">
{{"@context":"https://schema.org","@type":"{schema}","headline":"{title}","description":"{desc}",
 "author":{{"@type":"Person","name":"Lorenzo Venturelli","url":"https://wvtr-otr-calculator.com/about.html"}},
 "publisher":{{"@type":"Organization","name":"WVTR/OTR Calculator","url":"https://wvtr-otr-calculator.com/"}},
 "datePublished":"{date}","dateModified":"{date}","mainEntityOfPage":"https://wvtr-otr-calculator.com/guides/{slug}"}}
</script>
</head>
<body>
{hdr}
<main>
<div class="crumbs">{crumbs}</div>
'''
FOOT = '''
{related}
</main>
<footer>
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

def card(p): return f'<a class="card" href="{p["slug"]}"><h2>{p["title"]}</h2><p>{p["desc"]}</p></a>\n'

for p in pages:
    related = [q for q in pages if q is not p][:3]
    rel = '<h2>Related guides</h2>\n<div class="cards">\n' + ''.join(card(q) for q in related) + '</div>'
    page = HEAD.format(hdr=HDR, title=p['title'], desc=html.escape(p['desc'], quote=True), slug=p['slug'], client=AD_CLIENT,
                       schema='TechArticle', date=DATE,
                       crumbs='<a href="../">Home</a> › <a href="./">Guides</a>')
    page += with_ads(p['body']) + FOOT.format(related=rel)
    if 'g-anim' in p['body']:
        page = page.replace('</body>', '<script src="anim.js" defer></script>\n</body>', 1)
    open('guides/' + p['slug'], 'w', encoding='utf-8').write(page)

idx = HEAD.format(hdr=HDR, title='Guides: barrier packaging calculations',
                  desc='Practical guides for packaging engineers: multilayer WVTR/OTR calculation, units, test methods, temperature and humidity effects, coated films, blisters, shelf life and PPWR labelling.',
                  slug='', client=AD_CLIENT, schema='CollectionPage', date=DATE,
                  crumbs='<a href="../">Home</a> › Guides')
idx += ('<h1>Guides</h1>\n<p class="lead">Short, practical explanations of the calculations behind the WVTR/OTR Calculator, '
        'with worked examples and their limits. Written by an industrial chemist working in polymer films.</p>\n'
        '<div class="cards">\n' + ''.join(card(p) for p in pages) + '</div>\n' + AD)
idx += FOOT.format(related='')
open('guides/index.html', 'w', encoding='utf-8').write(idx)
print('built', len(pages), 'guides')
