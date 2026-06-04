'use strict';

/**
 * uor.js — the prism/UOR addressing, composition, and verification seam for SHD-CCP.
 *
 * Conceptual model (Seed Hypothesis ⇄ UOR/prism):
 *   A SHD-CCP object is a *seed* — a tiny generative function plus a compressible
 *   residual. UOR/prism gives that seed a canonical, verifiable *address*: the
 *   κ-label. We do not store geometry, we store the intent of geometry — and the
 *   κ-label is that intent made addressable.
 *
 *     seed/manifest   → κ-label  (canonical identity, via uor-addr typed addressing)
 *     container        → κ-label  (commutative CS-G2 composition of chunk κ-labels)
 *     "reconstruction" → prism witness .verify()  (certify_from_trace replay)
 *
 * This module is the single bridge to `@uor-foundation/uor-addr`. uor-addr already
 * sits many abstractions above atlas-12288 (it exposes the Atlas/E8 composition
 * algebra CS-G2…E8 directly), so nothing about atlas is reimplemented here — we
 * consume the published surface.
 *
 * Design rules enforced here:
 *   - No magic numbers. Every constant is named; κ-labels are validated by
 *     STRUCTURE (`<algo>:<hex>`), never by a fixed byte length (sha256 → 71 bytes,
 *     sha512 → longer; assuming a length would arbitrarily limit the σ-axis).
 *   - Parametric. The hash algorithm (σ-axis) and the addressing realization are
 *     parameters with documented defaults; no degree of freedom is hardcoded shut.
 *
 * The package is ESM-only; this file is CommonJS, so it bridges via a memoized
 * dynamic import().
 */

const PACKAGE_NAME = '@uor-foundation/uor-addr';

/** Default σ-axis. The base, fixed-prefix realization of every κ-label. */
const DEFAULT_HASH_ALGO = 'sha256';

/**
 * σ-axis selectors: user-facing name → uor-addr WIT `hash-algorithm` enum value.
 * Keeping this open is what upholds "do not arbitrarily limit" — every axis the
 * substrate exposes is selectable.
 */
const HASH_ALGORITHMS = Object.freeze({
  sha256: 'sha256',
  blake3: 'blake3',
  'sha3-256': 'sha3256',
  keccak256: 'keccak256',
  sha512: 'sha512'
});

/** Default addressing realization for structured SHD-CCP metadata (manifests are JSON). */
const DEFAULT_REALIZATION = 'json';

/** Addressing realizations: user-facing name → uor-addr function-name stem. */
const REALIZATIONS = Object.freeze({
  json: 'json',
  sexp: 'sexp',
  xml: 'xml',
  asn1: 'asn1',
  cbor: 'cbor',
  ring: 'ring',
  codemodule: 'codemodule',
  'schema-photo': 'schemaPhoto',
  'schema-document': 'schemaDocument',
  'schema-signed': 'schemaCodemoduleSigned',
  gguf: 'gguf',
  onnx: 'onnx'
});

/** File-extension → realization, for the `address` CLI's auto mode. */
const EXTENSION_REALIZATIONS = Object.freeze({
  '.json': 'json',
  '.xml': 'xml',
  '.sexp': 'sexp',
  '.scm': 'sexp',
  '.lisp': 'sexp',
  '.der': 'asn1',
  '.asn1': 'asn1',
  '.cbor': 'cbor',
  '.gguf': 'gguf',
  '.onnx': 'onnx'
});

/**
 * Structural κ-label shape: an algorithm token, a colon, then lowercase hex.
 * Length-free by design — see "No magic numbers" above.
 */
const LABEL_PATTERN = /^[a-z0-9-]+:[0-9a-f]+$/;

/** Function-name suffixes on the uor-addr `kappa` surface. */
const SUFFIX_PLAIN = 'AddressWithHash';
const SUFFIX_WITNESS = 'AddressWithWitnessHash';

let cachedKappa = null;

/** Memoized dynamic import of the ESM-only addressing substrate. */
async function loadKappa() {
  if (!cachedKappa) {
    const mod = await import(PACKAGE_NAME);
    cachedKappa = mod.kappa;
  }
  return cachedKappa;
}

/**
 * Locate the substrate's installed package.json by walking node_modules up the
 * directory tree (the standard CommonJS resolution algorithm). Used instead of
 * require.resolve(), which the package's import-only `exports` map rejects from CJS.
 */
