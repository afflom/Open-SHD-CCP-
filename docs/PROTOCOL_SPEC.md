# SHD-CCP Protocol Specification v2

This document formalizes the internal structure of the `.shdccp` container format and its encoding rules.

## Container Layout

A standard `.shdccp` file is comprised of a magic header, the payload chunks, a JSON manifest, the manifest length, and a magic footer.

| Offset | Size | Name | Description |
|:---|:---|:---|:---|
| `0x00` | 8 bytes | Magic Header | ASCII `"SHDCCP2\n"` |
| `0x08` | Variable | Payload | Sequence of encoded chunks (see Chunk Structure) |
| `N` | Variable | JSON Manifest | UTF-8 encoded JSON string with metadata |
| `N + M` | 4 bytes | Manifest Length | 32-bit little-endian integer (`M`) |
| `EOF - 8`| 8 bytes | Magic Footer | ASCII `"CCPEND2\n"` |

## Chunk Structure

Each chunk in the payload follows a strict binary framing format allowing independent extraction and verification.

| Offset | Size | Type | Description |
|:---|:---|:---|:---|
| `0x00` | 4 bytes | Magic | ASCII `"SHD1"` (Codec Magic) |
| `0x04` | 4 bytes | `rawSize` | 32-bit LE uint (Size of the uncompressed data) |
| `0x08` | 4 bytes | `blockCount` | 32-bit LE uint (Number of blocks in this chunk) |
| `0x0C` | Variable | Blocks | Sequence of blocks |

### Block Structure

| Offset | Size | Type | Description |
|:---|:---|:---|:---|
| `0x00` | 1 byte | `methodID` | Compression method (0-10) |
| `0x01` | 4 bytes | `rawSize` | 32-bit LE uint (Original block size) |
| `0x05` | 4 bytes | `packedSize` | 32-bit LE uint (Compressed block size) |
| `0x09` | Variable | `data` | Compressed payload (`packedSize` bytes) |

## Manifest Schema (JSON)

The manifest is appended after the payload to allow streaming compression without seeking.

```json
{
  "magic": "SHDCCP",
  "version": 2,
  "createdAt": "2026-06-03T00:00:00Z",
  "mode": "file",
  "originalName": "example.bin",
  "originalSize": 1048576,
  "originalSha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "chunkSize": 4194304,
  "requestedCodec": "shd",
  "chunks": [
    {
      "index": 0,
      "offset": 8,
      "compressedSize": 2048,
      "rawSize": 4096,
      "codec": "shd",
      "sha256": "..."
    }
  ],
  "payloadSize": 4096,
  "containerDataSize": 2048
}
```

## Python Pseudocode (Parser)

```python
import struct
import json

def parse_shdccp(file_path):
    with open(file_path, 'rb') as f:
        # Verify Header
        magic = f.read(8)
        if magic != b'SHDCCP2\n':
            raise ValueError("Invalid Header")
            
        # Verify Footer
        f.seek(-8, 2)
        footer = f.read(8)
        if footer != b'CCPEND2\n':
            raise ValueError("Invalid Footer")
            
        # Read Manifest Length
        f.seek(-12, 2)
        manifest_len = struct.unpack('<I', f.read(4))[0]
        
        # Read JSON Manifest
        f.seek(-12 - manifest_len, 2)
        manifest_bytes = f.read(manifest_len)
        manifest = json.loads(manifest_bytes.decode('utf-8'))
        
        return manifest
```
