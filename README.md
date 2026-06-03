# SHD-CCP: Spatial Hybrid Data - Cubic Cellular Protocol

[![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)](https://github.com/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

SHD-CCP is a high-performance framework for encoding, compressing, and visualizing spatial data using a unique hybrid approach. It combines parametric modeling with adaptive residual encoding and 3D cellular automata for advanced data management and representation.

## 🌟 Core Features

- **Hybrid Data Compression**: Combines compact parametric models with quantized residuals to achieve high compression ratios for geometric datasets.
- **3D Cellular Visualization**: Interactive WebGL-based simulator for visualizing data transformations on complex geometric structures (Cuboctahedron).
- **Lossless Container Protocol**: A custom binary protocol (`.shdccp`) for secure and efficient storage of multi-layer spatial data.
- **Cloud-Ready Infrastructure**: Built-in support for Google Cloud Platform deployment via Terraform.

## 📁 Project Structure

```text
├── 01_protocol/        # Core protocol & CLI engine
│   ├── shdccp.js       # Main Node.js CLI implementation
│   └── shdccp_gui.js   # Local server for web interfaces
├── 02_codec/           # Hybrid encoding prototypes
│   ├── v2_hybrid_codec.html
│   └── shd_ccp_hybrid_prototype.html
├── 03_visualization/   # 3D Simulation Framework
│   ├── simulator.html  # Main entry point for 3D view
│   ├── cuboctahedron.js# Geometric engine
│   └── cells.js        # Cellular automata logic
├── 04_interface/       # Modern web interfaces
│   ├── index.html      # Project landing page & hub
│   └── v2_container_gui.html
├── 05_examples/        # Sample .shdccp data packages
├── Dockerfile          # Containerization for cloud deployment
├── deploy.ps1          # Deployment utility script
└── SHDCCP_CLI.md       # CLI Usage documentation
```

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v16.x or higher)
- A modern web browser with WebGL support

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/shd-ccp.git
   cd shd-ccp
   ```
2. Install dependencies (if applicable):
   ```bash
   npm install
   ```

### Running the Project

#### 1. Web Interface
Open `04_interface/index.html` in your browser to access the main hub, from where you can navigate to the Hybrid Codec or the 3D Simulator.

#### 2. CLI Usage
Navigate to the protocol directory and use the CLI tool:
```bash
node 01_protocol/shdccp.js --help
```

#### 3. Container GUI
To use the web-based container dashboard, start the GUI server:
```bash
node 01_protocol/shdccp_gui.js
```
Then open `04_interface/v2_container_gui.html`.

## 🛠 Technology Stack
- **Engine**: Node.js
- **Rendering**: WebGL / Three.js
- **Infrastructure**: Terraform, Google Cloud Platform
- **Frontend**: HTML5, Vanilla CSS, TypeScript-ready JS

## 📄 License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---
*Created as part of the SHD-CCP Framework research project (June 2026).*
