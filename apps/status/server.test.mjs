import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createApp } from './server.mjs'
import { updateSnapshot } from '../../collectors/snapshot.mjs'

const data = JSON.parse(readFileSync(new URL('../../data/sunset.json',import.meta.url)))
const assets = {index:{body:'<!--STATE-->'}}
const request = path=>new Request('https://sunset.example'+path)
const dmgPath = '/download/Sunset.dmg'
const image = Buffer.from(Array.from({length:1024}, (_, index) => index % 256))
image.write('koly', image.length-512)
const installer = {
  bytes:image.length, sha256:createHash('sha256').update(image).digest('hex'), base64:image.toString('base64')
}

test('the deployed source revision comes only from a full build-time commit ID',async()=>{
  const sourceRevision='b'.repeat(40)
  const app=createApp({assets,snapshot:data,sourceRevision})
  const state=await (await app.fetch(request('/?sourceRevision=main'))).json()
  assert.equal(state.sourceRevision,sourceRevision)
  for(const bad of ['main','../other','1234567','g'.repeat(40)]) {
    assert.throws(()=>createApp({assets,snapshot:data,sourceRevision:bad}),/Invalid source revision/)
  }
})

test('local snapshot is private by default and site never contacts a remote host', async()=>{
  const app=createApp({assets,snapshot:data,remote:()=>assert.fail('unexpected remote call')})
  const body=await (await app.fetch(request('/'))).json()
  assert.equal(body.mode,'snapshot')
  assert.equal(body.preview,true)
  assert.equal(body.macDownload,null)
  assert.equal(body.sponsorURL,'')
  assert.equal(body.models.length,data.models.length)
  for (const path of ['/unknown','/api','/data/sunset.json','/rss/fake.xml',dmgPath]) {
    assert.equal((await app.fetch(request(path))).status,404)
  }
  assert.equal((await app.fetch(new Request('https://sunset.example',{method:'POST'}))).status,405)
})

test('preview advertises only installer metadata and returns identical binary bytes on download', async()=>{
  const app=createApp({assets,snapshot:data,installer})
  const page=await (await app.fetch(request('/'))).text()
  assert.equal(page.includes(installer.base64),false)
  assert.deepEqual(JSON.parse(page).macDownload,{
    url:dmgPath,bytes:image.length,sha256:installer.sha256,preview:true
  })
  for(const method of ['HEAD','GET']){
    const download=await app.fetch(new Request(request(dmgPath),{method}))
    assert.equal(download.status,200)
    assert.equal(download.headers.get('content-type'),'application/x-apple-diskimage')
    assert.equal(download.headers.get('content-disposition'),'attachment; filename="Sunset.dmg"')
    assert.equal(download.headers.get('content-length'),String(image.length))
    assert.equal(download.headers.get('x-checksum-sha256'),installer.sha256)
    assert.equal(download.headers.get('etag'),'"'+installer.sha256+'"')
    if(method==='HEAD') assert.equal(download.body,null)
    else assert.deepEqual(Buffer.from(await download.arrayBuffer()),image)
  }
  assert.equal((await app.fetch(request('/Sunset.dmg'))).status,404)
  assert.equal((await app.fetch(new Request(request(dmgPath),{method:'POST'}))).status,405)
})

test('invalid preview installer metadata fails closed',()=>{
  for(const bad of [{bytes:0},{sha256:'wrong'},{base64:installer.base64.slice(4)}]){
    assert.throws(()=>createApp({assets,snapshot:data,installer:{...installer,...bad}}),/Invalid installer/)
  }
})

test('public installs require an explicit release flag and never serve preview binaries',async()=>{
  for(const [repository,macRelease] of [['test/sunset',undefined],['',true],['test/sunset',true]]){
    const app=createApp({assets,snapshot:data,installer,preview:false,repository,macRelease,remote:async()=>Response.error()})
    const state=await (await app.fetch(request('/?preview=true&macRelease=1'))).json()
    assert.deepEqual(state.macDownload,repository && macRelease ? {
      url:'https://github.com/test/sunset/releases/latest',bytes:null,sha256:null,preview:false
    } : null)
    assert.equal((await app.fetch(request(dmgPath+'?preview=true'))).status,404)
  }
})

