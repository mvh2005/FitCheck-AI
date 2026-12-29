export const colors = {
  Black:'#242329', Charcoal:'#535459', White:'#faf9f5', Cream:'#eadfc3',
  Tan:'#bf9469', Brown:'#70432c', Navy:'#243453', Blue:'#457dc0',
  Teal:'#287f81', Green:'#47814e', Olive:'#888444', Yellow:'#f3c94c',
  Orange:'#da7635', Red:'#b8323d', Pink:'#ea99b7', Purple:'#8456ad'
}
export const tones = ['#f8dfc7','#edc5a1','#d69f76','#b67a52','#895436','#603922','#3e241c']
export const roles = ['Top','Bottom','Dress','Layer','Shoes','Accessory']
export const occasions = ['Any','Everyday','Work','Date','Formal','Active']
export const styles = ['Any','Minimal','Classic','Streetwear','Sporty','Romantic']
export const weather = ['Any','Hot','Mild','Cold','Rainy']

function rgb(hex) {
  return hex.slice(1).match(/../g).map(x => parseInt(x,16))
}
export function closestColor(sample) {
  const distance = name => rgb(colors[name]).reduce((s,v,i)=>s+(sample[i]-v)**2,0)
  return Object.keys(colors).sort((a,b)=>distance(a)-distance(b))[0]
}
function brightness(hex) {
  const [r,g,b] = rgb(hex)
  return (299*r+587*g+114*b)/1000
}

const neutrals = new Set(['Black','White','Charcoal','Cream','Tan','Brown','Navy'])

function finishingTouch(piece,base,prefs) {
  const match=base.some(i=>i.color===piece.color)
  const tags=['occasion','style','weather'].filter(k=>prefs[k] && prefs[k]!=='Any' && prefs[k]===piece[k])
  const label=piece.role==='Shoes'?'Footwear':'Accessory'
  const palette=match?'repeats '+piece.color.toLowerCase()+' in the outfit':
    neutrals.has(piece.color)?'adds a neutral tone':'adds a '+piece.color.toLowerCase()+' accent'
  return label+' · '+piece.name+' '+palette+(tags.length?' and matches '+tags.map(k=>prefs[k]).join(' / '):'')+'.'
}

// Each criterion is normalized across the outfit so longer outfits don't
// automatically win. Unspecified tags get half credit for an active criterion.
export function evaluate(items, prefs, explain=true) {
  let score = 0
  const reasons = []
  for (const [key,weight] of [['occasion',40],['style',25],['weather',25]]) {
    const target = prefs[key]
    if (!target || target==='Any') continue
    let count=0,flexible=0
    for (const piece of items) {
      if (piece[key]===target) count++
      else if (piece[key]==='Any') flexible++
    }
    score += weight*(count+flexible/2)/items.length
    if (!explain) continue
    const misses = items.filter(i=>i[key]!==target && i[key]!=='Any')
    reasons.push(target+' ('+key+'): '+count+'/'+items.length+' tagged'+
      (flexible?', '+flexible+' flexible':'')+
      (misses.length?'. Different tag: '+misses.map(i=>i.name).join(', '):''))
  }
  const accents = new Set(items.map(i=>i.color).filter(c=>!neutrals.has(c)))
  score += accents.size<=1 ? 10 : accents.size===2 ? 5 : 0
  if (explain) reasons.push(accents.size<=1?'A neutral or single-accent palette.':accents.size+' accent colors together.')
  if (prefs.tone && prefs.contrast && prefs.contrast!=='Any') {
    const upper = items.find(i=>i.role==='Layer') || items.find(i=>['Top','Dress'].includes(i.role))
    const gap = Math.abs(brightness(colors[upper.color])-brightness(prefs.tone))/255
    score += 15*(prefs.contrast==='High'?gap:1-gap)
    if (explain) reasons.push(upper.color+' '+upper.role.toLowerCase()+' has '+Math.round(gap*100)+'% brightness difference from your swatch. You prefer '+prefs.contrast.toLowerCase()+' contrast.')
  }
  const base=items.filter(i=>!['Shoes','Accessory'].includes(i.role))
  for (const piece of items.filter(i=>['Shoes','Accessory'].includes(i.role))) {
    if (base.some(i=>i.color===piece.color)) score+=4
    else if (neutrals.has(piece.color)) score+=2
    if (explain) reasons.push(finishingTouch(piece,base,prefs))
  }
  return {score,reasons}
}

