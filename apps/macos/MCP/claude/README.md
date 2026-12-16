# Sunset

Plan model migrations in Claude Code on macOS 13 or later. Sunset checks exact API IDs against a local schedule and links to the original provider notices. It distinguishes confirmed shutdowns from minimum support dates.

Start a local session with the plugin enabled. Type `/sunset` and choose a command. Both work without arguments.

- `/sunset:check` finds affected models, call sites and shutdown dates.
- `/sunset:migrate` checks replacement candidates and plans tests and rollback.

Both commands use the bundled **check_models** tool and leave your files unchanged by default. Use one connection per client. If you already added Sunset manually, remove that connection before enabling the plugin.

The bundled Apple silicon and Intel executable runs on demand over stdio. Apple has not notarized this preview. Keep system security protections enabled. A client that cannot run local tools cannot query the schedule.

Sunset reads a bundled snapshot and can use a newer verified schedule from Sunset for Mac if available. The Mac app is optional. The tool only receives model IDs, scope and day counts. It makes no network requests and never scans your project. Your assistant handles project access under its own permissions. Check freshness warnings and verify dates with the provider before deploying.
