"""Small flat illustrations for the guide cards and article headers.
Each is an inline SVG (viewBox 320x170) drawn with the site palette."""

W = '#ffffff'
B1, B2, B3 = '#dbeafe', '#93c5fd', '#2563eb'   # blues
WATER, O2 = '#0ea5e9', '#ef4444'
INK, MUTED = '#0f172a', '#64748b'


def _svg(body, bg):
    return (f'<svg viewBox="0 0 320 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true" '
            f'preserveAspectRatio="xMidYMid meet"><rect width="320" height="170" fill="{bg}"/>{body}</svg>')


def dots(pts, c, r=5):
    return ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>' for x, y in pts)


ART = {
    # layers of a laminate with water crossing them
    'wvtr-multilayer-calculation.html': _svg(
        '<rect x="70" y="40" width="180" height="22" rx="4" fill="#bfdbfe"/>'
        '<rect x="70" y="64" width="180" height="10" rx="3" fill="#94a3b8"/>'
        '<rect x="70" y="76" width="180" height="34" rx="4" fill="#bbf7d0"/>'
        '<rect x="70" y="112" width="180" height="16" rx="4" fill="#fde68a"/>'
        + dots([(40, 30), (52, 52), (34, 70), (110, 51), (170, 92), (220, 120), (276, 150), (290, 128)], WATER)
        + '<text x="258" y="56" font-size="11" fill="' + MUTED + '" font-family="sans-serif">PET</text>'
          '<text x="258" y="97" font-size="11" fill="' + MUTED + '" font-family="sans-serif">PE</text>', '#eff6ff'),
    # unit conversion
    'wvtr-otr-units-conversion.html': _svg(
        '<rect x="30" y="50" width="110" height="70" rx="12" fill="#fff" stroke="#93c5fd" stroke-width="2"/>'
        '<text x="85" y="92" text-anchor="middle" font-size="16" font-weight="700" fill="' + B3 + '" font-family="sans-serif">g/m²·d</text>'
        '<rect x="180" y="50" width="110" height="70" rx="12" fill="#fff" stroke="#93c5fd" stroke-width="2"/>'
        '<text x="235" y="92" text-anchor="middle" font-size="14" font-weight="700" fill="' + B3 + '" font-family="sans-serif">g/100in²·d</text>'
        '<path d="M146 76 h26 m-8 -7 l8 7 -8 7" stroke="' + INK + '" stroke-width="3" fill="none" stroke-linecap="round"/>'
        '<path d="M174 98 h-26 m8 -7 l-8 7 8 7" stroke="' + MUTED + '" stroke-width="3" fill="none" stroke-linecap="round"/>'
        '<text x="160" y="146" text-anchor="middle" font-size="12" fill="' + MUTED + '" font-family="sans-serif">× 15.5</text>', '#eff6ff'),
    # permeation cell
    'barrier-test-methods.html': _svg(
        '<rect x="90" y="28" width="140" height="48" rx="8" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="2"/>'
        '<rect x="80" y="76" width="160" height="8" rx="2" fill="' + B3 + '"/>'
        '<rect x="90" y="84" width="140" height="48" rx="8" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2"/>'
        + dots([(120, 50), (150, 42), (180, 58), (205, 46), (160, 104), (196, 112)], WATER)
        + '<circle cx="268" cy="108" r="22" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/>'
          '<path d="M268 108 l10 -10" stroke="' + O2 + '" stroke-width="3" stroke-linecap="round"/>'
          '<path d="M230 108 h16" stroke="#94a3b8" stroke-width="3"/>'
          '<text x="160" y="155" text-anchor="middle" font-size="11" fill="' + MUTED + '" font-family="sans-serif">wet side · film · sensor</text>', '#f0f9ff'),
    # two standards side by side
    'convert-wvtr-otr-between-test-standards.html': _svg(
        '<rect x="28" y="36" width="104" height="96" rx="12" fill="#fff" stroke="#c7d2fe" stroke-width="2"/>'
        '<text x="80" y="62" text-anchor="middle" font-size="12" font-weight="700" fill="#4338ca" font-family="sans-serif">ASTM F1249</text>'
        '<text x="80" y="98" text-anchor="middle" font-size="22" font-weight="800" fill="' + INK + '" font-family="sans-serif">5.0</text>'
        '<text x="80" y="118" text-anchor="middle" font-size="10" fill="' + MUTED + '" font-family="sans-serif">38 °C · 90 %</text>'
        '<rect x="188" y="36" width="104" height="96" rx="12" fill="#fff" stroke="#c7d2fe" stroke-width="2"/>'
        '<text x="240" y="62" text-anchor="middle" font-size="12" font-weight="700" fill="#4338ca" font-family="sans-serif">ISO 15106</text>'
        '<text x="240" y="98" text-anchor="middle" font-size="22" font-weight="800" fill="' + INK + '" font-family="sans-serif">1.4</text>'
        '<text x="240" y="118" text-anchor="middle" font-size="10" fill="' + MUTED + '" font-family="sans-serif">23 °C · 85 %</text>'
        '<path d="M140 84 h38 m-9 -8 l9 8 -9 8" stroke="#4338ca" stroke-width="3" fill="none" stroke-linecap="round"/>', '#eef2ff'),
    # Arrhenius curve + thermometer
    'arrhenius-barrier-temperature.html': _svg(
        '<path d="M40 140 H280 M40 140 V30" stroke="#cbd5e1" stroke-width="2"/>'
        '<path d="M44 134 C120 130 180 110 220 80 S265 38 276 30" stroke="#f97316" stroke-width="4" fill="none" stroke-linecap="round"/>'
        + dots([(90, 129), (150, 117), (210, 88), (262, 42)], '#f97316', 5)
        + '<rect x="66" y="34" width="14" height="70" rx="7" fill="#fff" stroke="' + INK + '" stroke-width="2"/>'
          '<rect x="70" y="58" width="6" height="44" rx="3" fill="' + O2 + '"/><circle cx="73" cy="108" r="11" fill="' + O2 + '"/>'
          '<text x="282" y="156" text-anchor="end" font-size="11" fill="' + MUTED + '" font-family="sans-serif">temperature →</text>', '#fff7ed'),
    # EVOH: drop + rising OTR curve
    'evoh-humidity-barrier.html': _svg(
        '<path d="M80 34 C80 34 50 74 50 96 a30 30 0 0 0 60 0 C110 74 80 34 80 34z" fill="' + WATER + '" opacity=".85"/>'
        '<path d="M150 140 H290 M150 140 V40" stroke="#cbd5e1" stroke-width="2"/>'
        '<path d="M154 132 H220 C250 130 262 100 282 44" stroke="' + O2 + '" stroke-width="4" fill="none" stroke-linecap="round"/>'
        '<text x="286" y="156" text-anchor="end" font-size="11" fill="' + MUTED + '" font-family="sans-serif">% RH →</text>'
        '<text x="158" y="36" font-size="11" fill="' + MUTED + '" font-family="sans-serif">OTR</text>', '#f0f9ff'),
    # metallised film
    'metallised-and-oxide-coated-films.html': _svg(
        '<defs><linearGradient id="al" x1="0" x2="1"><stop offset="0" stop-color="#cbd5e1"/><stop offset=".5" stop-color="#f8fafc"/><stop offset="1" stop-color="#94a3b8"/></linearGradient></defs>'
        '<rect x="50" y="78" width="220" height="40" rx="4" fill="#bfdbfe"/>'
        '<rect x="50" y="70" width="220" height="8" rx="2" fill="url(#al)" stroke="#94a3b8"/>'
        + dots([(80, 40), (120, 52), (170, 36), (220, 50), (250, 40)], WATER)
        + '<circle cx="190" cy="98" r="5" fill="' + WATER + '"/>'
          '<path d="M190 60 v18" stroke="' + WATER + '" stroke-width="2" stroke-dasharray="3 3"/>'
          '<text x="160" y="146" text-anchor="middle" font-size="11" fill="' + MUTED + '" font-family="sans-serif">30–50 nm of aluminium</text>', '#f8fafc'),
    # solar module
    'barrier-films-perovskite-solar-cells.html': _svg(
        '<circle cx="262" cy="40" r="18" fill="#facc15"/>'
        '<g transform="translate(60 54) skewX(-12)">'
        + ''.join(f'<rect x="{x * 44}" y="{y * 32}" width="40" height="28" rx="3" fill="#1e3a8a"/>' for x in range(4) for y in range(3))
        + '</g><rect x="40" y="152" width="200" height="5" rx="2" fill="#94a3b8"/>', '#fefce8'),
    # blister
    'pharmaceutical-blister-mvtr.html': _svg(
        '<rect x="50" y="34" width="220" height="102" rx="14" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="2"/>'
        + ''.join(f'<ellipse cx="{90 + c * 70}" cy="{64 + r * 44}" rx="24" ry="15" fill="#fff" stroke="#94a3b8" stroke-width="2"/>'
                  f'<ellipse cx="{90 + c * 70}" cy="{64 + r * 44}" rx="13" ry="8" fill="{"#f472b6" if (r + c) % 2 else "#a78bfa"}"/>'
                  for r in range(2) for c in range(3)), '#fdf4ff'),
    # package + clock
    'shelf-life-from-barrier.html': _svg(
        '<path d="M60 50 h110 l10 90 h-130z" fill="#fde68a" stroke="#f59e0b" stroke-width="2"/>'
        '<rect x="60" y="40" width="110" height="14" rx="3" fill="#f59e0b"/>'
        '<circle cx="236" cy="92" r="40" fill="#fff" stroke="' + INK + '" stroke-width="3"/>'
        '<path d="M236 92 V66 M236 92 l18 10" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
        + dots([(48, 70), (40, 100), (190, 60)], WATER, 4) + dots([(190, 128)], O2, 4), '#fffbeb'),
    # recycling label
    'ppwr-labelling.html': _svg(
        '<rect x="70" y="30" width="180" height="112" rx="14" fill="#fff" stroke="#86efac" stroke-width="2"/>'
        '<g transform="translate(118 86)" fill="none" stroke="#16a34a" stroke-width="6" stroke-linecap="round">'
        '<path d="M-22 10 L-8 -16"/><path d="M8 -16 L22 10"/><path d="M14 22 H-14"/></g>'
        '<path d="M110 66 l-6 -6 M128 60 l6 -6" stroke="#16a34a" stroke-width="4"/>'
        '<text x="196" y="82" text-anchor="middle" font-size="18" font-weight="800" fill="#166534" font-family="sans-serif">PP 05</text>'
        '<text x="196" y="104" text-anchor="middle" font-size="11" fill="' + MUTED + '" font-family="sans-serif">EU 2025/40</text>', '#f0fdf4'),
    # book / glossary
    'barrier-glossary.html': _svg(
        '<path d="M160 44 C130 30 90 32 64 40 V136 C90 128 130 126 160 140z" fill="#fff" stroke="' + B3 + '" stroke-width="2.5"/>'
        '<path d="M160 44 C190 30 230 32 256 40 V136 C230 128 190 126 160 140z" fill="#fff" stroke="' + B3 + '" stroke-width="2.5"/>'
        + ''.join(f'<path d="M78 {60 + i * 14} H146" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>'
                  f'<path d="M174 {60 + i * 14} H242" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>' for i in range(5))
        + '<text x="112" y="58" text-anchor="middle" font-size="12" font-weight="800" fill="' + B3 + '" font-family="sans-serif">WVTR</text>', '#eff6ff'),
    # spool soaking up water
    '3d-printing-filament-moisture.html': _svg(
        '<circle cx="150" cy="88" r="56" fill="#bfdbfe"/>'
        + ''.join(f'<circle cx="150" cy="88" r="{r}" fill="none" stroke="#93c5fd" stroke-width="2"/>' for r in (28, 36, 44, 52))
        + '<circle cx="150" cy="88" r="20" fill="#1e3a8a"/><circle cx="150" cy="88" r="7" fill="#eff6ff"/>'
          '<path d="M206 88 C230 88 238 110 262 112" stroke="#60a5fa" stroke-width="5" fill="none" stroke-linecap="round"/>'
        + dots([(70, 40), (60, 76), (84, 120), (236, 46), (250, 70), (228, 140)], WATER, 6), '#f0f9ff'),
    # filament dryer
    'drying-3d-printing-filament.html': _svg(
        '<rect x="70" y="36" width="180" height="110" rx="16" fill="#fff" stroke="#f97316" stroke-width="3"/>'
        '<circle cx="140" cy="92" r="36" fill="#fed7aa"/><circle cx="140" cy="92" r="14" fill="#9a3412"/>'
        '<rect x="196" y="58" width="40" height="22" rx="5" fill="#0f172a"/>'
        '<text x="216" y="74" text-anchor="middle" font-size="13" font-weight="700" fill="#fb923c" font-family="monospace">55°</text>'
        + ''.join(f'<path d="M{x} 30 c-6 -8 6 -12 0 -20" stroke="#f97316" stroke-width="3" fill="none" stroke-linecap="round"/>' for x in (110, 140, 170))
        + dots([(100, 20), (182, 16)], WATER, 4), '#fff7ed'),
    # desiccant sachet + hygrometer
    'desiccant-for-filament-storage.html': _svg(
        '<rect x="62" y="40" width="90" height="100" rx="10" fill="#fff" stroke="#94a3b8" stroke-width="2.5"/>'
        + dots([(84, 76), (106, 72), (128, 80), (92, 100), (116, 96), (134, 106), (86, 124), (110, 122), (132, 128)], '#38bdf8', 6)
        + '<text x="107" y="56" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b" font-family="sans-serif">SILICA GEL</text>'
          '<circle cx="226" cy="88" r="44" fill="#fff" stroke="#0f172a" stroke-width="3"/>'
          '<path d="M196 104 A34 34 0 1 1 256 104" stroke="#e2e8f0" stroke-width="8" fill="none"/>'
          '<path d="M196 104 A34 34 0 0 1 204 64" stroke="#22c55e" stroke-width="8" fill="none"/>'
          '<text x="226" y="96" text-anchor="middle" font-size="18" font-weight="800" fill="#0f172a" font-family="sans-serif">18%</text>', '#ecfeff'),
    # three bags side by side
    'filament-storage-bags-wvtr.html': _svg(
        '<path d="M40 44h70v100H40z" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2"/>'
        '<path d="M125 44h70v100h-70z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2.5"/>'
        '<path d="M210 44h70v100h-70z" fill="#f8fafc" stroke="#475569" stroke-width="4"/><path d="M210 52h70" stroke="#475569" stroke-width="3"/>'
        + dots([(30, 70), (60, 90), (80, 112), (92, 76), (118, 96), (150, 110), (204, 80)], WATER, 5)
        + '<text x="75" y="160" text-anchor="middle" font-size="11" fill="#64748b" font-family="sans-serif">PE</text>'
          '<text x="160" y="160" text-anchor="middle" font-size="11" fill="#64748b" font-family="sans-serif">mylar</text>'
          '<text x="245" y="160" text-anchor="middle" font-size="11" fill="#64748b" font-family="sans-serif">foil</text>', '#f8fafc'),
}


def art(slug):
    return ART.get(slug, _svg('', '#eff6ff'))
