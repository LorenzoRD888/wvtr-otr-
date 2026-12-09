#!/usr/bin/env node
// ====================================================================
// INGEST-CANDIDATES.MJS — add new films found by the weekly discovery
// task, but only after reading the manufacturer's datasheet again here,
// independently, and checking every value.
//
//   node tools/ingest-candidates.mjs            process data/candidates/pending/*.json
//   node tools/ingest-candidates.mjs --dry-run  check only, change nothing
//
// A candidate is ACCEPTED only if ALL of these hold:
//   1. the link is on the manufacturer's own website (not a distributor);
//   2. the film is not already in the database;
//   3. the document can be downloaded and has text;
//   4. for EVERY value: the number as printed is in the document, the unit
//      it was given in is written next to it, the conversion to the
//      database unit is right, the thickness and the test temperature and
//      humidity appear in the document;
//   5. EVERY value is plausible for that type of film (catches unit and
//      decimal mistakes).
// One failed value rejects the whole film: a misread table usually shows
// up in one value, and the others from the same table are then suspect.
// Accepted films are appended to materials.json with status
// "auto_extracted"; each candidate file moves to accepted/ or rejected/
// with the reasons, and LOG.md gets one line per film.
// ====================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentText, numberVariants } from '../mcp/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'data', 'candidates');
const TODAY = new Date().toISOString().slice(0, 10);

