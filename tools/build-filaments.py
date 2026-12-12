#!/usr/bin/env python3
"""Builds filaments/index.html: 3D-printing filament moisture data + storage bags.
Source: data/filaments-3d.json (values transcribed from manufacturer TDS).
Run from the site root:  python3 tools/build-filaments.py"""
import html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from site_header import header

SITE = 'https://wvtr-otr-calculator.com'
DATE = '2026-12-12'
e = lambda s: html.escape('' if s is None else str(s), quote=True)

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
os.chdir(root)
data = json.load(open('data/filaments-3d.json', encoding='utf-8'))
fils, bags = data['filaments'], data['storageBags']


def family(m):
    m = (m or '').upper()
    if 'SUPPORT' in m:
        return 'Support'
    for key, fam in (('PPS', 'PPS'), ('PPA', 'PA / nylon'), ('PA', 'PA / nylon'), ('NYLON', 'PA / nylon'),
                     ('TPU', 'TPU'), ('PVA', 'PVA / PVB'), ('PVB', 'PVA / PVB'), ('PC', 'PC and blends'),
                     ('ASA', 'ABS / ASA'), ('ABS', 'ABS / ASA'), ('PETG', 'PETG / PET'), ('PET', 'PETG / PET'),
                     ('COPOLYESTER', 'PETG / PET'), ('PLA', 'PLA'), ('PP', 'PP')):
        if key in m:
            return fam
    return 'Other'


def num(v):
    return '' if v is None or v == '' else e(v)


def link(u, t):
    return f'<a href="{e(u)}" rel="nofollow noopener" target="_blank">{t}</a>' if u else ''


ST = {'verified_from_source': ('ok', 'Checked'), 'to_verify': ('warn', 'To verify'), 'no_data': ('na', 'No data')}

rows = []
for f in fils:
    fam = family(f['material'])
    cls, lab = ST.get(f['status'], ('na', f['status']))
    w = f['waterAbsorptionPct']
    src = f['tdsUrl'] or f['valuesSourceUrl']
    srclab = 'TDS' if f['tdsUrl'] else 'Source'
    extra = '' if not f['valuesSourceUrl'] or f['valuesSourceUrl'] == f['tdsUrl'] else ' · ' + link(f['valuesSourceUrl'], 'values')
    note = f' <span class="fnote">{e(f["note"])}</span>' if f.get('note') else ''
    rows.append(
        f'<tr data-fam="{e(fam)}" data-w="{"" if w is None else w}">'
        f'<td>{e(f["brand"])}</td><td><strong>{e(f["product"])}</strong>{note}</td><td>{e(f["material"])}</td>'
        f'<td class="n">{num(w)}</td><td class="c">{e(f["waterAbsorptionConditions"])}</td>'
        f'<td>{e(f["drying"])}</td><td class="n">{num(f["density_g_cm3"])}</td><td class="n">{num(f["hdt045_C"])}</td>'
        f'<td>{link(src, srclab)}{extra}</td><td><span class="badge {cls}">{lab}</span></td></tr>')

fams = sorted({family(f['material']) for f in fils})
brands = sorted({f['brand'] for f in fils})
n_w = sum(f['waterAbsorptionPct'] is not None for f in fils)

bag_rows = ''.join(
    f'<tr><td>{e(b["brand"])}</td><td><strong>{e(b["product"])}</strong></td><td>{e(b["construction"])}</td>'
    f'<td>{e(b["thickness"])}</td><td>{e(b["wvtr"]) or "not published"}</td><td class="n">{num(b["wvtr_g_m2_day"])}</td>'
    f'<td class="c">{e(b["wvtrConditions"])}</td><td>{link(b["tdsUrl"], "Datasheet")}</td>'
    f'<td><span class="badge {ST.get(b["status"], ("na", ""))[0]}">{ST.get(b["status"], ("na", b["status"]))[1]}</span></td></tr>'
    for b in bags)

