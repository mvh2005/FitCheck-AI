import test from 'node:test'
import assert from 'node:assert/strict'
import {server} from './serve.mjs'
import {recommend,sourceURL,closestColor,archivePhotos,archiveSelection} from './stylist.mjs'

const piece=(role,id,extra={})=>({role,id,name:id,style:'Any',occasion:'Any',weather:'Any',color:'Black',...extra})
const top=piece('Top','shirt'),bottom=piece('Bottom','jeans'),dress=piece('Dress','gown')
test('requires a complete base and respects quantity',()=>{
  assert.deepEqual(recommend([top],{}),[])
  assert.equal(recommend([top,bottom,dress],{count:1}).length,1)
  assert.deepEqual(recommend([top,bottom,dress],{count:5}).map(x=>x.items),[[dress],[top,bottom]])
})
test('shoes and weather layers belong to the wardrobe',()=>{
  const layer=piece('Layer','coat'),shoes=piece('Shoes','boots')
  const items=[top,bottom,layer,shoes]
  assert.deepEqual(recommend(items,{weather:'Cold'})[0].items,items)
  assert.deepEqual(recommend(items,{weather:'Hot'})[0].items,[top,bottom,shoes])
})
test('occasion, weather and style rank tagged clothing with transparent conflicts',()=>{
  const match=piece('Top','blazer',{occasion:'Work',style:'Classic',weather:'Cold'})
  for (const [key,value] of Object.entries({occasion:'Work',style:'Classic',weather:'Cold'})) {
    const [first]=recommend([top,bottom,match],{[key]:value})
    assert.equal(first.items[0],match)
    assert.ok(first.reasons[0].includes(value))
  }
  assert.match(recommend([match,bottom],{occasion:'Formal'})[0].reasons[0],/blazer/)
})
test('tone is opt-in, contrast changes ranking',()=>{
  const choices=[dress,{...dress,id:'white',color:'White'}]
  const tone='#3e241c'
  assert.equal(recommend(choices,{tone})[0].items[0],dress)
  assert.equal(recommend(choices,{tone,contrast:'High'})[0].items[0].id,'white')
  assert.equal(recommend(choices,{tone,contrast:'Low'})[0].items[0],dress)
  assert.equal(closestColor([254,254,254]),'White')
})
test('product and image references are parsed without fetching',()=>{
  for (const path of ['products/123?size=s','item.jpg']) {
    const url='https://example.invalid/'+path
    assert.equal(sourceURL(url),url)
  }
  for (const bad of ['javascript:foo','file:///test','https://user@example.invalid/']) assert.throws(()=>sourceURL(bad))
})
test('archive extracts only supported embedded image bytes, deduplicated',async()=>{
  const part='--XYZ\r\nContent-Type: image/jpeg\r\nContent-Transfer-Encoding: base64\r\n\r\nYWJj\r\n'
  const photos=archivePhotos('Content-Type: multipart/related; boundary="XYZ"\r\n\r\n'+part+part+part.replace('image/jpeg','text/html')+'--XYZ--')
  assert.equal(photos.length,1)
  assert.equal(await photos[0].text(),'abc')
  assert.deepEqual(archivePhotos('<img src="https://example.invalid/">'),[])
})
test('offline direct URL and saved product metadata prioritize matching bytes',async()=>{
  const page='https://example.invalid/shop/1'
  const image='https://example.invalid/product.png'
  const part=(url,data)=>'--XYZ\nContent-Type: image/png\nContent-Location: '+url+'\nContent-Transfer-Encoding: base64\n\n'+data+'\n'
  const text='Snapshot-Content-Location: '+page+'\nContent-Type: multipart/related; boundary=XYZ\n\n'+
    '--XYZ\nContent-Type: text/html\nContent-Transfer-Encoding: quoted-printable\n\n<meta content=3D"/product.png" property=3D"og:image">\n'+
    part('https://example.invalid/logo.png','YWJj')+part(image,'ZGVm')+'--XYZ--'
  for(const url of [page,image]) {
    const result=archiveSelection(text,url)
    assert.ok(result.match)
    assert.equal(await result.photos[0].text(),'def')
  }
  assert.equal(archiveSelection(text,page+'2').match,'')
})
test('loopback server allows app files only',async t=>{
  const app=server()
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>app.close())
  const get=path=>fetch('http://127.0.0.1:'+app.address().port+path)
  for (const path of ['/','/closet.css','/closet.mjs','/stylist.mjs']) {
    const res=await get(path)
    assert.equal(res.status,200)
    assert.match(res.headers.get('content-security-policy'),/default-src 'none'/)
  }
  for (const path of ['/models/mcn/','/.git/HEAD','/serve.mjs','/ui-test.mjs']) assert.equal((await get(path)).status,404)
})