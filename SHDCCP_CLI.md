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
- `--keep-zip`: For folder encoding, keeps the intermediate ZIP file.

### 2. Decode
Extract the contents of an `.shdccp` container.

```bash
node 01_protocol/shdccp.js decode <package_path> [output_path] [options]
```

**Options:**
- `--force`: Overwrite existing files.
- `--keep-zip`: Keeps the internal ZIP file after extraction.

### 3. Info
Inspect the metadata and structure of a package.

```bash
node 01_protocol/shdccp.js info <package_path>
```

---

## 🖥 GUI Server

For a visual interface, start the GUI server:

```bash
node 01_protocol/shdccp_gui.js
```

This starts a local API server (default port `3000`) that powers the dashboard in `04_interface/v2_container_gui.html`.
