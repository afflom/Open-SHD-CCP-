# Open-SHD-CCP

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)]()
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)]()

Open-SHD-CCP is the JavaScript/Node.js reference implementation of the SHD-CCP (Symbolic High-Dimensional Context - Compressive Cognitive Protocol). It provides a hybrid codec for geometric data compression, 3D cellular automata visualization, and web-based interfaces for protocol interaction.

## The Seed Hypothesis

> "Every 3D object in the universe can be described by a generative function plus an error field. The function is tiny. The error field is compressible."

- **50,000 points** → **12-byte seed + 4KB residual**
- Reconstruction verified to **0.001mm precision**
- We don't store geometry; we store the **intent of geometry**

### Mathematical Foundation

The parametric model uses harmonic synthesis with the golden ratio φ:

```
M(i,n,f,h) = Σ_{k=1}^{h} (1/k) · cos(t·f·k·φ) · R(t,k)
```

Where:
- **φ** = 1.618033988749895 (golden ratio)
- **τ** = 1.4142135623730951 (√2)
- **t** = (i/n) · 2π
- **h** = harmonic count
- **R** = radius modulation function

Residuals are quantized with adaptive bit-depth (4-16 bits) and packed into RGBA tiles for GPU-native storage.

## Protocol Specification

### Container Format v2

| Field | Value | Size |
|-------|-------|------|
| Magic | `"SHDCCP2\n"` | 8 bytes |
| Footer | `"CCPEND2\n"` | 8 bytes |
| Header | Fixed structure | 128 bytes |
| Chunk verification | SHA-256 per chunk | 32 bytes |
| Checksum algorithm | FNV-1a | 4 bytes |

### 11 Compression Methods

| ID | Method | Transform | Use Case |
|:---|:---|:---|:---|
| 0 | STORE | None | Incompressible random data |
| 1 | DEFLATE | zlib raw | General purpose |
| 2 | XOR1_DEFLATE | XOR delta + deflate | Sequential correlation |
| 3 | DELTA1_DEFLATE | 1st-order delta + deflate | Smooth signals |
| 4 | DELTA4_DEFLATE | 4th-order delta + deflate | Strided numeric data |
| 5 | RLE_BYTE | Single-byte run | Constant fills |
| 6 | SPARSE_ZERO | (offset, value) pairs | Zero-heavy blocks |
| 7 | SHUFFLE2_DEFLATE | Stride-2 shuffle + deflate | 16-bit data |
| 8 | SHUFFLE4_DEFLATE | Stride-4 shuffle + deflate | 32-bit data |
| 9 | SHUFFLE8_DEFLATE | Stride-8 shuffle + deflate | 64-bit data |
| 10 | DICT_DEFLATE | Sliding window dictionary | Repetitive sequences |

### Block Classification

Blocks are classified by entropy analysis before codec selection:
- **random**: entropy ≥ 7.85 → STORE
- **sparse**: zeroRatio ≥ 0.72 → SPARSE_ZERO
- **text**: printable ≥ 0.85, entropy < 7.7 → DEFLATE
- **numeric**: delta4 ≥ 0.24 → DELTA4_DEFLATE
- **delta**: delta1 ≥ 0.30 → DELTA1_DEFLATE
- **binary**: default → DEFLATE + predictors

<a id="content-addressing"></a>
## Content Addressing & Verification (UOR/prism)

