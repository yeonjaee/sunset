# How Sunset verifies dates

Every schedule entry links to a provider notice. We check the model ID, platform, and region because the same model can retire on different dates across services.

## Which date matters?

| Milestone | What it means |
| --- | --- |
| Confirmed retirement | The provider has set an end date. Plan your switch before then. |
| Earliest retirement | The model could retire as early as this date. The final date is still open. |
| Minimum support | The provider promises support through this date and may extend it. |
| Automatic routing | Requests will switch to another model on the listed date. |

Only confirmed retirements trigger a countdown. If a provider publishes an exact time, Sunset converts it to your time zone. A date without a time stays on the day the provider named.

## When a notice changes

Sunset schedules checks twice a day during private previews and hourly for public releases. The last check and the last change can have different dates. If a source becomes unavailable, Sunset keeps the last verified schedule. A missing listing alone does not confirm a retirement.

Corrections appear in **Changes**. If you follow a model on Mac, your reminders update at the next sync.

Subscribe by URL to follow changes. Each reader sets its own refresh interval. A downloaded file reflects the schedule when you saved it.

For team updates, add a public feed to a channel with [Slack RSS](https://slack.com/help/articles/218688467-Add-RSS-feeds-to-Slack). Private links require sign-in and cannot refresh in external readers.

## How site usage is counted

Sunset keeps daily totals for page views, referral channels, installer requests, release link clicks and feed requests. The dashboard is private. Its database stores no IP addresses, account IDs, search terms or model selections.

Your browser saves the date of your last visit to estimate daily visitors in Korean time. A second browser counts separately. A feed reader can request the same feed many times, and a download request cannot tell us whether you installed the app.

[Open Sunset Status](https://sunset-models.steve112531.chatgpt.site/) · [Report a correction](../CONTRIBUTING.md)
