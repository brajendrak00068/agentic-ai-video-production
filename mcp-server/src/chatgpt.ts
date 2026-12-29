/**
 * The ChatGPT / Codex directory surface (`LeveaClientConfig.surface: 'chatgpt'`).
 *
 * OpenAI's plugin guidelines (6.2) want every operation the model can call to be
 * a tool of its own, with its own schema and annotations, and no generic
 * executor behind a search tool. So here:
 *  - each edit is one tool that runs exactly one Levea action, named after that
 *    action in lower case (trim_layer runs TRIM_LAYER), which is also how
 *    Levea's replies name the next step;
 *  - every schema is closed: an undeclared field is refused, never passed on,
 *    so no tool reaches an action or parameter that is not listed;
 *  - every tool states all three hints as true or false (6.3).
 * Tools the default surface has under the same name keep their input there.
 */
import { FRAME_CARD_TOOL, FRAME_CARD_TOOL_META } from './frameCard';
import { KEPT_TOOLS } from './editing';
import type { LeveaTool } from './server';

type Schema = Record<string, unknown>;
type Props = Record<string, Schema>;
type Args = Record<string, unknown>;
type Hints = { title: string; readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean };

const read = (title: string): Hints => ({ title, readOnlyHint: true, destructiveHint: false, openWorldHint: false });
/** Adds something and changes nothing that is there. */
const add = (title: string, openWorldHint = false): Hints => ({ title, readOnlyHint: false, destructiveHint: false, openWorldHint });
/** Changes, replaces or removes what is there. */
const change = (title: string, openWorldHint = false): Hints => ({ title, readOnlyHint: false, destructiveHint: true, openWorldHint });

const str = (description: string, values?: readonly string[]): Schema => ({ type: 'string', description, ...(values ? { enum: values } : {}) });
const num = (description: string, limits: Schema = {}): Schema => ({ type: 'number', description, ...limits });
const bool = (description: string): Schema => ({ type: 'boolean', description });
const list = (description: string, items: Schema): Schema => ({ type: 'array', description, items });
const obj = (properties: Props, required: readonly string[] = []): Schema =>
  ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false });
/** Pixels as a number, or a share of the canvas as "50%". */
const size = (description: string): Schema => ({ type: ['number', 'string'], description });

const PROJECT_ID = str('Project id, from import_video, create_project or list_projects.');
const LAYER_ID = str('Layer id, from timeline_view.');
const START = num('Timeline second it starts.', { minimum: 0 });
const END = num('Timeline second it ends.', { minimum: 0 });
const VOLUME = num('Volume: 1 as recorded, 0.5 half, 0 silent.', { minimum: 0, maximum: 3 });
const COLOR = str('Colour as #RRGGBB.');
const FONT = str('Font family, such as Inter, Montserrat or Bebas Neue.');
const SNAP = str('Where an edit point lands: word (default) never cuts inside a spoken word; none keeps the exact time.', ['word', 'sentence', 'beat', 'frame', 'none']);
const PLACE = { x: size('Horizontal centre: pixels, or "50%".'), y: size('Vertical centre: pixels, or "50%".'), width: size('Width: pixels, or "50%".'), height: size('Height: pixels, or "50%".') };
const LAYER_LOOK: Props = {
  ...PLACE,
  start_time: START,
  end_time: END,
  scale: num('Size multiplier; 1 is unchanged.', { minimum: 0 }),
  rotation: num('Degrees, clockwise.'),
  opacity: num('0 transparent to 1 opaque.', { minimum: 0, maximum: 1 }),
  z_index: num('Stacking order; higher is in front.'),
  text: str('Text of a text layer.'),
  font_size: num('Font size in pixels.', { minimum: 1 }),
  font_family: FONT,
  font_weight: num('Font weight, 100 to 900.', { minimum: 100, maximum: 900 }),
  color: COLOR,
  volume: VOLUME,
};

interface ActionTool { action: string; description: string; hints: Hints; props: Props; required?: readonly string[] }

