import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { feedResponse } from './feeds.mjs'

const data = JSON.parse(readFileSync(new URL('../../data/sunset.json', import.meta.url)))
const origin = 'https://sunset.example'
const byProvider = Map.groupBy(data.models, model => model.provider)
const history = Map.groupBy(data.events, event => event.key)

// Use an independent XML parser, including for regional routes whose key
// differs from the model's display name. Batch each language into one process.
const reader = `
import json, sys
from xml.etree import ElementTree as ET
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit, parse_qs

for url, lang, expected, body in json.load(sys.stdin):
    root = ET.fromstring(body)
    assert root.tag == 'rss' and root.get('version') == '2.0', url
    channel = root.find('channel')
    assert channel.findtext('language') == lang, url
    assert all(channel.findtext(k) for k in ['title', 'description', 'link']), url
    atom = channel.find('{http://www.w3.org/2005/Atom}link')
    assert atom.get('rel') == 'self' and atom.get('href') == url, url
    latest = parsedate_to_datetime(channel.findtext('lastBuildDate'))
    items = channel.findall('item')
    assert items and len(items) == len(expected), url
    for item in items:
        assert item.findtext('title') and item.findtext('description'), url
        guid = item.findtext('guid')
        assert guid in expected and item.find('guid').get('isPermaLink') == 'false', url
        link = urlsplit(item.findtext('link'))
        assert link.scheme == 'https' and link.netloc == 'sunset.example', url
        assert parse_qs(link.query) == {'model': [expected.pop(guid)], 'lang': [lang]}, url
        published = parsedate_to_datetime(item.findtext('pubDate'))
        assert published <= latest, url
        latest = published
`

for (const lang of ['en', 'ko', 'ja', 'zh', 'fr']) {
  test('every model, provider, combined and full RSS subscription parses in ' + lang, async () => {
    const documents = []
    async function check(path, models) {
      const url = new URL('/rss/' + path, origin)
      url.searchParams.set('lang', lang)
      const result = feedResponse(new Request(url), data)
      assert.equal(result.status, 200, url.href)
      assert.equal(result.headers.get('content-type'), 'application/rss+xml; charset=utf-8')
      assert.equal(result.headers.get('content-language'), lang)
      const expected = models.flatMap(({key}) =>
        history.get(key)?.map(event => [event.guid, key]) ?? [['status-' + key, key]])
      documents.push([url.href, lang, Object.fromEntries(expected), await result.text()])
    }
    await check('all.xml', data.models)
    for (const [provider, models] of byProvider) await check(provider + '.xml', models)
    for (const model of data.models) {
      await check(model.key.split(':').map(encodeURIComponent).join('/') + '.xml', [model])
    }
    const sample = [...byProvider.values()].map(models => models[0])
    const selection = sample.map(model => model.key).sort().join(',')
    await check('feed.xml?' + new URLSearchParams({ models: selection }), sample)
    execFileSync('python3', ['-c', reader], { input: JSON.stringify(documents) })
  })
}

test('RSS HEAD is bodyless and empty scopes never return all models', () => {
  const head = feedResponse(new Request(origin + '/rss/all.xml', { method: 'HEAD' }), data)
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  assert.match(head.headers.get('content-type'), /^application\/rss\+xml/)
  assert.equal(feedResponse(new Request(origin + '/rss/feed.xml?models='), data).status, 400)
  assert.equal(feedResponse(new Request(origin + '/rss/all.xml'), { models: [], events: [] }).status, 404)
})
