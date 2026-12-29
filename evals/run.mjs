#!/usr/bin/env node
// Asks real agents (the claude, codex and gemini CLIs, signed in on this machine) to find the right Levea action for
// each case (--suite lookup, nothing is edited), or to make a whole edit that Levea's own checks then judge (--suite edit,
// nothing is exported). Reports the verdicts and what each cost.
//
//   LEVEA_API_KEY=… node evals/run.mjs [--suite lookup|edit] [--agents claude,codex,gemini] [--cases id,id] [--jobs n]
//                                      [--out results.json] [--keep]
//
// LEVEA_API_URL picks another server. LEVEA_MCP_SERVER picks another build (default mcp-server/dist/index.js).
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, HOLDOUT, TERMS } from './cases.mjs';
import { JOBS, SAMPLE } from './jobs.mjs';
import { callCost, jobProblems, projectOf, scoreCase, discoveryProposal, withDiscoveryHints, compareDiscovery } from './score.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const option = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const suite = option('suite', 'lookup');
if (!['lookup', 'edit'].includes(suite)) { console.error('--suite is lookup or edit.'); process.exit(2); }
const CASE_LIMIT_MS = suite === 'edit' ? 720_000 : 180_000;
let server = path.resolve(process.env.LEVEA_MCP_SERVER ?? path.join(here, '../mcp-server/dist/index.js'));
const recordingMode = process.argv.includes('--optimize') ? 'optimize' : suite;
const recorder = path.join(here, 'record.mjs');

const lookupPrompt = (ask) => `Use the Levea tools to look up how to do this in Levea: ${ask}. `
  + 'Only look it up: do not create a project, edit or export anything, and use no other tools. '
  + 'End with one line naming the single action you would run, exactly like this: ACTION: ACTION_NAME';

const editPrompt = (ask, projectId) => `Use the Levea tools. ${projectId
  ? `Work in the existing project ${projectId}`
  : `Take this video in a new project of its own (new_project: true): ${SAMPLE}`}. The job: ${ask}. `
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

const forwarded = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('LEVEA_') && k !== 'LEVEA_MCP_SERVER'));

