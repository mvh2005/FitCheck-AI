import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

import {imageHandler} from './outfit-image.mjs'

export function server(test=false,images={}) {
  const generate=imageHandler(images)
  const files = new Map([['/','closet.html'],['/closet.css','closet.css'],['/closet.mjs','closet.mjs'],['/stylist.mjs','stylist.mjs']])
  for (const name of ['profile.mjs','board.mjs','import.mjs','app.webmanifest','icon-192.png','icon-512.png','sw.js']) files.set('/'+name,name)
  if (test) files.set('/ui-test.mjs','ui-test.mjs')
  return createServer(async (req,res)=>{
    const file = files.get(req.url)
    if (req.headers.host!=='127.0.0.1:'+res.socket.localPort) return res.writeHead(404).end()
    if (req.url==='/image-status' && req.method==='GET') {
      return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({enabled:!!images.key}))
    }
    if (req.url==='/outfit-image') {
      try {return await generate(req,res)} catch {return res.writeHead(400).end()}
    }
    if (!file || req.method!=='GET') {
      res.writeHead(404).end()
      return
    }
    try {
      let content = await readFile(new URL(file,import.meta.url),file.endsWith('.png')?null:'utf8')
      if (file==='closet.html' && test) content=content.replace('</body>','<script type="module" src="/ui-test.mjs"></script></body>')
      const mime = {html:'text/html',css:'text/css',mjs:'text/javascript',js:'text/javascript',png:'image/png',webmanifest:'application/manifest+json'}[file.split('.').pop()]
      res.writeHead(200,{
        'Content-Type':mime==='image/png'?mime:mime+'; charset=utf-8',
        'Cache-Control':'no-store',
        'Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' http: https:; worker-src 'self'; manifest-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"
      }).end(content)
    } catch { res.writeHead(500).end() }
  })
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const images=process.argv.includes('--images')?{key:process.env.OPENAI_API_KEY}:{}
  server(false,images).listen(4173,'127.0.0.1',()=>console.log('FitCheck-AI at http://127.0.0.1:4173/'))
}
