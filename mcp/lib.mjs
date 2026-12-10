// Core logic of the WVTR/OTR Calculator MCP server, kept separate from the MCP
// transport so it can be unit-tested.
//
// Loads the SAME calculation engine (js/engine.js) and provenance rules
// (js/provenance.js) used by the website, so the numbers an agent gets are
// identical to the ones on wvtr-otr-calculator.com.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SITE = 'https://wvtr-otr-calculator.com';

// ---------------------------------------------------------------------
// Loading engine + data
// ---------------------------------------------------------------------
async function readText(rel, remote) {
  const local = path.join(HERE, '..', rel);
  if (!remote && fs.existsSync(local)) return fs.readFileSync(local, 'utf8');
  const res = await fetch(`${SITE}/${rel}`);
  if (!res.ok) throw new Error(`Cannot load ${rel}: HTTP ${res.status}`);
  return await res.text();
}

export async function loadBarrierLab({ remote = process.env.BARRIERLAB_REMOTE === '1' } = {}) {
  const store = {};
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    setTimeout: () => 0, document: { getElementById: () => null, querySelectorAll: () => [] }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['js/engine.js', 'js/provenance.js', 'verified.js', 'source-checks.js']) {
    vm.runInContext(await readText(f, remote) + '\n;globalThis.Engine = typeof Engine !== "undefined" ? Engine : globalThis.Engine;', ctx, { filename: f });
  }
  const data = JSON.parse(await readText('materials.json', remote));
  const materials = data.materials.map(m => ({ ...m, isOfficial: true }));
  ctx.State.selectedTestMethod = '';
  return { ctx, Engine: ctx.Engine, Provenance: ctx.Provenance, verified: ctx.VERIFIED_MATERIALS || {}, sourceChecks: ctx.SOURCE_CHECKS || {},
           materials, dataVersion: data.version, dataUpdated: data.lastUpdated, remote };
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const UNITS = { wvtr: 'g/m²·day', otr: 'cm³/m²·day·atm', co2: 'cm³/m²·day·atm' };
const KEYS  = { wvtr: 'wvtrValues', otr: 'otrValues', co2: 'co2Values' };

