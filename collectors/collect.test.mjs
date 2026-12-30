import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { collect } from './collect.mjs';
import { classifyModel } from './model-type.mjs';
import { parseProvider, providers } from './providers.mjs';
import { updateSnapshot, sourceFields } from './snapshot.mjs';
import * as fixture from './fixtures.mjs';

const first = new Date('2027-04-30T03:00:00Z');
const pages = Object.fromEntries(Object.entries(providers)
  .map(([provider, {url}]) => [url, fixture[provider]]));
pages[providers.openai.catalog] = '- [OpenAI](/api/docs/models/gpt-new.md)';
pages[providers.qwen.catalog] = '<Card title="qwen-next" />';
pages[providers.deepseek.catalog] = '<tr><td>MODEL</td><td>deepseek-new<sup>(1)</sup></td><td>deepseek-pro</td></tr>';
const retrieve = url => pages[url];
const base = (await collect(null, retrieve, first)).snapshot;
const model = key => base.models.find(row => row.key === key);

test('the primary task takes precedence over shared family and realtime tokens', () => {
  const examples = {
    text: ['claude-sonnet-4', 'gpt-5.4', 'qwen3-coder-plus', 'deepseek-chat', 'glm-5.4', 'gpt-4o-search-preview'],
    image: ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3', 'qwen-mt-image', 'dall-e-3'],
    video: ['gemini-omni-1.2-flash', 'genie-4', 'veo-3.1-generate-preview', 'sora-2'],
    stt: ['gpt-realtime-whisper', 'gemini-3.5-transcribe-live', 'qwen-audio-3.1-asr-flash'],
    tts: ['qwen-tts-realtime', 'gpt-4o-mini-tts', 'gemini-2.5-flash-preview-tts'],
    audio: ['gpt-realtime-translate', 'lyria-3.5', 'qwen3-livetranslate-flash'],
    embedding: ['qwen2.5-vl-embedding', 'embedding-001', 'code-search-ada-code-001', 'text-similarity-davinci-001'],
    multimodal: ['qwen3-omni-flash-realtime', 'qwen-vl-max', 'deepseek-v4-flash-vision-exp', 'gemini-decision-1'],
    moderation: ['omni-moderation-latest'],
    rerank: ['qwen3-rerank'],
    other: ['unclassified-model', 'qwen-14b-diandian'],
  };
  for (const [task, ids] of Object.entries(examples)) {
    for (const id of ids) assert.equal(classifyModel(id), task, id);
  }
});

test('metadata can be backfilled and corrected even during an outage, without rewriting history', async () => {
  const legacy = structuredClone(base);
  for (const row of legacy.models) delete row.modelType;
  legacy.models[0].modelType = 'video';
  const later = new Date('2027-05-03T10:00:00Z');
  const { snapshot, failures } = await collect(legacy, () => { throw new Error('offline'); }, later);
  assert.equal(failures.length, Object.keys(providers).length);
  assert.deepEqual(snapshot, base);
  assert.equal(snapshot.events, legacy.events);
  assert.equal((await collect(snapshot, retrieve, later)).snapshot, snapshot);
});

test('a real schedule change during metadata migration creates a single revision and change event', async () => {
  const legacy = structuredClone(base);
  const before = legacy.models.find(m => m.key === 'openai:gpt-4o');
  delete before.modelType;
  const postponed = url => url === providers.openai.url ? fixture.openai.replace('May 31', 'June 5') : retrieve(url);
  const { snapshot, failures } = await collect(legacy, postponed, new Date('2027-05-03T10:00:00Z'));
  assert.deepEqual(failures, []);
  const after = snapshot.models.find(m => m.key === before.key);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.modelType, 'text');
  assert.equal(after.date, '2027-06-05');
  assert.equal(after.previousDate, before.date);
  assert.deepEqual(snapshot.events.filter(e => e.key === before.key).map(e => e.type), ['change', 'notice']);
});

