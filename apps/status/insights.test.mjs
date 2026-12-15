import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createApp } from './server.mjs'

const read = path=>readFileSync(new URL(path,import.meta.url),'utf8')
const origin='https://sunset.example'
const owner={'oai-authenticated-user-email':'owner@example.org'}
const request=(path,headers={},method='GET')=>new Request(origin+path,{headers,method})
const snapshot=JSON.parse(read('../../data/sunset.json'))
const assets={index:{body:read('index.html')},insights:{body:read('insights.html')}}
const installer={bytes:1024,base64:Buffer.alloc(1024).toString('base64'),sha256:'a'.repeat(64)}
function fixture() {
  const db=new DatabaseSync(':memory:')
  db.exec(read('drizzle/0000_sunset_traffic.sql'))
  const env={SUNSET_INSIGHTS_OWNER:'owner@example.org',DB:{
    prepare(sql){
      const statement=db.prepare(sql)
      return {bind:(...args)=>({run:()=>statement.run(...args),all:()=>({results:statement.all(...args)})})}
    }
  }}
  let time=Date.parse('2026-12-14T14:59:00Z')
  const app=createApp({assets,snapshot,installer,now:()=>time})
  const send=(path,headers,method)=>app.fetch(request(path,headers,method),env)
  const view=(event,source='geeknews',opts={})=>send('/_traffic?source='+source+'&event='+event,{origin,...opts},'POST')
  return {send,view,rows:()=>db.prepare('SELECT * FROM sunset_traffic ORDER BY day, source').all(),
    advance:ms=>{time+=ms}}
}

test('visits use a fixed channel and KST date, and only the owner can read aggregates',async()=>{
  const {send,view,rows,advance}=fixture()
  assert.equal((await view('first','geeknews',{origin:'https://unrelated.example'})).status,400)
  assert.equal((await view('first','raw-url')).status,400)
  assert.equal((await view('dmg')).status,400)
  assert.equal((await view('view','github',{'Sec-GPC':'1'})).status,202)
  assert.equal((await view('first','github',{'user-agent':'Googlebot'})).status,202)
  assert.equal((await view('first')).status,204)
  await view('view')
  await view('releases')
  advance(60000)
  await view('first','homepage')
  assert.deepEqual(rows().map(r=>[r.day,r.source,r.views,r.browsers,r.releases]),[
    ['2026-12-14','geeknews',2,1,1],['2026-12-15','homepage',1,1,0]])
  for (const headers of [{},{'oai-authenticated-user-email':'other@example.org'}]) {
    assert.equal((await send('/insights',headers)).status,404)
  }
  const report=await send('/insights?days=7',owner)
  assert.equal(report.headers.get('cache-control'),'private, no-store')
  const html=await report.text()
  assert.match(html,/GeekNews/)
  assert.match(html,/2026-12-09 — 2026-12-15/)
  assert.doesNotMatch(html,/owner@example|{{/)
  advance(8*86400000)
  assert.doesNotMatch(await (await send('/insights?days=7',owner)).text(),/GeekNews/)
  assert.match(await (await send('/insights',owner)).text(),/GeekNews/)
})

test('count actual successful GETs separately from link clicks, invalid routes and HEAD probes',async()=>{
  const {send,rows}=fixture()
  await send('/download/Sunset.dmg?source=tistory')
  await send('/download/Sunset.dmg',{},'HEAD')
  await send('/rss/all.xml',{},'HEAD')
  await send('/rss/openai/gpt-4.1.xml?lang=en')
  await send('/rss/missing.xml')
  await send('/calendar/all.ics')
  await send('/?utm_source=tistory')
  assert.deepEqual(rows().map(r=>[r.source,r.dmg,r.rss,r.calendar]),[['feed',0,1,1],['tistory',1,0,0]])
  assert.doesNotMatch(JSON.stringify(rows()),/gpt-4|utm_source|openai/)
  const app=createApp({assets,snapshot,installer})
  const env={DB:{prepare(){throw new Error('offline')}}}
  assert.equal((await app.fetch(request('/download/Sunset.dmg'),env)).status,200)
  assert.equal((await app.fetch(request('/rss/all.xml'),env)).status,200)
})

test('page counts a browser once per day and sends no search text or model identifiers',async()=>{
  const calls=[], store=new Map()
  const document={visibilityState:'visible',addEventListener(){},removeEventListener(){}}
  const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  const context={data:{preview:true},navigator:{},document,localStorage,URL,URLSearchParams,
    location:new URL(origin+'/?utm_source=tistory&model=openai:example'),
    fetch:async path=>{calls.push(path);return {status:204}}}
  for(let i=0;i<2;i++) {
    runInNewContext(read('traffic.js'),context)

  }
  context.navigator.globalPrivacyControl=true
  runInNewContext(read('traffic.js'),context)
  assert.deepEqual(calls,['/_traffic?event=first&source=tistory','/_traffic?event=view&source=tistory'])
  assert.deepEqual([...store.keys()],['sunset.visitDay'])
})

test('public dashboard fetches only GitHub asset totals after authorization and excludes private visits',async()=>{
  let requests=0
  const app=createApp({assets,snapshot,repository:'test/sunset',preview:false,macRelease:true,remote:async url=>{
    requests++
    assert.equal(url,'https://api.github.com/repos/test/sunset/releases/latest')
    return Response.json({assets:[
      {name:'Sunset.dmg',download_count:23},{name:'Sunset.zip',download_count:12},
      {name:'Sunset-update.json',download_count:9999}
    ]})
  }})
  const env={SUNSET_INSIGHTS_OWNER:owner['oai-authenticated-user-email'],DB:{
    prepare:()=>({bind:scope=>{assert.equal(scope,'public');return {all:()=>({results:[]})}}})
  }}
  assert.equal((await app.fetch(request('/insights'),env)).status,404)
  assert.equal(requests,0)
  const page=await (await app.fetch(request('/insights',owner),env)).text()
  assert.match(page,/DMG 23건 · 업데이트 ZIP 12건/)
  assert.doesNotMatch(page,/9999/)
  assert.equal(requests,1)
  const webOnly=createApp({assets,snapshot,repository:'test/sunset',preview:false,remote:async()=>{requests++;return Response.error()}})
  const beforeRelease=await (await webOnly.fetch(request('/insights',owner),env)).text()
  assert.doesNotMatch(beforeRelease,/GitHub 최신 릴리스|GitHub 다운로드 수/)
  assert.equal(requests,1)
})
