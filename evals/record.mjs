#!/usr/bin/env node
// Sits between an agent and the Levea MCP server (stdio) and logs that the agent listed the tools and every tool
// call: name, arguments, time, answer size, error. Usage: record.mjs <server.js> <log.jsonl>. The server gets LEVEA_* from the environment.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { CASES } from './cases.mjs';
const known = new Set(CASES.flatMap(c => c.accept));

function actionsIn(reply) {
  const found = new Set();
  let token = '';
  for (const ch of reply + ' ') {
    if ('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_'.includes(ch)) token += ch;
    else {
      if (known.has(token)) found.add(token);
      token = '';
    }
  }
  return [...found];
}

const [server, log, mode] = process.argv.slice(2);
if (mode === 'optimize' && process.env.LEVEA_API_URL !== 'https://dev.livecore.ai') {
  throw new Error('Missing dev endpoint in the MCP process');
}
const lookup = mode === 'lookup' || mode === 'optimize';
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
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      if (message && typeof message === 'object') onMessage(message);
    }
  });
}

eachMessage(process.stdin, (m) => {
  if (lookup) {
    if (m.method === 'tools/call' && !['search_tools', 'get_action_schema'].includes(m.params?.name)) {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Discovery only' } }) + '\n');
      fs.appendFileSync(log, JSON.stringify({ tool: 'blocked', args: {}, error: true, textBytes: 0, structuredBytes: 0 }) + '\n');
      return;
    }
    if (Array.isArray(m)) return;
    child.stdin.write(JSON.stringify(m) + '\n');
  }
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
    ...(lookup ? { evidence: actionsIn(text + '\n' + JSON.stringify(m.result?.structuredContent ?? {})) } : {}),
    ms: Date.now() - call.at,
    textBytes: Buffer.byteLength(text),
    structuredBytes: m.result?.structuredContent ? Buffer.byteLength(JSON.stringify(m.result.structuredContent)) : 0,
    images: content.filter((c) => c.type === 'image').length,
    error: Boolean(m.error || !m.result || m.result.isError || m.result.structuredContent?.success === false),
  })}\n`);
});
if (lookup) process.stdin.on('end', () => child.stdin.end());
else process.stdin.pipe(child.stdin);
child.stdout.pipe(process.stdout);
child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGTERM', () => child.kill());
