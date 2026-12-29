import {sourceURL} from './stylist.mjs'

export const limits={'text/html':1024*1024,'image/png':12*1024*1024,'image/jpeg':12*1024*1024,
  'image/webp':12*1024*1024,'image/avif':12*1024*1024}

function checkedURL(input) {
  try {
    const url=sourceURL(input)
    if (url && url.length<=4096) return url
  } catch {}
  throw Error('Use a public HTTP(S) link without a username or password.')
}

function matchesType(bytes,type) {
  const ascii=(start,n)=>String.fromCharCode(...bytes.subarray(start,start+n))
  if (type==='image/png') return ascii(0,8)==='\x89PNG\r\n\x1a\n'
  if (type==='image/jpeg') return ascii(0,3)==='\xff\xd8\xff'
  if (type==='image/webp') return ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP'
  if (type==='image/avif') return ascii(4,4)==='ftyp' && ['avif','avis'].includes(ascii(8,4))
  return false
}

function productMetadata(html,base) {
  // Template contents have an inert owner document. Never attach or clone them.
  const template=document.createElement('template')
  template.innerHTML=html
  const root=template.content
  const meta=new Map()
  for (const tag of root.querySelectorAll('meta')) {
    const key=(tag.getAttribute('property')||tag.name||tag.getAttribute('itemprop')||'').toLowerCase()
    if (!meta.has(key) && tag.content.trim()) meta.set(key,tag.content.trim())
  }
  const title=meta.get('og:title')||meta.get('twitter:title')||root.querySelector('title')?.textContent||''
  function candidate(value) {
    if (typeof value==='string' && value.trim()) {
      try { return checkedURL(new URL(value.trim(),base).href) } catch {}
    }
  }
  let name='',category=''
  for (const script of root.querySelectorAll('script[type="application/ld+json" i]')) {
    let data
    try { data=JSON.parse(script.textContent) } catch { continue }
    for (const entry of [data].flat()) {
      for (const product of [entry,entry?.['@graph'],entry?.mainEntity].flat()) {
        if (![product?.['@type']].flat().some(t=>typeof t==='string' && /(^|\/)Product$/i.test(t))) continue
        if (typeof product.name==='string') name=product.name
        if (typeof product.category==='string') category=product.category
        for (const image of [product.image].flat()) {
          const url=candidate(image?.contentUrl||image?.url||image)
          if (url) return {image:url,title:name||title,category}
        }
      }
    }
  }
  for (const key of ['og:image:secure_url','og:image','og:image:url','twitter:image','twitter:image:src','image']) {
    const image=candidate(meta.get(key))
    if (image) return {image,title:name||title,category:category||meta.get('product:category')}
  }
  throw Error('No product image found. The shop may require JavaScript or block automated requests.')
}

export function metadataURL(html,base) {
  return productMetadata(html,base).image
}

const categories=[
  ['Accessory',/\b(accessor(?:y|ies)|handbags?|bags?|totes?|backpacks?|watches|watch|earrings?|bracelets?|necklaces?|belts?|scarves|scarf|caps?|hats?|sunglasses|clutches|clutch|jewell?ery)\b/],
  ['Shoes',/\b(shoes?|sneakers?|sandals?|boots?|loafers?|heels?|trainers?|footwear|flats?|slippers?)\b/],
  ['Layer',/\b(jackets?|blazers?|coats?|hoodies?|cardigans?|outerwear|shrugs?|sweaters?)\b/],
  ['Dress',/\b(dress(es)?|gowns?|jumpsuits?|rompers?|sarees?)\b/],
  ['Bottom',/\b(jeans|pants|trousers?|shorts|skirts?|leggings|joggers?|bottoms?|chinos?|palazzos?)\b/],
  ['Top',/\b(tshirts?|shirts?|tees?|tops?|blouses?|sweatshirts?|kurtas?|kurtis?|polos?|tunics?)\b/]
]
export function inferRole(...hints) {
  for (const hint of hints) {
    if (!hint) continue
    const text=hint.toLowerCase().replace(/[_+.-]/g,' ').replace(/\bdress (shirts?|pants|shoes?)\b/g,'$1')
    const matches=categories.filter(([,pattern])=>pattern.test(text))
    if (matches.length===1) return matches[0][0]
  }
  return ''
}
function pathHint(url) {
  const path=new URL(url).pathname
  try { return decodeURIComponent(path) } catch { return path }
}

export async function importLink(input,{imageOnly=false,signal,timeout=12000,fetcher=fetch}={}) {
  const url=checkedURL(input)
  const controller=new AbortController()
  const abort=()=>controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,timeout)
  let reader
  try {
    const response=await fetcher(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',signal:controller.signal})
    reader=response.body?.getReader()
    if (!response.ok) throw Error('The site returned HTTP '+response.status+'.')
    const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    const html=type==='text/html'
    if (!Object.hasOwn(limits,type) || (html && imageOnly)) throw Error('Expected a JPEG, PNG, WebP or AVIF image.')
    const limit=limits[type]
    const tooBig=()=>Error(html?'Product page exceeds 1 MiB.':'Image exceeds 12 MiB.')
    if (Number(response.headers.get('content-length'))>limit) throw tooBig()
    if (!reader) throw Error('Empty response.')
    const chunks=[]
    let total=0
    while (true) {
      const {done,value}=await reader.read()
      if (done) break
      total+=value.byteLength
      if (total>limit) throw tooBig()
      chunks.push(value)
    }
    const blob=new Blob(chunks,{type})
    const base=url
    if (html) {
      const product=productMetadata(await blob.text(),base)
      if (new URL(base).protocol==='https:' && new URL(product.image).protocol!=='https:')
        throw Error('The product page points to an insecure image.')
      const image=await importLink(product.image,{imageOnly:true,signal,timeout,fetcher})
      const role=inferRole(product.category,product.title,pathHint(base),pathHint(url))||image.role
      return {blob:image.blob,role,title:product.title.replace(/\s+/g,' ').trim().slice(0,60)||role}
    }
    if (!matchesType(new Uint8Array(await blob.slice(0,12).arrayBuffer()),type))
      throw Error('The file does not match its image type.')
    const path=pathHint(url)
    const role=inferRole(path,pathHint(base))
    const filename=path.split('/').pop().replace(/\.(jpe?g|webp|png|avif)$/i,'').replace(/[-_]+/g,' ')
    return {blob,role,title:inferRole(filename)?filename.slice(0,60):role}
  } catch (err) {
    if (controller.signal.aborted) throw Error(signal?.aborted?'Import cancelled.':'Import timed out.')
    if (err instanceof TypeError) throw Error('Could not read this link. CORS, redirects, mixed content or a network problem may have blocked it.')
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
    reader?.cancel().catch(()=>{})
  }
}
