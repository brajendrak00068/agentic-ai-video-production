// A direct call whose answer does not arrive within this call's own deadline (LEVEA_REQUEST_TIMEOUT_MS) is still
// running on Levea, not aborted: prod 2026-12-15, a STYLE_CAPTIONS and an EXPORT_VIDEO on a 25-min project came back
// to the agent as "The request was aborted" (hosted MCP, 52 s deadline) though both had committed. The answer is an
// in-progress result (type still_running) that tells the agent to resend the identical call.
// Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

test('execute_batch past its own deadline answers still running, not "request was aborted"', async () => {
  const backend = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    // Levea keeps working past the client's 2 s deadline (its 202 comes at its own budget, later).
    setTimeout(() => {
      res.statusCode = 202;
      res.end(JSON.stringify({ success: false, status: 'running', type: 'still_running', failureCode: 'STILL_RUNNING', taskId: 'dc_late', callId: 'dc_late', projectId: 'p1' }));
    }, 6_000).unref();
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', LEVEA_REQUEST_TIMEOUT_MS: '2000' },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  let result;
  try {
    result = await new Promise((resolve, reject) => {
      let buf = '';
      const guard = setTimeout(() => reject(new Error('server did not answer')), 20_000);
      child.stdout.on('data', (d) => {
        buf += d;
        for (const line of buf.split('\n').slice(0, -1)) {
          try { const m = JSON.parse(line); if (m.id === 2) { clearTimeout(guard); resolve(m.result ?? m.error); } } catch { /* partial */ }
        }
        buf = buf.split('\n').pop();
      });
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'execute_batch', arguments: { project_id: 'p1', actions: [{ action: 'STYLE_CAPTIONS', params: { style: 'film-subtitle' } }] } } });
    });
  } finally {
    child.kill();
    backend.closeAllConnections?.();
    backend.close();
  }
  assert.notEqual(result.isError, true, JSON.stringify(result));
  assert.equal(result.structuredContent?.type, 'still_running', JSON.stringify(result.structuredContent));
  assert.equal(result.structuredContent?.status, 'running');
  assert.equal(result.structuredContent?.projectId, 'p1');
  const text = result.content.map((c) => c.text ?? '').join('\n');
  assert.ok(text.startsWith('⏳ execute_batch is still running on Levea'), text);
  assert.ok(!text.toLowerCase().includes('aborted'), text);
});
