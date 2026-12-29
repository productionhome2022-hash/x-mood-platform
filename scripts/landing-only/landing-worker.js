'use strict';
// No cache, push, sync, notifications, SDK, redirects or API calls. Only exact
// same-origin public asset GETs can be transferred; everything else is denied.
const paths=new Set(['/','/index.html','/landing.css','/landing.js','/install-prompt.js','/landing-worker.js','/manifest.json','/icons/x-mood-192.png','/icons/x-mood-512.png','/icons/x-mood-512-maskable.png','/icons/apple-touch-icon.png','/brand/logo.png','/brand/wordmark.png','/404.html','/scenes/desktop-light.png','/scenes/desktop-dark.png','/scenes/mobile-light.png','/scenes/mobile-dark.png']);
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin!==self.location.origin||event.request.method!=='GET'||url.search||!paths.has(url.pathname)){event.respondWith(new Response('Unavailable',{status:404,headers:{'Content-Type':'text/plain'}}));return;}event.respondWith(fetch(event.request,{cache:'no-store',redirect:'error'}));});
