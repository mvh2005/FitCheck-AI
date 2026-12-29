import test from 'node:test'
import assert from 'node:assert/strict'
import {recommend} from './stylist.mjs'
import {estimateTone} from './profile.mjs'
import {inferRole} from './import.mjs'
import {outfitPrompt} from './outfit-image.mjs'
import {server} from './serve.mjs'

const piece=(role,color,occasion='Any')=>({role,color,occasion,name:color+' '+role,style:'Any',weather:'Any'})
test('ranks wardrobe footwear and one accessory and supports opting out',()=>{
  const dress=piece('Dress','Navy')
  const bestShoe=piece('Shoes','Navy','Work')
  const bestBag=piece('Accessory','Tan','Work')
  const wardrobe=[dress,piece('Shoes','Pink','Active'),bestShoe,
    piece('Accessory','Tan','Active'),piece('Accessory','Purple','Active'),bestBag]
  const [{items,reasons}]=recommend(wardrobe,{occasion:'Work'})
  assert.deepEqual(items,[dress,bestShoe,bestBag])
  assert.ok(reasons.some(r=>r.includes('Footwear')&&r.includes('repeats navy')))
  assert.ok(reasons.some(r=>r.includes('Accessory')&&r.includes('Work')))
  assert.deepEqual(recommend(wardrobe,{accessories:'off',shoes:'off'})[0].items,[dress])
  assert.deepEqual(recommend([dress],{})[0].items,[dress])
  assert.deepEqual(recommend([bestShoe,bestBag],{}),[])
  assert.equal(inferRole('Leather crossbody bag'),'Accessory')
  assert.equal(inferRole('Tan sneakers'),'Shoes')
})
test('sampling resists isolated pixels and reports no estimate on a gray photo',()=>{
  const data=new Uint8ClampedArray(100*100*4)
  for (let i=0;i<data.length;i+=4) data.set([100,100,100,255],i)
  const image={data,width:100,height:100}
  assert.equal(estimateTone(image),'')
  for (let i=0;i<data.length;i+=4) data.set(i%24===0?[255,255,255,255]:[137,84,54,255],i)
  assert.equal(estimateTone(image),'#895436')
  assert.equal(estimateTone(image,[.55,.4]),'#895436')
})
test('anchor and variety retain different outfits before shoe variants',()=>{
  const items=[piece('Dress','Navy'),piece('Dress','Black'),piece('Shoes','Navy'),piece('Shoes','Black'),piece('Accessory','Tan'),piece('Layer','Red')].map((p,i)=>({...p,id:String(i)}))
  const batch=recommend(items,{count:3})
  assert.equal(batch.length,3)
  assert.notEqual(batch[0].items[0].id,batch[1].items[0].id)
  for (const anchor of items) {
    const results=recommend(items,{anchor:anchor.id,count:5})
    assert.ok(results.length && results.every(r=>r.items.includes(anchor)))
  }
  assert.deepEqual(recommend(items,{anchor:'missing'}),[])
})
test('large closets return bounded valid results with an anchored shirt',()=>{
  const closet=['Top','Bottom','Layer','Shoes','Accessory'].flatMap(role=>
    Array.from({length:100},(_,i)=>({...piece(role,i%2?'Tan':'Navy'),id:role+i})))
  const results=recommend(closet,{count:10,anchor:'Top99',weather:'Cold'})
  assert.equal(new Set(results.map(r=>r.items.map(i=>i.id).join('/'))).size,10)
  assert.ok(results.every(r=>r.items.length===5 && r.items[0].id==='Top99'))
})
const labels=[{color:'Cream',role:'Top'},{color:'Blue',role:'Bottom'}]
test('generation accepts only known category and palette enums for complete looks',()=>{
  assert.match(outfitPrompt(labels),/Cream Top, Blue Bottom/)
  for(const bad of [[],[labels[0]],null,[...labels,labels[0]],labels.map(i=>({...i,photo:'secret'})),
    labels.map(i=>({...i,color:'free text'})),labels.map(i=>({...i,name:'Private'})),
    labels.map(i=>({...i,tone:'#fff'})),labels.map(i=>({...i,role:'face'}))]) assert.equal(outfitPrompt(bad),null)
})
async function fixture(t,images) {
  const app=server(false,images)
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>app.close())
  const origin='http://127.0.0.1:'+app.address().port
  return (body=labels,headers={})=>fetch(origin+'/outfit-image',{method:'POST',
    headers:{'Content-Type':'application/json','X-FitCheck-Confirm':'generate',origin,...headers},body:JSON.stringify(body)})
}
test('image endpoint defaults off',async t=>{
  const send=await fixture(t)
  assert.equal((await send()).status,503)
})
test('image endpoint enforces same-origin opt-in and sends only allowlisted labels',async t=>{
  const calls=[]
  const send=await fixture(t,{key:'fixture-only',fetcher:async(url,options)=>{
    calls.push({url,body:JSON.parse(options.body)})
    return Response.json({data:[{b64_json:'/9j/AA=='}]})
  }})
  assert.equal((await send(labels,{origin:'https://example.invalid'})).status,403)
  assert.equal((await send(labels,{'X-FitCheck-Confirm':'no'})).status,403)
  assert.equal((await send(labels.map(i=>({...i,photo:'private'})))).status,400)
  assert.equal((await send('x'.repeat(1500))).status,413)
  assert.equal(calls.length,0)
  const result=await send()
  assert.equal(result.status,200)
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://api.openai.com/v1/images/generations')
  assert.deepEqual(calls[0].body,{model:'gpt-image-2.5-sunburst',prompt:outfitPrompt(labels),size:'2048x2048',quality:'max',output_format:'jpeg',n:1})
  assert.equal((await send()).status,429)
})