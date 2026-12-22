# Contributing

Thanks for helping improve the Levea clients. This repository holds the open-source clients (MCP server, OpenClaw and Hermes plugins, Claude Code plugin, skills, ChatGPT manifests); the video engine itself is hosted.

## Before you start

- **Bugs and ideas:** open an issue with the template. For security issues, follow [SECURITY.md](./SECURITY.md) instead.
- **The MCP tool surface has one source:** `mcp-server/src/server.ts`. Tool tables, tool lists, tool counts and manifest versions in the docs are generated from its snapshot (`mcp-server/surface/`); never type them by hand. After changing a tool, run `npm run surface:snapshot && npm run docs:generate` in `mcp-server/`. The full workflow is in [AGENTS.md](./AGENTS.md).

## Checks

```bash
npm ci && npm run build                     # OpenClaw plugin
cd mcp-server && npm ci && npm run build && npm test
npm run docs:check                          # snapshot and generated docs/manifests in sync (CI runs this too)
```

Keep pull requests focused, describe what changed and why, and never commit API keys or `.env` files.
