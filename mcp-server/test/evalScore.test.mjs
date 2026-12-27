import test from 'node:test';
import assert from 'node:assert/strict';
import { namedAction, scoreCase } from '../../evals/score.mjs';

const call = (tool, args, textBytes = 1000, error = false) => ({ tool, args, textBytes, structuredBytes: textBytes * 2, error });
const testCase = { id: 'title', accept: ['TITLE_CARD'] };

test('the last ACTION line is the answer, whatever its markdown', () => {
  assert.equal(namedAction('ACTION: UPDATE_LAYER\nno, better:\n**ACTION: `TITLE_CARD`**\n'), 'TITLE_CARD');
  assert.equal(namedAction('I would use TITLE_CARD.'), undefined);
});

test('a case passes on an accepted action found with the tools, and counts repeated calls', () => {
  const calls = [call('search_tools', { query: 'title' }, 6000), call('search_tools', { query: 'title' }, 6000), call('get_action_schema', {}, 500, true)];
  const r = scoreCase(testCase, 'ACTION: TITLE_CARD', calls);
  assert.deepEqual([r.pass, r.calls, r.errors, r.repeated, r.textKB, r.structuredKB, r.largestKB], [true, 3, 1, 1, 13, 25, 12]);
  assert.equal(scoreCase(testCase, 'ACTION: CREATE_LAYER', calls).pass, false);
  assert.equal(scoreCase(testCase, 'ACTION: TITLE_CARD', []).pass, false, 'an answer from memory is not a pass');
});
