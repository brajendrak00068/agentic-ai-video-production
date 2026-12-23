// Tool calls against a stub backend: error reporting, text content, digests,
// gateway timeouts and export follow-ups. Runs against the built package:
// `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

function backend(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function callTool(url, tool, args, env = {}) {
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: url, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', ...env },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
  try {
    return await new Promise((resolve, reject) => {
      let buf = '';
      const guard = setTimeout(() => reject(new Error(`${tool} did not answer`)), 15_000);
      child.stdout.on('data', (d) => {
        buf += d;
        for (const line of buf.split('\n').slice(0, -1)) {
          try { const m = JSON.parse(line); if (m.id === 2) { clearTimeout(guard); resolve(m.result); } } catch { /* partial */ }
        }
        buf = buf.split('\n').pop();
      });
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args } });
    });
  } finally {
    child.kill();
  }
}

test('check_job_status wait stops on a 4xx instead of polling to the deadline', async () => {
  let polls = 0;
  const server = await backend((req, res) => { polls++; res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"success":false,"error":"invalid key"}'); });
  const r = await callTool(`http://127.0.0.1:${server.address().port}`, 'check_job_status', { job_id: '1', wait: true });
  server.close();
  assert.equal(r.isError, true);
  assert.equal(polls, 1);
});

test('a tool result carries its data as text too, so a client that reads only text still gets the upload URL', async () => {
  const server = await backend((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: true, uploadUrl: 'https://signed.example/put?sig=abc', fileUrl: 'https://cdn.example/clip.mp4' }));
  });
  const r = await callTool(`http://127.0.0.1:${server.address().port}`, 'asset_upload_url', { fileName: 'clip.mp4' });
  server.closeAllConnections(); server.close();
  assert.equal(r.structuredContent.uploadUrl, 'https://signed.example/put?sig=abc');
  const text = r.content.map((c) => c.text).join('\n');
  assert.ok(text.includes('https://signed.example/put?sig=abc'), 'upload URL missing from the text content');
  assert.ok(text.includes('https://cdn.example/clip.mp4'), 'file URL missing from the text content');
  assert.equal(r.content[0].type, 'text');
  assert.ok(r.content.length >= 2, 'summary and data should be separate text blocks');
});

test('asset_upload_url forwards fileSize and the multipart steps, and keeps every part URL in the text', async () => {
  const bodies = [];
  const parts = Array.from({ length: 100 }, (_, i) => ({ partNumber: i + 1, url: `https://s3.example/part/${i + 1}?X-Amz-Signature=${'f'.repeat(64)}`, offset: i * 67108864, length: 67108864 }));
  const server = await backend((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      bodies.push({ path: req.url, body });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body.action === 'complete'
        ? { success: true, uploaded: true, fileUrl: 'https://cdn.example/big.mov' }
        : { success: true, uploadType: 's3_multipart', uploadId: 'up-1', key: 'me/p/1_big.mov', fileUrl: 'https://cdn.example/big.mov', partSize: 67108864, partCount: 320, parts, instructions: 'x'.repeat(2000) }));
    });
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  const started = await callTool(url, 'asset_upload_url', { fileName: 'big.mov', fileSize: 21474836480 });
  const done = await callTool(url, 'asset_upload_url', { action: 'complete', uploadId: 'up-1', key: 'me/p/1_big.mov', fileSize: 21474836480, parts: [{ partNumber: 1, etag: 'e1' }] });
  server.closeAllConnections(); server.close();
  assert.ok(bodies[0].path.endsWith('/assets/upload-url'));
  assert.equal(bodies[0].body.fileName, 'big.mov');
  assert.equal(bodies[0].body.fileSize, 21474836480);
  assert.deepEqual(bodies[1].body, { action: 'complete', uploadId: 'up-1', key: 'me/p/1_big.mov', fileSize: 21474836480, parts: [{ partNumber: 1, etag: 'e1' }] });
  assert.equal(done.isError, undefined);
  // A text-only client gets every part URL whole, even when the result is digested.
  const text = started.content.slice(1).map((c) => c.text).join('\n');
  for (const p of [parts[0], parts[57], parts[99]]) assert.ok(text.includes(p.url), `part ${p.partNumber} URL missing from the text`);
});

