/**
 * Levea AI Video Editor — MCP server.
 *
 * Exposes the Levea video editor's direct tools + its surrounding management
 * APIs (caption templates, brand kits, projects, assets) to any MCP
 * client (Claude Desktop, Claude Code, Cursor, Cline, OpenClaw, Hermes, …)
 * over stdio (`index.ts`) or a hosted Streamable HTTP endpoint
 * (`createLeveaMcpServer` + `runWithLeveaConfig`).
 *
 * Architectural posture — **the calling agent plans; a direct canonical
 * suite executes; management tools**:
 *   - `search_tools` / `get_action_schema` / `execute_action` / `execute_batch`
 *     / `render_preview` let a calling agent drive canonical actions itself.
 *   - `create_shader_effect`, `list_shader_effects`, `apply_shader_effect`,
 *     `delete_shader_effect` run the ShaderFX canonical actions through
 *     execute_action: user-written WGSL filters, transitions and generators.
 *   - All OTHER tools are read-only diagnostics or state-management CRUD
 *     (brand kits, projects, assets, caption templates, skills).
 *
 * Config (env, set via the MCP client's `mcpServers` entry):
 *   LEVEA_API_URL   default https://api.livecore.ai
 *   LEVEA_API_KEY   from https://livecore.ai/ (stdio only; the hosted endpoint uses OAuth)
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  McpError,
  type Tool,
  type ToolAnnotations,
} from '@modelcontextprotocol/sdk/types.js';
import { copyAttachments, type AttachmentOutcome } from './attachments';
import {
  hostFileKind,
  type ImportedFile,
  DEFAULT_TIMEOUT_MS,
  BULK_UPLOAD_MAX_FILES,
  assetUploadUrls,
  confirmAssetUploads,
  getJobStatus,
  waitForJob,
  STATUS_WAIT_MAX_MS,
  health,
  listCaptionTemplates,
  saveCaptionTemplate,
  saveCurrentCaptionTemplate,
  applyCaptionTemplate,
  deleteCaptionTemplate,
  getTaskStatus,
  listBrandKits,
  getBrandKit,
  createBrandKit,
  updateBrandKit,
  deleteBrandKit,
  listProjects,
  getProject,
  createProject,
  deleteProject,
  assetUploadUrl,
  listAssets,
  deleteAsset,
  transcribeAsset,
  executeDeterministicTool,
  type ProgressFn,
} from './client';

export { runWithLeveaConfig, type LeveaClientConfig, type LeveaSurface } from './client';
import type { LeveaSurface } from './client';
import { CHATGPT_INSTRUCTIONS, chatgptReply, chatgptTools, toChatgptCall, UPLOAD_TOOL } from './chatgpt';
import { FRAME_CARD_RESOURCE, FRAME_CARD_TOOL, FRAME_CARD_URI, frameCardContents, withFrameCard } from './frameCard';
import { EDITING_INSTRUCTIONS, editingTools, toDefaultCall } from './editing';

export const PKG_VERSION: string =
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  (require('../package.json') as { version: string }).version;

// ───────────────────────────────────────────────────────────────────────────
// Tool schemas
//
// tools/list is read into every calling model's context, so descriptions say
// what a tool is for and point at search_tools / load_skill for the details
// (no catalog counts: they drift).
// ───────────────────────────────────────────────────────────────────────────

type JsonSchema = Record<string, unknown>;

// ShaderFX ABI v3 inputs shared by create_shader_effect and apply_shader_effect.
const SHADER_V3_PROPS: Record<string, JsonSchema> = {
  textures: {
    type: 'array',
    description: '[v3] Up to 4 named textures; read with tex_<name>(uv).',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '[a-z][a-z0-9_]{0,23}' },
        layer_id: { type: 'string', description: 'Layer rendered alone as the texture.' },
        asset_url: { type: 'string', description: 'Public png/jpg/webp ≤ 4096².' },
        space: { type: 'string', enum: ['canvas', 'image'] },
      },
      required: ['name'],
    },
  },
  feedback: { type: 'object', description: '[v3] { enabled, warmup_sec?, clear? }: prev(uv) reads the previous output frame.' },
  data: { type: 'array', items: { type: 'number' }, description: '[v3] Up to 16384 floats for data(i).' },
  data_url: { type: 'string', description: '[v3] URL of a JSON array or CSV, resolved to floats at apply time.' },
  geometry: { type: 'object', description: '[v3] { mode: "quads"|"points", count }: instanced particles drawn by fn instance(i, c).' },
};

// Files attached in the chat. ChatGPT cannot PUT bytes to asset_upload_url, so
// it passes attachments through `openai/fileParams` as { download_url, file_id }
// (Apps SDK: every file object declares all four properties and requires only
// download_url + file_id). The server copies each into Levea storage and seeds
// the project with it (first video → video_url, the rest → assets).
const HOST_FILE_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    download_url: { type: 'string' },
    file_id: { type: 'string' },
    mime_type: { type: 'string' },
    file_name: { type: 'string' },
  },
  required: ['download_url', 'file_id'],
  additionalProperties: false,
};
const FILES_PROP: Record<string, JsonSchema> = {
  files: {
    type: 'array',
    items: HOST_FILE_SCHEMA,
    description: 'Files the user attached in this chat (video, audio, image, PowerPoint .pptx, PDF), as download URLs your host provides (ChatGPT fills this in). Send EVERY attached file, before the first edit. They are copied into Levea; the first video seeds the project (unless video_url is set), other media become assets. A .pptx / PDF deck goes with an IMPORT_SLIDES step: leave its slides_url out, the attached deck fills it. No download URLs (e.g. Codex, files on disk)? Upload them all with asset_upload_url.',
  },
};
/** Tools that take chat-attached files (`openai/fileParams`). */
const FILE_PARAM_TOOLS = new Set(['execute_action', 'execute_batch']);

// Fields shared by execute_action and execute_batch.
const DIRECT_COMMON_PROPS: Record<string, JsonSchema> = {
  project_id: { type: 'string', description: 'Project to edit; reuse the id the first call returned.' },
  video_url: { type: 'string', description: 'Source video URL to seed a new project (first call only).' },
  assets: { type: 'array', items: { type: 'object' }, description: 'Media assets to seed a new project (first call only).' },
  new_project: { type: 'boolean', description: 'With video_url / assets and no project_id: always create a new project, even if this source is already being edited in one (otherwise refused with SEED_DUPLICATE_PROJECT).' },
  variant: { type: 'string', description: 'Edit / read a variant (fork_variant id or label) of project_id instead of its main scene.' },
  ...FILES_PROP,
  scene: { type: 'object', description: 'Inline scene (advanced; the server keeps the project scene).' },
  include_scene: { type: 'boolean', description: 'Return the full scene JSON (large).' },
  idempotency_key: { type: 'string', description: 'Your id for this logical call: a resend returns the first answer instead of applying twice.' },
  rerun: { type: 'boolean', description: 'Run an identical call again on purpose.' },
  dry_run: { type: 'boolean', description: 'Preview the call on a copy of the scene: nothing is committed or charged. Steps that would generate media are not run; generation_quote says how many AI generations they would use.' },
  approved_quote: { type: 'string', description: 'generation_quote.id of the dry run the user agreed to: the call runs only while its AI generation steps are the ones quoted, else GENERATION_QUOTE_CHANGED and nothing runs. Optional.' },
  allow_unknown_params: { type: 'boolean', description: 'Run despite params an action does not take (they are ignored and listed).' },
  reconcile: { type: 'boolean', description: 'Default true: after a change, a structural finishing pass (safe-zone repair, timeline reconcile, layout de-stacking) runs; the response lists each run in finishingApplied and what it changed in structuralChanges. false: the pass does not run (finishingSkipped).' },
  brief: { type: 'string', description: 'The user\'s prompt / creative brief, verbatim. The server keeps its requirements on the project and returns briefChecklist { satisfied, unmet, allSatisfied } on every reply; EXPORT_VIDEO waits until all are met (or allow_incomplete_brief: true). VERIFY_EDIT depth "program" judges the rendered program against it.' },
  brand_kit_id: { type: 'string', description: 'Brand kit to edit under (list_brand_kits / create_brand_kit); default: the project\'s own kit, "none": no kit. The kit fills only style params a step leaves unset (title / caption / text fonts, accent and highlight colours, the logo); a value you set always wins. The reply\'s brandKit lists what was applied and what was kept as you set it; VERIFY_EDIT reports off-kit fonts / colours (brand_consistency). An id that is not yours: BRAND_KIT_NOT_FOUND, nothing runs.' },
  preview_timestamps: { type: 'array', items: { type: 'number' }, description: 'Timeline seconds (e.g. [1.5, 4]): GPU-rendered frames of the result at these times, returned in the same reply.' },
  preview_region: { type: 'object', description: 'Zoom region { x, y, width, height } in 0..1 frame coordinates for preview_timestamps.' },
  preview: { type: 'boolean', description: 'Default true: after a call that commits a changed scene (not a read-only, failed, dry-run or exporting call), the server renders a few small frames of what changed and reports render_check { status: ok | broken | unavailable, frames, findings: [{ code, layerId?, time?, detail, fix }] }: a video that did not decode, a shader that did not build, a black frame, a changed layer nobody can see. It only reports; the edit is committed as sent. false skips it.' },
  style_package: { type: 'string', description: 'Bind a content-family style package across the call.' },
};

