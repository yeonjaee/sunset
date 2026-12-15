import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import { updateSnapshot } from '../../collectors/snapshot.mjs'
import { createApp } from './server.mjs'

// Parse the wire format in an independent XML reader, without a hosted Site
// or any credentials. Slack RSS bookmarks the last publication date.
test('a reader receives one correction on the next poll and no duplicates thereafter', async () => {
  const model = {
    key: 'openai:test', id: 'test', provider: 'openai', platform: 'Test & Sample', region: 'global',
    status: 'scheduled', date: '2027-04-12', source: 'https://example.org/?a=1&b=2',
  }
  const initial = updateSnapshot(null, [model], new Date('2026-12-10T13:25:00Z'))
  const next = updateSnapshot(initial, [{ ...model, date: '2027-05-23' }], new Date('2026-12-10T14:25:00Z'))
  const polls = []
  for (const snapshot of [initial, next, next]) {
    const site = createApp({ assets: {}, snapshot, remote: () => assert.fail('unexpected network request') })
    const response = await site.fetch(new Request('https://example.org/rss/openai/test.xml'))
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^application\/rss\+xml/)
    polls.push(await response.text())
  }

  const reader = `
import json, sys
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
bookmark = None
deliveries = []
for xml in json.load(sys.stdin):
    items = ET.fromstring(xml).findall('channel/item')
    dates = [parsedate_to_datetime(item.findtext('pubDate')) for item in items]
    deliveries.append([item.findtext('guid') for item, ts in zip(items, dates)
                       if bookmark is None or ts > bookmark])
    bookmark = max(dates)
print(json.dumps(deliveries))
`
  const received = execFileSync('python3', ['-c', reader], { input: JSON.stringify(polls), encoding: 'utf8' })
  assert.deepEqual(JSON.parse(received), [[initial.events[0].guid], [next.events[0].guid], []])
})