test('a finished export link stays whole in the text when the result is digested', async () => {
  // A presigned link is ~600 chars; cut short it loses its signature and does not open.
  const link = `https://bucket.example/exports/out_mastered.mp4?X-Amz-Credential=${'c'.repeat(300)}&X-Amz-Signature=${'f'.repeat(64)}`;
  const server = await backend((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      success: true, taskId: '42', status: 'completed', videoUrl: link,
      progress: { message: 'x'.repeat(9000), videoUrl: link, clips: [{ url: link }] },
    }));
  });
  const r = await callTool(`http://127.0.0.1:${server.address().port}`, 'check_task_status', { task_id: '42' });
  server.closeAllConnections(); server.close();
  assert.ok(r.content[0].text.includes(`📹 ${link}`), 'the summary line should carry the whole link');
  const data = r.content.slice(1).map((c) => c.text).join('\n');
  assert.ok(data.includes('digest of'), 'the result should have been digested');
  assert.ok(data.includes(link), 'the digest should keep the link whole');
});

test('a gateway 504 on a direct call says the call may still be running', async () => {
  const server = await backend((req, res) => {
    req.resume();
    req.on('end', () => { res.writeHead(504, { 'content-type': 'text/html' }); res.end('<html>504 Gateway Time-out</html>'); });
  });
  const r = await callTool(`http://127.0.0.1:${server.address().port}`, 'execute_action', { project_id: 'p1', action: 'TRIM_LAYER', action_params: {} });
  server.closeAllConnections(); server.close();
  assert.equal(r.isError, true);
  const text = r.content.map((c) => c.text).join('\n');
  assert.ok(text.includes('HTTP 504'), text);
  assert.ok(text.includes('may still be running on Levea'), text);
  assert.ok(text.includes('an identical resend waits for it and is never applied twice'), text);
});

test('an export step that answered "still rendering" is followed by the job outcome this call waited for', async () => {
  const server = await backend((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.method === 'POST') {
        res.end(JSON.stringify({
          success: true, status: 'rendering', jobId: '77', action: 'EXPORT_VIDEO', projectId: 'p1',
          stepReceipts: [{ action: 'EXPORT_VIDEO', success: true, observation: 'Video export still rendering after 30s. Job is in flight.' }],
        }));
      } else {
        res.end(JSON.stringify({ success: true, jobId: '77', status: 'completed', progress: 100, videoUrl: 'https://cdn.example/out.mp4' }));
      }
    });
  });
  const r = await callTool(`http://127.0.0.1:${server.address().port}`, 'execute_action', { project_id: 'p1', action: 'EXPORT_VIDEO', action_params: {} });
  server.closeAllConnections(); server.close();
  const text = r.content[0].text;
  assert.ok(text.includes('✅ EXPORT_VIDEO: Video export still rendering after 30s'), text);
  assert.ok(text.includes('↳ export job 77: completed after that receipt (this call waited for it)'), text);
  assert.ok(text.includes('📹 https://cdn.example/out.mp4'), text);
});

test('execute_action and execute_batch declare preview, and preview: false reaches Levea', async () => {
  const { TOOLS } = await import('../dist/server.js');
  for (const name of ['execute_action', 'execute_batch']) {
    assert.equal(TOOLS.find((x) => x.name === name).inputSchema.properties.preview?.type, 'boolean', `${name} declares preview`);
  }
  let body = '';
  const server = await backend((req, res) => {
    req.on('data', (d) => { body += d; });
    req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"success":true}'); });
  });
  await callTool(`http://127.0.0.1:${server.address().port}`, 'execute_batch', { project_id: 'p1', actions: [{ action: 'UNDO' }], preview: false });
  server.closeAllConnections(); server.close();
  assert.equal(JSON.parse(body).params.preview, false);
});

test('execute_action and execute_batch declare approved_quote, and it reaches Levea', async () => {
  const { TOOLS } = await import('../dist/server.js');
  for (const name of ['execute_action', 'execute_batch']) {
    assert.equal(TOOLS.find((x) => x.name === name).inputSchema.properties.approved_quote?.type, 'string', `${name} declares approved_quote`);
  }
  let body = '';
  const server = await backend((req, res) => {
    req.on('data', (d) => { body += d; });
    req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"success":true}'); });
  });
  await callTool(`http://127.0.0.1:${server.address().port}`, 'execute_batch', { project_id: 'p1', actions: [{ action: 'UNDO' }], approved_quote: 'gq_1' });
  server.closeAllConnections(); server.close();
  assert.equal(JSON.parse(body).params.approved_quote, 'gq_1');
});
