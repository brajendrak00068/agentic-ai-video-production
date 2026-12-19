# Contributing

Thanks for helping improve the Levea clients. This repository holds the open-source clients (MCP server, OpenClaw and Hermes plugins, Claude Code plugin, skills, ChatGPT manifests); the video engine itself is hosted.

## Before you start

- **Bugs and ideas:** open an issue with the template. For security issues, follow [SECURITY.md](./SECURITY.md) instead.
- **The MCP tool surface has one source:** `mcp-server/src/server.ts`. Tool tables, tool lists, tool counts and manifest versions in the docs are generated from its snapshot (`mcp-server/surface/`); never type them by hand. After changing a tool, run `npm run surface:snapshot && npm run docs:generate` in `mcp-server/`. The full workflow is in [AGENTS.md](./AGENTS.md).
- **The ChatGPT GPT Action kit's request fields have one source:** `contract/edit-contract.json`. To add or change a field, edit that file and run `npm run sync-contract`; never hand-edit the generated params in the ChatGPT specs (`chatgpt/openapi.json`, `LEVEA_CHATGPT_ACTION_SPEC.json`). Run `npm run sync-contract -- --check` before pushing; it fails if they drift (it also runs on `prepublishOnly`).

## Checks

```bash
npm ci && npm run build                     # OpenClaw plugin
cd mcp-server && npm ci && npm run build && npm test
npm run docs:check                          # snapshot, generated docs/manifests and contract copies in sync (CI runs this too)
```

Keep pull requests focused, describe what changed and why, and never commit API keys or `.env` files.
