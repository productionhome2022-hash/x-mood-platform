const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
// This fixture models Firestore optimistic transaction conflict/retry and
// create preconditions. It is not a real Firestore SDK/emulator/runtime test.
function fixture() {
  const values=new Map(),versions=new Map();let retries=0;
  const copy=x=>structuredClone(x);
  function seed(path,value){values.set(path,copy(value));versions.set(path,(versions.get(path)||0)+1);}
  const db={
    doc:path=>({path}),
    async runTransaction(work){
      for(let attempt=0;attempt<10;attempt++){
        const reads=new Map(),writes=[];let writeStarted=false;
        const tx={
          async get(ref){assert.equal(writeStarted,false);const x=values.get(ref.path);reads.set(ref.path,versions.get(ref.path)||0);return {exists:x!==undefined,data:()=>copy(x)};},
          set(ref,value){writeStarted=true;writes.push({op:'set',path:ref.path,value:copy(value)});},
          create(ref,value){writeStarted=true;writes.push({op:'create',path:ref.path,value:copy(value)});}
        };
        const result=await work(tx);
        await Promise.resolve();
        if([...reads].some(([path,v])=>(versions.get(path)||0)!==v)||writes.some(w=>w.op==='create'&&values.has(w.path))){retries++;continue;}
        for(const w of writes)seed(w.path,w.value);
        return copy(result);
      }
      throw new Error('transaction exhausted fixture');
    }
  };
  return {db,seed,read:path=>copy(values.get(path)),get retries(){return retries;},size:()=>values.size};
}
async function harness(provider='tigris') {
 const {createFirestoreQuotaLedger,quotaLedgerPaths}=await import('../storage/firestore-quota-ledger.mjs');
 const {RESOURCES}=await import('../storage/private-storage.mjs');
 const f=fixture(),clock={now:Date.now()},r={...RESOURCES[provider],provider,hardNoCharge:true,cardRequired:false,paidAddons:false,debtAllowed:false,checkedAt:clock.now,expiresAt:clock.now+300000,verificationRef:'unit-readback',storageCap:100000,classACap:100,classBCap:100,egressCap:100000};
 r.usage={provider,account:r.account,cycleRef:'unit-cycle',cycleStart:clock.now-10000,cycleEnd:clock.now+10000,checkedAt:clock.now,reportedAt:clock.now,evidenceRef:'unit-usage',accountWide:true,storageBytes:0,uncachedBytes:0,classA:0,classB:0};
 r.noChargeProof={provider,account:r.account,type:'provider-enforced-hard-stop',noOverage:true,noDebt:true,evidenceRef:'unit-nocharge',checkedAt:clock.now};
  if(provider==='supabase'){
    Object.assign(r.noChargeProof,{type:'supabase-free-no-billed-overage',plan:'Free',spendCapEnabled:true,providerPolicyProOnlySpendCapControlVerified:true,freePlanRestrictionPolicyVerified:true,noPaymentMethod:true,noPendingInvoices:true,noPaidAddons:true,automaticUpgradeDisabled:true,providerPolicyNoBilledOverage:true,billingReadbackVerified:true,billingReadbackRef:'unit-billing',billingReadbackMethod:'authenticated-provider-account-readback',providerPolicyUrl:'https://supabase.com/docs/guides/platform/cost-control',internalHardStopVerified:true,internalHardStopRef:'unit-hard-stop'});
    Object.assign(r.usage,{reportedAt:clock.now,reportedStorageAverageBytes:0,liveStorageUpperBoundBytes:0,reportedUncachedBytes:0,reportedCachedBytes:0,unobservedUncachedUpperBoundBytes:0,unobservedCachedUpperBoundBytes:0,cachedBytesUpperBound:0,maximumReportingLagMs:3600000,gapCoverageVerified:true,liveInventoryEvidenceRef:'unit-inventory',gapEvidenceRef:'unit-gap',providerUsageReadbackRef:'unit-provider-usage'});
  }

 const paths=quotaLedgerPaths(provider,r.account),vec=provider==='tigris'?{storageBytes:0,classA:0,classB:0}:{storageBytes:0,uncachedBytes:0};
 const evidence=()=>({schema:1,verified:true,source:'verified-provider-control-plane',provider,account:r.account,verificationRef:r.verificationRef,usage:r.usage,noChargeProof:r.noChargeProof,caps:{storageBytes:r.storageCap,classA:r.classACap,classB:r.classBCap,uncachedBytes:r.egressCap}});
 const seedEvidence=()=>f.seed(paths.evidence,evidence());
 seedEvidence();
 f.seed(paths.account,{schema:1,initialized:true,initializationRef:'unit-init',revision:'unit-revision',provider,account:r.account,cycleRef:r.usage.cycleRef,cycleStart:r.usage.cycleStart,cycleEnd:r.usage.cycleEnd,reserved:{...vec},pendingCleanup:{...vec}});
 const ledger=createFirestoreQuotaLedger({firestore:f.db,now:()=>clock.now});
 const request=(operationId='unit-upload',oid=randomUUID())=>({provider,objectId:oid,operationId,bytes:1000,kind:'profile-image',target:'unit-target',uid:'unit-member',deviceId:'unit-device',revision:'unit-admission'});
 const upload=async(req=request())=>({req,receipt:await ledger.reserveUpload(r,req)});
 const cleanup=(u,op='unit-cleanup')=>ledger.consumeCleanup(r,{...u.req,operationId:op,originReservationRef:u.receipt.reservationRef});
 const read=(u,op='unit-read')=>ledger.reserveRead(r,{...u.req,operationId:op,originReservationRef:u.receipt.reservationRef});
 const advance=()=>{clock.now=r.usage.cycleEnd+1;r.checkedAt=clock.now;r.expiresAt=clock.now+300000;r.noChargeProof.checkedAt=clock.now;r.usage={...r.usage,cycleRef:'next-unit-cycle',cycleStart:r.usage.cycleEnd,cycleEnd:clock.now+10000,checkedAt:clock.now,reportedAt:clock.now,evidenceRef:'next-unit-usage'};seedEvidence();};
 return {f,clock,r,paths,request,ledger,upload,cleanup,read,advance,seedEvidence};
}
for(const provider of ['tigris','supabase'])test(provider+' atomic quota receipt and prepaid cleanup consume without second charge',async()=>{
 const h=await harness(provider);const u=await h.upload();
 assert.equal(u.receipt.atomic,true);assert.equal(u.receipt.durable,true);assert.equal(u.receipt.cleanupReserved,true);
 const rr=await h.read(u);assert.equal(rr.operation,'read');
 const before=h.f.read(h.paths.account);const c=await h.cleanup(u);
 assert.equal(c.originReservationRef,u.receipt.reservationRef);assert.equal(c.consumedAllocationRef,u.receipt.cleanupAllocationRef);
 assert.deepEqual(c.prior,c.total);assert.deepEqual(h.f.read(h.paths.account).reserved,before.reserved);
 assert.equal(h.f.read(h.paths.account).pendingCleanup.storageBytes,0);
 assert.ok(Object.values(h.f.read(h.paths.account).pendingCleanup).every(x=>x===0));
 await assert.rejects(h.cleanup(u,'second-cleanup'),/UNAVAILABLE/);
 await assert.rejects(h.read(u,'after-cleanup'),/UNAVAILABLE/);
});
test('concurrent uploads contend on account total, aggregate cap prevents concurrent overcommit',async()=>{
 const h=await harness();h.r.classACap=9;h.r.classBCap=13;h.seedEvidence();
 const result=await Promise.allSettled([h.upload(h.request('a')),h.upload(h.request('b')),h.upload(h.request('c'))]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,2);
 assert.equal(result.filter(x=>x.status==='rejected').length,1);
 assert.equal(h.f.read(h.paths.account).reserved.classA,8);assert.ok(h.f.retries>0);
});
test('same operation ID or object replay across separate concurrent transactions denied',async()=>{
 const h=await harness(),req=h.request();
 const results=await Promise.allSettled([h.upload(req),h.upload(req)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 await assert.rejects(h.upload(h.request(req.operationId)),/UNAVAILABLE/);
 await assert.rejects(h.upload(h.request('new-op',req.objectId)),/UNAVAILABLE/);
});
test('no implicit initialization and no caller-constructed evidence',async()=>{
 for(const bad of ['account','evidence']){
  const h=await harness();h.f.seed(h.paths[bad],null);const before=h.f.size();
  await assert.rejects(h.upload(),/UNAVAILABLE/);assert.equal(h.f.size(),before);
 }
 const h=await harness();h.r.usage.evidenceRef='forged-new-evidence';
 await assert.rejects(h.upload(),/UNAVAILABLE/);
});
test('no-charge evidence actual account-wide freshness required and exact provider caps',async()=>{
 for(const mut of [r=>r.noChargeProof.type='dashboard-free',r=>r.noChargeProof.noDebt=false,r=>r.usage.accountWide=false,r=>r.usage.checkedAt-=900001,r=>r.storageCap=5*1024**3,r=>r.hardNoCharge=false]){
  const h=await harness();mut(h.r);h.seedEvidence();await assert.rejects(h.upload(),/UNAVAILABLE/);
 }
});
test('foreign object, origin reservation or resource identifiers deny quota before write',async()=>{
 const h=await harness(),u=await h.upload(),before=h.f.size();
 for(const mut of [r=>r.originReservationRef='foreign',r=>r.target='foreign',r=>r.kind='foreign',r=>r.bytes++,r=>r.objectId=randomUUID()]){
  const req={...u.req,operationId:'bad-cleanup',originReservationRef:u.receipt.reservationRef};mut(req);
  await assert.rejects(h.ledger.consumeCleanup(h.r,req),/UNAVAILABLE/);
  assert.equal(h.f.size(),before);
 }
});
test('near cap cleanup consumes original allocation; no additional quota total',async()=>{
 const h=await harness();h.r.classACap=5;h.r.classBCap=7;h.seedEvidence();
 const u=await h.upload(),before=h.f.read(h.paths.account);
 const c=await h.cleanup(u);
 assert.deepEqual(c.total,before.reserved);assert.equal(c.total.classA,4);assert.equal(c.total.classB,6);
});
test('rollover reserves all pending cleanup allocations, persists storage, binds exact old receipt',async()=>{
 const h=await harness();const a=await h.upload(h.request('a')),b=await h.upload(h.request('b'));
 h.advance();
 const c=await h.cleanup(a);
 assert.equal(c.rollover.preallocated,true);assert.equal(c.rollover.originAllocationRef,a.receipt.cleanupAllocationRef);
 assert.equal(c.rollover.fromCycleRef,'unit-cycle');assert.equal(c.rollover.toCycleRef,'next-unit-cycle');
 assert.equal(c.total.storageBytes,2000);assert.equal(c.total.classA,2);assert.equal(c.total.classB,4);
 assert.equal(h.f.read(h.paths.account).pendingCleanup.classA,1);
 const d=await h.cleanup(b,'cleanup-second');assert.equal(d.rollover.toCycleRef,'next-unit-cycle');
 assert.deepEqual(d.total,c.total);assert.equal(h.f.read(h.paths.account).pendingCleanup.classA,0);
});
test('overlapping/skipped billing cycle or forged evidence refresh denies without new state',async()=>{
 const h=await harness();const u=await h.upload();h.advance();
 h.r.usage.cycleStart-=1;h.seedEvidence();
 await assert.rejects(h.cleanup(u),/UNAVAILABLE/);
 assert.equal(h.f.read(h.paths.account).cycleRef,'unit-cycle');
});
test('actual provider usage can still deny prepaid billable cleanup operations',async()=>{
 const h=await harness(),u=await h.upload();h.r.usage.classA=99;h.seedEvidence();
 await assert.rejects(h.cleanup(u),/UNAVAILABLE/);
 assert.equal(h.f.read(h.paths.account).pendingCleanup.classA,1);
});
test('concurrent cleanup replay can spend earmark only once; no provider retry in transaction',async()=>{
 const h=await harness(),u=await h.upload();
 const done=await Promise.allSettled([h.cleanup(u,'clean-a'),h.cleanup(u,'clean-b')]);
 assert.equal(done.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(done.filter(x=>x.status==='rejected').length,1);
 assert.equal(h.f.read(h.paths.account).pendingCleanup.classA,0);
});
test('staged quota receipts fit the exact published private storage gateway contract',async()=>{
 const h=await harness('tigris');
 const {privateStorage}=await import('../storage/private-storage.mjs');
 const {createHash}=require('node:crypto');
 const body=Buffer.from('89504e470d0a1a0a00010203','hex'),hash=createHash('sha256').update(body).digest('hex');
 const at=h.clock.now;
 for(const k of ['private','versioningOff','noSnapshots','noSoftDelete','noReplication','noDerivedCopies','noPublicAccess','noClientCredentials','noPublicLinks','exclusiveWriteAccess','noCache','encryptionVerified','hardNoCharge','retentionVerified','providerDeletionVerified','quotaReadbackVerified','scannerVerified','acceptedRoute'])h.r[k]=true;
 h.r.maxBytes=6_000_000;h.r.approvalRef='unit-acceptance';
 h.r.objectPolicy={id:'2b42d123-54e3-458c-8f5b-c850e5b133f4',account:h.r.account,bucket:h.r.bucket,prefix:'xmood/private/v1/*',actions:['s3:DeleteObject','s3:GetObject','s3:PutObject'],bound:true,noAdditionalGrants:true,principalRef:'unit-object-principal',evidenceRef:'unit-object-policy',checkedAt:at};
 h.r.absencePolicy={account:h.r.account,bucket:h.r.bucket,prefix:'xmood/private/v1/*',action:'s3:ListBucket',bound:true,prefixRestricted:true,noAdditionalGrants:true,principalRef:'unit-list-principal',evidenceRef:'unit-absence-policy',checkedAt:at};
 const auth={project:'mawda-app-2026',projectNumber:'697303475139',uid:'unit-member',deviceId:'unit-device',revision:'unit-revision',expiresAt:at+20000,firebaseVerified:true,appCheckVerified:true,deviceBound:true,nonceVerified:true,emailVerified:true,activeMember:true,consented:true,permitted:true,revoked:false,anonymous:false};
 let ticket,object=null,deleted=false;
 const api=privateStorage({
  now:()=>at,
  resourceReadback:async()=>h.r,
  admit:async(ctx,op)=>({...auth,...op}),
  reserveUpload:async(p,r)=>ticket={...p,uploadReceipt:await h.ledger.reserveUpload(r,p),state:'reserved',createdAt:at,deleteBy:at+7200000,uploadUntil:at+20000},
  claimUpload:async(p,r,a,sha256)=>ticket={...ticket,state:'uploading',sha256},
  quarantined:async(t,p)=>ticket={...t,...p,state:'quarantined'},
  cleanupRequired:async()=>assert.fail('unexpected cleanup required'),
  verifyScanner:async p=>p,
  releaseScanned:async()=>ticket={...ticket,state:'released'},
  reserveRead:async(p,r)=>({...ticket,readReceipt:await h.ledger.reserveRead(r,{...p,bytes:ticket.bytes,originReservationRef:ticket.uploadReceipt.reservationRef})}),
  confirmRead:async()=>true,
  authorizeUserDelete:async()=>ticket={...ticket,state:'cleanup-pending'},
  verifyCleanup:async p=>p,
  claimCleanup:async(p,r)=>ticket={...ticket,state:'deleting',cleanupReceipt:await h.ledger.consumeCleanup(r,{...ticket,operationId:p.operationId,originReservationRef:ticket.uploadReceipt.reservationRef})},
  verifyAbsent:async t=>({...t,authorizedListing:true,objectAbsent:object===null,derivedAbsent:true,versionsAbsent:true,cacheAbsent:true,listPrincipalRef:h.r.absencePolicy.principalRef,listPrefix:'xmood/private/v1/'+t.objectId,listAccount:h.r.account,listBucket:h.r.bucket,listComplete:true,listEvidenceRef:'unit-list-proof',listCheckedAt:at}),
  confirmDeleted:async()=>{deleted=true;ticket={...ticket,state:'deleted'}},
  providerRequest:async req=>{
    if(req.operation==='put'){object=Buffer.from(req.body);return new Response(null,{status:200})}
    if(req.operation==='get')return new Response(object,{headers:{'content-type':ticket.mime,'content-length':String(object.length),etag:'"unit-etag"','cache-control':'private, no-store'}});
    if(req.operation==='delete'){object=null;return new Response(null,{status:204})}
    assert.fail('unexpected provider operation');
  },
 });
 const req={provider:'tigris',kind:'profile-image',target:'unit-target',operationId:'quota-gateway-upload',bytes:body.length,mime:'image/png'};
 const reserved=await api.reserve({},req);req.objectId=reserved.objectId;
 assert.equal((await api.upload({},req,body)).state,'quarantined');
 await api.release({provider:'tigris',objectId:req.objectId,sha256:hash,generation:'"unit-etag"',clean:true,contentScanned:true,malwareScanned:true,policyPass:true,scannerAuthenticated:true});
 const read=await api.read({},{...req,operationId:'quota-gateway-read'});assert.deepEqual(read.body,body);
 await api.requestDelete({},{...req,operationId:'quota-gateway-delete'});
 await api.destroy({provider:'tigris',objectId:req.objectId,operationId:'quota-gateway-cleanup',systemAuthenticated:true});
 assert.equal(deleted,true);
 assert.equal(h.f.read(h.paths.account).pendingCleanup.classA,0);
});
test('Supabase independently verified financial and lag fields must match the stored authoritative evidence exactly',async()=>{
 for(const mut of [
  r=>r.noChargeProof.spendCapEnabled=false,
  r=>r.noChargeProof.providerPolicyProOnlySpendCapControlVerified=false,
  r=>r.noChargeProof.freePlanRestrictionPolicyVerified=false,
  r=>delete r.noChargeProof.spendCapEnabled,
  r=>r.noChargeProof.internalHardStopVerified=false,
  r=>r.noChargeProof.billingReadbackMethod='dashboard-screenshot',
  r=>r.noChargeProof.billingReadbackRef='foreign',
  r=>r.usage.gapEvidenceRef='foreign',
  r=>r.usage.liveStorageUpperBoundBytes=1,
  r=>r.usage.unobservedUncachedUpperBoundBytes=1,
  r=>r.usage.reportedAt-=3600001,
 ]){
   const h=await harness('supabase');mut(h.r);
   await assert.rejects(h.upload(),/UNAVAILABLE/);
   assert.equal(h.f.read(h.paths.account).reserved.storageBytes,0);
 }
 const h=await harness('supabase');
 h.r.usage.liveStorageUpperBoundBytes=99999;h.r.usage.storageBytes=99999;h.seedEvidence();
 await assert.rejects(h.upload(),/UNAVAILABLE/);
 assert.equal(h.f.read(h.paths.account).reserved.storageBytes,0);
});
test('Supabase verified evidence still denies unbounded egress lag and permits only conservative below-cap reservations',async()=>{
 const h=await harness('supabase');
 Object.assign(h.r.usage,{reportedUncachedBytes:50000,unobservedUncachedUpperBoundBytes:40000,uncachedBytes:90000});h.seedEvidence();
 const good=await h.upload();assert.equal(good.receipt.total.uncachedBytes,4000);
 h.r.usage.unobservedUncachedUpperBoundBytes=50000;h.seedEvidence();
 await assert.rejects(h.upload(h.request('next')),/UNAVAILABLE/);
});
test('Supabase cached allowance remains separate and exhausted admission still preserves held cleanup capacity',async()=>{
 const h=await harness('supabase'),u=await h.upload();
 Object.assign(h.r.usage,{reportedCachedBytes:4_999_999_000,unobservedCachedUpperBoundBytes:1000,cachedBytesUpperBound:5_000_000_000});
 h.seedEvidence();
 await assert.rejects(h.upload(h.request('new')),/UNAVAILABLE/);
 await assert.rejects(h.read(u),/UNAVAILABLE/);
 const c=await h.cleanup(u);
 assert.equal(c.cleanupReserveConsumed,true);
});
