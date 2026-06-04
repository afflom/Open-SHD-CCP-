# SHD-CCP Conceptual Model

> Phase 1 of the V&V chain: **conceptual model → [architecture](ARCHITECTURE.md#conceptual-model-realization-traceability) → [external vectors](../tests/vectors/) → [verification](VERIFICATION.md)**.
> Every concept, input, output, actor, and interface below carries a stable ID
> (`CM-*`). The [architecture](ARCHITECTURE.md#conceptual-model-realization-traceability)
> backlinks to these IDs so coverage is checkable; [VERIFICATION.md](VERIFICATION.md)
> backlinks implementation and external validators to the architecture.

## 1. Premise

SHD-CCP treats an object as **intent**: *"we don't store geometry; we store the
intent of geometry."* The reference implementation realizes intent as a typed,
compressed **container** whose **identity** is a canonical, verifiable content
address — a **κ-label** — supplied by the UOR/prism substrate
([uor-addr](https://github.com/UOR-Foundation/uor-addr)). Two byte-different
inputs that *mean* the same thing share one κ-label; that is **structural
equivalence**, and it is the formal hinge between SHD-CCP's intent and UOR's
addressing.

## 2. Concepts

| ID | Concept | Definition |
|----|---------|-----------|
| <a id="cm-c1"></a>**CM-C1** | Object | A file or directory presented for encoding; the thing whose intent is captured. |
| <a id="cm-c2"></a>**CM-C2** | Intent | The object's stored representation: a [manifest](#cm-c5) plus compressed [chunks](#cm-c4). The κ-label is intent made addressable. |
| <a id="cm-c3"></a>**CM-C3** | Container | The `.shdccp` artifact (magic · chunks · manifest · length · footer) per [PROTOCOL_SPEC](PROTOCOL_SPEC.md). |
| <a id="cm-c4"></a>**CM-C4** | Chunk | A payload unit, compressed by a selected codec, bound by its own SHA-256 digest. |
| <a id="cm-c5"></a>**CM-C5** | Manifest | Typed JSON metadata describing the container (sizes, codec config, chunk table, `uor` block). |
| <a id="cm-c6"></a>**CM-C6** | κ-label | A content address `<algorithm>:<hex>` produced by routing a value through a canonical form, then hashing. Validated by structure, never by length. |
| <a id="cm-c7"></a>**CM-C7** | Structural equivalence class | The set of byte-different inputs that canonicalize to one κ-label (key order, whitespace, Unicode NFC, type-preserving). The realization of [intent](#cm-c2) ≡ identity. |
| <a id="cm-c8"></a>**CM-C8** | σ-axis | The hash-algorithm degree of freedom of a κ-label (`sha256` default; `blake3`/`sha3-256`/`keccak256`/`sha512`). |
| <a id="cm-c9"></a>**CM-C9** | Realization | The canonical form a value is addressed under (`json` default; `cbor`/`xml`/`asn1`/`sexp`/`schema-*`/…). |
| <a id="cm-c10"></a>**CM-C10** | Composition | The CS-G2…E8 algebra; the **container κ-label** is the commutative `CS-G2` fold of the per-chunk κ-labels (order-independent). |
| <a id="cm-c11"></a>**CM-C11** | Witness | A prism `Grounded` carrying a replayable derivation; `verify()` replays it via `certify_from_trace`. The witness *is* the proof, not a re-hash. |
| <a id="cm-c12"></a>**CM-C12** | Verification | Layered integrity: payload digests (per-chunk + full-file SHA-256) **and** identity (κ-label re-derivation + witness replay). |
| <a id="cm-c13"></a>**CM-C13** | Fidelity commitment | An admission predicate `reconstruction_error ≤ tolerance`. A *sealed* container is one whose every chunk was proven to reconstruct in-line during encode (fail-closed); the record lives in the manifest core, so the manifest witness is a **proof-of-fidelity**. (Encode≅mine; the lossless codec is the byte-exact, tolerance-0 case.) |
| <a id="cm-c14"></a>**CM-C14** | Triadic coordinates | Read-only structural observables of a κ-label: `datum` (digest/fingerprint), `stratum` (2-adic valuation ν₂ → ultrametric ball), `spectrum` (Walsh–Hadamard parity), plus p-adic valuations. Stratifies the address space into equivalence neighborhoods. |

## 3. Inputs

| ID | Input | Standard / interface |
|----|-------|----------------------|
| <a id="cm-i1"></a>**CM-I1** | Source file or directory | POSIX/Win path; directories packaged via [ZIP](#interfaces). |
| <a id="cm-i2"></a>**CM-I2** | Codec selection & params (`--codec`, `--chunk`, `--block`, `--level`, `--analysis`, `--dict`) | DEFLATE / zlib / Brotli (see [interfaces](#interfaces)). |
| <a id="cm-i3"></a>**CM-I3** | σ-axis (`--algo`) | FIPS 180-4 / FIPS 202 / Keccak / BLAKE3 ([CM-C8](#cm-c8)). |
| <a id="cm-i4"></a>**CM-I4** | Realization (`--realize`) | RFC 8785 / RFC 8949 / X.690 / … ([CM-C9](#cm-c9)). |
| <a id="cm-i5"></a>**CM-I5** | Toggles (`--witness`, `--no-uor`, `--no-uor-verify`, `--force`) | CLI flags; preserve parametricity. |
| <a id="cm-i6"></a>**CM-I6** | Seal (`--seal`) | Request a fidelity commitment ([CM-C13](#cm-c13)) at encode (fail-closed). |

## 4. Outputs

| ID | Output | Notes |
|----|--------|-------|
| <a id="cm-o1"></a>**CM-O1** | Container `.shdccp` | The encoded artifact ([CM-C3](#cm-c3)). |
| <a id="cm-o2"></a>**CM-O2** | Manifest κ-label | κ-label of the canonical manifest (excluding the `uor` block). |
| <a id="cm-o3"></a>**CM-O3** | Container κ-label | CS-G2 fold of chunk κ-labels ([CM-C10](#cm-c10)). |
| <a id="cm-o4"></a>**CM-O4** | Per-file κ-label | From the `address` command. |
| <a id="cm-o5"></a>**CM-O5** | Witness + content fingerprint | Replayable `Grounded` ([CM-C11](#cm-c11)). |
| <a id="cm-o6"></a>**CM-O6** | Verification report | PASS/FAIL over identity + digests ([CM-C12](#cm-c12)). |
| <a id="cm-o7"></a>**CM-O7** | Restored bytes | Byte-identical decode output. |
| <a id="cm-o8"></a>**CM-O8** | Fidelity record | `manifest.fidelity` ([CM-C13](#cm-c13)): `{metric, tolerance, error, verified}`, witnessed via the manifest κ-label. |
| <a id="cm-o9"></a>**CM-O9** | Triadic coordinates | `{datum, stratum, spectrum, pAdic}` ([CM-C14](#cm-c14)) from `coords`/`address`/`info`. |

## 5. Actors

| ID | Actor | Role |
|----|-------|------|
| <a id="cm-a1"></a>**CM-A1** | Operator | Human/automation driving the CLI. |
| <a id="cm-a2"></a>**CM-A2** | Encoder | Classifies, compresses, chunks, builds the manifest, attaches the `uor` block. |
| <a id="cm-a3"></a>**CM-A3** | Decoder | Reads the manifest, decompresses, restores bytes, checks digests. |
| <a id="cm-a4"></a>**CM-A4** | Addresser | Emits a κ-label for any value under a realization/σ-axis. |
| <a id="cm-a5"></a>**CM-A5** | Verifier | Re-derives κ-labels, replays the witness, re-checks digests. |
| <a id="cm-a6"></a>**CM-A6** | uor-addr substrate | Canonicalization + hashing + composition (κ-labels). |
| <a id="cm-a7"></a>**CM-A7** | prism witness engine | `certify_from_trace` replay backing [CM-C11](#cm-c11). |
| <a id="cm-a8"></a>**CM-A8** | V&V gate | CI + conformance suite that validates the whole chain. |

## 6. Interfaces and the standards they leverage <a id="interfaces"></a>

| Interface | Standard(s) leveraged |
|-----------|-----------------------|
| Container format (`.shdccp`) | SHD-CCP v2 — [PROTOCOL_SPEC](PROTOCOL_SPEC.md) |
| Manifest serialization | **RFC 8259** (JSON); canonicalized at the addressing boundary by **RFC 8785** (JCS) + **Unicode UAX #15** (NFC) |
| Content addressing (default σ-axis) | **FIPS PUB 180-4** (SHA-256) |
| Content addressing (alt σ-axes) | **FIPS PUB 202** (SHA3-256), **NIST Keccak-256**, **BLAKE3**, **FIPS 180-4** (SHA-512) |
| Payload integrity | **FIPS PUB 180-4** (SHA-256 per-chunk + full-file) |
| General compression | **RFC 1951** (DEFLATE), **RFC 1950** (zlib), **RFC 7932** (Brotli) |
| Directory packaging | **PKWARE ZIP** APPNOTE 6.3.x + RFC 1951; **CRC-32** (ISO 3309 / ITU-T V.42) |
| Alternative realizations (`address`) | **RFC 8949** (CBOR), **W3C XML-C14N 1.1**, **ITU-T X.690** (DER), **RFC 2693 / Rivest** (S-expressions), **schema.org**, **in-toto** Statement v1 |
| κ-label composition | UOR **ADR-061** (CS-G2…E8); witness replay via UOR **ADR-060** `certify_from_trace` |
| Timestamps | **ISO 8601** (`manifest.createdAt`) |
| Versioning | **SemVer 2.0.0** |
| Runtime / packaging | **Node.js** ESM+CJS, **npm** |

## 7. Realized extensions <a id="extension"></a>

The forward-direction concepts from the encode≅mine isomorphism (see
[UOR_INTEGRATION](UOR_INTEGRATION.md)) — formerly deferred as **CM-X1** and
**CM-X2** — are now realized and **in scope** as [CM-C13](#cm-c13) (fidelity
commitment, byte-exact / tolerance-0 form) and [CM-C14](#cm-c14) (triadic
coordinates). They are covered by the
[architecture](ARCHITECTURE.md#conceptual-model-realization-traceability) and
[verified](VERIFICATION.md). The only remaining future work is the *lossy*
fidelity case (`tolerance > 0`), which requires a lossy codec this reference
implementation does not provide.
