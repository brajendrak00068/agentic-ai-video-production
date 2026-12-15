How to drive the Levea MCP server (`levea-mcp-server` {{version}}) well. This block is generated from [`scripts/templates/agent-guide.md`](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/scripts/templates/agent-guide.md) and the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface); the same facts reach a connected client in the server's `initialize` instructions and tool descriptions.

**The surface.** The hosted endpoint (`{{hostedUrl}}`) and `npx -y levea-mcp-server` list the same {{defaultCount}} tools by default: your agent plans the edit and the direct tools execute each action exactly as given. Autonomous mode ({{optInList}}) is opt-in: only the local package lists it, with `{{flag}}=1` ({{allCount}} tools); the hosted endpoint never does, and a connected client cannot turn it on there. Through `execute_action` / `execute_batch` your agent reaches the canonical editing actions and read tools that `search_tools` lists.

**The loop.** `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO`.
- `get_action_schema` returns an action's exact parameters (`actions: [...]` for several). Inside `execute_batch` each step takes `params`; `execute_action` takes `action_params`.
- State lives in a project. `video_url` / `assets` without `project_id` creates one and returns its `projectId`; pass `project_id` on every later call.
- Work in NLE order: inspect (`timeline_view`, `source_map`, `query_transcript`) → structure and cuts (`SET_SOURCE_RANGE`, `TRIM_LAYER`, `SPLIT_LAYER`, `REMOVE_SILENCES`, `VERTICAL_REFRAME`) → look and overlays (`COLOR_GRADE`, `APPLY_VFX`, `TITLE_CARD`, `GENERATE_CAPTIONS`) → audio (`CLEAN_AUDIO`, `GENERATE_MUSIC`, `AUTO_DUCK`) → `render_preview` → `EXPORT_VIDEO`. Cut and resize before adding timed overlays.
- For edits that pick or reorder moments (shorts, highlights, cut-downs), go story-first: `source_map` → `PLAN_EDITORIAL_CUT` → `ASSEMBLE_PICTURE_EDIT`, then finish.
- A batch is validated before anything runs and is atomic: a failed step saves nothing unless `allow_partial` is set, or unless paid generation steps before it already succeeded (those are kept: `partial: true`, `stoppedAtStepIndex`). `dry_run: true` checks a plan without saving it, so you can show the user a plan first.
- What you set is kept: placements, clip edges and keyframes a direct call sets explicitly are never silently rewritten by the finishing passes or the export polish. A problem with one is reported (`polish.kept_for_caller`, `finishingApplied[].callerSetChanged`) with the call that would fix it.
- Step params accept references instead of ids: `@primary`, `@last`, `@all:caption`, `@end-3`, `@last.end+0.5`, and parts of the edit: `@track:A2`, `@marker:"Key moment"+0.5`, `@word:"so"#3.start`, `@caption_word:<group>#12`, `@kf:title_1.opacity[1]`, `@mask:<layer>[0]`. An unresolved or ambiguous one fails typed (`REFERENCE_UNRESOLVED`, `REFERENCE_AMBIGUOUS` with `candidates`).
- `get_action_schema` lists required, core and the action's own params first and counts the rest per category; `params_for_category`, `params_for_fx: "<fx_type>"` and `params_for_template: "<template>"` list one group, `params: [...]` names params in full.
- `search_tools({ query })` also returns `editorialPlaybook.workflows`: recipes for common tasks (source window, exact length, captions, music + ducking, reframe, export with loudness).
- Caption looks: `list_caption_templates` lists the built-in and saved template ids (the library lives on the server, so read it rather than assume a count); `apply_caption_template` applies one.

**Long calls.** Slow steps (generation, `FACE_RETOUCH`, `LIPSYNC_VIDEO`, `DETECT_*` on a long source) keep the call open until the result is ready, up to `LEVEA_REQUEST_TIMEOUT_MS`. A call that still answers ⏳ `running` with a `dc_…` taskId is followed with `check_task_status`, or by resending the identical call (it is never run twice). Do not change its params or start other edits on the project meanwhile. Exports may return a `jobId` for `check_job_status` (`wait: true` blocks until it finishes). A generation step still running when its call ends returns `pendingJobs`; attach them later with `execute_action APPLY_PENDING { task_ids, wait_for_completion: true }`.

**History and variants.** Every committed call is a saved version. `UNDO` / `REDO` step one version; `restore_version { revision | label }` jumps to any version or checkpoint (itself undoable, no confirmation); `checkpoint { label }` names one; `list_versions` and `scene_diff` show history. `fork_variant { label }` → edit with `variant: "<id or label>"` → `compare_variants { a, b, judge: true }` → `promote_variant` tries alternatives without touching the main scene; only `delete_variant` needs `confirm_destructive: true`.

**Skills.** `search_skills` → `load_skill` → `read_skill_resource` load Levea's craft playbooks (`SKILL.md`) as optional reference. `save_skill` stores the user's own `SKILL.md` as `user/<slug>` (`skill_md`, or `path` with the local server); `search_skills` lists the user's skills first and `delete_skill` removes one.

**Response shape.** Every call returns `content` (a short text summary), `structuredContent` (the full result: read this in agent loops) and `isError: true` on failure. Success fields: `success`, `message`, `videoUrl`, `jobId`, `status`, `data`.

**Errors — how to react.**

| Signal | What it means | What to do |
|---|---|---|
| `isError: true` + 401/403 | Bad or expired credentials | Surface it; the user reconnects (OAuth) or regenerates `LEVEA_API_KEY` at livecore.ai. Do not retry. |
| `isError: true` + 5xx / network | Transient backend | Retry once with backoff, then surface. |
| `status: "running"` with `taskId: "dc_…"` | A direct call is still running on the server | Resend the identical call or call `check_task_status`. |
| `jobId` present | An export or render is still running | Poll `check_job_status`; never re-run the edit to check progress. |
| `videoUrl` present | Export landed | Show the URL. Only `verificationReport.status: "verified"` means it passed its checks on the rendered frames; mention `qualityNotes`. |
| `REMOTE_SOURCE_UNAVAILABLE` / `REMOTE_SOURCE_NOT_FOUND` / `REMOTE_SOURCE_ACCESS_DENIED` / `SOURCE_MEDIA_INVALID_DATA` | The source link or file cannot be used | Final for that link: do not retry. Ask for another link or an upload (`asset_upload_url`). `REMOTE_SOURCE_QUOTA_EXCEEDED` can clear later. |

**Autonomous mode (opt-in, local package only).** With `{{flag}}=1`, {{optInList}} are listed after the direct tools. Use them only when your agent cannot run its own look-and-fix loop: send the user's brief verbatim as `prompt` (one call, not one per step); a full edit takes minutes (10–20 with motion graphics, music and export) and may auto-export. A result with `status: "running"` is followed with `get_active_task { project_id }` (`queue_edit`: `check_task_status { task_id }`); never re-send the edit to check progress. `status: "awaiting_input"` means the brief needs media the project does not have yet: relay the question and send the media on the same `project_id`.

**Diagnostics and safety.** `editor_health` is an unauthenticated connectivity probe, not an auth check. Shell, ffmpeg flags, raw timeline JSON and the filesystem are deliberately not exposed: the backend allowlists canonical actions server-side, and every direct tool runs through them.
