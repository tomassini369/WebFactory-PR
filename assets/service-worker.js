const CACHE_NAME = "webfactory-pr-v8";

const ADMIN_SHELLS = {
  "/webfactory-admin": "./webfactory-admin/index.html",
  "/client-admin": "./client-admin/index.html"
};

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./manifest-webfactory-admin.webmanifest",
  "./manifest-client-admin.webmanifest",
  "./webfactory-admin/index.html",
  "./client-admin/index.html",
  "./webfactory-pr-logo.png",
  "./apple-touch-icon-clean.png",
  "./icon-clean-192.png",
  "./icon-clean-512.png",
  "./icon-clean-maskable-512.png",
  "./apple-touch-icon-clean.png",
  "./mobile-app-icon-192.png",
  "./mobile-app-icon-512.png",
  "./mobile-app-icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  if (event.request.mode === "navigate") {
    const path = new URL(event.request.url).pathname.replace(/\/$/, "") || "/";
    const fallback = ADMIN_SHELLS[path] || "./index.html";
    event.respondWith(fetch(event.request).catch(() => caches.match(fallback)));
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

const PRIVATE_INBOX_PATHS = new Set(['/cuenta#mensajes','/cuenta#resenas','/client-admin?seccion=messages','/client-admin?seccion=reviews']);
self.addEventListener('push',event=>{
  let payload;
  try{payload=event.data?.json();}catch{return;}
  if(!payload||!PRIVATE_INBOX_PATHS.has(payload.path))return;
  const spanish=payload.title==='Nuevo mensaje privado';
  event.waitUntil(self.registration.showNotification(spanish?'Nuevo mensaje privado':'New private message',{
    body:spanish?'Abre WebFactory PR para verlo.':'Open WebFactory PR to view it.',
    icon:'/mobile-app-icon-192.png',tag:'webfactory-private-inbox',data:{path:payload.path}
  }));
});
self.addEventListener('notificationclick',event=>{
  const path=event.notification.data?.path;
  if(!PRIVATE_INBOX_PATHS.has(path))return;
  event.notification.close();
  const target=new URL(path,self.location.origin).href;
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:'window'});
    const open=tabs.find(tab=>tab.url===target);
    if(open)await open.focus();
    else await self.clients.openWindow(target);
  })());
});
