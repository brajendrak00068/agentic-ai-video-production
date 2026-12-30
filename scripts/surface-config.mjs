// Shared by scripts/generate-docs.mjs and mcp-server/test/surfaceDocs.test.mjs.
// The tool surface itself (names, titles, annotations, counts, descriptions)
// is never written here: it is read from mcp-server/surface/, which
// `npm run surface:snapshot` dumps from the built server. This file holds only
// what the server does not know: how tools are grouped in docs, which names
// were removed or renamed, and which snake_case names are not MCP tools.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SURFACE_DIR = path.join(ROOT, 'mcp-server', 'surface');
export const HOSTED_URL = 'https://api.livecore.ai/api/v1/misc/mcp';

/** The committed snapshot: index plus the full tools/list entries. */
export function loadSurface() {
  const index = JSON.parse(fs.readFileSync(path.join(SURFACE_DIR, 'index.json'), 'utf8'));
  const modes = {};
  for (const [mode, m] of Object.entries(index.modes)) {
    modes[mode] = m.tools.map((t) => JSON.parse(fs.readFileSync(path.join(SURFACE_DIR, mode, `${t.name}.json`), 'utf8')));
  }
  const defaultNames = index.modes.default.tools.map((t) => t.name);
  return {
    index,
    version: index.version,
    modes,
    defaultNames,
    allNames: defaultNames,
  };
}

/**
 * How docs group the tools. Every tool in the snapshot must be in exactly one
 * group and every name here must be in the snapshot, or docs:generate fails —
 * so a new tool cannot ship without a place in the docs.
 */
export const TOOL_GROUPS = [
  { id: 'plan', label: 'Plan & inspect', tools: ['search_tools', 'get_action_schema', 'source_map', 'timeline_view'] },
  { id: 'edit', label: 'Edit & look', tools: ['execute_action', 'execute_batch', 'render_preview'] },
  { id: 'craft', label: 'Craft skills', tools: ['search_skills', 'load_skill', 'read_skill_resource'] },
  { id: 'own-skills', label: 'Your own skills', tools: ['save_skill', 'delete_skill'] },
  { id: 'shaderfx', label: 'ShaderFX (your own WGSL GPU effects)', tools: ['create_shader_effect', 'list_shader_effects', 'apply_shader_effect', 'delete_shader_effect'] },
  { id: 'jobs', label: 'Jobs & tasks', tools: ['check_job_status', 'check_task_status'] },
  { id: 'captions', label: 'Caption templates', tools: ['list_caption_templates', 'apply_caption_template', 'save_caption_template', 'save_current_caption_template', 'delete_caption_template'] },
  { id: 'brand', label: 'Brand kits', tools: ['list_brand_kits', 'get_brand_kit', 'create_brand_kit', 'update_brand_kit', 'delete_brand_kit'] },
  { id: 'projects', label: 'Projects', tools: ['list_projects', 'get_project', 'create_project', 'delete_project'] },
  { id: 'assets', label: 'Assets', tools: ['asset_upload_url', 'list_assets', 'delete_asset', 'transcribe_asset'] },
  { id: 'diagnostics', label: 'Diagnostics', tools: ['editor_health'] },
];

/**
 * Tool names that are no longer (or never were) MCP tools of levea-mcp-server.
 * A doc may name one only on a line that also says what happened (the `note`
 * words "removed" / "renamed" / "deprecated", or the replacement); anywhere
 * else the docs test fails and prints the note.
 */
