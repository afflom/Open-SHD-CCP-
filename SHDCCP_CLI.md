# SHD-CCP CLI Documentation

The SHD-CCP CLI tool is a powerful engine for managing Spatial Hybrid Data packages. It allows you to encode, decode, and inspect `.shdccp` containers from the command line.

## 📥 Installation

Ensure you have [Node.js](https://nodejs.org/) installed, then navigate to the project root and run:

```bash
# To use as a local script
node 01_protocol/shdccp.js --help
```

## 🛠 Commands

### 1. Encode
Compress a file or folder into an `.shdccp` container.

```bash
node 01_protocol/shdccp.js encode <input_path> [output_path] [options]
```

**Options:**
- `--codec`: `auto` (default), `shd`, `deflate`, `brotli`, `store`
- `--chunk`: Set chunk size (e.g., `4m`, `16k`)
- `--algo`: UOR σ-axis for the container κ-labels — `sha256` (default), `blake3`, `sha3-256`, `keccak256`, `sha512`
- `--no-uor`: Skip the additive UOR identity block (legacy container)
- `--keep-zip`: For folder encoding, keeps the intermediate ZIP file.

### 2. Decode
Extract the contents of an `.shdccp` container.

```bash
node 01_protocol/shdccp.js decode <package_path> [output_path] [options]
```

**Options:**
- `--force`: Overwrite existing files.
- `--keep-zip`: Keeps the internal ZIP file after extraction.
- `--no-uor-verify`: Skip the UOR identity/witness check (digests are still verified).

### 3. Info
Inspect the metadata and structure of a package (includes the UOR κ-labels).

```bash
node 01_protocol/shdccp.js info <package_path>
```

### 4. Address
Emit a UOR κ-label content address for any file.

```bash
node 01_protocol/shdccp.js address <file> [options]
```

**Options:**
- `--realize`: Canonical form — `auto` (by extension), `json`, `cbor`, `xml`, `asn1`, `sexp`, `schema-document`, `schema-photo`, `schema-signed`, …
- `--algo`: σ-axis (as above)
- `--witness`: Also emit a verifiable witness (replayed via `certify_from_trace`) and the content fingerprint

### 5. Verify
Re-derive the κ-labels and re-check every chunk + full-file digest.

```bash
node 01_protocol/shdccp.js verify <package_path>
```

### 6. Benchmark
Run the built-in corpus benchmark.

```bash
node 01_protocol/shdccp.js benchmark [--codec auto|shd|deflate|brotli|store] [--level 1-9] [--analysis 0-2] [--large]
```

---

## 🖥 GUI Server

For a visual interface, start the GUI server:

```bash
node 01_protocol/shdccp_gui.js          # default port 8787
SHDCCP_GUI_PORT=9000 node 01_protocol/shdccp_gui.js   # or set a port
```

Then open `http://localhost:8787/`. The server renders its own dashboard
(tabs: Encode · Decode · Info · Address · Verify) backed by the `/api/*` routes.
