'use strict';

// Lossless round-trip is the Seed Hypothesis contract: the UOR layer must never
// perturb it. These tests encode→decode across every codec and a sweep of the
// parametric options (block / level / analysis) and assert byte-identity, plus
// that the embedded UOR verification passes.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const shdccp = require('../01_protocol/shdccp.js');

let workdir;

test.before(async () => {
  workdir = await fsp.mkdtemp(path.join(os.tmpdir(), 'shdccp-rt-'));
});

test.after(async () => {
  if (workdir) await fsp.rm(workdir, { recursive: true, force: true });
});

// Representative inputs exercising different block classifications.
function sampleData() {
  const text = Array.from({ length: 4000 }, (_, i) => `line=${i} status=ok msg="seed"\n`).join('');
  const json = JSON.stringify(Array.from({ length: 2000 }, (_, i) => ({ id: i, v: [i & 255, (i * 3) & 255] })));
  const zeros = Buffer.alloc(128 * 1024);
  const sparse = Buffer.alloc(128 * 1024);
  for (let i = 0; i < sparse.length; i += 512) sparse[i] = (i / 512) % 251 + 1;
  const repeated = Buffer.alloc(64 * 1024, 0x41);
  const random = crypto.randomBytes(128 * 1024);
  return {
    'text.log': Buffer.from(text),
    'data.json': Buffer.from(json),
    'zeros.bin': zeros,
    'sparse.bin': sparse,
    'repeated.bin': repeated,
    'random.bin': random
  };
}

const CODECS = ['auto', 'shd', 'deflate', 'brotli', 'store'];
// Parametric sweep — small but more than one point so we are not pinned to a single config.
const PARAM_SWEEP = [
  { level: '1', analysis: '0', block: '4k' },
  { level: '9', analysis: '2', block: '64k' }
];

const data = sampleData();

for (const codec of CODECS) {
  for (const params of PARAM_SWEEP) {
    test(`round-trip codec=${codec} level=${params.level} analysis=${params.analysis} block=${params.block}`, async () => {
      for (const [name, bytes] of Object.entries(data)) {
        const src = path.join(workdir, name);
        await fsp.writeFile(src, bytes);
        const container = path.join(workdir, `${name}.${codec}.${params.level}.${params.block}.shdccp`);
        const out = path.join(workdir, `${name}.${codec}.${params.level}.${params.block}.out`);

        await shdccp.encodeInput(src, container, { codec, ...params });
        const result = await shdccp.decodeFile(container, out, { force: true });

        const restored = await fsp.readFile(out);
        assert.ok(restored.equals(bytes), `${name}: bytes differ after ${codec}`);
        assert.equal(result.uor.present, true);
        assert.equal(result.uor.ok, true, `${name}: UOR verify failed`);
      }
    });
  }
}

test('directory input round-trips through zip-dir mode', async () => {
  const dir = path.join(workdir, 'tree');
  await fsp.mkdir(path.join(dir, 'sub'), { recursive: true });
  await fsp.writeFile(path.join(dir, 'a.txt'), 'alpha\n'.repeat(1000));
  await fsp.writeFile(path.join(dir, 'sub', 'b.json'), JSON.stringify({ k: 'v'.repeat(500) }));

  const container = path.join(workdir, 'tree.shdccp');
  const out = path.join(workdir, 'tree-out');
  await shdccp.encodeInput(dir, container, { codec: 'auto' });
  const result = await shdccp.decodeFile(container, out, { force: true });
  assert.equal(result.uor.ok, true);

  assert.equal((await fsp.readFile(path.join(out, 'a.txt'), 'utf8')), 'alpha\n'.repeat(1000));
  assert.equal((await fsp.readFile(path.join(out, 'sub', 'b.json'), 'utf8')), JSON.stringify({ k: 'v'.repeat(500) }));
});

test('a parametric σ-axis (blake3) flows through encode → verify', async () => {
  const src = path.join(workdir, 'algo.log');
  await fsp.writeFile(src, 'seed hypothesis '.repeat(2000));
  const container = path.join(workdir, 'algo.shdccp');
  await shdccp.encodeInput(src, container, { codec: 'auto', algo: 'blake3' });
  const { manifest } = await shdccp.readManifest(container);
  assert.equal(manifest.uor.algo, 'blake3');
  assert.equal(shdccp.uor.labelAlgo(manifest.uor.container), 'blake3');
  const report = await shdccp.uor.verifyContainer(manifest);
  assert.equal(report.ok, true);
});
