# Levea MCP Server — Agent Install Guide

This file helps coding agents (Cline, Claude Code, Cursor, etc.) install and
configure the Levea AI video editor MCP server automatically.

## What this server does
The agent plans the edit and the direct tools execute each action exactly as
given and report what happened (viral clips, animated captions, 6-mode 9:16 CV
reframe, After Effects-style motion graphics, keying, motion tracking, B-roll,
voiceover, music and sound effects, and 8-bit/10-bit HEVC MP4 + ProRes 4444
alpha `.mov` export), plus shader-effect, job status, brand kit, project, asset,
skill and caption-template tools.

<!-- surface:start name=surface-summary -->
`levea-mcp-server` 0.8.11 lists **39 tools** by default — on the hosted endpoint and with `npx -y levea-mcp-server`. Autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) is opt-in on the local package only (`LEVEA_ENABLE_AUTONOMOUS=1`, 43 tools); the hosted endpoint does not offer it.
<!-- surface:end -->

<!-- surface:start name=tool-groups -->
| Group | Tools |
| --- | --- |
| **Plan & inspect** | `search_tools`, `get_action_schema`, `get_sdk_definitions`, `source_map`, `timeline_view` |
| **Edit & look** | `execute_action`, `execute_batch`, `run_script`, `render_preview` |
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

39 tools by default, 43 with autonomous mode. Read tools such as `timeline_view`, `list_layers`, `query_transcript` and `measure_audio` also run inside `execute_batch` / `execute_action`; `search_tools` lists them.

<sub>Generated from the tool snapshot in [`mcp-server/surface/`](https://github.com/brajendrak00068/agentic-ai-video-production/tree/main/mcp-server/surface) (`levea-mcp-server` 0.8.11); edit the table by changing the server or `scripts/`, then run `npm run docs:generate` in `mcp-server/`.</sub>
<!-- surface:end -->

Autonomous mode: with `LEVEA_ENABLE_AUTONOMOUS=1` in the local server's
environment (Claude Desktop `.mcpb`: the "Enable autonomous mode" setting) the
autonomous tools are listed after the direct ones. Without the flag, calling
one of them returns an error naming the flag. The hosted endpoint never lists
them.

## Default: hosted endpoint (OAuth, nothing to install)
Connect to the hosted Streamable HTTP endpoint. The client signs the user in to
Levea with OAuth on first connect; no API key, no local process.

```
https://api.livecore.ai/api/v1/misc/mcp
```

- Claude Code: `claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp`
- Claude Desktop / Claude.ai: Settings → Connectors → Add custom connector → the URL above (or install the `.mcpb` bundle)
- Cursor (`~/.cursor/mcp.json`):
  ```json
  {"mcpServers":{"levea":{"url":"https://api.livecore.ai/api/v1/misc/mcp"}}}
  ```
- Windsurf (`mcp_config.json`):
  ```json
  {"mcpServers":{"levea":{"serverUrl":"https://api.livecore.ai/api/v1/misc/mcp"}}}
  ```
- Cline (`cline_mcp_settings.json`):
  ```json
  {"mcpServers":{"levea":{"type":"streamableHttp","url":"https://api.livecore.ai/api/v1/misc/mcp"}}}
  ```

## Fallback: local stdio server (clients without remote-MCP support)
Only when the client cannot connect to a URL. Runs via npx (the package has no
dependencies; Node 18+) and needs an API key:

| Var | Required | Value |
|---|---|---|
| `LEVEA_API_KEY` | yes (for edits) | Create one at https://livecore.ai/?openclaw=1&utm_source=cline&utm_medium=mcp-server&utm_campaign=levea-mcp-server |
| `LEVEA_API_URL` | no | Defaults to `https://api.livecore.ai` (host only — no path) |
| `LEVEA_ENABLE_AUTONOMOUS` | no | `1` (or `true`) lists the autonomous-mode tools; off by default |

> Legacy `ADSCENE_API_URL` / `ADSCENE_API_KEY` are still accepted as a silent fallback.

```json
{
  "mcpServers": {
    "levea": {
      "command": "npx",
      "args": ["-y", "levea-mcp-server"],
      "env": {
        "LEVEA_API_KEY": "<your-key-from-livecore.ai>"
      }
    }
  }
}
```

- Claude Code (stdio): `claude mcp add levea -e LEVEA_API_KEY=... -- npx -y levea-mcp-server`
- OpenClaw: `openclaw mcp add levea --command "npx -y levea-mcp-server" --env LEVEA_API_KEY=...`

## Verify
Call the `editor_health` tool — it should report the backend as healthy.
`tools/list` returns the tools in the table above (the autonomous ones only with `LEVEA_ENABLE_AUTONOMOUS=1`, after the direct tools).

## Notes for the agent
- Never print or log `LEVEA_API_KEY`.
- Direct tools: `search_tools` and `get_action_schema` return the actions and their parameter schemas; `source_map` and `timeline_view` read the sources and the edit; `execute_action` / `execute_batch` run them; `render_preview` returns rendered frames; `EXPORT_VIDEO` (through `execute_action`) renders the MP4. A direct call that returns status `running` with a `dc_…` taskId is read with `check_task_status`; an identical resend waits for it and is never applied twice.
- Autonomous mode (`LEVEA_ENABLE_AUTONOMOUS=1`, local package only): use `autonomous_edit` only when the agent cannot run its own look-and-fix loop; pass the user's goal verbatim as `prompt`. For long edits prefer `queue_edit` + `check_task_status`. If it returns status `running`, follow it with `get_active_task { project_id }`; never re-send the edit. Mutating edits auto-export.
- Async generation returns a `jobId` to poll with `check_job_status`.
