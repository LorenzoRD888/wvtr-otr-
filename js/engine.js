// ====================================================================
// ⚙️ ENGINE.JS - Core calculation engine, DB, State, constants
// ====================================================================

const Engine = {
  R_GAS: 8.314,
  mode: 'wvtr',

  // Optional features — OFF by default so they don't affect the
  // existing database or UI until explicitly enabled.
  //   aromaScalping: shows the scalping advisory under the result
  //   defectModel:   already inert (only activates if a material has
  //                  defectDensity_per_cm2 + defectRadius_um fields)
  FEATURES: {
    aromaScalping: false
  },

  // ------------------------------------------------------------------
  // 💧 ANTOINE — saturation water-vapour pressure vs temperature
  // log10(P_mmHg) = A − B/(C + T_°C)   (Antoine, water, 1–100°C)
  // Returns saturation pressure in Pa.
  // ------------------------------------------------------------------
  waterVaporPressure: function(tempC) {
    var A = 8.07131, B = 1730.63, C = 233.426; // water, mmHg, °C (1–100°C)
    var pmmHg = Math.pow(10, A - B / (C + tempC));
    return pmmHg * 133.322; // mmHg → Pa
  },

  // Driving force for water-vapour transmission at (T, RH):
  //   Δp = P_sat(T) × (RH_in − RH_out)/100
  // Used to scale WVTR correctly between conditions (complements Arrhenius,
  // which scales the permeance; Antoine scales the partial-pressure driving force).
  wvtrDrivingForce: function(tempC, rhInside, rhOutside) {
    var dRH = (rhInside - (rhOutside || 0)) / 100;
    return Engine.waterVaporPressure(tempC) * dRH; // Pa
  },

  // ------------------------------------------------------------------
  // 💶 LAMINATE COST ESTIMATOR (€/m²)
  // Inert unless materials carry a `cost_per_kg` (€/kg) and `density`
  // (kg/m³). Cost of a layer = density × thickness(µm)×1e-6 × cost_per_kg.
  // Returns total €/m² and per-layer breakdown; null if no cost data.
  // ------------------------------------------------------------------
  calcLaminateCost: function(layers, materials) {
    var total = 0, perLayer = [], anyCost = false;
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].mid === null || !layers[i].thick) continue;
      var mat = null;
      for (var j = 0; j < materials.length; j++)
        if (String(materials[j].id) === String(layers[i].mid)) { mat = materials[j]; break; }
      if (!mat) continue;
      var costKg = mat.cost_per_kg || 0;
      var dens   = mat.density || 0;
      var gsm    = (dens > 0) ? dens * layers[i].thick * 1e-6 : 0; // kg/m²
      var cost   = costKg * gsm; // €/m²
      if (costKg > 0) anyCost = true;
      total += cost;
      perLayer.push({ name: mat.name, gsm: gsm, costPerM2: cost, hasCost: costKg > 0 });
    }
    if (!anyCost) return null;
    return { totalPerM2: total, layers: perLayer };
  },


  // Sorption of flavour/aroma compounds (limonene, esters...) INTO the
  // polymer. Polyolefins (PE/PP) absorb strongly; polar/high-barrier
  // films (PET, EVOH, PA, PVOH) resist sorption. Returns a risk level
  // for the food-contact (innermost) layer.
  // ------------------------------------------------------------------
  AROMA_SCALPING: {
    high:     ['PE', 'LDPE', 'LLDPE', 'HDPE', 'PP', 'CPP', 'BOPP', 'OPP', 'EVA', 'POLYOLEFIN', 'IONOMER', 'SURLYN'],
    medium:   ['PLA', 'PS', 'PVC', 'ADHESIVE', 'TIE'],
    low:      ['PET', 'BOPET', 'PA', 'NYLON', 'OPA', 'EVOH', 'PVOH', 'PVDC', 'PEN', 'PCTFE', 'ACLAR']
  },

  aromaScalpingRisk: function(material) {
    if (!material) return null;
    var map = Engine.AROMA_SCALPING;
    var fam = String(material.family || '').toUpperCase().trim();
    var name = String(material.name || '').toUpperCase();

    // 1) Exact family match (most reliable — avoids "PET" matching "PE").
    function famIn(list) { for (var i = 0; i < list.length; i++) if (fam === list[i]) return true; return false; }
    // 2) Fallback: whole-token match in the name (split on non-alphanumerics).
    var tokens = name.split(/[^A-Z0-9]+/).filter(Boolean);
    function tokenIn(list) {
      for (var i = 0; i < list.length; i++)
        for (var j = 0; j < tokens.length; j++)
          if (tokens[j] === list[i]) return true;
      return false;
    }
    function match(list) { return famIn(list) || tokenIn(list); }

    // Check LOW first (PET, PA, EVOH... are specific), then HIGH, then MEDIUM,
    // so polar/high-barrier polymers are never misread as polyolefins.
    if (match(map.low))    return { level: 'low',    label: 'Low scalping risk',   color: '#16a34a',
                                    note: 'Polar / high-barrier polymer — resists aroma sorption.' };
    if (match(map.high))   return { level: 'high',   label: 'High scalping risk',  color: '#dc2626',
                                    note: 'Polyolefin-type layer — readily absorbs flavour/aroma compounds (e.g. limonene, esters).' };
    if (match(map.medium)) return { level: 'medium', label: 'Moderate scalping risk', color: '#d97706',
                                    note: 'Intermediate aroma sorption — evaluate for sensitive flavours.' };
    return null;
  },



  // For a coated/metallized film the measured barrier is dominated by
  // microscopic defects, not the intrinsic coating. Flux through an
  // isolated circular defect of radius a into a substrate of thickness L
  // spreads laterally, so effective permeation >> geometric defect area.
  //
  //   P_defects ≈ N · 4 · P_sub · a        (lateral "diffusion-to-a-disk")
  //   1/P_eff   = 1/(P_defects + P_intrinsic)
  //
  //   N  = defect density (defects per m²)
  //   a  = defect radius (m)
  //   P_sub = substrate permeance (same units as transmission)
  // Returns effective surface transmission and the Barrier Improvement Factor.
  // NOTE: engineering estimate — the prefactor needs calibration on real data.
  // ------------------------------------------------------------------
  calcDefectBarrier: function(p) {
    var N_per_m2 = (p.defectDensity_per_cm2 || 0) * 1e4; // /cm² → /m²
    var a_m      = (p.defectRadius_um || 0) * 1e-6;       // µm → m
    var pSub     = p.substratePermeance || 0;            // bare-substrate transmission
    var pIntrins = p.intrinsicPermeance || 0;            // perfect-coating residual

    var pDefects = N_per_m2 * 4 * pSub * a_m;
    var pEff = pDefects + pIntrins;
    if (pEff <= 0) pEff = 1e-9;

    var bif = (pSub > 0) ? pSub / pEff : null;
    return {
      transmission: pEff,
      defectContribution: pDefects,
      intrinsicContribution: pIntrins,
      BIF: bif
    };
  },

  calcHygroscopicCorrection: function(mat, condition, mode) {
    mode = mode || Engine.mode;
    var betaKey = mode === 'wvtr' ? 'hygroscopicBetaWVTR' : 'hygroscopicBetaOTR';
    var refKey  = mode === 'wvtr' ? 'hygroscopicRefRHWVTR' : 'hygroscopicRefRHOTR';
    var beta   = mat[betaKey];
    var refRH  = mat[refKey];

    if (!beta && mat.hygroscopicBeta > 0) {
      beta  = mat.hygroscopicBeta;
      refRH = mat.hygroscopicRefRH || 50;
    }
    if (!beta || beta <= 0) return { factor: 1, correction: 0, message: null };

    if (!refRH || refRH === 50) {
      var testRH = null;
      if (mat.validConditions && mat.validConditions.length > 0) {
        var bestMatch = mat.validConditions[0];
        var minTempDiff = Math.abs(mat.validConditions[0].temperature - condition.temperature);
        for (var i = 1; i < mat.validConditions.length; i++) {
          var diff = Math.abs(mat.validConditions[i].temperature - condition.temperature);
          if (diff < minTempDiff) { minTempDiff = diff; bestMatch = mat.validConditions[i]; }
        }
        testRH = bestMatch.humidity;
      }
      if (testRH !== null && Math.abs(testRH - condition.humidity) < 2)
        return { factor: 1, correction: 0, message: null };
      if (testRH !== null) refRH = testRH;
    }
    if (!refRH) refRH = 50;

    var rhDiff = condition.humidity - refRH;
    if (Math.abs(rhDiff) < 2) return { factor: 1, correction: 0, message: null };

    // FIX 6: Quadratic hygroscopic correction.
    // Linear β underestimates EVOH above 75–80% RH where diffusivity rises
    // super-linearly. Model: P_corrected = P_ref × exp(β·ΔRH + β₂·ΔRH²)
    // β₂ (hygroscopicBeta2) defaults to 0 → identical to original linear model.
    // Literature values for EVOH 32 mol% ethylene (Lagaron et al. 2001):
    //   β  ≈ 0.030 %RH⁻¹  β₂ ≈ 0.0003 %RH⁻² (significant above 75% RH)
    var beta2Key = mode === 'wvtr' ? 'hygroscopicBeta2WVTR' : 'hygroscopicBeta2OTR';
    var beta2    = mat[beta2Key] || mat.hygroscopicBeta2 || 0;

    var factor        = Math.exp(beta * rhDiff + beta2 * rhDiff * rhDiff);
    var correctionPct = (factor - 1) * 100;
    var quadNote      = beta2 > 0 ? ' (quadratic β₂ active)' : '';
    return {
      factor:        factor,
      correction:    correctionPct,
      message:       mat.name + ': +' + correctionPct.toFixed(1) + '% permeability at ' +
                     condition.humidity + '% RH vs ' + refRH + '% RH reference' + quadNote,
      isSignificant: Math.abs(correctionPct) > 10
    };
  },

  validateData: function(mat) {
    var errs = [];
    var vals = this.mode === 'wvtr' ? mat.wvtrValues : mat.otrValues;
    if (!vals || vals.length === 0) errs.push('No ' + (this.mode === 'wvtr' ? 'WVTR' : 'OTR') + ' data');

    if (vals && vals.length > 0) {
      var hasAnyCond = false;
      for (var ci = 0; ci < vals.length; ci++) {
        var c = Engine._getCondFromVal(vals[ci], mat, ci);
        if (c) { hasAnyCond = true; break; }
      }
      if (!hasAnyCond) errs.push('No test conditions');
    } else if (!mat.validConditions || mat.validConditions.length === 0) {
      errs.push('No test conditions');
    }

    for (var i = 0; i < (vals || []).length; i++) {
      var w = vals[i];
      if (!w || w.value == null || isNaN(w.value)) errs.push('Row ' + (i + 1) + ': value null/NaN');
      else if (w.value < 0) errs.push('Row ' + (i + 1) + ': negative value');
      if (!w || w.thickness == null || isNaN(w.thickness)) errs.push('Row ' + (i + 1) + ': thickness null/NaN');
      else if (w.thickness <= 0) errs.push('Row ' + (i + 1) + ': thickness must be > 0');
    }
    return errs;
  },

  getValues: function(mat) { return this.mode === 'wvtr' ? mat.wvtrValues : mat.otrValues; },

  _getCondFromVal: function(val, mat, idx) {
    if (val && val.temperature != null && val.humidity != null)
      return { temperature: val.temperature, humidity: val.humidity };
    if (mat.validConditions && mat.validConditions[idx] != null)
      return mat.validConditions[idx];
    return null;
  },

  _getAvailableConditions: function(mat) {
    var vals = this.getValues(mat);
    if (!vals || vals.length === 0) return [];
    var activeMethod = (typeof State !== 'undefined' && State.selectedTestMethod) ? State.selectedTestMethod.trim().toLowerCase() : '';
    var result = [];
    for (var i = 0; i < vals.length; i++) {
      var c = this._getCondFromVal(vals[i], mat, i);
      if (!c) continue;
      var rowTM = (vals[i].testMethod) ||
                  (mat.validConditions && mat.validConditions[i] && mat.validConditions[i].testMethod) ||
                  (Engine.mode === 'wvtr' ? mat.testMethodWVTR : mat.testMethodOTR) ||
                  (mat.testMethod) || '';
      if (activeMethod && rowTM && rowTM.trim().toLowerCase() !== activeMethod) continue;
      var already = false;
      for (var j = 0; j < result.length; j++) {
        if (Math.abs(result[j].temperature - c.temperature) < 0.01 &&
            Math.abs(result[j].humidity    - c.humidity)    < 0.01 &&
            (result[j].testMethod || '') === rowTM) { already = true; break; }
      }
      if (!already) {
        var condObj = { temperature: c.temperature, humidity: c.humidity };
        if (rowTM) condObj.testMethod = rowTM;
        result.push(condObj);
      }
    }
    return result;
  },

  getUnits: function() {
    return this.mode === 'wvtr'
      ? { value: 'g/m²·day',  label: 'WVTR' }
      : { value: 'cc/m²·day', label: 'OTR'  };
  },

  findCommonConditions: function(layers, materials, testMethodFilter) {
    var mats = layers
      .filter(function(l) { return l.mid !== null; })
      .map(function(l) { return materials.find(function(m) { return String(m.id) === String(l.mid); }); })
      .filter(Boolean);
    if (mats.length === 0) return { conditions: [], error: null, warning: null, matInfo: null };

    var allE = [];
    for (var j = 0; j < mats.length; j++) {
      var v = Engine.validateData(mats[j]);
      for (var k = 0; k < v.length; k++) allE.push(v[k]);
    }
    if (allE.length > 0) return { conditions: [], error: allE.join('. '), warning: null, matInfo: null };

    var common = Engine._getAvailableConditions(mats[0]);
    for (var i = 1; i < mats.length; i++) {
      var nc = Engine._getAvailableConditions(mats[i]);
      common = common.filter(function(c) {
        return nc.some(function(n) {
          return Math.abs(n.temperature - c.temperature) < 0.01 &&
                 Math.abs(n.humidity    - c.humidity)    < 0.01;
        });
      });
    }

    var matInfo = mats.map(function(m) {
      var conds = Engine._getAvailableConditions(m);
      return {
        name:       m.name,
        conditions: conds.map(function(c) { return c.temperature + '°C/' + c.humidity + '%'; })
      };
    });
    if (common.length === 0)
      return { conditions: [], error: 'No common test conditions found', warning: null, matInfo: matInfo };
    return { conditions: common, error: null, warning: null, matInfo: matInfo };
  },

  // ====================================================================
  // FIX: calcLayerResistance ora usa regressione lineare su tutti i punti
  // che matchano la stessa condizione + test method invece di prendere
  // solo il primo. Questo rende il calcolo più accurato quando il DB
  // contiene misurazioni a spessori diversi per la stessa condizione.
  // Formula OLS con intercetta zero pesata per thickness:
  //   P = Σ(v_i × t_i²) / Σ(t_i²)
  // ====================================================================
  calcLayerResistance: function(layer, material, condition) {
    var vals = this.getValues(material);

    // Raccoglie TUTTI i punti che matchano condizione + testMethod
    var matchingPoints = [];
    for (var i = 0; i < vals.length; i++) {
      var c = Engine._getCondFromVal(vals[i], material, i);
      if (!c) continue;
      var condMatch =
        Math.abs(c.temperature - condition.temperature) < 0.01 &&
        Math.abs(c.humidity    - condition.humidity)    < 0.01;

      var rowMethod = (vals[i] && vals[i].testMethod) ||
                      (material.validConditions && material.validConditions[i] &&
                       material.validConditions[i].testMethod) ||
                      (Engine.mode === 'wvtr' ? material.testMethodWVTR : material.testMethodOTR) ||
                      (material.testMethod) || null;

      var methodMatch = !State.selectedTestMethod ||
                        !rowMethod ||
                        rowMethod.trim().toLowerCase() === State.selectedTestMethod.trim().toLowerCase();

      if (condMatch && methodMatch &&
          vals[i].value != null && !isNaN(vals[i].value) &&
          vals[i].thickness > 0) {
        matchingPoints.push({ value: vals[i].value, thickness: vals[i].thickness });
      }
    }

    if (matchingPoints.length === 0)
      return { resistance: null, error: 'Condition or test method not found' };

    // Calcola il coefficiente di permeabilità ottimale
    var permeabilityCoeff;
    if (matchingPoints.length === 1) {
      // Un solo punto → comportamento originale
      permeabilityCoeff = matchingPoints[0].value * matchingPoints[0].thickness;
    } else {
      // Più punti → regressione lineare OLS attraverso l'origine.
      // Modello fisico: value = P / thickness  (permeance P costante)
      // Riscritto come retta y = P·x con y = value, x = 1/thickness.
      // Stima OLS attraverso l'origine: P = Σ(x_i·y_i) / Σ(x_i²)
      //                                   = Σ(v_i / t_i) / Σ(1 / t_i²)
      var sumNum = 0, sumDen = 0;
      for (var j = 0; j < matchingPoints.length; j++) {
        var t = matchingPoints[j].thickness;
        var v = matchingPoints[j].value;
        sumNum += v / t;
        sumDen += 1 / (t * t);
      }
      permeabilityCoeff = sumNum / sumDen;
    }

    if (permeabilityCoeff <= 0.00001)
      return { resistance: Infinity, transmissionAtThickness: 0, isBarrier: true, hygroCorrection: null };

    if (material.isMetallized) {
      // OPTION A: defect-density model (if defect parameters are provided).
      // More rigorous than the metal-thickness fit: models permeation through
      // microscopic pinholes/cracks and reports the Barrier Improvement Factor.
      if (material.defectDensity_per_cm2 > 0 && material.defectRadius_um > 0) {
        var def = Engine.calcDefectBarrier({
          defectDensity_per_cm2: material.defectDensity_per_cm2,
          defectRadius_um:       material.defectRadius_um,
          substratePermeance:    permeabilityCoeff / (layer.thick || 1),
          intrinsicPermeance:    material.intrinsicPermeance || 0
        });
        var pEffDef = def.transmission > 0 ? def.transmission : 1e-9;
        return {
          resistance:              1 / pEffDef,
          transmissionAtThickness: pEffDef,
          isBarrier:               pEffDef < 0.1,
          isMetallized:            true,
          defectModel:             true,
          BIF:                     def.BIF,
          hygroCorrection:         null,
          pointsUsed:              matchingPoints.length
        };
      }

      // OPTION B (default): empirical metal-thickness pinhole correction.
      // FIX 5: Metal thickness correction via empirical pinhole density model.
      // WVTR_eff = WVTR_ref × exp(−k_ph × (t_nm − t_ref_nm))
      // where k_ph ≈ 0.04 nm⁻¹ (Chatham 1996; Yanaka 2001 empirical fit).
      // t_ref_nm = 30 nm (typical measurement thickness for AlOx/SiOx data).
      // If metalThickness_nm is not set, falls back to original behaviour.
      var metalNm = material.metalThickness_nm || 0;
      var surfacePermeability = permeabilityCoeff;
      if (metalNm > 0) {
        var k_ph    = material.metalPinholeK || 0.04;   // nm⁻¹, literature default
        var t_ref   = material.metalRefThickness_nm || 30; // nm reference
        surfacePermeability = permeabilityCoeff * Math.exp(-k_ph * (metalNm - t_ref));
        if (surfacePermeability <= 0) surfacePermeability = 1e-9;
      }
      return {
        resistance:              1 / surfacePermeability,
        transmissionAtThickness: surfacePermeability,
        isBarrier:               surfacePermeability < 0.1,
        isMetallized:            true,
        metalThickness_nm:       metalNm,
        hygroCorrection:         null,
        pointsUsed:              matchingPoints.length
      };
    }

    var baseResistance   = layer.thick / permeabilityCoeff;
    var baseTransmission = 1 / baseResistance;
    var hygro            = Engine.calcHygroscopicCorrection(material, condition, Engine.mode);
    var finalTransmission = baseTransmission * hygro.factor;
    var finalResistance   = finalTransmission > 0 ? 1 / finalTransmission : Infinity;

    return {
      resistance:              finalResistance,
      transmissionAtThickness: finalTransmission,
      baseTransmission:        baseTransmission,
      isBarrier:               finalTransmission < 0.1,
      hygroCorrection:         hygro.factor !== 1 ? hygro : null,
      pointsUsed:              matchingPoints.length,
      permeabilityCoeff:       permeabilityCoeff
    };
  },

  calcTotal: function(layers, materials, condition) {
    var results = [];
    var totalR  = 0;
    for (var i = 0; i < layers.length; i++) {
      var layer = layers[i];
      if (layer.mid === null || layer.thick <= 0)
        return { error: 'All layers must have material and thickness > 0' };
      var mat = null;
      var lmidStr = String(layer.mid);
      for (var j = 0; j < materials.length; j++) {
        if (String(materials[j].id) === lmidStr) { mat = materials[j]; break; }
      }
      if (!mat) return { error: 'Material not found for layer ' + (i + 1) };
      var res = Engine.calcLayerResistance(layer, mat, condition);
      if (res.error) return { error: res.error };
      if (res.resistance === null) return { error: 'Calculation failed' };
      results.push({
        layerIndex:              i,
        materialName:            mat.name,
        thickness:               layer.thick,
        resistance:              res.resistance,
        transmissionAtThickness: res.transmissionAtThickness,
        isBarrier:               res.isBarrier,
        hygroCorrection:         res.hygroCorrection || null,
        BIF:                     res.BIF || null,
        pointsUsed:              res.pointsUsed || 1
      });
      totalR += res.resistance;
    }
    // A layer with zero transmission (infinite resistance) makes the whole
    // structure an absolute barrier: it takes 100 % of the resistance.
    var infinite = totalR === Infinity;
    var total = (!infinite && totalR > 0) ? 1 / totalR : 0;
    for (var r = 0; r < results.length; r++) {
      results[r].resistancePct = infinite
        ? (results[r].resistance === Infinity ? 100 : 0)
        : (totalR > 0 ? (results[r].resistance / totalR) * 100 : 0);
    }
    return { total: total, layers: results, totalResistance: totalR, isBarrier: infinite, error: null };
  },

  validateArrhenius: function(mat) {
    var vals = this.getValues(mat);
    var e    = this.validateData(mat);
    if (e.length > 0) return { valid: false, error: e.join('. ') };
    if (vals.length < 2) return { valid: false, error: 'Need 2+ data points' };
    var availConds = Engine._getAvailableConditions(mat);
    var temps = {};
    for (var i = 0; i < availConds.length; i++) temps[availConds[i].temperature] = true;
    if (Object.keys(temps).length < 2) return { valid: false, error: 'Need 2+ different temperatures' };
    var hums = availConds.map(function(c) { return c.humidity; });
    // FIX 8: tighter RH tolerance (2%) for hygroscopic materials (EVOH, Nylon,
    // regenerated cellulose) where 5% ΔRH can cause 30-40% variation in P,
    // confounding temperature effect with humidity effect in the regression.
    var isHygroscopic = false;
    if (mat.hygroscopicBetaWVTR > 0 || mat.hygroscopicBetaOTR > 0 || mat.hygroscopicBeta > 0)
      isHygroscopic = true;
    var rhTol = isHygroscopic ? 2 : 5;
    if (Math.max.apply(null, hums) - Math.min.apply(null, hums) > rhTol)
      return { valid: false, error: 'Humidity must be same (max ' + rhTol + '% diff' + (isHygroscopic ? ' — tighter tolerance for hygroscopic materials' : '') + ')' };
    for (var w = 0; w < vals.length; w++)
      if (vals[w].value <= 0) return { valid: false, error: 'All values must be > 0' };
    return { valid: true };
  },

  calcArrheniusParams: function(mat) {
    var v = this.validateArrhenius(mat);
    if (!v.valid) return { valid: false, error: v.error };
    var vals = this.getValues(mat);
    var R    = Engine.R_GAS;

    // Collect all valid points with condition + thickness
    var allPts = [];
    for (var i = 0; i < vals.length; i++) {
      var c2 = Engine._getCondFromVal(vals[i], mat, i);
      if (!c2) continue;
      if (vals[i].value > 0 && vals[i].thickness > 0) {
        allPts.push({
          T_K:       c2.temperature + 273.15,
          humidity:  c2.humidity,
          value:     vals[i].value,
          thickness: vals[i].thickness
        });
      }
    }
    if (allPts.length < 2) return { valid: false, error: 'Need 2+ valid points' };

    // FIX: An Arrhenius (temperature) fit is only physically meaningful at a
    // SINGLE humidity. Group points by humidity and keep the humidity that has
    // the most distinct temperatures. Mixing RH (e.g. 85% and 90%) corrupts Ea.
    var byHum = {};
    for (var a = 0; a < allPts.length; a++) {
      var hk = allPts[a].humidity;
      if (!byHum[hk]) byHum[hk] = { pts: [], temps: {} };
      byHum[hk].pts.push(allPts[a]);
      byHum[hk].temps[allPts[a].T_K] = true;
    }
    var bestHum = null, bestCount = 0;
    for (var hkey in byHum) {
      var tcount = 0;
      for (var tk in byHum[hkey].temps) tcount++;
      if (tcount > bestCount) { bestCount = tcount; bestHum = hkey; }
    }
    if (bestCount < 2)
      return { valid: false, error: 'Need 2+ temperatures at the same humidity for an Arrhenius fit' };

    var selPts = byHum[bestHum].pts;

    // FIX: normalize every value to a common reference thickness so different
    // thicknesses at the same temperature don't appear as different "rates".
    // Permeance P = value × thickness is constant, so value@ref = value × t / ref.
    var refThick = selPts[0].thickness;

    var dps = [];
    for (var s = 0; s < selPts.length; s++) {
      var normVal = selPts[s].value * selPts[s].thickness / refThick;
      if (normVal > 0) dps.push({ T_K: selPts[s].T_K, trans: normVal });
    }
    if (dps.length < 2) return { valid: false, error: 'Need 2+ valid points' };
    var sx = 0, sy = 0, sxy = 0, sx2 = 0;
    for (var d = 0; d < dps.length; d++) {
      var x = 1 / dps[d].T_K, y = Math.log(dps[d].trans);
      sx += x; sy += y; sxy += x * y; sx2 += x * x;
    }
    var slope     = (dps.length * sxy - sx * sy) / (dps.length * sx2 - sx * sx);
    var intercept = (sy - slope * sx) / dps.length;
    var Ea        = -slope * R;
    var A         = Math.exp(intercept);
    var ym = 0;
    for (var dd = 0; dd < dps.length; dd++) ym += Math.log(dps[dd].trans);
    ym /= dps.length;
    var ssT = 0, ssR = 0;
    for (var dp = 0; dp < dps.length; dp++) {
      var ya = Math.log(dps[dp].trans), yp = slope * (1 / dps[dp].T_K) + intercept;
      ssT += Math.pow(ya - ym, 2); ssR += Math.pow(ya - yp, 2);
    }
    var n      = dps.length;
    var rSq    = ssT > 0 ? 1 - ssR / ssT : 1;
    // 95% intervals on the Arrhenius regression (log-space, df = n − 2).
    // SE_residual = sqrt(SSR / (n−2)); SE_slope = SE_res / sqrt(Sxx)
    // Ea 95% CI = ± t_{n−2} · SE_slope · R
    // Prediction interval: SE_pred(x0) = SE_res·sqrt(1 + 1/n + (x0 − x̄)²/Sxx)
    // FIX: the t value was previously looked up with n instead of n−2
    // degrees of freedom (and fell back to 1.96 from n = 10), so every
    // interval was too narrow for small data sets.
    var tc     = Engine.tCrit95(n - 2);
    var Sxx    = sx2 - sx * sx / n;   // Σ(xi − x̄)²
    var xMean  = sx / n;
    var seRes  = n > 2 ? Math.sqrt(ssR / (n - 2)) : 0;
    var seSlope = (n > 2 && Sxx > 0) ? seRes / Math.sqrt(Sxx) : null;
    var EaCI95  = seSlope !== null ? tc * seSlope * R : null;   // J/mol, half-width

    // Temperature coverage of the fit
    var tempsSeen = {}, tMinK = Infinity, tMaxK = -Infinity;
    for (var q = 0; q < dps.length; q++) {
      tempsSeen[dps[q].T_K.toFixed(2)] = true;
      if (dps[q].T_K < tMinK) tMinK = dps[q].T_K;
      if (dps[q].T_K > tMaxK) tMaxK = dps[q].T_K;
    }
    var nTemps     = Object.keys(tempsSeen).length;
    var tempSpread = tMaxK - tMinK;
    var fitQuality = Engine.rateArrheniusFit(nTemps, n, rSq, tempSpread, EaCI95, Ea);

    return {
      valid: true, Ea: Ea, A: A, rSquared: rSq, dataPoints: dps,
      refThickness: refThick, humidity: parseFloat(bestHum),
      seResidual: seRes, tCrit: tc, Sxx: Sxx, xMean: xMean,
      EaCI95: EaCI95, nPoints: n, nTemps: nTemps, tempSpread: tempSpread,
      fitQuality: fitQuality,
      // Helper: returns 95% PI bounds (linear scale) for a given target T [K]
      predInterval: function(T_K) {
        if (seRes === 0 || Sxx === 0 || !isFinite(tc)) return null;
        var x0  = 1 / T_K;
        var sePred = seRes * Math.sqrt(1 + 1/n + Math.pow(x0 - xMean, 2) / Sxx);
        var yHat   = slope * x0 + intercept;
        return {
          lower: Math.exp(yHat - tc * sePred),
          upper: Math.exp(yHat + tc * sePred),
          seLog: sePred
        };
      }
    };
  },

  // Two-tailed 95% Student-t critical value for `df` degrees of freedom.
  tCrit95: function(df) {
    var T = [Infinity, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262,
             2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093,
             2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
    if (!(df >= 1)) return Infinity;
    if (df <= 30) return T[Math.floor(df)];
    if (df <= 60) return 2.000;
    if (df <= 120) return 1.980;
    return 1.960;
  },

  // Qualitative rating of an Arrhenius fit.
  //   unverified — only 2 temperatures: the line passes through both points,
  //                R² = 1 says nothing about the model
  //   high       — ≥3 temperatures, spread ≥ 20 K, R² ≥ 0.98, CI ≤ 15 % of Ea
  //   good       — ≥3 temperatures, spread ≥ 10 K, R² ≥ 0.90
  //   poor       — anything else
  rateArrheniusFit: function(nTemps, n, rSq, spreadK, EaCI95, Ea) {
    if (nTemps < 3 || n < 3) return 'unverified';
    var relCI = (EaCI95 != null && Ea !== 0) ? Math.abs(EaCI95 / Ea) : Infinity;
    if (spreadK >= 20 && rSq >= 0.98 && relCI <= 0.15) return 'high';
    if (spreadK >= 10 && rSq >= 0.90) return 'good';
    return 'poor';
  },

  // ------------------------------------------------------------------
  // 🌡️ LAMINATE-LEVEL ACTIVATION ENERGY
  // In a series-resistance laminate the temperature dependence is dominated
  // by the layers that carry most of the resistance. The effective Ea is the
  // resistance-weighted mean:   Ea_eff = Σ(R_i · Ea_i) / Σ R_i
  // (first-order expansion of d ln(1/ΣR_i) / d(1/T)).
  // Ea_i comes from the layer's own Arrhenius fit when it is at least
  // 'good' (or 'unverified' with 2 temperatures, flagged as such); otherwise
  // a family-typical default is used and the result is marked 'estimated'.
  // layerResults: State.calcResult.layers (needs .resistance and order).
  // ------------------------------------------------------------------
  calcLaminateEa: function(layers, materials, layerResults, mode) {
    mode = mode || Engine.mode;
    if (!layerResults || !layerResults.length) return null;
    var savedMode = Engine.mode;
    Engine.mode = mode;
    try {
      var rows = [], sumR = 0, sumREa = 0, sumRMeasured = 0, sumVar = 0;
      for (var i = 0; i < layerResults.length; i++) {
        var lr = layerResults[i];
        var layer = layers[lr.layerIndex != null ? lr.layerIndex : i];
        if (!layer || !isFinite(lr.resistance) || lr.resistance <= 0) continue;
        var mat = null;
        for (var j = 0; j < materials.length; j++)
          if (String(materials[j].id) === String(layer.mid)) { mat = materials[j]; break; }
        if (!mat) continue;

        var Ea_i = null, src = 'default', quality = null, ci = null;
        var fit = Engine.calcArrheniusParams(mat);
        if (fit.valid && fit.Ea > 0 && (fit.fitQuality === 'high' || fit.fitQuality === 'good' || fit.fitQuality === 'unverified')) {
          Ea_i = fit.Ea; src = 'measured'; quality = fit.fitQuality; ci = fit.EaCI95;
        }
        if (Ea_i === null) {
          var fam = Engine.laminateEaFamily(mat);
          var def = LAMINATE_EA_DEFAULTS[fam] || LAMINATE_EA_DEFAULTS.Other;
          Ea_i = (mode === 'wvtr' ? def.wvtr : def.otr) * 1000;
          src = 'default'; quality = fam;
        }
        sumR   += lr.resistance;
        sumREa += lr.resistance * Ea_i;
        if (src === 'measured' && quality !== 'unverified') sumRMeasured += lr.resistance;
        rows.push({ materialName: mat.name, Ea: Ea_i, source: src, quality: quality,
                    EaCI95: ci, resistance: lr.resistance });
      }
      if (sumR <= 0) return null;
      var EaEff = sumREa / sumR;
      // Propagated half-width: measured layers use their CI, defaults ±10 kJ/mol
      for (var k = 0; k < rows.length; k++) {
        var w = rows[k].resistance / sumR;
        var hw = rows[k].source === 'measured' && rows[k].EaCI95 != null && isFinite(rows[k].EaCI95)
                 ? rows[k].EaCI95 : 10000;
        rows[k].weightPct = w * 100;
        sumVar += Math.pow(w * hw, 2);
      }
      var measuredShare = sumRMeasured / sumR;
      var confidence = measuredShare >= 0.8 ? 'high' : measuredShare >= 0.5 ? 'good' : 'estimated';
      return { Ea: EaEff, EaCI95: Math.sqrt(sumVar), confidence: confidence,
               measuredShare: measuredShare, layers: rows };
    } finally {
      Engine.mode = savedMode;
    }
  },

  // Map a material to a LAMINATE_EA_DEFAULTS key (explicit family first).
  laminateEaFamily: function(mat) {
    if (mat.isMetallized) return 'Coated';
    var f = (mat.family || '').toUpperCase();
    if (LAMINATE_EA_DEFAULTS[f]) return f;
    var g = getFamily(mat.name || '');
    if (g === 'PVC' && /pvdc/i.test(mat.name || '')) return 'PVDC';
    return LAMINATE_EA_DEFAULTS[g] ? g : 'Other';
  },

  predict: function(A, Ea, tempC) {
    return A * Math.exp(-Ea / (Engine.R_GAS * (tempC + 273.15)));
  },

  applyArrhenius: function(mat, targetTempC) {
    var p = this.calcArrheniusParams(mat);
    if (!p.valid) return { error: p.error };
    var pred = this.predict(p.A, p.Ea, targetTempC);
    var minT = p.dataPoints[0].T_K - 273.15, maxT = p.dataPoints[0].T_K - 273.15;
    for (var i = 0; i < p.dataPoints.length; i++) {
      var t = p.dataPoints[i].T_K - 273.15;
      if (t < minT) minT = t;
      if (t > maxT) maxT = t;
    }
    return {
      Ea:             p.Ea, A: p.A, predicted: pred, targetTempC: targetTempC,
      minTemp:        minT, maxTemp: maxT,
      isExtrapolation: targetTempC < minT - 1 || targetTempC > maxT + 1,
      dataPoints:     p.dataPoints, rSquared: p.rSquared
    };
  },

  // ====================================================================
  // FIX: calcSensitivityCurve ora restituisce anche i punti misurati reali
  // del materiale alla condizione selezionata, per mostrarli nel grafico
  // ====================================================================
  calcSensitivityCurve: function(layers, materials, condition, targetLayerIdx, tMin, tMax, steps) {
    var targetLayer = layers[targetLayerIdx];
    if (!targetLayer || targetLayer.mid === null) return { error: 'Invalid target layer' };
    var mat = null;
    // FIX: ID comparison via String() — Firebase materials have string IDs ('fb_xyz')
    // while DEFAULT_MATERIALS and JSON-loaded materials have numeric IDs.
    // Using strict === would fail when types don't match.
    var targetMidStr = String(targetLayer.mid);
    for (var m = 0; m < materials.length; m++) {
      if (String(materials[m].id) === targetMidStr) { mat = materials[m]; break; }
    }
    if (!mat) return { error: 'Material not found' };

    var step   = (tMax - tMin) / steps;
    var points = [];
    for (var t = tMin; t <= tMax + step / 2; t += step) {
      var testLayers = layers.map(function(l, idx) {
        return idx === targetLayerIdx ? Object.assign({}, l, { thick: t }) : l;
      });
      var res = this.calcTotal(testLayers, materials, condition);
      if (!res.error) points.push({ thickness: t, total: res.total });
    }

    // Raccoglie i punti misurati reali per il layer target alla condizione selezionata
    var measuredPoints = [];
    var vals = this.getValues(mat);
    for (var vi = 0; vi < vals.length; vi++) {
      var c = Engine._getCondFromVal(vals[vi], mat, vi);
      if (!c) continue;
      var condMatch =
        Math.abs(c.temperature - condition.temperature) < 0.01 &&
        Math.abs(c.humidity    - condition.humidity)    < 0.01;
      var rowMethod = (vals[vi].testMethod) ||
                      (mat.validConditions && mat.validConditions[vi] &&
                       mat.validConditions[vi].testMethod) ||
                      (Engine.mode === 'wvtr' ? mat.testMethodWVTR : mat.testMethodOTR) || '';
      var methodMatch = !State.selectedTestMethod ||
                        !rowMethod ||
                        rowMethod.trim().toLowerCase() === State.selectedTestMethod.trim().toLowerCase();
      if (condMatch && methodMatch && vals[vi].value > 0 && vals[vi].thickness > 0) {
        // Calcola il valore del laminate completo usando lo spessore misurato
        var testLayersMeas = layers.map(function(l, idx) {
          return idx === targetLayerIdx
            ? Object.assign({}, l, { thick: vals[vi].thickness })
            : l;
        });
        var resMeas = this.calcTotal(testLayersMeas, materials, condition);
        if (!resMeas.error) {
          measuredPoints.push({
            thickness: vals[vi].thickness,
            total:     resMeas.total,
            value:     vals[vi].value,
            method:    rowMethod
          });
        }
      }
    }

    return { points: points, measuredPoints: measuredPoints, error: null };
  },

  optimizeForTarget: function(layers, materials, condition, targetValue, barrierLayerIdx) {
    var barrier = layers[barrierLayerIdx];
    if (!barrier || barrier.mid === null) return { error: 'Invalid barrier layer' };
    var mat = null;
    var barrierMidStr = String(barrier.mid);
    for (var m = 0; m < materials.length; m++) {
      if (String(materials[m].id) === barrierMidStr) { mat = materials[m]; break; }
    }
    if (!mat) return { error: 'Material not found' };
    var vals    = this.getValues(mat);
    var condIdx = -1;
    for (var i = 0; i < vals.length; i++) {
      var cv = Engine._getCondFromVal(vals[i], mat, i);
      if (!cv) continue;
      if (Math.abs(cv.temperature - condition.temperature) < 0.01 &&
          Math.abs(cv.humidity    - condition.humidity)    < 0.01) {
        condIdx = i; break;
      }
    }
    if (condIdx < 0) return { error: 'Condition not found' };

    // Usa il coefficiente di permeabilità ottimale (regressione su tutti i punti)
    var matchingPoints = [];
    for (var mi = 0; mi < vals.length; mi++) {
      var cmi = Engine._getCondFromVal(vals[mi], mat, mi);
      if (!cmi) continue;
      if (Math.abs(cmi.temperature - condition.temperature) < 0.01 &&
          Math.abs(cmi.humidity    - condition.humidity)    < 0.01 &&
          vals[mi].value > 0 && vals[mi].thickness > 0) {
        matchingPoints.push({ value: vals[mi].value, thickness: vals[mi].thickness });
      }
    }
    var permeabilityCoeff;
    if (matchingPoints.length === 1) {
      permeabilityCoeff = matchingPoints[0].value * matchingPoints[0].thickness;
    } else {
      var sumNum = 0, sumDen = 0;
      for (var j = 0; j < matchingPoints.length; j++) {
        var tt = matchingPoints[j].thickness;
        var vv = matchingPoints[j].value;
        sumNum += vv * tt * tt;
        sumDen += tt * tt;
      }
      permeabilityCoeff = sumNum / sumDen;
    }
    if (permeabilityCoeff <= 0) return { error: 'Reference value is 0' };

    var otherR = 0;
    for (var j2 = 0; j2 < layers.length; j2++) {
      if (j2 === barrierLayerIdx) continue;
      var l = layers[j2];
      if (l.mid === null || l.thick <= 0) continue;
      var mm = null;
      var lMidStr2 = String(l.mid);
      for (var k = 0; k < materials.length; k++) {
        if (String(materials[k].id) === lMidStr2) { mm = materials[k]; break; }
      }
      if (!mm) continue;
      var res2 = this.calcLayerResistance(l, mm, condition);
      if (res2.resistance !== null && res2.resistance !== Infinity) otherR += res2.resistance;
    }
    var requiredTotalR = 1 / targetValue;
    var barrierR       = requiredTotalR - otherR;
    if (barrierR <= 0) return { thickness: 0.1, error: 'Target too high - other layers already sufficient' };
    var thickness = barrierR * permeabilityCoeff;
    return { thickness: Math.max(thickness, 0.1), targetResistance: barrierR, error: null };
  },

  checkRecyclability: function(layers, materials) {
    var families = {};
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].mid === null) continue;
      var mat = null;
      var lMidStr3 = String(layers[i].mid);
      for (var j = 0; j < materials.length; j++) {
        if (String(materials[j].id) === lMidStr3) { mat = materials[j]; break; }
      }
      if (!mat) continue;
      if (mat.family) families[mat.family] = true;
    }
    var famList = Object.keys(families);
    return { recyclable: famList.length <= 1 && famList.length > 0, families: famList, monoStructure: famList.length === 1 };
  }
};