const TOOL_DEFS: Tool[] = [
  // ── Direct canonical suite — the primary path for agents: you plan, look and fix ──
  {
    name: 'search_tools',
    description:
      'Start here: search the directly callable editing actions, read/inspection tools and preset catalogs (caption templates, GPU VFX, transitions, color LUTs, title cards, fonts, blend modes). No arguments = a compact overview: the action categories, how to search, the fastest call pattern and the playbook\'s recipes by title (e.g. "explainer" for an educational video from a script). With a query, the matching actions come back with their parameter specs (required params end in "*") and the matching recipe. full: true = everything at once (large).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword, e.g. "karaoke", "whip_pan", "teal_orange", "chromakey".' },
        catalog: {
          type: 'string',
          enum: ['all', 'overview', 'actions', 'captions', 'vfx', 'transitions', 'color_presets', 'title_cards', 'fonts', 'blend_modes', 'properties', 'animatable'],
          description: 'Use overview alone for the capability map, actions for paginated browsing. Default all.',
        },
        category: { type: 'string', description: 'Domain / category filter.' },
        limit: { type: 'number', description: 'Max results (preset catalogs default to 50).' },
        include_schemas: { type: 'boolean', description: 'Force parameter specs on / off (default on for ≤ 25 matches).' },
        offset: { type: 'number', description: 'nextOffset from a previous page.' },
        detail: { type: 'string', enum: ['summary', 'full'], description: 'summary (default) or full action descriptions.' },
        full: { type: 'boolean', description: 'true: every action, read tool and the whole editorial playbook in one (large) answer, instead of the overview a call without arguments gets.' },
      },
      required: [],
    },
  },
  {
    name: 'get_action_schema',
    description:
      'Full input schema and constraints of canonical actions (e.g. COLOR_GRADE, TRIM_LAYER, GENERATE_CAPTIONS, EXPORT_VIDEO) or read tools (e.g. query_transcript, inspect_layer).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'Action or read tool name.' },
        actions: { type: 'array', items: { type: 'string' }, description: 'Several names at once (up to 40); large schemas are summarised (see `compacted`, schemaDetail.paramsOmitted).' },
        params: { type: 'array', items: { type: 'string' }, description: 'Only these parameters, in full (nested schemas, every enum value).' },
        params_by_action: {
          type: 'object',
          additionalProperties: { type: 'array', items: { type: 'string' } },
          description: 'Per-action parameter lists with actions: [...], e.g. { "COLOR_GRADE": ["lut"] }.',
        },
        detail: { type: 'string', enum: ['summary', 'full'], description: 'summary (default, ≤ ~10k tokens) or the whole stored schema.' },
      },
      required: [],
    },
  },
  {
    name: 'source_map',
    description:
      'The whole of every source in a project (or one, with source) in one read: its length; the full transcript as sentence lines with source times, compressed evenly across a long source; and, per section, the signals that were measured: speech loudness (loudest lines marked ▲), pauses, speaker turns, shot changes and the emotion logged per shot. A signal that was not measured is named unavailable. With video_url / assets and no project_id it first creates a project from that media and returns its projectId. The same read as execute_action { action: "source_map" }.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: DIRECT_COMMON_PROPS.project_id!,
        video_url: DIRECT_COMMON_PROPS.video_url!,
        assets: DIRECT_COMMON_PROPS.assets!,
        new_project: DIRECT_COMMON_PROPS.new_project!,
        variant: DIRECT_COMMON_PROPS.variant!,
        source: { type: 'string', description: 'Source id from list_sources (default: every source).' },
      },
      required: [],
    },
  },
  {
    name: 'timeline_view',
    description:
      'The whole edit as one short text block (EDL-style): every layer with id, type/role, timeline in–out, source range, mix, text and caption style, position, scale, look, effects, transitions and keyframed properties, grouped as VIDEO / CAPTIONS / TEXT / AUDIO, plus gaps on the picture track, track state and markers. Compact by default (a field most lines of a section share is said once); detail: "full" prints every field of every layer. The same read as execute_action { action: "timeline_view" }.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Project to read.' },
        variant: DIRECT_COMMON_PROPS.variant!,
        detail: { type: 'string', enum: ['compact', 'full'], description: 'compact (default) or full (every field on every line).' },
      },
      required: ['project_id'],
    },
  },
  {
    name: 'execute_action',
    description:
      'Run one canonical editor action or read tool (timeline_view, list_layers, inspect_layer, query_transcript, list_sources, shot_timeline, measure_audio, measure_picture, …) on a project. Pass video_url or assets on the first call to seed a project. Params accept references (@last, @primary, @all:<kind>, @end-3 …). Params are checked first (INVALID_PARAMS with suggestions). Several edits: execute_batch.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'Canonical action (e.g. TRIM_LAYER, VERTICAL_REFRAME, COLOR_GRADE, GENERATE_CAPTIONS, EXPORT_VIDEO) or read tool name.' },
        action_params: { type: 'object', description: 'The action\'s parameters (search_tools / get_action_schema).' },
        ...DIRECT_COMMON_PROPS,
      },
      required: ['action'],
    },
  },
  {
    name: 'execute_batch',
    description:
      'The primary edit tool for agents. Run an ordered list of canonical actions and/or read tools (≤ 25 steps) in one round trip. The whole batch is validated before anything runs (unknown actions, bad params → INVALID_PARAMS with suggestions; only delete_variant needs confirm_destructive: true) and is atomic unless allow_partial: the first failed step stops it and nothing is saved (BATCH_STEP_FAILED). One receipt per step. A structural finishing pass runs after the steps unless reconcile: false (finishingApplied). Without project_id the result is not saved (persisted: false). Results are unverified: check with render_preview before EXPORT_VIDEO. Pro workflow (source_map → PLAN_EDITORIAL_CUT → ASSEMBLE_PICTURE_EDIT → finishing → VERIFY_EDIT → EXPORT_VIDEO), history (UNDO, restore_version, checkpoint, fork_variant): search_tools editorialPlaybook.',
    inputSchema: {
      type: 'object',
      properties: {
        actions: {
          type: 'array',
          description: 'Ordered { action, params } steps.',
          items: {
            type: 'object',
            properties: {
              action: { type: 'string' },
              params: { type: 'object' },
            },
            required: ['action'],
          },
        },
        ...DIRECT_COMMON_PROPS,
        allow_partial: {
          anyOf: [{ type: 'boolean' }, { type: 'string', enum: ['until_failure'] }],
          description: 'false (default): the first failed step stops the batch and nothing is saved (failureCode BATCH_STEP_FAILED, failedStepIndex). true: every step runs and the ones that succeeded are saved; the response then has success: false, partial: true and failedSteps. "until_failure": the steps before the first failure are saved and the rest are not run.',
        },
        confirm_destructive: { type: 'boolean', description: 'Needed (true) only by delete_variant, whose history cannot be brought back. Deletes, clears and ripple edits run without it: every call is saved as a new version (UNDO / restore_version / revert_steps).' },
      },
      required: ['actions'],
    },
  },
  {
    name: 'render_preview',
    description:
      'Render GPU-composited JPEG frames of the live timeline at given timestamps (optional 0..1 region crop): every layer, caption, title, grade and effect. Returns MCP image blocks to inspect before EXPORT_VIDEO.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Project to render.' },
        variant: { type: 'string', description: 'Render a variant (fork_variant id or label) of project_id instead of its main scene.' },
        timestamps: { type: 'array', items: { type: 'number' }, description: 'Timeline seconds, e.g. [1, 5, 12].' },
        region: {
          type: 'object',
          description: 'Zoom region in 0..1 coordinates.',
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            width: { type: 'number' },
            height: { type: 'number' },
          },
        },
        scene: { type: 'object', description: 'Inline scene (advanced).' },
      },
      required: [],
    },
  },
  {
    name: 'search_skills',
    description:
      'Search Levea craft playbooks (SKILL.md: editing, color, captions, audio mixing, motion graphics, VFX, documentary, podcast, social shorts). Your own saved skills come first (source "user"); mine: true lists only yours.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword, e.g. "color", "podcast", "motion".' },
        mine: { type: 'boolean', description: 'Only your own saved skills.' },
        category: { type: 'string', description: 'Category filter.' },
        limit: { type: 'number', description: 'Max skills (default 20).' },
      },
      required: [],
    },
  },
  {
    name: 'load_skill',
    description: 'Load the full playbook (SKILL.md) and resource list of one or more skills from search_skills.',
    inputSchema: {
      type: 'object',
      properties: {
        skill_id: { type: 'string', description: 'Skill id, e.g. "color-grading-finishing".' },
        skill_ids: { type: 'array', items: { type: 'string' }, description: 'Several skill ids.' },
      },
      required: [],
    },
  },
  {
    name: 'read_skill_resource',
    description: 'Read a bundled reference or template file ("references/…", "templates/…") of a skill.',
    inputSchema: {
      type: 'object',
      properties: {
        skill_id: { type: 'string', description: 'Skill that owns the resource.' },
        resource: { type: 'string', description: 'Relative path inside the skill.' },
      },
      required: ['resource'],
    },
  },
  {
    name: 'save_skill',
    description:
      'Save (or update) your own SKILL.md playbook as "user/<slug>". search_skills lists it first and load_skill loads it. Frontmatter: name, description, tags, categories, actions, apply, brand_id, caption_template, style_reference_url. Saving under a slug you already use replaces that skill; its previous playbook is not kept. Pass skill_md, or with the local npx server a path. Limits: 50 skills, 48k-character playbook, 12 resources.',
    inputSchema: {
      type: 'object',
      properties: {
        skill_md: { type: 'string', description: 'The whole SKILL.md (YAML frontmatter, then markdown).' },
        path: { type: 'string', description: 'Local npx server only: a SKILL.md file or its folder (other text files upload as resources).' },
        resources: { type: 'object', description: 'Bundled text files, { "references/look.md": "…" }.', additionalProperties: { type: 'string' } },
        skill_id: { type: 'string', description: 'Slug to save under (default: frontmatter name).' },
        apply_by_default: { type: 'boolean', description: 'Save it with apply: always (overrides frontmatter).' },
      },
      required: [],
    },
  },
  {
    name: 'delete_skill',
    description: 'Delete one of your saved skills ("user/<slug>").',
    inputSchema: {
      type: 'object',
      properties: {
        skill_id: { type: 'string', description: 'The skill to delete ("user/<slug>").' },
      },
      required: ['skill_id'],
    },
  },

  // ── ShaderFX — your own GPU effects, transitions and generators ──────────
  // Thin wrappers over execute_action with the matching canonical action
  // (CREATE/LIST/APPLY/DELETE_SHADER_EFFECT). The author contract is in the
  // shaderfx-effects skill.
  {
    name: 'create_shader_effect',
    description:
      'Save a reusable ShaderFX effect: WGSL defining fn fx(c: FxCtx) -> vec4<f32> (straight rgba). Validated before saving; errors come back as [{ line, column, message }] in your source lines. Returns effect_id and the param table. FxCtx, helpers, manifest and v3 (textures, feedback, passes, data, particles) with examples: load_skill shaderfx-effects.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Effect name.' },
        source: { type: 'string', description: 'WGSL with fn fx(c: FxCtx) -> vec4<f32> (no bindings, no @fragment). ≤ 24 KB (v3: 48 KB).' },
        manifest: {
          type: 'object',
          description: '{ kind: "filter"|"transition"|"generator", output: "add"|"normal"|"replace", params: [{ name, type: float|vec2|vec3|color|bool, min?, max?, default }] }; v3 adds passes / textures / feedback / geometry. Leave abi out.',
        },
        description: { type: 'string', description: 'One-line description.' },
        ...SHADER_V3_PROPS,
        is_public: { type: 'boolean', description: 'Share publicly (default false).' },
        overwrite: { type: 'boolean', description: 'Replace your effect with the same name.' },
        project_id: { type: 'string', description: 'Optional project context.' },
      },
      required: ['name', 'source', 'manifest'],
    },
  },
  {
    name: 'list_shader_effects',
    description: 'List the ShaderFX effects in your library (id, name, kind, output, params). Pass an id to apply_shader_effect.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Name / description filter.' },
        include_public: { type: 'boolean', description: 'Also list public effects.' },
        limit: { type: 'number', description: 'Max effects to return.' },
        project_id: { type: 'string', description: 'Optional project context.' },
      },
      required: [],
    },
  },
  {
    name: 'apply_shader_effect',
    description:
      'Put a ShaderFX effect on a project (committed at once): a saved effect_id, or inline source + manifest. "filter": target_layer_id (omit = everything below), window start_time / end_time. "transition": from_layer_id + to_layer_id, overlap duration_sec (default 0.8) on media handles. "generator": paints on its own. params by manifest name; param_keyframes animates them. Check with render_preview. Details: load_skill shaderfx-effects.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Project whose committed scene is edited.' },
        effect_id: { type: 'string', description: 'Saved effect id.' },
        source: { type: 'string', description: 'Inline WGSL (with manifest), instead of effect_id.' },
        manifest: { type: 'object', description: 'Inline manifest (with source).' },
        kind: { type: 'string', enum: ['filter', 'transition', 'generator'] },
        target_layer_id: { type: 'string', description: '[filter] Layer whose picture src() reads.' },
        from_layer_id: { type: 'string', description: '[transition] Outgoing clip.' },
        to_layer_id: { type: 'string', description: '[transition] Incoming clip.' },
        params: { type: 'object', description: 'Param values by manifest name, e.g. { "strength": 0.8 }.' },
        ...SHADER_V3_PROPS,
        data_columns: { type: 'array', items: { type: 'string' }, description: '[v3] CSV data_url columns (names or 0-based indexes).' },
        param_keyframes: { type: 'object', description: '{ "<param>": [{ time, value, easing? }, …] } (≥ 2 keyframes each).' },
        start_time: { type: 'number', description: '[filter/generator] Timeline start (s).' },
        end_time: { type: 'number', description: '[filter/generator] Timeline end (s).' },
        duration_sec: { type: 'number', description: '[transition] Overlap length (default 0.8).' },
        easing: { type: 'string', description: '[transition] Easing of progress, e.g. ease_in_out.' },
        output: { type: 'string', enum: ['add', 'normal', 'replace'], description: 'Override the manifest output mode.' },
        intensity: { type: 'number', description: 'c.intensity (default 1).' },
        opacity: { type: 'number', description: 'Layer opacity 0..1.' },
      },
      required: ['project_id'],
    },
  },
  {
    name: 'delete_shader_effect',
    description: 'Delete a saved ShaderFX effect. Layers already using it keep their own copy.',
    inputSchema: {
      type: 'object',
      properties: {
        effect_id: { type: 'string', description: 'Effect id to delete.' },
        project_id: { type: 'string', description: 'Optional project context.' },
      },
      required: ['effect_id'],
    },
  },

  // ── Job / task polling ───────────────────────────────────────────────────
  {
    name: 'check_job_status',
    description: 'Poll an export / async job by job_id (the numeric jobId an export returns). Waits up to 45 s for it to finish (progress notifications while it renders; wait: false answers at once); a job still running then answers with its status and percent and a "still running" line: call again (it keeps running).',
    inputSchema: {
      type: 'object',
      properties: {
        job_id: { type: 'string', description: 'Job id to poll (numeric).' },
        wait: { type: 'boolean', description: 'Default true: wait up to 45 s for it to finish; past that, the current status and a "still running" line (call again). false answers at once.' },
      },
      required: ['job_id'],
    },
  },
  {
    name: 'check_task_status',
    description: 'Poll a direct call that answered status "running" or that finished (taskId "dc_…" = an edit reply\'s callId: waits up to ~50 s; once finished its result is that call\'s compact reply, detail: "full" returns its full reply — every step receipt — without running it again). Exports use check_job_status.',
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: 'The "dc_…" taskId of a direct call that answered status "running".' },
        detail: { type: 'string', enum: ['compact', 'full'], description: 'A direct call ("dc_…"): full returns its full reply (every step receipt, structuralChanges, step outputs, polish); default compact.' },
      },
      required: ['task_id'],
    },
  },
  // ── Caption templates ────────────────────────────────────────────────────
  {
    name: 'list_caption_templates',
    description: 'List primary caption templates by default. Request legacy only for an older design or saved for your own templates. Omit the template on GENERATE_CAPTIONS for automatic primary selection.',
    inputSchema: {
      type: 'object',
      properties: {
        collection: { type: 'string', enum: ['primary', 'legacy', 'saved'], default: 'primary' },
        project_id: { type: 'string', description: 'Project for saved templates.' },
      },
      required: [],
    },
  },
  {
    name: 'apply_caption_template',
    description: 'Apply a caption template to a project directly.',
    inputSchema: {
      type: 'object',
      properties: {
        template_id: { type: 'string', description: 'Template slug / id from list_caption_templates.' },
        project_id: { type: 'string', description: 'Project to apply to.' },
        scene: { type: 'object', description: 'Inline scene (alternative to project_id).' },
        mode: { type: 'string', enum: ['add', 'recreate', 'style', 'translate', 'clear', 'remove_fillers'] },
      },
      required: ['template_id'],
    },
  },
  {
    name: 'save_caption_template',
    description: 'Save a caption template you can re-apply later. Saving under the name of a template you already have replaces it.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Display name.' },
        style: { type: 'object', description: 'Style (font, color, position, animation, …).' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags.' },
      },
      required: ['name', 'style'],
    },
  },
  {
    name: 'save_current_caption_template',
    description: 'Save the caption styling currently on a project as a reusable template. Saving under the name of a template you already have replaces it.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: 'Project to snapshot from.' },
        name: { type: 'string', description: 'Template display name.' },
        scene: { type: 'object', description: 'Inline scene (alternative to project_id).' },
      },
      required: ['name'],
    },
  },
  {
    name: 'delete_caption_template',
    description: 'Delete one of your saved caption templates by id.',
    inputSchema: {
      type: 'object',
      properties: { template_id: { type: 'string' } },
      required: ['template_id'],
    },
  },

  // ── Brand kits ───────────────────────────────────────────────────────────
  {
    name: 'list_brand_kits',
    description: 'List your brand profiles (palette, fonts, logo, voice, gradeBias); get_brand_kit returns one.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_brand_kit',
    description: 'Fetch one brand profile by id.',
    inputSchema: {
      type: 'object',
      properties: { brand_id: { type: 'string' } },
      required: ['brand_id'],
    },
  },
  {
    name: 'create_brand_kit',
    description: 'Create a brand profile: name, palette {primary,secondary,accent,neutral,extras[]}, fonts {primary,secondary}, gradeBias, forbiddenColors[], logoAssetUrl, voiceTone, enforcement (soft|hard).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        palette: { type: 'object' },
        fonts: { type: 'object' },
        gradeBias: { type: 'string', enum: ['warm', 'cool', 'neutral', 'vivid', 'muted'] },
        forbiddenColors: { type: 'array', items: { type: 'string' } },
        logoAssetUrl: { type: 'string' },
        voiceTone: { type: 'string' },
        enforcement: { type: 'string', enum: ['soft', 'hard'] },
      },
      required: ['name'],
    },
  },
  {
    name: 'update_brand_kit',
    description: 'Update a brand profile by id (same fields as create_brand_kit).',
    inputSchema: {
      type: 'object',
      properties: {
        brand_id: { type: 'string' },
        name: { type: 'string' },
        palette: { type: 'object' },
        fonts: { type: 'object' },
        gradeBias: { type: 'string' },
        forbiddenColors: { type: 'array', items: { type: 'string' } },
        logoAssetUrl: { type: 'string' },
        voiceTone: { type: 'string' },
        enforcement: { type: 'string' },
      },
      required: ['brand_id'],
    },
  },
  {
    name: 'delete_brand_kit',
    description: 'Delete a brand profile.',
    inputSchema: {
      type: 'object',
      properties: { brand_id: { type: 'string' } },
      required: ['brand_id'],
    },
  },

  // ── Projects ─────────────────────────────────────────────────────────────
  {
    name: 'list_projects',
    description: 'List your projects.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_project',
    description: 'One project\'s record (name, revision, dates) with a short layer index. include_scene: true returns the full scene JSON (several MB); timeline_view is the compact view of the edit.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string' },
        include_scene: { type: 'boolean', description: 'Return the full scene JSON instead of the layer index.' },
      },
      required: ['project_id'],
    },
  },
  {
    name: 'create_project',
    description: 'Create a new project, optionally with a brandId.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        brandId: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'delete_project',
    description: 'Delete a project.',
    inputSchema: {
      type: 'object',
      properties: { project_id: { type: 'string' } },
      required: ['project_id'],
    },
  },

  // ── Assets ───────────────────────────────────────────────────────────────
  {
    name: 'asset_upload_url',
    description: 'Signed upload URL for a file on the caller\'s own disk. When the user attached or named local files, upload EVERY one before the first edit. Several files: pass files: [{ fileName, fileSize }] (up to 100) for one entry per file in uploads[], in order; PUT about 5 at a time, then call { action: "confirm", fileUrls } and check that the count matches what the user gave before editing. One file: pass fileName and fileSize (bytes). Up to 5 GB it returns { uploadUrl, fileUrl }: PUT the bytes to uploadUrl, then pass fileUrl as video_url / in assets[]. Over 5 GB (any size up to 5 TiB) it returns a multipart plan { uploadType: "s3_multipart", uploadId, key, partSize, partCount, parts: [{ partNumber, url, offset, length }] }: PUT exactly bytes offset..offset+length-1 of the file to each part url (Content-Length = length) and keep each ETag response header; get more part URLs with { action: "sign_parts", uploadId, key, fileSize }; finish with { action: "complete", uploadId, key, fileSize, parts: [{ partNumber, etag }] }, then use fileUrl. Only when your host provides download URLs for attached files (ChatGPT), skip the upload and pass them in `files` on execute_batch / execute_action.',
    inputSchema: {
      type: 'object',
      properties: {
        fileName: { type: 'string', description: 'File name (e.g. clip.mp4). Required to start an upload, unless `files` is sent.' },
        files: {
          type: 'array',
          minItems: 1,
          maxItems: BULK_UPLOAD_MAX_FILES,
          description: 'Several files at once, instead of fileName. If your host cuts long results, send about 20 per call.',
          items: {
            type: 'object',
            properties: {
              fileName: { type: 'string' },
              fileSize: { type: 'integer', minimum: 1, description: 'Exact size in bytes.' },
              contentType: { type: 'string' },
              fileType: { type: 'string', description: 'video | image | audio.' },
            },
            required: ['fileName'],
          },
        },
        fileUrls: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: BULK_UPLOAD_MAX_FILES, description: 'confirm: the fileUrl of every file you uploaded.' },
        fileType: { type: 'string', description: 'video | image | audio (from the extension if omitted).' },
        contentType: { type: 'string', description: 'MIME type, e.g. video/mp4.' },
        projectId: { type: 'string', description: 'Optional project to associate the asset with.' },
        fileSize: { type: 'integer', minimum: 1, description: 'The file\'s exact size in bytes. Over 5 GB the answer is a multipart plan; sign_parts and complete need it again.' },
        action: { type: 'string', enum: ['create', 'confirm', 'sign_parts', 'list_parts', 'complete', 'abort'], description: 'Omit (or "create") to start an upload. confirm: which fileUrls arrived. The other steps continue a multipart upload, named by uploadId + key: sign_parts (more part URLs, at most 100 per call), list_parts (what storage holds, to resume), complete, abort.' },
        uploadId: { type: 'string', description: 'The multipart upload id the start returned.' },
        key: { type: 'string', description: 'The storage key the start returned.' },
        partNumbers: { type: 'array', items: { type: 'integer', minimum: 1 }, maxItems: 100, description: 'sign_parts: the parts to sign (at most 100). Without it the next parts storage does not hold yet are signed.' },
        parts: {
          type: 'array',
          description: 'complete: every part with the ETag response header its PUT returned.',
          items: {
            type: 'object',
            properties: { partNumber: { type: 'integer', minimum: 1 }, etag: { type: 'string' } },
            required: ['partNumber', 'etag'],
          },
        },
      },
      required: [],
    },
  },
  {
    name: 'list_assets',
    description: 'List your uploaded assets, optionally by projectId / fileType. Older assets never stand in for files the user just attached or named: get those into Levea first (`files` or asset_upload_url), and use older ones instead only if the user agrees.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        fileType: { type: 'string', description: 'video | image | audio.' },
      },
      required: [],
    },
  },
  {
    name: 'delete_asset',
    description: 'Delete an asset by file name (the path asset_upload_url returned).',
    inputSchema: {
      type: 'object',
      properties: { fileName: { type: 'string' } },
      required: ['fileName'],
    },
  },
  {
    name: 'transcribe_asset',
    description: 'Transcribe an asset (cached). Default: language, duration, speakers, transcript_id and one page of timed sentence lines. detail "words": paged word timings; "full": the raw record (very large).',
    inputSchema: {
      type: 'object',
      properties: {
        fileName: { type: 'string', description: 'Asset path.' },
        language: { type: 'string', description: 'ASR language hint.' },
        detail: { type: 'string', enum: ['lines', 'words', 'full'] },
        offset: { type: 'integer', minimum: 0, description: 'next_offset from the previous page.' },
        limit: { type: 'integer', minimum: 1, description: 'Max lines / words per page (words: default 500, max 1000).' },
      },
      required: ['fileName'],
    },
  },

  // ── Diagnostics ──────────────────────────────────────────────────────────
  {
    name: 'editor_health',
    description: 'Connectivity check against the Levea API (unauthenticated).',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },

];

