// Run with:  node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');

const R = 8.314;
const close = (a, b, rel = 1e-6, msg) =>
  assert.ok(Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-12), msg || `${a} ≉ ${b}`);

function ctx() {
  const c = load(['engine.js']);
  c.Engine.mode = 'wvtr';
  c.State.selectedTestMethod = '';
  return c;
}

// Synthetic material: transmission (at `thick` µm) at each temperature follows
// A·exp(−Ea/RT); optional multiplicative noise per point.
function arrMat(id, EaJ, temps, { rh = 90, thick = 20, A = 1e6, noise = [] } = {}) {
  return {
    id, name: 'Mat ' + id, family: 'PET',
    wvtrValues: temps.map((t, i) => ({
      value: A * Math.exp(-EaJ / (R * (t + 273.15))) * (1 + (noise[i] || 0)),
      thickness: thick, temperature: t, humidity: rh
    })),
    otrValues: []
  };
}

test('Antoine: saturation pressure of water at 25 °C ≈ 3.17 kPa', () => {
  const { Engine } = ctx();
  close(Engine.waterVaporPressure(25), 3169, 0.01);
  close(Engine.waterVaporPressure(100), 101325, 0.01);
});

test('series resistance: 1/WVTR_total = Σ t_i / P_i', () => {
  const { Engine } = ctx();
  const mats = [
    { id: 1, name: 'PET 12', wvtrValues: [{ value: 40, thickness: 12, temperature: 38, humidity: 90 }] },
    { id: 2, name: 'LDPE 50', wvtrValues: [{ value: 8, thickness: 25, temperature: 38, humidity: 90 }] }
  ];
  const layers = [{ mid: 1, thick: 12 }, { mid: 2, thick: 50 }];
  const r = Engine.calcTotal(layers, mats, { temperature: 38, humidity: 90 });
  assert.equal(r.error, null);
  // PET permeance coeff 40·12 = 480 → R = 12/480; LDPE 8·25 = 200 → R = 50/200
  const expected = 1 / (12 / 480 + 50 / 200);
  close(r.total, expected);
  close(r.layers[0].resistancePct + r.layers[1].resistancePct, 100);
});

test('thickness scaling: doubling a single layer halves the WVTR', () => {
  const { Engine } = ctx();
  const mats = [{ id: 1, name: 'BOPP', wvtrValues: [{ value: 5, thickness: 20, temperature: 38, humidity: 90 }] }];
  const c = { temperature: 38, humidity: 90 };
  const a = Engine.calcTotal([{ mid: 1, thick: 20 }], mats, c).total;
  const b = Engine.calcTotal([{ mid: 1, thick: 40 }], mats, c).total;
  close(a, 5); close(b, 2.5);
});

test('missing condition gives an error, not a number', () => {
  const { Engine } = ctx();
  const mats = [{ id: 1, name: 'X', wvtrValues: [{ value: 5, thickness: 20, temperature: 38, humidity: 90 }] }];
  const r = Engine.calcTotal([{ mid: 1, thick: 20 }], mats, { temperature: 23, humidity: 50 });
  assert.ok(r.error);
});

test('Arrhenius: exact data recovers Ea and gives a ~zero CI', () => {
  const { Engine } = ctx();
  const m = arrMat(1, 40000, [23, 30, 38, 50]);
  const p = Engine.calcArrheniusParams(m);
  assert.ok(p.valid, p.error);
  close(p.Ea, 40000, 1e-6);
  assert.ok(p.EaCI95 < 1, 'CI should be ~0 for noise-free data');
  assert.equal(p.nTemps, 4);
  assert.equal(p.fitQuality, 'high');
  close(Engine.predict(p.A, p.Ea, 38), m.wvtrValues[2].value, 1e-6);
});

test('Arrhenius: two temperatures are flagged as unverified', () => {
  const { Engine } = ctx();
  const p = Engine.calcArrheniusParams(arrMat(1, 40000, [23, 38]));
  assert.ok(p.valid);
  assert.equal(p.fitQuality, 'unverified');
  assert.equal(p.EaCI95, null);
});

test('Arrhenius: noisy data — the 95 % CI covers the true Ea', () => {
  const { Engine } = ctx();
  const p = Engine.calcArrheniusParams(arrMat(1, 50000, [10, 23, 30, 38, 50], { noise: [0.08, -0.05, 0.1, -0.07, 0.04] }));
  assert.ok(p.valid);
  assert.ok(Math.abs(p.Ea - 50000) <= p.EaCI95, `Ea ${p.Ea} ± ${p.EaCI95}`);
});

test('t critical value uses n−2 degrees of freedom', () => {
  const { Engine } = ctx();
  assert.equal(Engine.tCrit95(1), 12.706);
  assert.equal(Engine.tCrit95(8), 2.306);
  const p = Engine.calcArrheniusParams(arrMat(1, 40000, [20, 30, 40], { noise: [0.05, -0.05, 0.02] }));
  assert.equal(p.tCrit, 12.706); // n = 3 → df = 1
});

