#!/usr/bin/env node
// Sits between an agent and the Levea MCP server (stdio) and logs that the agent listed the tools and every tool
// call: name, arguments, time, answer size, error. Usage: record.mjs <server.js> <log.jsonl>. The server gets LEVEA_* from the environment.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [server, log] = process.argv.slice(2);
const child = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'inherit'] });
const open = new Map();

/** Calls `onMessage` for each JSON line of a stream. */
function eachMessage(stream, onMessage) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const lines = (buffer + chunk).split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      try { onMessage(JSON.parse(line)); } catch { /* not a JSON-RPC line */ }
    }
  });
}

eachMessage(process.stdin, (m) => {
  if (m.method === 'tools/call' && m.id !== undefined) {
    open.set(m.id, { at: Date.now(), tool: m.params?.name, args: m.params?.arguments ?? {} });
  } else if (m.method === 'tools/list') {
    fs.appendFileSync(log, `${JSON.stringify({ connected: true })}\n`);
  }
});
eachMessage(child.stdout, (m) => {
  const call = open.get(m.id);
  if (!call) return;
  open.delete(m.id);
  const content = m.result?.content ?? [];
  const text = content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  fs.appendFileSync(log, `${JSON.stringify({
    ...call,
    ms: Date.now() - call.at,
    textBytes: Buffer.byteLength(text),
    structuredBytes: m.result?.structuredContent ? Buffer.byteLength(JSON.stringify(m.result.structuredContent)) : 0,
    images: content.filter((c) => c.type === 'image').length,
    error: Boolean(m.error || m.result?.isError),
  })}\n`);
});
process.stdin.pipe(child.stdin);
child.stdout.pipe(process.stdout);
child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGTERM', () => child.kill());