// Human-readable titles + safety hints for every tool (MCP tool annotations).
// Keyed by tool name; `satisfies` keeps this exhaustive against TOOL_DEFS.
type ToolName =
  | 'create_shader_effect' | 'list_shader_effects' | 'apply_shader_effect' | 'delete_shader_effect'
  | 'check_job_status' | 'check_task_status'
  | 'list_caption_templates' | 'apply_caption_template' | 'save_caption_template'
  | 'save_current_caption_template' | 'delete_caption_template'
  | 'list_brand_kits' | 'get_brand_kit' | 'create_brand_kit' | 'update_brand_kit' | 'delete_brand_kit'
  | 'list_projects' | 'get_project' | 'create_project' | 'delete_project'
  | 'asset_upload_url' | 'list_assets' | 'delete_asset' | 'transcribe_asset'
  | 'editor_health'
  | 'search_tools' | 'get_action_schema' | 'source_map' | 'timeline_view'
  | 'execute_action' | 'execute_batch' | 'render_preview'
  | 'search_skills' | 'load_skill' | 'read_skill_resource'
  | 'save_skill' | 'delete_skill';

const read = (title: string): ToolAnnotations => ({ title, readOnlyHint: true, openWorldHint: false });
const write = (title: string): ToolAnnotations => ({ title, readOnlyHint: false, destructiveHint: false, openWorldHint: false });
const destructive = (title: string): ToolAnnotations => ({ title, readOnlyHint: false, destructiveHint: true, openWorldHint: false });
// Edits fetch whatever public media URL the user passes, so they reach the open web.
const edit = (title: string): ToolAnnotations => ({ title, readOnlyHint: false, destructiveHint: true, openWorldHint: true });
// A read that, given video_url / assets and no project, first creates a project from that public media.
const seedingRead = (title: string): ToolAnnotations => ({ title, readOnlyHint: false, destructiveHint: false, openWorldHint: true });

