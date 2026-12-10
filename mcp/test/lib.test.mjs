import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBarrierLab, searchMaterials, getMaterial, calculateLaminate, arrheniusFit, verifyAgainstSource } from '../lib.mjs';

const BL = await loadBarrierLab({ remote: false });

test('loads the official database', () => {
  assert.ok(BL.materials.length > 200);
});

test('search returns provenance status', () => {
  const r = searchMaterials(BL, { query: 'FILMON' });
  assert.ok(r.total >= 3);
  assert.equal(r.results.find(x => /FILMON® BX$/.test(x.name)).provenance_status, 'tds_checked');
});

test('indicative entries are flagged as not manufacturer data', () => {
  const r = searchMaterials(BL, { query: 'Bilcare' });
  const m = getMaterial(BL, { id: r.results[0].id });
  assert.equal(m.provenance.status, 'indicative');
  assert.equal(m.provenance.source_document, null);
  assert.match(m.provenance.agent_guidance, /NOT the product/);
});

test('get_material lists values with conditions and a citation', () => {
  const m = getMaterial(BL, { id: 1 });
  assert.ok(m.values.length > 0);
  assert.ok(m.values.every(v => v.unit && v.thickness_um > 0));
  assert.match(m.cite_as, /WVTR\/OTR Calculator/);
  assert.ok(m.provenance.source_url.startsWith('https://'));
});

test('laminate: same number as the website engine, with per-layer provenance', () => {
  const r = calculateLaminate(BL, { mode: 'wvtr', layers: [{ material: 353, thickness_um: 12 }, { material: 232, thickness_um: 50 }],
                                    temperature_c: 38, humidity_pct: 90 });
  assert.equal(r.error, undefined, r.error);
  assert.ok(Math.abs(r.total - 13.846153846153845) < 1e-9);
  assert.equal(r.layers.length, 2);
  assert.ok(r.layers.every(l => l.provenance_status));
  assert.ok(r.laminate_activation_energy.ea_kj_mol > 0);
});

test('laminate without condition lists the common conditions', () => {
  const r = calculateLaminate(BL, { mode: 'wvtr', layers: [{ material: 353, thickness_um: 12 }, { material: 232, thickness_um: 50 }] });
  assert.ok(r.error || r.total);
  if (r.error) assert.ok(Array.isArray(r.available_common_conditions));
});

test('arrhenius fit returns Ea with CI', () => {
  const r = arrheniusFit(BL, { id: 353, mode: 'wvtr', predict_at_c: 25 });
  assert.ok(r.ea_kj_mol > 0 && r.ea_ci95_kj_mol > 0);
  assert.ok(r.prediction.pi95[0] < r.prediction.value && r.prediction.value < r.prediction.pi95[1]);
});

test('verify_against_source finds values in the document and reports missing ones', async () => {
  const m = getMaterial(BL, { id: 1 });
  const v0 = m.values[0].value;
  const fakeFetch = async () => new Response(
    `<html><body>${'Technical data sheet. '.repeat(20)} Oxygen transmission rate ${String(v0)} cm3.20um/m2.day.atm at 20C 65%RH</body></html>`,
    { headers: { 'content-type': 'text/html' } });
  const r = await verifyAgainstSource(BL, { id: 1 }, fakeFetch);
  assert.equal(r.checks[0].found_in_source, true);
  assert.match(r.checks[0].source_context, /Oxygen/);
  const bad = async () => new Response('x'.repeat(10), { headers: { 'content-type': 'text/html' } });
  assert.equal((await verifyAgainstSource(BL, { id: 1 }, bad)).result, 'source_unreadable');
  const down = async () => { throw new Error('ECONNREFUSED'); };
  assert.equal((await verifyAgainstSource(BL, { id: 1 }, down)).result, 'source_unreachable');
});

test('verify recognises unit conversions (MPa → atm)', async () => {
  const id = 166; // Unitika EMBLEM DCR: OTR 65 ml/m²·d·MPa stored as 6.59 cc/m²·d·atm
  const page = async () => new Response('<p>' + 'EMBLEM film properties. '.repeat(20) + ' OTR 65 ml/m2·d·MPa (20°C 65%RH)</p>', { headers: { 'content-type': 'text/html' } });
  const r = await verifyAgainstSource(BL, { id }, page);
  assert.equal(r.checks[0].found_in_source, true);
  assert.equal(r.checks[0].unit_converted, true);
  assert.match(r.checks[0].matched_as, /MPa/);
});

test('a converted number without its unit nearby is NOT a match', async () => {
  const id = 166;
  const page = async () => new Response('<p>' + 'Company news and history. '.repeat(20) + ' We have 65 sales offices worldwide.</p>', { headers: { 'content-type': 'text/html' } });
  const r = await verifyAgainstSource(BL, { id }, page);
  assert.equal(r.checks[0].found_in_source, false);
});

test('a home-page link is reported as generic, not checked', async () => {
  const id = 115; // Polybar: link is https://www.amcor.com
  const r = await verifyAgainstSource(BL, { id }, async () => { throw new Error('should not fetch'); });
  assert.equal(r.result, 'generic_link');
});
