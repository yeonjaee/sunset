import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmod, copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'

const binary = process.env.SUNSET_MCP_BIN || new URL('../.build/sunset-mcp', import.meta.url)
const clientInfo = {name:'sunset-test', version:'1.0'}
const day = n => new Date(Date.now() + n * 86_400_000).toISOString().slice(0,10)
const record = (id, extra = {}) => ({
  key:'example:'+id, id, provider:'example', platform:'Example API', region:'global',
  status:'scheduled', date:day(7), source:'https://example.org/notice', ...extra
})
const args = (...ids) => ({models:ids.map(id=>({id}))})
const call = input => ({name:'check_models', arguments:input})

// Run a real, persistent helper from a bare directory. Neither the working
// directory nor the user's Application Support cache supplies the catalog.
async function session(t, models, modern = false, useCache = false) {
  const dir = await mkdtemp(join(tmpdir(),'sunset-mcp-'))
  let shutdown
  t.after(async()=>{
    try { await shutdown?.() } finally { await rm(dir,{recursive:true,force:true}) }
  })
  const exe = join(dir,'sunset-mcp')
  const home = join(dir,'home')
  const file = join(dir,'sunset.json')
  await mkdir(home)
  await copyFile(binary,exe)
  await chmod(exe,0o755)
  const replace = (rows,path = file) => writeFile(path,JSON.stringify({
    version:1, updatedAt:new Date().toISOString(), models:rows, events:[]
  }))
  await replace([record('wrong-location')],join(home,'sunset.json'))
  if (models) await replace(models)
  const child = spawn(exe,useCache ? ['--use-app-cache'] : [],{
    cwd:home, env:{TZ:'UTC',HOME:home,CFFIXED_USER_HOME:home},
    timeout:15_000, stdio:['pipe','pipe','inherit']
  })
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
  const closed = once(child,'close')
  shutdown = async()=>{
    child.stdin.end()
    assert.deepEqual(await closed,[0,null])
    assert.ok((await lines.next()).done,'Unexpected extra stdout after last response')
  }
  const send = message => child.stdin.write((typeof message==='string' ? message : JSON.stringify(message))+'\n')
  async function read(id) {
    const {value,done} = await lines.next()
    assert.ok(!done,'Helper closed stdout before responding')
    const result = JSON.parse(value)
    assert.equal(result.jsonrpc,'2.0')
    assert.equal(result.id,id)
    assert.notEqual('result' in result,'error' in result)
    return result
  }
  const meta = {
    'io.modelcontextprotocol/protocolVersion':'2026-07-28',
    'io.modelcontextprotocol/clientInfo':clientInfo,
    'io.modelcontextprotocol/clientCapabilities':{}
  }
  let nextID = 1
  async function request(method,params = {},id = nextID++) {
    send({jsonrpc:'2.0',id,method,params:modern ? {_meta:meta,...params} : params})
    return read(id)
  }
  async function lookup(input) {
    const reply = await request('tools/call',call(input))
    assert.ok(reply.result && !reply.result.isError,JSON.stringify(reply))
    assert.equal(reply.result.content[0].type,'text')
    const content = reply.result.structuredContent
    assert.equal(content.source,'bundled')
    assert.equal(content.checkedAt,null)
    assert.ok(content.warning)
    return content.results
  }
  if (!modern) {
    const protocolVersion = '2025-06-18'
    const {result} = await request('initialize',{protocolVersion,clientInfo,capabilities:{}},0)
    assert.equal(result.protocolVersion,protocolVersion)
    assert.ok(result.capabilities.tools)
    send({jsonrpc:'2.0',method:'notifications/initialized'})
  }
  return {request,send,read,lookup,replace,file,home}
}

