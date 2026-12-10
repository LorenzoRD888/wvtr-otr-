// ====================================================================
// STANDARDS.JS — compare a WVTR result across test standards
//
// A result measured with one standard is converted to the typical
// conditions of the others, with an uncertainty range split in two parts:
//   A. conditions (temperature, humidity) — computed from the material's
//      own data when available (Arrhenius fit, hygroscopic β), otherwise
//      from family defaults;
//   B. method (how the instrument reads the water) — estimated, until
//      interlaboratory data are added; it can be reduced with a reference
//      film measured in the same laboratory.
// Optional correction of the still-air gap in cup methods.
// Loaded on demand from the Calculator group (tab id: 'standards').
// ====================================================================
var Standards = (function () {
  'use strict';

  var R = 8.314;

  // Measuring principles (how the result is read)
  var PRINCIPLES = {
    ir:   { name: 'Infrared sensor', how: 'Water that passes the film is carried by dry gas to an infrared sensor. The signal is compared with that of a reference film, so the result is calibrated (relative).' },
    coul: { name: 'Electrolytic (coulometric) sensor', how: 'Water carried by dry gas is absorbed and electrolysed in a P₂O₅ cell; the amount follows from the electrolysis current.' },
    rh:   { name: 'Humidity sensor', how: 'The time needed for the humidity in a closed chamber behind the film to rise between two values gives the rate.' },
    cup:  { name: 'Gravimetric cup', how: 'A cup with desiccant (or water) is sealed with the film and weighed over days; the change in mass gives the rate. Absolute, but slow, and affected by the air gap in the cup and by edge sealing.' }
  };

  // Standards with their typical conditions. rhHi / rhLo: humidity on the two
  // sides of the film (desiccant ≈ 0 %, water = 100 %). "verify" marks
  // details that should be checked against the standard itself.
  var STD = [
    { id: 'F1249', name: 'ASTM F1249', p: 'ir', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting up to 3 mm, single or multilayer, including coated materials and foils.',
      conds: 'Chosen by the user and reported; 37.8 °C (100 °F) / 90 % RH is the most common.',
      range: 'Moderate to good barriers. Lower limit depends on the instrument.',
      notes: 'Can serve as a referee method when buyer and seller agree on sampling, standardisation, conditions and acceptance criteria. Calibrated with a reference film.',
      equiv: 'ISO 15106-2', minOk: 0.01 },
    { id: 'ISO15106-2', name: 'ISO 15106-2', p: 'ir', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user; 38 °C / 90 % RH is common.',
      range: 'Moderate to good barriers; lower limit depends on the instrument.',
      notes: 'Same principle as ASTM F1249.', equiv: 'ASTM F1249', minOk: 0.01 },
    { id: 'F3299', name: 'ASTM F3299', p: 'coul', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Flexible barrier materials: single or multilayer polymers and foils, including coated materials.',
      conds: 'Chosen by the user and reported.', range: 'Designed for high barriers.',
      notes: 'Electrolytic (coulometric P₂O₅) detection.', equiv: 'ISO 15106-3', minOk: 0.0005 },
    { id: 'ISO15106-3', name: 'ISO 15106-3', p: 'coul', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user; 38 °C / 90 % RH is common (verify).',
      range: 'High barriers.', notes: 'Same principle as ASTM F3299.', equiv: 'ASTM F3299', minOk: 0.0005 },
    { id: 'E398', name: 'ASTM E398', p: 'rh', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Flexible sheet materials that are hydrophobic, or hydrophobic/hydrophilic combinations under conditions given in the standard.',
      conds: '37.8 °C / 90 % RH is common.',
      range: 'Interlaboratory study range 0.032 – 22.954 g/m²·day.',
      notes: 'Dynamic humidity measurement.', equiv: 'ISO 15106-1', min: 0.032, max: 22.954 },
    { id: 'ISO15106-1', name: 'ISO 15106-1', p: 'rh', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user (verify).', range: 'Moderate barriers (verify).',
      notes: 'Same principle as ASTM E398.', equiv: 'ASTM E398' },
    { id: 'E96E', name: 'ASTM E96 — procedure E (desiccant)', p: 'cup', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Wide range of materials: paper, plastic films, sheets, coatings, foams, building products.',
      conds: 'Chosen by the user and reported; common sets are listed as procedures A–E in the appendix.',
      range: 'Best for moderate to high transmission rates.',
      notes: 'Corrections for buoyancy, still air and specimen surface resistance and edge mask are described in the standard. The standard warns that results under one method or set of conditions cannot be used to predict another.',
      equiv: 'ISO 2528 (tropical)', cupLow: true },
    { id: 'E96A', name: 'ASTM E96 — procedure A (desiccant)', p: 'cup', t: 23, rhHi: 50, rhLo: 0,
      scope: 'As procedure E.', conds: '23 °C, 50 % RH outside, desiccant inside (mean RH on the specimen ≈ 25 %).',
      range: 'Moderate to high transmission rates.', notes: 'Dry cup.', equiv: '—', cupLow: true },
    { id: 'E96B', name: 'ASTM E96 — procedure B (water)', p: 'cup', t: 23, rhHi: 100, rhLo: 50,
      scope: 'As procedure E.', conds: '23 °C, water inside, 50 % RH outside (mean RH on the specimen ≈ 75 %).',
      range: 'Moderate to high transmission rates.', notes: 'Wet cup. For hygroscopic materials it gives higher values than the dry cup.', equiv: '—', cupLow: true },
    { id: 'ISO2528T', name: 'ISO 2528 (tropical)', p: 'cup', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Sheet materials for packaging.', conds: '38 °C / 90 % RH.', range: 'Moderate to high transmission rates.',
      notes: 'Dish (cup) method.', equiv: 'ASTM E96 procedure E', cupLow: true },
    { id: 'ISO2528M', name: 'ISO 2528 (temperate)', p: 'cup', t: 25, rhHi: 90, rhLo: 0,
      scope: 'Sheet materials for packaging.', conds: '25 °C / 90 % RH.', range: 'Moderate to high transmission rates.',
      notes: 'Dish (cup) method.', equiv: '—', cupLow: true },
    { id: 'DIN53122', name: 'DIN 53122-1', p: 'cup', t: 23, rhHi: 85, rhLo: 0,
      scope: 'Plastic films, sheets and similar.', conds: '23 °C / 85 % RH is common (verify).', range: 'Moderate to high transmission rates.',
      notes: 'Gravimetric method.', equiv: '—', cupLow: true },
    { id: 'Z0208B', name: 'JIS Z0208 (condition B)', p: 'cup', t: 40, rhHi: 90, rhLo: 0,
      scope: 'Moisture-proof packaging materials.', conds: '40 °C / 90 % RH.', range: 'Moderate to high transmission rates.',
      notes: 'Cup method.', equiv: '—', cupLow: true },
    { id: 'Z0208A', name: 'JIS Z0208 (condition A)', p: 'cup', t: 25, rhHi: 90, rhLo: 0,
      scope: 'Moisture-proof packaging materials.', conds: '25 °C / 90 % RH.', range: 'Moderate to high transmission rates.',
      notes: 'Cup method.', equiv: '—', cupLow: true },
    { id: 'K7129', name: 'JIS K7129', p: 'ir', t: 40, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: '40 °C / 90 % RH is common.',
      range: 'Instrumental methods (several parts with different sensors — verify which part was used).',
      notes: 'Treated here as an infrared-type instrument method.', equiv: 'ISO 15106 series (verify)', minOk: 0.01 }
  ];

  // Family defaults (apparent Ea for WVTR, kJ/mol) — same as the calculator
  var FAM = [
    ['PE', 'Polyethylene (PE)', 65, 0], ['PP', 'Polypropylene (PP, BOPP)', 65, 0], ['PET', 'Polyester (PET)', 40, 0],
    ['Coated', 'Metallised or oxide-coated film', 45, 0], ['PVDC', 'PVDC', 70, 0], ['PVC', 'PVC', 50, 0],
    ['Aclar', 'PCTFE', 70, 0], ['PLA', 'PLA', 40, 0], ['PA', 'Polyamide (PA) — hygroscopic', 40, 1],
    ['EVOH', 'EVOH — hygroscopic', 45, 1], ['Paper', 'Paper / cellulose — hygroscopic', 45, 1]
  ];

  // Method part (B): working assumptions, labelled as such in the page
  var METHOD = { same: 0.10, other: 0.25, withRef: 0.05 };

  var st = { v: 5, unit: 1, std: 'F1249', t: 37.8, rhHi: 90, rhLo: 0, fam: 'PET', mat: '', gap: '', refMeas: '', refCert: '', open: '' };

  function esc(s) { return typeof escHtml === 'function' ? escHtml(s) : String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function byId(id) { return document.getElementById(id); }
  function stdById(id) { for (var i = 0; i < STD.length; i++) if (STD[i].id === id) return STD[i]; return STD[0]; }
  function fmt(x) { if (!isFinite(x)) return '—'; return x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= 1 ? x.toFixed(2) : x.toPrecision(2); }
  function famOf(id) { for (var i = 0; i < FAM.length; i++) if (FAM[i][0] === id) return FAM[i]; return FAM[2]; }

  // Material from the database: own Arrhenius fit and hygroscopic β when present
  function materialInfo(name) {
    if (!name || typeof DB === 'undefined') return null;
    var m = null;
    for (var i = 0; i < DB.materials.length; i++) if (DB.materials[i].name === name) { m = DB.materials[i]; break; }
    if (!m) return null;
    var prev = Engine.mode; Engine.mode = 'wvtr';
    var fit = null;
    try { fit = Engine.calcArrheniusParams(m); } catch (e) { fit = null; }
    Engine.mode = prev;
    var famKey = typeof Engine.laminateEaFamily === 'function' ? Engine.laminateEaFamily(m) : (m.family || 'Other');
    var beta = m.hygroscopicBetaWVTR || m.hygroscopicBeta || 0;
    var hygro = beta > 0 || /^(PA|EVOH|Paper)$/i.test(famKey);
    var useFit = fit && fit.valid && fit.fitQuality !== 'unverified' && isFinite(fit.EaCI95) && fit.Ea > 0;
    return {
      m: m, beta: beta, hygro: hygro,
      Ea: useFit ? fit.Ea : ((LAMINATE_EA_DEFAULTS[famKey] || LAMINATE_EA_DEFAULTS.Other).wvtr * 1000),
      EaHalf: useFit ? fit.EaCI95 : 10000,
      EaSource: useFit ? 'fit of this material’s data (' + fit.nTemps + ' temperatures, quality: ' + fit.fitQuality + ')' : 'typical value for its family (' + famKey + ')'
    };
  }

  // Still air between film and desiccant/water in a cup (Gennadios et al. 1994):
  // the measured rate includes the air layer resistance; remove it.
  function airGapRate(tC, gapMm, dRH) {
    var T = tC + 273.15;
    var D = 2.2e-5 * Math.pow(T / 273.15, 1.75);                 // m²/s, water in air
    var psat = 610.94 * Math.exp(17.625 * tC / (tC + 243.04));   // Pa
    var dp = psat * dRH / 100;
    var J = D * 0.018015 * dp / (R * T * (gapMm / 1000));        // kg/m²/s
    return J * 1000 * 86400;                                     // g/m²/day
  }

  function compute() {
    var out = { rows: [], notes: [], err: null };
    var v = st.v * st.unit;
    if (!(v > 0)) { out.err = 'Enter a measured value above zero.'; return out; }
    var src = stdById(st.std);
    var dRH1 = st.rhHi - st.rhLo, mean1 = (st.rhHi + st.rhLo) / 2;
    if (!(dRH1 > 0)) { out.err = 'The humidity on the wet side must be higher than on the dry side.'; return out; }
    var T1 = st.t + 273.15;

    var mi = materialInfo(st.mat);
    var Ea, EaHalf, hygro, beta = 0, EaSource;
    if (mi) { Ea = mi.Ea; EaHalf = mi.EaHalf; hygro = mi.hygro; beta = mi.beta; EaSource = mi.EaSource; }
    else { var f = famOf(st.fam); Ea = f[2] * 1000; EaHalf = 10000; hygro = !!f[3]; EaSource = 'typical value for ' + f[1]; }

    // Optional: remove the still-air gap of a cup measurement
    var vFilm = v;
    if (src.p === 'cup' && parseFloat(st.gap) > 0) {
      var Jair = airGapRate(st.t, parseFloat(st.gap), dRH1);
      if (v >= Jair * 0.95) { out.notes.push('The air gap you entered would allow about ' + fmt(Jair) + ' g/m²·day on its own: the correction is not reliable here.'); }
      else {
        vFilm = 1 / (1 / v - 1 / Jair);
        if (vFilm / v > 1.02) out.notes.push('Still-air correction for a ' + st.gap + ' mm gap: ' + fmt(v) + ' → ' + fmt(vFilm) + ' g/m²·day.');
      }
    }

    // Optional: reference film measured in the same lab → systematic offset
    var refK = 1, hasRef = false;
    var rm = parseFloat(st.refMeas), rc = parseFloat(st.refCert);
    if (rm > 0 && rc > 0) { refK = rc / rm; hasRef = true; vFilm *= refK;
      out.notes.push('Reference film correction ×' + refK.toFixed(3) + ' (certified ' + fmt(rc) + ' / measured ' + fmt(rm) + ').'); }

    STD.forEach(function (s) {
      var T2 = s.t + 273.15, dRH2 = s.rhHi - s.rhLo, mean2 = (s.rhHi + s.rhLo) / 2;
      var kT = function (E) { return Math.exp(-E / R * (1 / T2 - 1 / T1)); };
      var hygK = 1, uRH = 0;
      if (hygro && Math.abs(mean2 - mean1) >= 1) {
        if (beta > 0) { hygK = Math.exp(beta * (mean2 - mean1)); uRH = Math.abs(Math.log(hygK)) * 0.3; }
        else uRH = Math.log(1.5);
      }
      var est = vFilm * kT(Ea) * (dRH2 / dRH1) * hygK;
      var uT = Math.max(Math.abs(Math.log(kT(Ea + EaHalf) / kT(Ea))), Math.abs(Math.log(kT(Ea - EaHalf) / kT(Ea))));
      var uCond = Math.sqrt(uT * uT + uRH * uRH);
      var isSelf = s.id === src.id;
      var mRel = isSelf ? 0 : (s.p === src.p ? METHOD.same : METHOD.other);
      if (hasRef && !isSelf) mRel = Math.sqrt(Math.pow(METHOD.withRef, 2) + (s.p === src.p ? 0 : Math.pow(METHOD.other * 0.6, 2)));
      var uMeth = Math.log(1 + mRel);
      var u = Math.sqrt(uCond * uCond + uMeth * uMeth);
      var flags = [];
      if (s.min != null && (est < s.min || est > s.max)) flags.push('outside the range validated for this method');
      if (s.cupLow && est < 1) flags.push('low for a cup method: larger error');
      if (s.minOk && est < s.minOk) flags.push('near or below typical instrument limits');
      var sameCond = Math.abs(s.t - st.t) < 0.05 && s.rhHi === st.rhHi && s.rhLo === st.rhLo;
      out.rows.push({ s: s, est: est, lo: est * Math.exp(-u), hi: est * Math.exp(u),
        cond: (Math.exp(uCond) - 1) * 100, meth: mRel * 100, self: isSelf && sameCond, flags: flags });
    });
    out.EaSource = EaSource; out.Ea = Ea; out.EaHalf = EaHalf; out.hygro = hygro; out.beta = beta;
    return out;
  }

  function stdDetails(s) {
    var p = PRINCIPLES[s.p];
    return '<div class="std-detail">' +
      '<div><strong>Principle:</strong> ' + esc(p.name) + '. ' + esc(p.how) + '</div>' +
      '<div><strong>Scope:</strong> ' + esc(s.scope) + '</div>' +
      '<div><strong>Conditions:</strong> ' + esc(s.conds) + '</div>' +
      '<div><strong>Measuring range:</strong> ' + esc(s.range) + '</div>' +
      '<div><strong>Notes:</strong> ' + esc(s.notes) + '</div>' +
      '<div><strong>Same principle as:</strong> ' + esc(s.equiv) + '</div>' +
      '<div class="std-src">Summary in our own words from public descriptions of the standard; details marked “verify” should be checked in the standard itself.</div>' +
      '</div>';
  }

  function tableHTML() {
    var r = compute();
    if (r.err) return '<div class="alert alert-warning">' + esc(r.err) + '</div>';
    var groups = ['ir', 'coul', 'rh', 'cup'];
    var body = '';
    groups.forEach(function (g) {
      body += '<tr class="std-group"><td colspan="5">' + esc(PRINCIPLES[g].name) + '</td></tr>';
      r.rows.filter(function (x) { return x.s.p === g; }).forEach(function (x) {
        var open = st.open === x.s.id;
        body += '<tr class="' + (x.self ? 'std-self' : '') + '">' +
          '<td><button type="button" class="std-name" data-std="' + x.s.id + '" aria-expanded="' + open + '">' + esc(x.s.name) + ' <span aria-hidden="true">' + (open ? '▴' : '▾') + '</span></button></td>' +
          '<td>' + x.s.t + ' °C · ' + x.s.rhHi + ' / ' + x.s.rhLo + ' % RH</td>' +
          '<td><strong>' + fmt(x.est) + '</strong>' + (x.flags.length ? '<div class="std-flag">' + esc(x.flags.join('; ')) + '</div>' : '') + '</td>' +
          '<td>' + (x.self ? 'your result' : fmt(x.lo) + ' – ' + fmt(x.hi)) + '</td>' +
          '<td class="std-u">' + (x.self ? '' : '±' + x.cond.toFixed(0) + ' % · ±' + x.meth.toFixed(0) + ' %*') + '</td></tr>';
        if (open) body += '<tr class="std-open"><td colspan="5">' + stdDetails(x.s) + '</td></tr>';
      });
    });
    var notes = r.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    return '<div class="std-tbl-wrap"><table class="std-tbl"><thead><tr><th>Standard</th><th>Typical conditions<br><small>wet / dry side</small></th><th>Estimated WVTR<br><small>g/m²·day</small></th><th>Likely range</th><th>Conditions · method</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<ul class="std-notes">' +
        '<li>Temperature: E<sub>a</sub> = ' + (r.Ea / 1000).toFixed(0) + ' ± ' + (r.EaHalf / 1000).toFixed(0) + ' kJ/mol, ' + esc(r.EaSource) + '.</li>' +
        '<li>Humidity: driving force proportional to the humidity difference across the film' + (r.hygro ? (r.beta > 0 ? '; hygroscopic material, corrected with its own β = ' + r.beta + ' per % RH (±30 % of the correction)' : '; hygroscopic material without a humidity coefficient: wide range') : '') + '.</li>' +
        '<li>* Method part: estimated ±' + (METHOD.same * 100) + ' % between instruments with the same principle and ±' + (METHOD.other * 100) + ' % between different principles. These are working assumptions, not values from the standards; a reference film measured in your lab reduces them.</li>' +
        notes + '</ul>';
  }

  function render() {
    var stdOpts = ['ir', 'coul', 'rh', 'cup'].map(function (g) {
      return '<optgroup label="' + esc(PRINCIPLES[g].name) + '">' + STD.filter(function (s) { return s.p === g; }).map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === st.std ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    var famOpts = FAM.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === st.fam ? ' selected' : '') + '>' + esc(f[1]) + '</option>'; }).join('');
    var matList = (typeof DB !== 'undefined' ? DB.materials : []).filter(function (m) { return m.wvtrValues && m.wvtrValues.length; })
      .map(function (m) { return '<option value="' + esc(m.name) + '"></option>'; }).join('');
    var src = stdById(st.std);
    return '<div class="std-page">' +
      '<div class="card">' +
        '<div class="card-title">Compare a WVTR result across test standards</div>' +
        '<p class="std-lead">Enter a result and the standard it was measured with. The table estimates what the other standards would read at their typical conditions, with a likely range. These are estimates, not equivalences: ASTM E96 itself warns that a result under one method or set of conditions cannot be used to predict another.</p>' +
        '<div class="std-in">' +
          '<div class="form-group"><label for="std-v">Measured WVTR</label><div class="std-row"><input class="form-input" id="std-v" type="number" step="any" min="0" value="' + st.v + '"><select class="form-input" id="std-unit"><option value="1"' + (st.unit === 1 ? ' selected' : '') + '>g/m²·day</option><option value="15.5"' + (st.unit === 15.5 ? ' selected' : '') + '>g/100 in²·day</option></select></div></div>' +
          '<div class="form-group"><label for="std-std">Measured with</label><select class="form-input" id="std-std">' + stdOpts + '</select></div>' +
          '<div class="form-group"><label>Test conditions</label><div class="std-row"><input class="form-input" id="std-t" type="number" step="0.1" value="' + st.t + '" aria-label="Temperature, °C"> °C <input class="form-input" id="std-rhhi" type="number" step="1" value="' + st.rhHi + '" aria-label="Wet side RH"> / <input class="form-input" id="std-rhlo" type="number" step="1" value="' + st.rhLo + '" aria-label="Dry side RH"> % RH</div><small class="std-hint">wet side / dry side</small></div>' +
          '<div class="form-group"><label for="std-mat">Material from the database (optional)</label><input class="form-input" id="std-mat" list="std-mat-list" placeholder="Start typing a name…" value="' + esc(st.mat) + '"><datalist id="std-mat-list">' + matList + '</datalist>' +
            '<small class="std-hint">Uses its own Arrhenius fit and humidity coefficient when available.</small></div>' +
          '<div class="form-group"><label for="std-fam">Otherwise, material type</label><select class="form-input" id="std-fam">' + famOpts + '</select></div>' +
        '</div>' +
        '<details class="std-adv"' + (st.gap || st.refMeas ? ' open' : '') + '><summary>Reduce the uncertainty (optional)</summary><div class="std-in">' +
          '<div class="form-group"' + (src.p === 'cup' ? '' : ' style="opacity:.5"') + '><label for="std-gap">Cup methods: air gap film–desiccant (mm)</label><input class="form-input" id="std-gap" type="number" step="0.5" min="0" value="' + esc(st.gap) + '"' + (src.p === 'cup' ? '' : ' disabled') + '><small class="std-hint">Removes the resistance of the still air in the cup. Matters only for very permeable films.</small></div>' +
          '<div class="form-group"><label>Reference film measured in your lab</label><div class="std-row"><input class="form-input" id="std-refm" type="number" step="any" min="0" placeholder="measured" value="' + esc(st.refMeas) + '"><input class="form-input" id="std-refc" type="number" step="any" min="0" placeholder="certified" value="' + esc(st.refCert) + '"></div><small class="std-hint">Same instrument, same conditions, g/m²·day. Corrects your lab’s systematic offset.</small></div>' +
        '</div></details>' +
      '</div>' +
      '<div class="card" id="std-out">' + tableHTML() + '</div>' +
      '<p class="std-more">How the methods work and why they disagree: <a href="guides/barrier-test-methods.html">WVTR and OTR test methods compared</a>.</p>' +
    '</div>';
  }

  function refresh() { var o = byId('std-out'); if (o) o.innerHTML = tableHTML(); }

  function wire() {
    var root = document.querySelector('.std-page'); if (!root) return;
    function num(id) { var x = parseFloat(byId(id).value); return isFinite(x) ? x : NaN; }
    root.addEventListener('input', function (e) {
      var id = e.target.id;
      if (id === 'std-v') st.v = num('std-v');
      else if (id === 'std-t') st.t = num('std-t');
      else if (id === 'std-rhhi') st.rhHi = num('std-rhhi');
      else if (id === 'std-rhlo') st.rhLo = num('std-rhlo');
      else if (id === 'std-mat') st.mat = e.target.value;
      else if (id === 'std-gap') st.gap = e.target.value;
      else if (id === 'std-refm') st.refMeas = e.target.value;
      else if (id === 'std-refc') st.refCert = e.target.value;
      else return;
      refresh();
    });
    root.addEventListener('change', function (e) {
      var id = e.target.id;
      if (id === 'std-std') {
        st.std = e.target.value; var s = stdById(st.std);
        st.t = s.t; st.rhHi = s.rhHi; st.rhLo = s.rhLo; if (s.p !== 'cup') st.gap = '';
        var c = byId('app-content'); if (c) { c.innerHTML = render(); wire(); }
        return;
      }
      if (id === 'std-unit') st.unit = parseFloat(e.target.value);
      else if (id === 'std-fam') st.fam = e.target.value;
      else return;
      refresh();
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.std-name') : null;
      if (!b) return;
      var id = b.getAttribute('data-std'); st.open = st.open === id ? '' : id; refresh();
    });
  }

  return { render: render, wire: wire, _compute: compute, _std: STD, _state: st, _airGapRate: airGapRate };
})();

function renderStandards() { return Standards.render(); }
