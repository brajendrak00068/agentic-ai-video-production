---
name: editorial-title-cards-graphics
description: "Add broadcast & creator-grade editorial title cards, lower thirds, chapter titles, split titles, stat/step/product callouts, location/map tags, news headlines, and 3D shader titles (TITLE_CARD, 80 templates + 3-Layer Title Intelligence System across 8 genre registers)."
version: 1.0.6
author: levea_ai
license: MIT
---

# Editorial Title Cards, Lower Thirds & 3-Layer Title Intelligence

Design and place broadcast-grade title cards, speaker lower thirds, chapter dividers, split titles, callout badges, and 3D titles using Levea's **3-Layer Title Intelligence System**.

## Setup

This skill calls the Levea (`livecore.ai`) cloud GPU video editing service. Pick the connection that matches your host:

- **Option A — Hosted MCP with OAuth 2.1 (Claude Code, Claude.ai, ChatGPT, Perplexity, Cursor, Windsurf, Cline, Grok Bot, OpenClaw, Hermes — no API key needed):**
  - Connect to `https://api.livecore.ai/api/v1/misc/mcp` (Streamable HTTP, OAuth 2.1 + PKCE).
  - In Claude Code: `claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp`, then run `/mcp` to sign in with your browser.
- **Option B — OpenClaw Plugin or Local stdio MCP (`LEVEA_API_KEY`):**
  1. Install the tool plugin if not already installed: `openclaw plugins install clawhub:openclaw-ai-video-editor` (OpenClaw) or `npx -y levea-mcp-server` (local stdio MCP).
  2. Sign up and generate a free API key at https://livecore.ai/?openclaw=1&utm_source=clawhub&utm_medium=skill&utm_campaign=editorial-title-cards-graphics
  3. Provide the key: set `apiKey` in the OpenClaw plugin config, or set `LEVEA_API_KEY` in the MCP server config (`LEVEA_API_URL` is optional and defaults to `https://api.livecore.ai`).
  4. Call `source_map` with your `video_url`: it creates a project and returns its project ID (pass it as `project_id` on every later call); `EXPORT_VIDEO` returns the MP4 URL.

## When to use

- Adding an opening hook title, documentary chapter card, or split-screen title that adapts to the video's pixel luminance, color palette, and emotional genre.
- Identifying speakers (`speaker_lower_third`, `lower_third`, `name_badge`), locations (`location_tag`, `map_label`), steps (`step_indicator`), products (`product_callout`), metrics (`stat_tag`, `number_counter`, `counter`), or news breaking banners (`news_headline`, `ticker_bar`).
- Creating magazine-grade media lockups (`bracket_word_swap`, `polaroid_frame`, `memory_card`, `knockout_text`, `camera_ui`) or behind-the-subject depth titles (`behind_subject: true`).

## The 3-Layer Title Intelligence System (`TITLE_CARD`)

Every `TITLE_CARD` call automatically runs through three intelligence layers when explicit overrides are omitted:

1. **Layer 1 — Frame Pixel Contrast & Eyedropper Palette:**
   - Measures real frame luminance (`meanY`, `p15Y`, `p85Y`, `stdY`) in the target placement band (`top`, `center`, `bottom`, `lower_third`) and samples the footage's dominant chroma to derive a harmonic complementary/warm-cool accent color.
   - Keeps titles frameless with crisp multi-stop drop shadows over dark/medium footage (`meanY < 0.72`), and adds a translucent glass/scrim backing plate only when bright high-key backgrounds (`meanY >= 0.72`) demand contrast protection.
2. **Layer 2 — 8 Emotional Genre Typography & Motion Registers:**
   - Automatically selects distinct font pairings (`headlineFont` + `sublineFont`), tracking, casing, and entrance choreography (`masked_line_rise`, `track_in`, `scale_settle`, `slide_in`, `fade_in`, `typewriter`, `pop`) across 8 genres (picked from the footage and brief, not a parameter; set `title_font_family` / `animation` to choose yourself):
     - Documentary / historical (`Cinzel` / `Playfair Display` + `Plus Jakarta Sans`, `track_in`)
     - Cinematic drama (`Cormorant Garamond` / `Playfair Display`, `fade_in`)
     - Tech explainer (`Space Grotesk` / `Syne` + `JetBrains Mono`, `typewriter` / `masked_line_rise`)
     - Finance / business (`Fraunces` / `Bodoni Moda` + `DM Sans`, `masked_line_rise`)
     - Podcast (`Plus Jakarta Sans` / `Outfit`, `pop`)
     - Sports / fitness (`Bebas Neue` / `Anton` / `Teko`, `scale_settle`)
     - Lifestyle / vlog / food (`Fraunces` / `Poppins`, `slide_in`)
     - Luxury / wedding (`Cormorant Garamond` / `Cinzel`, `fade_in`)
3. **Layer 3 — Editorial templates (`TITLE_CARD`)**, the ones to reach for first out of 80 (`get_action_schema { action: "TITLE_CARD" }` lists them all):

