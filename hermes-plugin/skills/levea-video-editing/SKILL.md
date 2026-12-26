---
name: levea-video-editing
description: "AI video editor for TikTok, Reels, YouTube Shorts, and podcasts: your agent plans the edit and runs Levea's 210+ canonical actions directly (levea_search_tools, levea_execute_batch, levea_render_preview). Use when the user wants to edit a video, cut silences, add animated captions or subtitles, reframe 16:9 to 9:16 vertical, insert B-roll, motion graphics, VFX, color grading, voiceover, or export MP4."
version: 1.2.0
author: levea_ai
license: MIT
---

# Levea Video Editing

You plan the edit; Levea's direct tools run each canonical action exactly as given and report what happened:
- **Direct canonical control (`levea_search_tools` → `levea_get_action_schema` → `levea_execute_batch` / `levea_execute_action` → `levea_render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`):** Drive any of the 210+ canonical actions and read tools (`source_map`, `timeline_view`, `query_transcript`, `measure_audio`, …) on a `project_id`, look at GPU-composited JPEG frames via `levea_render_preview`, fix what you see with another batch, then verify and export.
- **Skills (`levea_search_skills` → `levea_load_skill` → `levea_read_skill_resource`):** Search and load any of Levea's 200+ built-in production craft `SKILL.md` playbooks on demand, or combine them with custom user skills in `~/.hermes/skills/`.

## Connection

- `levea_*` tools listed: Levea is connected with an API key. Use the names in this skill.
- Tools of an MCP server named `levea` listed: the user signed in with OAuth. They are the same tools without the `levea_` prefix; job and task status are its `check_` tools.
- Neither listed: Levea is not connected. Ask the user to run `hermes mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --auth oauth --connect-timeout 300` in a terminal, sign in, and start a new session. Without a browser they can set `LEVEA_API_KEY` instead.

## When to use

- Trimming, cutting, optical-flow `pixel_motion` slow-mo, 6-mode 9:16 vertical reframing, viral clips from long videos.
- Captions (caption templates such as `hormozi`, `viral-pop`, `karaoke`, `subtitle-bar`, applied with the `GENERATE_CAPTIONS` / caption-template actions that `levea_search_tools` lists), stacked 3D text animators, titles, overlays, After Effects shape layers (Trim Paths, Repeaters, Merge Paths), 3D Null parenting rigs, 3D lights & camera DOF, and 180° shutter motion blur.
- Keylight chroma key, Matte Choker, Light Wrap, AE distort & fractal noise, B-roll, multicam podcast sync, audio cleanup, music, voiceover, color grading.
- Exporting the verified timeline to 8-bit/10-bit HEVC MP4 or ProRes 4444 alpha `.mov`.

## Workflow

1. `levea_search_tools` with a query for what the user wants (no query: the overview and recipes). `levea_get_action_schema` returns the exact params of the actions you pick.
2. First call: `levea_execute_action` with `action: "source_map"` and `video_url` (or `assets`) creates the project and shows what Levea sees (shots, transcript, faces). Save the returned `projectId`.
3. Plan the edit as canonical actions in NLE order (cuts and reframe → look and overlays → captions → audio) and run them with `levea_execute_batch` on the same `project_id` (`dry_run: true` checks the plan first).
4. `levea_render_preview` at the cuts, titles and captions; fix what you see with another `levea_execute_batch`.
5. Run `VERIFY_EDIT`, repair its findings, then `EXPORT_VIDEO`.
6. Read `status` and `success` from every result:
   - `pending` with a `jobId`: call `levea_job_status` with `wait: true` to get the rendered file.
   - `running` with a `dc_…` taskId: the call outlived the wait and keeps running; call `levea_task_status` with that taskId (or resend the identical call). Never change its params meanwhile.
   - `partial` or `error`: tell the user what failed using `message`; do not claim success.

## Example

```json
{
  "project_id": "<projectId from source_map>",
  "actions": [
    { "action": "SET_SOURCE_RANGE", "params": { "layer_id": "@primary", "source_in": 12.0, "source_out": 42.0 } },
    { "action": "VERTICAL_REFRAME", "params": { "mode": "track_face", "aspect_ratio": "9:16" } },
    { "action": "GENERATE_CAPTIONS", "params": { "style": "hormozi" } }
  ]
}
```

Check each action's real parameter names with `levea_get_action_schema` before sending a batch.
