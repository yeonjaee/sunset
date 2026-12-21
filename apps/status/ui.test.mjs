import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const ui = source('picker.js') + '\n' + source('ui.js')
const strings = source('strings.js')
const locales = ['en', 'ko', 'ja', 'zh', 'fr']

// Load classic browser scripts against an empty schedule. Only the
// controls needed for initial rendering and language switching have state.
function page(search = '', state = {}, stored = new Map(), dark = false, fetch = undefined) {
  const media={ matches:dark, addEventListener(name,fn){ this[name]=fn } }
  const localStorage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}
  const elements = new Map()
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      value: '', setAttribute() {}, classList: { toggle() {} }, focus() {}, append(child) { this.lastChild = child },
      showModal() { this.open = true },
    })
    return elements.get(id)
  }
  element('state').textContent = JSON.stringify({ models: [], events: [], updatedAt: '2026-12-01T00:00:00Z', ...state })
  const document = { documentElement: { dataset: {} }, getElementById: element, querySelector: element, querySelectorAll: () => [],
    body:element('body'), createElement:element, addEventListener(name,fn){this[name]=fn} }
  const api = runInNewContext(strings + '\n' + ui + '\n;({translations, typeNames, labels, events, statusNotes, statusNote, dateLabels, detail, t, feedUrl, subscribe, scheduleOrder})', {
    document, fetch, location: new URL('https://sunset.example/' + search), URL, URLSearchParams,
    setInterval() {}, setTimeout() {}, clearTimeout() {}, localStorage, matchMedia: () => media,
  })
  return { ...api, document, element, media }
}

const models = ['alpha', 'beta'].map(id => ({
  key: 'openai:' + id, id, provider:'openai', platform:'OpenAI API', status:'unknown', region:'global',
}))

test('provider landing pages keep the selected schedule and feed after scripts load',()=>{
  const rows=[...models,{...models[0],id:'gemini',key:'google:gemini',provider:'google'}]
  const {element,document}=page('?provider=google&lang=ko',{models:rows})
  assert.match(document.title,/Google/)
  assert.match(element('rows').innerHTML,/gemini/)
  assert.doesNotMatch(element('rows').innerHTML,/alpha/)
  assert.match(element('link[rel="alternate"][type="application\/rss\+xml"]').href,/google.xml\?lang=ko/)
  assert.match(page('?provider=constructor',{models:rows}).element('rows').innerHTML,/alpha/)
})

test('model links use the current language, open matching subscriptions and preserve legacy details',()=>{
  const state={models:[{...models[0],page:'/models/openai/alpha'},models[1]]}
  const ui=page('?lang=ko&model=openai%3Aalpha&subscribe=1',state)
  assert.match(ui.element('rows').innerHTML,/href="\/models\/openai\/alpha\?lang=ko"/)
  assert.doesNotMatch(ui.element('rows').innerHTML,/href="[^"]*beta/)
  assert.match(ui.element('xml').href,/\/rss\/openai\/alpha.xml\?lang=ko/)
  assert.match(ui.element('download').href,/\/calendar\/openai\/alpha.ics\?lang=ko/)
  const old=page('?model=openai%3Aalpha',state)
  assert.match(old.element('dialogbody').innerHTML,/class="statusNote"/)
})

test('prioritize confirmed retirements through day seven and keep date sorting available',()=>{
  const {scheduleOrder,element}=page()
  const dates=[
    {status:'earliest',date:'2027-01-15'}, {status:'scheduled',date:'2027-01-15'},
    {status:'reroute',date:'2027-01-08'}, {status:'scheduled',date:'2027-01-14'},
    {status:'active',notBefore:'2027-01-07'}, {status:'deprecated'}
  ]
  const order=()=>[...dates].sort(scheduleOrder(new Date(2027,0,7))).map(x=>x.status)
  assert.deepEqual(order(),['scheduled','reroute','scheduled','earliest','deprecated','active'])
  element('results').onclick({target:{closest:()=>({dataset:{sort:'date'}})}})
  assert.deepEqual(order(),['reroute','scheduled','scheduled','earliest','deprecated','active'])
})

