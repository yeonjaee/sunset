<p align="center">
  <a href="https://sunset.yeonjaee.chatgpt.site/?utm_source=github">
    <img src="docs/sunset-cover.png" width="100%" alt="Sunset — When does that AI model retire? A calendar for AI model shutdowns.">
  </a>
</p>

<p align="center">
  <a href="https://sunset.yeonjaee.chatgpt.site/?utm_source=github"><strong>Open Sunset</strong></a>
  &nbsp; &nbsp; · &nbsp; &nbsp;
  <a href="https://github.com/yeonjaee/sunset/releases/latest/download/Sunset.dmg">Download for Mac</a>
</p>

<p align="center">
  <a href="#connect-codex-and-claude-code">Connect Codex or Claude Code</a>
</p>

## Find a model’s shutdown date

Search **Sunset** for the model ID in your code. You’ll see the provider’s deprecation notice, API shutdown date and suggested replacement for your platform and region.

[OpenAI](https://sunset.yeonjaee.chatgpt.site/?provider=openai&utm_source=github) &nbsp; &nbsp; [Claude](https://sunset.yeonjaee.chatgpt.site/?provider=anthropic&utm_source=github) &nbsp; &nbsp; [Gemini](https://sunset.yeonjaee.chatgpt.site/?provider=google&utm_source=github) &nbsp; &nbsp; [DeepSeek](https://sunset.yeonjaee.chatgpt.site/?provider=deepseek&utm_source=github) &nbsp; &nbsp; [Qwen](https://sunset.yeonjaee.chatgpt.site/?provider=qwen&utm_source=github) &nbsp; &nbsp; [Z.ai](https://sunset.yeonjaee.chatgpt.site/?provider=zai&utm_source=github)

Only **confirmed shutdowns** start a countdown. Support can continue past a minimum support date.

<br>

<p align="center">
  <img src="docs/sunset-demo.gif" width="720" alt="Looking up a model, copying a calendar link and setting Mac reminders for 30, 7 and 1 day before shutdown.">
</p>

<br>

## Follow the models you use

### Calendar, RSS and Slack

Select your models on the [website](https://sunset.yeonjaee.chatgpt.site/?utm_source=github) and choose **Subscribe**.

- Add the **calendar link** to your calendar app for updated dates.
- Paste the **RSS link** into a feed reader or Slack RSS for new notices.

For all models, use the [full calendar](https://sunset.yeonjaee.chatgpt.site/calendar/all.ics) or the [full RSS feed](https://sunset.yeonjaee.chatgpt.site/rss/all.xml).

### Mac reminders

Star a model in [Sunset for Mac](https://github.com/yeonjaee/sunset/releases/latest/download/Sunset.dmg) and set your reminder dates in **Settings**.<br>
Turn on **Sync in the background** to get reminders after you quit.

**macOS 13 or later** &nbsp; · &nbsp; Apple silicon and Intel

> Apple has not notarized the app or the standalone MCP helper.<br>
> Check the [release checksums](https://github.com/yeonjaee/sunset/releases/latest) and [installation guide](apps/macos/README.md#install-sunset) before opening either download.

<br>

## Connect Codex and Claude Code

> Which models does this project use, and when do we need to switch?

Your coding assistant finds model IDs in your project. Sunset’s local MCP server checks them against the schedule.

If Sunset is in **Applications**, use the commands below to read the Mac app’s synced schedule. For an offline snapshot, [set up the standalone helper](apps/macos/MCP/README.md#use-the-standalone-zip).

### Codex CLI

```sh
codex mcp add sunset -- \
  "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
codex mcp get sunset
```

### Claude Code

```sh
claude mcp add --transport stdio --scope user sunset -- \
  "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
claude mcp get sunset
```

[Verify or disconnect MCP](apps/macos/MCP/README.md#verify-or-disconnect)

### Optional project skills

Unzip **Sunset-Skill** from [Releases](https://github.com/yeonjaee/sunset/releases/latest). Copy both skill folders to your client’s directory, then start a new session.

**Codex CLI** &nbsp; `~/.agents/skills/`

- `$sunset-check` finds affected files and shutdown dates.
- `$sunset-migrate` plans replacements, tests and rollback.

**Claude Code** &nbsp; `~/.claude/skills/`

- `/sunset-check` finds affected files and shutdown dates.
- `/sunset-migrate` plans replacements, tests and rollback.

Both skills work without arguments and leave your files unchanged by default.

<br>

## Help keep dates accurate

Spotted a new date or a missing model? Send a link to the provider’s announcement.

[Report a correction](CONTRIBUTING.md#report-a-correction) &nbsp; &nbsp; [Suggest a provider](CONTRIBUTING.md#suggest-a-provider) &nbsp; &nbsp; [How we verify dates](docs/maintenance.md)

[♡ Sponsor Sunset](https://github.com/sponsors/yeonjaee)

<br>

## License

You can use, modify and share Sunset under the [GNU AGPL v3 only](LICENSE), including commercially. Sunset comes without warranty.

If you run a modified version over a network, offer its users the corresponding source code free of charge.

Copyright © 2026 Sunset contributors. Maintained by [yeonjaee](https://github.com/yeonjaee).

[Notices](NOTICE) &nbsp; &nbsp; [Name and logo](BRAND.md)