test('public tabs poll the deployed repository with conditional requests and reject stale snapshots',async()=>{
  let time=0, next=data
  const remote=async url=>{
    if(url.includes('/commits?'))return Response.json([{sha:String(time).padStart(40,'0')}])
    if(url.includes('/actions/'))return Response.json({workflow_runs:[{updated_at:next.updatedAt}]})
    return Response.json(next)
  }
  const app=createApp({assets,snapshot:data,preview:false,repository:'test/sunset',remote,now:()=>time})
  const env={SUNSET_SYNC_KEY:'ignored'}
  const poll=headers=>app.fetch(new Request(request('/'),{headers:{'X-Sunset-Refresh':'1',...headers}}),env)
  const first=await poll()
  assert.match(first.headers.get('content-type'),/application\/json/)
  assert.match(first.headers.get('cache-control'),/no-store/)
  const tag=first.headers.get('etag')
  assert.ok(tag)
  assert.equal((await poll({'If-None-Match':tag})).status,304)
  assert.equal((await poll({'If-None-Match':'W/'+tag})).status,304)
  assert.equal((await poll({'If-None-Match':'W/"older"'})).status,200)
  time+=600000
  const original=data.updatedAt
  next={...data,updatedAt:new Date(Date.parse(original)+1000).toISOString()}
  const fresh=await (await poll({'If-None-Match':tag})).json()
  assert.equal(fresh.updatedAt,next.updatedAt)
  assert.equal(fresh.mode,'live')
  assert.equal(fresh.privateSync,false)
  assert.equal(fresh.preview,false)
  time+=600000
  next=data
  const stale=await (await poll()).json()
  assert.equal(stale.mode,'offline')
  assert.equal(stale.updatedAt,fresh.updatedAt)
  assert.equal((await app.fetch(new Request(request('/_sync'),{method:'PUT',headers:{'X-Sunset-Key':env.SUNSET_SYNC_KEY}}),env)).status,405)
})
test('sponsorship uses only an explicitly configured HTTPS destination',async()=>{
  const sponsorURL='https://example.org/sponsor'
  const app=createApp({assets,snapshot:data,sponsorURL})
  const state=await (await app.fetch(request('/?sponsorURL=https://example.net'))).json()
  assert.equal(state.sponsorURL,sponsorURL)
  for(const url of ['http://example.org','javascript:void(0)','https://user@host.test/','//example.org']) {
    assert.throws(()=>createApp({assets,snapshot:data,sponsorURL:url}))
  }
})
test('the featured providers and legacy Qwen feed resolve in the bundled data',async()=>{
  const app=createApp({assets,snapshot:data})
  for(const [id,name] of Object.entries({deepseek:'DeepSeek',openai:'OpenAI',google:'Google',zai:'Z.ai',anthropic:'Anthropic',qwen:'Qwen'})){
    for(const path of ['/rss/'+id+'.xml','/calendar/'+id+'.ics']){
      const result=await app.fetch(request(path))
      assert.equal(result.status,200,path)
      assert.ok((await result.text()).includes('Sunset · '+name),path)
    }
  }
})
test('remote snapshots pin a commit, respect cache TTL, reject malformed replacements and recover',async()=>{
  let time=0
  let sha='1'.repeat(40)
  let count=0
  let next=data
  const remote=async url=>{
    if(url.includes('/commits?')) {count++;return Response.json([{sha}])}
    if(url.includes('/actions/'))return Response.json({workflow_runs:[{updated_at:data.updatedAt}]})
    assert.equal(url,'https://raw.githubusercontent.com/test/sunset/'+sha+'/data/sunset.json')
    return Response.json(next)
  }
  const app=createApp({assets,snapshot:data,remote,repository:'test/sunset',now:()=>time})
  const get=async()=> (await app.fetch(request('/'))).json()
  assert.equal((await get()).mode,'live')
  time=599999
  assert.equal((await get()).checked,data.updatedAt)
  assert.equal(count,1)
  time=600000
  sha='a'.repeat(40)
  next={...data,models:[{}]}
  const last=await get()
  assert.equal(last.mode,'offline')
  assert.equal(last.models.length,data.models.length)
  time+=60001
  next={...data,updatedAt:'2027-01-20T09:20:00Z'}
  const current=await get()
  assert.equal(current.mode,'live')
  assert.equal(current.updatedAt,next.updatedAt)
  assert.equal(count,3)
})