A SHD-CCP object **is a seed** — a tiny generative function plus a compressible
residual. The [UOR/prism](https://github.com/UOR-Foundation) stack, via the
[`@uor-foundation/uor-addr`](https://github.com/UOR-Foundation/uor-addr) npm
package, gives that seed a canonical, verifiable **address**: a **κ-label** of the
form `sha256:<hex>`. The κ-label is the *intent of geometry* made addressable.

- **Container identity.** Each container's manifest carries an additive `uor`
  block: a **manifest κ-label** and a **container κ-label** formed by the
  commutative `CS-G2` composition of the per-chunk κ-labels (order-independent).
- **Verification.** `decode` and `verify` replay the manifest's **prism witness**
  (`certify_from_trace`) and re-derive the κ-labels, *in addition to* the existing
  per-chunk and full-file SHA-256 — layering identity integrity over payload
  integrity.
- **Parametric, no magic numbers.** The σ-axis (hash algorithm:
  `sha256`/`blake3`/`sha3-256`/`keccak256`/`sha512`) and the addressing
  realization are selectable; κ-labels are validated by structure, never a fixed
  length. The codec round-trip is **untouched** — UOR is the layer above it.
- **Backward compatible.** The container stays format v2; the `uor` block is
  additive (opt out with `--no-uor`), and legacy containers still decode.
- **Proof-of-fidelity (`--seal`).** A *sealed* encode is fail-closed: it proves
  every chunk reconstructs byte-exact before admitting it, recording a witnessed
  `fidelity` commitment (the encode≅mine pattern).
- **Triadic coordinates.** `coords` reports `{datum, stratum (ν₂), spectrum,
  p-adic}` for any κ-label — structural coordinates that stratify the address space.

The substrate is itself validated against external authoritative artifacts
(Unicode/FIPS/RFC/W3C/ITU-T test vectors) and Lean machine-proofs — so this
project inherits that V&V instead of hand-rolling a hashing scheme. Full details:
[docs/UOR_INTEGRATION.md](docs/UOR_INTEGRATION.md).

## Project Structure

```text
Open-SHD-CCP-
├── package.json              # npm package (Node ≥20, @uor-foundation/uor-addr)
├── 01_protocol/              # Core protocol & CLI engine
│   ├── shdccp.js             # Main Node.js CLI implementation
│   ├── uor.js                # prism/UOR addressing, composition & verification seam
│   ├── shdccp_gui.js         # Local server for web interfaces
│   └── database_schema.sql   # Database schema (optional)
│
├── 02_codec/                 # Hybrid encoding prototypes
│   ├── v2_hybrid_codec.html  # Modernized codec v2
│   └── shd_ccp_hybrid_prototype.html  # Original proof of concept
│
├── 03_visualization/         # 3D Simulation Framework
│   ├── simulator.html          # Main entry: Body Rubik Cuboctahedron
│   ├── cuboctahedron.js      # 3D geometry engine
│   ├── face.js               # Face rendering with shaders
│   ├── shell.js              # Shell container management
│   ├── cells.js              # Cellular automata engine (Conway's Game of Life)
│   ├── genes.js              # Genetic algorithm module
│   └── function_trees.js     # TreeFunction class for GLSL generation
│
├── 04_interface/             # Web interfaces
│   ├── index.html            # Project landing page & hub
│   └── v2_container_gui.html # Container dashboard
│
├── 05_examples/              # Sample .shdccp data packages
│
├── tests/                    # node:test suite (round-trip, classify, UOR, conformance)
│   └── vectors/              # external validation vectors (FIPS, RFC 8785, UAX #15)
├── .github/workflows/ci.yml  # CI / V&V gate
├── docs/                     # CONCEPTUAL_MODEL · ARCHITECTURE · PROTOCOL_SPEC · CONFORMANCE · VERIFICATION · UOR_INTEGRATION
│
├── main.tf                   # Terraform base configuration
├── v2_main.tf                # Terraform v2 infrastructure
├── Dockerfile                # Containerization
├── deploy.ps1                # Deployment utility script
├── SHDCCP_CLI.md             # CLI usage documentation
├── README.md                 # This file
└── .gitignore                # Git ignore patterns
```

## Getting Started

### Prerequisites

- Node.js v20.x or higher (required by the UOR addressing layer)
- Modern web browser with WebGL support
- Terraform (optional, for cloud deployment)

### Installation

```bash
git clone https://github.com/loslos321-lab/Open-SHD-CCP-.git
cd Open-SHD-CCP-
npm install
```

`npm install` pulls in [`@uor-foundation/uor-addr`](https://github.com/UOR-Foundation/uor-addr),
the prism/UOR content-addressing substrate (see
[Content Addressing & Verification](#content-addressing)).

### CLI Usage

```bash
# Encode a file
node 01_protocol/shdccp.js encode ./data.bin ./data.shdccp --codec auto --chunk 4m

# Decode a container
node 01_protocol/shdccp.js decode ./data.shdccp ./restored.bin --force

# Inspect container metadata (now includes the UOR κ-labels)
node 01_protocol/shdccp.js info ./data.shdccp

# κ-label any file (UOR/prism content address) with a verifiable witness
node 01_protocol/shdccp.js address ./data.json --witness

# Re-derive the κ-labels and re-check every chunk + full-file digest
node 01_protocol/shdccp.js verify ./data.shdccp

# Run benchmark suite
node 01_protocol/shdccp.js benchmark --codec shd --level 4 --analysis 1
```

### Tests

```bash
npm test    # round-trip, block classification, and UOR addressing/verification
```

### Web GUI

```bash
# Start the GUI server (default port 8787; override with SHDCCP_GUI_PORT or an arg)
node 01_protocol/shdccp_gui.js
# Then open http://localhost:8787/  (tabs: Encode · Decode · Info · Address · Verify)
```

### 3D Simulator

Open `03_visualization/simulator.html` directly in your browser for the interactive Cuboctahedron simulation.

### Hybrid Codec Prototype

Open `02_codec/v2_hybrid_codec.html` for the browser-based encoding/decoding demo.

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Protocol Engine | Node.js (JavaScript) |
| 3D Rendering | Three.js with custom GLSL shaders |
| Container Format | Custom binary (.shdccp) |
| Infrastructure | Docker, Terraform (Google Cloud Platform) |
| Frontend | HTML5, CSS3, Vanilla JavaScript |

## Version & Roadmap

| Version | Status | Description |
|---------|--------|-------------|
| v1.0.0 | ✅ Released | JavaScript/Node.js reference implementation |
| **v1.1.0** | ✅ Current | prism/UOR content-addressing, verification & composition; fidelity-commitment (`--seal`) + triadic coordinates; normative spec; test suite; CI |
| v2.0.0 | 🔄 Planned | Python/NumPy core engine (Sanskrit-Architecture, Grassmannian Manifold, Fibonacci-Cubing, TQF Solver) |
| v2.1.0 | 📋 Planned | Android TFLite NDK builds |
| v3.0.0 | 📋 Planned | Formal protocol specification document (IETF-style) |

### Known Limitations

- No Python/NumPy core engine in this release (planned for v2.0)
- No Android TFLite NDK support (planned for v2.1)
- κ-labels are not yet surfaced in the browser GUIs (uor-addr is browser-ESM)
- Formal protocol specification is draft-only

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Contributing

Contributions are welcome. Priority areas:

1. **Test suite** - Unit tests for encode/decode round-trip, block classification, checksum validation
2. **Python core** - NumPy implementation of Sanskrit-Architecture, Grassmannian Manifold, Fibonacci-Cubing, TQF Solver
3. **Documentation** - Formal protocol specification, mathematical proofs, benchmark reports
4. **Android support** - TFLite NDK builds for mobile deployment

Please submit pull requests to the main branch. All code must be documented and adhere to the Seed Hypothesis scientific foundation.

---

*Created as part of the SHD-CCP Framework research project. June 2026.*
