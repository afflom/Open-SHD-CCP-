# Changelog

All notable changes to the Open-SHD-CCP project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-06-04

### Added

- **prism/UOR integration** via `@uor-foundation/uor-addr` — the JS surface of the
  UOR/prism stack (see [docs/UOR_INTEGRATION.md](docs/UOR_INTEGRATION.md))
- `01_protocol/uor.js` — the single addressing/composition/verification seam
  (CommonJS → ESM bridge via memoized dynamic `import()`)
- Additive `uor` block in the manifest: a manifest κ-label plus a container κ-label
  formed by the commutative `CS-G2` composition of per-chunk κ-labels
  (backward-compatible; container stays v2)
- Verification on `decode` replays the manifest's prism witness
  (`certify_from_trace`) alongside the existing per-chunk + full-file SHA-256
- New CLI verbs: `address` (κ-label any file, with optional `--witness`) and
  `verify` (re-derive κ-labels + re-check all digests)
- Parametric σ-axis via `--algo` (`sha256`/`blake3`/`sha3-256`/`keccak256`/`sha512`)
  and realization via `--realize`; opt-outs `--no-uor`, `--no-uor-verify`
- `package.json` (project is now an installable npm package, Node ≥20)
- Test suite (`tests/`, `node:test`): round-trip, classification, and UOR
  addressing/verification — addresses the prior "minimal test coverage" gap
- GitHub Actions CI / V&V gate (`.github/workflows/ci.yml`): tests + an
  encode → verify → decode round-trip with tamper detection
- `benchmark` CLI command is now reachable (was previously unwired)
- **V&V framework** (UOR-style traceability chain):
  - [docs/CONCEPTUAL_MODEL.md](docs/CONCEPTUAL_MODEL.md) — concepts/inputs/outputs/actors
    (`CM-*` IDs) and the standards each interface leverages
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — "Conceptual Model Realization"
    section with `AR-*` components backlinked to `CM-*` and a 32/32 coverage matrix
  - [docs/CONFORMANCE.md](docs/CONFORMANCE.md) — normative RFC-2119 contract
  - [docs/VERIFICATION.md](docs/VERIFICATION.md) — bidirectional traceability
    (architecture → implementation → validator → external authority → CM)
  - [tests/vectors/](tests/vectors/) — imported external vectors (NIST FIPS 180-4,
    IETF RFC 8785/8259, Unicode UAX #15, uor-addr golden) with provenance
  - [tests/conformance.test.js](tests/conformance.test.js) — validates the
    implementation against those vectors and by prism witnesses (`certify_from_trace`)

### Changed

- `01_protocol/shdccp.js` now exports a library surface (codec usable/testable
  without spawning the CLI); `main()` runs only when invoked directly

### Added — realized rebase extensions (CM-X1, CM-X2)

- **Fidelity commitment** (CM-C13): `encode --seal` is fail-closed — it proves
  every chunk reconstructs byte-exact before admitting it, and records a witnessed
  `manifest.fidelity` (`{metric, tolerance, error, verified}`). The manifest
  witness becomes a **proof-of-fidelity** (the encode≅mine pattern). `verify`/`info`
  report it. Spec: PROTOCOL_SPEC §4.5.
- **Triadic coordinates** (CM-C14): `uor.coordinates(label)` → `{datum, stratum
  (ν₂), spectrum (Walsh–Hadamard parity), pAdic (ν₃/ν₅/ν₇)}`; new `coords`
  command; shown in `address`/`info`.
- **Formal spec**: PROTOCOL_SPEC.md promoted to normative (RFC 2119 language,
  ABNF container grammar, normative `uor`/`fidelity` blocks, §9 conformance).
- V&V chain updated end-to-end: CM-X1/CM-X2 moved in-scope as CM-C13/CM-C14
  (37/37 coverage), new `tests/extensions.test.js`, traceability rows AR-12/AR-13.

### Fixed / Completed (no remaining stubs or placeholders)

- **GUI server** now exposes the full command set: added `/api/address` and
  `/api/verify` endpoints plus **Address** and **Verify** UI tabs, and σ-axis /
  `--no-uor` options on Encode (previously only encode/decode/info)
- **Dockerfile** repaired for the integration: copies `package.json` + runs
  `npm install` (pulls `@uor-foundation/uor-addr`), copies `01_protocol/` incl.
  `uor.js`, and uses correct paths (previously missing deps and `uor.js`)
- **Terraform** (`main.tf`, `v2_main.tf`): the Cloud Run image is now a
  parametric `container_image` variable instead of a hardcoded placeholder
- **deploy.ps1**: `-ProjectId` parameter (env / `gcloud` fallback) replaces the
  `YOUR_PROJECT_ID` placeholder; wires the pushed image into `terraform apply`
- **05_examples/**: created the directory the README referenced — a real,
  verifiable `seed-sample.shdccp` + source + README (was missing)
- **LICENSE**: added the MIT license file the README/package referenced
- Docs corrected: GUI port (`8787`, served at `/`) and the full command list in
  `SHDCCP_CLI.md`

## [1.0.0] - 2026-06-03

### Added

- Initial public release
- JavaScript/Node.js reference implementation
- SHD-CCP v2 container format
- 11 compression methods (STORE, DEFLATE, BROTLI, XOR1, DELTA1, DELTA4, RLE, SPARSE_ZERO, SHUFFLE2/4/8, DICT)
- Block-based entropy classification
- SHA-256 per-chunk verification
- FNV-1a checksum algorithm
- Hybrid codec with parametric modeling
- Adaptive residual quantization (4-16 bits)
- RGBA tile packing for GPU storage
- 3D Cuboctahedron simulator (Three.js)
- Cellular automata on faces (Conway's Game of Life)
- Genetic function trees for procedural shaders
- Web GUI for container operations
- CLI tool with encode/decode/info/benchmark commands
- Docker support
- Terraform infrastructure templates
- MIT License

### Known Issues

- No Python/NumPy core engine (planned for v2.0)
- No Android TFLite NDK support (planned for v2.1)
- Minimal test coverage
- No formal protocol specification document

## [Unreleased]

### Planned

- Python/NumPy core engine
- Formal IETF-style protocol specification
- Android TFLite NDK builds
- WebAssembly decoding
- P2P distribution protocol
- Surface κ-labels in the browser GUIs (uor-addr is browser-ESM)
