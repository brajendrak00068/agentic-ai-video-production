// The docs describe the tool surface the server actually lists. The snapshot
// in surface/ is dumped from the built server (npm run surface:snapshot);
// docs:generate renders every tool table, list and count from it. These tests
// fail when the snapshot is stale, when generated docs or manifests drift from
// it, and when any doc or SKILL.md names a tool the server does not list.
// Runs against the built package: `npm run build && npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { TOOLS, listedTools } from '../dist/server.js';
import {
  ROOT, TOOL_ALIASES, loadSurface, docFiles, toolReferences, checkReference, captionTemplateCounts, hermesToolNames, openclawToolNames,
} from '../../scripts/surface-config.mjs';

const S = loadSurface();
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { cwd: path.join(ROOT, 'mcp-server'), encoding: 'utf8' });
const plugins = { hermes: hermesToolNames(), openclaw: openclawToolNames() };

test('surface/ is what the built server lists (npm run surface:snapshot)', () => {
  const r = run('scripts/surface-snapshot.mjs', '--check');
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.deepEqual(S.defaultNames, listedTools().map((t) => t.name));
  assert.deepEqual(S.allNames, TOOLS.map((t) => t.name));
  assert.equal(S.version, JSON.parse(read('mcp-server/package.json')).version);
});

test('generated docs, llms.txt and manifests match the snapshot (npm run docs:generate)', () => {
  const r = run('../scripts/generate-docs.mjs', '--check');
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('every surface block in the docs has generated content', () => {
  const empty = [];
  for (const file of [...docFiles(), 'hermes-plugin/plugin.yaml']) {
    const text = read(file);
    for (const m of text.matchAll(/(?:<!-- |# )surface:start name=([\w-]+)[^\n]*?(?:-->|\n)([\s\S]*?)(?:<!-- |# )surface:end/g)) {
      if (!m[2].trim()) empty.push(`${file}: ${m[1]}`);
    }
  }
  assert.deepEqual(empty, []);
});

test('no doc or SKILL.md names a tool the server does not list', () => {
  const problems = [];
  for (const file of docFiles()) {
    for (const ref of toolReferences(read(file))) {
      const err = checkReference(ref.name, ref.text, S, plugins);
      if (err) problems.push(`${file}:${ref.line}: ${err}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('a removed tool is caught unless the line says so; read tools and plugin tools pass', () => {
  const names = (text) => toolReferences(text).map((r) => checkReference(r.name, r.text, S, plugins)).filter(Boolean);
  assert.equal(names('Shorten the clip with `trim_layer`.').length, 1);
  assert.match(names('Use `update_layer { layer_id }`.')[0], /Removed in 0\.7\.4/);
  assert.equal(names('`apply_transition` was removed in 0.7.4; use `execute_action`.').length, 0);
  assert.equal(names('```\nupdate_layer { "layer_id": "a" }\n```').length, 1);
  assert.equal(names('`list_layers`, `query_transcript` (read tools through `execute_action`)').length, 0);
  assert.equal(names('`levea_execute_batch`, `check_task_status`').length, 0);
  assert.equal(names('Call `queue_edit` for long edits.').length, 1);
  assert.equal(names('`queue_edit` was removed with autonomous mode.').length, 0);
  assert.equal(names('`levea_update_layer`').length, 1);
  assert.equal(names('`list_everything`').length, 1);
  assert.equal(names('`project_id`, `video_url`, `style_reference_url`').length, 0);
  for (const [name, alias] of Object.entries(TOOL_ALIASES)) {
    assert.ok(!S.allNames.includes(name), `${name} is an alias but the server lists it`);
    assert.ok(alias.note && alias.use, `${name} needs a note and a replacement`);
  }
});

test('tool counts in docs are the snapshot\'s, and no doc puts a number on the caption template library', () => {
  const counts = new Set([S.defaultNames.length, S.allNames.length]);
  const problems = [];
  const files = [...docFiles(), 'chatgpt-plugin/plugin.json', 'mcp-server/package.json', 'mcp-server/manifest.json',
    'mcp-server/server.json', 'gemini-extension.json', '.claude-plugin/marketplace.json', '.cursor-plugin/marketplace.json',
    'claude-plugin/.claude-plugin/plugin.json', 'hermes-plugin/plugin.yaml', 'hermes-levea/hermes.plugin.json', 'openclaw.plugin.json'];
  for (const file of files) {
    const text = read(file);
    for (const hit of captionTemplateCounts(text)) problems.push(`${file}: "${hit}" (say "built-in caption templates"; list_caption_templates has the current list)`);
    for (const m of text.matchAll(/\b(\d{1,3}) (?:MCP |annotated |default )?tools\b/gi)) {
      if (!counts.has(Number(m[1]))) problems.push(`${file}: "${m[0]}" (the server lists ${[...counts].join(' / ')}; use a surface block)`);
    }
  }
  assert.deepEqual(problems, []);
});

test('the ChatGPT plugin connects to its own surface, and its review cases trigger only tools listed there', () => {
  const plugin = JSON.parse(read('chatgpt-plugin/plugin.json')).extensions['com.openai'];
  assert.ok(JSON.parse(read('chatgpt-plugin/mcp.json')).mcpServers.levea.url.endsWith('/api/v1/misc/mcp-chatgpt'));
  const names = new Set(listedTools('chatgpt').map((t) => t.name));
  const { positive, negative } = plugin.review.test_cases;
  assert.deepEqual([positive.length, negative.length], [5, 3]);
  for (const tc of positive) for (const n of tc.tools_triggered.split(', ')) assert.ok(names.has(n), `"${tc.description}" triggers ${n}`);
});

test('manifests carry the package version and, where they list tools, the default list', () => {
  const v = S.version;
  const manifest = JSON.parse(read('mcp-server/manifest.json'));
  assert.equal(manifest.version, v);
  assert.deepEqual(Object.keys(manifest._meta.tools), S.defaultNames);
  const server = JSON.parse(read('mcp-server/server.json'));
  assert.equal(server.version, v);
  assert.equal(server.packages.find((p) => p.identifier === 'levea-mcp-server').version, v);
  assert.equal(JSON.parse(read('gemini-extension.json')).version, v);
  assert.equal(JSON.parse(read('chatgpt-plugin/plugin.json')).version, v);
  // Plugins that connect to the hosted endpoint must not promise prompt-only editing.
  for (const file of ['gemini-extension.json', 'chatgpt-plugin/plugin.json', 'claude-plugin/.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', '.cursor-plugin/marketplace.json', 'mcp-server/server.json']) {
    assert.doesNotMatch(read(file), /prompt-first|Autonomous natural-language|Autonomous AI Video Editor/i, file);
  }
  for (const n of openclawToolNames()) assert.ok(S.allNames.includes(n), `OpenClaw tool ${n} is not an MCP tool`);
});
