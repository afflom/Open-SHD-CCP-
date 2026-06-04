# Verification & Validation

> Phase 4 of the V&V chain:
> [conceptual model](CONCEPTUAL_MODEL.md) →
> [architecture](ARCHITECTURE.md#conceptual-model-realization-traceability) →
> [external vectors](../tests/vectors/) → **this document**.
> Here the implementation is backlinked to the architecture, and the architecture
> is validated by external validators and prism witnesses.

## The V&V gate

Run everything:

```bash
npm test        # node:test over tests/*.test.js
```

| Suite | Validates |
|-------|-----------|
| [conformance.test.js](../tests/conformance.test.js) | external vectors + witnesses (this document) |
| [roundtrip.test.js](../tests/roundtrip.test.js) | lossless encode→decode across codecs & parametric sweep |
| [classify.test.js](../tests/classify.test.js) | block classification contract (PROTOCOL_SPEC §7) |
| [uor.test.js](../tests/uor.test.js) | addressing/composition/witness unit behavior |
| [extensions.test.js](../tests/extensions.test.js) | fidelity commitment (CM-C13) + triadic coordinates (CM-C14) |

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs the suite on Node
20 & 22 plus a live encode → verify → decode → tamper-rejection round-trip.

## How the architecture is validated by external validators / witnesses

Two independent kinds of external reference confirm the architecture:

1. **External authoritative vectors** — published by NIST, IETF, the Unicode
   Consortium, and the UOR substrate (see [tests/vectors/](../tests/vectors/)).
   They pin the canonical-form and digest behavior to authorities *outside* this
   repository, so a regression cannot be masked by a matching local expectation.
2. **Witnesses** — every κ-label can be re-derived as a prism `Grounded` and
   replayed through `certify_from_trace` ([CM-C11](CONCEPTUAL_MODEL.md#cm-c11)).
   The witness *is* the proof; verification does not re-trust the producer.

## Bidirectional traceability matrix

Read left-to-right: **architecture component → implementation → validator → external authority → conceptual-model ID.**
Every row is exercised by [conformance.test.js](../tests/conformance.test.js) unless noted.

| Architecture | Implementation symbol | Validator (test) | External authority | Conceptual model |
|--------------|-----------------------|------------------|--------------------|------------------|
| [AR-7](ARCHITECTURE.md#ar-7) digest | `crypto.createHash('sha256')` in [shdccp.js](../01_protocol/shdccp.js) | `FIPS 180-4: SHA-256 KAT` | [FIPS 180-4](../tests/vectors/sha256-fips180-4.json) | [CM-C12](CONCEPTUAL_MODEL.md#cm-c12), [CM-C8](CONCEPTUAL_MODEL.md#cm-c8) |
| [AR-4](ARCHITECTURE.md#ar-4) addressing | [`uor.address`](../01_protocol/uor.js) | `UOR-ADDR golden` | [uor-addr golden](../tests/vectors/uor-addr-golden.json) | [CM-C6](CONCEPTUAL_MODEL.md#cm-c6) |
| [AR-4](ARCHITECTURE.md#ar-4) equivalence | [`uor.address`](../01_protocol/uor.js) (JCS) | `RFC 8785 JCS` | [RFC 8785 / 8259](../tests/vectors/jcs-rfc8785.json) | [CM-C7](CONCEPTUAL_MODEL.md#cm-c7) |
| [AR-4](ARCHITECTURE.md#ar-4) equivalence (Unicode) | [`uor.address`](../01_protocol/uor.js) (NFC) | `Unicode UAX #15` | [UAX #15](../tests/vectors/unicode-nfc-uax15.json) | [CM-C7](CONCEPTUAL_MODEL.md#cm-c7) |
| [AR-6](ARCHITECTURE.md#ar-6) witness | [`uor.address(...,{witness})`](../01_protocol/uor.js) → `Grounded.verify` | `Witness validator` | prism `certify_from_trace` (ADR-060) | [CM-C11](CONCEPTUAL_MODEL.md#cm-c11) |
| [AR-2](ARCHITECTURE.md#ar-2)+[AR-5](ARCHITECTURE.md#ar-5)+[AR-6](ARCHITECTURE.md#ar-6)+[AR-8](ARCHITECTURE.md#ar-8) | [`encodeInput`](../01_protocol/shdccp.js)→[`buildContainerUor`/`verifyContainer`](../01_protocol/uor.js) | `End-to-end` | witnessed round-trip + tamper | [CM-C10](CONCEPTUAL_MODEL.md#cm-c10), [CM-C12](CONCEPTUAL_MODEL.md#cm-c12), [CM-O3](CONCEPTUAL_MODEL.md#cm-o3) |
| [AR-3](ARCHITECTURE.md#ar-3) decoder | [`decodeFile`/`decompressChunk`](../01_protocol/shdccp.js) | `roundtrip.test.js` | byte-identity (DEFLATE/zlib/Brotli/ZIP) | [CM-O7](CONCEPTUAL_MODEL.md#cm-o7) |
| [AR-2](ARCHITECTURE.md#ar-2) classifier | [`classifyBlock`](../01_protocol/shdccp.js) | `classify.test.js` | PROTOCOL_SPEC §7 | [CM-C4](CONCEPTUAL_MODEL.md#cm-c4) |
| [AR-5](ARCHITECTURE.md#ar-5) composition | [`composeContainer`](../01_protocol/uor.js) (`composeG2`) | `uor.test.js` (commutativity) | UOR ADR-061 | [CM-C10](CONCEPTUAL_MODEL.md#cm-c10) |
| [AR-9](ARCHITECTURE.md#ar-9) addresser | [`addressFile`](../01_protocol/shdccp.js) | `uor.test.js` (σ-axis sweep) | per-realization standards | [CM-O4](CONCEPTUAL_MODEL.md#cm-o4) |
| [AR-1](ARCHITECTURE.md#ar-1) CLI | [`main`/`parseArgs`](../01_protocol/shdccp.js) | CI round-trip job | — | [CM-A1](CONCEPTUAL_MODEL.md#cm-a1) |
| [AR-10](ARCHITECTURE.md#ar-10) gate | [tests/](../tests/) + CI | `npm test` (self) | — | [CM-A8](CONCEPTUAL_MODEL.md#cm-a8) |
| [AR-11](ARCHITECTURE.md#ar-11) ingestion | [`zipDirectory`](../01_protocol/shdccp.js) | `roundtrip.test.js` (zip-dir) | PKWARE ZIP / CRC-32 | [CM-C1](CONCEPTUAL_MODEL.md#cm-c1) |
| [AR-12](ARCHITECTURE.md#ar-12) fidelity seal | `--seal` loop + `manifest.fidelity` in [`encodeFile`](../01_protocol/shdccp.js) | `extensions.test.js` (seal + witnessed tamper) | byte-exact round-trip + prism witness | [CM-C13](CONCEPTUAL_MODEL.md#cm-c13) |
| [AR-13](ARCHITECTURE.md#ar-13) coordinates | [`coordinates`](../01_protocol/uor.js) | `extensions.test.js` (ν₂/parity/p-adic vectors) | 2-adic valuation + Walsh–Hadamard parity | [CM-C14](CONCEPTUAL_MODEL.md#cm-c14) |

## Coverage statement

- **Architecture coverage:** AR-1 … AR-13 each appear in ≥1 validator row above.
- **Conceptual-model coverage:** the
  [coverage matrix](ARCHITECTURE.md#conceptual-model-realization-traceability)
  maps all 37 in-scope `CM-*` IDs to architecture components; the rows above then
  validate those components against external authorities or witnesses.
- **Realized extensions:** the formerly-deferred CM-X1/CM-X2 are now in scope as
  [CM-C13](CONCEPTUAL_MODEL.md#cm-c13)/[CM-C14](CONCEPTUAL_MODEL.md#cm-c14) and
  validated (`extensions.test.js`). The only out-of-scope item is *lossy*
  fidelity (`tolerance > 0`), which needs a lossy codec not provided here.

## Reproducing the external values

Vector values were reproduced against Node's `crypto` and the installed substrate
before being recorded, and are re-checked on every run. To regenerate a value
ad hoc, e.g. the JCS canonical label:

```bash
node -e "require('./01_protocol/uor.js').address('{ \"b\":2, \"a\":1 }',{realize:'json'}).then(r=>console.log(r.label))"
# → sha256:43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777
```
