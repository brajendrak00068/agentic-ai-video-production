<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/brajendrak00068/agentic-ai-video-production/main/assets/logo-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/brajendrak00068/agentic-ai-video-production/main/assets/logo-light.png">
    <img alt="Levea AI Video Editor" src="https://raw.githubusercontent.com/brajendrak00068/agentic-ai-video-production/main/assets/logo-dark.png" width="340" />
  </picture>
</p>

<h1 align="center">Levea — AI Video Editor for Claude, ChatGPT, Perplexity, Cursor & any MCP agent</h1>

<p align="center">
  <b>The video editor for AI agents — Claude, ChatGPT, Perplexity, Cursor, Codex and any MCP client get a real editor: cuts, captions, vertical reframes and exports, with rendered-frame previews.</b><br/>
  Edit real footage by talking to your AI agent.<br/>
  Cuts, captions, 9:16 reframes, music, color, motion graphics, VFX — rendered on cloud GPUs and exported as MP4.<br/>
  Nothing to install. Every edit is an editable project you can open in the web studio.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/levea-mcp-server"><img src="https://img.shields.io/npm/v/levea-mcp-server?label=npm%20levea-mcp-server" alt="npm"></a>
  <a href="https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server"><img src="https://img.shields.io/badge/MCP%20Registry-levea--mcp--server-orange" alt="MCP Registry"></a>
  <a href="https://www.perplexity.ai/plugins/connectors/levea"><img src="https://img.shields.io/badge/Perplexity-Connector-20808D" alt="Levea on Perplexity"></a>
  <a href="https://clawhub.ai/brajendrak00068/plugins/openclaw-ai-video-editor"><img src="https://img.shields.io/badge/ClawHub-Plugin-blue" alt="ClawHub Plugin"></a>
  <a href="https://clawhub.ai/brajendrak00068/skills/levea-ai-video-editor"><img src="https://img.shields.io/badge/ClawHub-Skill-orange" alt="ClawHub Skill"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="https://www.claudeai.directory/launches/levea" target="_blank" rel="noopener">
    <img src="https://www.claudeai.directory/badge/levea?theme=dark" alt="Levea - Listed on Claude AI Directory" width="220" height="54" />
  </a>
</p>

<p align="center">
  <b><a href="#-whats-new">🆕 What's new</a></b> · <b><a href="./mcp-server/CHANGELOG.md">📋 Full changelog</a></b> · <a href="https://www.npmjs.com/package/levea-mcp-server?activeTab=versions">npm versions</a>
</p>

---

## 🚀 Start in 60 seconds

**1. Connect.** Pick where you work and paste one line. The hosted server signs you in with OAuth in the browser — no API key, nothing to run locally.