export const TOOL_ALIASES = {
  update_layer: { status: 'removed', in: '0.7.4', use: 'execute_action { action: "UPDATE_LAYER" }', note: 'Removed in 0.7.4 (duplicated UPDATE_LAYER through execute_action, without its strict param checks).' },
  delete_layer: { status: 'removed', in: '0.7.4', use: 'execute_action { action: "DELETE_LAYER" }', note: 'Removed in 0.7.4 (duplicated DELETE_LAYER through execute_action).' },
  trim_layer: { status: 'removed', in: '0.7.4', use: 'execute_action { action: "TRIM_LAYER" }', note: 'Removed in 0.7.4 (duplicated TRIM_LAYER through execute_action).' },
  apply_transition: { status: 'removed', in: '0.7.4', use: 'execute_action { action: "TRANSITION" }', note: 'Removed in 0.7.4 (duplicated TRANSITION through execute_action).' },
  apply_edit: { status: 'never-mcp', in: null, use: 'execute_batch', note: 'A backend tool of an unpublished server copy; levea-mcp-server never listed it.' },
  autonomous_edit: { status: 'removed', in: 'unreleased', use: 'the direct tools (search_tools → source_map → execute_batch → render_preview → VERIFY_EDIT → EXPORT_VIDEO)', note: 'Removed with autonomous mode (Levea no longer plans edits from a prompt for agents).' },
  autonomous_edit_streaming: { status: 'removed', in: 'unreleased', use: 'the direct tools (search_tools → source_map → execute_batch → render_preview → VERIFY_EDIT → EXPORT_VIDEO)', note: 'Removed with autonomous mode (Levea no longer plans edits from a prompt for agents).' },
  queue_edit: { status: 'removed', in: 'unreleased', use: 'the direct tools (execute_batch; a call still running is followed with check_task_status { task_id: "dc_…" })', note: 'Removed with autonomous mode (Levea no longer plans edits from a prompt for agents).' },
  get_active_task: { status: 'removed', in: 'unreleased', use: 'check_task_status { task_id: "dc_…" } for a direct call still running', note: 'Removed with autonomous mode (Levea no longer plans edits from a prompt for agents).' },
  get_edit_plan: { status: 'never-mcp', in: null, use: 'execute_action { action: "get_edit_plan" } (read tool)', note: 'A backend read tool, reached through execute_action; never an MCP tool.' },
};

/**
 * snake_case names that look like tools but are not MCP tools: backend read
 * tools and lowercase history actions, all reached through execute_action /
 * execute_batch (`{ action: "<name>" }`). Keep in step with the backend's
 * DIRECT_READ_TOOLS; search_tools lists them at runtime.
 */
export const EXECUTE_ACTION_NAMES = new Set([
  // read tools
  'timeline_view', 'get_edit_plan', 'list_versions', 'scene_diff', 'list_variants', 'compare_variants', 'list_layers',
  'explain_check', 'measure_audio', 'music_structure', 'measure_picture', 'measure_color', 'inspect_layer', 'scene_changes',
  'query_transcript', 'list_sources', 'search_shots', 'bin_search', 'shot_timeline', 'read_source_transcript', 'source_map',
  'view_source_frames', 'contact_sheet', 'listen_source_audio', 'watch_source_video', 'hear_audio', 'watch_timeline', 'hear_mix',
  // lowercase history / variant actions
  'restore_version', 'revert_steps', 'checkpoint', 'fork_variant', 'promote_variant', 'delete_variant',
]);

/**
 * First words that make a snake_case name read as a tool call. A name with one
 * of these first words that is not in the snapshot, not an execute_action name
 * and not an alias fails the docs test.
 */
export const TOOL_VERBS = new Set([
  'list', 'get', 'create', 'update', 'delete', 'save', 'apply', 'check', 'search', 'execute', 'render', 'load', 'read',
  'trim', 'queue', 'autonomous', 'transcribe', 'editor',
]);

/** Fields of a tool's reply whose name starts like a tool's: docs may name them. */
export const REPLY_FIELDS = new Set(['render_check']);

/** Hermes plugin (hermes-plugin/) tool → the levea-mcp-server tool it mirrors. */
export const HERMES_TOOL_MAP = {
  levea_job_status: 'check_job_status',
  levea_task_status: 'check_task_status',
  levea_search_tools: 'search_tools',
  levea_get_action_schema: 'get_action_schema',
  levea_execute_action: 'execute_action',
  levea_execute_batch: 'execute_batch',
  levea_render_preview: 'render_preview',
  levea_search_skills: 'search_skills',
  levea_load_skill: 'load_skill',
  levea_read_skill_resource: 'read_skill_resource',
  levea_asset_upload_url: 'asset_upload_url',
};

/** The Hermes plugin's own tool names, from hermes-plugin/plugin.yaml provides_tools. */
export function hermesToolNames() {
  const yaml = fs.readFileSync(path.join(ROOT, 'hermes-plugin', 'plugin.yaml'), 'utf8');
  const m = yaml.match(/^provides_tools:\n((?:\s+- .+\n)+)/m);
  if (!m) throw new Error('hermes-plugin/plugin.yaml: provides_tools not found');
  return m[1].split('\n').map((l) => l.replace(/^\s+- /, '').trim()).filter(Boolean);
}

