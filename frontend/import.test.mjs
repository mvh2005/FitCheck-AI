import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Readable} from 'node:stream'
import {importLink,inferRole} from './import.mjs'
import {download,publicAddress} from './public-fetch.mjs'
import {server} from './serve.mjs'
test('install manifest and both PNG icon sizes are served',async t=>{
  const app=server()
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>app.close())
  const get=path=>fetch('http://127.0.0.1:'+app.address().port+path)
  const manifest=await (await get('/app.webmanifest')).json()
  assert.equal(manifest.start_url,'/')
  assert.equal(manifest.display,'standalone')
  assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512'])
  for (const icon of manifest.icons) {
    const result=await get(icon.src)
    assert.equal(result.headers.get('content-type'),'image/png')
    const bytes=Buffer.from(await result.arrayBuffer())
    assert.equal([bytes.readUInt32BE(16),bytes.readUInt32BE(20)].join('x'),icon.sizes)
  }
})
const url='https://fixture.invalid/item'
const response=(body,type,headers={})=>async()=>new Response(body,{headers:{'Content-Type':type,...headers}})
test('direct image is read anonymously without caching, referrer or redirects',async()=>{
  const bytes=await readFile(new URL('icon-192.png',import.meta.url))
  const {blob}=await importLink(url,{fetcher:async (target,init)=>{
    assert.equal(target,url)
    for (const [k,v] of Object.entries({mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'}))
      assert.equal(init[k],v)
    return response(bytes,'image/png')()
  }})
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()),bytes)
})
test('unsafe links are rejected before any request',async()=>{
  for (const input of ['','file:///foo','data:image/png,foo','https://user@example.invalid','javascript:alert(1)'])
    await assert.rejects(importLink(input,{fetcher:()=>assert.fail()}),/HTTP/)
})
test('rejects unsupported, mismatched and recursive responses',async()=>{
  await assert.rejects(importLink(url,{fetcher:response('abc','image/svg+xml')}),/Expected/)
  await assert.rejects(importLink(url,{fetcher:response('abc','image/jpeg')}),/does not match/)
  await assert.rejects(importLink(url,{imageOnly:true,fetcher:response('abc','text/html')}),/Expected/)
})
test('declared size and actual streaming bytes both have limits',async()=>{
  await assert.rejects(importLink(url,{fetcher:response('x','image/png',{'content-length':'13000000'})}),/12 MiB/)
  await assert.rejects(importLink(url,{fetcher:response(new Uint8Array(1048577),'text/html')}),/1 MiB/)
})
test('CORS, status and timeout errors are actionable',async()=>{
  await assert.rejects(importLink(url,{fetcher:async()=>{throw new TypeError()}}),/CORS/)
  await assert.rejects(importLink(url,{fetcher:async()=>new Response(null,{status:403})}),/403/)
  await assert.rejects(importLink(url,{timeout:10,fetcher:(_,opts)=>new Promise((resolve,reject)=>{
    opts.signal.addEventListener('abort',()=>reject(opts.signal.reason))
  })}),/timed out/)
})

test('category inference uses garment words, with review for unclear links',()=>{
  for (const [hint,role] of [
    ['/shirts/frankshirt/frankshirt-men-premium-casual-shirt/45096051/buy','Top'],
    ['blue_jeans.jpg','Bottom'],['Dress shoes','Shoes'],['Floral dresses','Dress'],
    ['men-denim-jacket','Layer'],['123.jpg',''],['shirt and trousers','']
  ]) assert.equal(inferRole(hint),role)
})
test('public address policy rejects private, alternate IP forms and mixed DNS',async()=>{
  const signal=AbortSignal.timeout(2000)
  for (const input of ['http://localhost','http://foo.local','http://0x7f000001','http://127.1',
    'http://[::ffff:127.0.0.1]','http://169.254.169.254','http://10.0.0.1','http://172.16.1.1',
    'http://192.168.0.1','http://100.64.0.1','http://224.0.0.1','http://0.0.0.0',
    'https://shop.example:8080','https://u:p@shop.example','ftp://shop.example'])
    await assert.rejects(publicAddress(new URL(input),signal,()=>assert.fail()),/public/)
  const target=new URL('https://shop.example')
  await assert.rejects(publicAddress(target,signal,async()=>['8.8.8.8','192.168.0.1']),/public/)
  assert.equal(await publicAddress(target,signal,async()=>['8.8.8.8']),'8.8.8.8')
})

function upstream(statusCode,headers,chunks=[]) {
  return Object.assign(Readable.from(chunks),{statusCode,headers})
}
test('redirects must remain public and bounded, without HTTPS downgrade',async()=>{
  const signal=AbortSignal.timeout(2000)
  for (const location of ['https://127.0.0.1','https://user@shop.example','http://shop.example']) {
    let count=0
    await assert.rejects(download(url,signal,async target=>{
      await publicAddress(target,signal,async()=>['8.8.8.8'])
      count++
      return upstream(302,{location})
    }),/public/)
    assert.equal(count,1)
  }
  await assert.rejects(download(url,signal,async()=>upstream(301,{location:'/again'})),/redirects/)
  const result=await download(url,signal,async target=>target.pathname==='/item'?
    upstream(302,{location:'/final/product'}):upstream(200,{'content-type':'text/html'},[Buffer.from('ok')]))
  assert.equal(result.url,'https://fixture.invalid/final/product')
})
test('helper limits declared and actual response bytes and honors cancellation',async()=>{
  const signal=AbortSignal.timeout(2000)
  await assert.rejects(download(url,signal,async()=>upstream(200,
    {'content-type':'image/jpeg','content-length':'13000000'})),/12 MiB/)
  await assert.rejects(download(url,signal,async()=>upstream(200,
    {'content-type':'text/html'},[Buffer.alloc(1048576),Buffer.alloc(1)])),/1 MiB/)
  await assert.rejects(download(url,AbortSignal.abort(),()=>assert.fail()),/abort/i)
})
test('shop imports have no server route',async t=>{
  const app=server()
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>app.close())
  const origin='http://127.0.0.1:'+app.address().port
  const result=await fetch(origin+'/import',{method:'POST',headers:{origin},body:url})
  assert.equal(result.status,404)
})