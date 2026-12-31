// Network passthrough is intentional: do not fetch authenticated requests inside
// the worker, whose own CSP is stricter than the document's CSP.
export function repairWorker(source){
 const anchor='if(auth||access||oauth){e.respondWith(fetch(e.request));return;}';
 if(source.split(anchor).length!==2)throw Error('WORKER_ANCHOR');
 return source.replace(anchor,'if(auth||access||oauth){return;}');
}
