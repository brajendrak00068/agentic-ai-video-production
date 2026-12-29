#!/usr/bin/env node
// Regenerates every doc section and manifest field that describes the MCP tool
// surface, from the snapshot in mcp-server/surface/ (npm run surface:snapshot).
//
//   node scripts/generate-docs.mjs          rewrite generated blocks, llms.txt and manifests
//   node scripts/generate-docs.mjs --check  exit 1 if anything is stale (CI)
//
// Docs: the text between
//   <!-- surface:start name=<block> -->
//   <!-- surface:end -->
// (in YAML: `# surface:start name=<block>` / `# surface:end`) is replaced by
// the block's rendering below. Text outside the markers stays hand-written.
// Tool names, tool tables and tool counts come only from the snapshot.
//
// Manifests: versions follow mcp-server/package.json (or, for plugins with
// their own release line, that plugin's own source of truth), and tool lists
// follow the snapshot. See AGENTS.md for the contributor workflow.

import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, HOSTED_URL, TOOL_GROUPS, HERMES_TOOL_MAP, loadSurface, hermesToolNames, openclawToolNames, toolReferences, checkReference,
} from './surface-config.mjs';

const CHECK = process.argv.includes('--check');
const S = loadSurface();
const outputs = new Map(); // relative path -> expected content
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const code = (n) => `\`${n}\``;
const list = (names, sep = ', ') => names.map(code).join(sep);
const tool = (name) => S.modes.default.find((t) => t.name === name);

// ── Groups must cover the snapshot exactly ──────────────────────────────────
{
  const grouped = TOOL_GROUPS.flatMap((g) => g.tools);
  const dup = grouped.filter((n, i) => grouped.indexOf(n) !== i);
  const missing = S.allNames.filter((n) => !grouped.includes(n));
  const unknown = grouped.filter((n) => !S.allNames.includes(n));
  if (dup.length || missing.length || unknown.length) {
    console.error('✗ TOOL_GROUPS (scripts/surface-config.mjs) does not match the snapshot.'
      + (missing.length ? `\n  not in any group: ${missing.join(', ')}` : '')
      + (unknown.length ? `\n  not in the snapshot: ${unknown.join(', ')}` : '')
      + (dup.length ? `\n  in two groups: ${dup.join(', ')}` : ''));
    process.exit(1);
  }
}

const groupTools = (g) => S.allNames.filter((n) => g.tools.includes(n)); // tools/list order
const firstSentence = (s) => {
  const flat = (s || '').replace(/\s+/g, ' ').trim();
  // End at the first . ! ? followed by a space or the end, but not after e.g. / i.e. / etc. / vs.
  const re = /[.!?](?=\s|$)/g;
  let end = flat.length;
  for (let m; (m = re.exec(flat));) {
    if (/\b(e\.g|i\.e|etc|vs)$/i.test(flat.slice(0, m.index))) continue;
    end = m.index + 1;
    break;
  }
  return flat.slice(0, end).replace(/\|/g, '\\|');
};
const generatedNote = (what = 'this block') => `<sub>Generated from the tool snapshot in [\`mcp-server/surface/\`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (\`levea-mcp-server\` ${S.version}); edit ${what} by changing the server or \`scripts/\`, then run \`npm run docs:generate\` in \`mcp-server/\`.</sub>`;

const VARS = {
  version: S.version,
  defaultCount: String(S.defaultNames.length),
  hostedUrl: HOSTED_URL,
};
function fill(template, file) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in VARS)) throw new Error(`${file}: unknown placeholder {{${k}}}`);
    return VARS[k];
  });
}
const agentGuide = () => fill(read('scripts/templates/agent-guide.md'), 'scripts/templates/agent-guide.md').trim();

