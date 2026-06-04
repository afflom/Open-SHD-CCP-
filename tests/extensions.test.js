'use strict';

// CM-X1 (fidelity commitment) and CM-X2 (triadic coordinates) — the deferred
// rebase extensions, now realized. See docs/CONCEPTUAL_MODEL.md.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');

const uor = require('../01_protocol/uor.js');
const shdccp = require('../01_protocol/shdccp.js');

// ── CM-X2: triadic coordinates ──────────────────────────────────────────────

test('coordinates: shape and σ-axis awareness', () => {
  const c = uor.coordinates('sha256:7a38bf81f383f69433ad6e900d35b3e2385593f76a7b7ab5d4355b8ba41ee24b');
  assert.equal(c.algo, 'sha256');
  assert.equal(c.bits, 256);
  assert.equal(c.datum, '7a38bf81f383f69433ad6e900d35b3e2385593f76a7b7ab5d4355b8ba41ee24b');
  assert.equal(typeof c.stratum, 'number');
  assert.ok(c.spectrum === 0 || c.spectrum === 1);
  assert.deepEqual(Object.keys(c.pAdic), uor.P_ADIC_PRIMES.map(String));
});

test('coordinates: 2-adic stratum = trailing zero bits', () => {
  // digest 0x01 followed by 31 zero bytes = 2^248 → ν₂ = 248, popcount = 1
  const label = 'sha256:01' + '00'.repeat(31);
  const c = uor.coordinates(label);
  assert.equal(c.stratum, 248);
  assert.equal(c.spectrum, 1);
  assert.deepEqual(c.pAdic, { '3': 0, '5': 0, '7': 0 });
});

test('coordinates: trailing 0x8 nibble → 3 trailing zero bits', () => {
  assert.equal(uor.coordinates('sha256:' + 'f'.repeat(63) + '8').stratum, 3);
});

test('coordinates: all-zero digest → stratum = bit length, undefined p-adic', () => {
  const c = uor.coordinates('sha256:' + '0'.repeat(64));
  assert.equal(c.stratum, 256);
  assert.equal(c.spectrum, 0);
  assert.deepEqual(c.pAdic, { '3': null, '5': null, '7': null });
});

test('coordinates: deterministic and rejects non-labels', () => {
  const l = 'blake3:' + 'ab'.repeat(32);
  assert.deepEqual(uor.coordinates(l), uor.coordinates(l));
  assert.throws(() => uor.coordinates('not-a-label'), /Not a κ-label/);
});

// ── CM-X1: fidelity commitment ──────────────────────────────────────────────

async function withTempEncode(seal) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'shdccp-x1-'));
  const src = path.join(dir, 'model.bin');
  await fsp.writeFile(src, Buffer.from(Array.from({ length: 5000 }, (_, i) => `seed ${i} fn+residual\n`).join('')));
  const container = path.join(dir, 'model.shdccp');
  await shdccp.encodeInput(src, container, { codec: 'auto', seal });
  const { manifest } = await shdccp.readManifest(container);
  return { dir, src, container, manifest };
}

test('seal records a verified, byte-exact fidelity commitment', async () => {
  const { dir, manifest } = await withTempEncode(true);
  try {
    assert.deepEqual(manifest.fidelity, { metric: 'byte-exact', tolerance: 0, error: 0, verified: true });
    const report = await uor.verifyContainer(manifest);
    assert.equal(report.ok, true);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('an unsealed encode carries no fidelity commitment (additive/opt-in)', async () => {
  const { dir, manifest } = await withTempEncode(false);
  try {
    assert.equal(manifest.fidelity, undefined);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('the fidelity record is witnessed: tampering it breaks the manifest κ-label', async () => {
  const { dir, manifest } = await withTempEncode(true);
  try {
    const tampered = JSON.parse(JSON.stringify(manifest));
    tampered.fidelity.verified = false; // attacker downgrades the claim
    const report = await uor.verifyContainer(tampered);
    const manifestCheck = report.checks.find((c) => c.name === 'manifest');
    assert.equal(manifestCheck.ok, false, 'manifest κ-label must cover the fidelity record');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('a sealed container still round-trips byte-identically', async () => {
  const { dir, src, container } = await withTempEncode(true);
  try {
    const out = path.join(dir, 'restored.bin');
    const result = await shdccp.decodeFile(container, out, { force: true });
    assert.equal(result.uor.ok, true);
    assert.ok((await fsp.readFile(out)).equals(await fsp.readFile(src)));
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});