const TOOL_ANNOTATIONS = {
  // Deterministic edits touch only the project's own scene (no URL fetching).
  create_shader_effect: write('Create shader effect'),
  list_shader_effects: read('List shader effects'),
  apply_shader_effect: write('Apply shader effect'),
  delete_shader_effect: destructive('Delete shader effect'),
  check_job_status: read('Check job status'),
  check_task_status: read('Check task status'),
  list_caption_templates: read('List caption templates'),
  apply_caption_template: write('Apply caption template'),
  // Saving under a name already used replaces that template (the backend upserts by name): destructive.
  save_caption_template: destructive('Save caption template'),
  save_current_caption_template: destructive('Save current captions as template'),
  delete_caption_template: destructive('Delete caption template'),
  list_brand_kits: read('List brand kits'),
  get_brand_kit: read('Get brand kit'),
  create_brand_kit: write('Create brand kit'),
  update_brand_kit: destructive('Update brand kit'),
  delete_brand_kit: destructive('Delete brand kit'),
  list_projects: read('List projects'),
  get_project: read('Get project'),
  create_project: write('Create project'),
  delete_project: destructive('Delete project'),
  asset_upload_url: write('Get asset upload URL'),
  list_assets: read('List assets'),
  delete_asset: destructive('Delete asset'),
  transcribe_asset: write('Transcribe asset'),
  editor_health: read('Check editor health'),
  search_tools: read('Find editing tools and recipes'),
  get_action_schema: read('Get canonical action schema'),
  source_map: seedingRead('Read source footage map'),
  timeline_view: read('View timeline'),
  execute_action: edit('Edit video (one action)'),
  execute_batch: edit('Edit video (step by step)'),
  render_preview: read('Render GPU preview screenshots'),
  search_skills: read('Search production craft skills'),
  load_skill: read('Load production craft skill'),
  read_skill_resource: read('Read skill reference resource'),
  // Saving under a slug already used replaces that skill; its previous playbook is not kept: destructive.
  save_skill: destructive('Save your own skill'),
  delete_skill: destructive('Delete your own skill'),
} satisfies Record<ToolName, ToolAnnotations>;

/**
 * Strict-client schema hygiene (Gemini, OpenAI strict mode): every free-form
 * object says so (additionalProperties: true) and every array has items.
 * Works on a copy: the contract's field schemas are shared objects.
 */
function strictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k === 'properties' && v && typeof v === 'object') {
      out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, strictSchema(pv)]));
    } else if (k === 'items' || k === 'additionalProperties' || k === 'anyOf') {
      out[k] = strictSchema(v);
    } else {
      out[k] = v;
    }
  }
  if (out.type === 'object' && out.properties === undefined && out.additionalProperties === undefined) out.additionalProperties = true;
  if (out.type === 'array' && out.items === undefined) out.items = {};
  return out;
}

/** A tool as listed over MCP (name, description, inputSchema, title, annotations). */
export interface LeveaTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema: { type: 'object'; properties?: Record<string, unknown>; required?: string[]; [k: string]: unknown };
  annotations?: Record<string, unknown>;
  [k: string]: unknown;
}

export const TOOLS: LeveaTool[] = TOOL_DEFS.map((tool) => {
  const annotations = (TOOL_ANNOTATIONS as Record<string, ToolAnnotations>)[tool.name];
  if (!annotations) throw new Error(`Missing annotations for MCP tool "${tool.name}"`);
  return {
    ...tool,
    inputSchema: strictSchema(tool.inputSchema) as LeveaTool['inputSchema'],
    title: annotations.title,
    annotations,
    ...(FILE_PARAM_TOOLS.has(tool.name) ? { _meta: { 'openai/fileParams': ['files'] } } : {}),
  };
});

/** Registered tool names: anything else is refused (never forwarded to the backend). */
const TOOL_NAMES: ReadonlySet<string> = new Set(TOOLS.map((t) => t.name));

// ───────────────────────────────────────────────────────────────────────────
// Helpers
// ───────────────────────────────────────────────────────────────────────────

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}


// Edit outcomes that carry success:false but are not errors: the client is
// expected to continue (answer a question, poll pending work,
// follow an edit that outlived the client's wait).
const NON_ERROR_OUTCOMES: ReadonlySet<string> = new Set(['awaiting_approval', 'awaiting_input', 'partial_success', 'still_running']);

// Every tool result goes through here. A backend failure must set `isError`
// (MCP clients read the flag, not the ❌ in the text).
function isFailure(structured: unknown): boolean {
  if (!structured || typeof structured !== 'object') return false;
  const r = structured as { success?: unknown; type?: unknown; raw?: { type?: unknown } };
  if (r.success !== false) return false;
  const outcome = String(r.type ?? r.raw?.type ?? '');
  return !NON_ERROR_OUTCOMES.has(outcome);
}

type McpContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

/** A result small enough to carry whole in the text block. */
const TEXT_DATA_MAX_CHARS = 6_000;
/** Never repeated in the text block (images ride as image blocks; scenes are MBs; raw is a legacy alias). */
const NOT_IN_TEXT: ReadonlySet<string> = new Set(['base64', 'dataUrl', 'frameImages', 'mcpContent', 'scene', 'raw']);

/** An http(s) URL: useless when cut (a signed link loses its signature), so it is never shortened. */
function isHttpUrl(s: string): boolean {
  return s.startsWith('https://') || s.startsWith('http://');
}

/** A depth- and length-bounded copy for the text block: ids, statuses, URLs and messages survive; bulk does not. */
function compactForText(v: unknown, depth: number): unknown {
  if (typeof v === 'string') return v.length > 400 && !isHttpUrl(v) ? `${v.slice(0, 400)}… (${v.length} chars)` : v;
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    if (depth >= 3) return `[${v.length} items]`;
    const head = v.slice(0, 12).map((x) => compactForText(x, depth + 1));
    return v.length > 12 ? [...head, `… ${v.length - 12} more`] : head;
  }
  if (depth >= 3) return '{…}';
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (NOT_IN_TEXT.has(k)) continue;
    o[k] = compactForText(x, depth + 1);
  }
  return o;
}

/** One file of a bulk upload for the text block: bounded, its links and part list whole. */
function uploadEntryForText(entry: unknown): unknown {
  const compact = compactForText(entry, 0);
  const parts = (entry as { parts?: unknown } | null)?.parts;
  return Array.isArray(parts) ? { ...(compact as Record<string, unknown>), parts } : compact;
}

/**
 * The content blocks of a tool result: the one-line summary, then the result
 * data as compact JSON for clients that hand the model only text (Claude.ai
 * connectors among them). structuredContent always carries the complete
 * result; the text copy is whole only when small, otherwise a bounded digest
 * (ids, status, URLs, messages, errors) that says where the rest is.
 * workingMemory (needed to approve a plan) and first_result (a new user's
 * sample video and next steps) are always kept whole.
 */
function resultContent(text: string, structured: unknown): McpContentBlock[] {
  const blocks: McpContentBlock[] = [{ type: 'text', text }];
  if (structured === undefined || structured === null) return blocks;
  const obj = structured as Record<string, any>;
  const mcpBlocks: any[] = Array.isArray(obj?.mcpContent) ? obj.mcpContent : [];
  let json: string | undefined;
  try {
    json = JSON.stringify(structured, (k, v) => (NOT_IN_TEXT.has(k) ? undefined : v));
    if (json !== undefined && json.length > TEXT_DATA_MAX_CHARS) {
      const { first_result: _fr, ...compact } = compactForText(structured, 0) as Record<string, unknown>;
      // first_result (a new user's sample video and next steps) leads the digest
      // whole, so a text-only client sees every next step's arguments.
      const digest: Record<string, unknown> = obj && typeof obj === 'object' && obj.first_result !== undefined
        ? { first_result: obj.first_result, ...compact }
        : compact;
      if (obj && typeof obj === 'object' && obj.workingMemory !== undefined) digest.workingMemory = obj.workingMemory;
      // A multipart upload plan's part URLs are what the caller acts on: kept whole (a text-only client
      // could not upload a part whose URL was dropped).
      // So is every file's entry of a bulk upload.
      const keepUploads = obj && typeof obj === 'object' && Array.isArray(obj.uploads);
      if (keepUploads) digest.uploads = (obj.uploads as unknown[]).map(uploadEntryForText);
      const keepParts = obj && typeof obj === 'object' && obj.uploadType === 's3_multipart' && Array.isArray(obj.parts);
      if (keepParts) digest.parts = obj.parts;
      let d = JSON.stringify(digest);
      if (d.length > TEXT_DATA_MAX_CHARS * 2 && obj.workingMemory === undefined && !keepParts && !keepUploads) d = `${d.slice(0, TEXT_DATA_MAX_CHARS * 2)}…`;
      json = `${d}\n(digest of a ${json.length}-character result; the complete result is in structuredContent)`;
    }
  } catch (err) {
    json = `(result data could not be serialized as text: ${err instanceof Error ? err.message : String(err)}; it is in structuredContent)`;
  }
  if (json !== undefined) blocks.push({ type: 'text', text: json });
  for (const blk of mcpBlocks) {
    if (blk && blk.type === 'image' && typeof blk.data === 'string' && blk.data.length > 0) {
      blocks.push({
        type: 'image',
        data: blk.data,
        mimeType: typeof blk.mimeType === 'string' ? blk.mimeType : 'image/jpeg',
      });
    }
  }
  return blocks;
}

function ok(text: string, structured: unknown) {
  const failed = isFailure(structured);
  const content = resultContent(text, structured);
  return {
    content,
    structuredContent: withoutAttachedImages(structured, content) as Record<string, unknown>,
    ...(failed ? { isError: true } : {}),
  };
}
/**
 * Frames attached as MCP image blocks are not repeated as base64 in
 * structuredContent: clients such as Claude Code hand the model the structured
 * result, and 8 frames of base64 (~400 KB) overflow its output limit, cutting
 * off everything after them. Each frame keeps its metadata and says which image
 * block holds it.
 */
const IMAGE_DATA_KEYS: ReadonlySet<string> = new Set(['base64', 'dataUrl', 'frameImages', 'mcpContent']);
function withoutAttachedImages(structured: unknown, content: McpContentBlock[]): unknown {
  if (!structured || typeof structured !== 'object') return structured;
  if (!content.some((b) => b.type === 'image')) return structured;
  const strip = (v: unknown, depth: number): unknown => {
    if (depth > 4 || !v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map((x) => strip(x, depth + 1));
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (IMAGE_DATA_KEYS.has(k)) { if (k === 'base64') o.image = 'attached as an MCP image block'; continue; }
      o[k] = strip(x, depth + 1);
    }
    return o;
  };
  return strip(structured, 0);
}

/** A project record with its multi-MB scene replaced by a layer index (get_project without include_scene). */
function slimProject(r: unknown): unknown {
  const project = (r as { project?: Record<string, unknown> } | null)?.project;
  const scene = project?.scene as { layers?: unknown[]; duration?: unknown; canvas?: unknown; width?: unknown; height?: unknown } | undefined;
  if (!project || !scene || typeof scene !== 'object') return r;
  const layers = Array.isArray(scene.layers) ? scene.layers : [];
  const index = layers.slice(0, 200).map((l: any) => ({
    id: l?.id, type: l?.type, ...(l?.role ? { role: l.role } : {}), ...(l?.name ? { name: l.name } : {}),
    start_time: l?.start_time ?? l?.startTime, end_time: l?.end_time ?? l?.endTime,
  }));
  const { scene: _scene, ...rest } = project;
  return {
    ...(r as Record<string, unknown>),
    project: {
      ...rest,
      sceneSummary: {
        layerCount: layers.length,
        ...(scene.duration !== undefined ? { duration: scene.duration } : {}),
        ...(scene.canvas !== undefined ? { canvas: scene.canvas } : {}),
        layers: index,
        ...(layers.length > index.length ? { layersOmitted: layers.length - index.length } : {}),
        note: 'Full scene omitted (pass include_scene: true). timeline_view gives the whole edit as compact text.',
      },
    },
  };
}