test('legacy stdio keeps IDs, ignores notifications and recovers after errors',async t=>{
  const rpc = await session(t,[record('one')])
  assert.deepEqual((await rpc.request('ping',{},'ping-1')).result,{})
  const {tools} = (await rpc.request('tools/list')).result
  assert.deepEqual(tools.map(tool=>tool.name),['check_models'])
  assert.equal(tools[0].annotations.readOnlyHint,true)
  assert.equal(tools[0].inputSchema.properties.models.type,'array')
  rpc.send('{bad json')
  assert.equal((await rpc.read(null)).error.code,-32700)
  assert.equal((await rpc.request('unknown/method')).error.code,-32601)
  for (const input of [
    {},args(),args(' '),args('one\nmore'),args('x'.repeat(161)),args(...Array(101).fill('one')),
    {models:[{id:7}]},{models:[{id:'one',region:42}]},{...args('one'),leadDays:3651},
    {...args('one'),withinDays:true},{...args('one'),leadDays:-1},
    {...args('one'),withinDays:1.5},{...args('one'),path:'secret-path'},
    {models:[{id:'one',token:'secret-path'}]}
  ]) {
    const reply = await rpc.request('tools/call',call(input))
    assert.ok(reply.result?.isError || reply.error?.code===-32602)
    assert.ok(!JSON.stringify(reply).includes('secret-path'))
  }
  assert.equal((await rpc.lookup(args('one')))[0].match,'matched')
})

test('modern discovery and lookup need no initialization handshake',async t=>{
  const rpc = await session(t,[record('one')],true)
  const {result} = await rpc.request('server/discover')
  assert.equal(result.resultType,'complete')
  assert.equal(result._meta['io.modelcontextprotocol/serverInfo'].name,'sunset')
  assert.ok(result.supportedVersions.includes('2026-07-28'))
  assert.ok(result.capabilities.tools)
  const bad = await rpc.request('tools/list',{_meta:{
    'io.modelcontextprotocol/protocolVersion':'2099-01-01',
    'io.modelcontextprotocol/clientCapabilities':{}
  }})
  assert.equal(bad.error.code,-32022)
  assert.equal((await rpc.request('tools/list')).result.tools[0].name,'check_models')
  assert.equal((await rpc.lookup(args('one')))[0].assessment,'due')
})

test('Codex 0.178.0 retries with initialize while other clients keep discovery',async t=>{
  const rpc = await session(t,[record('one')],true)
  const client = { name:'codex-mcp-client', version:'0.178.0' }
  const discover = info => rpc.request('server/discover',{_meta:{
    'io.modelcontextprotocol/protocolVersion':'2026-07-28',
    'io.modelcontextprotocol/clientInfo':info,
    'io.modelcontextprotocol/clientCapabilities':{}
  }})
  assert.ok((await discover({...client,version:'0.179.0'})).result)
  assert.ok((await discover({...client,name:'other'})).result)
  assert.equal((await discover(client)).error.code,-32601)
  const init = await rpc.request('initialize',{_meta:{}, protocolVersion:'2025-06-18', clientInfo:client})
  assert.equal(init.result.protocolVersion,'2025-06-18')
  const lookup = await rpc.request('tools/call',{_meta:{},...call(args('one'))})
  assert.equal(lookup.result.structuredContent.results[0].match,'matched')
})

test('matches exact IDs in input order and separates provider, platform and region',async t=>{
  const {lookup} = await session(t,[
    record('alpha',{replacement:'next'}), record('alpha-mini'),
    record('shared'),record('shared',{key:'other:shared',provider:'other'}),
    record('local',{region:'us-east',key:'example:local-us-east'}),
    record('both'),record('both',{region:'us-east',key:'example:both-us-east'})
  ])
  const models = [
    {id:'alpha'},{id:'alph'},{id:'next'},{id:'shared'},{id:'shared',provider:'other'},
    {id:'alpha',platform:'Different API'},{id:'local'},{id:'local',region:'us-west'},
    {id:'local',region:'us-east'},{id:'alpha'}
  ]
  const rows = await lookup({models})
  assert.deepEqual(rows.map(r=>[r.index,r.id]),models.map((m,i)=>[i,m.id]))
  assert.deepEqual(rows.map(r=>r.match),[
    'matched','unmatched','unmatched','ambiguous','matched',
    'scope_mismatch','needs_context','scope_mismatch','matched','matched'
  ])
  assert.equal(rows[4].key,'other:shared')
  assert.equal(rows[0].replacement,'next')
  assert.equal(rows[0].source,'https://example.org/notice')
  for (const row of rows) assert.equal(row.startBy,undefined)
  const regional = await lookup({models:[{id:'both',region:'us-east'},{id:'both',region:'us-west'}]})
  assert.deepEqual(regional.map(m=>m.key),['example:both-us-east','example:both'])
})