export function recommend(items,prefs) {
  const n=Math.max(1,Math.min(10,Math.floor(Number(prefs.count)||1)))
  const anchor=prefs.anchor && items.find(i=>i.id===prefs.anchor)
  if (prefs.anchor && !anchor) return []
  const byRole=role=>anchor?.role===role?[anchor]:items.filter(i=>i.role===role)
  const layers=['Cold','Rainy'].includes(prefs.weather)||anchor?.role==='Layer'?byRole('Layer'):[]
  const shoes=prefs.shoes==='off' && anchor?.role!=='Shoes'?[]:byRole('Shoes')
  const extras=prefs.accessories==='off' && anchor?.role!=='Accessory'?[]:byRole('Accessory')

  // Bound the work per stage instead of multiplying every category together.
  // For each color, only the highest-tagged accessory could improve the score.
  const width=64
  function top(candidates,limit=width) {
    return candidates.sort((a,b)=>b.score-a.score).slice(0,limit)
  }
  function rank(combo,base) {
    return {items:combo,base,score:evaluate(combo,prefs,false).score}
  }
  function expand(rows,pieces) {
    if (!pieces.length) return rows
    let next=[]
    for (const row of rows) {
      for (const piece of pieces) next.push(rank([...row.items,piece],row.base))
      if (next.length>width*8) next=top(next)
    }
    return top(next)
  }
  let bases=[]
  if (!['Top','Bottom'].includes(anchor?.role)) {
    for (const dress of byRole('Dress')) bases.push(rank([dress],[dress]))
  }
  if (anchor?.role!=='Dress') {
    const bottoms=byRole('Bottom')
    for (const shirt of byRole('Top')) {
      for (const bottom of bottoms) {
        const base=[shirt,bottom]
        bases.push(rank(base,base))
      }
      if (bases.length>width*8) bases=top(bases)
    }
  }
  const strongest=new Map()
  for (const item of extras) {
    const score=evaluate([item],{...prefs,tone:''},false).score
    if (!strongest.has(item.color) || strongest.get(item.color).score<score)
      strongest.set(item.color,{item,score})
  }
  const shortlist=expand(expand(top(bases),layers),shoes)
  const ordered=top(shortlist.map(row=>{
    if (!strongest.size) return row
    let best
    for (const {item} of strongest.values()) {
      const option=rank([...row.items,item],row.base)
      if (!best || option.score>best.score) best=option
    }
    return best
  }))
  // Prefer different core outfits. Use shoe/layer variations to fill gaps.
  const seen=new Set(),unique=[],variations=[]
  for (const row of ordered) {
    if (seen.has(row.base)) variations.push(row)
    else {seen.add(row.base);unique.push(row)}
  }
  return [...unique,...variations].slice(0,n).map(({items})=>({items,...evaluate(items,prefs)}))
}

export function sourceURL(input) {
  if (!input.trim()) return ''
  const u = new URL(input.trim())
  if (!['http:','https:'].includes(u.protocol) || u.username || u.password) throw Error('Invalid link')
  return u.href
}

// Read embedded raster photos only. Never render archive HTML or follow URLs.
function validLink(value,base) {
  if (!value) return ''
  try { return sourceURL(new URL(value,base).href) } catch { return '' }
}
function productImage(part,page) {
  const split=part.search(/\r?\n\r?\n/)
  const headers=part.slice(0,split)
  if (!/^Content-Type:\s*text\/html\b/im.test(headers)) return ''
  const location=validLink(headers.match(/^Content-Location:[ \t]*(.+)$/im)?.[1])
  if (location && location!==page) return ''
  let html=part.slice(split,split+1024*1024)
  if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(headers)) {
    html=html.replace(/=\r?\n/g,'').replace(/=([a-f0-9]{2})/gi,(_,code)=>String.fromCharCode(parseInt(code,16)))
  }
  for (const [tag] of html.matchAll(/<meta\b[^>]{1,8192}>/gi)) {
    if (!/\b(?:property|name)\s*=\s*["'](?:og:image|twitter:image)["']/i.test(tag)) continue
    const url=tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1]
    if (url) return validLink(url.replace(/&amp;/gi,'&'),page)
  }
  return ''
}
export function archiveSelection(text,input='') {
  const boundary = text.split(/\r?\n\r?\n/,1)[0].match(/boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i)
  if (!boundary) return {photos:[],match:''}
  const link=validLink(input)
  const page=validLink(text.split(/\r?\n\r?\n/,1)[0].match(/^Snapshot-Content-Location:[ \t]*(.+)$/im)?.[1])
  const parts=text.split('--'+(boundary[1]||boundary[2])).slice(1)
  let product=''
  if (page && link===page) {
    for (const part of parts) {
      product=productImage(part,page)
      if (product) break
    }
  }
  let match=''
  const photos = []
  const seen = new Set()
  for (const part of parts) {
    const split = part.search(/\r?\n\r?\n/)
    if (split<0) continue
    const headers = part.slice(0,split)
    const type = headers.match(/^Content-Type:\s*(image\/(?:jpeg|png|webp|avif))\b/im)?.[1]
    if (!type || !/^Content-Transfer-Encoding:\s*base64/im.test(headers)) continue
    const data = part.slice(split).replace(/\s/g,'')
    if (!data || seen.has(data) || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) continue
    try {
      const bytes = Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      const blob=new Blob([bytes],{type})
      const location=validLink(headers.match(/^Content-Location:[ \t]*(.+)$/im)?.[1],page||undefined)
      if (!match && location && (location===link || location===product)) {
        match=location===link?'Direct image URL':'Product metadata'
        photos.unshift(blob)
      } else photos.push(blob)
      seen.add(data)
    } catch { continue }
    if (photos.length===60) break
  }
  return {photos,match}
}
export function archivePhotos(text) {
  return archiveSelection(text).photos
}