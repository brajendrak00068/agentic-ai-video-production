# Submitting Levea to the ChatGPT / Codex plugin directory

Rules: [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines) and [submission](https://developers.openai.com/plugins/deploy/submission). Checked 2026-12-29.

## What is submitted

`chatgpt-plugin/levea-chatgpt-plugin.zip`: `plugin.json` (listing, five positive and three negative test cases, demo recording URL, release notes), `mcp.json` (endpoint and OAuth) and `assets/`. No secret goes in it.

The endpoint is `https://api.livecore.ai/api/v1/misc/mcp-chatgpt`, not the default one. OpenAI does not accept an action search with a generic executor (guideline 6.2(b)), so this surface (`mcp-server/src/chatgpt.ts`) gives every operation its own tool. List it after `npm run build`:

```bash
node -e "for (const t of require('./dist/server.js').listedTools('chatgpt')) console.log(t.name, t.annotations)"
```

## Before submitting

1. **Business verification** (owner): platform.openai.com → Settings → Organization → General → Verifications → Business, as **Blaze Digital Entertainment Pvt Ltd**.
2. **The endpoint is live**: an unauthenticated POST answers 401 with a `WWW-Authenticate` header naming `/.well-known/oauth-protected-resource/api/v1/misc/mcp-chatgpt`.
3. **Domain check**: the portal gives a token; set it as `OPENAI_APPS_CHALLENGE_TOKEN` on the API, which serves it at `/.well-known/openai-apps-challenge`.
4. **Every test case was run on the reviewer account**, in ChatGPT, against the live endpoint.
5. **`demo_recording_url`** in `plugin.json` opens without signing in and shows the test cases.

## In the portal

1. platform.openai.com/plugins → create a plugin → upload the ZIP.
2. Connect with OAuth, signing in as the reviewer account. Wait for the tool scan.
3. Review information → Review details → enter the reviewer login: the login page, email and password. The account has no code or email step. Never put these in this repository.
4. Countries, then Submit for review.

## Why the hints are what they are

- **Read-only**: reads, previews and checks. They change nothing in a project.
- **Destructive**: whatever changes, replaces or removes something, even when `undo` brings it back.
- **Open world**: tools that fetch a public URL, or look for or generate media outside the account.

## After approval

- The origin (`https://api.livecore.ai`) cannot change. A new path can.
- Tool names and inputs are what was reviewed. Add tools freely; before renaming or removing one, submit a new version.
- Edited test cases or listing text need a new ZIP upload.
