// Levea's autonomous mode (autonomous_edit, autonomous_edit_streaming,
// queue_edit, get_active_task) was removed: the server lists only the direct
// tools, describes only them, and answers a call of a removed tool with the
// direct-tool path, never "unknown tool". Runs against the built package:
// `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { TOOLS, REMOVED_AUTONOMOUS_TOOL_NAMES, DIRECT_TOOL_PATH, listedTools, handleLeveaMcpHttpRequest } from '../dist/server.js';

const REMOVED = ['autonomous_edit', 'autonomous_edit_streaming', 'queue_edit', 'get_active_task'];

/** initialize + tools/list (+ one optional tools/call) against the stdio server; returns the three results. */
async function session(env, call) {
  let posts = 0;
  const backend = http.createServer((req, res) => {
    if (req.method === 'POST') posts++;
    req.resume();
    req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ success: true, status: 'completed' })); });
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', ...env },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  const want = call ? 3 : 2;
  const results = {};
  try {
    await new Promise((resolve, reject) => {
      let buf = '';
      const guard = setTimeout(() => reject(new Error('server did not answer')), 15_000);
      child.stdout.on('data', (d) => {
        buf += d;
        for (const line of buf.split('\n').slice(0, -1)) {
          try { const m = JSON.parse(line); if (m.id) results[m.id] = m.result ?? m.error; } catch { /* partial */ }
        }
        buf = buf.split('\n').pop();
        if (Object.keys(results).length >= want) { clearTimeout(guard); resolve(); }
      });
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
      if (call) send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: call });
    });
  } finally {
    child.kill();
    backend.close();
  }
  return { init: results[1], list: results[2], call: results[3], posts };
}

test('the removed names are exactly the four autonomous tools, and none is a tool', () => {
  assert.deepEqual([...REMOVED_AUTONOMOUS_TOOL_NAMES].sort(), [...REMOVED].sort());
  const names = TOOLS.map((t) => t.name);
  for (const r of REMOVED) assert.ok(!names.includes(r), `${r} is still a tool`);
  assert.deepEqual(listedTools(), TOOLS);
});

test('tools/list is every tool, even with the old LEVEA_ENABLE_AUTONOMOUS variable set', async () => {
  for (const v of ['', '1']) {
    const s = await session({ LEVEA_ENABLE_AUTONOMOUS: v });
    assert.deepEqual(s.list.tools, JSON.parse(JSON.stringify(TOOLS)), `LEVEA_ENABLE_AUTONOMOUS=${v}`);
  }
});

test('no tool names a removed one anywhere in its description or schema', () => {
  for (const t of TOOLS) {
    const text = JSON.stringify(t);
    for (const r of REMOVED) assert.ok(!text.includes(r), `${t.name} still names ${r}`);
  }
});

for (const name of REMOVED) {
  test(`calling ${name} is a tool error naming the direct-tool path, and nothing reaches the backend`, async () => {
    const r = await session({ LEVEA_ENABLE_AUTONOMOUS: '1' }, { name, arguments: { prompt: 'x', project_id: 'p', video_url: 'https://example.com/a.mp4' } });
    assert.equal(r.call.isError, true);
    const text = r.call.content.map((c) => c.text).join('\n');
    assert.ok(text.includes(`${name} was removed`), text);
    assert.ok(text.includes(DIRECT_TOOL_PATH), text);
    assert.ok(!text.includes('Unknown tool'), text);
    assert.ok(!text.includes('LEVEA_ENABLE_AUTONOMOUS'), text);
    assert.equal(r.posts, 0);
  });
}

test('on a hosted (HTTP) server, a removed tool answers the same direct-tool path', async () => {
  let posts = 0;
  const backend = http.createServer((req, res) => { posts++; req.resume(); req.on('end', () => res.end('{}')); });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const mcp = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      void handleLeveaMcpHttpRequest(req, res, JSON.parse(b), { apiKey: 'test-key-123456', apiUrl: `http://127.0.0.1:${backend.address().port}` });
    });
  });
  await new Promise((r) => mcp.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${mcp.address().port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'queue_edit', arguments: { prompt: 'x' } } }),
    });
    const body = await res.text();
    const line = body.split('\n').find((l) => l.startsWith('data: ')) ?? body;
    const msg = JSON.parse(line.startsWith('data: ') ? line.slice(6) : line);
    assert.equal(msg.result.isError, true, body);
    const text = msg.result.content.map((c) => c.text).join('\n');
    assert.ok(text.includes('queue_edit was removed'), text);
    assert.ok(text.includes(DIRECT_TOOL_PATH), text);
    assert.equal(posts, 0);
  } finally {
    mcp.close();
    backend.close();
  }
});

test('the initialize instructions describe only the direct tools, whatever the old variable says', async () => {
  for (const v of ['', '1']) {
    const ins = (await session({ LEVEA_ENABLE_AUTONOMOUS: v })).init.instructions;
    for (const r of REMOVED) assert.ok(!ins.includes(r), `instructions name ${r}`);
    assert.ok(ins.startsWith('Levea edits real video in the cloud.') && ins.includes('You plan; the tools run each action'), ins);
    assert.ok(ins.includes('execute_batch'));
  }
});

test('manifest.json lists exactly the tools, with the server\'s own descriptions', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.tools, listedTools().map((t) => ({ name: t.name, description: t.description })));
});
