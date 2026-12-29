// Run in disposable Chrome profiles. Keep page load open until asynchronous
// IndexedDB checks finish, so --dump-dom sees the actual result.
import {server} from './serve.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtempDisposableSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const app=server(true,{key:'test-only',fetcher:async()=>{throw Error('No live requests')}})
const original=app.listeners('request')[0]
app.removeListener('request',original)
let release, viewport
app.on('request',(req,res)=>{
  if(req.url==='/frame') {
    res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><body><iframe width="'+viewport+'" height="830" src="/" onload="document.body.dataset.test=this.contentDocument.body.dataset.test"></iframe>')
    return
  }
  if(req.url==='/') {
    const writeHead=res.writeHead.bind(res)
    res.writeHead=(code,headers)=>{
      if(headers) headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'")
      return writeHead(code,headers)
    }
  }
  if(req.url==='/wait.mjs') {
    const timer=setTimeout(()=>res.end(),8000)
    release=()=>{clearTimeout(timer);res.writeHead(200,{'Content-Type':'text/javascript'}).end()}
    return
  }
  if(req.url==='/finished.mjs') {
    release?.()
    res.writeHead(200,{'Content-Type':'text/javascript'}).end()
    return
  }
  const end=res.end.bind(res)
  res.end=(body,...rest)=>{
    if(req.url==='/' && body) body=body.replace('</body>','<script async src="/wait.mjs"></script></body>')
    if(req.url==='/ui-test.mjs' && body) body+='\nawait import("/finished.mjs")'
    return end(body,...rest)
  }
  original(req,res)
})
await new Promise(r=>app.listen(0,'127.0.0.1',r))
try {
 for(const width of [390,1280]) {
  viewport=width
  using temp=mkdtempDisposableSync(join(tmpdir(),'fitcheck-ui-'))
  const args=['--headless','--disable-gpu','--disable-sync','--disable-background-networking','--disable-component-update','--disable-extensions','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+temp.path,'--window-size='+width+',860','--dump-dom','http://127.0.0.1:'+app.address().port+'/frame']
  const {stdout,stderr}=await promisify(execFile)('C:/Program Files/Google/Chrome/Application/chrome.exe',args,{windowsHide:true,timeout:25000})
  console.log(stdout.match(/<body[^>]*>/)?.[0]||stderr.slice(-300))
  if(!stdout.includes('data-test="PASS '+width+'"')) process.exitCode=1
 }
} finally {app.close()}