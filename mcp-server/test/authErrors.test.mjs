// A 401 is the key being refused; a 403 is a call the key may not make (no
// active subscription, a file the caller does not own). Only a 401 tells the
// agent to replace its key; a 403 reports the server's own reason. Runs
// against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

/** One tools/call against the stdio server, the backend answering every request with `status` / `body`; returns the tool result's text. */
async function callTool(name, args, status, body) {
  const backend = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); });
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off' },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  try {
    const result = await new Promise((resolve, reject) => {
      let buf = '';
      const guard = setTimeout(() => reject(new Error('server did not answer')), 15_000);
      child.stdout.on('data', (d) => {
        buf += d;
        for (const line of buf.split('\n').slice(0, -1)) {
          try { const m = JSON.parse(line); if (m.id === 2) { clearTimeout(guard); resolve(m.result ?? m.error); } } catch { /* partial */ }
        }
        buf = buf.split('\n').pop();
      });
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } });
    });
    return { isError: result.isError === true, code: result.structuredContent?.failureCode, text: (result.content || []).map((c) => c.text || '').join('\n') };
  } finally {
    child.kill();
    backend.close();
  }
}

test('a 403 reports the server\'s reason and never calls the key invalid', async () => {
  const r = await callTool('transcribe_asset', { fileName: 'someone-else/clip.mp4' }, 403, { success: false, error: 'Unauthorized — you do not own this file', failureCode: 'FILE_NOT_OWNED' });
  assert.equal(r.isError, true);
  assert.equal(r.code, 'FILE_NOT_OWNED');
  assert.ok(r.text.includes('HTTP 403'), r.text);
  assert.ok(r.text.includes('you do not own this file'), r.text);
  assert.ok(!r.text.includes('invalid or revoked'), r.text);
  assert.ok(!r.text.includes('Do not retry with the same key'), r.text);
});

test('a 403 for a missing subscription says so', async () => {
  const r = await callTool('list_projects', {}, 403, { success: false, error: 'No active subscription. Please upgrade your plan.', code: 'SUBSCRIPTION_REQUIRED' });
  assert.equal(r.isError, true);
  assert.equal(r.code, 'SUBSCRIPTION_REQUIRED');
  assert.ok(r.text.includes('No active subscription'), r.text);
  assert.ok(!r.text.includes('invalid or revoked'), r.text);
});

test('a 401 is still the refused-key error', async () => {
  const r = await callTool('transcribe_asset', { fileName: 'mine/clip.mp4' }, 401, { success: false, error: 'Invalid API key' });
  assert.equal(r.isError, true);
  assert.equal(r.code, 'API_KEY_REJECTED');
  assert.ok(r.text.includes('invalid or revoked'), r.text);
  assert.ok(r.text.includes('Do not retry with the same key'), r.text);
});