// --------------------------------------------------------------------
// Units: the unit string the datasheet uses → factor to the database unit
// (g/m²·day for WVTR, cm³/m²·day·atm for OTR, at the stated thickness)
// --------------------------------------------------------------------
export function parseUnit(unit, prop) {
  const u = String(unit || '').toLowerCase()
    .replace(/[²]/g, '2').replace(/[³]/g, '3').replace(/[µμ]/g, 'u')
    .replace(/[·•×*]/g, '.').replace(/\s+/g, '');
  if (!u) return null;
  const isW = prop === 'wvtr';
  const massOk = isW ? /(^|[^a-z])g([./(]|$)/.test(u) || u.startsWith('g') : /(cc|cm3|ml)/.test(u);
  if (!massOk) return null;
  if (!/(day|24h|d\b|\/d$|\.d$|\/d\)|\(d\))/.test(u)) return null;
  const per100in2 = /100in2|100sq\.?in|100squareinch/.test(u);
  const perM2 = /m2/.test(u);
  if (per100in2 === perM2) return null;               // one area, exactly
  const flags = {
    per100in2,
    mil: /mil/.test(u),
    um20: /20um/.test(u),
    mm: /(^|[^a-z])mm/.test(u) && !/mmhg/.test(u),
    um: /(^|[^0-9])um/.test(u) && !/20um/.test(u),
    mpa: /mpa/.test(u),
    kpa: /kpa/.test(u),
    bar: /bar/.test(u)
  };
  if ([flags.mil, flags.um20, flags.mm, flags.um].filter(Boolean).length > 1) return null;
  if (isW && (flags.mpa || flags.bar || flags.kpa)) return null;
  return {
    flags,
    // database value from the printed one, for a film of thickness t (µm)
    toDb(orig, t) {
      let v = orig;
      if (flags.per100in2) v *= 15.5;
      if (flags.mil) v *= 25.4 / t;
      if (flags.um20) v *= 20 / t;
      if (flags.mm) v *= 1000 / t;
      if (flags.um) v *= 1 / t;
      if (flags.bar) v *= 1.01325;
      if (flags.mpa) v *= 0.101325;
      if (flags.kpa) v *= 101.325;
      return v;
    },
    // what must be written near the number in the document
    hint: flags.per100in2 ? /100\s*(sq\.?\s*)?in(ch(es)?)?\s*[²2]?|square\s*inch(es)?/i
        : flags.mpa ? /MPa/ : flags.bar ? /\bbar\b/i : flags.kpa ? /kPa/i
        : isW ? /g\s*[\/·.(]?\s*\(?\s*m\s*[²2]|m\s*[²2]|g\s*\/\s*m/i
              : /(cc|cm\s*[³3]|ml)\s*[\/·.(]?\s*\(?\s*m\s*[²2]|m\s*[²2]/i
  };
}

// --------------------------------------------------------------------
// Plausibility: value × thickness (µm) for uncoated films, by family.
// WVTR at 35–40 °C / 85–100 % RH in g·µm/m²·day;
// OTR at 20–25 °C in cm³·µm/m²·day·atm. Only gross errors are caught
// (wrong unit, decimal point, wrong row): the ranges are wide on purpose.
// --------------------------------------------------------------------
const RANGES = {
  PP:   { wvtr: [40, 600],    otr: [10000, 150000] },
  PE:   { wvtr: [40, 2000],   otr: [20000, 400000] },
  PET:  { wvtr: [150, 1500],  otr: [200, 4000] },
  PA:   { wvtr: [800, 12000], otr: [100, 3000] },
  EVOH: { wvtr: [200, 5000],  otr: [0.05, 500] },
  PVDC: { wvtr: [3, 300],     otr: [5, 1500] },
  PVC:  { wvtr: [150, 2500],  otr: [1500, 30000] },
  PLA:  { wvtr: [1500, 12000], otr: [5000, 40000] },
  PCTFE:{ wvtr: [2, 40],      otr: [500, 6000] },
  COC:  { wvtr: [5, 250],     otr: [10000, 150000] },
  PVF:  { wvtr: [100, 1500],  otr: [200, 6000] }
};
const COATED = /\b(met|metalli[sz]ed|vm|alox|siox|al\s*ox|oxide|coat|coated|pvdc|pvoh|acryl|barrier|high\s*barrier|transparent\s*barrier)\b|\bmet[- ]|metal/i;

function rangeFor(c) {
  const fam = String(c.family || '').toUpperCase();
  const det = String(c._familyDetail || c.name || '');
  if (/PCTFE|aclar/i.test(det)) return RANGES.PCTFE;
  if (/\bCOC\b|cyclic olefin|topas/i.test(det)) return RANGES.COC;
  return RANGES[fam] || null;
}

export function plausible(c, prop, r) {
  const range = rangeFor(c);
  if (!range) return { ok: true, note: 'no range for this family' };
  const okCond = prop === 'wvtr'
    ? r.temperature >= 35 && r.temperature <= 40 && r.humidity >= 85
    : r.temperature >= 20 && r.temperature <= 25;
  if (!okCond) return { ok: true, note: 'conditions outside the reference range' };
  const P = r.value * r.thickness;
  const [lo, hi] = range[prop];
  const coated = c.barrierCoating === true || c.isMetallized === true || COATED.test(c.name + ' ' + (c._familyDetail || ''));
  if (P > hi * 1.5) return { ok: false, note: `value × thickness = ${round(P)} is above the maximum ${hi} expected for ${c.family}` };
  if (!coated && P < lo / 1.5) return { ok: false, note: `value × thickness = ${round(P)} is below the minimum ${lo} expected for uncoated ${c.family}` };
  return { ok: true };
}

const round = x => Number(Number(x).toPrecision(3));

// --------------------------------------------------------------------
// Text checks — row by row. A datasheet value is accepted only if it is on
// the SAME ROW as its property name (WVTR/MVTR, OTR/O2…), after the unit,
// with the test temperature and humidity on that row (or in the heading just
// above it), and in the column of the right thickness when the sheet lists
// several thicknesses side by side.
// --------------------------------------------------------------------
const LABELS = {
  wvtr: /\b(WVTR|MVTR|W\.V\.T\.R\.?|water[\s-]*vapou?r[\s-]*(transmission|permeability|permeation|barrier)|moisture[\s-]*(vapou?r[\s-]*)?(transmission|barrier|permeability))/gi,
  otr: /\b(OTR|O\s*[2₂]\s*-?\s*(TR|GTR)\b|O\s*[2₂][\s-]*(barrier|transmission|permeability|permeation)|oxygen[\s-]*(gas[\s-]*)?(transmission|barrier|permeability|permeation))/gi
};
const NEXT_LABEL = /\b(thickness|gauge|yield|tensile|elongation|modulus|haze|gloss|coefficient|COF|optical\s*density|shrink|seal|hot\s*tack|wetting|density|tear|puncture|dart|metal\s*bond|light\s*transmission|clarity|melting|WVTR|MVTR|OTR|O\s*[2₂]\s*TR|O\s*[2₂]\s*barrier|oxygen|water\s*vapou?r|moisture|carbon\s*dioxide|CO2|nitrogen)/i;
const METHOD = /\b(ASTM|ISO|DIN|JIS|GB\/?T|TAPPI|BS\s*EN|EN)\s*[A-Z]?\s*-?\s*\d+(?:[-–]\d+)*(?:[-:]\d+)?/gi;
const NUM = /(?<![0-9.,])\d+(?:[.,]\d+)?(?![0-9])/g;

function rowsFor(text, re) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    const from = m.index + m[0].length;
    let rest = text.slice(from, from + 260);
    const nx = rest.search(NEXT_LABEL);
    if (nx > 0) rest = rest.slice(0, nx);
    out.push({ label: m[0], at: m.index, row: rest, head: text.slice(Math.max(0, m.index - 300), m.index) });
  }
  return out;
}

function numbersAfterUnit(row, hint) {
  const h = new RegExp(hint.source, hint.flags.replace('g', '') + 'g');
  let last = -1, mm;
  while ((mm = h.exec(row))) last = mm.index + mm[0].length;
  if (last < 0) return null;                                    // unit not on this row
  const tail = row.slice(last).replace(METHOD, ' ').replace(/\d+(?:[.,]\d+)?\s*(°\s*[CF]|deg\b|%)/gi, ' ');
  return (tail.match(NUM) || []).map(x => x.replace(',', '.'));
}

const sameNum = (a, b) => Math.abs(Number(a) - Number(b)) <= 1e-9 + 1e-6 * Math.abs(Number(b));

function hasCond(s, r) {
  const T = r.temperature, F = Math.round(T * 9 / 5 + 32);
  const temp = new RegExp('(^|[^0-9.,])(' + T + '|' + F + ')\\s*(°|º|deg|\\s*[CF]\\b)', 'i').test(s);
  const rh = r.humidity === 0 ? /(^|[^0-9.,])0\s*%|\bdry\b|0\s*%?\s*RH/i.test(s)
                              : new RegExp('(^|[^0-9.,])' + r.humidity + '\\s*(%|percent)', 'i').test(s);
  return { temp, rh };
}

// Thickness columns: numbers on the "Thickness" row, converted to µm
function thicknessColumns(text) {
  const rows = rowsFor(text, /\b(thickness|gauge|nominal\s*thickness)\b/gi);
  for (const r of rows) {
    const unit = r.row.match(/micron|µm|μm|\bum\b|\bmil\b|\bmils\b|\bga\b|gauge/i);
    if (!unit) continue;
    const nums = (r.row.slice(r.row.indexOf(unit[0]) + unit[0].length).replace(METHOD, ' ').match(NUM) || []).map(Number);
    if (!nums.length) continue;
    const f = /mil/i.test(unit[0]) ? 25.4 : /ga|gauge/i.test(unit[0]) ? 1 / 3.937 : 1;
    return nums.map(n => n * f);
  }
  return null;
}

export function findValueInRow(text, prop, r, printed, hint) {
  const rows = rowsFor(text, LABELS[prop]);
  if (!rows.length) return { ok: false, why: `no ${prop.toUpperCase()} row in the datasheet` };
  const cols = thicknessColumns(text);
  let lastWhy = `"${printed}" is not on any ${prop.toUpperCase()} row after its unit`;
  for (const row of rows) {
    const nums = numbersAfterUnit(row.row, hint);
    if (!nums) { lastWhy = `the unit is not on the ${prop.toUpperCase()} row`; continue; }
    const idx = nums.findIndex(n => sameNum(n, printed));
    if (idx < 0) continue;
    const cond = hasCond(row.label + row.row, r);
    if (!cond.temp || !cond.rh) {
      const h = hasCond(row.head, r);
      if (!(cond.temp || h.temp)) { lastWhy = `test temperature ${r.temperature} °C is not on the ${prop.toUpperCase()} row`; continue; }
      if (!(cond.rh || h.rh)) { lastWhy = `humidity ${r.humidity} % is not on the ${prop.toUpperCase()} row`; continue; }
    }
    // Several values on the row: they must line up with the thickness columns
    const distinct = new Set(nums.map(Number));
    if (nums.length > 1) {
      if (cols && cols.length === nums.length) {
        const ti = cols.findIndex(t => Math.abs(t - r.thickness) <= Math.max(0.03 * r.thickness, 0.15));
        if (ti < 0) { lastWhy = `thickness ${r.thickness} µm is not one of the columns (${cols.map(round).join(', ')})`; continue; }
        if (!sameNum(nums[ti], printed)) { lastWhy = `"${printed}" is in another thickness column (${r.thickness} µm shows ${nums[ti]})`; continue; }
      } else if (distinct.size > 1) {
        lastWhy = `the ${prop.toUpperCase()} row has several different values and they cannot be matched to a thickness`; continue;
      }
    } else if (cols && cols.length === 1 && Math.abs(cols[0] - r.thickness) > Math.max(0.03 * r.thickness, 0.15)) {
      lastWhy = `the datasheet is for ${round(cols[0])} µm, not ${r.thickness} µm`; continue;
    }
    if (!cols && !hasThickness(text, r.thickness)) { lastWhy = `thickness ${r.thickness} µm not found in the datasheet`; continue; }
    return { ok: true, context: (row.label + row.row).replace(/\s+/g, ' ').trim().slice(0, 200) };
  }
  return { ok: false, why: lastWhy };
}

function hasThickness(text, t) {
  const forms = [t, round(t), Math.round(t * 3.937), Number((t / 25.4).toFixed(2)), Number((t / 25.4).toFixed(1))];
  return forms.some(n => numberVariants(n).some(f => new RegExp('(^|[^0-9.,])' + f.replace(/[.,]/g, '[.,]') + '\\s*(µm|μm|um|micron|mil|ga\\b|gauge)', 'i').test(text)));
}

// --------------------------------------------------------------------
// Official website: the link's host must belong to the manufacturer.
// Either listed in data/manufacturers.json, or a domain whose name
// contains a distinctive word of the company name (toray → taf.toray).
// --------------------------------------------------------------------
function loadManufacturers() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'manufacturers.json'), 'utf8')); }
  catch (e) { return {}; }
}
const GENERIC = new Set(['films', 'film', 'group', 'chemical', 'chemicals', 'company', 'corporation', 'packaging', 'plastics', 'industries', 'industrial', 'international', 'limited', 'america', 'europe', 'global', 'polymer', 'polymers', 'materials', 'advanced', 'specialty']);

