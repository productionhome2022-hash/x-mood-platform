const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=Buffer.from('89504e470d0a1a0a00010203','hex');
const generation='"immutable-etag"';
const clock=Date.now();
async function harness(provider='supabase', override={}) {
  const {privateStorage,RESOURCES,planQuotaReservation}=await import('../storage/private-storage.mjs');
  const r={...RESOURCES[provider],...Object.fromEntries(['private','versioningOff','noSnapshots','noSoftDelete','noReplication','noDerivedCopies','noPublicAccess','noClientCredentials','noPublicLinks','exclusiveWriteAccess','noCache','encryptionVerified','hardNoCharge','retentionVerified','providerDeletionVerified','quotaReadbackVerified','scannerVerified','acceptedRoute'].map(k=>[k,true])),
    approvalRef:'test-only',verificationRef:'test-only',checkedAt:clock-1000,expiresAt:clock+600000,maxBytes:6000000,storageCap:100000,egressCap:100000,classACap:100,classBCap:100,cardRequired:false,paidAddons:false,debtAllowed:false};
  // Synthetic only: these values deliberately do not attest a live provider.
  r.noChargeProof={account:r.account,provider,type:'provider-enforced-hard-stop',noOverage:true,noDebt:true,evidenceRef:'unit-financial',checkedAt:clock};
  r.usage={account:r.account,provider,cycleRef:'unit-cycle',cycleStart:clock-10000,cycleEnd:clock+86400000,checkedAt:clock,evidenceRef:'unit-usage',accountWide:true,storageBytes:0,uncachedBytes:0,classA:0,classB:0};
  if(provider==='supabase'){
    Object.assign(r.noChargeProof,{type:'supabase-free-no-billed-overage',plan:'Free',spendCapEnabled:true,providerPolicyProOnlySpendCapControlVerified:true,freePlanRestrictionPolicyVerified:true,noPaymentMethod:true,noPendingInvoices:true,noPaidAddons:true,automaticUpgradeDisabled:true,providerPolicyNoBilledOverage:true,billingReadbackVerified:true,billingReadbackRef:'unit-billing',billingReadbackMethod:'authenticated-provider-account-readback',providerPolicyUrl:'https://supabase.com/docs/guides/platform/cost-control',internalHardStopVerified:true,internalHardStopRef:'unit-hard-stop'});
    Object.assign(r.usage,{reportedAt:clock,reportedStorageAverageBytes:0,liveStorageUpperBoundBytes:0,reportedUncachedBytes:0,reportedCachedBytes:0,unobservedUncachedUpperBoundBytes:0,unobservedCachedUpperBoundBytes:0,cachedBytesUpperBound:0,maximumReportingLagMs:3600000,gapCoverageVerified:true,liveInventoryEvidenceRef:'unit-inventory',gapEvidenceRef:'unit-gap',providerUsageReadbackRef:'unit-provider-usage'});
  }

  r.objectPolicy={id:'2b42d123-54e3-458c-8f5b-c850e5b133f4',account:r.account,bucket:r.bucket,prefix:'xmood/private/v1/*',actions:['s3:DeleteObject','s3:GetObject','s3:PutObject'],bound:true,noAdditionalGrants:true,principalRef:'unit-object-principal',evidenceRef:'unit-object-policy',checkedAt:clock};
  r.absencePolicy={account:r.account,bucket:r.bucket,prefix:'xmood/private/v1/*',action:'s3:ListBucket',bound:true,prefixRestricted:true,noAdditionalGrants:true,principalRef:'unit-list-principal',evidenceRef:'unit-absence-policy',checkedAt:clock};
  const calls=[],state={t:null,proof:null,cleaned:false,object:null,clock};
  const admission={project:'mawda-app-2026',projectNumber:'697303475139',uid:'unit-member',deviceId:'unit-device',revision:'unit-revision',expiresAt:clock+20000,
    firebaseVerified:true,appCheckVerified:true,deviceBound:true,nonceVerified:true,emailVerified:true,activeMember:true,consented:true,permitted:true,revoked:false,anonymous:false};
  let reserved={storageBytes:0,uncachedBytes:0,classA:0,classB:0},counter=0,cleanupConsumed=false;
  function receipt(t,operation,operationId,budget){
    const prior={...reserved};
    const total=operation==='cleanup'?{...prior}:planQuotaReservation({...r,provider},prior,budget);
    reserved={...reserved,...total};
    const receipt={account:r.account,provider,cycleRef:r.usage.cycleRef,usageEvidenceRef:r.usage.evidenceRef,objectId:t.objectId,operation,operationId,atomic:true,durable:true,replay:false,reservationRef:'unit-reservation-'+(++counter),ledgerRevision:'unit-ledger-'+counter,checkedAt:clock,budget,prior,total};
    if(operation==='upload')Object.assign(receipt,{cleanupReserved:true,cleanupAllocationRef:'unit-cleanup-'+counter,cleanupAllocation:{storageBytes:0,uncachedBytes:t.bytes,classA:1,classB:2}});
    if(operation==='cleanup') {
      const o=t.uploadReceipt;
      Object.assign(receipt,{cleanupReserveConsumed:true,replay:cleanupConsumed,originReservationRef:o.reservationRef,originCycleRef:o.cycleRef,originAllocationRef:o.cleanupAllocationRef,consumedAllocationRef:o.cleanupAllocationRef,heldBefore:{...budget},heldAfter:Object.fromEntries(Object.keys(budget).map(k=>[k,0]))});
      cleanupConsumed=true;
    }
    return receipt;
  }
  const deps={
    now:()=>state.clock,
    resourceReadback:async()=>r,
    admit:async(ctx,op)=>({...admission,...op}),
    reserveUpload:async(p,r,a,budget)=>state.t={...p,state:'reserved',createdAt:clock,deleteBy:clock+7200000,uploadUntil:clock+20000,uploadReceipt:receipt(p,'upload',p.operationId,budget)},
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
    reserveRead:async(req)=>state.t.state==='released'?{...state.t,readReceipt:receipt(state.t,'read',req.operationId,{storageBytes:0,uncachedBytes:state.t.bytes,classA:0,classB:1})}:state.t,
    confirmRead:async()=>state.t.state==='released',
    authorizeUserDelete:async()=>state.t={...state.t,state:'cleanup-pending'},
    verifyCleanup:async p=>p,
    claimCleanup:async p=>state.t={...state.t,state:'deleting',cleanupReceipt:receipt(state.t,'cleanup',p.operationId,{storageBytes:0,uncachedBytes:state.t.bytes,classA:1,classB:2})},
    verifyAbsent:async t=>({...t,authorizedListing:true,objectAbsent:state.object===null,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,listPrincipalRef:r.absencePolicy.principalRef,listPrefix:'xmood/private/v1/'+t.objectId,listAccount:r.account,listBucket:r.bucket,listComplete:true,listEvidenceRef:'unit-list-proof',listCheckedAt:clock}),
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

test('Tigris exact conservative 5 decimal GB and account-wide usage plus reserved totals',async()=>{
  const {RESOURCES,planQuotaReservation}=await import('../storage/private-storage.mjs');
  assert.equal(RESOURCES.tigris.storageLimit,5_000_000_000);
  const h=await harness('tigris');
  h.r.storageCap=5*1024**3;await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);
  h.r.storageCap=100000;
  h.r.usage.storageBytes=99990;
  await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  const r={...h.r,provider:'tigris',storageCap:100,classACap:100,classBCap:100,usage:{storageBytes:50,classA:0,classB:0}};
  assert.deepEqual(planQuotaReservation(r,{storageBytes:30,classA:1,classB:2},{storageBytes:10,classA:2,classB:3}),{storageBytes:40,classA:3,classB:5});
  assert.throws(()=>planQuotaReservation(r,{storageBytes:40,classA:0,classB:0},{storageBytes:10,classA:0,classB:0}),/UNAVAILABLE/);
  assert.throws(()=>planQuotaReservation(r,{storageBytes:0,classA:-1,classB:0},{storageBytes:0,classA:1,classB:0}),/UNAVAILABLE/);
});
test('unbound object policy, extra actions, absent list policy, wrong prefix or principal deny',async()=>{
  for(const mut of [r=>r.objectPolicy.bound=false,r=>r.objectPolicy.actions.push('s3:ListBucket'),r=>delete r.absencePolicy,r=>r.objectPolicy.id='wrong',r=>r.objectPolicy.prefix='*',r=>r.absencePolicy.principalRef=r.objectPolicy.principalRef,r=>r.absencePolicy.prefixRestricted=false]){
    const h=await harness('tigris');mut(h.r);await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
});
test('free label/no card/zero spend not hard no-charge evidence; stale/cross-account usage denied',async()=>{
  for(const mut of [r=>delete r.noChargeProof,r=>r.noChargeProof.type='dashboard-free',r=>r.noChargeProof.noDebt=false,r=>r.usage.checkedAt=clock-900001,r=>r.usage.account='other',r=>r.usage.accountWide=false,r=>r.usage.cycleEnd=clock]){
    const h=await harness('tigris');mut(h.r);await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
});
test('ledger receipt for wrong object/cycle, stale usage, replay, incomplete cleanup or dishonest total deny',async()=>{
  for(const mut of [p=>p.objectId='wrong',p=>p.cycleRef='old-cycle',p=>p.usageEvidenceRef='older',p=>p.replay=true,p=>p.cleanupReserved=false,p=>p.total={...p.total,storageBytes:p.total.storageBytes-1},p=>p.durable=false]){
    const h=await harness('tigris');const base=h.deps.reserveUpload;
    h.deps.reserveUpload=async(...args)=>{const t=await base(...args);mut(t.uploadReceipt);return t;};
    await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,0);
  }
});
test('usage refresh or cycle rollover invalidates old upload reservation before provider contact',async()=>{
  const h=await harness('tigris');const t=await h.api.reserve({},h.request);h.request.objectId=t.objectId;
  h.r.usage.evidenceRef='fresh-usage';
  await assert.rejects(h.api.upload({},h.request,bytes),/UNAVAILABLE/);
  assert.equal(h.calls.length,0);
});
test('read and cleanup require durable distinct operation receipts before provider call',async()=>{
  const h=await harness('tigris');await h.upload();await h.release();
  const old=h.deps.reserveRead;
  h.deps.reserveRead=async(...args)=>{const t=await old(...args);t.readReceipt.operationId='another';return t;};
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);assert.equal(h.calls.length,2);
  h.deps.reserveRead=old;
  await h.api.requestDelete({},h.request);
  const clean=h.deps.claimCleanup;
  h.deps.claimCleanup=async(...args)=>{const t=await clean(...args);t.cleanupReceipt.cleanupReserveConsumed=false;return t;};
  await assert.rejects(h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true}),/UNAVAILABLE/);
  assert.equal(h.calls.length,2);
});