/** One tool per action. Its fields are the action's own parameters under the same names. */
const ACTION_TOOLS: Readonly<Record<string, ActionTool>> = {
  register_remote_asset: {
    action: 'REGISTER_REMOTE_ASSET',
    description: 'Add a video, image or audio file at a public URL to a project\'s media, without placing it on the timeline. create_layer places it.',
    hints: add('Add media by URL', true),
    props: { url: str('Public https URL of the file.'), type: str('Kind of file.', ['video', 'image', 'audio']) },
    required: ['url'],
  },
  configure_canvas: {
    action: 'CONFIGURE_CANVAS',
    description: 'Set a project\'s frame shape or size, frame rate and background colour. Footage is not reframed; vertical_reframe does that.',
    hints: change('Set canvas'),
    props: {
      aspect_ratio: str('Frame shape.', ['9:16', '16:9', '1:1', '4:5', '21:9']),
      width: num('Width in pixels, with height, instead of aspect_ratio.', { minimum: 16 }),
      height: num('Height in pixels.', { minimum: 16 }),
      fps: num('Frames per second.', { enum: [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] }),
      background_color: COLOR,
    },
  },
  set_source_range: {
    action: 'SET_SOURCE_RANGE',
    description: 'Play only one stretch of a clip\'s source, such as the best 30 seconds of a long recording. Times are seconds in the source file (source_map shows them).',
    hints: change('Choose source range'),
    props: { layer_id: LAYER_ID, source_in: num('Source second where the clip starts playing.', { minimum: 0 }), source_out: num('Source second where it stops.', { minimum: 0 }), snap_to: SNAP },
    required: ['layer_id', 'source_in', 'source_out'],
  },
  assemble_picture_edit: {
    action: 'ASSEMBLE_PICTURE_EDIT',
    description: 'Build the video from chosen moments of one or more clips, played in the order given. Clips no moment uses are taken off the program.',
    hints: change('Assemble moments'),
    props: {
      decisions: list('The moments, in play order.', obj({
        source_layer_id: str('Clip the moment comes from.'),
        source_in: num('Source second it starts.', { minimum: 0 }),
        source_out: num('Source second it ends.', { minimum: 0 }),
        purpose: str('Why it is in the edit, such as hook or proof.'),
      }, ['source_layer_id', 'source_in', 'source_out'])),
      aspect_ratio: str('Reframe the result to this shape.', ['9:16', '4:5', '1:1']),
      snap_to: str('Where the given times land: word (default) never cuts inside a spoken word.', ['word', 'sentence', 'none']),
    },
    required: ['decisions'],
  },
  trim_layer: {
    action: 'TRIM_LAYER',
    description: 'Shorten a clip: cut seconds from one end, keep only some ranges, or remove ranges and close the gaps. Times are timeline seconds.',
    hints: change('Trim clip'),
    props: {
      layer_id: LAYER_ID,
      seconds: num('Seconds to cut from one end, with edge.', { minimum: 0 }),
      edge: str('End to cut from, with seconds.', ['start', 'end']),
      keep_ranges: list('Keep only these ranges, joined in order.', obj({ start: num('Start second.'), end: num('End second.') }, ['start', 'end'])),
      remove_ranges: list('Remove these ranges and join the rest.', obj({ start: num('Start second.'), end: num('End second.') }, ['start', 'end'])),
      snap_to: SNAP,
    },
    required: ['layer_id'],
  },
  split_layer: {
    action: 'SPLIT_LAYER',
    description: 'Split a video or audio layer in two at a timeline second.',
    hints: change('Split clip'),
    props: { layer_id: LAYER_ID, at: num('Timeline second to split at.', { minimum: 0 }), snap_to: SNAP },
    required: ['layer_id', 'at'],
  },
  delete_layer: {
    action: 'DELETE_LAYER',
    description: 'Remove layers from a project\'s timeline.',
    hints: change('Delete layers'),
    props: { layer_ids: list('Ids of the layers to remove, from timeline_view.', { type: 'string' }), close_gap: bool('Move later clips left to close the gap.') },
    required: ['layer_ids'],
  },
  remove_silences: {
    action: 'REMOVE_SILENCES',
    description: 'Cut pauses out of the speech, and filler words ("um", "uh") when asked.',
    hints: change('Remove silences'),
    props: {
      layer_id: str('Clip to clean. Default: the main clip.'),
      remove_filler_words: bool('Also cut filler words.'),
      min_silence_duration: num('Shortest pause to cut, in milliseconds.', { minimum: 0 }),
      leave: num('Seconds of pause left at each cut. Default 0.1.', { minimum: 0 }),
    },
  },
  vertical_reframe: {
    action: 'VERTICAL_REFRAME',
    description: 'Reframe landscape footage to a vertical or square frame, following the person speaking or a named object.',
    hints: change('Reframe video'),
    props: {
      aspect_ratio: str('Frame shape. Default 9:16.', ['9:16', '4:5', '1:1']),
      layer_id: str('Clip to reframe. Default: the main clip.'),
      mode: str('auto follows the subject; center_crop keeps a fixed crop; blur_letterbox shows the whole frame over a blurred copy.', ['auto', 'center_crop', 'blur_letterbox']),
      subject: str('An object to follow instead of faces, in plain words, such as "the ball".'),
      zoom_factor: num('Push in: 1 none, 1.5 is 50% closer.', { minimum: 1, maximum: 4 }),
    },
  },
  split_screen: {
    action: 'SPLIT_SCREEN',
    description: 'Show several clips at once, side by side, stacked, in a grid or picture in picture.',
    hints: change('Split screen'),
    props: {
      layout: str('Arrangement of the panels.', ['top_bottom', 'left_right', 'pip', '2x2', '1x3']),
      sources: list('Layer ids for the panels, in order.', { type: 'string' }),
      start_time: START,
      end_time: END,
      margin_px: num('Gap between panels, in pixels.', { minimum: 0 }),
      pip_corner: str('Corner of the small picture, with layout pip.', ['top_right', 'top_left', 'bottom_right', 'bottom_left']),
    },
    required: ['layout', 'sources'],
  },
  generate_captions: {
    action: 'GENERATE_CAPTIONS',
    description: 'Transcribe the speech and add word-timed animated captions, in a named style or translated to another language. replace swaps the captions that are there.',
    hints: change('Add captions'),
    props: {
      style: str('Style slug from list_caption_templates. Omitted: a style that suits the footage.'),
      mode: str('add new captions (default), or replace the existing ones.', ['add', 'replace']),
      position: str('Where the captions sit.', ['top', 'center', 'bottom']),
      language: str('Language to show the captions in, such as "es", when it differs from the speech.'),
      font_size_scale: num('Text size multiplier.', { minimum: 0.25, maximum: 4 }),
      remove_filler_words: bool('Leave out "um" and "uh".'),
      color: COLOR,
      font_family: FONT,
    },
  },
  title_card: {
    action: 'TITLE_CARD',
    description: 'Add a designed title: opening title, lower third, chapter card or end card.',
    hints: add('Add title'),
    props: {
      template: str('Kind of title.', ['full_title', 'lower_third', 'name_badge', 'chapter_card', 'call_to_action', 'end_card']),
      headline: str('Main text.'),
      subline: str('Second line.'),
      start_time: START,
      duration_sec: num('Seconds on screen.', { minimum: 0.1 }),
      position: str('Place on the screen.', ['top', 'middle', 'bottom', 'lower_third']),
      text_color: COLOR,
      accent_color: COLOR,
      background_color: COLOR,
    },
    required: ['template', 'headline'],
  },
  create_layer: {
    action: 'CREATE_LAYER',
    description: 'Place a new layer on the timeline: text, a shape, a solid colour, or a video, image or audio file by URL.',
    hints: add('Add layer', true),
    props: {
      type: str('Kind of layer.', ['text', 'video', 'image', 'audio', 'shape', 'solid']),
      src: str('Public URL of the file, for video, image and audio.'),
      shape: str('Shape to draw, for type shape.', ['rectangle', 'circle', 'triangle', 'star', 'line', 'squircle']),
      ...LAYER_LOOK,
    },
    required: ['type', 'start_time', 'end_time'],
  },
  update_layer: {
    action: 'UPDATE_LAYER',
    description: 'Change a layer: its position, size, times, text, font, colour, opacity or volume. Only the fields sent change.',
    hints: change('Change layer'),
    props: { layer_id: LAYER_ID, ...LAYER_LOOK },
    required: ['layer_id'],
  },
  animate_property: {
    action: 'ANIMATE_PROPERTY',
    description: 'Animate one property of a layer with keyframes. The property\'s earlier animation is replaced.',
    hints: change('Animate layer'),
    props: {
      layer_id: LAYER_ID,
      property: str('Property to animate.', ['x', 'y', 'scale', 'rotation', 'opacity', 'volume']),
      keyframes: { ...list('Two or more keyframes.', obj({
        time: num('Timeline second.', { minimum: 0 }),
        value: num('Value at that time.'),
        easing: str('Curve into this keyframe.', ['linear', 'ease_in', 'ease_out', 'ease_in_out']),
      }, ['time', 'value'])), minItems: 2 },
    },
    required: ['layer_id', 'property', 'keyframes'],
  },
  transition: {
    action: 'TRANSITION',
    description: 'Put a transition on the cut between two clips.',
    hints: change('Add transition'),
    props: {
      type: str('Transition.', ['cross_dissolve', 'fade_to_black', 'dip_to_white', 'dip_to_black', 'blur_dissolve', 'wipe_left', 'wipe_right', 'wipe_up', 'wipe_down']),
      from_layer_id: str('Clip before the cut.'),
      to_layer_id: str('Clip after the cut.'),
      duration_sec: num('Length in seconds.', { minimum: 0.05, maximum: 5 }),
    },
    required: ['type', 'from_layer_id', 'to_layer_id'],
  },
  scene_timing: {
    action: 'SCENE_TIMING',
    description: 'Move a clip on the timeline, or play it faster or slower.',
    hints: change('Move or retime clip'),
    props: {
      layer_id: LAYER_ID,
      mode: str('move (start_time) or speed (playback_rate).', ['move', 'speed']),
      start_time: num('New timeline second, for move.', { minimum: 0 }),
      playback_rate: num('Speed, for speed: 0.5 half, 2 double.', { minimum: 0.1, maximum: 16 }),
      preserve_pitch: bool('Keep the voice pitch at the new speed.'),
    },
    required: ['layer_id', 'mode'],
  },
  color_grade: {
    action: 'COLOR_GRADE',
    description: 'Change the colour look of the whole video or of one clip, with a preset or by adjusting the picture.',
    hints: change('Grade colour'),
    props: {
      target_layer_id: str('One clip. Default: the whole video.'),
      color_preset: str('Look.', ['none', 'cinematic', 'vintage', 'monochrome', 'vibrant', 'warm', 'cool', 'desaturated', 'high_contrast', 'teal_orange', 'pastel']),
      look_intensity: num('Strength of the preset, 0 to 1.', { minimum: 0, maximum: 1 }),
      exposure: num('Exposure in stops.', { minimum: -4, maximum: 4 }),
      contrast: num('1 is unchanged.', { minimum: 0, maximum: 3 }),
      saturation: num('1 is unchanged, 0 is grey.', { minimum: 0, maximum: 3 }),
      start_time: START,
      end_time: END,
    },
  },
  generate_music: {
    action: 'GENERATE_MUSIC',
    description: 'Add background music that fits a description, from the stock library or generated. A track for the whole video replaces the music that is there, and it is lowered under speech.',
    hints: change('Add music'),
    props: {
      prompt: str('Mood, genre and tempo.'),
      source: str('auto (default) uses a fitting library track, else generates one; stock never generates; generate always does. Generating uses the plan\'s credits.', ['auto', 'stock', 'generate']),
      confirm_generation: bool('True once the user agrees to generate.'),
      start_time: START,
      duration: num('Length in seconds. Default: to the end of the video.', { minimum: 0.5 }),
      volume: VOLUME,
    },
    required: ['prompt'],
  },
  generate_voiceover: {
    action: 'GENERATE_VOICEOVER',
    description: 'Speak a script with a synthetic voice and place it on the timeline.',
    hints: add('Add voiceover'),
    props: {
      text: str('Script to speak.'),
      start_time: START,
      language_code: str('Language of the script, such as en-US or hi-IN.'),
      ssml_gender: str('Voice.', ['MALE', 'FEMALE', 'NEUTRAL']),
      speaking_rate: num('Speed; 1 is normal.', { minimum: 0.25, maximum: 4 }),
      volume: VOLUME,
      confirm_generation: bool('Needed (true) when Levea asks to confirm the credits it uses.'),
    },
    required: ['text'],
  },
  add_sfx: {
    action: 'ADD_SFX',
    description: 'Add a sound effect at a moment of the video.',
    hints: add('Add sound effect'),
    props: { prompt: str('The sound, such as "soft whoosh".'), start_time: START, volume: VOLUME },
    required: ['prompt', 'start_time'],
  },
  add_broll: {
    action: 'ADD_BROLL',
    description: 'Add a cutaway clip over part of the video, from the stock library or generated.',
    hints: add('Add B-roll'),
    props: {
      prompt: str('What the cutaway shows.'),
      start_time: START,
      end_time: END,
      source: str('auto (default) uses fitting library footage, else generates a clip; stock never generates; generate always does. Generating uses the plan\'s credits.', ['auto', 'stock', 'generate']),
      confirm_generation: bool('True once the user agrees to generate.'),
    },
    required: ['prompt', 'start_time', 'end_time'],
  },
  apply_pending: {
    action: 'APPLY_PENDING',
    description: 'Attach music, B-roll or images that were still being generated when their tool answered.',
    hints: change('Attach generated media'),
    props: { task_ids: list('The pendingJobs ids from that reply.', { type: 'string' }), wait_for_completion: bool('Wait up to 90 seconds for jobs still running.') },
    required: ['task_ids'],
  },
  auto_duck: {
    action: 'AUTO_DUCK',
    description: 'Lower the background music while someone speaks.',
    hints: change('Duck music under speech'),
    props: { music_layer_id: str('Music layer. Default: found automatically.'), duck_db: num('How far to lower it, in dB, such as -14.', { minimum: -60, maximum: 0 }) },
  },
  apply_branding: {
    action: 'APPLY_BRANDING',
    description: 'Add a logo or a text watermark over the video.',
    hints: add('Add logo or watermark', true),
    props: {
      type: str('Kind of mark.', ['logo', 'watermark']),
      logo_url: str('Public URL of the logo image, for logo.'),
      text: str('Text, for watermark.'),
      position: str('Place on the screen.', ['top_left', 'top_right', 'bottom_left', 'bottom_right', 'top_center', 'bottom_center']),
      opacity: num('0 to 1.', { minimum: 0, maximum: 1 }),
    },
    required: ['type'],
  },
  undo: {
    action: 'UNDO',
    description: 'Step a project back to its previous saved version.',
    hints: change('Undo'),
    props: { steps: { type: 'integer', description: 'How many versions to step back. Default 1.', minimum: 1 } },
  },
  restore_version: {
    action: 'restore_version',
    description: 'Bring back an earlier version of a project. The restore is saved as a new version.',
    hints: change('Restore version'),
    props: { revision: { type: 'integer', description: 'Revision from list_versions.', minimum: 0 } },
    required: ['revision'],
  },
  list_versions: {
    action: 'list_versions',
    description: 'List a project\'s saved versions, newest first.',
    hints: read('List versions'),
    props: { limit: { type: 'integer', description: 'How many to list.', minimum: 1, maximum: 100 } },
  },
  query_transcript: {
    action: 'query_transcript',
    description: 'Read what is said in a project, with times, or find where some words are said.',
    hints: read('Read transcript'),
    props: {
      query: str('Only lines with this text.'),
      start: num('Read from this timeline second.', { minimum: 0 }),
      end: num('Read to this timeline second.', { minimum: 0 }),
      detail: str('One timed line per sentence (default) or per word.', ['sentences', 'words']),
    },
  },
  verify_edit: {
    action: 'VERIFY_EDIT',
    description: 'Check an edit for problems, such as text off screen, unreadable captions, silent stretches or a sentence cut short. Changes nothing.',
    hints: read('Check edit'),
    props: { prompt: str('What the video is meant to be.') },
  },
  final_delivery_check: {
    action: 'FINAL_DELIVERY_CHECK',
    description: 'Measure a finished export: that it plays, its length, loudness and picture gaps. Changes nothing.',
    hints: read('Check exported file'),
    props: { job_id: str('Export job id. Default: the newest finished export.') },
  },
  export_video: {
    action: 'EXPORT_VIDEO',
    description: 'Render a project to a video file. Returns the download link, or a job id for check_job_status while it renders.',
    hints: add('Export video'),
    props: {
      format: str('File type. Default mp4.', ['mp4', 'mov', 'webm', 'gif']),
      quality: str('Encoding quality.', ['draft', 'standard', 'high', 'ultra']),
      fps: num('Frame rate. Default: the project\'s.', { minimum: 1, maximum: 60 }),
    },
  },
  export_subtitles: {
    action: 'EXPORT_SUBTITLES',
    description: 'Write a project\'s captions to a subtitle file.',
    hints: add('Export subtitles'),
    props: { format: str('File type.', ['srt', 'vtt', 'ass']) },
  },
};

