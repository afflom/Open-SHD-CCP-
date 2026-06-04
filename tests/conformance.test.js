'use strict';

// Phase 4 — validate the implementation against EXTERNAL authoritative vectors
// (tests/vectors/) and by prism WITNESSES (certify_from_trace). Each test names
// the architecture component (AR-*) and conceptual-model ID (CM-*) it validates;
// the mapping is the bidirectional traceability recorded in docs/VERIFICATION.md.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const uor = require('../01_protocol/uor.js');
const shdccp = require('../01_protocol/shdccp.js');

const VEC = path.join(__dirname, 'vectors');
const load = (name) => JSON.parse(fs.readFileSync(path.join(VEC, name), 'utf8'));
const enc = (s) => new TextEncoder().encode(s);

// ── AR-7 / AR-4 ← FIPS 180-4 — the σ-axis / payload digest primitive (CM-C8, CM-C12) ──
test('FIPS 180-4: SHA-256 known-answer tests (AR-7)', () => {
  const suite = load('sha256-fips180-4.json');
  for (const v of suite.vectors) {
    const digest = crypto.createHash('sha256').update(Buffer.from(v.messageUtf8, 'utf8')).digest('hex');
    assert.equal(digest, v.digestHex, `${suite.standard} :: ${v.id}`);
  }
});

// ── AR-4 ← uor-addr golden — cross-implementation κ-label witness (CM-C6, CM-C7) ──
test('UOR-ADDR golden: our κ-label matches the published substrate label (AR-4)', async () => {
  const suite = load('uor-addr-golden.json');
  for (const v of suite.vectors) {
    const { label } = await uor.address(enc(v.inputUtf8), { realize: v.realize, algo: v.algo });
    assert.equal(label, v.label, `${suite.standard} :: ${v.id}`);
  }
});

// ── AR-4 ← RFC 8785 / RFC 8259 — structural equivalence + type distinction (CM-C7) ──
test('RFC 8785 JCS: order/whitespace invariance and RFC 8259 type distinction (AR-4)', async () => {
  const suite = load('jcs-rfc8785.json');
  for (const v of suite.vectors) {
    if (v.equivalentInputsUtf8) {
      for (const input of v.equivalentInputsUtf8) {
        const { label } = await uor.address(enc(input), { realize: v.realize, algo: v.algo });
        assert.equal(label, v.label, `${v.id} :: ${JSON.stringify(input)}`);
      }
    }
    if (v.distinctInputsUtf8) {
      const labels = [];
      for (const input of v.distinctInputsUtf8) {
        labels.push((await uor.address(enc(input), { realize: v.realize, algo: v.algo })).label);
      }
      assert.equal(new Set(labels).size, labels.length, `${v.id}: distinct inputs collided`);
    }
  }
});

// ── AR-4 ← Unicode UAX #15 — NFC-equivalent byte sequences share one κ-label (CM-C7) ──
test('Unicode UAX #15: NFC equivalence collapses distinct byte sequences (AR-4)', async () => {
  const suite = load('unicode-nfc-uax15.json');
  for (const v of suite.vectors) {
    const composed = enc(JSON.stringify(String.fromCodePoint(...v.composedCodepoints)));
    const decomposed = enc(JSON.stringify(String.fromCodePoint(...v.decomposedCodepoints)));
    // the recorded byte sequences are genuinely different…
    assert.equal(Buffer.from(composed).toString('hex'), v.composedJsonBytesHex, `${v.id}: composed bytes`);
    assert.equal(Buffer.from(decomposed).toString('hex'), v.decomposedJsonBytesHex, `${v.id}: decomposed bytes`);
    assert.notEqual(v.composedJsonBytesHex, v.decomposedJsonBytesHex, `${v.id}: bytes must differ to be meaningful`);
    // …yet resolve to one label.
    const lc = (await uor.address(composed, { realize: v.realize, algo: v.algo })).label;
    const ld = (await uor.address(decomposed, { realize: v.realize, algo: v.algo })).label;
    assert.equal(lc, v.label, `${v.id}: composed`);
    assert.equal(ld, v.label, `${v.id}: decomposed`);
  }
});

// ── AR-6 ← prism WITNESS — the architecture validated by certify_from_trace (CM-C11) ──
test('Witness validator: golden κ-labels replay through certify_from_trace (AR-6)', async () => {
  const suite = load('uor-addr-golden.json');
  for (const v of suite.vectors) {
    const { label, grounded } = await uor.address(enc(v.inputUtf8), { realize: v.realize, algo: v.algo, witness: true });
    assert.equal(label, v.label, `${v.id}: label`);
    assert.equal(grounded.verify(), v.label, `${v.id}: witness replay`);
    assert.equal(grounded.contentFingerprint().length, 32, `${v.id}: fingerprint`);
  }
});

// ── AR-2 + AR-5 + AR-6 + AR-8 — end-to-end architecture validated by a witnessed round-trip ──
test('End-to-end: encoded container is witness-verifiable and tamper-evident (AR-2/5/6/8)', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'shdccp-conf-'));
  try {
    const src = path.join(dir, 'intent.json');
    await fsp.writeFile(src, JSON.stringify({ seed: 'function+residual', points: 50000 }));
    const container = path.join(dir, 'intent.shdccp');
    await shdccp.encodeInput(src, container, { codec: 'auto' });

    const { manifest } = await shdccp.readManifest(container);
    const report = await uor.verifyContainer(manifest);
    assert.equal(report.ok, true, 'witnessed verification must pass');
    assert.equal(report.checks.find((c) => c.name === 'manifest').witnessVerified, true);

    // tampering the chunk table breaks the container κ-label (CM-C12)
    const tampered = JSON.parse(JSON.stringify(manifest));
    tampered.chunks[0].sha256 = '00'.repeat(32);
    assert.equal((await uor.verifyContainer(tampered)).ok, false);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});
