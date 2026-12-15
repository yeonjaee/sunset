# Sunset for coding assistants

Connect the Mac helper to a local MCP client to check model IDs while planning a migration. The helper runs on demand. You can quit the Sunset window.

> Check the models used by this project for confirmed shutdowns in the next 90 days. Allow 14 days to test and deploy changes. Show the file locations, provider notices and any models you couldn't verify.

## Connect

Use a Mac build that includes the helper (0.4.0 or later). Read the [Mac installation guide](../README.md) before opening an unnotarized build. If you installed Sunset in Applications, use these settings in your client's local MCP configuration.

| Setting | Value |
| --- | --- |
| Name | `sunset` |
| Transport | `stdio` |
| Command | `/Applications/Sunset.app/Contents/Helpers/sunset-mcp` |
| Arguments | None |

Adjust the command if you installed Sunset elsewhere. [Codex](https://developers.openai.com/codex/mcp/) and [Claude Code](https://code.claude.com/docs/en/mcp) can launch the helper directly. Connect it only once. Start a new session and check for `check_models`. To disconnect, remove the server in your client.

## What the tool sees

Your coding assistant identifies model IDs and keeps track of their locations. Give it access only to the files you want it to inspect. Send Sunset only model IDs, optional scope and day counts. The helper has no project scanner, network client, account login or analytics. Your assistant's own permissions and data policies still apply.

The helper reads the bundled schedule and can use a newer local copy from Sunset for Mac. It checks that the cache matches the bytes recorded at a successful sync. A snapshot with unknown sync time or a sync older than 24 hours includes a warning. The Mac app handles sync and reminders independently. The helper never changes subscriptions or code.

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
