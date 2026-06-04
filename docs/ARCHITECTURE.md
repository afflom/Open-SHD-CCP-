# SHD-CCP System Architecture

## Overview

SHD-CCP is a layered protocol stack for geometric data compression and visualization. The architecture separates concerns into five distinct layers:

```
┌─────────────────────────────────────────┐
│  Layer 5: Interface (Web UI)            │
│  index.html, v2_container_gui.html      │
├─────────────────────────────────────────┤
│  Layer 4: Visualization (3D Engine)       │
│  simulator.html, Three.js, GLSL shaders │
├─────────────────────────────────────────┤
│  Layer 3: Codec (Encode/Decode)           │
│  v2_hybrid_codec.html                   │
├─────────────────────────────────────────┤
│  Layer 2: Protocol (Container)            │
│  shdccp.js, .shdccp format              │
├─────────────────────────────────────────┤
│  Layer 1: Data (Input/Output)             │
│  Files, directories, point clouds       │
└─────────────────────────────────────────┘
```

## Layer 1: Data Layer

**Responsibility**: Raw data ingestion and output

**Supported formats**:
- Binary files (.bin)
- Text files (.txt, .log, .json)
- Image files (.bmp)
- Audio files (.wav)
- Directories (auto-zipped)

**Key concept**: The Seed Hypothesis - data is not stored as-is but decomposed into a generative model plus residuals.

## Layer 2: Protocol Layer

**Responsibility**: Container format, compression, integrity

**Components**:
- `shdccp.js`: Main CLI tool
- `shdccp_gui.js`: Web server for GUI access

**Container structure**:
```
[Magic: "SHDCCP2\n"]
[Chunk 0: compressed data]
[Chunk 1: compressed data]
...
[Chunk N-1: compressed data]
[Manifest: JSON metadata]
[Manifest length: uint32 LE]
[Footer: "CCPEND2\n"]
```

**Integrity mechanisms**:
- Per-chunk SHA-256
- Full-file SHA-256
- FNV-1a checksum for residual payload

## Layer 3: Codec Layer

**Responsibility**: Parametric modeling and residual quantization

**Algorithm**:
1. Generate parametric model using harmonic synthesis
2. Calculate residuals (difference between model and actual data)
3. Quantize residuals with adaptive bit-depth
4. Pack into RGBA tiles

**Parameters**:
- Point count: 64 - 8192
- Frequency: 0.5 - 12.0
- Harmonics: 1 - 8
- Residual bits: 4 - 16
- Tile size: 64×64, 128×128, 256×256

## Layer 4: Visualization Layer

**Responsibility**: 3D rendering and simulation