title = '3D printing filaments: moisture absorption, drying and storage bags'
desc = (f'Water absorption, drying conditions, density and HDT of {len(fils)} FDM filaments (PLA, PETG, ABS, ASA, PC, TPU, '
        'nylon, PPS) with links to each technical data sheet, plus the water vapour barrier of filament storage bags.')
ld = {"@context": "https://schema.org", "@type": "Dataset", "name": title, "description": desc,
      "url": f"{SITE}/filaments/", "creator": {"@type": "Person", "name": "Lorenzo Venturelli"},
      "dateModified": DATE, "isAccessibleForFree": True,
      "variableMeasured": ["water absorption (%)", "drying temperature and time", "density", "heat deflection temperature"]}

page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} — WVTR/OTR Calculator</title>
<meta name="description" content="{e(desc)}">
<meta name="author" content="Lorenzo Venturelli">
<link rel="canonical" href="{SITE}/filaments/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="WVTR/OTR Calculator">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/filaments/">
<link rel="icon" href="../favicon.ico">
<link rel="stylesheet" href="../guides/guides.css">
<style>
main.wide{{max-width:1180px}}
.fbar{{display:flex;flex-wrap:wrap;gap:.6rem;margin:1rem 0}}
.fbar input,.fbar select{{font:inherit;font-size:.9rem;padding:.45rem .6rem;border:1px solid var(--border);border-radius:8px;background:#fff}}
.fbar input{{flex:1 1 220px}}
.twrap{{overflow-x:auto;border:1px solid var(--border);border-radius:10px}}
.twrap table{{margin:0;font-size:.85rem;min-width:980px}}
.twrap th{{position:sticky;top:0;cursor:pointer;white-space:nowrap;user-select:none}}
.twrap th[data-k]:after{{content:" ↕";color:#94a3b8;font-weight:400}}
td.n{{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}}
td.c,.fnote{{color:var(--muted);font-size:.8rem}}
.fnote{{display:block;font-weight:400}}
.badge{{display:inline-block;font-size:.72rem;font-weight:700;padding:.1rem .5rem;border-radius:999px;white-space:nowrap}}
.ok{{background:#dcfce7;color:#166534}}.warn{{background:#fef3c7;color:#92400e}}.na{{background:#f1f5f9;color:#475569}}
.count{{font-size:.85rem;color:var(--muted)}}
.note-box{{background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:.8rem 1rem;font-size:.92rem}}
</style>
<script src="../js/analytics.js"></script>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
{header('../', 'database')}
<main class="wide">
<div class="crumbs"><a href="../">Home</a> › <a href="../materials/">Database</a> › 3D printing filaments</div>
<h1>3D printing filaments: moisture absorption and storage</h1>
<p class="meta">By Lorenzo Venturelli · Updated 12 December 2026</p>
<p class="lead">How much water each FDM filament takes up, how the manufacturer says to dry it, and a link to every technical data sheet. {len(fils)} filaments from {len(brands)} brands; {n_w} of them publish a single absorption figure.</p>

<div class="note-box"><strong>Compare within one brand, not across brands.</strong> Each manufacturer measures water uptake differently: Bambu Lab reports saturation at 25 °C / 55 % RH, Polymaker an equilibrium value from a 23 °C / 70 % RH curve, Prusament the uptake after 24 h and 7 days at the room humidity of the test. The conditions column says which one applies. Read more in the <a href="../guides/3d-printing-filament-moisture.html">guide on filament moisture and storage bags</a>.</div>

<div class="fbar" role="search">
  <input id="q" type="search" placeholder="Search brand, product or material…" aria-label="Search filaments">
  <select id="fam" aria-label="Material family"><option value="">All materials</option>{''.join(f'<option>{e(x)}</option>' for x in fams)}</select>
  <select id="br" aria-label="Brand"><option value="">All brands</option>{''.join(f'<option>{e(x)}</option>' for x in brands)}</select>
  <label class="count"><input type="checkbox" id="onlyw"> only with absorption value</label>
</div>
<p class="count" id="cnt"></p>
<div class="twrap"><table id="ft">
<thead><tr><th data-k="0">Brand</th><th data-k="1">Product</th><th data-k="2">Material</th><th data-k="3" data-num="1">Water abs. (%)</th><th>Conditions</th><th>Drying</th><th data-k="6" data-num="1">Density (g/cm³)</th><th data-k="7" data-num="1">HDT 0.45 MPa (°C)</th><th>Data sheet</th><th data-k="9">Status</th></tr></thead>
<tbody>
{''.join(rows)}
</tbody></table></div>
<p class="count">“Checked” means the value was read on the linked document. Some links are copies of the manufacturer’s data sheet hosted by a reseller; the note under the product name says so. “To verify”: the link or the value still needs a check against the manufacturer’s own page.</p>

<h2>Filament storage bags</h2>
<p>A vacuum bag keeps a dried spool dry only as long as its walls block water vapour. Consumer filament bags rarely publish a WVTR; aluminium-foil moisture barrier bags made for electronics do.</p>
<div class="twrap"><table style="min-width:900px">
<thead><tr><th>Brand</th><th>Product</th><th>Construction</th><th>Thickness</th><th>WVTR as declared</th><th>WVTR (g/m²·day)</th><th>Conditions</th><th>Data sheet</th><th>Status</th></tr></thead>
<tbody>{bag_rows}</tbody></table></div>
<p>To estimate how fast water gets into a bag of your own construction, build the film in the <a href="../#/calc">laminate calculator</a> and convert it to your storage temperature with the <a href="../#/arrhenius">Arrhenius predictor</a>.</p>

<h2>Sources and corrections</h2>
<p class="refs">Values are transcribed from manufacturer technical data sheets and the Bambu Lab filament guide; they are typical values, not specifications. Found a newer data sheet or an error? Write via the <a href="../about.html">about page</a>.</p>
</main>
<footer>
  <a href="../">Calculator</a><a href="../materials/">Materials</a><a href="../guides/">Guides</a><a href="../about.html">About</a><a href="../privacy.html">Privacy</a><a href="../sources.html">Data sources</a>
  <div>© 2026 WVTR/OTR Calculator · Lorenzo Venturelli · Values from public data sheets; check the linked document before relying on a number.</div>
</footer>
<script>
(function(){{
  var tb=document.querySelector('#ft tbody'),rows=[].slice.call(tb.rows),q=document.getElementById('q'),
      fam=document.getElementById('fam'),br=document.getElementById('br'),ow=document.getElementById('onlyw'),cnt=document.getElementById('cnt');
  function apply(){{
    var s=q.value.trim().toLowerCase(),n=0;
    rows.forEach(function(r){{
      var ok=(!s||r.textContent.toLowerCase().indexOf(s)>=0)&&(!fam.value||r.dataset.fam===fam.value)&&
             (!br.value||r.cells[0].textContent===br.value)&&(!ow.checked||r.dataset.w!=='');
      r.hidden=!ok; if(ok)n++;
    }});
    cnt.textContent=n+' of '+rows.length+' filaments';
  }}
  [q,fam,br,ow].forEach(function(el){{el.addEventListener('input',apply);el.addEventListener('change',apply);}});
  var dir={{}};
  document.querySelectorAll('#ft th[data-k]').forEach(function(th){{
    th.addEventListener('click',function(){{
      var k=+th.dataset.k,isn=th.dataset.num,d=dir[k]=-(dir[k]||-1);
      rows.sort(function(a,b){{
        var x=a.cells[k].textContent.trim(),y=b.cells[k].textContent.trim();
        if(isn){{x=parseFloat(x);y=parseFloat(y);if(isNaN(x))return 1;if(isNaN(y))return -1;return (x-y)*d;}}
        return x.localeCompare(y)*d;
      }});
      rows.forEach(function(r){{tb.appendChild(r);}});
    }});
  }});
  apply();
}})();
</script>
</body>
</html>
'''
os.makedirs('filaments', exist_ok=True)
open('filaments/index.html', 'w', encoding='utf-8').write(page)
print('built filaments/index.html:', len(fils), 'filaments,', len(bags), 'bags')
