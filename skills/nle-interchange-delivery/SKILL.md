---
name: nle-interchange-delivery
description: "Hand a Levea edit to another editor or delivery chain: FCPXML (Final Cut Pro, DaVinci Resolve), Premiere Pro XML, OpenTimelineIO and CMX3600 EDL project files, SRT / VTT / ASS / SCC / TTML subtitle files, Lottie animations, ProRes / OpenEXR / alpha masters, broadcast-safe legal levels, camera-log input transforms and burned-in SMPTE timecode."
version: 1.0.0
author: levea_ai
license: MIT
---

# NLE Interchange, Subtitle Files and Finishing Delivery

Export a Levea timeline as a project file another NLE opens, write caption files for broadcast and streaming, import project files and subtitles back, and deliver masters for finishing and compositing.

## Setup

This skill calls the Levea (`livecore.ai`) cloud GPU video editing service. Pick the connection that matches your host:

- **Option A — Hosted MCP with OAuth 2.1 (Claude Code, Claude.ai, ChatGPT, Cursor, Windsurf, Cline, Grok Bot — no API key needed):**
  - Connect to `https://api.livecore.ai/api/v1/misc/mcp` (Streamable HTTP, OAuth 2.1 + PKCE).
  - In Claude Code: `claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp`, then run `/mcp` to sign in with your browser.
- **Option B — OpenClaw Plugin or Local stdio MCP (`LEVEA_API_KEY`):**
  1. Install the tool plugin if not already installed: `openclaw plugins install clawhub:openclaw-ai-video-editor` (OpenClaw) or `npx -y levea-mcp-server` (local stdio MCP).
  2. Sign up and generate a free API key at https://livecore.ai/?openclaw=1&utm_source=clawhub&utm_medium=skill&utm_campaign=nle-interchange-delivery
  3. Provide the key: set `apiKey` in the OpenClaw plugin config, or set `LEVEA_API_KEY` in the MCP server config (`LEVEA_API_URL` is optional and defaults to `https://api.livecore.ai`; set `LEVEA_ENABLE_AUTONOMOUS=1` on the local stdio server to also list `autonomous_edit`).
  4. Describe the edit you want in plain language; the tool returns a project ID and, after export, an MP4 URL.

## When to use

- Moving a rough cut built with an agent into Final Cut Pro, DaVinci Resolve, Premiere Pro, Avid or any OpenTimelineIO tool for finishing, grading or conform.
- Bringing a cut from another NLE into Levea (FCPXML, Premiere XML, OTIO, EDL).
- Delivering caption files: SRT / VTT for the web, styled ASS, SCC (CEA-608) for broadcast, TTML (IMSC1) for streaming platforms.
- Delivering masters: ProRes for finishing, ProRes 4444 / VP9 WebM / PNG / OpenEXR with alpha for compositing, broadcast-legal levels for a QC'd delivery, a timecode window (BITC) for review copies.
- Handing vector motion graphics to web and app developers as Lottie.

## Tool interface

<!-- surface:start name=skill-surface -->
**On the Levea MCP server** (`https://api.livecore.ai/api/v1/misc/mcp`, or `npx -y levea-mcp-server`): your agent plans the edit and the direct tools run it — `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO`, with `get_action_schema` for exact params and `search_skills` / `load_skill` for craft playbooks.
`levea-mcp-server` 0.8.12 lists 37 tools by default; autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) is listed after them at the hosted endpoint, and on the local package with `LEVEA_ENABLE_AUTONOMOUS=1`.
<!-- surface:end -->

