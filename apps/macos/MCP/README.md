# Sunset MCP

Check which AI models need a migration while planning work in Codex or Claude Code. Sunset runs on demand over stdio on macOS 13 or later, on Apple silicon and Intel. Choose one connection per client.

> Which models in this project need replacing? Show the affected files and provider notices.

## Use the standalone ZIP

Download the **Sunset-MCP** ZIP from [Releases](https://github.com/yeonjaee/sunset/releases/latest) and verify its SHA-256 against `SHA256SUMS.txt`. The executable is ad hoc signed and Apple has not notarized it. If macOS blocks the executable, stop and verify its origin. Keep system security protections enabled.

Move the entire extracted `Sunset-MCP` folder to `~/Applications` in your home directory. Keep the executable and `sunset.json` together. To update the offline schedule, replace the folder with a newer verified copy and start a new session.

**[Codex](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add sunset -- "$HOME/Applications/Sunset-MCP/sunset-mcp"
codex mcp get sunset
```

**[Claude Code](https://code.claude.com/docs/en/mcp)**

```sh
claude mcp add --transport stdio --scope user sunset -- "$HOME/Applications/Sunset-MCP/sunset-mcp"
claude mcp get sunset
```

If Claude Code reports **Not checked**, open `claude` in a project you trust and review the workspace prompt. Run `claude mcp get sunset` again to check the connection.

## Use the Mac app

If Sunset 0.4.0 or later is installed in Applications, you can use its verified schedule even when the app window is closed. Choose the command for your client.

```sh
codex mcp add sunset -- "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
claude mcp add --transport stdio --scope user sunset -- "/Applications/Sunset.app/Contents/Helpers/sunset-mcp"
```

## Project commands

After connecting either helper, unzip **Sunset-Skill** from [Releases](https://github.com/yeonjaee/sunset/releases/latest). Copy both folders, `sunset-check` and `sunset-migrate`, to the skills directory for your client. Start a fresh session in your project.

| Client | Skills directory | Find commands |
| --- | --- | --- |
| Codex CLI | `~/.agents/skills/` | Type `$sunset` or open `/skills` |
| Claude Code | `~/.claude/skills/` | Type `/sunset` |

- **sunset-check** traces runtime usage, reports affected files and separates confirmed shutdowns from uncertain dates.
- **sunset-migrate** checks replacement candidates and outlines edits, tests and rollback. Run it directly or after a check.

Neither command needs arguments or changes files by default. The plugin preview bundles both skills as `sunset:check` and `sunset:migrate`. Choose one installation method to avoid duplicate connections.

## Verify or disconnect

Start a new session in a project that uses AI models and ask the question above. Look for a `check_models` call, the original notice and any snapshot warning. The standalone tool works without installing a plugin or skill.

To disconnect or change the executable, remove the old entry first with `codex mcp remove sunset` or `claude mcp remove --scope user sunset`. This leaves the files on your Mac.

## What the tool sees

Your coding assistant identifies model IDs and keeps track of their locations. Give it access only to the files you want it to inspect. Send Sunset only model IDs, optional scope and day counts. The helper has no project scanner, network client, account login or analytics. Your assistant's own permissions and data policies still apply.

Standalone mode reads only the adjacent schedule by default. The Mac app helper and plugin builds can use a newer local copy from Sunset for Mac. It checks that the cache matches the bytes recorded at a successful sync. A snapshot with unknown sync time or a sync older than 24 hours includes a warning. The Mac app handles sync and reminders independently. The helper never changes subscriptions or code.

## Try a lookup

```json
{
  "models": [
    {"id": "claude-opus-4-5", "platform": "Claude API"},
    {"id": "qwen3.6-flash"}
  ],
  "withinDays": 90,
  "leadDays": 14
}
```

Use 1–100 exact IDs and, when available, the provider, platform and region as listed in Sunset. Both day counts are optional integers from 0 to 3650. Results follow input order. The time window includes today and its last day.

Only `due` means a confirmed upcoming shutdown in the window. `startBy` subtracts the requested calendar days from that date. It is a planning suggestion. A minimum support date or a possible retirement has no countdown. Check unmatched IDs, scope conflicts, missing regions and overdue unconfirmed dates separately. Confirm changes with the original provider before deploying.
