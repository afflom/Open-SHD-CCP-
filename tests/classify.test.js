'use strict';

// Block classification drives codec selection. These inputs are crafted to land
// deterministically in each class (verified against the live classifier), so the
// test pins the classification contract documented in docs/PROTOCOL_SPEC.md §7.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { classifyBlock } = require('../01_protocol/shdccp.js');

const BLOCK = 4096;

test('empty block', () => {
  assert.equal(classifyBlock(Buffer.alloc(0)).type, 'empty');
});

test('repeated block (constant fill)', () => {
  assert.equal(classifyBlock(Buffer.alloc(BLOCK, 0x41)).type, 'repeated');
  assert.equal(classifyBlock(Buffer.alloc(BLOCK, 0x00)).type, 'repeated');
});

test('sparse block (zero-heavy)', () => {
  const sparse = Buffer.alloc(BLOCK);
  for (let i = 0; i < sparse.length; i += 8) sparse[i] = (i % 250) + 1;
  const c = classifyBlock(sparse);
  assert.equal(c.type, 'sparse');
  assert.ok(c.zeroRatio >= 0.72);
});

test('text block (printable, low entropy)', () => {
  const text = Buffer.from(Array.from({ length: BLOCK }, (_, i) => 'abc def ghi '.charCodeAt(i % 12)));
  const c = classifyBlock(text);
  assert.equal(c.type, 'text');
  assert.ok(c.printableRatio >= 0.85);
  assert.ok(c.entropy < 7.7);
});

test('numeric block (strided, stride-4 correlation)', () => {
  const numeric = Buffer.alloc(BLOCK);
  for (let i = 0; i < BLOCK / 4; i++) {
    numeric[i * 4] = i & 255;
    numeric[i * 4 + 1] = (i >> 8) & 255;
  }
  const c = classifyBlock(numeric);
  assert.equal(c.type, 'numeric');
  assert.ok(c.delta4Ratio >= 0.24);
});

test('delta block (first-order smooth signal)', () => {
  const delta = Buffer.alloc(BLOCK);
  for (let i = 0; i < delta.length; i++) delta[i] = i % 100;
  const c = classifyBlock(delta);
  assert.equal(c.type, 'delta');
  assert.ok(c.delta1Ratio >= 0.30);
});

test('random block (high entropy)', () => {
  const c = classifyBlock(crypto.randomBytes(64 * 1024));
  assert.equal(c.type, 'random');
  assert.ok(c.entropy >= 7.85);
});
