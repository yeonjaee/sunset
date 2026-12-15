import test from 'node:test'
import assert from 'node:assert/strict'
import { feedResponse } from './feeds.mjs'

const start = '2026-11-01T14:35:00.000Z'
const first = {
  key: 'openai:alpha', id: 'alpha', provider: 'openai', platform: 'OpenAI', region: 'global',
  status: 'scheduled', date: '2027-01-08', source: 'https://example.org/?a=1&b=2',
  revision: 1, updatedAt: start,
}
const second = { ...first, key: 'google:beta', id: 'beta', provider: 'google', platform: 'Google', status: 'earliest' }
const third = { ...first, key: 'google:gamma', id: 'gamma', provider: 'google', platform: 'Google', status: 'active', date: null }
const event = { key: first.key, guid: 'first', publishedAt: start, type: 'notice', status: first.status, date: first.date }
const dataset = { models: [first, second, third], events: [event], updatedAt: start }

function request(path, data = dataset, method = 'GET') {
  return feedResponse(new Request('https://example.org' + path, { method }), data)
}

test('feed paths reject invalid requests without leaking unfiltered data', () => {
  assert.equal(request('/'), null)
  assert.equal(request('/rss/feed.xml').status, 400)
  assert.equal(request('/rss/%A.xml').status, 400)
  assert.equal(request('/rss/openai/nope.xml').status, 404)
  assert.equal(request('/rss/openai.ics').status, 404)
  assert.equal(request('/calendar/feed.ics?models=openai:alpha,unknown:beta').status, 404)
  assert.equal(request('/rss/all.xml', dataset, 'POST').status, 405)
  const head = request('/calendar/all.ics', dataset, 'HEAD')
  assert.equal(head.body, null)
  assert.match(head.headers.get('content-type'), /^text\/calendar/)
})

test('all, provider and individual RSS feeds work even before a model has announcements', async () => {
  const all = request('/rss/all.xml')
  assert.match(all.headers.get('content-type'), /^application\/rss\+xml/)
  assert.equal((await all.text()).match(/<item>/g).length, 3)
  const google = await request('/rss/google.xml').text()
  assert.match(google, /Earliest possible shutdown/)
  assert.doesNotMatch(google, /alpha/)
  const active = await request('/rss/google/gamma.xml?lang=en').text()
  assert.match(active, /gamma · Active/)
  assert.match(active, /<link>https:\/\/example.org\/\?model=google%3Agamma&amp;lang=en<\/link>/)
  assert.doesNotMatch(active, /beta|alpha/)
})

test('custom selections are canonical and deduplicated in RSS and ICS', async () => {
  for (const path of ['/rss/feed.xml?', '/calendar/feed.ics?']) {
    const selection = await request(path + 'models=google:beta,openai:alpha,openai:alpha&lang=en').text()
    const reordered = await request(path + 'lang=en&models=openai%3Aalpha%2Cgoogle%3Abeta').text()
    assert.equal(selection, reordered)
    assert.doesNotMatch(selection, /gamma/)
    assert.equal(selection.match(/<item>|BEGIN:VEVENT/g).length, 2)
  }
})

test('each RSS change has its own immutable ID, publication time and snapshot', async () => {
  const updatedAt = '2026-11-02T09:00:00Z'
  const changed = { ...first, date: '2027-03-01', replacement: 'x < y & z', updatedAt, revision: 2 }
  const update = { ...event, guid: 'new&1', type: 'change', publishedAt: updatedAt,
    date: changed.date, previousDate: first.date, replacement: changed.replacement }
  const path = '/rss/openai/alpha.xml'
  const before = await request(path).text()
  const data = { models: [changed], events: [event, update], updatedAt }
  const after = await request(path, data).text()
  assert.ok(after.includes(before.match(/<item>[\s\S]*?<\/item>/)[0]))
  assert.ok(after.indexOf('new&amp;1') < after.indexOf('first'))
  assert.match(after, /January 8, 2027 → March 1, 2027/)
  assert.match(after, /x &lt; y &amp; z/)
  assert.match(after, /<pubDate>Mon, 02 Nov 2026 09:00:00 GMT<\/pubDate>/)
  assert.equal(after, await request(path, data).text())
})

test('default and legacy feed addresses remain usable and default to English', async () => {
  for (const path of ['/rss/openai.xml', '/calendar/feed.ics?models=openai:alpha']) {
    const sep = path.includes('?') ? '&' : '?'
    const english = await request(path + sep + 'lang=en').text()
    for (const suffix of ['', sep + 'lang=en-US', sep + 'lang=unknown', sep + 'lang=__proto__']) {
      assert.equal(await request(path + suffix).text(), english)
    }
    assert.equal(request(path + sep + 'lang=ko-KR').headers.get('content-language'), 'ko')
    assert.equal(request(path + sep + 'lang=zh-CN').headers.get('content-language'), 'zh')
  }
})