// Access level of a tool, from its own annotations. A sensitive write removes a
// stored item for good; every tool that does so is a destructive delete_* tool.
const ACCESS_LEVELS = [
  { id: 'read', label: 'Read', meaning: 'Returns information. Changes nothing in your account.' },
  { id: 'write', label: 'Write', meaning: 'Creates or changes something. Edits made with `execute_action` / `execute_batch` are saved as versions you can go back to; `delete_variant` inside them is permanent and runs only with `confirm_destructive: true`. A save under a name you already use replaces that item.' },
  { id: 'sensitive', label: 'Sensitive write', meaning: 'Deletes a stored item for good. Ask the user every time.' },
];
function accessOf(t) {
  const a = t.annotations || {};
  if (a.readOnlyHint) return 'read';
  return a.destructiveHint && t.name.startsWith('delete_') ? 'sensitive' : 'write';
}

// ── Block renderers ─────────────────────────────────────────────────────────
const BLOCKS = {
  // One line: version and counts.
  'surface-summary': () => `\`levea-mcp-server\` ${S.version} lists **${S.defaultNames.length} tools** — the same on the hosted endpoint and with \`npx -y levea-mcp-server\`. Your agent plans the edit and the direct tools run it: \`search_tools\` → \`source_map\` → \`execute_batch\` → \`render_preview\` → \`VERIFY_EDIT\` → \`EXPORT_VIDEO\`.`,

  // Inline: the tool count (for table cells and sentences).
  'tool-counts': () => `${S.defaultNames.length} tools`,

  // Grouped table of every tool.
  'tool-groups': () => [
    '| Group | Tools |',
    '| --- | --- |',
    ...TOOL_GROUPS.map((g) => `| **${g.label}** | ${list(groupTools(g))} |`),
    '',
    `${S.defaultNames.length} tools. Read tools such as \`timeline_view\`, \`list_layers\`, \`query_transcript\` and \`measure_audio\` also run inside \`execute_batch\` / \`execute_action\`; \`search_tools\` lists them.`,
    '',
    generatedNote('the table'),
  ].join('\n'),

  // Every tool by what it may do: read, write or sensitive write.
  'tool-access': () => [
    '| Access | Tools | What it means |',
    '| --- | --- | --- |',
    ...ACCESS_LEVELS.map((l) => {
      const names = S.allNames.filter((n) => accessOf(tool(n)) === l.id);
      return `| **${l.label}** (${names.length}) | ${list(names)} | ${l.meaning} |`;
    }),
    '',
    generatedNote('the table'),
  ].join('\n'),

  // Every tool with its title, hints and first sentence of its description.
  'tool-reference': () => [
    '| Tool | What it does | Hints |',
    '| --- | --- | --- |',
    ...S.allNames.map((n) => {
      const t = tool(n);
      const a = t.annotations || {};
      const hints = [a.readOnlyHint ? 'read-only' : null, a.destructiveHint ? 'destructive' : null, a.idempotentHint ? 'idempotent' : null, a.openWorldHint ? 'open-world' : null].filter(Boolean).join(', ') || '—';
      return `| ${code(n)} | **${t.title ?? n}.** ${firstSentence(t.description)} | ${hints} |`;
    }),
    '',
    `Full input schemas: \`tools/list\` over MCP, or [\`mcp-server/surface/default/\`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface/default) (one JSON file per tool).`,
    '',
    generatedNote('the table'),
  ].join('\n'),

  // The calling-agent guide (template + snapshot).
  'agent-guide': () => agentGuide(),

  // Short tool section for SKILL.md files.
  'skill-surface': () => [
    `**On the Levea MCP server** (\`${HOSTED_URL}\`, or \`npx -y levea-mcp-server\`): your agent plans the edit and the direct tools run it — \`search_tools\` → \`source_map\` → \`execute_batch\` → \`render_preview\` (look; fix with another \`execute_batch\`) → \`VERIFY_EDIT\` → \`EXPORT_VIDEO\`, with \`get_action_schema\` for exact params and \`search_skills\` / \`load_skill\` for craft playbooks.`,
    `\`levea-mcp-server\` ${S.version} lists ${S.defaultNames.length} tools, the same on the hosted endpoint and with npx; Levea does not plan edits from a prompt for agents (the old autonomous tools were removed).`,
  ].join('\n'),

  // Hermes plugin: its tools and the MCP tool each mirrors.
  'hermes-tools': () => {
    const names = hermesToolNames();
    const unmapped = names.filter((n) => !HERMES_TOOL_MAP[n]);
    if (unmapped.length) throw new Error(`hermes-plugin tools without an entry in HERMES_TOOL_MAP: ${unmapped.join(', ')}`);
    return [
      '| Hermes tool | Same as MCP tool | What it does |',
      '| --- | --- | --- |',
      ...names.map((n) => {
        const m = HERMES_TOOL_MAP[n];
        const t = tool(m);
        if (!t) throw new Error(`HERMES_TOOL_MAP maps ${n} to ${m}, which is not in the snapshot`);
        return `| ${code(n)} | ${code(m)} | ${t.title ?? ''}: ${firstSentence(t.description)} |`;
      }),
      '',
      `This plugin calls the Levea REST API with your key and offers the same direct tools as the MCP server (\`levea-mcp-server\` ${S.version}): your agent plans the edit, the tools run it.`,
    ].join('\n');
  },

  // Hermes plugin.yaml description (YAML block).
  'hermes-description': () => `description: "AI video editor and agentic video editing agent via Levea for creators, podcasters and marketing teams: turn long videos, podcasts and interviews into Shorts, Reels and TikToks (trim, 9:16 active-speaker reframe, animated captions, B-roll, multicam, audio cleanup, voiceover, music, color grading, motion graphics, MP4 export). Your agent plans the edit and drives Levea's direct canonical actions with rendered-frame previews (the same direct tools as levea-mcp-server ${S.version}), then exports. Includes job and task status polling tools."`,
};