/** Tools kept from the default surface, described as in editing.ts. */
const SHARED_TOOLS = [
  'timeline_view', 'render_preview', 'check_job_status', 'check_task_status',
  'list_caption_templates', 'apply_caption_template', 'save_current_caption_template', 'delete_caption_template',
  'list_brand_kits', 'get_brand_kit', 'create_brand_kit', 'update_brand_kit', 'delete_brand_kit',
  'list_projects', 'get_project', 'create_project', 'delete_project',
  'asset_upload_url', 'list_assets', 'delete_asset', 'transcribe_asset',
] as const;

/** Input fields the default surface describes only in prose, stated here. */
const PALETTE = obj({
  primary: COLOR, secondary: COLOR, accent: COLOR, neutral: COLOR, extras: list('More colours as #RRGGBB.', { type: 'string' }),
}, ['primary', 'secondary']);
const FONTS = obj({ primary: FONT, secondary: FONT }, ['primary']);
const STATED_FIELDS: Readonly<Record<string, { props: Props; required: readonly string[] }>> = {
  create_brand_kit: { props: { palette: PALETTE, fonts: FONTS }, required: ['name', 'palette'] },
  update_brand_kit: { props: { palette: PALETTE, fonts: FONTS }, required: ['brand_id'] },
};

/** Phrases of Levea's replies that name the default surface's executors, and what they are here. First match wins. */
const REPLY_WORDS: ReadonlyArray<readonly [string, string]> = [
  [' (execute_action / execute_batch / render_preview)', ''],
  ['execute_action / execute_batch', 'the editing tools'],
  ['execute_action', 'the action\'s own tool'],
  ['execute_batch', 'the editing tools'],
  ['get_action_schema', 'the tool\'s input schema'],
  ['search_tools', 'the tool list'],
];

