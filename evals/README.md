# Agent evals

Do real agents find the right Levea action, and how much do they have to read to get there?

`run.mjs` gives the `claude`, `codex` and `gemini` CLIs ten everyday requests ("make the music quieter whenever someone speaks"). Each agent looks the answer up with the Levea tools and names one action. Nothing is edited or exported.

```bash
npm --prefix mcp-server run build
LEVEA_API_KEY=lc_... node evals/run.mjs                      # every case on every agent
LEVEA_API_KEY=lc_... node evals/run.mjs --agents codex --cases title,grade --jobs 1
```

## Whole edits

`--suite edit` gives each agent five real jobs on a 26-second sample video: a captioned reel, a highlight, a title over a talking face, music under speech, and a fix to an existing edit (`jobs.mjs`).

```bash
LEVEA_API_KEY=lc_... node evals/run.mjs --suite edit --agents claude --cases captioned-reel
```

- The saved project is judged by `VERIFY_EDIT`, not by what the agent says: the head clear of text, the ending on a finished sentence, the text readable, the shape and length asked for.
- The saved project must also hold what was asked for: exactly 9:16 or 16:9, captions, the title with its words, its time and its place, and in the fix job nothing else changed.
- `--trials 3` runs every case three times and also reports the cases that passed every time. Agents vary: one pass is not proof.
- An edit not finished in 12 minutes fails.
- It edits in your account and uses your plan. Nothing is exported, and each project is deleted afterwards; `--keep` keeps them so you can watch the result.
- One edit runs at a time by default. All five on three agents can take over an hour.

## Notes

- The CLIs must be installed and signed in. The runs use your own model quota, so this is run by hand, not in CI.
- `LEVEA_API_URL` tests another server and `LEVEA_MCP_SERVER` another build. `--out results.json` keeps the results, to compare two versions.
- A lookup passes when a successful discovery response contains the accepted action the agent named (`cases.mjs`). A run that hit a rate limit, the time limit or never connected is **inconclusive**, not a failure.
- "Repeated" counts identical calls sent twice, usually a sign that an answer was too long for the agent to read. Clients pass the model either an answer's text or its structured copy, so both sizes are reported.