| Where you work | Do this |
| :--- | :--- |
| **Claude.ai / Claude Desktop** | **Settings → Connectors → Add custom connector** → paste `https://api.livecore.ai/api/v1/misc/mcp` |
| **ChatGPT** | **Settings → Connectors → Create** → MCP server URL `https://api.livecore.ai/api/v1/misc/mcp` |
| **Perplexity** | Open [Levea on Perplexity](https://www.perplexity.ai/plugins/connectors/levea) → **Connect** → sign in |
| **Claude Code** | `claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp` → run `/mcp` → sign in |
| **Claude Code (plugin + skill)** | `claude plugin marketplace add brajendrak00068/agentic-ai-video-production` then `claude plugin install levea-video-editor@levea` |
| **Cursor** | `~/.cursor/mcp.json` → `{"mcpServers":{"levea":{"url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| **Kiro** | [Add to Kiro](https://kiro.dev/launch/mcp/add?name=levea&config=%7B%22url%22%3A%22https%3A%2F%2Fapi.livecore.ai%2Fapi%2Fv1%2Fmisc%2Fmcp%22%7D) (one click), or `.kiro/settings/mcp.json` → `{"mcpServers":{"levea":{"url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| **Windsurf** | `mcp_config.json` → `{"mcpServers":{"levea":{"serverUrl":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| **Cline** | `{"mcpServers":{"levea":{"type":"streamableHttp","url":"https://api.livecore.ai/api/v1/misc/mcp"}}}` |
| **Gemini CLI** | `gemini extensions install https://github.com/brajendrak00068/agentic-ai-video-production` |
| **Grok Bot / Mistral Le Chat** | Add an MCP server by URL: `https://api.livecore.ai/api/v1/misc/mcp` |
| **OpenClaw** | `openclaw mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --transport streamable-http --auth oauth --oauth-scope levea` → `openclaw mcp login levea` → sign in |
| **OpenClaw (plugin + skill, API key)** | `openclaw plugins install clawhub:openclaw-ai-video-editor` and `clawhub install levea-ai-video-editor` |
| **Hermes** | `hermes mcp add levea --url https://api.livecore.ai/api/v1/misc/mcp --auth oauth` → sign in |
| **Hermes (plugin + skill)** | `hermes plugins install levea-video-editor && hermes plugins enable levea-video-editor`, then the line above or an API key |
| **No MCP at all** | Web studio at [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=github&utm_medium=listing&utm_campaign=mcp) · Telegram [@Levea_editing_bot](https://telegram.me/Levea_editing_bot) |

> Client can't do OAuth? Send `Authorization: Bearer <your Levea API key>` to the same URL, or use the [local stdio server](#local-stdio-server-fallback). Get a free key at [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=github&utm_medium=listing&utm_campaign=mcp).

**2. Ask.** Paste this into your agent, with your own video link:

> *"Take https://example.com/talk.mp4, cut it to a 30-second vertical clip with the strongest hook first, remove silences, add word-by-word captions and soft background music, show me a preview frame, then export the MP4."*

**3. Get your video.** The agent returns preview frames while it works and an MP4 link at the end. The same project opens in the [web studio](https://livecore.ai/?utm_source=github&utm_medium=listing&utm_campaign=mcp) if you want to drag a caption or nudge a cut by hand.

---

## 🎬 What you can ask for

| You say | Levea does |
| --- | --- |
| *"Turn this podcast into 5 viral clips"* | Finds the strongest moments, cuts each with a hook first, reframes to 9:16, captions, exports |
| *"Make this TikTok-ready"* | 9:16 active-speaker reframe + captions + silence and filler removal |
| *"Caption this Hormozi-style, highlight 'launch'"* | Word-timed captions from the built-in templates, keyword emphasis, kept off faces |
| *"Remove silences and the ums, add music"* | Word-boundary cuts, a licensed music bed, ducked under speech |
| *"Sync these 3 camera angles and cut on whoever's talking"* | Audio-based multicam sync + active-speaker switching |
| *"Swap my background for a city skyline — no green screen"* | AI matte of the speaker composited over the new background |
| *"Grade this like a Netflix doc"* | Cinematic look, contrast curve, shot-to-shot color matching |
| *"Pull the key stats and animate them as charts"* | Transcript-driven charts, counters and callouts placed clear of faces |
| *"Put the price tag in her hand and keep it there"* | Hand tracking: the overlay follows the palm |
| *"Dub this into Spanish in my voice and lip-sync it"* | Translated, voice-cloned dub with measured mouth-to-audio sync |
| *"Blur the faces, hide the license plate and bleep the swearing"* | Tracked face blur, redaction boxes for plates/screens/documents, bleeped words masked in the captions too |
| *"Make a 15-second 3D animation of a robot racing a deadline"* | An original motion-graphics film with camera moves, music and sound design |
| *"Export for TikTok, Reels, Shorts and YouTube"* | Every aspect ratio in one pass, loudness-mastered per platform |

---

## 🆕 What's new

**Package releases** (`levea-mcp-server`, newest first):

| Version | Date | What changed |
| :--- | :--- | :--- |
| [**0.8.22**](./mcp-server/CHANGELOG.md#0822) | 2026-12-29 | ChatGPT shows `render_preview`'s frames in a card. |
| [**0.8.21**](./mcp-server/CHANGELOG.md#0821) | 2026-12-29 | A surface with one tool per operation for the ChatGPT / Codex directory. The default tools are unchanged. |
| [**0.8.20**](./mcp-server/CHANGELOG.md#0820) | 2026-12-29 | Every refused call says why in a typed `failureCode`. |

📋 **[Full changelog](./mcp-server/CHANGELOG.md)**, with every version and the [server-side changes](./mcp-server/CHANGELOG.md#server-side-hosted-changes-2026-12-24-to-2026-12-29). Server-side changes reach every client without an update.

**Live on the hosted endpoint (2026-12-29):**
- **Slides in, video out:** `IMPORT_SLIDES` takes a PowerPoint, PDF or Google Slides deck.
- **Exports that would come out broken are held:** `EXPORT_VIDEO` answers `EXPORT_DEFECTS_FOUND` and names the fix; `accept_defects` exports anyway.
- **Beat effects:** `BEAT_EFFECT` puts text behind the person, freezes a cut-out, slows into the drop, or changes the look on the hit.
- **Freeze and carry on:** `FREEZE_FRAME` can pause the picture and then continue the clip.
- **Many files at once:** up to 100 uploads per request, and an `uploadPage` link the user can open to add files themselves.
- **Clearer failures:** every direct call that fails gives a typed reason, and a title placed over a face says so in the reply.
- **Natural voices by default**, ten podcast-clip caption styles, and a steadier vertical camera.

<details>
<summary><b>Live since 2026-12-23</b></summary>

- **A new caption library:** 34 redesigned templates are now the default. Name no template and one is chosen from your footage and brief; older looks still work by name.
- **A picture check after every edit:** each call that changes the scene also returns small rendered frames, and flags black frames, video that did not decode and layers nobody can see.
- **Broken exports are refused, with the reason:** the finished file is checked for decode errors, wrong length, and black, frozen or silent stretches the render caused.
- **See AI generations before you spend them:** a `dry_run` returns `generation_quote`: how many generations the edit would use and how many you have left this month.
- **Name the platform, get the format:** `CONFIGURE_CANVAS { platform: "reels" }` (also Shorts, TikTok, YouTube, square) sets the frame, and generated media follows it.
- **After Effects-style motion:** motion blur on moving layers, text, masks and transitions; `expressions` that read other layers; puppet pins (`PUPPET_PINS`); echoes drawn from the layer's real earlier or later frames; smoother text by default.
- **Titles that work with the person:** `TITLE_CARD { position: "negative_space" }` uses the free room beside them, and a title behind them (`occlusion: "behind_subject"`) is sized and placed around the head.
- **Stage reels:** the speaker below, a designed stage above whose picture changes with the words (`composition: "footage_film"`, `mg_style: "stage_reel"`).
- **Brand kits on direct edits:** pass `brand_kit_id` and the kit fills the styles you left unset.
- **Files and links:** source files over 5 GB upload in parts, and finished exports come back as short download links that last 30 days.

</details>

<details>
<summary><b>Earlier in December</b> (live since 2026-12-17)</summary>

- **Cut out several objects at once:** `ROTO_SUBJECT` tracks up to 8 named objects (the speaker, the desk and the laptop) into one soft-edged cut-out, with B-roll placed behind them in the same call. `INSPECT_MATTES` checks every cut-out before you export.
- **Screen replacement:** `SCREEN_REPLACE` puts an image, video or layer on a phone, laptop or TV screen in the footage and keeps it in perspective as the camera moves; `keep_reflections` keeps the glare.
- **Handwriting that writes itself:** `PEN_WRITE_ON` draws text in a handwriting font, or an SVG line drawing, stroke by stroke.
- **HDR and ACES delivery:** `EXPORT_VIDEO { color_space }` writes HDR10 (PQ), HLG, or an ACES2065-1 OpenEXR sequence.
- **Audio stems:** `deliver_stems` exports one WAV per mix bus (`CONFIGURE_AUDIO_BUS`, `ROUTE_AUDIO_TRACK`), and `deliver_m_and_e` a music-and-effects mix.
- **Image generation** works for API-key and OAuth callers, **multi-GB sources** are analysed through stand-ins, and **exports start sooner**.
- **Dry runs execute:** `dry_run: true` runs the call on a copy of the scene and returns what would change.
- **Direct calls keep what you set.** Placements, clip edges and keyframes your agent set are never silently rewritten by finishing or export polish; what a pass would have changed is reported (`polish.kept_for_caller`).
- **Reference parts of the edit by name:** `@track:A2`, `@marker:"Key moment"+0.5`, `@word:"so"#3.start`, `@caption_word:<group>#12`, `@kf:title_1.opacity[1]`, `@mask:<layer>[0]`.
- **Smaller schemas** from `get_action_schema` (`params_for_fx`, `params_for_template`, `params_for_category`), and typed time budgets per action with honest progress.
- **Hand-off to other tools:** `EXPORT_INTERCHANGE` (FCPXML, Premiere XML, OTIO, EDL), `EXPORT_SUBTITLES` (SRT, VTT, ASS, SCC, TTML), `IMPORT_INTERCHANGE`, `EXPORT_LOTTIE` / `IMPORT_LOTTIE`.
- **Delivery:** ProRes Proxy to 4444 XQ, animated GIF, OpenEXR sequences, alpha kept through effects, opt-in `frame_rate_mode: "ultra_smooth"` (interpolated 50–60 fps), camera-log input profiles (`COLOR_SPACE_TRANSFORM`) and `broadcast_safe` legal-range delivery.
- **VFX and motion:** `REMOVE_OBJECT` (tracked content-aware fill), `ROTO_OBJECT` (AI roto with tracked effects), keyframed mask paths, path keyframes with morph, layer-wide character animators, new GPU effect families (`search_tools { catalog: "vfx" }`), squash-and-stretch and kinetic-type physics.
- **Reels and rhythm:** the `reel-styles` craft skill, one-call reel layouts (beat-built grids, sticker collage, nested photo zoom), measured music beats and energy in `source_map`, and a rhythm check in `VERIFY_EDIT`.

</details>

---

## 💡 Why Levea exists

Editing software was built for a person dragging clips on a timeline. More and more work is now done by AI agents, and they need an editor they can drive directly: one that tells them what is in the footage, takes precise actions, shows them the rendered frames, and keeps every version. Levea is that editor. Your agent does the editing; you stay the director, and the project stays open in the studio for your final touch.

---

## ⚔️ Why use Levea instead of local ffmpeg, Python, or standalone HTML/DOM video tools?

Levea goes further across the whole workflow: it runs 2D and 3D motion graphics **inside** its cloud GPU NLE timeline, alongside computer vision and GPU video shaders.

| Capability | Raw `ffmpeg` / MoviePy (local) | HTML/DOM video tools (headless Chrome, e.g. HyperFrames) | **Levea MCP** (livecore.ai cloud GPU NLE + motion graphics) |
| :--- | :--- | :--- | :--- |
| **Real-time 3D camera & volumetric shaders** | ❌ 2D filters; no 3D scene, camera or depth-of-field | ✅ Three.js / WebGL scenes, captured frame by frame | ✅ **Real-time 3D GPU engine**: physical 3D camera (FOV, aperture DOF bokeh, focus pull), 3D volumetric & raymarched shaders, god rays, anamorphic flares, ACES Filmic tone mapping & 3D particles |
| **4K UHD cloud export (up to 60 fps)** | ⚠️ Exports 4K on your own computer, using its video chip where it has one; speed depends on your machine and filters | ⚠️ 4K by capturing browser frames, on your computer or on a cloud renderer (HyperFrames has one) | ✅ **Cloud GPU streaming compositor**: native 1080p, 2K & 4K (3840×2160) UHD exports at up to 60 fps |
| **Cloud computer vision models** | ⚠️ Shot detection and, in recent builds, Whisper transcription; no built-in face, speaker, hand or depth tracking workflow | ⚠️ Not part of the browser page; you add separate tools for transcription, mattes or tracking | ✅ **Dedicated cloud vision models**: face/speaker re-ID, 68-point face landmarks, full-body pose & hand tracking, video depth, hair-accurate AI matting, dense point tracking, scene OCR, shot detection, watermark inpainting, optical-flow slow-mo, 4× super-resolution & lip-sync |
| **9:16 active-speaker reframe** | ❌ No active-speaker tracking: you set the crop yourself (`crop=ih*9/16:ih`), so a moving speaker can drift out of frame | ❌ You position and keyframe the crop yourself | ✅ **68-point face & active-mouth tracking per frame** + auto 2-up split-screen |
| **3D camera tracking & hand tracking** | ⚠️ 2D stabilization (`deshake`, `vidstab`); no 3D camera solve or hand tracking | ❌ No 3D camera solve or hand tracking on footage | ✅ **3D camera solve, world-space 3D layer pinning**, hand palm tracking, 2D region tracker, non-destructive stabilizer (smoothed camera path, border-hiding zoom, rolling-shutter correction) & AI person mattes |
| **Green screen & GPU VFX compositing** | ⚠️ `chromakey` with `despill`, 3D LUTs (`lut3d`) and `xfade` transitions; no light wrap or depth-aware bokeh, and you tune every filter by hand | ⚠️ CSS / WebGL effects and shader transitions; keying footage takes your own shader or a separate tool | ✅ **Cloud GPU compositor**: Keylight-grade despilled keying, two-stage Matte Choker, foreground Light Wrap, depth bokeh, AE distort & fractal noise shaders, GPU VFX presets, 168 transitions, `.cube` 3D LUTs & always-on 180° shutter motion blur |
| **Kinetic captions (template library)** | ⚠️ Styled subtitles through ASS / `drawtext`; nothing keeps them off a face | ⚠️ Animated captions from components or your own CSS; you check them against faces yourself | ✅ **GPU kinetic templates** (`hormozi`, `mrbeast`, `karaoke`) + measured face/chin & TikTok safe-zone solver |
| **Multicam podcast & broadcast audio** | ⚠️ Ducking (`sidechaincompress`), loudness (`loudnorm`) and silence detection by sound level, not by word; no multicam speaker switching | ⚠️ Audio tracks and mixing, but no multicam sync or speaker switching | ✅ **Waveform multicam sync, ASR word-boundary cuts**, filler removal, automatic music ducking, loudness mastering (−14 LUFS for most platforms), stem separation & lip-synced dubbing |
| **Motion graphics & 3D rigs** | ❌ Text and simple shapes only | ✅ Full HTML/CSS/GSAP/Three.js compositions | ✅ **Included natively**: 2D/3D motion graphics, 3D Null parenting rigs, 3D lights, physical camera DOF, stacked 3D text animators & After Effects shape layers (Trim Paths, Repeaters, Merge Paths, gradients), composited over real tracked footage |
| **Human final polish (GUI)** | ❌ Edit the command and re-encode | ⚠️ Edit the code, or a studio where the tool has one (HyperFrames does), then re-render | ✅ **1-click livecore.ai Web Studio**: scrub multi-source timelines, drag captions, or swap templates without re-rendering |

ffmpeg gives you filters, and HTML tools are the more flexible choice for code-driven motion design. **Levea looks at the footage and does the whole edit.**

---

## 🧠 How it works: your agent edits, Levea executes

Levea is a cloud non-linear editor (multi-track timeline, GPU compositor, vision and audio models) exposed as MCP tools. Your agent (Claude, GPT, …) plans the edit and drives Levea's direct tools; Levea runs each canonical action exactly as given and reports what happened.

| | **Direct tools** |
| --- | --- |
| **Who plans the edit** | Your agent |
| **Main tools** | `search_tools`, `execute_batch` / `execute_action` (edits, plus read tools like `timeline_view` and `source_map`), `render_preview` |
| **The loop** | `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO` |
| **Speed** | Most edits apply in about a second; generation, judging and export take longer |
| **Checking** | Your agent looks at `render_preview` frames and runs `VERIFY_EDIT` |

The same direct tools are on the hosted endpoint, the local `levea-mcp-server`, the OpenClaw plugin and the Hermes plugin. Levea no longer plans edits from a prompt for agents: the old autonomous tools were removed, and a client that still calls one gets this loop back as the answer.

### What a direct-tools edit looks like

Your agent typically needs about four calls:

```jsonc
// 1. Seed a project and look at it
execute_batch { "video_url": "https://example.com/talk.mp4",
                "actions": [{ "action": "timeline_view" }, { "action": "source_map" }] }
// → returns project_id; pass it on every later call

// 2. All edits in one batch, in NLE order (cut → reframe → overlays → audio).
//    Add "dry_run": true first to validate every param in under a second.
execute_batch { "project_id": "…", "actions": [
  { "action": "REMOVE_SILENCES",   "params": { "layer_id": "@primary", "remove_filler_words": true, "crossfade_ms": 20 } },
  { "action": "VERTICAL_REFRAME",  "params": { "aspect_ratio": "9:16", "mode": "track_face" } },
  { "action": "GENERATE_CAPTIONS", "params": { "style": "impact", "max_words_per_chunk": 3, "position": "bottom" } },
  { "action": "COLOR_GRADE",       "params": { "color_preset": "teal_orange", "look_intensity": 0.6 } },
  { "action": "GENERATE_MUSIC",    "params": { "prompt": "warm lo-fi 90 BPM", "mix_role": "under_dialogue" } },
  { "action": "AUTO_DUCK",         "params": { "mode": "music_under_speech", "duck_db": -14 } }
]}

// 3. Look at the real GPU-rendered frames
render_preview { "project_id": "…", "timestamps": [1.5, 8, 20] }

// 4. Deliver (loudness mastering and a safe polish pass run automatically)
execute_action { "project_id": "…", "action": "EXPORT_VIDEO", "action_params": { "quality": "high" } }
// → videoUrl, or a jobId for check_job_status
```

Useful things to know:
- **Start with `timeline_view`.** It returns the whole edit as one short text block: every layer with its times, source range, text, style and position. Re-read it after a batch to see exactly what changed.
- **Parameter names:** inside `execute_batch` each step takes `params`; `execute_action` takes `action_params`.
- A batch is **atomic**: if a step fails, nothing is saved, unless you pass `allow_partial`.
- **Every call is saved as a version.** `UNDO`, `restore_version`, `checkpoint` and variants (`fork_variant` → `compare_variants` → `promote_variant`) let you try alternatives safely.
- **References save lookups:** `@primary`, `@last`, `@all:caption`, `@end-3`, `@shot:4.start`, `@word:"welcome".end`.
- **For edits that pick or reorder moments** (shorts, highlights, cut-downs), go story-first: `source_map` → `PLAN_EDITORIAL_CUT` → `ASSEMBLE_PICTURE_EDIT`, then finish.
- `search_tools` (with no query) returns the full action list plus an editorial playbook. `get_action_schema` returns the exact parameters for any action.

---

## 🧰 The tool surface

Through the direct tools your agent reaches **210+ editing actions**, **read and inspection tools**, and **200+ craft skills**.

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

### What each tool may do

No tool buys anything, sends a message or publishes a post. Exports and AI generations count toward your Levea plan. These labels come from each tool's MCP annotations (`readOnlyHint`, `destructiveHint`), so your agent can ask before it changes something. To let an agent look but not edit, sign in with read-only access (OAuth scope `levea:read`).

<!-- surface:start name=tool-access -->
| Access | Tools | What it means |
| --- | --- | --- |
| **Read** (17) | `search_tools`, `get_action_schema`, `timeline_view`, `render_preview`, `search_skills`, `load_skill`, `read_skill_resource`, `list_shader_effects`, `check_job_status`, `check_task_status`, `list_caption_templates`, `list_brand_kits`, `get_brand_kit`, `list_projects`, `get_project`, `list_assets`, `editor_health` | Returns information. Changes nothing in your account. |
| **Write** (14) | `source_map`, `execute_action`, `execute_batch`, `save_skill`, `create_shader_effect`, `apply_shader_effect`, `apply_caption_template`, `save_caption_template`, `save_current_caption_template`, `create_brand_kit`, `update_brand_kit`, `create_project`, `asset_upload_url`, `transcribe_asset` | Creates or changes something. Edits made with `execute_action` / `execute_batch` are saved as versions you can go back to; `delete_variant` inside them is permanent and runs only with `confirm_destructive: true`. A save under a name you already use replaces that item. |
| **Sensitive write** (6) | `delete_skill`, `delete_shader_effect`, `delete_caption_template`, `delete_brand_kit`, `delete_project`, `delete_asset` | Deletes a stored item for good. Ask the user every time. |

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.22); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
<!-- surface:end -->

How to call them well (the loop, long calls, history, errors): the [Agent guide](./mcp-server/README.md#agent-guide), also in [`llms.txt`](./llms.txt).

**Read tools** (run inside `execute_batch` / `execute_action`):
- **Timeline:** `timeline_view`, `list_layers`, `inspect_layer`
- **Sources and footage:** `source_map`, `list_sources`, `search_shots`, `bin_search`, `shot_timeline`, `contact_sheet`, `view_source_frames`
- **Transcripts:** `query_transcript`, `read_source_transcript`
- **Measurements:** `measure_audio`, `measure_picture`, `measure_color`, `music_structure`
- **Watch and listen:** `watch_source_video`, `listen_source_audio`, `watch_timeline`, `hear_mix`, `hear_audio`
- **History and variants:** `list_versions`, `scene_diff`, `scene_changes`, `list_variants`, `compare_variants`

**Preset catalogs** (browse with `search_tools { catalog }`; the libraries live on the server and grow, so read the current lists there rather than relying on a count):
- word-timed caption templates (`list_caption_templates` lists the exact ids)
- GPU VFX presets and transitions
- title-card & editorial graphic templates (editorial templates + 3-Layer Title Intelligence across 8 genre registers)
- color presets and LUTs, fonts, and all 29 After Effects blend modes

---

## 🧩 Skills

**Built-in craft skills (200+).** These are production playbooks for hooks, podcasts, cooking/recipe reels, wedding highlights (`wedding-highlight`, `wedding-india`), dance & music videos (`music-video-production`, `concert-multicam`), retention reels (`retention-reel`), fitness & sports, documentary montage, color, captions (`caption-typography`, `vulkan-caption-typography`), editorial titles (`vulkan-title-editorial-graphics`), motion graphics, VFX and audio mastering. Your agent finds them with `search_skills` and reads them with `load_skill` and `read_skill_resource`.

**Client skills in this repo.** They teach your agent when and how to call Levea. Install them all with:

```bash
npx skills add brajendrak00068/agentic-ai-video-production   # Claude Code, Cursor, Codex, OpenCode, Gemini CLI
clawhub install levea-ai-video-editor                         # OpenClaw
```

| Skill | Focus |
|---|---|
| [`levea-ai-video-editor`](./skills/levea-ai-video-editor/SKILL.md) | Full end-to-end editing with the direct tools (start here) |
| [`ai-video-editor`](./skills/ai-video-editor/SKILL.md) · [`ai-agentic-video-editor`](./skills/ai-agentic-video-editor/SKILL.md) · [`openclaw-ai-video-editor`](./skills/openclaw-ai-video-editor/SKILL.md) | General editing entry points for different hosts |
| [`viral-clips-generator`](./skills/viral-clips-generator/SKILL.md) | Multi-clip highlights from long recordings |
| [`tiktok-reels-shorts-editor`](./skills/tiktok-reels-shorts-editor/SKILL.md) | 16:9 → 9:16 multi-genre subject reframing (talking head, cooking, dance, wedding, sports, pets) & hooks |
| [`recipe-cooking-reel-editor`](./skills/recipe-cooking-reel-editor/SKILL.md) | Cooking & recipe reels: overhead working-hands & dish reframing (`demo` mode), finished-dish hooks, `step_indicator` callouts & sizzle foley |
| [`wedding-highlight-reel-editor`](./skills/wedding-highlight-reel-editor/SKILL.md) | Wedding highlights & 9:16 teasers: `force_single_speaker` vows reframing, couple two-shots, reaction intercutting & luxury typography |
| [`dance-music-performance-reel-editor`](./skills/dance-music-performance-reel-editor/SKILL.md) | Dance & music performance reels: full-body `performer` reframing (never crops limbs), bar/phrase cut snapping & `LyricTranscriber` sung lyrics |
| [`editorial-title-cards-graphics`](./skills/editorial-title-cards-graphics/SKILL.md) | 80 title-card templates (`speaker_lower_third`, `chapter_title`, `split_title`, `step_indicator`, `product_callout`, `location_tag`, `news_headline`, …) + 3-Layer Title Intelligence |
| [`auto-captions-subtitles`](./skills/auto-captions-subtitles/SKILL.md) | Word-synced caption templates (`hormozi`, `prism-pro`, `keynote-italic-stack`, `editorial-left-reveal`, `broll-yellow-bar`), translation, dubbing |
| [`multicam-podcast-video-editor`](./skills/multicam-podcast-video-editor/SKILL.md) | Multicam sync and speaker switching |
| [`silence-removal-audio-cleanup`](./skills/silence-removal-audio-cleanup/SKILL.md) | Silence/filler cuts, voiceover, ducking, loudness |
| [`ai-b-roll-motion-graphics`](./skills/ai-b-roll-motion-graphics/SKILL.md) | B-roll cutaways, charts, lower thirds, callouts |
| [`after-effects-motion-graphics`](./skills/after-effects-motion-graphics/SKILL.md) | Shape layers (Trim Paths, Repeaters, Merge Paths, gradients), 3D Null rigs, 3D lights, camera DOF, text animators, C1/roving/hold/loop motion paths & 180° shutter motion blur |
| [`vfx-compositing-keying`](./skills/vfx-compositing-keying/SKILL.md) | Keylight keying, Matte Choker, Light Wrap, AI mattes, depth bokeh, AE distort & fractal noise, optical-flow `pixel_motion` slow-mo, LUTs, GPU VFX & 10-bit/ProRes 4444 export |
| [`nle-interchange-delivery`](./skills/nle-interchange-delivery/SKILL.md) | Hand-off to other editors and delivery: FCPXML, Premiere XML, OTIO, EDL, SCC / TTML / SRT subtitle files, Lottie, ProRes / EXR / alpha masters, broadcast-safe levels, timecode |
| [`motion-tracking-stabilization`](./skills/motion-tracking-stabilization/SKILL.md) | Tracking, hand attachment, 3D camera solve, stabilization |
| [`shaderfx-effects`](./skills/shaderfx-effects/SKILL.md) | Write your own WGSL filters, transitions, generators |

### How Levea Reframes Every Kind of Reel (6-Mode Computer-Vision Subject Reframing)

Unlike basic face-crop tools that fail when a shot has no talking face (or cut off a dancer's body or a bride/groom at the altar), Levea classifies each sub-shot in its played source window from typed computer-vision detectors:

| Reel Genre | Subject Mode | How `VERTICAL_REFRAME` / `ASSEMBLE_PICTURE_EDIT` Frames It |
| :--- | :--- | :--- |
| **Talking-Head / Podcast / Interview** | `talking_person` | 68-point face & active-mouth tracking (`face height >= 10%`), rule-of-thirds eye-line composition, hard-cut snapping at shot boundaries, and automatic **2-up vertical split-screen (`split_screen`)** when two speakers converse simultaneously. |
| **Cooking / Recipe / Overhead Hands / Product Demo** | `demo` + `screens` | Overhead cooking shots have no talking face (or only arms from above, aspect `< 1.3`). Open-vocabulary detection tracks **working hands + the bowl/pan/dish or held product screen** at 3 fps on a critically damped zero-lag path. Overhead arms (`aspect < 1.3`) are rejected from `performer` so the 9:16 crop stays locked on the food/hands, keeping held screens and dishes whole. |
| **Dancing / Music Performance / Fitness / Full-Body** | `performer` | When a person's full body is the subject (`body height >= 30%`, standing aspect `>= 1.3`, face `< 12%` or unseen), frames the **full-body bounding box** (`mode: "track_person"` / `"track_action"`) with velocity lead-room and drops zoom push-ins when choreography spans wider than a tight crop so limbs are never cut off. Musical cuts snap to bar/phrase lines. |
| **Wedding / Ceremony / Couple Two-Shots** | `wedding` | Pass `force_single_speaker: true` on `VERTICAL_REFRAME` so bridesmaids/groomsmen in the background never trigger a 2-up podcast split-screen. When bride & groom stand together in a two-shot, `auto` uses designed group framing instead of cropping one partner out; ceremony beats stay in strict forward chronological order. |
| **Sports / Group Dance / Multi-Person Action** | `play` | When `>= 3` full-body people move simultaneously, tracks the **ball** when visible; otherwise follows the **optical-flow motion center** or the **densest player cluster** with motion lead-room. |
| **Pets & Animals** | `animal` | Tracks the detected animal and expands the 9:16 crop box to include the owner/person beside the pet whenever both fit inside one 9:16 frame. |
| **Burned-In Source Text / Slides / UI** | Automatic | Detects burned-in subtitles, scoreboards, or slides on every shot and shifts the 9:16 crop so text lines are either 100% inside the 9:16 frame or cleanly outside — never sliced mid-word. |

**Your own house style.** Write a `SKILL.md` with your rules: brand kit, caption template, reference video, and an exact `execute_batch` recipe. Then save it to your Levea account so it works from every client:

```
save_skill { "path": "~/.claude/skills/my-show-style" }      // local server
save_skill { "skill_md": "---\nname: my-show-style\n…" }      // hosted clients
```

It becomes `user/my-show-style`, shows up first in `search_skills`, and `load_skill` puts it in your agent's context. Limits: 50 skills, 48k characters each, 12 bundled files. After that you can just say *"Edit episode12.mp4 using my-show-style."*

---

## ✨ What's under the hood

- **Editing:** a multi-track timeline with ripple/roll/slip/slide, J/L, match and smash cuts, speed ramps and time remap, freeze frames, nesting, and full version history.
- **Framing & perception:**
  - 6-mode per-shot computer-vision reframing (`talking_person` 68-pt face & mouth, `demo` overhead working hands/dishes/screens, `performer` full-body dance/fitness, `wedding` couple two-shots & `force_single_speaker`, `play` multi-person sports/ball, `animal` pet+owner)
  - 9:16 / 4:5 / 1:1 reframes, with automatic split-screen when two people converse and burned-in text crop protection
  - Shot detection, on-screen text detection and OCR
  - 2D tracking, hand tracking, 3D camera solve, stabilization
- **Captions:** kinetic templates (`hormozi`, `mrbeast`, `prism-pro`, `keyword-serif-swap`, `form`, `marigold-fill-caps`, `keynote-italic-stack`, `editorial-left-reveal`, `broll-yellow-bar`, `analog`, `left-notes`), template-locked vertical anchors (`position_y_locked`), anchor-aware left/right safe zones (`anchor_x`), and sung-lyric alignment in Latin, Indic, Arabic, Cyrillic and Greek scripts.
- **Motion graphics & 3-Layer Title Intelligence:**
  - 80 title-card templates (among them `speaker_lower_third`, `chapter_title`, `split_title`, `stat_tag`, `number_counter`, `step_indicator`, `product_callout`, `location_tag`, `comparison_title`, `headline_card`, `news_headline`, `map_label`, `ticker_bar`, `bracket_word_swap`, `polaroid_frame`, `memory_card`, `knockout_text`)
  - Frame pixel contrast & eyedropper palette probing across 8 emotional genre registers
  - 3D extruded titles, 3D Null parenting rigs (`type: "null"`), 3D scene lights (`point`, `spot`, `directional`, `ambient`), physical 3D camera Depth of Field (`APPLY_CAMERA_MOVE { depth_of_field: true }`), behind-the-subject depth titles (`behind_subject: true`), stacked per-character 3D text animators (`caption_motion` tracks) & path text, charts, counters, and After Effects-style shape layers (Trim Paths, Repeaters, Merge Paths, linear/radial gradients, and roving/hold/continuous `C1`/easy-ease/`loop_in`/`loop_out` keyframes with always-on 180° shutter-integral motion blur at 60 fps)
  - Full 2D/3D motion-graphic films, reviewed by an AI critic before delivery
- **Compositing & color:**
  - Keylight-grade keying with ultra despill, two-stage Matte Choker, foreground Light Wrap, AI mattes and background replacement
  - Masks, track mattes, 29 blend modes, LUTs (including your own `.cube`)
  - Curves, color matching, depth-based lens blur, optical-flow `pixel_motion` retime, linear-sRGB mipmapped scaling, and AE distort & fractal noise shaders (`turbulent_displace`, `optics_compensation`, `bulge`, `twirl`, `corner_pin`, `displacement_map`, `fractal_noise`)
  - GPU VFX and 168 transitions, plus your own WGSL shaders
- **Audio:**
  - A licensed music and sound-effects library, music fitted to length
  - Silence/filler cleanup, EQ, denoise, speech-aware ducking
  - EBU R128 loudness mastering per platform, stem separation
  - Voiceover, voice cloning, lip-synced dubbing, beat-matched DJ mixes
- **Delivery:** public links (including Google Drive files and folders), 8-bit / 10-bit HEVC (`bit_depth: 10`) MP4 or ProRes 4444 straight-alpha `.mov` (`format: "mov"`) in every platform aspect ratio, up to 4K at 60 fps.

> Generated media (video, images, B-roll, music, voice) and neural matting/lip-sync quality depend on model tier and account quota.

---

## ✅ How you know it worked

- **Every edit that changes the video** comes back with up to 6 small frames of the result, marked `ok` or `broken` (`render_check`): black frames, video that did not decode, layers nobody can see, each with a fix. It stays marked `unverified` until someone looks.
  - `render_preview` returns the real composited frames; `RENDER_PREVIEW_CLIP` returns a ≤10 s clip with sound to check motion, cut timing and the mix.
  - `VERIFY_EDIT` lists craft problems, each with a suggested fix action: faces covered, words cut mid-way, black frames, unreadable text.
  - `measure_audio` and `measure_color` give the numbers.
  - `EXPORT_VIDEO` fixes safe defects first and reports the rest in `polish`. A video that would come out broken is held (`EXPORT_DEFECTS_FOUND`) with the fix named; `FINAL_DELIVERY_CHECK` measures the exported file itself.
- **Corrections:** send a follow-up with the same `project_id`. Nothing is lost; every version is saved.

---

## Local stdio server (fallback)

Only needed if your client can't connect to a remote MCP server. It's a thin proxy to the same cloud editor; no editing runs on your machine.

```jsonc
{
  "mcpServers": {
    "levea": {
      "command": "npx",
      "args": ["-y", "levea-mcp-server"],
      "env": { "LEVEA_API_KEY": "your-key-from-livecore.ai" }
    }
  }
}
```

The Claude Code equivalent is `claude mcp add levea -e LEVEA_API_KEY=... -- npx -y levea-mcp-server`. Claude Desktop users can instead double-click the `.mcpb` from the [latest release](https://github.com/brajendrak00068/agentic-ai-video-production/releases/latest). The full reference (env vars, HTTP API, timeouts) is in [mcp-server/README.md](./mcp-server/README.md).

---

## 🔮 FAQ

**How is this different from Sora, Veo or Runway?**
Those generate locked pixels. Levea edits *your* footage into a structured, editable project. Generative models are only optional steps for things like B-roll or music.

**Why not just let Claude Code run ffmpeg?**
For a trim or a format change, it should. ffmpeg gives you filters; for a full edit Claude still has to work out who is speaking, where the faces are and which words to cut. Levea does that part: it tracks faces for reframes, cuts on word boundaries, keeps captions off faces, mixes to a loudness target, and renders on cloud GPUs up to 4K. You also get an editable project instead of a re-encode.

**Is it safe for client work?**
Every change runs through a typed, allow-listed action engine, and every version is saved and restorable. To check a plan before anything runs, send it to `execute_batch` with `dry_run: true`.

**How long does an edit take?**
- Direct edits: about a second.
- Previews: a few seconds.
- Generation steps (music, voice, B-roll) and exports: from seconds to a few minutes.

A long direct call returns `status: "running"` with a `dc_…` taskId; poll `check_task_status` (or resend the identical call, which is never applied twice). Exports return a `jobId` for `check_job_status`.

**Can I use my brand fonts, colors and logo?**
Yes. Create a brand kit (`create_brand_kit`) and pass its id. Off-palette colors fail the check and are repaired.

---

## 📚 More detail

<details>
<summary><b>Levea vs Premiere, DaVinci Resolve, CapCut and Descript</b></summary>

<br/>

| | Traditional editors | **Levea** |
| :--- | :--- | :--- |
| **Interface** | Drag, drop and keyframe by hand | A sentence to your agent, or precise tool calls from it |
| **Analysis on upload** | Manual scene detection and subtitles | Faces, speakers, shots, on-screen text and a word-level transcript, automatically |
| **"Make this viral"** | Hunt for hooks, crop, splice and align yourself | Hook-first cut, 9:16 reframe, captions and silence removal in one pass |
| **Finding people** | Filename search | "Find every clip where Alex appears" across the project |
| **Background replacement** | Green screen or hand-drawn roto | An AI matte on any footage |
| **Broadcast audio** | Manual metering, compression and EQ | Loudness-normalized (EBU R128), true-peak limited, music ducked under speech |
| **Checking the result** | You watch it and re-render | Rendered frames, measured audio and color, a craft checker and an export polish pass |
| **Multi-platform delivery** | One render per aspect ratio | TikTok, Reels, Shorts and YouTube in one pass |
| **Extensibility** | Plugins that call external binaries | 210+ actions over MCP, your own `SKILL.md` playbooks and your own WGSL GPU effects |

</details>

<details>
<summary><b>Full capability list</b></summary>

<br/>

- **Project and timeline:**
  - Track and clip operations: insert, overwrite, lift, extract, ripple delete/trim, roll, slip, slide, freeze frame, reverse, nesting
  - Version history: undo/redo, `revert_steps`, named and automatic checkpoints, `restore_version`
  - Variants: `fork_variant` → `compare_variants` with a rendered judge → `promote_variant`
- **Editing techniques:**
  - Speed changes, speed ramps, stutters, time-lapse/hyperlapse and optical-flow slow motion
  - J/L, match, smash and jump cuts
  - Beat-synced cutting, keyframed 3D camera moves with depth parallax, warp stabilization
  - AI outpainting to new aspect ratios, upscaling, eye-contact correction, face retouch
  - 168 transitions
- **Story and structure:**
  - `source_map` of the whole source
  - Editorial planning: hook, setup, payoff, ending
  - Edit-decision-list assembly to an exact length, highlight detection, viral clip generation
  - Multicam sync with active-speaker and forced-angle cuts
  - Slideshows; reels from explainers, with slides cropped to their content
- **Framing and perception:**
  - Face detection, tracking and identity search; active-speaker detection
  - 9:16 / 4:5 / 1:1 reframes, following a face or any named object
  - Shot detection, on-screen text detection, OCR and replacement
  - Point, region, planar (corner-pin) and hand tracking; 3D camera solve with world-pinned overlays
- **Captions:**
  - Caption templates (Hormozi, karaoke, typewriter, podcast lower-thirds and more), word-timed with keyword emphasis
  - Kept off faces and out of TikTok/Reels/Shorts UI zones
  - Latin, Indic, Arabic, Cyrillic and Greek scripts
- **Titles and motion graphics:**
  - 80 title-card & editorial graphic templates, including lower thirds, end cards, counters, checklists and media grids
  - Film-style 3D extruded metal/chrome/stone titles, 3D Null controller rigs (`type: "null"`), 3D spot/point/directional/ambient lights (`type: "light"`), and physical 3D camera Depth of Field
  - Stacked per-character 3D text animators (`caption_motion` tracks) and text on a path (`circle`, `arc`, `wave`, `custom` SVG)
  - Charts and stat callouts, After Effects-style shape layers (Trim Paths, Repeaters, boolean Merge Paths, linear/radial gradients, shape modifiers), roving/hold/continuous (`C1`)/easy-ease/`loop_in`/`loop_out` Bezier motion paths, and always-on 180° shutter-integral motion blur at 60 fps
  - Full 2D/3D motion-graphic films reviewed by an AI critic
- **Compositing and color:**
  - Screen keying with ultra spill suppression, two-stage Matte Choker, foreground Light Wrap, and AI background replacement
  - Bezier and shape masks, track mattes, 29 blend modes, adjustment layers, stacked effects
  - Color presets, RGB curves, LUTs (including your own `.cube`), auto color and shot-to-shot matching, depth lens blur, optical-flow `pixel_motion` frame interpolation, linear-sRGB mipmapped downscaling, and AE distort & noise shaders (`turbulent_displace`, `optics_compensation`, `bulge`, `twirl`, `corner_pin`, `displacement_map`, `fractal_noise`)
  - GPU VFX (film burn, bloom, glitch, rain, smoke, light leaks, anamorphic flares and more); your own WGSL shaders
  - Burned-in text and watermark removal
- **Audio:**
  - A licensed music and sound-effects library, music fitted to length, picture-synced sound design
  - Silence/filler cleanup, profanity bleeps with caption masking, EQ, denoise, crossfades
  - Speech-aware ducking, EBU R128 mastering per platform, vocal/instrumental stem separation
  - Voiceover, voice cloning and conversion, translated lip-synced dubbing, beat-matched harmonic DJ mixes
- **Privacy:** tracked face blur (everyone, one person, or everyone except the host) and redaction boxes for plates, screens and documents.
- **Sources and delivery:**
  - Public links, including Google Drive files and folders, and uploads
  - 8-bit or 10-bit (`bit_depth: 10`, TPDF-dithered) MP4/GIF in H.264/H.265/VP9, plus ProRes 4444 straight-alpha `.mov` (`format: "mov"`), every platform aspect ratio, up to 4K at 60 fps
  - Several separate files from one timeline

</details>

<details>
<summary><b>Use cases</b></summary>

<br/>

| Use case | Typical path |
| --- | --- |
| **Faceless channel** | Script → voiceover → B-roll and motion graphics → music → captions → export |
| **Podcast to shorts** | `source_map` → pick the strongest moments → multicam or split-screen 9:16 → captions → music → one file per short |
| **Talking-head polish** | Silence and filler removal → punch-in jump cuts → grade → lower third → loudness master |
| **Interview / documentary** | Story-first assembly → J/L cuts → speaker names → color match across cameras |
| **Green screen and background swap** | Key or AI matte → new background → color-match the speaker to it |
| **Product and explainer reels** | Slides cropped to content → animated stats → hand-tracked labels → brand kit |
| **Localization** | Translated, voice-cloned dub → lip-sync → captions in the new language |

</details>

<details>
<summary><b>Write your own house-style skill (copy and customize)</b></summary>

<br/>

Save it to `.claude/skills/my-show-style/SKILL.md` (Claude Code), `.cursor/skills/`, `~/.openclaw/skills/`, `~/.hermes/skills/` or `~/.config/opencode/skills/`. Or store it on your Levea account with `save_skill` so every client can use it.

````markdown
---
name: my-show-style
description: "Edit videos in our channel's 9:16 house style with Levea."
caption_template: hormozi
---

# My Show house style

When the user asks to edit a clip in our house style:

1. Inspect: execute_batch with timeline_view and source_map.
2. If the brief picks moments (a short, highlights), plan first:
   PLAN_EDITORIAL_CUT { objective } → ASSEMBLE_PICTURE_EDIT.
3. One execute_batch, sent with "dry_run": true first, then for real:
   - REMOVE_SILENCES   { layer_id: "@primary", min_silence_duration: 0.4, padding: 80, remove_filler_words: true }
   - VERTICAL_REFRAME  { aspect_ratio: "9:16", mode: "track_face" }
   - COLOR_GRADE       { color_preset: "warm", contrast: 1.08, saturation: 1.05 }
   - GENERATE_CAPTIONS { style: "impact", max_words_per_chunk: 3, position: "bottom" }
   - TITLE_CARD        { template: "lower_third", headline: "<guest name>", subline: "<role>", start_time: 2, duration_sec: 4 }
   - GENERATE_MUSIC    { prompt: "upbeat", mix_role: "under_dialogue" }
   - AUTO_DUCK         { mode: "music_under_speech", duck_db: -14 }
   - MASTER_AUDIO      { delivery_target: "streaming_tiktok" }
4. render_preview at 3 timestamps; fix anything covering a face.
5. execute_action EXPORT_VIDEO with action_params { quality: "high" }.

Brand: pass brand_kit_id: "<your brand kit id>" on the execute_batch call.
````

`padding` is in milliseconds. Every step above was checked against the live action schemas with `dry_run`.

</details>

<details>
<summary><b>OpenClaw and Hermes: plugin vs skill</b></summary>

<br/>

- **The plugin** (`openclaw-ai-video-editor`, `levea-video-editor` for Hermes) is the **tools**: the direct actions and batches, previews, skill discovery, job / task status and uploads, with your API key and streamed progress.
- **The skill** (`levea-ai-video-editor`, or your own `SKILL.md`) is the **instructions**: when to use Levea, which parameters and house rules to pass, and how to handle approvals, preview checks and long-running edits.

Install both: the plugin makes Levea callable, and the skill makes your agent use it well.

</details>

---

## 🔗 Links

- **Studio & API keys:** [livecore.ai](https://livecore.ai/?openclaw=1&utm_source=github&utm_medium=listing&utm_campaign=mcp)
- **Guide:** [How to edit videos with Claude](./docs/edit-videos-with-claude.md)
- **Guide:** [Put a big word behind the person talking](./docs/put-a-big-word-behind-you.md) (copy-paste prompt)
- **Guide for AI agents:** [AGENTS.md](./AGENTS.md)
- **MCP server reference & HTTP API:** [mcp-server/README.md](./mcp-server/README.md)
- **npm:** [`levea-mcp-server`](https://www.npmjs.com/package/levea-mcp-server)
- **MCP Registry:** [`io.github.brajendrak00068/levea-mcp-server`](https://registry.modelcontextprotocol.io/v0/servers?search=levea-mcp-server)
- **ClawHub:** [plugin](https://clawhub.ai/brajendrak00068/plugins/openclaw-ai-video-editor) · [skill](https://clawhub.ai/brajendrak00068/skills/levea-ai-video-editor)
- **Other packages in this repo:** [`claude-plugin/`](./claude-plugin) · [`chatgpt-plugin/`](./chatgpt-plugin) · [`.cursor-plugin/`](./.cursor-plugin) · [`gemini-extension.json`](./gemini-extension.json) · [`hermes-plugin/`](./hermes-plugin) · [`hermes-levea/`](./hermes-levea)

**Privacy:** edits send your prompt, source links and project ids to the Levea API ([privacy](https://www.livecore.ai/privacy) · [terms](https://www.livecore.ai/terms)). The local stdio MCP server also sends a tiny anonymous usage ping (event name, client version, whether a key is set). Turn it off with `LEVEA_TELEMETRY=off`.

**Security:** [SECURITY.md](./SECURITY.md) · **Contributing:** [CONTRIBUTING.md](./CONTRIBUTING.md) · **Instagram:** [`@levea_ai`](https://www.instagram.com/levea_ai) · **Contact:** [brajendra@livecore.ai](mailto:brajendra@livecore.ai) · [GitHub issues](https://github.com/brajendrak00068/agentic-ai-video-production/issues)

## License

[MIT](./LICENSE)
