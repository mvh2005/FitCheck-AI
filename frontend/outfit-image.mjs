// This Node-only module is never served as a client asset.
import {colors,roles} from './stylist.mjs'

export function outfitPrompt(pieces) {
  if (!Array.isArray(pieces) || !pieces.length || pieces.length>5) return null
  const used=new Set()
  const descriptions=[]
  for (const p of pieces) {
    if (!p || typeof p!=='object' || Object.keys(p).sort().join(',')!=='color,role' ||
        !roles.includes(p.role) || typeof p.color!=='string' || !Object.hasOwn(colors,p.color) || used.has(p.role)) return null
    used.add(p.role)
    descriptions.push(p.color+' '+p.role)
  }
  if (used.has('Dress')?(used.has('Top')||used.has('Bottom')):!(used.has('Top')&&used.has('Bottom'))) return null
  return 'Create a photorealistic fashion editorial flat lay on warm ivory paper. Show only these items, laid separately and fully visible, in the specified colors: '+
    descriptions.join(', ')+'. Shoes means one matching pair. Soft window light, refined styling. No people, body parts, mannequins, lettering, branding or additional objects.'
}

export function imageHandler({key,fetcher=fetch}={}) {
  let busy=false,lastStart=0
  return async function generate(req,res) {
    const reply=(status,message)=>res.writeHead(status,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end(message)
    if (req.method!=='POST' || req.headers.origin!=='http://'+req.headers.host ||
        req.headers['content-type']!=='application/json' || req.headers['x-fitcheck-confirm']!=='generate')
      return reply(403,'Use the local FitCheck app to generate an illustration.')
    if (!key) return reply(503,'Image generation is off. Start the local server with --images and a server-side OPENAI_API_KEY.')
    let raw=''
    for await (const chunk of req) {
      raw+=chunk
      if (raw.length>1024) return reply(413,'Too many labels.')
    }
    let prompt
    try {prompt=outfitPrompt(JSON.parse(raw))} catch {}
    if (!prompt) return reply(400,'Choose an outfit with valid category and color labels.')
    if (busy || Date.now()-lastStart<10000) return reply(429,'Wait for the previous request before generating another image.')
    busy=true
    lastStart=Date.now()
    try {
      const result=await fetcher('https://api.openai.com/v1/images/generations',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(240000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
        body:JSON.stringify({model:'gpt-image-2.5-sunburst',prompt,size:'2048x2048',quality:'max',output_format:'jpeg',n:1})
      })
      if (!result.ok) return reply(502,'Image service returned '+result.status+'. Check model access and billing.')
      const encoded=(await result.json()).data?.[0]?.b64_json
      if (typeof encoded!=='string' || encoded.length>16000000) throw Error()
      const jpeg=Buffer.from(encoded,'base64')
      if (jpeg[0]!==255 || jpeg[1]!==216 || jpeg[2]!==255) throw Error()
      res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(jpeg)
    } catch {reply(502,'Image unavailable. Keep using your original photos.')}
    finally {busy=false}
  }
}