const norm = s => String(s || '').replace(/[®™©]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function provenanceOf(BL, m) {
  return BL.Provenance.describe(m, { official: true, isCommunity: false, verified: BL.verified, sourceChecks: BL.sourceChecks });
}

function rowsOf(m, prop) {
  const vals = m[KEYS[prop]] || [];
  return vals.map((v, i) => {
    const c = (v && v.temperature != null) ? v : (m.validConditions && m.validConditions[i]) || {};
    const method = v.testMethod || (prop === 'wvtr' ? m.testMethodWVTR : prop === 'otr' ? m.testMethodOTR : m.testMethodCO2) || null;
    return { property: prop.toUpperCase(), value: v.value, unit: UNITS[prop], thickness_um: v.thickness,
             temperature_c: c.temperature ?? null, humidity_pct: c.humidity ?? null, test_method: method || null };
  }).filter(r => r.value != null);
}

export function findMaterial(BL, ref) {
  if (ref == null) return null;
  const s = String(ref);
  return BL.materials.find(m => String(m.id) === s)
      || BL.materials.find(m => norm(m.name) === norm(s))
      || null;
}

function citation(BL, m, p) {
  return `${m.name} (${m.company || 'unknown manufacturer'}) — WVTR/OTR Calculator database${BL.dataUpdated ? ', data ' + BL.dataUpdated : ''}; ` +
         `status: ${p.status}` + (p.source_document ? `; source: ${p.source_document}` : '') +
         (p.source_url ? ` <${p.source_url}>` : '') + `; ${SITE}/#/materials`;
}

// ---------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------
export function searchMaterials(BL, { query = '', family, property, status, limit = 20 }) {
  const q = norm(query);
  const words = q.split(' ').filter(Boolean);
  let list = BL.materials.filter(m => {
    const hay = norm([m.name, m.company, m.family, m.application].join(' '));
    return words.every(w => hay.includes(w));
  });
  if (family) list = list.filter(m => norm(m.family) === norm(family));
  if (property) list = list.filter(m => (m[KEYS[property]] || []).length > 0);
  const out = list.map(m => {
    const p = provenanceOf(BL, m);
    return { id: m.id, name: m.name, manufacturer: m.company || null, family: m.family || null,
             provenance_status: p.status, trust: p.trust,
             has: Object.keys(KEYS).filter(k => (m[KEYS[k]] || []).length) };
  }).filter(r => !status || r.provenance_status === status);
  return { total: out.length, results: out.slice(0, Math.min(limit, 100)),
           note: 'Check provenance_status before using values: only "tds_checked" has been compared with the manufacturer datasheet. Use get_material for values and sources.' };
}

export function getMaterial(BL, { id }) {
  const m = findMaterial(BL, id);
  if (!m) return { error: `Material "${id}" not found. Use search_materials.` };
  const p = provenanceOf(BL, m);
  return {
    id: m.id, name: m.name, manufacturer: m.company || null, family: m.family || null,
    is_metallized_or_coated: !!m.isMetallized,
    values: [...rowsOf(m, 'wvtr'), ...rowsOf(m, 'otr'), ...rowsOf(m, 'co2')],
    hygroscopic_beta: (m.hygroscopicBetaWVTR || m.hygroscopicBetaOTR) ? {
      wvtr: m.hygroscopicBetaWVTR || 0, wvtr_ref_rh: m.hygroscopicRefRHWVTR || null,
      otr: m.hygroscopicBetaOTR || 0, otr_ref_rh: m.hygroscopicRefRHOTR || null } : null,
    density_kg_m3: m.density || null,
    provenance: p,
    cite_as: citation(BL, m, p)
  };
}

export function calculateLaminate(BL, { mode, layers, temperature_c, humidity_pct, test_method }) {
  const { Engine, State } = { Engine: BL.Engine, State: BL.ctx.State };
  mode = mode === 'otr' ? 'otr' : 'wvtr';
  Engine.mode = mode; State.mode = mode; State.selectedTestMethod = test_method || '';
  const resolved = [], missing = [];
  for (const l of layers) {
    const m = findMaterial(BL, l.material);
    if (!m) missing.push(l.material); else resolved.push({ m, thick: Number(l.thickness_um) });
  }
  if (missing.length) return { error: 'Materials not found: ' + missing.join(', ') + '. Use search_materials to get ids.' };
  if (resolved.some(r => !(r.thick > 0))) return { error: 'Every layer needs thickness_um > 0.' };
  const engLayers = resolved.map(r => ({ mid: r.m.id, thick: r.thick }));
  const common = Engine.findCommonConditions(engLayers, BL.materials);
  const conds = (common.conditions || []).map(c => ({ temperature_c: c.temperature, humidity_pct: c.humidity, test_method: c.testMethod || null }));
  let cond = null;
  if (temperature_c != null && humidity_pct != null) {
    cond = { temperature: Number(temperature_c), humidity: Number(humidity_pct) };
    if (!conds.some(c => Math.abs(c.temperature_c - cond.temperature) < 0.01 && Math.abs(c.humidity_pct - cond.humidity) < 0.01))
      return { error: `No data for every layer at ${cond.temperature} °C / ${cond.humidity} % RH.`, available_common_conditions: conds };
  } else if (conds.length === 1) {
    cond = { temperature: conds[0].temperature_c, humidity: conds[0].humidity_pct };
  } else {
    return { error: conds.length ? 'Several test conditions are available for all layers: pass temperature_c and humidity_pct.'
                                 : (common.error || 'No test condition is shared by all layers.'),
             available_common_conditions: conds,
             per_material_conditions: common.matInfo || null };
  }
  const res = Engine.calcTotal(engLayers, BL.materials, cond);
  if (res.error) return { error: res.error };

  const layerOut = res.layers.map((lr, i) => {
    const m = resolved[i].m, p = provenanceOf(BL, m);
    return { material_id: m.id, material: m.name, manufacturer: m.company || null, thickness_um: lr.thickness,
             transmission_of_layer: lr.transmissionAtThickness, resistance_share_pct: Math.round(lr.resistancePct * 10) / 10,
             hygroscopic_correction: lr.hygroCorrection ? lr.hygroCorrection.message : null,
             provenance_status: p.status, trust: p.trust, source_url: p.source_url, source_document: p.source_document };
  });
  const order = ['tds_checked', 'manufacturer_declared', 'unconfirmed', 'indicative', 'community', 'user'];
  const weakest = layerOut.reduce((w, l) => order.indexOf(l.provenance_status) > order.indexOf(w) ? l.provenance_status : w, 'tds_checked');
  const warnings = [];
  for (const l of layerOut) {
    if (l.provenance_status === 'indicative') warnings.push(`${l.material}: values are typical class values, NOT the manufacturer's figures.`);
    if (l.provenance_status === 'unconfirmed') warnings.push(`${l.material}: values not yet confirmed against the manufacturer's datasheet.`);
    if (l.provenance_status === 'manufacturer_declared' && l.resistance_share_pct >= 50)
      warnings.push(`${l.material} carries ${l.resistance_share_pct}% of the barrier and its values were not double-checked: verify them with verify_against_source before relying on the result.`);
  }
  for (const r of resolved) if (r.m.isMetallized) warnings.push(`${r.m.name} is metallised/coated: barrier depends on coating integrity (flexing, lamination); its value is not thickness-scaled.`);

  let laminateEa = null;
  try {
    const ea = Engine.calcLaminateEa(engLayers, BL.materials, res.layers, mode);
    if (ea) laminateEa = { ea_kj_mol: +(ea.Ea / 1000).toFixed(1), ci95_kj_mol: +(ea.EaCI95 / 1000).toFixed(1), confidence: ea.confidence };
  } catch (e) { /* optional */ }

  return {
    mode: mode.toUpperCase(),
    condition: { temperature_c: cond.temperature, humidity_pct: cond.humidity },
    total: res.total, unit: UNITS[mode],
    layers: layerOut,
    data_reliability: { weakest_layer_status: weakest,
      summary: weakest === 'tds_checked' ? 'All layers have values checked against the manufacturer datasheets.'
             : 'At least one layer uses values that were not checked against the manufacturer datasheet — see warnings and provenance per layer.' },
    warnings,
    laminate_activation_energy: laminateEa,
    method: 'Series-resistance model: 1/TR = Σ t_i/(TR_ref,i · t_ref,i); coated layers not thickness-scaled; humidity correction exp(β·ΔRH) where β is known.',
    disclaimer: 'Engineering estimate from datasheet values; validate critical designs by measuring the laminate (ASTM F1249 / ISO 15106, ASTM D3985 / ISO 15105-2).',
    open_in_browser: SITE + '/#/calc'
  };
}

export function arrheniusFit(BL, { id, mode, predict_at_c }) {
  const m = findMaterial(BL, id);
  if (!m) return { error: `Material "${id}" not found.` };
  BL.Engine.mode = mode === 'otr' ? 'otr' : 'wvtr';
  const r = BL.Engine.calcArrheniusParams(m);
  const p = provenanceOf(BL, m);
  if (!r.valid) return { error: r.error, provenance: p };
  const out = { material: m.name, property: BL.Engine.mode.toUpperCase(), humidity_pct: r.humidity,
                ea_kj_mol: +(r.Ea / 1000).toFixed(2), ea_ci95_kj_mol: r.EaCI95 != null ? +(r.EaCI95 / 1000).toFixed(2) : null,
                r_squared: +r.rSquared.toFixed(4), points: r.nPoints, temperatures: r.nTemps, fit_quality: r.fitQuality,
                note: r.fitQuality === 'unverified' ? 'Only two temperatures: the fit cannot be checked; treat Ea as indicative.' : undefined,
                provenance: p };
  if (predict_at_c != null) {
    const T = Number(predict_at_c) + 273.15;
    const pi = r.predInterval(T);
    out.prediction = { temperature_c: Number(predict_at_c), value: BL.Engine.predict(r.A, r.Ea, Number(predict_at_c)),
                       unit: UNITS[BL.Engine.mode] + ' at ' + r.refThickness + ' µm',
                       pi95: pi ? [pi.lower, pi.upper] : null };
  }
  return out;
}

// ---------------------------------------------------------------------
// Verification against the source document
// ---------------------------------------------------------------------
export function numberVariants(v) {
  const out = new Set();
  const n = Number(v);
  if (!isFinite(n)) return [];
  const s = String(v);
  out.add(s);
  for (const d of [0, 1, 2, 3, 4]) { const f = n.toFixed(d); if (Number(f) === n) out.add(f); }
  for (const x of [...out]) if (x.includes('.')) out.add(x.replace('.', ','));
  for (const x of [...out]) if (x.startsWith('0.') || x.startsWith('0,')) out.add(x.slice(1));
  return [...out];
}

// Unit conversions commonly found between datasheets and the database.
// Each converts the DATABASE value (g/m²·day or cm³/m²·day·atm at thickness t)
// back to what the document may show.
// Each conversion is accepted ONLY if the unit it implies is written next to
// the number in the document (unit hint within ±80 characters); otherwise a
// converted number would match by coincidence.
const CONVERSIONS = [
  { label: 'as stored', f: v => v, hint: null },
  { label: 'per 100 in² (÷15.5)', f: v => v / 15.5, hint: /100\s*(sq\.?\s*)?in|in\s*[²2]|square\s*inch/i },
  { label: 'per MPa (÷0.101325)', f: v => v / 0.101325, hint: /MPa/ },
  { label: 'per bar (÷1.01325)', f: v => v / 1.01325, hint: /\bbar\b/i },
  { label: 'per 20 µm (×t/20)', f: (v, t) => t ? v * t / 20 : null, hint: /20\s*[µμu]m/i },
  { label: 'per mil·100 in² (×t/25.4 ÷15.5)', f: (v, t) => t ? v * t / 25.4 / 15.5 : null, hint: /\bmil\b/i },
  { label: 'per µm (×t)', f: (v, t) => t ? v * t : null, hint: /[µμu]m\s*\/|·\s*[µμu]m|[µμu]m\s*·|per\s*[µμu]m/i }
];

const BARRIER_WORDS = /WVTR|MVTR|OTR|O2TR|oxygen|water\s*vapou?r|moisture|transmission|permeab|barrier|ASTM\s*[DEF]|ISO\s*15[01]\d|JIS\s*K\s*71/i;

function roundedVariants(x) {
  if (!(x > 0) || !isFinite(x)) return [];
  const out = new Set();
  for (const sig of [1, 2, 3, 4]) {
    const r = Number(x.toPrecision(sig));
    out.add(String(r));
    for (const d of [0, 1, 2, 3]) { const f = r.toFixed(d); if (Math.abs(Number(f) - r) < 1e-12) out.add(f); }
  }
  return [...out];
}

function findInText(text, v, thickness) {
  for (const conv of CONVERSIONS) {
    const x = conv.f(Number(v), Number(thickness) || 0);
    const variants = conv.label === 'as stored' ? numberVariants(v) : roundedVariants(x);
    for (const variant of variants) {
      if (conv.label !== 'as stored' && variant.replace(/[^0-9]/g, '').replace(/^0+/, '').length < 2) continue; // too generic
      const forms = new Set([variant, variant.replace('.', ',')]);
      if (variant.startsWith('0.')) forms.add(variant.slice(1));
      for (const form of forms) {
        const re = new RegExp('(^|[^0-9.,])' + form.replace(/[.,]/g, '[.,]') + '(?![0-9])', 'g');
        let m;
        while ((m = re.exec(text))) {
          const i = m.index;
          if (conv.hint) {
            const around = text.slice(Math.max(0, i - 80), i + 80);
            if (!conv.hint.test(around)) continue;      // unit not stated nearby → coincidence
          }
          // Short numbers ("1", "0.3") appear everywhere: require a barrier word nearby
          if (form.replace(/[^0-9]/g, '').replace(/^0+/, '').length < 2 &&
              !BARRIER_WORDS.test(text.slice(Math.max(0, i - 200), i + 200))) continue;
          return { found: true, as: form + (conv.label === 'as stored' ? '' : ' (' + conv.label + ')'),
                   converted: conv.label !== 'as stored',
                   context: text.slice(Math.max(0, i - 70), i + 70).replace(/\s+/g, ' ').trim() };
        }
      }
    }
  }
  return { found: false };
}

export async function documentText(url, fetchImpl = fetch) {
  // FIX: time limit — a site that never answers used to block the check forever
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WVTR-OTR-Calculator/0.2; +https://wvtr-otr-calculator.com/sources.html)', 'Accept': 'application/pdf,text/html;q=0.9,*/*;q=0.8', 'Accept-Language': 'en' },
                                     redirect: 'follow', signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 30 * 1024 * 1024) throw new Error('document larger than 30 MB');
  const isPdf = type.includes('pdf') || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46);
  if (isPdf) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
    let text = '';
    for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
      const page = await doc.getPage(i);
      const c = await page.getTextContent();
      text += c.items.map(it => it.str).join(' ') + '\n';
    }
    return { kind: 'pdf', text };
  }
  const html = new TextDecoder().decode(buf);
  return { kind: 'html', text: html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ') };
}

