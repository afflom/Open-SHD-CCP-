#!/usr/bin/env node
'use strict';

const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const PORT = Number(process.env.SHDCCP_GUI_PORT || process.argv[2] || 8787);
const CLI = path.join(__dirname, 'shdccp.js');
const MAX_BODY = 1024 * 1024;

function send(res, status, body, type = 'application/json') {
  const data = type === 'application/json' ? JSON.stringify(body) : body;
  res.writeHead(status, {
    'content-type': `${type}; charset=utf-8`,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > MAX_BODY) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON request'));
      }
    });
    req.on('error', reject);
  });
}

function runCli(args) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [CLI, ...args], {
      cwd: __dirname,
      windowsHide: true
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', err => {
      resolve({ ok: false, code: -1, stdout, stderr: err.message, ms: Date.now() - started });
    });
    child.on('close', code => {
      resolve({ ok: code === 0, code, stdout, stderr, ms: Date.now() - started });
    });
  });
}

function requireString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} is required`);
  return value.trim();
}

function existsInfo(target) {
  const full = path.resolve(target);
  if (!fs.existsSync(full)) return { exists: false, path: full };
  const stat = fs.statSync(full);
  return {
    exists: true,
    path: full,
    type: stat.isDirectory() ? 'directory' : stat.isFile() ? 'file' : 'other',
    size: stat.size,
    modified: stat.mtime.toISOString()
  };
}

function buildEncodeArgs(body) {
  const args = ['encode', requireString(body.input, 'Input path')];
  if (body.output && String(body.output).trim()) args.push(String(body.output).trim());
  const codec = body.codec || 'auto';
  if (!['auto', 'shd', 'deflate', 'brotli', 'store'].includes(codec)) throw new Error('Invalid codec');
  args.push('--codec', codec);
  if (body.chunk && String(body.chunk).trim()) args.push('--chunk', String(body.chunk).trim());
  if (body.algo && String(body.algo).trim()) args.push('--algo', String(body.algo).trim());
  if (body.noUor) args.push('--no-uor');
  if (body.keepZip) args.push('--keep-zip');
  return args;
}

function buildDecodeArgs(body) {
  const args = ['decode', requireString(body.input, 'Container path')];
  if (body.output && String(body.output).trim()) args.push(String(body.output).trim());
  if (body.force) args.push('--force');
  if (body.keepZip) args.push('--keep-zip');
  return args;
}

function buildAddressArgs(params) {
  const args = ['address', requireString(params.get('file'), 'File path')];
  const realize = (params.get('realize') || '').trim();
  const algo = (params.get('algo') || '').trim();
  if (realize) args.push('--realize', realize);
  if (algo) args.push('--algo', algo);
  if (params.get('witness') === 'true') args.push('--witness');
  return args;
}

async function routeApi(req, res, url) {
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      send(res, 200, { ok: true, cwd: __dirname, cli: CLI, port: PORT });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/exists') {
      send(res, 200, existsInfo(requireString(url.searchParams.get('path'), 'Path')));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/info') {
      const file = requireString(url.searchParams.get('file'), 'Container file');
      const result = await runCli(['info', file]);
      send(res, result.ok ? 200 : 400, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/encode') {
      const body = await readBody(req);
      const result = await runCli(buildEncodeArgs(body));
      send(res, result.ok ? 200 : 400, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/decode') {
      const body = await readBody(req);
      const result = await runCli(buildDecodeArgs(body));
      send(res, result.ok ? 200 : 400, result);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/address') {
      const result = await runCli(buildAddressArgs(url.searchParams));
      send(res, result.ok ? 200 : 400, result);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/verify') {
      const file = requireString(url.searchParams.get('file'), 'Container file');
      const result = await runCli(['verify', file]);
      send(res, result.ok ? 200 : 400, result);
      return;
    }

    send(res, 404, { ok: false, error: 'Unknown API route' });
  } catch (err) {
    send(res, 400, { ok: false, error: err.message });
  }
}

const html = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SHD-CCP</title>
<style>
  :root {
    color-scheme: dark;
    --bg: #090a0e;
    --panel: #10131a;
    --panel2: #151923;
    --line: #2b3342;
    --text: #e8edf5;
    --muted: #8d98aa;
    --accent: #37d0b2;
    --warn: #e6bd4a;
    --bad: #ff6275;
    --good: #66dc8c;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
    font: 13px/1.45 ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif;
  }
  .app {
    display: grid;
    grid-template-columns: 310px minmax(0, 1fr);
    gap: 14px;
    padding: 14px;
    min-height: 100vh;
  }
  aside, main, .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  aside { padding: 14px; }
  main {
    display: grid;
    grid-template-rows: auto 1fr;
    min-width: 0;
  }
  h1, h2, p { margin: 0; }
  h1 { color: var(--accent); font-size: 22px; letter-spacing: 0; }
  h2 { font-size: 13px; color: var(--muted); margin-bottom: 10px; text-transform: uppercase; }
  .sub { color: var(--muted); margin-top: 4px; }
  .tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    margin: 16px 0 14px;
  }
  .tab {
    border: 1px solid var(--line);
    background: var(--panel2);
    color: var(--text);
    border-radius: 6px;
    padding: 9px;
    cursor: pointer;
  }
  .tab.active {
    border-color: var(--accent);
    color: var(--accent);
  }
  .form { display: none; }
  .form.active { display: block; }
  label {
    display: block;
    color: var(--muted);
    font-size: 12px;
    margin: 11px 0 5px;
  }
  input, select {
    width: 100%;
    border: 1px solid var(--line);
    background: #090c12;
    color: var(--text);
    border-radius: 6px;
    padding: 10px;
    font: 13px/1.3 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  input[type="checkbox"] {
    width: auto;
    margin-right: 8px;
  }
  .inline {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .check {
    display: flex;
    align-items: center;
    color: var(--muted);
    margin-top: 10px;
  }
  button.primary {
    width: 100%;
    border: 0;
    background: var(--accent);
    color: #04110e;
    font-weight: 800;
    border-radius: 6px;
    padding: 11px;
    margin-top: 14px;
    cursor: pointer;
  }
  button.primary:disabled { opacity: .45; cursor: wait; }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    border-bottom: 1px solid var(--line);
    padding: 14px;
  }
  .status {
    color: var(--muted);
    white-space: nowrap;
  }
  .content {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-auto-rows: min-content;
    gap: 10px;
    padding: 14px;
    overflow: auto;
  }
  .card { padding: 12px; background: var(--panel2); min-width: 0; }
  .card .k { color: var(--muted); font-size: 11px; }
  .card .v { margin-top: 5px; font: 16px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-wrap: anywhere; }
  .output {
    grid-column: 1 / -1;
    background: #07090e;
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px;
    min-height: 320px;
    white-space: pre-wrap;
    overflow: auto;
    font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .ok { color: var(--good); }
  .err { color: var(--bad); }
  .hint {
    margin-top: 12px;
    color: var(--muted);
    font-size: 12px;
  }
  @media (max-width: 920px) {
    .app { grid-template-columns: 1fr; }
    .content { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 560px) {
    .content, .inline { grid-template-columns: 1fr; }
    .toolbar { align-items: flex-start; flex-direction: column; }
  }
</style>
</head>
<body>
<div class="app">
  <aside>
    <h1>SHD-CCP</h1>
    <p class="sub">Lossless file, ZIP, and folder container</p>

    <div class="tabs">
      <button class="tab active" data-tab="encode">Encode</button>
      <button class="tab" data-tab="decode">Decode</button>
      <button class="tab" data-tab="info">Info</button>
      <button class="tab" data-tab="address">Address</button>
      <button class="tab" data-tab="verify">Verify</button>
    </div>

    <section class="form active" id="encode">
      <h2>Encode</h2>
      <label>Input file or folder path</label>
      <input id="encInput" placeholder="C:\path\file.zip or C:\path\folder">
      <label>Output .shdccp path</label>
      <input id="encOutput" placeholder="optional, auto if blank">
      <div class="inline">
        <div>
          <label>Codec</label>
          <select id="encCodec">
            <option value="auto">auto</option>
            <option value="shd">shd</option>
            <option value="deflate">deflate</option>
            <option value="brotli">brotli</option>
            <option value="store">store</option>
          </select>
        </div>
        <div>
          <label>Chunk size</label>
          <input id="encChunk" value="4m">
        </div>
      </div>
      <div class="inline">
        <div>
          <label>σ-axis (UOR algorithm)</label>
          <select id="encAlgo">
            <option value="sha256">sha256</option>
            <option value="blake3">blake3</option>
            <option value="sha3-256">sha3-256</option>
            <option value="keccak256">keccak256</option>
            <option value="sha512">sha512</option>
          </select>
        </div>
        <div>
          <label class="check" style="margin-top:28px"><input id="encNoUor" type="checkbox">Disable UOR block</label>
        </div>
      </div>
      <label class="check"><input id="encKeepZip" type="checkbox">Keep temporary ZIP for folders</label>
      <button class="primary" data-action="encode">Encode</button>
      <p class="hint">Existing ZIP files are treated as ordinary binary files and restored byte-for-byte.</p>
    </section>

    <section class="form" id="decode">
      <h2>Decode</h2>
      <label>Container path</label>
      <input id="decInput" placeholder="C:\path\archive.shdccp">
      <label>Output file or folder path</label>
      <input id="decOutput" placeholder="optional, auto if blank">
      <label class="check"><input id="decForce" type="checkbox" checked>Overwrite output if it exists</label>
      <label class="check"><input id="decKeepZip" type="checkbox">Keep decoded internal ZIP for folders</label>
      <button class="primary" data-action="decode">Decode</button>
    </section>

    <section class="form" id="info">
      <h2>Info</h2>
      <label>Container path</label>
      <input id="infoInput" placeholder="C:\path\archive.shdccp">
      <button class="primary" data-action="info">Inspect</button>
    </section>

    <section class="form" id="address">
      <h2>Address</h2>
      <label>File path</label>
      <input id="addrInput" placeholder="C:\path\file.json">
      <div class="inline">
        <div>
          <label>Realization</label>
          <select id="addrRealize">
            <option value="auto">auto</option>
            <option value="json">json</option>
            <option value="cbor">cbor</option>
            <option value="xml">xml</option>
            <option value="asn1">asn1</option>
            <option value="sexp">sexp</option>
            <option value="schema-document">schema-document</option>
            <option value="schema-photo">schema-photo</option>
            <option value="schema-signed">schema-signed</option>
          </select>
        </div>
        <div>
          <label>σ-axis (algorithm)</label>
          <select id="addrAlgo">
            <option value="sha256">sha256</option>
            <option value="blake3">blake3</option>
            <option value="sha3-256">sha3-256</option>
            <option value="keccak256">keccak256</option>
            <option value="sha512">sha512</option>
          </select>
        </div>
      </div>
      <label class="check"><input id="addrWitness" type="checkbox" checked>Emit verifiable witness (certify_from_trace)</label>
      <button class="primary" data-action="address">Address</button>
      <p class="hint">Emits a κ-label content address for the file under the chosen canonical form and σ-axis.</p>
    </section>

    <section class="form" id="verify">
      <h2>Verify</h2>
      <label>Container path</label>
      <input id="verifyInput" placeholder="C:\path\archive.shdccp">
      <button class="primary" data-action="verify">Verify</button>
      <p class="hint">Re-derives the UOR κ-labels and re-checks every chunk + full-file digest.</p>
    </section>
  </aside>

  <main>
    <div class="toolbar">
      <div>
        <h2 style="margin:0;color:var(--accent)">Operation Result</h2>
        <p class="sub" id="lastPath">Ready</p>
      </div>
      <div class="status" id="status">Idle</div>
    </div>
    <div class="content">
      <div class="card"><div class="k">Result</div><div class="v" id="resultState">-</div></div>
      <div class="card"><div class="k">Elapsed</div><div class="v" id="elapsed">-</div></div>
      <div class="card"><div class="k">Input</div><div class="v" id="inputState">-</div></div>
      <div class="card"><div class="k">Mode</div><div class="v" id="modeState">-</div></div>
      <pre class="output" id="output">Run an operation to see CLI output here.</pre>
    </div>
  </main>
</div>

<script>
const $ = id => document.getElementById(id);
const tabs = document.querySelectorAll('.tab');
const forms = document.querySelectorAll('.form');
const buttons = document.querySelectorAll('button.primary');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    forms.forEach(f => f.classList.remove('active'));
    tab.classList.add('active');
    $(tab.dataset.tab).classList.add('active');
  });
});

function setBusy(busy) {
  buttons.forEach(button => button.disabled = busy);
  $('status').textContent = busy ? 'Running...' : 'Idle';
}

function renderResult(action, result, inputPath) {
  const text = [result.stdout || '', result.stderr || '', result.error || ''].filter(Boolean).join('\n');
  $('output').textContent = text || '(no output)';
  $('output').className = 'output ' + (result.ok ? 'ok' : 'err');
  $('resultState').textContent = result.ok ? 'OK' : 'Failed';
  $('elapsed').textContent = typeof result.ms === 'number' ? (result.ms / 1000).toFixed(2) + 's' : '-';
  $('inputState').textContent = inputPath || '-';
  $('modeState').textContent = action;
  $('lastPath').textContent = inputPath || 'Ready';
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  data.ok = data.ok && res.ok;
  return data;
}

async function run(action) {
  setBusy(true);
  try {
    let result;
    let inputPath;
    if (action === 'encode') {
      inputPath = $('encInput').value.trim();
      result = await postJson('/api/encode', {
        input: inputPath,
        output: $('encOutput').value.trim(),
        codec: $('encCodec').value,
        chunk: $('encChunk').value.trim(),
        algo: $('encAlgo').value,
        noUor: $('encNoUor').checked,
        keepZip: $('encKeepZip').checked
      });
    } else if (action === 'decode') {
      inputPath = $('decInput').value.trim();
      result = await postJson('/api/decode', {
        input: inputPath,
        output: $('decOutput').value.trim(),
        force: $('decForce').checked,
        keepZip: $('decKeepZip').checked
      });
    } else if (action === 'address') {
      inputPath = $('addrInput').value.trim();
      const q = new URLSearchParams({
        file: inputPath,
        realize: $('addrRealize').value,
        algo: $('addrAlgo').value,
        witness: String($('addrWitness').checked)
      });
      const res = await fetch('/api/address?' + q.toString());
      result = await res.json();
      result.ok = result.ok && res.ok;
    } else if (action === 'verify') {
      inputPath = $('verifyInput').value.trim();
      const res = await fetch('/api/verify?file=' + encodeURIComponent(inputPath));
      result = await res.json();
      result.ok = result.ok && res.ok;
    } else {
      inputPath = $('infoInput').value.trim();
      const res = await fetch('/api/info?file=' + encodeURIComponent(inputPath));
      result = await res.json();
      result.ok = result.ok && res.ok;
    }
    renderResult(action, result, inputPath);
  } catch (err) {
    renderResult(action, { ok: false, error: err.message }, '');
  } finally {
    setBusy(false);
  }
}

document.querySelectorAll('[data-action]').forEach(button => {
  button.addEventListener('click', () => run(button.dataset.action));
});

fetch('/api/health')
  .then(r => r.json())
  .then(data => { $('status').textContent = data.ok ? 'Connected' : 'Unavailable'; })
  .catch(() => { $('status').textContent = 'Unavailable'; });
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  if (url.pathname.startsWith('/api/')) {
    routeApi(req, res, url);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/') {
    send(res, 200, html, 'text/html');
    return;
  }
  send(res, 404, 'Not found', 'text/plain');
});

server.listen(PORT, HOST, () => {
  console.log(`SHD-CCP GUI running at http://${HOST}:${PORT}`);
});