/** The OpenClaw plugin's own tool names, from index.ts api.registerTool({ name }). */
export function openclawToolNames() {
  const src = fs.readFileSync(path.join(ROOT, 'index.ts'), 'utf8');
  return [...src.matchAll(/api\.registerTool\(\{\s*name:\s*'([^']+)'/g)].map((m) => m[1]);
}

/**
 * Every place a doc names something that reads as a tool: inline code that is
 * a snake_case name (optionally called: `name(...)`, `name { ... }`), and
 * fenced-code lines that start with such a call. Returns { name, line, text }.
 */
export function toolReferences(text) {
  const refs = [];
  const lines = text.split('\n');
  let fenced = false;
  const NAME = '([a-z][a-z0-9]*(?:_[a-z0-9]+)+)';
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return; }
    if (fenced) {
      const m = line.match(new RegExp(`^\\s*(?:\\d+\\.\\s*)?${NAME}\\s*(?:\\(|\\{)`));
      if (m) refs.push({ name: m[1], line: i + 1, text: line });
      return;
    }
    for (const m of line.matchAll(new RegExp(`\`${NAME}(?:\\s*(?:\\(|\\{)[^\`]*)?\``, 'g'))) refs.push({ name: m[1], line: i + 1, text: line });
  });
  return refs;
}

/** Whether a referenced name is a problem; returns an error message or null. */
export function checkReference(name, line, surface, { hermes = [], openclaw = [] } = {}) {
  if (surface.allNames.includes(name) || REPLY_FIELDS.has(name)) return null;
  const alias = TOOL_ALIASES[name];
  if (alias) {
    const explained = /\b(removed|renamed|deprecated|never an MCP tool)\b/i.test(line);
    return explained ? null : `\`${name}\` is not an MCP tool of levea-mcp-server ${surface.version}: ${alias.note} Use ${alias.use}.`;
  }
  if (EXECUTE_ACTION_NAMES.has(name)) return null;
  if (name.startsWith('levea_')) {
    return hermes.includes(name) ? null : `\`${name}\` is not a Hermes plugin tool (hermes-plugin/plugin.yaml provides_tools).`;
  }
  if (openclaw.includes(name)) return null;
  const verb = name.split('_')[0];
  if (TOOL_VERBS.has(verb)) {
    return `\`${name}\` reads as a tool but is not in the snapshot (mcp-server/surface, levea-mcp-server ${surface.version}), not a read tool reached through execute_action, and not in TOOL_ALIASES (scripts/surface-config.mjs).`;
  }
  return null;
}

/** Docs whose tool names are checked (and that docs:generate may touch). */
export function docFiles() {
  const out = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'llms.txt', 'llms-full.txt', 'mcp-server/README.md', 'mcp-server/llms-install.md',
    'mcp-server/CHATGPT_DIRECTORY_SUBMISSION.md', 'mcp-server/COMPOSIO_ARCADE_SUBMISSION.md', 'mcp-server/MUSE_CONNECTOR_SUBMISSION.md', 'mcp-server/MUSE_FORM_CLICK_MAP.md',
    'claude-plugin/README.md', 'claude-plugin/skills/levea-video-editor/SKILL.md', 'hermes-plugin/README.md', 'hermes-plugin/skills/levea-video-editing/SKILL.md',
    'hermes-levea/README.md'];
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'node_modules' ? [] : walk(rel);
    return d.name === 'SKILL.md' ? [rel] : [];
  });
  return [...out, ...walk('skills')].filter((f) => fs.existsSync(path.join(ROOT, f)));
}

/**
 * A number in front of "caption templates" goes stale (the library lives in
 * the backend and grows); docs say "built-in caption templates" and point at
 * list_caption_templates instead. Returns the offending matches.
 */
export function captionTemplateCounts(text) {
  const hits = [];
  const patterns = [
    /(?<![\d:.x×])\b\d{2,4}\+?\s+(?:[A-Za-z][\w-]*\s+){0,4}(?:caption|captions|subtitle templates)\b/gi,
    /\bcaptions?\b[^\n|.]{0,30}\(\s*\d{2,4}\+?\s+templates?\s*\)/gi,
    /(?<![\d:.x×])\b\d{2,4}\+?\s+(?:built-in\s+)?templates\b(?=[^\n]{0,80}\b(?:hormozi|karaoke|caption))/gi,
    /\(\s*\d{2,4}\+?\s+templates?\b[^)\n]*\)/gi,
  ];
  for (const re of patterns) for (const m of text.matchAll(re)) hits.push(m[0]);
  return hits;
}
