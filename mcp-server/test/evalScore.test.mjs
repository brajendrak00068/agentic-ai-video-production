import test from 'node:test';
import assert from 'node:assert/strict';
import { askedProblems, jobProblems, namedAction, projectOf, scoreCase } from '../../evals/score.mjs';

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
  assert.deepEqual(jobProblems(job, verified(good, { canvas: { width: 1080, height: 1350 } })), ['the picture is 1080x1350, not vertical'], 'upright is not 9:16');
  assert.ok(jobProblems(job, {}).length >= 3, 'no reply is never a pass');
});

test('an edit is judged on what was asked for: captions, the title and where it sits, and nothing else changed', () => {
  const canvas = { width: 1080, height: 1920 };
  const video = { type: 'video', src: 'v', start_time: 0, end_time: 10, rect: { x: { px: 540 }, y: { px: 960 } } };
  const captions = { type: 'group', role: 'caption', start_time: 0, end_time: 9, rect: { y: { pct: 79 } }, children: [{ type: 'text', role: 'caption', text: 'Daily meditation' }] };
  const title = (pct, over = {}) => ({ type: 'group', start_time: 0, end_time: 4, rect: { y: { pct } }, children: [{ type: 'shape' }, { type: 'text', text: 'Focus in\n8 weeks' }], ...over });
  const scene = (...layers) => ({ canvas, layers });
  const reel = { captions: true, title: { top: true } };
  assert.deepEqual(askedProblems(reel, scene(video, captions, title(15))), []);
  assert.deepEqual(askedProblems(reel, scene(video, captions, title(79))), ['the title sits 79% down the picture, not at the top']);
  assert.deepEqual(askedProblems(reel, scene(video, captions)), ['it has no title'], 'captions are not a title');
  assert.deepEqual(askedProblems(reel, scene(video, title(15))), ['it has no captions']);
  assert.deepEqual(askedProblems(reel, scene(video, { ...captions, visible: false }, title(15))), ['it has no captions']);
  assert.deepEqual(askedProblems(reel, undefined), ['the saved project is empty']);

  const fix = { title: { text: 'Focus in 8 weeks', until: 4 }, keepsRest: true };
  const before = scene(video, title(30));
  assert.deepEqual(askedProblems(fix, scene(video, title(85)), before), []);
  assert.deepEqual(askedProblems(fix, scene(video), before), ['it has no title "Focus in 8 weeks"'], 'deleting the title does not fix it');
  assert.deepEqual(askedProblems(fix, scene({ ...video, end_time: 8 }, title(85, { end_time: 8 })), before),
    ['the title leaves at 8 s, not 4 s', 'something other than the title changed']);
});

test('unrelated and unsuccessful calls do not establish discovery', () => {
  for (const c of [call('source_map', {}), { ...call('search_tools', {}), evidence: ['UPDATE_LAYER'] }, { ...call('search_tools', {}, 1, true), evidence: ['TITLE_CARD'] }]) {
    assert.equal(scoreCase(testCase, 'ACTION: TITLE_CARD', [c]).pass, false);
  }
});
