// ====================================================================
// print3d.js — 3D printing: filament and storage-bag databases
// (Database tab) and the Filament Storage page (3D Printing tab).
// Data: data/filaments-3d.json, values transcribed from manufacturer TDS.
// ====================================================================
(function () {
  'use strict';

  var DATA = null, LOADING = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function byId(id) { return document.getElementById(id); }
  function load() {
    if (DATA) return Promise.resolve(DATA);
    if (!LOADING) LOADING = fetch('data/filaments-3d.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { DATA = d; return d; })
      .catch(function (e) { LOADING = null; throw e; });
    return LOADING;
  }

  function family(m) {
    m = (m || '').toUpperCase();
    if (/SUPPORT/.test(m)) return 'Support';
    var map = [[/\bPPS\b/, 'PPS'], [/\bPPA\b|\bPA\d*\b|NYLON/, 'PA / nylon'], [/\bTPU\b/, 'TPU'], [/\bPVA\b|\bPVB\b/, 'PVA / PVB'],
      [/\bPC\b/, 'PC and blends'], [/\bASA\b|\bABS\b/, 'ABS / ASA'], [/\bPETG?\b|COPOLYESTER/, 'PETG / PET'], [/\bPLA\b/, 'PLA'], [/\bPP\b/, 'PP']];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(m)) return map[i][1];
    return 'Other';
  }
  function safe(u) { return /^https:\/\//i.test(u || '') ? u : ''; }
  function link(u, t) { u = safe(u); return u ? '<a href="' + esc(u) + '" target="_blank" rel="nofollow noopener noreferrer" onclick="event.stopPropagation()" style="font-size:0.78rem;font-weight:500;color:var(--primary);text-decoration:none">' + t + ' ↗</a>' : '<div style="font-size:0.75rem;color:var(--text-light);font-style:italic">Not available</div>'; }
  function box(label, html) {
    return '<div style="background:var(--bg-secondary,#f8fafc);border-radius:6px;padding:7px 10px"><div style="font-size:0.68rem;color:var(--text-light);margin-bottom:2px">' + label + '</div>' +
      '<div style="font-size:0.8rem;font-weight:600">' + html + '</div></div>';
  }
  function section(title, boxes) {
    return '<div style="border-top:1px solid var(--border-light,#f1f5f9);margin-top:10px;padding-top:10px">' +
      '<div style="font-size:0.7rem;font-weight:600;color:var(--text-light);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">' + title + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px">' + boxes + '</div></div>';
  }
  function pill(label, v) {
    return v == null || v === ''
      ? '<span style="font-size:0.7rem;color:var(--text-light);background:var(--bg-secondary,#f8fafc);border:1px solid var(--border);border-radius:4px;padding:1px 7px;white-space:nowrap">' + label + ' -</span> '
      : '<span style="font-size:0.7rem;font-weight:600;color:var(--primary);background:var(--primary-light,#eff6ff);border:1px solid var(--primary-border,#bfdbfe);border-radius:4px;padding:1px 7px;white-space:nowrap">' + label + ' ' + esc(v) + '</span> ';
  }
  function statusBadge(s) {
    if (s === 'verified_from_source') return '<span class="badge-verified" title="Value read on the linked document">✓ TDS checked</span> ';
    if (s === 'to_verify') return '<span class="badge badge-yellow" style="font-size:0.65rem" title="The link or the value still needs a check against the manufacturer’s own page">To verify</span> ';
    return '<span class="badge" style="font-size:0.65rem;background:#f1f5f9;color:#475569">No data</span> ';
  }
  function hl(str, q) {
    var s = esc(str); if (!q) return s;
    return s.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark style="background:#fef08a;color:#713f12;padding:0 2px;border-radius:2px">$1</mark>');
  }
  function opts(list, allLabel) { return '<option value="">' + allLabel + '</option>' + list.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join(''); }
  function uniq(arr) { var o = {}; arr.forEach(function (x) { if (x) o[x] = 1; }); return Object.keys(o).sort(); }
  function loadingHTML(id) { return '<div id="' + id + '" style="padding:0.25rem 0"><div class="empty-state"><p>Loading…</p></div></div>'; }
  function failHTML(e) { return '<div class="card"><p>Could not load the data (' + esc(e.message) + '). Reload the page to try again.</p></div>'; }
  function selCompare(note) {
    return '<div style="font-size:0.75rem;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:0.55rem 0.75rem;margin-bottom:0.75rem;line-height:1.5">' + note + '</div>';
  }

  // ── Database › 3D Filaments ──────────────────────────────────────
  function filCard(f, q) {
    var fam = family(f.material);
    var w = f.waterAbsorptionPct;
    var src = safe(f.valuesSourceUrl) && f.valuesSourceUrl !== f.tdsUrl ? box('Values from', link(f.valuesSourceUrl, 'Source')) : '';
    return '<div class="material-item' + (f.status === 'verified_from_source' ? ' verified-item' : '') + '" onclick="this.classList.toggle(\'expanded\')">' +
      '<div class="mat-header"><div style="flex:1;min-width:0;overflow:hidden">' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
          '<h3 style="margin:0;font-size:0.9rem;font-weight:600">' + hl(f.product, q) + '</h3>' +
          '<span style="font-size:0.7rem;font-weight:400;color:var(--text-light)">[' + esc(fam) + ']</span>' +
          '<span style="font-size:0.7rem;color:var(--text-light)">- ' + hl(f.brand, q) + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px">' +
          pill('Water', w == null ? null : w + ' %') + pill('HDT', f.hdt045_C == null ? null : f.hdt045_C + ' °C') + statusBadge(f.status) +
        '</div></div>' +
        '<svg class="chevron" style="margin-left:8px;flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>' +
      '</div>' +
      '<div class="mat-body"><div class="mat-body-content">' +
        section('Moisture',
          box('Water absorption', w == null ? '<span style="font-weight:400;color:var(--text-light)">not stated as a number</span>' : esc(w) + ' %') +
          box('Test conditions', '<span style="font-weight:500">' + esc(f.waterAbsorptionConditions || '-') + '</span>') +
          box('Drying', esc(f.drying || '-')) +
          box('Storage', '<span style="font-weight:500">' + esc(f.storageRecommendation || '-') + '</span>')) +
        section('Physical properties',
          box('Material', esc(f.material)) +
          box('Density', f.density_g_cm3 == null ? '-' : esc(f.density_g_cm3) + ' g/cm³') +
          box('Glass transition', f.tg_C == null ? '-' : esc(f.tg_C) + ' °C') +
          box('HDT (0.45 MPa)', f.hdt045_C == null ? '-' : esc(f.hdt045_C) + ' °C')) +
        section('Source', box('Manufacturer', esc(f.brand)) + box('TDS', link(f.tdsUrl, 'View datasheet')) + src +
          (f.note ? box('Note', '<span style="font-weight:500">' + esc(f.note) + '</span>') : '')) +
      '</div></div></div>';
  }

  window.renderFilamentsDB = function () {
    return loadingHTML('fil-root');
  };
  window.wireFilamentsDB = function () {
    load().then(function (d) {
      var root = byId('fil-root'); if (!root) return;
      var F = d.filaments;
      root.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">' +
          '<div style="font-size:1rem;font-weight:600">3D printing filaments <span class="badge badge-blue">' + F.length + '</span>' +
          ' <a href="#/print3d" style="font-size:0.78rem;font-weight:600;margin-left:0.5rem;color:var(--primary);text-decoration:none">Filament storage →</a></div>' +
        '</div>' +
        selCompare('<strong>Compare within one brand.</strong> Bambu Lab reports saturation at 25 °C / 55 % RH, Polymaker an equilibrium value at 23 °C / 70 % RH, Prusament the uptake after 24 h and 7 days at room humidity. Open a card to see the test conditions.') +
        '<div class="card" style="margin-bottom:0.75rem">' +
          '<div style="font-size:0.75rem;font-weight:600;color:var(--text-light);margin-bottom:0.6rem">Filters</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">' +
            '<div class="form-group" style="margin:0"><label>Brand</label><select class="form-input" id="fl-brand" style="font-size:0.78rem">' + opts(uniq(F.map(function (f) { return f.brand; })), 'All brands') + '</select></div>' +
            '<div class="form-group" style="margin:0"><label>Material</label><select class="form-input" id="fl-fam" style="font-size:0.78rem">' + opts(uniq(F.map(function (f) { return family(f.material); })), 'All materials') + '</select></div>' +
            '<div class="form-group" style="margin:0"><label>Water absorption</label><select class="form-input" id="fl-w" style="font-size:0.78rem">' +
              '<option value="">Any</option><option value="any">With a value</option><option value="lo">&lt; 0.5 %</option><option value="mid">0.5–1 %</option><option value="hi">1–3 %</option><option value="vhi">&gt; 3 %</option></select></div>' +
            '<div class="form-group" style="margin:0"><label>Status</label><select class="form-input" id="fl-st" style="font-size:0.78rem"><option value="">All</option><option value="verified_from_source">TDS checked</option><option value="to_verify">To verify</option></select></div>' +
            '<div class="form-group" style="margin:0"><label>Sort by</label><select class="form-input" id="fl-sort" style="font-size:0.78rem"><option value="name">Brand and name</option><option value="w">Water absorption (low first)</option><option value="hdt">HDT (high first)</option></select></div>' +
          '</div></div>' +
        '<div style="position:relative;margin-bottom:0.75rem"><input type="text" class="form-input" id="fl-q" style="font-size:0.82rem" placeholder="Search by product, brand or material (e.g. PETG, nylon, Prusament)…"></div>' +
        '<div style="font-size:0.75rem;color:var(--text-light);margin-bottom:0.5rem" id="fl-count"></div>' +
        '<div id="fl-list" style="display:flex;flex-direction:column;gap:6px"></div>';
      function apply() {
        var q = byId('fl-q').value.trim().toLowerCase(), b = byId('fl-brand').value, fa = byId('fl-fam').value,
          wv = byId('fl-w').value, st = byId('fl-st').value, so = byId('fl-sort').value;
        var list = F.filter(function (f) {
          var w = f.waterAbsorptionPct;
          if (b && f.brand !== b) return false;
          if (fa && family(f.material) !== fa) return false;
          if (st && f.status !== st) return false;
          if (wv) {
            if (w == null) return false;
            if (wv === 'lo' && !(w < 0.5)) return false;
            if (wv === 'mid' && !(w >= 0.5 && w <= 1)) return false;
            if (wv === 'hi' && !(w > 1 && w <= 3)) return false;
            if (wv === 'vhi' && !(w > 3)) return false;
          }
          if (q && (f.brand + ' ' + f.product + ' ' + f.material + ' ' + family(f.material)).toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
        list.sort(function (a, c) {
          if (so === 'w') { if (a.waterAbsorptionPct == null) return 1; if (c.waterAbsorptionPct == null) return -1; return a.waterAbsorptionPct - c.waterAbsorptionPct; }
          if (so === 'hdt') { if (a.hdt045_C == null) return 1; if (c.hdt045_C == null) return -1; return c.hdt045_C - a.hdt045_C; }
          return (a.brand + a.product).localeCompare(c.brand + c.product);
        });
        byId('fl-count').innerHTML = 'Showing <strong>' + list.length + '</strong> of ' + F.length + ' filaments';
        byId('fl-list').innerHTML = list.length ? list.map(function (f) { return filCard(f, q); }).join('') : '<div class="empty-state"><p>No filaments match these filters</p></div>';
      }
      root.addEventListener('input', apply); root.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') apply(); });
      apply();
    }).catch(function (e) { var r = byId('fil-root'); if (r) r.innerHTML = failHTML(e); });
  };

  // ── Database › Storage Bags ──────────────────────────────────────
  var KIND = { foil: 'Aluminium foil', metallised: 'Metallised', clear: 'Clear / plastic', rigid: 'Rigid box wall' };
  function bagSrc(b) { return b.source === 'calculated' ? 'Calculated structure' : b.source === 'datasheet' ? 'Manufacturer data sheet' : 'Product page'; }
  function wfmt(v) { return v == null ? null : (v < 0.01 ? v.toExponential(1) : v < 1 ? v.toFixed(3) : v.toFixed(2)) + ' g/m²·day'; }
  function bagCard(b, i) {
    var badge = b.source === 'calculated' ? '<span class="badge" style="font-size:0.65rem;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe" title="Calculated from typical layer values with the series-resistance model">Calculated</span> ' : statusBadge(b.status);
    return '<div class="material-item' + (b.status === 'verified_from_source' ? ' verified-item' : '') + '" onclick="this.classList.toggle(\'expanded\')">' +
      '<div class="mat-header"><div style="flex:1;min-width:0;overflow:hidden">' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
          '<h3 style="margin:0;font-size:0.9rem;font-weight:600">' + esc(b.product) + '</h3>' +
          '<span style="font-size:0.7rem;font-weight:400;color:var(--text-light)">[' + esc(KIND[b.kind] || '') + ']</span>' +
          '<span style="font-size:0.7rem;color:var(--text-light)">- ' + esc(b.brand) + '</span></div>' +
        '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px">' + pill('WVTR', wfmt(b.wvtr_g_m2_day)) + badge + '</div></div>' +
        '<svg class="chevron" style="margin-left:8px;flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>' +
      '</div>' +
      '<div class="mat-body"><div class="mat-body-content">' +
        section('Barrier',
          box('WVTR as declared', esc(b.wvtr || 'not published')) +
          box('WVTR', b.wvtr_g_m2_day == null ? '-' : esc(wfmt(b.wvtr_g_m2_day))) +
          box('Conditions / method', '<span style="font-weight:500">' + esc(b.wvtrConditions || '-') + '</span>') +
          box('OTR as declared', '<span style="font-weight:500">' + esc(b.otr || '-') + '</span>')) +
        section('Construction', box('Layers', '<span style="font-weight:500">' + esc(b.construction || '-') + '</span>') + box('Thickness', esc(b.thickness || '-')) + box('Type', esc(KIND[b.kind] || '-'))) +
        section('Source', box('Brand', esc(b.brand)) + box('Data', esc(bagSrc(b))) + (b.tdsUrl ? box('Data sheet', link(b.tdsUrl, 'View data sheet')) : '') +
          (b.note ? box('Note', '<span style="font-weight:500">' + esc(b.note) + '</span>') : '')) +
        '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-light,#f1f5f9)">' +
          '<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();P3D_useBag(' + i + ')"' + (b.wvtr_g_m2_day == null || b.kind === 'rigid' ? ' disabled style="opacity:0.5"' : '') + '>Use in Filament Storage</button>' +
        '</div>' +
      '</div></div></div>';
  }
  window.renderBagsDB = function () { return loadingHTML('bag-root'); };
  window.wireBagsDB = function () {
    load().then(function (d) {
      var root = byId('bag-root'); if (!root) return;
      var B = d.storageBags, nData = B.filter(function (b) { return b.source === 'datasheet'; }).length;
      root.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">' +
          '<div style="font-size:1rem;font-weight:600">Storage and barrier bags <span class="badge badge-blue">' + B.length + '</span>' +
          ' <a href="#/print3d" style="font-size:0.78rem;font-weight:600;margin-left:0.5rem;color:var(--primary);text-decoration:none">Filament storage →</a></div></div>' +
        selCompare('<strong>' + nData + ' bags</strong> come with a water vapour rate from the manufacturer’s data sheet. The other structures are <strong>calculated</strong> from typical values of each layer: use them to compare what to buy. All values are at 38–40 °C / 90 % RH; at room temperature a bag lets in about a tenth of this.') +
        '<div class="card" style="margin-bottom:0.75rem">' +
          '<div style="font-size:0.75rem;font-weight:600;color:var(--text-light);margin-bottom:0.6rem">Filters</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">' +
            '<div class="form-group" style="margin:0"><label>Type</label><select class="form-input" id="bf-kind" style="font-size:0.78rem"><option value="">All types</option>' + Object.keys(KIND).map(function (k) { return '<option value="' + k + '">' + KIND[k] + '</option>'; }).join('') + '</select></div>' +
            '<div class="form-group" style="margin:0"><label>Data</label><select class="form-input" id="bf-src" style="font-size:0.78rem"><option value="">All</option><option value="datasheet">From a data sheet</option><option value="calculated">Calculated structures</option></select></div>' +
            '<div class="form-group" style="margin:0"><label>Brand</label><select class="form-input" id="bf-brand" style="font-size:0.78rem">' + opts(uniq(B.map(function (b) { return b.brand; })), 'All brands') + '</select></div>' +
            '<div class="form-group" style="margin:0"><label>WVTR level</label><select class="form-input" id="bf-w" style="font-size:0.78rem"><option value="">Any</option><option value="a">&lt; 0.01 (foil grade)</option><option value="b">0.01–1</option><option value="c">1–5</option><option value="d">&gt; 5</option></select></div>' +
            '<div class="form-group" style="margin:0"><label>Sort by</label><select class="form-input" id="bf-sort" style="font-size:0.78rem"><option value="w">Best barrier first</option><option value="name">Name</option></select></div>' +
          '</div></div>' +
        '<div style="position:relative;margin-bottom:0.75rem"><input type="text" class="form-input" id="bf-q" style="font-size:0.82rem" placeholder="Search by name, brand or layer (e.g. foil, nylon, PAKVF, Dri-Shield)…"></div>' +
        '<div style="font-size:0.75rem;color:var(--text-light);margin-bottom:0.5rem" id="bf-count"></div>' +
        '<div id="bf-list" style="display:flex;flex-direction:column;gap:6px"></div>';
      function apply() {
        var q = byId('bf-q').value.trim().toLowerCase(), k = byId('bf-kind').value, sr = byId('bf-src').value, br = byId('bf-brand').value, wv = byId('bf-w').value, so = byId('bf-sort').value;
        var idx = B.map(function (b, i) { return i; }).filter(function (i) {
          var b = B[i], w = b.wvtr_g_m2_day;
          if (k && b.kind !== k) return false;
          if (sr && b.source !== sr) return false;
          if (br && b.brand !== br) return false;
          if (wv) { if (w == null) return false; if (wv === 'a' && !(w < 0.01)) return false; if (wv === 'b' && !(w >= 0.01 && w <= 1)) return false; if (wv === 'c' && !(w > 1 && w <= 5)) return false; if (wv === 'd' && !(w > 5)) return false; }
          if (q && (b.brand + ' ' + b.product + ' ' + (b.construction || '') + ' ' + (KIND[b.kind] || '')).toLowerCase().indexOf(q) < 0) return false;
          return true;
        });
        idx.sort(function (a, c) {
          var x = B[a], y = B[c];
          if (so === 'w') { if (x.wvtr_g_m2_day == null) return 1; if (y.wvtr_g_m2_day == null) return -1; return x.wvtr_g_m2_day - y.wvtr_g_m2_day; }
          return (x.brand + x.product).localeCompare(y.brand + y.product);
        });
        byId('bf-count').innerHTML = 'Showing <strong>' + idx.length + '</strong> of ' + B.length + ' bags and structures';
        byId('bf-list').innerHTML = idx.length ? idx.map(function (i) { return bagCard(B[i], i); }).join('') : '<div class="empty-state"><p>No bags match these filters</p></div>';
      }
      root.addEventListener('input', apply); root.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT') apply(); });
      apply();
    }).catch(function (e) { var r = byId('bag-root'); if (r) r.innerHTML = failHTML(e); });
  };

  // ── shared canvas helpers ────────────────────────────────────────
  var FAM_COL = { 'PLA': '#22c55e', 'PETG / PET': '#0ea5e9', 'ABS / ASA': '#f59e0b', 'PC and blends': '#8b5cf6', 'TPU': '#ec4899',
    'PA / nylon': '#ef4444', 'PPS': '#64748b', 'PVA / PVB': '#14b8a6', 'PP': '#a3a3a3', 'Support': '#94a3b8', 'Other': '#cbd5e1' };
  var FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  var reduced = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  function setupCanvas(cv, h) {
    var cs = getComputedStyle(cv.parentNode), w = (cv.parentNode.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 600, dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { ctx: ctx, w: w, h: h };
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function ball(ctx, x, y, r, a) {
    if (a <= 0.01) return; ctx.save(); ctx.globalAlpha = a;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, '#7dd3fc'); g.addColorStop(1, '#0284c7');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function niceMax(v) { if (!(v > 0)) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
  function parseDrying(s) {
    s = s || ''; var t = /(\d+)(?:\s*[–-]\s*(\d+))?\s*°C/.exec(s), h = /(?:>\s*)?(\d+)(?:\s*[–-]\s*(\d+))?\s*h\b/.exec(s);
    return { tMin: t ? +t[1] : null, tMax: t ? +(t[2] || t[1]) : null, hMin: h ? +h[1] : null, hMax: h ? +(h[2] || h[1]) : null };
  }
  var anims = [];
  function stopAnims() { anims.forEach(function (a) { a.stop = true; }); anims = []; }
  function loop(cv, draw) {
    var a = { stop: false }; anims.push(a); var t0 = performance.now();
    function f(now) { if (a.stop || !document.body.contains(cv)) return; if (!document.hidden) draw((now - t0) / 1000); requestAnimationFrame(f); }
    if (reduced) draw(6); else requestAnimationFrame(f);
  }
  function methodology(title, body) {
    return '<div class="card methodology-card"><div class="mc-inner"><h2>' + title + '</h2><div class="mc-body">' + body + '</div></div></div>';
  }
  function pageHead(title, sub) {
    return '<div class="card"><h2>' + title + '</h2><p style="font-size:.78rem;color:var(--text-light);margin:0">' + sub + '</p></div>';
  }
  function kpi(label, val, sub, strong) {
    return '<div style="background:' + (strong ? 'var(--primary-light)' : 'var(--bg-secondary,#f8fafc)') + ';border-radius:8px;padding:10px 12px">' +
      '<div style="font-size:0.7rem;color:var(--text-light);margin-bottom:3px">' + label + '</div>' +
      '<div style="font-size:1.05rem;font-weight:700;color:' + (strong ? 'var(--primary)' : 'var(--text)') + '">' + val + '</div>' +
      (sub ? '<div style="font-size:0.7rem;color:var(--text-light);margin-top:2px">' + sub + '</div>' : '') + '</div>';
  }
  function fmtDays(d) {
    if (!isFinite(d)) return '—';
    if (d < 1) return (d * 24).toFixed(1) + ' hours';
    if (d < 60) return d.toFixed(0) + ' days';
    if (d < 730) return (d / 30.4).toFixed(1) + ' months';
    if (d < 36500) return (d / 365).toFixed(0) + ' years';
    return 'more than a century';
  }
  function num(id, v, step) { return '<input class="form-input" id="' + id + '" type="number" step="' + (step || 'any') + '" min="0" value="' + v + '">'; }
  var HINT = 'font-size:0.7rem;color:var(--text-light);display:block;margin-top:3px';

  // ── 3D Printing › Filament Storage ───────────────────────────────
  // Water entering a closed container = wall permeation + leaks + openings.
  // The desiccant keeps the air below the target RH while its loading is
  // below its capacity at that RH; the time below target is the answer the
  // user needs (when to regenerate), and the inverse gives grams for a goal.
  var EA = 35;   // kJ/mol, permeability of polyolefin-type walls
  var R_GAS = 8.314;
  // Typical equilibrium capacity (g water / 100 g desiccant) at 25 °C vs RH (%).
  var DESICCANTS = {
    silica: { label: 'Silica gel (regular density)', iso: [[0, 0], [10, 5.5], [20, 11], [30, 16], [40, 21], [60, 30], [80, 35], [100, 38]],
      regen: '120 °C for 2–3 h (orange indicator types: no hotter than the maker says)', note: '' },
    sieve: { label: 'Molecular sieve (4A / 13X)', iso: [[0, 0], [2, 12], [5, 17], [10, 19], [20, 20], [40, 21], [60, 22], [100, 23]],
      regen: 'about 200–300 °C: a kitchen oven at its highest setting regenerates it only partly', note: 'Holds water strongly even at very low humidity: the best choice for nylon and other hygroscopic filaments.' },
    custom: { label: 'Other: enter the capacity', iso: null, regen: 'see the product sheet', note: '' }
  };
  var CONTAINERS = {
    foilseal: { label: 'Foil barrier bag, heat-sealed', kind: 'bag', wv: 0.00775, tt: 40, trh: 90, leak: 0, air: 0.3, src: 'WVTR from the SCS 817I data sheet; no leak once heat-sealed.' },
    foilzip:  { label: 'Foil bag with zip closure', kind: 'bag', wv: 0.01, tt: 38, trh: 90, leak: 0.01, air: 0.3, src: 'Estimate: foil wall plus a small leak at the zip. Measure yours with the test below.' },
    vac:      { label: 'PA/PE vacuum bag with valve', kind: 'bag', wv: 3, tt: 38, trh: 90, leak: 0.05, air: 0.3, src: 'Estimate: about 80 µm PA/PE wall plus valve and zip leaks. Forum users report these bags rising above 20 % RH within about three months.' },
    box:      { label: 'Airtight plastic box with gasket, about 4 L', kind: 'box', vol: 4, wall: 0.13, leak: 0.03, air: 3, src: 'Estimate: 1.5 mm polypropylene wall plus gasket leakage, which usually dominates.' },
    drybox:   { label: 'Dry box for 2–4 spools, about 20 L', kind: 'box', vol: 20, wall: 0.13, leak: 0.08, air: 16, src: 'Estimate: polypropylene box with gasket and PTFE feed fittings; leaks at the fittings dominate.' },
    custom:   { label: 'Custom bag or bag from the database', kind: 'bag', wv: 3, tt: 38, trh: 90, leak: 0, air: 0.3, src: 'Your values.' },
    measured: { label: 'Measured with the home test below', kind: 'measured', rate: 0.1, air: 0.3, src: 'Your measurement: water gained by the desiccant per day, at your room conditions.' }
  };
  var st = { fil: 'Bambu Lab|PA6-CF', mass: 1, cont: 'vac', w: 35, h: 40, wv: 3, tt: 38, trh: 90, leak: 0.05, vol: 4, rate: 0.1, air: 0.3,
    rt: 23, rrh: 50, open: 4, des: 50, dtype: 'silica', cap: 11, used: 0, target: 20, goal: 6, wet: false,
    test: { m0: 50, m1: 52, days: 14 }, mode: 'guided', step: 1, maxStep: 1, done: false, fam: null, contPicked: false };
  try { var _m = localStorage.getItem('p3mode'); if (_m === 'expert' || _m === 'guided') st.mode = _m; } catch (e) {}
  function psat(T) { return 0.61094 * Math.exp(17.625 * T / (T + 243.04)); } // kPa
  function absHum(T, rh) { return 1000 * psat(T) * rh / 100 * 18.015 / (R_GAS * (T + 273.15)); } // g/m³
  function interp(tab, x, inv) {
    var a = inv ? 1 : 0, b = inv ? 0 : 1;
    if (x <= tab[0][a]) return tab[0][b];
    for (var i = 1; i < tab.length; i++) if (x <= tab[i][a]) { var p = tab[i - 1], q = tab[i]; return p[b] + (q[b] - p[b]) * (x - p[a]) / (q[a] - p[a]); }
    return tab[tab.length - 1][b];
  }
  function capAt(rh) { var d = DESICCANTS[st.dtype]; return d.iso ? interp(d.iso, rh) : st.cap * Math.min(1, rh / Math.max(st.target, 1)); }
  function rhFromLoading(pct) { var d = DESICCANTS[st.dtype]; if (d.iso) return interp(d.iso, pct, true); return Math.min(100, st.target * pct / Math.max(st.cap, 1e-9)); }
  function tempFactor(tt, trh, insideRH) {
    var dp = (st.rrh - insideRH) / 100 * psat(st.rt) / (trh / 100 * psat(tt));
    var arr = Math.exp(-EA * 1000 / R_GAS * (1 / (st.rt + 273.15) - 1 / (tt + 273.15)));
    return { dp: Math.max(0, dp), arr: arr, f: Math.max(0, dp) * arr };
  }
  function areaOf(c) { return c.kind === 'box' ? 6 * Math.pow(st.vol / 1000, 2 / 3) : 2 * st.w * st.h / 1e4; }
  // daily ingress (g/day) with the inside at insideRH
  function ingress(insideRH) {
    // leaks and the measured rate are entered for a dry inside (fresh desiccant, about 5 % RH)
    var c = CONTAINERS[st.cont], wall = 0, k = null, drive = Math.max(0, st.rrh - insideRH) / Math.max(st.rrh - 5, 1);
    var open = openingWater(insideRH) * st.open / 30.4;
    if (c.kind === 'measured') return { wall: 0, leak: st.rate * drive, k: null, area: 0, openings: open };
    if (c.kind === 'box') { k = tempFactor(38, 90, insideRH); wall = c.wall * k.f * areaOf(c); }
    else { k = tempFactor(st.tt, st.trh, insideRH); wall = st.wv * k.f * areaOf(c); }
    return { wall: wall, leak: st.leak * drive, k: k, area: areaOf(c), openings: open };
  }
  function openingWater(insideRH) { return Math.max(0, absHum(st.rt, st.rrh) - absHum(st.rt, insideRH)) * st.air / 1000; } // g per opening
  function simulate(days) {
    // desiccant loading in % of its dry mass, stepped over the horizon
    var stepN = 400, dt = days / stepN, mass = Math.max(st.des, 1e-6), pts = [], tTarget = null;
    var f = filament(), wet = st.wet && isFinite(f.water) ? f.water : 0;
    var load = st.used / 100 * capAt(st.target) + wet / mass * 100;   // a wet spool hands its water to the desiccant (worst case: all of it)
    for (var i = 0; i <= stepN; i++) {
      var t = i * dt, rh = Math.min(st.rrh, rhFromLoading(load));
      pts.push([t, rh]);
      if (tTarget === null && rh > st.target) tTarget = t;
      var g = ingress(rh);
      load += (g.wall + g.leak + g.openings) * dt / mass * 100;
    }
    return { pts: pts, tTarget: tTarget };
  }
  function filament() {
    var f = DATA.filaments.filter(function (x) { return x.brand + '|' + x.product === st.fil; })[0];
    return { f: f, water: f && f.waterAbsorptionPct != null ? st.mass * 1000 * f.waterAbsorptionPct / 100 : NaN };
  }
  function calc() {
    var fl = filament(), g0 = ingress(st.target / 2), rate = g0.wall + g0.leak + g0.openings;
    var capT = capAt(st.target), useful = Math.max(0, st.des * (capT - st.used / 100 * capT) / 100);
    var wetLoad = st.wet && isFinite(fl.water) ? fl.water : 0;
    var tTarget = Math.max(0, useful - wetLoad) / rate;
    var need = capT > 0 ? (rate * st.goal * 30.4 + wetLoad) / (capT / 100) : Infinity;
    return { f: fl.f, water: fl.water, g: g0, rate: rate, capT: capT, useful: useful, wetLoad: wetLoad, tTarget: tTarget, need: need };
  }
  function dateIn(days) {
    if (!isFinite(days) || days > 3650) return null;
    var d = new Date(Date.now() + days * 864e5);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function g3(v) { return v < 0.01 ? v.toExponential(1) : v < 1 ? v.toFixed(3) : v.toFixed(1); }
  function results(r) {
    var regen = dateIn(r.tTarget * 0.8);
    var need = isFinite(r.need) ? Math.ceil(r.need / 5) * 5 : NaN;
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
      kpi('Stays below ' + st.target + ' % RH for', r.tTarget < 1 ? 'not at all' : fmtDays(r.tTarget), 'with ' + st.des + ' g of ' + DESICCANTS[st.dtype].label.split(' (')[0].toLowerCase(), true) +
      (r.tTarget < 1 ? kpi('Regenerate the desiccant by', 'already full', 'more water than the desiccant can hold at ' + st.target + ' % RH', true)
        : kpi('Regenerate the desiccant by', regen || 'no need in the next 10 years', regen ? 'about 80 % of the time, as a margin' : 'the container is not the limit', true)) +
      kpi('Desiccant for ' + st.goal + ' months', isFinite(need) ? need + ' g' : '—', 'to stay below ' + st.target + ' % RH without opening it more often') +
      kpi('Water entering per day', g3(r.rate) + ' g', 'wall ' + g3(r.g.wall) + ' · leaks ' + g3(r.g.leak) + ' · openings ' + g3(r.g.openings)) +
    '</div>';
  }
  function verdict(r) {
    var d = r.tTarget, msg, col, f = r.f, w = f && f.waterAbsorptionPct;
    if (st.wet) { msg = 'A closed container does not dry a wet spool: it only moves the water into the desiccant, which then fills up early. Dry the spool first (see Drying Guide).'; col = '#991b1b'; }
    else if (d > 730) { msg = 'This container is not the limit: check the desiccant once or twice a year.'; col = '#166534'; }
    else if (d > 90) { msg = 'Good for a season. Put a hygrometer inside and regenerate when it reads ' + st.target + ' % RH.'; col = '#166534'; }
    else if (d > 21) { msg = 'The desiccant is the weak point: regenerate it every ' + fmtDays(d * 0.8) + ', or use ' + (isFinite(r.need) ? Math.ceil(r.need / 5) * 5 + ' g' : 'more') + ' to reach ' + st.goal + ' months.'; col = '#92400e'; }
    else { msg = 'Water gets in faster than the desiccant can take it: use a foil bag or a better-sealed box' + (w > 1 ? ', especially for this filament' : '') + '.'; col = '#991b1b'; }
    return '<div style="margin-top:10px;font-size:0.82rem;font-weight:600;color:' + col + '">' + msg + '</div>';
  }
  function explain(r) {
    var c = CONTAINERS[st.cont], d = DESICCANTS[st.dtype];
    return '<p style="font-size:0.75rem;color:var(--text-light);margin:0.6rem 0 0;line-height:1.55">' +
      'Container: ' + esc(c.src) + ' ' +
      (r.g.k ? 'Wall rate at room conditions = test value × ' + r.g.k.f.toFixed(3) + ' (vapour-pressure difference × slower diffusion, E<sub>a</sub> ' + EA + ' kJ/mol) × ' + r.g.area.toFixed(2) + ' m². ' : '') +
      'Each opening replaces ' + st.air + ' L of dry air with room air: ' + g3(openingWater(st.target / 2)) + ' g of water. ' +
      'Useful desiccant capacity at ' + st.target + ' % RH: ' + r.capT.toFixed(1) + ' % of its weight (' + (d.iso ? 'typical isotherm, check your product' : 'your value') + '). Regeneration: ' + d.regen + '.</p>';
  }
  function drawBag(cv, r, sim) {
    var S = setupCanvas(cv, 230), ctx = S.ctx, W = S.w, H = S.h, c = CONTAINERS[st.cont];
    var foil = (c.kind === 'bag' && st.wv < 0.1), box = c.kind === 'box';
    var bx = W * 0.2, by = 26, bw = W * 0.6, bh = H - 62;
    var horizon = sim.horizon, nBalls = Math.round(Math.max(2, Math.min(26, 8 + 5 * Math.log10(r.rate + 1e-9))));
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(56,189,248,0.07)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#64748b'; ctx.font = '600 11px ' + FONT; ctx.textAlign = 'left';
      ctx.fillText('Room ' + st.rt + ' °C / ' + st.rrh + ' % RH', 10, 16);
      for (var i = 0; i < 26; i++) { var x = hash(i) * W, y = 30 + hash(i + 50) * (H - 50); if (x > bx - 8 && x < bx + bw + 8) continue; ball(ctx, x + Math.sin(t * 0.8 + i) * 4, y + Math.cos(t * 0.6 + i) * 4, 3.2, 0.5); }
      ctx.save(); rrect(ctx, bx, by, bw, bh, box ? 8 : 16);
      var g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      if (foil) { g.addColorStop(0, '#e5e7eb'); g.addColorStop(0.5, '#f8fafc'); g.addColorStop(1, '#cbd5e1'); }
      else if (box) { g.addColorStop(0, 'rgba(241,245,249,0.95)'); g.addColorStop(1, 'rgba(226,232,240,0.95)'); }
      else { g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(226,232,240,0.85)'); }
      ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = foil ? 4 : box ? 3.5 : 2.5; ctx.strokeStyle = foil ? '#94a3b8' : box ? '#64748b' : '#cbd5e1'; ctx.stroke(); ctx.restore();
      if (box) { ctx.fillStyle = '#64748b'; ctx.fillRect(bx - 4, by - 6, bw + 8, 8); }
      var tDay = (t * horizon / 10) % horizon, idx = Math.min(sim.pts.length - 1, Math.round(tDay / horizon * (sim.pts.length - 1))), rh = sim.pts[idx][1];
      var cx = bx + bw * 0.4, cy = by + bh * 0.52, R = Math.min(bw, bh) * 0.32, over = Math.max(0, Math.min(1, (rh - st.target) / Math.max(st.rrh - st.target, 1)));
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = 'rgb(' + Math.round(203 - 120 * over) + ',' + Math.round(213 - 40 * over) + ',' + Math.round(225 + 20 * over) + ')'; ctx.fill();
      for (var k = 1; k <= 5; k++) { ctx.beginPath(); ctx.arc(cx, cy, R * (0.35 + k * 0.12), 0, 7); ctx.strokeStyle = 'rgba(100,116,139,0.35)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, 0, 7); ctx.fillStyle = '#475569'; ctx.fill();
      var sx = bx + bw * 0.74, sy = by + bh * 0.28, sw = bw * 0.14, sh = bh * 0.46, frac = Math.min(1, rh / Math.max(st.target, 1));
      rrect(ctx, sx, sy, sw, sh, 5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.save(); rrect(ctx, sx, sy, sw, sh, 5); ctx.clip(); ctx.fillStyle = rh > st.target ? '#f87171' : '#38bdf8'; ctx.fillRect(sx, sy + sh * (1 - frac), sw, sh * frac); ctx.restore();
      ctx.fillStyle = '#475569'; ctx.font = '600 10px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('desiccant', sx + sw / 2, sy + sh + 13);
      // hygrometer
      ctx.fillStyle = rh > st.target ? '#991b1b' : '#166534'; ctx.font = '700 12px ' + FONT; ctx.fillText(rh.toFixed(0) + ' % RH', cx, by + 16);
      for (var j = 0; j < nBalls; j++) {
        var ph = (t * 0.35 + hash(j + 7)) % 1, side = j % 2 ? 1 : -1, yy = by + 22 + hash(j + 3) * (bh - 44);
        var x0 = side < 0 ? bx - 30 : bx + bw + 30, x1 = side < 0 ? bx + 22 : bx + bw - 22, dest = rh <= st.target ? [sx + sw / 2, sy + sh / 2] : [cx, cy], xx, yb, a = 0.9;
        if (ph < 0.5) { xx = x0 + (x1 - x0) * (ph / 0.5); yb = yy; } else { var q = (ph - 0.5) / 0.5; xx = x1 + (dest[0] - x1) * q; yb = yy + (dest[1] - yy) * q; a = 0.9 * (1 - q * 0.8); }
        ball(ctx, xx, yb, 3.4, a);
      }
      ctx.textAlign = 'center'; ctx.fillStyle = '#0f172a'; ctx.font = '700 12px ' + FONT; ctx.fillText('Day ' + Math.round(tDay).toLocaleString(), W / 2, H - 16);
      ctx.fillStyle = '#64748b'; ctx.font = '500 10.5px ' + FONT;
      ctx.fillText(rh <= st.target ? 'Desiccant holds the air below ' + st.target + ' % RH' : 'Above target: the filament starts taking up water', W / 2, H - 2);
    });
  }
  function drawRH(cv, sim) {
    var S = setupCanvas(cv, 220), ctx = S.ctx, W = S.w, H = S.h, L = 44, R = 14, T = 14, B = 34, horizon = sim.horizon;
    var unit = horizon > 1460 ? 365 : horizon > 120 ? 30.4 : 1, uLab = unit === 365 ? 'years' : unit === 1 ? 'days' : 'months', ymax = Math.max(60, Math.ceil(st.rrh / 10) * 10);
    function X(d) { return L + (W - L - R) * d / horizon; } function Y(v) { return T + (H - T - B) * (1 - v / ymax); }
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, H); ctx.font = '10.5px ' + FONT; ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(34,197,94,0.07)'; ctx.fillRect(L, Y(st.target), W - L - R, Y(0) - Y(st.target));
      for (var v = 0; v <= ymax; v += 10) { ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(W - R, Y(v)); ctx.stroke(); ctx.fillStyle = '#64748b'; ctx.textAlign = 'right'; ctx.fillText(v + ' %', L - 6, Y(v) + 3); }
      ctx.textAlign = 'center';
      for (var k = 0; k <= 5; k++) { var d = horizon * k / 5; ctx.fillText((d / unit).toFixed(d / unit < 10 && k ? 1 : 0), X(d), H - B + 15); }
      ctx.fillText(uLab, (L + W - R) / 2, H - 4);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#16a34a'; ctx.beginPath(); ctx.moveTo(L, Y(st.target)); ctx.lineTo(W - R, Y(st.target)); ctx.stroke();
      ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(L, Y(st.rrh)); ctx.lineTo(W - R, Y(st.rrh)); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#2563eb'; ctx.beginPath();
      sim.pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); }); ctx.stroke();
      var tDay = (t * horizon / 10) % horizon; ctx.strokeStyle = 'rgba(37,99,235,0.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(tDay), T); ctx.lineTo(X(tDay), H - B); ctx.stroke();
      ctx.textAlign = 'left'; ctx.font = '600 10.5px ' + FONT;
      ctx.fillStyle = '#2563eb'; ctx.fillText('inside the container', L + 8, T + 9);
      ctx.fillStyle = '#16a34a'; ctx.fillText('target ' + st.target + ' %', L + 128, T + 9);
      ctx.fillStyle = '#64748b'; ctx.fillText('room ' + st.rrh + ' %', L + 210, T + 9);
    });
  }
  function filOptions(sel, onlyW) {
    var groups = {};
    DATA.filaments.forEach(function (f) { if (onlyW === true && f.waterAbsorptionPct == null) return; (groups[f.brand] = groups[f.brand] || []).push(f); });
    return Object.keys(groups).sort().map(function (b) {
      return '<optgroup label="' + esc(b) + '">' + groups[b].map(function (f) {
        var k = f.brand + '|' + f.product;
        return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(f.product) + (onlyW && f.waterAbsorptionPct != null ? ' \u2014 ' + f.waterAbsorptionPct + ' %' : '') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function containerOptions() { return Object.keys(CONTAINERS).map(function (k) { return '<option value="' + k + '"' + (k === st.cont ? ' selected' : '') + '>' + esc(CONTAINERS[k].label) + '</option>'; }).join(''); }
  function containerFields() {
    var c = CONTAINERS[st.cont];
    if (c.kind === 'measured') return '<div class="form-group"><label for="p3-rate">Measured water gain of the desiccant (g/day)</label>' + num('p3-rate', st.rate) + '<span style="' + HINT + '">From the home test below, at your room conditions.</span></div>';
    var leak = '<div class="form-group"><label for="p3-leak">Leaks: zip, valve, gasket (g/day)</label>' + num('p3-leak', st.leak) + '<span style="' + HINT + '">Estimate at room conditions. 0 for a heat-sealed bag.</span></div>';
    if (c.kind === 'box') return '<div class="form-group"><label for="p3-vol">Box volume (L)</label>' + num('p3-vol', st.vol, '1') + '</div>' + leak;
    return '<div class="form-group"><label>Bag size, flat (cm)</label><div class="std-row">' + num('p3-w', st.w, '1') + '<span class="std-sep">×</span>' + num('p3-h', st.h, '1') + '</div></div>' +
      '<div class="form-group"><label for="p3-wv">Wall WVTR at test conditions (g/m²·day)</label>' + num('p3-wv', st.wv) + '<span style="' + HINT + '">From Database › Storage Bags or the bag’s data sheet.</span></div>' +
      '<div class="form-group"><label>Test conditions: °C / % RH</label><div class="std-row">' + num('p3-tt', st.tt, '1') + '<span class="std-sep">/</span>' + num('p3-trh', st.trh, '1') + '</div></div>' + leak;
  }
  function desOptions() { return Object.keys(DESICCANTS).map(function (k) { return '<option value="' + k + '"' + (k === st.dtype ? ' selected' : '') + '>' + DESICCANTS[k].label + '</option>'; }).join(''); }
  function testHTML() {
    var m = st.test, gain = m.m1 - m.m0, rate = gain / Math.max(m.days, 0.1);
    var c = CONTAINERS[st.cont], area = c.kind === 'measured' ? null : areaOf(c);
    var k = tempFactor(38, 90, 10), app = area ? rate / area / Math.max(k.f, 1e-9) : null;
    return '<div class="grid grid-3">' +
        '<div class="form-group"><label for="t-m0">Desiccant weight at the start (g)</label>' + num('t-m0', m.m0, '0.1') + '</div>' +
        '<div class="form-group"><label for="t-m1">Desiccant weight at the end (g)</label>' + num('t-m1', m.m1, '0.1') + '</div>' +
        '<div class="form-group"><label for="t-days">Days between the two weighings</label>' + num('t-days', m.days, '1') + '</div>' +
      '</div><div id="t-out" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:4px">' +
        kpi('Water entering your container', gain > 0 ? g3(rate) + ' g/day' : '—', 'at ' + st.rt + ' °C / ' + st.rrh + ' % RH, everything included', true) +
        (app != null && gain > 0 ? kpi('Equivalent WVTR of the wall', g3(app) + ' g/m²·day', 'at 38 °C / 90 % RH, if all of it came through the wall') : '') +
      '</div>' +
      '<button class="btn btn-sm btn-primary" id="t-use" style="margin-top:10px"' + (gain > 0 ? '' : ' disabled') + '>Use this measurement in the calculation</button>';
  }
  // ── Guided flow (for people who want the answer without the jargon) ──
  var FAMS = [
    { k: 'pla', t: 'PLA', s: 'The most common filament', fil: 'Bambu Lab|PLA Basic', target: 30 },
    { k: 'petg', t: 'PETG', s: 'Tough, slightly more sensitive', fil: 'Bambu Lab|PETG Basic', target: 30 },
    { k: 'abs', t: 'ABS / ASA', s: 'Engineering parts, outdoor', fil: 'Bambu Lab|ABS', target: 30 },
    { k: 'tpu', t: 'TPU (flexible)', s: 'Soaks up water quickly', fil: 'Bambu Lab|TPU 95A', target: 20 },
    { k: 'pa', t: 'Nylon / PA', s: 'The most sensitive to moisture', fil: 'Bambu Lab|PA6-CF', target: 20 },
    { k: 'pc', t: 'PC', s: 'Heat resistant, needs dry storage', fil: 'Bambu Lab|PC', target: 20 }
  ];
  var ICO = {
    spool: '<circle cx="20" cy="20" r="14" fill="#bfdbfe"/><circle cx="20" cy="20" r="9" fill="none" stroke="#60a5fa" stroke-width="2"/><circle cx="20" cy="20" r="4" fill="#1e3a8a"/>',
    vac: '<path d="M8 8h24v26H8z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/><circle cx="20" cy="22" r="7" fill="#bfdbfe"/><rect x="17" y="5" width="6" height="6" rx="2" fill="#475569"/>',
    foilzip: '<path d="M8 10h24v24H8z" fill="#f1f5f9" stroke="#94a3b8" stroke-width="3"/><path d="M8 14h24" stroke="#64748b" stroke-width="2" stroke-dasharray="3 2"/>',
    foilseal: '<path d="M8 8h24v26H8z" fill="#f8fafc" stroke="#64748b" stroke-width="3.5"/><path d="M8 11h24" stroke="#64748b" stroke-width="3"/>',
    box: '<rect x="6" y="12" width="28" height="20" rx="3" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/><rect x="5" y="9" width="30" height="5" rx="2" fill="#64748b"/>',
    drybox: '<rect x="4" y="10" width="32" height="22" rx="3" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><circle cx="14" cy="21" r="5" fill="#93c5fd"/><circle cx="26" cy="21" r="5" fill="#93c5fd"/><path d="M20 10V4" stroke="#2563eb" stroke-width="2"/>',
    scale: '<rect x="6" y="24" width="28" height="8" rx="2" fill="#94a3b8"/><rect x="10" y="12" width="20" height="12" rx="2" fill="#bae6fd"/><text x="20" y="21" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#0f172a">52 g</text>',
    silica: '<rect x="10" y="8" width="20" height="26" rx="3" fill="#fff" stroke="#94a3b8" stroke-width="2"/><circle cx="16" cy="18" r="2.5" fill="#38bdf8"/><circle cx="23" cy="16" r="2.5" fill="#38bdf8"/><circle cx="19" cy="25" r="2.5" fill="#38bdf8"/><circle cx="25" cy="26" r="2.5" fill="#f59e0b"/>',
    sieve: '<rect x="10" y="8" width="20" height="26" rx="3" fill="#fff" stroke="#94a3b8" stroke-width="2"/><circle cx="16" cy="17" r="3" fill="#cbd5e1"/><circle cx="24" cy="17" r="3" fill="#cbd5e1"/><circle cx="16" cy="26" r="3" fill="#cbd5e1"/><circle cx="24" cy="26" r="3" fill="#cbd5e1"/>',
    dry: '<path d="M20 6c0 0-9 11-9 17a9 9 0 0 0 18 0c0-6-9-17-9-17z" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="2"/>',
    normal: '<path d="M20 6c0 0-9 11-9 17a9 9 0 0 0 18 0c0-6-9-17-9-17z" fill="#7dd3fc"/>',
    humid: '<path d="M14 8c0 0-6 8-6 12a6 6 0 0 0 12 0c0-4-6-12-6-12zM27 14c0 0-6 8-6 12a6 6 0 0 0 12 0c0-4-6-12-6-12z" fill="#0ea5e9"/>',
    cellar: '<path d="M6 34V16L20 6l14 10v18z" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/><path d="M14 8c0 0-4 6-4 9a4 4 0 0 0 8 0c0-3-4-9-4-9z" transform="translate(6 12)" fill="#0284c7"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">' + (ICO[n] || '') + '</svg>'; }
  function tile(g, v, title, sub, ic, on) {
    return '<button type="button" class="p3-tile' + (on ? ' on' : '') + '" data-g="' + g + '" data-v="' + esc(v) + '">' + (ic ? icon(ic) : '') +
      '<span class="p3-tile-t">' + title + '</span>' + (sub ? '<span class="p3-tile-s">' + sub + '</span>' : '') + '</button>';
  }
  function chip(g, v, label, on) { return '<button type="button" class="p3-chip' + (on ? ' on' : '') + '" data-g="' + g + '" data-v="' + esc(v) + '">' + label + '</button>'; }
  var ROOMS = [{ v: 40, t: 'Dry', s: 'Heated flat in winter', ic: 'dry' }, { v: 50, t: 'Normal', s: 'Most rooms', ic: 'normal' },
    { v: 65, t: 'Humid', s: 'Summer, near the sea', ic: 'humid' }, { v: 75, t: 'Very humid', s: 'Basement, garage', ic: 'cellar' }];
  var STEPS = ['Filament', 'Container', 'Desiccant', 'Room'];
  var DRY20 = { 'PA / nylon': 1, 'TPU': 1, 'PC and blends': 1, 'PVA / PVB': 1, 'Support': 1 };
  function targetFor(f) { return f && DRY20[family(f.material)] ? 20 : 30; }
  function filMatch(f) {
    var q = (st.q || '').toLowerCase();
    return (!st.ff || family(f.material) === st.ff) && (!st.fb || f.brand === st.fb) &&
      (!q || (f.brand + ' ' + f.product + ' ' + f.material).toLowerCase().indexOf(q) >= 0);
  }
  function filPicker() {
    var F = DATA.filaments, fams = uniq(F.map(function (f) { return family(f.material); })), brands = uniq(F.map(function (f) { return f.brand; }));
    var tiles = F.slice().sort(function (a, b) { return (a.brand + a.product).localeCompare(b.brand + b.product); }).map(function (f) {
      var k = f.brand + '|' + f.product, fam = family(f.material);
      return '<button type="button" class="p3-ftile' + (st.filPicked && st.fil === k ? ' on' : '') + '" data-g="fil" data-v="' + esc(k) + '" data-fam="' + esc(fam) + '" data-brand="' + esc(f.brand) + '" data-text="' + esc((f.brand + ' ' + f.product + ' ' + f.material).toLowerCase()) + '"' + (filMatch(f) ? '' : ' hidden') + '>' +
        '<span class="p3-fdot" style="background:' + (FAM_COL[fam] || '#94a3b8') + '"></span>' +
        '<span class="p3-fb">' + esc(f.brand) + '</span><span class="p3-fp">' + esc(f.product) + '</span>' +
        '<span class="p3-fm">' + esc(f.material) + '</span>' +
        (f.waterAbsorptionPct != null ? '<span class="p3-fw">' + f.waterAbsorptionPct + ' % water</span>' : '') + '</button>';
    }).join('');
    var n = F.filter(filMatch).length;
    return '<div class="p3-fbar"><input type="search" class="form-input" id="g-q" placeholder="Search ' + F.length + ' filaments: brand, product or material\u2026" value="' + esc(st.q || '') + '">' +
        '<select class="form-input" id="g-fb"><option value="">All brands</option>' + brands.map(function (b) { return '<option' + (b === st.fb ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
      '<div class="p3-row" style="margin-top:.6rem">' + chip('ff', '', 'All materials', !st.ff) + fams.map(function (x) { return chip('ff', x, '<i style="background:' + (FAM_COL[x] || '#94a3b8') + '"></i>' + esc(x), st.ff === x); }).join('') + '</div>' +
      '<div class="p3-fcount" id="g-count">' + n + ' of ' + F.length + ' filaments from ' + brands.length + ' brands</div>' +
      '<div class="p3-fgrid" id="g-grid">' + tiles + '</div>';
  }
  function filterTiles() {
    var q = (st.q || '').toLowerCase(), n = 0, all = document.querySelectorAll('#g-grid .p3-ftile');
    for (var i = 0; i < all.length; i++) {
      var t = all[i], ok = (!st.ff || t.getAttribute('data-fam') === st.ff) && (!st.fb || t.getAttribute('data-brand') === st.fb) && (!q || t.getAttribute('data-text').indexOf(q) >= 0);
      t.hidden = !ok; if (ok) n++;
    }
    var c = byId('g-count'); if (c) c.textContent = n + ' of ' + all.length + ' filaments' + (n ? '' : ' \u2014 try another search');
  }
  function famOf() { for (var i = 0; i < FAMS.length; i++) if (FAMS[i].k === st.fam) return FAMS[i]; return null; }
  function stepBar() {
    return '<ol class="p3-steps">' + STEPS.map(function (s, i) {
      var n = i + 1, cls = n < st.step ? 'done' : n === st.step ? 'now' : '';
      return '<li class="' + cls + '"><button type="button" data-step="' + n + '"' + (n > st.maxStep ? ' disabled' : '') + '><b>' + (n < st.step ? '✓' : n) + '</b>' + s + '</button></li>';
    }).join('') + '</ol>';
  }
  function guidedStep() {
    var f, html = '';
    if (st.step === 1) {
      html = '<h3 class="p3-q">Which filament are you storing?</h3><p class="p3-qs">Pick it from the database: every filament links to its data sheet in Database \u203a 3D Filaments.</p>' +
        filPicker();
    } else if (st.step === 2) {
      html = '<h3 class="p3-q">Where do you keep it?</h3><p class="p3-qs">Water vapour gets through every plastic slowly, and faster through zips, valves and lids.</p><div class="p3-tiles">' +
        tile('cont', 'vac', 'Vacuum bag', 'Clear plastic bag with a valve', 'vac', st.cont === 'vac') +
        tile('cont', 'foilzip', 'Foil bag with zip', 'Silver bag, reclosable', 'foilzip', st.cont === 'foilzip') +
        tile('cont', 'foilseal', 'Sealed foil bag', 'Like a new spool from the factory', 'foilseal', st.cont === 'foilseal') +
        tile('cont', 'box', 'Airtight box', 'Food box with a gasket, ~4 L', 'box', st.cont === 'box') +
        tile('cont', 'drybox', 'Dry box', 'Box for 2–4 spools that feeds the printer', 'drybox', st.cont === 'drybox') +
        tile('cont', 'measured', 'I measured mine', 'Use the weighing test below', 'scale', st.cont === 'measured') + '</div>' +
        '<details class="p3-more"' + (st.cont === 'custom' ? ' open' : '') + '><summary>Or pick the exact bag from the database (' + DATA.storageBags.length + ' bags and structures)</summary>' + bagSelect('g-bag') +
        (st.cont === 'custom' && st.bagIdx != null ? '<div style="font-size:.78rem;color:var(--text-light);margin-top:.35rem">Using: ' + esc(DATA.storageBags[st.bagIdx].product) + ' \u2014 add the zip or valve leak in All settings if it has one.</div>' : '') + '</details>';
    } else if (st.step === 3) {
      html = '<h3 class="p3-q">What keeps it dry inside?</h3><p class="p3-qs">The desiccant soaks up the water that gets in. When it is full, the filament starts to get wet.</p><div class="p3-tiles p3-tiles-2">' +
        tile('dtype', 'silica', 'Silica gel', 'The usual beads or sachets, blue or orange', 'silica', st.dtype === 'silica') +
        tile('dtype', 'sieve', 'Molecular sieve', 'Grey beads, holds more at very low humidity', 'sieve', st.dtype === 'sieve') + '</div>' +
        '<div class="p3-row"><span>How much?</span>' + [10, 25, 50, 100, 200].map(function (n) { return chip('des', n, n + ' g', st.des === n); }).join('') + '</div>' +
        '<div class="p3-row"><span>Is it fresh?</span>' + chip('used', 0, 'Fresh or just dried', st.used === 0) + chip('used', 50, 'Used for a while', st.used === 50) + '</div>';
    } else if (st.step === 4) {
      html = '<h3 class="p3-q">What is the room like?</h3><p class="p3-qs">A humid room pushes water in faster. If you have a hygrometer, use its reading.</p><div class="p3-tiles p3-tiles-4">' +
        ROOMS.map(function (r) { return tile('rrh', r.v, r.t + ' <small>' + r.v + ' %</small>', r.s, r.ic, st.rrh === r.v); }).join('') + '</div>' +
        '<div class="p3-row"><span>How often do you open it?</span>' + chip('open', 1, 'Rarely', st.open === 1) + chip('open', 4, 'Every week', st.open === 4) + chip('open', 30, 'Every day', st.open === 30) + '</div>';
    }
    var ready = st.step === 1 ? !!st.filPicked : st.step === 2 ? !!st.contPicked : true;
    return '<div class="card p3-guide">' + stepBar() + '<div class="p3-step">' + html + '</div>' +
      '<div class="p3-nav">' + (st.step > 1 ? '<button type="button" class="btn btn-outline" data-nav="back">← Back</button>' : '<span></span>') +
      '<button type="button" class="btn btn-primary" data-nav="next"' + (ready ? '' : ' disabled') + '>' + (st.step === 4 ? 'Show my result →' : 'Next →') + '</button></div></div>';
  }
  function story() {
    var r = calc(), fname = r.f ? r.f.brand + ' ' + r.f.product : 'your filament', ffam = r.f ? family(r.f.material) : '';
    var cont = { vac: 'vacuum bag', foilzip: 'foil bag with zip', foilseal: 'sealed foil bag', box: 'airtight box', drybox: 'dry box', measured: 'container you measured', custom: 'bag' }[st.cont] || 'container';
    if (st.cont === 'custom' && st.bagIdx != null) cont = DATA.storageBags[st.bagIdx].product;
    var dname = st.dtype === 'sieve' ? 'molecular sieve' : 'silica gel';
    var need = isFinite(r.need) ? Math.ceil(r.need / 5) * 5 : NaN, regen = dateIn(r.tTarget * 0.8);
    var main = r.tTarget < 1 ? 'is already too humid: the desiccant cannot keep up'
      : 'stays dry (below ' + st.target + ' % humidity) for about <strong>' + fmtDays(r.tTarget) + '</strong>';
    var parts = [];
    var big = r.g.wall >= r.g.leak && r.g.wall >= r.g.openings ? 'through the walls' : r.g.leak >= r.g.openings ? 'through the zip, valve or lid' : 'when you open it';
    parts.push('About <strong>' + g3(r.rate) + ' g of water</strong> gets in every day, mostly ' + big + '.');
    if (r.tTarget >= 1 && regen) parts.push('Dry or replace the ' + dname + ' around <strong>' + regen + '</strong>. A cheap hygrometer inside tells you when it is time.');
    if (r.tTarget > 730) parts.push('This container is not the problem: it keeps water out for years.');
    else if (isFinite(need) && need > st.des) parts.push('To stay dry for ' + st.goal + ' months you would need about <strong>' + need + ' g</strong>' + (st.cont === 'vac' || st.cont === 'drybox' ? ', or a sealed foil bag.' : '.'));
    return '<div class="card p3-story">' +
      '<div class="p3-story-top"><span class="p3-badge">Your result</span><button type="button" class="btn btn-sm btn-outline" data-nav="restart">Change answers</button></div>' +
      '<p class="p3-story-main">Your <strong>' + esc(fname) + '</strong> in ' + (/^[aeiou]/.test(cont) ? 'an' : 'a') + ' <strong>' + esc(cont) + '</strong> with ' + st.des + ' g of ' + dname + ' ' + main + '.</p>' +
      '<ul class="p3-story-list">' + parts.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul>' +
      (st.target === 20 ? '<p class="p3-story-note">' + esc(ffam) + ' takes up more water than PLA, so the target here is 20 % humidity instead of 30 %.</p>' : '<p class="p3-story-note">For ' + esc(ffam) + ' the target is 30 % humidity.</p>') +
    '</div>';
  }
  function modeSwitch() {
    return '<div class="p3-mode" role="group" aria-label="How to enter the data">' +
      '<button type="button" data-mode="guided" class="' + (st.mode === 'guided' ? 'on' : '') + '">Guided, step by step</button>' +
      '<button type="button" data-mode="expert" class="' + (st.mode === 'expert' ? 'on' : '') + '">All settings</button></div>';
  }
  function expertCard() {
    return '<div class="card">' +
        '<div style="font-size:0.72rem;font-weight:700;color:var(--text-light);text-transform:uppercase;letter-spacing:.06em;margin:.4rem 0 .3rem">Filament</div>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="p3-fil">Filament</label><select class="form-input" id="p3-fil">' + filOptions(st.fil, true) + '</select></div>' +
          '<div class="form-group"><label for="p3-mass">Filament in the container (kg)</label>' + num('p3-mass', st.mass, '0.5') + '</div>' +
          '<div class="form-group"><label for="p3-wet">State of the spool</label><select class="form-input" id="p3-wet"><option value="0"' + (st.wet ? '' : ' selected') + '>Dried before storing</option><option value="1"' + (st.wet ? ' selected' : '') + '>Not dried (left open in the room)</option></select></div>' +
        '</div>' +
        '<div style="font-size:0.72rem;font-weight:700;color:var(--text-light);text-transform:uppercase;letter-spacing:.06em;margin:.6rem 0 .3rem">Container</div>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="p3-cont">Container</label><select class="form-input" id="p3-cont">' + containerOptions() + '</select>' +
            '<details class="p3-more" style="margin-top:.4rem"><summary>Pick a bag from the database</summary>' + bagSelect('p3-bagdb') + '</details></div>' +
          containerFields() +
          '<div class="form-group"><label>Openings per month / free air (L)</label><div class="std-row">' + num('p3-open', st.open, '1') + '<span class="std-sep">/</span>' + num('p3-air', st.air, '0.1') + '</div><span style="' + HINT + '">Each opening lets room air in.</span></div>' +
        '</div>' +
        '<div style="font-size:0.72rem;font-weight:700;color:var(--text-light);text-transform:uppercase;letter-spacing:.06em;margin:.6rem 0 .3rem">Desiccant and goal</div>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="p3-dtype">Desiccant</label><select class="form-input" id="p3-dtype">' + desOptions() + '</select></div>' +
          '<div class="form-group"><label>Amount (g) / already used (%)</label><div class="std-row">' + num('p3-des', st.des, '5') + '<span class="std-sep">/</span>' + num('p3-used', st.used, '5') + '</div><span style="' + HINT + '">0 % for fresh or just regenerated.</span></div>' +
          (st.dtype === 'custom' ? '<div class="form-group"><label for="p3-cap">Capacity at the target RH (% of its weight)</label>' + num('p3-cap', st.cap, '1') + '</div>' : '') +
          '<div class="form-group"><label for="p3-target">Keep the air below</label><select class="form-input" id="p3-target">' + [10, 15, 20, 30, 40].map(function (v) { return '<option value="' + v + '"' + (v === st.target ? ' selected' : '') + '>' + v + ' % RH' + (v === 20 ? ' (nylon, TPU, PC, PVA)' : v === 30 ? ' (PLA, PETG)' : '') + '</option>'; }).join('') + '</select></div>' +
          '<div class="form-group"><label for="p3-goal">For how long (months)</label>' + num('p3-goal', st.goal, '1') + '</div>' +
          '<div class="form-group"><label>Room: °C / % RH</label><div class="std-row">' + num('p3-rt', st.rt, '1') + '<span class="std-sep">/</span>' + num('p3-rrh', st.rrh, '1') + '</div></div>' +
        '</div>' +
        (DESICCANTS[st.dtype].note ? '<div style="font-size:0.74rem;color:var(--text-light)">' + DESICCANTS[st.dtype].note + '</div>' : '') +
        '<div style="font-size:0.74rem;color:#92400e;margin-top:6px">Calcium chloride absorbers are not included: they turn into a corrosive liquid when full and must never go in an AMS or near electronics.</div>' +
      '</div>';
  }
  function storageHTML() {
    var showRes = st.mode === 'expert' || st.done;
    return '<div class="p3d-page">' +
      '<div class="card p3-head"><div><h2>Filament Storage \u2014 how long does your filament stay dry?</h2>' +
        '<p style="font-size:.78rem;color:var(--text-light);margin:0">Answer four quick questions, or open all the settings if you already know your numbers.</p></div>' + modeSwitch() + '</div>' +
      (st.mode === 'expert' ? expertCard() : st.done ? story() : guidedStep()) +
      (showRes ? '<div class="grid grid-2">' +
        '<div class="card"><h2>Inside the container</h2><canvas id="p3-bagcv" role="img" aria-label="Animation: water vapour enters the container, the desiccant takes it up until it is full, then the filament gets wet"></canvas></div>' +
        '<div class="card"><h2>Result</h2><div id="p3-out"></div></div>' +
      '</div>' +
      '<div class="card"><h2>Humidity inside over time</h2><canvas id="p3-timecv" role="img" aria-label="Chart of the relative humidity inside the container over time against the target"></canvas>' +
        '<p style="font-size:0.72rem;color:var(--text-light);margin:0.4rem 0 0">The humidity rises as the desiccant loads up: steadily with silica gel, while molecular sieve holds it very low until it is nearly full and then lets it climb fast. The green band is your target; when the blue line leaves it, regenerate or replace the desiccant. A hygrometer inside the container shows the same curve.</p></div>' : '') +
      '<div class="card"><h2>Measure your own container</h2>' +
        '<p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">Most bags and boxes do not publish a water vapour rate. Put a known weight of fresh desiccant in the closed container, without filament, and weigh it again after one or two weeks on a 0.1 g kitchen scale. The gain is the water that got in, through walls, zip, valve and gasket together.</p>' +
        '<div id="t-root">' + testHTML() + '</div></div>' +
      storageMethod() +
    '</div>';
  }
  function storageMethod() {
    return methodology('How this calculation works',
      '<p>A closed bag or box is never completely sealed. Water vapour from the room slowly passes through the plastic walls, and faster through zips, valves and lid gaskets. Inside, the desiccant catches that water and keeps the air dry. As long as the desiccant still has room, the filament stays dry. When it is full, the humidity inside climbs towards the humidity of the room and the filament starts to take up water again.</p>' +
      '<div class="callout blue"><strong>In one sentence:</strong> the time your filament stays dry is the water the desiccant can still hold, divided by the water that gets in each day.</div>' +
      '<h3>How much water gets in</h3>' +
      '<p>Three routes add up: permeation through the wall, leaks at closures, and the room air that enters every time you open the container.</p>' +
      '<div class="formula-block">Water per day = WVTR<sub>test</sub> × (Δp<sub>room</sub> / Δp<sub>test</sub>) × exp[−E<sub>a</sub>/R · (1/T<sub>room</sub> − 1/T<sub>test</sub>)] × Area + Leaks + Openings</div>' +
      '<p>Bag data sheets give the water vapour transmission rate (WVTR) at a hot, humid test condition, usually 38 °C and 90 % RH. At room conditions the difference in water vapour pressure is four to five times smaller and diffusion is about half as fast, so the same bag lets in roughly a tenth of its data-sheet value. Each opening replaces the dry air inside with room air, which at 23 °C and 50 % RH carries about 10 g of water per cubic metre.</p>' +
      '<h3>How much water the desiccant can hold</h3>' +
      '<p>A desiccant does not have one fixed capacity: how much it holds depends on how dry it must keep the air. Silica gel holds about 11 % of its weight at 20 % RH and about 16 % at 30 % RH. Molecular sieve holds about 20 % even at 10 % RH, which is why it is the better choice for nylon, TPU and PC.</p>' +
      '<div class="formula-block">Days below target = Desiccant mass × Capacity(target RH) / Water per day</div>' +
      '<h3>Which humidity to aim for</h3>' +
      '<p>PLA, PETG, ABS and ASA print well from air below about 30 % RH. Nylon, TPU, PC and PVA take up more water and need about 20 % RH or less. The guided mode sets the target from the material you choose.</p>' +
      '<div class="callout warning"><strong>A dry box keeps a dry spool dry; it does not dry a wet one.</strong> A spool that has been left open gives its water to the desiccant, which then fills up much sooner. Dry the spool first.</div>' +
      '<h3>Limits</h3>' +
      '<ul><li>Container presets other than the heat-sealed foil bag are estimates: a damaged zip or a worn gasket can let in ten times more. The weighing test above replaces them with your own number.</li>' +
      '<li>The filament itself buffers some humidity; this is ignored, so the result is slightly on the safe side.</li>' +
      '<li>Calcium chloride absorbers are not modelled: they turn into a corrosive liquid when full and must never be used in an AMS or near electronics.</li></ul>' +
      '<div class="mc-refs">Sources: SCS 817I moisture barrier bag data sheet (ASTM F1249, 40 °C / 90 % RH); typical silica gel and molecular sieve sorption isotherms at 25 °C; Prusa Knowledge Base, “Drying filament”; filament data sheets in Database › 3D Filaments. Guides: <a href="guides/desiccant-for-filament-storage.html">how much desiccant a box needs</a>, <a href="guides/filament-storage-bags-wvtr.html">storage bags compared</a>, <a href="guides/3d-printing-filament-moisture.html">why filament absorbs water</a>.</div>');
  }
  function refreshStorage() {
    stopAnims();
    var r = calc(), o = byId('p3-out');
    var horizon = Math.min(Math.max(isFinite(r.tTarget) ? r.tTarget * 1.8 : 365, 30), 3650);
    var sim = simulate(horizon); sim.horizon = horizon;
    if (o) o.innerHTML = results(r) + verdict(r) + explain(r);
    var a = byId('p3-bagcv'), b = byId('p3-timecv');
    if (a) drawBag(a, r, sim); if (b) drawRH(b, sim);
    var tr = byId('t-root'); if (tr && !tr.contains(document.activeElement)) tr.innerHTML = testHTML();
  }
  function setContainer(k) {
    var c = CONTAINERS[k]; st.cont = k;
    if (c.kind === 'bag') { st.wv = c.wv; st.tt = c.tt; st.trh = c.trh; st.leak = c.leak; }
    if (c.kind === 'box') { st.vol = c.vol; st.leak = c.leak; }
    st.air = c.air;
  }
  function setBag(i) {   // a bag from Database › Storage Bags
    var b = DATA.storageBags[+i]; if (!b || b.wvtr_g_m2_day == null) return;
    var m = /(\d+(?:\.\d+)?)\s*°C\s*\/\s*(\d+(?:\.\d+)?)\s*%/.exec(b.wvtrConditions || ''), f = /100\s*°F/.test(b.wvtrConditions || '');
    setContainer('custom'); st.bagIdx = +i; st.wv = b.wvtr_g_m2_day; st.leak = 0; st.contPicked = true;
    if (m) { st.tt = +m[1]; st.trh = +m[2]; } else { st.tt = f ? 37.8 : 38; st.trh = 90; }
  }
  window.P3D_useBag = function (i) {
    load().then(function () {
      setBag(i); st.done = st.mode === 'guided' ? false : st.done; if (st.mode === 'guided') { st.step = 2; st.maxStep = Math.max(st.maxStep, 2); }
      if (typeof goTo === 'function') goTo('print3d');
    });
  };
  function bagSelect(id) {
    var groups = {};
    DATA.storageBags.forEach(function (b, i) { if (b.wvtr_g_m2_day == null || b.kind === 'rigid') return; (groups[KIND[b.kind]] = groups[KIND[b.kind]] || []).push([i, b]); });
    return '<select class="form-input" id="' + id + '"><option value="">— choose a bag (' + DATA.storageBags.filter(function (b) { return b.wvtr_g_m2_day != null && b.kind !== 'rigid'; }).length + ') —</option>' +
      Object.keys(groups).map(function (g) {
        return '<optgroup label="' + esc(g) + '">' + groups[g].sort(function (a, c) { return a[1].wvtr_g_m2_day - c[1].wvtr_g_m2_day; }).map(function (x) {
          return '<option value="' + x[0] + '"' + (st.cont === 'custom' && st.bagIdx === x[0] ? ' selected' : '') + '>' + esc((x[1].brand === 'Generic structure' ? '' : x[1].brand + ' ') + x[1].product) + ' — ' + wfmt(x[1].wvtr_g_m2_day) + '</option>';
        }).join('') + '</optgroup>';
      }).join('') + '</select>';
  }
  function rerenderStorage() { var root = byId('p3-root'); if (!root) return; root.innerHTML = storageHTML(); refreshStorage(); }
  window.renderPrint3D = function () { stopAnims(); return loadingHTML('p3-root'); };
  window.wirePrint3D = function () {
    load().then(function () {
      var root = byId('p3-root'); if (!root) return;
      rerenderStorage();
      var timer;
      var ids = { 'p3-mass': 'mass', 'p3-w': 'w', 'p3-h': 'h', 'p3-wv': 'wv', 'p3-tt': 'tt', 'p3-trh': 'trh', 'p3-leak': 'leak', 'p3-vol': 'vol', 'p3-rate': 'rate',
        'p3-open': 'open', 'p3-air': 'air', 'p3-des': 'des', 'p3-used': 'used', 'p3-cap': 'cap', 'p3-goal': 'goal', 'p3-rt': 'rt', 'p3-rrh': 'rrh' };
      root.addEventListener('input', function (e) {
        var id = e.target.id, v = parseFloat(e.target.value);
        if (id === 'g-q') { st.q = e.target.value; filterTiles(); return; }
        if (id === 't-m0' || id === 't-m1' || id === 't-days') {
          if (!isFinite(v)) return; st.test[id === 't-m0' ? 'm0' : id === 't-m1' ? 'm1' : 'days'] = v;
          var out = byId('t-root'); var keep = id; out.innerHTML = testHTML(); var el = byId(keep); if (el) { el.focus(); var l = el.value.length; try { el.setSelectionRange(l, l); } catch (x) {} } return;
        }
        var k = ids[id]; if (!k || !isFinite(v) || v < 0) return;
        if (k === 'used') v = Math.min(v, 100); if (k === 'rrh') v = Math.min(v, 100);
        st[k] = v;
        if ((k === 'wv' || k === 'tt' || k === 'trh') && st.cont !== 'custom') { st.cont = 'custom'; byId('p3-cont').value = 'custom'; }
        clearTimeout(timer); timer = setTimeout(refreshStorage, 150);
      });
      root.addEventListener('change', function (e) {
        var id = e.target.id, v = e.target.value;
        if (id === 'p3-fil') { st.fil = v; st.filPicked = true; refreshStorage(); }
        else if (id === 'g-fb') { st.fb = v; filterTiles(); }
        else if ((id === 'g-bag' || id === 'p3-bagdb') && v !== '') { var y0 = window.scrollY; setBag(v); rerenderStorage(); window.scrollTo(0, y0); }
        else if (id === 'p3-cont') { setContainer(v); rerenderStorage(); }
        else if (id === 'p3-dtype') { st.dtype = v; rerenderStorage(); }
        else if (id === 'p3-target') { st.target = +v; refreshStorage(); }
        else if (id === 'p3-wet') { st.wet = v === '1'; refreshStorage(); }
      });
      root.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-g],[data-nav],[data-step],[data-mode]') : null;
        if (b && root.contains(b)) {
          var y = window.scrollY, g = b.getAttribute('data-g'), v = b.getAttribute('data-v'), nav = b.getAttribute('data-nav');
          if (g === 'fil') { st.fil = v; st.filPicked = true; var ff = DATA.filaments.filter(function (x) { return x.brand + '|' + x.product === v; })[0]; st.target = targetFor(ff); }
          else if (g === 'ff') { st.ff = v; filterTiles(); var cs = root.querySelectorAll('[data-g=ff]'); for (var ci = 0; ci < cs.length; ci++) cs[ci].classList.toggle('on', cs[ci].getAttribute('data-v') === v); return; }
          else if (g === 'cont') { setContainer(v); st.contPicked = true; }
          else if (g === 'dtype') st.dtype = v;
          else if (g) st[g] = +v;
          if (nav === 'next') { if (st.step >= 4) st.done = true; else { st.step++; st.maxStep = Math.max(st.maxStep, st.step); } }
          else if (nav === 'back') st.step = Math.max(1, st.step - 1);
          else if (nav === 'restart') { st.done = false; st.step = 1; }
          var sp = b.getAttribute('data-step'); if (sp) { st.step = +sp; st.done = false; }
          var md = b.getAttribute('data-mode'); if (md) { st.mode = md; try { localStorage.setItem('p3mode', md); } catch (x) {} }
          rerenderStorage(); window.scrollTo(0, y);
          if (nav === 'next' && st.done) { var sc = root.querySelector('.p3-story'); if (sc && sc.scrollIntoView) sc.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
          return;
        }
        if (e.target.id !== 't-use') return;
        var m = st.test; st.rate = Math.max(0, (m.m1 - m.m0) / Math.max(m.days, 0.1)); st.cont = 'measured'; st.contPicked = true; st.air = CONTAINERS.measured.air;
        rerenderStorage(); var c = root.querySelector('.card'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth' });
      });
      var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (byId('p3-bagcv')) refreshStorage(); }, 200); });
    }).catch(function (e) { var r = byId('p3-root'); if (r) r.innerHTML = failHTML(e); });
  };

  // ── 3D Printing › Drying Guide ───────────────────────────────────
  var dry = { fil: 'Bambu Lab|PA6-CF' };
  function famDrying() {
    var by = {};
    DATA.filaments.forEach(function (f) {
      var d = parseDrying(f.drying); if (d.tMin == null) return;
      var fam = family(f.material), o = by[fam] = by[fam] || { tMin: 999, tMax: 0, hMin: 999, hMax: 0, n: 0, wMin: 99, wMax: 0 };
      o.tMin = Math.min(o.tMin, d.tMin); o.tMax = Math.max(o.tMax, d.tMax); o.n++;
      if (d.hMin != null) { o.hMin = Math.min(o.hMin, d.hMin); o.hMax = Math.max(o.hMax, d.hMax); }
      if (f.waterAbsorptionPct != null) { o.wMin = Math.min(o.wMin, f.waterAbsorptionPct); o.wMax = Math.max(o.wMax, f.waterAbsorptionPct); }
    });
    return Object.keys(by).map(function (k) { by[k].fam = k; return by[k]; }).sort(function (a, b) { return a.tMin - b.tMin; });
  }
  function rng(a, b, u) { return a === b ? a + u : a + '–' + b + u; }
  function dryCard() {
    var f = DATA.filaments.filter(function (x) { return x.brand + '|' + x.product === dry.fil; })[0]; if (!f) return '';
    var d = parseDrying(f.drying), lim = f.tg_C != null ? (typeof f.tg_C === 'number' ? f.tg_C : parseFloat(f.tg_C)) : null;
    var warn = d.tMax != null && lim && d.tMax > lim - 3 ? '<div style="margin-top:8px;font-size:0.78rem;color:#92400e">The drying temperature is close to the glass transition (' + f.tg_C + ' °C): keep the spool on its side and do not exceed it, or the turns can stick together.</div>' : '';
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
      kpi('Drying temperature', d.tMin == null ? 'not stated' : rng(d.tMin, d.tMax, ' °C'), f.drying ? esc(f.drying) : 'not in the data sheet', true) +
      kpi('Drying time', d.hMin == null ? '—' : rng(d.hMin, d.hMax, ' h'), 'in a dryer or oven', true) +
      kpi('Water absorption', f.waterAbsorptionPct == null ? 'not stated' : f.waterAbsorptionPct + ' %', esc(f.waterAbsorptionConditions || '')) +
      kpi('Glass transition / HDT', (f.tg_C == null ? '—' : f.tg_C + ' °C') + ' / ' + (f.hdt045_C == null ? '—' : f.hdt045_C + ' °C'), 'drying stays below these') +
    '</div>' + warn +
    '<div style="margin-top:8px;font-size:0.75rem">' + (safe(f.tdsUrl) ? '<a href="' + esc(f.tdsUrl) + '" target="_blank" rel="nofollow noopener noreferrer" style="color:var(--primary);font-weight:600;text-decoration:none">Data sheet ↗</a>' : '') + '</div>';
  }
  function drawDryChart(cv) {
    var rows = famDrying(), S = setupCanvas(cv, 34 + rows.length * 30), ctx = S.ctx, W = S.w, L = Math.min(150, W * 0.3), narrow = W < 560, R = narrow ? 64 : 120, T = 8;
    var tmin = 40, tmax = 150; function X(v) { return L + (W - L - R) * (v - tmin) / (tmax - tmin); }
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, S.h); ctx.font = '10.5px ' + FONT;
      for (var v = 40; v <= 150; v += narrow ? 40 : 20) { ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(X(v), T); ctx.lineTo(X(v), S.h - 22); ctx.stroke(); ctx.fillStyle = '#64748b'; ctx.textAlign = 'center'; ctx.fillText(v + ' °C', X(v), S.h - 6); }
      rows.forEach(function (r, i) {
        var y = T + i * 30 + 6, grow = reduced ? 1 : Math.min(1, Math.max(0, t * 1.6 - i * 0.12));
        ctx.fillStyle = '#334155'; ctx.textAlign = 'right'; ctx.font = '600 11px ' + FONT; ctx.font = (narrow ? '600 10px ' : '600 11px ') + FONT; ctx.fillText(r.fam, L - 8, y + 13);
        var x0 = X(r.tMin), x1 = X(Math.max(r.tMax, r.tMin + 2)), xe = x0 + (x1 - x0) * grow;
        rrect(ctx, x0 - 3, y + 2, Math.max(6, xe - x0 + 6), 16, 8); ctx.fillStyle = FAM_COL[r.fam] || '#94a3b8'; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.font = '10.5px ' + FONT;
        if (grow >= 1) ctx.fillText(rng(r.tMin, r.tMax, ' °C') + (!narrow && r.hMin < 999 ? ', ' + rng(r.hMin, r.hMax, ' h') : ''), x1 + 8, y + 14);
      });
    });
  }
  function dryingHTML() {
    var fams = famDrying();
    return '<div class="p3d-page">' +
      pageHead('Drying Guide — temperature and time for each filament', 'Settings from the manufacturers’ data sheets. Choose a filament to see its own values, or compare the ranges by material below.') +
      '<div class="card"><h2>Your filament</h2><div class="form-group" style="max-width:460px"><label for="dr-fil">Filament</label><select class="form-input" id="dr-fil">' + filOptions(dry.fil, false) + '</select></div><div id="dr-out">' + dryCard() + '</div></div>' +
      '<div class="card"><h2>Drying temperature by material</h2><canvas id="dr-cv" role="img" aria-label="Chart of drying temperature ranges by material family"></canvas>' +
        '<p style="font-size:0.72rem;color:var(--text-light);margin:0.4rem 0 0">Range of the temperatures recommended by the brands in the database for each family; the label shows temperature and time.</p></div>' +
      '<div class="card"><h2>Summary table</h2><div style="overflow-x:auto"><table class="std-tbl" style="width:100%;font-size:0.8rem;border-collapse:collapse"><thead><tr>' +
        ['Material', 'Drying temperature', 'Time', 'Water absorption (data sheets)', 'Filaments'].map(function (h) { return '<th style="text-align:left;padding:6px 8px;border-bottom:1px solid var(--border);color:var(--text-light);font-weight:600">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
        fams.map(function (r) { var td = '<td style="padding:6px 8px;border-bottom:1px solid var(--border-light,#f1f5f9)">'; return '<tr>' + td + '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + (FAM_COL[r.fam] || '#94a3b8') + ';margin-right:6px"></span><strong>' + esc(r.fam) + '</strong></td>' + td + rng(r.tMin, r.tMax, ' °C') + '</td>' + td + (r.hMin < 999 ? rng(r.hMin, r.hMax, ' h') : '—') + '</td>' + td + (r.wMax > 0 ? rng(r.wMin, r.wMax, ' %') : '—') + '</td>' + td + r.n + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>' +
      methodology('Good drying practice',
        '<p>Filament takes up water from the air until it is in balance with the room. In the printer nozzle that water turns into steam: it makes bubbles, stringing, a rough surface and weak layers. Drying pulls the water back out with warm, dry air.</p>' +
        '<div class="callout blue"><strong>The rule:</strong> dry hot enough to move the water, but stay below the temperature at which the plastic softens.</div>' +
        '<h3>Temperature</h3><p>Stay below the glass transition temperature. PLA softens around 55\u201360 \u00b0C, so drying it hotter fuses the turns of the spool together. PETG tolerates 65 \u00b0C, ABS and ASA about 80 \u00b0C, nylon and PC 80\u2013100 \u00b0C or more.</p>' +
        '<h3>Time</h3><p>Water has to travel out of the whole 1.75 mm strand and out of the inner turns of the spool, which see little of the warm air. That is why the times are counted in hours, and why a full spool needs longer than a few loose metres.</p>' +
        '<h3>Check that it worked</h3><p>Weigh the spool before and after drying on a kitchen scale. The weight lost is the water that came out: a 1 kg nylon spool that loses 15 g held about 1.5 % water.</p>' +
        '<div class="callout warning">After drying, store the spool sealed with fresh desiccant. The <a href="#/print3d">Filament Storage</a> tool tells you how long it stays dry.</div>' +
        '<div class="mc-refs">Drying settings from the manufacturers\u2019 data sheets in Database \u203a 3D Filaments (Bambu Lab, Polymaker, Prusament, colorFabb, UltiMaker, eSUN) and the Prusa Knowledge Base, \u201cDrying filament\u201d. Guide: <a href="guides/drying-3d-printing-filament.html">drying 3D printing filament</a>.</div>') +
    '</div>';
  }
  window.renderP3Drying = function () { stopAnims(); return loadingHTML('dr-root'); };
  window.wireP3Drying = function () {
    load().then(function () {
      var root = byId('dr-root'); if (!root) return;
      root.innerHTML = dryingHTML(); drawDryChart(byId('dr-cv'));
      byId('dr-fil').addEventListener('change', function (e) { dry.fil = e.target.value; byId('dr-out').innerHTML = dryCard(); });
    }).catch(function (e) { var r = byId('dr-root'); if (r) r.innerHTML = failHTML(e); });
  };

  // ── 3D Printing › Material Comparison ────────────────────────────
  var cmp = { brand: 'Bambu Lab', metric: 'w' };
  var METRICS = { w: { key: 'waterAbsorptionPct', label: 'Water absorption', unit: ' %', asc: true }, hdt: { key: 'hdt045_C', label: 'HDT at 0.45 MPa', unit: ' °C', asc: false }, d: { key: 'density_g_cm3', label: 'Density', unit: ' g/cm³', asc: true } };
  function cmpRows() {
    var m = METRICS[cmp.metric];
    return DATA.filaments.filter(function (f) { return f.brand === cmp.brand && typeof f[m.key] === 'number'; })
      .sort(function (a, b) { return m.asc ? a[m.key] - b[m.key] : b[m.key] - a[m.key]; });
  }
  function drawCmp(cv) {
    var rows = cmpRows(), m = METRICS[cmp.metric];
    var S = setupCanvas(cv, Math.max(80, 20 + rows.length * 24)), ctx = S.ctx, W = S.w, L = Math.min(170, W * 0.36), R = 70, T = 6;
    var max = niceMax(rows.reduce(function (a, f) { return Math.max(a, f[m.key]); }, 0));
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, S.h);
      if (!rows.length) { ctx.fillStyle = '#64748b'; ctx.font = '12px ' + FONT; ctx.fillText('No values for this brand and property.', 10, 30); return; }
      rows.forEach(function (f, i) {
        var y = T + i * 24, grow = reduced ? 1 : Math.min(1, Math.max(0, t * 1.8 - i * 0.04)), v = f[m.key], w = (W - L - R) * v / max * grow;
        ctx.fillStyle = '#334155'; ctx.textAlign = 'right'; ctx.font = '600 11px ' + FONT;
        var name = f.product.length > 26 ? f.product.slice(0, 25) + '…' : f.product; ctx.fillText(name, L - 8, y + 14);
        rrect(ctx, L, y + 3, Math.max(4, w), 15, 4); ctx.fillStyle = FAM_COL[family(f.material)] || '#94a3b8'; ctx.fill();
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'left'; ctx.font = '600 10.5px ' + FONT; if (grow > 0.98) ctx.fillText(v + m.unit, L + w + 6, y + 14);
      });
    });
  }
  function cmpLegend() {
    var fams = uniq(cmpRows().map(function (f) { return family(f.material); }));
    return fams.map(function (k) { return '<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-size:0.72rem;color:var(--text-light)"><span style="width:10px;height:10px;border-radius:3px;background:' + (FAM_COL[k] || '#94a3b8') + '"></span>' + esc(k) + '</span>'; }).join('');
  }
  function cmpNote() {
    var f = DATA.filaments.filter(function (x) { return x.brand === cmp.brand && x.waterAbsorptionConditions; })[0];
    return cmp.metric === 'w' && f ? 'Measured by ' + esc(cmp.brand) + ' as: ' + esc(f.waterAbsorptionConditions) + '. Other brands use other conditions, which is why one brand is shown at a time.' : '';
  }
  function compareHTML() {
    var brands = uniq(DATA.filaments.map(function (f) { return f.brand; }));
    return '<div class="p3d-page">' +
      pageHead('Material Comparison — filaments side by side', 'One brand at a time, because each brand measures under its own conditions. Bambu Lab tests all its filaments the same way, so its chart is the cleanest comparison between materials.') +
      '<div class="card"><div class="grid grid-2">' +
        '<div class="form-group"><label for="cm-brand">Brand</label><select class="form-input" id="cm-brand">' + brands.map(function (b) { return '<option' + (b === cmp.brand ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-group"><label for="cm-metric">Property</label><select class="form-input" id="cm-metric">' + Object.keys(METRICS).map(function (k) { return '<option value="' + k + '"' + (k === cmp.metric ? ' selected' : '') + '>' + METRICS[k].label + '</option>'; }).join('') + '</select></div>' +
      '</div></div>' +
      '<div class="card"><h2 id="cm-title"></h2><div id="cm-legend" style="margin-bottom:8px"></div><canvas id="cm-cv" role="img" aria-label="Bar chart comparing filaments"></canvas><p id="cm-note" style="font-size:0.72rem;color:var(--text-light);margin:0.5rem 0 0"></p></div>' +
      methodology('Reading the chart',
        '<p>The chart puts the filaments of one brand side by side. Each brand measures in its own way, so mixing brands in one chart would compare different tests rather than different plastics.</p>' +
        '<h3>Water absorption</h3><p>This is how much water the filament holds when it has fully settled in the brand\u2019s test conditions, as a percentage of its weight. It says how much water there is to remove, not how fast the filament gets wet: a foamed or filled filament reaches its value faster than a dense one.</p>' +
        '<div class="callout blue"><strong>Bambu Lab</strong> measures every filament at 25 \u00b0C and 55 % RH until saturation, so its chart is the cleanest comparison between materials.</div>' +
        '<h3>Heat deflection temperature (HDT)</h3><p>The temperature at which a test bar starts to bend under a light load (0.45 MPa). It is a practical guide to how hot a printed part can get before it sags, for example inside a car in summer.</p>' +
        '<h3>Density</h3><p>Grams per cubic centimetre. A denser filament gives fewer metres per kilogram, so a spool of PETG prints a little less length than the same weight of PLA.</p>' +
        '<div class="mc-refs">All values come from the manufacturers\u2019 technical data sheets listed in Database \u203a 3D Filaments, each with its link.</div>') +
    '</div>';
  }
  function refreshCmp() {
    stopAnims();
    var m = METRICS[cmp.metric];
    byId('cm-title').textContent = m.label + ' — ' + cmp.brand + ' (' + cmpRows().length + ' filaments)';
    byId('cm-legend').innerHTML = cmpLegend(); byId('cm-note').innerHTML = cmpNote(); drawCmp(byId('cm-cv'));
  }
  window.renderP3Compare = function () { stopAnims(); return loadingHTML('cm-root'); };
  window.wireP3Compare = function () {
    load().then(function () {
      var root = byId('cm-root'); if (!root) return;
      root.innerHTML = compareHTML(); refreshCmp();
      byId('cm-brand').addEventListener('change', function (e) { cmp.brand = e.target.value; refreshCmp(); });
      byId('cm-metric').addEventListener('change', function (e) { cmp.metric = e.target.value; refreshCmp(); });
    }).catch(function (e) { var r = byId('cm-root'); if (r) r.innerHTML = failHTML(e); });
  };
})();
