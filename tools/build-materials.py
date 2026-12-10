#!/usr/bin/env python3
"""Builds one static page per material, one page per family and an index,
from materials.json + verified.js + source-checks.js, and rewrites sitemap.xml.

Run from anywhere:  python3 tools/build-materials.py
No dependencies (standard library only).

Output:
  materials/index.html              all families
  materials/<family>.html           e.g. materials/evoh.html
  materials/<slug>.html             e.g. materials/eval-f101a-kuraray-1.html
  sitemap.xml                       hand-made entries kept, material pages replaced

Indexing rule (to avoid thin pages, the cause of the earlier AdSense rejection):
a material page is indexable only if it has at least one WVTR/OTR value AND
either it is TDS-checked, or the automatic check found its values in the source,
or it has a written source description and the check did not fail to find values.
Other pages are still built (the calculator can link to them) but carry noindex
and stay out of the sitemap.
"""
import html, json, os, re, unicodedata, base64, datetime, xml.etree.ElementTree as ET

SITE = 'https://wvtr-otr-calculator.com'
TODAY = datetime.date.today().isoformat()

# Ads stay off on data pages until AdSense has approved the site.
ADS = False
AD_CLIENT, AD_SLOT = 'ca-pub-8643763701588437', '7492385316'

FAMILY_INFO = {
    'PET': ('PET (polyethylene terephthalate)',
            'Moderate oxygen barrier and modest water vapour barrier. PET is the usual printable outer web; '
            'metallising or AlOx/SiOx coatings raise its barrier by one to two orders of magnitude.'),
    'PP': ('PP (polypropylene: BOPP, CPP)',
           'Good water vapour barrier, poor oxygen barrier unless metallised, coated or coextruded with EVOH. '
           'PP films are the base of mono-PP structures designed for recyclability under the PPWR.'),
    'PE': ('PE (polyethylene)',
           'Good water vapour barrier and very poor oxygen barrier. PE is the typical sealant layer and the base '
           'of mono-PE recyclable structures.'),
    'EVOH': ('EVOH (ethylene vinyl alcohol)',
             'Excellent oxygen barrier when dry. The barrier drops as relative humidity rises, so EVOH is placed '
             'between moisture-barrier layers. Grades with less ethylene give a higher barrier.'),
    'PA': ('PA (polyamide)',
           'Good oxygen barrier with toughness and puncture resistance. PA absorbs water, so both its oxygen and '
           'water vapour barrier depend on humidity.'),
    'PVDC': ('PVDC (polyvinylidene chloride)',
             'Barrier to both water vapour and oxygen with little dependence on humidity. Used as a coating and in '
             'pharmaceutical blister laminates.'),
    'PVF': ('PVF and fluoropolymer films',
            'Fluoropolymer films used mainly in photovoltaic backsheets for their resistance to weathering.'),
    'Aclar': ('PCTFE (Aclar®)',
              'Among clear polymer films, PCTFE gives the highest water vapour barrier. Used in pharmaceutical blisters.'),
    'PVC': ('PVC (rigid polyvinyl chloride)',
            'Common blister base web with a modest barrier, often coated with PVDC or laminated with PCTFE.'),
    'Glass': ('Glass', 'Practically impermeable. Included as a reference and for photovoltaic modules.'),
    'Adhesive': ('Adhesives and tie layers',
                 'Laminating adhesives and tie layers. Thin, so they usually contribute little to the total barrier.'),
    'PLA': ('PLA (polylactic acid)', 'Bio-based polyester with a higher water vapour permeability than polyolefins.'),
    'EVA': ('EVA (ethylene vinyl acetate)', 'Used for example as photovoltaic encapsulant; high water vapour permeability.'),
    'Other': ('Other materials', 'Specialty films and materials that do not belong to the families above.'),
}

UNITS = {'wvtr': 'g/m²·day', 'otr': 'cm³/m²·day·atm', 'co2': 'cm³/m²·day·atm'}
LABELS = {'wvtr': 'WVTR (water vapour transmission rate)',
          'otr': 'OTR (oxygen transmission rate)',
          'co2': 'CO₂TR (carbon dioxide transmission rate)'}

CHECK_TEXT = {
    'all_values_found': 'Automatic check: all values were found in the source document',
    'some_values_found': 'Automatic check: some values were found in the source document',
    'no_values_found': 'Automatic check: the values could not be found in the linked document',
    'generic_link': 'The link points to a general page, not to the datasheet itself',
    'source_unreachable': 'The source document could not be reached during the last check',
    'source_unreadable': 'The source document could not be read automatically',
    'no_source': 'No downloadable source document is linked',
}

