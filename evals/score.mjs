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
