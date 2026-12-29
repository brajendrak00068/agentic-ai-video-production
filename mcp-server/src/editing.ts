/**
 * The editing-only tool surface (`LeveaClientConfig.surface: 'editing'`), for
 * directories that accept video editing but not AI media generation.
 *
 * It has the default surface's features and account data (projects, brand kits,
 * saved caption styles, custom effects); it differs in three ways:
 *  - reading, editing and exporting are separate tools, so a client can ask
 *    before an edit and not before a read (the default execute_batch does all);
 *  - every request carries `X-Levea-Surface: editing`. The Levea API then
 *    offers and runs only actions that do not generate images, video or audio
 *    with an AI model: the limit is enforced there, not by these descriptions;
 *  - descriptions state what each tool does and nothing about how the calling
 *    model should behave. Craft playbooks (search_skills / load_skill) and the
 *    media-generation fields are left out.
 *
 * Each tool here is a default tool under the same name (its description
 * restated), or a narrow front for one of them (`toDefaultCall`).
 */
import type { LeveaTool } from './server';

type JsonSchema = Record<string, unknown>;
type Hints = { title: string; readOnlyHint: boolean; destructiveHint?: boolean; openWorldHint: boolean };

export interface EditingCall { name: string; args: Record<string, unknown> }

const DOCS = 'https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/mcp-server/README.md';

const read = (title: string): Hints => ({ title, readOnlyHint: true, openWorldHint: false });
const write = (title: string, openWorldHint = false): Hints => ({ title, readOnlyHint: false, destructiveHint: false, openWorldHint });
const destructive = (title: string): Hints => ({ title, readOnlyHint: false, destructiveHint: true, openWorldHint: false });

const PROJECT_ID: JsonSchema = { type: 'string', description: 'Project id (create_project, import_video or list_projects).' };
const VARIANT: JsonSchema = { type: 'string', description: 'A variant (fork_variant id or label) of the project instead of its main timeline.' };
const PREVIEW_TIMES: JsonSchema = { type: 'array', items: { type: 'number' }, description: 'Timeline seconds: rendered frames of the result at these times, returned in the same reply.' };

const steps = (what: string): JsonSchema => ({
  type: 'array',
  minItems: 1,
  maxItems: 25,
  description: `Ordered ${what}, each { action, params }.`,
  items: {
    type: 'object',
    properties: {
      action: { type: 'string', description: 'Action name from search_tools.' },
      params: { type: 'object', additionalProperties: true, description: 'Its parameters (get_action_schema).' },
    },
    required: ['action'],
  },
});

/** Tools with a schema of their own on this surface. */
const OWN_TOOLS: LeveaTool[] = [
  {
    name: 'import_video',
    description: 'Create a Levea project from a video at a public URL. Returns the project id and a map of the footage: length, transcript lines with times, pauses and shot changes. Local files are uploaded with asset_upload_url first.',
    inputSchema: {
      type: 'object',
      properties: {
        video_url: { type: 'string', description: 'Public URL of the video.' },
        assets: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'More media for the project: [{ url, type: "video" | "image" | "audio" }].' },
        new_project: { type: 'boolean', description: 'Create another project when this video already has one.' },
      },
      required: ['video_url'],
    },
    annotations: write('Import video', true),
  },
  {
    name: 'source_map',
    description: 'Read the source footage of a project: length, transcript lines with times, speech loudness, pauses, speaker turns and shot changes. Signals that were not measured are named.',
    inputSchema: {
      type: 'object',
      properties: { project_id: PROJECT_ID, variant: VARIANT, source: { type: 'string', description: 'One source id; default every source.' } },
      required: ['project_id'],
    },
    annotations: read('Read source footage'),
  },
  {
    name: 'read_project',
    description: `Run read-only inspection steps on a project: layers, transcript search, loudness and picture measurements, edit checks (VERIFY_EDIT, FINAL_DELIVERY_CHECK), version history. A step that would change the project is refused. Levea actions are documented at ${DOCS}.`,
    inputSchema: {
      type: 'object',
      properties: { project_id: PROJECT_ID, variant: VARIANT, reads: steps('read steps') },
      required: ['project_id', 'reads'],
    },
    annotations: read('Inspect project'),
  },
  {
    name: 'edit_timeline',
    description: `Apply editing steps to a project's timeline: cut, trim, reorder, reframe, caption, title, transition, colour, audio mix. Steps are validated before anything runs; if one fails, nothing is saved. Each call is saved as a version that an UNDO step reverses. Read-only and export steps are refused. Levea actions are documented at ${DOCS}.`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: PROJECT_ID,
        variant: VARIANT,
        edits: steps('editing steps'),
        dry_run: { type: 'boolean', description: 'Validate and preview on a copy; nothing is saved.' },
        reconcile: { type: 'boolean', description: 'Default true: a finishing pass fixes overlaps and safe-zone problems afterwards and reports what it changed.' },
        preview_timestamps: PREVIEW_TIMES,
        confirm_destructive: { type: 'boolean', description: 'Needed (true) by delete_variant, whose history cannot be brought back.' },
        idempotency_key: { type: 'string', description: 'Id for this call: a resend returns the first answer and is not applied twice.' },
      },
      required: ['project_id', 'edits'],
    },
    annotations: destructive('Edit timeline'),
  },
  {
    name: 'export_video',
    description: 'Render a project to a video file, or with action run another delivery: subtitles, a project file for another editor, a platform preset, several platforms. Returns a job id for a render; check_job_status returns the download link when it is finished.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: PROJECT_ID,
        variant: VARIANT,
        action: { type: 'string', description: 'Export action from search_tools, such as EXPORT_SUBTITLES, EXPORT_INTERCHANGE or EXPORT_PRESET. Default EXPORT_VIDEO.' },
        params: { type: 'object', additionalProperties: true, description: 'Its parameters (get_action_schema), such as resolution, format and codec for EXPORT_VIDEO.' },
      },
      required: ['project_id'],
    },
    annotations: write('Export video'),
  },
];