test('a minimum support date is separate from a retirement in both details and the list',()=>{
  const model={...models[0],status:'active',notBefore:'2026-10-15'}
  const {detail,element}=page('?lang=ko',{models:[model]})
  detail(model)
  const html=element('dialogbody').innerHTML
  assert.match(html,/최소 지원 기한/)
  assert.match(html,/종료일은 아직 확정되지 않았습니다/)
  assert.doesNotMatch(element('rows').innerHTML,/2026|D-\d/)
})

test('private tab refresh preserves selection, search and the last readable schedule',async()=>{
  const initial={models,events:[],mode:'live',privateSync:true,checked:new Date(Date.now()-12*3600000).toISOString()}
  const next={...initial,updatedAt:'2026-12-02T00:00:00Z',models:[...models,{...models[0],id:'alpha2',key:'openai:alpha2'}]}
  let result=next
  const {document,element}=page('',initial,new Map(),false,async()=>Response.json(result))
  assert.doesNotMatch(element('fresh').innerHTML,/Update delayed/)
  element('results').onclick({target:{id:'batch',checked:true,closest:()=>null}})
  element('search').value='alpha'
  await document.visibilitychange()
  assert.match(element('rows').innerHTML,/alpha2/)
  assert.doesNotMatch(element('rows').innerHTML,/beta/)
  assert.match(element('review').innerHTML,/2 selected/)
  result={...initial,updatedAt:'2026-12-01T00:00:00Z'}
  await document.visibilitychange()
  assert.match(element('fresh').innerHTML,/Update delayed/)
  assert.match(element('rows').innerHTML,/alpha2/)
})

test('public tabs refresh in place and preserve filters, search and selection across failures',async()=>{
  const initial={models,events:[],mode:'live',preview:false,repository:'test/sunset',privateSync:false,checked:new Date().toISOString()}
  const next={...initial,updatedAt:'2026-12-02T00:00:00Z',models:[
    ...models,{...models[0],id:'alpha2',key:'openai:alpha2'},
    {...models[0],id:'alpha3',key:'openai:alpha3',status:'active'},
    {...models[0],id:'alpha4',key:'openai:alpha4',modelType:'image'}
  ]}
  let result=Response.json(next), polls=0
  const {document,element}=page('',initial,new Map(),false,async(path,options)=>{
    assert.equal(path,'/')
    assert.equal(options.headers['X-Sunset-Refresh'],'1')
    polls++
    return result
  })
  element('results').onclick({target:{id:'batch',checked:true,closest:()=>null}})
  element('search').value='alpha'
  element('status').onchange({target:{value:'unknown'}})
  element('modelType').onchange({target:{value:'other'}})
  document.hidden=true
  await document.visibilitychange()
  assert.equal(polls,0)
  document.hidden=false
  await document.visibilitychange()
  const rows=element('rows').innerHTML
  assert.match(rows,/alpha2/)
  assert.doesNotMatch(rows,/beta|alpha3|alpha4/)
  for(result of [Response.error(), Response.json({...next,models:[{}]}), Response.json({...next,models,preview:true,privateSync:true})]){
    await document.visibilitychange()
    assert.match(element('fresh').innerHTML,/Update delayed/)
    assert.equal(element('rows').innerHTML,rows)
    assert.match(element('review').innerHTML,/2 selected/)
  }
  result=Response.json(next)
  await document.visibilitychange()
  assert.doesNotMatch(element('fresh').innerHTML,/Update delayed/)
  assert.equal(page('',{preview:false}).document.visibilitychange,undefined)
})

test('a page selection can be cleared and restored after filtering without losing any keys', () => {
  const {element} = page('', {models})
  assert.equal(element('dock').hidden, true)
  element('results').onclick({target:{id:'batch', checked:true, closest:()=>null}})
  assert.match(element('review').innerHTML, /2 selected/)
  element('search').value='alpha'
  element('search').oninput()
  element('clear').onclick()
  assert.equal(element('overview').hidden, false)
  assert.equal(element('batch').checked, false)
  element('toast').lastChild.onclick()
  assert.equal(element('batch').checked, true)
  assert.equal(element('overview').hidden, true)
  element('group').onclick()
  assert.equal(element('scope').value, 'chosen')
  assert.equal(new URL(element('download').href).searchParams.get('models'), 'openai:alpha,openai:beta')
  element('scope').value='all'
  element('scope').onchange()
  assert.equal(new URL(element('xml').href).pathname,'/rss/all.xml')
})

