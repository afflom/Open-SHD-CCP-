#!/usr/bin/env node
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const uor = require('./uor.js');

const FILE_MAGIC = Buffer.from('SHDCCP2\n');
const FOOT_MAGIC = Buffer.from('CCPEND2\n');
const VERSION = 2;
const SHD_CODEC_MAGIC = Buffer.from('SHD1');
const SHD_BLOCK_SIZE = 64 * 1024;
const SHD_METHOD_STORE = 0;
const SHD_METHOD_DEFLATE = 1;
const SHD_METHOD_XOR1_DEFLATE = 2;
const SHD_METHOD_DELTA1_DEFLATE = 3;
const SHD_METHOD_DELTA4_DEFLATE = 4;
const SHD_METHOD_RLE_BYTE = 5;
const SHD_METHOD_SPARSE_ZERO = 6;
const SHD_METHOD_SHUFFLE2_DEFLATE = 7;
const SHD_METHOD_SHUFFLE4_DEFLATE = 8;
const SHD_METHOD_SHUFFLE8_DEFLATE = 9;
const SHD_METHOD_DICT_DEFLATE = 10;

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function parseSize(value) {
  const match = String(value || '').trim().toLowerCase().match(/^(\d+(?:\.\d+)?)([kmg])?b?$/);
  if (!match) throw new Error(`Invalid size: ${value}`);
  const n = Number(match[1]);
  const unit = match[2] || '';
  const mult = unit === 'g' ? 1024 ** 3 : unit === 'm' ? 1024 ** 2 : unit === 'k' ? 1024 : 1;
  return Math.max(1024, Math.floor(n * mult));
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// Flags that take no value (presence => true). Everything else consumes the next token.
const BOOLEAN_FLAGS = new Set(['verify', 'force', 'keep-zip', 'witness', 'no-uor', 'no-uor-verify', 'large', 'seal']);

// CM-X1 fidelity commitment. For the lossless codec the admission predicate is
// byte-exact reconstruction (tolerance 0); a sealed container is one whose every
// chunk was proven to round-trip in-line during encode (fail-closed).
const FIDELITY_METRIC = 'byte-exact';
const FIDELITY_TOLERANCE = 0;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      args._.push(arg);
      continue;
    }
    const key = arg.slice(2);
    if (BOOLEAN_FLAGS.has(key)) {
      args[key] = true;
    } else {
      args[key] = argv[++i];
    }
  }
  return args;
}

function defaultOutputForEncode(input) {
  const base = path.basename(input.replace(/[\\/]+$/, ''));
  return path.resolve(`${base}.shdccp`);
}

function defaultOutputForDecode(input, manifest) {
  const name = manifest.originalName || path.basename(input, '.shdccp');
  if (manifest.mode === 'zip-dir') return path.resolve(name.replace(/\.zip$/i, ''));
  return path.resolve(name);
}

function fail(message) {
  console.error(`Error: ${message}`);
  process.exitCode = 1;
}

async function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function xor1Transform(block) {
  const out = Buffer.allocUnsafe(block.length);
  if (block.length === 0) return out;
  out[0] = block[0];
  for (let i = 1; i < block.length; i++) out[i] = block[i] ^ block[i - 1];
  return out;
}

function xor1Restore(block) {
  const out = Buffer.allocUnsafe(block.length);
  if (block.length === 0) return out;
  out[0] = block[0];
  for (let i = 1; i < block.length; i++) out[i] = block[i] ^ out[i - 1];
  return out;
}

function delta1Transform(block) {
  const out = Buffer.allocUnsafe(block.length);
  if (block.length === 0) return out;
  out[0] = block[0];
  for (let i = 1; i < block.length; i++) out[i] = (block[i] - block[i - 1]) & 255;
  return out;
}

function delta1Restore(block) {
  const out = Buffer.allocUnsafe(block.length);
  if (block.length === 0) return out;
  out[0] = block[0];
  for (let i = 1; i < block.length; i++) out[i] = (block[i] + out[i - 1]) & 255;
  return out;
}

function delta4Transform(block) {
  const out = Buffer.allocUnsafe(block.length);
  for (let i = 0; i < block.length; i++) {
    out[i] = i < 4 ? block[i] : (block[i] - block[i - 4]) & 255;
  }
  return out;
}

function delta4Restore(block) {
  const out = Buffer.allocUnsafe(block.length);
  for (let i = 0; i < block.length; i++) {
    out[i] = i < 4 ? block[i] : (block[i] + out[i - 4]) & 255;
  }
  return out;
}

function shdDeflate(buf, level, dictionary = null) {
  const opts = { level };
  if (dictionary && dictionary.length > 0) opts.dictionary = dictionary;
  return zlib.deflateRawSync(buf, opts);
}

function shdInflate(buf, dictionary = null) {
  const opts = {};
  if (dictionary && dictionary.length > 0) opts.dictionary = dictionary;
  return zlib.inflateRawSync(buf, opts);
}

function singleByteRunBlock(block) {
  if (block.length === 0) return Buffer.alloc(0);
  const value = block[0];
  for (let i = 1; i < block.length; i++) {
    if (block[i] !== value) return null;
  }
  return Buffer.from([value]);
}

function sparseZeroBlock(block) {
  let nonZeroCount = 0;
  for (const value of block) {
    if (value !== 0) nonZeroCount++;
  }

  const packedSize = 4 + nonZeroCount * 3;
  if (nonZeroCount === block.length || packedSize >= block.length) return null;

  const out = Buffer.allocUnsafe(packedSize);
  out.writeUInt32LE(nonZeroCount, 0);
  let ptr = 4;
  for (let i = 0; i < block.length; i++) {
    if (block[i] === 0) continue;
    out.writeUInt16LE(i, ptr);
    out[ptr + 2] = block[i];
    ptr += 3;
  }
  return out;
}

function restoreSparseZeroBlock(block, rawSize) {
  if (block.length < 4) throw new Error('Invalid sparse-zero block');
  const count = block.readUInt32LE(0);
  if (block.length !== 4 + count * 3) throw new Error('Sparse-zero block size mismatch');
  const out = Buffer.alloc(rawSize);
  let ptr = 4;
  for (let i = 0; i < count; i++) {
    const offset = block.readUInt16LE(ptr);
    if (offset >= rawSize) throw new Error('Sparse-zero offset out of range');
    out[offset] = block[ptr + 2];
    ptr += 3;
  }
  return out;
}

