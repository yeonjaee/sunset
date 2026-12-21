<p align="center">
  <img src="apps/status/assets/sunset.svg" width="56" alt="">
</p>

<h1 align="center">Sunset</h1>

<p align="center">
  <strong>Never miss a model sunset.</strong><br>
  Track AI model deprecations, API shutdown dates and recommended replacements.
</p>

<p align="center">
  <a href="https://sunset-models.steve112531.chatgpt.site/">Open Sunset Status</a> &nbsp;·&nbsp;
  <a href="https://github.com/yeonjaee/sunset/releases/latest">Download for Mac</a> &nbsp;·&nbsp;
  <a href="#connect-codex-and-claude-code">Codex &amp; Claude Code</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/sunset-mac-dark.png">
  <img src="docs/sunset-mac.png" width="100%" alt="Sunset for Mac showing a confirmed retirement tomorrow, an automatic switch, and upcoming support milestones.">
</picture>

## What’s changing?

Search for a model by name or API ID. Sunset brings together official notices from **OpenAI, Anthropic, Google, DeepSeek, Qwen, and Z.ai**.

Confirmed retirements in the next seven days come first. Open a model to see the original notice, the date, and any recommended replacement.

## Follow the models you use

### On the web

Select a model or a group in [Sunset Status](https://sunset-models.steve112531.chatgpt.site/) and choose **Subscribe**. Copy the RSS or calendar link to follow changes, or download a snapshot.

Paste the RSS link into a feed reader or Slack RSS. Use the calendar link to keep dates in sync with your calendar app.

### On your Mac

In the [Mac app](apps/macos/README.md), star a model and choose when to get a reminder. Turn on background sync to keep receiving updates after you quit Sunset.

Apple has not notarized the Mac app. Read the [installation guide](apps/macos/README.md#install-sunset) before opening the DMG.

## Connect Codex and Claude Code

> Which AI models in this project are retiring? Show me where they’re used and how to replace them.

With the [Sunset skills](apps/macos/MCP/README.md#project-commands) installed, type `$sunset` in Codex CLI or `/sunset` in Claude Code and pick a command. Both work without arguments.

| Task | Codex CLI | Claude Code |
| --- | --- | --- |
| Find affected models, files and shutdown dates | `$sunset-check` | `/sunset-check` |
| Plan replacements, tests and rollback | `$sunset-migrate` | `/sunset-migrate` |

Both commands leave your code unchanged by default. Your assistant reads the project and sends only model identifiers and deployment scope to Sunset.

Sunset MCP runs on **macOS 13 or later** on Apple silicon and Intel. Already using Sunset for Mac? [Connect the built-in helper](apps/macos/MCP/README.md#use-the-mac-app).

For standalone use, download **Sunset-MCP** and the optional **Sunset-Skill** ZIPs from [Releases](https://github.com/yeonjaee/sunset/releases/latest). Verify the checksums in `SHA256SUMS.txt`. Apple has not notarized this build.

Unzip the standalone package and move the entire `Sunset-MCP` folder to `~/Applications`. Keep `sunset.json` beside `sunset-mcp`. In Terminal, run the commands for your client.

**[Codex](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add sunset -- "$HOME/Applications/Sunset-MCP/sunset-mcp"
codex mcp get sunset
```

**[Claude Code](https://code.claude.com/docs/en/mcp)** · across your projects

```sh
claude mcp add --transport stdio --scope user sunset -- "$HOME/Applications/Sunset-MCP/sunset-mcp"
claude mcp get sunset
```

If Claude Code reports **Not checked**, run `claude` in a project you trust and review the workspace prompt. Start a new session and ask the question above.

The standalone `check_models` tool reads an offline snapshot. Replace the folder with a newer release to refresh it.

## Help keep dates accurate

[Report a correction](CONTRIBUTING.md) or [suggest a provider](CONTRIBUTING.md#suggest-a-provider). A link to an official notice is a great place to start.

[♡ Sponsor Sunset](https://github.com/sponsors/yeonjaee) · [How we verify dates](docs/maintenance.md)

## License

Copyright (c) 2026 Sunset contributors. Maintained by [yeonjaee](https://github.com/yeonjaee).

You can use, modify and share Sunset under the [GNU AGPL v3 only](LICENSE), including commercially. If people interact with your modified version over a network, offer them its corresponding source code for free. Sunset comes without warranty.

[Source code](https://github.com/yeonjaee/sunset) · [Notices](NOTICE) · [Name and logo](BRAND.md)