const INTERNAL_FIELDS: ReadonlySet<string> = new Set(['user_id', 'userId', 'owner_id', 'ownerId', 'orgId', 'org_id', 'callId', 'ledger']);

/**
 * A default-surface reply as this surface gives it: headed by the tool that was
 * called, and with no mention of the executors and lookups that are not here
 * (a model told to call one would get "unknown tool"). Values such as ids and
 * URLs are untouched: none contains these names. Account and trace ids, which
 * no tool takes and the user did not ask for, are left out (guidelines 6.4).
 */
export function chatgptReply<T>(tool: string, reply: T): T {
  const words = (text: string): string => {
    let out = text;
    for (const mark of ['✅ ', '❌ ', '⏳ ', '⚠️ ']) if (out.startsWith(`${mark}execute_action`)) out = mark + tool + out.slice(mark.length + 'execute_action'.length);
    for (const [from, to] of REPLY_WORDS) out = out.split(from).join(to);
    return out;
  };
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') {
      if (value === 'execute_action') return tool;
      // The structured result travels a second time as a JSON text block.
      if (value.startsWith('{')) {
        try { return JSON.stringify(walk(JSON.parse(value))); } catch { /* shortened JSON or plain text */ }
      }
      return words(value);
    }
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k]) => !INTERNAL_FIELDS.has(k)).map(([k, v]) => [k, walk(v)]));
    return value;
  };
  return walk(reply) as T;
}

