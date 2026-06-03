# SHD-CCP Protocol Specification v2

## 1. Introduction

This document specifies the SHD-CCP (Symbolic High-Dimensional Context - Compressive Cognitive Protocol) container format version 2.

## 2. File Format

### 2.1 Overall Structure

```
+--------+--------+----------+----------+--------+--------+
| Magic  | Chunks | Manifest | Manifest | Footer |
| 8B     | ...    | JSON     | Length   | 8B     |
|        |        |          | 4B       |        |
+--------+--------+----------+----------+--------+--------+
```

### 2.2 Magic Bytes

```
Offset: 0
Length: 8 bytes
Value:  0x53 0x48 0x44 0x43 0x43 0x50 0x32 0x0A
        "SHDCCP2\n"
```

### 2.3 Footer Bytes

```
Offset: file_size - 8
Length: 8 bytes
Value:  0x43 0x43 0x50 0x45 0x4E 0x44 0x32 0x0A
        "CCPEND2\n"
```

### 2.4 Manifest Length

```
Offset: file_size - 12
Length: 4 bytes
Format: uint32 little-endian
Value:  Length of manifest JSON in bytes
```

### 2.5 Manifest Offset

```
manifest_offset = file_size - 12 - manifest_length
```

## 3. Chunk Format

### 3.1 Chunk Structure

Each chunk is stored sequentially after the magic bytes:

```
[Chunk 0 data][Chunk 1 data]...[Chunk N-1 data]
```

### 3.2 Chunk Metadata (in Manifest)

```json
{
  "index": 0,
  "offset": 8,
  "compressedSize": 1024,
  "rawSize": 4096,
  "codec": "shd",
  "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```

### 3.3 Chunk Data Layout

For SHD codec chunks:

```
+--------+--------+--------+--------+
| Magic  | Raw    | Block  | Block  |
| "SHD1" | Size   | Count  | Data   |
| 4B     | 4B     | 4B     | ...    |
+--------+--------+--------+--------+
```

### 3.4 Block Structure

```
+--------+--------+--------+--------+
| Method | Raw    | Packed | Data   |
| 1B     | Size   | Size   | ...    |
|        | 4B     | 4B     |        |
+--------+--------+--------+--------+
```

Method IDs:
- 0x00: STORE
- 0x01: DEFLATE
- 0x02: XOR1_DEFLATE
- 0x03: DELTA1_DEFLATE
- 0x04: DELTA4_DEFLATE
- 0x05: RLE_BYTE
- 0x06: SPARSE_ZERO
- 0x07: SHUFFLE2_DEFLATE
- 0x08: SHUFFLE4_DEFLATE
- 0x09: SHUFFLE8_DEFLATE
- 0x0A: DICT_DEFLATE

## 4. Manifest Schema

### 4.1 Top-Level Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| magic | string | Yes | Must be "SHDCCP" |
| version | integer | Yes | Must be 2 |
| createdAt | string | Yes | ISO-8601 timestamp |
| mode | string | Yes | "file" or "zip-dir" |
| originalName | string | Yes | Original filename |
| originalSize | integer | Yes | Size in bytes |
| originalSha256 | string | Yes | SHA-256 hex |
| chunkSize | integer | Yes | Configured chunk size |
| requestedCodec | string | Yes | "auto", "shd", "deflate", "brotli", "store" |
| shd | object | Yes | SHD-specific config |
| chunks | array | Yes | Chunk metadata array |
| payloadSize | integer | Yes | Total uncompressed size |
| containerDataSize | integer | Yes | Total compressed size |

### 4.2 SHD Configuration

```json
{
  "level": 4,
  "analysis": 1,
  "blockSize": 65536,
  "dictionary": true
}
```

### 4.3 Complete Example Manifest