export interface KeptTool { description: string; annotations: Hints; omit?: readonly string[] }

/** The effect tools' actions; each says which kind of step it is, as the edit tools do. */
const EFFECT_ACTIONS: Readonly<Record<string, { action: string; access: 'read' | 'edit' }>> = {
  create_shader_effect: { action: 'CREATE_SHADER_EFFECT', access: 'edit' },
  list_shader_effects: { action: 'LIST_SHADER_EFFECTS', access: 'read' },
  apply_shader_effect: { action: 'APPLY_SHADER_EFFECT', access: 'edit' },
  delete_shader_effect: { action: 'DELETE_SHADER_EFFECT', access: 'edit' },
};

/** Default tools kept under their name, with a description that only says what they do. */
export const KEPT_TOOLS: Record<string, KeptTool> = {
  search_tools: { description: 'List or search the editing actions, inspection reads and presets (captions, transitions, colour looks, title cards, fonts). Without arguments: an overview of the categories.', annotations: read('Search editing actions') },
  get_action_schema: { description: 'Input schema of one or more editing actions or inspection reads.', annotations: read('Get action schema') },
  timeline_view: { description: 'Read a project\'s timeline as text: every layer with its id, times, text, position, effects and transitions.', annotations: read('View timeline') },
  render_preview: { description: 'Render still frames of a project\'s timeline at given times and return them as images.', annotations: read('Preview frames'), omit: ['scene'] },
  check_job_status: { description: 'Status of an export job, with the download link once finished. Waits up to 45 seconds unless wait is false.', annotations: read('Check export status') },
  check_task_status: { description: 'Result of an earlier call that answered with status "running", by its task id.', annotations: read('Check call status') },
  list_caption_templates: { description: 'List caption styles.', annotations: read('List caption styles') },
  apply_caption_template: { description: 'Apply a caption style to a project\'s captions.', annotations: destructive('Apply caption style'), omit: ['scene'] },
  save_caption_template: { description: 'Save a caption style to the user\'s library. A saved style with the same name is replaced.', annotations: destructive('Save caption style') },
  save_current_caption_template: { description: 'Save the caption styling of a project to the user\'s library as a style. A saved style with the same name is replaced.', annotations: destructive('Save project\'s caption style'), omit: ['scene'] },
  delete_caption_template: { description: 'Permanently delete one of the user\'s saved caption styles.', annotations: destructive('Delete caption style') },
  list_brand_kits: { description: 'List the user\'s brand kits: colours, fonts, logo and tone.', annotations: read('List brand kits') },
  get_brand_kit: { description: 'One brand kit by id.', annotations: read('Get brand kit') },
  create_brand_kit: { description: 'Create a brand kit: name, palette { primary, secondary, accent, neutral, extras }, fonts { primary, secondary }, colour grade, colours to avoid, logo URL and tone.', annotations: write('Create brand kit') },
  update_brand_kit: { description: 'Change fields of a brand kit; the fields sent replace the stored ones.', annotations: destructive('Update brand kit') },
  delete_brand_kit: { description: 'Permanently delete a brand kit.', annotations: destructive('Delete brand kit') },
  list_shader_effects: { description: 'List the custom visual effects in the user\'s library: id, name, kind, output and parameters.', annotations: read('List custom effects') },
  create_shader_effect: {
    description: 'Save a custom visual effect (a WGSL function fx(c: FxCtx) -> vec4<f32>) to the user\'s library. The source is compiled first and errors are returned with their line and column. Returns the effect id and its parameters.',
    annotations: destructive('Save custom effect'),
  },
  apply_shader_effect: { description: 'Add a custom visual effect to a project\'s timeline, by effect_id or as inline source with its manifest: a filter over a layer or time range, a transition between two clips, or a drawn pattern.', annotations: destructive('Apply custom effect') },
  delete_shader_effect: { description: 'Permanently delete a custom visual effect from the user\'s library. Layers that use it keep their own copy.', annotations: destructive('Delete custom effect') },
  list_projects: { description: 'List the signed-in user\'s projects.', annotations: read('List projects') },
  get_project: { description: 'One project\'s name, dates, revision and a short layer index.', annotations: read('Get project'), omit: ['include_scene'] },
  create_project: { description: 'Create an empty project.', annotations: write('Create project') },
  delete_project: { description: 'Permanently delete a project.', annotations: destructive('Delete project') },
  asset_upload_url: { description: 'Get a signed URL to upload a media file (or several) from the user\'s device to their Levea library, and confirm or resume that upload.', annotations: write('Upload media') },
  list_assets: { description: 'List the user\'s uploaded media, optionally by project or type.', annotations: read('List media') },
  delete_asset: { description: 'Permanently delete an uploaded media file.', annotations: destructive('Delete media') },
  transcribe_asset: { description: 'Transcribe an uploaded audio or video file and return its timed text.', annotations: write('Transcribe media') },
};

