// Bump the version whenever a shell file changes. A new worker waits for
// existing windows to close before retiring the previous shell.
const prefix='fitcheck-shell-'
const version=prefix+'v6'
const paths=['/','/closet.css','/closet.mjs','/stylist.mjs','/profile.mjs','/board.mjs','/import.mjs',
  '/app.webmanifest','/icon-192.png','/icon-512.png']
const assets=new Set(paths.map(path=>new URL(path,self.location.origin).href))
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(paths.map(path=>
    new Request(path,{cache:'reload',credentials:'omit',redirect:'error'})))))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key!==version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const req=event.request
  if (req.method!=='GET' || !assets.has(req.url) || req.cache==='no-store') return
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(req))||fetch(req)))
})