function resolvePackageJson() {
  const fs = require('fs');
  const path = require('path');
  const relative = path.join('node_modules', ...PACKAGE_NAME.split('/'), 'package.json');
  let dir = __dirname;
  for (;;) {
    const candidate = path.join(dir, relative);
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Identifier of the addressing substrate, with its real installed version (never hardcoded). */
function addrSpec() {
  try {
    const candidate = resolvePackageJson();
    if (candidate) {
      const pkg = JSON.parse(require('fs').readFileSync(candidate, 'utf8'));
      if (pkg.version) return `${PACKAGE_NAME}@${pkg.version}`;
    }
  } catch {
    /* fall through to the unversioned spec */
  }
  return PACKAGE_NAME;
}

/** Resolve a σ-axis name to its WIT enum value, or throw with the supported set. */
function resolveAlgo(name) {
  const key = name || DEFAULT_HASH_ALGO;
  if (!Object.prototype.hasOwnProperty.call(HASH_ALGORITHMS, key)) {
    throw new Error(`Unknown hash algorithm: ${key}. Supported: ${Object.keys(HASH_ALGORITHMS).join(', ')}`);
  }
  return HASH_ALGORITHMS[key];
}

/** Resolve a realization name to its function stem, or throw with the supported set. */
function resolveRealization(name) {
  const key = name || DEFAULT_REALIZATION;
  if (!Object.prototype.hasOwnProperty.call(REALIZATIONS, key)) {
    throw new Error(`Unknown realization: ${key}. Supported: ${Object.keys(REALIZATIONS).join(', ')}`);
  }
  return REALIZATIONS[key];
}

/** Map a file extension to a realization (defaults to JSON when unknown). */
function realizationForExtension(ext) {
  return EXTENSION_REALIZATIONS[String(ext || '').toLowerCase()] || DEFAULT_REALIZATION;
}

/** Structural κ-label validation (algorithm-agnostic, length-free). */
function isKappaLabel(value) {
  return typeof value === 'string' && LABEL_PATTERN.test(value);
}

/** Extract the σ-axis prefix of a κ-label (the part before ':'), or null. */
function labelAlgo(label) {
  if (typeof label !== 'string') return null;
  const idx = label.indexOf(':');
  return idx > 0 ? label.slice(0, idx) : null;
}

/** Extract the lowercase-hex digest of a κ-label (the part after ':'), or null. */
function labelDigest(label) {
  if (!isKappaLabel(label)) return null;
  return label.slice(label.indexOf(':') + 1);
}

// ── CM-X2 triadic coordinates ──────────────────────────────────────────────
// Structural observables read off a κ-label's digest, after prism-btc's
// {datum, stratum, spectrum}. These stratify the address space into ultrametric
// balls (by 2-adic valuation) and spectral classes; they are read-only and never
// alter the label. The prime set and spectral frequency are named, not magic.

/** Primes for the extended p-adic stratification (beyond the 2-adic stratum). */
const P_ADIC_PRIMES = Object.freeze([3, 5, 7]);
/** The Walsh–Hadamard frequency whose parity defines the spectrum (all-ones mask). */
const SPECTRUM_FREQUENCY = 'all-ones';

/** Count trailing zero bits of a non-negative BigInt; for 0n, returns `bits`. */
function trailingZeroBits(n, bits) {
  if (n === 0n) return bits;
  let count = 0;
  let v = n;
  while ((v & 1n) === 0n) {
    count++;
    v >>= 1n;
  }
  return count;
}

/** Population count (number of set bits) across a byte buffer. */
function popcountBytes(buf) {
  let count = 0;
  for (const byte of buf) {
    let b = byte;
    while (b) {
      b &= b - 1;
      count++;
    }
  }
  return count;
}

/** p-adic valuation ν_p(n): the exponent of p in n. Returns null for n = 0. */
function pAdicValuation(n, p) {
  if (n === 0n) return null;
  const prime = BigInt(p);
  let count = 0;
  let v = n;
  while (v % prime === 0n) {
    count++;
    v /= prime;
  }
  return count;
}

/**
 * Triadic coordinates of a κ-label (CM-X2):
 *   datum    — the digest (content fingerprint), hex
 *   stratum  — ν₂(digest): 2-adic valuation = trailing-zero bits (ultrametric ball radius)
 *   spectrum — Walsh–Hadamard parity at the all-ones frequency = popcount(digest) mod 2
 *   pAdic    — { '3': ν₃, '5': ν₅, '7': ν₇ } extended stratification
 * Pure and synchronous; no σ-axis selection (it reads an existing label).
 */
function coordinates(label) {
  const digest = labelDigest(label);
  if (digest === null) throw new Error(`Not a κ-label: ${label}`);
  const bytes = Buffer.from(digest, 'hex');
  const bits = bytes.length * 8;
  const n = digest.length ? BigInt(`0x${digest}`) : 0n;
  const pAdic = {};
  for (const p of P_ADIC_PRIMES) pAdic[String(p)] = pAdicValuation(n, p);
  return {
    label,
    algo: labelAlgo(label),
    bits,
    datum: digest,
    stratum: trailingZeroBits(n, bits),
    spectrum: popcountBytes(bytes) % 2,
    spectrumFrequency: SPECTRUM_FREQUENCY,
    pAdic
  };
}

/** Coerce Buffer / Uint8Array / string into the Uint8Array the substrate expects. */
function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (Buffer.isBuffer(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (typeof input === 'string') return new TextEncoder().encode(input);
  throw new Error('UOR address input must be a Uint8Array, Buffer, or string');
}

/**
 * Address bytes under a realization and σ-axis.
 * @returns {Promise<{label: string, grounded: object|null}>} grounded is a prism
 *   witness (with .verify()/.contentFingerprint()) when options.witness is set.
 */
async function address(input, options = {}) {
  const kappa = await loadKappa();
  const realize = resolveRealization(options.realize);
  const algo = resolveAlgo(options.algo);
  const bytes = toBytes(input);
  if (options.witness) {
    const grounded = kappa[`${realize}${SUFFIX_WITNESS}`](bytes, algo);
    return { label: grounded.kappaLabel(), grounded };
  }
  return { label: kappa[`${realize}${SUFFIX_PLAIN}`](bytes, algo), grounded: null };
}

/** Manifest core for addressing: the manifest minus its self-referential `uor` block. */
function manifestCore(manifest) {
  const core = { ...manifest };
  delete core.uor;
  return core;
}

/** κ-label of the canonical manifest (uor-addr applies RFC 8785 JCS, so key order is irrelevant). */
async function addressManifest(manifest, options = {}) {
  return address(JSON.stringify(manifestCore(manifest)), {
    realize: DEFAULT_REALIZATION,
    algo: options.algo,
    witness: options.witness
  });
}

/** κ-label of a single chunk's canonical metadata (which already carries its raw sha256). */
async function addressChunk(chunkMeta, options = {}) {
  return address(JSON.stringify(chunkMeta), { realize: DEFAULT_REALIZATION, algo: options.algo });
}

/**
 * Container identity = commutative CS-G2 fold of the per-chunk κ-labels.
 * Commutativity makes the identity order-independent. The empty container has a
 * defined identity: the κ-label of the canonical empty list.
 */
async function composeContainer(chunkLabels, options = {}) {
  if (!Array.isArray(chunkLabels)) throw new Error('composeContainer expects an array of κ-labels');
  if (chunkLabels.length === 0) {
    const { label } = await address('[]', { realize: DEFAULT_REALIZATION, algo: options.algo });
    return label;
  }
  const kappa = await loadKappa();
  const algo = resolveAlgo(options.algo);
  return chunkLabels.reduce((acc, label) => (acc === null ? label : kappa.composeG2(acc, label, algo)), null);
}

/**
 * Build the additive `uor` manifest block from a (pre-uor) manifest: manifest
 * κ-label, container κ-label (CS-G2 fold of chunk labels), the σ-axis, the
 * realization, and the substrate spec.
 */
async function buildContainerUor(manifest, options = {}) {
  const algoName = options.algo || DEFAULT_HASH_ALGO;
  const chunkLabels = [];
  for (const chunk of manifest.chunks) {
    const { label } = await addressChunk(chunk, { algo: algoName });
    chunkLabels.push(label);
  }
  const container = await composeContainer(chunkLabels, { algo: algoName });
  const { label: manifestLabel } = await addressManifest(manifest, { algo: algoName });
  return {
    addrSpec: addrSpec(),
    algo: algoName,
    realization: DEFAULT_REALIZATION,
    manifest: manifestLabel,
    container
  };
}

/**
 * Verify a manifest's `uor` block. Re-derives the manifest and container κ-labels
 * and, for the manifest, replays the prism witness through .verify()
 * (certify_from_trace). Returns a structured report; never throws on mismatch.
 */
async function verifyContainer(manifest, options = {}) {
  const uor = manifest && manifest.uor;
  if (!uor) return { present: false, ok: true, checks: [] };

  const algoName = uor.algo || DEFAULT_HASH_ALGO;
  const checks = [];

  const m = await addressManifest(manifest, { algo: algoName, witness: true });
  const witnessLabel = m.grounded.verify();
  const manifestOk = m.label === uor.manifest && witnessLabel === uor.manifest;
  checks.push({
    name: 'manifest',
    expected: uor.manifest,
    actual: m.label,
    witnessVerified: witnessLabel === uor.manifest,
    ok: manifestOk
  });

  const chunkLabels = [];
  for (const chunk of manifest.chunks) {
    const { label } = await addressChunk(chunk, { algo: algoName });
    chunkLabels.push(label);
  }
  const container = await composeContainer(chunkLabels, { algo: algoName });
  const containerOk = container === uor.container;
  checks.push({ name: 'container', expected: uor.container, actual: container, ok: containerOk });

  return { present: true, ok: manifestOk && containerOk, algo: algoName, checks };
}

module.exports = {
  PACKAGE_NAME,
  DEFAULT_HASH_ALGO,
  HASH_ALGORITHMS,
  DEFAULT_REALIZATION,
  REALIZATIONS,
  EXTENSION_REALIZATIONS,
  LABEL_PATTERN,
  loadKappa,
  addrSpec,
  resolveAlgo,
  resolveRealization,
  realizationForExtension,
  isKappaLabel,
  labelAlgo,
  labelDigest,
  P_ADIC_PRIMES,
  SPECTRUM_FREQUENCY,
  coordinates,
  toBytes,
  address,
  manifestCore,
  addressManifest,
  addressChunk,
  composeContainer,
  buildContainerUor,
  verifyContainer
};
