# Changelog

All notable changes to the Open-SHD-CCP project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
- Comprehensive test suite
- Formal IETF-style protocol specification
- Android TFLite NDK builds
- WebAssembly decoding
- P2P distribution protocol
