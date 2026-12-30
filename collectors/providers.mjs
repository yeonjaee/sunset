import assert from 'node:assert/strict';

export const providers = {
  deepseek: {
    platform: 'DeepSeek API',
    url: 'https://api-docs.deepseek.com/updates/',
    catalog: 'https://api-docs.deepseek.com/quick_start/pricing/',
    parse: parseDeepSeek,
    catalogIds: deepSeekCatalog,
  },
  openai: {
    platform: 'OpenAI API',
    url: 'https://developers.openai.com/api/docs/deprecations.md',
    catalog: 'https://developers.openai.com/api/docs/models.md',
    parse: parseOpenAI,
    catalogIds: text => Array.from(text.matchAll(/^- \[.*?\]\(\/api\/docs\/models\/([\w.-]+)\.md\)/gm), m => m[1]),
  },
  anthropic: {
    platform: 'Claude API',
    url: 'https://platform.claude.com/docs/en/about-claude/model-deprecations.md',
    parse: parseAnthropic,
  },
  google: {
    platform: 'Gemini API',
    url: 'https://aistudio.google.com/docs/deprecations.md',
    parse: parseGoogle,
  },
  zai: {
    platform: 'Z.ai API',
    url: 'https://docs.z.ai/api-reference/llm/chat-completion.md',
    parse: parseZai,
  },
  qwen: {
    platform: 'Alibaba Cloud Model Studio',
    url: 'https://www.alibabacloud.com/help/en/model-studio/model-depreciation.md',
    catalog: 'https://www.alibabacloud.com/help/en/model-studio/models.md',
    parse: parseQwen,
    catalogIds: text => Array.from(text.matchAll(/<Card title="(qwen[\w.-]+)"/gi), m => m[1]),
  },
};

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const idPattern = /^[a-z0-9][a-z0-9._-]*$/i;
const codes = text => [...text.matchAll(/`([a-z0-9][a-z0-9._-]*)`/gi)].map(match => match[1]);

function day(text) {
  if (/^(N\/A|To be announced|No shutdown date announced|TBD)$/i.test(text)) return null;
  const match = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(text);
  assert(match, 'Unexpected date format: ' + text);
  const month = months.indexOf(match[1].slice(0, 3));
  const date = new Date(Date.UTC(+match[3], month, +match[2]));
  const fullMonth = date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  assert(month >= 0 && date.getUTCMonth() === month &&
    [months[month], fullMonth].includes(match[1]), 'Invalid date: ' + text);
  return date.toISOString().slice(0, 10);
}

function rows(text) {
  return text.split('\n')
    .filter(line => line.startsWith('|'))
    .map(line => line.slice(1, -1).split('|').map(cell => cell.replace(/<[^>]*>|\*\*/g, '').trim()))
    .filter(row => !/^:?-+/.test(row[0]));
}