e = lambda s: html.escape(str(s if s is not None else ''), quote=True)


def load_js_object(path):
    t = open(path, encoding='utf-8').read()
    t = re.sub(r'^\s*//.*$', '', t, flags=re.M)                # comments first
    body = t[t.index('= {') + 2:t.rindex('}') + 1]
    body = re.sub(r'([{,]\s*)([A-Za-z_]\w*)\s*:', r'\1"\2":', body)  # bare keys
    body = re.sub(r',\s*([}\]])', r'\1', body)                  # trailing commas
    return json.loads(body)


def slugify(s):
    s = re.sub('[™®©]', '', s).replace('µ', 'u')
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    s = re.sub(r'[^a-zA-Z0-9]+', '-', s).strip('-').lower()
    return s[:70].strip('-') or 'material'


def fam_slug(f): return slugify(f)


def num(v):
    if v is None: return '—'
    if isinstance(v, float):
        return ('%.4g' % v) if abs(v) < 1e4 else ('%.0f' % v)
    return str(v)


def calc_link(m):
    first = (m['wvtrValues'] or m['otrValues'] or [{}])[0]
    mode = 'w' if m['wvtrValues'] else 'o'
    payload = {'v': 1, 'm': mode, 'c': None, 'l': [[m['id'], first.get('thickness') or 25, m['name']]]}
    tok = base64.urlsafe_b64encode(json.dumps(payload, separators=(',', ':'), ensure_ascii=False).encode()).decode().rstrip('=')
    return '../#/calc?lam=' + tok


def value_table(kind, vals, top_method):
    if not vals: return ''
    rows = ''.join(
        f'<tr><td>{num(v.get("value"))}</td><td>{num(v.get("thickness"))}</td><td>{num(v.get("temperature"))}</td>'
        f'<td>{num(v.get("humidity"))}</td><td>{e((v.get("testMethod") or top_method or "—").strip())}</td></tr>'
        for v in vals)
    return (f'<h2>{LABELS[kind]}</h2>\n<table><thead><tr><th>Value ({UNITS[kind]})</th><th>Thickness (µm)</th>'
            f'<th>Temperature (°C)</th><th>RH (%)</th><th>Test method</th></tr></thead><tbody>{rows}</tbody></table>\n')


def headline(m):
    def one(kind, vals):
        if not vals: return None
        v = vals[0]
        return (f'{kind} {num(v.get("value"))} {UNITS[kind.lower()]} at {num(v.get("thickness"))} µm, '
                f'{num(v.get("temperature"))} °C / {num(v.get("humidity"))}% RH')
    parts = [p for p in (one('WVTR', m['wvtrValues']), one('OTR', m['otrValues'])) if p]
    return '; '.join(parts)


AD = ('<aside class="ad-slot" aria-label="Advertisement"><span>Advertisement</span>'
      f'<ins class="adsbygoogle" style="display:block" data-ad-client="{AD_CLIENT}" data-ad-slot="{AD_SLOT}" '
      'data-ad-format="auto" data-full-width-responsive="true"></ins>'
      '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script></aside>\n') if ADS else ''


