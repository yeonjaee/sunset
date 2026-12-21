import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { seoFile, seoHTML } from './seo.mjs'
import { createApp } from './server.mjs'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const page = read('index.html')
const translations = runInNewContext(read('strings.js') + '\ntranslations')
const origin = 'https://sunset.example'
const url = path => new URL(path, origin)
const languages = ['en','ko','ja','zh','fr']

test('each canonical landing page is localized before JavaScript and excludes tracking parameters', () => {
  for (const [index, lang] of languages.entries()) {
    const t = key => index ? translations[key][index - 1] : key
    const path = lang === 'en' ? '/' : '/?lang=' + lang
    const html = seoHTML(page, url('/index.html?utm_source=geeknews&lang=' + lang + '&model=ignored'), false)
    assert.ok(html.includes(`<html lang="${lang === 'zh' ? 'zh-Hans' : lang}">`))
    assert.ok(html.includes(`<h1>${t('Never miss a model sunset.')}</h1>`))
    assert.ok(html.includes(`<p id="intro">${t('Track API deprecations, shutdown dates and replacement models.')}</p>`))
    assert.ok(html.includes(`<title>Sunset · ${t('AI Model Deprecation and Shutdown Calendar')}</title>`))
    assert.ok(html.includes(`<link rel="canonical" href="${origin + path}">`))
    assert.ok(html.includes(`href="/rss/all.xml?lang=${lang}"`))
    assert.equal(html.match(/hreflang=/g).length, 6)
    assert.match(html,/hreflang="x-default"/)
    assert.doesNotMatch(html,/utm_source|ignored|noindex/)
    assert.match(html,/<!--STATE-->/)
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])
    assert.equal(schema.url, origin + path)
    assert.equal(schema.image, origin + '/assets/share-' + lang + '.jpg')
    assert.ok(html.includes(`property="og:image" content="${schema.image}"`))
    assert.ok(html.includes('property="og:image:width" content="1200"'))
    assert.ok(html.includes('property="og:image:height" content="630"'))
    assert.ok(html.includes('property="og:image:type" content="image/jpeg"'))
    const alt = html.match(/property="og:image:alt" content="([^"]+)"/)[1]
    assert.ok(alt.includes('Sunset') && html.includes(`name="twitter:image:alt" content="${alt}"`))
    const image = readFileSync(new URL('assets/share-' + lang + '.jpg', import.meta.url))
    assert.equal(image.readUInt16BE(0), 0xffd8)
    assert.ok(html.includes(`property="og:description" content="${schema.description}"`))
    assert.ok(html.includes(`name="twitter:image" content="${schema.image}"`))
  }
})

test('search, social cards and structured descriptions distinguish notices from shutdowns', () => {
  const terms = {
    en: ['Deprecation', 'Shutdown'], ko: ['지원 중단', '종료일'],
    ja: ['非推奨', '提供終了'], zh: ['弃用', '下线'], fr: ['dépréciation', 'retrait'],
  }
  for (const lang of languages) {
    const html = seoHTML(page, url('/?lang=' + lang), false)
    const title = html.match(/<title>(.*?)<\/title>/)[1]
    const description = html.match(/<meta name="description" content="([^"]+)"/)[1]
    for (const word of terms[lang]) assert.ok(title.includes(word), title)
    for (const key of ['og', 'twitter']) {
      assert.ok(html.includes(`"${key}:title" content="${title}"`))
      assert.ok(html.includes(`"${key}:description" content="${description}"`))
    }
    assert.ok(html.includes(`"description":"${description}"`))
    if (lang === 'en' || lang === 'ko') {
      assert.match(description, /\bdeprecated\b/i)
      assert.match(title + ' ' + description, /\bshutdown\b/i)
    }
    if (lang === 'en') {
      assert.match(description,/deprecation/i)
      assert.match(description,/retirement dates/i)
      assert.match(description,/shut down/i)
    }
  }
})

test('public robots and sitemap include all five localized homepages', async () => {
  const robots = await seoFile(url('/robots.txt'),false).text()
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'))
  const sitemap = seoFile(url('/sitemap.xml'),false)
  assert.match(sitemap.headers.get('content-type'),/^application\/xml/)
  const xml = await sitemap.text()
  assert.equal(xml.match(/<loc>/g).length, 5)
  assert.ok(xml.includes('<loc>' + origin + '/</loc>'))
  for (const lang of languages.slice(1)) assert.ok(xml.includes('<loc>' + origin + '/?lang=' + lang + '</loc>'))
  assert.equal(seoFile(url('/rss/all.xml'),false),null)
})

test('provider URLs expose real schedules, source links and localized canonical URLs before scripts run',async()=>{
  const snapshot = {version:1,updatedAt:'2026-12-01T00:00:00Z',events:[],models:[
    {provider:'google',id:'gemini-2.5-flash-image',status:'earliest',date:'2027-03-15',source:'https://aistudio.google.com/docs/deprecations.md'},
    {provider:'openai',id:'gpt-4',status:'retired',date:'2025-04-30'},
    {provider:'anthropic',id:'claude-opus',status:'deprecated'},
    {provider:'zai',id:'glm',status:'unknown'}
  ]}
  const app = createApp({assets:{index:{body:page}},snapshot,preview:false})
  const get = async path => (await app.fetch(new Request(url(path)))).text()
  const sitemap = await get('/sitemap.xml')
  const home = await get('/?lang=ko')
  assert.match(home,/<a href="[^"]*\?provider=openai&amp;lang=ko"/)
  assert.doesNotMatch(sitemap,/insights|utm_|model=|provider=zai/)
  for (const lang of languages) {
    const path='/?provider=google'+(lang==='en'?'':'&lang='+lang)
    const link=origin+path.replace('&','&amp;')
    assert.ok(sitemap.includes('<loc>'+link+'</loc>'))
    const html=await get(path+'&utm_source=tistory')
    assert.ok(html.includes('<link rel="canonical" href="'+link+'">'))
    assert.match(html,/<title>[^<]*Google/)
    assert.ok(html.includes('<h1>Google · '+(lang==='en'?'Schedule':translations.Schedule[languages.indexOf(lang)-1])+'</h1>'))
    assert.match(html,/<meta name="description" content="Google Gemini/)
    assert.match(html,/href="\/rss\/google.xml\?lang=/)
    assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).url,origin+path)
    const body=html.split('<body>')[1]
    assert.match(body,/gemini-2.5-flash-image/)
    assert.match(body,/2027-03-15/)
    assert.match(body,/href="https:\/\/aistudio.google.com\//)
    assert.doesNotMatch(body,/claude-opus/)
    if(lang==='ko') assert.match(body,/가장 이른 종료 가능일/)
  }
  const unsafe=seoHTML(page,url('/?provider=constructor'),false,[{provider:'openai',status:'scheduled',id:'<script>',date:'2030-02-02',replacement:'"><script>',source:'javascript:test'}])
  assert.doesNotMatch(unsafe,/constructor|<script>|javascript:test/)
  assert.match(unsafe,/&lt;script&gt;/)
})

test('private pages remain non-indexable and ignore unrecognized language input', async () => {
  const html = seoHTML(page, url('/?lang=%22%3E%3Cscript%3E&preview=false'),true)
  assert.match(html,/<html lang="en">/)
  assert.match(html,/noindex, nofollow/)
  assert.doesNotMatch(html,/<script>/)
  assert.match(await seoFile(url('/robots.txt'),true).text(),/Disallow: \//)
  assert.equal(seoFile(url('/sitemap.xml'),true).status,404)
  assert.equal(seoHTML('<!--STATE-->',url('/'),true),'<!--STATE-->')
})
