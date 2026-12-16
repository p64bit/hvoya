const tag='hvoya-offline-4'
const base=new URL('./',self.location).pathname
const rel=p=>base+p
const fallback=['offline.html','mark.svg','ui.css','guest.css','assets/prata.woff2','assets/onest.woff2','assets/app-192.png'].map(rel)
self.addEventListener('install',event=>event.waitUntil(caches.open(tag).then(c=>c.addAll(fallback)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hvoya-offline-')&&k!==tag).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
  const r=event.request,u=new URL(r.url)
  if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith(rel('api/')))return
  if(r.mode==='navigate')event.respondWith(fetch(r).catch(()=>caches.match(rel('offline.html'))))
  else if(fallback.includes(u.pathname))event.respondWith(fetch(r).catch(()=>caches.match(u.pathname)))
})