function byteShuffle(block, stride) {
  const out = Buffer.allocUnsafe(block.length);
  let ptr = 0;
  for (let lane = 0; lane < stride; lane++) {
    for (let i = lane; i < block.length; i += stride) {
      out[ptr++] = block[i];
    }
  }
  return out;
}

function byteUnshuffle(block, stride) {
  const out = Buffer.allocUnsafe(block.length);
  let ptr = 0;
  for (let lane = 0; lane < stride; lane++) {
    for (let i = lane; i < block.length; i += stride) {
      out[i] = block[ptr++];
    }
  }
  return out;
}

function dictionaryFromPrevious(previousRaw) {
  if (!previousRaw || previousRaw.length === 0) return null;
  return previousRaw.subarray(Math.max(0, previousRaw.length - 32768));
}

function classifyBlock(block) {
  if (block.length === 0) return { type: 'empty', entropy: 0 };

  const counts = new Uint32Array(256);
  let zeroes = 0;
  let printable = 0;
  let maxCount = 0;
  let smallDelta1 = 0;
  let smallDelta4 = 0;

  for (let i = 0; i < block.length; i++) {
    const value = block[i];
    counts[value]++;
    if (value === 0) zeroes++;
    if (value === 9 || value === 10 || value === 13 || (value >= 32 && value <= 126)) printable++;

    if (i > 0) {
      const d = Math.abs(value - block[i - 1]);
      if (Math.min(d, 256 - d) <= 2) smallDelta1++;
    }
    if (i >= 4) {
      const d = Math.abs(value - block[i - 4]);
      if (Math.min(d, 256 - d) <= 2) smallDelta4++;
    }
  }

  let entropy = 0;
  for (const count of counts) {
    if (count === 0) continue;
    maxCount = Math.max(maxCount, count);
    const p = count / block.length;
    entropy -= p * Math.log2(p);
  }

  const zeroRatio = zeroes / block.length;
  const printableRatio = printable / block.length;
  const repeatRatio = maxCount / block.length;
  const delta1Ratio = block.length > 1 ? smallDelta1 / (block.length - 1) : 0;
  const delta4Ratio = block.length > 4 ? smallDelta4 / (block.length - 4) : 0;
  let type = 'binary';

  if (repeatRatio === 1) type = 'repeated';
  else if (zeroRatio >= 0.72) type = 'sparse';
  else if (entropy >= 7.85 && repeatRatio < 0.04 && zeroRatio < 0.08) type = 'random';
  else if (printableRatio >= 0.85 && entropy < 7.7) type = 'text';
  else if (block.length >= 16 && printableRatio < 0.35 && (delta4Ratio >= 0.24 || zeroRatio >= 0.12)) type = 'numeric';
  else if (delta1Ratio >= 0.30 || delta4Ratio >= 0.30) type = 'delta';

  return { type, entropy, zeroRatio, printableRatio, repeatRatio, delta1Ratio, delta4Ratio };
}

function getShdOptions(options = {}) {
  const blockSize = options.block ? parseSize(options.block) : SHD_BLOCK_SIZE;
  return {
    level: clampInt(options.level, 1, 9, 4),
    analysis: clampInt(options.analysis, 0, 2, 1),
    blockSize: Math.max(4096, Math.min(1024 * 1024, blockSize)),
    dictionary: options.dict !== 'off'
  };
}

function bestShdBlock(block, shdOptions, previousRaw = null) {
  const profile = classifyBlock(block);
  const candidates = [{ method: SHD_METHOD_STORE, data: block }];
  const rle = singleByteRunBlock(block);
  if (rle) candidates.push({ method: SHD_METHOD_RLE_BYTE, data: rle });
  const sparse = sparseZeroBlock(block);
  if (sparse) candidates.push({ method: SHD_METHOD_SPARSE_ZERO, data: sparse });

  const transforms = [];
  const add = (method, data) => transforms.push({ method, data });
  const addBase = () => add(SHD_METHOD_DEFLATE, block);
  const addPredictors = () => {
    add(SHD_METHOD_XOR1_DEFLATE, xor1Transform(block));
    add(SHD_METHOD_DELTA1_DEFLATE, delta1Transform(block));
    add(SHD_METHOD_DELTA4_DEFLATE, delta4Transform(block));
  };
  const addShuffles = () => {
    if (block.length >= 8) add(SHD_METHOD_SHUFFLE2_DEFLATE, byteShuffle(block, 2));
    if (block.length >= 16) add(SHD_METHOD_SHUFFLE4_DEFLATE, byteShuffle(block, 4));
    if (block.length >= 32) add(SHD_METHOD_SHUFFLE8_DEFLATE, byteShuffle(block, 8));
  };

  if (shdOptions.analysis === 0) {
    if (profile.type !== 'random') addBase();
  } else if (shdOptions.analysis >= 2) {
    addBase();
    addPredictors();
    addShuffles();
  } else if (profile.type === 'text' || profile.type === 'sparse' || profile.type === 'binary') {
    addBase();
    if (profile.type === 'binary') addPredictors();
  } else if (profile.type === 'numeric') {
    addBase();
    add(SHD_METHOD_DELTA4_DEFLATE, delta4Transform(block));
    addShuffles();
  } else if (profile.type === 'delta') {
    addBase();
    addPredictors();
  } else if (profile.type !== 'random' && profile.type !== 'repeated') {
    addBase();
  }

  for (const candidate of transforms) {
    const data = shdDeflate(candidate.data, shdOptions.level);
    candidates.push({ method: candidate.method, data });
  }

  const dictionary = shdOptions.dictionary ? dictionaryFromPrevious(previousRaw) : null;
  if (dictionary && profile.type !== 'random' && profile.type !== 'repeated') {
    const data = shdDeflate(block, shdOptions.level, dictionary);
    candidates.push({ method: SHD_METHOD_DICT_DEFLATE, data });
  }

  return candidates.reduce((best, candidate) => {
    return candidate.data.length < best.data.length ? candidate : best;
  }, candidates[0]);
}