test('DeepSeek keeps announced cutoffs, compatible aliases and catalog IDs distinct', () => {
  const legacy = model('deepseek:deepseek-legacy');
  assert.equal(legacy.date, '2026-04-15');
  assert.equal(legacy.announced, '2026-01-15');
  assert.equal(legacy.status, 'scheduled');
  assert.equal(model('deepseek:deepseek-reasoning').replacement, null);
  assert.equal(model('deepseek:deepseek-interim'), undefined);
  assert.equal(model('deepseek:deepseek-old').status, 'reroute');
  assert.equal(model('deepseek:deepseek-exp').replacement, 'deepseek-new');
  assert.equal(model('deepseek:deepseek-new').status, 'unknown');
  assert.equal(model('deepseek:deepseek-pro').source, providers.deepseek.catalog);
  assert.throws(() => parseProvider('deepseek', fixture.deepseek.replace('2026-04-15', '2026-04-31')), /Invalid date/);
  assert.throws(() => parseProvider('deepseek', fixture.deepseek.replace('2026-04-15', 'soon')), /Unrecognized/);
  assert.throws(() => parseProvider('deepseek', fixture.deepseek, '<td>Price</td>'), /Empty model catalog/);
});

test('Z.ai reads Chat Completion API model IDs only and does not invent sunset dates', () => {
  assert.equal(model('zai:glm-next').status, 'unknown');
  assert.equal(model('zai:glm-next-flash').date, null);
  assert.equal(model('zai:glm-example'), undefined);
  assert.equal(model('zai:glm-not-a-model'), undefined);
  assert(!base.events.some(event => event.key.startsWith('zai:')));
  assert.throws(() => parseProvider('zai', fixture.zai.replace('enum:', 'options:')), /Missing/);
});

test('OpenAI separates aliases, snapshots, catalogue entries, history and unrelated APIs', () => {
  assert.equal(model('openai:gpt-4o').date, '2027-05-31');
  assert.equal(model('openai:gpt-4o-2024-08-06').announced, '2027-03-01');
  assert.equal(model('openai:gpt-new').status, 'unknown');
  assert.equal(model('openai:old-model').status, 'retired');
  assert.equal(model('openai:/v1/ignored'), undefined);
  assert.throws(() => parseProvider('openai', fixture.openai.replace('May 31', 'Feb 31')), /Invalid date/);
  assert.throws(() => parseProvider('openai', fixture.openai.replace('Mar 1', 'Jun 1')), /Conflicting dates/);
});

test('Claude minimum support, unannounced dates and retirement history remain distinct', () => {
  assert.equal(model('anthropic:claude-new').notBefore, '2027-12-12');
  assert.equal(model('anthropic:claude-new').date, null);
  assert.equal(model('anthropic:claude-preview').status, 'deprecated');
  assert.equal(model('anthropic:claude-preview').date, null);
  assert.equal(model('anthropic:claude-retired').replacement, 'claude-new');
  assert.throws(() => parseProvider('anthropic', fixture.anthropic.replace('June 1', 'June 2')), /Conflicting/);
});

test('Claude carries an explicit undated ID through the same scheduled or retired notice', () => {
  const history = fixture.anthropic.replaceAll('claude-retired', 'claude-old-20250301')
    + '\nThis retirement includes `claude-old`, the same model’s ID without a date.';
  for (const [label, status] of [['Deprecated', 'scheduled'], ['Retired', 'retired']]) {
    const rows = parseProvider('anthropic', history.replace('Retired', label));
    const dated = rows.find(row => row.id === 'claude-old-20250301');
    const alias = rows.find(row => row.id === 'claude-old');
    assert.equal(dated.status, status);
    assert.deepEqual(alias, { ...dated, key: 'anthropic:claude-old', id: 'claude-old' });
  }
  const unlisted = parseProvider('anthropic', history.replace('This retirement includes', 'An alternative is'));
  assert(!unlisted.some(row => row.id === 'claude-old'));
});

test('Gemini distinguishes earliest date, active, confirmed, rerouted and retired', () => {
  assert.equal(model('google:gemini-old').status, 'earliest');
  assert.equal(model('google:gemini-new').status, 'active');
  assert.equal(model('google:lyria-preview').status, 'scheduled');
  assert.equal(model('google:gemini-route').status, 'reroute');
  assert.equal(model('google:gemini-route').replacement, 'gemini-new');
  assert.equal(model('google:gemini-retired').status, 'retired');
});