test('individual subscriptions show one fixed model and keep the current locale', () => {
  const {element,subscribe} = page('?lang=ko',{models})
  subscribe('openai:alpha')
  assert.doesNotMatch(element('dialogbody').innerHTML, /<select/)
  assert.match(element('dialogbody').innerHTML, /alpha/)
  assert.match(element('xml').href, /openai\/alpha\.xml\?lang=ko$/)
})

test('the Mac action is discoverable with a bundled image and hidden if unavailable', () => {
  assert.equal(page().element('mac').hidden, true)
  const {element} = page('',{macDownload:{url:'/download/Sunset.dmg',bytes:1350118,preview:true}})
  assert.equal(element('mac').hidden, false)
  element('mac').onclick()
  assert.match(element('dialogbody').innerHTML, /download="Sunset.dmg" href="\/download\/Sunset.dmg"/)
  assert.match(element('dialogbody').innerHTML, /not been notarized/)
})

test('public Mac downloads show the localized warning and installation guide before the release link',()=>{
  const repository='yeonjaee/sunset'
  const url='https://github.com/'+repository+'/releases/latest'
  for(const lang of locales){
    const {element,t}=page('?lang='+lang,{repository,preview:false,macDownload:{url,preview:false}})
    element('mac').onclick()
    const html=element('dialogbody').innerHTML
    const warning=t('This release has not been notarized by Apple. macOS may block it from opening.')
    assert.ok(html.replace(/\s/g,'').includes(warning.replace(/\s/g,'')),lang)
    const guide=html.indexOf('href="https://github.com/'+repository+'/blob/main/apps/macos/README.md">'+t('Installation guide')+'</a>')
    assert.ok(guide>0 && guide<html.indexOf('class="macActions"'),lang)
    assert.ok(html.includes('href="'+url+'">'+t('View releases')+'</a>'),lang)
    assert.doesNotMatch(html,/\/download\/Sunset\.dmg/)
  }
})

test('web-only launches omit Mac calls to action and private hints in every language',()=>{
  for(const lang of locales){
    const {element,subscribe,t}=page('?lang='+lang,{preview:false,repository:'test/sunset'})
    assert.equal(element('mac').hidden,true)
    assert.ok(!element('mac').innerHTML)
    assert.ok(element('foot').innerHTML.includes(t('Official sources')))
    assert.doesNotMatch(element('foot').innerHTML,/macFooter/)
    subscribe()
    assert.ok(!element('scopeHint').textContent.includes(t('Private links require sign-in. External apps cannot refresh them.')))
  }
})