export const EDITING_INSTRUCTIONS =
  'Levea is a cloud video editor. A project holds a timeline made from the user\'s own footage. import_video creates a project from a video; search_tools lists the editing actions; '
  + 'edit_timeline applies them; render_preview shows frames; export_video renders the file. Steps go by action name with params; get_action_schema gives each action\'s parameters. '
  + 'This server edits existing media and does not generate images, video or audio.';

/** The surface's tools, built from the default ones. */
export function editingTools(defaults: readonly LeveaTool[]): LeveaTool[] {
  const own = OWN_TOOLS.map((t) => ({ ...t, title: String(t.annotations!.title) }));
  const kept = Object.entries(KEPT_TOOLS).map(([name, spec]): LeveaTool => {
    const base = defaults.find((t) => t.name === name);
    if (!base) throw new Error(`Editing surface names unknown tool "${name}"`);
    const properties = Object.fromEntries(Object.entries(base.inputSchema.properties ?? {}).filter(([k]) => !spec.omit?.includes(k)));
    return {
      name,
      title: spec.annotations.title,
      description: spec.description,
      inputSchema: { ...base.inputSchema, properties },
      annotations: { ...spec.annotations },
    };
  });
  return [...own, ...kept];
}

const pick = (a: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(keys.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));

/**
 * The default-surface call an editing tool makes. `step_access` tells the API
 * which kind of step this tool may run; a step of another kind is refused
 * there. Only declared fields travel. Throws on a missing required field.
 */
export function toDefaultCall(name: string, a: Record<string, unknown>): EditingCall {
  const need = (key: string) => {
    if (a[key] === undefined || a[key] === null || a[key] === '') throw new Error(`\`${key}\` is required for ${name}.`);
  };
  switch (name) {
    case 'import_video':
      need('video_url');
      return { name: 'source_map', args: pick(a, ['video_url', 'assets', 'new_project']) };
    case 'source_map':
      need('project_id');
      return { name, args: pick(a, ['project_id', 'variant', 'source']) };
    case 'read_project':
      need('project_id');
      need('reads');
      return { name: 'execute_batch', args: { ...pick(a, ['project_id', 'variant']), actions: a.reads, step_access: 'read' } };
    case 'edit_timeline':
      need('project_id');
      need('edits');
      return { name: 'execute_batch', args: { ...pick(a, ['project_id', 'variant', 'dry_run', 'reconcile', 'preview_timestamps', 'confirm_destructive', 'idempotency_key']), actions: a.edits, step_access: 'edit' } };
    case 'export_video':
      need('project_id');
      return { name: 'execute_action', args: { ...pick(a, ['project_id', 'variant']), action: a.action ?? 'EXPORT_VIDEO', action_params: a.params ?? {}, step_access: 'export' } };
    default: {
      const effect = EFFECT_ACTIONS[name];
      if (effect) {
        if (name === 'apply_shader_effect') need('project_id');
        const { project_id, ...params } = a;
        return { name: 'execute_action', args: { ...(project_id ? { project_id } : {}), action: effect.action, action_params: params, step_access: effect.access } };
      }
      const omit = KEPT_TOOLS[name]?.omit;
      return { name, args: omit ? Object.fromEntries(Object.entries(a).filter(([k]) => !omit.includes(k))) : a };
    }
  }
}