test('Gemini accepts HTML model tables with header cells in the body and skips agents', () => {
  const table = `<table>
<thead><tr><th>Model</th><th>Release date</th><th>Shutdown date</th><th>Recommended replacement</th></tr></thead>
<tbody>
<tr><th>\n\n\`gemini-new\`\n\n</th><th>May 1, 2026</th><th>No shutdown date announced</th><th></th></tr>
<tr><td>[\`gemini-old\`](/docs/models/gemini-old)</td><td>May 1, 2026</td><td>May 31, 2027</td><td>\`gemini-new\`</td></tr>
<tr><td>\`gemini-route\`</td><td>May 1, 2026</td><td>N/A</td><td>\`gemini-new\`

\`gemini-route\` automatically routes API requests to \`gemini-new\`. Review the \`model\` field.</td></tr>
</tbody></table>`;
  const html = '## Models\n' + table + '\n## Agents\n' +
    table.replace('Model', 'Agent').replace('gemini-new', 'agent-only');
  const parsed = parseProvider('google', html);
  assert.deepEqual(parsed.map(row => [row.id, row.status, row.replacement]), [
    ['gemini-new', 'active', null], ['gemini-old', 'earliest', 'gemini-new'],
    ['gemini-route', 'reroute', 'gemini-new'],
  ]);
  assert.equal(parseProvider('google', '### Deprecated models\n' + table)[1].status, 'retired');
  assert.throws(() => parseProvider('google', table.replace('<th></th>', '')), /columns/);
});

test('Gemini skips the managed-agent fields table but rejects unknown headers', () => {
  const fields = `### Deprecated features and fields
<table>
<tr><th>Feature or field</th><th>Deprecation date</th><th>Removal date</th><th>Recommended replacement</th></tr>
<tr><th>\`Agent.base_environment\`</th><th>Dec 22, 2026</th><th>Jan 15, 2027</th><th>\`Agent.environment\`</th></tr>
</table>`;
  const page = fixture.google + '\n' + fields;
  assert.deepEqual(parseProvider('google', page), parseProvider('google', fixture.google));
  assert.throws(() => parseProvider('google', page.replace('Removal date', 'Unknown date')));
  assert.throws(() => parseProvider('google', page.replace('Shutdown date', 'Unknown date')));
  assert.throws(() => parseProvider('google', fields), /No schedule entries/);
});

test('Model Studio preserves region and source time without making up an hour', () => {
  assert.equal(model('qwen:qwen-plus').dateTime, '2027-01-19T10:00:00+08:00');
  assert.equal(model('qwen:qwen-plus-cn-sg').region, 'cn-sg');
  assert.equal(model('qwen:qwen-plus-cn-sg').id, 'qwen-plus');
  assert.equal(model('qwen:qwen-max').timeZone, '+08:00');
  assert.equal(model('qwen:qwen-max').dateTime, undefined);
  assert.equal(model('qwen:other-service'), undefined);
  assert.throws(() => parseProvider('qwen', fixture.qwen.replace('10:00', '26:00')), /time/);
  const exact = parseProvider('qwen', fixture.qwen.replace('10:00', '10:15:30'));
  assert.equal(exact.find(row => row.id === 'qwen-flash').dateTime, '2027-01-19T10:15:30+08:00');
});

test('unchanged repeat keeps original snapshot including GUID and publication dates', async () => {
  const { snapshot, failures } = await collect(base, retrieve, first);
  assert.deepEqual(failures, []);
  assert.equal(snapshot, base);
  assert.equal(new Set(snapshot.events.map(row => row.guid)).size, snapshot.events.length);
});

test('daily runs generate confirmed reminders once each, even without source changes', async () => {
  let state = base;
  for (const [days, day] of [[30, '01'], [7, '24'], [1, '30']]) {
    const now = new Date('2027-05-' + day + 'T07:00:00Z');
    state = (await collect(state, retrieve, now)).snapshot;
    const notices = state.events.filter(event => event.type === 'd' + days);
    assert.equal(notices.length, 3);
    assert(notices.every(event => event.status === 'scheduled'));
    assert.equal((await collect(state, retrieve, now)).snapshot, state);
  }
});

test('reminders align to source calendar dates when timezone is known', () => {
  const row = sourceFields(model('qwen:qwen-plus'));
  const state = updateSnapshot(null, [row], new Date('2027-01-17T16:30:00Z'));
  assert(state.events.some(event => event.type === 'd1'));
});

