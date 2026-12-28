# How to edit videos with Claude

Claude can't open a video editor by itself, but it can drive one through [MCP](https://modelcontextprotocol.io). This guide shows how to do that with Levea, what to ask for, how to check the result, and when a different tool is the better pick.

*We make Levea, so read the comparison with that in mind. Facts about other tools were checked on 22 December 2026.*

## Set it up

You need a Levea account. The free plan includes 3 edits a month, exported at 720p with a watermark.

**Claude Code**

```bash
claude mcp add --transport http levea https://api.livecore.ai/api/v1/misc/mcp
```

Then run `/mcp` inside Claude Code and sign in.

**Claude.ai or Claude Desktop**

There are two ways to add Levea. Both use the same account and projects, so add only one:

| | How to add it | What it does |
| :--- | :--- | :--- |
| **Full version** | **Settings → Connectors → Add custom connector**, paste `https://api.livecore.ai/api/v1/misc/mcp`, and sign in | Edits your footage, and can also generate video, images, music and voices with AI |
| **Directory version** | Add [Levea from Claude's directory](https://claude.ai/directory/levea) and sign in | Edits your footage only, with no AI generation |

## Make a first edit

Paste this. It uses a 30-second sample clip, so you don't need footage of your own yet:

> Use Levea to edit https://assets.livecore.ai/landing/gallery-v2/gallery-01-source.mp4?v=20261105a. Make it a 9:16 vertical clip, remove the silences, and add word-by-word captions. Show me preview frames before you export.

Claude then works through four steps:

1. **Looks at the footage.** Levea returns the shots, the words and who is on screen.
2. **Edits.** Claude sends the cuts, reframe and captions as one batch.
3. **Checks.** Levea renders real frames of the edit, and Claude looks at them.
4. **Exports.** You get an MP4 link, and the project stays editable in the web studio.

To use your own video, give Claude a link to the file, or ask it to upload one.

## Ask for better edits

- **Name the output.** "A 30-second vertical clip for Reels" gives Claude a length and a shape to work to.
- **Say what matters.** "Open on the line about pricing" beats "make it engaging".
- **Ask for frames before the export.** Mistakes are quicker to fix in a preview.
- **Correct one thing at a time.** "Move the captions up and make the cuts at 0:12 tighter" works in the same project. Every version is saved, so you can go back.

Some requests to try:

- "Cut the pauses and the ums. Leave everything else alone."
- "Find the three strongest moments in this podcast and make each one a vertical clip."
- "Add quiet background music that drops under the voice."
- "Export a timeline I can open in Premiere."

## Check the result yourself

Claude checks frames, not the whole viewing experience. Before you post:

- Watch the export once with sound, start to finish.
- Read the captions. Names and technical terms are the usual mistakes.
- Check that each cut keeps the speaker's meaning, especially in interviews.

## Which tool should you use?

| Tool | Best for | Runs | Keep in mind |
| :--- | :--- | :--- | :--- |
| **ffmpeg, run by Claude Code** | Trims, joins, format changes, batch jobs | On your computer, free | Claude has to work out words, faces and shots with other tools |
| **[HyperFrames](https://github.com/heygen-com/hyperframes)** | Motion graphics and videos built from HTML; it also edits footage | On your computer or in the cloud, open source (Apache 2.0) | The local CLI needs Node.js and FFmpeg |
| **[Palmier Pro](https://github.com/palmier-io/palmier-pro)** | Working beside Claude in a native Mac timeline | On your Mac | Needs macOS 26 on Apple Silicon; releases after v0.7.6 are proprietary |
| **Levea** | Talking-head clips, podcasts and reels from real footage, with nothing to install | In the cloud | Your footage is uploaded, the editing backend is closed source, and free exports have a watermark |

In short:

- If your footage can't leave your computer, don't use Levea. Use ffmpeg or another local tool.
- If you only need to trim or convert a file, ffmpeg is enough.
- If the video is mostly animated text and graphics, start with HyperFrames.
- If you want to turn recordings into captioned, reframed clips from any computer, try Levea.

## Common questions

**Can Claude edit video without any tool?**
Not by itself. It needs something that can cut and render, such as ffmpeg or an MCP video editor.

**Does this work with other agents?**
Yes. ChatGPT, Cursor, Codex and other MCP clients can connect to the same address. The [README](../README.md#-start-in-60-seconds) has the steps for each.

**What happens to my footage?**
It is uploaded to Levea so it can be edited. See the [privacy policy](https://www.livecore.ai/privacy).

**What does it cost after the free plan?**
Creator is $29 a month, with 60 render minutes, 4K and no watermark. Current plans are on [livecore.ai](https://livecore.ai).

Something wrong or out of date here? [Open an issue](https://github.com/brajendrak00068/agentic-ai-video-production/issues).
