# Changelog — levea-mcp-server

## Unreleased

### Coming with the next hosted release (not live yet)
- An edit's reply will also carry the timeline as it now stands (`timelineNow`) and before/after totals (`timeline_delta`: length, size, layers, picture segments, audio, captions, text). Until then use `timeline_view`.

### Docs say what the server returns
- The agent guide, README and skills describe `render_check`, which every edit that changes the video returns, and `EXPORT_DEFECTS_FOUND`.
- Names that never existed are gone or corrected: seven title templates, and parameters for the matte choker, spill, light wrap, camera depth of field, text animators and merge paths. No tool changed.

## 0.8.22

### ChatGPT shows the preview frames
- On the ChatGPT surface, `render_preview` opens a card with the rendered frames and their times. ChatGPT shows no image a tool returns, so the user saw only text before.
- The other surfaces are unchanged.

## 0.8.21

### A surface with one tool per operation, for the ChatGPT / Codex directory
- `LeveaClientConfig.surface: 'chatgpt'` (hosted servers) serves each edit as its own tool (`trim_layer`, `generate_captions`, `vertical_reframe`, `export_video`, …) with its own closed input. `execute_action`, `execute_batch`, `search_tools`, `get_action_schema`, the playbooks and the custom shader tools are not there: OpenAI's plugin guidelines do not accept an action search with a generic executor. A field a tool does not declare is refused before anything is sent.
- `import_video` takes a URL or files attached to the chat; `upload_attached_files` returns a URL for each further attached file.
- Every tool states all three hints, and account and trace ids are left out of replies.
- The default and editing surfaces are unchanged.

## 0.8.20

### Every refused call says why in a typed code
- A call the API refused (a file you do not own, no active subscription), a server or network failure, a missing or refused key and a missing argument now carry `success: false` and `failureCode` in the structured result (`FILE_NOT_OWNED`, `NETWORK_ERROR`, `API_KEY_REJECTED`, `INVALID_PARAMS`, …). Before, the API's own code was dropped and only the sentence was left. The text is unchanged.

## 0.8.19

### The editing-only surface has the default surface's features
- `LeveaClientConfig.surface: 'editing'` serves 33 tools instead of 20: brand kits, saved caption styles and custom effects are now included. Playbook tools stay out, and so do `execute_action` / `execute_batch`, whose work is done by `read_project`, `edit_timeline` and `export_video`.
- `export_video` takes `action`, so subtitles, project files, platform presets and Lottie can be exported there; before, it only rendered a video. `edit_timeline` takes `confirm_destructive` for `delete_variant`.
- The default surface is unchanged.

## 0.8.18

### PowerPoint and PDF files attached in the chat
- `files` (`execute_action`, `execute_batch`) takes a .pptx or PDF deck. It was described as video, audio and image only, so ChatGPT fell back to an upload link it cannot use, and a deck sent anyway was taken for a video.
- An attached deck fills the `slides_url` of the call's `IMPORT_SLIDES` steps that have no web link, and comes back in `attached_files.continue_with.slides_urls`.

### An editing-only surface for hosts that do not accept AI media generation
- `LeveaClientConfig.surface: 'editing'` (hosted servers) serves 20 tools instead of the default list: reading, editing and exporting are separate tools (`read_project`, `edit_timeline`, `export_video`), `import_video` creates a project, and the playbook, brand kit and ShaderFX tools are left out. Every request carries `X-Levea-Surface: editing`, and the Levea API refuses actions that generate images, video or audio with an AI model. The default surface is unchanged.

### Caption discovery
- `list_caption_templates` defaults to primary. Pass `collection` set to `legacy` or `saved` to browse those separately. Saved templates accept an optional `project_id`.

## 0.8.17

### Status checks wait longer, so agents ask less often
- `check_job_status` waits by default (`wait: false` answers at once), and a waiting check holds up to 45 s instead of 25 s, under Codex's 60 s tool limit. Status checks were 43% of one client's calls.

### `initialize` instructions: 4,809 → about 1,750 characters
- Claude Code cuts instructions at 4,096 characters (2,048 in older versions) and Codex asks for the essentials in the first 512, so agents lost the end of ours. The first 512 characters now say what Levea is for and name the whole loop; the rest is the preview checks, the user's files, the brief and how saving works. What was dropped is in the tools' own descriptions, the agent guide and `search_tools {}`. No tool name or parameter changed.

### The agent guide and instructions say what a good result looks like
- The guide described the calls but not what to look for in a preview, so an agent could follow it and still deliver text over a face, captions on top of the source's own, or a leftover copy of a clip. It now has a nine-step loop, a checklist with the fix for each fault, and a finish line (`deliveryVerdict.readiness: production_ready`).
- The `initialize` instructions carry the same loop and checklist, first, because some clients cut long instructions short. The rest was trimmed, so the total stayed the same length. No tool name or parameter changed.

### The user's own files come first
- An agent whose user attached several new clips sent none of them, found older clips with `list_assets` and edited those without saying so. Nothing told it otherwise. The `initialize` instructions now say, before the brief: get every attached or named local file into Levea before the first edit (`files` when the host provides download URLs, otherwise `asset_upload_url` from disk, several at once with its `files`, then confirm), compare the count with what the user gave and name any missing file, and never use older library assets instead unless the user agrees.
- The descriptions of `files` (`execute_action`, `execute_batch`), `asset_upload_url` and `list_assets` say the same for their part. No tool name or parameter changed.