**Components**:
- `cuboctahedron.js`: Geometric basis (12 vertices, 14 faces)
- `face.js`: Per-face rendering with shaders
- `shell.js`: Multi-layer shell management
- `cells.js`: Cellular automata (Conway's Game of Life)
- `genes.js`: Genetic algorithm for shader evolution
- `function_trees.js`: TreeFunction class for GLSL generation

**Rendering pipeline**:
1. Generate geometry from parametric model
2. Apply cellular automata textures
3. Evaluate genetic function trees for color
4. Apply Lambertian lighting
5. Output to WebGL canvas

## Layer 5: Interface Layer

**Responsibility**: User interaction and control

**Components**:
- `index.html`: Project hub and navigation
- `v2_container_gui.html`: Container operations (encode/decode/info)

## Data Flow

```
Input File → Analysis → Block Classification → Codec Selection → Compression → Container
                                                                              ↓
Output File ← Verification ← Decompression ← Codec Selection ← Block Classification ← Container
```

## Component Interaction

```
shdccp.js (CLI)
    ├── calls → encode/decode functions
    ├── reads/writes → .shdccp files
    └── serves → shdccp_gui.js (web)

v2_hybrid_codec.html (Browser)
    ├── uses → parametric model (JS)
    ├── renders → Canvas 2D
    └── exports → JSON packages

simulator.html (Browser)
    ├── loads → Three.js
    ├── imports → cuboctahedron.js, face.js, shell.js
    ├── runs → cells.js (automata)
    └── evolves → genes.js, function_trees.js
```

## Security Considerations

- File paths are sanitized to prevent directory traversal
- ZIP extraction validates paths (no `..` allowed)
- Checksums prevent tampering
- No execution of compressed data

## Performance Characteristics

| Operation | Throughput | Latency |
|-----------|-----------|---------|
| Encode | 50-200 MB/s | Data-dependent |
| Decode | 100-500 MB/s | <5ms per chunk |
| 3D render | 60 FPS | GPU-dependent |
| Block classification | ~1ms per 64KB | CPU-bound |

## Conceptual Model Realization (Traceability) <a id="conceptual-model-realization-traceability"></a>

> Phase 2 of the V&V chain. The layered view above is the *system* architecture;
> this section defines the architecture that realizes the
> [conceptual model](CONCEPTUAL_MODEL.md), backlinked to its `CM-*` IDs so
> coverage is checkable. [VERIFICATION.md](VERIFICATION.md) then backlinks the
> implementation and external validators to these `AR-*` components.

### Architecture components

Each component lists the conceptual-model IDs it realizes and the implementing
symbols.

| ID | Component | Implements (CM) | Implementation |
|----|-----------|-----------------|----------------|
| <a id="ar-1"></a>**AR-1** | CLI dispatch & arg model | [CM-A1](CONCEPTUAL_MODEL.md#cm-a1), [CM-I1](CONCEPTUAL_MODEL.md#cm-i1)–[CM-I5](CONCEPTUAL_MODEL.md#cm-i5) | [`main`/`parseArgs`/`usage`](../01_protocol/shdccp.js) |
| <a id="ar-2"></a>**AR-2** | Encoder | [CM-A2](CONCEPTUAL_MODEL.md#cm-a2), [CM-C2](CONCEPTUAL_MODEL.md#cm-c2), [CM-C4](CONCEPTUAL_MODEL.md#cm-c4) | [`encodeInput`/`encodeFile`/`compressChunk`/`bestShdBlock`/`classifyBlock`](../01_protocol/shdccp.js) |
| <a id="ar-3"></a>**AR-3** | Decoder | [CM-A3](CONCEPTUAL_MODEL.md#cm-a3), [CM-O7](CONCEPTUAL_MODEL.md#cm-o7) | [`decodeFile`/`decompressChunk`/`readManifest`](../01_protocol/shdccp.js) |
| <a id="ar-4"></a>**AR-4** | Addressing adapter | [CM-A6](CONCEPTUAL_MODEL.md#cm-a6), [CM-C6](CONCEPTUAL_MODEL.md#cm-c6), [CM-C7](CONCEPTUAL_MODEL.md#cm-c7), [CM-C8](CONCEPTUAL_MODEL.md#cm-c8), [CM-C9](CONCEPTUAL_MODEL.md#cm-c9) | [`address`/`addressManifest`/`addressChunk`/`resolveAlgo`/`resolveRealization`](../01_protocol/uor.js) |
| <a id="ar-5"></a>**AR-5** | Composition | [CM-C10](CONCEPTUAL_MODEL.md#cm-c10), [CM-O3](CONCEPTUAL_MODEL.md#cm-o3) | [`composeContainer`/`buildContainerUor`](../01_protocol/uor.js) (`kappa.composeG2`) |
| <a id="ar-6"></a>**AR-6** | Witness & verification | [CM-A5](CONCEPTUAL_MODEL.md#cm-a5), [CM-A7](CONCEPTUAL_MODEL.md#cm-a7), [CM-C11](CONCEPTUAL_MODEL.md#cm-c11), [CM-C12](CONCEPTUAL_MODEL.md#cm-c12), [CM-O5](CONCEPTUAL_MODEL.md#cm-o5), [CM-O6](CONCEPTUAL_MODEL.md#cm-o6) | [`verifyContainer`](../01_protocol/uor.js) (`Grounded.verify`), [`verifyContainerFile`](../01_protocol/shdccp.js) |
| <a id="ar-7"></a>**AR-7** | Payload digest integrity | [CM-C12](CONCEPTUAL_MODEL.md#cm-c12) | per-chunk + full-file SHA-256 in [`encodeFile`/`decodeFile`](../01_protocol/shdccp.js) |
| <a id="ar-8"></a>**AR-8** | Container & manifest format | [CM-C3](CONCEPTUAL_MODEL.md#cm-c3), [CM-C5](CONCEPTUAL_MODEL.md#cm-c5), [CM-O1](CONCEPTUAL_MODEL.md#cm-o1), [CM-O2](CONCEPTUAL_MODEL.md#cm-o2) | `FILE_MAGIC`/manifest schema/`uor` block in [`shdccp.js`](../01_protocol/shdccp.js); [PROTOCOL_SPEC](PROTOCOL_SPEC.md) |
| <a id="ar-9"></a>**AR-9** | Addresser command | [CM-A4](CONCEPTUAL_MODEL.md#cm-a4), [CM-O4](CONCEPTUAL_MODEL.md#cm-o4) | [`addressFile`](../01_protocol/shdccp.js), [`realizationForExtension`](../01_protocol/uor.js) |
| <a id="ar-10"></a>**AR-10** | V&V gate | [CM-A8](CONCEPTUAL_MODEL.md#cm-a8) | [`tests/`](../tests/), [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) |
| <a id="ar-11"></a>**AR-11** | Object ingestion | [CM-C1](CONCEPTUAL_MODEL.md#cm-c1) | file/dir stat + [`zipDirectory`](../01_protocol/shdccp.js) (directory → ZIP) |
| <a id="ar-12"></a>**AR-12** | Fidelity seal | [CM-C13](CONCEPTUAL_MODEL.md#cm-c13), [CM-I6](CONCEPTUAL_MODEL.md#cm-i6), [CM-O8](CONCEPTUAL_MODEL.md#cm-o8) | fail-closed `--seal` loop + `manifest.fidelity` in [`encodeFile`](../01_protocol/shdccp.js) |
| <a id="ar-13"></a>**AR-13** | Triadic coordinates | [CM-C14](CONCEPTUAL_MODEL.md#cm-c14), [CM-O9](CONCEPTUAL_MODEL.md#cm-o9) | [`coordinates`](../01_protocol/uor.js); `coords`/`printCoordinates` in [`shdccp.js`](../01_protocol/shdccp.js) |

### Coverage matrix (every in-scope CM-ID → component)

Concepts C1–C14, inputs I1–I6, outputs O1–O9, actors A1–A8 — all map to ≥1 `AR-*`:

| CM | → AR | CM | → AR |
|----|------|----|------|
| C1 | AR-11 | I1 | AR-1, AR-11 |
| C2 | AR-2 | I2 | AR-1, AR-2 |
| C3 | AR-8 | I3 | AR-1, AR-4 |
| C4 | AR-2, AR-3 | I4 | AR-1, AR-4, AR-9 |
| C5 | AR-8 | I5 | AR-1 |
| C6 | AR-4 | I6 | AR-1, AR-12 |
| C7 | AR-4 | O1 | AR-8 |
| C8 | AR-4 | O2 | AR-4, AR-8 |
| C9 | AR-4, AR-9 | O3 | AR-5 |
| C10 | AR-5 | O4 | AR-9 |
| C11 | AR-6 | O5 | AR-6 |
| C12 | AR-6, AR-7 | O6 | AR-6 |
| C13 | AR-12 | O7 | AR-3 |
| C14 | AR-13 | O8 | AR-12 |
| A1 | AR-1 | O9 | AR-13 |
| A2 | AR-2 | A5 | AR-6 |
| A3 | AR-3 | A6 | AR-4 |
| A4 | AR-9 | A7 | AR-6 |
| A8 | AR-10 | | |

**Result:** 37/37 in-scope conceptual-model IDs are realized (concepts C1–C14,
inputs I1–I6, outputs O1–O9, actors A1–A8). The previously-deferred CM-X1/CM-X2
are now realized as [CM-C13](CONCEPTUAL_MODEL.md#cm-c13)/[CM-C14](CONCEPTUAL_MODEL.md#cm-c14).

## Future Extensions

- Lossy fidelity (`tolerance > 0`) — requires a lossy codec this reference impl does not provide
- GPU acceleration for encoding
- WebAssembly for browser-side decoding
- P2P distribution protocol