def head(title, desc, path, index=True, jsonld=None):
    ads = (f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={AD_CLIENT}" '
           'crossorigin="anonymous"></script>\n') if ADS and index else ''
    robots = '' if index else '<meta name="robots" content="noindex, follow">\n'
    ld = f'<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False)}</script>\n' if jsonld else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="Lorenzo Venturelli">
{robots}<link rel="canonical" href="{SITE}/{path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="WVTR/OTR Calculator">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/{path}">
<link rel="icon" href="../favicon.ico">
<link rel="stylesheet" href="../guides/guides.css">
<style>.badge{{display:inline-block;font-size:.8rem;font-weight:700;padding:.15rem .55rem;border-radius:999px;margin:.2rem .3rem .2rem 0}}
.ok{{background:#dcfce7;color:#166534}}.auto{{background:#e0e7ff;color:#3730a3}}.warn{{background:#fef3c7;color:#92400e}}
.props td:first-child{{width:40%;color:var(--muted)}}.src{{font-size:.9rem;color:var(--muted)}}
main table{{display:block;overflow-x:auto}}
.flist{{columns:2;font-size:.92rem}}@media(max-width:600px){{.flist{{columns:1}}}}</style>
<script src="../js/analytics.js"></script>
{ads}{ld}</head>
<body>
<header class="g-header"><div class="in">
  <a class="g-brand" href="../">WVTR/OTR Calculator<small>Barrier · shelf life · PPWR</small></a>
  <nav><a href="./">Materials</a><a href="../guides/">Guides</a><a href="../#/calc">Calculator</a><a href="../about.html">About</a></nav>
</div></header>
<main>
'''


FOOT = '''</main>
<footer>
  <a href="../">Calculator</a><a href="./">Materials</a><a href="../guides/">Guides</a><a href="../about.html">About</a><a href="../privacy.html">Privacy</a><a href="../sources.html">Data sources</a>
  <div>© 2026 WVTR/OTR Calculator · Lorenzo Venturelli · Values are taken from public datasheets and literature; validate critical designs with measurements (ASTM F1249, ISO 15106, ASTM D3985, ISO 15105).</div>
</footer>
</body>
</html>
'''


def main():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    os.chdir(root)
    mats = json.load(open('materials.json', encoding='utf-8'))['materials']
    verified = load_js_object('verified.js')
    checks = load_js_object('source-checks.js')
    os.makedirs('materials', exist_ok=True)
    for f in os.listdir('materials'):                      # clean previous build
        if f.endswith('.html'): os.remove(os.path.join('materials', f))

    pages = []
    used = {'index'} | {fam_slug(m.get('family') or 'Other') for m in mats}   # reserved for index/family pages
    for m in mats:
        slug = slugify(f'{m["name"]}-{m.get("company") or ""}')
        if slug in used: slug = f'{slug}-{m["id"]}'
        used.add(slug)
        chk = checks.get(str(m['id']), {})
        ver = verified.get(m['name'])
        has_vals = bool(m['wvtrValues'] or m['otrValues'])
        indicative = bool(re.search(r'NOT FROM TDS|class values?\b', m.get('tdsSource') or '', re.I))
        index = has_vals and not indicative and (bool(ver) or chk.get('result') in ('all_values_found', 'some_values_found')
                              or (bool((m.get('tdsSource') or '').strip()) and chk.get('result') not in ('no_values_found', 'no_values')))
        pages.append(dict(m=m, slug=slug, chk=chk, ver=ver, index=index, indicative=indicative, fam=m.get('family') or 'Other'))

    by_fam = {}
    for p in pages: by_fam.setdefault(p['fam'], []).append(p)
    for lst in by_fam.values(): lst.sort(key=lambda p: p['m']['name'].lower())

    # ── material pages ────────────────────────────────────────────
    for p in pages:
        m, fam = p['m'], p['fam']
        fam_name = FAMILY_INFO.get(fam, (fam, ''))[0]
        company = m.get('company') or 'unknown manufacturer'
        hl = headline(m)
        title = f'{m["name"]} ({company}) — WVTR & OTR data | WVTR/OTR Calculator'
        desc = (f'{m["name"]} by {company}: {hl}. Source datasheet, test methods and a free multilayer barrier calculator.'
                if hl else f'{m["name"]} by {company}: barrier and material data with source.')
        badges = ''
        if p['ver']:
            badges += f'<span class="badge ok">✓ TDS checked {e(p["ver"].get("date", ""))}</span>'
        if p['indicative']:
            badges += '<span class="badge warn">Indicative values for this type of material — not from the manufacturer’s datasheet</span>'
        elif not p['ver'] and (m.get('autoExtracted') or {}).get('date'):
            badges += f'<span class="badge auto">Extracted automatically from the manufacturer’s datasheet {e(m["autoExtracted"]["date"])} — not reviewed by a person</span>'
        res = p['chk'].get('result')
        if res in CHECK_TEXT and not p['indicative']:
            cls = 'auto' if res in ('all_values_found', 'some_values_found') else 'warn'
            badges += f'<span class="badge {cls}">{e(CHECK_TEXT[res])}' + (f' ({e(p["chk"].get("date"))})' if p['chk'].get('date') else '') + '</span>'

        props = []
        def add(k, v, unit=''):
            if v not in (None, '', []): props.append(f'<tr><td>{k}</td><td>{e(v)}{unit}</td></tr>')
        add('Manufacturer', m.get('company'))
        add('Family', fam_name)
        add('Application', m.get('application'))
        add('Metallised', 'yes' if m.get('isMetallized') else None)
        add('Density', m.get('density'), ' kg/m³')
        add('Melting temperature', m.get('meltingTemp'), ' °C' + (f' ({m["meltingTempMethod"]})' if m.get('meltingTempMethod') else ''))
        add('Haze', m.get('haze'), ' %')
        add('Shrinkage MD / TD', f'{m["shrinkageMD"]} / {m["shrinkageTD"]} %' if m.get('shrinkageMD') is not None else None)
        add('Carbon footprint (GWP, estimate)', m.get('gwp'), ' kg CO₂e/kg')
        if m.get('foodContact') is not None:
            regs = ', '.join(m.get('foodContactRegulations') or [])
            add('Food contact', ('yes' if m['foodContact'] else 'no') + (f' — {regs}' if regs else ''))

        link = m.get('tdsLink') or ''
        src = ''
        if link and not link.startswith('https://') and not link.startswith('http://'): link = ''
        if link: src += f'<p><a href="{e(link)}" rel="nofollow noopener" target="_blank">Manufacturer document / page</a></p>'
        if m.get('tdsLinkNote'): src += f'<p class="src">{e(m["tdsLinkNote"])}</p>'
        if m.get('tdsSource'): src += f'<p class="src">{e(m["tdsSource"])}</p>'

        others = [q for q in by_fam[fam] if q is not p and q['index']][:8]
        rel = ''.join(f'<li><a href="{q["slug"]}.html">{e(q["m"]["name"])}</a> — {e(q["m"].get("company") or "")}</li>' for q in others)

        jsonld = {'@context': 'https://schema.org', '@type': 'Dataset', 'name': f'{m["name"]} barrier properties',
                  'description': desc, 'url': f'{SITE}/materials/{p["slug"]}.html',
                  'creator': {'@type': 'Person', 'name': 'Lorenzo Venturelli', 'url': f'{SITE}/about.html'},
                  'isAccessibleForFree': True, 'dateModified': TODAY,
                  'variableMeasured': [v for v, k in (('WVTR', 'wvtrValues'), ('OTR', 'otrValues'), ('CO2TR', 'co2Values')) if m[k]]}
        out = head(title, desc, f'materials/{p["slug"]}.html', p['index'], jsonld)
        out += (f'<div class="crumbs"><a href="../">Home</a> › <a href="./">Materials</a> › '
                f'<a href="{fam_slug(fam)}.html">{e(fam)}</a></div>\n'
                f'<h1>{e(m["name"])}</h1>\n<p class="lead">{e(fam_name)} from {e(company)}'
                + (f'. {e(hl)}.' if hl else '.') + '</p>\n'
                f'<p>{badges}</p>\n'
                f'<a class="cta" href="{calc_link(m)}">Use this material in the laminate calculator →</a>\n')
        out += value_table('wvtr', m['wvtrValues'], m.get('testMethodWVTR'))
        out += value_table('otr', m['otrValues'], m.get('testMethodOTR'))
        out += value_table('co2', m['co2Values'], m.get('testMethodCO2'))
        out += AD if p['index'] else ''
        if props: out += '<h2>Material data</h2>\n<table class="props"><tbody>' + ''.join(props) + '</tbody></table>\n'
        out += '<h2>Source</h2>\n' + (src or '<p class="src">No source recorded.</p>') + '\n'
        out += ('<p class="src">Transmission rates depend on thickness, temperature and humidity: compare values only at the same '
                'conditions. See <a href="../guides/wvtr-otr-units-conversion.html">units and normalisation</a> and '
                '<a href="../guides/arrhenius-barrier-temperature.html">temperature effects</a>. '
                'Spotted an error? Write to <a href="mailto:wvtrotrcalculator@gmail.com">wvtrotrcalculator@gmail.com</a>.</p>\n')
        if rel: out += f'<h2>Other {e(fam)} materials</h2>\n<ul>{rel}</ul>\n'
        out += FOOT
        open(f'materials/{p["slug"]}.html', 'w', encoding='utf-8').write(out)

    # ── family pages ──────────────────────────────────────────────
    fams = sorted(by_fam, key=lambda f: (f == 'Other', -len(by_fam[f]), f))
    for fam in fams:
        name, intro = FAMILY_INFO.get(fam, (fam, ''))
        lst = by_fam[fam]
        n_idx = sum(p['index'] for p in lst)
        desc = f'{len(lst)} {fam} films and materials with WVTR and OTR values, test conditions and source datasheets. {intro}'[:300]
        rows = ''.join(
            f'<tr><td><a href="{p["slug"]}.html">{e(p["m"]["name"])}</a></td><td>{e(p["m"].get("company") or "")}</td>'
            f'<td>{num(p["m"]["wvtrValues"][0]["value"]) if p["m"]["wvtrValues"] else "—"}</td>'
            f'<td>{num(p["m"]["otrValues"][0]["value"]) if p["m"]["otrValues"] else "—"}</td></tr>' for p in lst)
        out = head(f'{name}: WVTR & OTR of {len(lst)} materials | WVTR/OTR Calculator', desc, f'materials/{fam_slug(fam)}.html', n_idx > 0)
        out += (f'<div class="crumbs"><a href="../">Home</a> › <a href="./">Materials</a> › {e(fam)}</div>\n'
                f'<h1>{e(name)}</h1>\n<p class="lead">{e(intro)}</p>\n'
                '<p class="src">First listed value shown; open a material for all conditions (thickness, temperature, RH). '
                f'WVTR in {UNITS["wvtr"]}, OTR in {UNITS["otr"]}.</p>\n'
                '<table><thead><tr><th>Material</th><th>Manufacturer</th><th>WVTR</th><th>OTR</th></tr></thead>'
                f'<tbody>{rows}</tbody></table>\n' + AD +
                '<a class="cta" href="../#/calc">Build a laminate with these materials →</a>\n' + FOOT)
        open(f'materials/{fam_slug(fam)}.html', 'w', encoding='utf-8').write(out)

    # ── index ─────────────────────────────────────────────────────
    cards = ''.join(f'<a class="card" href="{fam_slug(f)}.html"><h2>{e(FAMILY_INFO.get(f, (f,))[0])}</h2>'
                    f'<p>{len(by_fam[f])} materials. {e(FAMILY_INFO.get(f, ("", ""))[1])}</p></a>\n' for f in fams)
    out = head('Barrier film database: WVTR & OTR of packaging materials | WVTR/OTR Calculator',
               f'Free database of {len(pages)} packaging and barrier materials (PET, PP, PE, EVOH, PA, PVDC…) with WVTR, OTR, test '
               'conditions and source datasheets, linked to a multilayer barrier calculator.', 'materials/')
    out += ('<div class="crumbs"><a href="../">Home</a> › Materials</div>\n<h1>Barrier materials database</h1>\n'
            f'<p class="lead">{len(pages)} films and materials with their water vapour and oxygen transmission rates, test '
            'conditions and the public document each value comes from. Every value states whether it was checked against '
            'the manufacturer\'s datasheet.</p>\n<div class="cards">\n' + cards + '</div>\n' + FOOT)
    open('materials/index.html', 'w', encoding='utf-8').write(out)

    # ── sitemap: keep hand-made URLs, replace material URLs ───────
    ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    keep = []
    if os.path.exists('sitemap.xml'):
        for u in ET.parse('sitemap.xml').getroot().findall(f'{{{ns}}}url'):
            loc = u.findtext(f'{{{ns}}}loc')
            if '/materials/' not in loc:
                keep.append((loc, u.findtext(f'{{{ns}}}lastmod') or TODAY, u.findtext(f'{{{ns}}}priority') or '0.5'))
    mat_urls = [(f'{SITE}/materials/', TODAY, '0.8')]
    mat_urls += [(f'{SITE}/materials/{fam_slug(f)}.html', TODAY, '0.7') for f in fams if any(p['index'] for p in by_fam[f])]
    mat_urls += [(f'{SITE}/materials/{p["slug"]}.html', TODAY, '0.6') for p in pages if p['index']]
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', f'<urlset xmlns="{ns}">']
    lines += [f'  <url><loc>{e(l)}</loc><lastmod>{d}</lastmod><priority>{pr}</priority></url>' for l, d, pr in keep + mat_urls]
    lines.append('</urlset>')
    open('sitemap.xml', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')

    n_idx = sum(p['index'] for p in pages)
    print(f'built {len(pages)} material pages ({n_idx} indexable, {len(pages) - n_idx} noindex), '
          f'{len(fams)} family pages, index; sitemap has {len(keep) + len(mat_urls)} URLs')


if __name__ == '__main__':
    main()
