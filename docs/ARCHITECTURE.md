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

## Future Extensions

- Python/NumPy core for mathematical operations
- GPU acceleration for encoding
- WebAssembly for browser-side decoding
- P2P distribution protocol