test('public RSS keeps a verified D-7 reminder across cold starts and GitHub outages',async()=>{
  const row={
    key:'openai:tts-1',id:'tts-1',provider:'openai',region:'global',platform:'OpenAI API',
    status:'scheduled',date:'2027-01-06',source:'https://example.org/notice'
  }
  const snapshot=updateSnapshot(null,[row],new Date('2026-12-12'))
  const next=updateSnapshot(snapshot,[row],new Date('2026-12-30'))
  let time=0, stored, reads=0
  const env={BUCKET:{
    async get(key){
      assert.equal(key,'sunset/public/test/sunset.json')
      return stored
    },
    async put(key,body,{onlyIf}){
      assert.equal(key,'sunset/public/test/sunset.json')
      assert.deepEqual(onlyIf,stored?{etagMatches:stored.etag}:{etagDoesNotMatch:'*'})
      stored={etag:'v1',json:async()=>JSON.parse(body)}
      return stored
    }
  }}
  const remote=async url=>{
    reads++
    if(time) return new Response(null,{status:403})
    if(url.includes('/commits?')) return Response.json([{sha:'a'.repeat(40)}])
    if(url.includes('/actions/')) return Response.json({workflow_runs:[{updated_at:snapshot.updatedAt}]})
    return Response.json(next)
  }
  const make=()=>createApp({assets,snapshot,remote,preview:false,repository:'test/sunset',now:()=>time})
  const rss=async app=>(await app.fetch(request('/rss/openai/tts-1.xml'),env)).text()
  const published=await rss(make())
  assert.match(published,/7 days to shutdown/)
  assert.ok(published.includes(next.events[0].guid))
  time=1
  assert.equal(await rss(make()),published)
  assert.equal(reads,3)
  time=600000
  const cold=make()
  assert.equal(await rss(cold),published)
  const state=await (await cold.fetch(request('/'),env)).json()
  assert.equal(state.mode,'offline')
  assert.equal(state.checked,snapshot.updatedAt)
  assert.equal(state.updatedAt,next.updatedAt)
  const newer={...next,updatedAt:'2027-01-01T00:00:00Z'}
  const upgraded=createApp({assets,snapshot:newer,remote,preview:false,repository:'test/sunset',now:()=>time})
  assert.equal((await (await upgraded.fetch(request('/'),env)).json()).updatedAt,newer.updatedAt)
  env.BUCKET.get=async()=>{throw new Error('unavailable')}
  env.BUCKET.put=env.BUCKET.get
  time=0
  assert.equal(await rss(make()),published)
})

