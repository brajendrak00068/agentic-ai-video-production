How to drive the Levea MCP server (`levea-mcp-server` {{version}}) well. This block is generated from [`scripts/templates/agent-guide.md`](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/scripts/templates/agent-guide.md) and the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface); the same facts reach a connected client in the server's `initialize` instructions and tool descriptions.

**The surface.** The hosted endpoint (`{{hostedUrl}}`) and `npx -y levea-mcp-server` list the same {{defaultCount}} tools: your agent plans the edit and the direct tools execute each action exactly as given. Levea does not plan edits from a prompt for agents: the old autonomous tools were removed, and a call to one is answered with this loop. Through `execute_action` / `execute_batch` your agent reaches the canonical editing actions and read tools that `search_tools` lists.

**The loop.** A video is good because someone looked at it, not because the calls succeeded. Do every step:

1. **Brief.** Read what the user gave. Send one short message with your defaults (material, length, platform, captions, music) that they can answer with "ok". Pass their own words as `brief` on the first call and set the format with `CONFIGURE_CANVAS { platform }`.
2. **Inspect the source.** `source_map` and `timeline_view`, then `render_preview` at a few moments. When they show captions, titles or logos already in the footage, `DETECT_TEXT` says where and when (call it with `execute_action`: a batch shortens its list). Note where faces and existing text sit.
3. **Load the craft.** `search_skills` → `load_skill` for the kind of video (podcast clip, reel, promo, explainer).
4. **Cut and reframe.** Settle the picture first: every later title and caption is timed to it.
5. **Titles and captions**, in space that is free of faces and of the source's own text.
6. **Sound.** Voice first, music ducked under it; check with `measure_audio`.
7. **Look.** `render_preview` at the first frame, both sides of cuts, every title, the busiest caption and the last frame. Go through the checklist below, fix with another `execute_batch`, and look at the same moments again.
8. **`VERIFY_EDIT { prompt: "<the brief>" }`.** Fix every error, and every warning a viewer would notice (a voice cut off at the end is only a warning), then rerun it. For a finished piece add `depth: "editorial"` (1-3 min), which also judges hook, pacing and ending.
9. **`EXPORT_VIDEO`**, then poll `check_job_status`, then `FINAL_DELIVERY_CHECK`, which measures the exported file.

**The checklist.** Look for these in every preview; they are the faults that most often reach a finished video:

| Check | If it fails |
|---|---|
| No title, caption or lower third covers a face | Move the text; a hook title goes above the head, not on it |
| No text on text, including text already in the source | Leave `caption_overlay_policy` on `auto`, move ours, or remove the source's with `REPLACE_ON_SCREEN_TEXT { match: "all", area: "subtitles" }` |
| The crop does not slice source text, a logo or a head | Reframe, or set the words again with `RETYPESET_SOURCE_TEXT` |
| The subject fills the frame; a talking person is not a small picture over a blurred background | `VERTICAL_REFRAME` following the face |
| No leftover copy of a clip in a corner or behind the picture | Find it with `timeline_view` and delete the layer |
| Captions are readable on a phone, one group at a time, and cover all the speech | Larger or plainer template; regenerate the missing part |
| A name label shows while that person is on screen | Retime the label |
| Length, format and number of clips match the request; several clips do not repeat the same footage | Recut before exporting |
| It opens on something worth watching and ends on a finished sentence | Move the start or end with `TRIM_LAYER` |
| The voice is clear, music sits under it, nothing is silent by accident | `AUTO_DUCK`, `MASTER_AUDIO` |

**When it is finished.** Only when `deliveryVerdict.readiness` is `production_ready`. `ready_with_unmeasured_checks` and `delivered_with_defects` are not finished: fix what is listed, or tell the user plainly what is wrong or was not measured. `FINAL_DELIVERY_CHECK` does not look for text over faces or overlapping overlays, so a pass there never replaces looking at the frames.

**Working with the tools.**
- `get_action_schema` returns an action's exact parameters (`actions: [...]` for several). Inside `execute_batch` each step takes `params`; `execute_action` takes `action_params`.
- State lives in a project. `video_url` / `assets` without `project_id` creates one and returns its `projectId`; pass `project_id` on every later call.
- Work in NLE order: inspect (`timeline_view`, `source_map`, `query_transcript`) → structure and cuts (`SET_SOURCE_RANGE`, `TRIM_LAYER`, `SPLIT_LAYER`, `REMOVE_SILENCES`, `VERTICAL_REFRAME`) → look and overlays (`COLOR_GRADE`, `APPLY_VFX`, `TITLE_CARD`, `GENERATE_CAPTIONS`) → audio (`CLEAN_AUDIO`, `GENERATE_MUSIC`, `AUTO_DUCK`) → `render_preview` → `EXPORT_VIDEO`. Cut and resize before adding timed overlays.
- For edits that pick or reorder moments (shorts, highlights, cut-downs), go story-first: `source_map` → `PLAN_EDITORIAL_CUT` → `ASSEMBLE_PICTURE_EDIT`, then finish.
- A batch is validated before anything runs and is atomic: a failed step saves nothing unless `allow_partial` is set, or unless paid generation steps before it already succeeded (those are kept: `partial: true`, `stoppedAtStepIndex`). `dry_run: true` checks a plan without saving it, so you can show the user a plan first.
- What you set is kept: placements, clip edges and keyframes a direct call sets explicitly are never silently rewritten by the finishing passes or the export polish. A problem with one is reported (`polish.kept_for_caller`, `finishingApplied[].callerSetChanged`) with the call that would fix it.
- Step params accept references instead of ids: `@primary`, `@last`, `@all:caption`, `@end-3`, `@last.end+0.5`, and parts of the edit: `@track:A2`, `@marker:"Key moment"+0.5`, `@word:"so"#3.start`, `@caption_word:<group>#12`, `@kf:title_1.opacity[1]`, `@mask:<layer>[0]`. An unresolved or ambiguous one fails typed (`REFERENCE_UNRESOLVED`, `REFERENCE_AMBIGUOUS` with `candidates`).
- `get_action_schema` lists required, core and the action's own params first and counts the rest per category; `params_for_category`, `params_for_fx: "<fx_type>"` and `params_for_template: "<template>"` list one group, `params: [...]` names params in full.
- `search_tools({ query })` also returns `editorialPlaybook.workflows`: recipes for common tasks (source window, exact length, captions, music + ducking, reframe, export with loudness).
- Caption looks: `list_caption_templates` lists the primary template ids, or with `collection` the `saved` or `legacy` ones (the library lives on the server, so read it rather than assume a count); `apply_caption_template` applies one.

