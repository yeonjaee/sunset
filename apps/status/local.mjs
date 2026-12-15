import { createServer } from 'node:http'
import './build.mjs'
const {default: app} = await import('./dist/server/index.js')
const port = Number(process.env.PORT || 4173)
const origin = 'http://127.0.0.1:'+port
const server = createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,origin)
    if (url.origin !== origin) throw new Error('Invalid URL')
    const headers = new Headers()
    for (const key of ['x-sunset-refresh','if-none-match']) {
      if (req.headers[key]) headers.set(key,req.headers[key])
    }
    const r = await app.fetch(new Request(url,{method:req.method,headers}))
    res.writeHead(r.status,Object.fromEntries(r.headers))
    res.end(Buffer.from(await r.arrayBuffer()))
  } catch (error) {
    console.error(error)
    res.writeHead(500).end()
  }
})
server.listen(port,'127.0.0.1',()=>console.log('Sunset '+origin))
