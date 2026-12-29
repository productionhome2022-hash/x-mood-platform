const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=Buffer.from('89504e470d0a1a0a00010203','hex');
const generation='"immutable-etag"';
const clock=Date.now();
async function harness(provider='supabase', override={}) {
  const {privateStorage,RESOURCES}=await import('../storage/private-storage.mjs');
  const r={...RESOURCES[provider],...Object.fromEntries(['private','versioningOff','noSnapshots','noSoftDelete','noReplication','noDerivedCopies','noPublicAccess','noClientCredentials','noPublicLinks','exclusiveWriteAccess','noCache','encryptionVerified','hardNoCharge','retentionVerified','providerDeletionVerified','quotaReadbackVerified','scannerVerified','acceptedRoute'].map(k=>[k,true])),
    approvalRef:'test-only',verificationRef:'test-only',checkedAt:clock-1000,expiresAt:clock+600000,maxBytes:6000000,storageCap:100000,egressCap:100000,classACap:100,classBCap:100,cardRequired:false,paidAddons:false,debtAllowed:false};
  const calls=[],state={t:null,proof:null,cleaned:false,object:null,clock};
  const admission={project:'mawda-app-2026',projectNumber:'697303475139',uid:'unit-member',deviceId:'unit-device',revision:'unit-revision',expiresAt:clock+20000,
    firebaseVerified:true,appCheckVerified:true,deviceBound:true,nonceVerified:true,emailVerified:true,activeMember:true,consented:true,permitted:true,revoked:false,anonymous:false};
  const deps={
    now:()=>state.clock,
    resourceReadback:async()=>r,
    admit:async(ctx,op)=>({...admission,...op}),
    reserveUpload:async(p)=>state.t={...p,state:'reserved',createdAt:clock,deleteBy:clock+7200000,uploadUntil:clock+20000},
    claimUpload:async(p,r,a,sha256)=>{
      assert.equal(state.t.state,'reserved');
      for(const field of ['objectId','uid','deviceId','target','kind','revision','provider','operationId'])assert.equal(p[field],state.t[field]);
      return state.t={...state.t,state:'uploading',sha256};
    },
    quarantined:async(t,p)=>state.t={...t,...p,state:'quarantined'},
    cleanupRequired:async(t,p)=>{state.proof=p;state.t={...t,state:'cleanup-required'}},
    verifyScanner:async p=>p,
    releaseScanned:async p=>{
      assert.equal(state.t.state,'quarantined');assert.equal(p.sha256,state.t.sha256);assert.equal(p.generation,state.t.generation);
      state.t={...state.t,state:'released'};
    },
    reserveRead:async()=>state.t,
    confirmRead:async()=>state.t.state==='released',
    authorizeUserDelete:async()=>state.t={...state.t,state:'cleanup-pending'},
    verifyCleanup:async p=>p,
    claimCleanup:async()=>state.t={...state.t,state:'deleting'},
    verifyAbsent:async t=>({...t,authorizedListing:true,objectAbsent:state.object===null,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true}),
    confirmDeleted:async()=>{state.cleaned=true;state.t={...state.t,state:'deleted'}},
    providerRequest:async req=>{
      calls.push(req);
      assert.equal(req.redirect,'error');assert.equal(req.signal.aborted,false);
      assert.equal(req.headers['cache-control'],'private, no-store, max-age=0');
      if(req.operation==='put'){state.object=Buffer.from(req.body);return new Response(null,{status:200})}
      if(req.operation==='get')return new Response(state.object,{status:200,headers:{'content-type':state.t.mime,'content-length':String(state.object.length),etag:generation,'cache-control':'private, no-store'}});
      if(req.operation==='delete'){state.object=null;return new Response(null,{status:204})}
      assert.fail('unexpected request');
    }
  };
  Object.assign(deps,override);
  const api=privateStorage(deps);
  const request={provider,kind:'profile-image',target:'unit-target',operationId:'unit-operation',bytes:bytes.length,mime:'image/png'};
  async function upload(){const p=await api.reserve({},request);request.objectId=p.objectId;return api.upload({},request,bytes);}
  async function release(){return api.release({provider,objectId:request.objectId,sha256:hash(bytes),generation,clean:true,contentScanned:true,malwareScanned:true,policyPass:true,scannerAuthenticated:true})}
  return {api,deps,r,admission,state,calls,request,upload,release};
}
for(const provider of ['supabase','tigris'])test(provider+' private end-to-end fixture uses pinned resource, scan gate, no URL, bounded read, verified cleanup',async()=>{
  const h=await harness(provider);
  assert.deepEqual(await h.upload(),{objectId:h.request.objectId,state:'quarantined'});
  assert.equal(h.calls.length,2);
  assert.match(h.calls[0].url,provider==='supabase'?/^https:\/\/wlhgbskmmrqlhcksomwm\.supabase\.co\/storage\/v1\/object\/x-mood-platform-media\/xmood\/private\/v1\//:/^https:\/\/t3\.storage\.dev\/x-mood-platform-media\/xmood\/private\/v1\//);
  assert.equal(h.calls[0].headers[provider==='supabase'?'x-upsert':'if-none-match'],provider==='supabase'?'false':'*');
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  await h.release();
  const read=await h.api.read({},h.request);
  assert.deepEqual(read.body,bytes);assert.equal(read.headers['cache-control'],'private, no-store, max-age=0');
  assert.equal((await h.api.requestDelete({},h.request)).state,'cleanup-pending');
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  await h.api.destroy({provider,objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true});
  assert.equal(h.state.cleaned,true);
  if(provider==='supabase')assert.deepEqual(JSON.parse(h.calls.at(-1).body),{prefixes:['xmood/private/v1/'+h.request.objectId]});
  else assert.equal(h.calls.at(-1).headers['if-match'],generation);
});
test('missing entitlement, expired resource, wrong bucket, paid fallback deny before IO',async()=>{
  for(const field of ['private','hardNoCharge','scannerVerified','quotaReadbackVerified','noCache','exclusiveWriteAccess']){
    const h=await harness();h.r[field]=false;await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
  for(const [field,value] of [['expiresAt',clock],['bucket','another'],['project','another'],['cardRequired',true],['storageCap',2e9]]){
    const h=await harness();h.r[field]=value;await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
});
test('wrong Firebase identity, anonymous, device, permission, and broken nonce all deny',async()=>{
  for(const [field,value] of [['project','another'],['anonymous',true],['revoked',true],['deviceBound',false],['nonceVerified',false],['permitted',false],['emailVerified',false],['expiresAt',clock]]){
    const h=await harness();h.admission[field]=value;await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
});
test('unverified scanner and bad/mutating object path cannot release or upload',async()=>{
  const h=await harness();await h.upload();
  await assert.rejects(h.api.release({provider:'supabase',objectId:h.request.objectId,sha256:hash(bytes),generation,clean:true}),/UNAVAILABLE/);
  await assert.rejects(h.api.read({}, {...h.request,objectId:'../another'}),/UNAVAILABLE/);
});
test('wrong MIME and oversize reservations stop; invalid bytes quarantine cleanup without provider touch',async()=>{
  const h=await harness();await assert.rejects(h.api.reserve({}, {...h.request,mime:'text/html'}),/UNAVAILABLE/);
  await assert.rejects(h.api.reserve({}, {...h.request,bytes:6000001}),/UNAVAILABLE/);
  const p=await h.api.reserve({},h.request);h.request.objectId=p.objectId;
  await assert.rejects(h.api.upload({},h.request,Buffer.alloc(bytes.length)),/UNAVAILABLE/);
  assert.equal(h.calls.length,0);assert.equal(h.state.t.state,'cleanup-required');
});
test('provider wrong cache or generation or content must not release',async()=>{
  for(const headers of [
    {'cache-control':'public, max-age=31536000'},
    {'content-length':'9999999'},
    {'content-type':'text/html'},
    {'etag':'invalid'}
  ]){
    const h=await harness();
    h.deps.providerRequest=async req=>req.operation==='put'?new Response(null,{status:200}):new Response(bytes,{headers:{'cache-control':'private, no-store','content-length':String(bytes.length),'content-type':'image/png',etag:generation,...headers}});
    await assert.rejects(h.upload(),/UNAVAILABLE/);assert.equal(h.state.t.state,'cleanup-required');
  }
});
test('provider error/redirect denied, no body leakage or silent fallback',async()=>{
  const h=await harness('tigris',{providerRequest:async()=>new Response('provider secret message',{status:403})});
  await assert.rejects(h.upload(),/UNAVAILABLE/);assert.equal(h.state.t.state,'cleanup-required');
});
test('deletion is not completed by provider status alone; absence proof required',async()=>{
  const h=await harness();await h.upload();await h.release();await h.api.requestDelete({},h.request);
  h.deps.verifyAbsent=async t=>({...t,objectAbsent:true,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,authorizedListing:false});
  await assert.rejects(h.api.destroy({provider:'supabase',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true}),/UNAVAILABLE/);
  assert.equal(h.state.cleaned,false);
});
test('resource gate and time bound stop expired data from being returned',async()=>{
  const h=await harness();await h.upload();await h.release();h.state.t.deleteBy=clock;
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
});
test('cleanup continues with failed scanner, without making media route available',async()=>{
  const h=await harness();await h.upload();await h.release();await h.api.requestDelete({},h.request);
  h.r.scannerVerified=false;h.r.acceptedRoute=false;
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  await h.api.destroy({provider:'supabase',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true});
  assert.equal(h.state.cleaned,true);
});

test('revocation/tombstone between provider read and user response denies bytes',async()=>{
  const h=await harness();await h.upload();await h.release();
  h.deps.confirmRead=async()=>false;
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
});
