"""Top bar shared by the static pages: same look and tabs as the app header.

header(root, active) — root: path back to the site root ('../' or '');
active: 'guides', 'database' or None.
"""

TABS = [  # (id, label, app route)
    ('home', 'Home', ''),
    ('calculator', 'Calculator', '#/calc'),
    ('food', 'Food', '#/shelflife'),
    ('biomedical', 'Biomedical', '#/pharma-mvtr'),
    ('photovoltaic', 'Photovoltaic', '#/pv-lifetime'),
    ('print3d', '3D Printing', '#/print3d'),
    ('database', 'Database', '#/materials'),
]

DROP = '<path d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0z"/>'


def header(root='../', active=None):
    tabs = []
    for tid, label, route in TABS:
        cls = 'nav-tab' + (' home' if tid == 'home' else '') + (' active' if tid == active else '')
        cur = ' aria-current="page"' if tid == active else ''
        tabs.append(f'<a class="{cls}" href="{root or "./"}{route}"{cur}>{label}</a>')
    g_cls = 'nav-tab' + (' active' if active == 'guides' else '')
    g_cur = ' aria-current="page"' if active == 'guides' else ''
    tabs.append(f'<a class="{g_cls}" href="{root}guides/"{g_cur}>Guides</a>')
    return f'''<link rel="stylesheet" href="{root}css/site-header.css">
<header class="app-hdr">
  <div class="hdr-top">
    <a class="brand" href="{root or './'}" aria-label="WVTR/OTR Calculator home">
      <span class="brand-logo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">{DROP}</svg></span>
      <span><span class="brand-name">WVTR/OTR Calculator</span><span class="brand-sub">Barrier · shelf life · PPWR</span></span>
    </a>
    <div class="mode-switch">
      <span class="mode-switch-label" id="hdr-mode-label">Permeability type</span>
      <div class="mode-toggle" role="group" aria-labelledby="hdr-mode-label">
        <button type="button" data-mode="wvtr" aria-pressed="true" title="Water Vapour Transmission Rate (g/m²·day)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">{DROP}</svg>WVTR</button>
        <button type="button" data-mode="otr" aria-pressed="false" title="Oxygen Transmission Rate (cc/m²·day)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="4 3"/></svg>OTR</button>
      </div>
    </div>
  </div>
  <nav class="nav-tabs" aria-label="Main">{''.join(tabs)}</nav>
</header>
<script src="{root}js/site-header.js" defer></script>'''
