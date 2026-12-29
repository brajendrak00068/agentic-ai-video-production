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
- An edit not finished in 12 minutes fails.
- It edits in your account and uses your plan. Nothing is exported, and each project is deleted afterwards; `--keep` keeps them so you can watch the result.
- One edit runs at a time by default. All five on three agents can take over an hour.

## Notes

- The CLIs must be installed and signed in. The runs use your own model quota, so this is run by hand, not in CI.
- `LEVEA_API_URL` tests another server and `LEVEA_MCP_SERVER` another build. `--out results.json` keeps the results, to compare two versions.
- A lookup passes when a successful discovery response contains the accepted action the agent named (`cases.mjs`). A run that hit a rate limit, the time limit or never connected is **inconclusive**, not a failure.
- "Repeated" counts identical calls sent twice, usually a sign that an answer was too long for the agent to read. Clients pass the model either an answer's text or its structured copy, so both sizes are reported.

## Improve discovery on dev

Use a clean checkout with dependencies installed and signed-in clients. Supply the dev API key in the environment. Start with a single client to limit quota.

```bash
LEVEA_API_URL=https://dev.livecore.ai node evals/run.mjs --optimize --agents codex --out /tmp/discovery.json
```

The runner groups repeated calls and wrong answers across two trials per development case. Two observations trigger a proposal of up to three reviewed search terms. Only those terms can enter the provider description. It never inserts prompts, model text or answer keys. No terms qualify on a clean run.

It builds a detached candidate, regenerates the snapshot and docs, and runs the package tests. Then it compares both builds on ten separate questions twice, reversing order. Budget up to 60 CLI sessions per client. These public paraphrases test transfer within known tasks. Rotate them before drawing wider conclusions.

A candidate needs two additional passes or two fewer repeated calls for at least one client. Any lost pass, increased per-client total calls, errors, repeats or response KB, or missing evidence from an inconclusive trial blocks the patch. This is a review threshold, not statistical proof. The report contains case IDs, aggregate proposal evidence, paired metrics and the eligible diff. Raw calls stay in short-lived local recorder files. Use a private output path outside the checkout.

Add `--draft-pr` to push a new branch and open a draft only after the comparison passes. Requires GitHub CLI, git credentials and the canonical repository as origin. No automatic merge, release or production access. Lookup recording allows only discovery and schema calls. Whole edits remain separate. This command runs on demand and does not collect customer traffic.
