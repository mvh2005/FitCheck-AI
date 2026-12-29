import {colors,tones,roles,occasions,styles,weather,closestColor,recommend,evaluate,sourceURL,archiveSelection} from './stylist.mjs'

import {importLink} from './import.mjs'
import {openBoard} from './board.mjs'

const $ = id=>document.getElementById(id)
const item = $('item'), prefs = $('preferences')
const field = (form,name)=>form.elements.namedItem(name)
const node = (tag,text,cls)=>{
  const el = document.createElement(tag)
  if (text!=null) el.textContent=text
  if (cls) el.className=cls
  return el
}
function button(label,action,cls) {
  const b = node('button',label,cls)
  b.type='button'
  b.onclick=action
  return b
}
function photo(piece) {
  const img = node('img',null,piece.role)
  img.alt=piece.name
  img.src=piece.photo
  return img
}
import {portrait,estimateTone} from './profile.mjs'

let db,closet,looks=[],editing,imageData='',generation=0,objectURLs=[]
function request(req) {
  return new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
const readClosets=()=>db.transaction('closets').objectStore('closets')
function save(next,create=false) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('closets','readwrite')
    const store=tx.objectStore('closets')
    tx.oncomplete=()=>resolve(next)
    tx.onabort=()=>reject(Error('Could not save. Reload if another tab made changes, or check browser storage.'))
    if (create) store.add(next)
    else {
      const check=store.get(next.id)
      check.onsuccess=()=>{
        if (check.result?.version!==next.version) return tx.abort()
        next.version++
        store.put(next)
      }
    }
  })
}
const fresh=id=>({id,items:[],saved:[],version:0})
async function update(changes) {
  const current=closet
  try {
    const saved=await save({...current,...changes})
    if (closet!==current) return false
    closet=saved
    $('status').textContent=''
    render()
    return true
  } catch(err) {
    $( $('editor').open?'itemError':'status').textContent=err.message
    return false
  }
}
function switchTo(next) {
  closet=next
  try { localStorage.setItem('fitcheck-active-closet',next.id) } catch {}
  looks=[]
  $('filter').value=''
  $('search').value=''
  $('anchor').value=''
  prefs.reset()
  useProfileTone()
  $('profile').textContent=next.id
  $('status').textContent=''
  page('wardrobe')
  render()
}
function page(name) {
  for (const b of document.querySelectorAll('[data-page]')) {
    const active=b.dataset.page===name
    $(b.dataset.page).hidden=!active
    if (active) b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  }
}
function renderPreview() {
  const pieces=closet.items
  const preview=$('preview')
  preview.querySelector('svg').style.display=pieces.length?'none':'block'
  preview.querySelectorAll('img').forEach(img=>img.remove())
  for (const piece of pieces.slice(0,3)) preview.append(photo(piece))
  const photoData=closet.profile?.photo
  $('profile').textContent=closet.id
  if (photoData) $('profile').prepend(photo({photo:photoData,name:''}))
  $('setup').hidden=!!photoData
  $('extrasHint').textContent=['Shoes','Accessory'].map((role,index)=>{
    const n=pieces.filter(p=>p.role===role).length
    return (index?'Accessories':'Footwear')+' · '+n+' available'
  }).join('   /   ')
}
function render() {
  const {items,saved}=closet
  $('summary').textContent=items.length+(items.length===1?' piece':' pieces')+
    ' · '+saved.length+(saved.length===1?' saved look':' saved looks')
  renderPreview()
  const selected=$('anchor').value
  $('anchor').replaceChildren(new Option('Any piece', ''),...items.map(i=>new Option(i.name+' · '+i.role,i.id)))
  $('anchor').value=items.some(i=>i.id===selected)?selected:''
  lockAnchor()
  renderGrid()
  renderLooks()
}
function lockAnchor() {
  const pinned=closet.items.find(i=>i.id===$('anchor').value)
  for (const [name,role] of [['shoes','Shoes'],['accessories','Accessory']]) {
    const input=field(prefs,name)
    input.disabled=pinned?.role===role
    if (input.disabled) input.checked=true
  }
}
function renderGrid() {
  const {items}=closet
  const search=$('search').value.toLowerCase().trim().split(/\s+/)
  const filtered=items.filter(i=>{
    if ($('filter').value && i.role!==$('filter').value) return false
    const words=[i.name,i.role,i.color,i.style,i.occasion,i.weather].join(' ').toLowerCase()
    return search.every(word=>words.includes(word))
  })
  $('pieceCount').textContent=filtered.length===items.length?'All pieces':filtered.length+' of '+items.length+' pieces'
  $('grid').replaceChildren(...filtered.map(piece=>{
    const card=button('',()=>edit(piece),'card')
    const label=node('span',piece.color+' · '+piece.role)
    const dot=node('i')
    dot.style.background=colors[piece.color]
    label.prepend(dot)
    const thumbnail=photo(piece)
    thumbnail.loading='lazy'
    card.append(thumbnail,node('b',piece.name),label)
    return card
  }))
  if (!filtered.length) $('grid').append(node('p',items.length?'No pieces match these filters.':'Start with a dress or a top and bottom to build your first look.','empty'))
 }
