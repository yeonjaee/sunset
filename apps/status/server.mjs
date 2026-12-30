import { feedResponse } from './feeds.mjs'
import { seoFile, seoHTML } from './seo.mjs'
import { modelPath } from './model.mjs'
import { countTraffic, insights, recordView } from './insights.mjs'

// Keep malformed remote rows from replacing the last readable bundle.
const statuses = new Set(['unknown','active','earliest','scheduled','restricted','reroute','deprecated','cancelled','retired'])
const dateValid = value => value == null ||
  (/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
   new Date(value).toISOString().startsWith(value))

function validate(data) {
  if (data?.version !== 1 || !Number.isFinite(Date.parse(data.updatedAt)) ||
      !Array.isArray(data.models) || !data.models.length || !Array.isArray(data.events)) {
    throw new Error('Invalid snapshot')
  }
  const ids = new Set()
  for (const m of data.models) {
    if (!['deepseek','openai','google','zai','anthropic','qwen'].includes(m.provider) ||
        typeof m.id !== 'string' || !m.id || !m.key.startsWith(m.provider+':') ||
        ids.has(m.key) || !statuses.has(m.status) || !dateValid(m.date) ||
        (m.status==='scheduled' && !m.date) || !Number.isFinite(Date.parse(m.updatedAt)) ||
        (m.dateTime && !Number.isFinite(Date.parse(m.dateTime))) ||
        typeof m.region !== 'string' || typeof m.platform !== 'string' ||
        new URL(m.source).protocol !== 'https:' || !Number.isInteger(m.revision)) {
      throw new Error('Invalid model')
    }
    ids.add(m.key)
  }
  for (const item of data.events) {
    if (!ids.has(item.key) || !item.guid || !dateValid(item.date) ||
        !Number.isFinite(Date.parse(item.publishedAt)) || !statuses.has(item.status)) {
      throw new Error('Invalid event')
    }
  }
}

const installerPath = '/download/Sunset.dmg'
const snapshotKey = 'sunset/latest.json'

// The Sites gateway authenticates the caller. Require a second, write-only
// secret so a signed-in browser cannot replace the shared schedule.
async function receiveSnapshot(request, env, baseline, now) {
  const reject = status => new Response(null, {status})
  if (!env.SUNSET_SYNC_KEY || request.headers.get('X-Sunset-Key') !== env.SUNSET_SYNC_KEY) return reject(403)
  if (!env.BUCKET) return reject(503)
  if (request.headers.get('content-type') !== 'application/json') return reject(415)
  const size = Number(request.headers.get('content-length'))
  if (!size || size > 8 * 1024 * 1024) return reject(413)
  const incoming = await request.json().catch(() => null)
  try { validate(incoming) } catch { return reject(422) }
  const previous = await env.BUCKET.head(snapshotKey)
  const time = Date.parse(incoming.updatedAt)
  if (time < Date.parse(baseline.updatedAt) || time < Date.parse(previous?.customMetadata?.updatedAt)) return reject(409)
  const partial = request.headers.get('X-Sunset-Partial') === 'true'
  const checked = partial ? previous?.customMetadata?.checked || null : new Date(now()).toISOString()
  const record = {data:incoming, checked, mode:partial ? 'offline' : 'live'}
  const saved = await env.BUCKET.put(snapshotKey, JSON.stringify(record), {
    onlyIf:previous ? {etagMatches:previous.etag} : {etagDoesNotMatch:'*'},
    customMetadata:{updatedAt:incoming.updatedAt, checked:checked || ''}
  })
  return reject(saved ? 204 : 409)
}

function installerResponse(request, installer) {
  const headers = {
    'Content-Type': 'application/x-apple-diskimage',
    'Content-Disposition': 'attachment; filename="Sunset.dmg"',
    'Content-Length': String(installer.bytes),
    'X-Checksum-SHA256': installer.sha256,
    'ETag': '"' + installer.sha256 + '"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  if (request.method === 'HEAD') return new Response(null, { headers })
  // No Node Buffer on the hosted worker. Decode only when a download starts.
  const binary = atob(installer.base64)
  const body = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) body[i] = binary.charCodeAt(i)
  return new Response(body, { headers })
}

