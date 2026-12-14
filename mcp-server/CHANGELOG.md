# Changelog — levea-mcp-server

## 0.8.12
- New edit field `reference_text` on `autonomous_edit`, `autonomous_edit_streaming` and `queue_edit` (and the ChatGPT / Hermes / OpenClaw copies of the contract): the script, notes, outline or document text the user gave for the video, in full and as written. Levea cannot see the calling agent's conversation, so a brief such as "use the previously supplied Hindi script" used to reach it without the script. The tool descriptions and the `initialize` instructions now tell the caller to send that text here. Up to 50,000 characters; a longer text is refused (`REFERENCE_TEXT_TOO_LONG`), never cut. A brief that refers to material that did not arrive is reported in the result's `qualityNotes` (`referenced_material_missing`) and nothing is invented in its place (needs the matching Levea backend).
- `search_tools` without arguments returns a compact overview (action categories with examples, how to search, the fastest call pattern, the playbook's recipes by title, including an educational / explainer video from a script) instead of every action and the whole playbook; new `full: true` returns everything at once (backend side). Its description says so.
- Tool titles: `execute_batch` is "Edit video (step by step)", `execute_action` "Edit video (one action)", `search_tools` "Find editing tools and recipes"; `autonomous_edit` / `autonomous_edit_streaming` / `queue_edit` are "Hand off a full edit to Levea's agent" (live progress / queued), so a connector UI that shows titles reads the direct tools as the way to edit.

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