test('countdowns use confirmed dates including today and the UTC day of an exact shutdown',async t=>{
  const models = [
    record('soon'),record('today',{date:day(0)}),record('later',{date:day(8)}),
    record('elapsed',{date:day(-1)}), record('done',{status:'retired',date:day(-1)}),
    record('support',{status:'active',date:null,notBefore:day(3)}),
    record('possible',{status:'earliest'}),record('redirect',{status:'reroute'}),
    record('timed',{date:day(8),dateTime:day(8)+'T01:00:00+09:00'})
  ]
  const {lookup} = await session(t,models)
  const rows = await lookup({...args(...models.map(m=>m.id)),withinDays:7,leadDays:3})
  assert.deepEqual(rows.map(r=>r.assessment),[
    'due','due','outside_window','elapsed_unconfirmed','retired','other','other','other','due'
  ])
  assert.equal(rows[0].startBy,day(4))
  assert.equal(rows[0].insufficientLeadTime,false)
  assert.equal(rows[1].daysRemaining,0)
  assert.equal(rows[1].insufficientLeadTime,true)
  assert.equal(rows[5].notBefore,day(3))
  assert.equal(rows[8].daysRemaining,7)
  assert.equal(rows[8].startBy,day(4))
  for (const row of rows.slice(2,8)) assert.equal(row.startBy,undefined)
  const zero = await lookup({...args('today','soon'),withinDays:0,leadDays:0})
  assert.equal(zero[0].insufficientLeadTime,false)
  assert.equal(zero[0].startBy,day(0))
  assert.equal(zero[1].assessment,'outside_window')
})

test('missing or invalid local data is recoverable and each call reads the latest snapshot',async t=>{
  const rpc = await session(t)
  const input = args('one')
  for (const invalid of [null,'{corrupt']) {
    if (invalid) await writeFile(rpc.file,invalid)
    const reply = await rpc.request('tools/call',call(input))
    assert.equal(reply.result?.isError,true)
    assert.ok(!JSON.stringify(reply).includes(rpc.file))
  }
  await rpc.replace([record('one')])
  assert.equal((await rpc.lookup(input))[0].daysRemaining,7)
  await rpc.replace([record('one',{date:day(21)})])
  assert.equal((await rpc.lookup(input))[0].daysRemaining,21)
})

test('tool uses a newer synced snapshot only when the receipt matches the exact bytes',async t=>{
  const rpc = await session(t,[record('model')],false,true)
  const cache = join(rpc.home,'Library','Application Support','Sunset')
  await mkdir(cache,{recursive:true})
  const blob = n => JSON.stringify({version:1,updatedAt:new Date(Date.now()+n).toISOString(),
    models:[record('model',{date:day(21)})],events:[]})
  const save = (data,age=0) => writeFile(join(cache,'sync.json'),JSON.stringify({
    digest:createHash('sha256').update(data).digest('base64'),
    checkedAt:(Date.now()-Date.UTC(2001,0,1))/1000-age
  }))
  const response = async()=>{
    const {result} = await rpc.request('tools/call',call(args('model')))
    assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent)
    return result.structuredContent
  }
  const file=join(cache,'sunset.json')
  const copy=blob(0)
  await writeFile(file,copy)
  assert.equal((await response()).source,'bundled')
  await save(copy)
  const synced=await response()
  assert.equal(synced.source,'app_cache')
  assert.equal(synced.results[0].daysRemaining,21)
  assert.ok(synced.checkedAt && !synced.warning)
  await save(copy,90000)
  assert.ok((await response()).warning)
  await writeFile(file,copy+' ')
  assert.equal((await response()).source,'bundled')
  const previous=blob(-86400000)
  await save(previous)
  await writeFile(file,previous)
  assert.equal((await response()).source,'bundled')
})

test('oversized lines cannot poison subsequent requests',async t=>{
  const rpc=await session(t,[record('one')])
  rpc.send('X'.repeat(300000))
  assert.equal((await rpc.read(null)).error.code,-32600)
  assert.equal((await rpc.lookup(args('one')))[0].match,'matched')
})
