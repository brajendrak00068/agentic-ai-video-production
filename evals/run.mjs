#!/usr/bin/env node
// Asks real agents (the claude, codex and gemini CLIs, signed in on this machine) to find the right Levea action for
// each case (--suite lookup, nothing is edited), or to make a whole edit that Levea's own checks then judge (--suite edit,
// nothing is exported). Reports the verdicts and what each cost.
//
//   LEVEA_API_KEY=… node evals/run.mjs [--suite lookup|edit] [--agents claude,codex,gemini] [--cases id,id] [--jobs n] [--trials n]
//                                      [--out results.json] [--keep]
//
// --trials repeats every case: agents vary, so one pass is not proof. A case counts as reliable only when every trial passed.
// LEVEA_API_URL picks another server. LEVEA_MCP_SERVER picks another build (default mcp-server/dist/index.js).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { CASES } from './cases.mjs';
import { JOBS, SAMPLE } from './jobs.mjs';
import { askedProblems, callCost, jobProblems, projectOf, scoreCase } from './score.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const option = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const suite = option('suite', 'lookup');
if (!['lookup', 'edit'].includes(suite)) { console.error('--suite is lookup or edit.'); process.exit(2); }
const CASE_LIMIT_MS = suite === 'edit' ? 720_000 : 180_000;
const server = path.resolve(process.env.LEVEA_MCP_SERVER ?? path.join(here, '../mcp-server/dist/index.js'));
const recorder = path.join(here, 'record.mjs');

const lookupPrompt = (ask) => `Use the Levea tools to look up how to do this in Levea: ${ask}. `
  + 'Only look it up: do not create a project, edit or export anything, and use no other tools. '
  + 'End with one line naming the single action you would run, exactly like this: ACTION: ACTION_NAME';

const editPrompt = (ask, video, projectId) => `Use the Levea tools. ${projectId
  ? `Work in the existing project ${projectId}`
  : `Take this video in a new project of its own (new_project: true): ${video}`}. The job: ${ask}. `
  + 'My answer to any question is "ok, use your defaults". Check how it looks and fix problems. '
  + 'Do not export. Use only the Levea tools, no shell and no files.';

