/** The action an agent named: the last "ACTION: NAME" line of its answer. */
export function namedAction(output) {
  const lines = output.split('\n').map((l) => l.replaceAll('*', '').replaceAll('`', '').trim());
  const line = lines.findLast((l) => l.startsWith('ACTION:') && l.length > 'ACTION:'.length);
  return line ? line.slice('ACTION:'.length).trim().split(' ')[0] : undefined;
}

const sumKB = (calls, key) => Math.round(calls.reduce((n, c) => n + c[key], 0) / 1000);

/** One case's result from the agent's answer and its recorded calls. */
export function scoreCase(testCase, output, calls) {
  const action = namedAction(output);
  return {
    id: testCase.id,
    pass: calls.length > 0 && action !== undefined && testCase.accept.includes(action),
    action: action ?? null,
    calls: calls.length,
    errors: calls.filter((c) => c.error).length,
    // Some clients give the model the text of an answer, others its structured copy.
    textKB: sumKB(calls, 'textBytes'),
    structuredKB: sumKB(calls, 'structuredBytes'),
    largestKB: Math.round(Math.max(0, ...calls.map((c) => Math.max(c.textBytes, c.structuredBytes))) / 1000),
    repeated: calls.length - new Set(calls.map((c) => `${c.tool} ${JSON.stringify(c.args)}`)).size,
  };
}