function section(text, title) {
  const after = text.split('## ' + title + '\n')[1];
  assert(after, 'Missing section: ' + title);
  return after.split(/\n## /)[0];
}

function isoDay(value) {
  const stamp = Date.parse(value + 'T00:00:00Z');
  assert(Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value,
    'Invalid date: ' + value);
  return value;
}

function parseDeepSeek(text, add) {
  // The API changelog records both shutdowns and still-callable compatibility aliases.
  for (const part of text.split(/<h2\b[^>]*>Date: /).slice(1)) {
    const announced = isoDay(part.slice(0, 10));
    for (const [, paragraph] of part.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
      const note = paragraph.replace(/<\/?code>/g, '`').replace(/<[^>]+>/g, '');
      if (!/discontinu|retired|deprecat|temporarily routed|shut down/i.test(note)) continue;
      const cutoff = note.match(/model names?, (.+?), will be discontinued [^.]*?\((\d{4}-\d\d-\d\d)\)/);
      const route = note.match(/Change the model name to `([\w.-]+)` .*?for compatibility, the model names? (.+?) (?:is|are) temporarily routed/);
      const ids = codes(cutoff?.[1] ?? route?.[2] ?? '');
      assert(ids.length, 'Unrecognized DeepSeek notice on ' + announced);
      for (const id of ids) {
        add(id, cutoff
          ? { announced, status: 'scheduled', date: isoDay(cutoff[2]) }
          : { announced, status: 'reroute', date: announced, replacement: route[1] });
      }
    }
  }
}

function deepSeekCatalog(text) {
  const row = text.match(/>MODEL<\/td>([\s\S]*?)<\/tr>/)?.[1] ?? '';
  return Array.from(row.matchAll(/<td[^>]*>(deepseek-[\w.-]+)</g), m => m[1]);
}

function parseZai(text, add) {
  // Only the request schema's model enum is authoritative. Examples can be stale.
  const model = text.match(/^        model:\n([\s\S]*?)^        messages:/m)?.[1];
  const options = model?.match(/^          enum:\n((?:            - [^\n]+\n)+)/m)?.[1];
  assert(options, 'Missing Z.ai chat model enum');
  for (const item of options.trimEnd().split('\n')) {
    const id = item.trim().slice(2);
    assert(id.startsWith('glm-'), 'Unrecognized Z.ai model ID: ' + id);
    add(id, { status: 'unknown' });
  }
}

function parseOpenAI(text, add) {
  const [header, ...models] = rows(section(text, 'Upcoming deprecations'));
  assert.equal(header?.[1], 'Affected model');
  assert(models.length, 'No OpenAI schedule');
  for (const [date, name, label, replacement, notice] of models) {
    const ids = codes(name);
    // Some rows name a model family and then list its dated snapshots.
    const family = name.match(/^(GPT-[\w.]+(?: (?:mini|nano|pro))?) \(/i);
    if (family) ids.push(family[1].toLowerCase().replaceAll(' ', '-'));
    assert(ids.length, 'OpenAI model ID missing');
    const status = { Deprecated: 'scheduled', 'Restricted access': 'restricted',
      'Shutdown cancelled': 'cancelled', 'Shutdown canceled': 'cancelled' }[label];
    assert(status, 'Unexpected OpenAI status: ' + label);
    const shutdown = status === 'cancelled' ? null : day(date);
    for (const id of ids) add(id, {
      date: shutdown,
      status: status === 'scheduled' && !shutdown ? 'deprecated' : status,
      announced: day(notice), replacement: codes(replacement).join(' / ') || null,
    });
  }
  // The archive also lists API features and endpoints. Only use explicit model IDs.
  for (const [date, name, replacement, notice] of rows(section(text, 'Past deprecations')).slice(1)) {
    if (!/^`[a-z0-9]/i.test(name) || name.includes('(Codex models)') || date.endsWith('Earliest estimate')) continue;
    for (const id of codes(name)) add(id, {
      status: 'retired', date: day(date), announced: day(notice),
      replacement: codes(replacement).join(' / ') || null,
    });
  }
}

function parseAnthropic(text, add) {
  const [header, ...models] = rows(section(text, 'Model status'));
  assert.equal(header?.[1], 'Current state');
  const past = new Map();
  const aliases = new Map();
  for (const item of section(text, 'Deprecation history').split(/^### /m)) {
    const announced = item.match(/^\d{4}-\d\d-\d\d(?=:)/)?.[0];
    if (!announced) continue;
    for (const [date, name, replacement] of rows(item).slice(1)) {
      for (const id of codes(name)) {
        past.set(id, { date: day(date), announced, replacement: codes(replacement)[0] || null });
        // Only include undated aliases explicitly covered by this notice.
        const alias = id.replace(/-\d{8}$/, '');
        if (alias !== id && item.includes('This retirement includes `' + alias + '`,')) aliases.set(id, alias);
      }
    }
  }
  function addModel(id, fields) {
    add(id, fields);
    if (aliases.has(id)) add(aliases.get(id), fields);
  }
  for (const [id, label, notice, retirement] of models) {
    const limit = retirement.startsWith('Not sooner than ');
    const date = limit ? null : day(retirement);
    const status = { Active: 'active', Deprecated: date ? 'scheduled' : 'deprecated',
      Retired: 'retired', Legacy: 'unknown', 'Deprecation cancelled': 'cancelled' }[label];
    assert(status, 'Unexpected Claude status: ' + label);
    const history = past.get(id);
    if (history) assert.equal(history.date, date, 'Conflicting Claude retirement dates: ' + id);
    addModel(id, {
      status, date, announced: day(notice), replacement: history?.replacement ?? null,
      ...(limit && { notBefore: day(retirement.slice('Not sooner than '.length)) }),
    });
    past.delete(id);
  }
  for (const [id, history] of past) addModel(id, { ...history, status: 'retired' });
}

function* googleTables(section) {
  // The Markdown endpoint also serves HTML tables, including th cells in tbody.
  for (const [, table] of section.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    yield Array.from(table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), ([, row]) =>
      Array.from(row.matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi), ([, , cell]) => cell.trim()));
  }
  for (const [, table] of section.matchAll(/{% table %}([\s\S]*?){% \/table %}/g)) {
    yield table.split(/^\s*---\s*$/m)
      .map(row => row.split(/^[ \t]*\* /m).slice(1).map(cell => cell.trim()));
  }
}

function parseGoogle(text, add) {
  // Google marks actual shutdowns by section. A date alone is only a lower bound.
  for (const section of text.split(/^#{2,3} /m)) {
    const retired = section.startsWith('Deprecated models');
    for (const [header, ...entries] of googleTables(section)) {
      if (header?.[0] === 'Agent') continue;
      if (header?.[0] === 'Feature or field') {
        assert.deepEqual(header, ['Feature or field', 'Deprecation date', 'Removal date', 'Recommended replacement']);
        continue;
      }
      assert.deepEqual(header, ['Model', 'Release date', 'Shutdown date', 'Recommended replacement']);
      assert(entries.length && entries.every(row => row.length === header.length), 'Invalid Gemini table columns');
      for (const [name, , shutdown, details] of entries) {
        const [id] = codes(name);
        const date = day(shutdown);
        const reroute = /\broutes? (?:API requests )?to\b/i.test(details);
        const restricted = /requires prior .* usage/.test(section) &&
          section.includes('`' + id + '` requires prior ');
        const confirmed = details.match(/will shut down on (\w+ \d+, \d{4})/i);
        if (confirmed) assert.equal(day(confirmed[1]), date, 'Conflicting shutdown date: ' + id);
        const status = reroute ? 'reroute' : retired ? 'retired' : confirmed ? 'scheduled' :
          date ? 'earliest' : restricted ? 'restricted' : 'active';
        add(id, { status, date, replacement: codes(details.split(/\(|\n\s*\n/)[0]).join(' / ') || null });
      }
    }
  }
}

function parseQwen(text, add) {
  const [planned, retired] = text.split('## Planned offline models')[1]?.split('## Retired models') ?? [];
  assert(planned && retired, 'Missing Model Studio offline tables');
  for (const [section, status] of [[planned, 'scheduled'], [retired, 'retired']]) {
    for (const [stamp, models] of rows(section).slice(1)) {
      const match = /^(\w+ \d+, \d{4})(?: ((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?))?(?: \(UTC\+8\))?(?: \(subject to the actual change time\))?$/.exec(stamp);
      assert(match, 'Unrecognized Model Studio date or time: ' + stamp);
      const date = day(match[1]);
      const clock = match[2]?.length === 5 ? match[2] + ':00' : match[2];
      const utc8 = stamp.includes('(UTC+8)');
      for (const item of models.split(/,\s*/)) {
        if (!/^(?:qwen|qwq-|qvq-|codeqwen)/i.test(item)) continue;
        const [id, ...words] = item.split(' ');
        const note = words.join(' ');
        let region = 'global';
        if (/Beijing and Singapore only/.test(note)) region = 'cn-sg';
        else if (/US East \(Virginia\) only/.test(note)) region = 'us-east';
        else assert(!note || note.includes('automatically routed to'), 'Unknown Model Studio qualifier: ' + note);
        const reroute = !note.includes('Token Plan') && note.match(/automatically routed to ([\w.-]+)/);
        add(id, {
          status: reroute ? 'reroute' : status, region, date, replacement: reroute?.[1] || null,
          ...(utc8 && { timeZone: '+08:00' }),
          ...(clock && utc8 && { dateTime: date + 'T' + clock + '+08:00' }),
          ...(clock && !utc8 && { localTime: clock.replace(/:00$/, '') }),
        });
      }
    }
  }
}

export function parseProvider(provider, document, catalog) {
  const { platform, url, parse } = providers[provider];
  const models = new Map();
  function add(id, fields) {
    assert(typeof id === 'string' && idPattern.test(id), 'Invalid model ID: ' + id);
    const region = fields.region ?? 'global';
    const key = provider + ':' + id + (region === 'global' ? '' : '-' + region);
    assert(!fields.announced || !fields.date || fields.announced <= fields.date, 'Conflicting dates: ' + id);
    const model = {
      key, id, provider, platform, region, date: null, announced: null, replacement: null,
      source: url, ...fields,
    };
    if (models.has(key)) assert.deepEqual(models.get(key), model, 'Conflicting entries for ' + key);
    models.set(key, model);
  }
  parse(document.replaceAll('\r', ''), add);
  assert(models.size, 'No schedule entries');
  if (catalog != null) {
    const ids = new Set(providers[provider].catalogIds(catalog));
    assert(ids.size, 'Empty model catalog');
    for (const id of ids) {
      if (!models.has(provider + ':' + id)) add(id, { status: 'unknown', source: providers[provider].catalog });
    }
  }
  return [...models.values()].sort((a, b) => a.key.localeCompare(b.key, 'en'));
}