/** One Levea call of the eval itself (setup, judging, cleaning up), outside the agent's recorded calls. */
async function levea(tool, params) {
  const base = process.env.LEVEA_API_URL ?? 'https://api.livecore.ai';
  const response = await fetch(new URL('/api/v1/misc/openclaw/v1/execute', base), {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.LEVEA_API_KEY}`, 'Content-Type': 'application/json', 'X-Levea-Client': 'levea-evals' },
    body: JSON.stringify({ tool, params, ...(params.project_id ? { project_id: params.project_id } : {}) }),
  });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok || reply.success === false) throw new Error(`${tool}: HTTP ${response.status} ${reply.failureCode ?? ''} ${String(reply.message ?? reply.error ?? '').slice(0, 200)}`);
  return reply;
}

const sceneOf = async (projectId) => (await levea('execute_action', { project_id: projectId, action: 'timeline_view', params: {}, include_scene: true })).scene;

const forwarded = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('LEVEA_') && k !== 'LEVEA_MCP_SERVER'));

/** How each agent is started with only the recorded Levea server. The key travels in the environment, never in a file. */
const AGENTS = {
  claude: (dir, log, text) => {
    const config = path.join(dir, 'mcp.json');
    fs.writeFileSync(config, JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log, suite] } } }));
    return ['claude', ['-p', text, '--strict-mcp-config', '--mcp-config', config, '--allowedTools', 'mcp__levea',
      '--disallowedTools', 'Bash', 'Write', 'Edit', 'WebFetch', 'WebSearch', 'Agent']];
  },
  codex: (dir, log, text) => ['codex', ['exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only',
    '-c', `mcp_servers.levea.command=${JSON.stringify(process.execPath)}`,
    '-c', `mcp_servers.levea.args=${JSON.stringify([recorder, server, log, suite])}`,
    '-c', `mcp_servers.levea.env_vars=${JSON.stringify(Object.keys(forwarded))}`,
    '-c', 'mcp_servers.levea.default_tools_approval_mode="approve"', text]],
  gemini: (dir, log, text) => {
    fs.mkdirSync(path.join(dir, '.gemini'));
    const env = Object.fromEntries(Object.keys(forwarded).map((k) => [k, `$${k}`]));
    fs.writeFileSync(path.join(dir, '.gemini/settings.json'),
      JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log, suite], env, trust: true } } }));
    return ['gemini', ['--allowed-mcp-server-names', 'levea', '--skip-trust', '-y', '-p', text]];
  },
};

/** Starts an agent on `text` and resolves with its output, its recorded calls, the time it took and, when the agent itself did not work, why. */
function runAgent(agent, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `levea-eval-${agent}-`));
  const log = path.join(dir, 'calls.jsonl');
  const [command, args] = AGENTS[agent](dir, log, text);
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
    let finished = false;
    const finish = (code, failure) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
      fs.rmSync(dir, { recursive: true, force: true });
      resolve({
        output,
        calls: lines.filter((l) => l.tool),
        seconds: Math.round((Date.now() - started) / 1000),
        timedOut,
        broken: failure ?? (lines.length === 0 ? 'the agent never connected to the Levea server' : undefined),
        exitError: code !== 0 ? errors.trim().slice(-300) || `exit code ${code}` : undefined,
      });
    };
    child.on('error', (e) => finish(null, e.message));
    child.on('close', (code) => finish(code));
  });
}

async function runCase(agent, testCase) {
  const run = await runAgent(agent, lookupPrompt(testCase.ask));
  const result = { agent, ...scoreCase(testCase, run.output, run.calls), seconds: run.seconds };
  // Not installed, not signed in, out of time: not a verdict on the tools.
  const broken = run.broken ?? (run.timedOut ? 'time limit' : run.exitError);
  if (run.calls.some(c => c.tool === 'blocked')) result.pass = false;
  return broken ? { ...result, pass: false, inconclusive: broken } : result;
}

/** One whole edit. Running out of time is a failure here: a user would have been left without the edit. */
async function runJob(agent, job) {
  let projectId;
  let given;
  let before;
  // Its own address: the server runs identical calls made at the same time once, and two runs would share a project.
  const video = `${SAMPLE}&run=${randomUUID()}`;
  let run = { calls: [], seconds: 0 };
  try {
    if (job.setup) {
      given = (await levea('source_map', { video_url: video, new_project: true })).projectId;
      projectId = given;
      await levea('execute_batch', { project_id: given, actions: job.setup });
      before = await sceneOf(given);
    }
    run = await runAgent(agent, editPrompt(job.ask, video, given));
    projectId = given ?? projectOf(run.calls);
    const result = { agent, id: job.id, projectId: projectId ?? null, ...callCost(run.calls), seconds: run.seconds };
    if (run.broken) return { ...result, pass: false, inconclusive: run.broken };
    if (run.calls.length === 0) return { ...result, pass: false, inconclusive: run.exitError ?? 'the agent used no Levea tool' };
    if (!projectId) return { ...result, pass: false, problems: ['it made no project'] };
    const scene = await sceneOf(projectId);
    const problems = [...askedProblems(job, scene, before),
      ...jobProblems(job, await levea('execute_action', { project_id: projectId, action: 'VERIFY_EDIT', params: {} }))];
    if (run.timedOut) problems.unshift(`not finished after ${CASE_LIMIT_MS / 60_000} min`);
    return { ...result, pass: problems.length === 0, problems };
  } catch (e) {
    return { agent, id: job.id, projectId: projectId ?? null, ...callCost(run.calls), seconds: run.seconds, pass: false, inconclusive: e.message };
  } finally {
    if (projectId && !process.argv.includes('--keep')) await levea('delete_project', { project_id: projectId }).catch((e) => console.error(`left behind: ${projectId} (${e.message})`));
  }
}

if (!process.env.LEVEA_API_KEY) { console.error('Set LEVEA_API_KEY.'); process.exit(2); }
const agents = option('agents', 'claude,codex,gemini').split(',');
const only = option('cases', '').split(',').filter(Boolean);
const all = suite === 'edit' ? JOBS : CASES;
const cases = only.length > 0 ? all.filter((c) => only.includes(c.id)) : all;
if (!agents.length || agents.some(a => !Object.hasOwn(AGENTS, a)) || new Set(agents).size !== agents.length || !cases.length) {
  throw new Error('Select distinct supported agents and at least one case');
}
const trials = Math.max(1, Number(option('trials', '1')) || 1);
const queue = Array.from({ length: trials }, () => cases.flatMap((c) => agents.map((a) => [a, c]))).flat();
const results = [];
await Promise.all(Array.from({ length: Number(option('jobs', suite === 'edit' ? '1' : '3')) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const r = await (suite === 'edit' ? runJob : runCase)(...next);
    results.push(r);
    const verdict = r.inconclusive ? `INCONCLUSIVE (${r.inconclusive})` : r.pass ? 'pass' : 'FAIL';
    console.log(`${r.agent.padEnd(7)} ${r.id.padEnd(18)} ${verdict} ${suite === 'edit' ? (r.problems ?? []).join('; ') : r.action ?? '-'}  calls ${r.calls}, errors ${r.errors}, repeated ${r.repeated}, text ${r.textKB} KB, structured ${r.structuredKB} KB (largest ${r.largestKB}), ${r.seconds}s`);
  }
}));
console.log('');
for (const agent of agents) {
  const mine = results.filter((r) => r.agent === agent);
  const judged = mine.filter((r) => !r.inconclusive);
  const sum = (key) => judged.reduce((n, r) => n + r[key], 0);
  console.log(`${agent}: ${judged.filter((r) => r.pass).length}/${judged.length} right${mine.length > judged.length ? `, ${mine.length - judged.length} inconclusive` : ''}, ${sum('calls')} calls, ${sum('errors')} errors, ${sum('repeated')} repeated, text ${sum('textKB')} KB, structured ${sum('structuredKB')} KB, ${sum('seconds')} s`);
  if (trials > 1) {
    const every = cases.filter((c) => mine.filter((r) => r.id === c.id).every((r) => r.pass));
    console.log(`${agent}: ${every.length}/${cases.length} right in all ${trials} trials`);
  }
}
const out = option('out');
if (out) fs.writeFileSync(out, JSON.stringify(results, null, 2));
process.exit(results.every((r) => r.pass) ? 0 : 1);