test('Arrhenius: points at a different thickness are normalised', () => {
  const { Engine } = ctx();
  const m = arrMat(1, 40000, [23, 30, 38]);
  // same physics, value reported at 40 µm (half the transmission)
  m.wvtrValues.push({ value: m.wvtrValues[1].value / 2, thickness: 40, temperature: 30, humidity: 90 });
  const p = Engine.calcArrheniusParams(m);
  close(p.Ea, 40000, 1e-6);
});

test('laminate Ea: resistance-weighted mean of the layer Ea values', () => {
  const { Engine } = ctx();
  const temps = [10, 23, 38, 50];
  const mA = arrMat(1, 30000, temps, { A: 2e6 });
  const mB = arrMat(2, 60000, temps, { A: 5e10 });
  const mats = [mA, mB];
  const layers = [{ mid: 1, thick: 20 }, { mid: 2, thick: 20 }];
  const res = Engine.calcTotal(layers, mats, { temperature: 38, humidity: 90 });
  const ea = Engine.calcLaminateEa(layers, mats, res.layers, 'wvtr');
  const R1 = res.layers[0].resistance, R2 = res.layers[1].resistance;
  close(ea.Ea, (R1 * 30000 + R2 * 60000) / (R1 + R2), 1e-9);
  assert.equal(ea.confidence, 'high');
  assert.equal(ea.layers.every(l => l.source === 'measured'), true);
});

test('laminate Ea: layers without a fit fall back to family defaults', () => {
  const { Engine, LAMINATE_EA_DEFAULTS } = ctx();
  const mats = [{ id: 1, name: 'BOPP 20', family: 'PP', wvtrValues: [{ value: 5, thickness: 20, temperature: 38, humidity: 90 }] }];
  const layers = [{ mid: 1, thick: 20 }];
  const res = Engine.calcTotal(layers, mats, { temperature: 38, humidity: 90 });
  const ea = Engine.calcLaminateEa(layers, mats, res.layers, 'wvtr');
  close(ea.Ea, LAMINATE_EA_DEFAULTS.PP.wvtr * 1000);
  assert.equal(ea.confidence, 'estimated');
  assert.equal(ea.layers[0].source, 'default');
});

test('laminate Ea: does not leave Engine.mode changed', () => {
  const { Engine } = ctx();
  Engine.mode = 'otr';
  const mats = [{ id: 1, name: 'PET', family: 'PET', wvtrValues: [{ value: 40, thickness: 12, temperature: 38, humidity: 90 }] }];
  Engine.mode = 'wvtr';
  const res = Engine.calcTotal([{ mid: 1, thick: 12 }], mats, { temperature: 38, humidity: 90 });
  Engine.mode = 'otr';
  Engine.calcLaminateEa([{ mid: 1, thick: 12 }], mats, res.layers, 'wvtr');
  assert.equal(Engine.mode, 'otr');
});

test('hygroscopic correction raises permeability above the reference RH', () => {
  const { Engine } = ctx();
  const mat = { name: 'EVOH', hygroscopicBetaOTR: 0.03, hygroscopicRefRHOTR: 65 };
  const f = Engine.calcHygroscopicCorrection(mat, { temperature: 23, humidity: 85 }, 'otr').factor;
  close(f, Math.exp(0.03 * 20));
  assert.equal(Engine.calcHygroscopicCorrection(mat, { temperature: 23, humidity: 66 }, 'otr').factor, 1);
});

test('materials.json: every entry has an id and a name, ids are unique', () => {
  const data = require('../materials.json');
  const ids = new Set();
  for (const m of data.materials) {
    assert.ok(m.id != null && m.name, JSON.stringify(m).slice(0, 80));
    assert.ok(!ids.has(String(m.id)), 'duplicate id ' + m.id);
    ids.add(String(m.id));
  }
});

test('calcTotal: a zero-transmission layer (glass, Al foil) gives every layer a resistancePct', () => {
  const mats = [
    { id: 1, name: 'Glass', family: 'Other', wvtrValues: [{ value: 0, thickness: 3200, temperature: 38, humidity: 90 }], otrValues: [] },
    { id: 2, name: 'PE', family: 'PE', wvtrValues: [{ value: 5, thickness: 20, temperature: 38, humidity: 90 }], otrValues: [] }
  ];
  const { Engine } = ctx();
  const r = Engine.calcTotal([{ mid: 2, thick: 20 }, { mid: 1, thick: 3200 }, { mid: 2, thick: 20 }], mats, { temperature: 38, humidity: 90 });
  assert.equal(r.error, null);
  assert.equal(r.total, 0);
  assert.equal(r.isBarrier, true);
  assert.equal(r.layers.length, 3);
  assert.equal(JSON.stringify(Array.from(r.layers, l => l.resistancePct)), '[0,100,0]');
});
