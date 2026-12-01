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