function renderLooks() {
  const {saved}=closet
  $('favorites').replaceChildren(...saved.map(s=>lookCard(s,true)))
  if (!saved.length) $('favorites').append(node('p','Choose Style me to find and save your first outfit.','empty'))
  $('results').replaceChildren(...looks.map(s=>lookCard(s,false)))
}
let generating=false,imagesEnabled=false
async function checkImages() {
  try {
    const response=await fetch('/image-status',{cache:'no-store',credentials:'omit',redirect:'error'})
    imagesEnabled=response.ok && (await response.json()).enabled===true
  } catch {imagesEnabled=false}
  for (const info of document.querySelectorAll('.generate')) info.hidden=!imagesEnabled
}
checkImages()
window.addEventListener('online',checkImages)
window.addEventListener('offline',()=>{
  imagesEnabled=false
  for (const info of document.querySelectorAll('.generate')) info.hidden=true
})
async function illustrate(look,items,status,trigger) {
  if (generating) { status.textContent='An image is already in progress.'; return }
  const labels=items.map(({role,color})=>({role,color}))
  if (!confirm('Send only these labels to OpenAI for one billable 2048 × 2048 image at maximum quality?\n\n'+labels.map(p=>p.color+' '+p.role).join(', ')+'\n\nNo photos, names or profile data will be sent.')) return
  const owner=closet.id
  trigger.disabled=generating=true
  status.textContent='Generating an illustration…'
  try {
    const res=await fetch('/outfit-image',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json','X-FitCheck-Confirm':'generate'},
      body:JSON.stringify(labels),signal:AbortSignal.timeout(250000)})
    if (!res.ok) throw Error(res.status===404?'Start the updated local server with --images.':(await res.text()).slice(0,180))
    const blob=await res.blob()
    if (blob.type!=='image/jpeg' || blob.size>12000000) throw Error('Invalid image response.')
    const bitmap=await createImageBitmap(blob)
    const canvas=node('canvas')
    canvas.width=canvas.height=2048
    canvas.getContext('2d').drawImage(bitmap,0,0,2048,2048)
    bitmap.close()
    if (closet.id!==owner || !items.every(item=>closet.items.includes(item))) return
    const illustration=canvas.toDataURL('image/jpeg',.94)
    looks=looks.map(s=>s.key===look.key?{...s,illustration}:s)
    if (closet.saved.some(s=>s.key===look.key)) {
      await update({saved:closet.saved.map(s=>s.key===look.key?{...s,illustration}:s)})
    } else render()
  } catch(err) {
    status.textContent=err.name==='TypeError'?'Connect to the local image server and try again.':err.message
  } finally {generating=false;trigger.disabled=false}
}
function lookCard(s,favorite) {
  const items=s.ids.map(id=>closet.items.find(i=>i.id===id))
  const box=node('article',null,'panel look')
  const details=node('div')
  const board=node('div',null,'board')
  for(const piece of items) {
    const tile=node('figure')
    tile.append(photo(piece),node('figcaption',piece.role))
    board.append(tile)
  }
  const list=node('ul')
  list.append(...evaluate(items,s.prefs).reasons.map(reason=>node('li',reason)))
  const saved=closet.saved.find(f=>f.key===s.key)
  const toggle=button(favorite?'Remove from saved':saved?'✓ Saved':'♡ Save outfit',async()=>{
    if (favorite) await update({saved:closet.saved.filter(f=>f.key!==s.key)})
    else if (!saved) await update({saved:[s,...closet.saved]})
  },'saveLook')
  toggle.disabled=!!saved&&!favorite
  details.append(node('small','FROM YOUR CLOSET'),node('h2',items.map(i=>i.name).join(' + ')),list,toggle)
  details.append(button('View & export',()=>openBoard(items,s.prefs),'exportLook'))
  const visuals=node('div',null,'visuals')
  const illustration=saved?.illustration||s.illustration
  if (illustration) {
    const img=photo({photo:illustration,name:'AI illustration of the outfit colors and categories',role:'illustration'})
    visuals.append(img,node('p','AI illustration · Actual pieces below'))
  }
  visuals.append(board)
  const info=node('details',null,'generate')
  info.append(node('summary','GPT Image illustration'))
  info.hidden=!imagesEnabled
  const status=node('p')
  status.setAttribute('role','status')
  const hint=node('p','Optional paid preview · 2048 × 2048 at maximum quality. Only categories and colors are sent. Details may differ from your pieces.')
  const trigger=button(illustration?'Generate again':'Generate illustration',()=>illustrate(s,items,status,trigger))
  info.append(hint,trigger,status)
  details.append(info)
  box.append(visuals,details)
  return box
}
prefs.oninput=e=>{
  if (e.target.id==='anchor') lockAnchor()
  if (['tone','contrast'].includes(e.target.name)) $('toneHint').textContent='Changes here apply to this search only.'
  field(prefs,'contrast').disabled=!field(prefs,'tone').value
  looks=[]
  $('results').replaceChildren()
}
prefs.onsubmit=e=>{
  e.preventDefault()
  if (!closet) return
  const options=Object.fromEntries(new FormData(prefs))
  for (const key of ['accessories','shoes']) options[key]=field(prefs,key).checked?'on':'off'
  looks=recommend(closet.items,options).map(({items})=>{
    const ids=items.map(i=>i.id)
    return {ids,key:ids.join('/'),prefs:options}
  })
  render()
  const note=looks.length?'Showing '+looks.length+' of '+options.count+' requested looks.':options.anchor?'Add the missing pieces to complete this look or select Any piece.':'Add a dress or both a top and bottom first.'
  $('results').prepend(node('p',note))
  $('results').scrollIntoView({block:'nearest'})
}