test('older remote v1 snapshots inherit only missing type metadata by exact model key',async()=>{
  const row = data.models.find(m=>m.modelType==='text')
  const { modelType, ...legacy } = row
  const otherRegion = { ...legacy, key:legacy.key+'-us-east', region:'us-east' }
  const current = { ...legacy, id:'new-model', key:row.provider+':new-model', modelType:'video' }
  const event = { key:row.key, guid:'notice', publishedAt:data.updatedAt, status:row.status, type:'notice', modelType:'audio' }
  const snapshot = { ...data, models:[row, {...current,modelType:'text'}], events:[] }
  const incoming = { ...snapshot, models:[otherRegion,legacy,current], events:[event] }
  const remote = async url => {
    if (url.includes('/commits?')) return Response.json([{sha:'a'.repeat(40)}])
    if (url.includes('/actions/')) return Response.json({workflow_runs:[]})
    return Response.json(incoming)
  }
  const app = createApp({ assets, snapshot, repository:'test/sunset', remote })
  const state = await (await app.fetch(request('/'))).json()
  assert.equal(state.mode,'live')
  assert.deepEqual(state.models.map(m=>m.modelType), ['other',modelType,'video'])
  assert.equal(Object.hasOwn(state.events[0],'modelType'),false)
  const original = createApp({ assets, snapshot:incoming })
  for (const path of ['/rss/all.xml','/calendar/all.ics']) {
    assert.equal(await (await app.fetch(request(path))).text(), await (await original.fetch(request(path))).text())
  }
})

test('private delivery authenticates writes, persists across instances and keeps valid schedules',async()=>{
  const make=()=> createApp({assets,snapshot:data})
  let value
  const env={SUNSET_SYNC_KEY:'test-write-key',BUCKET:{
    async head(){return value},
    async put(key,body,{onlyIf,customMetadata}){
      assert.equal(key,'sunset/latest.json')
      assert.deepEqual(onlyIf,value?{etagMatches:value.etag}:{etagDoesNotMatch:'*'})
      value={etag:'version',customMetadata,json:async()=>JSON.parse(body)}
      return value
    },
    async get(){return value}
  }}
  const app=make()
  const incoming={...data, updatedAt:new Date(Date.parse(data.updatedAt)+1000).toISOString()}
  const send=(body,key=env.SUNSET_SYNC_KEY,partial=false,target=app,bindings=env)=>{
    const raw=JSON.stringify(body)
    return target.fetch(new Request(request('/_sync'),{method:'PUT',body:raw,headers:{
      'Content-Length':String(Buffer.byteLength(raw)),'Content-Type':'application/json',
      'X-Sunset-Key':key,'X-Sunset-Partial':String(partial)
    }}),bindings)
  }
  assert.equal((await send(incoming,'wrong')).status,403)
  assert.equal((await send(incoming,undefined,false,app,{})).status,405)
  assert.equal((await send(incoming,undefined,false,createApp({assets,snapshot:data,preview:false}))).status,405)
  assert.equal((await send({...incoming,models:[{}]})).status,422)
  assert.equal(value,undefined)
  assert.equal((await send(incoming)).status,204)
  assert.equal((await send(data)).status,409)
  const fresh=make()
  const page=await (await fresh.fetch(request('/'),env)).json()
  assert.equal(page.updatedAt,incoming.updatedAt)
  assert.equal(page.mode,'live')
  assert.ok(page.privateSync && page.checked)
  assert.ok(!JSON.stringify(page).includes(env.SUNSET_SYNC_KEY))
  const poll=headers=>fresh.fetch(new Request(request('/'),{headers:{'X-Sunset-Refresh':'1',...headers}}),env)
  const tag=(await poll()).headers.get('etag')
  assert.equal((await poll({'If-None-Match':tag})).status,304)
  assert.equal((await poll({'If-None-Match':'W/'+tag})).status,304)
  assert.equal((await poll({'If-None-Match':'W/"older"'})).status,200)
  assert.equal((await send(incoming,undefined,true)).status,204)
  const partial=await (await poll()).json()
  assert.equal(partial.mode,'offline')
  assert.equal(partial.checked,page.checked)
  env.BUCKET.get=async()=>{throw new Error('unavailable')}
  const offline=await (await poll()).json()
  assert.equal(offline.updatedAt,incoming.updatedAt)
  assert.equal(offline.mode,'offline')
})
