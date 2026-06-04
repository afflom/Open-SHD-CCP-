# External validation vectors

Phase 3 of the V&V chain. These are **external, authoritative** test vectors —
published by standards bodies and the UOR substrate, not invented here — used by
[`tests/conformance.test.js`](../conformance.test.js) to validate the
implementation against references outside this repository.

| File | Standard / authority | Validates |
|------|----------------------|-----------|
| [sha256-fips180-4.json](sha256-fips180-4.json) | NIST FIPS PUB 180-4 (SHA-256) | default σ-axis + payload digest (CM-C8, CM-C12) |
| [uor-addr-golden.json](uor-addr-golden.json) | `@uor-foundation/uor-addr` published golden | κ-label cross-implementation witness (CM-C6, CM-C7) |
| [jcs-rfc8785.json](jcs-rfc8785.json) | IETF RFC 8785 (JCS) + RFC 8259 | structural equivalence + type distinction (CM-C7) |
| [unicode-nfc-uax15.json](unicode-nfc-uax15.json) | Unicode UAX #15 (NFC) | Unicode-normalization equivalence (CM-C7) |

Each file records its `source` and `url` for provenance, and a `validates` field
backlinking to the [conceptual model](../../docs/CONCEPTUAL_MODEL.md) and
[architecture](../../docs/ARCHITECTURE.md#conceptual-model-realization-traceability).

Values were reproduced against the installed substrate and Node's `crypto` before
being recorded; the conformance suite re-checks them on every run.
