'use strict'
const $ = id => document.getElementById(id)
const data = JSON.parse($('state').textContent)
const dictionary = new Map(data.models.map(model=>[model.key,model]))
// OpenRouter, share of text requests by model author, week of 2026-11-30.
const providers = {deepseek:'DeepSeek',openai:'OpenAI',google:'Google',zai:'Z.ai',anthropic:'Anthropic',qwen:'Qwen'}
const shares = {deepseek:.306,openai:.214,google:.176,zai:.073,anthropic:.065,qwen:.046}
const topProviders = Object.keys(shares).sort((a,b)=>shares[b]-shares[a]).slice(0,5)
const logos = {deepseek:'deepseek-color',openai:'openai',google:'gemini-color',zai:'zai',anthropic:'claude-color',qwen:'qwen-color'}
const paths = {
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v5m0-9v.3',
  check:'m5 12 4 4L19 6',reset:'M4 11a8 8 0 1 1 2 6M4 4v7h7',
  screen:'M3 4h18v13H3zM12 17v3m-4 0h8',
  layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  text:'M4 8V5h16v3m-8-3v14m-4 0h8',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-4 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  video:'M3 5h13v14H3zM16 10l6-3v10l-6-3',
  tts:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  stt:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 1 0 14 0M12 18v4',
  embedding:'M5 6h.1M12 6h.1M19 6h.1M5 12h.1M12 12h.1M19 12h.1M5 18h.1M12 18h.1M19 18h.1',
  audio:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  multimodal:'M3 3h8v8H3zM15 4h6M15 9h6M3 15h6M3 20h6M21 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  moderation:'m12 3 8 3v6c0 4-5 8-8 9-3-1-8-5-8-9V6zM9 12l2 2 4-5',
  rerank:'M3 6h10M3 12h7M3 18h4M17 5v14m-4-4 4 4 4-4',
  other:'M4 12h1m6 0h1m6 0h1',
  heart:'M20.8 4.8c-2.1-2.1-5.5-2.1-7.6 0L12 6l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.6a5.4 5.4 0 0 0 0-7.6Z',
  search:'M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2C6.5 8 6.5 16 12 22 17.5 16 17.5 8 12 2',
  moon:'M21 13a9.3 9.3 0 1 1-10-10 8 8 0 0 0 10 10Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  rss:'M4 4c8.84 0 16 7.16 16 16M4 11a9 9 0 0 1 9 9M6 19a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  more:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',prev:'m15 6-6 6 6 6',close:'m6 6 12 12M18 6 6 18',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
  copy:'M8 10q0-2 2-2h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2zM15 4q0-1-2-1H5Q3 3 3 5v8q0 2 1 2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  slack:'M9 4v7M4 15h7m4 5v-7m5-4h-7M4 9h1m14 6h1M9 19v1M15 4v1',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  asc:'M12 20V4M5 11l7-7 7 7',desc:'M12 4v16M5 13l7 7 7-7',sort:'M8 4v16M4 8l4-4 4 4m4 12V4m-4 12 4 4 4-4'
}
const icon = k=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${k==='slack'?4:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const logo = p=>`<img class="provider ${p}" alt="" src="/assets/${logos[p]}.svg">`
const esc = value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const read = (k,initial)=>{try{return JSON.parse(localStorage.getItem('sunset.'+k)??'null')??initial}catch{return initial}}
const write = (k,v)=>{try{localStorage.setItem('sunset.'+k,JSON.stringify(v))}catch{}}
const languages = ['en','ko','ja','zh','fr']
const languageCode = value=>String(value).toLowerCase().split('-')[0]
const urlLang=languageCode(new URLSearchParams(location.search).get('lang'))
const saved=read('lang','en')
let lang=languages.includes(urlLang)?urlLang:languages.includes(saved)?saved:'en'
const systemTheme=matchMedia('(prefers-color-scheme: dark)')
const preference=read('theme','system')
let theme=['dark','light'].includes(preference)?preference:'system'
function applyTheme(){
  document.documentElement.dataset.theme=theme==='system'?(systemTheme.matches?'dark':'light'):theme
}
systemTheme.addEventListener('change',applyTheme)
applyTheme()
const languageNames={en:'English',ko:'한국어',ja:'日本語',zh:'简体中文',fr:'Français'}
const typeNames={
  text:'Text',image:'Image',video:'Video',tts:'Text to speech (TTS)',stt:'Speech to text (STT)',
  embedding:'Embedding',audio:'Audio',multimodal:'Multimodal',moderation:'Moderation',rerank:'Reranking',other:'Other'
}
const typeOf=m=>Object.hasOwn(typeNames,m.modelType)?m.modelType:'other'
const typeLabel=key=>['tts','stt'].includes(key)?key.toUpperCase():t(typeNames[key])
const t = key=>lang==='en'?key:translations[key]?.[languages.indexOf(lang)-1]??key
const labels = {
  active:'Active',scheduled:'Confirmed',earliest:'Earliest date',reroute:'Auto-routing',
  retired:'Retired',deprecated:'Deprecated',unknown:'Unannounced',restricted:'Restricted',cancelled:'Cancelled'
}
const statusNotes={
  scheduled:'The provider has set a retirement date. Switch to a replacement before this date.',
  earliest:'The model may retire on this date or later. The exact date is still open.',
  deprecated:'The provider is phasing out the model but has not set a retirement date.',
  retired:'The provider confirms that this model is no longer available.',
  reroute:'Requests are redirected to another model. The date, if shown, marks the switch.',
  restricted:'New access is limited. Eligibility may depend on prior use.',
  active:'Support may continue past the minimum date. No retirement date is confirmed.',
  unknown:'The available sources do not confirm the current support status or a retirement date.',
  cancelled:'The provider withdrew the retirement notice. The previous date no longer applies.',
}
const dateLabels={scheduled:'Retirement date',retired:'Retirement date',earliest:'Earliest retirement',reroute:'Routing change',restricted:'Access restrictions from'}
// Break only explanatory copy, never model names, URLs or control labels.
const lines=text=>text.replace(/([.?!]) +(?=\S)|([。！？])(?=\S)/gu,'$1$2\n')
const statusNote=k=>lines(t(statusNotes[k]||statusNotes.unknown))
function showGuide(){
  const hint=historyView?t('Each event shows what changed. Open a model to see its status at the time of the event.'):
    t('Only confirmed retirement dates show a countdown. A dash means no date is available.')
  const rows=Object.keys(statusNotes).map(k=>`<li>${badge(k)}<span>${statusNote(k)}</span></li>`).join('')
  modal(t('Status guide'),`<div class="statusGuide"><p>${lines(hint)}</p><ul>${rows}</ul></div>`)
}
const events = {notice:'Notice',change:'Changed',cancel:'Cancelled',replacement:'Replacement',retired:'Retired',d30:'30 days left',d7:'7 days left',d1:'1 day left'}
const label = k=>t(labels[k]||events[k]||labels.unknown)
const region = key=>t(({global:'Global','cn-sg':'Beijing and Singapore','us-east':'US East'})[key]||key)
const badge = (k,event,tooltip='')=>`<span class="badge ${esc(k)}"${tooltip?` title="${esc(tooltip)}"`:''}>${label(event||k)}</span>`
const dateText = date => date ? new Date(date+'T00:00Z').toLocaleDateString(lang,{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'}) : '—'
const stamp = value=>new Date(value).toLocaleString(lang,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
// Date-only notices use the viewer's calendar day, just like the native app.
const localDay = date=>[date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
const today = ()=>localDay(new Date())
const eventDay = m=>m.dateTime?localDay(new Date(m.dateTime)):m.date
function due(m){
  if(m.status!=='scheduled'||!m.date)return ''
  if(m.dateTime && Date.parse(m.dateTime)<=Date.now())return ''
  const days=(Date.parse(eventDay(m))-Date.parse(today()))/86400000
  return days>=0?`<b>${days===0?t('Today'):(lang==='fr'?'J-':'D-')+days}</b>`:''
}
const source=m=>/^https:\/\//.test(m.source)?esc(m.source.replace(/\.md$/,'')):'#'
const selected=new Set(read('selected',[]).filter(key=>dictionary.has(key)))
const requestedProvider=new URLSearchParams(location.search).get('provider')
let provider=Object.hasOwn(providers,requestedProvider)?requestedProvider:'all'
let status='all', modelType='all', historyView=false, sort='priority', reverse=false, page=1
const pageSize=15
let historyItems=data.events.map(event=>({...dictionary.get(event.key),...event}))
function freshness(){
  const limit=(data.privateSync?15:3)*3600000
  const stale=data.mode==='offline'||data.mode==='live'&&(!data.checked||Date.now()-Date.parse(data.checked)>limit)
  $('fresh').innerHTML=icon('clock')+(data.checked?t('Last checked'):t('Snapshot'))+` <time>${stamp(data.checked||data.updatedAt)}</time>`+(stale?` · <b>${t('Update delayed')}</b>`:'')
}
let refreshing=false
async function refreshSchedule(){
  if(refreshing||document.hidden)return
  refreshing=true
  try {
    const etag='"'+[data.updatedAt,data.checked,data.mode].join('/')+'"'
    const response=await fetch('/',{cache:'no-store',redirect:'error',headers:{'X-Sunset-Refresh':'1','If-None-Match':etag}})
    if(response.status===304)return
    if(!response.ok)throw new Error('Unavailable')
    const next=await response.json()
    if(next.preview!==data.preview||next.privateSync!==data.privateSync||next.repository!==data.repository||
      !Array.isArray(next.models)||!next.models.length||!Array.isArray(next.events)||
      next.models.some(m=>!m?.key||!m.id)||next.events.some(e=>!e?.key||!e.publishedAt)||
      !(Date.parse(next.updatedAt)>=Date.parse(data.updatedAt)))throw new Error('Invalid refresh')
    const {models,events,updatedAt,mode,checked}=next
    Object.assign(data,{models,events,updatedAt,mode,checked})
    dictionary.clear()
    for(const model of data.models)dictionary.set(model.key,model)
    for(const key of selected)if(!dictionary.has(key))selected.delete(key)
    historyItems=data.events.map(event=>({...dictionary.get(event.key),...event}))
    draw(false)
  } catch {
    data.mode='offline'
  } finally {
    refreshing=false
    freshness()
  }
}
function scheduleOrder(now=new Date()) {
  const start=localDay(now)
  const week=Date.parse(start)+7*86400000
  function rank(m,day) {
    if(m.status==='retired'||m.status==='cancelled')return 6
    if(!day)return ['deprecated','restricted'].includes(m.status)?2:m.status==='active'?3:4
    if(day<start||(m.dateTime&&Date.parse(m.dateTime)<=now.getTime()))return 5
    return sort==='priority'&&m.status==='scheduled'&&Date.parse(day)<=week?0:1
  }
  return (a,b)=>{
    const first=eventDay(a)||'',second=eventDay(b)||''
    const group=rank(a,first)
    return group-rank(b,second) || Number(!first)-Number(!second) ||
      (group<2?first.localeCompare(second):second.localeCompare(first)) ||
      (group<2?Number(b.status==='scheduled')-Number(a.status==='scheduled'):0)
  }
}
function ordering(){
  const compare=sort==='id'?(a,b)=>a.id.localeCompare(b.id):historyView?
    (a,b)=>b.publishedAt.localeCompare(a.publishedAt)||(b.announced||b.date||'').localeCompare(a.announced||a.date||''):
    scheduleOrder()
  return (a,b)=>(compare(a,b)||a.key.localeCompare(b.key))*(reverse?-1:1)
}
function filters(){
  picker('modelType',t('Model type'),modelType,[
    {value:'all',label:t('All types'),icon:icon('layers')},
    ...Object.entries(typeNames).map(([value,name])=>({value,label:t(name),short:typeLabel(value),icon:icon(value)}))
  ])
  picker('status',t('Filter by status'),status,[
    {value:'all',label:t('All statuses'),icon:icon('filter')},
    ...Object.keys(labels).map(value=>({value,label:label(value),description:statusNote(value),icon:`<i class="swatch ${value}"></i>`}))
  ])
  $('resetFilters').innerHTML=icon('reset')
  $('resetFilters').title=t('Reset filters')
  $('resetFilters').setAttribute('aria-label',t('Reset filters'))
}
function resetFilters(){
  status=modelType='all'
  $('search').value=''
  chooseProvider('all',false)
  $('search').focus({preventScroll:true})
}
function tools(){
  document.documentElement.lang=lang==='zh'?'zh-Hans':lang
  document.querySelector('link[rel="alternate"][type="application/rss+xml"]').href=feedUrl(provider)
  for(const link of document.querySelectorAll('#schedules a')){
    const url=new URL(link.href)
    if(lang==='en')url.searchParams.delete('lang')
    else url.searchParams.set('lang',lang)
    link.href=url.href
    const key=url.searchParams.get('provider')||'all'
    link.setAttribute('aria-current',key===provider?'page':'false')
    if(key==='all')link.textContent=t('All models')
  }
  picker('lang',t('Language'),lang,languages.map(code=>({
    value:code,label:languageNames[code],short:code.toUpperCase(),icon:icon('globe'),optionIcon:'',lang:code
  })),true)
  picker('theme',t('Appearance'),theme,[
    {value:'system',label:t('System'),icon:icon('screen'),short:''},
    {value:'light',label:t('Light mode'),icon:icon('sun'),short:''},
    {value:'dark',label:t('Dark mode'),icon:icon('moon'),short:''}
  ],true)
  $('mac').hidden=!data.macDownload
  if(data.macDownload)$('mac').innerHTML=icon('download')+t('Download for Mac')+'<span>DMG</span>'
  $('review').title=t('Selected models')
  $('clear').innerHTML=`<span>${t('Clear')}</span>`
  $('clear').setAttribute('aria-label',t('Clear selection'))
  $('clear').title=t('Clear selection')
  $('group').innerHTML=icon('rss')+t('Subscribe')
  $('sponsor').innerHTML=icon('heart')+`<span>${t('Sponsor')}</span>`
  $('sponsor').setAttribute('aria-label',t('Support Sunset'))
  $('subscribe').innerHTML=icon('rss')+t('Subscribe')
  $('models').textContent=t('Schedule')
  $('changes').textContent=t('Changes')
  for(const id of ['models','changes']) $(id).classList.toggle('current',historyView===(id==='changes'))
  const title=historyView?t('Change history'):t('AI Model Deprecation and Shutdown Calendar')
  const prefix=provider==='all'?'':providers[provider]+' · '
  document.querySelector('h1').textContent=prefix+(historyView?title:prefix?t('Schedule'):t('Never miss a model sunset.'))
  document.title=prefix?prefix+title+' | Sunset':'Sunset · '+title
  $('intro').textContent=historyView?t('Review notices, revisions and reminders.'):t('Track API deprecations, shutdown dates and replacement models.')
  freshness()
  $('providers').innerHTML=['all',...topProviders].map(p=>{
    const name=p==='all'?t('All'):providers[p]
    return `<button data-provider="${p}" aria-label="${name}" title="${name}" aria-pressed="${p===provider}">${p==='all'?name:logo(p)+'<span>'+name+'</span>'}</button>`
  }).join('')
  const extra=provider!=='all'&&!topProviders.includes(provider)
  $('moreProviders').innerHTML=(extra?logo(provider)+'<span>'+providers[provider]+'</span>':t('More'))+icon('down')
  $('moreProviders').setAttribute('aria-pressed',extra)
  $('moreProviders').setAttribute('aria-label',extra?providers[provider]:t('More'))
  $('moreProviders').title=t('Model providers')
  $('glass').innerHTML=icon('search')
  $('search').placeholder=t('Search model or ID')
  $('search').setAttribute('aria-label',$('search').placeholder)
  filters()
  const github=$('github')
  const destination=data.repository||'yeonjaee/sunset'
  github.href='https://github.com/'+destination
  github.title=t('GitHub repository')+' · '+destination
  github.setAttribute('aria-label',github.title)
  github.hidden=false
  const sourceURL=github.href+(data.sourceRevision?'/tree/'+data.sourceRevision:'')
  const sourceLink=`<a target="_blank" rel="noopener noreferrer" href="${esc(sourceURL)}">${t('Source code')}</a>`
  $('foot').innerHTML=(data.preview?t('Private preview'):t('Official sources'))+(data.macDownload?`<button id="macFooter">${t('Download for Mac')}</button>`:'')+`
    <button id="support">${icon('heart')}${t('Support Sunset')}</button>
    ${sourceLink}
    <button id="licenses" aria-haspopup="dialog">${t('Licenses')}</button>`
  $('licenses').onclick=()=>modal(t('Licenses'),`
    <strong>Sunset</strong>
    <p>Copyright © 2026 Sunset contributors</p>
    <p>${t('You may modify and redistribute Sunset under the AGPL v3.')}<br>${t('This software comes without any warranty.')}</p>
    <p><a href="/LICENSE">AGPL-3.0-only</a> · ${sourceLink} · <a href="/NOTICE">${t('Notices')}</a></p>
    <h3>${t('Icon licenses')}</h3>
    <p><a href="/assets/Lobe-LICENSE">LobeHub (MIT)</a> · <a href="/assets/Octicons-LICENSE">Octicons (MIT)</a></p>`)
  $('support').onclick=support
  if(data.macDownload)$('macFooter').onclick=macDownload
}
let visible=[]
function draw(reset=true){
  if(reset)page=1
  const term=$('search').value.trim().toLowerCase()
  const words=term.split(/\s+/)
  $('resetFilters').disabled=!term && provider==='all' && status==='all' && modelType==='all'
  const list=(historyView?historyItems:data.models).filter(m=>{
    if(provider!=='all'&&m.provider!==provider)return false
    if(status!=='all'&&m.status!==status)return false
    const type=typeOf(m)
    if(modelType!=='all'&&type!==modelType)return false
    if(!term)return true
    const fields=[m.key,m.id,m.platform,m.region,m.replacement,providers[m.provider],region(m.region),type,t(typeNames[type])]
    const text=fields.join(' ').toLowerCase()
    return words.every(word=>text.includes(word))
  }).sort(ordering())
  const total=Math.max(1,Math.ceil(list.length/pageSize))
  page=Math.min(total,Math.max(1,page))
  visible=list.slice((page-1)*pageSize,page*pageSize)
  $('matches').innerHTML=(historyView?t('Changes'):t('Models'))+` <span>${list.length.toLocaleString(lang)}</span>`
  const sortBtn=(key,text,cls='')=>`<button class="${cls}" data-sort="${key}">${text}${icon(sort===key?((historyView&&key==='date')!==reverse?'desc':'asc'):'sort')}</button>`
  document.querySelector('.head').innerHTML=`<input type="checkbox" id="batch" title="${t('Select page')}" aria-label="${t('Select page')}">${sortBtn('id',t('Model'),'mobile')}<button id="statusGuide" aria-haspopup="dialog" aria-label="${t('Status guide')}" title="${t('Status guide')}">${historyView?t('Event'):t('Status')}${icon('info')}</button>${sortBtn('date',historyView?t('Published'):t('Event date'))}<span class="replacement">${historyView?t('Event date'):t('Replacement')}</span><span>${t('Feed')}</span>`
  $('statusGuide').onclick=showGuide
  $('rows').innerHTML=visible.map((m,i)=>{
    const replacement=historyView?dateText(eventDay(m)):m.replacement||'—'
    const name=esc(m.id)
    const title=!historyView && m.page?.startsWith('/models/')
      ? `<a href="${esc(m.page)}${lang==='en'?'':'?lang='+lang}" title="${name}">${name}</a>`
      : `<button title="${name}">${name}</button>`
    return `<div class="grid item" data-i="${i}"><input type="checkbox" aria-label="${name} ${t('select')}"><div class="name">${logo(m.provider)}<div>${title}<small class="truncate">${providers[m.provider]} · ${typeLabel(typeOf(m))}${m.region!=='global'?' · '+esc(region(m.region)):''}</small></div></div>
      ${badge(m.status,m.type,historyView?label(m.status):statusNote(m.status))}<div class="date">${dateText(historyView?localDay(new Date(m.publishedAt)):eventDay(m))}${historyView?'':due(m)}</div>
      <div class="replacement truncate" title="${esc(replacement)}">${esc(replacement)}</div>
      <div class="actions"><button class="rss" title="${t('Copy RSS URL')}" aria-label="${t('Copy RSS URL')} · ${name}">${icon('rss')}RSS</button>${icon('more')}</div></div>`
  }).join('')||`<div class="empty">${t('No matching models.')}<button id="reset">${t('Reset filters')}</button></div>`
  const first=Math.max(1,Math.min(page-2,total-4))
  $('pages').innerHTML=`<small>${list.length?((page-1)*pageSize+1)+'–'+Math.min(page*pageSize,list.length):0} / ${list.length}</small>
    <button class="square" data-page="${page-1}" aria-label="${t('Previous')}" ${page===1?'disabled':''}>${icon('prev')}</button>`+
    Array.from({length:Math.min(5,total)},(_,i)=>`<button data-page="${first+i}" class="square ${first+i===page?'current':''}">${first+i}</button>`).join('')+
    `<button class="square" data-page="${page+1}" aria-label="${t('Next')}" ${page===total?'disabled':''}>${icon('more')}</button>`
  updateSelection()
}
function updateSelection(){
  write('selected',[...selected])
  const count=visible.filter(m=>selected.has(m.key)).length
  $('batch').disabled=!visible.length
  $('batch').checked=!!count&&count===visible.length
  $('batch').indeterminate=count>0&&count<visible.length
  document.querySelectorAll('.item').forEach((row,i)=>{
    const on=selected.has(visible[i].key)
    row.classList.toggle('selected',on)
    row.querySelector('input').checked=on
  })
  $('overview').hidden=!!selected.size
  $('dock').hidden=!selected.size
  $('review').innerHTML=`<strong aria-live="polite">${selected.size===1?t('1 selected'):selected.size+t(' selected')}</strong>${icon('down')}`
}
function reviewSelection(){
  const keys=[...selected]
  const entries=keys.map((key,i)=>{
    const m=dictionary.get(key)
    const suffix=m.region==='global'?'':' · '+esc(region(m.region))
    return `<li>${logo(m.provider)}<div><strong>${esc(m.id)}</strong><small>${providers[m.provider]} · ${typeLabel(typeOf(m))}${suffix}</small></div>
      <button class="square" data-remove="${i}" aria-label="${t('Remove')} ${esc(m.id)}" title="${t('Remove')}">${icon('close')}</button></li>`
  })
  modal(t('Selected models'),`<ul class="reviewList" id="chosenList">${entries.join('')}</ul>
    <div class="actions"><strong id="remaining"></strong><button class="primary" id="confirmGroup">${icon('rss')}${t('Subscribe')}</button></div>`)
  const list=$('chosenList')
  const showCount=()=>{$('remaining').textContent=selected.size===1?t('1 selected'):selected.size+t(' selected')}
  showCount()
  list.onclick=e=>{
    const target=e.target.closest('[data-remove]')
    if(!target)return
    const row=target.closest('li')
    const next=row.nextElementSibling||row.previousElementSibling
    selected.delete(keys[Number(target.dataset.remove)])
    row.remove()
    updateSelection()
    showCount()
    if(next)next.querySelector('button').focus()
    else{
      $('modal').close()
      $('batch').focus({preventScroll:true})
    }
  }
  $('confirmGroup').onclick=()=>subscribe()
}
function clearSelection(){
  const previous=[...selected]
  selected.clear()
  updateSelection()
  $('batch').focus({preventScroll:true})
  toast(t('Selection cleared'),()=>{
    previous.forEach(key=>selected.add(key))
    updateSelection()
    $('review').focus({preventScroll:true})
  })
}
function macDownload(){
  const image=data.macDownload
  if(!image)return
  const size=image.bytes?' · '+new Intl.NumberFormat(lang,{maximumFractionDigits:1}).format(image.bytes/1000000)+' MB':''
  const link=image.preview?`<a class="btn" download="Sunset.dmg" href="${esc(image.url)}">${icon('download')}${t('Download DMG')}</a>`:
    `<a class="btn" target="_blank" rel="noopener" href="${esc(image.url)}">${t('View releases')}</a>`
  modal(t('Sunset for Mac'),`<div class="macInfo">
      <img alt="" src="/assets/sunset.svg" width="36">
      <div><strong>macOS 13+ · DMG${size}</strong><small>${t('Apple silicon and Intel')}</small></div>
    </div>
    <p>${t('Open the disk image and drag Sunset to Applications.')}</p>
    <div class="note">${image.preview?lines(t('This preview has not been notarized by Apple. macOS may block it from opening.')):
      `${lines(t('This release has not been notarized by Apple. macOS may block it from opening.'))}
      <a target="_blank" rel="noopener" href="${esc($('github').href)}/blob/main/apps/macos/README.md">${t('Installation guide')}</a>`}</div>
    <div class="macActions">${link}</div>
    ${image.sha256?`<details><summary>SHA-256</summary><code>${esc(image.sha256)}</code></details>`:''}`)
}
function setView(changes){
  historyView=changes
  reverse=false
  sort=changes?'date':'priority'
  tools()
  draw()
}
function feedUrl(scope,ics=false){
  const keys=Array.isArray(scope)?[...scope].sort():[]
  const part=keys.length===1?keys[0].split(':').map(encodeURIComponent).join('/'):keys.length?'feed':scope
  const url=new URL(ics?`/calendar/${part}.ics`:`/rss/${part}.xml`,location.origin)
  if(keys.length>1)url.searchParams.set('models',keys.join(','))
  url.searchParams.set('lang',lang)
  return url.href
}
let hideToast
function toast(text,undo) {
  const el=$('toast')
  ;($('modal').open?$('modal'):document.body).append(el)
  el.hidden=false
  el.textContent=text
  clearTimeout(hideToast)
  if(undo){
    const button=document.createElement('button')
    button.textContent=t('Undo')
    button.onclick=()=>{el.hidden=true;undo()}
    el.append(button)
  }
  hideToast=setTimeout(()=>{el.hidden=true},undo?6500:2400)
}
async function copy(text,isLink=true){
  try{
    await navigator.clipboard.writeText(text)
    toast(isLink&&data.preview?lines(t('Copied. Private links require access.')):t('Copied.'))
  } catch {
    modal(t('Copy manually'),`<textarea id="copyText" readonly rows="5" class="fallback">${esc(text)}</textarea>`)
    $('copyText').select()
  }
}
function modal(title,body) {
  $('dialogbody').innerHTML=`<div class="modalTop"><h2 id="dialogTitle">${title}</h2><button class="square" id="close" aria-label="${t('Close')}">${icon('close')}</button></div>`+body
  if(!$('modal').open)$('modal').showModal()
  else $('close').focus({preventScroll:true})
  $('close').onclick=()=>$('modal').close()
  $('modal').scrollTop=0
}
function detail(m){
  const row=(title,value)=>value?`<div><dt>${title}</dt><dd>${esc(value)}</dd></div>`:''
  const historyRow=m.type?row(t('Published'),stamp(m.publishedAt))+row(t('Previous date'),m.previousDate&&dateText(m.previousDate)):''
  modal(esc(m.id),`<div class="statusNote">${badge(m.status)}<p>${statusNote(m.status)}</p></div>
    <dl>${row(t('Model type'),t(typeNames[typeOf(m)]))}${row(t('Platform'),m.platform)}${row(t('Region'),region(m.region))}
    ${historyRow}${m.type?row(t('Event'),label(m.type)):row(t('Announced'),dateText(m.announced))}
    ${row(t(dateLabels[m.status]||'Date'),m.dateTime?stamp(m.dateTime):dateText(m.date))}${row(t('Source time'),m.dateTime)}${row(t('Supported until at least'),!m.type&&m.notBefore&&dateText(m.notBefore))}
    ${row(t('Replacement'),m.replacement||'—')}</dl>
    <div class="actions"><a href="${source(m)}" rel="noopener" target="_blank">${t('Official source')}</a>
    <button class="primary" id="one">${icon('rss')}${t('Subscribe')}</button></div>`)
  $('one').onclick=()=>subscribe(m.key)
}
function subscribe(key){
  const options={...(selected.size?{chosen:selected.size===1?t('1 selected model'):selected.size+t(' selected models')}:{}),all:t('All models'),...providers}
  const action=(id,img,title,desc)=>`<button id="${id}" class="rowButton">${icon(img)}<span><strong>${title}</strong><small>${desc}</small></span>${icon('copy')}</button>`
  const scopeInput=key?
    `<div class="singleScope">${logo(dictionary.get(key).provider)}<strong>${esc(dictionary.get(key).id)}</strong></div>`:
    `<div class="scopeLabel">${t('Subscription scope')}<button class="scopeBox picker" id="scope"></button></div>`
  const downloads=`<div class="downloads">
      <a id="download" download="Sunset.ics">${icon('download')}${t('Download ICS')}</a>
      <a id="xml" download="Sunset.xml">${icon('download')}${t('Download RSS')}</a>
    </div>`
  modal(t('Subscribe to updates'),`
    ${scopeInput}
    ${data.preview?`<p class="previewInfo">${t('Download a copy of the current schedule.')}</p>${downloads}`:''}
    <div class="copyList">
      ${action('copyrss','rss',t('Copy RSS link'),t('New notices and schedule changes'))}
      ${action('copyics','calendar',t('Copy calendar link'),'Apple Calendar, Google Calendar, Outlook')}
      ${action('copyslack','slack',t('Copy Slack command'),t('Paste into a channel after installing Slack RSS'))}
    </div>
    ${data.preview?'':downloads}
    <small id="scopeHint"></small>
    <a class="slackHelp" href="https://slack.com/help/articles/218688467-Add-RSS-feeds-to-Slack" target="_blank" rel="noopener">${t('Slack setup and removal')}</a>`)
  if(!key){
    $('scope').value=selected.size?'chosen':provider
    $('scope').onchange=refresh
  }
  function refresh(){
    const value=key?'single':$('scope').value
    if(!key)picker('scope',t('Subscription scope'),value,Object.entries(options).map(([id,name])=>({
      value:id,label:name,icon:providers[id]?logo(id):icon(id==='chosen'?'check':'layers')
    })))
    const scope=key?[key]:value==='chosen'?[...selected]:value
    const rss=feedUrl(scope),ics=feedUrl(scope,true)
    $('copyrss').onclick=()=>copy(rss)
    $('copyics').onclick=()=>copy(ics)
    $('copyslack').onclick=()=>copy('/feed subscribe '+rss)
    $('download').href=ics
    $('xml').href=rss
    $('scopeHint').textContent=data.preview?lines(t('Private links require sign-in. External apps cannot refresh them.')):
      value==='chosen'?lines(t('The URL includes your selection. Replace your subscription after changing it.')):lines(t('Use the URL to receive updates. Downloaded files are snapshots.'))
    if(!data.preview&&ics.length>2000) $('scopeHint').textContent+='\n'+lines(t('Some readers may reject long URLs. Split your selection or subscribe by provider.'))
  }
  refresh()
}
function chooseProvider(key,focus=true){
  provider=key
  const url=new URL(location.href)
  if(key==='all')url.searchParams.delete('provider')
  else url.searchParams.set('provider',key)
  if(url.href!==location.href)window.history.replaceState(null,'',url)
  tools()
  draw()
  if(!focus)return
  const current=$('providers').querySelector('[aria-pressed="true"]')
  if(current)current.focus({preventScroll:true})
}
function providerList(){
  const percentage=new Intl.NumberFormat(lang,{style:'percent',maximumFractionDigits:1})
  const other=Object.keys(providers).filter(key=>!topProviders.includes(key))
  const rows=keys=>keys.map(key=>`<button class="providerChoice" data-provider="${key}" aria-pressed="${key===provider}">
    ${logo(key)}${providers[key]}<span>${key in shares?percentage.format(shares[key]):''}</span>${icon('more')}</button>`)
  modal(t('Model providers'),`<strong>${t('Top 5 by share of text requests on OpenRouter')}</strong>
    <p>${t('Week of')} ${dateText('2026-11-30')} · <a href="https://openrouter.ai/rankings/" rel="noopener" target="_blank">OpenRouter</a></p>
    <div id="choices">${rows(topProviders).join('')}<h3>${t('Other providers')}</h3>${rows(other).join('')}</div>`)
  $('choices').onclick=e=>{
    const button=e.target.closest('[data-provider]')
    if(button){$('modal').close();chooseProvider(button.dataset.provider)}
  }
}
function support(){
  const link=data.sponsorURL?`<a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(data.sponsorURL)}">${icon('heart')}${t('Sponsor')}${icon('more')}</a>`:`<small>${t('Donations are not open yet.')}</small>`
  modal(t('Support Sunset'),`
    <div class="fund"><p>${t('Your support helps us check retirement dates and cover more providers.')}</p>${link}</div>
    <h3>${t('Suggest a correction')}</h3>
    <p>${lines(t('Is a date missing or incorrect? Send the model ID and a link to the official notice.'))}</p>
    <button class="primary" id="template">${icon('copy')}${t('Copy template')}</button>`)
  $('template').onclick=()=>{
    const model=selected.size===1?dictionary.get([...selected][0]):null
    const template=[[t('Provider'),providers[model?.provider??provider]],[t('Model'),model?.id],[t('Source URL'),model?.source],[t('Proposed change')]]
    copy(template.map(([key,value])=>`${key} — ${value||''}`).join('\n'),false)
  }
}
$('models').onclick=()=>setView(false)
$('changes').onclick=()=>setView(true)
$('lang').onchange=e=>{
  lang=e.target.value
  write('lang',lang)
  const url=new URL(location.href)
  if(url.searchParams.has('lang')){
    url.searchParams.set('lang',lang)
    window.history.replaceState(null,'',url)
  }
  tools()
  draw(false)
}
$('sponsor').onclick=support
$('moreProviders').onclick=providerList
$('theme').onchange=e=>{theme=e.target.value;write('theme',theme);applyTheme();tools()}
$('subscribe').onclick=()=>subscribe()
$('providers').onclick=e=>{const b=e.target.closest('[data-provider]');if(b)chooseProvider(b.dataset.provider)}
$('status').onchange=e=>{status=e.target.value;filters();draw()}
$('modelType').onchange=e=>{modelType=e.target.value;filters();draw()}
$('resetFilters').onclick=resetFilters
$('search').oninput=()=>draw()
$('modal').onclick=e=>{if(e.target===$('modal')){
  const rect=$('modal').getBoundingClientRect()
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)$('modal').close()
}}
$('results').onclick=e=>{
  const target=e.target
  const sortBy=target.closest('[data-sort]')?.dataset.sort
  if(sortBy){reverse=sortBy===sort?!reverse:false;sort=sortBy;draw();return}
  if(target.id==='batch'){for(const m of visible)target.checked?selected.add(m.key):selected.delete(m.key);updateSelection();return}
  if(target.id==='reset')return resetFilters()
  const number=target.closest('[data-page]')?.dataset.page
  if(number){page=Number(number);draw(false);document.querySelector('.toolbar').scrollIntoView();return}
  const row=target.closest('.item')
  if(!row||target.closest('a'))return
  const m=visible[Number(row.dataset.i)]
  if(target.tagName==='INPUT'){target.checked?selected.add(m.key):selected.delete(m.key);updateSelection()}
  else if(target.closest('.rss')) copy(feedUrl([m.key]))
  else detail(m)
}
$('mac').onclick=macDownload
$('clear').onclick=clearSelection
$('review').onclick=reviewSelection
$('group').onclick=()=>subscribe()
setView(false)
if(data.privateSync||(!data.preview&&data.repository)){
  setInterval(refreshSchedule,600000)
  document.addEventListener('visibilitychange',refreshSchedule)
}
let currentDay=today()
setInterval(()=>{
  if(currentDay!==today()){currentDay=today();draw(false)}
},60000)
const deepLink=new URLSearchParams(location.search).get('model')
if(dictionary.has(deepLink)){
  if(new URLSearchParams(location.search).get('subscribe')==='1')subscribe(deepLink)
  else detail(dictionary.get(deepLink))
}
