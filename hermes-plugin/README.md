# Levea Video Editor — Hermes plugin

Levea is an **AI video editor** and agentic video editing agent for [Hermes Agent](https://hermes-agent.nousresearch.com),
built for creators, podcasters, YouTubers and marketing teams. Your Hermes agent plans the edit and drives Levea's
direct canonical actions: it inspects the footage, runs the edit steps, looks at the rendered frames, verifies the
edit and exports a publish-ready MP4.

Use the direct canonical actions to turn long-form videos, podcasts and interviews into short-form viral clips,
YouTube Shorts, Instagram Reels and TikToks: trim, 6-mode 9:16 vertical reframe (active-speaker face tracking, cooking/overhead hands, full-body dance, wedding, sports, pets),
Animated captions, B-roll, multicam podcast editing, audio cleanup, music, AI voiceover, color grading,
After Effects motion graphics & 3D rigs (shape layers with Trim Paths/Repeaters/Merge Paths, roving/hold/C1/easy-ease/loop keyframes, 180° shutter motion blur, 3D Null parenting, 3D lights & camera DOF, stacked 3D text animators, Keylight keying, Matte Choker, Light Wrap, optical-flow `pixel_motion` retime), and 8-bit/10-bit HEVC MP4 or ProRes 4444 alpha `.mov` export.

## Install

```bash
hermes plugins install levea-video-editor
hermes plugins enable levea-video-editor
```

Then connect your Levea account, one of two ways:

**Sign in with your browser (OAuth, no API key):**

```bash
hermes mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --auth oauth
```

Hermes opens the Levea sign-in page, then stores and refreshes the sign-in itself. Your agent gets the tools of the
hosted Levea MCP server. Sign in again later with `hermes mcp login levea`.

**API key (servers, SSH, scheduled runs without a browser):**

```bash
hermes config set LEVEA_API_KEY <key>
```

Get a key at [livecore.ai](https://livecore.ai/?utm_source=hermes&utm_medium=listing&utm_campaign=mcp). The `levea_*`
tools below are offered to the agent only when a key is set, so signing in with OAuth never lists every tool twice.
Optional: `LEVEA_API_URL` (defaults to `https://api.livecore.ai`).

Start a new session after connecting.

## Tools

<!-- surface:start name=hermes-tools -->
| Hermes tool | Same as MCP tool | What it does |
| --- | --- | --- |
| `levea_job_status` | `check_job_status` | Check job status: Poll an export / async job by job_id (the numeric jobId an export returns). |
| `levea_task_status` | `check_task_status` | Check task status: Poll a direct call that answered status "running" or that finished (taskId "dc_…" = an edit reply's callId: waits up to ~50 s; once finished its result is that call's compact reply, detail: "full" returns its full reply — every step receipt — without running it again). |
| `levea_search_tools` | `search_tools` | Find editing tools and recipes: Start here: search the directly callable editing actions, read/inspection tools and preset catalogs (caption templates, GPU VFX, transitions, color LUTs, title cards, fonts, blend modes). |
| `levea_get_action_schema` | `get_action_schema` | Get canonical action schema: Full input schema and constraints of canonical actions (e.g. COLOR_GRADE, TRIM_LAYER, GENERATE_CAPTIONS, EXPORT_VIDEO) or read tools (e.g. query_transcript, inspect_layer). |
| `levea_execute_action` | `execute_action` | Edit video (one action): Run one canonical editor action or read tool (timeline_view, list_layers, inspect_layer, query_transcript, list_sources, shot_timeline, measure_audio, measure_picture, …) on a project. |
| `levea_execute_batch` | `execute_batch` | Edit video (step by step): The primary edit tool for agents. |
| `levea_render_preview` | `render_preview` | Render GPU preview screenshots: Render GPU-composited JPEG frames of the live timeline at given timestamps (optional 0..1 region crop): every layer, caption, title, grade and effect. |
| `levea_search_skills` | `search_skills` | Search production craft skills: Search Levea craft playbooks (SKILL.md: editing, color, captions, audio mixing, motion graphics, VFX, documentary, podcast, social shorts). |
| `levea_load_skill` | `load_skill` | Load production craft skill: Load the full playbook (SKILL.md) and resource list of one or more skills from search_skills. |
| `levea_read_skill_resource` | `read_skill_resource` | Read skill reference resource: Read a bundled reference or template file ("references/…", "templates/…") of a skill. |
| `levea_asset_upload_url` | `asset_upload_url` | Get asset upload URL: Signed upload URL for a file on the caller's own disk. |

This plugin calls the Levea REST API with your key and offers the same direct tools as the MCP server (`levea-mcp-server` 0.8.20): your agent plans the edit, the tools run it.
<!-- surface:end -->

A bundled skill, `levea-video-editor:levea-video-editing`, teaches the agent the direct-tool loop: `levea_search_tools` → `levea_execute_batch` → `levea_render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`.

## Disclosures

- **Network:** every tool call sends its parameters, source URLs/assets, and project ids to the Levea API
  (`https://api.livecore.ai`, or `LEVEA_API_URL`) with your `LEVEA_API_KEY`, or through the hosted MCP server with your Levea sign-in. Source videos at the URLs you pass are
  downloaded and processed by Levea.
- **Usage:** edits and exports consume your Levea account quota. Tool calls run without an extra approval prompt.
- **Long calls:** a direct call with a slow step (generation, `EXPORT_VIDEO`) and `levea_job_status` with `wait: true` can block for up to 10 minutes. A call that outlives the wait answers `running` with a `dc_…` taskId and keeps running: follow it with `levea_task_status`, or resend the identical call (it is never run twice).
- **No telemetry pings.** Requests identify the client as `hermes-plugin/<version>` (`X-Levea-Client`). No background processes, no shell commands, no local files read.
- **Uploads:** `levea_asset_upload_url` does more than return a URL: for files over 5 GB it can also complete a multipart upload (the parts become a stored file) or abort one (the parts already sent are discarded).
- **Local writes:** preview frames from `levea_render_preview` are saved as image files in the active profile's own folder, `<hermes home>/plugin-data/levea-video-editor/frames`, readable only by your user. Frames older than 7 days are deleted when a new one is saved.
- **Credentials:** `LEVEA_API_KEY` is read only through Hermes's secret scope for the active profile. If that lookup finds no key or fails, the `levea_*` tools stay hidden and no call is sent.

## License

MIT