| Tier | `TITLE_CARD` `template` IDs | Purpose |
| :--- | :--- | :--- |
| **Core editorial** | `speaker_lower_third`, `chapter_title`, `split_title`, `step_indicator`, `headline_card`, `stat_tag`, `number_counter` | Speaker name/role straps with accent rule, full-frame chapter dividers, left/right contrasting split titles, numbered recipe/tutorial step badges, a statement card for quotes and takeaways, and metrics that count up. |
| **Contextual & commercial** | `product_callout`, `location_tag`, `comparison_title`, `map_label` | Product cards (`label` + `headline` + `subline`), location pills, `VS` comparison headers, and geographic labels. |
| **Broadcast & news** | `news_headline`, `ticker_bar`, `ticker` | Breaking-news lower straps and scrolling tickers. |
| **Media-Integrated Lockups (6)** | `bracket_word_swap`, `polaroid_frame`, `memory_card`, `knockout_text`, `sticker_label`, `camera_ui` | Live video/image PIP frames inside opening `( )` brackets, tilted Polaroids, rounded cinema memory cards, video-filled knockout typography (`mask_mode: "fill"`), tilted sticker badges, and camera viewfinder HUDs. |

## Tool interface

<!-- surface:start name=skill-surface -->
**On the Levea MCP server** (`https://api.livecore.ai/api/v1/misc/mcp`, or `npx -y levea-mcp-server`): your agent plans the edit and the direct tools run it — `search_tools` → `source_map` → `execute_batch` → `render_preview` (look; fix with another `execute_batch`) → `VERIFY_EDIT` → `EXPORT_VIDEO`, with `get_action_schema` for exact params and `search_skills` / `load_skill` for craft playbooks.
`levea-mcp-server` 0.8.22 lists 37 tools, the same on the hosted endpoint and with npx; Levea does not plan edits from a prompt for agents (the old autonomous tools were removed).
<!-- surface:end -->

Plan the edit yourself and drive Levea's direct tools: `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO` (the same tools on the MCP server and in the OpenClaw plugin). Call `search_skills` / `load_skill` (`skill_id: "vulkan-title-editorial-graphics"`) for this craft's playbook, `get_action_schema` for exact params, then run the planned canonical actions with `execute_batch` (`action: "TITLE_CARD"`) and check them with `render_preview`.

### Example tool input

For "Add a documentary chapter title at 0:00, a speaker lower third at 0:03 when the host starts speaking, a counter when the 300% growth metric is mentioned, and a headline card on the final summary", plan the edit as canonical actions (read the times with `query_transcript`):

```json
{
  "project_id": "project_example_01",
  "actions": [
    { "action": "TITLE_CARD", "params": { "template": "chapter_title", "headline": "Chapter 1: The Turnaround", "start_time": 0, "duration_sec": 3 } },
    { "action": "TITLE_CARD", "params": { "template": "speaker_lower_third", "headline": "Maya Chen", "subline": "Host", "start_time": 3, "duration_sec": 4 } },
    { "action": "TITLE_CARD", "params": { "template": "counter", "headline": "year-on-year growth", "value": 300, "suffix": "%", "start_time": 48, "duration_sec": 3 } },
    { "action": "TITLE_CARD", "params": { "template": "headline_card", "headline": "Small teams ship faster", "start_time": 112, "duration_sec": 4 } }
  ]
}
```

(An `execute_batch` call; check each action's params with `get_action_schema`.)

## Capabilities

- 80 title-card templates (`TITLE_CARD`): lower thirds, chapter and split titles, counters, checklists, maps, social cards, kinetic type and media lockups.
- Frame-contrast & eyedropper palette probing across 8 genre registers.
- Behind-the-subject depth titles (`behind_subject: true`) with automatic AI subject cutout foregrounding.
- Automatic face-avoidance and caption/card Y-collision de-stacking for cards placed automatically. A `position` and size a direct call gives explicitly are kept; a clash is reported instead of moved, and the receipt says what landed.
- `graphic_scale` from the smallest readable size up to 2x. A scale whose lines would fall below the legibility floor, or a card that would not fit the frame, is refused with a typed reason instead of being shrunk or clipped.
- Schemas per template: `get_action_schema { action: "TITLE_CARD" }` lists the params every card takes; `params_for_template: "<template>"` lists one template's own params.
- Letter builds (`letter_build`, text templates with letter entrances) sweep across the whole title in reading order, keeping its line layout as letters appear.
- A title behind a moving object: `ROTO_OBJECT { layer_id, box | point, effect: "cutout" }` puts the tracked object on its own layer above the clip; place the title between them.

## Response fields (direct calls)

- `success` (boolean): every step ran (a batch is atomic unless `allow_partial` is set).
- `status` (string): `completed`; `running` (the call outlived the wait and keeps running: follow its `dc_…` `taskId` with `check_task_status`, or resend the identical call, which is never applied twice); or a failure with `failureCode` (`INVALID_PARAMS` lists every bad param before anything runs; `BATCH_STEP_FAILED` names `failedStepIndex`, nothing saved).
- `projectId` (string): the project; pass it as `project_id` on every later call.
- `stepReceipts` (array): one receipt per step, listing `createdLayerIds`.
- `finishingApplied` / `structuralChanges`: what the structural finishing pass (safe zones, timeline reconcile, layout) changed after the steps.
- `jobId` (string, optional): an export still rendering; poll `check_job_status` with `wait: true`.
- `videoUrl` (string, optional): the exported file.
- `render_check` (object): the picture check on every edit that changed the video: `status` (`ok`, `broken` or `unavailable`), up to 6 small `frames` of the result, and `findings` (`code`, `layerId`, `time`, `detail`, `fix`). It catches black frames, video that did not decode and layers nobody can see, not taste. `preview: false` skips it.

`render_check: ok` is not a review, and results stay `verificationStatus: "unverified"` until you look: check them with `render_preview` and `VERIFY_EDIT` before `EXPORT_VIDEO`.
