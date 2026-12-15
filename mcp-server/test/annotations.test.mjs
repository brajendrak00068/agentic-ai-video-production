// A save that replaces an item of the same name is destructive: the backend
// upserts caption templates by name and skills by slug, and keeps no earlier
// copy. Clients (ChatGPT, Claude) ask before a destructive call, so the hint
// must say so. Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, listedTools } from '../dist/server.js';

const REPLACING_SAVES = ['save_caption_template', 'save_current_caption_template', 'save_skill'];

test('saves that replace a same-named item are annotated destructive and say so', () => {
  for (const name of REPLACING_SAVES) {
    for (const t of [TOOLS.find((x) => x.name === name), listedTools(false).find((x) => x.name === name)]) {
      assert.ok(t, `${name} is listed`);
      assert.equal(t.annotations.destructiveHint, true, `${name} destructiveHint`);
      assert.equal(t.annotations.readOnlyHint, false, `${name} readOnlyHint`);
      assert.ok(t.description.includes('replaces'), `${name} description says it replaces`);
    }
  }
});

test('create_* tools that add a new item stay non-destructive', () => {
  for (const name of ['create_brand_kit', 'create_project', 'create_shader_effect']) {
    assert.equal(TOOLS.find((x) => x.name === name).annotations.destructiveHint, false, name);
  }
});

// A connector UI (ChatGPT) shows titles, not names: the step-by-step direct tools
// read as the way to edit, and the autonomous tools as a hand-off to Levea's agent.
test('titles steer to the direct tools and name autonomous mode a hand-off', () => {
  const title = (name) => TOOLS.find((x) => x.name === name).annotations.title;
  assert.equal(title('execute_batch'), 'Edit video (step by step)');
  assert.equal(title('execute_action'), 'Edit video (one action)');
  for (const name of ['autonomous_edit', 'autonomous_edit_streaming', 'queue_edit']) {
    assert.ok(title(name).startsWith('Hand off'), `${name}: ${title(name)}`);
  }
});

test('the edit tools tell the caller to send the user\'s script / notes as reference_text', () => {
  for (const name of ['autonomous_edit', 'autonomous_edit_streaming', 'queue_edit']) {
    const t = TOOLS.find((x) => x.name === name);
    assert.ok(t.inputSchema.properties.reference_text, `${name} takes reference_text`);
    assert.ok(t.description.includes('reference_text'), `${name} description names reference_text`);
  }
  assert.ok(TOOLS.find((x) => x.name === 'search_tools').inputSchema.properties.full, 'search_tools takes full');
});
