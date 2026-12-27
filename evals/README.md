# Agent evals

Do real agents find the right Levea action, and how much do they have to read to get there?

`run.mjs` gives the `claude`, `codex` and `gemini` CLIs ten everyday requests ("make the music quieter whenever someone speaks"). Each agent looks the answer up with the Levea tools and names one action. Nothing is edited or exported.

```bash
npm --prefix mcp-server run build
LEVEA_API_KEY=lc_... node evals/run.mjs                      # every case on every agent
LEVEA_API_KEY=lc_... node evals/run.mjs --agents codex --cases title,grade --jobs 1
```

- The CLIs must be installed and signed in. The runs use your own model quota, so this is run by hand, not in CI.
- `LEVEA_API_URL` tests another server and `LEVEA_MCP_SERVER` another build. `--out results.json` keeps the results, to compare two versions.
- A case passes when the agent used the tools and named an accepted action (`cases.mjs`). A run that hit a rate limit, the time limit or never connected is **inconclusive**, not a failure.
- "Repeated" counts identical calls sent twice, usually a sign that an answer was too long for the agent to read. Clients pass the model either an answer's text or its structured copy, so both sizes are reported.
