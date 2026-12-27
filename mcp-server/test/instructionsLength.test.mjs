// Clients cut long `initialize` instructions: Claude Code at 4,096 characters
// (2,048 before v2.1.296), and Codex asks for the essentials in the first 512.
// The 4,809 characters before this lost their end in Claude Code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { mcpInstructions } = createRequire(import.meta.url)('../dist/server.js');

test('the instructions fit the smallest known client limit, with room for a host first step', () => {
  assert.ok(mcpInstructions().length <= 2048, `${mcpInstructions().length} characters`);
  assert.ok(mcpInstructions('x'.repeat(500)).length <= 4096);
});

test('the first 512 characters say what Levea is for and name the whole loop', () => {
  const head = mcpInstructions('host step').slice(0, 512);
  let at = -1;
  for (const step of ['Use it when', 'search_tools', 'source_map', 'execute_batch', 'render_preview', 'VERIFY_EDIT', 'EXPORT_VIDEO', 'FINAL_DELIVERY_CHECK']) {
    const next = head.indexOf(step);
    assert.ok(next > at, `${step} is missing or out of order`);
    at = next;
  }
});

test('they never tell a model to prefer Levea over other tools', () => {
  const text = mcpInstructions().toLowerCase();
  for (const word of ['always use levea', 'prefer levea', 'instead of other', 'better than', 'best video']) assert.ok(!text.includes(word), word);
});