function shdCompressChunk(chunk, shdOptions = getShdOptions()) {
  const blocks = [];
  let totalSize = 12;
  let previousRaw = null;
  for (let offset = 0; offset < chunk.length; offset += shdOptions.blockSize) {
    const raw = chunk.subarray(offset, Math.min(offset + shdOptions.blockSize, chunk.length));
    const packed = bestShdBlock(raw, shdOptions, previousRaw);
    blocks.push({ method: packed.method, rawSize: raw.length, data: packed.data });
    totalSize += 9 + packed.data.length;
    previousRaw = raw;
  }

  const out = Buffer.allocUnsafe(totalSize);
  SHD_CODEC_MAGIC.copy(out, 0);
  out.writeUInt32LE(chunk.length, 4);
  out.writeUInt32LE(blocks.length, 8);
  let ptr = 12;
  for (const block of blocks) {
    out[ptr] = block.method;
    out.writeUInt32LE(block.rawSize, ptr + 1);
    out.writeUInt32LE(block.data.length, ptr + 5);
    block.data.copy(out, ptr + 9);
    ptr += 9 + block.data.length;
  }
  return out;
}

function shdDecompressChunk(chunk) {
  if (chunk.length < 12 || !chunk.subarray(0, 4).equals(SHD_CODEC_MAGIC)) {
    throw new Error('Invalid SHD codec payload');
  }
  const rawSize = chunk.readUInt32LE(4);
  const blockCount = chunk.readUInt32LE(8);
  const parts = [];
  let ptr = 12;
  let restored = 0;
  let previousRaw = null;

  for (let i = 0; i < blockCount; i++) {
    if (ptr + 9 > chunk.length) throw new Error('Truncated SHD block header');
    const method = chunk[ptr];
    const blockRawSize = chunk.readUInt32LE(ptr + 1);
    const packedSize = chunk.readUInt32LE(ptr + 5);
    ptr += 9;
    if (ptr + packedSize > chunk.length) throw new Error('Truncated SHD block payload');
    const packed = chunk.subarray(ptr, ptr + packedSize);
    ptr += packedSize;

    let raw;
    if (method === SHD_METHOD_STORE) raw = Buffer.from(packed);
    else if (method === SHD_METHOD_RLE_BYTE) {
      if (packed.length !== 1) throw new Error('Invalid RLE byte block');
      raw = Buffer.alloc(blockRawSize, packed[0]);
    }
    else if (method === SHD_METHOD_SPARSE_ZERO) raw = restoreSparseZeroBlock(packed, blockRawSize);
    else {
      const dictionary = method === SHD_METHOD_DICT_DEFLATE ? dictionaryFromPrevious(previousRaw) : null;
      const residual = shdInflate(packed, dictionary);
      if (method === SHD_METHOD_DEFLATE) raw = residual;
      else if (method === SHD_METHOD_XOR1_DEFLATE) raw = xor1Restore(residual);
      else if (method === SHD_METHOD_DELTA1_DEFLATE) raw = delta1Restore(residual);
      else if (method === SHD_METHOD_DELTA4_DEFLATE) raw = delta4Restore(residual);
      else if (method === SHD_METHOD_SHUFFLE2_DEFLATE) raw = byteUnshuffle(residual, 2);
      else if (method === SHD_METHOD_SHUFFLE4_DEFLATE) raw = byteUnshuffle(residual, 4);
      else if (method === SHD_METHOD_SHUFFLE8_DEFLATE) raw = byteUnshuffle(residual, 8);
      else if (method === SHD_METHOD_DICT_DEFLATE) raw = residual;
      else throw new Error(`Unsupported SHD block method: ${method}`);
    }

    if (raw.length !== blockRawSize) throw new Error(`SHD block ${i} size mismatch`);
    restored += raw.length;
    parts.push(raw);
    previousRaw = raw;
  }

  if (ptr !== chunk.length) throw new Error('Trailing bytes in SHD codec payload');
  if (restored !== rawSize) throw new Error('SHD payload size mismatch');
  return Buffer.concat(parts, rawSize);
}

function compressChunk(chunk, requestedCodec, options = {}) {
  if (requestedCodec === 'store') return { codec: 'store', data: chunk };
  const shdOptions = getShdOptions(options);

  const tryDeflate = () => zlib.deflateRawSync(chunk, { level: 1 });
  const tryBrotli = () => zlib.brotliCompressSync(chunk, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: chunk.length
    }
  });

  let codec = requestedCodec;
  let compressed;
  if (requestedCodec === 'brotli') compressed = tryBrotli();
  else if (requestedCodec === 'deflate') compressed = tryDeflate();
  else if (requestedCodec === 'shd') compressed = shdCompressChunk(chunk, shdOptions);
  else {
    codec = 'shd';
    compressed = shdCompressChunk(chunk, shdOptions);
  }

  if (compressed.length >= chunk.length) return { codec: 'store', data: chunk };
  return { codec, data: compressed };
}

function decompressChunk(chunk, codec) {
  if (codec === 'store') return chunk;
  if (codec === 'deflate') return zlib.inflateRawSync(chunk);
  if (codec === 'brotli') return zlib.brotliDecompressSync(chunk);
  if (codec === 'shd') return shdDecompressChunk(chunk);
  throw new Error(`Unsupported chunk codec: ${codec}`);
}

function writeAll(stream, data) {
  if (!stream.write(data)) {
    return new Promise((resolve, reject) => {
      stream.once('drain', resolve);
      stream.once('error', reject);
    });
  }
  return Promise.resolve();
}

