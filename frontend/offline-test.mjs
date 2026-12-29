// Isolated profile. Only --live uses the public Myntra product and its image.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtempDisposableSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {server} from './serve.mjs'
import assert from 'node:assert/strict'

const live=process.argv.includes('--live')
const myntra='https://www.myntra.com/shirts/frankshirt/frankshirt-men-premium-casual-shirt/45096051/buy'
async function exercise(product,live) {
  const frame=document.querySelector('iframe')
  const el=id=>frame.contentDocument.getElementById(id)
  const check=(ok,msg)=>{if(!ok) throw Error(msg)}
  const wait=async fn=>{
    for(let n=0;n<(live?1300:400);n++) {
      if(fn()) return
      if(live && el('photoStatus')?.textContent.includes('.mhtml')) throw Error(el('photoStatus').textContent)
      await new Promise(resolve=>setTimeout(resolve,20))
    }
    throw Error('Timeout '+fn+' '+el('offline')?.textContent+' '+el('photoStatus')?.textContent)
  }
  const open=()=>new Promise(resolve=>{frame.onload=resolve;frame.src='/'})
  try {
    await open()
    await wait(()=>el('add') && !el('add').disabled)
    await wait(()=>frame.contentWindow.navigator.serviceWorker.controller)
    const source=url=>{
      const input=el('item').elements.namedItem('source')
      const clipboardData=new DataTransfer()
      clipboardData.setData('text/plain',url)
      input.value=clipboardData.getData('text/plain')
      el('import').click()
    }
    const verify=async (url,role)=>{
      await wait(()=>!el('photo').hasAttribute('src'))
      const form=el('item').elements
      el('grid').firstChild.click()
      check(form.namedItem('source').value===url,'source')
      check(form.namedItem('role').value===role,'category '+form.namedItem('role').value)
      check(el('photo').src.startsWith('data:image/jpeg'),'local conversion')
      await el('photo').decode()
      const data=el('photo').src
      el('editor').close()
      await wait(()=>!el('photo').hasAttribute('src'))
      return data
    }
    if (!live) {
      el('add').click()
      source(new URL('/blocked',product).href)
      await wait(()=>el('photoStatus').textContent.includes('403'))
      check(el('photoStatus').textContent.includes('.mhtml') && el('photo').hidden,'missing fallback')
      source(new URL('/jeans.png',product).href)
      await wait(()=>!el('editor').open)
      await verify(new URL('/jeans.png',product).href,'Bottom')
      await open()
      await wait(()=>el('add') && !el('add').disabled)
      check(el('summary').textContent==='1 piece · 0 saved looks','single piece after reload')
    }
    el('add').click()
    source(product)
    await wait(()=>!el('editor').open)
    check(!frame.contentWindow.executed,'page execution')
    const original=await verify(product,live?'Top':'Dress')
    if (!live) {
      frame.contentDocument.querySelector('[data-page="style"]').click()
      el('preferences').requestSubmit()
      el('results').querySelector('button').click()
      await wait(()=>el('favorites').querySelector('article'))
    }
    if (!live) {
      el('profile').click()
      await wait(()=>el('profiles').open)
      el('newProfile').click()
      el('create').elements.namedItem('closet').value='Portrait test'
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=120
      canvas.getContext('2d').fillStyle='#d69f76'
      canvas.getContext('2d').fillRect(0,0,120,120)
      const dt=new DataTransfer()
      dt.items.add(new File([await new Promise(resolve=>canvas.toBlob(resolve))],'sample.png',{type:'image/png'}))
      el('faceFile').files=dt.files
      el('faceFile').dispatchEvent(new Event('change'))
      await wait(()=>!el('saveProfile').disabled && !el('face').hidden)
      el('saveProfile').click()
      await wait(()=>el('profile').textContent==='Portrait test')
    }
    const keys=await caches.keys()
    check(keys.length===1,'unexpected cache')
    const cache=await caches.open(keys[0])
    const urls=(await cache.keys()).map(req=>req.url).sort()
    const expected=['/','/closet.css','/closet.mjs','/stylist.mjs','/profile.mjs','/board.mjs','/import.mjs','/app.webmanifest','/icon-192.png','/icon-512.png']
    check(JSON.stringify(urls)===JSON.stringify(expected.map(p=>location.origin+p).sort()),'cache allowlist')
    await fetch('/go-offline',{method:'POST'})
    check((await fetch('/closet.css',{cache:'no-store'})).status===503,'offline gate')
    await open()
    await wait(()=>el('add') && !el('add').disabled)
    if (!live) {
      check(el('profile').textContent==='Portrait test' && el('profile').querySelector('img'),'offline profile photo')
      check(el('preferences').elements.namedItem('tone').value==='#d69f76','offline profile swatch')
      el('profile').click()
      await wait(()=>el('profiles').open)
      el('list').firstChild.click()
      await wait(()=>el('profile').textContent==='My closet')
    }
    check(el('grid').querySelector('img')?.src===original,'saved image bytes '+el('summary').textContent+' '+el('grid').textContent)
    check(el('grid').children.length===(live?1:2),'piece count')
    check(el('summary').textContent===(live?'1 piece · 0 saved looks':'2 pieces · 1 saved look'),'offline summary')
    check(el('grid').textContent.includes(live?'FRANKSHIRT':'Local test dress'),'title persistence')
    el('grid').firstChild.click()
    check(el('item').elements.namedItem('role').value===(live?'Top':'Dress'),'category persistence')
    check(el('item').elements.namedItem('source').value===product,'URL persistence')
    if(!live) {
      check(el('favorites').textContent.includes('Local test dress'),'favorite persistence')
      el('editor').close()
      frame.contentDocument.querySelector('[data-page="saved"]').click()
      check(el('favorites').querySelector('.generate').hidden,'paid controls unavailable offline')
      el('favorites').querySelector('.exportLook').click()
      await wait(()=>!el('printPreview').hidden)
      await el('printPreview').decode()
      check(el('printPreview').naturalWidth===2048 && el('printPreview').naturalHeight===2560,'offline board dimensions')
      check(el('downloadBoard').href.startsWith('blob:'),'local PNG URL')
    }
    check(frame.contentWindow.getComputedStyle(el('grid')).display==='grid','offline CSS')
    document.body.dataset.test='PASS'
  } catch(err) {
    document.body.dataset.test='FAIL '+err.message
  } finally {
    await fetch('/done',{method:'POST'})
  }
}
const png=await readFile(new URL('icon-192.png',import.meta.url))
const hits=[]
const shop=createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*')
  hits.push([req.url,req.headers.cookie,req.headers.referer])
  if (req.url==='/blocked') return res.writeHead(403).end()
  if (req.url==='/product') {
    res.writeHead(200,{'Content-Type':'text/html'}).end(
      '<script>window.executed=true</script><img src="/should-never-load"><title>Local test dress</title><meta content="/piece?a=1&amp;b=2" property="og:image">')
  } else res.writeHead(200,{'Content-Type':'image/png'}).end(png)
})
const app=server()
const serve=app.listeners('request')[0]
app.removeListener('request',serve)
let offline=false,release
app.on('request',(req,res)=>{
  if (req.url==='/harness') {
    const base=live?myntra:'http://127.0.0.1:'+shop.address().port+'/product'
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Set-Cookie':'dummy=fixture; Path=/'})
      .end('<!doctype html><body><iframe width="390" height="800"></iframe><script async src="/hold"></script><script>('+exercise.toString()+')("'+base+'",'+live+')</script>')
    return
  }
  if (req.url==='/hold') {
    const timer=setTimeout(()=>res.end(),32000)
    release=()=>{clearTimeout(timer);res.writeHead(200,{'Content-Type':'text/javascript'}).end()}
    return
  }
  if (req.url==='/done') {res.end();release?.();return}
  if (req.url==='/go-offline') {offline=true;res.end();return}
  if (offline) {res.writeHead(503).end();return}
  if (req.url==='/') {
    const write=res.writeHead.bind(res)
    res.writeHead=(code,headers)=>{
      if(headers) headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'")
      return write(code,headers)
    }
  }
  serve(req,res)
})
for(const s of [app,shop]) await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve))
try {
  using temp=mkdtempDisposableSync(join(tmpdir(),'fitcheck-offline-'))
  const args=['--headless','--disable-gpu','--disable-sync','--disable-background-networking','--disable-component-update',
    '--disable-extensions','--no-first-run','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir='+temp.path,'--dump-dom','http://127.0.0.1:'+app.address().port+'/harness']
  const {stdout}=await promisify(execFile)('C:/Program Files/Google/Chrome/Application/chrome.exe',args,{windowsHide:true,timeout:40000})
  console.log(stdout.match(/<body[^>]*>/)?.[0],hits.map(h=>h[0]))
  assert.ok(stdout.includes('<body data-test="PASS">'))
  assert.deepEqual(hits,live?[]:['/blocked','/jeans.png','/product','/piece?a=1&b=2'].map(p=>[p,undefined,undefined]))
} finally {app.close();shop.close()}
