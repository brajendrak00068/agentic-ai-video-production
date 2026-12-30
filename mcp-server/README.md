# Levea MCP Server

> **The video editor for AI agents — Claude, ChatGPT, Perplexity, Cursor, Codex and any MCP client get a real editor: cuts, captions, vertical reframes and exports, with rendered-frame previews.** Your agent plans the edit; Levea's direct tools run each canonical action exactly as given, render real GPU frames to check it, and export the MP4. Open-source MCP server connecting AI agents (Claude, ChatGPT, Cursor, Cline, OpenClaw, Hermes) to the Levea cloud GPU editor.

[![npm](https://img.shields.io/npm/v/levea-mcp-server?label=npm%20levea-mcp-server)](https://www.npmjs.com/package/levea-mcp-server)
[![MCP Registry](https://img.shields.io/badge/MCP%20Registry-levea--mcp--server-orange)](https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server)

> **Beta.** The agent can make mistakes. Preview every output before publishing or sharing. Every call is saved as a new project version, so `UNDO` / `restore_version` bring an earlier state back.

---

## Why Use Levea Instead of Local `ffmpeg`, Python, or Standalone HTML/DOM Video Tools?

Levea goes further across the whole workflow: it runs **2D and 3D motion graphics** *inside* its cloud **GPU NLE timeline**, alongside computer vision and GPU video shaders:

| Capability | Raw `ffmpeg` / MoviePy (local) | HTML/DOM video tools (headless Chrome, e.g. HyperFrames) | **Levea MCP (`livecore.ai` cloud GPU NLE + motion graphics)** |
| :--- | :--- | :--- | :--- |
| **Real-Time 3D Camera & Volumetric Shaders** | ❌ 2D filters; no 3D scene, camera or depth-of-field | ✅ Three.js / WebGL scenes, captured frame by frame | ✅ **Real-time 3D GPU engine**: physical 3D camera (`FOV`, aperture DOF bokeh, focus pull), 3D volumetric & raymarched shaders, god rays, anamorphic flares, ACES Filmic tone mapping & 3D particles |
| **4K UHD Cloud Export (up to 60fps)** | ⚠️ Exports 4K on your own computer, using its video chip where it has one; speed depends on your machine and filters | ⚠️ 4K by capturing browser frames, on your computer or on a cloud renderer (HyperFrames has one) | ✅ **Cloud GPU streaming compositor**: native **1080p, 2K & 4K (`3840×2160`) UHD** exports at up to **60fps** |
| **Cloud Computer Vision Models** | ⚠️ Shot detection and, in recent builds, Whisper transcription; no built-in face, speaker, hand or depth tracking workflow | ⚠️ Not part of the browser page; you add separate tools for transcription, mattes or tracking | ✅ **Dedicated cloud vision models**: face/speaker re-ID, 68-point face landmarks, full-body pose & hand tracking, video depth, hair-accurate AI matting, dense point tracking, scene OCR, shot detection, watermark inpainting, optical-flow slow-mo, 4× super-resolution & lip-sync |
| **9:16 Active-Speaker Reframe** | ❌ No active-speaker tracking: you set the crop yourself (`crop=ih*9/16:ih`), so a moving speaker can drift out of frame | ❌ You position and keyframe the crop yourself | ✅ **68-point face & active-mouth tracking** per frame + auto 2-up split-screen |
| **3D Camera Tracking & Hand Tracking** | ⚠️ 2D stabilization (`deshake`, `vidstab`); no 3D camera solve or hand tracking | ❌ No 3D camera solve or hand tracking on footage | ✅ **3D camera solve**, world-space 3D layer pinning, hand palm tracking, 2D region tracker, non-destructive stabilizer (smoothed camera path, border-hiding zoom, rolling-shutter correction) & AI person mattes |
| **Green Screen & GPU VFX Compositing** | ⚠️ `chromakey` with `despill`, 3D LUTs (`lut3d`) and `xfade` transitions; no light wrap or depth-aware bokeh, and you tune every filter by hand | ⚠️ CSS / WebGL effects and shader transitions; keying footage takes your own shader or a separate tool | ✅ **Cloud GPU compositor**: Keylight-grade despilled keying, two-stage Matte Choker, foreground Light Wrap, depth bokeh, AE distort & fractal noise shaders, GPU VFX presets, 168 transitions, `.cube` 3D LUTs & always-on 180° shutter motion blur |
| **Kinetic Captions (Template Library)** | ⚠️ Styled subtitles through ASS / `drawtext`; nothing keeps them off a face | ⚠️ Animated captions from components or your own CSS; you check them against faces yourself | ✅ **GPU kinetic templates** (`hormozi`, `mrbeast`, `karaoke`) + measured **face/chin & TikTok safe-zone solver** |
| **Multicam Podcast & Broadcast Audio** | ⚠️ Ducking (`sidechaincompress`), loudness (`loudnorm`) and silence detection by sound level, not by word; no multicam speaker switching | ⚠️ Audio tracks and mixing, but no multicam sync or speaker switching | ✅ **Waveform multicam sync**, ASR word-boundary cuts, filler removal, automatic music ducking, loudness mastering (−14 LUFS for most platforms), stem separation & lip-synced dubbing |
| **Motion Graphics & 3D Rigs** | ❌ Text and simple shapes only | ✅ Full HTML/CSS/GSAP/Three.js compositions | ✅ **Included natively** — 2D/3D motion graphics, 3D Null parenting rigs, 3D lights, physical camera DOF, stacked 3D text animators & After Effects shape layers (Trim Paths, Repeaters, Merge Paths, gradients), composited *over* real tracked footage |
| **Human Final Polish (GUI)** | ❌ Edit the command and re-encode | ⚠️ Edit the code, or a studio where the tool has one (HyperFrames does), then re-render | ✅ **1-Click `livecore.ai` Web Studio**: scrub multi-source timelines, drag captions, or swap templates without re-rendering |

`ffmpeg` gives you filters, and HTML tools are the more flexible choice for code-driven motion design. Levea looks at the footage and does the whole edit.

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
| Perplexity | Open [Levea on Perplexity](https://www.perplexity.ai/plugins/connectors/levea) → **Connect** → sign in |
| Cursor | `{"mcpServers":{"levea":{"url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` in `~/.cursor/mcp.json` |
| Windsurf | `{"mcpServers":{"levea":{"serverUrl":"https://api.livecore.ai/api/v1/misc/mcp"}}}` in `mcp_config.json` |
| Cline | `{"mcpServers":{"levea":{"type":"streamableHttp","url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| OpenClaw | `openclaw mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --transport streamable-http --auth oauth --oauth-scope levea`, then `openclaw mcp login levea`. With an API key instead: the ClawHub plugin `openclaw-ai-video-editor` |
| Hermes | `hermes mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --auth oauth` |

**2. Sign in** — the client opens the Levea sign-in page once (free account at **[livecore.ai](https://livecore.ai/?openclaw=1&utm_source=npm&utm_medium=listing&utm_campaign=mcp)**).

**3. Use it** — say to your AI: *"Use Levea to generate 5 viral clips from this video, add captions, reframe vertical."* Your agent plans the edit; the direct tools execute each action exactly as given and report what happened:

1. `search_tools` — finds the canonical actions and read tools for the request (with a `query`, matching actions come back with their parameter specs).
2. `get_action_schema` — an action's full parameter schema (`actions: [...]` for several).
3. `execute_batch` — runs the ordered `{ action, params }` steps. `video_url` (or `assets`) on the first call creates a project and returns its `projectId`; pass `project_id` on every later call. The whole batch is validated before anything runs.
4. `render_preview` — GPU-composited JPEG frames of the timeline at the `timestamps` you pass.
5. `execute_action` with `action: "EXPORT_VIDEO"` — renders the MP4 and returns its `videoUrl` (or a `jobId` for `check_job_status` while it still renders).

A full edit takes minutes, not seconds; see [Safety & limits](#safety--limits).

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
| OpenClaw | `openclaw mcp add levea --command npx --arg -y --arg levea-mcp-server --env LEVEA_API_KEY=...` |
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

Same backend and the same tools. OAuth-capable clients (Cursor, Grok Bot, Claude.ai, ChatGPT, Perplexity) register dynamically and open the Levea browser sign-in flow automatically with the `levea` scope — **no API key or client ID is needed** for both listing tools and running video edits. Non-OAuth clients can pass `Authorization: Bearer <LEVEA_API_KEY>` (or `?apiKey=...`). Every request is authenticated; an unauthenticated call returns `401` with `WWW-Authenticate: Bearer realm="levea", resource_metadata="https://api.livecore.ai/.well-known/oauth-protected-resource/api/v1/misc/mcp", scope="levea"`.

Every client calls the **same backend**: this MCP server, the hosted endpoint, the OpenClaw and Hermes plugins, and the ChatGPT action share one tool contract.

### Two hosts — don't confuse them

| Host | Use |
|---|---|
| **https://api.livecore.ai** | Functional API (the stdio server's default `LEVEA_API_URL`). The client appends `/api/v1/misc/openclaw/v1/execute` automatically — never put a full path here. |
| **https://livecore.ai** | API-key portal (UI). Get your key here. Do **not** use as `LEVEA_API_URL`. |

> Env vars (stdio fallback only) are `LEVEA_API_URL` / `LEVEA_API_KEY`.

### Tools the AI sees

Your agent drives the **210+ canonical actions**, **read/inspection tools** and **200+ editing craft skills** directly, with GPU screenshot inspection, plus typed state-management and polling tools. The direct tools are the way agents edit: `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO`. With [autonomous mode](#autonomous-mode-hosted-endpoint-opt-in-locally) on (local package only), an agent that can't run its own look-and-fix loop can instead delegate a whole brief; those tools are listed after the direct ones.

<!-- surface:start name=surface-summary -->
`levea-mcp-server` 0.8.22 lists **37 tools** — the same on the hosted endpoint and with `npx -y levea-mcp-server`. Your agent plans the edit and the direct tools run it: `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`.
<!-- surface:end -->

<!-- surface:start name=tool-groups -->
| Group | Tools |
| --- | --- |
| **Plan & inspect** | `search_tools`, `get_action_schema`, `source_map`, `timeline_view` |
| **Edit & look** | `execute_action`, `execute_batch`, `render_preview` |
| **Craft skills** | `search_skills`, `load_skill`, `read_skill_resource` |
| **Your own skills** | `save_skill`, `delete_skill` |
| **ShaderFX (your own WGSL GPU effects)** | `create_shader_effect`, `list_shader_effects`, `apply_shader_effect`, `delete_shader_effect` |
| **Jobs & tasks** | `check_job_status`, `check_task_status` |
| **Caption templates** | `list_caption_templates`, `apply_caption_template`, `save_caption_template`, `save_current_caption_template`, `delete_caption_template` |
| **Brand kits** | `list_brand_kits`, `get_brand_kit`, `create_brand_kit`, `update_brand_kit`, `delete_brand_kit` |
| **Projects** | `list_projects`, `get_project`, `create_project`, `delete_project` |
| **Assets** | `asset_upload_url`, `list_assets`, `delete_asset`, `transcribe_asset` |
| **Diagnostics** | `editor_health` |

37 tools. Read tools such as `timeline_view`, `list_layers`, `query_transcript` and `measure_audio` also run inside `execute_batch` / `execute_action`; `search_tools` lists them.

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.22); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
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
| `check_task_status` | **Check task status.** Poll a direct call that answered status "running" or that finished (taskId "dc_…" = an edit reply's callId: waits up to ~50 s; once finished its result is that call's compact reply, detail: "full" returns its full reply — every step receipt — without running it again). | read-only |
| `list_caption_templates` | **List caption templates.** List primary caption templates by default. | read-only |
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

Full input schemas: `tools/list` over MCP, or [`mcp-server/surface/default/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface/default) (one JSON file per tool).

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.22); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
<!-- surface:end -->

</details>

Every direct tool call (`execute_action` / `execute_batch`) includes automatic parameter validation, async asset completion, safe-zone checks, timeline reconciliation, and layout de-stacking.

### No autonomous mode

Your agent plans the edit and the direct tools run it, on every surface. Levea's former autonomous tools (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) were removed, along with the `LEVEA_ENABLE_AUTONOMOUS` variable; a client that still calls one of the removed tools gets a tool error that names the direct-tool loop: `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`.

### How Skills Work & How to Use Your Own Custom Skills (`SKILL.md`)

1. **200+ Built-In Craft Skills (`search_skills` → `load_skill` → `read_skill_resource`):**
   - Your agent can call `search_skills` (e.g. `query: "captions"`, `"color"`, `"podcast"`), call `load_skill` to pull the full `SKILL.md` craft playbook into its context, and call `read_skill_resource` to inspect reference guides or templates before running `execute_action` / `execute_batch`.
2. **Installable Client Skills (`npx skills add brajendrak00068/agentic-ai-video-production`):**
   - Ready-made `SKILL.md` packages in [`skills/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/skills) (e.g. `levea-ai-video-editor`, `viral-clips-generator`, `tiktok-reels-shorts-editor`, `auto-captions-subtitles`, `multicam-podcast-video-editor`, `silence-removal-audio-cleanup`, `ai-b-roll-motion-graphics`, `after-effects-motion-graphics`, `vfx-compositing-keying`, `motion-tracking-stabilization`, `shaderfx-effects`).
3. **Bring Your Own Custom `SKILL.md`:**
   - Drop a custom `SKILL.md` into `.claude/skills/<name>/SKILL.md` (Claude Code), `.cursor/skills/<name>/SKILL.md` (Cursor), `~/.openclaw/skills/<name>/SKILL.md` (OpenClaw), or `~/.hermes/skills/<name>/SKILL.md` (Hermes).
   - Encode your channel's `brandId`, `captionTemplatePreset` (e.g. `hormozi`), `style_reference_url`, and an exact `execute_batch` + `render_preview` action sequence. Your agent can even call `load_skill` inside your custom skill to combine Levea's built-in craft rules with your own house rules.

4. **Upload Your Skill to Your Levea Account (`save_skill`) — the editor edits in your style:**
   - `save_skill({ path: "~/.claude/skills/my-style" })` (local `npx levea-mcp-server`: reads `SKILL.md` and its text files such as `references/*.md`) or `save_skill({ skill_md: "---\nname: my-style\n…" })` (any client) saves it as `user/my-style`.
   - Frontmatter: `name`, `description`, `tags`, `actions` (canonical names), `apply: always`, and the style it stands for: `brand_id`, `caption_template`, `style_reference_url`.
   - Use it: `load_skill({ skill_id: "user/my-style" })` puts your playbook in your agent's context, which then runs its action sequence with `execute_batch`. `search_skills` lists your skills first (`mine: true`: only yours); `delete_skill` removes one. Limits: 50 skills, 48k-character playbook, 12 text resources.

5. **History, checkpoints & variants (direct tools):** every committed call is a saved version. `UNDO` / `REDO` step one version; `restore_version { revision | label }` jumps to any version or checkpoint (undoable, no confirmation); `checkpoint { label }` names one (automatic ones after assemble, after the first finishing pass and before export); `fork_variant` → edit with `variant: "<id>"` → `compare_variants { a, b, judge: true }` → `promote_variant` tries alternatives side by side without touching the main scene. Late generation jobs (`pendingJobs`) attach with `APPLY_PENDING { task_ids, wait_for_completion: true }`.

→ How to call the tools well (the loop, long calls, history, errors): see the **[Agent guide](#agent-guide)** below.

---

## Agent guide

<!-- surface:start name=agent-guide -->
How to drive the Levea MCP server (`levea-mcp-server` 0.8.22) well. This block is generated from [`scripts/templates/agent-guide.md`](https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/scripts/templates/agent-guide.md) and the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface); the same facts reach a connected client in the server's `initialize` instructions and tool descriptions.

**The surface.** The hosted endpoint (`https://api.livecore.ai/api/v1/misc/mcp`) and `npx -y levea-mcp-server` list the same 37 tools: your agent plans the edit and the direct tools execute each action exactly as given. Levea does not plan edits from a prompt for agents: the old autonomous tools were removed, and a call to one is answered with this loop. Through `execute_action` / `execute_batch` your agent reaches the canonical editing actions and read tools that `search_tools` lists.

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
- **VFX, distort & optics** — 500+ VFX names (`search_tools { catalog: "vfx" }`) + ordered multi-effect stacks (up to 4 chained effects per layer), depth-map-driven camera lens blur (polygonal iris bokeh + highlight bloom), optical lens flares, After Effects two-tone threshold glow, AE distort & noise/grain suite (`turbulent_displace`, `optics_compensation`, `bulge`, `twirl`, `corner_pin`, `displacement_map`, `fractal_noise`), linear-sRGB mipmapped downscaling, always-on 180° velocity-gated shutter-integral motion blur, layer echo motion trails, film burn, bloom, rain, dust, smoke, fire, explosion, lightning, snow, glitch, scanlines, grain, slit-scan, glassmorphism, bokeh, portal, …
- **Transitions** — 168 named transitions (wipes, whips, twitch cut hits, light-band reveals, glitches, CRT power-off, …)
- **Editing techniques** — speed ramps, time remap, optical-flow `pixel_motion` frame interpolation, posterize time, J/L, match, and smash cuts, non-destructive warp stabilization (smooth camera path + border-hiding auto-scale), AI outpainting to a new aspect ratio, eye-contact correction, face retouch
- **Composite** — Keylight-grade screen color key (with despill, clip black/white, softness, shrink/grow), two-stage Matte Choker (`matte_choker_choke_1` / `matte_choker_choke_2`), foreground Light Wrap, Lab/YUV/RGB color range key, ultra spill suppression (`spill_method: "ultra"`, `spill_color`), AI background removal (alpha matte), custom SVG Bezier masks, feathered/inverted mattes, track mattes (`alpha`, `inv_alpha`, `luma`, `inv_luma`), and universal behind-subject occlusion
- **Blend & opacity** — all 29 After Effects blend modes (multiply, screen, overlay, color dodge / burn, classic dodge / burn, linear burn / light, vivid / pin light, hard mix, difference, exclusion, subtract, divide, hue / saturation / color / luminosity, additive) + per-layer & group opacity
- **Shape & transform** — native shape layers with arc-length Trim Paths, After Effects Repeater (per-copy offset/scale/rotation, opacity ramp), boolean Merge Paths (`add`, `subtract`, `intersect`, `exclude`: `merge_mode` on the groups in `shape_groups`), linear & radial shape gradients, miter/bevel/round stroke joins & caps with miter limit, shape modifiers (pucker & bloat, round corners, zig zag, wiggle paths, offset paths), clip shapes (circle, dome, star, hexagon, polygon), crop, 3D rotation / perspective, 3D Null parenting chains (`type: "null"`, `parent_id` up to 8 levels), roving/hold/continuous (`C1`)/easy-ease/`loop_in`/`loop_out` spatial Bezier motion paths with auto-orient, and graph-editor velocity/influence easing on a 60 fps default motion-design timeline
- **Lighting & 3D Camera DOF** — up to 8 3D scene lights (`point`, `spot`, `directional`, `ambient` with `cone_angle`, `softness`, `falloff`, `radius`, `target`) illuminating 3D-transformed layers, plus physical 3D camera Depth of Field (`APPLY_CAMERA_MOVE { depth_of_field: true }` with `f_stop`, `focus_distance`, `focal_length_mm`)
- **Reframe & layout** — caption-safe vertical reframe (9:16) + vertical montage, split screen (top/bottom, L/R, PiP, grid)
- **Track** — 2D feature-region tracking (position, rotation, scale), live null parenting, planar corner-pinning, monocular 3D camera solve, face tracking with zoom-follow, hand tracking (an overlay follows the palm), branding overlays
- **Camera** — keyframed 3D camera moves (push-in, orbit, drift) with depth-based parallax and focus pull

### 📊 Motion graphics & data viz
*Every graphic is placed clear of faces and reviewed by an AI critic before it reaches the timeline:*
- **Data** — transcript-driven charts (bar, line, pie), stat callouts, animated counters
- **Lower-thirds & cards** — lower-thirds, 80 title / chapter / editorial graphic templates, real 3D extruded bevelled titles (with PBR materials, environment lighting, and camera moves), checklists, keyword pills
- **Diagrams** — flowcharts, timelines, geo callouts
- **Layouts** — collage layouts, any-layer behind-the-subject occlusion, sticker cut-outs
- **Films** — standalone motion-graphic films from one sentence: 2D motion design and 3D character films with camera moves, lighting, music, and sound design
- **CTAs** — animated subscribe / call-to-action buttons

### 💬 Captions & text
- **Generate** — auto-captions from the transcript
- **Style** — built-in templates (Hormozi, Spotlight, Karaoke, phrase lockups, two-line podcast looks, …), or an AI director that picks/generates one at runtime
- **Scripts** — Latin, Indic, Arabic, Cyrillic, and Greek text
- **Animate** — per-word animations (typewriter, slide, fade, scale, rotate, bounce, flip, swing, elastic, blur, glitch, wave — each with a matching exit) plus stacked After Effects-style text animators (`caption_motion` tracks with `selectors` shaped `square`, `ramp_up`, `ramp_down`, `triangle`, `round` or `smooth`, `anchor_point_grouping`, per-character 3D `rotate_x` / `rotate_y` / `rotate_z`, per-character `fill_color` / `stroke_color` / `tracking` / `blur`, and wiggly selectors)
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

Your agent turns anything from a five-word command to a five-hundred-word creative brief into a plan of canonical actions, then runs it with the direct tools.

**1. Direct commands** — a single edit: `search_tools { query }` → `get_action_schema` → one `execute_action` or a short `execute_batch`. The [What it does](#what-it-does) examples above are all direct commands.

**2. Open-ended goals** — your agent inspects the footage first (`source_map`, `timeline_view`, `render_preview`, `measure_audio`) and proposes a plan before it edits:

```text
"Watch this and tell me how to make it more engaging for TikTok"
"Look at the first 30 seconds and suggest 3 ways to hook the viewer"
"Review this footage and propose edits to tighten the pacing"
```

**3. Full creative briefs** — your agent breaks the brief into ordered `execute_batch` calls (structure and cuts → look and overlays → captions → audio), checks each with `render_preview`, runs `VERIFY_EDIT`, fixes what it finds, and exports every requested format with `EXPORT_VIDEO`. `dry_run: true` validates a batch before anything runs.

<details>
<summary>Example brief (~20 canonical actions, planned by your agent)</summary>

> Transform this video into a viral social media documentary. Start by trimming the first 3 seconds and last 5 seconds to remove dead air. Apply a cinematic color grade with warm tones and high contrast. Generate auto-captions with bold yellow text and black outline, positioned bottom center. Add a dynamic zoom-in on the main subject during the first 10 seconds. Insert 3 contextual b-roll clips where the speaker mentions visual concepts. Apply face tracking to keep the subject centered when converting to vertical 9:16 for TikTok and Reels. Add an upbeat background track that matches the energy, with auto-ducking when the speaker talks. Remove all silence gaps longer than 0.5 seconds. Apply a subtle vignette. Add my logo watermark top-right at 80% opacity. Generate a custom thumbnail from the most expressive frame with bold "MUST WATCH" text. Create an animated subscribe button that appears at 5 seconds and pulses. Add whoosh SFX for transitions. Apply noise reduction. Split at 30 seconds to insert a 2-second transition. Add animated counter overlays for key statistics. Blur background faces for privacy. Export in 1080p for YouTube plus optimized TikTok, Reels, and Shorts versions with platform-specific aspect ratios.

</details>

---

## API reference

Base URL: `{LEVEA_API_URL}` (production: `https://api.livecore.ai`). Auth on every request:

```http
Authorization: Bearer {LEVEA_API_KEY}
```

All paths are under `/api/v1/misc/openclaw`.

| Endpoint | Purpose |
|---|---|
| `POST /v1/execute` | Run a direct tool (`search_tools`, `get_action_schema`, `execute_action`, `execute_batch`, `render_preview`, or any canonical action / read tool) |
| `GET  /v1/jobs/{jobId}` · `GET /v1/task-status/{taskId}` | Poll an export / render job · a direct call still running (`dc_…`) |
| `GET  /v1/tools` · `GET /v1/health` | List tool names · health check |
| `/v1/brands` · `/v1/projects` · `/v1/assets/*` | Brand-kit / project / asset CRUD — list · get · create · update · delete |
| `/v1/caption-templates` (+ `/apply`, `/save-current`) | Caption-template CRUD + apply |

Each management group above is also exposed as a typed MCP tool (see [Tools the AI sees](#tools-the-ai-sees)).

> `LEVEA_API_URL` is the bare host `https://api.livecore.ai` — not a full path, not `livecore.ai`, and not the in-product `/api/v1/misc/editor/` route.

### Request

`POST /v1/execute` runs one direct tool: `{ "tool": "<name>", "params": { … }, "project_id": "…" }`. The params are the MCP tool's own input (its schema in [`surface/default/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface/default)). A batch of canonical actions:

```bash
curl -sS -X POST "$LEVEA_API_URL/api/v1/misc/openclaw/v1/execute" \
  -H "Authorization: Bearer $LEVEA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "tool": "execute_batch",
    "project_id": "my-project",
    "params": {
      "project_id": "my-project",
      "actions": [
        { "action": "REMOVE_SILENCES", "params": { "layer_id": "@primary" } },
        { "action": "VERTICAL_REFRAME", "params": { "mode": "track_face", "aspect_ratio": "9:16" } },
        { "action": "GENERATE_CAPTIONS", "params": { "style": "impact" } }
      ]
    }
  }'
```

`get_action_schema` (`{ "tool": "get_action_schema", "params": { "actions": ["REMOVE_SILENCES"] } }`) returns each action's exact parameters.

### Response

A direct call returns `success`, `status`, `projectId`, one receipt per step (`stepReceipts`, with `createdLayerIds`), what the structural finishing pass changed (`finishingApplied`, `structuralChanges`), a picture check of the result (`render_check`: `status` `ok` / `broken` / `unavailable`, up to 6 small `frames`, and `findings` with a `fix` each; `preview: false` skips it), and for an export `videoUrl` or a `jobId` still rendering. A call still running answers HTTP 202 with `status: "running"` and a `dc_…` `taskId`: read it with `GET /v1/task-status/{taskId}` or resend the identical call (it is never applied twice). Results are unverified until checked: `render_preview` returns the frames, `VERIFY_EDIT` lists craft problems with suggested fixes, `FINAL_DELIVERY_CHECK` measures an exported file.

### Async job lifecycle

An export (or a render) still running returns a `jobId`. Poll until terminal (the MCP tool `check_job_status { job_id, wait: true }` does this for you):

```bash
JOB_ID=$(jq -r '.jobId' /tmp/result.json)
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
| **Interface** | Drag, drop, keyframe by hand | Your agent plans the edit; typed actions run it |
| **Auto-analysis on upload** | Manual scene detection + subtitles | Faces, speakers, shots, on-screen text regions, mattes detected automatically |
| **"Make this viral"** | You build the workflow | Single preset — vertical + captions + silences + tracking |
| **Face search** | Filename search | "Find every clip where Alex appears" across the project's clips |
| **Background replace** | Key out, find background, composite | One call |
| **Broadcast-grade audio** | Manual loudness metering + EQ | Auto LUFS loudness-normalized + true-peak limited, music auto-ducked under speech |
| **Editorial reasoning** | You decide the climax | Agent surfaces narrative peaks and reaction moments |
| **Verification** | You eyeball it | Rendered frames (`render_preview`) and `VERIFY_EDIT` findings, each with a suggested fix |
| **Multi-platform export** | One render per ratio | TikTok + Reels + Shorts + YouTube + Instagram in one pass |
| **Extensibility** | Plugins call external binaries | Typed tools called by name |

This isn't an editor with AI features bolted on — it's an editor built for your agent to drive.

---

## Safety & limits

- **Beta** — outputs can be wrong. Preview every result before sharing. Every call is saved as a new project version (`UNDO` / `restore_version`); to check a plan before it runs, send it to `execute_batch` with `dry_run: true`.
- OAuth or API-key authentication on every request.
- Destructive actions (mass deletes, clears) require explicit confirmation params.
- Direct calls are validated before they run; check the result with `render_preview` and `VERIFY_EDIT`.
- Concurrent identical requests are deduplicated server-side.
- Rate-limited per account. Most direct edits apply in about a second; generation steps and exports take from seconds to a few minutes.
- Long calls outlive a single MCP request: a direct call (`execute_action` / `execute_batch` / `render_preview`) waits up to 5 minutes (`LEVEA_REQUEST_TIMEOUT_MS`); one still running then answers status `running` with a `dc_…` taskId that `check_task_status` reads, and an identical resend waits for it (it is never run twice).
- A status check (`check_job_status`, `check_task_status`) waits up to 45 s (`LEVEA_STATUS_WAIT_MS`; `check_job_status { wait: false }` answers at once); a job still running then answers with its status and percent and a "still running" line, so one check never outlasts an MCP host's tool timeout. `check_task_status { task_id: "dc_…", detail: "full" }` returns a finished direct call's full reply (every step receipt).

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
| Perplexity | [Levea on Perplexity](https://www.perplexity.ai/plugins/connectors/levea) |
| ClawHub plugin | [`openclaw-ai-video-editor`](https://clawhub.ai/brajendrak00068/plugins/openclaw-ai-video-editor) |
| ClawHub skill (agentic) | [ai-agentic-video-editor](https://clawhub.ai/brajendrak00068/skills/ai-agentic-video-editor) |
| ClawHub skill (Levea brand) | [levea-ai-video-editor](https://clawhub.ai/brajendrak00068/skills/levea-ai-video-editor) |
| Sign up + API keys | [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=npm&utm_medium=listing&utm_campaign=mcp) |
| API base | `https://api.livecore.ai` |

> Versions aren't pinned here — `npx -y levea-mcp-server` and the ClawHub listing always pull the latest, and the linked npm / ClawHub pages show the current version. You never need a specific number.

**Support** — setup help, integration questions, or issue reports: [brajendra@livecore.ai](mailto:brajendra@livecore.ai) or [GitHub issues](https://github.com/brajendrak00068/agentic-ai-video-production/issues).

**Privacy & telemetry** — edits send your prompt, source URLs, and project ids to the Levea API. The client also sends a tiny anonymous usage ping (event name, client version, whether a key is set; never prompts, media, or keys). Turn it off with `LEVEA_TELEMETRY=off`. See the [privacy policy](https://www.livecore.ai/privacy).

**License** — MIT
