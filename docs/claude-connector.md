# Levea connector for Claude

Edit your own footage by talking to Claude. Levea is a cloud video editor: Claude reads your footage, makes the edits you ask for, shows you preview frames and exports an MP4.

This connector only edits. It does not generate video, images, voices or music with AI models.

## Connect

1. In Claude, open **Settings → Connectors** and add Levea. To add it by address, use `https://api.livecore.ai/api/v1/misc/mcp-editing`.
2. Sign in to Levea, or create an account, and approve access.

The free plan includes 3 edits a month, exported at 720p with a watermark. See [pricing](https://www.livecore.ai/#pricing) for the current plans.

## Try it

- "Import this video, remove the long pauses and add word-by-word captions: `<link to your video>`"
- "Turn this interview into a 9:16 clip of about 30 seconds. Open on the strongest line and show me preview frames before you export."
- "Lower the music while people speak, match the colour of the second shot to the first, then export."

## What Claude can do

| Tool | What it does | Changes your project |
| :--- | :--- | :--- |
| `import_video` | Brings a video link into a project | Yes |
| `asset_upload_url`, `transcribe_asset` | Uploads a file; writes its transcript | Yes |
| `source_map`, `read_project`, `timeline_view` | Reads the words, shots, layers and timing | No |
| `search_tools`, `get_action_schema`, `list_caption_templates` | Looks up editing actions and caption styles | No |
| `edit_timeline` | Cuts, reframes, captions, titles, transitions, colour and sound | Yes |
| `render_preview` | Renders frames so Claude and you can check the edit | No |
| `export_video` | Renders the finished video | Creates a file |
| `check_job_status`, `check_task_status` | Reports the progress of an export or a long call | No |
| `list_projects`, `get_project`, `list_assets` | Lists your projects and media | No |
| `create_project` | Starts an empty project | Yes |
| `delete_project`, `delete_asset` | Deletes a project or a media file | Yes, permanently |

Every edit is saved as a new version, so an edit can be undone. Deleting a project or a media file can't be.

## Editing actions

`edit_timeline` and `read_project` take a list of steps. Each step names one editing action and its settings. Claude finds the available actions with `search_tools`, and reads the settings of one with `get_action_schema`. An action that isn't listed there is refused, and so is a setting that would generate media.

## Limits

- Claude checks still frames, not the full video. Watch the export once with sound before you publish it.
- Long videos take longer to read and export. Claude checks the progress and gives you the link when the file is ready.

## Your data

Footage you import is uploaded to Levea and processed in the cloud. To disconnect, remove Levea in Claude's connector settings. Read the [privacy policy](https://www.livecore.ai/privacy) and [terms](https://www.livecore.ai/terms).

## Help

Email [brajendra@livecore.ai](mailto:brajendra@livecore.ai), or open an [issue](https://github.com/brajendrak00068/agentic-ai-video-production/issues).