```json
{
  "magic": "SHDCCP",
  "version": 2,
  "createdAt": "2026-06-03T14:30:00.000Z",
  "mode": "file",
  "originalName": "data.bin",
  "originalSize": 1048576,
  "originalSha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "chunkSize": 4194304,
  "requestedCodec": "auto",
  "shd": {
    "level": 4,
    "analysis": 1,
    "blockSize": 65536,
    "dictionary": true
  },
  "chunks": [
    {
      "index": 0,
      "offset": 8,
      "compressedSize": 524288,
      "rawSize": 1048576,
      "codec": "shd",
      "sha256": "abc123..."
    }
  ],
  "payloadSize": 1048576,
  "containerDataSize": 524288
}
```

## 5. Checksum Algorithms

### 5.1 SHA-256

Standard SHA-256 as defined in FIPS 180-4.

### 5.2 FNV-1a

```
basis = 2166136261
prime = 16777619
hash = basis
for each byte in data:
    hash = hash XOR byte
    hash = hash * prime (mod 2^32)
return hash
```

## 6. Compression Methods

### 6.1 STORE (0x00)

No transformation. Data stored as-is.

### 6.2 DEFLATE (0x01)

zlib deflate_raw with configurable level (1-9).

### 6.3 XOR1_DEFLATE (0x02)

Pre-filter: XOR with previous byte, then deflate.

```python
def xor1_transform(data):
    if len(data) == 0: return data
    out = bytearray(data)
    for i in range(1, len(data)):
        out[i] = data[i] ^ data[i-1]
    return bytes(out)
```

### 6.4 DELTA1_DEFLATE (0x03)

Pre-filter: First-order delta, then deflate.

```python
def delta1_transform(data):
    if len(data) == 0: return data
    out = bytearray(data)
    for i in range(1, len(data)):
        out[i] = (data[i] - data[i-1]) & 0xFF
    return bytes(out)
```

### 6.5 DELTA4_DEFLATE (0x04)

Pre-filter: Fourth-order delta, then deflate.

```python
def delta4_transform(data):
    if len(data) < 4: return data
    out = bytearray(data)
    for i in range(4, len(data)):
        out[i] = (data[i] - data[i-4]) & 0xFF
    return bytes(out)
```

### 6.6 RLE_BYTE (0x05)

Single-byte run-length encoding.

If all bytes identical: store [value] (1 byte)
Restore: replicate value to block size

### 6.7 SPARSE_ZERO (0x06)

Sparse encoding for zero-heavy data.

```
[nonZeroCount: uint32]
[(offset: uint16, value: uint8), ...]
```

### 6.8 SHUFFLE2_DEFLATE (0x07)

Stride-2 byte shuffle, then deflate.

### 6.9 SHUFFLE4_DEFLATE (0x08)

Stride-4 byte shuffle, then deflate.

### 6.10 SHUFFLE8_DEFLATE (0x09)

Stride-8 byte shuffle, then deflate.

### 6.11 DICT_DEFLATE (0x0A)

Deflate with previous 32KB block as dictionary.

## 7. Block Classification

### 7.1 Entropy Calculation

```python
import math

def entropy(data):
    counts = [0] * 256
    for byte in data:
        counts[byte] += 1

    h = 0.0
    length = len(data)
    for count in counts:
        if count == 0: continue
        p = count / length
        h -= p * math.log2(p)
    return h
```

### 7.2 Classification Rules

| Type | Condition | Preferred Method |
|------|-----------|-----------------|
| repeated | repeatRatio == 1.0 | RLE_BYTE |
| sparse | zeroRatio >= 0.72 | SPARSE_ZERO |
| random | entropy >= 7.85 | STORE |
| text | printable >= 0.85, entropy < 7.7 | DEFLATE |
| numeric | delta4 >= 0.24 | DELTA4_DEFLATE |
| delta | delta1 >= 0.30 | DELTA1_DEFLATE |
| binary | default | DEFLATE + predictors |

## 8. Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2025 | Initial release |
| 2.0 | 2026 | Block-based compression, 11 methods, SHA-256 |
