// A direct call still running at the end of its deadline reports how long this tool call waited for it in total,
// its first POST included: a 52 s execute_batch said "waited 2 s for it" (dev 2026-12-16), because the count started
// only when polling began after the 202. Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

test('execute_batch still running reports the whole call as its wait, the slow first answer included', async () => {
  const backend = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url.includes('/task-status/')) {
      res.end(JSON.stringify({ status: 'running', taskId: 'dc_slow', retryAfterSec: 1 }));
      return;
    }
    // The first answer comes after 3 s: the call has been running that long before any poll.
    setTimeout(() => {
      res.statusCode = 202;
      res.end(JSON.stringify({ success: false, status: 'running', type: 'still_running', failureCode: 'STILL_RUNNING', taskId: 'dc_slow', callId: 'dc_slow', projectId: 'p1', retryAfterSec: 1 }));
    }, 3_000);
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', LEVEA_ENABLE_AUTONOMOUS: '', LEVEA_REQUEST_TIMEOUT_MS: '5000' },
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
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'execute_batch', arguments: { project_id: 'p1', actions: [{ action: 'ADD_MARKER', params: { time: 1 } }] } } });
    });
  } finally {
    child.kill();
    backend.close();
  }
  const waited = result.structuredContent?.waitedSec;
  assert.equal(typeof waited, 'number', JSON.stringify(result));
  assert.ok(waited >= 4, `waitedSec ${waited} counts only the polling after the first answer`);
  const text = result.content.map((c) => c.text ?? '').join('\n');
  assert.ok(text.includes(`waited ${waited} s for it`), text);
});
