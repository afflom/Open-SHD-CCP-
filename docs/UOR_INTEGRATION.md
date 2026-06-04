# prism/UOR Integration

Open-SHD-CCP rebases its **identity, integrity, and verification** layer on the
UOR/prism stack via the [`@uor-foundation/uor-addr`](https://github.com/UOR-Foundation/uor-addr)
npm package. This document explains how the integration upholds the Seed
Hypothesis, what it adds, and the design rules it follows.

## Why this fits the Seed Hypothesis

> *"Every 3D object in the universe can be described by a generative function plus
> an error field. The function is tiny. The error field is compressible. We don't
> store geometry; we store the intent of geometry."*

A SHD-CCP object **is a seed** — a tiny generative function plus a compressible
residual. UOR/prism gives that seed a canonical, verifiable **address**: the
**κ-label**. The κ-label *is* the intent of geometry made addressable. The
integration is therefore not a bolt-on hash; it is the addressing substrate the
Seed Hypothesis was implicitly asking for.

| Seed Hypothesis concept | UOR/prism realization |
|---|---|
| a seed (generative fn + residual) | an addressable object → its **κ-label** |
| the container (many seeds) | a **κ-label** = commutative `CS-G2` composition of the chunk κ-labels |
| "reconstruction verified to 0.001 mm" | a **prism witness** `verify()` (`certify_from_trace`) replayed on decode |
| symbolic high-dimensional context | uor-addr's typed canonical forms + the Atlas/E8 composition algebra |

The lossless codec round-trip is **untouched**. UOR sits *above* the codec as the
identity/verification layer; encoding and decoding bytes is exactly as before.

## What a κ-label is

A κ-label is a deterministic, structurally-typed content address of the form
`<algorithm>:<hex-digest>` — for example
`sha256:7a38bf81…ee24b`. uor-addr routes a value through a *published canonical
form* (RFC 8785 JCS for JSON, etc.) **before** hashing, so two inputs that mean
the same thing (differing only in JSON key order, whitespace, or Unicode
normalization) get the **same** κ-label, while genuinely different content gets a
different one.

uor-addr already sits many abstractions above
[`atlas-12288`](https://github.com/UOR-Foundation/atlas-12288) — it exposes the
Atlas/E8 composition algebra (`CS-G2 … CS-E8`) directly — so **nothing about
atlas (R96, Φ-encoding, …) is reimplemented here.** We consume the published
surface.

## What the integration adds

### 1. A container identity (`manifest.uor`)
On `encode`, an additive `uor` block is written into the manifest:

```json
"uor": {
  "addrSpec": "@uor-foundation/uor-addr@0.2.0",
  "algo": "sha256",
  "realization": "json",
  "manifest": "sha256:…",     // κ-label of the canonical manifest (minus this block)
  "container": "sha256:…"     // CS-G2 fold of the per-chunk κ-labels
}
```

- The **manifest κ-label** addresses the canonical manifest JSON, **excluding the
  `uor` block itself** (a defined rule that avoids self-reference).
- The **container κ-label** is the `CS-G2` (commutative) composition of each
  chunk's κ-label. Commutativity makes it **order-independent**; the empty
  container has a defined identity (the κ-label of the canonical empty list).

The block is **additive and backward-compatible**: the container format stays at
version 2, legacy readers ignore the field, and legacy containers (no `uor`
block) still decode. Opt out with `--no-uor`.

### 2. Verification on decode (prism `certify_from_trace`)
On `decode`, before any payload work, the manifest and container κ-labels are
re-derived and the manifest's **prism witness** is replayed through `verify()`.
A mismatch aborts the decode. This runs *in addition to* the existing per-chunk
and full-file SHA-256 digests, layering:

- **payload integrity** (per-chunk + full-file SHA-256), and
- **identity integrity** (κ-labels + witness replay).

Opt out with `--no-uor-verify`.

### 3. New CLI verbs
```bash
# κ-label any file under a chosen realization / σ-axis, with optional witness proof
node 01_protocol/shdccp.js address <file> [--realize auto|json|xml|sexp|…] [--algo …] [--witness]

# re-derive κ-labels and re-check every chunk + full-file digest
node 01_protocol/shdccp.js verify <in.shdccp>
```

## Design rules (binding)

**No magic numbers.** Every constant in the integration is named and documented.
Crucially, κ-labels are validated by **structure** (`<algo>:<hex>`), never by a
fixed byte length — a sha256 label is 71 bytes but a sha512 label is longer, and
assuming a length would silently break the σ-axis. See `LABEL_PATTERN` in
[`01_protocol/uor.js`](../01_protocol/uor.js).

**Parametric — nothing arbitrarily limited.** Two degrees of freedom are exposed
rather than hardcoded:

- **σ-axis** (hash algorithm) via `--algo`: `sha256` (default), `blake3`,
  `sha3-256`, `keccak256`, `sha512` — the full set uor-addr exposes.
- **realization** (canonical form) via `--realize`: `json` (default, used for
  manifests), plus `sexp`, `xml`, `asn1`, `cbor`, `ring`, `codemodule`,
  `schema-photo`, `schema-document`, `schema-signed`, `gguf`, `onnx`.

The existing codec parametrics (`--codec`, `--chunk`, `--level`, `--analysis`,
`--block`, `--dict`) are unchanged. The substrate version in `addrSpec` is read
from the installed package at runtime, never hardcoded.

## Architecture

```
shdccp.js  (CLI + codec, unchanged round-trip)
    │
    └── uor.js  (the single prism/UOR seam)
            │  memoized dynamic import() — CJS → ESM bridge
            ▼
   @uor-foundation/uor-addr  (κ-addressing, witness/verify, CS-G2…E8 composition)
            ▼
        prism / UOR-Framework / atlas-12288   (Rust + WASM, via the package)
```

[`01_protocol/uor.js`](../01_protocol/uor.js) is the **only** bridge to the
package. It is CommonJS (like the rest of the protocol layer) and loads the
ESM-only, zero-dependency, WASM-inlined package through a memoized dynamic
`import()`.

## How uor-addr itself is validated

The substrate is verified against **external authoritative artifacts** — the
standards bodies' own published test vectors (Unicode `NormalizationTest.txt`,
FIPS 180-4 / 202 known-answer tests, RFC 8785, W3C XML-C14N, ITU-T X.690) — plus
Lean machine-proofs and a cross-language byte-identity baseline. By delegating
addressing to uor-addr, this project inherits that V&V rather than hand-rolling a
hashing scheme. Our own `ci.yml` mirrors that ethos: the build is green only when
the suite passes **and** a real container survives encode → verify → decode with
tamper detection.

## Verifying locally

```bash
npm install
npm test                                            # 30 tests: round-trip, classify, UOR
node 01_protocol/shdccp.js encode README.md r.shdccp
node 01_protocol/shdccp.js verify r.shdccp          # → Result: PASS
node 01_protocol/shdccp.js decode r.shdccp out --force
node 01_protocol/shdccp.js address package.json --witness
```
