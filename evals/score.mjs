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

const SHAPES = { vertical: 9 / 16, wide: 16 / 9 };

const isCaption = (layer) => layer.role === 'caption' || layer.type === 'caption';
const wordsOf = (layer) => [layer.type === 'text' ? layer.text : '', ...(layer.children ?? []).map(wordsOf)].filter(Boolean).join(' ').trim();
const plain = (text) => [...text.toLowerCase()].filter((c) => c.trim()).join('');
const shown = (layer) => layer.visible !== false && layer.opacity !== 0;

/** Where a layer's centre sits down the picture, 0 (top) to 1. */
function heightOf(layer, canvas) {
  const y = layer.rect?.y;
  return typeof y?.pct === 'number' ? y.pct / 100 : typeof y?.px === 'number' ? y.px / canvas.height : undefined;
}

/** What a viewer would notice about a layer that is not the title: what it is, when it shows and where. */
const lookOf = (l) => JSON.stringify([l.type, l.src ?? '', wordsOf(l), l.start_time, l.end_time, l.source_in ?? l.media_start ?? 0, l.rect, l.volume ?? 1]);

/**
 * What was asked for and is not in the saved project: VERIFY_EDIT judges how an edit looks and sounds, and passes a
 * clean one that left the captions or the title out. `scene` is the project now, `before` the one the agent was given.
 */
export function askedProblems(job, scene, before) {
  const problems = [];
  const layers = (scene?.layers ?? []).filter(shown);
  if (layers.length === 0) return ['the saved project is empty'];
  if (job.captions && !layers.some((l) => isCaption(l) && wordsOf(l))) problems.push('it has no captions');
  const isTitle = (l) => !isCaption(l) && wordsOf(l) && (!job.title?.text || plain(wordsOf(l)).includes(plain(job.title.text)));
  if (job.title) {
    const title = layers.filter(isTitle).sort((a, b) => a.start_time - b.start_time)[0];
    if (!title) problems.push(job.title.text ? `it has no title "${job.title.text}"` : 'it has no title');
    else {
      if (title.start_time > 0.5) problems.push(`the title starts at ${title.start_time} s, not at the start`);
      if (job.title.until && Math.abs(title.end_time - job.title.until) > 0.5) problems.push(`the title leaves at ${title.end_time} s, not ${job.title.until} s`);
      const at = heightOf(title, scene.canvas);
      if (job.title.top && !(at < 1 / 3)) problems.push(at === undefined ? 'where the title sits is unknown' : `the title sits ${Math.round(at * 100)}% down the picture, not at the top`);
    }
  }
  if (job.keepsRest) {
    const rest = (s) => (s?.layers ?? []).filter((l) => shown(l) && !isTitle(l)).map(lookOf).sort();
    if (JSON.stringify(rest(scene)) !== JSON.stringify(rest(before))) problems.push('something other than the title changed');
  }
  return problems;
}

/** What is wrong with a finished edit: `verified` is VERIFY_EDIT's reply on the saved project. Empty means the job passed. */
export function jobProblems(job, verified) {
  const problems = [];
  const { width, height } = verified.canvas ?? {};
  if (!(width > 0 && height > 0)) problems.push('the canvas size is unknown');
  else if (Math.abs(width / height / SHAPES[job.canvas] - 1) > 0.01) problems.push(`the picture is ${width}x${height}, not ${job.canvas}`);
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
