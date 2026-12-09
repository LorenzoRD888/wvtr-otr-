// Tests for tools/ingest-candidates.mjs: the automatic checks that decide
// whether a film found by the weekly discovery task can be published.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCandidate, parseUnit, plausible, officialHost, toMaterial } from '../tools/ingest-candidates.mjs';

const PAGE = `<html><body><h1>EXAMPLEFILM BX-12 biaxially oriented PET film</h1>
<p>EXAMPLEFILM BX-12 is a general purpose biaxially oriented polyester film for printing and lamination. Typical properties are given below; they are not specifications.</p>
<table><tr><th>Property</th><th>Unit</th><th>Value</th><th>Method</th></tr>
<tr><td>Thickness</td><td>µm</td><td>12</td><td></td></tr>
<tr><td>Water vapour transmission rate (38 °C, 90 % RH)</td><td>g/m²·day</td><td>42</td><td>ASTM F1249</td></tr>
<tr><td>Oxygen transmission rate (23 °C, 0 % RH)</td><td>cc/100 in²·day</td><td>7.5</td><td>ASTM D3985</td></tr>
</table></body></html>`;

const fakeFetch = (body = PAGE) => async () => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });

function candidate(over = {}) {
  return {
    name: 'EXAMPLEFILM BX-12', company: 'Examplefilm Industries', family: 'PET',
    tdsLink: 'https://www.examplefilm.com/tds/bx12.html', tdsSource: 'Examplefilm BX-12 datasheet, rev. 2025-03',
    wvtrValues: [{ value: 42, thickness: 12, temperature: 38, humidity: 90, testMethod: 'ASTM F1249',
                   original: { value: '42', unit: 'g/m²·day', quote: 'Water vapour transmission rate (38 °C, 90 % RH) g/m²·day 42' } }],
    otrValues: [{ value: 116.25, thickness: 12, temperature: 23, humidity: 0, testMethod: 'ASTM D3985',
                  original: { value: '7.5', unit: 'cc/100 in²·day', quote: 'Oxygen transmission rate (23 °C, 0 % RH) cc/100 in²·day 7.5' } }],
    ...over
  };
}
const opts = (body) => ({ materials: [{ id: 1, name: 'Other film' }], fetchImpl: fakeFetch(body), manufacturers: {} });

test('a correct candidate is accepted, with evidence for every value', async () => {
  const r = await checkCandidate(candidate(), opts());
  assert.equal(r.ok, true, r.reasons.join('; '));
  assert.equal(r.evidence.length, 2);
  assert.match(r.evidence[1].context, /7\.5/);
});

test('a value that is not in the datasheet rejects the film', async () => {
  const c = candidate(); c.wvtrValues[0].value = 45; c.wvtrValues[0].original.value = '45';
  const r = await checkCandidate(c, opts());
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /not found/);
});

test('a wrong unit conversion rejects the film', async () => {
  const c = candidate(); c.otrValues[0].value = 7.5;    // forgot ×15.5
  const r = await checkCandidate(c, opts());
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /converts to 116/);
});

test('a link that is not on the manufacturer’s website is rejected', async () => {
  const r = await checkCandidate(candidate({ tdsLink: 'https://www.somedistributor.com/bx12.pdf' }), opts());
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /does not look like/);
});

test('a film already in the database is rejected', async () => {
  const r = await checkCandidate(candidate(), { ...opts(), materials: [{ id: 9, name: 'EXAMPLEFILM® BX-12' }] });
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /already/);
});

test('test conditions missing from the datasheet reject the film', async () => {
  const c = candidate(); c.wvtrValues[0].temperature = 40;
  const r = await checkCandidate(c, opts());
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /temperature 40/);
});

test('an implausible value is rejected even if it is printed (decimal or row mistake)', async () => {
  const page = PAGE.replace('>42<', '>0.42<');
  const c = candidate(); c.wvtrValues[0].value = 0.42; c.wvtrValues[0].original.value = '0.42';
  const r = await checkCandidate(c, opts(page));
  assert.equal(r.ok, false);
  assert.match(r.reasons[0], /implausible/);
});

test('coated films may have very low values', () => {
  assert.equal(plausible({ family: 'PET', name: 'Clear AlOx PET' }, 'wvtr', { value: 0.4, thickness: 12, temperature: 40, humidity: 90 }).ok, true);
  assert.equal(plausible({ family: 'PET', name: 'Plain PET' }, 'wvtr', { value: 0.4, thickness: 12, temperature: 40, humidity: 90 }).ok, false);
});

test('units: conversions to database units', () => {
  const t = 25.4;
  assert.equal(parseUnit('g/m²·day', 'wvtr').toDb(5, t), 5);
  assert.equal(parseUnit('g/100 in²·day', 'wvtr').toDb(1, t), 15.5);
  assert.ok(Math.abs(parseUnit('g·mil/100 in²·day', 'wvtr').toDb(1, t) - 15.5) < 1e-9);
  assert.ok(Math.abs(parseUnit('cc·20µm/m²·day·atm', 'otr').toDb(0.5, 12) - 0.8333) < 1e-3);
  assert.ok(Math.abs(parseUnit('ml/m²·day·MPa', 'otr').toDb(5, 15) - 0.5066) < 1e-3);
  assert.equal(parseUnit('cc/m²·day', 'wvtr'), null);            // OTR unit given for WVTR
  assert.equal(parseUnit('g/m²', 'wvtr'), null);                 // no time
});

test('official website: listed domains and company-name domains', () => {
  assert.equal(officialHost('Toray Advanced Film Co., Ltd.', 'https://www.taf.toray/products/x.html', {}).ok, true);
  assert.equal(officialHost('Kuraray', 'https://eval.kuraray.com/x.pdf', {}).ok, true);
  assert.equal(officialHost('Kuraray', 'https://www.plasticsdistributor.com/kuraray.pdf', {}).ok, false);
  assert.equal(officialHost('Acme Films', 'https://acme.example/x.pdf', { 'Acme Films': ['acme-group.com'] }).ok, false);
  assert.equal(officialHost('Kuraray', 'http://eval.kuraray.com/x.pdf', {}).ok, false);
});

test('the new entry carries the auto_extracted record', () => {
  const m = toMaterial(candidate(), 400, [{ property: 'wvtr', value: 42, printed: '42 g/m²·day', context: '…' }]);
  assert.equal(m.id, 400);
  assert.ok(m.autoExtracted.date);
  assert.equal(m.wvtrValues[0].original, undefined);
});
