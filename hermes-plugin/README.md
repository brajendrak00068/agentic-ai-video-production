# Levea Video Editor — Hermes plugin

Levea is an **AI video editor** and agentic video editing agent for [Hermes Agent](https://hermes-agent.nousresearch.com),
built for creators, podcasters, YouTubers and marketing teams. Describe the edit in plain language; the Levea
backend plans it, edits the timeline, verifies the result on the rendered frames, and exports a publish-ready MP4.

Use natural-language prompts or direct canonical actions to turn long-form videos, podcasts and interviews into short-form viral clips,
YouTube Shorts, Instagram Reels and TikToks: trim, 6-mode 9:16 vertical reframe (active-speaker face tracking, cooking/overhead hands, full-body dance, wedding, sports, pets),
Animated captions, B-roll, multicam podcast editing, audio cleanup, music, AI voiceover, color grading,
After Effects motion graphics & 3D rigs (shape layers with Trim Paths/Repeaters/Merge Paths, roving/hold/C1/easy-ease/loop keyframes, 180° shutter motion blur, 3D Null parenting, 3D lights & camera DOF, stacked 3D text animators, Keylight keying, Matte Choker, Light Wrap, optical-flow `pixel_motion` retime), and 8-bit/10-bit HEVC MP4 or ProRes 4444 alpha `.mov` export.

## Install

```bash
hermes plugins install levea-video-editor
hermes plugins enable levea-video-editor
```

Hermes prompts for `LEVEA_API_KEY` at install. Get a key at [livecore.ai](https://livecore.ai/?utm_source=hermes&utm_medium=listing&utm_campaign=mcp).
Optional: `LEVEA_API_URL` (defaults to `https://api.livecore.ai`).

## Tools

<!-- surface:start name=hermes-tools -->
| Hermes tool | Same as MCP tool | What it does |
| --- | --- | --- |
| `levea_video_edit` | `autonomous_edit` (autonomous mode on MCP) | Hand off a full edit to Levea's agent: DELEGATE an edit when you can't run your own look-and-fix loop. |
| `levea_queue_edit` | `queue_edit` (autonomous mode on MCP) | Hand off a long edit to Levea's agent (queued): Delegate a long edit like autonomous_edit (when you can't run your own look-and-fix loop): queues an autonomous edit and returns a taskId at once, so no client timeout applies. |
| `levea_job_status` | `check_job_status` | Check job status: Poll an export / async job by job_id (the numeric jobId an export returns). |
| `levea_task_status` | `check_task_status` | Check task status: Poll a queued edit by taskId (from queue_edit), or a direct call that answered status "running" or that finished (taskId "dc_…" = an edit reply's callId: waits up to ~25 s; once finished its result is that call's compact reply, detail: "full" returns its full reply — every step receipt — without running it again). |
| `levea_active_task` | `get_active_task` (autonomous mode on MCP) | Get active task: The edit currently running on a project, if any. |
| `levea_search_tools` | `search_tools` | Find editing tools and recipes: Start here: search the directly callable editing actions, read/inspection tools and preset catalogs (caption templates, GPU VFX, transitions, color LUTs, title cards, fonts, blend modes). |
| `levea_get_action_schema` | `get_action_schema` | Get canonical action schema: Full input schema and constraints of canonical actions (e.g. COLOR_GRADE, TRIM_LAYER, GENERATE_CAPTIONS, EXPORT_VIDEO) or read tools (e.g. query_transcript, inspect_layer). |
| `levea_execute_action` | `execute_action` | Edit video (one action): Run one canonical editor action or read tool (timeline_view, list_layers, inspect_layer, query_transcript, list_sources, shot_timeline, measure_audio, measure_picture, …) on a project. |
| `levea_execute_batch` | `execute_batch` | Edit video (step by step): The primary edit tool for agents. |
| `levea_render_preview` | `render_preview` | Render GPU preview screenshots: Render GPU-composited JPEG frames of the live timeline at given timestamps (optional 0..1 region crop): every layer, caption, title, grade and effect. |
| `levea_search_skills` | `search_skills` | Search production craft skills: Search Levea craft playbooks (SKILL.md: editing, color, captions, audio mixing, motion graphics, VFX, documentary, podcast, social shorts). |
| `levea_load_skill` | `load_skill` | Load production craft skill: Load the full playbook (SKILL.md) and resource list of one or more skills from search_skills. |
| `levea_read_skill_resource` | `read_skill_resource` | Read skill reference resource: Read a bundled reference or template file ("references/…", "templates/…") of a skill. |
| `levea_asset_upload_url` | `asset_upload_url` | Get asset upload URL: Signed upload URL for a file on the caller's own disk. |

This plugin calls the Levea REST API with your key, so both modes are on. On the MCP server (`levea-mcp-server` 0.8.12) the tools marked *autonomous mode* are opt-in and are not offered on the hosted endpoint.
<!-- surface:end -->

A bundled skill, `levea-video-editor:levea-video-editing`, teaches the agent the edit → poll → follow-up workflow.

## Disclosures

- **Network:** every tool call sends your prompt, source URLs/assets, and project ids to the Levea API
  (`https://api.livecore.ai`, or `LEVEA_API_URL`) with your `LEVEA_API_KEY`. Source videos at the URLs you pass are
  downloaded and processed by Levea.
- **Usage:** edits and exports consume your Levea account quota. Tool calls run without an extra approval prompt.
- **Long calls:** `levea_video_edit` and `levea_job_status` with `wait: true` can block for up to 10 minutes. A full edit with motion graphics and export can take longer; the call then returns the `project_id` and the edit keeps running (follow it with `levea_active_task`, or use `levea_queue_edit` for long edits).
- **No telemetry pings.** Requests identify the client as `hermes-plugin/<version>` (`X-Levea-Client`). No background processes, no shell commands, no files read or written outside the plugin.
- Credentials are read only through Hermes's secret scope.

## License

MIT
