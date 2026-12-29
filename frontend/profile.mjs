import {tones} from './stylist.mjs'

function median(values) {
  return values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
}

// Sample a centered portrait, or just the area the user selected. This estimates
// the photographed color, not identity. Ignore transparent, clipped and gray pixels.
export function estimateTone(image,point) {
  const {data,width,height}=image
  const samples=[]
  const radius=Math.max(1,Math.floor(width*.035))
  for (const [x,y] of point?[point]:[[.37,.55],[.63,.55],[.5,.32]]) {
    const cx=Math.round(x*width),cy=Math.round(y*height)
    for(let j=Math.max(0,cy-radius);j<Math.min(height,cy+radius);j++) {
      for(let i=Math.max(0,cx-radius);i<Math.min(width,cx+radius);i++) {
        const k=(j*width+i)*4
        const r=data[k],g=data[k+1],b=data[k+2]
        if (data[k+3]<220 || r<20 || (r>248 && b>235)) continue
        if (!point && (r-b<6 || g>r+8 || b>g+15)) continue
        samples.push([r,g,b])
      }
    }
  }
  if (samples.length<Math.max(3,radius**2)) return ''
  const rgb=[0,1,2].map(c=>median(samples.map(s=>s[c])))
  const distance=t=>rgb.reduce((sum,v,c)=>sum+(v-parseInt(t.slice(1+c*2,3+c*2),16))**2,0)
  return [...tones].sort((a,b)=>distance(a)-distance(b))[0]
}

export async function portrait(file) {
  if (!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type) || file.size>12*1024*1024)
    throw Error('Choose a JPEG, PNG, WebP or AVIF photo up to 12 MiB.')
  const bitmap=await createImageBitmap(file)
  try {
    if (bitmap.width*bitmap.height>40000000) throw Error('Choose a smaller portrait.')
    const size=Math.min(bitmap.width,bitmap.height)
    let cx=bitmap.width/2,cy=bitmap.height/2,side=size
    if ('FaceDetector' in window) {
      const faces=await new window.FaceDetector({fastMode:true}).detect(bitmap).catch(()=>[])
      if (faces.length>1) throw Error('Choose a portrait of one person.')
      if (faces.length===1) {
        const b=faces[0].boundingBox
        cx=b.x+b.width/2
        cy=b.y+b.height/2
        side=Math.min(size,Math.max(b.width,b.height)*1.36)
      }
    }
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const ctx=canvas.getContext('2d')
    const left=Math.max(0,Math.min(cx-side/2,bitmap.width-side))
    const top=Math.max(0,Math.min(cy-side/2,bitmap.height-side))
    ctx.drawImage(bitmap,left,top,side,side,0,0,256,256)
    const pixels=ctx.getImageData(0,0,256,256)
    return {photo:canvas.toDataURL('image/jpeg',.86),tone:estimateTone(pixels),pixels}
  } finally {bitmap.close()}
}