async function encodeFile(inputFile, outFile, options, mode = 'file', originalName = path.basename(inputFile)) {
  const stat = await fsp.stat(inputFile);
  const chunkSize = parseSize(options.chunk || '4m');
  const requestedCodec = options.codec || 'auto';
  if (!['auto', 'store', 'shd', 'deflate', 'brotli'].includes(requestedCodec)) {
    throw new Error(`Unsupported codec: ${requestedCodec}`);
  }

  await fsp.mkdir(path.dirname(path.resolve(outFile)), { recursive: true });

  const started = Date.now();
  const shdOptions = getShdOptions(options);
  const inputHash = crypto.createHash('sha256');
  const output = fs.createWriteStream(outFile);
  const chunks = [];
  let readOffset = 0;
  let writeOffset = 0;
  let index = 0;

  await writeAll(output, FILE_MAGIC);
  writeOffset += FILE_MAGIC.length;

  const input = fs.createReadStream(inputFile, { highWaterMark: chunkSize });
  try {
    for await (const chunk of input) {
      inputHash.update(chunk);
      const packed = compressChunk(chunk, requestedCodec, options);
      // CM-X1: fail-closed seal — prove this chunk reconstructs byte-exact before
      // it is admitted into the container. A mismatch aborts the encode.
      if (options.seal) {
        const restored = decompressChunk(packed.data, packed.codec);
        if (!restored.equals(chunk)) {
          throw new Error(`Fidelity commitment failed: chunk ${index} did not reconstruct (${FIDELITY_METRIC})`);
        }
      }
      const chunkHash = crypto.createHash('sha256').update(chunk).digest('hex');
      const offset = writeOffset;
      await writeAll(output, packed.data);
      chunks.push({
        index,
        offset,
        compressedSize: packed.data.length,
        rawSize: chunk.length,
        codec: packed.codec,
        sha256: chunkHash
      });
      writeOffset += packed.data.length;
      readOffset += chunk.length;
      index++;
    }
  } catch (err) {
    output.destroy();
    await fsp.rm(outFile, { force: true });
    throw err;
  }

  const manifest = {
    magic: 'SHDCCP',
    version: VERSION,
    createdAt: new Date().toISOString(),
    mode,
    originalName,
    originalSize: stat.size,
    originalSha256: inputHash.digest('hex'),
    chunkSize,
    requestedCodec,
    shd: {
      level: shdOptions.level,
      analysis: shdOptions.analysis,
      blockSize: shdOptions.blockSize,
      dictionary: shdOptions.dictionary
    },
    chunks,
    payloadSize: readOffset,
    containerDataSize: writeOffset - FILE_MAGIC.length
  };
  // CM-X1: record the proven fidelity commitment. It is a top-level manifest field
  // (not inside `uor`), so the manifest κ-label and witness attest it — the witness
  // becomes a proof-of-fidelity. Written before the uor block is computed.
  if (options.seal) {
    manifest.fidelity = { metric: FIDELITY_METRIC, tolerance: FIDELITY_TOLERANCE, error: 0, verified: true };
  }
  // Additive UOR identity: manifest κ-label + commutative CS-G2 composition of the
  // per-chunk κ-labels. Opt out with --no-uor; σ-axis is parametric via --algo.
  if (!options['no-uor']) {
    manifest.uor = await uor.buildContainerUor(manifest, { algo: options.algo });
  }
  const manifestBytes = Buffer.from(JSON.stringify(manifest), 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32LE(manifestBytes.length, 0);
  await writeAll(output, manifestBytes);
  await writeAll(output, len);
  await writeAll(output, FOOT_MAGIC);
  await new Promise((resolve, reject) => output.end(err => err ? reject(err) : resolve()));

  const outStat = await fsp.stat(outFile);
  const seconds = Math.max(0.001, (Date.now() - started) / 1000);
  return {
    manifest,
    outFile,
    outputSize: outStat.size,
    ratio: stat.size ? stat.size / outStat.size : 1,
    mbps: stat.size / 1024 / 1024 / seconds
  };
}

async function readManifest(containerFile) {
  const stat = await fsp.stat(containerFile);
  if (stat.size < FILE_MAGIC.length + FOOT_MAGIC.length + 4) throw new Error('Container too small');

  const fd = await fsp.open(containerFile, 'r');
  try {
    const start = Buffer.alloc(FILE_MAGIC.length);
    await fd.read(start, 0, start.length, 0);
    if (!start.equals(FILE_MAGIC)) throw new Error('Not an SHD-CCP v2 container');

    const foot = Buffer.alloc(FOOT_MAGIC.length);
    await fd.read(foot, 0, foot.length, stat.size - FOOT_MAGIC.length);
    if (!foot.equals(FOOT_MAGIC)) throw new Error('Missing SHD-CCP footer');

    const lenBuf = Buffer.alloc(4);
    await fd.read(lenBuf, 0, 4, stat.size - FOOT_MAGIC.length - 4);
    const manifestLength = lenBuf.readUInt32LE(0);
    const manifestOffset = stat.size - FOOT_MAGIC.length - 4 - manifestLength;
    if (manifestOffset < FILE_MAGIC.length) throw new Error('Invalid manifest length');

    const bytes = Buffer.alloc(manifestLength);
    await fd.read(bytes, 0, bytes.length, manifestOffset);
    const manifest = JSON.parse(bytes.toString('utf8'));
    if (manifest.magic !== 'SHDCCP' || manifest.version !== VERSION) {
      throw new Error('Unsupported manifest version');
    }
    return { manifest, manifestOffset, size: stat.size };
  } finally {
    await fd.close();
  }
}

async function decodeFile(containerFile, outPath, options = {}) {
  const { manifest } = await readManifest(containerFile);

  // Prism-style identity check on the manifest before any payload work: re-derive
  // the manifest/container κ-labels and replay the witness (certify_from_trace).
  // Catches manifest tampering early. Opt out with --no-uor-verify.
  let uorReport = { present: false, ok: true, checks: [] };
  if (!options['no-uor-verify']) {
    uorReport = await uor.verifyContainer(manifest);
    if (uorReport.present && !uorReport.ok) {
      const failed = uorReport.checks.filter(c => !c.ok).map(c => c.name).join(', ');
      throw new Error(`UOR verification failed (${failed})`);
    }
  }

  const target = outPath || defaultOutputForDecode(containerFile, manifest);
  const outputFile = manifest.mode === 'zip-dir'
    ? tempPath(`decoded-${Date.now()}-${manifest.originalName}`)
    : target;

  if (fs.existsSync(target) && !options.force) {
    throw new Error(`Output exists: ${target}. Use --force to overwrite.`);
  }

  if (manifest.mode !== 'zip-dir') await fsp.mkdir(path.dirname(path.resolve(outputFile)), { recursive: true });
  else await fsp.mkdir(path.dirname(path.resolve(outputFile)), { recursive: true });

  const started = Date.now();
  const input = await fsp.open(containerFile, 'r');
  const output = fs.createWriteStream(outputFile);
  const hash = crypto.createHash('sha256');
  let restoredBytes = 0;

  try {
    for (const chunk of manifest.chunks) {
      const packed = Buffer.alloc(chunk.compressedSize);
      await input.read(packed, 0, packed.length, chunk.offset);
      const raw = decompressChunk(packed, chunk.codec);
      if (raw.length !== chunk.rawSize) throw new Error(`Chunk ${chunk.index} size mismatch`);
      const chunkHash = crypto.createHash('sha256').update(raw).digest('hex');
      if (chunkHash !== chunk.sha256) throw new Error(`Chunk ${chunk.index} checksum mismatch`);
      hash.update(raw);
      restoredBytes += raw.length;
      if (!output.write(raw)) await new Promise(resolve => output.once('drain', resolve));
    }
    await new Promise((resolve, reject) => output.end(err => err ? reject(err) : resolve()));
  } finally {
    await input.close();
  }

  const fullHash = hash.digest('hex');
  if (fullHash !== manifest.originalSha256) throw new Error('Full-file checksum mismatch');

  let finalTarget = outputFile;
  if (manifest.mode === 'zip-dir') {
    await unzipToDir(outputFile, target);
    finalTarget = target;
    if (!options.keepZip) await fsp.rm(outputFile, { force: true });
  }

  const seconds = Math.max(0.001, (Date.now() - started) / 1000);
  return {
    manifest,
    outPath: finalTarget,
    restoredBytes,
    mbps: restoredBytes / 1024 / 1024 / seconds,
    uor: uorReport
  };
}

function tempPath(name) {
  const root = fs.existsSync('C:\\tmp') ? 'C:\\tmp' : os.tmpdir();
  return path.join(root, name);
}

async function walkFiles(root) {
  const result = [];
  async function walk(current) {
    const entries = await fsp.readdir(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) result.push(full);
    }
  }
  await walk(root);
  return result;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosDate, dosTime };
}

