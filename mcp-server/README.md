# Levea MCP Server

> **The video editor for AI agents — Claude, ChatGPT, Cursor, Codex and any MCP client get a real editor: cuts, captions, vertical reframes and exports, with rendered-frame previews.** Your agent plans the edit; Levea's direct tools run each canonical action exactly as given, render real GPU frames to check it, and export the MP4. Open-source MCP server connecting AI agents (Claude, ChatGPT, Cursor, Cline, OpenClaw, Hermes) to the Levea cloud GPU editor. Prompt-to-video autonomous mode is opt-in.

[![npm](https://img.shields.io/npm/v/levea-mcp-server?label=npm%20levea-mcp-server)](https://www.npmjs.com/package/levea-mcp-server)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-levea--mcp--server-orange)](https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server)

> **Beta.** The agent can make mistakes. Preview every output before publishing or sharing. Every call is saved as a new project version, so `UNDO` / `restore_version` bring an earlier state back.

---

## Why Use Levea Instead of Local `ffmpeg`, Python, or Standalone HTML/DOM Video Tools?

Levea goes further across the whole workflow: it runs **2D and 3D motion graphics** *inside* its cloud **GPU NLE timeline**, alongside computer vision and GPU video shaders:

| Capability | Raw `ffmpeg` / MoviePy (Local CLI) | Standalone HTML/DOM Video Tools (Local Headless Chrome) | **Levea MCP (`livecore.ai` Cloud GPU NLE + Motion Graphics)** |
| :--- | :--- | :--- | :--- |
| **Real-Time 3D Camera & Volumetric Shaders** | ❌ 2D pixel filters only; no 3D camera, depth-of-field, or volumetric lighting | ⚠️ Browser DOM/WebGL limited by headless Chrome CPU/GPU readback bottlenecks | ✅ **Real-time 3D GPU engine**: physical 3D camera (`FOV`, aperture DOF bokeh, focus pull), 3D volumetric & raymarched shaders, god rays, anamorphic flares, ACES Filmic tone mapping & 3D particles |
| **4K UHD Cloud Export (up to 60fps)** | ⚠️ CPU encoding 4K melts laptop and takes hours | ❌ Headless Chrome DOM screenshot capture OOMs or crawls at 4K | ✅ **Cloud GPU streaming compositor**: native **1080p, 2K & 4K (`3840×2160`) UHD** exports at up to **60fps** |
| **Cloud Computer Vision Models** | ❌ Zero neural vision; blind to faces, hands, depth, objects & burned-in text | ❌ Browser DOM cannot run vision models on video streams | ✅ **Dedicated cloud vision models**: face/speaker re-ID, 68-point face landmarks, full-body pose & hand tracking, video depth, hair-accurate AI matting, dense point tracking, scene OCR, shot detection, watermark inpainting, optical-flow slow-mo, 4× super-resolution & lip-sync |
| **9:16 Active-Speaker Reframe** | ❌ No face tracking: you compute a fixed crop by hand (`crop=ih*9/16:ih`), so a moving speaker drifts out of frame | ❌ DOM/CSS has no per-frame face or mouth landmark detector | ✅ **68-point face & active-mouth tracking** per frame + auto 2-up split-screen |
| **3D Camera Tracking & Hand Tracking** | ❌ None | ❌ Browser DOM cannot solve 3D camera motion or track hands/masks on video | ✅ **3D camera solve**, world-space 3D layer pinning, hand palm tracking, 2D region tracker, non-destructive stabilizer (smoothed camera path, border-hiding zoom, rolling-shutter correction) & AI person mattes |
| **Green Screen & GPU VFX Compositing** | ❌ Basic `chromakey` leaves green halos; no 3D LUT/bokeh pipeline | ❌ Headless Chrome captures DOM screenshots; no native video shader pipeline | ✅ **Cloud GPU compositor**: Keylight-grade despilled keying, two-stage Matte Choker, foreground Light Wrap, depth bokeh, AE distort & fractal noise/match-grain shaders, GPU VFX presets, 168 transitions, `.cube` 3D LUTs & always-on 180° shutter motion blur |
| **Kinetic Captions (Template Library)** | ❌ Flat static `.srt` / `drawtext` that collides with faces | ⚠️ Must hand-code CSS per video; no automatic face/chin collision solver | ✅ **GPU kinetic templates** (`hormozi`, `mrbeast`, `karaoke`) + measured **face/chin & TikTok safe-zone solver** |
| **Multicam Podcast & Broadcast Audio** | ❌ `silencedetect` clips word tails; no multicam speaker switching | ❌ Not an audio/multicam NLE; `<video>` tags in headless Chrome desync on long multi-track cuts | ✅ **Waveform multicam sync**, ASR word-boundary cuts, filler removal, `-18 LUFS` auto-ducking, stem separation & lip-synced dubbing |
| **Motion Graphics & 3D Rigs** | ❌ None | ✅ Full HTML/CSS/GSAP/Three.js compositions | ✅ **Included natively** — 2D/3D motion graphics, 3D Null parenting rigs, 3D lights, physical camera DOF, stacked 3D text animators & After Effects shape layers (Trim Paths, Repeaters, Merge Paths, gradients), composited *over* real tracked footage |
| **Human Final Polish (GUI)** | ❌ Edit the command and re-encode to nudge one word | ❌ Must edit HTML/CSS code and re-render headless Chrome frames | ✅ **1-Click `livecore.ai` Web Studio**: scrub multi-source timelines, drag captions, or swap templates without re-rendering |

---

## Contents

1. [Quickstart](#quickstart) — running in 60 seconds · [Agent guide](#agent-guide) — how to call the tools well
2. [What it does](#what-it-does) — say it, get it
3. [Capability surface](#capability-surface) — the full toolset
4. [Goals & briefs](#goals--briefs) — from one line to a full creative brief
5. [API reference](#api-reference) — endpoints, request/response, streaming, async
6. [Who it's for](#who-its-for) · [vs. legacy editors](#vs-legacy-editors) · [Safety](#safety--limits) · [Media](#supported-media)
7. [Links & channels](#links--channels)

---

## Quickstart

The default way to connect is the **hosted MCP endpoint** — nothing to install, no API key: your client signs you in to Levea with OAuth the first time it connects.

```
https://api.livecore.ai/api/v1/misc/mcp
```

**1. Add Levea to your client** (pick yours):

| Client | How (hosted, OAuth — default) |
|---|---|
| Claude Code | `claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp` |
| Claude Desktop / Claude.ai | Settings → Connectors → Add custom connector → `https://api.livecore.ai/api/v1/misc/mcp` (or install the `.mcpb` bundle) |
| Cursor | `{"mcpServers":{"levea":{"url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` in `~/.cursor/mcp.json` |
| Windsurf | `{"mcpServers":{"levea":{"serverUrl":"https://api.livecore.ai/api/v1/misc/mcp"}}}` in `mcp_config.json` |
| Cline | `{"mcpServers":{"levea":{"type":"streamableHttp","url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| OpenClaw | The ClawHub plugin `openclaw-ai-video-editor` (chat-native), or the stdio fallback below |
| Hermes | Register the hosted URL as a remote MCP server in your Hermes config, or the stdio fallback below |

**2. Sign in** — the client opens the Levea sign-in page once (free account at **[livecore.ai](https://livecore.ai/?openclaw=1&utm_source=npm&utm_medium=listing&utm_campaign=mcp)**).

**3. Use it** — say to your AI: *"Use Levea to generate 5 viral clips from this video, add captions, reframe vertical."* Your agent plans the edit; the direct tools execute each action exactly as given and report what happened:

1. `search_tools` — finds the canonical actions and read tools for the request (with a `query`, matching actions come back with their parameter specs).
2. `get_action_schema` — an action's full parameter schema (`actions: [...]` for several).
3. `execute_batch` — runs the ordered `{ action, params }` steps. `video_url` (or `assets`) on the first call creates a project and returns its `projectId`; pass `project_id` on every later call. The whole batch is validated before anything runs.
4. `render_preview` — GPU-composited JPEG frames of the timeline at the `timestamps` you pass.
5. `execute_action` with `action: "EXPORT_VIDEO"` — renders the MP4 and returns its `videoUrl` (or a `jobId` for `check_job_status` while it still renders).

A full edit takes minutes, not seconds; see [Safety & limits](#safety--limits). For Levea to plan the edit itself from one prompt, see [Autonomous mode](#autonomous-mode-hosted-endpoint-opt-in-locally).

### Fallback: local stdio server (`npx`) — for clients without remote-MCP support

Only needed when your client cannot connect to a URL. It runs this package locally (no dependencies to install; Node 18+) and needs an API key from [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=npm&utm_medium=listing&utm_campaign=mcp):

```jsonc
{
  "mcpServers": {
    "levea": {
      "command": "npx",
      "args": ["-y", "levea-mcp-server"],
      "env": {
        "LEVEA_API_KEY": "your-key-from-livecore.ai"
      }
    }
  }
}
```

| Client (stdio fallback) | How |
|---|---|
| Claude Code | `claude mcp add levea -e LEVEA_API_KEY=... -- npx -y levea-mcp-server` |
| OpenClaw | `openclaw mcp add levea --command "npx -y levea-mcp-server" --env LEVEA_API_KEY=...` |
| Any `mcpServers` client | the block above |

`LEVEA_API_URL` defaults to `https://api.livecore.ai`; set it only to point elsewhere.

### Hosted endpoint details

```
URL:    https://api.livecore.ai/api/v1/misc/mcp      (Streamable HTTP, stateless)
Auth:   OAuth 2.1 with PKCE (S256) + Dynamic Client Registration (RFC 7591) — no API key required
Scope:  levea  (vendor-advertised in RFC 9728 & RFC 8414 metadata)
        or Header: Authorization: Bearer your-key-from-livecore.ai (optional fallback for non-OAuth clients)
```

| OAuth 2.1 / MCP Auth Endpoint | Value |
|---|---|
| **MCP Server URL** | `https://api.livecore.ai/api/v1/misc/mcp` |
| **Protected Resource Metadata (RFC 9728)** | `https://api.livecore.ai/.well-known/oauth-protected-resource/api/v1/misc/mcp` |
| **Authorization Server Metadata (RFC 8414)** | `https://api.livecore.ai/.well-known/oauth-authorization-server` |
| **Dynamic Client Registration (RFC 7591)** | `https://api.livecore.ai/api/v1/misc/oauth/register` |
| **Authorization Endpoint** | `https://api.livecore.ai/api/v1/misc/oauth/authorize` |
| **Token Endpoint** | `https://api.livecore.ai/api/v1/misc/oauth/token` |
| **Advertised OAuth Scope** | `levea` (`scopes_supported: ["levea"]`, `code_challenge_methods_supported: ["S256"]`) |
| **Account & Pricing** | Free tier available (3 cloud edits/month, 720p export, watermark) + paid plans at https://livecore.ai/?utm_source=npm&utm_medium=listing&utm_campaign=mcp |

Same backend. The hosted endpoint lists the direct tools first and the autonomous tools after them (it sets `LEVEA_ENABLE_AUTONOMOUS=1`). OAuth-capable clients (Cursor, Grok Bot, Claude.ai, ChatGPT) register dynamically and open the Levea browser sign-in flow automatically with the `levea` scope — **no API key or client ID is needed** for both listing tools and running video edits. Non-OAuth clients can pass `Authorization: Bearer <LEVEA_API_KEY>` (or `?apiKey=...`). Every request is authenticated; an unauthenticated call returns `401` with `WWW-Authenticate: Bearer realm="levea", resource_metadata="https://api.livecore.ai/.well-known/oauth-protected-resource/api/v1/misc/mcp", scope="levea"`.

Every client calls the **same backend**: this MCP server, the hosted endpoint, the OpenClaw and Hermes plugins, and the ChatGPT action share one tool contract.

### Two hosts — don't confuse them

| Host | Use |
|---|---|
| **https://api.livecore.ai** | Functional API (the stdio server's default `LEVEA_API_URL`). The client appends `/api/v1/misc/openclaw/v1/execute` automatically — never put a full path here. |
| **https://livecore.ai** | API-key portal (UI). Get your key here. Do **not** use as `LEVEA_API_URL`. |

> Env vars (stdio fallback only) are `LEVEA_API_URL` / `LEVEA_API_KEY`.

### Tools the AI sees

Your agent drives the **190+ canonical actions**, **read/inspection tools** and **100+ editing craft skills** directly, with GPU screenshot inspection, plus typed state-management and polling tools. The direct tools are listed first and are the primary path for agents: `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO`. With [autonomous mode](#autonomous-mode-hosted-endpoint-opt-in-locally) on (local package only), an agent that can't run its own look-and-fix loop can instead delegate a whole brief; those tools are listed after the direct ones.

<!-- surface:start name=surface-summary -->
`levea-mcp-server` 0.8.12 lists **38 tools** by default — on the hosted endpoint and with `npx -y levea-mcp-server`. Autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) is opt-in on the local package only (`LEVEA_ENABLE_AUTONOMOUS=1`, 42 tools); the hosted endpoint does not offer it.
<!-- surface:end -->

<!-- surface:start name=tool-groups -->
| Group | Tools |
| --- | --- |
| **Plan & inspect** | `search_tools`, `get_action_schema`, `source_map`, `timeline_view` |
| **Edit & look** | `execute_action`, `run_script`, `execute_batch`, `render_preview` |
| **Craft skills** | `search_skills`, `load_skill`, `read_skill_resource` |
| **Your own skills** | `save_skill`, `delete_skill` |
| **ShaderFX (your own WGSL GPU effects)** | `create_shader_effect`, `list_shader_effects`, `apply_shader_effect`, `delete_shader_effect` |
| **Jobs & tasks** | `check_job_status`, `check_task_status` |
| **Caption templates** | `list_caption_templates`, `apply_caption_template`, `save_caption_template`, `save_current_caption_template`, `delete_caption_template` |
| **Brand kits** | `list_brand_kits`, `get_brand_kit`, `create_brand_kit`, `update_brand_kit`, `delete_brand_kit` |
| **Projects** | `list_projects`, `get_project`, `create_project`, `delete_project` |
| **Assets** | `asset_upload_url`, `list_assets`, `delete_asset`, `transcribe_asset` |
| **Diagnostics** | `editor_health` |
| **Autonomous mode** (opt-in: `LEVEA_ENABLE_AUTONOMOUS=1` on the local package; not on the hosted endpoint) | `autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task` |

38 tools by default, 42 with autonomous mode. Read tools such as `timeline_view`, `list_layers`, `query_transcript` and `measure_audio` also run inside `execute_batch` / `execute_action`; `search_tools` lists them.

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.12); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
<!-- surface:end -->

<details>
<summary><b>Every tool: what it does and its MCP hints</b></summary>

<!-- surface:start name=tool-reference -->
| Tool | What it does | Hints |
| --- | --- | --- |
| `search_tools` | **Find editing tools and recipes.** Start here: search the directly callable editing actions, read/inspection tools and preset catalogs (caption templates, GPU VFX, transitions, color LUTs, title cards, fonts, blend modes). | read-only |
| `get_action_schema` | **Get canonical action schema.** Full input schema and constraints of canonical actions (e.g. COLOR_GRADE, TRIM_LAYER, GENERATE_CAPTIONS, EXPORT_VIDEO) or read tools (e.g. query_transcript, inspect_layer). | read-only |
| `source_map` | **Read source footage map.** The whole of every source in a project (or one, with source) in one read: its length; the full transcript as sentence lines with source times, compressed evenly across a long source; and, per section, the signals that were measured: speech loudness (loudest lines marked ▲), pauses, speaker turns, shot changes and the emotion logged per shot. | open-world |
| `timeline_view` | **View timeline.** The whole edit as one short text block (EDL-style): every layer with id, type/role, timeline in–out, source range, mix, text and caption style, position, scale, look, effects, transitions and keyframed properties, grouped as VIDEO / CAPTIONS / TEXT / AUDIO, plus gaps on the picture track, track state and markers. | read-only |
| `execute_action` | **Edit video (one action).** Run one canonical editor action or read tool (timeline_view, list_layers, inspect_layer, query_transcript, list_sources, shot_timeline, measure_audio, measure_picture, …) on a project. | destructive, open-world |
| `run_script` | **Run an editing script.** Use plain JavaScript for loops and data-driven edits. | destructive, open-world |
| `execute_batch` | **Edit video (step by step).** The primary edit tool for agents. | destructive, open-world |
| `render_preview` | **Render GPU preview screenshots.** Render GPU-composited JPEG frames of the live timeline at given timestamps (optional 0..1 region crop): every layer, caption, title, grade and effect. | read-only |
| `search_skills` | **Search production craft skills.** Search Levea craft playbooks (SKILL.md: editing, color, captions, audio mixing, motion graphics, VFX, documentary, podcast, social shorts). | read-only |
| `load_skill` | **Load production craft skill.** Load the full playbook (SKILL.md) and resource list of one or more skills from search_skills. | read-only |
| `read_skill_resource` | **Read skill reference resource.** Read a bundled reference or template file ("references/…", "templates/…") of a skill. | read-only |
| `save_skill` | **Save your own skill.** Save (or update) your own SKILL.md playbook as "user/<slug>". | destructive |
| `delete_skill` | **Delete your own skill.** Delete one of your saved skills ("user/<slug>"). | destructive |
| `create_shader_effect` | **Create shader effect.** Save a reusable ShaderFX effect: WGSL defining fn fx(c: FxCtx) -> vec4<f32> (straight rgba). | — |
| `list_shader_effects` | **List shader effects.** List the ShaderFX effects in your library (id, name, kind, output, params). | read-only |
| `apply_shader_effect` | **Apply shader effect.** Put a ShaderFX effect on a project (committed at once): a saved effect_id, or inline source + manifest. | — |
| `delete_shader_effect` | **Delete shader effect.** Delete a saved ShaderFX effect. | destructive |
| `check_job_status` | **Check job status.** Poll an export / async job by job_id (the numeric jobId an export returns). | read-only |
| `check_task_status` | **Check task status.** Poll a direct call that answered status "running" or that finished (taskId "dc_…" = an edit reply's callId: waits up to ~25 s; once finished its result is that call's compact reply, detail: "full" returns its full reply — every step receipt — without running it again). | read-only |
| `get_active_task` *(autonomous mode)* | **Get active task.** The edit currently running on a project, if any. | read-only |
| `list_caption_templates` | **List caption templates.** List caption templates (builtin + your saved ones): slugs, names, style summaries. | read-only |
| `apply_caption_template` | **Apply caption template.** Apply a caption template to a project directly. | — |
| `save_caption_template` | **Save caption template.** Save a caption template you can re-apply later. | destructive |
| `save_current_caption_template` | **Save current captions as template.** Save the caption styling currently on a project as a reusable template. | destructive |
| `delete_caption_template` | **Delete caption template.** Delete one of your saved caption templates by id. | destructive |
| `list_brand_kits` | **List brand kits.** List your brand profiles (palette, fonts, logo, voice, gradeBias); get_brand_kit returns one. | read-only |
| `get_brand_kit` | **Get brand kit.** Fetch one brand profile by id. | read-only |
| `create_brand_kit` | **Create brand kit.** Create a brand profile: name, palette {primary,secondary,accent,neutral,extras[]}, fonts {primary,secondary}, gradeBias, forbiddenColors[], logoAssetUrl, voiceTone, enforcement (soft\|hard). | — |
| `update_brand_kit` | **Update brand kit.** Update a brand profile by id (same fields as create_brand_kit). | destructive |
| `delete_brand_kit` | **Delete brand kit.** Delete a brand profile. | destructive |
| `list_projects` | **List projects.** List your projects. | read-only |
| `get_project` | **Get project.** One project's record (name, revision, dates) with a short layer index. | read-only |
| `create_project` | **Create project.** Create a new project, optionally with a brandId. | — |
| `delete_project` | **Delete project.** Delete a project. | destructive |
| `asset_upload_url` | **Get asset upload URL.** Signed upload URL for a file on the caller's own disk. | — |
| `list_assets` | **List assets.** List your uploaded assets, optionally by projectId / fileType. | read-only |
| `delete_asset` | **Delete asset.** Delete an asset by file name (the path asset_upload_url returned). | destructive |
| `transcribe_asset` | **Transcribe asset.** Transcribe an asset (cached). | — |
| `editor_health` | **Check editor health.** Connectivity check against the Levea API (unauthenticated). | read-only |
| `autonomous_edit` *(autonomous mode)* | **Hand off a full edit to Levea's agent.** DELEGATE an edit when you can't run your own look-and-fix loop. | destructive, open-world |
| `autonomous_edit_streaming` *(autonomous mode)* | **Hand off a full edit to Levea's agent (live progress).** Delegate like autonomous_edit (when you can't run your own look-and-fix loop), with live progress: same parameters (documented on autonomous_edit; send the user's script / notes in full as reference_text), per-step MCP progress notifications, waits up to 30 min. | destructive, open-world |
| `queue_edit` *(autonomous mode)* | **Hand off a long edit to Levea's agent (queued).** Delegate a long edit like autonomous_edit (when you can't run your own look-and-fix loop): queues an autonomous edit and returns a taskId at once, so no client timeout applies. | destructive, open-world |

Full input schemas: `tools/list` over MCP, or [`mcp-server/surface/default/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface/default) (one JSON file per tool).

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.12); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
<!-- surface:end -->

</details>

Every direct tool call (`execute_action` / `execute_batch`) includes automatic parameter validation, async asset completion, safe-zone checks, timeline reconciliation, and layout de-stacking.

### Autonomous mode (hosted endpoint; opt-in locally)

Since 0.8.0 the server lists the direct tools by default: your agent plans the edit, and Levea executes each action exactly as given and reports what happened. Levea's autonomous mode, where Levea plans and executes the edit from a natural-language prompt, is four more tools that are listed only when you turn it on: `autonomous_edit`, `autonomous_edit_streaming`, `queue_edit` and `get_active_task`.

- **Turn it on:** set `LEVEA_ENABLE_AUTONOMOUS=1` (or `true`) in the MCP server's environment, e.g. `"env": { "LEVEA_API_KEY": "...", "LEVEA_ENABLE_AUTONOMOUS": "1" }` in the stdio block above, or `claude mcp add levea -e LEVEA_API_KEY=... -e LEVEA_ENABLE_AUTONOMOUS=1 -- npx -y levea-mcp-server`. In Claude Desktop (`.mcpb` bundle), switch on **Enable autonomous mode** in the extension settings.
- **With the flag** the server lists every tool (the 0.7.x list plus `source_map` and `timeline_view`), the direct tools first and the four autonomous tools after them, and its instructions describe both modes: the direct tools as the primary path, `autonomous_edit` as the delegate for callers that can't run their own look-and-fix loop.
- **Without it**, calling one of the four returns a tool error that names the flag.
- **The hosted endpoint** sets the flag (since 2026-12-12): it lists the direct tools first and the four autonomous tools after them.
- **Unchanged:** the REST API, the web app, the OpenClaw plugin, the Hermes plugin (`hermes-plugin/`) and the ChatGPT GPT Action kit (`chatgpt/`) keep autonomous mode. The ChatGPT app (`chatgpt-plugin/`), the Claude plugin and the hosted path of `hermes-levea/` connect to the hosted endpoint, so they get both.

### How Skills Work & How to Use Your Own Custom Skills (`SKILL.md`)

1. **100+ Built-In Craft Skills (`search_skills` → `load_skill` → `read_skill_resource`):**
   - In **Levea Harness (`autonomous_edit`, [opt-in](#autonomous-mode-hosted-endpoint-opt-in-locally))**, Levea automatically loads the right craft skills for your prompt.
   - In **Your Agent's Harness (`execute_action` / `execute_batch` / `render_preview`)**, your agent can call `search_skills` (e.g. `query: "captions"`, `"color"`, `"podcast"`), call `load_skill` to pull the full `SKILL.md` craft playbook into its context, and call `read_skill_resource` to inspect reference guides or templates before running `execute_action` / `execute_batch`.
2. **Installable Client Skills (`npx skills add brajendrak00068/agentic-ai-video-production`):**
   - Ready-made `SKILL.md` packages in [`skills/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/skills) (e.g. `levea-ai-video-editor`, `viral-clips-generator`, `tiktok-reels-shorts-editor`, `auto-captions-subtitles`, `multicam-podcast-video-editor`, `silence-removal-audio-cleanup`, `ai-b-roll-motion-graphics`, `after-effects-motion-graphics`, `vfx-compositing-keying`, `motion-tracking-stabilization`, `shaderfx-effects`).
3. **Bring Your Own Custom `SKILL.md`:**
   - Drop a custom `SKILL.md` into `.claude/skills/<name>/SKILL.md` (Claude Code), `.cursor/skills/<name>/SKILL.md` (Cursor), `~/.openclaw/skills/<name>/SKILL.md` (OpenClaw), or `~/.hermes/skills/<name>/SKILL.md` (Hermes).
   - Encode your channel's `brandId`, `captionTemplatePreset` (e.g. `hormozi`), `style_reference_url`, and either an exact `execute_batch` + `render_preview` action sequence (Your Agent's Harness (`execute_action` / `execute_batch` / `render_preview`)) or, with autonomous mode on, a house-style `autonomous_edit` prompt template (Levea Harness (`autonomous_edit`)). Your agent can even call `load_skill` inside your custom skill to combine Levea's built-in craft rules with your own house rules.

4. **Upload Your Skill to Your Levea Account (`save_skill`) — the editor edits in your style:**
   - `save_skill({ path: "~/.claude/skills/my-style" })` (local `npx levea-mcp-server`: reads `SKILL.md` and its text files such as `references/*.md`) or `save_skill({ skill_md: "---\nname: my-style\n…" })` (any client) saves it as `user/my-style`.
   - Frontmatter: `name`, `description`, `tags`, `actions` (canonical names), `apply: always` (with autonomous mode on, applied to **every** `autonomous_edit` / `queue_edit` you run), and the style those edits default to where the request sets none: `brand_id`, `caption_template`, `style_reference_url`.
   - Use it: in your own loop, `load_skill({ skill_id: "user/my-style" })`; with autonomous mode on, `autonomous_edit({ prompt, skills: ["user/my-style"] })` (or nothing at all with `apply: always`) — the editing agent gets your playbook in full on every step. `search_skills` lists your skills first (`mine: true`: only yours); `delete_skill` removes one. Limits: 50 skills, 48k-character playbook, 12 text resources.

5. **History, checkpoints & variants (direct tools):** every committed call is a saved version. `UNDO` / `REDO` step one version; `restore_version { revision | label }` jumps to any version or checkpoint (undoable, no confirmation); `checkpoint { label }` names one (automatic ones after assemble, after the first finishing pass and before export); `fork_variant` → edit with `variant: "<id>"` → `compare_variants { a, b, judge: true }` → `promote_variant` tries alternatives side by side without touching the main scene. Late generation jobs (`pendingJobs`) attach with `APPLY_PENDING { task_ids, wait_for_completion: true }`.

→ How to call the tools well (the loop, long calls, history, errors, autonomous mode): see the **[Agent guide](#agent-guide)** below.

---

## Agent guide

<!-- surface:start name=agent-guide -->
How to drive the Levea MCP server (`levea-mcp-server` 0.8.12) well. This block is generated from [`scripts/templates/agent-guide.md`](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/scripts/templates/agent-guide.md) and the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface); the same facts reach a connected client in the server's `initialize` instructions and tool descriptions.

**The surface.** The hosted endpoint (`https://api.livecore.ai/api/v1/misc/mcp`) and `npx -y levea-mcp-server` list the same 38 tools by default: your agent plans the edit and the direct tools execute each action exactly as given. Autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) is opt-in: only the local package lists it, with `LEVEA_ENABLE_AUTONOMOUS=1` (42 tools); the hosted endpoint never does, and a connected client cannot turn it on there. Through `execute_action` / `execute_batch` your agent reaches the canonical editing actions and read tools that `search_tools` lists.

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

**Autonomous mode (opt-in, local package only).** With `LEVEA_ENABLE_AUTONOMOUS=1`, `autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task` are listed after the direct tools. Use them only when your agent cannot run its own look-and-fix loop: send the user's brief verbatim as `prompt` (one call, not one per step); a full edit takes minutes (10–20 with motion graphics, music and export) and may auto-export. A result with `status: "running"` is followed with `get_active_task { project_id }` (`queue_edit`: `check_task_status { task_id }`); never re-send the edit to check progress. `status: "awaiting_input"` means the brief needs media the project does not have yet: relay the question and send the media on the same `project_id`.

**Diagnostics and safety.** `editor_health` is an unauthenticated connectivity probe, not an auth check. Shell, ffmpeg flags, raw timeline JSON and the filesystem are deliberately not exposed: the backend allowlists canonical actions server-side, and every direct tool runs through them.
<!-- surface:end -->

---

## What it does

Say it in plain language; the agent plans and finishes the edit.

| You ask | It does |
|---|---|
| "Turn this into 5 viral clips with captions and vertical reframe" | Picks the best moments, cuts, captions, reframes, exports |
| "Cut a 60-second highlight from this 2-hour podcast" | Identifies narrative peaks, trims, packages with captions |
| "Make this TikTok-ready" | Vertical 9:16 reframe + captions + silence removal + emphasis kit |
| "Export for TikTok, Reels, Shorts, YouTube, and Instagram" | One pass, all aspect ratios in one bundle |
| "Replace the green screen with a beach, keep the speaker centered" | Chroma key + background composite + motion tracking in one call |
| "Remove the background — no green screen" | AI background removal via alpha matte (any footage) |
| "Swap my background for a city skyline — no green screen" | AI matte removes the subject cleanly, then composites the new background behind |
| "Remove all silences and filler words, add background music" | Cleans the audio track, adds ducked music under speech |
| "Auto-zoom on whoever's talking" | Active-speaker detection + dynamic zoom-follow framing |
| "Caption this and highlight every time they say 'launch'" | Auto-captions + keyword emphasis (scaling / glow / pulse) |
| "Find every clip where Alex appears" | Face identity search across the project's clips |
| "Add narration in a cloned voice over the intro" | Voice cloning + TTS overlay + auto-ducking |
| "Caption this Hormozi-style with karaoke word highlighting" | Word-synced karaoke captions — active word fills + underlines in time with speech |
| "Generate B-roll over the product mention" | AI B-roll generation + placement at the right timestamp |
| "Color grade this like a Netflix doc" | Color grading with cinematic preset |
| "Slow-mo the climax, freeze on the reveal" | Speed change (slow-mo / fast-forward) + freeze-frame |
| "Reframe to vertical but don't crop the lower-third captions" | Caption-safe 9:16 reframe (detects on-screen text regions and reframes around them) |
| "Pull the key stats from this and animate them as charts" | Transcript-driven charts + stat-callout motion graphics |
| "Sync these 3 camera angles and cut between them on the active speaker" | Multi-cam sync + automatic angle switching |
| "Blur the license plates and bleep the swearing" | Privacy redaction + profanity cleanup |

---

## Capability surface

The full toolset behind the prompt. Everything below is reachable from natural language — mix and match in a single sentence.

### 🔍 Read & inspect
- **Scene state** — timeline / layer / scene structure, schema introspection
- **Search** — asset gallery (type, duration, name); transcript (keyword, semantic, timestamp)
- **Vision** — CV frame analysis (object, face, scene); on-screen text-region detection (locates chyrons / lower-thirds / burned-in captions so reframing avoids covering them)
- **Intelligence** — narrative peaks, speaker diarization, sentiment, pacing
- **Jobs** — async job status polling

### ✂️ Structural editing
- **Layers** — insert / update / replace / delete (video, audio, image, text, shape, solid, adjustment, group, null, light, vfx, visualizer, lottie)
- **Timing** — trim, split, retime (slow-mo 0.5×, fast-forward 2×, freeze-frame, `frame_blending: "pixel_motion"` bidirectional pyramidal Lucas-Kanade optical flow & `"frame_mix"`), reverse, stabilize
- **Arrange** — reposition, sequence, snap to transcript word boundaries
- **Assemble** — multi-cam sync + automatic angle switching, montage assembly (shot discovery + sequencing from source footage), slideshow generation, chapter markers, SRT import
- **Safety** — gap healing, audio normalize, duration reconcile (pre-export pass), multi-step undo / redo

### 🎬 Visual editing
- **Color grade** — brightness, contrast, saturation, hue, lift/gamma/gain, monotone cubic RGB curves, CMYK per-hue selective color, 5-point histogram levels, LUT / film-look presets (including your own `.cube` 1D/3D files), auto color, shot-to-shot color matching, vignette, chromatic aberration
- **VFX, distort & optics** — 368 procedural VFX presets + ordered multi-effect stacks (up to 4 chained effects per layer), depth-map-driven camera lens blur (polygonal iris bokeh + highlight bloom), optical lens flares, After Effects two-tone threshold glow, AE distort & noise/grain suite (`turbulent_displace`, `optics_compensation`, `bulge`, `twirl`, `corner_pin`, `displacement_map`, `fractal_noise`, `match_grain`), linear-sRGB mipmapped downscaling, always-on 180° velocity-gated shutter-integral motion blur, layer echo motion trails, film burn, bloom, rain, dust, smoke, fire, explosion, lightning, snow, glitch, scanlines, grain, slit-scan, glassmorphism, bokeh, portal, …
- **Transitions** — 168 named transitions (wipes, whips, twitch cut hits, light-band reveals, glitches, CRT power-off, …)
- **Editing techniques** — speed ramps, time remap, optical-flow `pixel_motion` frame interpolation, posterize time, J/L, match, and smash cuts, non-destructive warp stabilization (smooth camera path + border-hiding auto-scale), AI outpainting to a new aspect ratio, eye-contact correction, face retouch
- **Composite** — Keylight-grade screen color key (with despill, clip black/white, softness, shrink/grow), two-stage Matte Choker (`matte_choke_1` / `matte_choke_2`), foreground Light Wrap, Lab/YUV/RGB color range key, ultra spill suppression (`spill_suppress_method: "ultra"`, `spill_replace_color`), AI background removal (alpha matte), custom SVG Bezier masks, feathered/inverted mattes, track mattes (`alpha`, `inv_alpha`, `luma`, `inv_luma`), and universal behind-subject occlusion
- **Blend & opacity** — all 29 After Effects blend modes (multiply, screen, overlay, color dodge / burn, classic dodge / burn, linear burn / light, vivid / pin light, hard mix, difference, exclusion, subtract, divide, hue / saturation / color / luminosity, additive) + per-layer & group opacity
- **Shape & transform** — native shape layers with arc-length Trim Paths, After Effects Repeater (per-copy offset/scale/rotation, opacity ramp), boolean Merge Paths (`add`, `subtract`, `intersect`, `exclude_intersections` across `shape_paths[]`), linear & radial shape gradients, miter/bevel/round stroke joins & caps with miter limit, shape modifiers (pucker & bloat, round corners, zig zag, wiggle paths, offset paths), clip shapes (circle, dome, star, hexagon, polygon), crop, 3D rotation / perspective, 3D Null parenting chains (`type: "null"`, `parent_id` up to 8 levels), roving/hold/continuous (`C1`)/easy-ease/`loop_in`/`loop_out` spatial Bezier motion paths with auto-orient, and graph-editor velocity/influence easing on a 60 fps default motion-design timeline
- **Lighting & 3D Camera DOF** — up to 8 3D scene lights (`point`, `spot`, `directional`, `ambient` with `cone_angle`, `softness`, `falloff`, `radius`, `target`) illuminating 3D-transformed layers, plus physical 3D camera Depth of Field (`camera_dof_enabled`, `camera_focus_distance`, `camera_aperture`, `camera_focal_length`)
- **Reframe & layout** — caption-safe vertical reframe (9:16) + vertical montage, split screen (top/bottom, L/R, PiP, grid)
- **Track** — 2D feature-region tracking (position, rotation, scale), live null parenting, planar corner-pinning, monocular 3D camera solve, face tracking with zoom-follow, hand tracking (an overlay follows the palm), branding overlays
- **Camera** — keyframed 3D camera moves (push-in, orbit, drift) with depth-based parallax and focus pull

### 📊 Motion graphics & data viz
*Every graphic is placed clear of faces and reviewed by an AI critic before it reaches the timeline:*
- **Data** — transcript-driven charts (bar, line, pie), stat callouts, animated counters
- **Lower-thirds & cards** — lower-thirds, 76 title / chapter / editorial graphic templates, real 3D extruded bevelled titles (with PBR materials, environment lighting, and camera moves), checklists, keyword pills
- **Diagrams** — flowcharts, timelines, geo callouts
- **Layouts** — collage layouts, any-layer behind-the-subject occlusion, sticker cut-outs
- **Films** — standalone motion-graphic films from one sentence: 2D motion design and 3D character films with camera moves, lighting, music, and sound design
- **CTAs** — animated subscribe / call-to-action buttons

### 💬 Captions & text
- **Generate** — auto-captions from the transcript
- **Style** — built-in templates (Hormozi, Spotlight, Karaoke, phrase lockups, two-line podcast looks, …), or an AI director that picks/generates one at runtime
- **Scripts** — Latin, Indic, Arabic, Cyrillic, and Greek text
- **Animate** — per-word animations (typewriter, slide, fade, scale, rotate, bounce, flip, swing, elastic, blur, glitch, wave — each with a matching exit) plus stacked After Effects `text_animators[]` (`ramp_up`, `ramp_down`, `triangle`, `round`, `smooth` selectors, `based_on: chars | chars_no_spaces | words | lines`, `anchor_point_grouping`, per-character 3D `rotate_x` / `rotate_y` / `rotate_z`, per-character `fill_color` / `stroke_color` / `tracking` / `blur`, and wiggly selectors)
- **Typography** — crisp scalable glyphs (MSDF), stroke / outline, drop shadow, gradient fill, background pill / box, per-word karaoke fill + underline + active-word glow
- **Shape** — curved text paths (`circle`, `arc`, `wave`, `custom` SVG with perpendicular & force-alignment controls), Lottie playback control

### 🎵 Audio
- **Clean up** — remove silences, breaths, filler words; word-level mute/cut
- **Mix** — auto-duck (sidechain music vs voice), loudness (LUFS) normalize + true-peak limiting, denoise, crossfade, EQ presets (bass-boost, vocal-clarity, warm, bright), vocal / instrumental separation
- **Library** — a reviewed, licensed music and sound-effects library; music fitted to the video length; sound design (effects on cuts and beats, room tone)
- **Generate** — SFX, music (mood/genre/BPM), voiceover (TTS or cloned voice), voice conversion
- **Dub** — translated dubs in a cloned voice, lip-synced to the speaker with measured mouth-to-audio sync; the dub is verified by listening to it (language, intelligibility)
- **DJ mix** — several tracks as one beat-matched, harmonically mixed program (tempo and musical key measured per track); music structure (sections, drops) measured from the audio
- **Sync** — external master audio alignment (timecode / explicit offset)
- **Visualize** — waveforms (bars, wave, circular)

### 🔒 Privacy & cleanup
- **Faces** — blur all faces or background-only
- **Regions** — privacy redaction (blur / cover)
- **Language** — profanity cleanup (mute / bleep)
- **Layout** — safe-zone repair

### ✨ Async generation
- **Video** — AI video / B-roll (duration + aspect)
- **Images** — AI images (single or batch at timestamps), generative image edit, auto-thumbnail extraction
- **Audio** — AI music (prompt + duration + mood + genre + BPM), AI voiceover (TTS or cloned voice library)

### 🚀 High-level presets
- **Viral** — vertical + captions + silence removal + tracking + word emphasis
- **Cinematic director** — dynamic zooms + cinematic grade + mood camera moves
- **Emphasis system** — keyword detection + coordinated scaling / glow / pulse
- **Pacing optimizer** — filler + silence + low-energy removal for retention

### 📦 Export
- **MP4 & ProRes 4444 `.mov`** — 8-bit or 10-bit HEVC (`bit_depth: 10` with TPDF dithering) MP4/GIF up to 4K 60fps, or ProRes 4444 straight-alpha `.mov` (`format: "mov"`)
- **Viral-clip batch** — auto-segmented short-form, packaged as a ZIP
- **Multi-platform pack** — TikTok + Reels + Shorts + YouTube + Instagram in one pass

### ✅ Also shipped
- On-screen text, logo, and watermark removal
- On-screen text recognition (OCR), enabling find-and-replace on burned-in text

---

## Goals & briefs

With [autonomous mode](#autonomous-mode-hosted-endpoint-opt-in-locally) on, `autonomous_edit` accepts anything from a five-word command to a five-hundred-word creative brief.

**1. Direct commands** — a single edit, single result. The [What it does](#what-it-does) examples above are all direct commands.

**2. Open-ended goals** — hand the agent a *goal* instead of a command; it inspects the asset, then proposes a plan:

```text
"Watch this and tell me how to make it more engaging for TikTok"
"Look at the first 30 seconds and suggest 3 ways to hook the viewer"
"Review this footage and propose edits to tighten the pacing"
```

**3. Full creative briefs** — multi-step orchestrations executed end-to-end. The agent plans the edit, executes each step, verifies the result on the rendered frames, and exports every requested format. Use SSE to watch each step land in real time.

<details>
<summary>Example brief (~20 actions composed in one planned run)</summary>

> Transform this video into a viral social media documentary. Start by trimming the first 3 seconds and last 5 seconds to remove dead air. Apply a cinematic color grade with warm tones and high contrast. Generate auto-captions with bold yellow text and black outline, positioned bottom center. Add a dynamic zoom-in on the main subject during the first 10 seconds. Insert 3 contextual b-roll clips where the speaker mentions visual concepts. Apply face tracking to keep the subject centered when converting to vertical 9:16 for TikTok and Reels. Add an upbeat background track that matches the energy, with auto-ducking when the speaker talks. Remove all silence gaps longer than 0.5 seconds. Apply a subtle vignette. Add my logo watermark top-right at 80% opacity. Generate a custom thumbnail from the most expressive frame with bold "MUST WATCH" text. Create an animated subscribe button that appears at 5 seconds and pulses. Add whoosh SFX for transitions. Apply noise reduction. Split at 30 seconds to insert a 2-second transition. Add animated counter overlays for key statistics. Blur background faces for privacy. Export in 1080p for YouTube plus optimized TikTok, Reels, and Shorts versions with platform-specific aspect ratios.

</details>

No timeline UI, no per-step API calls, no glue code on your side.

---

## API reference

Base URL: `{LEVEA_API_URL}` (production: `https://api.livecore.ai`). Auth on every request:

```http
Authorization: Bearer {LEVEA_API_KEY}
```

All paths are under `/api/v1/misc/openclaw`.

| Endpoint | Purpose |
|---|---|
| `POST /v1/execute` | Run `autonomous_edit` (the main entry point) |
| `POST /v1/queue-edit` | Fire-and-forget async edit |
| `GET  /v1/jobs/{jobId}` · `GET /v1/task-status/{taskId}` | Poll async render / generation jobs |
| `GET  /v1/projects/{id}/active-task` | The project's in-flight task, if any |
| `GET  /v1/tools` · `GET /v1/health` | List tool names · health check |
| `/v1/brands` · `/v1/projects` · `/v1/assets/*` | Brand-kit / project / asset CRUD — list · get · create · update · delete |
| `/v1/caption-templates` (+ `/apply`, `/save-current`) | Caption-template CRUD + apply |

Each management group above is also exposed as a typed MCP tool (see [Tools the AI sees](#tools-the-ai-sees)). The REST API and the hosted MCP endpoint keep autonomous mode; the local MCP server lists it as [opt-in](#autonomous-mode-hosted-endpoint-opt-in-locally).

> `LEVEA_API_URL` is the bare host `https://api.livecore.ai` — not a full path, not `livecore.ai`, and not the in-product `/api/v1/misc/editor/` route.

### Request

Every edit goes through one tool — `autonomous_edit`. Pass a natural-language description; the agent plans, executes, verifies, and exports. No tool list to memorize, no structured params to learn.

```bash
curl -sS -X POST "$LEVEA_API_URL/api/v1/misc/openclaw/v1/execute" \
  -H "Authorization: Bearer $LEVEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "autonomous_edit",
    "params": {
      "prompt": "Make this a TikTok-ready viral clip: vertical reframe, bold captions, remove silences, motion-track the speaker, and export."
    },
    "project_id": "my-project"
  }'
```

`prompt` is the only required field. Everything else is optional:

<!-- edit-contract:start (generated from contract/edit-contract.json — edit that file, then run node scripts/sync-contract.mjs) -->
| Field | What it does |
|---|---|
| `prompt` | Description of the video edit to perform, in the user's own words. (**required**) |
| `project_id` | Project identifier returned by a prior call; reuse it for every follow-up edit on the same video. |
| `video_url` | Public source video URL when starting a new project. |
| `assets` | Input media (video, image, audio) as public HTTP/HTTPS URLs. |
| `reference_text` | Any script, notes, outline or document text the user gave for this video, in full (Levea cannot see your conversation). |
| `scene` | Existing scene/timeline state to continue editing (advanced). |
| `captionTemplatePreset` | Caption template id to apply: a builtin slug (e.g. `hormozi`, `viral-pop`, `karaoke`) or a saved template id. With the MCP server, `list_caption_templates` lists the exact ids; elsewhere, name the look in the prompt. |
| `captionTemplateMode` | How to apply `captionTemplatePreset`: one of `add`, `recreate`, `style`, `translate`, `clear`, `remove_fillers`. |
| `workingMemory` | `workingMemory` from an earlier edit result on this project; send it back unchanged to continue from that turn. |
| `attachedImages` | Reference image URLs for planning (style, branding). |
| `style_reference_url` | A reference video whose editing style the result should match (pacing, captions, framing, zooms, transitions, grade). |
| `skills` | Your own saved skills (save_skill) to apply to this edit, as "user/<slug>" ids. Skills saved with apply: always are applied to every edit without being named. |
| `flaggedIssues` | Specific problems the user flagged that this run must fix. |
| `brandId` | Brand kit to apply to this call. |
| `projectBrandId` | Default brand kit for the project; persists across calls. |
| `core_only` | Return only rendering-essential scene fields (smaller responses). |
<!-- edit-contract:end -->

### Response

```json
{
  "type": "success | partial_success",
  "tool": "autonomous_edit",
  "success": true,
  "partial": false,
  "status": "completed | failed | awaiting_input",
  "scene": { },
  "reply": "Human-readable summary of what changed",
  "message": "Short status message",
  "videoUrl": "https://.../output.mp4",
  "jobId": "12345",
  "viral_clips": [ ],
  "zip_url": "https://.../clips.zip",
  "activeTasks": [ ],
  "pendingAsyncJobs": [ ],
  "verificationPassed": true,
  "verificationIssues": [],
  "verificationReport": { "status": "verified", "repairs": [], "counts": { "failedVerification": 0, "repairsAttempted": 0 } },
  "qualityNotes": [],
  "quality": {
    "score": 0.94,
    "stepsTotal": 7,
    "stepsFailed": 0,
    "hasExportedMedia": true,
    "mediaReachable": true
  },
  "processingTime": 12.3,
  "workingMemory": { }
}
```

`status: "awaiting_input"` (`type: "awaiting_input"`) means the editor asked a question instead of starting a run: nothing was changed. It is returned when the brief needs media the project does not have yet (for example "reframe this to 9:16" on an empty project) or when the user says the files are still coming ("I'll share the footage and a reference"). The brief is kept for that project for up to 3 days; the next call on the same `project_id` that brings the media (`video_url` / `assets`) runs it.

`jobId` is the numeric `task_id` (a string of digits), not a `task_`-prefixed value. `quality` is a calibrated post-run score block; `partial` is the top-level partial-success flag (mirrors `type: "partial_success"`).

### SSE streaming

Set `Accept: text/event-stream` or `?stream=true`. Notable event types:

| Event | Meaning |
|---|---|
| `heartbeat` | 15s keepalive |
| `status` · `phase` | Phase / status transitions |
| `thought` · `reasoning_chunk` | Per-step reasoning visibility |
| `tool_call` · `tool_result` | Action started / finished |
| `background_job_completed` | Async job done |
| `success` / `partial_success` / `awaiting_input` | Terminal payload |
| `error` | Terminal failure |

### Async job lifecycle

Generation actions return immediately with a `jobId`. Poll until terminal:

```bash
JOB_ID=$(jq -r '.jobId // .activeTasks[0].intent.job_id' /tmp/result.json)
while true; do
  STATUS=$(curl -sS "$LEVEA_API_URL/api/v1/misc/openclaw/v1/jobs/$JOB_ID" \
    -H "Authorization: Bearer $LEVEA_API_KEY" | jq -r '.status')
  echo "Status: $STATUS"
  case "$STATUS" in completed|succeeded|failed|error|cancelled) break;; esac
  sleep 5
done

curl -sS "$LEVEA_API_URL/api/v1/misc/openclaw/v1/jobs/$JOB_ID" \
  -H "Authorization: Bearer $LEVEA_API_KEY" | jq '.result'
```

### Auto-export

After any **mutating** tool call that changed the scene (including partial successes), if no export is already queued the route auto-fires one **synchronously** — so the response carries a real `videoUrl`. Read-only and conversational `autonomous_edit` calls do **not** trigger auto-export.

### Verification report

Every edit result carries `verificationReport`: `status` is `verified` (approved on the rendered frames), `rejected`, `unverified` (no verdict could be reached; the edit is kept but never reported as verified), or `not_applicable`, plus every task that failed its check, what the repair loop tried, and whether it was repaired. `qualityNotes` lists advisory notes.

---

## Who it's for

| Audience | What they get |
|---|---|
| **Creators & influencers** | Long videos → TikToks / Reels / Shorts · auto-captions · viral-clip generation · AI thumbnails |
| **Podcasters** | Video-podcast highlights · audiograms · multi-cam editing · silence + filler-word removal |
| **Marketers & agencies** | Ad creation at scale · social-first repurposing · brand-overlay automation · multi-platform exports |
| **Educators & course creators** | Tutorial editing · auto-chapters · title / chapter cards · auto-captions · word-level emphasis |
| **YouTubers** | Long-form → Shorts pipeline · thumbnail generation · intro/outro automation · chapter markers |
| **Sales & SaaS** | Product demos · walkthrough highlights · cloned-voice narration |
| **Event teams** | Webinar / conference highlights · multi-cam stitching · speaker spotlight reels |
| **Faith & community** | Sermon clips for social · message highlights · multi-platform packaging |

---

## vs. legacy editors

| | Legacy (Premiere, DaVinci, CapCut, Descript) | Levea MCP Server |
|---|---|---|
| **Interface** | Drag, drop, keyframe by hand | One sentence; the agent does the rest |
| **Auto-analysis on upload** | Manual scene detection + subtitles | Faces, speakers, shots, on-screen text regions, mattes detected automatically |
| **"Make this viral"** | You build the workflow | Single preset — vertical + captions + silences + tracking |
| **Face search** | Filename search | "Find every clip where Alex appears" across the project's clips |
| **Background replace** | Key out, find background, composite | One call |
| **Broadcast-grade audio** | Manual loudness metering + EQ | Auto LUFS loudness-normalized + true-peak limited, music auto-ducked under speech |
| **Editorial reasoning** | You decide the climax | Agent surfaces narrative peaks and reaction moments |
| **Verification** | You eyeball it | Verifier runs after execution; auto-repairs on failure |
| **Multi-platform export** | One render per ratio | TikTok + Reels + Shorts + YouTube + Instagram in one pass |
| **Extensibility** | Plugins call external binaries | Typed tools called by name |

This isn't an editor with AI features bolted on — it's an autonomous agent that finishes the edit for you.

---

## Safety & limits

- **Beta** — outputs can be wrong. Preview every result before sharing. Every call is saved as a new project version (`UNDO` / `restore_version`); to check a plan before it runs, send it to `execute_batch` with `dry_run: true`.
- OAuth or API-key authentication on every request.
- Destructive actions (mass deletes, clears) require explicit confirmation params.
- Direct calls are validated before they run. In autonomous mode, output is verified after execution; auto-repairs on failure.
- Concurrent identical requests are deduplicated server-side.
- Rate-limited per account. Read-only questions take seconds; a simple edit with export takes a few minutes; a full edit with motion graphics, music, and export can take 10–20 minutes.
- Long calls outlive a single MCP request: a direct call (`execute_action` / `execute_batch` / `render_preview`) waits up to 5 minutes (`LEVEA_REQUEST_TIMEOUT_MS`); one still running then answers status `running` with a `dc_…` taskId that `check_task_status` reads, and an identical resend waits for it (it is never run twice).
- A waiting status check (`check_job_status` / `check_task_status` with `wait: true`) waits up to 25 s (`LEVEA_STATUS_WAIT_MS`); a job still running then answers with its status and percent and a "still running" line, so one check never outlasts an MCP host's tool timeout. `check_task_status { task_id: "dc_…", detail: "full" }` returns a finished direct call's full reply (every step receipt).
- In autonomous mode, `autonomous_edit` waits up to 5 minutes (`LEVEA_REQUEST_TIMEOUT_MS`) and `autonomous_edit_streaming` up to 30 (`LEVEA_STREAM_TIMEOUT_MS`), then return `status: "running"` with the `project_id`; the edit keeps running, and `get_active_task` follows it. For full edits, `queue_edit` + `check_task_status` is the most robust path.

---

## Supported media

| | Formats |
|---|---|
| **Video in** | MP4, MOV, WebM (HTTP/HTTPS URLs, YouTube URLs, gallery IDs) |
| **Image in** | JPG, PNG, WebP |
| **Audio in** | MP3, WAV, M4A, AAC (or extracted from video) |
| **Output** | MP4 or GIF (export), ZIP (viral clips / multi-platform bundles) |
| **Long sources** | Long podcasts and webinars are supported; short-form requests are trimmed to the hook first, so heavy processing runs only on the kept segment |
| **Recommended resolution** | 1080p or 4K; canvas configurable per project |

**Links the editor cannot download.** When a source link cannot be fetched, the failure names a typed code and a plain-language fix instead of retrying. These are final: resending the same link gives the same answer, so ask the user for another link or a direct upload (`asset_upload_url`).

| Code | Meaning |
|---|---|
| `REMOTE_SOURCE_UNAVAILABLE` | The platform will not serve the video to anyone: private, blocked in this region or on copyright grounds, or its owner disabled playback outside the platform (for example a YouTube video with embedding turned off) |
| `REMOTE_SOURCE_NOT_FOUND` | Deleted, mistyped, or not shared |
| `REMOTE_SOURCE_ACCESS_DENIED` | Not shared publicly (set Drive sharing to "Anyone with the link can view") |
| `REMOTE_SOURCE_QUOTA_EXCEEDED` | Google Drive's download quota for that file was hit (copy it to your own Drive and share the copy). This one can clear later |
| `REMOTE_SOURCE_PRIVATE_ADDRESS` | The link points at a private or internal network address |
| `REMOTE_SOURCE_STORAGE_FOLDER` / `REMOTE_SOURCE_ARCHIVE` | A storage folder or a zip archive was given where one media file is expected |
| `SOURCE_MEDIA_INVALID_DATA` | The file downloaded but cannot be decoded (corrupt, truncated, or not audio/video) |

A clip with no speech (music, ambience) is reported as having no speech rather than as a transcription failure.

---

## Links & channels

| Channel | Identifier / link |
|---|---|
| npm (MCP server) | [`levea-mcp-server`](https://www.npmjs.com/package/levea-mcp-server) |
| MCP Registry | `io.github.brajendrak00068/levea-mcp-server` ([registry](https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server)) |
| ClawHub plugin | [`openclaw-ai-video-editor`](https://clawhub.ai/brajendrak00068/plugins/openclaw-ai-video-editor) |
| ClawHub skill (agentic) | [ai-agentic-video-editor](https://clawhub.ai/brajendrak00068/skills/ai-agentic-video-editor) |
| ClawHub skill (Levea brand) | [levea-ai-video-editor](https://clawhub.ai/brajendrak00068/skills/levea-ai-video-editor) |
| Sign up + API keys | [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=npm&utm_medium=listing&utm_campaign=mcp) |
| API base | `https://api.livecore.ai` |

> Versions aren't pinned here — `npx -y levea-mcp-server` and the ClawHub listing always pull the latest, and the linked npm / ClawHub pages show the current version. You never need a specific number.

**Support** — setup help, integration questions, or issue reports: [brajendra@livecore.ai](mailto:brajendra@livecore.ai) or [GitHub issues](https://github.com/brajendrak00068/agentic-ai-video-production/issues).

**Privacy & telemetry** — edits send your prompt, source URLs, and project ids to the Levea API. The client also sends a tiny anonymous usage ping (event name, client version, whether a key is set; never prompts, media, or keys). Turn it off with `LEVEA_TELEMETRY=off`. See the [privacy policy](https://www.livecore.ai/privacy).

**License** — MIT