// Never take a source repository or remote URL from a request.
export function createApp({assets, snapshot, repository = '', sourceRevision = '', sponsorURL = '', installer = null, macRelease = false, remote = fetch, preview = true, now = Date.now}) {
  let cache, pending
  const bundledTypes = new Map(snapshot.models.map(model => [model.key, model.modelType]))
  if (repository && !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid repository')
  if (sourceRevision && !/^[0-9a-f]{40}$/.test(sourceRevision)) throw new Error('Invalid source revision')
  if (sponsorURL) {
    const url = new URL(sponsorURL)
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid sponsor URL')
    sponsorURL = url.href
  }
  let macDownload = null
  if (preview && installer) {
    const { bytes, sha256, base64 } = installer
    if (!Number.isSafeInteger(bytes) || bytes <= 512 || !/^[0-9a-f]{64}$/.test(sha256) ||
        typeof base64 !== 'string' || base64.length !== 4 * Math.ceil(bytes / 3)) {
      throw new Error('Invalid installer metadata')
    }
    macDownload = { url: installerPath, bytes, sha256, preview: true }
  } else if (!preview && repository && macRelease) {
    macDownload = { url: 'https://github.com/' + repository + '/releases/latest', bytes: null, sha256: null, preview: false }
  }
  async function lookup(bucket) {
    // Share the last verified public schedule across Workers, separately from private uploads.
    const key = 'sunset/public/' + repository + '.json'
    const stored = await bucket?.get(key).catch(() => null)
    if (stored) {
      try {
        const entry = await stored.json()
        validate(entry.data)
        if (Date.parse(entry.data.updatedAt) >= Date.parse((cache?.data ?? snapshot).updatedAt)) {
          cache = entry
          if (now() < entry.until) return entry
        }
      } catch {
        console.warn('Invalid shared Sunset snapshot')
      }
    }
    const api = 'https://api.github.com/repos/' + repository
    const json = async url => {
      const r = await remote(url, {headers:{'user-agent':'Sunset-Status'}, signal:AbortSignal.timeout(4500)})
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    const latest = await json(api + '/commits?path=data/sunset.json&per_page=1')
    const sha = latest[0].sha
    if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid commit')
    const data = cache?.sha === sha ? cache.data : await json('https://raw.githubusercontent.com/' + repository + '/' + sha + '/data/sunset.json')
    if (cache?.sha !== sha) {
      validate(data)
      if (Date.parse(data.updatedAt) < Date.parse((cache?.data ?? snapshot).updatedAt)) throw new Error('Stale snapshot')
    }
    const runs = await json(api + '/actions/workflows/collect.yml/runs?status=success&per_page=1').catch(() => null)
    const checked = runs?.workflow_runs?.[0]?.updated_at || cache?.checked || null
    const entry = {data, sha, checked, until:now()+600000, mode:'live'}
    await bucket?.put(key, JSON.stringify(entry), {
      onlyIf:stored ? {etagMatches:stored.etag} : {etagDoesNotMatch:'*'}
    }).catch(() => console.warn('Could not cache public Sunset snapshot'))
    return entry
  }
  async function read(bucket) {
    if (!repository) return {data:snapshot, mode:'snapshot', checked:null}
    if (cache && now() < cache.until) return cache
    pending ??= lookup(preview ? undefined : bucket).catch(() => ({...cache, data:cache?.data ?? snapshot, mode:'offline', until:now()+60000})).finally(() => {pending=null})
    cache = await pending
    return cache
  }
  return {
    async fetch(request, env = {}) {
      const url = new URL(request.url)
      const path = url.pathname
      if (path === '/_traffic' && request.method === 'POST') return recordView(request, env, preview, now())
      const privateSync = Boolean(preview && !repository && env.SUNSET_SYNC_KEY)
      if (path === '/_sync' && privateSync && request.method === 'PUT') {
        return receiveSnapshot(request, env, snapshot, now)
      }
      if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405})
      if (path === '/insights' || path === '/insights/') {
        const report = await insights(request, env, preview, now(), assets.insights?.body, macRelease ? repository : '', remote)
        return request.method === 'HEAD' ? new Response(null,report) : report
      }
      const seo = seoFile(url,preview,path === '/sitemap.xml' && !preview ? (await read(env.BUCKET)).data.models : [])
      if (seo) return request.method === 'HEAD' ? new Response(null,seo) : seo
      if (path === installerPath) {
        if (!macDownload?.preview) return new Response(null,{status:404})
        const download = installerResponse(request, installer)
        if (request.method === 'GET') await countTraffic(request,env,preview,now(),'dmg')
        return download
      }
      const asset = assets[path]
      if (asset && Object.hasOwn(assets,path)) {
        const body = asset.base64 ? Uint8Array.from(atob(asset.base64), c=>c.charCodeAt(0)) : asset.body
        return new Response(request.method === 'HEAD' ? null : body,{headers:{'content-type':asset.type,'cache-control':'public, max-age=0, must-revalidate','x-content-type-options':'nosniff'}})
      }
      if (!['/', '/index.html'].includes(path) && !/^\/(rss|calendar|models)\//.test(path)) return new Response('Not found',{status:404})
      if (privateSync) {
        try {
          const stored = await env.BUCKET.get(snapshotKey)
          const entry = await stored.json()
          validate(entry.data)
          if (Date.parse(entry.data.updatedAt) < Date.parse(snapshot.updatedAt)) throw new Error('Stale snapshot')
          cache = entry
        } catch {
          cache = {data:cache?.data ?? snapshot, checked:cache?.checked ?? null, mode:'offline'}
        }
      }
      const {data,mode,checked} = privateSync ? cache : await read(env.BUCKET)
      const htmlHeaders={'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}
      if (path.startsWith('/models/')) {
        const model=data.models.find(m=>modelPath(m)===path)
        if (!model) return new Response('Not found',{status:404})
        const html=request.method==='HEAD' ? null : seoHTML(assets.model.body,url,preview,[],{model,events:data.events})
        return new Response(html,{headers:htmlHeaders})
      }
      const feed = feedResponse(request, data)
      if (feed) {
        if (feed.ok && request.method === 'GET') {
          await countTraffic(request,env,preview,now(),path.startsWith('/rss/')?'rss':'calendar')
        }
        return feed
      }
      if (!['/', '/index.html'].includes(path)) return new Response('Not found',{status:404})
      const refresh = (privateSync || (!preview && repository)) && request.headers.get('X-Sunset-Refresh') === '1'
      const etag = '"' + [data.updatedAt, checked, mode].join('/') + '"'
      const headers = {'content-type':'application/json','cache-control':'private, no-store',etag}
      if (refresh) {
        // The hosting gateway can weaken an ETag when compressing the response.
        const match = request.headers.get('if-none-match')?.replace(/^W\//, '')
        if (match === etag) return new Response(null,{status:304,headers})
        if (request.method === 'HEAD') return new Response(null,{headers})
      }
      // Older v1 bundles have no type. Keep this UI metadata off event snapshots
      // so a history row always uses the type of its model.
      const models = data.models.map(m => ({...m,page:modelPath(m),
        modelType:typeof m.modelType === 'string' && m.modelType ? m.modelType : bundledTypes.get(m.key) || 'other'}))
      const events = data.events.map(e => 'modelType' in e ? { ...e, modelType: undefined } : e)
      const state = JSON.stringify({models,events,updatedAt:data.updatedAt,mode,checked,repository,sourceRevision,preview,privateSync,sponsorURL,macDownload}).replaceAll('<','\\u003c')
      if (refresh) return new Response(state,{headers})
      const html=request.method==='HEAD' ? null : seoHTML(assets.index.body,url,preview,models,
        {verification:env.SUNSET_GOOGLE_SITE_VERIFICATION}).replace('<!--STATE-->', () => state)
      return new Response(html,{headers:htmlHeaders})
    }
  }
}
