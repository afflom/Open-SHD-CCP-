# Open-SHD-CCP System Architecture

The Open-SHD-CCP framework is designed across a 5-layer system architecture, separating cryptographic operations, compression logic, geometric simulation, and user interfaces into distinct, loosely-coupled components.

## 5-Layer Architecture Diagram

```text
+-------------------------------------------------------------+
|                     Layer 5: Interface                      |
|  [ Web GUI (index.html) ]   [ CLI Client (shdccp.js) ]      |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|                   Layer 4: Application                      |
|  [ 3D Simulator (WebGL) ]   [ Codec Demonstrator (HTML) ]   |
|  (Cuboctahedron, Trees)     (shd_ccp_hybrid_prototype)      |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|               Layer 3: Protocol & Transport                 |
|  [ .shdccp Container Format ]   [ Manifest Parser (JSON) ]  |
|  [ Block Framing            ]   [ Metadata Manager       ]  |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|                    Layer 2: Hybrid Codec                    |
|  [ Entropy Classifier ]   [ Harmonic Synthesis Engine ]     |
|  [ Zlib Deflate       ]   [ Adaptive Residual Quantizer]    |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|               Layer 1: Mathematical Foundation              |
|  [ φ, τ Constants ]   [ FNV-1a Checksums ]   [ SHA-256 ]    |
|  [ Cellular Automata ] [ Genetic Tree Ops ]                 |
+-------------------------------------------------------------+
```

## Data Flow & Component Interaction

1. **Ingestion (Layer 5 -> Layer 4)**
   Data enters the system via the CLI (Node.js) or the Web GUI. It is parsed and staged for analysis.

2. **Classification (Layer 4 -> Layer 2)**
   The data block is analyzed by the Entropy Classifier in the Hybrid Codec layer. Based on zero-ratios, repeating sequences, and byte deltas, an optimal compression strategy is selected (one of the 11 compression methods).

3. **Mathematical Transformation (Layer 2 -> Layer 1)**
   If a generative model is applicable (e.g., geometric data), the Mathematical Foundation layer applies harmonic synthesis and calculates a minimal error field (residual). Hash checksums (SHA-256 and FNV-1a) are computed for verification.

4. **Container Packing (Layer 3)**
   The compressed data blocks, residuals, and metadata are framed into a standard `.shdccp` container. A JSON manifest describing the payload is appended.

5. **Reconstruction (Layer 3 -> Layer 5)**
   During decoding, the Manifest Parser extracts the metadata, reconstructs the generative function, applies the quantized residuals, and verifies the chunk integrity using SHA-256 before outputting to the user.