function makeLocalZipHeader(nameBytes, method, crc, compressedSize, rawSize, mtime) {
  const h = Buffer.alloc(30);
  const dt = dosDateTime(mtime);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(0x0800, 6);
  h.writeUInt16LE(method, 8);
  h.writeUInt16LE(dt.dosTime, 10);
  h.writeUInt16LE(dt.dosDate, 12);
  h.writeUInt32LE(crc, 14);
  h.writeUInt32LE(compressedSize, 18);
  h.writeUInt32LE(rawSize, 22);
  h.writeUInt16LE(nameBytes.length, 26);
  h.writeUInt16LE(0, 28);
  return Buffer.concat([h, nameBytes]);
}

function makeCentralZipHeader(nameBytes, method, crc, compressedSize, rawSize, mtime, localOffset) {
  const h = Buffer.alloc(46);
  const dt = dosDateTime(mtime);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(0x0800, 8);
  h.writeUInt16LE(method, 10);
  h.writeUInt16LE(dt.dosTime, 12);
  h.writeUInt16LE(dt.dosDate, 14);
  h.writeUInt32LE(crc, 16);
  h.writeUInt32LE(compressedSize, 20);
  h.writeUInt32LE(rawSize, 24);
  h.writeUInt16LE(nameBytes.length, 28);
  h.writeUInt16LE(0, 30);
  h.writeUInt16LE(0, 32);
  h.writeUInt16LE(0, 34);
  h.writeUInt16LE(0, 36);
  h.writeUInt32LE(0, 38);
  h.writeUInt32LE(localOffset, 42);
  return Buffer.concat([h, nameBytes]);
}

function makeEndOfCentralDirectory(entries, centralSize, centralOffset) {
  const h = Buffer.alloc(22);
  h.writeUInt32LE(0x06054b50, 0);
  h.writeUInt16LE(0, 4);
  h.writeUInt16LE(0, 6);
  h.writeUInt16LE(entries, 8);
  h.writeUInt16LE(entries, 10);
  h.writeUInt32LE(centralSize, 12);
  h.writeUInt32LE(centralOffset, 16);
  h.writeUInt16LE(0, 20);
  return h;
}

async function zipDirectory(srcDir, zipFile) {
  const files = await walkFiles(srcDir);
  await fsp.mkdir(path.dirname(path.resolve(zipFile)), { recursive: true });
  const out = fs.createWriteStream(zipFile);
  const central = [];
  let offset = 0;

  for (const file of files) {
    const rel = path.relative(srcDir, file).replace(/\\/g, '/');
    const nameBytes = Buffer.from(rel, 'utf8');
    const stat = await fsp.stat(file);
    const raw = await fsp.readFile(file);
    if (raw.length >= 0xffffffff) throw new Error('ZIP64 is not supported by this prototype');
    const deflated = zlib.deflateRawSync(raw, { level: 1 });
    const useStore = deflated.length >= raw.length;
    const body = useStore ? raw : deflated;
    const method = useStore ? 0 : 8;
    const crc = crc32(raw);
    const local = makeLocalZipHeader(nameBytes, method, crc, body.length, raw.length, stat.mtime);
    central.push(makeCentralZipHeader(nameBytes, method, crc, body.length, raw.length, stat.mtime, offset));
    out.write(local);
    out.write(body);
    offset += local.length + body.length;
  }

  const centralOffset = offset;
  for (const c of central) {
    out.write(c);
    offset += c.length;
  }
  out.write(makeEndOfCentralDirectory(central.length, offset - centralOffset, centralOffset));
  await new Promise((resolve, reject) => out.end(err => err ? reject(err) : resolve()));
  return { files: files.length };
}

function findEocd(buf) {
  const min = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error('ZIP end-of-central-directory not found');
}