// ── Which file carries which blocks (a missing marker fails the check) ──────
const BLOCK_FILES = {
  'README.md': ['surface-summary', 'tool-groups', 'tool-access'],
  'AGENTS.md': ['surface-summary'],
  'mcp-server/README.md': ['surface-summary', 'tool-groups', 'tool-reference', 'agent-guide'],
  'mcp-server/llms-install.md': ['surface-summary', 'tool-groups'],
  'llms-full.txt': ['surface-summary', 'tool-groups', 'tool-counts'],
  'mcp-server/MUSE_CONNECTOR_SUBMISSION.md': ['tool-counts'],
  'claude-plugin/skills/levea-video-editor/SKILL.md': ['skill-surface'],
  'hermes-plugin/README.md': ['hermes-tools'],
  'hermes-levea/README.md': ['surface-summary', 'tool-groups'],
  'hermes-plugin/plugin.yaml': ['hermes-description'],
};
function walkSkills(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'node_modules' ? [] : walkSkills(rel);
    return d.name === 'SKILL.md' ? [rel] : [];
  });
}
for (const f of walkSkills('skills')) BLOCK_FILES[f] = ['skill-surface'];

const MD = { start: /<!-- surface:start name=([\w-]+)[^>]*-->/g, end: '<!-- surface:end -->' };
const YML = { start: /^# surface:start name=([\w-]+).*$/gm, end: '# surface:end' };

function renderBlocks(file, text, required) {
  const syntax = file.endsWith('.yaml') || file.endsWith('.yml') ? YML : MD;
  const seen = [];
  let out = '';
  let pos = 0;
  syntax.start.lastIndex = 0;
  let m;
  while ((m = syntax.start.exec(text))) {
    const name = m[1];
    const render = BLOCKS[name];
    if (!render) throw new Error(`${file}: unknown surface block "${name}"`);
    const bodyStart = m.index + m[0].length;
    const endAt = text.indexOf(syntax.end, bodyStart);
    if (endAt === -1) throw new Error(`${file}: surface block "${name}" has no ${syntax.end}`);
    const inline = !text.slice(bodyStart, endAt).includes('\n');
    const body = render();
    out += text.slice(pos, bodyStart) + (inline ? body.replace(/\n/g, ' ') : `\n${body}\n`);
    pos = endAt;
    syntax.start.lastIndex = endAt;
    seen.push(name);
  }
  out += text.slice(pos);
  const missing = required.filter((b) => !seen.includes(b));
  if (missing.length) throw new Error(`${file}: missing surface block(s) ${missing.join(', ')} (add the markers; see AGENTS.md)`);
  return out;
}

for (const [file, required] of Object.entries(BLOCK_FILES)) {
  if (!exists(file)) throw new Error(`${file} is listed in BLOCK_FILES but does not exist`);
  outputs.set(file, renderBlocks(file, read(file), required));
}

// ── llms.txt (whole file) ───────────────────────────────────────────────────
outputs.set('llms.txt', `# Levea — AI video editor over MCP

> Levea (https://livecore.ai/?utm_source=llms-txt&utm_medium=listing&utm_campaign=mcp) is a cloud GPU video editor that AI agents drive over the Model Context Protocol. Your agent plans the edit; Levea's direct tools execute each canonical action (cuts, captions, 9:16 reframe, color, motion graphics, VFX, audio, export) exactly as given, render real frames for checking, and export MP4. Every edit is a versioned project that also opens in the web studio.

This file is generated from the tool snapshot of \`levea-mcp-server\` ${S.version} (\`mcp-server/surface/\`). Do not edit it by hand; run \`npm run docs:generate\` in \`mcp-server/\`.

## Connect

- Hosted MCP endpoint (Streamable HTTP, OAuth 2.1 + PKCE, no API key): ${HOSTED_URL}
- Perplexity: open https://www.perplexity.ai/plugins/connectors/levea, click Connect and sign in
- Local stdio fallback for clients without remote MCP: \`npx -y levea-mcp-server\` with \`LEVEA_API_KEY\` (key at https://livecore.ai/?openclaw=1&utm_source=llms-txt&utm_medium=listing&utm_campaign=mcp)
- Web studio: https://livecore.ai/?utm_source=llms-txt&utm_medium=listing&utm_campaign=mcp

## Tools

${BLOCKS['surface-summary']()}

${S.allNames.map((n) => {
  const t = tool(n);
  return `- \`${n}\`: ${firstSentence(t.description).replace(/\\\|/g, '|')}`;
}).join('\n')}