test('Tigris absence proof must match distinct principal and exact object key, fresh complete listing',async()=>{
  for(const mut of [p=>p.listPrincipalRef='unit-object-principal',p=>p.listPrefix='xmood/private/v1/',p=>p.listComplete=false,p=>p.listCheckedAt=clock-30001]){
    const h=await harness('tigris');await h.upload();await h.release();await h.api.requestDelete({},h.request);
    const base=h.deps.verifyAbsent;h.deps.verifyAbsent=async(...args)=>{const p=await base(...args);mut(p);return p;};
    await assert.rejects(h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true}),/UNAVAILABLE/);
    assert.equal(h.state.cleaned,false);
  }
});

test('cleanup consumes original reservation at near cap without a second account charge',async()=>{
  const h=await harness('tigris');
  h.r.classACap=5;h.r.classBCap=7; // Upload reserved 4/6, another cleanup would fail.
  await h.upload();await h.release();await h.api.requestDelete({},h.request);
  await h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true});
  assert.equal(h.state.cleaned,true);
  const c=h.state.t.cleanupReceipt;
  assert.equal(c.total.classA,4);assert.equal(c.total.classB,6);
  assert.equal(c.heldAfter.classA,0);assert.equal(c.heldAfter.classB,0);
});
test('cleanup preallocation wrong origin allocation, cycle, object, replay, stale receipt or added totals denies before IO',async()=>{
  for(const mut of [c=>c.originReservationRef='foreign',c=>c.originCycleRef='foreign',c=>c.originAllocationRef='foreign',c=>c.consumedAllocationRef='foreign',c=>c.objectId='foreign',c=>c.replay=true,c=>c.checkedAt=clock-900001,c=>c.heldBefore.classA=0,c=>c.heldAfter.classA=1,c=>c.total.classA++,c=>c.reservationRef=c.originReservationRef]){
    const h=await harness('tigris');await h.upload();await h.release();await h.api.requestDelete({},h.request);
    const base=h.deps.claimCleanup;h.deps.claimCleanup=async(...args)=>{const t=await base(...args);mut(t.cleanupReceipt);return t;};
    await assert.rejects(h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true}),/UNAVAILABLE/);
    assert.equal(h.calls.length,2);
  }
});
test('cleanup after cycle rollover requires explicit current-cycle durable carryover proof',async()=>{
  for(const good of [false,true]){
    const h=await harness('tigris');await h.upload();await h.release();await h.api.requestDelete({},h.request);
    h.r.usage.cycleRef='next-unit-cycle';
    const base=h.deps.claimCleanup;
    h.deps.claimCleanup=async(...args)=>{
      const t=await base(...args);const c=t.cleanupReceipt;
      if(good){
        c.rollover={provider:'tigris',account:h.r.account,objectId:t.objectId,originReservationRef:c.originReservationRef,originAllocationRef:c.originAllocationRef,fromCycleRef:c.originCycleRef,toCycleRef:h.r.usage.cycleRef,atomic:true,durable:true,preallocated:true,replay:false,allocationRef:'new-unit-allocation',ledgerRevision:'new-unit-revision',checkedAt:clock,budget:c.budget};
        c.consumedAllocationRef=c.rollover.allocationRef;
      }
      return t;
    };
    const cleanup=h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true});
    if(good){await cleanup;assert.equal(h.state.cleaned,true)}
    else {await assert.rejects(cleanup,/UNAVAILABLE/);assert.equal(h.calls.length,2)}
  }
});
test('actual provider usage can still deny cleanup if hard financial limit would be crossed',async()=>{
  const h=await harness('tigris');await h.upload();await h.release();await h.api.requestDelete({},h.request);
  h.r.usage.classA=99; // 1 more reaches conservative 100 limit.
  await assert.rejects(h.api.destroy({provider:'tigris',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true}),/UNAVAILABLE/);
  assert.equal(h.calls.length,2);
});

