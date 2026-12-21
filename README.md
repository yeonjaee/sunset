<a href="https://sunset.yeonjaee.chatgpt.site/?utm_source=github">
  <img src="docs/sunset-cover.png" width="100%" alt="Sunset — When does that AI model retire? A calendar for AI model shutdowns.">
</a>

<p align="center">
  <a href="https://sunset.yeonjaee.chatgpt.site/?utm_source=github"><strong>Open Sunset</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/yeonjaee/sunset/releases/latest/download/Sunset.dmg">Download for Mac</a> &nbsp; · &nbsp;
  <a href="#connect-codex-and-claude-code">Codex &amp; Claude Code</a>
</p>

Paste a model ID from your project into **Sunset** to find the provider’s deprecation notice, API shutdown date and suggested replacement.

Browse schedules for [OpenAI](https://sunset.yeonjaee.chatgpt.site/?provider=openai&utm_source=github), [Claude](https://sunset.yeonjaee.chatgpt.site/?provider=anthropic&utm_source=github), [Gemini](https://sunset.yeonjaee.chatgpt.site/?provider=google&utm_source=github), [DeepSeek](https://sunset.yeonjaee.chatgpt.site/?provider=deepseek&utm_source=github) and [Qwen](https://sunset.yeonjaee.chatgpt.site/?provider=qwen&utm_source=github). Sunset also monitors Z.ai.

A minimum support date tells you how long a provider promises support. Only a confirmed shutdown starts a countdown.

## Follow the models you use

1. **Find your version.** Check the model ID, platform and region against the original notice.
2. **Subscribe on the web.** Select one or more models and choose **Subscribe**. Add the calendar link to your calendar app or paste the RSS link into a feed reader or Slack RSS.
3. **Get a head start on Mac.** Star a model and choose when to be reminded. Turn on background sync to receive reminders after you quit Sunset.

<p align="center">
  <img src="docs/sunset-demo.gif" width="800" alt="A model ID search opens a shutdown notice. The user copies a calendar link, stars the model on Mac and sets reminders for 30, 7 and 1 day before shutdown.">
</p>

Want the full schedule? [Subscribe to all dates](https://sunset.yeonjaee.chatgpt.site/calendar/all.ics) · [Follow all changes via RSS](https://sunset.yeonjaee.chatgpt.site/rss/all.xml)

**Mac installation** · macOS 13 or later, Apple silicon and Intel. Apple has not notarized the app or standalone helper. Check the [release checksums](https://github.com/yeonjaee/sunset/releases/latest) and read the [installation guide](apps/macos/README.md#install-sunset) before opening either download.

## Connect Codex and Claude Code

> Which models does this project call, and how soon do we need to switch?

Your coding assistant finds model references in the project. Sunset’s local MCP server checks the IDs against its schedule. The two optional skills work without arguments and leave your code unchanged by default.

| Task | Codex CLI | Claude Code |
| --- | --- | --- |
| Find affected files, shutdown dates and official notices | `$sunset-check` | `/sunset-check` |
| Plan replacements, tests and rollback | `$sunset-migrate` | `/sunset-migrate` |

<details>
<summary><strong>Set up MCP and the two skills on macOS</strong></summary>

### 1. Choose one helper

If you installed Sunset in Applications, use the built-in helper to read the schedule synced by the Mac app. Run the commands for your client in Terminal.

**[Codex CLI](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add sunset -- "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
codex mcp get sunset
```

**[Claude Code](https://code.claude.com/docs/en/mcp)**

```sh
claude mcp add --transport stdio --scope user sunset -- "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
claude mcp get sunset
```

For an offline snapshot without the app, follow the [standalone ZIP instructions](apps/macos/MCP/README.md#use-the-standalone-zip). Keep `sunset.json` beside the executable and replace the folder to refresh the snapshot.

### 2. Install the skills

Unzip **Sunset-Skill** from [Releases](https://github.com/yeonjaee/sunset/releases/latest). Copy both `sunset-check` and `sunset-migrate` folders into your client’s skills directory.

- **Codex CLI** · `~/.agents/skills/`
- **Claude Code** · `~/.claude/skills/`

Start a fresh session in your project. Run the check command first, then use the migration command if a model needs replacing.

[Connection guide and troubleshooting](apps/macos/MCP/README.md#verify-or-disconnect)

</details>

## Help keep dates accurate

[Report a correction](CONTRIBUTING.md) or [suggest a provider](CONTRIBUTING.md#suggest-a-provider). A link to an official notice is a great place to start.

[♡ Sponsor Sunset](https://github.com/sponsors/yeonjaee) · [How we verify dates](docs/maintenance.md)

## License

Copyright (c) 2026 Sunset contributors. Maintained by [yeonjaee](https://github.com/yeonjaee).

You can use, modify and share Sunset under the [GNU AGPL v3 only](LICENSE), including commercially. If people interact with your modified version over a network, offer them its corresponding source code for free. Sunset comes without warranty.

[Source code](https://github.com/yeonjaee/sunset) · [Notices](NOTICE) · [Name and logo](BRAND.md)