// ====================================================================
// 🌡️ FAMILY-TYPICAL APPARENT ACTIVATION ENERGIES (kJ/mol)
// Fallback ONLY for layers without a usable Arrhenius fit; results that
// use them are labelled "estimated" and carry ±10 kJ/mol.
//
// These are APPARENT values of the transmission rate at constant RH (what
// calcArrheniusParams fits), not pressure-normalised permeability values:
//   WVTR at constant RH:  Ea,app ≈ Ep(H2O) + ΔHvap   (ΔHvap ≈ 43–44 kJ/mol,
//                         from the rise of the saturation vapour pressure)
//   OTR (pO2 constant):   Ea,app = Ep(O2)
// Rounded from typical literature permeability data (Polymer Handbook,
// "Permeability and diffusion data") and common 23 °C/85 % vs 38 °C/90 %
// datasheet ratios. Water in PA/EVOH/PET/PLA is plasticisation-affected,
// hence a small (≈0 or negative) Ep(H2O) and lower apparent values.
// ====================================================================
var LAMINATE_EA_DEFAULTS = {
  PE:       { wvtr: 65, otr: 40 },
  PP:       { wvtr: 65, otr: 45 },
  PET:      { wvtr: 40, otr: 30 },
  PA:       { wvtr: 40, otr: 40 },
  EVOH:     { wvtr: 45, otr: 55 },
  PVDC:     { wvtr: 70, otr: 60 },
  PVC:      { wvtr: 50, otr: 55 },
  PVF:      { wvtr: 50, otr: 35 },
  PLA:      { wvtr: 40, otr: 30 },
  EVA:      { wvtr: 60, otr: 40 },
  ACLAR:    { wvtr: 70, otr: 45 },
  ADHESIVE: { wvtr: 50, otr: 40 },
  PU:       { wvtr: 50, otr: 40 },
  PS:       { wvtr: 50, otr: 35 },
  PC:       { wvtr: 45, otr: 30 },
  Paper:    { wvtr: 45, otr: 30 },
  Coated:   { wvtr: 50, otr: 35 },   // AlOx/SiOx/metallised: defect-dominated, ≈ substrate
  Other:    { wvtr: 50, otr: 40 }
};