async function messageHarness(kind='private-media',scope='direct',mode='normal'){
  const h=await harness('tigris');
  h.request.kind=kind;
  const base=h.deps.reserveUpload;h.deps.reserveUpload=async(...args)=>{const t=await base(...args);t.messageId='unit-message';t.linkedScope=scope;return t;};
  if(kind==='recorded-video')h.request.mime='video/mp4';
  const proof=()=>({provider:h.request.provider,objectId:h.state.t.objectId,kind:h.request.kind,target:h.request.target,uid:h.state.t.uid,serverRecordVerified:true,evidenceRef:'unit-message-record',recordRevision:'unit-revision',messageId:'unit-message',checkedAt:h.state.clock,policyDeleteBy:h.state.t.deleteBy,createdAt:h.state.t.createdAt,scope,mode,state:'pending',mediaSentAt:null,linkedMessageId:null,stagingDeleteBy:clock+600000,...(mode==='temporary'?{firstMessageId:'unit-first',firstSuccessfulMessageAt:clock-3600000,temporaryExpiresAt:clock+10800000}:{})});
  let mutate=x=>x;
  h.deps.retentionReadback=async()=>mutate(proof());
  return {...h,change:f=>{mutate=f},sent:()=>{mutate=p=>({...p,state:'sent',successfullySent:true,linkedMessageId:p.messageId,mediaSentAt:clock,messageCreatedAt:clock});}};
}
test('message media upload denied without authoritative server association',async()=>{
  const h=await messageHarness();delete h.deps.retentionReadback;
  await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);
  assert.equal(h.calls.length,0);
});
test('all direct image media stays inaccessible before successful send, then expires at server send plus four hours',async()=>{
  const h=await messageHarness();await h.upload();await h.release();
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  h.sent();h.state.t.deleteBy=clock+5*3600000;
  assert.deepEqual((await h.api.read({},h.request)).body,bytes);
  h.state.clock=clock+4*3600000;
  // Refresh only synthetic authentication/resource clocks to isolate expiry.
  h.r.checkedAt=h.state.clock;h.r.expiresAt=h.state.clock+500000;
  h.r.noChargeProof.checkedAt=h.state.clock;h.r.usage.checkedAt=h.state.clock;
  h.r.objectPolicy.checkedAt=h.state.clock;h.r.absencePolicy.checkedAt=h.state.clock;
  h.admission.expiresAt=h.state.clock+20000;
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
});
test('last awaited retention read cannot outlive the access admission',async()=>{
  const h=await messageHarness();await h.upload();await h.release();h.sent();
  const readback=h.deps.retentionReadback;let reads=0;
  h.deps.retentionReadback=async(...args)=>{
    if(++reads===2)h.state.clock=h.admission.expiresAt;
    return readback(...args);
  };
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  assert.equal(reads,2);
});
test('provider resource expiry is a hard ceiling even during response and final admission confirmation',async()=>{
  for(const provider of ['supabase','tigris']){
    for(const phase of ['response','confirmation']){
      const h=await harness(provider);await h.upload();await h.release();
      h.r.expiresAt=clock+1000;
      if(phase==='response'){
        const transport=h.deps.providerRequest;
        h.deps.providerRequest=async req=>{const result=await transport(req);h.state.clock=h.r.expiresAt;return result;};
      }else{
        const confirm=h.deps.confirmRead;
        h.deps.confirmRead=async(...args)=>{const result=await confirm(...args);h.state.clock=h.r.expiresAt;return result;};
      }
      await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
    }
  }
});
test('a provider quota cycle boundary also closes pending byte delivery',async()=>{
  const h=await harness('tigris');await h.upload();await h.release();
  h.r.usage.cycleEnd=clock+1000;
  const confirm=h.deps.confirmRead;
  h.deps.confirmRead=async(...args)=>{const result=await confirm(...args);h.state.clock=h.r.usage.cycleEnd;return result;};
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
});
test('provider resource expiry during upload readback cannot produce a successful quarantine receipt',async()=>{
  for(const provider of ['supabase','tigris']){
    const h=await harness(provider);h.r.expiresAt=clock+1000;
    const transport=h.deps.providerRequest;
    h.deps.providerRequest=async req=>{
      const result=await transport(req);
      if(req.operation==='get')h.state.clock=h.r.expiresAt;
      return result;
    };
    await assert.rejects(h.upload(),/UNAVAILABLE/);
    assert.equal(h.state.t.state,'cleanup-required');
    assert.equal(h.state.proof.generation,generation);
  }
});
test('reserve does not return a stale admission after its awaited canonical retention read',async()=>{
  const h=await messageHarness();
  const readback=h.deps.retentionReadback;
  h.deps.retentionReadback=async(...args)=>{h.state.clock=h.admission.expiresAt;return readback(...args);};
  await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);
  assert.equal(h.calls.length,0);
  // The committed reservation remains conservative, without an invented
  // provider delete or refund for an object that was never uploaded.
  assert.equal(h.state.t.state,'reserved');
  assert.equal(h.state.proof,null);
});
test('reserve does not issue an already expired upload lease after the atomic reservation',async()=>{
  const h=await harness();
  const reserve=h.deps.reserveUpload;
  h.deps.reserveUpload=async(...args)=>{
    const t=await reserve(...args);t.uploadUntil=clock+1000;h.state.clock=t.uploadUntil;return t;
  };
  await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);
  assert.equal(h.calls.length,0);assert.equal(h.state.t.state,'reserved');
});
test('a successful quarantine CAS followed by expiry returns unavailable without a second cleanup claim',async()=>{
  for(const provider of ['supabase','tigris']){
    for(const boundary of ['access','resource','quota']){
      const h=await harness(provider);
      if(boundary==='resource')h.r.expiresAt=clock+1000;
      if(boundary==='quota')h.r.usage.cycleEnd=clock+1000;
      const deadline=boundary==='access'?h.admission.expiresAt:boundary==='resource'?h.r.expiresAt:h.r.usage.cycleEnd;
      const quarantine=h.deps.quarantined;let cleanupCalls=0;
      const cleanup=h.deps.cleanupRequired;
      h.deps.cleanupRequired=async(...args)=>{cleanupCalls++;return cleanup(...args);};
      h.deps.quarantined=async(...args)=>{
        await quarantine(...args);h.state.clock=deadline;
      };
      await assert.rejects(h.upload(),/UNAVAILABLE/);
      assert.equal(h.calls.length,2);
      assert.equal(cleanupCalls,0);
      assert.equal(h.state.t.state,'quarantined');
      assert.equal(h.state.t.generation,generation);
      assert.equal(h.state.t.sha256,hash(bytes));
      assert.equal(h.state.t.uploadReceipt.cleanupReserved,true);
    }
  }
});
test('temporary chat earliest first successful message clock blocks linked media even before media four hours',async()=>{
  const h=await messageHarness('private-media','direct','temporary');await h.upload();await h.release();
  h.state.t.deleteBy=clock+4*3600000;
  h.change(p=>({...p,state:'sent',successfullySent:true,linkedMessageId:p.messageId,mediaSentAt:clock,messageCreatedAt:clock,firstSuccessfulMessageAt:clock-4*3600000,temporaryExpiresAt:clock+4*3600000}));
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
});
test('message retention rejects foreign link, fabricated future send, missing first clock, mismatch server message time',async()=>{
  for(const mut of [p=>({...p,linkedMessageId:'foreign'}),p=>({...p,messageId:'foreign',linkedMessageId:'foreign'}),p=>({...p,mediaSentAt:clock+1}),p=>({...p,messageCreatedAt:clock-1}),p=>({...p,serverRecordVerified:false}),p=>({...p,scope:'room'}),p=>({...p,mode:'temporary',firstSuccessfulMessageAt:null}),p=>({...p,target:'foreign'})]){
    const h=await messageHarness();await h.upload();await h.release();
    h.change(p=>mut({...p,state:'sent',successfullySent:true,linkedMessageId:p.messageId,mediaSentAt:clock,messageCreatedAt:clock}));
    await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  }
});
test('room media uses server send clock; unverified scope and pre-send deadline cannot be bypassed',async()=>{
  const h=await messageHarness('room-media','room','room');await h.upload();await h.release();h.sent();
  assert.deepEqual((await h.api.read({},h.request)).body,bytes);
  const x=await messageHarness('room-media','direct','normal');
  await assert.rejects(x.api.reserve({},x.request),/UNAVAILABLE/);
});

