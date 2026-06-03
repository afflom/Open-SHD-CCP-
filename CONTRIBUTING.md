# Contributing to Open-SHD-CCP

Thank you for your interest in contributing to the SHD-CCP project!

## How to Contribute

### Reporting Issues

- Use GitHub Issues
- Include: version, environment, steps to reproduce, expected vs actual behavior
- For security issues: email security@shd-ccp.dev (do not open public issue)

### Suggesting Features

- Open a GitHub Discussion first
- Describe the use case and proposed solution
- Reference scientific papers if applicable

### Code Contributions

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes
4. Add tests if applicable
5. Update documentation
6. Submit a pull request

## Development Setup

```bash
git clone https://github.com/loslos321-lab/Open-SHD-CCP-.git
cd Open-SHD-CCP-
npm install
```

## Coding Standards

### JavaScript

- ES6+ syntax
- 2-space indentation
- Semicolons required
- JSDoc comments for public APIs

### HTML/CSS

- Semantic HTML5
- CSS custom properties for theming
- Mobile-first responsive design

### Documentation

- Markdown for all docs
- Code blocks with language tags
- ASCII diagrams preferred over images

## Priority Areas

### High Priority

1. **Test Suite**
   - Unit tests for encode/decode round-trip
   - Block classification accuracy tests
   - Checksum validation tests
   - Performance regression tests

2. **Python Core**
   - NumPy implementation of parametric model
   - Grassmannian Manifold operations
   - Fibonacci-Cubing algorithm
   - TQF (Temporal Quantum Fibonacci) Solver

### Medium Priority

3. **Documentation**
   - Formal protocol specification (IETF-style)
   - Mathematical proofs
   - Benchmark reports with reproducible results
   - API documentation

4. **Android Support**
   - TFLite NDK builds
   - Mobile-optimized codecs
   - Touch interface for 3D simulator

### Low Priority

5. **WebAssembly**
   - Browser-side decoding
   - Performance-critical paths

6. **P2P Protocol**
   - Distributed container sharing
   - Content-addressed storage

## Review Process

1. All PRs require at least one review
2. CI must pass (when implemented)
3. Documentation must be updated
4. Commit messages should reference issues

## Code of Conduct

- Be respectful and constructive
- Focus on ideas, not individuals
- Assume good intent
- Help newcomers learn

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
