// A waiting status check returns within the status wait (LEVEA_STATUS_WAIT_MS, default 45 s), never at an MCP
// host's tool timeout: check_job_status { wait: true } on a 59 s export blocked 162 s on 2026-12-11 (it waited up
// to 600 s). check_task_status passes detail: "full" to the backend (it was dropped, so the full reply of a direct
// call could not be read). Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

/** One tools/call against the stdio server; returns the result, every request URL the backend got and the time it took. */
async function callTool(name, args, env = {}) {
  const urls = [];
  const backend = http.createServer((req, res) => {
    urls.push(req.url);
    res.setHeader('content-type', 'application/json');
    if (req.url.includes('/jobs/')) {
      res.end(JSON.stringify({ success: true, jobId: '4242', status: 'rendering', progress: 40, message: 'Rendering frames' }));
      return;
    }
    res.end(JSON.stringify({ success: true, status: 'completed', taskId: 'dc_abc', result: { success: true, observation: 'done' } }));
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', ...env },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  let result;
  const started = Date.now();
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
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } });
    });
  } finally {
    child.kill();
    backend.close();
  }
  return { result, urls, ms: Date.now() - started };
}

test('check_job_status { wait: true } on a job still rendering answers at the end of the status wait, with its progress', async () => {
  const { result, urls, ms } = await callTool('check_job_status', { job_id: '4242', wait: true }, { LEVEA_STATUS_WAIT_MS: '1500' });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  const text = result.content.map((c) => c.text ?? '').join('\n');
  assert.match(text, /rendering \(40%\)/);
  assert.match(text, /Still running after a 2 s wait/);
  assert.match(text, /check_job_status \{ job_id: "4242", wait: true \}/);
  assert.equal(result.structuredContent.stillRunning, true);
  assert.ok(ms < 12_000, `the wait took ${ms} ms`);
  assert.ok(urls.filter((u) => u.includes('/jobs/4242')).length >= 1);
});

test('check_job_status waits without being told to; wait: false answers at once', async () => {
  const waited = await callTool('check_job_status', { job_id: '4242' }, { LEVEA_STATUS_WAIT_MS: '1500' });
  assert.equal(waited.result.structuredContent.stillRunning, true);
  const atOnce = await callTool('check_job_status', { job_id: '4242', wait: false }, { LEVEA_STATUS_WAIT_MS: '1500' });
  assert.notEqual(atOnce.result.structuredContent.stillRunning, true);
  assert.equal(atOnce.urls.filter((u) => u.includes('/jobs/4242')).length, 1);
});

test('check_task_status passes detail: "full" to the backend for a direct call', async () => {
  const { result, urls } = await callTool('check_task_status', { task_id: 'dc_abc', detail: 'full' });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  const statusUrl = urls.find((u) => u.includes('/task-status/dc_abc'));
  assert.ok(statusUrl, JSON.stringify(urls));
  const q = new URL(statusUrl, 'http://x').searchParams;
  assert.equal(q.get('detail'), 'full');
  assert.equal(q.get('wait'), 'true');
});

test('check_task_status without detail sends none (the backend answers compact)', async () => {
  const { urls } = await callTool('check_task_status', { task_id: 'dc_abc' });
  const statusUrl = urls.find((u) => u.includes('/task-status/dc_abc'));
  assert.ok(statusUrl, JSON.stringify(urls));
  assert.equal(new URL(statusUrl, 'http://x').searchParams.get('detail'), null);
});