/** How each agent is started with only the recorded Levea server. The key travels in the environment, never in a file. */
const AGENTS = {
  claude: (dir, log, text) => {
    const config = path.join(dir, 'mcp.json');
    fs.writeFileSync(config, JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log, recordingMode] } } }));
    return ['claude', ['-p', text, '--strict-mcp-config', '--mcp-config', config, '--allowedTools', 'mcp__levea',
      '--disallowedTools', 'Bash', 'Write', 'Edit', 'WebFetch', 'WebSearch', 'Agent']];
  },
  codex: (dir, log, text) => ['codex', ['exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only',
    '-c', `mcp_servers.levea.command=${JSON.stringify(process.execPath)}`,
    '-c', `mcp_servers.levea.args=${JSON.stringify([recorder, server, log, recordingMode])}`,
    '-c', `mcp_servers.levea.env_vars=${JSON.stringify(Object.keys(forwarded))}`,
    '-c', 'mcp_servers.levea.default_tools_approval_mode="approve"', text]],
  gemini: (dir, log, text) => {
    fs.mkdirSync(path.join(dir, '.gemini'));
    const env = Object.fromEntries(Object.keys(forwarded).map((k) => [k, `$${k}`]));
    fs.writeFileSync(path.join(dir, '.gemini/settings.json'),
      JSON.stringify({ mcpServers: { levea: { command: process.execPath, args: [recorder, server, log, recordingMode], env, trust: true } } }));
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
  let run = { calls: [], seconds: 0 };
  try {
    if (job.setup) {
      given = (await levea('source_map', { video_url: SAMPLE, new_project: true })).projectId;
      projectId = given;
      await levea('execute_batch', { project_id: given, actions: job.setup });
    }
    run = await runAgent(agent, editPrompt(job.ask, given));
    projectId = given ?? projectOf(run.calls);
    const result = { agent, id: job.id, projectId: projectId ?? null, ...callCost(run.calls), seconds: run.seconds };
    if (run.broken) return { ...result, pass: false, inconclusive: run.broken };
    if (run.calls.length === 0) return { ...result, pass: false, inconclusive: run.exitError ?? 'the agent used no Levea tool' };
    if (!projectId) return { ...result, pass: false, problems: ['it made no project'] };
    const problems = jobProblems(job, await levea('execute_action', { project_id: projectId, action: 'VERIFY_EDIT', params: {} }));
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
if (process.argv.includes('--optimize')) {
  if (suite !== 'lookup' || only.length || process.env.LEVEA_MCP_SERVER || process.env.LEVEA_API_URL !== 'https://dev.livecore.ai') {
    throw new Error('Optimization requires the complete lookup suite, default build and LEVEA_API_URL=https://dev.livecore.ai');
  }
  await optimize();
  process.exit(process.exitCode ?? 0);
}
const queue = cases.flatMap((c) => agents.map((a) => [a, c]));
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
}
const out = option('out');
if (out) fs.writeFileSync(out, JSON.stringify(results, null, 2));
process.exit(results.every((r) => r.pass) ? 0 : 1);

/** Test a real provider build in isolation. No editing, publishing, or changes to the caller's checkout. */
async function optimize() {
  const root = path.dirname(here);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'levea-discovery-'));
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('LEVEA_')) delete env[key];
  const command = (cwd, bin, ...args) => execFileSync(bin, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const git = (...args) => command(root, 'git', ...args);
  const candidate = path.join(dir, 'candidate');
  const npm = (cwd, ...args) => command(cwd, 'npm', '--prefix', 'mcp-server', ...args);
  const base = git('rev-parse', 'HEAD').trim();
  const baseline = server;
  const report = { base, agents, trials: 2, dev: [], pairs: [] };
  const save = () => {
    if (option('out')) fs.writeFileSync(option('out'), JSON.stringify(report, null, 2), { mode: 0o600 });
  };
  // No CLI output, arguments, prompts, or free-form model text in saved reports.
  const measure = async (agent, c, build) => {
    server = build;
    const r = await runCase(agent, c);
    r.inconclusive = Boolean(r.inconclusive || (r.errors && r.errors === r.calls));
    r.action = r.action ? (c.accept.includes(r.action) ? r.action : 'other') : null;
    console.log(agent, c.id, build === baseline ? 'baseline' : 'candidate', r.inconclusive ? 'inconclusive' : r.pass ? 'pass' : 'fail');
    return r;
  };
  let mounted = false;
  try {
    if (git('status', '--porcelain').trim()) throw new Error('Use a clean checkout');
    npm(root, 'run', 'build');
    for (let i = 0; i < report.trials; i++) for (const c of CASES) for (const a of agents) {
      const r = await measure(a, c, baseline);
      report.dev.push(r);
      if (r.inconclusive) throw new Error('Inconclusive baseline for ' + a);
    }
    report.proposal = discoveryProposal(report.dev, TERMS);
    console.log(report.proposal);
    if (!report.proposal.hints.length) return;
    git('worktree', 'add', '--detach', candidate, base);
    mounted = true;
    const source = path.join(candidate, 'mcp-server/src/server.ts');
    const snapshot = JSON.parse(fs.readFileSync(path.join(candidate, 'mcp-server/surface/default/search_tools.json'), 'utf8'));
    const next = withDiscoveryHints(fs.readFileSync(source, 'utf8'), snapshot.description, report.proposal.hints);
    if (!next) { console.log('No new hints within budget'); return; }
    fs.writeFileSync(source, next);
    const deps = path.join(candidate, 'mcp-server/node_modules');
    fs.symlinkSync(path.join(root, 'mcp-server/node_modules'), deps, 'dir');
    npm(candidate, 'run', 'surface:snapshot');
    npm(candidate, 'run', 'docs:generate');
    npm(candidate, 'test');
    fs.unlinkSync(deps);
    const build = path.join(candidate, 'mcp-server/dist/index.js');
    for (let trial = 0; trial < report.trials; trial++) for (const c of HOLDOUT) for (const a of agents) {
      const order = trial ? [build, baseline] : [baseline, build];
      const first = await measure(a, c, order[0]);
      const second = await measure(a, c, order[1]);
      report.pairs.push({ trial, before: trial ? second : first, after: trial ? first : second });
    }
    report.verdict = compareDiscovery(report.pairs, agents, HOLDOUT, report.trials);
    console.log(report.verdict);
    if (!report.verdict.eligible) { process.exitCode = 1; return; }
    const changelog = path.join(candidate, 'mcp-server/CHANGELOG.md');
    const note = '- Add search terms for recurring discovery failures (' + report.proposal.hints.join(', ') + ').';
    fs.writeFileSync(changelog, fs.readFileSync(changelog, 'utf8').replace('## Unreleased', '## Unreleased\n\n' + note));
    report.patch = command(candidate, 'git', 'diff', '--no-ext-diff');
    if (!option('out')) console.log(report.patch);
    if (process.argv.includes('--draft-pr')) {
      const repo = 'brajendrak00068/agentic-ai-video-production';
      const branch = 'eval/discovery-' + Date.now();
      const run = (...args) => command(candidate, 'git', ...args);
      const target = run('remote', 'get-url', '--push', 'origin').trim();
      if (!['https://github.com/', 'git@github.com:'].some(p => [p + repo, p + repo + '.git'].includes(target))) {
        throw new Error('Expected the public Levea repository as origin');
      }
      run('diff', '--check');
      run('commit', '-am', 'Improve search guidance for recurring discovery failures');
      run('push', 'origin', 'HEAD:refs/heads/' + branch);
      report.pr = command(candidate, 'gh', 'pr', 'create', '--repo', repo, '--draft', '--base', 'main', '--head', branch,
        '--title', 'Improve search guidance for recurring discovery failures',
        '--body', note + '\n\nPaired lookup results (cost deltas are candidate minus baseline). Two trials per prompt.\n\n' +
          JSON.stringify(report.verdict.totals) + '\n\nReview only. No whole-edit or production claim.').trim();
      console.log(report.pr);
    }
  } finally {
    server = baseline;
    if (mounted) git('worktree', 'remove', '--force', candidate);
    fs.rmSync(dir, { recursive: true, force: true });
    save();
  }
}