// ====================================================================
// 🧬 POLYMER FAMILIES
// ====================================================================
var POLYMER_FAMILIES = {
  PE:    ['LDPE', 'HDPE', 'LLDPE', 'Polyethylene'],
  PP:    ['PP', 'BOPP', 'Polypropylene', 'CPP'],
  PET:   ['PET', 'PETG', 'Polyester'],
  PA:    ['Nylon 6', 'Nylon 6.6', 'Polyamide', 'PA', 'MXD6'],
  EVOH:  ['EVOH'],
  PVC:   ['PVC', 'PVDC'],
  PU:    ['Polyurethane', 'TPU'],
  PS:    ['PS', 'EPS', 'XPS'],
  PC:    ['Polycarbonate'],
  AL:    ['Aluminum', 'Alu', 'Stainless Steel'],
  PTFE:  ['PTFE', 'GORE-TEX'],
  Paper: ['Paper', 'Kraft', 'Cardboard', 'Cellulose', 'Plywood', 'OSB'],
  Other: ['Other']
};

function getFamily(name) {
  var n = name.toLowerCase();
  for (var fam in POLYMER_FAMILIES) {
    var kw = POLYMER_FAMILIES[fam];
    for (var k = 0; k < kw.length; k++) {
      if (n.indexOf(kw[k].toLowerCase()) >= 0) return fam;
    }
  }
  return 'Other';
}