/**
 * A refused call. The reply always carries a typed `failureCode`, so an agent
 * can tell a wrong argument from a file it does not own without reading prose.
 */
function fail(text: string, structured?: unknown, failureCode = 'INVALID_PARAMS') {
  const data = (structured as Record<string, unknown>) ?? { success: false, failureCode, error: text };
  return {
    content: resultContent(text, structured),
    structuredContent: data,
    isError: true,
  };
}

/** The typed code a thrown error carries (client.ts `coded`); TOOL_FAILED when it has none. */
function errorCode(err: unknown): string {
  const code = (err as { failureCode?: unknown } | null)?.failureCode;
  return typeof code === 'string' && code ? code : 'TOOL_FAILED';
}

function summarizeAny(label: string, data: unknown): string {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    if (d.success === false) return `❌ ${label} failed: ${d.error || d.message || 'unknown'}`;
    const count =
      Array.isArray((d as any).items) ? (d as any).items.length :
      Array.isArray((d as any).templates) ? (d as any).templates.length :
      Array.isArray((d as any).brands) ? (d as any).brands.length :
      Array.isArray((d as any).projects) ? (d as any).projects.length :
      Array.isArray((d as any).assets) ? (d as any).assets.length :
      Array.isArray((d as any).data) ? ((d as any).data as unknown[]).length :
      undefined;
    const head = count !== undefined ? `✅ ${label}: ${count} item(s)` : `✅ ${label}`;
    // The finished video's link, whole, on its own line: the data block after
    // this summary is a bounded digest for large results.
    return typeof d.videoUrl === 'string' && d.videoUrl ? `${head}\n📹 ${d.videoUrl}` : head;
  }
  return `✅ ${label}`;
}

// ───────────────────────────────────────────────────────────────────────────
// Dispatcher
// ───────────────────────────────────────────────────────────────────────────

interface DispatchCtx {
  notifyProgress?: (progress: number, total?: number, message?: string) => Promise<void>;
  /** One progress line (counter kept per call); undefined when the request has no progressToken. */
  progress?: ProgressFn;
  /** The host's cancel signal: aborts the upstream request when the client goes away. */
  signal?: AbortSignal;
  /** The local stdio binary only: save_skill may read a SKILL.md from the user's disk (never on the hosted endpoint). */
  localFiles?: boolean;
  /** When the tool call started, if copying attached files already used part of its time. */
  startedAt?: number;
  /** What became of the files attached to this call. */
  attachments?: AttachmentReport;
}

const SKILL_TEXT_EXTENSIONS = new Set(['md', 'markdown', 'txt', 'json', 'yaml', 'yml', 'csv', 'tsv', 'html', 'css', 'js', 'ts', 'svg', 'xml']);
const SKILL_UPLOAD_MAX_FILES = 12;
const SKILL_UPLOAD_MAX_FILE_BYTES = 64_000;

/**
 * A local SKILL.md (a file, or the folder holding SKILL.md) as save_skill's upload: the SKILL.md text and its folder's
 * other text files (recursively, skipping dot-folders and node_modules) as resources keyed by relative path.
 */
async function readLocalSkill(rawPath: string): Promise<{ skill_md: string; resources: Record<string, string> }> {
  const fs = await import('node:fs/promises');
  const pathMod = await import('node:path');
  const os = await import('node:os');
  const expanded = rawPath.startsWith('~/') ? pathMod.join(os.homedir(), rawPath.slice(2)) : rawPath;
  const target = pathMod.resolve(expanded);
  const stat = await fs.stat(target);
  const dir = stat.isDirectory() ? target : pathMod.dirname(target);
  const skillFile = stat.isDirectory() ? pathMod.join(target, 'SKILL.md') : target;
  const skill_md = await fs.readFile(skillFile, 'utf8');
  const resources: Record<string, string> = {};
  if (stat.isDirectory() || pathMod.basename(skillFile).toLowerCase() === 'skill.md') {
    const walk = async (d: string): Promise<void> => {
      for (const entry of await fs.readdir(d, { withFileTypes: true })) {
        if (Object.keys(resources).length >= SKILL_UPLOAD_MAX_FILES) return;
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = pathMod.join(d, entry.name);
        if (entry.isDirectory()) { await walk(full); continue; }
        if (full === skillFile) continue;
        const ext = entry.name.includes('.') ? entry.name.slice(entry.name.lastIndexOf('.') + 1).toLowerCase() : '';
        if (!SKILL_TEXT_EXTENSIONS.has(ext)) continue;
        const info = await fs.stat(full);
        if (info.size > SKILL_UPLOAD_MAX_FILE_BYTES) continue;
        resources[pathMod.relative(dir, full).split(pathMod.sep).join('/')] = await fs.readFile(full, 'utf8');
      }
    };
    await walk(dir);
  }
  return { skill_md, resources };
}

/** ShaderFX MCP tools → the canonical action each one runs through execute_action. */
const SHADER_FX_ACTIONS = {
  create_shader_effect: 'CREATE_SHADER_EFFECT',
  list_shader_effects: 'LIST_SHADER_EFFECTS',
  apply_shader_effect: 'APPLY_SHADER_EFFECT',
  delete_shader_effect: 'DELETE_SHADER_EFFECT',
} as const;

/** Several files' upload links, as one line that names every file without one. */
function summarizeUploadLinks(r: Record<string, unknown>): string {
  if (!Array.isArray(r.uploads)) return `❌ asset_upload_url failed (${String(r.code)}): ${String(r.error || r.message || 'unknown')}`;
  const uploads = r.uploads as Record<string, unknown>[];
  const failed = uploads.filter((u) => u?.success === false);
  const ready = uploads.length - failed.length;
  const names = failed.map((u) => `${String(u.fileName ?? `file ${Number(u.index) + 1}`)} (${String(u.error || u.code || 'no reason given')})`).join('; ');
  const mismatch = r.code === 'BULK_UPLOAD_COUNT_MISMATCH' ? ` ${String(r.error)}` : '';
  return `${failed.length > 0 || mismatch ? '⚠️' : '✅'} ${ready} of ${uploads.length} upload links ready${names ? `; no link for: ${names}` : ''}.${mismatch}`
    + (ready > 0 ? ' PUT about 5 files at a time, then asset_upload_url { action: "confirm", fileUrls }.' : '');
}

/** "98 of 100 arrived, missing: …": ✅ only when every file asked about is in Levea storage. */
function summarizeConfirm(r: Record<string, unknown>, asked: number): string {
  if (typeof r.arrived !== 'number' || !Array.isArray(r.missing)) return `❌ confirm failed (${String(r.code)}): ${String(r.error || r.message || 'unknown')}`;
  const missing = r.missing.map(String);
  const all = r.success !== false && missing.length === 0 && r.arrived >= asked;
  return `${all ? '✅' : '⚠️'} ${r.arrived} of ${asked} arrived`
    + (missing.length > 0 ? `, missing: ${missing.join(', ')}. Upload these again and confirm, or tell the user which are missing, before editing.` : all ? '.' : '; Levea did not name the missing ones. Do not edit before every file is confirmed.');
}

/** What the caller is told about the files it attached. */
interface AttachmentReport {
  expected: number;
  copied: number;
  /** Did not reach Levea storage; `link_passed_on`: Levea was given the host's own link, which can expire. */
  failed: { index: number; name: string; reason: string; link_passed_on: boolean }[];
  /** Not copied before this call's time was up. */
  remaining: { index: number; name: string; file_id?: string }[];
  /** The same media as Levea URLs: later calls send these instead of `files`. */
  continue_with: { video_url?: string; assets?: unknown[]; slides_urls?: string[] };
}

interface ResolvedInput {
  input: Record<string, unknown>;
  report?: AttachmentReport;
  /** Set when the edit must not run yet. */
  stop?: { code: string; message: string };
}

/** Half of the call's deadline copies files; the other half is left for the edit itself. */
const COPY_BUDGET_MS = Math.floor(DEFAULT_TIMEOUT_MS / 2);

/**
 * Chat-attached files (`files`) → the inputs the backend reads: each file is
 * copied into Levea storage; the first video in the user's order seeds the
 * project as video_url (unless one was given), every other file joins
 * assets[], in order. `files` itself is never forwarded. When the time is up
 * with files left, the edit does not run and the caller is told how to go on.
 */
async function resolveHostFiles(a: Record<string, unknown>, ctx: DispatchCtx): Promise<ResolvedInput> {
  if (!('files' in a)) return { input: a };
  const { files, ...rest } = a;
  const list = Array.isArray(files) ? files : files ? [files] : [];
  if (list.length === 0) return { input: rest };
  let outcomes = await copyAttachments(list, { budgetMs: COPY_BUDGET_MS, signal: ctx.signal, progress: ctx.progress });
  // Nothing finished in the whole time: these files are too big to copy inside a call, and asking for them again
  // would never end. Levea fetches the host's own links instead.
  if (!outcomes.some((o) => o.state === 'done')) {
    outcomes = outcomes.map((o): AttachmentOutcome => o.state !== 'pending' ? o : {
      index: o.index,
      name: o.name,
      state: 'done',
      file: {
        url: o.source.download_url,
        kind: hostFileKind(o.source.mime_type, o.source.file_name),
        name: o.name,
        ...(o.source.mime_type ? { mimeType: o.source.mime_type } : {}),
        copied: false,
        note: 'too large to copy within one call; passing the original link',
      },
    });
  }

  const input: Record<string, unknown> = { ...rest };
  const assets = Array.isArray(rest.assets) ? [...(rest.assets as unknown[])] : [];
  const decks: string[] = [];
  const place = (file: ImportedFile, mayBeMain: boolean) => {
    // A deck is no media: it reaches the edit as an IMPORT_SLIDES step's slides_url.
    if (file.kind === 'document') { decks.push(file.url); return; }
    if (mayBeMain && file.kind === 'video' && !str(input.video_url)) input.video_url = file.url;
    else assets.push({ url: file.url, type: file.kind, ...(file.mimeType ? { mimeType: file.mimeType } : {}) });
  };
  const report: AttachmentReport = { expected: list.length, copied: 0, failed: [], remaining: [], continue_with: {} };
  // A video still to be copied comes before any later one: it stays the main video when the caller sends it next.
  let earlierVideoPending = false;
  for (const o of outcomes) {
    if (o.state === 'pending') {
      report.remaining.push({ index: o.index, name: o.name, ...(o.source.file_id ? { file_id: o.source.file_id } : {}) });
      if (hostFileKind(o.source.mime_type, o.source.file_name) === 'video') earlierVideoPending = true;
    } else if (o.state === 'failed') {
      report.failed.push({ index: o.index, name: o.name, reason: o.reason, link_passed_on: false });
    } else {
      if (o.file.copied) report.copied++;
      else report.failed.push({ index: o.index, name: o.name, reason: o.file.note || 'not copied', link_passed_on: true });
      place(o.file, !earlierVideoPending);
    }
  }
  if (assets.length > 0) input.assets = assets;
  report.continue_with = {
    ...(str(input.video_url) ? { video_url: String(input.video_url) } : {}),
    ...(assets.length > 0 ? { assets } : {}),
    ...(decks.length > 0 ? { slides_urls: decks } : {}),
  };
  fillSlidesUrls(input, decks);
  if (report.remaining.length > 0) {
    return { input, report, stop: {
      code: 'ATTACHMENTS_INCOMPLETE',
      message: `${report.expected} files are more than one call can copy, so the edit has NOT run yet. Send the same call again with video_url / assets from attached_files.continue_with, and \`files\` holding only the ${report.remaining.length} in attached_files.remaining, in that order. Repeat until none remain.`,
    } };
  }
  if (report.failed.length === list.length && report.failed.every((f) => !f.link_passed_on)) {
    return { input, report, stop: {
      code: 'ATTACHMENTS_UNUSABLE',
      message: 'None of the attached files could be read, so the edit has NOT run. Files on disk go through asset_upload_url.',
    } };
  }
  return { input, report };
}

