import test from 'node:test';
import assert from 'node:assert/strict';
import { jobProblems, namedAction, projectOf, scoreCase, discoveryProposal, compareDiscovery, withDiscoveryHints } from '../../evals/score.mjs';

const call = (tool, args, textBytes = 1000, error = false) => ({ tool, args, textBytes, structuredBytes: textBytes * 2, error });
const testCase = { id: 'title', accept: ['TITLE_CARD'] };

test('the last ACTION line is the answer, whatever its markdown', () => {
  assert.equal(namedAction('ACTION: UPDATE_LAYER\nno, better:\n**ACTION: `TITLE_CARD`**\n'), 'TITLE_CARD');
  assert.equal(namedAction('I would use TITLE_CARD.'), undefined);
});

test('a case passes on an accepted action found with the tools, and counts repeated calls', () => {
  const calls = [{ ...call('search_tools', { query: 'title' }, 6000), evidence: ['TITLE_CARD'] }, call('search_tools', { query: 'title' }, 6000), call('get_action_schema', {}, 500, true)];
  const r = scoreCase(testCase, 'ACTION: TITLE_CARD', calls);
  assert.deepEqual([r.pass, r.calls, r.errors, r.repeated, r.textKB, r.structuredKB, r.largestKB], [true, 3, 1, 1, 13, 25, 12]);
  assert.equal(scoreCase(testCase, 'ACTION: CREATE_LAYER', calls).pass, false);
  assert.equal(scoreCase(testCase, 'ACTION: TITLE_CARD', []).pass, false, 'an answer from memory is not a pass');
});

test('the project of a run is the one most calls named', () => {
  assert.equal(projectOf([call('source_map', { video_url: 'v' }), call('execute_batch', { project_id: 'a' }), call('render_preview', { project_id: 'b' }), call('timeline_view', { project_id: 'b' })]), 'b');
  assert.equal(projectOf([call('source_map', { video_url: 'v' })]), undefined);
});

test('an edit is judged on its shape, length and checks, and an unmeasured check the job is about does not pass', () => {
  const job = { id: 'reel', canvas: 'vertical', seconds: [7, 13], clean: ['on_screen_text_legible'], measured: ['faces_unobstructed'] };
  const verified = (checks, over = {}) => ({ canvas: { width: 1080, height: 1920 }, duration: 10, actionsExecuted: [{ outputs: { craft_report: { checks } } }], ...over });
  const good = [{ check: 'on_screen_text_legible', status: 'passed' }, { check: 'faces_unobstructed', status: 'passed' }];
  assert.deepEqual(jobProblems(job, verified(good)), []);
  assert.deepEqual(jobProblems(job, verified([good[0], { check: 'faces_unobstructed', status: 'pre_existing' }])), ['faces_unobstructed failed']);
  assert.deepEqual(jobProblems(job, verified([good[0]])), ['faces_unobstructed was not measured']);
  assert.equal(jobProblems(job, verified(good, { canvas: { width: 1920, height: 1080 }, duration: 30 })).length, 2);
  assert.ok(jobProblems(job, {}).length >= 3, 'no reply is never a pass');
});

import { CASES, HOLDOUT, TERMS } from '../../evals/cases.mjs';
import { readFileSync } from 'node:fs';

test('unrelated and unsuccessful calls do not establish discovery', () => {
  for (const c of [call('source_map', {}), { ...call('search_tools', {}), evidence: ['UPDATE_LAYER'] }, { ...call('search_tools', {}, 1, true), evidence: ['TITLE_CARD'] }]) {
    assert.equal(scoreCase(testCase, 'ACTION: TITLE_CARD', [c]).pass, false);
  }
});

test('only recurring, actionable failures select reviewed terms', () => {
  const bad = { id: 'title', action: 'untrusted text', pass: false, calls: 1, errors: 0 };
  const noisy = [bad, { ...bad, errors: 1 }, { ...bad, inconclusive: true }, { ...bad, id: 'constructor' }];
  assert.deepEqual(discoveryProposal(noisy, TERMS).hints, []);
  const proposal = discoveryProposal([...noisy, bad], TERMS);
  assert.deepEqual(proposal.hints, ['lower third']);
  assert.ok(!JSON.stringify(proposal).includes(bad.action));
  assert.equal(HOLDOUT.length, CASES.length);
  assert.ok(HOLDOUT.every(c => c.ask && !CASES.some(d => d.ask === c.ask || d.id === c.id)));
});

test('candidate edits only the pinned description and has a fixed budget', () => {
  const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
  const src = read('../src/server.ts');
  const { description } = JSON.parse(read('../surface/default/search_tools.json'));
  assert.throws(() => withDiscoveryHints(src, 'stale', ['a']));
  const anchor = "name: 'search_tools',\n    description:\n      'original',";
  const next = withDiscoveryHints(anchor, 'original', ['speed']);
  assert.equal(next, anchor.replace('original', 'original Try these search terms: speed.'));
  assert.equal(withDiscoveryHints(next, 'original Try these search terms: speed.', ['speed']), null);
  assert.equal(withDiscoveryHints(anchor, 'original', Object.values(TERMS)), null);
  assert.doesNotThrow(() => withDiscoveryHints(src, description, ['speed']));
});

test('paired comparison refuses missing, duplicated, inconclusive, costly or regressing trials', () => {
  const before = { agent: 'codex', id: 'title', pass: false, calls: 2, errors: 0, repeated: 0, textKB: 1, structuredKB: 2 };
  const pairs = [0, 1].map(trial => ({ trial, before, after: { ...before, pass: true } }));
  const judge = rows => compareDiscovery(rows, ['codex'], [testCase], 2).eligible;
  assert.ok(judge(pairs));
  assert.ok(!judge([pairs[0]]));
  assert.ok(!judge([pairs[0], pairs[0]]));
  for (const delta of [{ inconclusive: true }, { errors: 1 }, { calls: 3 }, { textKB: 2 }, { pass: false }, { agent: 'other' }]) {
    assert.ok(!judge([pairs[0], { ...pairs[1], after: { ...pairs[1].after, ...delta } }]));
  }
  assert.ok(!judge(pairs.map(p => ({ ...p, before: p.after, after: p.before }))));
});
