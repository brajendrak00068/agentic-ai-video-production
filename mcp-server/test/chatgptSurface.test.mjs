// The ChatGPT / Codex directory surface (LeveaClientConfig.surface 'chatgpt'):
// one tool per operation, closed inputs, every hint stated (OpenAI plugin
// guidelines 6.1-6.3). Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleLeveaMcpHttpRequest, listedTools } from '../dist/server.js';

const tools = listedTools('chatgpt');
const byName = (n) => tools.find((t) => t.name === n);

/** Calls one tool on the surface; returns the reply and what reached the API. */
async function call(name, args, answer = { success: true, message: 'ok' }) {
  const seen = [];
  const listen = async (handler) => {
    const s = http.createServer(handler);
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    return s;
  };
  const read = async (req) => { let b = ''; for await (const c of req) b += c; return b ? JSON.parse(b) : {}; };
  const api = await listen(async (req, res) => {
    seen.push(await read(req));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(answer));
  });
  const config = { apiKey: 'test-key-123456', apiUrl: `http://127.0.0.1:${api.address().port}`, clientLabel: 'test', surface: 'chatgpt' };
  const mcp = await listen(async (req, res) => handleLeveaMcpHttpRequest(req, res, await read(req), config));
  try {
    const res = await fetch(`http://127.0.0.1:${mcp.address().port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    const text = await res.text();
    const line = text.split('\n').find((l) => l.startsWith('data:'));
    return { reply: JSON.parse(line ? line.slice(5) : text), sent: JSON.stringify(seen), calls: seen.length };
  } finally {
    api.close();
    mcp.close();
  }
}

test('every tool states its three hints, and a read is never destructive', () => {
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length);
  for (const t of tools) {
    assert.ok(t.title && t.description, t.name);
    for (const hint of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof t.annotations[hint], 'boolean', `${t.name} ${hint}`);
    assert.ok(!(t.annotations.readOnlyHint && t.annotations.destructiveHint), t.name);
  }
});

test('no generic executor, action search or schema lookup is listed or runs', async () => {
  for (const name of ['execute_action', 'execute_batch', 'search_tools', 'get_action_schema', 'edit_timeline', 'load_skill']) {
    assert.equal(byName(name), undefined, name);
    const { reply, calls } = await call(name, { project_id: 'p', action: 'TRIM_LAYER' });
    assert.ok(reply.error, name);
    assert.equal(calls, 0, name);
  }
});

test('no tool lets the caller name an action, and every input is closed', async () => {
  for (const t of tools) {
    assert.equal(t.inputSchema.additionalProperties, false, t.name);
    for (const field of ['actions', 'action_params', 'scene']) assert.equal(t.inputSchema.properties[field], undefined, `${t.name}.${field}`);
    // asset_upload_url's own upload steps are a closed list; no other tool has such a field.
    if (t.inputSchema.properties.action) assert.ok(t.name === 'asset_upload_url' && t.inputSchema.properties.action.enum.includes('confirm'), t.name);
  }
  const { reply, calls } = await call('trim_layer', { project_id: 'p', layer_id: 'v', action: 'DELETE_LAYER' });
  assert.equal(reply.result.isError, true);
  assert.equal(calls, 0);
});

test('nothing in a listed tool names a tool that is not here', () => {
  const absent = listedTools().map((t) => t.name).filter((n) => !byName(n));
  for (const t of tools) for (const n of absent) assert.ok(!JSON.stringify(t).includes(n), `${t.name} names ${n}`);
});

test('an edit tool runs its own action with the fields given', async () => {
  const { sent } = await call('trim_layer', { project_id: 'p', layer_id: 'v', seconds: 2, edge: 'start' });
  assert.ok(sent.includes('"TRIM_LAYER"') && sent.includes('"seconds":2'), sent);
  assert.ok((await call('export_video', { project_id: 'p' })).sent.includes('"EXPORT_VIDEO"'));
});

test('a missing required field is refused before anything is sent', async () => {
  for (const [name, args] of [['trim_layer', { layer_id: 'v' }], ['import_video', {}], ['create_brand_kit', { name: 'Kit' }]]) {
    const { reply, calls } = await call(name, args);
    assert.equal(reply.result.isError, true, name);
    assert.equal(calls, 0, name);
  }
});

test('import_video takes a URL or the files attached to the chat', async () => {
  assert.deepEqual(byName('import_video')._meta, { 'openai/fileParams': ['files'] });
  assert.ok((await call('import_video', { video_url: 'https://example.com/a.mp4' })).sent.includes('https://example.com/a.mp4'));
});

test('a reply names the tool that was called and none that is not here', async () => {
  const { reply } = await call('trim_layer', { project_id: 'p', layer_id: 'v' }, {
    success: false, error: 'Pass project_id on every later call (execute_action / execute_batch / render_preview). See get_action_schema or search_tools; send execute_action again.', url: 'https://example.com/a.mp4',
  });
  const text = JSON.stringify(reply.result);
  for (const n of ['execute_action', 'execute_batch', 'get_action_schema', 'search_tools']) assert.ok(!text.includes(n), text);
  assert.ok(reply.result.content[0].text.includes('trim_layer') && text.includes('https://example.com/a.mp4'), text);
});

test('account and trace ids are left out of a reply, in the text copy too', async () => {
  const { reply } = await call('get_project', { project_id: 'p' }, { success: true, project: { id: 'p', name: 'Demo', user_id: 'someone@example.com', orgId: 'someone@example.com' } });
  const text = JSON.stringify(reply.result);
  assert.ok(text.includes('Demo') && !text.includes('someone@example.com'), text);
});

test('render_preview gives its frames to the card ChatGPT shows, and other surfaces get no card', async () => {
  const uri = byName('render_preview')._meta.ui.resourceUri;
  for (const t of tools) assert.equal(Boolean(t._meta?.ui), t.name === 'render_preview', t.name);
  assert.ok(!JSON.stringify(listedTools('editing')).includes('ui://') && !JSON.stringify(listedTools()).includes('ui://'));

  const image = { type: 'image', data: 'QUJD', mimeType: 'image/jpeg' };
  const { reply } = await call('render_preview', { project_id: 'p', timestamps: [2] },
    { success: true, message: 'ok', frames: [{ index: 1, timestamp: 2, base64: 'QUJD', mimeType: 'image/jpeg' }], mcpContent: [image] });
  assert.deepEqual(reply.result._meta['levea/frames'], [{ data: 'QUJD', mimeType: 'image/jpeg', time: 2 }]);
  assert.ok(!JSON.stringify(reply.result.structuredContent).includes('QUJD'));

  const read = async (surface, method, params) => {
    const s = http.createServer(async (req, res) => {
      let b = ''; for await (const c of req) b += c;
      return handleLeveaMcpHttpRequest(req, res, JSON.parse(b), { apiKey: 'test-key-123456', apiUrl: 'http://127.0.0.1:1', clientLabel: 'test', surface });
    });
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    try {
      const res = await fetch(`http://127.0.0.1:${s.address().port}/`, {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      });
      const text = await res.text();
      const line = text.split('\n').find((l) => l.startsWith('data:'));
      return JSON.parse(line ? line.slice(5) : text);
    } finally { s.close(); }
  };
  assert.equal((await read('chatgpt', 'resources/list', {})).result.resources[0].uri, uri);
  const card = (await read('chatgpt', 'resources/read', { uri })).result.contents[0];
  assert.equal(card.mimeType, 'text/html;profile=mcp-app');
  assert.ok(card.text.includes('levea/frames') && card._meta.ui.domain);
  assert.ok((await read('chatgpt', 'resources/read', { uri: 'ui://other' })).error);
  assert.ok((await read('editing', 'resources/list', {})).error);
});