**Long calls.** Slow steps (generation, `FACE_RETOUCH`, `LIPSYNC_VIDEO`, `DETECT_*` on a long source) keep the call open until the result is ready, up to `LEVEA_REQUEST_TIMEOUT_MS`. A call that still answers ⏳ `running` with a `dc_…` taskId is followed with `check_task_status`, or by resending the identical call (it is never run twice). Do not change its params or start other edits on the project meanwhile. Exports may return a `jobId` for `check_job_status` (`wait: true` blocks until it finishes). A generation step still running when its call ends returns `pendingJobs`; attach them later with `execute_action APPLY_PENDING { task_ids, wait_for_completion: true }`.

**History and variants.** Every committed call is a saved version. `UNDO` / `REDO` step one version; `restore_version { revision | label }` jumps to any version or checkpoint (itself undoable, no confirmation); `checkpoint { label }` names one; `list_versions` and `scene_diff` show history. `fork_variant { label }` → edit with `variant: "<id or label>"` → `compare_variants { a, b, judge: true }` → `promote_variant` tries alternatives without touching the main scene; only `delete_variant` needs `confirm_destructive: true`.

**Skills.** `search_skills` → `load_skill` → `read_skill_resource` load Levea's craft playbooks (`SKILL.md`): load the one that matches the video before you edit. The user's request wins where they differ. `save_skill` stores the user's own `SKILL.md` as `user/<slug>` (`skill_md`, or `path` with the local server); `search_skills` lists the user's skills first and `delete_skill` removes one.

**Response shape.** Every call returns `content` (a short text summary), `structuredContent` (the full result: read this in agent loops) and `isError: true` on failure. Success fields: `success`, `message`, `status`, `projectId`, `stepReceipts` (with `createdLayerIds`), `finishingApplied` / `structuralChanges` (what the finishing pass moved), `render_check`, `verificationStatus`, and for an export `jobId`, `videoUrl` and `deliveryVerdict`.

**What every edit shows you.** A call that changes the video returns `render_check`: `status` (`ok`, `broken`, or `unavailable` with a `reason`), up to 6 small `frames` of the result, and `findings`, each with a `code`, a `detail` and a `fix`:

| `render_check` code | What it means |
|---|---|
| `BLACK_FRAME` | The frame is black where there should be a picture |
| `VIDEO_NOT_DECODED` | A clip's video could not be read |
| `CUSTOM_SHADER_FAILED` | A custom effect did not run |
| `LAYER_OFF_CANVAS` / `LAYER_ZERO_SIZE` / `LAYER_ZERO_OPACITY` / `LAYER_COVERED` | A layer you placed cannot be seen |

It reports and changes nothing. Look at its frames and fix `broken` before the next step. `ok` means the picture rendered, not that it looks good: the checklist above is still yours. `preview: false` skips it. For the layout itself (what starts when, on which layer) call `timeline_view`.

**Errors — how to react.**

| Signal | What it means | What to do |
|---|---|---|
| `isError: true` + 401/403 | Bad or expired credentials | Surface it; the user reconnects (OAuth) or regenerates `LEVEA_API_KEY` at livecore.ai. Do not retry. |
| `isError: true` + 5xx / network | Transient backend | Retry once with backoff, then surface. |
| `status: "running"` with `taskId: "dc_…"` | A direct call is still running on the server | Resend the identical call or call `check_task_status`. |
| `jobId` present | An export or render is still running | Poll `check_job_status`; never re-run the edit to check progress. |
| `videoUrl` present | Export landed | Show the URL with `deliveryVerdict.readiness` and its `error_findings` (see "When it is finished"). |
| `EXPORT_DEFECTS_FOUND` | The export was held: the video would come out broken (no picture, frozen or unreadable media, doubled captions, text cut off or on other text) | Apply the fix it names and export again. Pass `accept_defects` only when the user wants it as it is. |
| `REMOTE_SOURCE_UNAVAILABLE` / `REMOTE_SOURCE_NOT_FOUND` / `REMOTE_SOURCE_ACCESS_DENIED` / `SOURCE_MEDIA_INVALID_DATA` | The source link or file cannot be used | Final for that link: do not retry. Ask for another link or an upload (`asset_upload_url`). `REMOTE_SOURCE_QUOTA_EXCEEDED` can clear later. |

**Diagnostics and safety.** `editor_health` is an unauthenticated connectivity probe, not an auth check. Shell, ffmpeg flags, raw timeline JSON and the filesystem are deliberately not exposed: the backend allowlists canonical actions server-side, and every direct tool runs through them.