Use the registered `ai-video-editor` (OpenClaw plugin) tool, or call `search_skills` / `load_skill` + `execute_action` / `execute_batch` for direct canonical control (the MCP server's default). On the MCP server, `autonomous_edit` is listed at the hosted endpoint, and on a local server whose environment sets `LEVEA_ENABLE_AUTONOMOUS=1`.

### Tool parameters

<!-- edit-contract:start (generated from contract/edit-contract.json — edit that file, then run node scripts/sync-contract.mjs) -->
- `prompt` (string, required): Description of the video edit to perform, in the user's own words.
- `project_id` (string, optional): Project identifier returned by a prior call; reuse it for every follow-up edit on the same video.
- `video_url` (string, optional): Public source video URL when starting a new project.
- `assets` (array, optional): Input media (video, image, audio) as public HTTP/HTTPS URLs.
- `reference_text` (string, optional): Any script, notes, outline or document text the user gave for this video, in full (Levea cannot see your conversation).
- `scene` (object, optional): Existing scene/timeline state to continue editing (advanced).
- `captionTemplatePreset` (string, optional): Caption template id to apply: a builtin slug (e.g. `hormozi`, `viral-pop`, `karaoke`) or a saved template id. With the MCP server, `list_caption_templates` lists the exact ids; elsewhere, name the look in the prompt.
- `captionTemplateMode` (string, optional): How to apply `captionTemplatePreset`: one of `add`, `recreate`, `style`, `translate`, `clear`, `remove_fillers`.
- `workingMemory` (object, optional): `workingMemory` from an earlier edit result on this project; send it back unchanged to continue from that turn.
- `attachedImages` (array, optional): Reference image URLs for planning (style, branding).
- `style_reference_url` (string, optional): A reference video whose editing style the result should match (pacing, captions, framing, zooms, transitions, grade).
- `skills` (array, optional): Your own saved skills (save_skill) to apply to this edit, as "user/<slug>" ids. Skills saved with apply: always are applied to every edit without being named.
- `flaggedIssues` (array, optional): Specific problems the user flagged that this run must fix.
- `brandId` (string, optional): Brand kit to apply to this call.
- `projectBrandId` (string, optional): Default brand kit for the project; persists across calls.
- `core_only` (boolean, optional): Return only rendering-essential scene fields (smaller responses).
<!-- edit-contract:end -->

### Example tool input

```json
{
  "project_id": "project_example_01",
  "actions": [
    { "action": "ADD_MARKER", "params": { "time": 12.0, "label": "Act 2" } },
    { "action": "EXPORT_INTERCHANGE", "params": { "format": "fcpxml", "name": "rough_cut_v2" } },
    { "action": "EXPORT_SUBTITLES", "params": { "format": "ttml", "language": "en-US" } }
  ]
}
```

(An `execute_batch` call; check each action's params with `get_action_schema`.)

## Capabilities

- **NLE project files** — `EXPORT_INTERCHANGE { format, name }`:
  - `fcpxml`: FCPXML 1.10 for Final Cut Pro and DaVinci Resolve. The main picture track is the primary storyline, other clips are connected on a lane per stacking level, audio on lanes below; exact rational times at the timeline rate, drop-frame timecode at 29.97 / 59.94, constant speed, volume / mute / scale / rotation / opacity, dissolves, markers and chapter markers, text as Basic Title.
  - `premiere_xml`: Premiere Pro xmeml (tracks, NTSC timebase, Time Remap, dissolves and dips, titles, sequence markers).
  - `otio`: OpenTimelineIO JSON (one track per overlap level, gaps, speed, dissolves, markers).
  - `edl`: CMX3600 (drop-frame timecode, `D` dissolves, `M2` speed, `* LOC` markers).
  - `aaf` is refused with `AAF_ADAPTER_UNAVAILABLE` unless an AAF adapter is configured on the server.
  - The result is `outputs.export_url` plus `outputs.loss_report`, which lists every clip, effect and marker as exact, approximated, render-and-replace or not representable. Effects, grades and generated graphics that the target cannot express appear there; render them into the picture with `EXPORT_VIDEO` if they must travel.
- **Importing project files** — `IMPORT_INTERCHANGE { file_url | content, format, offset_sec, fps }` places each clip with a media reference as a layer at its time, in-point and speed, titles as text layers and markers as timeline markers. Clips without a playable media reference (an EDL names reels, not files) are listed in `outputs.unresolved` for relinking.
- **Subtitle files** — `EXPORT_SUBTITLES { format: "srt" | "vtt" | "ass" | "scc" | "ttml", remove_fillers, language, name }` writes one cue per caption chunk on the timeline. `scc` is CEA-608 CC1 pop-on at 29.97 fps drop-frame, up to four centred 32-character rows. `ttml` is the IMSC1 Text Profile. A bilingual caption's translation is its second line. Make captions first with `GENERATE_CAPTIONS`; a scene without captions fails with `SUBTITLE_EXPORT_NO_CAPTIONS`. `IMPORT_SRT` reads SRT, VTT, TTML and SCC.
- **Markers** — markers (`ADD_MARKER { time, label, color }`) and chapters are written into every interchange format, and chapters into MP4 exports; `@marker:<id | label>[±seconds]` names a marker in a step param.
- **Masters** — `EXPORT_VIDEO`:
  - `format: "mov"` with `codec: prores_proxy | prores_lt | prores_422 | prores_422_hq | prores_4444 | prores_4444_xq` (10-bit, at Apple's data rates, 24-bit PCM audio);
  - `format: "exr_sequence"` (linear-light OpenEXR frames + WAV in a ZIP, premultiplied alpha), `format: "png_sequence"`, `format: "webm"` (VP9, alpha), `format: "gif"` (animated GIF, no audio);
  - `alpha: "straight" | "premultiplied"` or `transparent_background: true` renders the canvas transparent; alpha survives post effects;
  - `broadcast_safe: true` legalizes luma (soft shoulder from 97 % into 16–235 / 64–940) and chroma at the encode, and the delivery check measures the file for out-of-range pixels (EBU R103); Y'CbCr formats only;
  - an impossible format / codec combination is refused with `EXPORT_DELIVERY_UNSUPPORTED`, naming one that works.
- **Camera log input** — `COLOR_SPACE_TRANSFORM { layer_id, input_color_profile }` (Sony S-Log3, ARRI LogC3 / LogC4, Panasonic V-Log, Canon Log 3, Apple Log, or a Rec.709 / sRGB / Rec.2020 / PQ / HLG tag) converts the clip at decode on export, before any grade. The browser preview does not convert log footage yet.
- **Timecode window** — `BURN_IN_TIMECODE { source: "record" | "source", start_timecode, position }` draws a SMPTE readout of any length, drop-frame at 29.97 / 59.94; the renderer formats each frame.
- **Lottie** — `EXPORT_LOTTIE { format: "json" | "lottie", fps, embed_images }` writes shape, text, solid, image, null and group layers with keyframes, eases, motion paths, masks and mattes; `IMPORT_LOTTIE` turns a Lottie file into editable layers. Both list what did not convert in `outputs.unconverted` (video and audio layers, effects and 3D do not export).

## Response fields

- `success` (boolean): True when the edit and verification passed.
- `status` (string): One of `completed`, `waiting`, `awaiting_input`, or `failed`.
- `projectId` (string): Active project identifier for subsequent edits.
- `projectRevision` (number): Committed project revision number.
- `videoUrl` (string, optional): Rendered MP4 download URL when export completes.
- `verificationReport` (object): `status` is `verified`, `rejected`, `unverified`, or `not_applicable`, with each failed check and what repair tried.
- `qualityNotes` (array, optional): Advisory notes about the result.
- `jobId` (string, optional): Async render job identifier for status polling via `check_job_status`.