test('postponement, replacement and explicit cancellation preserve history and stop old alerts', async () => {
  const edited = text => url => url === providers.openai.url ? text : pages[url];
  const delay = fixture.openai.replace('May 31', 'Jun 30').replace('next-model', 'better-model');
  const now = new Date('2027-05-30T10:00:00Z');
  const postponed = (await collect(base, edited(delay), now)).snapshot;
  const updates = postponed.events.filter(event => event.key === 'openai:gpt-4o');
  assert.deepEqual(updates.map(event => event.type), ['change', 'replacement', 'notice']);
  assert.equal(updates[0].date, '2027-06-30');
  assert.equal(updates[0].previousDate, '2027-05-31');
  assert.equal(updates[2].replacement, 'next-model');
  const cancelled = delay.replace('Deprecated', 'Shutdown cancelled');
  const state = (await collect(postponed, edited(cancelled), new Date('2027-06-29'))).snapshot;
  const row = state.models.find(item => item.key === 'openai:gpt-4o');
  assert.equal(row.previousDate, '2027-06-30');
  assert.equal(row.date, null);
  assert.equal(row.revision, 3);
  assert.equal(state.events.find(event => event.key === row.key).type, 'cancel');
  assert(!state.events.some(event => event.key === row.key && event.type === 'd1'));
});

test('provider outage, malformed data and unstable reads keep last good data while healthy changes publish', async () => {
  let count = 0;
  const { snapshot, failures } = await collect(base, url => {
    if (url === providers.qwen.url) throw new Error('HTTP 500');
    if (url === providers.anthropic.url) return 'Bad response';
    if (url === providers.google.url) return fixture.google.replace('May 31', ++count === 1 ? 'June 2' : 'June 3');
    return retrieve(url).replace('May 31', 'Jun 3');
  }, first);
  assert.equal(failures.length, 3);
  assert.match(failures[1], /independent reads/);
  assert.equal(snapshot.models.find(row => row.key === 'openai:gpt-4o').date, '2027-06-03');
  for (const row of snapshot.models.filter(row => row.provider !== 'openai')) assert.equal(row, model(row.key));
  assert.equal((await collect(null, () => '', first)).snapshot, null);
});

test('source removals trigger review instead of implicit withdrawal or retirement', async () => {
  const { snapshot, failures } = await collect(base, url => retrieve(url)
    .replace('GPT-4o (`gpt-4o-2024-08-06`)', '`gpt-replaced`')
    .replace('qwen-plus, qwen-flash', 'qwen-other')
    .replace('qwen-max', 'qwen-new'), first);
  assert.equal(snapshot, base);
  assert.match(failures[0], /Unconfirmed withdrawal/);
  assert.match(failures[1], /disappearance/);
});

test('a failed review leaves that provider’s old notices intact without sending stale reminders', async () => {
  const now = new Date('2027-05-30T11:00:00Z');
  const { snapshot, failures } = await collect(base, url =>
    url === providers.openai.url ? 'invalid' : retrieve(url), now);
  assert.equal(failures.length, 1);
  assert.deepEqual(snapshot.events.filter(e => e.type === 'd1').map(e => e.key), ['google:lyria-preview']);
  const fixed = await collect(snapshot, retrieve, now);
  assert.equal(fixed.snapshot.events.filter(e => e.type === 'd1').length, 3);
});

test('published data is nonempty and internally consistent across all providers', async () => {
  const data = JSON.parse(await readFile(new URL('../data/sunset.json', import.meta.url)));
  const keys = new Set(data.models.map(m => m.key));
  assert.equal(data.version, 1);
  assert.equal(keys.size, data.models.length);
  assert.deepEqual(new Set(data.models.map(m => m.provider)), new Set(Object.keys(providers)));
  for (const model of data.models) {
    const { url, catalog } = providers[model.provider];
    assert([url, catalog].includes(model.source));
    assert.equal(model.modelType, classifyModel(model.id), model.key);
    assert(model.revision > 0 && Number.isFinite(Date.parse(model.updatedAt)));
    if (model.date) assert.equal(new Date(model.date).toISOString().slice(0, 10), model.date);
    if (model.status === 'scheduled') assert(model.date);
  }
  assert.equal(new Set(data.events.map(row => row.guid)).size, data.events.length);
  for (const row of data.events) {
    assert(keys.has(row.key));
    assert(Number.isFinite(Date.parse(row.publishedAt)));
  }
});