for (const [lang, scope, state, date, replacement, reminder] of [
  ['en', 'All models', 'Confirmed shutdown', 'January 8, 2027', 'Replacement', '7 days to shutdown'],
  ['ko', '전체 모델', '종료 확정', '2027년 1월 8일', '대체 모델', '종료 7일 전'],
  ['ja', 'すべてのモデル', '提供終了日確定', '2027年1月8日', '移行先モデル', '提供終了まで7日'],
  ['zh', '所有模型', '下线日期已确定', '2027年1月8日', '替代模型', '距下线还有 7 天'],
  ['fr', 'Tous les modèles', 'Retrait confirmé', '8 janvier 2027', 'Modèle de remplacement', 'Retrait dans 7 jours'],
]) {
  test('RSS and calendar render localized dates, status, links and reminders in ' + lang, async () => {
    const model = { ...first, dateTime: '2027-01-08T07:15:00+08:00', replacement: 'beta' }
    const notice = { ...event, replacement: 'beta', dateTime: model.dateTime }
    const data = { models: [model], events: [notice, {
      ...notice, guid: 'second', type: 'd7', publishedAt: '2027-01-01T01:00:00Z',
    }] }
    const rss = await request('/rss/all.xml?lang=' + lang, data).text()
    const ics = (await request('/calendar/all.ics?lang=' + lang, data).text()).replaceAll('\r\n ', '')
    for (const label of [scope, state, date + ' 07:15 UTC+08:00', replacement + ' beta']) {
      assert.ok(rss.includes(label))
      assert.ok(ics.includes(label.replaceAll(',', '\\,')))
    }
    assert.ok(rss.includes('<language>' + lang + '</language>'))
    assert.ok(rss.includes('/rss/all.xml?lang=' + lang))
    assert.ok(rss.includes('/?model=openai%3Aalpha&amp;lang=' + lang))
    assert.ok(rss.includes(reminder))
    assert.ok(ics.includes('/?model=openai%3Aalpha&lang=' + lang))
    assert.match(ics, /DTSTART:20270107T231500Z/)
    assert.match(ics, /UID:sunset-openai%3Aalpha@sunset/)
    assert.match(rss, /<guid isPermaLink="false">first<\/guid>/)
  })
}

test('new providers use their platform label and tentative dates cannot imply shutdown reminders', async () => {
  const model = { ...second, key: 'new:beta', provider: 'new', platform: 'New & Co.' }
  const data = { models: [model], events: [{ ...event, key: model.key, type: 'd7', status: 'earliest' }] }
  const rss = await request('/rss/new.xml?lang=fr', data).text()
  assert.match(rss, /<title>Sunset · New &amp; Co.<\/title>/)
  assert.match(rss, /Date de retrait la plus proche possible/)
  assert.doesNotMatch(rss, /Retrait dans 7 jours/)
  assert.match(await request('/calendar/new.ics?lang=fr', data).text(), /STATUS:TENTATIVE/)
})

test('updated and withdrawn events retain the UID while changing their sequence', async () => {
  const render = model => request('/calendar/openai.ics', { models: [model] }).text()
  const initial = await render(first)
  const change = { ...first, date: '2027-03-01', revision: 2 }
  const revised = await render(change)
  const withdrawn = await render({ ...change, status: 'cancelled', previousDate: change.date, date: null, revision: 3 })
  for (const output of [initial, revised, withdrawn]) {
    assert.equal(output.match(/BEGIN:VEVENT/g).length, 1)
    assert.equal(output.match(/UID:.+/)[0], initial.match(/UID:.+/)[0])
  }
  assert.match(initial, /DTSTART;VALUE=DATE:20270108/)
  assert.match(revised, /SEQUENCE:2/)
  assert.match(revised, /DTSTART;VALUE=DATE:20270301/)
  assert.match(withdrawn, /SEQUENCE:3/)
  assert.match(withdrawn, /STATUS:CANCELLED/)
})

test('calendar preserves timestamps, tentative dates, CRLF and UTF-8 line folding', async () => {
  const replacement = '대체 모델 🟠'.repeat(15) + '; Beta, A\\B\nEND:VEVENT'
  const exact = { ...first, replacement, dateTime: '2027-01-08T07:00:00+08:00' }
  const ics = await request('/calendar/all.ics', { models: [exact, second, third] }).text()
  for (const line of ics.split('\r\n')) {
    assert.ok(Buffer.byteLength(line) <= 75)
    assert.doesNotMatch(line, /[\r\n]/)
  }
  const plain = ics.replaceAll('\r\n ', '')
  assert.match(plain, /DTSTART:20270107T230000Z/)
  assert.match(plain, /STATUS:TENTATIVE/)
  assert.doesNotMatch(plain, /gamma/)
  assert.ok(plain.includes('대체 모델 🟠'.repeat(15) + '\\; Beta\\, A\\\\B\\nEND:VEVENT'))
  assert.equal(plain.match(/\r\nEND:VEVENT/g).length, 2)
})
