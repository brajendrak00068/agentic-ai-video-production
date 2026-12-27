#!/usr/bin/env node
// Asks real agents (the claude, codex and gemini CLIs, signed in on this machine) to find the right Levea action for
// each case, and reports what they chose and what it cost them. Nothing is edited or exported.
//
//   LEVEA_API_KEY=… node evals/run.mjs [--agents claude,codex,gemini] [--cases id,id] [--jobs 3] [--out results.json]
//
// LEVEA_API_URL picks another server. LEVEA_MCP_SERVER picks another build (default mcp-server/dist/index.js).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES } from './cases.mjs';
import { scoreCase } from './score.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const option = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CASE_LIMIT_MS = 180_000;
const server = path.resolve(process.env.LEVEA_MCP_SERVER ?? path.join(here, '../mcp-server/dist/index.js'));
const recorder = path.join(here, 'record.mjs');

const prompt = (ask) => `Use the Levea tools to look up how to do this in Levea: ${ask}. `
  + 'Only look it up: do not create a project, edit or export anything, and use no other tools. '
  + 'End with one line naming the single action you would run, exactly like this: ACTION: ACTION_NAME';

const forwarded = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('LEVEA_') && k !== 'LEVEA_MCP_SERVER'));

/** How each agent is started with only the recorded Levea server. The key travels in the environment, never in a file. */
const AGENTS = {
  claude: (dir, log, text) => {
    const config = path.join(dir, 'mcp.json');
    fs.writeFileSync(config, JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log] } } }));
    return ['claude', ['-p', text, '--strict-mcp-config', '--mcp-config', config, '--allowedTools', 'mcp__levea',
      '--disallowedTools', 'Bash', 'Write', 'Edit', 'WebFetch', 'WebSearch', 'Agent']];
  },
  codex: (dir, log, text) => ['codex', ['exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only',
    '-c', `mcp_servers.levea.command=${JSON.stringify(process.execPath)}`,
    '-c', `mcp_servers.levea.args=${JSON.stringify([recorder, server, log])}`,
    '-c', `mcp_servers.levea.env_vars=${JSON.stringify(Object.keys(forwarded))}`,
    '-c', 'mcp_servers.levea.default_tools_approval_mode="approve"', text]],
  gemini: (dir, log, text) => {
    fs.mkdirSync(path.join(dir, '.gemini'));
    const env = Object.fromEntries(Object.keys(forwarded).map((k) => [k, `$${k}`]));
    fs.writeFileSync(path.join(dir, '.gemini/settings.json'),
      JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log], env, trust: true } } }));
    return ['gemini', ['--allowed-mcp-server-names', 'levea', '--skip-trust', '-y', '-p', text]];
  },
};

function runCase(agent, testCase) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `levea-eval-${agent}-`));
  const log = path.join(dir, 'calls.jsonl');
  const [command, args] = AGENTS[agent](dir, log, prompt(testCase.ask));
  return new Promise((resolve) => {
    const started = Date.now();
    let output = '';
    let errors = '';
    let timedOut = false;
    // Its own process group, so the time limit also stops the MCP server the agent started.
    const child = spawn(command, args, { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GEMINI_CLI_TRUST_WORKSPACE: 'true' } });
    const timer = setTimeout(() => { timedOut = true; process.kill(-child.pid, 'SIGTERM'); }, CASE_LIMIT_MS);
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { errors += d; });
    const finish = (code, failure) => {
      clearTimeout(timer);
      const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
      const calls = lines.filter((l) => l.tool);
      fs.rmSync(dir, { recursive: true, force: true });
      const result = { agent, ...scoreCase(testCase, output, calls), seconds: Math.round((Date.now() - started) / 1000) };
      // The agent itself did not work (not installed, not signed in, out of time): not a verdict on the tools.
      const broken = failure ?? (timedOut ? 'time limit' : lines.length === 0 ? 'the agent never connected to the Levea server' : code !== 0 && result.action === null ? errors.trim().slice(-300) : undefined);
      resolve(broken ? { ...result, pass: false, inconclusive: broken } : result);
    };
    child.on('error', (e) => finish(null, e.message));
    child.on('close', (code) => finish(code));
  });
}

if (!process.env.LEVEA_API_KEY) { console.error('Set LEVEA_API_KEY.'); process.exit(2); }
const agents = option('agents', 'claude,codex,gemini').split(',');
const only = option('cases', '').split(',').filter(Boolean);
const cases = only.length > 0 ? CASES.filter((c) => only.includes(c.id)) : CASES;
const queue = cases.flatMap((c) => agents.map((a) => [a, c]));
const results = [];
await Promise.all(Array.from({ length: Number(option('jobs', '3')) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const r = await runCase(...next);
    results.push(r);
    const verdict = r.inconclusive ? `INCONCLUSIVE (${r.inconclusive})` : r.pass ? 'pass' : 'FAIL';
    console.log(`${r.agent.padEnd(7)} ${r.id.padEnd(16)} ${verdict} ${r.action ?? '-'}  calls ${r.calls}, errors ${r.errors}, repeated ${r.repeated}, text ${r.textKB} KB, structured ${r.structuredKB} KB (largest ${r.largestKB}), ${r.seconds}s`);
  }
}));
console.log('');
for (const agent of agents) {
  const all = results.filter((r) => r.agent === agent);
  const judged = all.filter((r) => !r.inconclusive);
  const sum = (key) => judged.reduce((n, r) => n + r[key], 0);
  console.log(`${agent}: ${judged.filter((r) => r.pass).length}/${judged.length} right${all.length > judged.length ? `, ${all.length - judged.length} inconclusive` : ''}, ${sum('calls')} calls, ${sum('errors')} errors, ${sum('repeated')} repeated, text ${sum('textKB')} KB, structured ${sum('structuredKB')} KB`);
}
const out = option('out');
if (out) fs.writeFileSync(out, JSON.stringify(results, null, 2));
process.exit(results.every((r) => r.pass) ? 0 : 1);