test('pure retention boundary: inclusive four-hour server send, temporary first message and tighter stored policy',async()=>{
 const {messageDeadline}=await import('../storage/private-storage.mjs');
 const start=clock,mediaSentAt=start+1000,limit=mediaSentAt+4*3600000;
 const t={provider:'tigris',kind:'private-media',target:'unit-target',objectId:'unit-object',uid:'unit-member',messageId:'unit-message',linkedScope:'direct',createdAt:start,deleteBy:limit+3600000};
 const proof={...t,serverRecordVerified:true,evidenceRef:'unit-record',recordRevision:'unit-revision',messageId:'unit-message',linkedMessageId:'unit-message',checkedAt:limit-1,policyDeleteBy:limit+3600000,scope:'direct',mode:'important',state:'sent',successfullySent:true,mediaSentAt,messageCreatedAt:mediaSentAt};
 assert.equal(messageDeadline(t,proof,limit-1,true),limit);
 assert.throws(()=>messageDeadline(t,{...proof,checkedAt:limit},limit,true),/UNAVAILABLE/);
 const early=start+4*3600000;
 const temporary={...proof,checkedAt:early-1,mode:'temporary',firstMessageId:'unit-first',firstSuccessfulMessageAt:start,temporaryExpiresAt:limit+3600000};
 assert.equal(messageDeadline(t,temporary,early-1,true),early);
 assert.throws(()=>messageDeadline(t,{...temporary,checkedAt:early},early,true),/UNAVAILABLE/);
 assert.equal(messageDeadline({...t,deleteBy:early-1},{...temporary,checkedAt:early-2},early-2,true),early-1);
});
test('Supabase Free financial proof is specific, independently bounded, and not a provider hard physical stop',async()=>{
 const h=await harness('supabase');await h.upload();
 for(const mut of [
  r=>r.noChargeProof.type='provider-enforced-hard-stop',
  r=>r.noChargeProof.plan='Pro',
  r=>r.noChargeProof.spendCapEnabled=false,
  r=>r.noChargeProof.providerPolicyProOnlySpendCapControlVerified=false,
  r=>r.noChargeProof.freePlanRestrictionPolicyVerified=false,
  r=>delete r.noChargeProof.spendCapEnabled,
  r=>r.noChargeProof.noPaymentMethod=false,
  r=>r.noChargeProof.noPendingInvoices=false,
  r=>r.noChargeProof.noPaidAddons=false,
  r=>r.noChargeProof.automaticUpgradeDisabled=false,
  r=>r.noChargeProof.providerPolicyNoBilledOverage=false,
  r=>r.noChargeProof.billingReadbackVerified=false,
  r=>r.noChargeProof.billingReadbackMethod='dashboard-screenshot',
  r=>r.noChargeProof.internalHardStopVerified=false,
  r=>delete r.noChargeProof.internalHardStopRef,
  r=>r.usage.reportedAt=clock-3600001,
  r=>r.usage.maximumReportingLagMs=3600001,
  r=>r.usage.gapCoverageVerified=false,
  r=>r.usage.reportedStorageAverageBytes=1,
  r=>r.usage.liveStorageUpperBoundBytes=1,
  r=>r.usage.reportedUncachedBytes=1,
  r=>r.usage.unobservedUncachedUpperBoundBytes=1,
  r=>r.usage.unobservedCachedUpperBoundBytes=1,
  r=>r.usage.reportedCachedBytes=1,
  r=>r.usage.cachedBytesUpperBound=5_000_000_000,
  r=>delete r.usage.liveInventoryEvidenceRef,
  r=>delete r.usage.providerUsageReadbackRef
 ]){
   const x=await harness('supabase');mut(x.r);
   await assert.rejects(x.api.reserve({},x.request),/UNAVAILABLE/);
   assert.equal(x.calls.length,0);
 }
});
test('Supabase-specific financial evidence cannot bypass Tigris hard-stop requirement',async()=>{
 const h=await harness('tigris'),s=await harness('supabase');
 h.r.noChargeProof={...s.r.noChargeProof,provider:'tigris',account:h.r.account};
 await assert.rejects(h.api.reserve({},h.request),/UNAVAILABLE/);
 assert.equal(h.calls.length,0);
});