/** Runs no Levea action: server.ts copies the files itself. */
export const UPLOAD_TOOL = 'upload_attached_files';

export const CHATGPT_INSTRUCTIONS =
  'Levea is a cloud video editor. A project holds a timeline of layers; every edit is saved as a version that undo or restore_version brings back. '
  + 'import_video creates a project from a video, attached or at a URL, and returns its id; pass that project_id to the editing tools. upload_attached_files gives a URL for each further file attached to the chat. timeline_view lists the layer ids the editing tools take. '
  + 'render_preview shows frames of the current edit, verify_edit checks it, and export_video renders the file. '
  + 'Replies may name an action in capitals, such as TRIM_LAYER: that is the tool of the same name in lower case. '
  + 'A reply with status "running" is followed with check_task_status, and an export job with check_job_status.';

/** The surface's tools. `defaults` are the default surface's, `filesProp` its chat-attachment field. */
export function chatgptTools(defaults: readonly LeveaTool[], filesProp: Schema): LeveaTool[] {
  const tool = (name: string, hints: Hints, description: string, inputSchema: Schema): LeveaTool =>
    ({ name, title: hints.title, description, inputSchema: inputSchema as LeveaTool['inputSchema'], annotations: { ...hints } });
  const own = [
    {
      ...tool('import_video', add('Import video', true),
        'Create a project from a video attached to the chat or at a public URL. Returns the project id and a map of the footage: length, transcript with times, pauses and shot changes.',
        obj({
          video_url: str('Public URL of the video.'),
          files: { ...filesProp, description: 'Files attached to the chat. The first video starts the project; the rest are added to its media.' },
          assets: list('More files to add to the project\'s media.', obj({ url: str('URL of the file.'), type: str('Kind of file.', ['video', 'image', 'audio']), mimeType: str('MIME type.') }, ['url'])),
          new_project: bool('Create another project when this video already has one.'),
        })),
      _meta: { 'openai/fileParams': ['files'] },
    },
    {
      ...tool(UPLOAD_TOOL, add('Upload attached files', true),
        'Copy files attached to the chat into Levea storage. Returns a URL for each file, which create_layer, split_screen or import_video takes.',
        obj({ files: { ...filesProp, description: 'Files attached to the chat.' } }, ['files'])),
      _meta: { 'openai/fileParams': ['files'] },
    },
    tool('source_map', read('Read source footage'),
      'Read a project\'s source footage: length, transcript with times, loudness, pauses, speaker turns and shot changes.',
      obj({ project_id: PROJECT_ID }, ['project_id'])),
  ];
  const actions = Object.entries(ACTION_TOOLS).map(([name, t]) =>
    tool(name, t.hints, t.description, obj({ project_id: PROJECT_ID, ...t.props }, ['project_id', ...(t.required ?? [])])));
  const shared = SHARED_TOOLS.map((name) => {
    const base = defaults.find((t) => t.name === name);
    const spec = KEPT_TOOLS[name];
    if (!base || !spec) throw new Error(`ChatGPT surface names unknown tool "${name}"`);
    const stated = STATED_FIELDS[name];
    const properties = Object.fromEntries(Object.entries(base.inputSchema.properties ?? {}).filter(([k]) => !spec.omit?.includes(k)));
    const listed = tool(name, { destructiveHint: false, ...spec.annotations }, spec.description,
      { ...base.inputSchema, properties: { ...properties, ...stated?.props }, ...(stated ? { required: [...stated.required] } : {}), additionalProperties: false });
    return name === FRAME_CARD_TOOL ? { ...listed, _meta: { ...FRAME_CARD_TOOL_META } } : listed;
  });
  return [...own, ...actions, ...shared];
}

/** The default-surface call a tool makes. Throws on an undeclared or missing field, before anything is sent. */
export function toChatgptCall(tool: LeveaTool, a: Args): { name: string; args: Args } {
  const { name } = tool;
  const declared = Object.keys(tool.inputSchema.properties ?? {});
  const unknown = Object.keys(a).filter((k) => !declared.includes(k));
  if (unknown.length > 0) throw new Error(`${name} has no field ${unknown.map((k) => `\`${k}\``).join(', ')}. Its fields: ${declared.join(', ')}.`);
  for (const key of (tool.inputSchema.required as readonly string[] | undefined) ?? []) {
    if (a[key] === undefined || a[key] === null || a[key] === '') throw new Error(`\`${key}\` is required for ${name}.`);
  }
  if (name === 'import_video') {
    if (!a.video_url && !(Array.isArray(a.files) && a.files.length > 0)) throw new Error('import_video needs `video_url` or an attached file.');
    return { name: 'execute_action', args: { ...a, action: 'source_map', action_params: {} } };
  }
  const own = ACTION_TOOLS[name];
  if (!own) return { name, args: a };
  const { project_id, ...params } = a;
  return { name: 'execute_action', args: { project_id, action: own.action, action_params: params } };
}
