import {lookup} from 'node:dns/promises'
import {BlockList,isIPv4} from 'node:net'
import http from 'node:http'
import https from 'node:https'
import {limits} from './import.mjs'

// IPv4 only. Reject special-use networks, including shared and link-local
// space, and Azure's host virtual address. Never fall back to another address.
const blocked=new BlockList()
for (const subnet of [
  '0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24',
  '192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24',
  '224.0.0.0/4','240.0.0.0/4','168.63.129.16/32'
]) {
  const [ip,bits]=subnet.split('/')
  blocked.addSubnet(ip,Number(bits))
}
class ImportError extends Error {}
const denied=()=>new ImportError('Use a public HTTP(S) address on its standard port.')
async function resolveHost(host,signal) {
  signal.throwIfAborted()
  // Use the OS resolver (including desktop VPN settings), but never let a
  // delayed answer open a connection after the request deadline.
  return new Promise((resolve,reject)=>{
    const cancel=()=>reject(signal.reason)
    signal.addEventListener('abort',cancel,{once:true})
    lookup(host+'.',{family:4,all:true}).then(records=>resolve(records.map(r=>r.address)),reject)
      .finally(()=>signal.removeEventListener('abort',cancel))
  })
}

export async function publicAddress(url,signal,resolve=resolveHost) {
  const host=url.hostname.replace(/\.$/,'')
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password || url.port ||
      url.href.length>4096 || !host.includes('.') || !/^[a-z0-9.-]+$/.test(host) ||
      /\.(localhost|local|internal|lan|home|arpa)$/.test(host)) throw denied()
  const addresses=isIPv4(host)?[host]:await resolve(host,signal)
  if (!addresses.length || addresses.some(ip=>!isIPv4(ip)||blocked.check(ip))) throw denied()
  return addresses[0]
}

async function request(url,signal) {
  const address=await publicAddress(url,signal)
  signal.throwIfAborted()
  // Retain the URL hostname for Host, SNI and certificate verification.
  const client=url.protocol==='https:'?https:http
  return new Promise((resolve,reject)=>{
    client.get(url,{
      signal,agent:false,family:4,lookup:(_host,_opts,cb)=>cb(null,address,4),
      headers:{Accept:'text/html,image/avif,image/webp,image/png,image/jpeg',
        'Accept-Encoding':'identity','User-Agent':'FitCheck/1.0'}
    },resolve).on('error',reject)
  })
}

export async function download(input,signal,get=request) {
  let url=new URL(input)
  for (let hop=0;hop<=3;hop++) {
    signal.throwIfAborted()
    url.hash=''
    const response=await get(url,signal)
    try {
      const {headers,statusCode}=response
      if ([301,302,303,307,308].includes(statusCode) && headers.location) {
        const next=new URL(headers.location,url)
        if (url.protocol==='https:' && next.protocol!=='https:') throw denied()
        url=next
        continue
      }
      if (statusCode!==200) throw new ImportError('The site returned HTTP '+statusCode+'.')
      const type=headers['content-type']?.split(';')[0].trim().toLowerCase()
      if (!Object.hasOwn(limits,type) || (headers['content-encoding']||'identity')!=='identity')
        throw new ImportError('Unsupported response type or encoding.')
      const limit=limits[type]
      const tooBig=()=>new ImportError('Response exceeds '+limit/1048576+' MiB.')
      if (Number(headers['content-length'])>limit) throw tooBig()
      const chunks=[]
      let size=0
      for await (const chunk of response) {
        size+=chunk.length
        if (size>limit) throw tooBig()
        chunks.push(chunk)
      }
      return {body:Buffer.concat(chunks),type,url:url.href}
    } finally { response.destroy() }
  }
  throw new ImportError('Too many redirects.')
}

export async function serveImport(req,res,get) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox")
  const length=Number(req.headers['content-length'])
  if (req.method!=='POST' || req.headers.origin!=='http://'+req.headers.host ||
      req.headers['content-type']!=='application/x-fitcheck-url' || !(length>0 && length<=4096))
    return res.writeHead(403).end()
  const cancel=new AbortController()
  res.once('close',()=>cancel.abort())
  const signal=AbortSignal.any([cancel.signal,AbortSignal.timeout(11000)])
  const stop=()=>{if (!req.complete) req.destroy()}
  signal.addEventListener('abort',stop,{once:true})
  try {
    let input=''
    for await (const chunk of req) input+=chunk.toString('ascii')
    const {body,type,url}=await download(input,signal,get)
    // Never serve third-party markup as an active document on the app origin.
    res.writeHead(200,{'Content-Type':'application/octet-stream',
      'X-Import-Type':type,'X-Import-URL':url}).end(body)
  } catch(err) {
    if (!res.destroyed) res.writeHead(502,{'Content-Type':'text/plain'}).end(
      signal.aborted?'Import timed out.':err instanceof ImportError?err.message:'Could not reach this public link.')
  } finally { signal.removeEventListener('abort',stop) }
}