// Composition contract: the exact same private-storage admission path must
// accept the restricted Supabase adapter without rewriting its request.
// This is an offline synthetic fixture, not provider or release evidence.
test('Supabase private storage composes with the restricted REST adapter through scan and deletion',async()=>{
  const {createSupabaseStorageTransport}=await import('../storage/supabase-rest-transport.mjs');
  const {generateKeyPairSync,sign,randomUUID}=require('node:crypto');
  const {privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}), principalId=randomUUID();
  const calls=[]; let object=null; let h;
  const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  const transport=createSupabaseStorageTransport({now:()=>clock,resolveCredential:async req=>{
    const head=encode({alg:'ES256',kid:'unit-key',typ:'JWT'}),tokenId=randomUUID();
    const payload=encode({iss:'https://wlhgbskmmrqlhcksomwm.supabase.co/auth/v1',aud:'authenticated',role:'authenticated',sub:principalId,is_anonymous:false,iat:Math.floor(clock/1000)-1,exp:Math.floor(clock/1000)+29,jti:tokenId,xmood_storage:{provider:req.provider,account:req.account,project:req.project,bucket:req.bucket,objectKey:req.objectKey,operation:req.operation,fingerprint:req.fingerprint,resourceVerificationRef:req.resourceVerificationRef,version:1,providerOperation:{put:'storage.object.upload',get:'storage.object.get_authenticated',head:'storage.object.get_authenticated_info',delete:'storage.object.delete_many'}[req.operation],policyRef:'unit-policy',authorizationRef:'unit-auth',reservationRef:'unit-reserve'}});
    const signature=sign('sha256',Buffer.from(head+'.'+payload),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
    return {apiKey:'sb_publishable_synthetic_fixture_only_123456789',accessToken:head+'.'+payload+'.'+signature,proof:{provider:'supabase',account:req.account,project:req.project,bucket:req.bucket,objectKey:req.objectKey,operation:req.operation,fingerprint:req.fingerprint,resourceVerificationRef:req.resourceVerificationRef,credentialKind:'restricted-server-workload-jwt',serverOnly:true,scopeVerified:true,signatureVerified:true,rlsEnforced:true,noBypassRls:true,noClientToken:true,noOtherGrants:true,providerPolicyVerified:true,policyRef:'unit-policy',authorizationRef:'unit-auth',reservationRef:'unit-reserve',tokenId,credentialRef:'unit-credential',evidenceRef:'unit-evidence',checkedAt:clock,expiresAt:clock+20000,principalId}};
  },fetchImpl:async(url,init)=>{
    calls.push({url,method:init.method});
    assert.match(init.headers.get('authorization'),/^Bearer /);assert.equal(init.redirect,'error');
    let r;
    if(init.method==='POST'){object=Buffer.from(init.body);h.state.object=object;r=new Response(null,{status:200});}
    else if(init.method==='GET'){assert.ok(object); r=new Response(object,{status:200,headers:{'content-type':h.state.t.mime,'content-length':String(object.length),etag:generation,'cache-control':'private, no-store'}});}
    else if(init.method==='DELETE'){assert.deepEqual(JSON.parse(init.body.toString()),{prefixes:['xmood/private/v1/'+h.request.objectId]});object=null;h.state.object=null;r=new Response(null,{status:204});}
    else assert.fail('Unexpected provider operation');
    Object.defineProperty(r,'url',{value:url}); return r;
  }});
  h=await harness('supabase',{providerRequest:transport});
  assert.deepEqual(await h.upload(),{objectId:h.request.objectId,state:'quarantined'});
  await assert.rejects(h.api.read({},h.request),/UNAVAILABLE/);
  await h.release(); assert.deepEqual((await h.api.read({},h.request)).body,bytes);
  await h.api.requestDelete({},h.request); await h.api.destroy({provider:'supabase',objectId:h.request.objectId,operationId:'cleanup',systemAuthenticated:true});
  assert.equal(h.state.cleaned,true); assert.equal(object,null);
  assert.deepEqual(calls.map(c=>c.method),['POST','GET','GET','GET','DELETE']);
});
