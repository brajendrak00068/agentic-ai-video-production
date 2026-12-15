# AGENTS.md — working on this repository

For AI coding agents (and people) changing the code and docs in this repo: the open-source Levea clients — the MCP server `levea-mcp-server` (`mcp-server/`), the OpenClaw plugin (`index.ts`), the Hermes plugin (`hermes-plugin/`) and MCP registration (`hermes-levea/`), the Claude Code / Cursor plugin (`claude-plugin/`), the ChatGPT app and GPT Action kit (`chatgpt-plugin/`, `chatgpt/`), and the installable skills (`skills/`). The video engine itself is hosted and is not in this repo.

**Calling Levea as an agent, not changing it?** Read [`llms.txt`](./llms.txt) or the [Agent guide in `mcp-server/README.md`](./mcp-server/README.md#agent-guide). Both are generated from the tool snapshot, so they match what the server lists.

## The tool surface has one source

<!-- surface:start name=surface-summary -->
`levea-mcp-server` 0.8.12 lists **37 tools** by default (`npx -y levea-mcp-server`). Autonomous mode (`autonomous_edit`, `autonomous_edit_streaming`, `queue_edit`, `get_active_task`) is on when `LEVEA_ENABLE_AUTONOMOUS=1` is set (41 tools); the hosted endpoint sets it, so it lists all 41, the direct tools first.
<!-- surface:end -->

- **Code:** `mcp-server/src/server.ts` — `TOOL_DEFS` (name, description, inputSchema), `TOOL_ANNOTATIONS` (title and hints, exhaustive over `TOOL_DEFS`), `AUTONOMOUS_TOOL_NAMES` + `listedTools(autonomous)` (what `tools/list` offers without / with `LEVEA_ENABLE_AUTONOMOUS`), `DIRECT_ONLY_TEXT` (description edits in the default list) and `mcpInstructions` (the `initialize` instructions).
- **Snapshot:** `mcp-server/surface/` — what the built server actually answers to `initialize` + `tools/list`, in process (SDK in-memory transport, no network), in both modes: `index.json` (version, per mode: tool names in list order, title, annotations, description and schema hashes, instructions) and one JSON file per tool in `default/` and `autonomous/`. A snapshot diff in a PR is the review of a tool-surface change.
- **Docs and manifests** read only the snapshot. Never type a tool name list, a tool table or a tool count into a doc by hand; put a generated block there instead.

The hosted endpoint (`https://api.livecore.ai/api/v1/misc/mcp`) serves the published npm package with `LEVEA_ENABLE_AUTONOMOUS=1` (on since 2026-12-12, editor PR #2677): it lists the direct tools first and the autonomous tools after them. Docs and plugin manifests that point at the hosted endpoint describe the direct tools first and autonomous mode as delegation for a caller that cannot run its own look-and-fix loop.

## Changing a tool

1. Edit `mcp-server/src/server.ts` (new tools also need an entry in `TOOL_ANNOTATIONS`, and a group in `TOOL_GROUPS` in `scripts/surface-config.mjs` — `docs:generate` fails until every tool has one).
2. In `mcp-server/`: `npm run surface:snapshot` (builds, then rewrites `surface/`).
3. `npm run docs:generate` (rewrites every generated block, `llms.txt` and the manifests).
4. Renamed or removed a tool? Add it to `TOOL_ALIASES` in `scripts/surface-config.mjs` with a note and the replacement; the docs test then fails on any doc that still names it without saying it was removed or renamed.
5. `npm test`, and add a `mcp-server/CHANGELOG.md` entry. `npm run surface:changelog` prints the tool-surface diff against `origin/main` (added / removed tools, changed descriptions, schemas, annotations, instructions) to paste in.

Edit request fields of `autonomous_edit` have their own source, `contract/edit-contract.json`, propagated by `node scripts/sync-contract.mjs` (see [CONTRIBUTING.md](./CONTRIBUTING.md)).

## Generated vs. hand-written

| What | How it is produced |
| --- | --- |
| `mcp-server/surface/**` | `npm run surface:snapshot` (`mcp-server/scripts/surface-snapshot.mjs`) from the built server |
| Blocks between `<!-- surface:start name=… -->` and `<!-- surface:end -->` in `README.md`, `AGENTS.md`, `mcp-server/README.md`, `mcp-server/llms-install.md`, `llms-full.txt`, `hermes-levea/README.md`, `hermes-plugin/README.md`, `claude-plugin/skills/levea-video-editor/SKILL.md` and every `skills/**/SKILL.md`; the `# surface:start` block (description) in `hermes-plugin/plugin.yaml` | `npm run docs:generate` (`scripts/generate-docs.mjs`) — renderers `surface-summary`, `tool-groups`, `tool-reference`, `agent-guide`, `skill-surface`, `hermes-tools`, `hermes-description` |
| `llms.txt` (whole file) | `npm run docs:generate` |
| Agent guide text (in `mcp-server/README.md` and `llms.txt`) | template `scripts/templates/agent-guide.md` + snapshot values |
| `mcp-server/manifest.json` `version`, `tools`, `_meta.tools` | `npm run docs:generate` — the default list (what the hosted endpoint and a fresh `.mcpb` list) |
| `version` of `mcp-server/server.json` (+ its npm package entry), `gemini-extension.json`, `chatgpt-plugin/plugin.json` | `npm run docs:generate`, from `mcp-server/package.json` (these wrap the MCP server and have no release line of their own) |
| `claude-plugin/.cursor-plugin/plugin.json` version; `openclaw.plugin.json` version and `contracts.tools` | `npm run docs:generate`, from `claude-plugin/.claude-plugin/plugin.json`, the root `package.json` and the `api.registerTool` names in `index.ts` (own release lines: bump those by hand) |
| `levea-mcp-server@^x.y.z` pins in `hermes-levea/` | `npm run docs:generate`, from `mcp-server/package.json` |
| "Tool parameters" lists in `skills/**/SKILL.md`, the request-field table in `mcp-server/README.md`, the ChatGPT OpenAPI specs, contract copies | `node scripts/sync-contract.mjs` from `contract/edit-contract.json` |
| Everything else (prose, capability lists, comparisons, the OpenClaw/Hermes plugin code, submission docs, `CHANGELOG.md`) | hand-written — the docs test still checks the tool names in it |

Block syntax: a start marker `<!-- surface:start name=<renderer> -->` (anything after the name inside the comment is ignored), the generated content, and `<!-- surface:end -->`. Start and end on one line render inline. Removing a required marker fails `docs:generate`. Do not edit inside the markers; change the renderer, the template or the server.

## Checks

```bash
cd mcp-server && npm ci
npm run surface:snapshot          # build + rewrite surface/
npm run docs:generate             # rewrite generated docs + manifests
npm run sync-contract             # edit-contract copies
npm test                          # includes test/surfaceDocs.test.mjs
npm run docs:check                # all of the above in --check mode (what CI runs, plus git diff --exit-code)
```

`test/surfaceDocs.test.mjs` fails when:
- `surface/` does not match the built server (run `npm run surface:snapshot`);
- a doc or `SKILL.md` names, in inline code or as a call in a code block, a tool-like name (`list_…`, `get_…`, `apply_…`, …) that is not in the snapshot, not a read tool reached through `execute_action`, and not a Hermes / OpenClaw plugin tool — or names a `TOOL_ALIASES` entry without saying it was removed or renamed;
- a doc puts a number in front of "caption templates" (the library lives on the server and grows; say "built-in caption templates" and point at `list_caption_templates`);
- a manifest's version or tool list differs from the snapshot.

CI (`.github/workflows/docs-surface.yml`) runs on pull requests and on `main`: build, snapshot, `docs:generate`, `sync-contract`, `git diff --exit-code`, then `npm test`.

## Do not

- `npm publish`, run `mcp-server/mcp-publish-sync.js` (it packs a `.mcpb` and publishes to Smithery) or trigger `publish-mcp-registry.yml` (it runs on pushes to `main` that touch `mcp-server/server.json` / `mcp-server/package.json`) unless you are cutting a release.
- Hand-edit generated blocks, `llms.txt`, `surface/` or the generated manifest fields: the next `docs:generate` overwrites them and CI fails on the diff.
- Commit API keys, `.env` files or internal architecture details (`scripts/install-hooks.sh` enables the leak-scan pre-commit hook; `npm run scan-leaks` in `mcp-server/`).