export function officialHost(company, url, table = loadManufacturers()) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return { ok: false, note: 'invalid URL' }; }
  if (new URL(url).protocol !== 'https:') return { ok: false, note: 'not https' };
  const listed = table[company];
  if (listed && listed.some(d => host === d || host.endsWith('.' + d))) return { ok: true };
  if (listed) return { ok: false, note: `${host} is not one of ${company}'s websites (${listed.join(', ')})` };
  const words = String(company).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !GENERIC.has(w));
  const labels = host.split('.');
  if (words.some(w => labels.some(l => l.includes(w)))) return { ok: true };
  return { ok: false, note: `${host} does not look like ${company}'s own website` };
}

// --------------------------------------------------------------------
const norm = s => String(s || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const FAMILIES = ['PP', 'PE', 'PET', 'PA', 'EVOH', 'PVDC', 'PVC', 'PLA', 'PVF', 'EVA', 'Glass', 'Aclar', 'Other'];

export async function checkCandidate(c, { materials, fetchImpl = fetch, manufacturers } = {}) {
  const reasons = [];
  const fail = r => { reasons.push(r); return { ok: false, reasons }; };
  if (!c || typeof c !== 'object') return fail('not a JSON object');
  for (const k of ['name', 'company', 'family', 'tdsLink', 'tdsSource']) if (!c[k] || typeof c[k] !== 'string') return fail(`missing ${k}`);
  if (!FAMILIES.includes(c.family)) return fail(`family "${c.family}" is not one of ${FAMILIES.join(', ')}`);
  const rows = [];
  for (const prop of ['wvtr', 'otr']) for (const r of c[prop + 'Values'] || []) rows.push({ prop, r });
  if (!rows.length) return fail('no WVTR or OTR values');
  if (rows.length > 12) return fail('more than 12 values: split the candidate');

  const host = officialHost(c.company, c.tdsLink, manufacturers);
  if (!host.ok) return fail(`link: ${host.note}`);
  if (materials.some(m => norm(m.name) === norm(c.name))) return fail('already in the database');

  let doc;
  try { doc = await documentText(c.tdsLink, fetchImpl); }
  catch (e) { reasons.push(`datasheet could not be downloaded (${e.message})`); return { ok: false, retry: true, reasons }; }
  const text = doc.text.replace(/\s+/g, ' ');
  if (text.replace(/\s/g, '').length < 200) return fail('datasheet has no readable text');

  const evidence = [];
  for (const { prop, r } of rows) {
    const where = `${prop.toUpperCase()} ${r.value} at ${r.thickness} µm, ${r.temperature} °C / ${r.humidity} % RH`;
    const o = r.original || {};
    if (!(r.value > 0) || !(r.thickness > 0 && r.thickness <= 3000) || !(r.temperature >= -20 && r.temperature <= 100) || !(r.humidity >= 0 && r.humidity <= 100))
      return fail(`${where}: value, thickness, temperature or humidity out of range`);
    if (o.value == null || !o.unit) return fail(`${where}: the value as printed in the datasheet and its unit are missing`);
    const unit = parseUnit(o.unit, prop);
    if (!unit) return fail(`${where}: unit "${o.unit}" not recognised for ${prop.toUpperCase()}`);
    const expected = unit.toDb(Number(o.value), r.thickness);
    if (!(Math.abs(expected - r.value) <= Math.max(0.03 * r.value, 0.006)))
      return fail(`${where}: ${o.value} ${o.unit} converts to ${round(expected)}, not ${r.value}`);
    const hit = findValueInRow(text, prop, r, String(o.value), unit.hint);
    if (!hit.ok) return fail(`${where}: ${hit.why}`);
    const pl = plausible(c, prop, r);
    if (!pl.ok) return fail(`${where}: implausible — ${pl.note}`);
    evidence.push({ property: prop, value: r.value, printed: `${o.value} ${o.unit}`, context: hit.context, quote: o.quote || null });
  }
  return { ok: true, reasons: [], evidence, kind: doc.kind };
}

// Build the database entry (same keys as the existing entries)
export function toMaterial(c, id, evidence) {
  const clean = rows => (rows || []).map(r => ({
    value: Number(r.value), thickness: Number(r.thickness), temperature: Number(r.temperature),
    humidity: Number(r.humidity), testMethod: String(r.testMethod || '')
  }));
  const w = clean(c.wvtrValues), o = clean(c.otrValues);
  return {
    id, name: c.name.trim(), family: c.family, company: c.company.trim(),
    tdsLink: c.tdsLink, tdsSource: c.tdsSource.trim(),
    supplierEmail: null, isMetallized: c.isMetallized === true, application: c.application || 'general',
    foodContact: null, foodContactRegulations: [], density: null, gwp: null,   // unknown unless the datasheet says so
    haze: null, hazeUnit: '%', hazeMethod: null, meltingTemp: null, meltingTempMethod: null,
    shrinkageMD: null, shrinkageTD: null, shrinkageConditions: null, shrinkageMethod: null,
    hygroscopicBetaWVTR: null, hygroscopicRefRHWVTR: null, hygroscopicBetaOTR: null, hygroscopicRefRHOTR: null,
    testMethodOTR: (o[0] && o[0].testMethod) || '', testMethodWVTR: (w[0] && w[0].testMethod) || '',
    otrValues: o, wvtrValues: w, co2Values: [], validConditions: [],
    reliabilityVotes: { up: 0, down: 0 },
    ...(c._familyDetail ? { _familyDetail: String(c._familyDetail) } : {}),
    autoExtracted: { date: TODAY, method: 'weekly discovery + independent re-read of the datasheet (tools/ingest-candidates.mjs)',
                     evidence: evidence.map(e => ({ property: e.property, value: e.value, printed: e.printed, context: e.context })) }
  };
}

// Append entries to materials.json without reformatting the rest of the file
function appendMaterials(file, entries) {
  let s = fs.readFileSync(file, 'utf8');
  const end = s.lastIndexOf(']');
  const before = s.slice(0, end).replace(/\s*$/, '');
  const block = entries.map(e => JSON.stringify(e, null, 2).split('\n').map(l => '  ' + l).join('\n')).join(',\n');
  s = before + ',\n' + block + '\n  ' + s.slice(end);
  JSON.parse(s);
  fs.writeFileSync(file, s);
}

function updateSourceChecks(file, entries) {
  let s = fs.readFileSync(file, 'utf8');
  const start = s.indexOf('{'), end = s.lastIndexOf('}');
  const obj = JSON.parse(s.slice(start, end + 1));
  for (const e of entries) {
    const n = e.wvtrValues.length + e.otrValues.length;
    obj[String(e.id)] = { date: TODAY, result: 'all_values_found', found: n, total: n,
      converted: e.autoExtracted.evidence.filter(x => !/g\/m|cc\/m|cm3\/m|ml\/m/i.test(x.printed.replace(/[²³]/g, m => m === '²' ? '2' : '3'))).length,
      url: e.tdsLink };
  }
  fs.writeFileSync(file, s.slice(0, start) + JSON.stringify(obj, null, 1) + s.slice(end + 1));
}

// --------------------------------------------------------------------
async function main() {
  const dry = process.argv.includes('--dry-run');
  const pending = path.join(DIR, 'pending');
  if (!fs.existsSync(pending)) { console.log('No candidates.'); return; }
  const files = fs.readdirSync(pending).filter(f => f.endsWith('.json')).sort();
  if (!files.length) { console.log('No candidates.'); return; }

  const dbFile = path.join(ROOT, 'materials.json');
  const db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  const materials = db.materials || db;
  let nextId = Math.max(...materials.map(m => Number(m.id) || 0)) + 1;
  const manufacturers = loadManufacturers();
  const accepted = [], log = [];

  for (const f of files) {
    let c, res;
    try { c = JSON.parse(fs.readFileSync(path.join(pending, f), 'utf8')); }
    catch (e) { c = null; res = { ok: false, reasons: ['invalid JSON'] }; }
    if (!res) res = await checkCandidate(c, { materials: materials.concat(accepted), manufacturers });
    const label = c && c.name ? `${c.name} (${c.company})` : f;
    // Download problems are often temporary: try again next run, up to 3 times
    if (res.retry && c && (c._attempts || 0) < 2) {
      log.push(`| ${TODAY} | ⏳ retry | ${label} | ${res.reasons.join('; ').replace(/\|/g, '/')} |`);
      console.log(`RETRY     ${label}: ${res.reasons.join('; ')}`);
      if (!dry) fs.writeFileSync(path.join(pending, f), JSON.stringify({ ...c, _attempts: (c._attempts || 0) + 1 }, null, 2));
      continue;
    }
    if (res.ok) {
      const m = toMaterial(c, nextId++, res.evidence);
      accepted.push(m);
      log.push(`| ${TODAY} | ✅ added #${m.id} | ${label} | ${res.evidence.length} values checked |`);
      console.log(`ACCEPTED  ${label}`);
    } else {
      log.push(`| ${TODAY} | ❌ rejected | ${label} | ${res.reasons.join('; ').replace(/\|/g, '/')} |`);
      console.log(`REJECTED  ${label}: ${res.reasons.join('; ')}`);
    }
    if (!dry) {
      const dest = path.join(DIR, res.ok ? 'accepted' : 'rejected');
      fs.mkdirSync(dest, { recursive: true });
      const { _attempts, ...rest } = c || {};
      fs.writeFileSync(path.join(dest, f), JSON.stringify({ ...rest, _result: { date: TODAY, ok: res.ok, reasons: res.reasons, evidence: res.evidence || [] } }, null, 2));
      fs.unlinkSync(path.join(pending, f));
    }
  }

  if (dry) return;
  if (accepted.length) {
    appendMaterials(dbFile, accepted);
    updateSourceChecks(path.join(ROOT, 'source-checks.js'), accepted);
  }
  const logFile = path.join(DIR, 'LOG.md');
  if (!fs.existsSync(logFile)) fs.writeFileSync(logFile, '# Candidate log\n\n| Date | Result | Film | Details |\n|---|---|---|---|\n');
  fs.appendFileSync(logFile, log.join('\n') + '\n');
  console.log(`\n${accepted.length} added, ${files.length - accepted.length} rejected.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
