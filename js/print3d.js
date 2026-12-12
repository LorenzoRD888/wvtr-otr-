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
    if (m.indexOf('SUPPORT') >= 0) return 'Support';
    var map = [['PPS', 'PPS'], ['PPA', 'PA / nylon'], ['PA', 'PA / nylon'], ['NYLON', 'PA / nylon'], ['TPU', 'TPU'],
      ['PVA', 'PVA / PVB'], ['PVB', 'PVA / PVB'], ['PC', 'PC and blends'], ['ASA', 'ABS / ASA'], ['ABS', 'ABS / ASA'],
      ['PETG', 'PETG / PET'], ['PET', 'PETG / PET'], ['COPOLYESTER', 'PETG / PET'], ['PLA', 'PLA'], ['PP', 'PP']];
    for (var i = 0; i < map.length; i++) if (m.indexOf(map[i][0]) >= 0) return map[i][1];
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

  // ── 3D Printing › Filament Storage ───────────────────────────────
  var EA = 35;            // kJ/mol, activation energy of permeability through a polyolefin-type wall
  var st = { fil: 'Bambu Lab|PA6-CF', mass: 1, w: 35, h: 40, bag: 'pape', wv: 3, tt: 38, trh: 90, rt: 23, rrh: 50, des: 50, cap: 8 };
  var PRESETS = {
    pape: { label: 'PA/PE vacuum bag, about 80 µm (typical estimate)', wv: 3, tt: 38, trh: 90 },
    custom: { label: 'Custom', wv: null }
  };
  function psat(T) { return 0.61094 * Math.exp(17.625 * T / (T + 243.04)); } // kPa, Magnus
  function factor() {
    var dp = (st.rrh / 100 * psat(st.rt)) / (st.trh / 100 * psat(st.tt));
    var arr = Math.exp(-EA * 1000 / 8.314 * (1 / (st.rt + 273.15) - 1 / (st.tt + 273.15)));
    return { dp: dp, arr: arr, f: dp * arr };
  }
  function fmtDays(d) {
    if (!isFinite(d)) return '—';
    if (d < 1) return (d * 24).toFixed(1) + ' hours';
    if (d < 60) return d.toFixed(0) + ' days';
    if (d < 730) return (d / 30.4).toFixed(1) + ' months';
    if (d < 36500) return (d / 365).toFixed(0) + ' years';
    return 'more than a century';
  }
  function calc() {
    var f = (DATA.filaments || []).filter(function (x) { return x.brand + '|' + x.product === st.fil; })[0];
    var water = f && f.waterAbsorptionPct != null ? st.mass * 1000 * f.waterAbsorptionPct / 100 : NaN;
    var area = 2 * st.w * st.h / 1e4;
    var k = factor();
    var rate = st.wv * k.f * area;               // g/day
    var desCap = st.des * st.cap / 100;          // g
    var tDes = desCap / rate, tFil = water / rate;
    return { f: f, water: water, area: area, k: k, rate: rate, desCap: desCap, tDes: tDes, tFil: tFil, total: tDes + tFil };
  }
  function kpi(label, val, sub, strong) {
    return '<div style="background:' + (strong ? 'var(--primary-light)' : 'var(--bg-secondary,#f8fafc)') + ';border-radius:8px;padding:10px 12px">' +
      '<div style="font-size:0.7rem;color:var(--text-light);margin-bottom:3px">' + label + '</div>' +
      '<div style="font-size:1.05rem;font-weight:700;color:' + (strong ? 'var(--primary)' : 'var(--text)') + '">' + val + '</div>' +
      (sub ? '<div style="font-size:0.7rem;color:var(--text-light);margin-top:2px">' + sub + '</div>' : '') + '</div>';
  }
  function results() {
    var r = calc();
    if (!r.f) return '<p>Choose a filament.</p>';
    var noW = !isFinite(r.water);
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
      kpi('Water the spool can take up', noW ? 'not published' : r.water.toFixed(1) + ' g', noW ? 'pick a filament with a value' : r.f.waterAbsorptionPct + ' % of ' + st.mass + ' kg') +
      kpi('Bag wall area', r.area.toFixed(2) + ' m²', 'two faces of ' + st.w + ' × ' + st.h + ' cm') +
      kpi('Water entering per day', (r.rate < 0.01 ? r.rate.toExponential(1) : r.rate.toFixed(3)) + ' g', 'at ' + st.rt + ' °C / ' + st.rrh + ' % RH outside') +
      kpi('Desiccant stays effective', fmtDays(r.tDes), r.desCap.toFixed(1) + ' g of water capacity', true) +
      kpi('Then the filament saturates in', noW ? '—' : fmtDays(r.tFil), 'if the bag is never opened', true) +
    '</div>' +
    '<p style="font-size:0.78rem;color:var(--text-light);margin:0.75rem 0 0;line-height:1.55">The bag WVTR at test conditions is multiplied by ' + r.k.f.toFixed(3) +
      ' to bring it to the room: ' + r.k.dp.toFixed(3) + ' for the lower water-vapour pressure difference and ' + r.k.arr.toFixed(2) + ' for slower diffusion at the lower temperature (activation energy ' + EA + ' kJ/mol). ' +
      'Leaks at the seal, zipper or valve are not included: with foil bags they are usually what limits storage time.</p>';
  }
  function filOptions() {
    var groups = {};
    DATA.filaments.forEach(function (f) { if (f.waterAbsorptionPct == null) return; (groups[f.brand] = groups[f.brand] || []).push(f); });
    return Object.keys(groups).sort().map(function (b) {
      return '<optgroup label="' + esc(b) + '">' + groups[b].map(function (f) {
        var k = f.brand + '|' + f.product;
        return '<option value="' + esc(k) + '"' + (k === st.fil ? ' selected' : '') + '>' + esc(f.product) + ' — ' + f.waterAbsorptionPct + ' %</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function bagOptions() {
    var o = '<option value="pape"' + (st.bag === 'pape' ? ' selected' : '') + '>' + esc(PRESETS.pape.label) + '</option>';
    DATA.storageBags.forEach(function (b, i) {
      if (b.wvtr_g_m2_day == null) return;
      o += '<option value="db' + i + '"' + (st.bag === 'db' + i ? ' selected' : '') + '>' + esc(b.brand + ' ' + b.product) + '</option>';
    });
    return o + '<option value="custom"' + (st.bag === 'custom' ? ' selected' : '') + '>Custom</option>';
  }
  function num(id, v, step) { return '<input class="form-input" id="' + id + '" type="number" step="' + (step || 'any') + '" min="0" value="' + v + '">'; }
  function pageHTML() {
    var hint = 'font-size:0.7rem;color:var(--text-light);display:block;margin-top:3px';
    return '<div class="p3d-page">' +
      '<div class="card"><h2>Filament Storage — how long does a bag keep a spool dry?</h2>' +
        '<p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">Choose a filament and a bag. The calculation estimates how much water gets through the bag wall at room conditions, how long the desiccant lasts, and how long before the filament reaches the water content given in its data sheet.</p>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="p3-fil">Filament</label><select class="form-input" id="p3-fil">' + filOptions() + '</select><span style="' + hint + '">Only filaments that publish an absorption value. Full list in Database › 3D Filaments.</span></div>' +
          '<div class="form-group"><label for="p3-mass">Filament on the spool (kg)</label>' + num('p3-mass', st.mass, '0.1') + '</div>' +
          '<div class="form-group"><label>Bag size, flat (cm)</label><div class="std-row">' + num('p3-w', st.w, '1') + '<span class="std-sep">×</span>' + num('p3-h', st.h, '1') + '</div></div>' +
          '<div class="form-group"><label for="p3-bag">Bag</label><select class="form-input" id="p3-bag">' + bagOptions() + '</select><span style="' + hint + '">From Database › Storage Bags, or your own value.</span></div>' +
          '<div class="form-group"><label for="p3-wv">Bag WVTR at test conditions (g/m²·day)</label>' + num('p3-wv', st.wv) + '</div>' +
          '<div class="form-group"><label>Test conditions: °C / % RH</label><div class="std-row">' + num('p3-tt', st.tt, '1') + '<span class="std-sep">/</span>' + num('p3-trh', st.trh, '1') + '</div><span style="' + hint + '">Usually 38 °C / 90 % RH (ASTM F1249).</span></div>' +
          '<div class="form-group"><label>Room: °C / % RH</label><div class="std-row">' + num('p3-rt', st.rt, '1') + '<span class="std-sep">/</span>' + num('p3-rrh', st.rrh, '1') + '</div></div>' +
          '<div class="form-group"><label for="p3-des">Desiccant in the bag (g)</label>' + num('p3-des', st.des, '5') + '</div>' +
          '<div class="form-group"><label for="p3-cap">Desiccant capacity (% of its weight)</label>' + num('p3-cap', st.cap, '1') + '<span style="' + hint + '">Silica gel at low humidity: about 5–10 %. Molecular sieve: about 15–20 %.</span></div>' +
        '</div></div>' +
      '<div class="card"><h2>Result</h2><div id="p3-out">' + results() + '</div></div>' +
      '<div class="card methodology-card" style="margin-top:1rem;border-left:4px solid var(--primary)">' +
        '<h2>Why filaments get wet, and what the numbers mean</h2>' +
        '<p style="font-size:.82rem;line-height:1.6">A filament takes up water until it is in equilibrium with the air around it. Polyesters (PLA, PETG) take up a few tenths of a percent; ABS, ASA and TPU somewhat more; polyamides (PA6, PA6-CF) two to three percent; water-soluble PVA around ten. Fillers that like water, such as wood powder, raise the uptake: Bambu PLA Wood reaches 1.25 % against 0.43 % for PLA Basic.</p>' +
        '<p style="font-size:.82rem;line-height:1.6">Brands measure this differently, so compare values within one brand. Bambu Lab reports saturation at 25 °C / 55 % RH; Polymaker an equilibrium value at 23 °C / 70 % RH; Prusament the uptake after 24 hours and 7 days. A value measured at higher humidity is always higher for the same material.</p>' +
        '<p style="font-size:.82rem;line-height:1.6"><strong>Calculation.</strong> Water entering per day = WVTR(test) × (p<sub>room</sub>/p<sub>test</sub>) × exp[−E<sub>a</sub>/R · (1/T<sub>room</sub> − 1/T<sub>test</sub>)] × area, with p the water-vapour partial pressure outside the bag and the inside kept near 0 % RH by the desiccant. The desiccant lasts for its capacity divided by that rate; after that the filament takes up the water instead.</p>' +
        '<p style="font-size:.82rem;line-height:1.6"><strong>Limits.</strong> The saturation value is an upper bound: inside a closed bag the filament never sees room humidity. The plastic-bag WVTR is a typical estimate, because consumer bags rarely publish it. Folds, punctures and the vacuum valve can let in more water than the wall. To calculate your own bag film, build it in the <a href="#/calc">Laminate Calculator</a>.</p>' +
      '</div>' +
    '</div>';
  }
  function refresh() { var o = byId('p3-out'); if (o) o.innerHTML = results(); }
  function setBag(v) {
    st.bag = v;
    if (v === 'pape') { st.wv = PRESETS.pape.wv; st.tt = PRESETS.pape.tt; st.trh = PRESETS.pape.trh; }
    else if (v.indexOf('db') === 0) {
      var b = DATA.storageBags[+v.slice(2)];
      var m = /(\d+(?:\.\d+)?)\s*°C\s*\/\s*(\d+(?:\.\d+)?)\s*%/.exec(b.wvtrConditions || '');
      st.wv = b.wvtr_g_m2_day; if (m) { st.tt = +m[1]; st.trh = +m[2]; }
    }
  }
  window.P3D_useBag = function (product) {
    load().then(function () {
      DATA.storageBags.forEach(function (b, i) { if (b.product === product) setBag('db' + i); });
      if (typeof goTo === 'function') goTo('print3d');
    });
  };
  window.renderPrint3D = function () { return loadingHTML('p3-root'); };
  window.wirePrint3D = function () {
    load().then(function () {
      var root = byId('p3-root'); if (!root) return;
      root.innerHTML = pageHTML();
      var page = root.querySelector('.p3d-page');
      var ids = { 'p3-mass': 'mass', 'p3-w': 'w', 'p3-h': 'h', 'p3-wv': 'wv', 'p3-tt': 'tt', 'p3-trh': 'trh', 'p3-rt': 'rt', 'p3-rrh': 'rrh', 'p3-des': 'des', 'p3-cap': 'cap' };
      page.addEventListener('input', function (e) {
        var k = ids[e.target.id]; if (!k) return;
        var v = parseFloat(e.target.value); if (!isFinite(v)) return;
        st[k] = v;
        if (k === 'wv' || k === 'tt' || k === 'trh') { st.bag = 'custom'; byId('p3-bag').value = 'custom'; }
        refresh();
      });
      page.addEventListener('change', function (e) {
        if (e.target.id === 'p3-fil') { st.fil = e.target.value; refresh(); }
        else if (e.target.id === 'p3-bag') {
          setBag(e.target.value);
          byId('p3-wv').value = st.wv; byId('p3-tt').value = st.tt; byId('p3-trh').value = st.trh;
          refresh();
        }
      });
    }).catch(function (e) { var r = byId('p3-root'); if (r) r.innerHTML = failHTML(e); });
  };
})();
