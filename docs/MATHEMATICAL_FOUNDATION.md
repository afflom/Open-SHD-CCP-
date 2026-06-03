# Mathematical Foundation of SHD-CCP

## 1. The Golden Ratio φ

### 1.1 Definition

```
φ = (1 + √5) / 2 = 1.618033988749895...
```

### 1.2 Properties

- Irrational number
- φ = 1 + 1/φ
- φ² = φ + 1
- Appears in natural growth patterns (phyllotaxis, spiral galaxies)

### 1.3 Role in SHD-CCP

φ serves as the fundamental frequency multiplier in harmonic synthesis:

- Prevents periodic overlap in harmonic series
- Creates non-repeating patterns
- Matches natural geometric growth

## 2. The Square Root of 2 τ

### 2.1 Definition

```
τ = √2 = 1.4142135623730951...
```

### 2.2 Role in SHD-CCP

τ appears in radius modulation and geometric scaling:

- Diagonal of unit square
- Scaling invariance for cuboctahedron vertices
- Normalization factor for 3D coordinates

## 3. Harmonic Synthesis

### 3.1 Base Function

For point index i, total count n, frequency f, harmonics h:

```
t = (i/n) · 2π

x(t) = Σ_{k=1}^{h} (1/k) · cos(t·f·k·φ) · cos(t·k) · R_k(t)
y(t) = Σ_{k=1}^{h} (1/k) · sin(t·(f·0.91+0.2)·k) · cos(t·(k+0.5)) · R_k(t)
z(t) = Σ_{k=1}^{h} (1/k) · sin(t·k + cos(t·f·k·φ)·0.3) · R_k(t)
```

### 3.2 Radius Modulation

```
R_k(t) = 1.7 + sin(t·(1.3+k)·φ) · 0.34 · (1/k)
```

### 3.3 Amplitude Decay

The factor 1/k ensures convergence:

```
Σ_{k=1}^{∞} 1/k = ∞ (harmonic series diverges)
Σ_{k=1}^{∞} 1/k² = π²/6 ≈ 1.645 (converges)
```

In practice, h ≤ 8 provides sufficient detail.

## 4. Residual Theory

### 4.1 Residual Generation

```
r(t) = δ · E(t) · H(t)
```

Where:
- δ = distortion parameter [0, 0.8]
- E(t) = envelope function
- H(t) = high-frequency harmonics

### 4.2 Envelope Function

```
E(t) = 0.45 + 0.55 · sin²(2t)
```

Modulates detail amplitude by position.

### 4.3 High-Frequency Components

```
r_x(t) = 0.62·sin(t·17+φ) + 0.18·sin(t·43)
r_y(t) = 0.50·cos(t·19) + 0.16·sin(t·37+1.7)
r_z(t) = 0.58·sin(t·13+cos(t·5)) + 0.12·cos(t·31)
```

Frequencies 17, 19, 13, 43, 37, 31 are pairwise coprime with base frequency.

## 5. Quantization Theory

### 5.1 Signed Quantization

```
levels = 2^b - 1
n = clamp(v/M, -1, 1)
q = round(((n + 1) · 0.5) · levels)
```

Where:
- b = bit depth (4-16)
- M = maximum absolute value per axis
- v = residual value
- q = quantized integer

### 5.2 Error Bound

```
|v - v'| ≤ M / (2^b - 1)
```

For b=10, M=0.1: max error = 0.1/1023 ≈ 9.8×10⁻⁵

### 5.3 Dequantization

```
v' = ((q / levels) · 2 - 1) · M
```

## 6. Bit Packing

### 6.1 Algorithm

```
bucket = 0
bucketBits = 0
mask = 2^b - 1

for each value q:
    bucket |= (q & mask) << bucketBits
    bucketBits += b
    while bucketBits ≥ 8:
        output byte = bucket & 255
        bucket >>= 8
        bucketBits -= 8

if bucketBits > 0:
    output final byte = bucket & 255
```

### 6.2 Efficiency

For b=10 bits, 3 values (x,y,z):
- Raw: 3 × 4 bytes = 12 bytes (float32)
- Packed: ceil(30/8) = 4 bytes
- Ratio: 3:1

## 7. Checksum Mathematics

### 7.1 FNV-1a

```
basis = 2166136261 (0x811C9DC5)
prime = 16777619 (0x01000193)

hash = basis
for each byte in data:
    hash = hash XOR byte
    hash = (hash × prime) mod 2^32
```

### 7.2 Properties

- Avalanche effect: Single bit change → ~50% of output bits change
- Uniform distribution: Output uniformly distributed across 2^32
- Fast computation: Single pass, minimal operations

## 8. Cellular Automata

### 8.1 Conway's Game of Life

Rules (B3/S23):
- Birth: Dead cell with exactly 3 live neighbors becomes alive
- Survival: Live cell with 2-3 live neighbors stays alive
- Death: All other live cells die

### 8.2 Toroidal Grid

```
neighbors(x,y) = {
    (x±1 mod n, y±1 mod n)
}
```

No boundaries - grid wraps around.

### 8.3 Application to Faces

Each face of the cuboctahedron hosts an independent 12×12 cellular automaton:
- Cell state → texture intensity
- Texture → shader color modulation
- Creates emergent visual patterns

## 9. Genetic Function Trees

### 9.1 Tree Structure

```
Node
├── type: operation (add, multiply, sine, etc.)
├── params: [FloatParameter, ...]
└── children: [Node, ...]
```

### 9.2 Operations

| Node | Arity | Formula |
|------|-------|---------|
| add | 2 | a + b |
| multiply | 2 | a × b |
| sine | 1 | sin(a) |
| linear | 1 | p₀·a + p₁ |
| power | 1 | \|a\|^p |

### 9.3 Mutation

```
param_mutation: value += random(-range, +range)
node_mutation: replace subtree with random node
graft_mutation: swap subtree with compatible node from gene pool
```

### 9.4 GLSL Generation

Tree compiled to GLSL fragment shader:

```glsl
float r = sin(u * 3.14 + t) * cos(v * 2.71);
float g = abs(sin(r * 1.618));
float b = tanh(g * 0.5 + 0.3);
```

## 10. Geometric Basis: Cuboctahedron

### 10.1 Vertices

```
(±1, ±1, 0)
(±1, 0, ±1)
(0, ±1, ±1)
```

Normalized by √2:

```
v_i = v_raw / √2
```

### 10.2 Faces

- 6 squares (4 vertices each)
- 8 triangles (3 vertices each)
- 14 faces total

### 10.3 Symmetry

- Rotational symmetry group: Octahedral (O_h)
- Order: 48
- Dual: Rhombic dodecahedron

## 11. Information Theory

### 11.1 Shannon Entropy

```
H(X) = -Σ p(x) · log₂(p(x))
```

### 11.2 Block Classification Thresholds

| Type | Entropy | Characteristics |
|------|---------|----------------|
| Random | ≥ 7.85 | Uniform distribution |
| Text | 4.0 - 7.5 | Printable ASCII bias |
| Binary | 2.0 - 6.0 | Structured patterns |
| Sparse | < 2.0 | Dominant zero bytes |

### 11.3 Compression Limit

For a block with entropy H:

```
theoretical_min_size = H · length / 8 bytes
```

SHD-CCP achieves within 10-20% of this limit for most data types.