async function unzipToDir(zipFile, outDir) {
  const buf = await fsp.readFile(zipFile);
  const eocd = findEocd(buf);
  const entries = buf.readUInt16LE(eocd + 10);
  const centralOffset = buf.readUInt32LE(eocd + 16);
  let ptr = centralOffset;
  await fsp.mkdir(outDir, { recursive: true });

  for (let i = 0; i < entries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error('Invalid ZIP central directory');
    const method = buf.readUInt16LE(ptr + 10);
    const expectedCrc = buf.readUInt32LE(ptr + 16);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const rawSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.slice(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) {
      await fsp.mkdir(path.join(outDir, name), { recursive: true });
      continue;
    }
    if (name.includes('..') || path.isAbsolute(name)) throw new Error(`Unsafe ZIP path: ${name}`);
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const packed = buf.slice(dataStart, dataStart + compressedSize);
    const raw = method === 0 ? packed : method === 8 ? zlib.inflateRawSync(packed) : null;
    if (!raw) throw new Error(`Unsupported ZIP method ${method} for ${name}`);
    if (raw.length !== rawSize) throw new Error(`ZIP size mismatch for ${name}`);
    if (crc32(raw) !== expectedCrc) throw new Error(`ZIP CRC mismatch for ${name}`);
    const target = path.join(outDir, name);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, raw);
  }
}

async function encodeInput(input, output, options) {
  const stat = await fsp.stat(input);
  if (stat.isDirectory()) {
    const zipName = `${path.basename(input)}-${Date.now()}.zip`;
    const zipFile = tempPath(zipName);
    const zipInfo = await zipDirectory(input, zipFile);
    const out = await encodeFile(zipFile, output || defaultOutputForEncode(input), options, 'zip-dir', `${path.basename(input)}.zip`);
    if (!options.keepZip) await fsp.rm(zipFile, { force: true });
    out.zippedFiles = zipInfo.files;
    return out;
  }
  if (!stat.isFile()) throw new Error('Input must be a file or directory');
  return encodeFile(input, output || defaultOutputForEncode(input), options, 'file', path.basename(input));
}

function makeBmp(width, height) {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelSize = rowSize * height;
  const fileSize = 54 + pixelSize;
  const out = Buffer.alloc(fileSize);
  out.write('BM', 0, 'ascii');
  out.writeUInt32LE(fileSize, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  out.writeUInt32LE(pixelSize, 34);
  let ptr = 54;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      out[ptr++] = (x + y) & 255;
      out[ptr++] = y & 255;
      out[ptr++] = x & 255;
    }
    while ((ptr - 54) % rowSize !== 0) out[ptr++] = 0;
  }
  return out;
}

function makeWav(seconds = 2, sampleRate = 44100) {
  const samples = seconds * sampleRate;
  const dataSize = samples * 2;
  const out = Buffer.alloc(44 + dataSize);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + dataSize, 4);
  out.write('WAVEfmt ', 8, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    const s = Math.sin(t * Math.PI * 2 * 220) * 0.65 + Math.sin(t * Math.PI * 2 * 440) * 0.25;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s * 32767))), 44 + i * 2);
  }
  return out;
}

async function makeBenchmarkCorpus(root) {
  const corpus = [];
  const addFile = async (name, data) => {
    const file = path.join(root, name);
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file, data);
    corpus.push({ name, path: file });
  };

  const text = Array.from({ length: 12000 }, (_, i) => {
    return `line=${i} status=ok module=codec message="adaptive shd compression benchmark sample"\n`;
  }).join('');
  const json = JSON.stringify(Array.from({ length: 6000 }, (_, i) => ({
    id: i,
    type: i % 3 === 0 ? 'sensor' : 'event',
    values: [i & 255, (i * 3) & 255, (i * 7) & 255],
    ok: true
  })), null, 2);
  const sparse = Buffer.alloc(1024 * 1024);
  for (let i = 0; i < sparse.length; i += 4096) sparse[i] = (i / 4096) % 251 + 1;

  await addFile('text.log', Buffer.from(text));
  await addFile('data.json', Buffer.from(json));
  await addFile('gradient.bmp', makeBmp(512, 512));
  await addFile('tone.wav', makeWav());
  await addFile('random.bin', crypto.randomBytes(1024 * 1024));
  await addFile('zero.bin', Buffer.alloc(1024 * 1024));
  await addFile('repeat.bin', Buffer.alloc(1024 * 1024, 65));
  await addFile('sparse.bin', sparse);

  const srcDir = path.join(root, 'source-folder');
  await fsp.mkdir(srcDir, { recursive: true });
  await fsp.writeFile(path.join(srcDir, 'index.js'), Buffer.from(text.slice(0, 220000)));
  await fsp.writeFile(path.join(srcDir, 'data.json'), Buffer.from(json.slice(0, 220000)));
  await fsp.writeFile(path.join(srcDir, 'style.css'), Buffer.from('.card{border:1px solid #333;padding:8px}\n'.repeat(3000)));
  corpus.push({ name: 'source-folder', path: srcDir });

  const zipFile = path.join(root, 'source-folder.zip');
  await zipDirectory(srcDir, zipFile);
  corpus.push({ name: 'source-folder.zip', path: zipFile });

  const jpg = path.resolve('floweroflife7.jpg');
  if (fs.existsSync(jpg)) corpus.push({ name: 'existing-jpg', path: jpg });

  const mp4 = path.resolve('Screen Recording 2026-05-10 182256.mp4');
  if (fs.existsSync(mp4)) corpus.push({ name: 'existing-mp4', path: mp4, large: true });

  return corpus;
}

