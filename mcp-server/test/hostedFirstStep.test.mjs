// A hosted server's first step (LeveaClientConfig.firstStep) reaches the agent
// in the `initialize` instructions, before its first tool call; without one the
// instructions are unchanged. Runs against the built package:
// `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { autonomousEnabled, handleLeveaMcpHttpRequest, mcpInstructions } from '../dist/server.js';

async function hostedInstructions(config) {
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    await handleLeveaMcpHttpRequest(req, res, JSON.parse(body), config);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }),
    });
    const text = await res.text();
    const dataLine = text.split('\n').find((l) => l.startsWith('data:'));
    return JSON.parse(dataLine ? dataLine.slice('data:'.length) : text).result.instructions;
  } finally {
    server.close();
  }
}

const base = { apiKey: 'test-key-123456', apiUrl: 'http://127.0.0.1:9', clientLabel: 'levea-mcp-hosted' };
const STEP = 'No video yet? Call source_map with video_url https://example.com/sample.mp4.';

test('the host first step is in the initialize instructions, after the loop and before the shared facts', async () => {
  const withStep = await hostedInstructions({ ...base, firstStep: STEP });
  const lines = withStep.split('\n');
  assert.ok(lines.includes(STEP));
  // The first shared fact starts with search_tools (worded by the overview change in 0.8.12).
  const firstShared = lines.findIndex((l) => l.startsWith('search_tools '));
  assert.ok(firstShared > 0);
  assert.ok(lines.indexOf(STEP) < firstShared);
  assert.equal(withStep, mcpInstructions(autonomousEnabled(), STEP));
});

test('without a first step (or a blank one) the instructions are unchanged', async () => {
  const plain = await hostedInstructions(base);
  assert.equal(await hostedInstructions({ ...base, firstStep: '  ' }), plain);
  assert.ok(!plain.includes('No video yet?'));
});
