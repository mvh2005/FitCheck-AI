// Only injected on an isolated test origin by server(true).
const $=id=>document.getElementById(id)
const wait=async predicate=>{
  for(let n=0;n<200;n++) {
    if (predicate()) return
    await new Promise(resolve=>setTimeout(resolve,20))
  }
  throw Error('Timed out: '+predicate+' '+$('status').textContent+' '+$('itemError').textContent+' '+$('photoStatus').textContent)
}
const check=(ok,name)=>{if(!ok) throw Error(name)}
const nav=name=>document.querySelector('[data-page="'+name+'"]').click()
const set=(form,name,value)=>$(form).elements.namedItem(name).value=value
const report=message=>document.body.setAttribute('data-test',message)
try {
  await wait(()=>!$('add').disabled)
  check(!$('grid').querySelector('.card'),'expected empty test origin')
  const c=document.createElement('canvas')
  c.width=c.height=100
  const ctx=c.getContext('2d')
  ctx.fillStyle='#457dc0'
  ctx.fillRect(0,0,100,100)
  const data=c.toDataURL().split(',')[1]
  const archive='Content-Type: multipart/related; boundary=XYZ\r\n\r\n--XYZ\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\n\r\n'+data+'\r\n--XYZ--'
  for(const role of ['Top','Bottom']) {
    $('add').click()
    set('item','title',role)
    set('item','role',role)
    set('item','source','https://example.invalid/products/123')
    $('saveItem').click()
    check($('itemError').textContent.includes('photo'),'link alone rejected')
    const transfer=new DataTransfer()
    transfer.items.add(role==='Top'?new File([archive],'page.mhtml'):new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'item.png',{type:'image/png'}))
    $('file').files=transfer.files
    $('file').dispatchEvent(new Event('change'))
    if(role==='Top') {
      await wait(()=>$('choices').firstChild)
      $('choices').firstChild.click()
    }
    await wait(()=>!$('photo').hidden)
    check($('item').elements.namedItem('color').value==='Blue','color estimate')
    $('saveItem').click()
    await wait(()=>!$('editor').open)
  }
  check($('grid').children.length===2,'wardrobe')
  check(document.documentElement.scrollWidth<=innerWidth,'wardrobe overflow')
  $('search').value='blue top'
  $('search').dispatchEvent(new Event('input'))
  check($('grid').children.length===1,'search by color and category')
  $('grid').firstChild.click()
  $('stylePiece').click()
  check(!$('style').hidden && $('anchor').value,'style from piece')
  $('search').value=''
  $('search').dispatchEvent(new Event('input'))
  $('tones').lastChild.click()
  set('preferences','contrast','High')
  $('preferences').requestSubmit()
  check($('results').querySelectorAll('.board img').length===2 && !document.querySelector('.figure'),'actual photos replace avatar')
  const nativeFetch=window.fetch
  let requests=0
  window.fetch=async (path,options)=>{
    if (path==='/image-status') return Response.json({enabled:true})
    if (path==='/outfit-image') {
      const labels=JSON.parse(options.body)
      check(JSON.stringify(labels)===JSON.stringify([{role:'Top',color:'Blue'},{role:'Bottom',color:'Blue'}]),'labels only')
      requests++
      return new Response(await new Promise(resolve=>c.toBlob(resolve,'image/jpeg')))
    }
    throw Error('Unexpected request')
  }
  const info=$('results').querySelector('.generate')
  await wait(()=>!info.hidden)
  info.open=true
  await wait(()=>!info.querySelector('button').hidden)
  window.confirm=()=>false
  info.querySelector('button').click()
  check(!requests,'generation needs confirmation')
  window.confirm=()=>true
  info.querySelector('button').click()
  await wait(()=>$('results').querySelector('.illustration'))
  check(requests===1,'one image request')
  window.fetch=nativeFetch
  check(document.documentElement.scrollWidth<=innerWidth,'outfit overflow')
  $('results').querySelector('button').click()
  await wait(()=>$('favorites').querySelector('article'))
  nav('saved')
  check($('summary').textContent==='2 pieces · 1 saved look','saved count')
  check($('favorites').querySelector('.illustration') && $('favorites').querySelectorAll('.board img').length===2,'saved board and mock illustration')
  check($('favorites').textContent.includes('brightness'),'explanation')
  $('profile').click()
  await wait(()=>$('profiles').open)
  const uploadFace=async color=>{
    ctx.fillStyle=color
    ctx.fillRect(0,0,c.width,c.height)
    const dt=new DataTransfer()
    dt.items.add(new File([await new Promise(resolve=>c.toBlob(resolve))],'face.png',{type:'image/png'}))
    $('faceFile').files=dt.files
    $('faceFile').dispatchEvent(new Event('change'))
    await wait(()=>!$('saveProfile').disabled && !$('face').hidden)
  }
  $('newProfile').click()
  set('create','closet','Other')
  await uploadFace('#b67a52')
  check($('create').elements.namedItem('profileTone').value==='#b67a52','initial portrait estimate')
  $('create').requestSubmit()
  await wait(()=>$('profile').textContent==='Other')
  check(!$('grid').querySelector('.card'),'separate closet')
  const selected=()=>$('preferences').elements.namedItem('tone').value
  nav('style')
  check(selected()==='#b67a52' && $('profile').querySelector('img'),'automatic swatch in Style me')
  $('profile').click()
  await wait(()=>$('profiles').open)
  await uploadFace('#603922')
  $('saveProfile').click()
  await wait(()=>!$('profiles').open)
  check(selected()==='#603922','replacement portrait')
  $('profile').click()
  await wait(()=>$('profiles').open)
  check($('create').elements.namedItem('profileTone').value==='#603922','replacement saved')
  $('clearFace').click()
  $('saveProfile').click()
  await wait(()=>!$('profiles').open)
  check(!$('profile').querySelector('img'),'profile photo removal')
  check(!selected(),'swatch reset after removal: '+selected())
  $('profile').click()
  await wait(()=>$('profiles').open)
  $('list').firstChild.click()
  await wait(()=>$('profile').textContent==='My closet')
  check($('favorites').querySelector('.illustration') && !selected(),'favorite and profile isolation')
  $('grid').firstChild.click()
  set('item','title','Edited')
  $('saveItem').click()
  await wait(()=>!$('editor').open)
  check($('favorites').textContent.includes('Edited'),'favorite updated')
  $('grid').firstChild.click()
  window.confirm=()=>true
  $('remove').click()
  await wait(()=>!$('editor').open)
  check(!$('favorites').querySelector('article'),'deletion cleanup')
  check($('summary').textContent==='1 piece · 0 saved looks','count after deletion')
  report('PASS '+innerWidth)
} catch(e) {report('FAIL '+e.message)}