async function runBenchmark(options) {
  const root = await fsp.mkdtemp(path.join(fs.existsSync('C:\\tmp') ? 'C:\\tmp' : os.tmpdir(), 'shdccp-bench-'));
  const includeLarge = Boolean(options.large);
  try {
    const corpus = (await makeBenchmarkCorpus(root)).filter(item => includeLarge || !item.large);
    const rows = [];
    console.log(`Benchmark codec=${options.codec || 'auto'} level=${getShdOptions(options).level} analysis=${getShdOptions(options).analysis} block=${formatBytes(getShdOptions(options).blockSize)}`);
    for (const item of corpus) {
      const outFile = path.join(root, `${item.name.replace(/[^a-z0-9_.-]/gi, '_')}.shdccp`);
      const started = Date.now();
      const result = await encodeInput(item.path, outFile, Object.assign({}, options, { keepZip: false }));
      const ms = Date.now() - started;
      rows.push({
        name: item.name,
        input: result.manifest.originalSize,
        output: result.outputSize,
        ratio: result.ratio,
        ms
      });
    }

    const nameWidth = Math.max(12, ...rows.map(row => row.name.length));
    console.log(`${'Dataset'.padEnd(nameWidth)}  ${'Input'.padStart(10)}  ${'Output'.padStart(10)}  ${'Ratio'.padStart(8)}  ${'Time'.padStart(8)}`);
    for (const row of rows) {
      console.log(`${row.name.padEnd(nameWidth)}  ${formatBytes(row.input).padStart(10)}  ${formatBytes(row.output).padStart(10)}  ${`${row.ratio.toFixed(2)}x`.padStart(8)}  ${`${(row.ms / 1000).toFixed(2)}s`.padStart(8)}`);
    }
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
}

async function printInfo(file) {
  const { manifest, size } = await readManifest(file);
  console.log(`SHD-CCP v${manifest.version}`);
  console.log(`Mode:          ${manifest.mode}`);
  console.log(`Name:          ${manifest.originalName}`);
  console.log(`Original:      ${formatBytes(manifest.originalSize)}`);
  console.log(`Container:     ${formatBytes(size)}`);
  console.log(`Chunks:        ${manifest.chunks.length}`);
  console.log(`Chunk size:    ${formatBytes(manifest.chunkSize)}`);
  console.log(`Codec request: ${manifest.requestedCodec}`);
  if (manifest.shd) {
    console.log(`SHD block:     ${formatBytes(manifest.shd.blockSize)}`);
    console.log(`SHD level:     ${manifest.shd.level}`);
    console.log(`SHD analysis:  ${manifest.shd.analysis}`);
    console.log(`SHD dict:      ${manifest.shd.dictionary ? 'on' : 'off'}`);
  }
  console.log(`SHA-256:       ${manifest.originalSha256}`);
  if (manifest.fidelity) {
    const f = manifest.fidelity;
    console.log(`Fidelity:      sealed (${f.metric}, tolerance ${f.tolerance}, error ${f.error})`);
  }
  if (manifest.uor) {
    console.log(`UOR addr:      ${manifest.uor.addrSpec}`);
    console.log(`UOR algo:      ${manifest.uor.algo}`);
    console.log(`UOR manifest:  ${manifest.uor.manifest}`);
    console.log(`UOR container: ${manifest.uor.container}`);
    const coords = uor.coordinates(manifest.uor.container);
    console.log(`Coordinates:   stratum=${coords.stratum} spectrum=${coords.spectrum} pAdic=${JSON.stringify(coords.pAdic)}`);
  }
}

// `address <file>`: emit the κ-label of a file under a chosen realization/σ-axis.
async function addressFile(file, options = {}) {
  const bytes = await fsp.readFile(file);
  const realize = options.realize && options.realize !== 'auto'
    ? options.realize
    : uor.realizationForExtension(path.extname(file));
  const { label, grounded } = await uor.address(bytes, {
    realize,
    algo: options.algo,
    witness: Boolean(options.witness)
  });
  console.log(`File:          ${file}`);
  console.log(`Realization:   ${realize}`);
  console.log(`Algorithm:     ${options.algo || uor.DEFAULT_HASH_ALGO}`);
  console.log(`κ-label:       ${label}`);
  if (grounded) {
    const replay = grounded.verify();
    console.log(`Witness:       ${replay === label ? 'verified (certify_from_trace)' : 'MISMATCH'}`);
    console.log(`Fingerprint:   ${Buffer.from(grounded.contentFingerprint()).toString('hex')}`);
  }
  const coords = uor.coordinates(label);
  console.log(`Datum:         ${coords.datum}`);
  console.log(`Stratum (ν₂):  ${coords.stratum}`);
  console.log(`Spectrum:      ${coords.spectrum} (${coords.spectrumFrequency})`);
  console.log(`p-adic:        ${JSON.stringify(coords.pAdic)}`);
}

// `coords <κ-label | file>`: triadic coordinates (CM-X2) of a κ-label, or of a file's κ-label.
async function printCoordinates(target, options = {}) {
  let label = target;
  if (!uor.isKappaLabel(target)) {
    const bytes = await fsp.readFile(target);
    const realize = options.realize && options.realize !== 'auto'
      ? options.realize
      : uor.realizationForExtension(path.extname(target));
    ({ label } = await uor.address(bytes, { realize, algo: options.algo }));
    console.log(`File:          ${target}`);
  }
  const coords = uor.coordinates(label);
  console.log(`κ-label:       ${coords.label}`);
  console.log(`Datum:         ${coords.datum}`);
  console.log(`Stratum (ν₂):  ${coords.stratum} / ${coords.bits} bits`);
  console.log(`Spectrum:      ${coords.spectrum} (${coords.spectrumFrequency})`);
  console.log(`p-adic:        ${JSON.stringify(coords.pAdic)}`);
}

// `verify <container>`: re-derive the UOR labels and re-check every chunk + full-file digest.
async function verifyContainerFile(file) {
  const { manifest } = await readManifest(file);
  const report = await uor.verifyContainer(manifest);
  console.log(`Container:     ${file}`);
  console.log(`SHD-CCP v${manifest.version}  (${manifest.chunks.length} chunks)`);
  if (!report.present) {
    console.log('UOR:           not present (legacy container — digest checks only)');
  } else {
    console.log(`UOR algo:      ${report.algo}`);
    for (const check of report.checks) {
      const status = check.ok ? 'PASS' : 'FAIL';
      const witness = check.name === 'manifest' ? ` (witness ${check.witnessVerified ? 'ok' : 'FAIL'})` : '';
      console.log(`UOR ${check.name.padEnd(9)} ${status}${witness}`);
    }
  }

  // Payload digests: per-chunk + full-file SHA-256.
  const input = await fsp.open(file, 'r');
  const hash = crypto.createHash('sha256');
  let chunksOk = true;
  try {
    for (const chunk of manifest.chunks) {
      const packed = Buffer.alloc(chunk.compressedSize);
      await input.read(packed, 0, packed.length, chunk.offset);
      const raw = decompressChunk(packed, chunk.codec);
      const digest = crypto.createHash('sha256').update(raw).digest('hex');
      if (raw.length !== chunk.rawSize || digest !== chunk.sha256) {
        chunksOk = false;
        console.log(`Chunk ${chunk.index}        FAIL`);
      }
      hash.update(raw);
    }
  } finally {
    await input.close();
  }
  const fullOk = hash.digest('hex') === manifest.originalSha256;
  console.log(`Chunk digests  ${chunksOk ? 'PASS' : 'FAIL'}`);
  console.log(`Full digest    ${fullOk ? 'PASS' : 'FAIL'}`);

  // CM-X1: when sealed, the fidelity record is part of the manifest core, so the
  // witnessed manifest κ-label (checked above) is the proof-of-fidelity.
  if (manifest.fidelity) {
    const witnessed = report.present && report.checks.find(c => c.name === 'manifest')?.witnessVerified;
    console.log(`Fidelity       ${manifest.fidelity.verified && witnessed ? 'PASS' : 'FAIL'} (${manifest.fidelity.metric}, proof-of-fidelity${witnessed ? ' witnessed' : ''})`);
  }

  const ok = report.ok && chunksOk && fullOk;
  console.log(`Result:        ${ok ? 'PASS' : 'FAIL'}`);
  if (!ok) process.exitCode = 1;
  return ok;
}

function usage() {
  const algos = Object.keys(uor.HASH_ALGORITHMS).join('|');
  const realizations = Object.keys(uor.REALIZATIONS).join('|');
  console.log(`Usage:
  node shdccp.js encode <file-or-dir> [out.shdccp] [--codec auto|shd|deflate|brotli|store] [--chunk 4m] [--algo ${algos}] [--seal] [--no-uor]
  node shdccp.js decode <in.shdccp> [output] [--force] [--keep-zip] [--no-uor-verify]
  node shdccp.js info   <in.shdccp>
  node shdccp.js address <file> [--realize auto|${realizations}] [--algo ${algos}] [--witness]
  node shdccp.js coords <κ-label | file> [--realize ...] [--algo ${algos}]
  node shdccp.js verify <in.shdccp>
  node shdccp.js benchmark [--codec auto|shd|deflate|brotli|store] [--level 1-9] [--analysis 0-2] [--large]

Examples:
  node shdccp.js encode ./data archive.shdccp --codec auto --chunk 8m
  node shdccp.js encode ./model.bin model.shdccp --seal          # fail-closed: proof-of-fidelity
  node shdccp.js decode archive.shdccp restored --force
  node shdccp.js address package.json --witness
  node shdccp.js coords sha256:7a38bf81...
  node shdccp.js verify archive.shdccp
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];
  if (!command || command === 'help' || command === '--help') {
    usage();
    return;
  }

  if (command === 'encode') {
    const input = args._[1];
    if (!input) throw new Error('Missing input');
    const output = args._[2];
    const result = await encodeInput(path.resolve(input), output ? path.resolve(output) : null, args);
    console.log(`Encoded:       ${result.manifest.originalName}`);
    if (result.zippedFiles !== undefined) console.log(`ZIP files:     ${result.zippedFiles}`);
    console.log(`Output:        ${result.outFile}`);
    console.log(`Input size:    ${formatBytes(result.manifest.originalSize)}`);
    console.log(`Output size:   ${formatBytes(result.outputSize)}`);
    console.log(`Ratio:         ${result.ratio.toFixed(2)}x`);
    console.log(`Throughput:    ${result.mbps.toFixed(1)} MB/s`);
    console.log(`SHA-256:       ${result.manifest.originalSha256}`);
    if (result.manifest.fidelity) {
      console.log(`Fidelity:      sealed (${result.manifest.fidelity.metric}, error ${result.manifest.fidelity.error})`);
    }
    if (result.manifest.uor) {
      console.log(`κ-manifest:    ${result.manifest.uor.manifest}`);
      console.log(`κ-container:   ${result.manifest.uor.container}`);
    }
    return;
  }

  if (command === 'decode') {
    const input = args._[1];
    if (!input) throw new Error('Missing input');
    const output = args._[2] ? path.resolve(args._[2]) : null;
    const result = await decodeFile(path.resolve(input), output, args);
    console.log(`Decoded:       ${result.manifest.originalName}`);
    console.log(`Output:        ${result.outPath}`);
    console.log(`Restored:      ${formatBytes(result.restoredBytes)}`);
    console.log(`Throughput:    ${result.mbps.toFixed(1)} MB/s`);
    console.log(`SHA-256:       ${result.manifest.originalSha256}`);
    if (result.uor && result.uor.present) {
      console.log(`UOR verify:    ${result.uor.ok ? 'PASS' : 'FAIL'} (${result.uor.algo})`);
    }
    return;
  }

  if (command === 'info') {
    const input = args._[1];
    if (!input) throw new Error('Missing input');
    await printInfo(path.resolve(input));
    return;
  }

  if (command === 'address') {
    const input = args._[1];
    if (!input) throw new Error('Missing input');
    await addressFile(path.resolve(input), args);
    return;
  }

  if (command === 'coords') {
    const input = args._[1];
    if (!input) throw new Error('Missing κ-label or file');
    // A κ-label is passed verbatim; anything else is resolved as a file path.
    await printCoordinates(uor.isKappaLabel(input) ? input : path.resolve(input), args);
    return;
  }

  if (command === 'verify') {
    const input = args._[1];
    if (!input) throw new Error('Missing input');
    await verifyContainerFile(path.resolve(input));
    return;
  }

  if (command === 'benchmark') {
    await runBenchmark(args);
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

if (require.main === module) {
  main().catch(err => fail(err.message));
}

// Library surface so the codec is reusable (and testable) without spawning the CLI.
module.exports = {
  VERSION,
  encodeInput,
  encodeFile,
  decodeFile,
  readManifest,
  compressChunk,
  decompressChunk,
  shdCompressChunk,
  shdDecompressChunk,
  classifyBlock,
  getShdOptions,
  crc32,
  parseSize,
  zipDirectory,
  unzipToDir,
  uor
};
