const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');

const mats = [
  { id: 1, name: 'PET 12' },
  { id: 'fb_abc', name: 'EVAL™ F101A' },
  { id: 300, name: 'My private PE' }
];

test('share link round-trip keeps mode, condition, layers and name', () => {
  const { Share } = load(['share.js']);
  const state = { mode: 'otr', selCond: { temperature: 23, humidity: 50 }, laminateName: 'Coffee pouch',
                  layers: [{ mid: 1, thick: 12 }, { mid: 'fb_abc', thick: 5 }, { mid: null, thick: 0 }] };
  const token = Share.encode(state, mats);
  assert.match(token, /^[A-Za-z0-9_-]+$/, 'URL-safe');
  const d = Share.decode(token);
  assert.equal(d.mode, 'otr');
  assert.deepEqual({ ...d.selCond }, { temperature: 23, humidity: 50 });
  assert.equal(d.name, 'Coffee pouch');
  assert.equal(d.layers.length, 2);
  const r = Share.resolve(d, mats);
  assert.equal(JSON.stringify(r.layers.map(l => [l.mid, l.thick])), JSON.stringify([[1, 12], ['fb_abc', 5]]));
  assert.equal(r.missing.length, 0);
});

test('a local id that points to a different material is resolved by name', () => {
  const { Share } = load(['share.js']);
  const sender = [{ id: 300, name: 'Sender BOPP' }];
  const receiver = [{ id: 300, name: 'Something else' }, { id: 7, name: 'Sender BOPP' }];
  const d = Share.decode(Share.encode({ mode: 'wvtr', selCond: null, layers: [{ mid: 300, thick: 20 }] }, sender));
  assert.equal(Share.resolve(d, receiver).layers[0].mid, 7);
});

test('unknown materials are reported, garbage tokens are rejected', () => {
  const { Share } = load(['share.js']);
  const d = Share.decode(Share.encode({ mode: 'wvtr', selCond: null, layers: [{ mid: 999, thick: 20 }] }, [{ id: 999, name: 'Gone' }]));
  const r = Share.resolve(d, mats);
  assert.deepEqual([...r.missing], ['Gone']);
  assert.equal(Share.decode('not-a-token!!'), null);
  assert.equal(Share.decode(''), null);
});
