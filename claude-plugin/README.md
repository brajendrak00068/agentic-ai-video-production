# Levea AI Video Editor plugin

AI video editing your agent drives inside Claude Code and Cursor. Describe the edit in plain language: your agent plans it with Levea's direct editing tools, and Levea runs each action on its editing engine, renders preview frames to check the result and exports a finished MP4.

## What's inside

- `.mcp.json` connects to the hosted Levea MCP server: `https://api.livecore.ai/api/v1/misc/mcp` (Streamable HTTP).
- `plugin.json` and `mcp.json` describe the same plugin in the [Agent Plugins](https://agent-plugins.org) format, which GitHub Copilot reads.
- `skills/levea-video-editor` teaches the agent how to drive the editor.

## Setup

1. Install the plugin (Claude Code: `/plugin marketplace add brajendrak00068/agentic-ai-video-production`; Cursor: from the Cursor Marketplace).
2. On first use your client opens the Levea sign-in page (OAuth). Sign in or create a free account at https://www.livecore.ai/?utm_source=claude-plugin&utm_medium=listing&utm_campaign=mcp .
3. Ask for an edit, for example: "Make three 30-second vertical clips with captions from this video: <URL>".

No API key is needed with OAuth. Plans: Free (3 edits/month, 720p, watermark) and paid plans with higher limits; see https://www.livecore.ai/?utm_source=claude-plugin&utm_medium=listing&utm_campaign=mcp .

## Links

- Docs: https://github.com/brajendrak00068/agentic-ai-video-production/blob/main/mcp-server/README.md
- Privacy: https://livecore.ai/privacy · Terms: https://livecore.ai/terms
- Support: brajendra@livecore.ai or https://github.com/brajendrak00068/agentic-ai-video-production/issues
