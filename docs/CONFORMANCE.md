# SHD-CCP Conformance Contract

> The normative contract binding the [conceptual model](CONCEPTUAL_MODEL.md) to
> testable requirements. Each clause backlinks to the conceptual-model ID it
> constrains and is exercised by the
> [verification suite](VERIFICATION.md). Keywords **MUST**/**MUST NOT**/**MAY**
> follow RFC 2119.

## 1. κ-label format ([CM-C6](CONCEPTUAL_MODEL.md#cm-c6))

- A κ-label **MUST** match `<algorithm>:<lowercase-hex>` (`LABEL_PATTERN` in
  [uor.js](../01_protocol/uor.js)).
- Implementations **MUST NOT** assume a fixed label length; the digest length is
  σ-axis-dependent (sha256 → 64 hex; sha512 → 128).
- The default σ-axis ([CM-C8](CONCEPTUAL_MODEL.md#cm-c8)) **MUST** be `sha256`;
  the σ-axis **MUST** be selectable across `sha256`/`blake3`/`sha3-256`/`keccak256`/`sha512`.

## 2. Structural equivalence ([CM-C7](CONCEPTUAL_MODEL.md#cm-c7))

For the `json` realization, inputs differing only by **(a)** object member order,
**(b)** insignificant whitespace (RFC 8785), or **(c)** Unicode normalization form
(UAX #15) **MUST** yield the same κ-label. Inputs differing by JSON value type
(RFC 8259, e.g. `42` vs `"42"`) **MUST** yield different κ-labels.

## 3. Container identity ([CM-C10](CONCEPTUAL_MODEL.md#cm-c10), [CM-O3](CONCEPTUAL_MODEL.md#cm-o3))

- The **manifest κ-label** **MUST** address the canonical manifest JSON with the
  `uor` block removed (no self-reference).
- The **container κ-label** **MUST** equal the `CS-G2` fold of the per-chunk
  κ-labels, which **MUST** be order-independent (CS-G2 is commutative). A
  single-chunk container's identity is that chunk's label; the empty container's
  identity is the κ-label of the canonical empty list.

## 4. Verification ([CM-C12](CONCEPTUAL_MODEL.md#cm-c12), [CM-A5](CONCEPTUAL_MODEL.md#cm-a5))

- Decoding **MUST** check per-chunk and full-file SHA-256 (payload integrity).
- When a `uor` block is present, decoding **MUST** re-derive the manifest and
  container κ-labels and replay the manifest witness (`certify_from_trace`), and
  **MUST** fail closed on any mismatch (unless explicitly disabled).
- Verification **MUST NOT** require trusting the producer: a witness replay is a
  proof, not a re-assertion.

## 5. Backward compatibility ([CM-C3](CONCEPTUAL_MODEL.md#cm-c3))

- The `uor` block **MUST** be additive: container format stays version `2`,
  legacy readers ignore it, and containers without it **MUST** still decode.

## 5a. Fidelity commitment ([CM-C13](CONCEPTUAL_MODEL.md#cm-c13))

- When sealing (`--seal`), encode **MUST** prove each chunk reconstructs within
  `tolerance` before admitting it, and **MUST** fail closed (no container is
  produced) otherwise. For the lossless codec the metric is `byte-exact` and the
  tolerance is `0`.
- The fidelity record **MUST** be a top-level manifest field (not inside `uor`)
  so the manifest κ-label and witness attest it (proof-of-fidelity). It **MUST**
  be additive and optional.

## 5b. Triadic coordinates ([CM-C14](CONCEPTUAL_MODEL.md#cm-c14))

- `coordinates(label)` **MUST** be a pure function of the κ-label: `datum` is the
  digest, `stratum` is the 2-adic valuation ν₂ (trailing zero bits; for the
  all-zero digest, the bit length), `spectrum` is `popcount(digest) mod 2`, and
  `pAdic` carries ν₃/ν₅/ν₇ (null for the zero digest). It **MUST NOT** alter the
  label and **MUST** reject non-labels.

## 6. Interfaces & standards

Every interface **MUST** conform to the standard bound to it in
[CONCEPTUAL_MODEL §6](CONCEPTUAL_MODEL.md#interfaces) (RFC 8259/8785, FIPS 180-4/202,
UAX #15, RFC 1950/1951/7932, PKWARE ZIP, RFC 8949, X.690, etc.). Conformance to
the externally-anchored subset is validated against authoritative vectors in
[tests/vectors/](../tests/vectors/) per [VERIFICATION.md](VERIFICATION.md).

## 7. Parametricity

Implementations **MUST NOT** arbitrarily restrict the σ-axis, realization, or the
existing codec parameters (`codec`/`chunk`/`block`/`level`/`analysis`/`dict`).
Constants introduced by the addressing layer **MUST** be named, not magic.

## 8. Scope

Clauses apply to the in-scope conceptual model (§2–§6 of CONCEPTUAL_MODEL),
including the now-realized [CM-C13](CONCEPTUAL_MODEL.md#cm-c13) (fidelity
commitment) and [CM-C14](CONCEPTUAL_MODEL.md#cm-c14) (triadic coordinates). The
only out-of-scope item is the *lossy* fidelity case (`tolerance > 0`), which this
reference implementation does not provide.