// ====================================================================
// 📦 DEFAULT MATERIALS
// ====================================================================
var DEFAULT_MATERIALS = [
  { name: "Nylon 6 (multi-temp)",
    wvtrValues: [{ value: 10.0, thickness: 100 }, { value: 25.0, thickness: 100 }, { value: 50.0, thickness: 100 }],
    otrValues:  [{ value: 30,   thickness: 100 }, { value: 60,   thickness: 100 }, { value: 120,  thickness: 100 }],
    validConditions: [{ temperature: 23, humidity: 60 }, { temperature: 38, humidity: 60 }, { temperature: 50, humidity: 60 }] },
  { name: "LDPE (multi-temp)",
    wvtrValues: [{ value: 0.8, thickness: 100 }, { value: 1.5, thickness: 100 }, { value: 2.8, thickness: 100 }],
    otrValues:  [{ value: 800, thickness: 100 }, { value: 1200, thickness: 100 }, { value: 2000, thickness: 100 }],
    validConditions: [{ temperature: 20, humidity: 50 }, { temperature: 30, humidity: 50 }, { temperature: 40, humidity: 50 }] },
  { name: "EVOH (multi-temp)",
    wvtrValues: [{ value: 0.05, thickness: 100 }, { value: 0.15, thickness: 100 }, { value: 0.40, thickness: 100 }],
    otrValues:  [{ value: 0.5,  thickness: 100 }, { value: 1.5,  thickness: 100 }, { value: 4.0,  thickness: 100 }],
    validConditions: [{ temperature: 23, humidity: 50 }, { temperature: 38, humidity: 50 }, { temperature: 50, humidity: 50 }] },
  { name: "PP (multi-temp)",
    wvtrValues: [{ value: 0.5, thickness: 50 }, { value: 1.0, thickness: 50 }, { value: 2.0, thickness: 50 }],
    otrValues:  [{ value: 500, thickness: 50 }, { value: 800, thickness: 50 }, { value: 1500, thickness: 50 }],
    validConditions: [{ temperature: 25, humidity: 60 }, { temperature: 38, humidity: 60 }, { temperature: 50, humidity: 60 }] },
  { name: "Low-Density Polyethylene (LDPE)",
    wvtrValues: [{ value: 1.2, thickness: 100 }],
    otrValues:  [{ value: 7500, thickness: 100 }],
    validConditions: [{ temperature: 23, humidity: 50 }] },
  { name: "BOPP",
    wvtrValues: [{ value: 0.8, thickness: 50 }],
    otrValues:  [{ value: 2000, thickness: 50 }],
    validConditions: [{ temperature: 30, humidity: 60 }] },
  { name: "Polyurethane",
    wvtrValues: [{ value: 0.3, thickness: 200 }],
    otrValues:  [{ value: 100, thickness: 200 }],
    validConditions: [{ temperature: 30, humidity: 60 }] },
  { name: "Stainless Steel",
    wvtrValues: [{ value: 0.0, thickness: 500 }],
    otrValues:  [{ value: 0.0, thickness: 500 }],
    validConditions: [{ temperature: 30, humidity: 60 }] }
];

