import { readFileSync, mkdirSync, writeFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const base = fileURLToPath(new URL('.',import.meta.url))
const read = name => readFileSync(resolve(base,name),'utf8')
const assets = {index:{body:read('index.html')},insights:{body:read('insights.html')}}
const shareImage = existsSync(resolve(base,'sunset-mac.png')) ? 'sunset-mac.png' : '../../docs/sunset-mac.png'
assets['/assets/sunset-mac.png'] = {base64:readFileSync(resolve(base,shareImage),'base64'),type:'image/png'}
for (const file of ['strings.js','picker.js','ui.js','traffic.js','style.css', ...readdirSync(resolve(base,'assets')).map(name=>'assets/'+name)]) {
  const mime = {'js':'text/javascript','css':'text/css','svg':'image/svg+xml'}
  const body = read(file)
  // A cached, older UI script may expect different controls in the new HTML.
  if (!file.startsWith('assets/')) {
    const version = createHash('sha256').update(body).digest('hex').slice(0,12)
    assets.index.body = assets.index.body.replace('"/'+file+'"','"/'+file+'?v='+version+'"')
  }
  assets['/'+file] = {body,type:(mime[file.split('.').pop()] || 'text/plain') + '; charset=utf-8'}
}
const snapshot = JSON.parse(read(existsSync(resolve(base,'sunset.json')) ? 'sunset.json' : '../../data/sunset.json'))
const options = {
  assets, snapshot,
  repository:process.env.SUNSET_REPOSITORY || '',
  macRelease:process.env.SUNSET_MAC_RELEASE === '1',
  sponsorURL:process.env.SUNSET_SPONSOR_URL ?? 'https://github.com/sponsors/yeonjaee',
  preview:process.env.SUNSET_PUBLIC !== '1'
}
// Public builds must not even read the local development image. The preview
// worker keeps the bytes in its closure, separate from the web assets.
if (options.preview) {
  const path = ['Sunset.dmg', '../../release/Sunset.dmg'].map(name => resolve(base, name)).find(existsSync)
  if (path) {
    const image = readFileSync(path)
    // Our hdiutil UDZO build always has a 512-byte UDIF footer.
    if (image.length <= 512 || image.subarray(-512, -508).toString('ascii') !== 'koly') {
      throw new Error('Invalid or incomplete Sunset.dmg')
    }
    options.installer = {
      base64: image.toString('base64'), bytes: image.length,
      sha256: createHash('sha256').update(image).digest('hex'),
    }
  }
}
// Bundle dependency-free modules for the single-file Sites Worker.
const source = ['feeds.mjs','seo.mjs','insights.mjs','server.mjs']
  .map(file=>read(file).replace(/^import .* from '\.\/[^']+\.mjs'$/gm,'')).join('\n')+
  '\nexport default createApp('+JSON.stringify(options)+')\n'
const out = resolve(base,'dist')
mkdirSync(out+'/server',{recursive:true})
writeFileSync(out+'/server/index.js',source)
if (existsSync(resolve(base,'.openai/hosting.json'))) {
  mkdirSync(out+'/.openai',{recursive:true})
  copyFileSync(resolve(base,'.openai/hosting.json'),out+'/.openai/hosting.json')
}
const {default: app} = await import('./dist/server/index.js')
for (const path of ['/','/rss/all.xml','/calendar/all.ics']) {
  const result = await app.fetch(new Request('http://localhost'+path))
  if (!result.ok) throw new Error(path+' failed: '+result.status)
  if (path === '/') {
    const html = await result.text()
    for (const [,url,version] of html.matchAll(/"\/(\w+\.(?:js|css)\?v=(\w+))"/g)) {
      const asset = await app.fetch(new Request('http://localhost/'+url))
      if (!asset.ok || !createHash('sha256').update(await asset.text()).digest('hex').startsWith(version)) {
        throw new Error('Invalid versioned asset '+url)
      }
    }
  }
}
if (options.installer) {
  const image = await app.fetch(new Request('http://localhost/download/Sunset.dmg'))
  const hash = createHash('sha256').update(new Uint8Array(await image.arrayBuffer())).digest('hex')
  if (!image.ok || hash !== options.installer.sha256) throw new Error('Packaged DMG failed verification')
}
console.log('Validated status and feeds for '+snapshot.models.length+' models.')
