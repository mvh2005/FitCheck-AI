import {colors} from './stylist.mjs'

// A portrait print layout. All input photos are locally stored raster data.
// Render on demand and release the canvas once the PNG has been encoded.
const layouts={
  1:[[0,0,1,1]],
  2:[[0,0,.5,1],[.5,0,.5,1]],
  3:[[0,0,.55,1],[.55,0,.45,.5],[.55,.5,.45,.5]],
  4:[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]],
  5:[[0,0,.5,.55],[.5,0,.5,.55],[0,.55,1/3,.45],[1/3,.55,1/3,.45],[2/3,.55,1/3,.45]]
}
export async function renderBoard(items,prefs) {
  if (!layouts[items.length]) throw Error('Choose an outfit with one to five pieces.')
  const images=await Promise.all(items.map(async piece=>{
    if (!piece.photo.startsWith('data:image/jpeg;base64,')) throw Error('Local photo required.')
    const image=new Image()
    image.src=piece.photo
    await image.decode()
    return image
  }))
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=2560
  const g=canvas.getContext('2d',{alpha:false})
  if (!g) throw Error('Canvas not available')
  const ink='#203e32',paper='#f6f4eb',butter='#ffefaf'
  function rect(x,y,w,h,fill,round=0) {
    g.fillStyle=fill
    g.beginPath()
    g.roundRect(x,y,w,h,round)
    g.fill()
  }
  function label(text,x,y,font,color=ink,align='left') {
    g.fillStyle=color
    g.textAlign=align
    g.font=font
    g.fillText(text,x,y)
  }
  rect(0,0,2048,2560,paper)
  rect(0,0,2048,388,ink)
  label('FitCheck',96,120,'bold 70px Georgia',paper)
  label('✦',382,101,'52px Georgia',butter)
  label('PERSONAL COLLECTION',1952,110,'bold 35px Arial',paper,'right')
  const title=prefs.occasion && prefs.occasion!=='Any'?prefs.occasion:'Everyday'
  label(title+' edit',92,302,'italic 146px Georgia',butter)
  const tags=[prefs.style,prefs.weather].filter(t=>t && t!=='Any')
  label(tags.join('   /   ') || 'From my wardrobe',1952,292,'46px Georgia',paper,'right')
  for (const [index,photo] of images.entries()) {
    const [a,b,c,d]=layouts[items.length][index]
    const x=88+1900*a,y=448+1900*b,w=1900*c-28,h=1900*d-28
    rect(x,y,w,h,'#ffffff',36)
    const scale=Math.min((w-72)/photo.naturalWidth,(h-168)/photo.naturalHeight)
    const width=photo.naturalWidth*scale,height=photo.naturalHeight*scale
    g.imageSmoothingQuality='high'
    g.drawImage(photo,x+(w-width)/2,y+(h-102-height)/2,width,height)
    const piece=items[index]
    const cy=y+h-72
    rect(x+42,cy-21,42,42,colors[piece.color],21)
    label(piece.color+' '+piece.role.toLowerCase(),x+106,cy+14,'bold 40px Arial')
    label('0'+(index+1),x+w-42,cy+14,'italic 42px Georgia','#707e74','right')
  }
  const palette=[...new Set(items.map(i=>colors[i.color]))]
  label('OUTFIT PALETTE',94,2461,'bold 36px Arial')
  palette.forEach((color,i)=>rect(1948-100*(palette.length-i),2405,78,78,color,39))
  try {
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Cannot encode this image.')),'image/png'))
  } finally {canvas.width=canvas.height=0}
}

export function openBoard(items,prefs) {
  const dialog=document.getElementById('printBoard')
  const status=document.getElementById('printStatus')
  const image=document.getElementById('printPreview')
  const link=document.getElementById('downloadBoard')
  const token=Symbol()
  dialog.renderToken=token
  link.hidden=image.hidden=true
  status.textContent='Preparing your look…'
  dialog.showModal()
  dialog.onclose=()=>{
    if (dialog.open) return
    dialog.renderToken=null
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href)
    link.removeAttribute('href')
    image.removeAttribute('src')
  }
  renderBoard(items,prefs).then(blob=>{
    if (!dialog.open || dialog.renderToken!==token) return
    image.src=link.href=URL.createObjectURL(blob)
    link.hidden=image.hidden=false
    status.textContent='2048 × 2560 PNG · Made on this device from your garment photos.'
  }).catch(()=>{
    if (dialog.renderToken===token) status.textContent='Could not render the board. Check each photo and try again.'
  })
}