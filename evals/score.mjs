/** The action an agent named: the last "ACTION: NAME" line of its answer. */
export function namedAction(output) {
  const lines = output.split('\n').map((l) => l.replaceAll('*', '').replaceAll('`', '').trim());
  const line = lines.findLast((l) => l.startsWith('ACTION:') && l.length > 'ACTION:'.length);
  return line ? line.slice('ACTION:'.length).trim().split(' ')[0] : undefined;
}

/** The project an agent worked in: the one most of its calls named. */
export function projectOf(calls) {
  const counts = new Map();
  for (const { args } of calls) if (args.project_id) counts.set(args.project_id, (counts.get(args.project_id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** What is wrong with a finished edit: `verified` is VERIFY_EDIT's reply on the saved project. Empty means the job passed. */
export function jobProblems(job, verified) {
  const problems = [];
  const { width, height } = verified.canvas ?? {};
  if (!(width > 0 && height > 0)) problems.push('the canvas size is unknown');
  else if ((height > width) !== (job.canvas === 'vertical')) problems.push(`the picture is ${width}x${height}, not ${job.canvas}`);
  const [low, high] = job.seconds;
  if (!(verified.duration >= low && verified.duration <= high)) problems.push(`it lasts ${verified.duration} s, not ${low}-${high} s`);
  const step = [verified.actionsExecuted ?? []].flat().find((a) => a.outputs?.craft_report);
  const status = new Map((step?.outputs.craft_report.checks ?? []).map((c) => [c.check, c.status]));
  if (status.size === 0) problems.push('the check returned no report');
  // pre_existing is a defect too: every defect in the project was made by the agent, or is the one it was asked to fix.
  for (const check of [...job.clean, ...job.measured]) {
    if (['failed', 'pre_existing'].includes(status.get(check))) problems.push(`${check} failed`);
  }
  for (const check of job.measured) {
    if (!['passed', 'failed', 'pre_existing'].includes(status.get(check))) problems.push(`${check} was not measured`);
  }
  return problems;
}

const sumKB = (calls, key) => Math.round(calls.reduce((n, c) => n + c[key], 0) / 1000);

/** What an agent's calls cost it. */
export function callCost(calls) {
  return {
    calls: calls.length,
    errors: calls.filter((c) => c.error).length,
    // Some clients give the model the text of an answer, others its structured copy.
    textKB: sumKB(calls, 'textBytes'),
    structuredKB: sumKB(calls, 'structuredBytes'),
    largestKB: Math.round(Math.max(0, ...calls.map((c) => Math.max(c.textBytes, c.structuredBytes))) / 1000),
    repeated: calls.length - new Set(calls.map((c) => `${c.tool} ${JSON.stringify(c.args)}`)).size,
  };
}

/** One case's result from the agent's answer and its recorded calls. */
export function scoreCase(testCase, output, calls) {
  const action = namedAction(output);
  return {
    id: testCase.id,
    pass: calls.some(c => !c.error && ['search_tools', 'get_action_schema'].includes(c.tool) && c.evidence?.includes(action)) && action !== undefined && testCase.accept.includes(action),
    action: action ?? null,
    ...callCost(calls),
  };
}

/** Aggregate only known case IDs. Connection failures and failing tools aren't evidence of bad wording. */
export function discoveryProposal(rows, terms) {
  const counts = new Map();
  for (const r of rows) {
    if (!Object.hasOwn(terms, r.id) || r.inconclusive || r.errors || !r.calls) continue;
    const kind = !r.pass && r.action ? 'wrong' : r.pass && r.repeated ? 'repeated' : null;
    if (!kind) continue;
    const group = counts.get(r.id) ?? { id: r.id, wrong: 0, repeated: 0 };
    group[kind]++;
    counts.set(r.id, group);
  }
  const clusters = [...counts.values()].sort((a, b) => b.wrong - a.wrong || b.repeated - a.repeated);
  const hints = clusters.filter(c => c.wrong + c.repeated >= 2).slice(0, 3).map(c => terms[c.id]);
  return { clusters, hints };
}

/** Pin the candidate to the exact search description we measured. */
export function withDiscoveryHints(source, description, hints) {
  const literal = description.replaceAll("'", "\\'");
  const anchor = "name: 'search_tools',\n    description:\n      '" + literal + "',";
  if (source.split(anchor).length !== 2) throw new Error('Search description differs from snapshot');
  const prefix = ' Try these search terms: ';
  const existing = description.split(prefix)[1]?.slice(0, -1).split(', ') ?? [];
  const merged = [...new Set([...existing, ...hints])];
  if (merged.length === existing.length || merged.length > 6) return null;
  const next = literal.split(prefix)[0] + prefix + merged.join(', ') + '.';
  return source.replace(anchor, () => anchor.slice(0, -literal.length - 2) + next + "',");
}

// Require complete paired evidence, no lost successes and no per-client cost regressions.
export function compareDiscovery(pairs, agents, cases, trials) {
  const pending = new Set(agents.flatMap(a => cases.flatMap(c =>
    Array.from({ length: trials }, (_, i) => JSON.stringify([a, c.id, i])))));
  const totals = Object.fromEntries(agents.map(a => [a, { wins: 0, losses: 0, calls: 0, errors: 0, repeated: 0, textKB: 0, structuredKB: 0 }]));
  const invalid = { eligible: false, reason: 'Incomplete or inconclusive pairs' };
  if (!pending.size || trials < 2) return invalid;
  for (const { before, after, trial } of pairs) {
    if (!before || !after || !pending.delete(JSON.stringify([before.agent, before.id, trial])) ||
        before.agent !== after.agent || before.id !== after.id || before.inconclusive || after.inconclusive ||
        typeof before.pass !== 'boolean' || typeof after.pass !== 'boolean') return invalid;
    const t = totals[before.agent];
    if (before.pass !== after.pass) t[after.pass ? 'wins' : 'losses']++;
    for (const key of ['calls', 'errors', 'repeated', 'textKB', 'structuredKB']) {
      if (![before[key], after[key]].every(v => Number.isSafeInteger(v) && v >= 0)) return invalid;
      t[key] += after[key] - before[key];
    }
  }
  if (pending.size) return invalid;
  const rows = Object.values(totals);
  const clean = rows.every(t => !t.losses && Math.max(t.calls, t.errors, t.repeated, t.textKB, t.structuredKB) <= 0);
  const gain = rows.some(t => t.wins >= 2 || t.repeated <= -2);
  return { eligible: clean && gain, totals, reason: !clean ? 'Regression' : !gain ? 'Insufficient gain' : 'Review candidate' };
}