### Many files at once: `asset_upload_url` takes `files` and `confirm`
- `asset_upload_url { files: [{ fileName, fileSize?, contentType?, fileType? }] }` (1 to 100) returns one entry per file in `uploads`, in order; a file without a link is named with its reason. `{ action: "confirm", fileUrls }` (up to 100) says how many arrived and which are missing. One file and the multipart steps work as before.
- Needs the matching Levea backend. An older one is answered with a typed error (`BULK_UPLOAD_UNSUPPORTED`, `UPLOAD_CONFIRM_UNSUPPORTED`) that says to request links one by one, never with a success.

### Attached files (`files` on `execute_action` / `execute_batch`) are copied 5 at a time
- They were copied one after another. The order is still the user's: the first video in the list seeds the project, whatever finished first. Progress reads "copied N of M".
- The result has `attached_files { expected, copied, failed, remaining, continue_with }`, and names every file that was not copied. Before, a failed copy was passed on as the host's link with only a progress note, and a refused link did not say which file it was.
- Copying may use half of the call's deadline (`LEVEA_REQUEST_TIMEOUT_MS`); the edit gets the rest. With files left, the edit does not run (`ATTACHMENTS_INCOMPLETE`) and the answer says how to carry on. If not even one file finished, Levea is given the original links.
- Downloads without a size are held in memory: all of them together now stay within 1 GB per process (`LEVEA_IMPORT_BUFFER_BYTES`), where it was 1 GB each.

## 0.8.16

### Docs: current counts
- The README, submission docs and skills say 210+ actions (214 callable), 200+ craft skills and 80 title-card templates. The tools and their schemas are the same as in 0.8.15.

## 0.8.15

### `execute_action` / `execute_batch` declare `approved_quote`
- With the matching Levea backend (live since 2026-12-23), a `dry_run` whose steps use AI generations returns `generation_quote { id, generations, steps, remaining_this_month, covered }`. Show it to the user, then send the real call with `approved_quote: "<id>"`: it runs only while its generation steps are the ones quoted, else it is refused with `GENERATION_QUOTE_CHANGED` and nothing runs.
- `approved_quote` (string, optional) is now in both tools' input schemas, and the `dry_run` description says what a dry run does. Snapshot diff: `surface/default/execute_action.json`, `surface/default/execute_batch.json`, their schema hashes in `surface/index.json`, and `manifest.json`.

### Removed: the ChatGPT Custom GPT kit
- `chatgpt/`, `LEVEA_CHATGPT_ACTION_SPEC.json`, `contract/edit-contract.json` and `scripts/sync-contract.mjs` are gone. The kit's one action called `autonomous_edit`, which was removed, so it could no longer edit. ChatGPT users connect through the ChatGPT app (`chatgpt-plugin/`). No MCP tool changed.