## Agent guide

${agentGuide()}

## Levea, ffmpeg or an HTML video tool?

- **\`ffmpeg\` / MoviePy**: enough for trims, joins and format changes. It has filters for LUTs, chroma key, ducking and loudness, but no active-speaker tracking, face-aware captions or word-boundary cuts.
- **HTML / headless-Chrome tools (such as HyperFrames)**: the more flexible choice for code-driven motion design with no footage.
- **Levea**: for editing real footage (talking heads, podcasts, interviews, shorts) with graphics on top. It tracks faces and speakers, cuts on words, keeps captions off faces, and leaves an editable project.

## Docs

- [MCP server README](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/mcp-server/README.md): install, tool reference, REST API
- [Agent install guide](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/mcp-server/llms-install.md)
- [Tool snapshot (one JSON schema per tool)](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface)
- [Full reference](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/llms-full.txt)
- [Craft skills (SKILL.md)](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/skills)
- [npm: levea-mcp-server](https://www.npmjs.com/package/levea-mcp-server)
- [MCP Registry: io.github.brajendrak00068/levea-mcp-server](https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server)
`);

// ── Manifests ───────────────────────────────────────────────────────────────
const mcpVersion = JSON.parse(read('mcp-server/package.json')).version;
if (mcpVersion !== S.version) {
  console.error(`✗ mcp-server/package.json is ${mcpVersion} but the snapshot is ${S.version}. Run: npm run surface:snapshot`);
  process.exit(1);
}
const jsonOut = (v) => `${JSON.stringify(v, null, 2)}\n`;
function editJson(file, fn) {
  const v = JSON.parse(outputs.get(file) ?? read(file));
  fn(v);
  outputs.set(file, jsonOut(v));
}

