import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { providers, parseProvider } from './providers.mjs';
import { sourceFields, updateSnapshot } from './snapshot.mjs';

const snapshotURL = new URL('../data/sunset.json', import.meta.url);

async function loadPage(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25_000),
    headers: { 'cache-control': 'no-cache', accept: 'text/markdown, text/plain' },
  });
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
  return response.text();
}

async function loadRows(provider, read) {
  const { url, catalog } = providers[provider];
  const [document, list] = await Promise.all([read(url), catalog && read(catalog)]);
  return parseProvider(provider, document, list);
}

function mergeRows(previous, current) {
  const merged = new Map(current.map(row => [row.key, row]));
  const disappeared = previous.filter(row => !merged.has(row.key));
  // Retain old identities even when vendors trim their public history.
  if (disappeared.length >= Math.max(3, previous.length * 0.2)) {
    throw new Error('Unexpected disappearance of ' + disappeared.length + ' records');
  }
  for (const model of previous) {
    const fresh = merged.get(model.key);
    const scheduled = ['scheduled', 'earliest', 'deprecated'].includes(model.status);
    if (scheduled && (!fresh || ['unknown', 'active'].includes(fresh.status))) {
      throw new Error('Unconfirmed withdrawal: ' + model.key);
    }
    if (!fresh || (model.status === 'retired' && fresh.status === 'unknown')) {
      merged.set(model.key, model);
    }
  }
  return [...merged.values()];
}

export async function collect(previous, read = loadPage, now = new Date()) {
  const failures = new Map();
  const batches = await Promise.all(Object.keys(providers).map(async provider => {
    const before = (previous?.models ?? []).filter(row => row.provider === provider).map(sourceFields);
    try {
      const current = await loadRows(provider, read);
      const merged = mergeRows(before, current);
      if (!isDeepStrictEqual(before, merged)) {
        const verified = await loadRows(provider, read);
        assert.deepEqual(verified, current, 'Two independent reads did not agree');
      }
      return merged;
    } catch (error) {
      failures.set(provider, error.message.replace(/\s+/g, ' ').slice(0, 300));
      return before;
    }
  }));
  // The first publication requires a complete baseline.
  const snapshot = !previous && failures.size ? null : updateSnapshot(previous, batches.flat(), now, failures);
  return { snapshot, failures: [...failures].map(([provider, message]) => provider + ': ' + message).sort() };
}

async function main() {
  let previous;
  try {
    previous = JSON.parse(await readFile(snapshotURL, 'utf8'));
    assert.equal(previous.version, 1, 'Unsupported Sunset snapshot version');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const { snapshot, failures } = await collect(previous);
  if (snapshot && snapshot !== previous) {
    await mkdir(new URL('.', snapshotURL), { recursive: true });
    const staging = new URL('sunset-' + process.pid + '.tmp', snapshotURL);
    await writeFile(staging, JSON.stringify(snapshot, null, 2) + '\n');
    await rename(staging, snapshotURL);
    console.log('Saved ' + snapshot.models.length + ' models and ' + snapshot.events.length + ' events.');
  } else {
    console.log('No new publication.');
  }
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
