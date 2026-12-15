import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { classifyModel } from './model-type.mjs';

const compareKey = (a, b) => a.key.localeCompare(b.key, 'en');
const metadata = ['updatedAt', 'previousDate', 'revision', 'modelType'];

export function sourceFields(model) {
  return Object.fromEntries(Object.entries(model).filter(([key]) => !metadata.includes(key)));
}

function changes(old, model) {
  if (model.status === 'cancelled') return ['cancel'];
  if (model.status === 'retired' && old?.status !== 'retired') return ['retired'];
  if (!old) {
    if (['active', 'unknown'].includes(model.status)) return [];
    return ['notice'];
  }
  const events = [];
  if (old.status !== model.status || old.date !== model.date ||
      old.dateTime !== model.dateTime || old.announced !== model.announced) {
    events.push(['active', 'unknown'].includes(old.status) && model.date ? 'notice' : 'change');
  }
  if (old.replacement !== model.replacement) events.push('replacement');
  return events;
}

function daysUntil(model, now) {
  // Keep the source's calendar day. UTC is the reference for date-only notices.
  const midnight = Date.parse(model.date + 'T00:00:00' + (model.timeZone || 'Z'));
  return Math.ceil((midnight - now.getTime()) / 86400000);
}

export function updateSnapshot(previous, rows, now, failures = new Map()) {
  const old = new Map(previous?.models.map(model => [model.key, model]));
  const events = previous?.events.slice() ?? [];
  const seen = new Set(events.map(event => event.guid));
  const timestamp = now.toISOString();
  let changed = false;
  let typesChanged = false;

  function publish(model, type) {
    const reminder = /^d\d/.test(type);
    const identity = [model.key, type, reminder ? model.date : model.revision];
    const guid = createHash('sha256').update(JSON.stringify(identity)).digest('hex');
    if (seen.has(guid)) return;
    seen.add(guid);
    const { key, status, date, replacement, source, previousDate } = model;
    events.push({
      guid, key, type, publishedAt: timestamp, status, date,
      dateTime: model.dateTime ?? null, previousDate, replacement, source,
    });
    changed = true;
  }

  const models = rows.map(input => {
    const row = sourceFields(input);
    const before = old.get(row.key);
    let model = before;
    if (!before || !isDeepStrictEqual(sourceFields(before), row)) {
      changed = true;
      model = {
        ...row, revision: (before?.revision ?? 0) + 1, updatedAt: timestamp,
        previousDate: before?.date ?? before?.previousDate ?? null,
      };
      for (const type of changes(before, model)) publish(model, type);
    }
    // Classification is local metadata, never a schedule revision or RSS event.
    const modelType = classifyModel(row.id);
    if (model.modelType !== modelType) {
      typesChanged = true;
      model = { ...model, modelType };
    }
    if (model.status === 'scheduled' && model.date && !failures.has(model.provider)) {
      const days = daysUntil(model, now);
      if ([30, 7, 1].includes(days)) publish(model, 'd' + days);
    }
    return model;
  }).sort(compareKey);

  assert.equal(new Set(models.map(model => model.key)).size, models.length, 'Duplicate keys');
  assert(models.length >= old.size, 'Missing model records');
  if (!changed) return typesChanged ? { ...previous, models } : previous;
  events.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || compareKey(a, b));
  return { version: 1, updatedAt: timestamp, models, events };
}