function clearChoices() {
  objectURLs.forEach(url=>URL.revokeObjectURL(url))
  objectURLs=[]
  $('choices').replaceChildren()
}
function edit(piece) {
  editing=piece
  item.reset()
  $('itemError').textContent=$('photoStatus').textContent=''
  $('editorTitle').textContent=piece?'Edit piece':'Add clothing'
  $('remove').hidden=$('stylePiece').hidden=!piece
  imageData=piece?.photo||''
  $('photo').hidden=!imageData
  if (piece) {
    $('photo').src=imageData
    for (const key of ['role','color','style','occasion','weather','source','title'])
      field(item,key).value=key==='title'?piece.name:piece[key]
  }
  $('editor').showModal()
}
$('stylePiece').onclick=()=>{
  if (!editing) return
  $('anchor').value=editing.id
  $('anchor').dispatchEvent(new Event('input',{bubbles:true}))
  $('editor').close()
  page('style')
  $('anchor').focus()
}
$('editor').onclose=()=>{
  if ($('editor').open) return
  cancelRemote()
  generation++
  clearChoices()
  imageData=''
  $('photo').removeAttribute('src')
  item.reset()
  editing=null
  $('saveItem').disabled=false
}
let transfer
const fallback=' Paste a photo, upload an image or choose a saved .mhtml page instead.'
function cancelRemote() {
  transfer?.abort()
  transfer=null
  $('import').disabled=false
  $('saveItem').disabled=false
}
const sourceField=field(item,'source')
sourceField.oninput=()=>{
  if (transfer) {
    cancelRemote()
    generation++
    $('photoStatus').textContent=''
  }
}
$('import').onclick=()=>readLink(sourceField.value)
async function readLink(url) {
  cancelRemote()
  clearChoices()
  const token=++generation
  transfer=new AbortController()
  $('import').disabled=$('saveItem').disabled=true
  $('itemError').textContent=''
  $('photoStatus').textContent='Reading link…'
  try {
    const result=await importLink(url,{signal:transfer.signal})
    if (token!==generation) return
    await importFile(result.blob,result)
  } catch(err) {
    if (token===generation) $('photoStatus').textContent=err.message+fallback
  } finally {
    if (token===generation) {
      transfer=null
      $('import').disabled=$('saveItem').disabled=false
    }
  }
}
async function importFile(file,remote=null) {
  if (!file) return
  if (!remote) cancelRemote()
  const token=remote?generation:++generation
  $('saveItem').disabled=true
  $('photoStatus').textContent='Reading locally…'
  $('itemError').textContent=''
  clearChoices()
  try {
    if (file.size>30*1024*1024) throw Error('Choose a file up to 30 MB.')
    if (/\.mhtml?$/i.test(file.name||'')) {
      const {photos:options,match}=archiveSelection(await file.text(),field(item,'source').value)
      if (token!==generation) return
      if (!options.length) throw Error('No supported photos in the archive. Try a screenshot instead.')
      for (const blob of options) {
        const url=URL.createObjectURL(blob)
        objectURLs.push(url)
        const b=button('',()=>importFile(blob))
        const image=photo({name:'Select image '+objectURLs.length,photo:url})
        image.loading='lazy'
        b.append(image)
        if (match && objectURLs.length===1) b.append(node('span',' Suggested'))
        $('choices').append(b)
      }
      $('photoStatus').textContent=(match?match+' matched the first image. ':'')+'Choose a photo above. Archives can include unrelated images.'
      return
    }
    if (!/^image\/(jpeg|png|webp|avif)$/i.test(file.type)) throw Error('Choose JPEG, PNG, WebP or AVIF.')
    const bitmap=await createImageBitmap(file)
    try {
      if (token!==generation) return
      if (bitmap.width*bitmap.height>40000000) throw Error('Image exceeds 40 megapixels.')
      const canvas=node('canvas')
      const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
      canvas.width=Math.max(1,Math.round(bitmap.width*scale))
      canvas.height=Math.max(1,Math.round(bitmap.height*scale))
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const size=Math.max(1,Math.floor(Math.min(canvas.width,canvas.height)/5))
      const pixels=ctx.getImageData((canvas.width-size)/2,(canvas.height-size)/2,size,size).data
      const mean=[0,0,0]
      for(let i=0;i<pixels.length;i+=4) for(let c=0;c<3;c++) mean[c]+=pixels[i+c]/(size*size)
      field(item,'color').value=closestColor(mean)
      imageData=canvas.toDataURL('image/jpeg',.92)
      $('photo').src=imageData
      $('photo').hidden=false
      $('photoStatus').textContent='Photo ready. Check the suggested color.'
      if (remote) {
        const title=field(item,'title'),category=field(item,'role')
        if (!title.value.trim()) title.value=remote.title||'Imported piece'
        if (!category.value) category.value=remote.role
        if (!editing && remote.role && category.value===remote.role) {
          $('saveItem').disabled=false
          item.requestSubmit()
        } else {
          $('photoStatus').textContent='Photo ready. Check the name and category, then save.'
        }
      }
    } finally { bitmap.close() }
  } catch(err) {
    if (token===generation) $('photoStatus').textContent=(err instanceof DOMException?'Unable to decode this photo.':err.message)+(remote?fallback:'')
  } finally {
    if (token===generation) $('saveItem').disabled=false
  }
}
$('file').onchange=e=>importFile(e.target.files[0])
$('editor').onpaste=e=>{
  const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'))
  if (file) { e.preventDefault(); importFile(file) }
}
item.onsubmit=async e=>{
  e.preventDefault()
  if (!imageData) return $('itemError').textContent='Import or attach a photo before saving.'
  const {title,source,role,color,occasion,style,weather}=Object.fromEntries(new FormData(item))
  if (!title.trim()) return $('itemError').textContent='Enter a piece name.'
  let url
  try {url=sourceURL(source)} catch {return $('itemError').textContent='Use an HTTP or HTTPS link without credentials.'}
  const piece={id:editing?.id||crypto.randomUUID(),name:title.trim(),source:url,photo:imageData,role,color,occasion,style,weather}
  const items=editing?closet.items.map(i=>i.id===piece.id?piece:i):[piece,...closet.items]
  const saved=editing && editing.role!==role ? closet.saved.filter(s=>!s.ids.includes(piece.id)):
    editing && editing.color!==color ? closet.saved.map(s=>s.ids.includes(piece.id)?{...s,illustration:undefined}:s):closet.saved
  if (saved.length<closet.saved.length && !confirm('Changing category removes '+(closet.saved.length-saved.length)+' affected saved outfit(s). Continue?')) return
  looks=[]
  $('filter').value=$('search').value=''
  if (await update({items,saved})) $('editor').close()
}
$('remove').onclick=async()=>{
  const saved=closet.saved.filter(s=>!s.ids.includes(editing.id))
  if (!confirm('Delete this piece and '+(closet.saved.length-saved.length)+' affected saved outfit(s)?')) return
  looks=[]
  if (await update({items:closet.items.filter(i=>i.id!==editing.id),saved})) $('editor').close()
}
let draft={},creating=false,portraitToken=0
function useProfileTone() {
  const tone=closet.profile?.tone||''
  for (const choice of field(prefs,'tone')) choice.checked=choice.value===tone
  field(prefs,'contrast').disabled=!tone
  field(prefs,'contrast').value=tone?'High':'Any'
  $('toneHint').textContent=tone?'Your profile swatch is selected with high contrast. Adjust either setting below.':'Choose a swatch or add a photo in your profile.'
}
function showDraft(message) {
  $('face').hidden=!draft.photo
  if (draft.photo) $('face').src=draft.photo
  else $('face').removeAttribute('src')
  $('faceEmpty').hidden=!!draft.photo
  $('clearFace').hidden=!draft.photo
  $('chooseFace').textContent=draft.photo?'Change photo':'Choose photo'
  for (const choice of field($('create'),'profileTone')) choice.checked=choice.value===(draft.tone||'')
  $('faceStatus').textContent=message||(draft.photo?'Check your swatch or tap your cheek in the photo to resample.':'Photo optional. You can also choose a swatch below.')
  $('saveProfile').disabled=false
}
function profileMode(create) {
  portraitToken++
  creating=create
  draft=create?{}:{...closet.profile}
  $('create').reset()
  $('newName').hidden=$('backProfile').hidden=!create
  field($('create'),'closet').disabled=!create
  $('switcher').hidden=create
  $('profileHeading').textContent=create?'Create a profile':closet.id
  $('saveProfile').textContent=create?'Create profile':'Save profile'
  $('createError').textContent=''
  showDraft()
}
$('setup').onclick=()=>$('profile').click()
$('profile').onclick=async()=>{
  const ids=await request(readClosets().getAllKeys())
  $('list').replaceChildren(...ids.map(id=>button(id,async()=>{
    switchTo(await request(readClosets().get(id)))
    $('profiles').close()
  })))
  profileMode(false)
  $('profiles').showModal()
}
$('newProfile').onclick=()=>profileMode(true)
$('backProfile').onclick=()=>profileMode(false)
$('profiles').onclose=()=>{
  if ($('profiles').open) return
  portraitToken++
  draft={}
  $('face').removeAttribute('src')
  $('create').reset()
}
$('chooseFace').onclick=()=>$('faceFile').click()
$('portrait').onclick=e=>{
  if (!draft.photo || !e.detail) return $('chooseFace').click()
  const box=$('face').getBoundingClientRect()
  const canvas=node('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.drawImage($('face'),0,0,256,256)
  draft.tone=estimateTone(ctx.getImageData(0,0,256,256),[(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height])
  showDraft('Sampled where you tapped. Check the swatch below.')
}
$('clearFace').onclick=()=>{
  portraitToken++
  draft={}
  $('faceFile').value=''
  showDraft('Photo and swatch will be cleared when you save.')
}
$('takeFace').onclick=()=>$('cameraFile').click()
$('cameraFile').onchange=$('faceFile').onchange=async e=>{
  const file=e.target.files[0]
  if (!file) return
  const token=++portraitToken
  $('saveProfile').disabled=true
  $('faceStatus').textContent='Estimating on this device…'
  try {
    const {photo,tone}=await portrait(file)
    if (token!==portraitToken) return
    draft={photo,tone}
    showDraft(tone?'Estimated from the photo. Tap a cheek to refine it or pick another shade.':'No clear sample. Tap a cheek in the photo or choose a swatch.')
  } catch(err) {
    if (token===portraitToken) showDraft(err instanceof DOMException?'Unable to read this photo.':err.message)
  } finally { if (token===portraitToken) e.target.value='' }
}
$('create').onsubmit=async e=>{
  e.preventDefault()
  if ($('saveProfile').disabled) return
  const id=creating?field($('create'),'closet').value.trim():closet.id
  if (!id) return $('createError').textContent='Enter a profile name.'
  const profile={photo:draft.photo||'',tone:field($('create'),'profileTone').value}
  const newProfile=creating
  $('saveProfile').disabled=true
  try {
    const next=await save({...(newProfile?fresh(id):closet),profile},newProfile)
    if (newProfile) switchTo(next)
    else {
      closet=next
      looks=[]
      useProfileTone()
      render()
    }
    $('profiles').close()
  } catch { $('createError').textContent='Check browser storage and use a unique profile name. Reload if another tab made changes.' }
  finally { $('saveProfile').disabled=false }
}
function populate(select,values) {
  for (const value of values) select.add(new Option(value,value))
}
for (const [name,values] of Object.entries({style:styles,occasion:occasions,weather})) {
  for (const form of [item,prefs]) populate(field(form,name),values)
}
field(item,'role').add(new Option('Choose…',''))
field(item,'role').required=true
populate(field(item,'role'),roles)
populate($('filter'),roles)
populate(field(item,'color'),Object.keys(colors))
for (const [i,color] of ['',...tones].entries()) {
  const label=node('label',i?'':'Off')
  label.style.backgroundColor=color
  const radio=node('input')
  radio.type='radio'
  radio.name='tone'
  radio.value=color
  radio.defaultChecked=!i
  radio.setAttribute('aria-label',i?'Tone '+i+' of 7 from light to dark':'No tone')
  label.append(radio)
  $('tones').append(label)
  const copy=label.cloneNode(true)
  copy.querySelector('input').name='profileTone'
  $('profileTones').append(copy)
}
for (const b of document.querySelectorAll('[data-page]')) b.onclick=()=>page(b.dataset.page)
for (const b of document.querySelectorAll('.close')) b.onclick=()=>b.closest('dialog').close()
$('add').onclick=()=>edit(null)
$('filter').onchange=renderGrid
$('search').oninput=renderGrid
try {
  const open=indexedDB.open('fitcheck-closets-v1',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('closets',{keyPath:'id'})
  db=await request(open)
  let active
  try {active=localStorage.getItem('fitcheck-active-closet')} catch {}
  const last=active && await request(readClosets().get(active))
  switchTo(last || await request(readClosets().get('My closet')) || await save(fresh('My closet'),true))
  $('add').disabled=$('profile').disabled=false
} catch {
  $('status').textContent='Could not open this closet. Enable browser storage and reload.'
}

// Never install the instrumented test page as an app shell.
if (!document.querySelector('script[src="/ui-test.mjs"]')) {
  $('offline').textContent='Offline shell unavailable. Use HTTPS or localhost in a supported browser.'
  if (window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
      .then(()=>{ $('offline').textContent='Ready offline · Link imports need a connection.' })
      .catch(()=>{ $('offline').textContent='Could not install offline files. Reopen online to retry.' })
  }
}
