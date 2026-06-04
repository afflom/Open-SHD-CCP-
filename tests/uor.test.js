'use strict';

// UOR/prism addressing-layer tests: determinism, canonical invariance, σ-axis
// parametricity, the commutative CS-G2 composition, witness verification, and the
// manifest/container round-trip. These mirror uor-addr's own conformance ethos.

const test = require('node:test');
const assert = require('node:assert/strict');
const uor = require('../01_protocol/uor.js');

const enc = (s) => new TextEncoder().encode(s);

test('κ-labels are deterministic', async () => {
  const a = await uor.address(enc('{"foo":"bar"}'), { realize: 'json' });
  const b = await uor.address(enc('{"foo":"bar"}'), { realize: 'json' });
  assert.equal(a.label, b.label);
  assert.ok(uor.isKappaLabel(a.label));
});

test('canonical invariance: key order and whitespace collapse', async () => {
  const a = await uor.address(enc('{"a":1,"b":2}'), { realize: 'json' });
  const b = await uor.address(enc('{ "b" : 2 , "a" : 1 }'), { realize: 'json' });
  assert.equal(a.label, b.label);
});

test('type distinction: 42 (number) ≠ "42" (string)', async () => {
  const num = await uor.address(enc('42'), { realize: 'json' });
  const str = await uor.address(enc('"42"'), { realize: 'json' });
  assert.notEqual(num.label, str.label);
});

test('σ-axis is parametric: every algorithm yields a distinct, correctly-prefixed label', async () => {
  const seen = new Map();
  for (const name of Object.keys(uor.HASH_ALGORITHMS)) {
    const { label } = await uor.address(enc('{"x":1}'), { algo: name });
    assert.ok(uor.isKappaLabel(label), `${name} produced a structurally invalid label`);
    assert.equal(uor.labelAlgo(label), name, `${name} prefix mismatch`);
    assert.ok(!seen.has(label), `${name} collided with ${seen.get(label)}`);
    seen.set(label, name);
  }
  assert.equal(seen.size, Object.keys(uor.HASH_ALGORITHMS).length);
});

test('no length magic number: sha256 and sha512 labels differ in length yet both validate', async () => {
  const short = await uor.address(enc('{"x":1}'), { algo: 'sha256' });
  const long = await uor.address(enc('{"x":1}'), { algo: 'sha512' });
  assert.ok(uor.isKappaLabel(short.label));
  assert.ok(uor.isKappaLabel(long.label));
  assert.notEqual(short.label.length, long.label.length);
});

test('container identity is the commutative CS-G2 fold of chunk labels', async () => {
  const l0 = (await uor.address(enc('{"i":0}'))).label;
  const l1 = (await uor.address(enc('{"i":1}'))).label;
  const forward = await uor.composeContainer([l0, l1]);
  const reverse = await uor.composeContainer([l1, l0]);
  assert.equal(forward, reverse, 'CS-G2 composition must be order-independent');
  assert.ok(uor.isKappaLabel(forward));
  // a single-chunk container collapses to that chunk's label
  assert.equal(await uor.composeContainer([l0]), l0);
  // the empty container has a defined identity
  assert.ok(uor.isKappaLabel(await uor.composeContainer([])));
});

test('prism witness round-trips (certify_from_trace)', async () => {
  const { label, grounded } = await uor.address(enc('{"foo":"bar"}'), { witness: true });
  assert.equal(grounded.verify(), label);
  assert.equal(grounded.kappaLabel(), label);
  assert.equal(grounded.contentFingerprint().length, 32);
});

test('manifest + container verify round-trip, and tampering is detected', async () => {
  const manifest = {
    magic: 'SHDCCP',
    version: 2,
    originalName: 'x',
    chunks: [
      { index: 0, offset: 8, compressedSize: 10, rawSize: 20, codec: 'shd', sha256: 'aa' },
      { index: 1, offset: 18, compressedSize: 5, rawSize: 7, codec: 'store', sha256: 'bb' }
    ]
  };
  manifest.uor = await uor.buildContainerUor(manifest, { algo: 'sha256' });

  const good = await uor.verifyContainer(manifest);
  assert.equal(good.ok, true);
  assert.equal(good.checks.find((c) => c.name === 'manifest').witnessVerified, true);

  // tamper a chunk digest → container (and manifest) labels no longer match
  const tampered = JSON.parse(JSON.stringify(manifest));
  tampered.chunks[0].sha256 = 'cc';
  const bad = await uor.verifyContainer(tampered);
  assert.equal(bad.ok, false);
});

test('the uor block is excluded from the manifest κ-label (no self-reference)', async () => {
  const base = { magic: 'SHDCCP', version: 2, chunks: [] };
  const withoutBlock = await uor.addressManifest(base);
  const withBlock = await uor.addressManifest({ ...base, uor: { manifest: 'sha256:dead', container: 'sha256:beef' } });
  assert.equal(withoutBlock.label, withBlock.label);
});

test('unknown algorithm and realization fail loudly with the supported set', async () => {
  assert.throws(() => uor.resolveAlgo('md5'), /Supported:/);
  assert.throws(() => uor.resolveRealization('protobuf'), /Supported:/);
});

test('addrSpec reports the real installed substrate version', () => {
  assert.match(uor.addrSpec(), /^@uor-foundation\/uor-addr@\d+\.\d+\.\d+$/);
});