// The .mcpb manifest: version + the default tool list (name/description for
// the MCPB validator; full schema + annotations under _meta for registries).
const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    success: { type: 'boolean', description: 'Whether the operation succeeded' },
    export_url: { type: 'string', description: 'Direct URL to finished MP4 render' },
    jobId: { type: 'string', description: 'Asynchronous job ID' },
    summary: { type: 'string', description: 'Summary of actions executed' },
    result: { type: 'object', description: 'Execution outcome payload' },
    error: { type: 'string', description: 'Error message if failed' },
  },
};
editJson('mcp-server/manifest.json', (m) => {
  m.version = mcpVersion;
  m.tools = S.modes.default.map((t) => ({ name: t.name, description: t.description }));
  m._meta = {
    ...(m._meta || {}),
    tools: Object.fromEntries(S.modes.default.map((t) => [t.name, {
      description: t.description,
      inputSchema: t.inputSchema,
      outputSchema: OUTPUT_SCHEMA,
      annotations: { ...t.annotations, audience: ['user', 'assistant'] },
    }])),
  };
});
editJson('mcp-server/server.json', (s) => {
  s.version = mcpVersion;
  for (const p of s.packages || []) if (p.identifier === 'levea-mcp-server') p.version = mcpVersion;
});
// Thin wrappers of the hosted endpoint: no release line of their own.
editJson('gemini-extension.json', (g) => { g.version = mcpVersion; });
editJson('chatgpt-plugin/plugin.json', (c) => {
  c.version = mcpVersion;
  // Review test cases may only trigger tools the hosted endpoint lists.
  for (const tc of c.extensions?.['com.openai']?.review?.test_cases?.positive || []) {
    for (const n of String(tc.tools_triggered || '').split(',').map((x) => x.trim()).filter(Boolean)) {
      if (!S.defaultNames.includes(n)) throw new Error(`chatgpt-plugin/plugin.json: test case "${tc.description}" triggers ${n}, which the hosted endpoint does not list`);
    }
  }
});
// Plugins with their own release line keep it; their copies stay in step.
{
  const claude = JSON.parse(read('claude-plugin/.claude-plugin/plugin.json')).version;
  editJson('claude-plugin/.cursor-plugin/plugin.json', (c) => { c.version = claude; });
  const openclaw = JSON.parse(read('package.json')).version;
  editJson('openclaw.plugin.json', (o) => {
    o.version = openclaw;
    o.contracts = { ...(o.contracts || {}), tools: openclawToolNames() };
  });
}
// The Hermes MCP registration pins the server it runs.
{
  const pin = `levea-mcp-server@^${mcpVersion}`;
  for (const file of ['hermes-levea/README.md', 'hermes-levea/hermes.plugin.json']) {
    outputs.set(file, (outputs.get(file) ?? read(file)).replace(/levea-mcp-server@\^\d+\.\d+\.\d+/g, pin));
  }
  editJson('hermes-levea/package.json', (p) => { if (p.dependencies?.['levea-mcp-server']) p.dependencies['levea-mcp-server'] = `^${mcpVersion}`; });
}

// ── Self-check: generated text names only real tools ────────────────────────
for (const [file, content] of outputs) {
  if (!/\.(md|txt)$/.test(file)) continue;
  for (const r of toolReferences(content)) {
    const err = checkReference(r.name, r.text, S, { hermes: hermesToolNames(), openclaw: openclawToolNames() });
    if (err) throw new Error(`${file}:${r.line}: ${err}`);
  }
}

// ── Write or check ──────────────────────────────────────────────────────────
const stale = [];
for (const [file, content] of outputs) {
  const abs = path.join(ROOT, file);
  const current = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
  if (current === content) continue;
  stale.push(file);
  if (!CHECK) fs.writeFileSync(abs, content);
}
if (CHECK && stale.length) {
  console.error(`✗ generated docs are stale. Run: npm run docs:generate (in mcp-server/)\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
console.log(CHECK
  ? `✓ generated docs in sync (${outputs.size} files, levea-mcp-server ${S.version})`
  : `✓ regenerated ${stale.length} of ${outputs.size} files from mcp-server/surface (levea-mcp-server ${S.version})`);
