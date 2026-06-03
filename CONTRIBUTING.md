# Contributing to Open-SHD-CCP

First off, thank you for considering contributing to Open-SHD-CCP! This protocol represents a fundamental shift in how we approach data compression, and we welcome all scientists, mathematicians, and engineers to join us.

## Getting Started

1. Fork the repository.
2. Clone your fork locally.
3. Run `npm install` (once a `package.json` is established) to install dependencies.
4. Verify your local environment by running the CLI codec locally.

## Coding Standards

- **Formatting**: Use 2 spaces for indentation.
- **JavaScript**: Prefer ES6+ syntax (`const`, `let`, arrow functions). Ensure no global scope pollution.
- **Mathematical Accuracy**: When implementing algorithms related to the Seed Hypothesis, document your mathematical proof or refer to `docs/MATHEMATICAL_FOUNDATION.md`.
- **Comments**: Keep comments focused on *why* not *what*. Document all complex bit-manipulation and hex offsets.

## Priorities

We are actively seeking contributions in the following areas (in order of priority):

1. **Python/NumPy Core**: Implementation of the Sanskrit-Architecture, Grassmannian Manifold, Fibonacci-Cubing, and TQF Solver.
2. **Test Suite**: We urgently need unit tests covering the 11 block entropy classification methods and encode/decode round-trips.
3. **Android TFLite NDK**: Porting the generative inference models to run efficiently on mobile.
4. **Documentation**: Expanding formal specifications.

## Review Process

1. Create a descriptive Pull Request against the `main` branch.
2. Ensure you have not broken backward compatibility with the v2 Container Format.
3. A core maintainer will review the code for scientific validity and performance overhead.
4. Once approved, it will be merged into the main line.