for (var di = 0; di < DEFAULT_MATERIALS.length; di++) {
  DEFAULT_MATERIALS[di].id     = di;
  DEFAULT_MATERIALS[di].family = getFamily(DEFAULT_MATERIALS[di].name);
}

// ====================================================================
// 🗂️ DEFAULT LAMINATES
// ====================================================================
// Note: legacy hardcoded laminates removed. The curated preset library is
// now defined in materials.js (PRESET_LAMINATES) and loaded once at first
// launch via loadPresetLaminates(), referencing real material IDs from
// materials.json. This avoids "ghost" laminates with broken material refs.
var DEFAULT_LAMINATES = [];

// ====================================================================
// 🗄️ DB - Local database with localStorage persistence
// ====================================================================
var DB = {
  materials: [],
  laminates: [],
  version:   '3.0',
  dbLastSync: null,

  load: function() {
    this.materials = DEFAULT_MATERIALS.slice();
    this.laminates = DEFAULT_LAMINATES.slice();
    try {
      var savedMats = localStorage.getItem('wvtr_mats_v3');
      if (savedMats) {
        var userMats    = JSON.parse(savedMats);
        var existingIds = new Set(this.materials.map(function(m) { return String(m.id); }));
        for (var i = 0; i < userMats.length; i++) {
          var um = userMats[i];
          if (um.isCompany) continue;
          var idx = this.materials.findIndex(function(m) { return String(m.id) === String(um.id); });
          if (idx !== -1) {
            this.materials[idx] = Object.assign({}, um, {
              id:            this.materials[idx].id,
              firebaseDocId: this.materials[idx].firebaseDocId || um.firebaseDocId
            });
          } else if (!existingIds.has(String(um.id))) {
            this.materials.push(um);
            existingIds.add(String(um.id));
          }
        }
      }
      var savedLams = localStorage.getItem('wvtr_lams_v3');
      if (savedLams) {
        var userLams    = JSON.parse(savedLams);
        var defaultLamIds = new Set(DEFAULT_LAMINATES.map(function(l) { return l.id; }));
        for (var j = 0; j < userLams.length; j++) {
          var ul = userLams[j];
          if (!defaultLamIds.has(ul.id) && !this.laminates.some(function(l) { return l.id === ul.id; }))
            this.laminates.push(ul);
        }
      }
      var lastSync = localStorage.getItem('wvtr_db_sync_v3');
      if (lastSync) this.dbLastSync = new Date(lastSync);
    } catch (e) { console.warn('Load error:', e); }

    for (var m = 0; m < this.materials.length; m++) {
      var mat = this.materials[m];
      if (mat.hygroscopicBeta > 0 && !mat.hygroscopicBetaWVTR) {
        mat.hygroscopicBetaWVTR = mat.hygroscopicBeta;
        mat.hygroscopicRefRHWVTR = mat.hygroscopicRefRH || 50;
      }
    }
  },

  save: function() {
    try {
      var uniqueLocal = new Map();
      for (var i = this.materials.length - 1; i >= 0; i--) {
        var m        = this.materials[i];
        var isDefault = DEFAULT_MATERIALS.some(function(d) { return d.id === m.id; });
        if (isDefault) continue;
        if (m.isCompany) continue;
        var key = String(m.id);
        if (!uniqueLocal.has(key)) uniqueLocal.set(key, m);
      }
      localStorage.setItem('wvtr_mats_v3', JSON.stringify(Array.from(uniqueLocal.values())));
      var defaultLamIds = new Set(DEFAULT_LAMINATES.map(function(l) { return l.id; }));
      var userLams = this.laminates.filter(function(l) { return !defaultLamIds.has(l.id); });
      localStorage.setItem('wvtr_lams_v3', JSON.stringify(userLams));
    } catch (e) { console.warn('Save error:', e); }
  },

  saveState: function(state) {
    try {
      localStorage.setItem('wvtr_state_v3', JSON.stringify({
        layers: state.layers, selCond: state.selCond,
        mode:   state.mode,   timestamp: Date.now()
      }));
    } catch (e) {}
  },

  loadState: function() {
    try {
      var s = localStorage.getItem('wvtr_state_v3');
      if (s) return JSON.parse(s);
    } catch (e) {}
    return null;
  },

  addMat: function(m) {
    var maxId = 0;
    for (var i = 0; i < this.materials.length; i++)
      if (this.materials[i].id > maxId) maxId = this.materials[i].id;
    m.id     = maxId + 1;
    m.family = m.family || getFamily(m.name);
    if (!m.reliabilityVotes) m.reliabilityVotes = { up: 0, down: 0 };
    m.company = m.company || '';
    m.tdsLink = m.tdsLink || '';
    this.materials.push(m);
    this.save();
    return m.id;
  },

  updateMat: function(id, m) {
    var targetId = String(id);
    var updated  = false;
    for (var i = 0; i < this.materials.length; i++) {
      if (String(this.materials[i].id) === targetId) {
        var existing = this.materials[i];
        var locked   = {
          id:             existing.id,
          firebaseDocId:  existing.firebaseDocId,
          reliabilityVotes: m.reliabilityVotes || existing.reliabilityVotes,
          usageCount:     m.usageCount || existing.usageCount || 0,
          lastUsageMonth: m.lastUsageMonth || existing.lastUsageMonth || ''
        };
        this.materials[i] = Object.assign({}, existing, m, locked, { updatedAt: new Date().toISOString() });
        updated = true;
        break;
      }
    }
    if (updated) this.save();
    return updated;
  },

  deleteMat: function(id) {
    this.materials = this.materials.filter(function(x) { return x.id !== id; });
    this.save();
  },

  addLam: function(l) {
    l.id = Date.now();
    this.laminates.push(l);
    this.save();
    return l.id;
  },

  deleteLam: function(id) {
    var lam = this.laminates.find(function(x) { return x.id === id; });
    this.laminates = this.laminates.filter(function(x) { return x.id !== id; });
    this.save();
  },

  importMats: function(mats) {
    // FIX: ids of community materials are strings ('fb_…'), which made
    // Math.max return NaN → every imported material got id NaN.
    var maxId = 0;
    for (var k = 0; k < this.materials.length; k++) {
      var n = Number(this.materials[k].id);
      if (isFinite(n) && n > maxId) maxId = n;
    }
    for (var i = 0; i < mats.length; i++) {
      var m = typeof sanitizeMaterial === 'function' ? sanitizeMaterial(mats[i]) : mats[i];
      m.id     = ++maxId;
      m.family = m.family || getFamily(m.name || '');
      this.materials.push(m);
    }
    this.save();
  },

  exportAll: function() {
    return JSON.stringify({
      materials:  this.materials,
      laminates:  this.laminates,
      version:    this.version,
      exportDate: new Date().toISOString()
    });
  },

  importAll: function(dataStr) {
    try {
      var parsed = JSON.parse(dataStr);
      var clean = typeof sanitizeMaterial === 'function' ? sanitizeMaterial : function (x) { return x; };
      // Imported files may come from someone else: clean text before it is rendered
      if (Array.isArray(parsed.materials)) this.materials = parsed.materials.map(function (m) {
        var c = clean(m); c.id = m.id; return c;
      });
      if (Array.isArray(parsed.laminates)) this.laminates = parsed.laminates.map(function (l) {
        var c = clean(l); c.id = l.id; return c;
      });
      this.save();
      return true;
    } catch (e) { return false; }
  },

  deduplicateMaterials: function() {
    var seen = [];
    var result = [];
    for (var i = 0; i < this.materials.length; i++) {
      var mat = this.materials[i];
      var nameLower = mat.name.trim().toLowerCase();
      var dupeIdx = -1;
      for (var j = 0; j < seen.length; j++) {
        var s = seen[j];
        if (mat.firebaseDocId && s.firebaseDocId && mat.firebaseDocId === s.firebaseDocId) {
          dupeIdx = j; break;
        }
        if (s.name.trim().toLowerCase() === nameLower &&
            !!s.isCompany === !!mat.isCompany) {
          dupeIdx = j; break;
        }
      }
      if (dupeIdx === -1) {
        seen.push(mat);
        result.push(mat);
      } else {
        var existing = seen[dupeIdx];
        var timeA = new Date(mat.updatedAt || 0).getTime();
        var timeB = new Date(existing.updatedAt || 0).getTime();
        var winner = (timeA > timeB) ? mat : existing;
        var loser  = (timeA > timeB) ? existing : mat;
        winner.firebaseDocId = winner.firebaseDocId || loser.firebaseDocId;
        winner.isCommunity   = winner.isCommunity   || loser.isCommunity;
        seen[dupeIdx]   = winner;
        result[dupeIdx] = winner;
      }
    }
    this.materials = result;
    return this.materials;
  }
};
window.DB = DB;

// ====================================================================
// 🔄 STATE
// ====================================================================
var State = {
  tab:                'home',
  layers:             [{ mid: null, thick: 0 }],
  selCond:            null,
  laminateName:       '',
  autoCalc:           false,
  calcResult:         null,
  calcError:          null,
  searchQuery:        '',
  mode:               'wvtr',
  sensLayerIdx:       0,
  targetValue:        0.5,
  compareIds:         [],
  selectedTestMethod: ''
};

// ====================================================================
// 🎨 CONSTANTS
// ====================================================================
var LAYER_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899'];


var chartInstances = {};
function destroyChart(id) {
  if (chartInstances[id]) { chartInstances[id].destroy(); delete chartInstances[id]; }
}
