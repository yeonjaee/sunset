// Synthetic rows mirror the official document layouts. No live requests in tests.
export const deepseek = [
  '<h2 id="example">Date: 2026-07-17</h2>',
  '<p>Change the model name to <code>deepseek-new</code> today. The old versions have been retired; for compatibility, the model names <code>deepseek-old</code> and <code>deepseek-exp</code> are temporarily routed to New.</p>',
  '<h2>Date: 2026-01-15</h2>',
  '<p>The two legacy API model names, <code>deepseek-legacy</code> and <code>deepseek-reasoning</code>, will be discontinued in three months (2026-04-15). Until then they point to <code>deepseek-interim</code>.</p>',
].join('\n');

export const zai = [
  '        model:',
  '          example: glm-example',
  '          enum:',
  '            - glm-next',
  '            - glm-next-flash',
  '        messages:',
  '          enum:',
  '            - glm-not-a-model',
].join('\n');

export const openai = [
  '## Upcoming deprecations',
  '| Shutdown date | Affected model | Status | Recommended replacement | Notice date |',
  '|---|---|---|---|---|',
  '| **May 31, 2027** | GPT-4o (`gpt-4o-2024-08-06`) | Deprecated | `next-model` | Mar 1, 2027 |',
  '## Feature and endpoint deprecations',
  '| **Jun 3, 2027** | `/v1/ignored` | Deprecated | `other` | Apr 5, 2027 |',
  '## Past deprecations',
  '| Shutdown date | Affected model or feature | Listed replacement | Notice date |',
  '| **Nov 5, 2025** | `old-model` | `next-model` | Aug 5, 2025 |',
].join('\n');

export const anthropic = [
  '## Model status',
  '| API model name | Current state | Deprecated | Tentative retirement date |',
  '| claude-new | Active | N/A | Not sooner than December 12, 2027 |',
  '| claude-preview | Deprecated | June 9, 2026 | To be announced |',
  '| claude-retired | Retired | March 31, 2026 | June 1, 2026 |',
  '## Deprecation history',
  '### 2026-03-31: Historical model',
  '| Retirement date | Deprecated model | Recommended replacement |',
  '| June 1, 2026 | `claude-retired` | `claude-new` |',
].join('\n');

function googleTable(rows) {
  const header = ['Model', 'Release date', 'Shutdown date', 'Recommended replacement'];
  return ['{% table %}', [header, ...rows].map(row =>
    row.map(value => '  * ' + value).join('\n')).join('\n\n  ---\n\n'), '{% /table %}'].join('\n');
}

export const google = [
  '## Some models',
  googleTable([
    ['`gemini-new`', 'May 1, 2026', 'No shutdown date announced', ''],
    ['`gemini-old`', 'May 1, 2026', 'May 31, 2027', '`gemini-new`'],
    ['`gemini-route`', 'May 1, 2026', 'N/A', '`gemini-new` (automatically routes API requests to `gemini-new`)'],
    ['`lyria-preview`', 'May 1, 2026', 'May 31, 2027', 'None (endpoint will shut down on May 31, 2027)'],
  ]),
  '### Deprecated models',
  googleTable([['`gemini-retired`', 'May 1, 2026', 'Nov 1, 2026', '`gemini-new`']]),
].join('\n');

export const qwen = [
  '## Planned offline models',
  '| Date | Model ID | Announcement |',
  '| <span id="t" />January 19, 2027 10:00 (UTC+8) | qwen-plus, qwen-flash, other-service | Notice |',
  '| March 1, 2027 (UTC+8) (subject to the actual change time) | qwen-max | Notice |',
  '## Retired models',
  '| Date | Model ID | Announcement |',
  '| May 30, 2026 | qwen-plus (Beijing and Singapore only) | Notice |',
].join('\n');
