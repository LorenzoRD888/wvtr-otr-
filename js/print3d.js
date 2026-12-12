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
      root.addEventListener('input', apply); root.addEventListener('change', apply);
      apply();
    }).catch(function (e) { var r = byId('fil-root'); if (r) r.innerHTML = failHTML(e); });
  };

  // ── Database › Storage Bags ──────────────────────────────────────
  function bagCard(b) {
    return '<div class="material-item' + (b.status === 'verified_from_source' ? ' verified-item' : '') + '" onclick="this.classList.toggle(\'expanded\')">' +
      '<div class="mat-header"><div style="flex:1;min-width:0;overflow:hidden">' +
        '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
          '<h3 style="margin:0;font-size:0.9rem;font-weight:600">' + esc(b.product) + '</h3>' +
          '<span style="font-size:0.7rem;color:var(--text-light)">- ' + esc(b.brand) + '</span></div>' +
        '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px">' +
          pill('WVTR', b.wvtr_g_m2_day == null ? null : b.wvtr_g_m2_day + ' g/m²·day') + statusBadge(b.status) + '</div></div>' +
        '<svg class="chevron" style="margin-left:8px;flex-shrink:0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>' +
      '</div>' +
      '<div class="mat-body"><div class="mat-body-content">' +
        section('Barrier',
          box('WVTR as declared', esc(b.wvtr || 'not published')) +
          box('WVTR', b.wvtr_g_m2_day == null ? '-' : esc(b.wvtr_g_m2_day) + ' g/m²·day') +
          box('Conditions / method', '<span style="font-weight:500">' + esc(b.wvtrConditions || '-') + '</span>') +
          box('OTR as declared', '<span style="font-weight:500">' + esc(b.otr || '-') + '</span>')) +
        section('Construction', box('Layers', '<span style="font-weight:500">' + esc(b.construction || '-') + '</span>') + box('Thickness', esc(b.thickness || '-'))) +
        section('Source', box('Manufacturer', esc(b.brand)) + box('Datasheet', link(b.tdsUrl, 'View datasheet')) +
          (b.note ? box('Note', '<span style="font-weight:500">' + esc(b.note) + '</span>') : '')) +
        '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-light,#f1f5f9)">' +
          '<button class="btn btn-sm btn-primary" onclick="event.stopPropagation();P3D_useBag(' + JSON.stringify(b.product).replace(/"/g, '&quot;') + ')"' + (b.wvtr_g_m2_day == null ? ' disabled style="opacity:0.5"' : '') + '>Use in Filament Storage</button>' +
        '</div>' +
      '</div></div></div>';
  }
  window.renderBagsDB = function () { return loadingHTML('bag-root'); };
  window.wireBagsDB = function () {
    load().then(function (d) {
      var root = byId('bag-root'); if (!root) return;
      var B = d.storageBags;
      root.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1rem;flex-wrap:wrap;gap:8px">' +
          '<div style="font-size:1rem;font-weight:600">Storage and barrier bags <span class="badge badge-blue">' + B.length + '</span>' +
          ' <a href="#/print3d" style="font-size:0.78rem;font-weight:600;margin-left:0.5rem;color:var(--primary);text-decoration:none">Filament storage →</a></div></div>' +
        selCompare('Consumer filament vacuum bags rarely publish a WVTR. Foil moisture-barrier bags for electronics do, usually at 38–40 °C / 90 % RH (ASTM F1249).') +
        '<div style="font-size:0.75rem;color:var(--text-light);margin-bottom:0.5rem">Showing <strong>' + B.length + '</strong> bags</div>' +
        '<div style="display:flex;flex-direction:column;gap:6px">' + B.map(bagCard).join('') + '</div>';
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
  var EA = 35;            // kJ/mol, activation energy of permeability through a polyolefin-type wall
  var st = { fil: 'Bambu Lab|PA6-CF', mass: 1, w: 35, h: 40, bag: 'pape', wv: 3, tt: 38, trh: 90, rt: 23, rrh: 50, des: 50, cap: 8 };
  var PAPE = { label: 'PA/PE vacuum bag, about 80 µm (typical estimate)', wv: 3, tt: 38, trh: 90 };
  function psat(T) { return 0.61094 * Math.exp(17.625 * T / (T + 243.04)); } // kPa, Magnus
  function factor() {
    var dp = (st.rrh / 100 * psat(st.rt)) / (st.trh / 100 * psat(st.tt));
    var arr = Math.exp(-EA * 1000 / 8.314 * (1 / (st.rt + 273.15) - 1 / (st.tt + 273.15)));
    return { dp: dp, arr: arr, f: dp * arr };
  }
  function calc() {
    var f = DATA.filaments.filter(function (x) { return x.brand + '|' + x.product === st.fil; })[0];
    var water = f && f.waterAbsorptionPct != null ? st.mass * 1000 * f.waterAbsorptionPct / 100 : NaN;
    var area = 2 * st.w * st.h / 1e4, k = factor(), rate = st.wv * k.f * area, desCap = st.des * st.cap / 100;
    var tDes = desCap / rate, tFil = water / rate;
    return { f: f, water: water, area: area, k: k, rate: rate, desCap: desCap, tDes: tDes, tFil: tFil, total: tDes + tFil };
  }
  function results(r) {
    var noW = !isFinite(r.water);
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
      kpi('Water the spool can take up', noW ? 'not published' : r.water.toFixed(1) + ' g', noW ? 'pick a filament with a value' : r.f.waterAbsorptionPct + ' % of ' + st.mass + ' kg') +
      kpi('Water entering per day', (r.rate < 0.01 ? r.rate.toExponential(1) : r.rate.toFixed(3)) + ' g', r.area.toFixed(2) + ' m² of bag wall') +
      kpi('Desiccant stays effective', fmtDays(r.tDes), r.desCap.toFixed(1) + ' g of water capacity', true) +
      kpi('Then the filament saturates in', noW ? '—' : fmtDays(r.tFil), 'if the bag stays closed', true) +
    '</div>';
  }
  function verdict(r) {
    var d = r.tDes, msg, col;
    if (d > 730) { msg = 'The bag wall is not the problem: with this bag, storage time is limited by the seal, zipper or valve.'; col = '#166534'; }
    else if (d > 90) { msg = 'Good for a season of storage. Replace or regenerate the desiccant every ' + fmtDays(d * 0.7) + ' to stay on the safe side.'; col = '#166534'; }
    else if (d > 21) { msg = 'The desiccant is the weak point: regenerate it every ' + fmtDays(d * 0.7) + ', or use more of it.'; col = '#92400e'; }
    else { msg = 'This bag lets water in quickly: the desiccant is spent in ' + fmtDays(d) + '. Use a foil barrier bag or a sealed box for this filament.'; col = '#991b1b'; }
    return '<div style="margin-top:10px;font-size:0.82rem;font-weight:600;color:' + col + '">' + msg + '</div>';
  }
  function explain(r) {
    return '<p style="font-size:0.75rem;color:var(--text-light);margin:0.6rem 0 0;line-height:1.55">The bag WVTR at test conditions is multiplied by ' + r.k.f.toFixed(3) +
      ': ' + r.k.dp.toFixed(3) + ' for the lower water-vapour pressure difference and ' + r.k.arr.toFixed(2) + ' for slower diffusion at room temperature (E<sub>a</sub> ' + EA + ' kJ/mol). Leaks at the seal, zipper or valve are not included.</p>';
  }
  function drawBag(cv, r) {
    var S = setupCanvas(cv, 230), ctx = S.ctx, W = S.w, H = S.h;
    var foil = st.wv < 0.1;
    var bx = W * 0.22, by = 26, bw = W * 0.56, bh = H - 60;
    var horizon = Math.min(r.total * 1.15, 36500); if (!isFinite(horizon) || horizon <= 0) horizon = 365;
    var nBalls = Math.round(Math.max(1, Math.min(26, 6 + 5 * Math.log10(r.rate * 1000 + 1e-9))));
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(56,189,248,0.07)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#64748b'; ctx.font = '600 11px ' + FONT; ctx.textAlign = 'left';
      ctx.fillText('Room ' + st.rt + ' °C / ' + st.rrh + ' % RH', 10, 16);
      // ambient water
      for (var i = 0; i < 26; i++) { var x = hash(i) * W, y = 30 + hash(i + 50) * (H - 50); if (x > bx - 8 && x < bx + bw + 8) continue; ball(ctx, x + Math.sin(t * 0.8 + i) * 4, y + Math.cos(t * 0.6 + i) * 4, 3.2, 0.5); }
      // bag
      ctx.save(); rrect(ctx, bx, by, bw, bh, 14);
      var g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      if (foil) { g.addColorStop(0, '#e5e7eb'); g.addColorStop(0.5, '#f8fafc'); g.addColorStop(1, '#cbd5e1'); } else { g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(226,232,240,0.85)'); }
      ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = foil ? 4 : 2.5; ctx.strokeStyle = foil ? '#94a3b8' : '#cbd5e1'; ctx.stroke(); ctx.restore();
      // spool
      var cx = bx + bw * 0.42, cy = by + bh * 0.52, R = Math.min(bw, bh) * 0.32;
      var tDay = (t * horizon / 10) % horizon;
      var filFrac = isFinite(r.tFil) && tDay > r.tDes ? Math.min(1, (tDay - r.tDes) / r.tFil) : 0;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = filFrac > 0 ? 'rgb(' + Math.round(203 - 120 * filFrac) + ',' + Math.round(213 - 40 * filFrac) + ',' + Math.round(225 + 20 * filFrac) + ')' : '#cbd5e1'; ctx.fill();
      for (var k = 1; k <= 5; k++) { ctx.beginPath(); ctx.arc(cx, cy, R * (0.35 + k * 0.12), 0, 7); ctx.strokeStyle = 'rgba(100,116,139,0.35)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, 0, 7); ctx.fillStyle = '#475569'; ctx.fill();
      // desiccant sachet
      var sx = bx + bw * 0.76, sy = by + bh * 0.3, sw = bw * 0.14, sh = bh * 0.45;
      var desFrac = Math.min(1, tDay / r.tDes);
      rrect(ctx, sx, sy, sw, sh, 5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.save(); rrect(ctx, sx, sy, sw, sh, 5); ctx.clip(); ctx.fillStyle = desFrac >= 1 ? '#f87171' : '#38bdf8'; ctx.fillRect(sx, sy + sh * (1 - desFrac), sw, sh * desFrac); ctx.restore();
      ctx.fillStyle = '#475569'; ctx.font = '600 10px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('desiccant', sx + sw / 2, sy + sh + 13);
      // water crossing the wall
      for (var j = 0; j < nBalls; j++) {
        var ph = (t * 0.35 + hash(j + 7)) % 1, side = j % 2 ? 1 : -1, yy = by + 20 + hash(j + 3) * (bh - 40);
        var x0 = side < 0 ? bx - 30 : bx + bw + 30, x1 = side < 0 ? bx + 22 : bx + bw - 22;
        var tx = side < 0 ? sx - 4 : sx + sw / 2, ty = sy + sh / 2;
        var xx, yb, a = 0.9;
        if (ph < 0.5) { xx = x0 + (x1 - x0) * (ph / 0.5); yb = yy; }
        else { var q = (ph - 0.5) / 0.5, dest = desFrac < 1 ? [tx, ty] : [cx, cy]; xx = x1 + (dest[0] - x1) * q; yb = yy + (dest[1] - yy) * q; a = 0.9 * (1 - q * 0.8); }
        ball(ctx, xx, yb, 3.4, a);
      }
      // labels
      ctx.textAlign = 'center'; ctx.fillStyle = '#0f172a'; ctx.font = '700 12px ' + FONT;
      ctx.fillText('Day ' + Math.round(tDay).toLocaleString(), W / 2, H - 14);
      ctx.fillStyle = '#64748b'; ctx.font = '500 10.5px ' + FONT;
      ctx.fillText(desFrac < 1 ? 'Desiccant ' + Math.round(desFrac * 100) + ' % used' : 'Desiccant spent: filament ' + Math.round(filFrac * 100) + ' % of saturation', W / 2, H - 1);
    });
  }
  function drawTimeline(cv, r) {
    var S = setupCanvas(cv, 220), ctx = S.ctx, W = S.w, H = S.h, L = 52, R = 14, T = 14, B = 34;
    var horizon = Math.min(r.total * 1.15, 36500); if (!isFinite(horizon) || horizon <= 0) horizon = Math.min(r.tDes * 1.5, 36500) || 365;
    var unit = horizon > 1460 ? 365 : horizon > 120 ? 30.4 : 1, uLab = unit === 365 ? 'years' : unit === 1 ? 'days' : 'months';
    var ymax = niceMax(Math.max(r.desCap, isFinite(r.water) ? r.water : 0) * 1.05);
    function X(d) { return L + (W - L - R) * d / horizon; } function Y(g) { return T + (H - T - B) * (1 - g / ymax); }
    loop(cv, function (t) {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1; ctx.fillStyle = '#64748b'; ctx.font = '10.5px ' + FONT;
      for (var i = 0; i <= 4; i++) { var gy = ymax * i / 4; ctx.beginPath(); ctx.moveTo(L, Y(gy)); ctx.lineTo(W - R, Y(gy)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText((gy % 1 ? gy.toFixed(1) : gy.toFixed(0)) + ' g', L - 6, Y(gy) + 3); }
      ctx.textAlign = 'center';
      for (var k = 0; k <= 5; k++) { var d = horizon * k / 5; ctx.fillText((d / unit).toFixed(d / unit < 10 && k ? 1 : 0), X(d), H - B + 15); }
      ctx.fillText(uLab, (L + W - R) / 2, H - 4);
      // desiccant
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#0ea5e9'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(Math.min(r.tDes, horizon)), Y(Math.min(r.desCap, r.desCap * horizon / r.tDes))); if (r.tDes < horizon) ctx.lineTo(X(horizon), Y(r.desCap)); ctx.stroke();
      // filament
      if (isFinite(r.water) && r.tDes < horizon) {
        ctx.strokeStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(r.tDes), Y(0));
        var tEnd = Math.min(r.total, horizon); ctx.lineTo(X(tEnd), Y(r.water * (tEnd - r.tDes) / r.tFil)); if (r.total < horizon) ctx.lineTo(X(horizon), Y(r.water)); ctx.stroke();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(r.tDes), T); ctx.lineTo(X(r.tDes), H - B); ctx.stroke(); ctx.setLineDash([]);
      }
      // cursor synced with the bag animation
      var tDay = (t * horizon / 10) % horizon; ctx.strokeStyle = 'rgba(37,99,235,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(tDay), T); ctx.lineTo(X(tDay), H - B); ctx.stroke();
      // legend
      ctx.textAlign = 'left'; ctx.font = '600 10.5px ' + FONT;
      ctx.fillStyle = '#0ea5e9'; ctx.fillRect(L + 8, T + 4, 12, 3); ctx.fillText('water in desiccant', L + 24, T + 9);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(L + 140, T + 4, 12, 3); ctx.fillText('water in filament', L + 156, T + 9);
    });
  }
  function filOptions(sel, onlyW) {
    var groups = {};
    DATA.filaments.forEach(function (f) { if (onlyW && f.waterAbsorptionPct == null) return; (groups[f.brand] = groups[f.brand] || []).push(f); });
    return Object.keys(groups).sort().map(function (b) {
      return '<optgroup label="' + esc(b) + '">' + groups[b].map(function (f) {
        var k = f.brand + '|' + f.product;
        return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(f.product) + (onlyW ? ' — ' + f.waterAbsorptionPct + ' %' : '') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function bagOptions() {
    var o = '<option value="pape"' + (st.bag === 'pape' ? ' selected' : '') + '>' + esc(PAPE.label) + '</option>';
    DATA.storageBags.forEach(function (b, i) { if (b.wvtr_g_m2_day != null) o += '<option value="db' + i + '"' + (st.bag === 'db' + i ? ' selected' : '') + '>' + esc(b.brand + ' ' + b.product) + '</option>'; });
    return o + '<option value="custom"' + (st.bag === 'custom' ? ' selected' : '') + '>Custom</option>';
  }
  function storageHTML() {
    return '<div class="p3d-page">' +
      '<div class="card"><h2>Filament Storage — how long does a bag keep a spool dry?</h2>' +
        '<p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">Choose a filament and a bag. The calculation estimates how much water gets through the bag wall at room conditions, how long the desiccant lasts, and how long before the filament reaches the water content given in its data sheet.</p>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="p3-fil">Filament</label><select class="form-input" id="p3-fil">' + filOptions(st.fil, true) + '</select><span style="' + HINT + '">Filaments that publish an absorption value.</span></div>' +
          '<div class="form-group"><label for="p3-mass">Filament on the spool (kg)</label>' + num('p3-mass', st.mass, '0.1') + '</div>' +
          '<div class="form-group"><label>Bag size, flat (cm)</label><div class="std-row">' + num('p3-w', st.w, '1') + '<span class="std-sep">×</span>' + num('p3-h', st.h, '1') + '</div></div>' +
          '<div class="form-group"><label for="p3-bag">Bag</label><select class="form-input" id="p3-bag">' + bagOptions() + '</select><span style="' + HINT + '">From Database › Storage Bags, or your own value.</span></div>' +
          '<div class="form-group"><label for="p3-wv">Bag WVTR at test conditions (g/m²·day)</label>' + num('p3-wv', st.wv) + '</div>' +
          '<div class="form-group"><label>Test conditions: °C / % RH</label><div class="std-row">' + num('p3-tt', st.tt, '1') + '<span class="std-sep">/</span>' + num('p3-trh', st.trh, '1') + '</div><span style="' + HINT + '">Usually 38 °C / 90 % RH (ASTM F1249).</span></div>' +
          '<div class="form-group"><label>Room: °C / % RH</label><div class="std-row">' + num('p3-rt', st.rt, '1') + '<span class="std-sep">/</span>' + num('p3-rrh', st.rrh, '1') + '</div></div>' +
          '<div class="form-group"><label for="p3-des">Desiccant in the bag (g)</label>' + num('p3-des', st.des, '5') + '</div>' +
          '<div class="form-group"><label for="p3-cap">Desiccant capacity (% of its weight)</label>' + num('p3-cap', st.cap, '1') + '<span style="' + HINT + '">Silica gel at low humidity: about 5–10 %. Molecular sieve: about 15–20 %.</span></div>' +
        '</div></div>' +
      '<div class="grid grid-2">' +
        '<div class="card"><h2>Inside the bag</h2><canvas id="p3-bagcv" role="img" aria-label="Animation: water vapour crosses the bag wall, fills the desiccant, then reaches the filament"></canvas></div>' +
        '<div class="card"><h2>Result</h2><div id="p3-out"></div></div>' +
      '</div>' +
      '<div class="card"><h2>Water inside the bag over time</h2><canvas id="p3-timecv" role="img" aria-label="Chart of water taken up by the desiccant and then by the filament over time"></canvas>' +
        '<p style="font-size:0.72rem;color:var(--text-light);margin:0.4rem 0 0">Blue: the desiccant absorbs everything that enters until it is full (dashed line). Red: after that, the filament takes up the water until it reaches its data-sheet value.</p></div>' +
      '<div class="card methodology-card" style="margin-top:1rem;border-left:4px solid var(--primary)">' +
        '<h2>How the calculation works</h2>' +
        '<p style="font-size:.82rem;line-height:1.6">Water entering per day = WVTR(test) × (p<sub>room</sub>/p<sub>test</sub>) × exp[−E<sub>a</sub>/R · (1/T<sub>room</sub> − 1/T<sub>test</sub>)] × area, with p the water-vapour partial pressure outside the bag and the inside held near 0 % RH by the desiccant. The desiccant lasts for its capacity divided by that rate; after that the filament takes up the water instead.</p>' +
        '<p style="font-size:.82rem;line-height:1.6"><strong>Limits.</strong> The saturation value is an upper bound: inside a closed bag the filament never sees room humidity. The plastic-bag WVTR is a typical estimate, because consumer bags rarely publish it. Folds, punctures and the vacuum valve can let in more water than the wall. To calculate your own bag film, build it in the <a href="#/calc">Laminate Calculator</a>.</p>' +
      '</div>' +
    '</div>';
  }
  function refreshStorage() {
    stopAnims();
    var r = calc(), o = byId('p3-out');
    if (o) o.innerHTML = results(r) + verdict(r) + explain(r);
    var a = byId('p3-bagcv'), b = byId('p3-timecv');
    if (a) drawBag(a, r); if (b) drawTimeline(b, r);
  }
  function setBag(v) {
    st.bag = v;
    if (v === 'pape') { st.wv = PAPE.wv; st.tt = PAPE.tt; st.trh = PAPE.trh; }
    else if (v.indexOf('db') === 0) {
      var b = DATA.storageBags[+v.slice(2)], m = /(\d+(?:\.\d+)?)\s*°C\s*\/\s*(\d+(?:\.\d+)?)\s*%/.exec(b.wvtrConditions || '');
      st.wv = b.wvtr_g_m2_day; if (m) { st.tt = +m[1]; st.trh = +m[2]; }
    }
  }
  window.P3D_useBag = function (product) {
    load().then(function () {
      DATA.storageBags.forEach(function (b, i) { if (b.product === product) setBag('db' + i); });
      if (typeof goTo === 'function') goTo('print3d');
    });
  };
  window.renderPrint3D = function () { stopAnims(); return loadingHTML('p3-root'); };
  window.wirePrint3D = function () {
    load().then(function () {
      var root = byId('p3-root'); if (!root) return;
      root.innerHTML = storageHTML(); refreshStorage();
      var page = root.querySelector('.p3d-page'), timer;
      var ids = { 'p3-mass': 'mass', 'p3-w': 'w', 'p3-h': 'h', 'p3-wv': 'wv', 'p3-tt': 'tt', 'p3-trh': 'trh', 'p3-rt': 'rt', 'p3-rrh': 'rrh', 'p3-des': 'des', 'p3-cap': 'cap' };
      page.addEventListener('input', function (e) {
        var k = ids[e.target.id]; if (!k) return;
        var v = parseFloat(e.target.value); if (!isFinite(v) || v <= 0 && k !== 'rrh') return;
        st[k] = v;
        if (k === 'wv' || k === 'tt' || k === 'trh') { st.bag = 'custom'; byId('p3-bag').value = 'custom'; }
        clearTimeout(timer); timer = setTimeout(refreshStorage, 120);
      });
      page.addEventListener('change', function (e) {
        if (e.target.id === 'p3-fil') { st.fil = e.target.value; refreshStorage(); }
        else if (e.target.id === 'p3-bag') { setBag(e.target.value); byId('p3-wv').value = st.wv; byId('p3-tt').value = st.tt; byId('p3-trh').value = st.trh; refreshStorage(); }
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
      '<div class="card methodology-card" style="margin-top:1rem;border-left:4px solid var(--primary)"><h2>Good drying practice</h2>' +
        '<ul style="font-size:.82rem;line-height:1.65;padding-left:1.1rem;margin:0">' +
          '<li>Stay below the glass transition temperature: PLA softens around 55–60 °C, so drying it hotter fuses the turns of the spool.</li>' +
          '<li>Time matters as much as temperature: water has to diffuse out of the whole 1.75 mm strand and out of the inner turns of the spool.</li>' +
          '<li>Weigh the spool before and after: the loss in grams tells you how wet it was. A 1 kg PA6 spool that loses 15 g had about 1.5 % water.</li>' +
          '<li>Nylons, TPU and PVA should be printed from a dry box; PLA and PETG tolerate a few days in normal room air.</li>' +
          '<li>After drying, store the spool sealed with fresh desiccant. The <a href="#/print3d">Filament Storage</a> tool estimates how long it stays dry.</li>' +
        '</ul></div>' +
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
      '<div class="card methodology-card" style="margin-top:1rem;border-left:4px solid var(--primary)"><h2>Reading the chart</h2>' +
        '<p style="font-size:.82rem;line-height:1.6">Water absorption is what the filament holds at equilibrium in the brand’s test, not how fast it gets wet. Two materials with the same value can differ in speed: a filled or foamed filament takes up water faster than a dense one. Heat deflection temperature (HDT) tells you how hot a printed part can get before it sags under a light load. All values come from the data sheets in Database › 3D Filaments.</p></div>' +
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