export async function verifyAgainstSource(BL, { id }, fetchImpl = fetch) {
  const m = findMaterial(BL, id);
  if (!m) return { error: `Material "${id}" not found.` };
  const p = provenanceOf(BL, m);
  const rows = [...rowsOf(m, 'wvtr'), ...rowsOf(m, 'otr'), ...rowsOf(m, 'co2')];
  const base = { material: m.name, provenance: p };
  if (!p.source_url) return { ...base, result: 'no_source', explanation: 'No public source link: values cannot be checked automatically.' };
  try {
    const u = new URL(p.source_url);
    if (u.pathname === '/' || u.pathname === '') return { ...base, result: 'generic_link',
      explanation: 'The source link points to the manufacturer\'s home page, not to a datasheet: replace it with the document the values come from.' };
  } catch (e) { /* invalid URL handled by fetch */ }
  let doc;
  try { doc = await documentText(p.source_url, fetchImpl); }
  catch (e) {
    return { ...base, result: 'source_unreachable', explanation: `Could not read ${p.source_url} (${e.message}). Open it manually and compare.` };
  }
  if (doc.text.replace(/\s/g, '').length < 200)
    return { ...base, result: 'source_unreadable', explanation: 'The document has little or no extractable text (scanned PDF, login page or form). Compare manually.' };
  const checks = rows.map(r => {
    const f = findInText(doc.text, r.value, r.thickness_um);
    return { ...r, found_in_source: f.found, matched_as: f.as || null, unit_converted: !!f.converted, source_context: f.context || null };
  });
  const found = checks.filter(c => c.found_in_source).length;
  const result = rows.length === 0 ? 'no_values' : found === rows.length ? 'all_values_found' : found === 0 ? 'no_values_found' : 'some_values_found';
  return {
    ...base, source_kind: doc.kind, checked_at: new Date().toISOString(),
    result, values_found: found, values_total: rows.length, checks,
    how_to_read: 'found_in_source means the number appears in the document; read source_context to confirm it belongs to the same property, thickness and condition. ' +
                 'Common unit conversions are tried automatically (per 100 in², per MPa/bar, per 20 µm, per mil); unit_converted=true marks those matches — confirm the unit in source_context. ' +
                 'Not found can mean a different value, an unusual unit, a value inside an image, or an error in the database. ' +
                 'Report the outcome to the user rather than assuming the database is correct.'
  };
}
