// ====================================================================
// STANDARDS.JS — compare a WVTR or OTR result across test standards
// (follows the WVTR/OTR switch in the header)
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
  var PRINCIPLES_W = {
    ir:   { name: 'Infrared sensor', how: 'Water that passes the film is carried by dry gas to an infrared sensor. The signal is compared with that of a reference film, so the result is calibrated (relative).' },
    coul: { name: 'Electrolytic (coulometric) sensor', how: 'Water carried by dry gas is absorbed and electrolysed in a P₂O₅ cell; the amount follows from the electrolysis current (Faraday’s law), so no reference film is needed.' },
    rh:   { name: 'Humidity sensor', how: 'The time needed for the humidity in a closed chamber behind the film to rise between two values gives the rate. It is compared with the time for a calibration film, so the result is relative.' },
    cup:  { name: 'Gravimetric cup', how: 'A cup with desiccant (or water) is sealed with the film and weighed over days; the change in mass gives the rate. Absolute, but slow, and affected by the air gap in the cup and by edge sealing.' }
  };

  // Standards with their typical conditions. rhHi / rhLo: humidity on the two
  // sides of the film (desiccant ≈ 0 %, water = 100 %). "verify" marks
  // details that should be checked against the standard itself.
  var STD_W = [
    { id: 'F1249', name: 'ASTM F1249', p: 'ir', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting up to 3 mm, single or multilayer, including coated materials and foils.',
      conds: 'Chosen by the user and reported; 37.8 °C (100 °F) / 90 % RH is the most common.',
      range: 'Interlaboratory study range 0.052 – 26 g/m²·day.',
      notes: 'Can serve as a referee method when buyer and seller agree on sampling, standardisation, conditions and acceptance criteria. Calibrated with a reference film.',
      equiv: 'ISO 15106-2', min: 0.052, max: 26 },
    { id: 'ISO15106-2', name: 'ISO 15106-2', p: 'ir', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user; 38 °C / 90 % RH is common.',
      range: 'Moderate to good barriers; lower limit depends on the instrument.',
      notes: 'Same principle as ASTM F1249.', equiv: 'ASTM F1249', minOk: 0.01 },
    { id: 'F3299', name: 'ASTM F3299', p: 'coul', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Flexible barrier materials: single or multilayer polymers and foils, including coated materials.',
      conds: 'Chosen by the user and reported.', range: 'Lower limit depends on the instrument (verify in the standard).',
      notes: 'Electrolytic (coulometric P₂O₅) detection; can serve as a referee method when buyer and seller agree on the details, as ASTM F1249.', equiv: 'ISO 15106-3', minOk: 0.0005 },
    { id: 'ISO15106-3', name: 'ISO 15106-3', p: 'coul', t: 38, rhHi: 90, rhLo: 0,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user; 38 °C / 90 % RH is common (verify).',
      range: 'Lower limit depends on the instrument (verify).', notes: 'Same principle as ASTM F3299.', equiv: 'ASTM F3299', minOk: 0.0005 },
    { id: 'E398', name: 'ASTM E398', p: 'rh', t: 37.8, rhHi: 90, rhLo: 0,
      scope: 'Flexible barrier sheets that are completely hydrophobic, or combinations of hydrophobic and hydrophilic materials with at least one hydrophobic surface.',
      conds: '37.8 °C / 90 % RH is common.',
      range: 'Interlaboratory study range 0.032 – 22.954 g/m²·day.',
      notes: 'Dynamic humidity measurement against a gravimetrically calibrated film. The low-humidity chamber is not completely dry, so the 0 % used here is an approximation.', equiv: 'ISO 15106-1', min: 0.032, max: 22.954 },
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
  var FAM_W = [
    ['PE', 'Polyethylene (PE)', 65, 0], ['PP', 'Polypropylene (PP, BOPP)', 65, 0], ['PET', 'Polyester (PET)', 40, 0],
    ['Coated', 'Metallised or oxide-coated film', 50, 0], ['PVDC', 'PVDC', 70, 0], ['PVC', 'PVC', 50, 0],
    ['Aclar', 'PCTFE', 70, 0], ['PLA', 'PLA', 40, 0], ['PA', 'Polyamide (PA) — hygroscopic', 40, 1],
    ['EVOH', 'EVOH — hygroscopic', 45, 1], ['Paper', 'Paper / cellulose — hygroscopic', 45, 1]
  ];

  // Method part (B): working assumptions, labelled as such in the page
  var METHOD = { same: 0.10, other: 0.25, withRef: 0.05 };

  // ── OTR ───────────────────────────────────────────────────────────
  var PRINCIPLES_O = {
    coul:  { name: 'Coulometric sensor (carrier gas)', how: 'Oxygen that passes the film is carried by nitrogen to a coulometric cell, where it reacts and produces a current proportional to the amount of oxygen. Instruments are usually checked with a reference film.' },
    sens:  { name: 'Other oxygen sensors (carrier gas)', how: 'Same set-up as the coulometric method, but the oxygen in the carrier gas is read by another sensor (electrochemical, optical or other). The precision of each design has to be established separately.' },
    accum: { name: 'Dynamic accumulation', how: 'Oxygen that passes the film accumulates in a closed sensing well; its concentration is recorded over time and the rate follows from the slope.' },
    mano:  { name: 'Differential pressure (manometric)', how: 'One side of the film is under vacuum; the oxygen that passes raises the pressure there, and the rise over time gives the rate. It measures the amount of gas directly.' }
  };

  // rhHi / rhLo: humidity on the test-gas side / carrier side; o2: % O2 in the test gas
  var STD_O = [
    { id: 'D3985', name: 'ASTM D3985', p: 'coul', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastics in the form of film, sheeting, laminates, coextrusions, or plastic-coated papers or fabrics.',
      conds: 'Chosen by the user and reported; 23 °C with dry gases is the most common (verify).',
      range: 'Interlaboratory study range 0.063 – 64.4 cc/m²·day.',
      notes: 'Can serve as a referee method when buyer and seller agree on sampling, standardisation, conditions and acceptance criteria. A reference material measured manometrically by NIST agreed well with the coulometric interlaboratory results.',
      equiv: 'ISO 15105-2 (Annex A)', min: 0.063, max: 64.4 },
    { id: 'F1927', name: 'ASTM F1927', p: 'coul', t: 23, rhHi: 50, rhLo: 50, o2: 100,
      scope: 'Barrier materials at controlled relative humidity.',
      conds: 'Humidity controlled on both sides of the film; 23 °C / 50 % RH is common (verify).',
      range: 'Lower limit depends on the instrument (verify).',
      notes: 'Coulometric detection like ASTM D3985, with humidified gases. Used for materials whose barrier depends on humidity, such as EVOH and polyamide.', equiv: 'ASTM D3985 at the same humidity' },
    { id: 'ISO15105-2', name: 'ISO 15105-2', p: 'coul', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting (equal-pressure method).',
      conds: 'Chosen by the user; 23 °C, dry or humidified gases (verify).',
      range: 'Lower limit depends on the instrument (verify).',
      notes: 'Annex A describes coulometric detection; Annex B gas chromatography.', equiv: 'ASTM D3985' },
    { id: 'K7126-2', name: 'JIS K7126-2', p: 'coul', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting (equal-pressure method).', conds: '23 °C (verify).',
      range: 'Lower limit depends on the instrument (verify).', notes: 'Japanese counterpart of ISO 15105-2 (verify).', equiv: 'ISO 15105-2' },
    { id: 'F2622', name: 'ASTM F2622', p: 'sens', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting.', conds: 'Chosen by the user and reported (verify).',
      range: 'Depends on the sensor and instrument.',
      notes: 'Written to allow various sensors, devices and procedures; the precision and bias of each design must be established individually. Its precision section compares instruments with coulometric and non-coulometric sensors.', equiv: 'ASTM D3985' },
    { id: 'DIN53380-3', name: 'DIN 53380-3', p: 'sens', t: 23, rhHi: 50, rhLo: 50, o2: 100,
      scope: 'Plastic film and sheeting.', conds: '23 °C / 50 % RH is common (verify).',
      range: 'Depends on the instrument (verify).', notes: 'Carrier-gas method with an oxygen-specific sensor (verify).', equiv: 'ASTM F2622 (verify)' },
    { id: 'F3136', name: 'ASTM F3136', p: 'accum', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastics in the form of film, sheeting, laminates, coextrusions, coated or uncoated papers or fabrics.',
      conds: 'Chosen by the user and reported (verify).', range: 'Depends on the instrument (verify).',
      notes: 'The rate is obtained from the slope of the logarithm of the accumulated oxygen concentration in the sensing well over time.', equiv: '—' },
    { id: 'ISO15105-1', name: 'ISO 15105-1', p: 'mano', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting (differential-pressure method).', conds: '23 °C, dry gas (verify).',
      range: 'Depends on the instrument (verify).', notes: 'Pressure-rise (manometric) or gas chromatographic detection (verify).', equiv: 'ASTM D1434' },
    { id: 'D1434', name: 'ASTM D1434', p: 'mano', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting, for several gases.', conds: '23 °C, dry gas (verify).',
      range: 'Depends on the instrument (verify).', notes: 'Manometric and volumetric procedures (verify).', equiv: 'ISO 15105-1' },
    { id: 'K7126-1', name: 'JIS K7126-1', p: 'mano', t: 23, rhHi: 0, rhLo: 0, o2: 100,
      scope: 'Plastic film and sheeting (differential-pressure method).', conds: '23 °C (verify).',
      range: 'Depends on the instrument (verify).', notes: 'Japanese counterpart of ISO 15105-1 (verify).', equiv: 'ISO 15105-1' }
  ];

  // Family defaults (Ea for OTR, kJ/mol) — same as the calculator
  var FAM_O = [
    ['PE', 'Polyethylene (PE)', 40, 0], ['PP', 'Polypropylene (PP, BOPP)', 45, 0], ['PET', 'Polyester (PET)', 30, 0],
    ['Coated', 'Metallised or oxide-coated film', 35, 0], ['PVDC', 'PVDC', 60, 0], ['PVC', 'PVC', 55, 0],
    ['Aclar', 'PCTFE', 45, 0], ['PLA', 'PLA', 30, 0], ['PA', 'Polyamide (PA) — absorbs water', 40, 1],
    ['EVOH', 'EVOH — absorbs water', 55, 1], ['Paper', 'Paper / cellulose — absorbs water', 30, 1]
  ];

  var stW = { mode: 'wvtr', v: 5, unit: 1, std: 'F1249', t: 37.8, rhHi: 90, rhLo: 0, fam: 'PET', mat: '', gap: '', refMeas: '', refCert: '', open: '', explain: 'ISO2528T' };
  var stO = { mode: 'otr', v: 10, unit: 1, norm: false, std: 'D3985', t: 23, rhHi: 0, rhLo: 0, o2: 100, fam: 'PET', mat: '', gap: '', refMeas: '', refCert: '', open: '', explain: 'F1927' };

  // Current mode: follows the WVTR/OTR switch
  var MODE, PRINCIPLES, STD, FAM, st, GROUPS;
  function sync() {
    MODE = (typeof State !== 'undefined' && State.mode === 'otr') ? 'otr' : 'wvtr';
    if (MODE === 'otr') { PRINCIPLES = PRINCIPLES_O; STD = STD_O; FAM = FAM_O; st = stO; GROUPS = ['coul', 'sens', 'accum', 'mano']; }
    else { PRINCIPLES = PRINCIPLES_W; STD = STD_W; FAM = FAM_W; st = stW; GROUPS = ['ir', 'coul', 'rh', 'cup']; }
  }
  sync();
  function U() { return MODE === 'otr' ? (st.norm ? 'cc/m²·day·atm' : 'cc/m²·day') : 'g/m²·day'; }
  function LBL() { return MODE === 'otr' ? 'OTR' : 'WVTR'; }
  function condText(s) {
    if (MODE === 'otr') return s.t + ' °C · ' + (s.rhHi === s.rhLo ? s.rhHi + ' % RH' : s.rhHi + ' / ' + s.rhLo + ' % RH');
    return s.t + ' °C · ' + s.rhHi + ' / ' + s.rhLo + ' % RH';
  }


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
    var prev = Engine.mode; Engine.mode = MODE;
    var fit = null;
    try { fit = Engine.calcArrheniusParams(m); } catch (e) { fit = null; }
    Engine.mode = prev;
    var famKey = typeof Engine.laminateEaFamily === 'function' ? Engine.laminateEaFamily(m) : (m.family || 'Other');
    var beta = (MODE === 'otr' ? m.hygroscopicBetaOTR : m.hygroscopicBetaWVTR) || m.hygroscopicBeta || 0;
    var hygro = beta > 0 || /^(PA|EVOH|Paper)$/i.test(famKey);
    var useFit = fit && fit.valid && fit.fitQuality !== 'unverified' && isFinite(fit.EaCI95) && fit.Ea > 0;
    return {
      m: m, beta: beta, hygro: hygro,
      Ea: useFit ? fit.Ea : ((LAMINATE_EA_DEFAULTS[famKey] || LAMINATE_EA_DEFAULTS.Other)[MODE] * 1000),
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
    sync();
    var otr = MODE === 'otr';
    var out = { rows: [], notes: [], err: null, otr: otr };
    var v = st.v * st.unit;
    if (!(v > 0)) { out.err = 'Enter a measured value above zero.'; return out; }
    if (!isFinite(st.t) || st.t < -20 || st.t > 100) { out.err = 'Enter a test temperature between −20 and 100 °C.'; return out; }
    if (!(st.rhHi >= 0 && st.rhHi <= 100 && st.rhLo >= 0 && st.rhLo <= 100)) { out.err = 'Humidity values must be between 0 and 100 % RH.'; return out; }
    var src = stdById(st.std);
    var dRH1 = st.rhHi - st.rhLo, mean1 = (st.rhHi + st.rhLo) / 2;
    if (!otr && !(dRH1 > 0)) { out.err = 'The humidity on the wet side must be higher than on the dry side.'; return out; }
    if (otr && !st.norm && !(st.o2 > 0 && st.o2 <= 100)) { out.err = 'Enter the oxygen content of the test gas, between 0 and 100 %.'; return out; }
    var T1 = st.t + 273.15;

    var mi = materialInfo(st.mat);
    var Ea, EaHalf, hygro, beta = 0, EaSource;
    if (mi) { Ea = mi.Ea; EaHalf = mi.EaHalf; hygro = mi.hygro; beta = mi.beta; EaSource = mi.EaSource; }
    else { var f = famOf(st.fam); Ea = f[2] * 1000; EaHalf = 10000; hygro = !!f[3]; EaSource = 'typical value for ' + f[1]; }

    // Optional: remove the still-air gap of a cup measurement
    var vFilm = v, gapInfo = null;
    if (!otr && src.p === 'cup' && parseFloat(st.gap) > 0) {
      var Jair = airGapRate(st.t, parseFloat(st.gap), dRH1);
      if (v >= Jair * 0.95) { out.notes.push('The air gap you entered would allow about ' + fmt(Jair) + ' g/m²·day on its own: the correction is not reliable here and was not applied.'); }
      else { vFilm = 1 / (1 / v - 1 / Jair); gapInfo = { Jair: Jair, before: v, after: vFilm }; }
    }

    // Optional: reference film measured in the same lab → systematic offset
    var refK = 1, hasRef = false;
    var rm = parseFloat(st.refMeas), rc = parseFloat(st.refCert);
    if (rm > 0 && rc > 0) { refK = rc / rm; hasRef = true; vFilm *= refK; }

    STD.forEach(function (s) {
      var T2 = s.t + 273.15, dRH2 = s.rhHi - s.rhLo, mean2 = (s.rhHi + s.rhLo) / 2;
      var kT = function (E) { return Math.exp(-E / R * (1 / T2 - 1 / T1)); };
      var hygK = 1, uRH = 0;
      if (hygro && Math.abs(mean2 - mean1) >= 1) {
        if (beta > 0) { hygK = Math.exp(beta * (mean2 - mean1)); uRH = Math.abs(Math.log(hygK)) * 0.3; }
        else uRH = otr ? Math.log(1 + Math.abs(mean2 - mean1) / 25) : Math.log(1.5);   // OTR of EVOH/PA can change several-fold with humidity
      }
      // Driving force: humidity difference (WVTR) or oxygen partial pressure (OTR)
      var kRH = otr ? ((st.norm ? 1 : s.o2 / st.o2)) : dRH2 / dRH1;
      var est = vFilm * kT(Ea) * kRH * hygK;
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
      if (hygK > 5 || hygK < 0.2) flags.push('large humidity correction: check against measured data at this humidity');
      var sameCond = Math.abs(s.t - st.t) < 0.05 && s.rhHi === st.rhHi && s.rhLo === st.rhLo && (!otr || st.norm || s.o2 === st.o2);
      out.rows.push({ s: s, est: est, lo: est * Math.exp(-u), hi: est * Math.exp(u),
        kT: kT(Ea), kTlo: kT(Ea - EaHalf), kThi: kT(Ea + EaHalf), kRH: kRH, hygK: hygK, uRH: uRH,
        dRH2: dRH2, mean2: mean2, samePrinciple: s.p === src.p,
        cond: (Math.exp(uCond) - 1) * 100, meth: mRel * 100, self: isSelf && sameCond, flags: flags });
    });
    out.v = v; out.vFilm = vFilm; out.gap = gapInfo; out.refK = hasRef ? refK : null;
    out.src = src; out.dRH1 = dRH1; out.mean1 = mean1;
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

  function tableHTML(r) {
    if (r.err) return '<div class="alert alert-warning">' + esc(r.err) + '</div>';
    var body = '';
    GROUPS.forEach(function (g) {
      body += '<tr class="std-group"><td colspan="5">' + esc(PRINCIPLES[g].name) + '</td></tr>';
      r.rows.filter(function (x) { return x.s.p === g; }).forEach(function (x) {
        var open = st.open === x.s.id;
        body += '<tr class="' + (x.self ? 'std-self' : '') + '">' +
          '<td><button type="button" class="std-name" data-std="' + x.s.id + '" aria-expanded="' + open + '" title="Show what this standard is">' + esc(x.s.name) + ' <span aria-hidden="true">' + (open ? '▴' : '▾') + '</span></button></td>' +
          '<td>' + condText(x.s) + '</td>' +
          '<td><strong>' + fmt(x.est) + '</strong>' + (x.flags.length ? '<div class="std-flag">⚠ ' + esc(x.flags.join('; ')) + '</div>' : '') + '</td>' +
          '<td>' + (x.self ? '<span class="std-you">your result</span>' : fmt(x.lo) + ' – ' + fmt(x.hi)) + '</td>' +
          '<td class="std-u">' + (x.self ? '' : '±' + x.cond.toFixed(0) + ' % · ±' + x.meth.toFixed(0) + ' %') + '</td></tr>';
        if (open) body += '<tr class="std-open"><td colspan="5">' + stdDetails(x.s) + '</td></tr>';
      });
    });
    return '<div class="std-tbl-wrap"><table class="std-tbl"><thead><tr><th>Standard</th><th>Typical conditions<br><small>' + (r.otr ? 'test gas / carrier RH' : 'wet / dry side') + '</small></th><th>Estimated ' + LBL() + '<br><small>' + U() + '</small></th><th>Likely range</th><th>Uncertainty<br><small>conditions · method</small></th></tr></thead><tbody>' + body + '</tbody></table></div>' +
      (r.notes.length ? '<p class="std-flag">' + r.notes.map(esc).join(' ') + '</p>' : '') +
      '<p class="std-foot">Click a standard to see what it is. The method part of the uncertainty is a working assumption (±' + (METHOD.same * 100) + ' % same principle, ±' + (METHOD.other * 100) + ' % different principle), not a value from the standards.</p>';
  }

  // Step-by-step conversion for one target standard, with the user's numbers
  function explainHTML(r) {
    if (r.err) return '';
    var x = null;
    for (var i = 0; i < r.rows.length; i++) if (r.rows[i].s.id === st.explain) x = r.rows[i];
    if (!x) x = r.rows[0];
    var opts = STD.map(function (s) { return '<option value="' + s.id + '"' + (s.id === x.s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('');
    var s = x.s, src = r.src;
    var steps = '';
    var n = 0;
    function step(title, body) { n++; steps += '<li><div class="std-step-n">' + n + '</div><div><div class="std-step-t">' + title + '</div>' + body + '</div></li>'; }

    var start = fmt(r.v) + ' ' + U();
    var startBody = r.otr
      ? '<p>Your result: <strong>' + start + '</strong>, measured with ' + esc(src.name) + ' at ' + st.t + ' °C, ' + st.rhHi + ' % RH on the test-gas side and ' + st.rhLo + ' % on the carrier side' + (st.norm ? ', expressed per atmosphere of oxygen.' : ', with ' + st.o2 + ' % oxygen in the test gas.') + '</p>'
      : '<p>Your result: <strong>' + start + '</strong>, measured with ' + esc(src.name) + ' at ' + st.t + ' °C, ' + st.rhHi + ' % RH on the wet side and ' + st.rhLo + ' % on the dry side.</p>';
    if (r.gap) startBody += '<p>Still-air correction: the ' + st.gap + ' mm of air in the cup could pass about ' + fmt(r.gap.Jair) + ' g/m²·day on its own. Removing its resistance, the film alone transmits <strong>' + fmt(r.gap.after) + '</strong>.</p>';
    if (r.refK) startBody += '<p>Reference film correction ×' + r.refK.toFixed(3) + ' (certified ÷ measured in your lab).</p>';
    step('Start from the measured value', startBody);

    step('Temperature: ' + st.t + ' → ' + s.t + ' °C',
      (r.otr ? '<p>Oxygen dissolves and moves faster in a warmer film. The change follows the Arrhenius law. With E<sub>a</sub> = '
             : '<p>At the same relative humidity, a warmer test pushes more water through the film: the film becomes more permeable and the air holds more water vapour. Both effects follow the Arrhenius law with an apparent activation energy. With E<sub>a</sub> = ') + (r.Ea / 1000).toFixed(0) + ' kJ/mol (' + esc(r.EaSource) + '):</p>' +
      '<div class="std-eq">factor = exp[ −E<sub>a</sub>/R · (1/' + (s.t + 273.15).toFixed(2) + ' − 1/' + (st.t + 273.15).toFixed(2) + ') ] = <strong>×' + x.kT.toFixed(3) + '</strong></div>' +
      '<p class="std-small">With E<sub>a</sub> ±' + (r.EaHalf / 1000).toFixed(0) + ' kJ/mol the factor goes from ×' + Math.min(x.kTlo, x.kThi).toFixed(3) + ' to ×' + Math.max(x.kTlo, x.kThi).toFixed(3) + '.</p>');

    if (r.otr) {
      step('Oxygen pressure across the film',
        st.norm ? '<p>Your value is already expressed per atmosphere of oxygen, so the oxygen content of each test does not change it. <strong>×1.000</strong></p>'
        : '<p>Oxygen passes the film because its partial pressure is higher on the test-gas side than on the carrier side (where it is close to zero). The rate is proportional to that pressure: ' + st.o2 + ' % oxygen in your test, ' + s.o2 + ' % in ' + esc(s.name) + '.</p>' +
          '<div class="std-eq">factor = ' + s.o2 + ' / ' + st.o2 + ' = <strong>×' + x.kRH.toFixed(3) + '</strong></div>' +
          '<p class="std-small">Air contains about 21 % oxygen: a test in air reads about one fifth of a test in pure oxygen.</p>');
    } else {
    step('Humidity difference: ' + r.dRH1 + ' → ' + x.dRH2 + ' % RH',
      '<p>Water passes the film because the humidity is different on its two sides, and the rate is proportional to that difference. In your test it is ' + st.rhHi + ' − ' + st.rhLo + ' = ' + r.dRH1 + ' %; in ' + esc(s.name) + ' it is ' + s.rhHi + ' − ' + s.rhLo + ' = ' + x.dRH2 + ' %.</p>' +
      '<div class="std-eq">factor = ' + x.dRH2 + ' / ' + r.dRH1 + ' = <strong>×' + x.kRH.toFixed(3) + '</strong></div>');
    }

    var hygBody;
    if (!r.hygro) hygBody = '<p>This material absorbs little water: its ' + (r.otr ? 'oxygen ' : '') + 'permeability does not depend on how humid it is. <strong>×1.000</strong></p>';
    else if (Math.abs(x.mean2 - r.mean1) < 1) hygBody = '<p>The film sees the same average humidity in both tests (' + r.mean1 + ' %). <strong>×1.000</strong></p>';
    else if (r.beta > 0) hygBody = '<p>This material absorbs water and becomes more permeable ' + (r.otr ? 'to oxygen ' : '') + 'when wetter. The film’s average humidity goes from ' + r.mean1 + ' % to ' + x.mean2 + ' %; with its humidity coefficient β = ' + r.beta + ' per % RH:</p><div class="std-eq">factor = exp[β · (' + x.mean2 + ' − ' + r.mean1 + ')] = <strong>×' + x.hygK.toFixed(3) + '</strong></div>';
    else hygBody = '<p>This material absorbs water, so its permeability changes with the average humidity in the film (' + r.mean1 + ' % → ' + x.mean2 + ' %). No humidity coefficient is available, so no correction is applied and the range is widened by a factor of ×' + Math.exp(x.uRH).toFixed(1) + ' up and down' + (r.otr ? ', because the oxygen barrier of these materials can change several times with humidity' : '') + '. Choose the material from the database to use its own data.</p>';
    step('Water absorbed by the film', hygBody);

    var est = fmt(x.est);
    step('Estimated value',
      '<div class="std-eq">' + fmt(r.vFilm) + ' × ' + x.kT.toFixed(3) + ' × ' + x.kRH.toFixed(3) + ' × ' + x.hygK.toFixed(3) + ' = <strong>' + est + ' ' + U() + '</strong></div>' +
      '<p>This is what the film should transmit at the conditions of ' + esc(s.name) + ', if the instrument read exactly the same way as yours.' + (r.gap && s.p === 'cup' ? ' It is the value of the film alone: a cup test would read slightly lower because of the air in its cup.' : '') + '</p>');

    step('How the instrument reads the ' + (r.otr ? 'oxygen' : 'water'),
      (x.self ? '<p>Same standard and conditions as your test: no method difference.</p>' :
      '<p>' + esc(src.name) + ' uses a <strong>' + esc(PRINCIPLES[src.p].name.toLowerCase()) + '</strong>; ' + esc(s.name) + ' uses ' + (x.samePrinciple ? 'the same principle' : 'a <strong>' + esc(PRINCIPLES[s.p].name.toLowerCase()) + '</strong>') + '. ' +
      (x.samePrinciple ? 'Two instruments of the same type still differ through calibration, specimen mounting and the laboratory, so a margin of ±' + x.meth.toFixed(0) + ' % is added.'
                       : 'Different principles measure the ' + (r.otr ? 'oxygen' : 'water') + ' in different ways (see below), and published comparisons show systematic differences between them. A margin of ±' + x.meth.toFixed(0) + ' % is added. This value is an estimate, not a property of the standards.') + '</p>') +
      '<div class="std-eq">likely range: <strong>' + fmt(x.lo) + ' – ' + fmt(x.hi) + ' ' + U() + '</strong></div>' +
      (x.flags.length ? '<p class="std-flag">⚠ ' + esc(x.flags.join('; ')) + '.</p>' : ''));

    return '<div class="form-group std-explain-pick"><label for="std-explain">Show the conversion to</label><select class="form-input" id="std-explain">' + opts + '</select></div>' +
      '<ol class="std-steps">' + steps + '</ol>';
  }

  function methodologyHTML() { return MODE === 'otr' ? methodologyO() : methodologyW(); }

  function methodologyW() {
    var H3 = '<h3 style="font-family:-apple-system, BlinkMacSystemFont, sans-serif; font-size:1.05rem; color:var(--primary-dark); margin:1.2rem 0 0.5rem 0; font-weight:700;">';
    var BOX = '<div style="background:var(--primary-light); padding:0.7rem; border-radius:8px; border-left:3px solid var(--primary); margin:0.8rem 0; font-family:sans-serif;">';
    var CODE = '<div style="background:#f8fafc; padding:0.9rem; border-radius:6px; font-family:monospace; font-size:0.9rem; text-align:center; border:1px dashed var(--border); margin:0.8rem 0;">';
    var principles = ['ir', 'coul', 'rh', 'cup'].map(function (g) { return '<li><strong>' + esc(PRINCIPLES[g].name) + ':</strong> ' + esc(PRINCIPLES[g].how) + '</li>'; }).join('');
    return '<div class="card methodology-card" style="margin-top:1rem; border-left:4px solid var(--primary);">' +
      '<div style="padding:1.2rem 1.5rem;">' +
      '<h2 style="font-family:Georgia, \'Times New Roman\', serif; font-size:1.2rem; color:var(--text); border-bottom:1px solid var(--border); padding-bottom:0.5rem; margin-bottom:1rem;">Understanding test standard comparison</h2>' +
      '<div style="font-size:0.92rem; line-height:1.75; color:#334155; font-family:Georgia, \'Times New Roman\', serif;">' +

      H3 + 'Why does the same film give different values?</h3>' +
      '<p>A WVTR value is not a fixed property of a film. It is the result of a test, and it depends on three things: the <strong>conditions</strong> of the test (temperature and humidity), the <strong>way the instrument reads</strong> the water that passes, and the <strong>specimen and laboratory</strong>. Each standard fixes some of these, so two standards can give two different numbers for the same film, and both can be correct.</p>' +
      BOX + '<strong>Example:</strong> a PET film measured at 23 °C with 50 % RH on one side (ASTM E96 procedure A) and at 38 °C with 90 % RH (ISO 2528 tropical) gives values that differ by a factor of about 4. The film is the same; the test is harsher.</div>' +

      H3 + '1. Conditions: temperature and humidity</h3>' +
      '<p>This part can be calculated, and the calculator does it in three steps:</p>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Temperature.</strong> Water moves faster through a warmer film, and warmer air at the same relative humidity holds more water vapour. The change follows the Arrhenius law; the activation energy E<sub>a</sub> says how strong the effect is. If you choose a material with measurements at several temperatures, its own E<sub>a</sub> is used with its confidence interval; otherwise a typical value for the polymer family, ±10 kJ/mol.</li>' +
      '<li><strong>Humidity difference.</strong> Water moves from the humid side to the dry side. The rate is proportional to the difference in humidity between the two sides: 90 % against 0 % pushes twice as hard as 50 % against 5 %. In a cup with desiccant the dry side is about 0 %; with water it is 100 %.</li>' +
      '<li><strong>Water absorbed by the film.</strong> Polyolefins hardly absorb water, so the step above is enough. Nylon, EVOH, paper and cellulose absorb it and become more permeable when wetter. For them the average humidity inside the film matters: it is about 25 % in a dry cup at 50 % RH and about 75 % in a wet cup. That is why for these materials dry-cup and wet-cup results are very different.</li>' +
      '</ul>' +
      CODE + '<strong>The conversion</strong><br>WVTR₂ = WVTR₁ · exp[−E<sub>a</sub>/R · (1/T₂ − 1/T₁)] · (ΔRH₂ / ΔRH₁) · exp[β · (RH̅₂ − RH̅₁)]</div>' +
      '<p style="font-size:0.85rem; color:var(--text-light);">T in kelvin; ΔRH: humidity difference across the film; RH̅: average humidity in the film; β: humidity coefficient of the material (0 for non-absorbing films).</p>' +

      H3 + '2. How each instrument reads the water</h3>' +
      '<p>Even at identical conditions, instruments built on different principles do not give identical numbers:</p>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' + principles + '</ul>' +
      '<p>The infrared and humidity-sensor methods are <strong>relative</strong>: they are calibrated with a reference film, so their accuracy depends on that film. The cup method is <strong>absolute</strong> (it weighs the water) but includes the resistance of the air in the cup and leaks at the edge, and it is too slow and coarse for good barriers. The coulometric method is also <strong>absolute</strong>: it counts the water through the electrolysis current. Interlaboratory comparisons show that these differences are real but depend on the material and the laboratory; there is no single correction factor. For this reason the calculator does not shift the value for the method, it only widens the range: ±10 % between instruments of the same type, ±25 % between different principles.</p>' +

      H3 + '3. Specimen and laboratory</h3>' +
      '<p>Creases, pinholes, the area masked at the edge, and the time allowed to reach steady state change the result, especially for high-barrier and coated films. The calculator cannot see these: they are part of the method margin.</p>' +

      H3 + 'How to read the result</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Estimated WVTR</strong> is the most likely value under the other standard.</li>' +
      '<li><strong>Likely range</strong> combines the two uncertainties. The conditions part is calculated from the data; the method part is estimated.</li>' +
      '<li>A warning (⚠) means the estimated value is outside what that method measures well. The number may still be right, but the test would not confirm it.</li>' +
      '</ul>' +

      H3 + 'How to reduce the uncertainty</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Choose the material from the database</strong>, if it has measurements at several temperatures: its own E<sub>a</sub> and humidity coefficient replace the typical values.</li>' +
      '<li><strong>Measure a reference film</strong> with a certified value in your own instrument. The ratio corrects the systematic offset of your laboratory and narrows the method margin.</li>' +
      '<li><strong>Enter the air gap</strong> for cup tests on permeable films (above about 10 g/m²·day), where the still air in the cup adds a significant resistance.</li>' +
      '<li>For a contract or a specification, <strong>measure with the standard that is required</strong>. A conversion supports decisions; it does not replace the test.</li>' +
      '</ul>' +

      H3 + 'Further reading & standards</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0; color:var(--text-light); font-size:0.85rem;">' +
      '<li>ASTM F1249, ASTM F3299, ASTM E398, ASTM E96/E96M</li>' +
      '<li>ISO 15106-1, -2, -3; ISO 2528; DIN 53122-1; JIS K7129; JIS Z0208</li>' +
      '<li>Gennadios A. et al. (1994), correction for the still air in cup tests</li>' +
      '<li><a style="color:var(--primary)" href="guides/barrier-test-methods.html">WVTR and OTR test methods compared</a></li>' +
      '</ul>' +

      '<div style="margin-top:1.5rem; padding:0.9rem; background:var(--bg); border-radius:8px; font-size:0.88rem; color:var(--text-light); border-left:4px solid var(--primary); font-family:sans-serif;">' +
      '<strong>Operational note:</strong> As ASTM E96 itself states, results obtained with one method or set of conditions cannot be used to predict results under another. These estimates help compare datasheets and plan tests; for specifications, claims or regulatory submissions, measure with the required standard.</div>' +
      '</div></div></div>';
  }

  function methodologyO() {
    var H3 = '<h3 style="font-family:-apple-system, BlinkMacSystemFont, sans-serif; font-size:1.05rem; color:var(--primary-dark); margin:1.2rem 0 0.5rem 0; font-weight:700;">';
    var BOX = '<div style="background:var(--primary-light); padding:0.7rem; border-radius:8px; border-left:3px solid var(--primary); margin:0.8rem 0; font-family:sans-serif;">';
    var CODE = '<div style="background:#f8fafc; padding:0.9rem; border-radius:6px; font-family:monospace; font-size:0.9rem; text-align:center; border:1px dashed var(--border); margin:0.8rem 0;">';
    var principles = GROUPS.map(function (g) { return '<li><strong>' + esc(PRINCIPLES[g].name) + ':</strong> ' + esc(PRINCIPLES[g].how) + '</li>'; }).join('');
    return '<div class="card methodology-card" style="margin-top:1rem; border-left:4px solid var(--primary);">' +
      '<div style="padding:1.2rem 1.5rem;">' +
      '<h2 style="font-family:Georgia, \'Times New Roman\', serif; font-size:1.2rem; color:var(--text); border-bottom:1px solid var(--border); padding-bottom:0.5rem; margin-bottom:1rem;">Understanding test standard comparison (OTR)</h2>' +
      '<div style="font-size:0.92rem; line-height:1.75; color:#334155; font-family:Georgia, \'Times New Roman\', serif;">' +

      H3 + 'Why does the same film give different values?</h3>' +
      '<p>An OTR value is the result of a test, not a fixed property of the film. It depends on the <strong>conditions</strong> (temperature, humidity and how much oxygen is in the test gas), on <strong>how the instrument reads</strong> the oxygen that passes, and on the <strong>specimen and laboratory</strong>. Two standards can give two different numbers for the same film, and both can be correct.</p>' +
      BOX + '<strong>Example:</strong> an EVOH film tested dry (0 % RH) and at 85 % RH at the same temperature can differ by a factor of ten or more, because water absorbed by EVOH opens its structure to oxygen. A polyethylene film gives almost the same value in both tests.</div>' +

      H3 + '1. Conditions: temperature, oxygen and humidity</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Temperature.</strong> Oxygen dissolves and moves faster in a warmer film. The change follows the Arrhenius law; the activation energy E<sub>a</sub> says how strong it is. With a material that has measurements at several temperatures its own E<sub>a</sub> is used; otherwise a typical value for the polymer family, ±10 kJ/mol.</li>' +
      '<li><strong>Oxygen pressure.</strong> The rate is proportional to the oxygen partial pressure difference across the film. Most standards use pure oxygen on one side and oxygen-free nitrogen on the other; a test with air (about 21 % oxygen) reads about one fifth. Values expressed per atmosphere (cc/m²·day·atm) already remove this effect.</li>' +
      '<li><strong>Humidity.</strong> Unlike water vapour, oxygen does not need a humidity difference to pass. But materials that absorb water — EVOH, polyamide, cellulose — become much more permeable to oxygen when wet. For them the humidity of the film, the average of the two sides, is the key condition. Polyolefins, PET and PVDC change little.</li>' +
      '</ul>' +
      CODE + '<strong>The conversion</strong><br>OTR₂ = OTR₁ · exp[−E<sub>a</sub>/R · (1/T₂ − 1/T₁)] · (pO₂,₂ / pO₂,₁) · exp[β · (RH̅₂ − RH̅₁)]</div>' +
      '<p style="font-size:0.85rem; color:var(--text-light);">T in kelvin; pO₂: oxygen partial pressure of the test gas; RH̅: average humidity in the film; β: humidity coefficient of the material (0 for materials that do not absorb water).</p>' +

      H3 + '2. How each instrument reads the oxygen</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' + principles + '</ul>' +
      '<p>The differential-pressure method measures the gas directly; the carrier-gas methods depend on the sensor and its calibration. ASTM F2622 itself states that the precision of each sensor design must be established separately. As for water vapour, there is no single correction factor between principles, so the calculator does not shift the value for the method: it widens the range, ±10 % between instruments of the same type and ±25 % between different principles.</p>' +

      H3 + '3. Specimen and laboratory</h3>' +
      '<p>Leaks at the clamping edge, creases, pinholes in coatings and the time allowed to reach steady state change the result, especially for high barriers. Humidified tests also need time for the film to absorb water. These effects are part of the method margin.</p>' +

      H3 + 'How to read the result</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Estimated OTR</strong> is the most likely value under the other standard.</li>' +
      '<li><strong>Likely range</strong> combines the two uncertainties. The conditions part is calculated from the data; the method part is estimated.</li>' +
      '<li>A warning (⚠) means the value is outside the range validated for that method.</li>' +
      '</ul>' +

      H3 + 'How to reduce the uncertainty</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0;">' +
      '<li><strong>Choose the material from the database</strong>: its own E<sub>a</sub> and humidity coefficient replace the typical values. For EVOH and polyamide this matters most.</li>' +
      '<li><strong>Always state the humidity</strong> of an OTR value. Without it, a value for a water-absorbing material cannot be converted reliably.</li>' +
      '<li><strong>Measure a reference film</strong> with a certified value in your own instrument to correct the offset of your laboratory.</li>' +
      '<li>For a contract or a specification, <strong>measure with the standard that is required</strong>.</li>' +
      '</ul>' +

      H3 + 'Further reading & standards</h3>' +
      '<ul style="padding-left:1.2rem; margin:0.5rem 0; color:var(--text-light); font-size:0.85rem;">' +
      '<li>ASTM D3985, ASTM F1927, ASTM F2622, ASTM F3136, ASTM D1434</li>' +
      '<li>ISO 15105-1, ISO 15105-2; DIN 53380-3; JIS K7126-1, -2</li>' +
      '<li><a style="color:var(--primary)" href="guides/barrier-test-methods.html">WVTR and OTR test methods compared</a></li>' +
      '</ul>' +

      '<div style="margin-top:1.5rem; padding:0.9rem; background:var(--bg); border-radius:8px; font-size:0.88rem; color:var(--text-light); border-left:4px solid var(--primary); font-family:sans-serif;">' +
      '<strong>Operational note:</strong> These estimates help compare datasheets and plan tests. For specifications, claims or regulatory submissions, measure with the required standard and conditions.</div>' +
      '</div></div></div>';
  }

  function resultsHTML() {
    var r = compute();
    return { table: tableHTML(r), explain: explainHTML(r) };
  }

  function render() {
    sync();
    var otr = MODE === 'otr';
    var stdOpts = GROUPS.map(function (g) {
      return '<optgroup label="' + esc(PRINCIPLES[g].name) + '">' + STD.filter(function (s) { return s.p === g; }).map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === st.std ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</optgroup>';
    }).join('');
    var famOpts = FAM.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === st.fam ? ' selected' : '') + '>' + esc(f[1]) + '</option>'; }).join('');
    var key = otr ? 'otrValues' : 'wvtrValues';
    var matList = (typeof DB !== 'undefined' ? DB.materials : []).filter(function (m) { return m[key] && m[key].length; })
      .map(function (m) { return '<option value="' + esc(m.name) + '"></option>'; }).join('');
    var src = stdById(st.std);
    var res = resultsHTML();
    var hint = 'font-size:0.65rem;color:var(--text-light);display:block;margin-top:0.25rem';
    var unitSel = otr
      ? '<select class="form-input" id="std-unit" aria-label="Unit"><option value="1"' + (st.unit === 1 && !st.norm ? ' selected' : '') + '>cc/m²·day</option><option value="15.5"' + (st.unit === 15.5 ? ' selected' : '') + '>cc/100 in²·day</option><option value="norm"' + (st.norm ? ' selected' : '') + '>cc/m²·day·atm</option></select>'
      : '<select class="form-input" id="std-unit" aria-label="Unit"><option value="1"' + (st.unit === 1 ? ' selected' : '') + '>g/m²·day</option><option value="15.5"' + (st.unit === 15.5 ? ' selected' : '') + '>g/100 in²·day</option></select>';
    var humid = otr
      ? '<div class="form-group"><label>Humidity, test gas / carrier side (% RH)</label><div class="std-row"><input class="form-input" id="std-rhhi" type="number" step="1" min="0" max="100" value="' + st.rhHi + '" aria-label="Test gas RH"><span class="std-sep">/</span><input class="form-input" id="std-rhlo" type="number" step="1" min="0" max="100" value="' + st.rhLo + '" aria-label="Carrier gas RH"></div><span style="' + hint + '">Filled in from the standard; change them if your test used other values. Usually the same on both sides.</span></div>'
      : '<div class="form-group"><label>Humidity, wet side / dry side (% RH)</label><div class="std-row"><input class="form-input" id="std-rhhi" type="number" step="1" min="0" max="100" value="' + st.rhHi + '" aria-label="Wet side RH"><span class="std-sep">/</span><input class="form-input" id="std-rhlo" type="number" step="1" min="0" max="100" value="' + st.rhLo + '" aria-label="Dry side RH"></div><span style="' + hint + '">Filled in from the standard; change them if your test used other values. Desiccant ≈ 0 %, water = 100 %.</span></div>';
    var extra = otr
      ? '<div class="form-group"><label for="std-o2">Oxygen in the test gas (%)</label><input class="form-input" id="std-o2" type="number" step="any" min="0" max="100" value="' + st.o2 + '"' + (st.norm ? ' disabled' : '') + '><span style="' + hint + '">100 for pure oxygen, 21 for air. Not needed for values per atmosphere.</span></div>'
      : '';
    var gapBox = otr ? '' :
            '<div><label for="std-gap" style="font-weight:500">Cup tests: air gap between film and desiccant or water (mm)</label><input class="form-input" id="std-gap" type="number" step="0.5" min="0" value="' + esc(st.gap) + '"' + (src.p === 'cup' ? '' : ' disabled placeholder="only for cup methods"') + '><span style="' + hint + '">Matters only for permeable films.</span></div>';
    return '<div class="std-page">' +
      '<div class="card"><h2>Test Standards Comparison — ' + LBL() + '</h2>' +
        '<p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">Estimate what ' + (otr ? 'an OTR' : 'a WVTR') + ' result would read under other test standards, with a likely range. The explanation below shows each step. Use the WVTR / OTR switch at the top to change between the two.</p>' +
        '<div class="grid grid-3">' +
          '<div class="form-group"><label for="std-v">Measured ' + LBL() + '</label><div class="std-row"><input class="form-input" id="std-v" type="number" step="any" min="0" value="' + st.v + '">' + unitSel + '</div></div>' +
          '<div class="form-group"><label for="std-std">Measured with</label><select class="form-input" id="std-std">' + stdOpts + '</select></div>' +
          '<div class="form-group"><label for="std-t">Test temperature (°C)</label><input class="form-input" id="std-t" type="number" step="0.1" value="' + st.t + '"></div>' +
          humid + extra +
          '<div class="form-group"><label for="std-mat">Material from the database (optional)</label><input class="form-input" id="std-mat" list="std-mat-list" placeholder="Start typing a name…" value="' + esc(st.mat) + '"><datalist id="std-mat-list">' + matList + '</datalist><span style="' + hint + '">Uses its own temperature and humidity data when available.</span></div>' +
          '<div class="form-group"><label for="std-fam">Otherwise, material type</label><select class="form-input" id="std-fam"' + (materialInfo(st.mat) ? ' disabled' : '') + '>' + famOpts + '</select></div>' +
        '</div>' +
        '<div class="form-group" style="margin-top:0.5rem;padding:0.6rem;background:var(--primary-light);border-radius:8px">' +
          '<label style="font-weight:600">Reduce the uncertainty (optional)</label>' +
          '<div class="grid grid-2">' +
            '<div><label for="std-refm" style="font-weight:500">Reference film in your lab: measured / certified (' + U() + ')</label><div class="std-row"><input class="form-input" id="std-refm" type="number" step="any" min="0" placeholder="measured" value="' + esc(st.refMeas) + '"><span class="std-sep">/</span><input class="form-input" id="std-refc" type="number" step="any" min="0" placeholder="certified" value="' + esc(st.refCert) + '"></div><span style="' + hint + '">Same instrument and conditions. Corrects the systematic offset of your laboratory.</span></div>' +
            gapBox +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card"><h2>Estimated ' + LBL() + ' by standard</h2><div id="std-out">' + res.table + '</div></div>' +
      '<div class="card"><h2>How the value is converted</h2><p style="font-size:.78rem;color:var(--text-light);margin-bottom:.75rem">The same calculation, step by step, with your numbers.</p><div id="std-explain-out">' + res.explain + '</div></div>' +
      methodologyHTML() +
    '</div>';
  }

  function refresh() {
    var res = resultsHTML();
    var o = byId('std-out'); if (o) o.innerHTML = res.table;
    var e = byId('std-explain-out'); if (e) e.innerHTML = res.explain;
  }

  function rerender() { var c = byId('app-content'); if (c) { c.innerHTML = render(); wire(); } }

  function wire() {
    sync();
    var root = document.querySelector('.std-page'); if (!root) return;
    function num(id) { var x = parseFloat(byId(id).value); return isFinite(x) ? x : NaN; }
    root.addEventListener('input', function (e) {
      var id = e.target.id;
      if (id === 'std-v') st.v = num('std-v');
      else if (id === 'std-t') st.t = num('std-t');
      else if (id === 'std-rhhi') st.rhHi = num('std-rhhi');
      else if (id === 'std-rhlo') st.rhLo = num('std-rhlo');
      else if (id === 'std-mat') { st.mat = e.target.value; var f = byId('std-fam'); if (f) f.disabled = !!materialInfo(st.mat); }
      else if (id === 'std-gap') st.gap = e.target.value;
      else if (id === 'std-o2') st.o2 = num('std-o2');
      else if (id === 'std-refm') st.refMeas = e.target.value;
      else if (id === 'std-refc') st.refCert = e.target.value;
      else return;
      refresh();
    });
    root.addEventListener('change', function (e) {
      var id = e.target.id;
      if (id === 'std-std') {
        st.std = e.target.value; var s = stdById(st.std);
        st.t = s.t; st.rhHi = s.rhHi; st.rhLo = s.rhLo; if (s.o2) st.o2 = s.o2; if (s.p !== 'cup') st.gap = '';
        if (st.explain === st.std) st.explain = STD[0].id === st.std ? STD[1].id : STD[0].id;
        rerender(); return;
      }
      if (id === 'std-unit') {
        if (e.target.value === 'norm') { st.norm = true; st.unit = 1; } else { st.norm = false; st.unit = parseFloat(e.target.value); }
        rerender(); return;
      }
      else if (id === 'std-fam') st.fam = e.target.value;
      else if (id === 'std-explain') st.explain = e.target.value;
      else return;
      refresh();
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.std-name') : null;
      if (!b) return;
      var id = b.getAttribute('data-std'); st.open = st.open === id ? '' : id; refresh();
    });
  }

  return { render: render, wire: wire, _compute: compute, _std: function () { sync(); return STD; }, _state: function () { sync(); return st; }, _airGapRate: airGapRate };
})();

function renderStandards() { return Standards.render(); }
