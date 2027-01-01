// Cache only public app files. Never intercept diaries, imported artwork or API responses.
const cacheName='premiere-shell-v5';
const shell=new Set([
  '/', '/studio.css', '/install.js', '/studio.js', '/templates.js', '/opening.js', '/diary.js',
  '/manifest.webmanifest', '/assets/mark.svg', '/assets/apple-touch-icon.png',
  '/assets/premiere-192.png', '/assets/premiere-512.png', '/assets/premiere-maskable.png',
  '/assets/inter-400.woff2', '/assets/inter-700.woff2',
  '/assets/cormorant-garamond-400.woff2',
  '/assets/dm-sans-400.woff2',
  '/assets/still.jpg', '/assets/poster.jpg'
]);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...shell])));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith('premiere-shell-')&&key!==cacheName)
    .map(key=>caches.delete(key)))));
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||url.search)return;
  const path=url.pathname==='/index.html'?'/':url.pathname;
  if(!shell.has(path))return;
  // Prefer the current deployment. Only use a stored response on network failure.
  const network=fetch(request);
  event.respondWith(network.catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(path)||Response.error();
  }));
  event.waitUntil(network.then(response=>{
    if(!response.ok||response.redirected)return;
    const copy=response.clone();
    return caches.open(cacheName).then(cache=>cache.put(path,copy));
  }).catch(()=>{}));
});
