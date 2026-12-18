# hermes-levea

Thin **Hermes** wrapper for the Levea AI video editor. There is intentionally
almost nothing here: the real integration is the
[`levea-mcp-server`](../mcp-server/) MCP server. Hermes connects to external
tool servers over MCP, so the "plugin" is just a registration that points
Hermes at that server.

This keeps one tool surface (the MCP server, backed by one backend contract)
instead of a bespoke Hermes codebase that drifts.

## Register with Hermes (hosted server — default, nothing to install)

Hermes reads MCP servers from `~/.hermes/config.yaml` under `mcp_servers`
(HTTP servers take `url` + `headers` or `auth: oauth`; `${VAR}` placeholders
resolve from the environment and `~/.hermes/.env`). Point it at the hosted
Levea MCP endpoint (Streamable HTTP):

```yaml
mcp_servers:
  levea:
    url: "https://api.livecore.ai/api/v1/misc/mcp"
    auth: oauth            # sign in once: `hermes mcp login levea`
```

Or with an API key instead of OAuth (key from https://livecore.ai/?utm_source=hermes-levea&utm_medium=listing&utm_campaign=mcp):

```yaml
mcp_servers:
  levea:
    url: "https://api.livecore.ai/api/v1/misc/mcp"
    headers:
      Authorization: "Bearer ${LEVEA_API_KEY}"
```

[`mcp.json`](./mcp.json) and [`hermes.plugin.json`](./hermes.plugin.json) carry
the same remote entry (API-key header) for tools that import a JSON
`mcpServers` block (for example `hermes import-agent claude-code`).

## Fallback: local stdio server (`npx`)

If your Hermes build cannot reach HTTP MCP servers, run the npm package over
stdio instead (Node 18+):

```yaml
mcp_servers:
  levea:
    command: npx
    args: ["-y", "levea-mcp-server@^0.8.12"]
    env:
      LEVEA_API_URL: "https://api.livecore.ai"
      LEVEA_API_KEY: "${LEVEA_API_KEY}"
```

```bash
export LEVEA_API_KEY="your-levea-api-key"   # from https://livecore.ai/?utm_source=hermes-levea&utm_medium=listing&utm_campaign=mcp
```

Both paths list the same tools and call the same backend.

Levea's autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`,
`get_active_task`: Levea plans and runs the edit from one prompt) is off by default.
Only the stdio path can turn it on: add `LEVEA_ENABLE_AUTONOMOUS: "1"` to its `env`. The hosted endpoint does not offer it.

## Tools

The `levea-mcp-server` surface (the hosted endpoint and the stdio fallback list the same tools by default):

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

See the
[MCP server README](../mcp-server/README.md).