/** Chat-attached files → a stored URL each (chatgpt.ts UPLOAD_TOOL). Files the time ran out on are named, to be sent again. */
async function uploadAttachedFiles(files: unknown, ctx: DispatchCtx) {
  const list = Array.isArray(files) ? files : [files];
  const outcomes = await copyAttachments(list, { budgetMs: COPY_BUDGET_MS, signal: ctx.signal, progress: ctx.progress });
  const uploaded = outcomes.flatMap((o) => o.state === 'done' && o.file.copied ? [{ name: o.name, type: o.file.kind, url: o.file.url }] : []);
  const failed = outcomes.flatMap((o) => o.state === 'failed' ? [{ name: o.name, reason: o.reason }]
    : o.state === 'done' && !o.file.copied ? [{ name: o.name, reason: o.file.note || 'not copied' }] : []);
  const remaining = outcomes.flatMap((o) => o.state === 'pending' ? [{ name: o.name, ...(o.source.file_id ? { file_id: o.source.file_id } : {}) }] : []);
  const lines = [
    ...uploaded.map((f) => `${f.name} (${f.type}): ${f.url}`),
    ...failed.map((f) => `Not uploaded: ${f.name}: ${f.reason}`),
    ...(remaining.length > 0 ? [`Not uploaded in the time of one call: ${remaining.map((f) => f.name).join(', ')}. ${uploaded.length > 0 ? 'Send the same call with only these.' : 'Files this large need a public URL.'}`] : []),
  ];
  const success = uploaded.length > 0;
  return ok(`${success ? '✅' : '❌'} ${UPLOAD_TOOL}: ${uploaded.length} of ${list.length} uploaded\n${lines.join('\n')}`, {
    success, uploaded, ...(failed.length > 0 ? { failed } : {}), ...(remaining.length > 0 ? { remaining } : {}),
    ...(success ? {} : { failureCode: 'ATTACHMENTS_UNUSABLE' }),
  });
}

/** Attached decks, in order, as the slides_url of the call's IMPORT_SLIDES steps that name no web link of their own. */
function fillSlidesUrls(input: Record<string, unknown>, decks: string[]): void {
  if (decks.length === 0) return;
  let next = 0;
  // A batch step carries its settings in `params`; execute_action in `action_params` (or `params`).
  const fill = (step: unknown, paramsKey: string): unknown => {
    if (!step || typeof step !== 'object') return step;
    const s = step as Record<string, unknown>;
    if (String(s.action || '').toUpperCase() !== 'IMPORT_SLIDES') return step;
    const own = s[paramsKey];
    const params = own && typeof own === 'object' && !Array.isArray(own) ? own as Record<string, unknown> : {};
    const given = str(params.slides_url) || str(s.slides_url) || '';
    if (given.startsWith('https://') || given.startsWith('http://')) return step;
    // One deck may be imported in several steps (slide ranges): the last deck serves every step after it.
    const url = decks[Math.min(next++, decks.length - 1)];
    const { slides_url: _placeholder, ...rest } = s;
    return { ...rest, [paramsKey]: { ...params, slides_url: url } };
  };
  const lists = ['actions', 'steps'].filter((key) => Array.isArray(input[key]));
  for (const key of lists) input[key] = (input[key] as unknown[]).map((step) => fill(step, 'params'));
  if (lists.length === 0) Object.assign(input, fill(input, input.action_params === undefined && input.params !== undefined ? 'params' : 'action_params'));
}

/** The attached files' outcome in one or two lines: how many arrived, and every one that did not, by name. */
function attachmentLine(r: AttachmentReport): string {
  const lines = [`📎 Attached files: copied ${r.copied} of ${r.expected}.`];
  if (r.failed.length > 0) {
    lines.push(`⚠️ Not copied (tell the user): ${r.failed.map((f) => `${f.name} (${f.reason})`).join('; ')}.`);
  }
  if (r.continue_with.slides_urls?.length) lines.push(`Attached deck(s), for IMPORT_SLIDES slides_url: ${r.continue_with.slides_urls.join(', ')}`);
  if (r.remaining.length === 0) {
    lines.push('To repeat or follow up this call, send attached_files.continue_with instead of `files`: sending `files` again copies them again.');
  }
  return lines.join('\n');
}

async function dispatch(name: string, input: Record<string, unknown>, ctx: DispatchCtx) {
  if (!FILE_PARAM_TOOLS.has(name)) return dispatchTool(name, input, ctx);
  const startedAt = Date.now();
  const resolved = await resolveHostFiles(input, ctx);
  const { report, stop } = resolved;
  if (!report) return dispatchTool(name, resolved.input, ctx);
  if (stop) {
    const incomplete = stop.code === 'ATTACHMENTS_INCOMPLETE';
    // Unfinished copying is progress to carry on with, not an error.
    return ok(`${incomplete ? '⏳' : '❌'} ${stop.message}\n${attachmentLine(report)}`, {
      success: false,
      ...(incomplete ? { type: 'partial_success' } : {}),
      failureCode: stop.code,
      message: stop.message,
      attached_files: report,
    });
  }
  try {
    return await dispatchTool(name, resolved.input, { ...ctx, startedAt, attachments: report });
  } catch (err) {
    throw Object.assign(
      new Error(`${err instanceof Error ? err.message : String(err)}\n${attachmentLine(report)}\ncontinue_with: ${JSON.stringify(report.continue_with)}`),
      { failureCode: errorCode(err) },
    );
  }
}

