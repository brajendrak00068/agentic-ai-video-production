// The editing-only surface (LeveaClientConfig.surface 'editing'): separate read,
// edit and export tools, no generation, and the API told so on every request.
// Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleLeveaMcpHttpRequest, listedTools } from '../dist/server.js';

const tools = listedTools('editing');
const byName = (n) => tools.find((t) => t.name === n);

/** Runs one MCP request on the surface; returns its result and what reached the API. */
async function rpc(method, params, surface = 'editing') {
  const seen = [];
  const listen = async (handler) => {
    const s = http.createServer(handler);
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    return s;
  };
  const read = async (req) => { let b = ''; for await (const c of req) b += c; return b ? JSON.parse(b) : {}; };
  const api = await listen(async (req, res) => {
    seen.push({ url: req.url, headers: req.headers, body: await read(req) });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ success: true, message: 'ok' }));
  });
  const config = { apiKey: 'test-key-123456', apiUrl: `http://127.0.0.1:${api.address().port}`, clientLabel: 'levea-mcp-hosted', ...(surface ? { surface } : {}) };
  const mcp = await listen(async (req, res) => handleLeveaMcpHttpRequest(req, res, await read(req), config));
  try {
    const res = await fetch(`http://127.0.0.1:${mcp.address().port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const text = await res.text();
    const line = text.split('\n').find((l) => l.startsWith('data:'));
    return { reply: JSON.parse(line ? line.slice(5) : text), seen };
  } finally {
    api.close();
    mcp.close();
  }
}
const call = (name, args, surface) => rpc('tools/call', { name, arguments: args }, surface);

test('every tool has a title, a read or destructive hint and a short name', () => {
  for (const t of tools) {
    assert.ok(t.title && t.annotations.title === t.title, `${t.name} title`);
    assert.equal(typeof t.annotations.readOnlyHint, 'boolean', t.name);
    if (!t.annotations.readOnlyHint) assert.equal(typeof t.annotations.destructiveHint, 'boolean', t.name);
    assert.ok(t.name.length <= 64);
  }
});

test('the tools that read and change in one call, and the playbooks, are not offered', async () => {
  for (const name of ['execute_action', 'execute_batch', 'load_skill', 'search_skills', 'create_shader_effect']) {
    assert.equal(byName(name), undefined, name);
    const { reply, seen } = await call(name, {});
    assert.ok(reply.error, `${name} is refused`);
    assert.equal(seen.length, 0, `${name} never reaches the API`);
  }
});

test('reads, edits and exports each tell the API which steps they may run', async () => {
  const read = (await call('read_project', { project_id: 'p', reads: [{ action: 'VERIFY_EDIT' }], step_access: 'edit' })).seen[0];
  assert.equal(read.headers['x-levea-surface'], 'editing');
  assert.ok(JSON.stringify(read.body).includes('"step_access":"read"'), 'the caller cannot widen it');
  assert.ok(!JSON.stringify(read.body).includes('"step_access":"edit"'));
  const edit = (await call('edit_timeline', { project_id: 'p', edits: [{ action: 'TRIM_LAYER' }] })).seen[0];
  assert.ok(JSON.stringify(edit.body).includes('"step_access":"edit"'));
  const out = (await call('export_video', { project_id: 'p' })).seen[0];
  assert.ok(JSON.stringify(out.body).includes('"step_access":"export"'));
});

test('source_map on this surface only reads: a video URL is not passed on', async () => {
  const { seen } = await call('source_map', { project_id: 'p', video_url: 'https://example.com/a.mp4' });
  assert.ok(!JSON.stringify(seen[0].body).includes('example.com'));
});

test('the default surface is unchanged and sends no surface header', async () => {
  const { seen } = await call('execute_batch', { project_id: 'p', actions: [{ action: 'TRIM_LAYER' }] }, null);
  assert.equal(seen[0].headers['x-levea-surface'], undefined);
});