test('every static UI phrase, status and event has four complete translations', () => {
  const { translations, typeNames, labels, events, statusNotes, dateLabels } = page()
  const keys = new Set([...ui.matchAll(/\bt\(\s*(['"])(.*?)\1\s*\)/g)].map(match => match[2]))
  for (const key of [...Object.values(typeNames), ...Object.values(statusNotes), ...Object.values(dateLabels), ...Object.values(labels), ...Object.values(events), 'Global', 'Beijing and Singapore', 'US East']) keys.add(key)
  for (const key of keys) {
    assert.equal(translations[key]?.length, locales.length - 1, key)
    for (const text of translations[key]) assert.ok(text.trim(), key)
  }
})

test('English is the default, and each language updates the page and subscription links', () => {
  const { element, document, feedUrl, t } = page()
  assert.equal(document.documentElement.lang, 'en')
  assert.equal(new URL(feedUrl('all')).searchParams.get('lang'), 'en')
  for (const lang of locales) {
    element('lang').onchange({ target: { value: lang } })
    assert.equal(document.documentElement.lang, lang === 'zh' ? 'zh-Hans' : lang)
    assert.equal(element('models').textContent, t('Schedule'))
    assert.equal(document.title, 'Sunset · ' + t('AI Model Deprecation and Shutdown Calendar'))
    assert.equal(element('intro').textContent, t('Track API deprecations, shutdown dates and replacement models.'))
    assert.equal(element('link[rel="alternate"][type="application/rss+xml"]').href, feedUrl('all'))
    assert.equal(element('link[rel="alternate"]').href, undefined)
    for (const ics of [false, true]) {
      assert.equal(new URL(feedUrl('openai', ics)).searchParams.get('lang'), lang)
      const single = new URL(feedUrl(['openai:alpha'], ics))
      assert.equal(single.pathname, ics ? '/calendar/openai/alpha.ics' : '/rss/openai/alpha.xml')
      assert.equal(single.searchParams.get('lang'), lang)
      const group = new URL(feedUrl(['openai:alpha', 'google:beta'], ics))
      assert.equal(group.searchParams.get('models'), 'google:beta,openai:alpha')
      assert.equal(group.searchParams.get('lang'), lang)
    }
  }
})

test('a shared feed link restores the intended language', () => {
  for (const [lang, active] of Object.entries({ en: 'Active', ko: '지원 중', ja: '提供中', zh: '服务中', fr: 'En service' })) {
    assert.equal(page('?lang=' + lang).t('Active'), active)
  }
})

test('default theme tracks the OS live, and explicit choices persist until system is restored', () => {
  const saved=new Map()
  const {document,media,element}=page('',{},saved,true)
  const appearance=()=>document.documentElement.dataset.theme
  const choose=value=>element('theme').onchange({target:{value}})
  assert.equal(appearance(),'dark')
  media.matches=false
  media.change()
  assert.equal(appearance(),'light')
  choose('dark')
  media.change()
  assert.equal(appearance(),'dark')
  assert.equal(page('',{},saved).document.documentElement.dataset.theme,'dark')
  choose('light')
  media.matches=true
  media.change()
  assert.equal(appearance(),'light')
  choose('system')
  assert.equal(appearance(),'dark')
  assert.equal(page('',{},saved).element('theme').value,'system')
})

test('model types combine with status and search across both views and reset independently of selections', () => {
  const state = {
    models:[{...models[0],modelType:'image'}, {...models[1],modelType:'video'}, {...models[1],id:'old',key:'openai:old'}],
    events:models.map(m=>({key:m.key,status:m.status,publishedAt:'2026-12-01T12:00:00Z',type:'notice'}))
  }
  const {element}=page('',state)
  const filter=(id,value)=>element(id).onchange({target:{value}})
  filter('modelType','image')
  assert.match(element('rows').innerHTML,/OpenAI · Image/)
  assert.doesNotMatch(element('rows').innerHTML,/beta/)
  element('results').onclick({target:{id:'batch',checked:true,closest:()=>null}})
  element('changes').onclick()
  assert.match(element('rows').innerHTML,/Notice/)
  assert.doesNotMatch(element('rows').innerHTML,/beta/)
  filter('status','scheduled')
  assert.match(element('rows').innerHTML,/No matching/)
  filter('status','unknown')
  element('search').value='beta'
  element('search').oninput()
  assert.match(element('rows').innerHTML,/No matching/)
  element('resetFilters').onclick()
  assert.match(element('rows').innerHTML,/beta/)
  assert.equal(element('resetFilters').disabled,true)
  assert.match(element('review').innerHTML,/1 selected/)
  element('models').onclick()
  filter('modelType','other')
  assert.match(element('rows').innerHTML,/OpenAI · Other/)
  assert.doesNotMatch(element('rows').innerHTML,/alpha|beta/)
})

test('all catalog types are available in every language and in multi-term searches', () => {
  const {models}=JSON.parse(source('../../data/sunset.json'))
  const {typeNames}=page()
  assert.deepEqual(new Set(models.map(m=>m.modelType)),new Set(Object.keys(typeNames)))
  for(const lang of locales){
    const {element,t}=page('?lang='+lang,{models})
    for(const [value,phrase] of Object.entries(typeNames)){
      element('modelType').onchange({target:{value}})
      assert.equal(element('modelType').title,t('Model type')+' · '+t(phrase))
      assert.match(element('matches').innerHTML,new RegExp('>'+models.filter(m=>m.modelType===value).length+'<'))
    }
    element('resetFilters').onclick()
    element('search').value='OpenAI '+t('Image')
    element('search').oninput()
    assert.match(element('rows').innerHTML,/OpenAI · /)
  }
})

test('status guide, filter explanations and details agree in all five languages', () => {
  for(const lang of locales) {
    const {element,labels,statusNotes,statusNote,dateLabels,t,detail}=page('?lang='+lang,{models})
    assert.deepEqual(Object.keys(statusNotes).sort(),Object.keys(labels).sort())
    assert.match(element('.head').innerHTML,/id="statusGuide"/)
    element('statusGuide').onclick()
    const guide=element('dialogbody').innerHTML
    assert.ok(guide.includes(t('Status guide')))
    for(const key of Object.keys(labels)){
      const note=statusNote(key)
      assert.equal(note.replace(/\s/g,''),t(statusNotes[key]).replace(/\s/g,''))
      if(key==='active')assert.ok(note.includes('\n'))
      assert.ok(guide.includes(t(labels[key])))
      assert.ok(guide.includes(note))
      assert.ok(lang==='en'||t(statusNotes[key])!==statusNotes[key])
      detail({...models[0],status:key,date:dateLabels[key]?'2027-03-12':null})
      const info=element('dialogbody').innerHTML
      assert.ok(info.includes(note))
      if(dateLabels[key])assert.ok(info.includes(t(dateLabels[key])))
    }
    element('changes').onclick()
    element('statusGuide').onclick()
    assert.notEqual(element('dialogbody').innerHTML,guide)
    detail({...models[0],type:'notice',status:'reroute',publishedAt:'2026-12-01T00:00:00Z'})
    assert.ok(element('dialogbody').innerHTML.includes(t('Notice')))
    assert.ok(element('dialogbody').innerHTML.includes(t('Auto-routing')))
  }
})

test('private subscriptions and sponsorship give separate guidance in every language', () => {
  const sponsorURL='https://github.com/sponsors/yeonjaee'
  for(const lang of locales){
    const {element,subscribe,t}=page('?lang='+lang,{preview:true,sponsorURL})
    subscribe()
    const hint=element('scopeHint').textContent
    assert.ok(hint.includes('\n'))
    assert.ok(!hint.includes(t('Use the URL to receive updates. Downloaded files are snapshots.')))
    element('sponsor').onclick()
    const support=element('dialogbody').innerHTML
    assert.ok(support.includes(sponsorURL))
    assert.ok(support.includes(t('Suggest a correction')))
    assert.ok(!support.includes(element('intro').textContent))
  }
})

test('GitHub opens the Sunset repository without enabling remote data and honors project overrides', () => {
  const {element}=page('?lang=ko',{preview:true})
  assert.equal(element('github').href,'https://github.com/yeonjaee/sunset')
  assert.equal(element('github').title,'GitHub 저장소 · yeonjaee/sunset')
  const project=page('',{repository:'example/sunset'}).element('github')
  assert.equal(project.href,'https://github.com/example/sunset')
  assert.match(project.title,/repository/)
  const html=source('index.html')
  const header=html.split('</header>')[0]
  assert.ok(header.includes('id="lang"') && header.includes('id="github"'))
  assert.ok(!header.includes('id="theme"'))
  assert.ok(html.split('<footer>')[1].includes('id="theme"'))
})

test('source and licensing notices stay accessible in every language and follow the deployed revision', () => {
  const sourceRevision='a'.repeat(40)
  for(const lang of locales) {
    const {element,t}=page('?lang='+lang,{repository:'example/sunset',sourceRevision})
    const link='href="https://github.com/example/sunset/tree/'+sourceRevision+'">'+t('Source code')+'</a>'
    assert.ok(element('foot').innerHTML.includes(link))
    assert.ok(element('foot').innerHTML.includes(t('Licenses')))
    element('licenses').onclick()
    const dialog=element('dialogbody').innerHTML
    assert.ok(dialog.includes(link))
    assert.ok(dialog.includes('Copyright © 2026 Sunset contributors'))
    assert.ok(dialog.includes(t('You may modify and redistribute Sunset under the AGPL v3.')))
    assert.ok(dialog.includes(t('This software comes without any warranty.')))
    assert.match(dialog,/href="\/LICENSE">AGPL-3\.0-only<\/a>/)
    for(const path of ['/NOTICE','/assets/Lobe-LICENSE','/assets/Octicons-LICENSE']) {
      assert.ok(dialog.includes('href="'+path+'"'))
    }
  }
  const {element}=page('?sourceRevision=evil',{preview:true})
  assert.ok(element('foot').innerHTML.includes('href="https://github.com/yeonjaee/sunset">Source code</a>'))
})