async function dispatchTool(name: string, a: Record<string, unknown>, ctx: DispatchCtx) {
  switch (name) {
    case 'create_shader_effect':
    case 'list_shader_effects':
    case 'apply_shader_effect':
    case 'delete_shader_effect': {
      const action = SHADER_FX_ACTIONS[name];
      const pid = str(a.project_id) || str(a.projectId);
      if (name === 'apply_shader_effect' && !pid) return fail('❌ `project_id` is required for apply_shader_effect (it edits a project\'s committed scene).');
      const { project_id: _p, projectId: _q, ...actionParams } = a;
      const r = (await executeDeterministicTool(
        'execute_action',
        pid,
        { action, action_params: actionParams, ...(pid ? { project_id: pid } : {}) },
        ctx.signal,
        ctx.progress,
      )) as Record<string, unknown>;
      const head = r.success === false
        ? `❌ ${name} failed: ${r.error || r.message || 'unknown'}`
        : `✅ ${name}: ${r.observation || r.message || 'completed'}`;
      return ok(head, r);
    }

    case 'check_job_status': {
      const id = str(a.job_id);
      if (!id) return fail('❌ `job_id` is required.');
      const job = a.wait !== false
        ? await waitForJob(id, { signal: ctx.signal, onProgress: ctx.progress })
        : await getJobStatus(id, ctx.signal);
      return ok(
        `${job.success ? '🔎' : '❌'} job ${job.jobId}: ${job.status} (${job.progress}%) ${job.message}${polishLine(job as unknown as Record<string, unknown>)}${job.stillRunning ? `\n${stillRunningLine('check_job_status', 'job_id', job.jobId)}` : ''}`,
        job
      );
    }

    case 'check_task_status': {
      const id = str(a.task_id);
      if (!id) return fail('❌ `task_id` is required.');
      const detail = str(a.detail);
      const r = await getTaskStatus(id, id.startsWith('dc_'), ctx.signal, detail || undefined);
      return ok(summarizeAny(`task ${id}`, r), r);
    }

    // Caption templates
    case 'list_caption_templates': {
      const collection = a.collection === undefined ? 'primary' : a.collection;
      if (collection !== 'primary' && collection !== 'legacy' && collection !== 'saved') {
        return fail('collection must be primary, legacy or saved.');
      }
      const r = await listCaptionTemplates(collection, str(a.project_id));
      return ok(summarizeAny('caption_templates', r), r);
    }
    case 'apply_caption_template': {
      const tid = str(a.template_id);
      if (!tid) return fail('❌ `template_id` is required.');
      const r = await applyCaptionTemplate({
        templateSlug: tid,
        templateId: tid,
        projectId: str(a.project_id),
        scene: a.scene,
        mode: str(a.mode),
      });
      return ok(summarizeAny(`apply ${tid}`, r), r);
    }
    case 'save_caption_template': {
      const nm = str(a.name);
      if (!nm) return fail('❌ `name` is required.');
      if (!a.style) return fail('❌ `style` is required.');
      const r = await saveCaptionTemplate({ name: nm, style: a.style, tags: a.tags });
      return ok(summarizeAny('save_caption_template', r), r);
    }
    case 'save_current_caption_template': {
      const nm = str(a.name);
      if (!nm) return fail('❌ `name` is required.');
      const r = await saveCurrentCaptionTemplate({ name: nm, projectId: str(a.project_id), scene: a.scene });
      return ok(summarizeAny('save_current_caption_template', r), r);
    }
    case 'delete_caption_template': {
      const tid = str(a.template_id);
      if (!tid) return fail('❌ `template_id` is required.');
      const r = await deleteCaptionTemplate(tid);
      return ok(summarizeAny(`delete ${tid}`, r), r);
    }

    // Brand kits
    case 'list_brand_kits': {
      const r = await listBrandKits();
      return ok(summarizeAny('brand_kits', r), r);
    }
    case 'get_brand_kit': {
      const id = str(a.brand_id);
      if (!id) return fail('❌ `brand_id` is required.');
      const r = await getBrandKit(id);
      return ok(summarizeAny(`brand ${id}`, r), r);
    }
    case 'create_brand_kit': {
      const nm = str(a.name);
      if (!nm) return fail('❌ `name` is required.');
      const r = await createBrandKit({
        name: nm,
        palette: a.palette,
        fonts: a.fonts,
        gradeBias: str(a.gradeBias),
        forbiddenColors: a.forbiddenColors,
        logoAssetUrl: str(a.logoAssetUrl),
        voiceTone: str(a.voiceTone),
        enforcement: str(a.enforcement),
      });
      return ok(summarizeAny('create_brand_kit', r), r);
    }
    case 'update_brand_kit': {
      const id = str(a.brand_id);
      if (!id) return fail('❌ `brand_id` is required.');
      const body: Record<string, unknown> = {};
      for (const k of ['name', 'palette', 'fonts', 'gradeBias', 'forbiddenColors', 'logoAssetUrl', 'voiceTone', 'enforcement']) {
        if (a[k] !== undefined) body[k] = a[k];
      }
      const r = await updateBrandKit(id, body);
      return ok(summarizeAny(`update brand ${id}`, r), r);
    }
    case 'delete_brand_kit': {
      const id = str(a.brand_id);
      if (!id) return fail('❌ `brand_id` is required.');
      const r = await deleteBrandKit(id);
      return ok(summarizeAny(`delete brand ${id}`, r), r);
    }

    // Projects
    case 'list_projects': {
      const r = await listProjects();
      return ok(summarizeAny('projects', r), r);
    }
    case 'get_project': {
      const id = str(a.project_id);
      if (!id) return fail('❌ `project_id` is required.');
      const r = await getProject(id);
      const slim = a.include_scene === true ? r : slimProject(r);
      return ok(summarizeAny(`project ${id}`, slim), slim);
    }
    case 'create_project': {
      const nm = str(a.name);
      if (!nm) return fail('❌ `name` is required.');
      const r = await createProject({ name: nm, brandId: str(a.brandId), description: str(a.description) });
      return ok(summarizeAny('create_project', r), r);
    }
    case 'delete_project': {
      const id = str(a.project_id);
      if (!id) return fail('❌ `project_id` is required.');
      const r = await deleteProject(id);
      return ok(summarizeAny(`delete project ${id}`, r), r);
    }

    // Assets
    case 'asset_upload_url': {
      const fn = str(a.fileName);
      const action = str(a.action);
      const step = (action || '').trim().toLowerCase();
      if (step === 'confirm') {
        const urls = Array.isArray(a.fileUrls) ? a.fileUrls.filter((u): u is string => typeof u === 'string' && u.trim() !== '') : [];
        if (!Array.isArray(a.fileUrls) || urls.length !== a.fileUrls.length || urls.length === 0 || urls.length > BULK_UPLOAD_MAX_FILES) {
          return fail(`❌ confirm needs \`fileUrls\`: 1 to ${BULK_UPLOAD_MAX_FILES} of the fileUrl values asset_upload_url returned.`);
        }
        const unique = [...new Set(urls)];
        const r = await confirmAssetUploads(unique, str(a.projectId));
        return ok(summarizeConfirm(r, unique.length), r);
      }
      if (a.files !== undefined) {
        if (step && step !== 'create') return fail(`❌ \`files\` starts uploads; it does not go with action "${action}".`);
        if (fn) return fail('❌ Send `fileName` for one file or `files` for several, not both.');
        const list = Array.isArray(a.files) ? a.files as Record<string, unknown>[] : [];
        if (list.length === 0 || list.length > BULK_UPLOAD_MAX_FILES) return fail(`❌ \`files\` takes 1 to ${BULK_UPLOAD_MAX_FILES} files per call.`);
        const unnamed = list.findIndex((f) => !f || typeof f !== 'object' || !str(f.fileName)?.trim());
        if (unnamed !== -1) return fail(`❌ files[${unnamed}] has no \`fileName\`.`);
        const r = await assetUploadUrls(list.map((f) => {
          const size = Number(f.fileSize);
          return {
            fileName: f.fileName,
            ...(Number.isSafeInteger(size) && size > 0 ? { fileSize: size } : {}),
            ...(str(f.contentType) ? { contentType: f.contentType } : {}),
            ...(str(f.fileType) ? { fileType: f.fileType } : {}),
          };
        }), str(a.projectId));
        return ok(summarizeUploadLinks(r), r);
      }
      // The multipart steps name the upload by uploadId + key; only a start needs a file name.
      if (!fn && (!action || action === 'create')) return fail('❌ `fileName` is required (or `files` for several files).');
      const fileSize = Number(a.fileSize);
      const r = await assetUploadUrl({
        fileName: fn,
        fileType: str(a.fileType),
        contentType: str(a.contentType),
        projectId: str(a.projectId),
        ...(Number.isSafeInteger(fileSize) && fileSize > 0 ? { fileSize } : {}),
        ...(action ? { action } : {}),
        ...(str(a.uploadId) ? { uploadId: str(a.uploadId) } : {}),
        ...(str(a.key) ? { key: str(a.key) } : {}),
        ...(Array.isArray(a.partNumbers) ? { partNumbers: a.partNumbers } : {}),
        ...(Array.isArray(a.parts) ? { parts: a.parts } : {}),
      });
      return ok(summarizeAny('asset_upload_url', r), r);
    }
    case 'list_assets': {
      const query: Record<string, string> = {};
      if (a.projectId) query.projectId = String(a.projectId);
      if (a.fileType) query.fileType = String(a.fileType);
      const r = await listAssets(Object.keys(query).length > 0 ? query : undefined);
      return ok(summarizeAny('assets', r), r);
    }
    case 'delete_asset': {
      const fn = str(a.fileName);
      if (!fn) return fail('❌ `fileName` is required.');
      const r = await deleteAsset(fn);
      return ok(summarizeAny(`delete asset ${fn}`, r), r);
    }
    case 'transcribe_asset': {
      const fn = str(a.fileName);
      if (!fn) return fail('❌ `fileName` is required.');
      const r = await transcribeAsset({
        fileName: fn,
        language: str(a.language),
        detail: str(a.detail),
        offset: typeof a.offset === 'number' ? a.offset : undefined,
        limit: typeof a.limit === 'number' ? a.limit : undefined,
      });
      return ok(summarizeAny(`transcribe ${fn}`, r), r);
    }

    case 'editor_health': {
      const h = await health();
      return ok(`${h.ok ? '✅ backend reachable' : '❌ backend unreachable'}\n${h.detail}`, h);
    }

    case 'save_skill': {
      let body: Record<string, unknown> = { ...a };
      const localPath = str(a.path);
      if (localPath) {
        if (!ctx.localFiles) {
          return fail('❌ `path` works with the local server (npx levea-mcp-server), which can read your disk. Here, send the SKILL.md text as `skill_md` (and bundled files as `resources`).');
        }
        try {
          const local = await readLocalSkill(localPath);
          const given = (a.resources && typeof a.resources === 'object') ? a.resources as Record<string, unknown> : {};
          body = { ...a, skill_md: local.skill_md, resources: { ...local.resources, ...given } };
          delete body.path;
        } catch (err) {
          return fail(`❌ Could not read ${localPath}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (!str(body.skill_md)) return fail('❌ `skill_md` (the SKILL.md text) or `path` is required.');
      const r = (await executeDeterministicTool('save_skill', undefined, body, ctx.signal, ctx.progress)) as Record<string, unknown>;
      return ok(directHead('save_skill', r, 'saved'), r);
    }

    // Read tools of the direct suite with a tool of their own: the same call as
    // execute_action { action: name, action_params } (seeding fields stay top-level).
    case 'source_map':
    case 'timeline_view': {
      const pid = str(a.project_id) || str(a.projectId);
      const { project_id: _p, projectId: _q, video_url, assets, new_project, variant, ...actionParams } = a;
      const body: Record<string, unknown> = { action: name, action_params: actionParams };
      if (pid) body.project_id = pid;
      if (video_url !== undefined) body.video_url = video_url;
      if (assets !== undefined) body.assets = assets;
      if (new_project !== undefined) body.new_project = new_project;
      if (variant !== undefined) body.variant = variant;
      const r = (await executeDeterministicTool('execute_action', pid, body, ctx.signal, ctx.progress)) as Record<string, unknown>;
      return directResult(name, r, 'completed');
    }

    case 'search_tools':
    case 'get_action_schema':
    case 'execute_action':
    case 'execute_batch': {
      const pid = str(a.project_id) || str(a.projectId);
      let args = a;
      // Normalize the explicit alias for servers supporting the original no-argument overview.
      if (name === 'search_tools' && a.catalog === 'overview') args = {};
      // get_action_schema: per-action param lists travel to the backend as `params` (its map form).
      if (name === 'get_action_schema' && a.params_by_action && typeof a.params_by_action === 'object') {
        const { params_by_action, ...rest } = a;
        args = { ...rest, params: params_by_action };
      }
      const r = (await executeDeterministicTool(name, pid, args, ctx.signal, ctx.progress, ctx.startedAt)) as Record<string, unknown>;
      if (!ctx.attachments) return directResult(name, r, 'completed');
      const reply = directResult(name, { attached_files: ctx.attachments, ...r }, 'completed');
      reply.content.splice(1, 0, { type: 'text', text: attachmentLine(ctx.attachments) });
      return reply;
    }

    case 'render_preview': {
      const pid = str(a.project_id) || str(a.projectId);
      const r = (await executeDeterministicTool('RENDER_PREVIEW', pid, a, ctx.signal, ctx.progress)) as Record<string, unknown>;
      return directResult('render_preview', r, 'rendered preview frames');
    }

    default: {
      // Registered tools without a case of their own (search_skills, load_skill,
      // read_skill_resource, delete_skill) run as direct tools of the same name.
      // Unregistered names never reach here (refused in the CallTool handler).
      const pid = str(a.project_id) || str(a.projectId);
      const r = (await executeDeterministicTool(name, pid, a, ctx.signal, ctx.progress)) as Record<string, unknown>;
      return directResult(name, r, 'completed');
    }
  }
}

/**
 * The export polish gate's outcome as one summary line (its fixes and what it
 * left, each with the call that fixes it, are in structuredContent.polish),
 * so a client that shows only the text still sees that the gate ran.
 */
/** What a status check that waited STATUS_WAIT_MAX_MS for a job still running says: it keeps running, check again. */
function stillRunningLine(tool: string, idField: string, id: string): string {
  return `⏳ Still running after a ${Math.round(STATUS_WAIT_MAX_MS / 1000)} s wait (it keeps running and is never run twice): call ${tool} { ${idField}: "${id}", wait: true } again for its result.`;
}

function polishLine(r: Record<string, unknown>): string {
  const p = r.polish as { status?: unknown; grade?: unknown; fixed?: unknown; remaining?: unknown; summary?: unknown } | undefined;
  if (!p || typeof p !== 'object') return '';
  const fixed = Array.isArray(p.fixed) ? p.fixed.length : 0;
  const remaining = Array.isArray(p.remaining) ? p.remaining.length : 0;
  const grade = typeof p.grade === 'string' ? `, grade ${p.grade}` : '';
  return `\n🧹 polish ${String(p.status ?? 'ran')}${grade}: ${fixed} fixed, ${remaining} left (see polish.fixed / polish.remaining)`;
}

/**
 * The one-line summary of a direct tool result: a call the backend is still
 * running (HTTP 202, status "running") is not a failure — it names the task to
 * poll; params the action did not take (ignored_params) are called out.
 */
function directHead(name: string, r: Record<string, unknown>, fallback: string): string {
  const taskId = typeof r.taskId === 'string' ? r.taskId : (typeof r.task_id === 'string' ? r.task_id : undefined);
  // An export job still rendering after the wait: poll the job, not the call.
  if (typeof r.exportHint === 'string') return `⏳ ${name}: ${r.exportHint}${polishLine(r)}`;
  if (r.status === 'running' && taskId) {
    const waited = typeof r.waitedSec === 'number' ? ` (waited ${r.waitedSec} s for it)` : '';
    const pd = r.progressDetail as { stepsDone?: number; stepsTotal?: number; currentAction?: string } | undefined;
    const where = pd && pd.stepsTotal ? ` Step ${Math.min(pd.stepsTotal, (pd.stepsDone ?? 0) + 1)} of ${pd.stepsTotal}${pd.currentAction ? ` (${pd.currentAction})` : ''}.` : '';
    return `⏳ ${name} is still running on Levea${waited}; nothing lost, never run twice.${where} To keep waiting, resend the identical call (it waits again and returns the full result when done) or call check_task_status { task_id: "${taskId}" }. Do not change the params while it runs.`;
  }
  // This call's own deadline ended before Levea's first answer (no task id yet): still running, not failed.
  if (r.status === 'running' && r.type === 'still_running') {
    const waited = typeof r.waitedSec === 'number' ? ` (waited ${r.waitedSec} s for it)` : '';
    return `⏳ ${name} is still running on Levea${waited}: no answer within this call's limit, nothing lost. To keep waiting, resend the identical call (it returns the running call, or its full result once finished, and never applies it twice). Do not change the params while it runs.`;
  }
  const receipts: any[] = Array.isArray(r.stepReceipts) ? r.stepReceipts : [];
  const head = (receipts.length > 0 ? stepsReport(name, r, receipts) : (r.success === false
    ? `❌ ${name} failed: ${r.error || r.message || 'unknown'}`
    : `✅ ${name}: ${r.observation || r.message || fallback}`)) + polishLine(r);
  const ignored = Array.isArray(r.ignored_params) ? r.ignored_params : [];
  if (ignored.length === 0) return head;
  const names = ignored.flatMap((g: any) => Array.isArray(g?.ignored_params) ? g.ignored_params : [g])
    .map((i: any) => (i?.didYouMean ? `${i.param} (did you mean ${i.didYouMean}?)` : String(i?.param ?? '')))
    .filter(Boolean);
  return `${head}\n⚠ IGNORED params (no effect): ${names.join(', ')}`;
}

/** First line of an observation, at most `max` characters; `cut` says whether anything was left out. */
function firstLine(text: unknown, max = 300): { line: string; cut: boolean } {
  const s = String(text ?? '').trim();
  const nl = s.indexOf('\n');
  const line = nl >= 0 ? s.slice(0, nl) : s;
  if (line.length > max) return { line: `${line.slice(0, max)}…`, cut: true };
  return { line, cut: nl >= 0 };
}

/**
 * The text of a direct call that ran steps, built from the backend response:
 * the outcome, one ✅ / ❌ line per step receipt with its observation, the
 * steps not run, then the project + revision, whether the edit was saved,
 * each run of the finishing pass, deliverable warnings and the exported
 * video. The full response is in structuredContent (every receipt in full).
 */
function stepsReport(name: string, r: Record<string, any>, receipts: any[]): string {
  const lines: string[] = [];
  if (r.partial === true) {
    lines.push(`⚠️ ${name}: partial — ${Array.isArray(r.failedSteps) ? r.failedSteps.length : 'some'} step(s) failed; the steps that succeeded were applied.`);
  } else if (r.success === false) {
    lines.push(`❌ ${name} failed${r.failureCode ? ` (${r.failureCode})` : ''}: ${firstLine(r.error || r.message || 'unknown').line}`);
  } else {
    lines.push(`✅ ${name}: ${receipts.length} step(s) succeeded.`);
  }
  let anyCut = false;
  for (const s of receipts) {
    const obs = firstLine(s?.observation);
    anyCut = anyCut || obs.cut;
    lines.push(`${s?.success ? '✅' : '❌'} ${String(s?.action ?? 'step')}${s?.failureCode ? ` [${s.failureCode}]` : ''}: ${obs.line}`);
    // The export step answered while its job was still rendering; this call
    // then waited for the job (exportJob), so the receipt above is out of date.
    if (s?.action === 'EXPORT_VIDEO' && r.exportJob && typeof r.status === 'string') {
      lines.push(`   ↳ export job ${String(r.jobId ?? '')}: ${r.status} after that receipt (this call waited for it)${r.exportError ? ` — ${String(r.exportError)}` : ''}`);
    }
  }
  if (Array.isArray(r.notRun) && r.notRun.length > 0) {
    lines.push(`⏭ not run: ${r.notRun.map((n: any) => `step ${n?.step} ${n?.action}`).join(', ')}`);
  }
  if (anyCut) lines.push('(observations shortened to their first line; full receipts: structuredContent.stepReceipts)');
  // An unsaved call answers with the scratch scene's id, which is no project.
  if (typeof r.projectId === 'string' && r.projectId && r.persisted !== false) {
    lines.push(`project ${r.projectId}${r.projectRevision !== undefined && r.projectRevision !== null ? ` · revision ${r.projectRevision}` : ''}`);
  }
  if (typeof r.persisted === 'boolean') {
    lines.push(`persisted: ${r.persisted}${r.persistWarning ? ` — ${r.persistWarning}` : ''}`);
  } else if (r.committed === false) {
    lines.push('committed: false (nothing was saved)');
  }
  if (Array.isArray(r.finishingApplied)) {
    lines.push(r.finishingApplied.length > 0
      ? `finishing pass: ${r.finishingApplied.map((f: any) => `${f?.pass} (${f?.changed ? 'changed the scene: structuralChanges' : 'no change'})`).join('; ')}`
      : `finishing pass: not run${r.finishingSkipped ? ` (${r.finishingSkipped})` : ''}`);
  }
  for (const w of Array.isArray(r.deliverableWarnings) ? r.deliverableWarnings : []) lines.push(`⚠ ${String(w)}`);
  if (typeof r.videoUrl === 'string' && r.videoUrl) lines.push(`📹 ${r.videoUrl}`);
  if (r.jobId !== undefined && r.jobId !== null) lines.push(`🆔 job ${r.jobId}`);
  return lines.join('\n');
}

/**
 * A direct tool's MCP result. Beyond ok()'s rule, a partial batch (some steps
 * failed, the others saved: success false, type partial_success) is an error
 * here: the agent asked for every step. A call still running is not.
 */
function directResult(name: string, r: Record<string, unknown>, fallback: string) {
  const result = ok(directHead(name, r, fallback), r);
  return r.success === false && r.partial === true && r.status !== 'running' ? { ...result, isError: true } : result;
}

// ───────────────────────────────────────────────────────────────────────────
// Server bootstrap
// ───────────────────────────────────────────────────────────────────────────

/**
 * Build an MCP server exposing the Levea tool surface. Transport-agnostic:
 * the stdio binary connects it to stdin/stdout; a hosted endpoint connects a
 * fresh instance per HTTP request inside `runWithLeveaConfig`.
 */
/**
 * The tools of Levea's former autonomous mode (Levea planned the edit from one
 * prompt). Removed from this package: agents plan the edit and the direct tools
 * run it. A client that still calls one gets the direct-tool path, not
 * "unknown tool".
 */
export const REMOVED_AUTONOMOUS_TOOL_NAMES: ReadonlySet<string> = new Set(['autonomous_edit', 'autonomous_edit_streaming', 'queue_edit', 'get_active_task']);

/** The direct-tool path, named in every answer to a removed tool. */
export const DIRECT_TOOL_PATH = 'search_tools → source_map → execute_batch → render_preview → VERIFY_EDIT → EXPORT_VIDEO';

/** The answer to a call of a removed autonomous tool: what to call instead. */
export function removedAutonomousToolMessage(name: string): string {
  return `❌ ${name} was removed: Levea no longer plans edits from a prompt for agents. You plan the edit and the direct tools run it: ${DIRECT_TOOL_PATH}. `
    + 'Start with search_tools {} (or search_tools { query: "<what the user wants>" }); source_map { video_url } creates the project and shows the footage; '
    + 'execute_batch runs the planned canonical actions on that project_id; render_preview shows the frames; VERIFY_EDIT checks the edit; EXPORT_VIDEO renders the MP4 (poll check_job_status). '
    + 'A direct call that answered status "running" is followed with check_task_status { task_id: "dc_…" }.';
}

/** The tools tools/list offers (`surface`: LeveaClientConfig.surface). */
export function listedTools(surface?: LeveaSurface): typeof TOOLS {
  if (surface === 'chatgpt') return chatgptTools(TOOLS, FILES_PROP.files!);
  return surface === 'editing' ? editingTools(TOOLS) : TOOLS;
}

/**
 * Sent in the MCP `initialize` result: what the surface is and how it behaves,
 * so every client (Claude, Cursor, Codex, OpenClaw, Hermes, …) knows before its
 * first call. Facts only — the calling agent decides how to edit.
 */
export function mcpInstructions(firstStep?: string): string {
  const first = typeof firstStep === 'string' ? firstStep.trim() : '';
  return [
    DIRECT_LEAD,
    ...(first ? [first] : []),
    ...SHARED_INSTRUCTIONS,
  ].join('\n');
}

/**
 * What Levea is for and the loop. The first 512 characters must stand alone:
 * Codex reads those first, and Claude Code cuts instructions at 4,096
 * characters (2,048 before v2.1.296). instructionsLength.test.mjs holds both.
 */
const DIRECT_LEAD = 'Levea edits real video in the cloud. Use it when a request needs cuts, captions, reframing, multicam, titles, sound, motion graphics or generated media, and a checked MP4. You plan; the tools run each action exactly as given. Loop: search_tools { query } → source_map { video_url } (creates the project) → execute_batch → render_preview and look → fix → VERIFY_EDIT { prompt: "<the brief>" } → EXPORT_VIDEO → check_job_status → FINAL_DELIVERY_CHECK. Never export what you have not previewed.';

/** The rest, most useful first. How each tool behaves in detail is in its own description and in search_tools {}. */
const SHARED_INSTRUCTIONS: readonly string[] = [
  'User files first: get EVERY file they attached or named in before the first edit (`files` when the host gives download URLs, else asset_upload_url). Name any that is missing; never use older library assets instead unless the user agrees.',
  'Look for, in every preview (first frame, cuts, titles, last frame): text on a face or on other text (the source\'s too), anything cut off by the crop, a subject too small, captions unreadable or missing, an unfinished last sentence. Finished only when deliveryVerdict.readiness is production_ready; otherwise say what is wrong or unmeasured.',
  'Brief first: before the first edit send ONE message of at most 4 lines, with defaults the user can answer "ok": their material, what to add (captions, voice, music, graphics), platform and length, mood and language. Never ask for what they gave. A reel / Short / TikTok is 9:16: run CONFIGURE_CANVAS { platform } first. Pass brief: "<their words>" on the first call.',
  'Pass project_id on every call after the first, or nothing is saved. A batch that fails saves nothing. Every edit is a version: UNDO, restore_version.',
  '⏳ running: follow with check_task_status, never start the edit again.',
  'search_skills → load_skill gives the craft for a kind of video (podcast clip, reel, promo).',
];

/** The MCP server createLeveaMcpServer returns (an SDK `Server`; typed structurally so the package's .d.ts needs no SDK install). */
export interface LeveaMcpServer {
  connect(transport: unknown): Promise<void>;
  close(): Promise<void>;
}

/**
 * `localFiles`: the stdio binary, which may read files on the caller's machine.
 * `hosted`: served over HTTP (handleLeveaMcpHttpRequest) to clients that do not
 * run the process and cannot set its environment.
 * `firstStep`: the hosting service's first step for a user with no video yet
 * (LeveaClientConfig.firstStep), added to the instructions after the loop.
 * `surface`: 'editing' serves the editing-only tools (editing.ts), 'chatgpt'
 * one tool per operation (chatgpt.ts).
 */
export function createLeveaMcpServer(opts: { localFiles?: boolean; hosted?: boolean; firstStep?: string | undefined; surface?: LeveaSurface | undefined } = {}): LeveaMcpServer {
  const { surface } = opts;
  const tools = listedTools(opts.surface);
  const toolNames: ReadonlySet<string> = surface ? new Set(tools.map((t) => t.name)) : TOOL_NAMES;
  const server = new Server(
    { name: 'levea-mcp-server', version: PKG_VERSION },
    { capabilities: { tools: {}, ...(surface === 'chatgpt' ? { resources: {} } : {}) }, instructions: surface === 'chatgpt' ? CHATGPT_INSTRUCTIONS : surface === 'editing' ? EDITING_INSTRUCTIONS : mcpInstructions(opts.firstStep) }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: tools as Tool[] }));
  if (surface === 'chatgpt') {
    server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: [FRAME_CARD_RESOURCE] }));
    server.setRequestHandler(ReadResourceRequestSchema, async (req: any) => {
      if (req.params.uri !== FRAME_CARD_URI) throw new McpError(ErrorCode.InvalidParams, `Unknown resource "${String(req.params.uri)}".`);
      return { contents: [frameCardContents()] };
    });
  }

  server.setRequestHandler(CallToolRequestSchema, async (req: any, extra: any) => {
    const name = req.params.name;
    if (surface && !toolNames.has(name)) {
      throw new McpError(ErrorCode.InvalidParams, `Unknown tool "${String(name)}". This server offers: ${[...toolNames].join(', ')}.`);
    }
    if (typeof name === 'string' && REMOVED_AUTONOMOUS_TOOL_NAMES.has(name)) return fail(removedAutonomousToolMessage(name), undefined, 'TOOL_REMOVED');
    if (typeof name !== 'string' || !toolNames.has(name)) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Unknown tool "${String(name)}". tools/list has the ${tools.length} Levea tools; run a canonical action with execute_action { action: "${String(name)}" } (search_tools lists them).`,
      );
    }
    const args = (req.params.arguments || {}) as Record<string, unknown>;
    const progressToken = req.params._meta?.progressToken;
    const ctx: DispatchCtx = {
      // Sent on this request's own channel: the hosted endpoint is stateless and
      // has no standalone stream, so an unrelated notification would be dropped.
      notifyProgress: progressToken
        ? async (progress, total, message) => {
            const notification = { method: 'notifications/progress' as const, params: { progressToken, progress, total, message } };
            try {
              if (typeof extra?.sendNotification === 'function') await extra.sendNotification(notification);
              else await server.notification(notification, { relatedRequestId: extra?.requestId });
            } catch (_e) { /* swallow */ }
          }
        : undefined,
      signal: extra?.signal,
      ...(opts.localFiles ? { localFiles: true } : {}),
    };
    if (ctx.notifyProgress) {
      // MCP progress must increase on every notification: one counter per call.
      let n = 0;
      const notify = ctx.notifyProgress;
      ctx.progress = (message: string) => { n++; void notify(n, undefined, message).catch(() => undefined); };
    }
    try {
      const call = surface === 'chatgpt' ? toChatgptCall(tools.find((t) => t.name === name)!, args)
        : surface === 'editing' ? toDefaultCall(name, args) : { name, args };
      const result = surface === 'chatgpt' && call.name === UPLOAD_TOOL ? await uploadAttachedFiles(call.args.files, ctx)
        : await dispatch(call.name, call.args, ctx);
      if (surface !== 'chatgpt') return result;
      const reply = chatgptReply(name, result);
      return name === FRAME_CARD_TOOL ? withFrameCard(reply) : reply;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return fail(`❌ ${msg}`, undefined, errorCode(err));
    }
  });

  return server;
}

export { handleLeveaMcpHttpRequest } from './http';

/** Serve a Levea MCP server over stdin/stdout (the `levea-mcp-server` binary). */
export async function connectStdio(server: LeveaMcpServer): Promise<void> {
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  await server.connect(new StdioServerTransport());
}
