// source_map and timeline_view have tools of their own (0.8.1): each is the
// same backend call as execute_action { action: <name>, action_params }, with
// the seeding fields (video_url, assets, new_project) and project_id / variant
// top-level. Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { listedTools } from '../dist/server.js';

/** One tools/call against the stdio server; returns the result and every request body the backend received. */
async function callTool(name, args) {
  const bodies = [];
  const backend = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      if (req.method === 'POST') bodies.push({ url: req.url, body: JSON.parse(b || '{}') });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ success: true, status: 'completed', observation: 'read ok' }));
    });
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', LEVEA_ENABLE_AUTONOMOUS: '' },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  let result;
  try {
    result = await new Promise((resolve, reject) => {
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
  } finally {
    child.kill();
    backend.close();
  }
  return { result, bodies: bodies.filter((b) => b.url.endsWith('/execute')) };
}

test('source_map and timeline_view are listed with and without autonomous mode', () => {
  for (const autonomous of [false, true]) {
    const names = listedTools(autonomous).map((t) => t.name);
    assert.ok(names.includes('source_map'), `source_map missing (autonomous ${autonomous})`);
    assert.ok(names.includes('timeline_view'), `timeline_view missing (autonomous ${autonomous})`);
  }
  const sourceMap = listedTools(false).find((t) => t.name === 'source_map');
  assert.equal(sourceMap.annotations.readOnlyHint, false, 'source_map can create a project from video_url');
  assert.equal(listedTools(false).find((t) => t.name === 'timeline_view').annotations.readOnlyHint, true);
});

test('source_map with video_url sends execute_action { action: "source_map" } with the seed fields top-level', async () => {
  const { result, bodies } = await callTool('source_map', { video_url: 'https://example.com/a.mp4', new_project: true, source: 'video_1' });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  assert.equal(bodies.length, 1);
  const { body } = bodies[0];
  assert.equal(body.tool, 'execute_action');
  assert.equal(body.params.action, 'source_map');
  assert.deepEqual(body.params.action_params, { source: 'video_1' });
  assert.equal(body.params.video_url, 'https://example.com/a.mp4');
  assert.equal(body.params.new_project, true);
  assert.equal(body.projectId, undefined);
});

test('timeline_view sends execute_action { action: "timeline_view" } on the project', async () => {
  const { result, bodies } = await callTool('timeline_view', { project_id: 'proj_1', detail: 'full' });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  assert.equal(bodies.length, 1);
  const { body } = bodies[0];
  assert.equal(body.tool, 'execute_action');
  assert.equal(body.params.action, 'timeline_view');
  assert.deepEqual(body.params.action_params, { detail: 'full' });
  assert.equal(body.params.project_id, 'proj_1');
  assert.equal(body.projectId, 'proj_1');
});

// The hosted backend adds first_result (a sample video and next steps) when the
// user has no projects or assets; it reaches the agent whole, in structuredContent
// and in the text digest of a large search_tools page.
test('search_tools passes first_result through whole, also in the text digest of a large result', async () => {
  const firstResult = {
    reason: 'no_projects_or_assets',
    sample_video_url: 'https://assets.livecore.ai/landing/gallery-v2/gallery-01-source.mp4?v=20261105a',
    sample_video: { duration_sec: 30, description: 'sample' },
    next_steps: [
      { mode: 'direct', tool: 'source_map', arguments: { video_url: 'https://assets.livecore.ai/landing/gallery-v2/gallery-01-source.mp4?v=20261105a' } },
      { mode: 'delegate', tool: 'autonomous_edit', arguments: { video_url: 'https://assets.livecore.ai/landing/gallery-v2/gallery-01-source.mp4?v=20261105a', prompt: 'Make a 15-second vertical reel' } },
    ],
    message: 'No media yet.',
  };
  const tools = Array.from({ length: 200 }, (_, i) => ({ name: `ACTION_${i}`, description: 'x'.repeat(80) }));
  const backend = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ success: true, status: 'completed', tools, first_result: firstResult }));
    });
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [new URL('../dist/index.js', import.meta.url).pathname], {
    env: { ...process.env, LEVEA_API_URL: `http://127.0.0.1:${backend.address().port}`, LEVEA_API_KEY: 'test-key-123456', LEVEA_TELEMETRY: 'off', LEVEA_ENABLE_AUTONOMOUS: '' },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  let result;
  try {
    result = await new Promise((resolve, reject) => {
      let buf = '';
      const guard = setTimeout(() => reject(new Error('server did not answer')), 15_000);
      child.stdout.on('data', (d) => {
        buf += d;
        for (const line of buf.split('\n').slice(0, -1)) {
          try { const m = JSON.parse(line); if (m.id === 2) { clearTimeout(guard); resolve(m.result ?? m.error); } } catch { /* partial */ }
        }
        buf = buf.split('\n').pop();
      });
      const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_tools', arguments: {} } });
    });
  } finally {
    child.kill();
    backend.close();
  }
  assert.deepEqual(result.structuredContent.first_result, firstResult);
  const text = result.content[1].text;
  assert.ok(text.includes('(digest of a'), 'the result is large enough to be digested');
  const digest = JSON.parse(text.slice(0, text.indexOf('\n(digest of a')));
  assert.deepEqual(digest.first_result, firstResult);
});
