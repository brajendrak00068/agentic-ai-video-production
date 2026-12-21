# AGENTS.md — working on this repository

For AI coding agents (and people) changing the code and docs in this repo: the open-source Levea clients — the MCP server `levea-mcp-server` (`mcp-server/`), the OpenClaw plugin (`index.ts`), the Hermes plugin (`hermes-plugin/`) and MCP registration (`hermes-levea/`), the Claude Code / Cursor plugin (`claude-plugin/`), the ChatGPT app and GPT Action kit (`chatgpt-plugin/`, `chatgpt/`), and the installable skills (`skills/`). The video engine itself is hosted and is not in this repo.

**Calling Levea as an agent, not changing it?** Read [`llms.txt`](./llms.txt) or the [Agent guide in `mcp-server/README.md`](./mcp-server/README.md#agent-guide). Both are generated from the tool snapshot, so they match what the server lists.

## The tool surface has one source

<!-- surface:start name=surface-summary -->
`levea-mcp-server` 0.8.15 lists **37 tools** — the same on the hosted endpoint and with `npx -y levea-mcp-server`. Your agent plans the edit and the direct tools run it: `search_tools` → `source_map` → `execute_batch` → `render_preview` → `VERIFY_EDIT` → `EXPORT_VIDEO`.
<!-- surface:end -->

- **Code:** `mcp-server/src/server.ts` — `TOOL_DEFS` (name, description, inputSchema), `TOOL_ANNOTATIONS` (title and hints, exhaustive over `TOOL_DEFS`), `listedTools()` (what `tools/list` offers), `mcpInstructions` (the `initialize` instructions) and `REMOVED_AUTONOMOUS_TOOL_NAMES` + `removedAutonomousToolMessage` (the answer to a call of a tool of the removed autonomous mode: the direct-tool path, not "unknown tool").
- **Snapshot:** `mcp-server/surface/` — what the built server actually answers to `initialize` + `tools/list`, in process (SDK in-memory transport, no network): `index.json` (version, tool names in list order, title, annotations, description and schema hashes, instructions) and one JSON file per tool in `default/`. A snapshot diff in a PR is the review of a tool-surface change.
- **Docs and manifests** read only the snapshot. Never type a tool name list, a tool table or a tool count into a doc by hand; put a generated block there instead.

The hosted endpoint (`https://api.livecore.ai/api/v1/misc/mcp`) serves the published npm package, so it lists exactly the snapshot. Agents always use the direct tools (owner decision, 2026-12-19): no agent-facing surface in this repo offers or documents Levea planning an edit from a prompt. The one exception is the ChatGPT GPT Action kit (`chatgpt/openapi.json`, `LEVEA_CHATGPT_ACTION_SPEC.json`), which has no direct-tool operation yet.

## Changing a tool

1. Edit `mcp-server/src/server.ts` (new tools also need an entry in `TOOL_ANNOTATIONS`, and a group in `TOOL_GROUPS` in `scripts/surface-config.mjs` — `docs:generate` fails until every tool has one).
2. In `mcp-server/`: `npm run surface:snapshot` (builds, then rewrites `surface/`).
3. `npm run docs:generate` (rewrites every generated block, `llms.txt` and the manifests).
4. Renamed or removed a tool? Add it to `TOOL_ALIASES` in `scripts/surface-config.mjs` with a note and the replacement; the docs test then fails on any doc that still names it without saying it was removed or renamed.
5. `npm test`, and add a `mcp-server/CHANGELOG.md` entry. `npm run surface:changelog` prints the tool-surface diff against `origin/main` (added / removed tools, changed descriptions, schemas, annotations, instructions) to paste in.

The natural-language request fields of the ChatGPT GPT Action kit have their own source, `contract/edit-contract.json`, propagated to `chatgpt/openapi.json` and `LEVEA_CHATGPT_ACTION_SPEC.json` by `node scripts/sync-contract.mjs` (see [CONTRIBUTING.md](./CONTRIBUTING.md)).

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