### Docs: Levea is in the Perplexity plugin marketplace
- The READMEs, `llms.txt`, `llms-full.txt` and the skills list Perplexity as a client and link the listing (https://www.perplexity.ai/plugins/connectors/levea). No tool changed.

### `execute_action` / `execute_batch` declare `preview`
- With the matching Levea backend (live since 2026-12-23), Levea checks the render after every call that changes the scene and reports `render_check { status: ok | broken | unavailable, frames, findings }` (backend editor #3062); `preview: false` on the call skips it. The input schemas did not declare `preview`, so clients that validate tool inputs against the schema dropped it and the opt-out never reached Levea.
- `preview` (boolean, default true) is now in both tools' input schemas. Snapshot diff: `surface/default/execute_action.json`, `surface/default/execute_batch.json`, their schema hashes in `surface/index.json`, and `manifest.json`.

### A direct call past this call's own deadline is still running, not "request was aborted"
- When Levea had not answered a direct call (`execute_action`, `execute_batch`, `render_preview`, …) by the end of this call's own deadline (`LEVEA_REQUEST_TIMEOUT_MS`; 52 s on the hosted endpoint), the call failed with "The request was aborted", though it kept running on Levea and often committed. Prod 2026-12-15: a `STYLE_CAPTIONS` and an `EXPORT_VIDEO` on a 25-minute project.
- It now answers an in-progress result (`type: "still_running"`, `status: "running"`, `failureCode: "STILL_RUNNING"`, `waitedSec`, not `isError`) whose first line says to resend the identical call. An identical resend returns the running call, or the finished call's result, and never applies it twice. A replay of a finished call whose answer never reached the client needs the matching Levea backend (editor, "an answer that never reached its caller is replayed").
- No tool name, description or schema changed.

### `initialize` instructions: the brief is one short checklist with defaults
- The brief-first rule now has a fixed shape so users get one quick list, not a flood of questions: the agent first reads what the user attached (and never asks for it), then sends at most 4 lines, each pre-filled with a default the user can accept with "ok": (1) from scratch or from their material, (2) script / characters / voiceover / music-OST / B-roll / motion graphics / on-screen text / captions — the ones the video needs — each "yours" or "I'll make it", (3) platform and length, (4) type, mood, narration language and voice / accent. Answered lines are left out; it asks once, with no follow-ups, and lists the defaults it used.
- No tool name, description or schema changed; the snapshot diff is `surface/index.json` (instructions hash and text).

## 0.8.14

### `initialize` instructions: brief first, and a named platform is the format
- The `initialize` instructions now open with a brief-first rule. Before the first edit, the agent settles in one short message only what the user has not said, each item with a default: format, length, narration language and voice / accent, mood, type (cinematic, documentary, educational / informational, promo) and any reference image or video. It never asks the user for resolution, frame rate, bitrate or safe area. A named platform ("make a reel") is the format: the agent sets it first with `CONFIGURE_CANVAS { platform }` (needs the matching Levea backend: `platform` on `CONFIGURE_CANVAS`) and passes `brief` so `EXPORT_VIDEO` is held while the reel's 9:16 frame is unmet. Seen on the hosted endpoint (ChatGPT, 2026-12-19): a reel request was configured 1920x1080 and exported landscape, and agents asked users for technical specs instead of the creative brief.
- No tool name, description or schema changed; the snapshot diff is `surface/index.json` (instructions hash and text).

### `asset_upload_url`: files of any size (multipart uploads over 5 GB)
- New params: `fileSize` (the file's exact size in bytes), `action` (`create` default, `sign_parts`, `list_parts`, `complete`, `abort`), `uploadId`, `key`, `partNumbers`, `parts`. `fileName` is required only to start an upload (`required` is now empty in the schema; the tool still refuses a start without it).
- Up to 5 GB the answer is unchanged: one signed PUT (`uploadType: "signed_put"`). Over 5 GB (any size up to the storage's 5 TiB ceiling) the backend answers with a multipart plan instead of `UPLOAD_REQUIRES_MULTIPART`: `{ uploadType: "s3_multipart", uploadId, key, fileUrl, partSize, partCount, parts: [{ partNumber, url, offset, length }], expiresInSec, signMore?, complete, abort, instructions }`. Parts are 64 MiB up to 625 GiB, then the smallest whole-MiB size that keeps the file within 10,000 parts (525 MiB at 5 TiB). The first 100 part URLs come with the plan; `{ action: "sign_parts", uploadId, key, fileSize, partNumbers? }` signs more (without `partNumbers`, the next parts storage does not hold yet). `{ action: "complete", uploadId, key, fileSize, parts: [{ partNumber, etag }] }` finishes it after checking every part against storage (`MULTIPART_PARTS_MISMATCH` otherwise); `list_parts` shows what storage holds (resume), `abort` drops the upload. Then pass `fileUrl` as `video_url` / `assets[].url` as before.
- The text copy of a multipart plan keeps every part URL whole, so a client that reads only text can upload every part.
- The OpenClaw plugin (`index.ts`) and the Hermes plugin (`levea_asset_upload_url`) take and forward the same params.
- Needs the matching Levea backend (editor #3017, "uncapped source size"); an older backend ignores the new params and still answers `UPLOAD_REQUIRES_MULTIPART` over 5 GB.

## 0.8.13

### Removed: `run_script` (never published) and new call params on the direct tools
- `run_script` and its scripting surface (added on main in #101, never published to npm) are removed (#104), matching the hosted backend (editor#2983): every script lowered into canonical actions `execute_batch` already takes.
- `execute_action` / `execute_batch` declare the call-level params the server already accepted but the schemas did not list: `brand_kit_id` (edit under a brand kit: it fills only style params a step leaves unset; the reply's `brandKit` lists what it applied and what it kept as you set it), `brief` (the brief checklist; `VERIFY_EDIT` depth "program" judges the rendered program against it), `preview_timestamps`, `preview_region`, `style_package`.

### Removed: autonomous mode (agents always use the direct tools)
- Owner decision (2026-12-19): agents edit with the direct tools only. Removed the four autonomous tools, `autonomous_edit`, `autonomous_edit_streaming`, `queue_edit` and `get_active_task`, and the `LEVEA_ENABLE_AUTONOMOUS` variable that listed them (the `.mcpb` "Enable autonomous mode" setting and the MCP Registry `server.json` variable are gone too). Setting the variable no longer changes anything. The hosted endpoint has not offered these tools since 2026-12-16.
- A client that still calls one of the four gets a tool error (`isError`, nothing sent to the backend) that names the direct-tool loop instead of "unknown tool": `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`; a direct call still running is followed with `check_task_status { task_id: "dc_…" }`. New exports: `REMOVED_AUTONOMOUS_TOOL_NAMES`, `DIRECT_TOOL_PATH`, `removedAutonomousToolMessage`.
- One wording everywhere: the tool descriptions that used to name the autonomous tools (`check_task_status`, `apply_caption_template`, `list_brand_kits`, `asset_upload_url`, `save_skill`) always read as the default list did (no tool description or schema changed for hosted / default clients), and the `initialize` instructions describe only the direct tools.
- API: `listedTools()` takes no argument and returns every tool; `mcpInstructions(firstStep?)` lost its `autonomous` argument; `AUTONOMOUS_FLAG`, `AUTONOMOUS_TOOL_NAMES`, `autonomousEnabled` and `autonomousOffMessage` are removed. The client functions `execute`, `executeStreaming`, `queueEdit` and `getActiveTask` (and `LEVEA_STREAM_TIMEOUT_MS`) are removed. The `files` field (chat-attached files) stays on `execute_action` / `execute_batch`.
- The package no longer builds or ships `editContract` (the edit request contract): it was the input of the removed tools. `contract/edit-contract.json` now feeds only the ChatGPT GPT Action kit (`chatgpt/`), which has no direct-tool operation yet.
- Snapshot: `mcp-server/surface/` has one mode (`default/`); `index.json` lists the removed names as `removedToolNames`. The skills, READMEs, `llms.txt` / `llms-full.txt`, the OpenClaw plugin and the Hermes plugin describe and offer the direct tools only.

## 0.8.12
- New edit field `reference_text` on `autonomous_edit`, `autonomous_edit_streaming` and `queue_edit` (and the ChatGPT / Hermes / OpenClaw copies of the contract): the script, notes, outline or document text the user gave for the video, in full and as written. Levea cannot see the calling agent's conversation, so a brief such as "use the previously supplied Hindi script" used to reach it without the script. The tool descriptions and the `initialize` instructions now tell the caller to send that text here. Up to 50,000 characters; a longer text is refused (`REFERENCE_TEXT_TOO_LONG`), never cut. A brief that refers to material that did not arrive is reported in the result's `qualityNotes` (`referenced_material_missing`) and nothing is invented in its place (needs the matching Levea backend).
- `search_tools` without arguments returns a compact overview (action categories with examples, how to search, the fastest call pattern, the playbook's recipes by title, including an educational / explainer video from a script) instead of every action and the whole playbook; new `full: true` returns everything at once (backend side). Its description says so.
- Tool titles: `execute_batch` is "Edit video (step by step)", `execute_action` "Edit video (one action)", `search_tools` "Find editing tools and recipes"; `autonomous_edit` / `autonomous_edit_streaming` / `queue_edit` are "Hand off a full edit to Levea's agent" (live progress / queued), so a connector UI that shows titles reads the direct tools as the way to edit.
- Hosted servers can put a first step in the `initialize` instructions: `handleLeveaMcpHttpRequest(req, res, body, { …, firstStep })` (`LeveaClientConfig.firstStep`) adds the host's line right after the loop, so an agent whose user has no video yet reads what to call before its first tool call (prod, Dec 2026: 11 of 13 new users' agents ran `initialize` + `tools/list` and never called a tool, so `first_result` on discovery answers never reached them). The host owns the line and its sample video URL; without `firstStep` (the stdio binary, or a hosted server that sends none) the instructions are unchanged.

## Server-side (hosted) changes, 2026-12-24 to 2026-12-29

These reach every client without a package update.

- `IMPORT_SLIDES` turns a PowerPoint, PDF or Google Slides deck into a video.
- `EXPORT_VIDEO` holds a video that would come out broken (`EXPORT_DEFECTS_FOUND`) and names the fix; `accept_defects` exports anyway.
- `BEAT_EFFECT`: `text_behind_person`, `freeze_cutout`, `slow_to_drop`, `change_on_hit`.
- `FREEZE_FRAME` can insert a pause and then carry on with the clip.
- Up to 100 uploads per request, confirmed in one call, and an `uploadPage` link the user can open to add files. `source_map` says how many of the sources are ready.
- Every direct call that fails gives a typed reason. A call that puts text over a face says so in its reply.
- Generated speech uses natural voices by default. Ten podcast-clip caption styles. A steadier camera in `VERTICAL_REFRAME`.
- Shorter `search_tools` and `get_action_schema` replies.

## Server-side (hosted) changes, 2026-12-07 to 2026-12-23

These changes are in the Levea backend that the hosted endpoint and every version of this package call. No package update is needed. Editor PR numbers are in parentheses (repository brajendrak00068/editor). "Live" means on the hosted endpoint as of 2026-12-15; "next hosted release" means merged in the editor repo and not yet on the hosted endpoint.

### Live as of 2026-12-23: direct calls and delivery
- **Render check** (#3062). After an `execute_action` / `execute_batch` that commits a changed scene, the reply carries `render_check { status: ok | broken | unavailable, frames, findings }` from up to 6 small frames. It reports and never blocks or rewrites. Dry runs, read-only calls and exports are not checked.
- **Generation quote** (#3135). A `dry_run` whose steps use AI generations returns `generation_quote { id, generations, steps, remaining_this_month, covered }`. A call sent with `approved_quote: "<id>"` runs only while its generation steps are the ones quoted; otherwise it is refused with `GENERATION_QUOTE_CHANGED`. The `approved_quote` input is declared from 0.8.15.
- **Export check** (#3066). `EXPORT_VIDEO` does not hand out a file with decode errors, a wrong length, missing streams, or black, frozen or silent stretches the render caused: `EXPORT_FAILED_DELIVERY_VERIFICATION` names the stretch and the fix. The scene's own fades, stills and gaps are delivered.
- **Short download links** (#3033, #3097). Finished exports come back as short links that expire after 30 days, are renewed when the export is fetched again, and can be revoked.
- **Platform sets the frame.** `CONFIGURE_CANVAS { platform }` takes `reels`, `shorts`, `tiktok`, `youtube`, `square` or `instagram_portrait`. A width, height or aspect ratio of another shape is refused (`CANVAS_PLATFORM_SHAPE_CONFLICT`).
- **Brand kits** (#2987). `brand_kit_id` on `execute_action` / `execute_batch` fills only the style params a step leaves unset.
- **Uploads over 5 GB** (#3010, #3017). `asset_upload_url` answers with a multipart plan.

### Live as of 2026-12-23: captions, motion and titles
- **Primary caption collection** (#3117). A caption step that names no template gets one of 34 redesigned templates, chosen from the footage and the brief. Older templates stay available by name.
- **Motion** (#3079, #3086, #3103, #3114, #3115). Motion blur on moving layers, letters, masks and transitions; `expressions` read other layers, parents and effects; `PUPPET_PINS` bends a layer's picture through a mesh; echo draws the layer's real earlier or later instants; text eases smoothly unless you chose the easing.
- **Titles.** `TITLE_CARD { position: "negative_space" }` places a card in the free room beside the measured subject, or refuses with the reason. A title with `occlusion: "behind_subject"` and no position is sized and placed around the head.
- **Stage reel** (#3000, #3005, #3020, #3025). `composition: "footage_film"` with `mg_style: "stage_reel"`: the speaker below, a designed stage above.
- **`VERIFY_EDIT`** (#2991). Reports titles and on-screen text shown too briefly to read.

### Live: the tool surface and direct calls
- **Direct-mode contract** (#2776). A direct call (`execute_action` / `execute_batch`) does what it asked or fails with a typed reason. After each step the server records which fields the caller set on a layer: its placement, its edges (timeline in / out, source window) and the keyframe tracks it wrote. The automatic passes (end-of-batch finishing, pre-export finishing, the export polish) report a problem with one of those fields instead of rewriting it. The `EXPORT_VIDEO` polish lists them in `polish.kept_for_caller` (code `CALLER_SET_KEPT`, what it would have changed, and the call that would fix it). A pass that must still change one to keep the output valid (a canvas clamp, a sub-frame gap) lists it in `finishingApplied[].callerSetChanged`. A layer that only moved because of a ripple is not marked. Autonomous edits are unchanged.
- **Sub-element references** (#2826). Step params can name parts of the edit: `@track:<id | name | V2 | A1 | C1>`, `@marker:<id | label>[±seconds]`, `@word:"phrase"#N` (the N-th time the phrase is spoken), `@caption_word:<group or cue>#<N | word id>[.start | .end | .mid]`, `@kf:<layer>.<property>[<index> | <seconds>s]` and `@mask:<layer>[<m>]`. Each resolves to what the param takes: an id for `*_id`, a list for `*_ids`, an index for `index`, the word for `*_word`, otherwise a time. A keyframe reference also fills `layer_id` and `property` when the step leaves them out. Failures are typed: `REFERENCE_UNRESOLVED`, or `REFERENCE_AMBIGUOUS` with `candidates`. Single mask vertices cannot be referenced yet.
- **Smaller action schemas** (#2793). `get_action_schema` and `search_tools` list the required params, the core layer properties and the action's own params first, and count the rest per category. New arguments: `params_for_category`, `params_for_fx: "<fx_type>"` (an effect's own params) and `params_for_template: "<template>"` (`TITLE_CARD`). This package passes them through to the backend; its `get_action_schema` input schema does not list them yet. Nothing that was accepted before is refused; `detail: "full"` and `params: [...]` still return everything.
- **Clip references in every action** (#2777). `clip_N`, `video_N`, `second_clip` and `@last_video` resolve the same way in every layer param, nested lists included. Keyframes written as `{ t, v }` are accepted.
- **Time budgets and honest progress** (#2774). Each action has a time-budget class. A model-driven read that runs past its budget (`PLAN_EDITORIAL_CUT`, `DETECT_HIGHLIGHTS`) fails with `STEP_TIMEOUT` and `metadata.budgetExceeded`, whose `next` says what to try. Exports, generation and slow-motion bakes are never cut by a budget. Direct-call receipts carry `currentStepBudget` and `currentStepEta`; once a step is past its estimate, no ETA is given. A queued edit's percent moves only with the run's own progress.
- **Brief checklist** (#2603). The backend accepts the user's brief as `brief` on direct calls (`source_map`, `timeline_view`, `execute_batch`; the REST API `/v1/execute`; the MCP tool schemas of this package do not list it yet). Every reply then carries `briefChecklist { satisfied, unmet, allSatisfied }`, and `EXPORT_VIDEO` is held with `BRIEF_REQUIREMENTS_UNMET` until each item is on the timeline (or `allow_incomplete_brief: true`). When a batch fails after paid generation steps succeeded, the steps before the failure are kept (`partial: true`, `stoppedAtStepIndex`). A call made while another direct call is still running on the project says so (`activeCall`).
- **Uploads and assets** (#2605). `asset_upload_url` replies also carry `proxyUploadUrl` on the Levea API host: a client whose sandbox cannot reach the storage host PUTs the bytes there. `list_assets` returns compact entries. The REST API also takes inline `contentBase64` on an upload and `query` / `limit` / `offset` on the asset list; this package does not forward those yet.
- **Quota** (#2754). On count-based plans only an export uses edit quota; edits, previews and ingest keep working after it is used up, and re-exporting a project already charged that month is free. Render-minute plans still spend minutes on every export. `IMPORT_MEDIA`, `IMPORT_VIDEO`, `ADD_MEDIA` and `ADD_VIDEO_LAYER` run `REGISTER_REMOTE_ASSET`.

### Live: export, interchange and colour
- **NLE and subtitle files** (#2805, #2819). `EXPORT_INTERCHANGE { format }` writes `fcpxml` (FCPXML 1.10 for Final Cut Pro and DaVinci Resolve), `premiere_xml`, `otio` (OpenTimelineIO, one track per overlap level) or `edl` (CMX3600), with drop-frame timecode at 29.97 / 59.94, speed, dissolves and markers, and returns `outputs.loss_report`. `aaf` is refused with `AAF_ADAPTER_UNAVAILABLE`. `EXPORT_SUBTITLES { format }` writes `srt`, `vtt`, `ass`, `scc` (broadcast closed captions in CEA-608) or `ttml` (IMSC1). `IMPORT_INTERCHANGE` reads those project files back as layers and markers; `IMPORT_SRT` also reads TTML and SCC. Markers (`ADD_MARKER`) and chapters are written into every interchange format; chapters also become MP4 chapters.
- **Delivery formats** (#2711, #2751, #2775). `EXPORT_VIDEO` takes `codec: prores_proxy | prores_lt | prores_422 | prores_422_hq | prores_4444 | prores_4444_xq` (`format: "mov"`), `format: "gif"` (a real animated GIF), `format: "exr_sequence"` (linear-light OpenEXR, premultiplied alpha) and keeps alpha through post effects (`alpha`, `transparent_background`). ProRes is written at Apple's data rates with 24-bit PCM audio. An impossible combination is refused with `EXPORT_DELIVERY_UNSUPPORTED`, naming one that works.
- **Lottie** (#2712, #2724, #2730). `EXPORT_LOTTIE` writes the timeline's vector layers as Bodymovin JSON or `.lottie`; `IMPORT_LOTTIE` turns a Lottie file into editable layers in one group. Both return `outputs.unconverted` (what did not convert, and why).
- **Ultra smooth export** (#2676). `EXPORT_VIDEO { frame_rate_mode: "ultra_smooth" }` exports at 50 / 59.94 / 60 fps and interpolates 24 / 25 / 30 fps footage (learned frame interpolation, with the renderer's optical flow as fallback; never across a shot cut). It is slower than the default and opt-in; the default keeps footage at its own frames.
- **Camera log and broadcast-safe delivery** (#2823). `COLOR_SPACE_TRANSFORM { layer_id, input_color_profile }` names how a clip was recorded (Sony S-Log3, ARRI LogC3 / LogC4, Panasonic V-Log, Canon Log 3, Apple Log, or a Rec.709 / sRGB / Rec.2020 / PQ / HLG tag); the export decodes it into the working space before any grade (`CST` is an alias). `EXPORT_VIDEO { broadcast_safe: true }` legalizes luma and chroma at the encode, and the delivery check fails a file with more than 1 % of a frame out of legal range (`out_of_legal_range`). `LEGAL_LEVELS` / `BROADCAST_SAFE` are aliases of it. The browser preview does not convert log footage yet.
- **Timecode** (#2805, #2820). `BURN_IN_TIMECODE` draws a record or source SMPTE timecode window of any length; the renderer formats each frame, drop-frame at 29.97 / 59.94.

### Live: VFX, motion and captions
- **Object removal and rotoscoping** (#2822). `REMOVE_OBJECT { layer_id, target | box | point }` tracks an object through a window and fills the background behind it (`fill_method: object | surface | edge_blend`). Each filled piece is measured against its source; a fill that fails the check, a lost or unstable track, or an object too large for the fill is refused with a typed code (`OBJECT_NOT_FOUND`, `OBJECT_MASK_LOST`, `OBJECT_TOO_LARGE`, `OBJECT_REMOVAL_QUALITY_FAILED`, …), and the original media stays the media of record. A `target` given in words needs the object detector on the server; a `box` or `point` seed does not. `ROTO_OBJECT` makes a tracked matte of one object and applies `effect: cutout | color_isolate | glow | outline | matte`.
- **Keyframed mask paths** (#2820). `mask_shape_path` and a `masks[]` entry's `path` take an After Effects-style path or a keyframe track of paths; keys with different vertex counts morph.
- **Path keyframes and character animators** (#2706, #2709). A shape layer's `shape_path` (vertices and tangents) can be keyframed and morphs between keys; a text range selector with `scope: "layer"` sweeps across every character of a title in reading order.
- **More GPU effects** (#2713, #2799, #2807, #2810, #2812, #2813, #2814). New families: colour and pixel operations with natural-spline Curves, generators and noise, distort and warp, stylize and blur, shatter / card / 3D sprite simulations, particles, time, 3D-channel and environment effects, and edge effects. `search_tools { catalog: "vfx", query }` lists each one with its `fx_type` and params; `get_action_schema { action: "APPLY_VFX", params_for_fx }` returns one effect's params.
- **Motion physics** (#2678, #2681, #2699, #2701). New layer properties `motion_stretch` / `motion_stretch_max` (velocity squash and stretch) and `kinetic_physics: drop_stack | scatter_settle` (words or letters that fall and settle as rigid bodies). Render preparation slows a keyframed move of readable text that is too fast to read inside its read window. Springs, wiggle and bounce follow physical time.
- **Caption motion** (#2679, #2820). A caption template's active-word pop can overshoot and settle (`emphasis.overshoot`, used by `ae-stack-blur`), and a caption's highlight box, underline and strikethrough follow their word when its letters move.

### Live: reels and rhythm
- **Reel style library** (#2816). A craft skill, `reel-styles` (`search_skills { query: "reel styles" }` → `load_skill`), with measured short-form reel styles, each with a shot list, its measured numbers, an ordered direct-tool recipe and its limits.
- **Reel layouts in one call** (#2808). `SPLIT_SCREEN` takes `appear_times` (tiles arriving on beats) and `tile_exits`. `GENERATE_SLIDESHOW` takes `style: "sticker_collage"` (pictures pop in and build a tilted collage) and `style: "nested_zoom"` (each photo hides in the one before and the camera zooms through; `land_times`, `hide_at`). Bind the times to `DETECT_BEATS` `beat_times`.
- **Measured music beats and energy** (#2794). Ingest measures the beats of music in source footage and a per-second energy curve (loudness, onsets, motion). `source_map` shows them; `music_structure { scope: "source" }` reads the beat grid in source seconds.
- **Rhythm check** (#2796). `VERIFY_EDIT` at `depth: "measured"` reports the share of cuts on a beat against chance, downbeats, cut density and the median shot against a genre's measured pacing band (`outputs.craft_report.rhythm`). New `genre` param.

### Live as of 2026-12-17: compositing and delivery
- **Multi-object cut-outs.** `ROTO_SUBJECT { layer_id, objects }` tracks 1 to 8 objects (words, box or points) through up to 30 s of a clip as one cut-out or one per object, with an optional `background_src` behind them. `INSPECT_MATTES` (read-only) checks every cut-out in the scene.
- **Screen replacement.** `SCREEN_REPLACE { layer_id, screen_quad | screen_box, content_url | content_layer_id }` tracks a screen's corners and pins the content to it, optionally keeping reflections.
- **Pen write-on.** `PEN_WRITE_ON { text | svg_path }` writes text or draws a line drawing stroke by stroke.
- **HDR and ACES.** `EXPORT_VIDEO { color_space: bt2100_pq | bt2100_hlg | aces2065_1 }`. HDR uses H.265 10-bit or ProRes; ACES uses an OpenEXR sequence. HDR source footage is tone-mapped at decode, so its highlights above reference white are not carried.
- **Stems and M&E.** `EXPORT_VIDEO { deliver_stems, deliver_m_and_e }` adds WAV files beside the program, one per mix bus.

### Live as of 2026-12-17: reliability and speed
- **`reference_text`** (#2837). The backend half of 0.8.12's `reference_text`: the text reaches the edit, a brief that refers to material that never arrived is reported (`referenced_material_missing`), and `search_tools` without arguments returns the compact overview (`full: true` for everything).
- **Image generation for API-key and OAuth callers** (#2838). `GENERATE_IMAGE` from a hosted-MCP OAuth token or an API key failed with a 401 from Levea's own auth; it now works.
- **Large sources** (#2833, #2835, #2839). Analysis of a source too large for the perception cache (a multi-GB 4K original) runs on stand-ins: a window extract or proxy for picture, a lossless audio-only proxy for silence, beats and stems. Analysis an edit waits on runs first; `source_map` answers without cuts after 60 s ("cut detector still scanning") instead of timing out; a resumed run does not wait for analysis again; one transcription per source.
- **Honest results** (#2834, #2840, #2842). A generation that failed and was replaced by a stock stand-in fails its step instead of passing. A keyed presenter with nothing behind it is a finding (`keyed_without_backdrop`). An autonomous edit with a face cut off by the crop is not exported (`export_withheld`) when no repair fits. A portrait source seeded into a landscape canvas is fitted whole (`contain`), not cropped. `GENERATE_BROLL` cutaways queued together resolve their media in parallel. When the quality gate sends a cut back, the rendered frames are looked at in the same round, and a frame batch that runs long still returns frames across the whole request. Run progress moves with the run, and unmet brief items reach the result as `unmetRequirements`.
- **Dry runs execute** (#2829). `dry_run: true` runs the call on a copy of the scene and returns `scene_diff`, `createdLayerIds`, per-step postconditions and `would_enqueue` (steps that would call a model, start a job or deliver a file are held). Nothing is saved or charged.
- **Export speed** (#2845, #2846). A mix already within 1 LU of its loudness target is delivered without a second mastering pass, and layer audio decodes in the background so the render starts at once.
- **Long captioned timelines** (#2836, #2841). The whole-timeline text checks no longer stall the server on long caption tracks.

## 0.8.11
- Descriptions say "with rendered-frame previews" (MCP Registry: "with frame previews") instead of "verified on rendered frames": Levea checks frames for its own autonomous edits; an agent driving the direct tools checks them itself with `render_preview`. 0.8.10's Registry entry went out before its npm release and pointed at 0.8.9; 0.8.11 is the first release on both.

## 0.8.10
- The `initialize` instructions (both modes) say what `first_result` means: the hosted server adds it to `search_tools` (first page, no project), `list_projects` and `list_assets` when the user has no projects or assets yet, with a sample video (`sample_video_url`, `sample_video`) and `next_steps` (`source_map` direct, or `autonomous_edit` delegate, each with its arguments). The agent offers a first result from the sample with one of those steps, or asks for the user's own video.
- `first_result` reaches the agent whole: it was already passed through in `structuredContent`; the text copy of a large result (a digest for clients that read only text) now keeps it whole and first, so every next step's arguments survive digesting.
- Descriptions lead agent-first: "The video editor for AI agents — Claude, ChatGPT, Cursor, Codex and any MCP client get a real editor: cuts, captions, vertical reframes and exports, with rendered-frame previews." (`package.json`, `manifest.json`, README top lines; `server.json` carries a ≤ 100-character form, the MCP Registry limit).

## 0.8.9
- `check_job_status { wait: true }` waits at most 25 s (`LEVEA_STATUS_WAIT_MS`), the backend's own cap on a waiting status check. A job still running then answers with its status and percent and a "still running, call again" line (`stillRunning: true`); it used to poll for up to 600 s, past an MCP host's tool timeout. The export auto-wait inside a direct call keeps its own budget.
- `check_task_status` takes `detail` (`"compact"` | `"full"`) and sends it to the backend: `detail: "full"` returns a finished direct call's full reply (every step receipt) without running it again. The client used to drop it.
- Docs generated from the tool surface. `npm run surface:snapshot` dumps the built server's `tools/list` (default and with `LEVEA_ENABLE_AUTONOMOUS=1`, in process) to `mcp-server/surface/` (one JSON file per tool plus `index.json` with titles, annotations, description hashes and instructions). `npm run docs:generate` renders every tool table, tool list and tool count in the README files, `AGENTS.md`, `llms-install.md`, `llms-full.txt`, the Hermes docs and every `SKILL.md` from it, writes `llms.txt`, and syncs manifest versions and the `manifest.json` tool list. `npm run surface:changelog` prints the tool-surface diff against `main`.
- `test/surfaceDocs.test.mjs` fails when the snapshot is stale, a generated block or manifest drifts, a doc names a tool the server does not list (removed tools such as `update_layer` are in an alias map with their replacement), a tool count differs from the snapshot, or a doc puts a number on the caption template library. CI runs it on every pull request (`.github/workflows/docs-surface.yml`); `prepublishOnly` also checks the snapshot and generated docs.
- `manifest.json`: version 0.8.7 → 0.8.8; `_meta.tools` listed all 41 tools, now the 37 default ones like `tools`. `mcp-publish-sync.js` writes the default list too.
- Plugin manifests and docs that point at the hosted endpoint (Claude / Cursor plugin and marketplaces, ChatGPT app, Gemini extension, `server.json`, Hermes MCP registration) describe the direct tools first and autonomous mode as an opt-in of the local package, instead of prompt-first autonomous editing. `gemini-extension.json` (0.7.1) and `chatgpt-plugin/plugin.json` (0.7.3) carry the server version; the Claude plugin is 1.1.4.
- Caption template, VFX and installable-skill counts that had drifted (216 / 219 / 200+, 368) are gone from the docs; `list_caption_templates` and `search_tools { catalog }` return the current libraries. `AGENTS.md` is now contributor guidance; the calling-agent guidance is the generated Agent guide in `mcp-server/README.md` and `llms.txt`.

## 0.8.6
- Direct tools first: `tools/list` starts with `search_tools`, `get_action_schema`, `source_map`, `timeline_view`, `execute_action`, `execute_batch` and `render_preview`. With `LEVEA_ENABLE_AUTONOMOUS=1`, `autonomous_edit`, `autonomous_edit_streaming` and `queue_edit` come last.
- `autonomous_edit`, `autonomous_edit_streaming` and `queue_edit` are described as delegation for a caller that can't run its own look-and-fix loop (no longer "PRIMARY EDIT TOOL"); `execute_batch` is the primary edit tool for agents. The `initialize` instructions name the loop in both modes: `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`. No tool, schema or behaviour change; autonomous mode stays opt-in.
- Docs and skills updated for all 6 After Effects pillars: Motion Core (`hold`, `roving`, `continuous: true` `C1` tangents, `easy_ease`, `loop_in` / `loop_out` `cycle`/`pingpong`/`offset`/`continue`, always-on 180° shutter-integral motion blur, 60 fps default motion-design timeline), Optical-Flow `pixel_motion` retime & linear-sRGB mipmapped scaling, 3D Null parenting rigs (`type: "null"`), 3D scene lights (`point`/`spot`/`directional`/`ambient`) & physical 3D camera Depth of Field, Shape Layer Merge Paths & linear/radial gradients, stacked per-character 3D Text Animators & path text, two-stage Matte Choker, Light Wrap, AE Distort & Fractal Noise / Match Grain, and 10-bit HEVC (`bit_depth: 10`) / ProRes 4444 alpha `.mov` (`format: "mov"`) export.

## 0.8.5
- `requirePlanApproval`, `planDecision` and `editedPlan` are no longer in the `autonomous_edit` / `autonomous_edit_streaming` input schemas or the docs. The Levea backend stopped reading them on 2026-11-11 and never returns `awaiting_approval`, so they promised a pause that never happened. A call that still sends them works as before: the fields are dropped and the edit runs. To check a plan before it runs, send it to `execute_batch` with `dry_run: true`; every call is saved as a new version (`UNDO` / `restore_version`).
- `workingMemory` is described as what it is: the state of an earlier edit result, sent back unchanged to continue from that turn.
- Docs and skills no longer state exact tool / action counts.

## 0.8.4
- `save_caption_template`, `save_current_caption_template` and `save_skill` are annotated `destructiveHint: true`, and their descriptions say it: saving under a name (a skill: a slug) you already use replaces that item, and the earlier one is not kept. Clients that ask before a destructive call now ask before these.

## 0.8.3
- On a hosted (HTTP) server, calling one of the hidden autonomous tools says the tool is not offered there and that a connected client cannot turn it on, and names where it can: the local package with `LEVEA_ENABLE_AUTONOMOUS=1`. It used to tell the caller to set `LEVEA_ENABLE_AUTONOMOUS=1` in the server's environment, which a hosted client cannot do. The stdio server's message is unchanged.

## 0.8.2
- A 403 is reported with the server's own reason (no active subscription, a file you do not own, …). Only a 401 says the key is invalid or revoked; a 403 used to say that too, on a working key.
- The instructions and `execute_batch` say what the server requires: only `delete_variant` needs `confirm_destructive: true`. Deletes, clears and ripple edits run without it, because every call is saved as a new version (UNDO / restore_version / revert_steps bring it back).

## 0.8.1
- `source_map` and `timeline_view` are listed as tools of their own: 37 tools by default, 41 with autonomous mode. Each is the same read as `execute_action { action: "source_map" }` / `{ action: "timeline_view" }`, which still works.
- `source_map` with `video_url` / `assets` and no `project_id` first creates a project from that media and returns its `projectId`, so it is annotated as not read-only.
- `manifest.json` `_meta.tools` matches the server's tool descriptions again; several were older than 0.7.7.
- `get_project` names `timeline_view` as the compact view of the edit.

## 0.8.0 — breaking: autonomous mode is opt-in

**What moved.** By default the server now lists only the direct tools: your agent plans the edit, and `execute_action`, `execute_batch`, `render_preview`, the read and measure tools, and the shader-effect tools execute it and report what happened. Four tools are no longer listed:

- `autonomous_edit`
- `autonomous_edit_streaming`
- `queue_edit`
- `get_active_task`

**How to turn it back on.** Set `LEVEA_ENABLE_AUTONOMOUS=1` (or `true`) in the MCP server's environment. In Claude Desktop (MCPB), switch on **Enable autonomous mode** in the extension settings. With the flag, the server lists exactly the tools 0.7.x listed and sends the same instructions.

**Details.**
- Calling a hidden tool without the flag returns a tool error. The error says the tool is off by default and names the flag; it is not "unknown tool".
- Without the flag, the `initialize` instructions describe only the direct tools.
- Without the flag, five tools describe themselves without naming a hidden tool: `check_task_status`, `apply_caption_template`, `list_brand_kits`, `asset_upload_url` and `save_skill`.
- `manifest.json` lists the default tools, copied from the server, and a test keeps them in sync.
- Unchanged: the Levea backend, the web app, and the OpenClaw, Hermes and ChatGPT clients keep autonomous mode. No direct tool behaves differently.

## 0.7.7
- Export links stay whole in text results, and a result's video link gets its own 📹 line.
- A gateway 504 on a direct call says the call may still be running, and that an identical resend waits for it.
- `check_job_status` is described by its `job_id` parameter.
- An `EXPORT_VIDEO` receipt that said "still rendering" is followed by the outcome of the job the call waited for.
