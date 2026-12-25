// Benchmate service worker. Same-origin files: network first (so new versions show up right after a push),
// cached copy only if the network fails or is slow. Library and font files: cached copy first, refreshed in the background.
// Supabase (sign-in and data) is never touched here.
const CACHE='benchmate-v1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
const put=(req,res)=>{if(res&&(res.ok||res.type==='opaque'))caches.open(CACHE).then(c=>c.put(req,res.clone()));return res};
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET')return;
  if(url.origin===location.origin){
    e.respondWith(new Promise(ok=>{
      const t=setTimeout(()=>caches.match(req).then(r=>r&&ok(r)),4000);
      fetch(req,{cache:'no-cache'}).then(res=>{clearTimeout(t);ok(put(req,res))})
        .catch(()=>{clearTimeout(t);caches.match(req).then(r=>ok(r||Response.error()))});
    }));
  }else if(['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com','paddle-model-ecology.bj.bcebos.com'].includes(url.hostname)){
    e.respondWith(caches.match(req).then(hit=>{
      const net=fetch(req).then(res=>put(req,res)).catch(()=>hit||Response.error());
      return hit||net;
    }));
  }
});

// Phone alerts: the server sends a Web Push when a timer ends. Every push must show a notification (iOS cancels the permission otherwise).
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch{}
  e.waitUntil((async()=>{
    // iOS ignores the tag when showing, so an old "ends at" card is closed by hand. A finished timer keeps a multi-timer list.
    try{for(const n of await self.registration.getNotifications({tag:'eta'}))if(d.tag==='eta'||n.title.includes(': ends at '))n.close()}catch{}
    await self.registration.showNotification(d.title||'Benchmate',{
      body:d.body||'',tag:d.tag||'benchmate',renotify:true,icon:'icons/icon-192.png',vibrate:[300,150,300,150,300],data:{url:'./'}
    });
  })());
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    for(const c of cs)if('focus' in c)return c.focus();
    return clients.openWindow('./');
  }));
});
